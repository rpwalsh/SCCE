// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Machine-sized resource planning shared by the pre-build tools (supervisor,
 * multicorpus builder, brain ops). The TypeScript twin is
 * packages/adapters-node/src/memory-admission.ts; the formulas must agree.
 *
 * Why this exists: the documented defaults assumed a 15.5GB machine
 * (--max-old-space-size=7168, five retained-QA workers reserving ~3.7GB of
 * *free* memory). On an 8GB box under host pressure those defaults did not
 * degrade, they refused: freemem() excludes reclaimable page cache, so a
 * healthy Linux box routinely reports a few hundred MB "free" while
 * MemAvailable is several GB. Admission therefore uses MemAvailable (and
 * cgroup headroom when tighter), and worker counts adapt down to one
 * instead of failing finalization after hours of training.
 */
import { readFileSync } from "node:fs";
import { availableParallelism, freemem, totalmem } from "node:os";

export const MIB = 1024 * 1024;
/** Per-worker non-heap allowance (stacks, buffers, code) used by every reservation. */
export const WORKER_PAGE_BUDGET_BYTES = 64 * MIB;

/** Parse MemAvailable (preferred) or MemFree from /proc/meminfo text. Returns bytes or undefined. */
export function parseMemAvailableBytes(meminfoText) {
  if (typeof meminfoText !== "string") return undefined;
  for (const key of ["MemAvailable", "MemFree"]) {
    const match = meminfoText.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB$`, "mu"));
    if (match) return Number(match[1]) * 1024;
  }
  return undefined;
}

/**
 * Bytes a new allocation can actually claim: min(MemAvailable, cgroup v2
 * headroom) on Linux, freemem() elsewhere. Pure when inputs are supplied.
 */
export function availableMemoryBytes(input = {}) {
  const candidates = [];
  const memAvailable = input.meminfoText !== undefined
    ? parseMemAvailableBytes(input.meminfoText)
    : readProcMemAvailable();
  if (Number.isSafeInteger(memAvailable) && memAvailable >= 0) candidates.push(memAvailable);
  const cgroupMax = input.cgroupMaxBytes !== undefined ? input.cgroupMaxBytes : readCgroupBytes("/sys/fs/cgroup/memory.max");
  const cgroupCurrent = input.cgroupCurrentBytes !== undefined ? input.cgroupCurrentBytes : readCgroupBytes("/sys/fs/cgroup/memory.current");
  if (Number.isSafeInteger(cgroupMax) && cgroupMax > 0 && Number.isSafeInteger(cgroupCurrent) && cgroupCurrent >= 0) {
    candidates.push(Math.max(0, cgroupMax - cgroupCurrent));
  }
  if (!candidates.length) candidates.push(input.freeBytes ?? freemem());
  return Math.min(...candidates);
}

function readProcMemAvailable() {
  try { return parseMemAvailableBytes(readFileSync("/proc/meminfo", "utf8")); } catch { return undefined; }
}
function readCgroupBytes(target) {
  try {
    const text = readFileSync(target, "utf8").trim();
    if (text === "max") return undefined;
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : undefined;
  } catch { return undefined; }
}

/**
 * The one reservation formula (item 25). RSS cap accounting reserves the
 * coordinator heap limit plus each worker's heap and page budget. Admission
 * (can we start workers now?) charges only the *additional* worker bytes,
 * because the coordinator is already resident and MemAvailable already
 * excludes it; charging it again was a double-count false refusal.
 */
export function workerReservationBytes({ coordinatorHeapBytes, workers, workerHeapMb }) {
  return coordinatorHeapBytes + workers * (workerHeapMb * MIB + WORKER_PAGE_BUDGET_BYTES);
}
export function workerAdditionalBytes({ workers, workerHeapMb }) {
  return workers * (workerHeapMb * MIB + WORKER_PAGE_BUDGET_BYTES);
}

/** V8 heap_size_limit sits above --max-old-space-size (measured: 3072 -> 3264MB). Plan with the limit. */
export function estimateHeapSizeLimitBytes(maxOldSpaceMb) {
  return Math.ceil(maxOldSpaceMb * MIB * 1.0625) + 16 * MIB;
}

/**
 * Coordinator heap sized to the machine, not to the author's machine.
 * 8GiB -> 3072MB build / 2048MB serve; 16GiB -> 6144/4096; large -> 7168 cap.
 */
export function machineHeapMb({ totalBytes = totalmem(), role = "build" } = {}) {
  const totalMb = Math.floor(totalBytes / MIB);
  if (role === "serve") return clamp(Math.floor(totalMb * 0.25), 512, 4096);
  return clamp(Math.floor(totalMb * 0.375), 512, 7168);
}
export function heapCheckpointMbFor(heapMb) {
  return Math.max(256, Math.floor(heapMb * 0.85));
}

/**
 * Largest worker count that fits CPU and *additional* memory, at least one.
 * Shrinks worker heap (to a floor) before giving up parallelism entirely,
 * so finalization completes slowly on a small box instead of refusing.
 */
export function adaptiveWorkerPlan({
  requestedWorkers = 5, workerHeapMb = 576, minWorkerHeapMb = 256,
  cpus = availableParallelism(), availableBytes = availableMemoryBytes(),
  coordinatorHeapMb = 512, reserveBytes = 256 * MIB
} = {}) {
  const cpuCap = Math.max(1, cpus - 1);
  const budget = Math.max(0, availableBytes - reserveBytes);
  let heapMb = workerHeapMb;
  let workers = Math.min(requestedWorkers, cpuCap);
  while (workers > 1 && workerAdditionalBytes({ workers, workerHeapMb: heapMb }) > budget) workers--;
  while (heapMb > minWorkerHeapMb && workerAdditionalBytes({ workers, workerHeapMb: heapMb }) > budget) {
    heapMb = Math.max(minWorkerHeapMb, Math.floor(heapMb * 0.75));
  }
  const additionalBytes = workerAdditionalBytes({ workers, workerHeapMb: heapMb });
  return {
    workers, workerHeapMb: heapMb, coordinatorHeapMb,
    additionalBytes,
    maxNodeRssBytes: workerReservationBytes({
      coordinatorHeapBytes: estimateHeapSizeLimitBytes(coordinatorHeapMb), workers, workerHeapMb: heapMb
    }),
    fitsAvailableMemory: additionalBytes <= budget,
    availableBytes, cpus
  };
}

/** Tested-shape 8GB profile (item 26): every number derived, none hardcoded to a bigger box. */
export function profile8Gb({ totalBytes = 8 * 1024 * MIB, availableBytes = 4 * 1024 * MIB, cpus = 4 } = {}) {
  const coordinatorHeapMb = machineHeapMb({ totalBytes, role: "build" });
  const source = adaptiveWorkerPlan({ requestedWorkers: 2, workerHeapMb: 384, cpus, availableBytes, coordinatorHeapMb });
  const qa = adaptiveWorkerPlan({ requestedWorkers: 5, workerHeapMb: 576, cpus, availableBytes, coordinatorHeapMb });
  return {
    schema: "scce.machine_profile.8gb.v1",
    totalBytes, coordinatorHeapMb,
    heapCheckpointMb: heapCheckpointMbFor(coordinatorHeapMb),
    serveHeapMb: machineHeapMb({ totalBytes, role: "serve" }),
    memorySafetyBoundMb: 4096,
    sourceInduction: { workers: source.workers, workerHeapMb: source.workerHeapMb, maxNodeRssBytes: source.maxNodeRssBytes },
    retainedQa: { workers: qa.workers, workerHeapMb: qa.workerHeapMb, coordinatorHeapMb, maxNodeRssBytes: qa.maxNodeRssBytes }
  };
}

/**
 * SimpleWiki test profile (item 17): the ~392MB simplewiki dump is the
 * bounded end-to-end corpus. Budget/target leave room for the measured
 * storage amplification without pretending to be the 5GB build.
 */
export function simpleWikiTestProfile(machine = {}) {
  return {
    schema: "scce.build_profile.simplewiki_test.v1",
    budgetBytes: 2_000_000_000,
    targetBytes: 750_000_000,
    guardBytes: 100_000_000,
    englishOnly: true,
    wikipediaBatchPages: 50,
    heapCheckpointMb: heapCheckpointMbFor(machineHeapMb(machine)),
    machine: profile8Gb(machine)
  };
}

export function machineSnapshot() {
  return {
    totalBytes: totalmem(),
    availableBytes: availableMemoryBytes(),
    freeBytes: freemem(),
    cpus: availableParallelism()
  };
}

/**
 * Stage profiling hooks (item 20). Enabled by SCCE_PROFILE_STAGES=1; emits
 * one JSON line per span to stderr and keeps an in-process summary the
 * builder folds into its receipt. Disabled = zero allocation beyond a flag.
 */
export function createStageProfiler({ enabled = true, sink, now = () => performance.now() } = {}) {
  const totals = new Map();
  const emit = sink ?? (line => process.stderr.write(`${JSON.stringify(line)}\n`));
  const record = (stage, ms, detail) => {
    const row = totals.get(stage) ?? { stage, calls: 0, totalMs: 0, maxMs: 0 };
    row.calls++; row.totalMs += ms; row.maxMs = Math.max(row.maxMs, ms);
    totals.set(stage, row);
    emit({ schema: "scce.stage_profile.v1", stage, ms: Math.round(ms * 1000) / 1000, ...(detail ?? {}) });
  };
  return {
    enabled,
    async span(stage, work, detail) {
      if (!enabled) return work();
      const start = now();
      try { return await work(); } finally { record(stage, now() - start, detail); }
    },
    mark(stage, ms, detail) { if (enabled) record(stage, ms, detail); },
    summary() {
      return [...totals.values()].sort((a, b) => b.totalMs - a.totalMs)
        .map(row => ({ ...row, totalMs: Math.round(row.totalMs), maxMs: Math.round(row.maxMs) }));
    }
  };
}

/**
 * Byte/value lane scheduling (item 14) with a starvation bound: after every
 * required lane has one committed batch, optional rounds prefer the lane
 * producing the most trained reports per database byte grown -- but pure
 * value ordering starves a lane whose value is lower and falling behind a
 * lane whose value rises as it runs (observed live: at --parallel-lanes 1
 * wikipedia never ran behind code). So any lane that has not run for
 * `starvationBound` committed batches (default: one batch per lane, i.e.
 * every lane runs at least once per `lanes.length` rounds of single-lane
 * selection) outranks value, most-starved first. A starved lane can then
 * only be passed by lanes at least as starved, so its gap is bounded by
 * starvationBound + lanes.length - 1 batches no matter how the values move.
 * Unexplored lanes are infinitely starved and keep declared order among
 * themselves, so value estimates exist for all of them.
 */
export function orderLanesByValue(lanes, batches, { starvationBound = lanes.length } = {}) {
  const stats = new Map(lanes.map(lane => [lane, { reports: 0, growth: 0, seen: false, staleness: Infinity }]));
  const history = batches ?? [];
  history.forEach((batch, position) => {
    const row = stats.get(batch.lane);
    if (!row) return;
    row.seen = true;
    row.reports += batch.trainedReports ?? 0;
    row.growth += Math.max(0, batch.growthBytes ?? 0);
    row.staleness = history.length - 1 - position;
  });
  return lanes.map((lane, index) => ({ lane, index, ...stats.get(lane) }))
    .sort((a, b) => {
      const starvedA = a.staleness >= starvationBound, starvedB = b.staleness >= starvationBound;
      if (starvedA !== starvedB) return starvedA ? -1 : 1;
      if (starvedA) return (b.staleness - a.staleness) || a.index - b.index;
      const valueA = (a.reports + 1) / (a.growth + MIB);
      const valueB = (b.reports + 1) / (b.growth + MIB);
      return valueB - valueA || a.index - b.index;
    })
    .map(row => row.lane);
}

/**
 * Stratified block selection (item 15): pick `count` block offsets spread
 * evenly across the dump's byte range instead of the first N blocks, so a
 * bounded selection covers the whole corpus alphabet/era rather than its
 * first pages. Deterministic; offsets are index block starts.
 */
export function stratifiedBlockOffsets(blockOffsets, count) {
  const sorted = [...new Set(blockOffsets)].filter(Number.isSafeInteger).sort((a, b) => a - b);
  if (!sorted.length || count < 1) return [];
  if (count >= sorted.length) return sorted;
  const picked = [];
  for (let i = 0; i < count; i++) {
    const index = Math.floor(((i + 0.5) * sorted.length) / count);
    const offset = sorted[Math.min(sorted.length - 1, index)];
    if (picked[picked.length - 1] !== offset) picked.push(offset);
  }
  return picked;
}

/** Deterministic witness sampling (item 4): stable hash of the witness id, no RNG state. */
export function sampleByIdentity(items, rate, identityOf = item => item?.id ?? String(item)) {
  if (!(rate > 0)) return [];
  if (rate >= 1) return [...items];
  return items.filter(item => {
    const text = String(identityOf(item));
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0) / 4294967296 < rate;
  });
}

/** Aggregate-pattern dedupe (item 3): first occurrence wins, by identity key. */
export function dedupeByKey(items, keyOf) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = keyOf(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** Bounded string interner (item 7): repeated labels/metadata share one instance. */
export function createStringInterner(maxEntries = 4096) {
  const pool = new Map();
  return {
    intern(value) {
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
 * Single-writer commit queue (item 10): parallel producers, serialized
 * commits in submission order. A failed commit rejects only its caller.
 */
export function createCommitQueue() {
  let tail = Promise.resolve();
  return {
    commit(work) {
      const run = tail.then(work, work);
      tail = run.catch(() => undefined);
      return run;
    },
    async drain() { await tail; }
  };
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
