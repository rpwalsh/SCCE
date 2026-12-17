// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHasher } from "../primitives.js";
import {
  compileSourceInductionWindows, dedupeAggregatePatterns, knSingleModelEnabled,
  ngramObservationsSkipped, sampleWitnesses, selectSingleKnModel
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

  it("fit-once is the only mode", () => {
    vi.stubEnv("SCCE_INDUCTION_CHAR_BUDGET", "400");
    vi.stubEnv("SCCE_INDUCTION_DOC_CHAR_CAP", "200");
    const products = compileSourceInductionWindows({ documents, hasher: createHasher() });
    expect(products.models).toHaveLength(1);
    expect(products.coverage.fitOnce).toBeDefined();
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

  it("single KN model selection and ngram skip are unconditional", () => {
    expect(knSingleModelEnabled()).toBe(true);
    expect(ngramObservationsSkipped()).toBe(true);
    expect(selectSingleKnModel([
      { id: "m1", trainingSymbols: 100 }, { id: "m2", trainingSymbols: 900 }, { id: "m3", trainingSymbols: 5 }
    ]).map(model => model.id)).toEqual(["m2"]);
  });
});
