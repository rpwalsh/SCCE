// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  MIB, adaptiveWorkerPlan, assertWorkerMemoryHeadroom, availableMemoryBytes, machineHeapMb,
  memoizeByIdentity, parseMemAvailableBytes, workerAdditionalBytes, workerReservationBytes
} from "../memory-admission.js";
import {
  SchemaDowngradeRefusedError, assertSchemaMigrationAllowed, schemaCompatError, schemaCompatVerdict
} from "../schema-compat.js";
import { validateWorkerExecutionResources } from "../worker-execution-lifecycle.js";

describe("memory admission", () => {
  it("uses MemAvailable, not freemem", () => {
    const meminfo = "MemTotal: 8189820 kB\nMemFree: 297000 kB\nMemAvailable: 3145728 kB\n";
    expect(parseMemAvailableBytes(meminfo)).toBe(3145728 * 1024);
    expect(availableMemoryBytes({ meminfoText: meminfo, freeBytes: 1, cgroupMaxBytes: undefined, cgroupCurrentBytes: undefined }))
      .toBe(3145728 * 1024);
  });

  it("charges only additional worker bytes at admission", () => {
    // 1GB available fits 1x576MB worker + page budget; the old QA gate also
    // charged the resident coordinator and refused this.
    expect(() => assertWorkerMemoryHeadroom({ label: "contextual QA", workers: 1, workerHeapMb: 576, availableBytes: 1024 * MIB }))
      .not.toThrow();
    expect(() => assertWorkerMemoryHeadroom({ label: "contextual QA", workers: 5, workerHeapMb: 576, availableBytes: 1024 * MIB }))
      .toThrow(/lack declared physical memory headroom: 5 worker\(s\) need \d+ additional bytes, \d+ available/u);
  });

  it("one reservation formula, with actionable refusal", () => {
    const required = workerReservationBytes({ coordinatorHeapBytes: 3264 * MIB, workers: 2, workerHeapMb: 384 });
    expect(required).toBe(3264 * MIB + workerAdditionalBytes({ workers: 2, workerHeapMb: 384 }));
    expect(() => validateWorkerExecutionResources(
      { workers: 2, workerHeapMb: 384, maxNodeRssBytes: required - 1, abortGraceMs: 5 }, 3264 * MIB))
      .toThrow(new RegExp(`raise --max-node-rss-bytes to at least ${required}`, "u"));
    expect(validateWorkerExecutionResources(
      { workers: 2, workerHeapMb: 384, maxNodeRssBytes: required, abortGraceMs: 5 }, 3264 * MIB).workers).toBe(2);
  });

  it("machine heap + adaptive workers fit an 8GB box", () => {
    expect(machineHeapMb({ totalBytes: 8 * 1024 * MIB })).toBe(3072);
    expect(machineHeapMb({ totalBytes: 8 * 1024 * MIB, role: "serve" })).toBe(2048);
    const plan = adaptiveWorkerPlan({ requestedWorkers: 5, workerHeapMb: 576, cpus: 4, availableBytes: 900 * MIB });
    expect(plan.workers).toBe(1);
    expect(plan.fitsAvailableMemory).toBe(true);
  });

  it("identity memo computes once per object", () => {
    let calls = 0;
    const digest = memoizeByIdentity((value: object) => { calls++; return Object.keys(value).length; });
    const recipe = { a: 1, b: 2 };
    expect(digest(recipe)).toBe(2);
    expect(digest(recipe)).toBe(2);
    expect(calls).toBe(1);
  });
});

describe("schema compatibility", () => {
  it("fresh/current/upgrade proceed, newer refuses as downgrade", () => {
    expect(schemaCompatVerdict(undefined, 42).status).toBe("fresh");
    expect(schemaCompatVerdict(42, 42).status).toBe("current");
    expect(schemaCompatVerdict(41, 42).status).toBe("upgrade");
    expect(schemaCompatVerdict(43, 42).status).toBe("downgrade_refused");
    expect(() => assertSchemaMigrationAllowed(43, 42)).toThrow(SchemaDowngradeRefusedError);
    expect(() => assertSchemaMigrationAllowed(43, 42)).toThrow(/schema downgrade refused/u);
    expect(assertSchemaMigrationAllowed(41, 42).status).toBe("upgrade");
    expect(schemaCompatError(42, 42)).toBeUndefined();
    expect(schemaCompatError(41, 42)).toMatch(/run db migrate to upgrade/u);
    expect(schemaCompatError("x", 42)).toMatch(/invalid/u);
  });
});
