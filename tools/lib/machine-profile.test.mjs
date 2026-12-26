// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import assert from "node:assert/strict";
import test from "node:test";
import {
  MIB, adaptiveWorkerPlan, availableMemoryBytes, createCommitQueue, createStageProfiler,
  createStringInterner, dedupeByKey, estimateHeapSizeLimitBytes, machineHeapMb,
  orderLanesByValue, parseMemAvailableBytes, profile8Gb, sampleByIdentity,
  simpleWikiTestProfile, stratifiedBlockOffsets, workerAdditionalBytes, workerReservationBytes
} from "./machine-profile.mjs";

test("MemAvailable wins over freemem-style MemFree", () => {
  const meminfo = "MemTotal: 8189820 kB\nMemFree: 297000 kB\nMemAvailable: 3145728 kB\n";
  assert.equal(parseMemAvailableBytes(meminfo), 3145728 * 1024);
  assert.equal(availableMemoryBytes({ meminfoText: meminfo, freeBytes: 297000 * 1024, cgroupMaxBytes: undefined, cgroupCurrentBytes: undefined }),
    3145728 * 1024);
});

test("cgroup headroom caps admission below MemAvailable", () => {
  assert.equal(availableMemoryBytes({
    meminfoText: "MemAvailable: 8388608 kB\n", cgroupMaxBytes: 2 * 1024 * MIB, cgroupCurrentBytes: 1536 * MIB
  }), 512 * MIB);
});

test("reservation math is one formula; admission charges only additional worker bytes", () => {
  const coordinatorHeapBytes = estimateHeapSizeLimitBytes(3072);
  assert.ok(coordinatorHeapBytes > 3264 * MIB && coordinatorHeapBytes < 3400 * MIB);
  assert.equal(workerReservationBytes({ coordinatorHeapBytes, workers: 2, workerHeapMb: 384 }),
    coordinatorHeapBytes + 2 * (384 * MIB + 64 * MIB));
  assert.equal(workerAdditionalBytes({ workers: 2, workerHeapMb: 384 }), 2 * (384 * MIB + 64 * MIB));
});

test("heap sizing: 8GB build 3072 / serve 2048, 16GB build 6144, large capped 7168", () => {
  assert.equal(machineHeapMb({ totalBytes: 8 * 1024 * MIB }), 3072);
  assert.equal(machineHeapMb({ totalBytes: 8 * 1024 * MIB, role: "serve" }), 2048);
  assert.equal(machineHeapMb({ totalBytes: 16 * 1024 * MIB }), 6144);
  assert.equal(machineHeapMb({ totalBytes: 64 * 1024 * MIB }), 7168);
});

test("adaptive QA workers degrade to one small worker instead of refusing", () => {
  const roomy = adaptiveWorkerPlan({ requestedWorkers: 5, workerHeapMb: 576, cpus: 8, availableBytes: 8 * 1024 * MIB });
  assert.equal(roomy.workers, 5);
  assert.equal(roomy.workerHeapMb, 576);
  const tight = adaptiveWorkerPlan({ requestedWorkers: 5, workerHeapMb: 576, cpus: 4, availableBytes: 900 * MIB });
  assert.equal(tight.workers, 1);
  assert.ok(tight.workerHeapMb <= 576 && tight.fitsAvailableMemory);
  const cpuBound = adaptiveWorkerPlan({ requestedWorkers: 5, workerHeapMb: 576, cpus: 2, availableBytes: 64 * 1024 * MIB });
  assert.equal(cpuBound.workers, 1);
});

test("8GB profile is internally consistent with the reservation formula", () => {
  const profile = profile8Gb();
  assert.equal(profile.coordinatorHeapMb, 3072);
  assert.equal(profile.heapCheckpointMb, 2611);
  assert.equal(profile.serveHeapMb, 2048);
  assert.ok(profile.retainedQa.workers >= 1 && profile.retainedQa.workers <= 3);
  assert.equal(profile.sourceInduction.maxNodeRssBytes, workerReservationBytes({
    coordinatorHeapBytes: estimateHeapSizeLimitBytes(3072),
    workers: profile.sourceInduction.workers, workerHeapMb: profile.sourceInduction.workerHeapMb
  }));
});

test("SimpleWiki profile is bounded and english-only", () => {
  const profile = simpleWikiTestProfile({ totalBytes: 8 * 1024 * MIB });
  assert.equal(profile.englishOnly, true);
  assert.ok(profile.targetBytes < profile.budgetBytes);
  assert.equal(profile.heapCheckpointMb, 2611);
});

test("stage profiler records spans only when enabled", async () => {
  const lines = [];
  const profiler = createStageProfiler({ enabled: true, sink: line => lines.push(line) });
  assert.equal(await profiler.span("lane:gutenberg", async () => 42), 42);
  assert.equal(lines.length, 1);
  assert.equal(profiler.summary()[0].stage, "lane:gutenberg");
  const off = createStageProfiler({ enabled: false, sink: line => lines.push(line) });
  await off.span("x", async () => 1);
  assert.equal(lines.length, 1);
  assert.deepEqual(off.summary(), []);
});

