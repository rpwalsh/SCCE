// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Memory admission and reservation math for worker pools.
 * TypeScript twin of tools/lib/machine-profile.mjs (pre-build tools cannot
 * import this package); the formulas must agree.
 *
 * Admission uses MemAvailable, not freemem(): freemem excludes reclaimable
 * page cache, so on a healthy Linux box it reports a few hundred MB while
 * several GB are actually available, and worker pools refused to start on
 * machines that could run them. Admission also charges only the
 * *additional* worker bytes: the coordinator is already resident, so
 * MemAvailable already excludes it and charging its heap again double-counts.
 */
import { readFileSync } from "node:fs";
import { availableParallelism, freemem, totalmem } from "node:os";

export const MIB = 1024 * 1024;
export const WORKER_PAGE_BUDGET_BYTES = 64 * MIB;

export function parseMemAvailableBytes(meminfoText: string): number | undefined {
  for (const key of ["MemAvailable", "MemFree"]) {
    const match = meminfoText.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB$`, "mu"));
    if (match) return Number(match[1]) * 1024;
  }
  return undefined;
}

export interface AvailableMemoryInput {
  meminfoText?: string;
  freeBytes?: number;
  cgroupMaxBytes?: number;
  cgroupCurrentBytes?: number;
}

/** Bytes a new allocation can claim: min(MemAvailable, cgroup v2 headroom), freemem() fallback. */
export function availableMemoryBytes(input: AvailableMemoryInput = {}): number {
  const candidates: number[] = [];
  const memAvailable = input.meminfoText !== undefined
    ? parseMemAvailableBytes(input.meminfoText)
    : readProcMemAvailable();
  if (memAvailable !== undefined && Number.isSafeInteger(memAvailable) && memAvailable >= 0) candidates.push(memAvailable);
  const cgroupMax = input.cgroupMaxBytes !== undefined ? input.cgroupMaxBytes : readCgroupBytes("/sys/fs/cgroup/memory.max");
  const cgroupCurrent = input.cgroupCurrentBytes !== undefined ? input.cgroupCurrentBytes : readCgroupBytes("/sys/fs/cgroup/memory.current");
  if (cgroupMax !== undefined && cgroupCurrent !== undefined
    && Number.isSafeInteger(cgroupMax) && cgroupMax > 0 && Number.isSafeInteger(cgroupCurrent) && cgroupCurrent >= 0) {
    candidates.push(Math.max(0, cgroupMax - cgroupCurrent));
  }
  if (!candidates.length) candidates.push(input.freeBytes ?? freemem());
  return Math.min(...candidates);
}

function readProcMemAvailable(): number | undefined {
  try { return parseMemAvailableBytes(readFileSync("/proc/meminfo", "utf8")); } catch { return undefined; }
}
function readCgroupBytes(target: string): number | undefined {
  try {
    const text = readFileSync(target, "utf8").trim();
    if (text === "max") return undefined;
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : undefined;
  } catch { return undefined; }
}

/** The one reservation formula: coordinator heap limit + workers × (heap + page budget). */
export function workerReservationBytes(input: { coordinatorHeapBytes: number; workers: number; workerHeapMb: number }): number {
  return input.coordinatorHeapBytes + input.workers * (input.workerHeapMb * MIB + WORKER_PAGE_BUDGET_BYTES);
}
/** What starting the workers additionally claims from currently-available memory. */
export function workerAdditionalBytes(input: { workers: number; workerHeapMb: number }): number {
  return input.workers * (input.workerHeapMb * MIB + WORKER_PAGE_BUDGET_BYTES);
}

/** V8 heap_size_limit sits above --max-old-space-size (measured: 3072 -> 3264MB). */
export function estimateHeapSizeLimitBytes(maxOldSpaceMb: number): number {
  return Math.ceil(maxOldSpaceMb * MIB * 1.0625) + 16 * MIB;
}

/** Coordinator heap sized to the machine: 8GiB -> 3072MB build / 2048MB serve; cap 7168. */
export function machineHeapMb(input: { totalBytes?: number; role?: "build" | "serve" } = {}): number {
  const totalMb = Math.floor((input.totalBytes ?? totalmem()) / MIB);
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return input.role === "serve"
    ? clamp(Math.floor(totalMb * 0.25), 512, 4096)
    : clamp(Math.floor(totalMb * 0.375), 512, 7168);
}

export interface AdaptiveWorkerPlan {
  workers: number;
  workerHeapMb: number;
  coordinatorHeapMb: number;
  additionalBytes: number;
  maxNodeRssBytes: number;
  fitsAvailableMemory: boolean;
  availableBytes: number;
  cpus: number;
}

/** Largest worker count fitting CPU + additional memory, at least one; heap shrinks before parallelism dies. */
export function adaptiveWorkerPlan(input: {
  requestedWorkers?: number; workerHeapMb?: number; minWorkerHeapMb?: number;
  cpus?: number; availableBytes?: number; coordinatorHeapMb?: number; reserveBytes?: number;
} = {}): AdaptiveWorkerPlan {
  const requestedWorkers = input.requestedWorkers ?? 5;
  const minWorkerHeapMb = input.minWorkerHeapMb ?? 256;
  const cpus = input.cpus ?? availableParallelism();
  const availableBytes = input.availableBytes ?? availableMemoryBytes();
  const coordinatorHeapMb = input.coordinatorHeapMb ?? 512;
  const budget = Math.max(0, availableBytes - (input.reserveBytes ?? 256 * MIB));
  let heapMb = input.workerHeapMb ?? 576;
  let workers = Math.min(requestedWorkers, Math.max(1, cpus - 1));
  while (workers > 1 && workerAdditionalBytes({ workers, workerHeapMb: heapMb }) > budget) workers--;
  while (heapMb > minWorkerHeapMb && workerAdditionalBytes({ workers, workerHeapMb: heapMb }) > budget) {
    heapMb = Math.max(minWorkerHeapMb, Math.floor(heapMb * 0.75));
  }
  const additionalBytes = workerAdditionalBytes({ workers, workerHeapMb: heapMb });
  return {
    workers, workerHeapMb: heapMb, coordinatorHeapMb, additionalBytes,
    maxNodeRssBytes: workerReservationBytes({
      coordinatorHeapBytes: estimateHeapSizeLimitBytes(coordinatorHeapMb), workers, workerHeapMb: heapMb
    }),
    fitsAvailableMemory: additionalBytes <= budget,
    availableBytes, cpus
  };
}

/** Admission gate shared by worker pools; error carries the numbers an operator needs. */
export function assertWorkerMemoryHeadroom(input: {
  label: string; workers: number; workerHeapMb: number; availableBytes?: number;
}): void {
  const available = input.availableBytes ?? availableMemoryBytes();
  const additionalBytes = workerAdditionalBytes(input);
  if (!Number.isSafeInteger(available) || available < additionalBytes) {
    throw Error(`${input.label} workers lack declared physical memory headroom: `
      + `${input.workers} worker(s) need ${additionalBytes} additional bytes, ${available} available (MemAvailable)`);
  }
}

export function assertWorkerCpuCapacity(input: { label: string; workers: number; cpus?: number }): void {
  const cpus = input.cpus ?? availableParallelism();
  if (!Number.isSafeInteger(cpus) || cpus < 1 || input.workers > Math.max(1, cpus - 1)) {
    throw Error(`${input.label} workers exceed available CPU capacity: ${input.workers} worker(s), ${cpus} CPU(s)`);
  }
}

/** Bounded string interner: repeated labels/metadata share one instance instead of per-row copies. */
export function createStringInterner(maxEntries = 4096): { intern(value: string): string; readonly size: number } {
  const pool = new Map<string, string>();
  return {
    intern(value: string): string {
      const existing = pool.get(value);
      if (existing !== undefined) return existing;
      if (pool.size >= maxEntries) pool.clear();
      pool.set(value, value);
      return value;
    },
    get size() { return pool.size; }
  };
}

/**
 * Identity-keyed memo for immutable recipe/descriptor objects (items 8/9):
 * the same object is never re-serialized or re-digested. Callers must treat
 * keyed objects as immutable, which the archive/recipe contracts already do.
 */
export function memoizeByIdentity<A extends object, R>(compute: (value: A) => R): (value: A) => R {
  const cache = new WeakMap<A, R>();
  return value => {
    const cached = cache.get(value);
    if (cached !== undefined) return cached;
    const result = compute(value);
    cache.set(value, result);
    return result;
  };
}
