// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { assertWorkerReservationFits, brainInitializationUsage, classifyInitializationAttempt, isEnvironmentalFailure, parseSupervisorArguments } from "./run-brain-initialization.mjs";

test("the supervisor publishes a blind-run usage contract", () => {
  const usage = brainInitializationUsage();
  assert.match(usage, /--fresh-config/u);
  assert.match(usage, /--output-config/u);
  assert.match(usage, /--checkpoint-smoke-out/u);
  assert.match(usage, /--lexical-manifest-hash/u);
  assert.match(usage, /owns --resume/u);
});

test("the supervisor forwards pinned lexical resources through the same builder", () => {
  const manifestHash = `sha256_${"b".repeat(64)}`;
  const parsed = parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json",
    "--lexical-manifest", "offline/lexical.json", "--lexical-manifest-hash", manifestHash
  ]);
  assert.deepEqual(parsed.builderArgs.slice(4, 8), ["--lexical-manifest", "offline/lexical.json", "--lexical-manifest-hash", manifestHash]);
});

test("the initialization supervisor owns resume and preserves builder arguments", () => {
  const parsed = parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json", "--target-bytes", "2000000000",
    "--node-heap-mb", "6144", "--max-restarts", "7", "--checkpoint-smoke-out", ".scce/smoke.json"
  ], "C:/workspace/scce");
  assert.equal(parsed.nodeHeapMb, 6144);
  assert.equal(parsed.maxRestarts, 7);
  assert.equal(parsed.checkpointSmokeOut, path.resolve("C:/workspace/scce", ".scce/smoke.json"));
  assert.equal(parsed.statePath, path.resolve("C:/workspace/scce", ".scce/brain.json.build-state.json"));
  assert.deepEqual(parsed.builderArgs.slice(-2), ["--heap-checkpoint-mb", "5222"]);
  assert.deepEqual(parsed.builderArgs.slice(4, 6), ["--target-bytes", "2000000000"]);
  assert.throws(() => parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json", "--resume"
  ]), /owns --resume/u);
});

test("the heap safety checkpoint must fit below the supervised Node heap", () => {
  const parsed = parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json",
    "--node-heap-mb", "6144", "--heap-checkpoint-mb", "5000"
  ], "C:/workspace/scce");
  assert.equal(parsed.builderArgs.at(-1), "5000");
  assert.throws(() => parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json",
    "--node-heap-mb", "6144", "--heap-checkpoint-mb", "7168"
  ]), /must be smaller/u);
});

test("the supervisor retries only unfinished states without durable SCCE failures", () => {
  assert.deepEqual(classifyInitializationAttempt({ state: { status: "complete" }, exitCode: 0 }),
    { action: "complete", reason: "brain_complete" });
  assert.deepEqual(classifyInitializationAttempt({ state: { status: "building" }, exitCode: 1 }),
    { action: "retry", reason: "external_exit:1" });
  assert.deepEqual(classifyInitializationAttempt({ state: { status: "building", lastFailure: { message: "bad source" } }, exitCode: 1 }),
    { action: "fail", reason: "durable_sccE_failure" });
  assert.deepEqual(classifyInitializationAttempt({ state: { status: "building" }, exitCode: 1, stoppedByUser: true }),
    { action: "stop", reason: "user_interrupt" });
});

test("supervisor heap default is machine-sized, not hardcoded 6144", () => {
  const parsed = parseSupervisorArguments(
    ["--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json"],
    "/tmp/scce", { totalBytes: 8 * 1024 * 1024 * 1024, availableBytes: 4 * 1024 ** 3, cpus: 4 });
  assert.equal(parsed.nodeHeapMb, 3072);
  assert.deepEqual(parsed.builderArgs.slice(-2), ["--heap-checkpoint-mb", "2611"]);
});

test("environmental durable failures resume; corpus failures still stop", () => {
  const env = { status: "building", lastFailure: { lane: "gutenberg", message: "source induction workers lack declared physical memory headroom" } };
  assert.equal(isEnvironmentalFailure(env.lastFailure), true);
  assert.deepEqual(classifyInitializationAttempt({ state: env, exitCode: 1 }),
    { action: "retry", reason: "environmental_failure:gutenberg" });
  assert.equal(isEnvironmentalFailure({ message: "bad source" }), false);
});

test("worker reservation preflight names the exact required RSS cap", () => {
  const args = ["--source-workers", "2", "--source-worker-heap-mb", "512", "--max-node-rss-bytes", "3500000000"];
  assert.throws(() => assertWorkerReservationFits(args, 3072), /raise --max-node-rss-bytes to at least \d+/u);
  const required = assertWorkerReservationFits(
    ["--source-workers", "2", "--source-worker-heap-mb", "384", "--max-node-rss-bytes", "4600000000"], 3072);
  assert.ok(required > 4_000_000_000 && required < 4_600_000_000);
  assert.throws(() => parseSupervisorArguments([
    "--fresh-config", ".scce/brain.json", "--receipt", ".scce/receipt.json", "--node-heap-mb", "3072", ...args
  ], "/tmp/scce"), /reservation does not fit/u);
});
