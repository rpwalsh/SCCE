// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import assert from "node:assert/strict";
import test from "node:test";
import { isTransactionConflict, runLaneRound, withTransactionConflictRetry } from "./lane-execution.mjs";

const tick = () => new Promise(resolve => setImmediate(resolve));

test("lane round: sibling settles before failure propagates, pool closes last", async () => {
  // Live race shape: code lane fails fast, wikipedia sibling still training
  // on the shared pool. Promise.all rejected immediately and the builder's
  // finally closed the pool under the sibling.
  const events = [];
  let poolClosed = false;
  const sibling = async () => {
    for (let i = 0; i < 5; i++) await tick();
    if (poolClosed) throw new Error("Cannot use a pool after calling end on the pool");
    events.push("sibling-committed");
    return { progressed: true };
  };
  let thrown;
  try {
    const { outcomes, firstFailure } = await runLaneRound([
      { lane: "code", run: async () => { await tick(); events.push("code-failed"); throw new Error("deadlock detected"); } },
      { lane: "wikipedia", run: sibling }
    ]);
    assert.equal(outcomes[1].status, "fulfilled");
    if (firstFailure) throw firstFailure.error;
  } catch (error) {
    thrown = error;
  } finally {
    poolClosed = true;
    events.push("pool-closed");
  }
  assert.equal(thrown.message, "deadlock detected");
  assert.deepEqual(events, ["code-failed", "sibling-committed", "pool-closed"]);
});

test("lane round: earliest failure preserved over later failure and sibling success", async () => {
  const first = new Error("first failure");
  first.laneFailure = { lane: "code", message: "first failure" };
  const { outcomes, firstFailure } = await runLaneRound([
    { lane: "code", run: async () => { await tick(); throw first; } },
    { lane: "wikipedia", run: async () => { await tick(); await tick(); return { progressed: true }; } },
    { lane: "dolly", run: async () => { await tick(); await tick(); await tick(); throw new Error("later failure"); } }
  ]);
  assert.equal(firstFailure.lane, "code");
  assert.equal(firstFailure.error, first);
  assert.equal(firstFailure.error.laneFailure.lane, "code");
  assert.deepEqual(outcomes.map(outcome => outcome.status), ["rejected", "fulfilled", "rejected"]);
});

test("lane round: all fulfilled yields no failure, declared order kept", async () => {
  const { outcomes, firstFailure } = await runLaneRound([
    { lane: "slow", run: async () => { await tick(); await tick(); return 1; } },
    { lane: "fast", run: async () => 2 }
  ]);
  assert.equal(firstFailure, undefined);
  assert.deepEqual(outcomes.map(outcome => [outcome.lane, outcome.value]), [["slow", 1], ["fast", 2]]);
});

test("transaction conflict classification: deadlock/serialization only", () => {
  assert.equal(isTransactionConflict(Object.assign(new Error("deadlock detected"), { code: "40P01" })), true);
  assert.equal(isTransactionConflict(Object.assign(new Error("could not serialize access due to concurrent update"), { code: "40001" })), true);
  assert.equal(isTransactionConflict(new Error("deadlock detected")), true); // code lost in wrapping
  assert.equal(isTransactionConflict(Object.assign(new Error("duplicate key"), { code: "23505" })), false);
  assert.equal(isTransactionConflict(new Error("Cannot use a pool after calling end on the pool")), false);
  assert.equal(isTransactionConflict(undefined), false);
});

test("deadlock retry: succeeds after victim rollback, backoff bounded and jittered", async () => {
  const delays = [];
  let calls = 0;
  const result = await withTransactionConflictRetry(async attempt => {
    calls++;
    assert.equal(attempt, calls - 1);
    if (calls < 3) throw Object.assign(new Error("deadlock detected"), { code: "40P01" });
    return "committed";
  }, { attempts: 5, baseDelayMs: 500, maxDelayMs: 10_000, random: () => 0.5, sleep: async ms => { delays.push(ms); } });
  assert.equal(result, "committed");
  assert.equal(calls, 3);
  assert.deepEqual(delays, [250, 500]); // full jitter: random * min(cap, base * 2^attempt)
});

test("deadlock retry: non-conflict errors and exhausted attempts propagate", async () => {
  let calls = 0;
  await assert.rejects(withTransactionConflictRetry(async () => {
    calls++;
    throw new Error("corpus source did not train");
  }, { sleep: async () => {} }), /did not train/u);
  assert.equal(calls, 1);

  calls = 0;
  await assert.rejects(withTransactionConflictRetry(async () => {
    calls++;
    throw Object.assign(new Error("deadlock detected"), { code: "40P01" });
  }, { attempts: 3, sleep: async () => {} }), /deadlock detected/u);
  assert.equal(calls, 3);
});
