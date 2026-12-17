// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Corpus-mutation regression (acceptance behaviour 19), unit level.
// Historical scar: corpus mutation 2026-09-04..05 dropped the sealed score
// 168 -> 153 via defects this shape of test would have caught. This test
// drives the real supersession semantics in the built kernel
// (temporal-interval-algebra) with fixture corpus versions: mutate the
// corpus fact, and current belief must reflect the mutation while stale
// evidence stops being authoritative and as-of history still reconstructs.
//
// Scope honesty: this is NOT the end-to-end ingest -> mutate -> re-query
// test (that needs PostgreSQL + training and remains uncovered in
// docs/ACCEPTANCE_SUITE.md). It pins the supersession contract the
// end-to-end path depends on, with no training and no database.
//
// Run: pnpm build && node --test tools/corpus-mutation-regression.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
let kernel;
try {
  kernel = await import("../packages/kernel/dist/temporal-interval-algebra.js");
} catch {
  throw new Error("packages/kernel/dist not built; run `pnpm build` first");
}
const { recordTimelineFact, supersedeTimelineFact, beliefsAsOf } = kernel;

async function fixtureFact(name, id) {
  const text = await readFile(join(here, "fixtures/corpus-mutation", name), "utf8");
  const field = key => text.match(new RegExp(`^${key}: (.+)$`, "mu"))?.[1];
  const subjectId = field("subject");
  const value = field("fact");
  const recordedAt = Number(field("recorded"));
  assert.ok(subjectId && value && Number.isFinite(recordedAt), `${name} fixture is malformed`);
  return { id, subjectId, value, recordedAt, interval: { start: recordedAt, end: recordedAt + 100_000 } };
}

test("mutated corpus fact supersedes stale evidence; history still reconstructs", async () => {
  const v1 = await fixtureFact("fact-v1.md", "fact-v1");
  const v2 = await fixtureFact("fact-v2.md", "fact-v2");
  assert.equal(v1.subjectId, v2.subjectId);
  assert.notEqual(v1.value, v2.value, "fixtures must actually mutate the fact");

  let facts = recordTimelineFact([], v1);
  assert.deepEqual(beliefsAsOf(facts, v1.subjectId, 1500).map(f => f.value), [v1.value]);

  // Corpus mutates: v2 is recorded and supersedes v1 at its recorded time.
  facts = recordTimelineFact(facts, v2);
  facts = supersedeTimelineFact(facts, { oldFactId: v1.id, newFactId: v2.id, supersededAt: v2.recordedAt });

  // Current belief reflects the mutation; stale evidence is not authoritative.
  assert.deepEqual(beliefsAsOf(facts, v1.subjectId, 3000).map(f => f.value), [v2.value]);
  // As-of before the mutation, the original belief still reconstructs.
  assert.deepEqual(beliefsAsOf(facts, v1.subjectId, 1500).map(f => f.value), [v1.value]);
  // The old fact is stamped, not deleted or rewritten.
  const old = facts.find(f => f.id === v1.id);
  assert.equal(old.value, v1.value);
  assert.equal(old.supersededByFactId, v2.id);
});

test("stale evidence cannot be re-superseded or superseded by an unrecorded fact", async () => {
  const v1 = await fixtureFact("fact-v1.md", "fact-v1");
  const v2 = await fixtureFact("fact-v2.md", "fact-v2");
  let facts = recordTimelineFact(recordTimelineFact([], v1), v2);
  facts = supersedeTimelineFact(facts, { oldFactId: v1.id, newFactId: v2.id, supersededAt: v2.recordedAt });
  assert.throws(
    () => supersedeTimelineFact(facts, { oldFactId: v1.id, newFactId: v2.id, supersededAt: 3000 }),
    /already superseded/u
  );
  assert.throws(
    () => supersedeTimelineFact(facts, { oldFactId: v2.id, newFactId: "never-recorded", supersededAt: 3000 }),
    /must already be recorded/u
  );
});
