// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHasher } from "../primitives.js";
import {
  compileSourceInductionWindows, dedupeAggregatePatterns,
  ngramObservationsSkipped, sampleWitnesses
} from "../source-window-induction.js";

afterEach(() => { vi.unstubAllEnvs(); });

const documents = [{
  id: "doc.1",
  text: "The cat sat on the mat. The dog ran in the yard. ".repeat(30)
}];

describe("fit-once / apply-frozen induction (item 1)", () => {
  it("fits one model and covers every window frozen thereafter", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const commits: Array<{ frozen: boolean; modelId: string }> = [];
    const products = compileSourceInductionWindows({
      documents, hasher: createHasher(), fitOnce: true,
      onBatchCommitted: commit => commits.push(commit)
    });
    expect(products.models).toHaveLength(1);
    expect(products.coverage.complete).toBe(true);
    expect(products.coverage.coveredUtf16Length).toBe(documents[0]!.text.length);
    expect(products.coverage.fitOnce?.fittedBatches).toBe(1);
    expect(products.coverage.fitOnce?.frozenWindows).toBeGreaterThan(0);
    expect(commits.length).toBeGreaterThan(1);
    expect(commits[0]!.frozen).toBe(false);
    expect(commits.slice(1).every(commit => commit.frozen && commit.modelId === products.models[0]!.id)).toBe(true);
  });

  it("fit-once coverage never claims the frozen remainder was learned", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const products = compileSourceInductionWindows({ documents, hasher: createHasher(), fitOnce: true });
    expect(products.coverage.inductedBatches).toBe(1);
    expect(products.coverage.inductedUtf16Length).toBeLessThan(products.coverage.coveredUtf16Length);
    expect(products.coverage.frozenUtf16Length).toBeGreaterThan(0);
    expect(products.coverage.inductedUtf16Length + products.coverage.frozenUtf16Length)
      .toBe(products.coverage.coveredUtf16Length);
    expect(products.coverage.fitOnce?.frozenUtf16Length).toBe(products.coverage.frozenUtf16Length);
  });
});

describe("per-batch induction is the default (fitOnce regression)", () => {
  const UNIQUE = "xylophonequasar";
  const lateTermDocuments = [{
    id: "doc.late",
    text: "The river flows through the valley and the fields beyond. ".repeat(18)
      + `The ${UNIQUE} glows brightly over the quiet hills tonight. `.repeat(6)
  }];

  it("a term appearing only in a later batch is learned with fitOnce off (the default)", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const commits: Array<{ frozen: boolean }> = [];
    const products = compileSourceInductionWindows({
      documents: lateTermDocuments, hasher: createHasher(),
      onBatchCommitted: commit => commits.push(commit)
    });
    expect(products.models.length).toBeGreaterThan(1);
    expect(commits.length).toBe(products.models.length);
    expect(commits.every(commit => commit.frozen === false)).toBe(true);
    expect(products.coverage.fitOnce).toBeUndefined();
    expect(products.coverage.frozenUtf16Length).toBe(0);
    expect(products.coverage.inductedUtf16Length).toBe(products.coverage.coveredUtf16Length);
    expect(products.coverage.inductedBatches).toBe(products.models.length);
    // The unique term is in a later batch's learned representation, not the first's.
    const serialized = products.models.map(model => JSON.stringify(model));
    expect(serialized[0]).not.toContain(UNIQUE);
    expect(serialized.slice(1).some(text => text.includes(UNIQUE))).toBe(true);
  });

  it("explicit fitOnce: false inducts every batch exactly like the default", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const products = compileSourceInductionWindows({ documents: lateTermDocuments, hasher: createHasher(), fitOnce: false });
    expect(products.models.length).toBeGreaterThan(1);
    expect(products.coverage.inductedUtf16Length).toBe(products.coverage.coveredUtf16Length);
  });

  it("fitOnce on: the late term is NOT learned, and coverage says so", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const products = compileSourceInductionWindows({ documents: lateTermDocuments, hasher: createHasher(), fitOnce: true });
    expect(products.models).toHaveLength(1);
    expect(JSON.stringify(products.models[0])).not.toContain(UNIQUE);
    expect(products.coverage.inductedUtf16Length).toBeLessThan(products.coverage.coveredUtf16Length);
    expect(products.coverage.frozenUtf16Length).toBeGreaterThan(0);
  });

  it("multi-batch, multi-document: the second document's material is learned end to end", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const docs = [
      { id: "doc.first", text: "Apples fall from the orchard trees in the autumn wind. ".repeat(10) },
      { id: "doc.second", text: `The ${UNIQUE} appears only in this second document here. `.repeat(8) }
    ];
    const products = compileSourceInductionWindows({ documents: docs, hasher: createHasher() });
    expect(products.coverage.coveredUtf16Length).toBe(docs.reduce((total, doc) => total + doc.text.length, 0));
    expect(products.coverage.inductedUtf16Length).toBe(products.coverage.coveredUtf16Length);
    expect(products.models.map(model => JSON.stringify(model)).some(text => text.includes(UNIQUE))).toBe(true);
  });
});

describe("aggregate dedupe / witness sampling / KN / ngram gates (items 3-6)", () => {
  it("dedupes identical aggregate patterns keeping max support and evidence union", () => {
    const deduped = dedupeAggregatePatterns([
      { id: "p1", profileId: "a", patternKind: "syntax", support: 2, patternJson: { x: 1 }, evidenceIds: ["e1"] },
      { id: "p2", profileId: "a", patternKind: "syntax", support: 5, patternJson: { x: 1 }, evidenceIds: ["e2"] },
      { id: "p3", profileId: "a", patternKind: "syntax", support: 1, patternJson: { x: 2 }, evidenceIds: [] }
    ]);
    expect(deduped).toHaveLength(2);
    expect(deduped[0]!.support).toBe(5);
    expect(deduped[0]!.evidenceIds).toEqual(["e1", "e2"]);
  });

  it("witness sampling is deterministic", () => {
    const witnesses = Array.from({ length: 500 }, (_, i) => ({ id: `w-${i}` }));
    expect(sampleWitnesses(witnesses, 0.2)).toEqual(sampleWitnesses(witnesses, 0.2));
    expect(sampleWitnesses(witnesses, 1)).toHaveLength(500);
    expect(sampleWitnesses(witnesses, 0)).toHaveLength(0);
  });

  it("ngram observation skip is unconditional (single KN is fit-once, tested in language-training-batch)", () => {
    expect(ngramObservationsSkipped()).toBe(true);
  });
});