test("lane ordering: unexplored first, then reports per byte", () => {
  const lanes = ["gutenberg", "dolly", "code", "wikipedia"];
  const batches = [
    { lane: "gutenberg", trainedReports: 1, growthBytes: 44 * MIB },
    { lane: "wikipedia", trainedReports: 2, growthBytes: 400 * MIB },
    { lane: "code", trainedReports: 50, growthBytes: 10 * MIB }
  ];
  assert.deepEqual(orderLanesByValue(lanes, batches), ["dolly", "code", "gutenberg", "wikipedia"]);
});

test("lane ordering: starvation bound rescues a lane value ordering would starve", () => {
  // Live failure shape: code value/B higher and rising, wikipedia low.
  // Simulate lanes=1 selection (first lane each round) for 200 rounds.
  const lanes = ["gutenberg", "dolly", "code", "oasst", "wikipedia"];
  const batches = lanes.map(lane => ({ lane, trainedReports: 1, growthBytes: 10 * MIB }));
  const yieldPerBatch = { gutenberg: [1, 40 * MIB], dolly: [8, 5 * MIB], code: [50, 2 * MIB], oasst: [8, 6 * MIB], wikipedia: [20, 400 * MIB] };
  const lastRunAt = new Map(lanes.map(lane => [lane, batches.length - 1]));
  let maxGap = 0;
  for (let round = 0; round < 200; round++) {
    const [lane] = orderLanesByValue(lanes, batches);
    const [reports, growthBytes] = yieldPerBatch[lane];
    batches.push({ lane, trainedReports: reports, growthBytes });
    maxGap = Math.max(maxGap, batches.length - 1 - lastRunAt.get(lane));
    lastRunAt.set(lane, batches.length - 1);
  }
  const counts = Object.fromEntries(lanes.map(lane => [lane, batches.filter(batch => batch.lane === lane).length]));
  // Every lane keeps running (wikipedia included) and no gap exceeds the
  // documented bound: starvationBound (= lanes.length) + lanes.length - 1.
  for (const lane of lanes) assert.ok(counts[lane] >= 15, `${lane} ran only ${counts[lane]} times: ${JSON.stringify(counts)}`);
  assert.ok(maxGap <= lanes.length + lanes.length - 1, `max gap ${maxGap}`);
  // Value still wins inside the bound: code runs most.
  assert.equal(Math.max(...Object.values(counts)), counts.code);
});

test("lane ordering: most-starved lane outranks value, unexplored first", () => {
  const lanes = ["code", "wikipedia", "dolly"];
  const batches = [
    { lane: "wikipedia", trainedReports: 1, growthBytes: 400 * MIB },
    { lane: "code", trainedReports: 50, growthBytes: MIB },
    { lane: "code", trainedReports: 50, growthBytes: MIB },
    { lane: "code", trainedReports: 50, growthBytes: MIB }
  ];
  // dolly unexplored (infinitely starved), wikipedia staleness 3 >= bound 3,
  // code staleness 0 despite by far the best value.
  assert.deepEqual(orderLanesByValue(lanes, batches), ["dolly", "wikipedia", "code"]);
  // A larger explicit bound restores pure value order for explored lanes.
  assert.deepEqual(orderLanesByValue(lanes, batches, { starvationBound: 99 }), ["dolly", "code", "wikipedia"]);
});

test("stratified offsets spread across the whole dump", () => {
  const offsets = Array.from({ length: 1000 }, (_, i) => i * 1000);
  const picked = stratifiedBlockOffsets(offsets, 10);
  assert.equal(picked.length, 10);
  assert.ok(picked[0] < 100_000 && picked[9] > 900_000);
  assert.deepEqual(stratifiedBlockOffsets(offsets, 2000), offsets);
  assert.deepEqual(stratifiedBlockOffsets([], 5), []);
});

test("witness sampling is deterministic and rate-bounded", () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ id: `witness-${i}` }));
  const a = sampleByIdentity(items, 0.1);
  const b = sampleByIdentity(items, 0.1);
  assert.deepEqual(a, b);
  assert.ok(a.length > 50 && a.length < 200);
  assert.equal(sampleByIdentity(items, 1).length, 1000);
  assert.equal(sampleByIdentity(items, 0).length, 0);
});

test("dedupe, interner, commit queue", async () => {
  assert.deepEqual(dedupeByKey([{ id: 1 }, { id: 1 }, { id: 2 }], item => item.id).map(item => item.id), [1, 2]);
  const interner = createStringInterner(2);
  assert.equal(interner.intern("label"), interner.intern("label"));
  const queue = createCommitQueue();
  const order = [];
  await Promise.all([1, 2, 3].map(n => queue.commit(async () => { order.push(n); })));
  assert.deepEqual(order, [1, 2, 3]);
  await assert.rejects(queue.commit(async () => { throw new Error("boom"); }), /boom/u);
  assert.equal(await queue.commit(async () => "after-failure"), "after-failure");
});
