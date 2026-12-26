// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Parallel lane execution semantics for the multicorpus builder.
 *
 * Lanes share one storage pool and one build state. The round runner is
 * therefore allSettled, never Promise.all: Promise.all rejects the moment
 * the first lane fails, the builder's failure path then closes the shared
 * pool in its finally block while a sibling lane is still training, and
 * the sibling dies with "Cannot use a pool after calling end on the pool"
 * -- masking the real first failure and abandoning the sibling's partial
 * growth uncommitted (observed live at --parallel-lanes 2). A round is
 * only over when every lane has settled; the earliest failure is the one
 * preserved and rethrown by the caller, after sibling commits have landed.
 */
export async function runLaneRound(entries) {
  let firstFailure;
  const outcomes = await Promise.all(entries.map(async ({ lane, run }) => {
    try {
      return { lane, status: "fulfilled", value: await run() };
    } catch (error) {
      // Recorded synchronously in settle order, so the earliest failure
      // wins even if a later lane also fails or a sibling succeeds after.
      firstFailure ??= { lane, error };
      return { lane, status: "rejected", error };
    }
  }));
  return { outcomes, firstFailure };
}

/**
 * Postgres transaction conflicts that are safe to retry wholesale:
 * 40P01 deadlock_detected and 40001 serialization_failure. The server has
 * already rolled the victim transaction back in full, so no partial write
 * from the failed attempt survives; what survives is earlier committed
 * per-source checkpoints, which lane training replays idempotently by
 * design (the same property crash-resume relies on: state cursor and
 * reports only advance on a committed batch).
 */
export function isTransactionConflict(error) {
  if (error?.code === "40P01" || error?.code === "40001") return true;
  const message = String(error?.message ?? error ?? "");
  return /deadlock detected|could not serialize access/iu.test(message);
}

/**
 * Bounded retry with exponential backoff and full jitter for transaction
 * conflicts only; every other error propagates on first sight. Why retry
 * rather than a global lock order or serializing lane writes: a training
 * transaction touches dozens of tables (patterns, units, witnesses,
 * labels, revision row) with content-derived row sets acquired through
 * many call sites and ~92 ON CONFLICT upserts, so no total order exists
 * short of serializing the lanes -- which would delete the parallelism
 * --parallel-lanes exists for, since CPU induction and DB writes are
 * interleaved inside each lane operation and cannot be split at this
 * layer. Deadlock detection plus bounded retry of an idempotent batch is
 * the standard Postgres answer; deterministic ORDER BY on the multi-row
 * FOR UPDATE label-join path (postgres.ts) lowers the collision rate, and
 * jitter keeps the two lanes from re-colliding in lockstep.
 */
export async function withTransactionConflictRetry(operation, {
  attempts = 5,
  baseDelayMs = 500,
  maxDelayMs = 10_000,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  random = Math.random,
  onRetry
} = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt + 1 >= attempts || !isTransactionConflict(error)) throw error;
      const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const delayMs = Math.floor(random() * ceiling);
      onRetry?.({ attempt: attempt + 1, attempts, delayMs, error });
      await sleep(delayMs);
    }
  }
}
