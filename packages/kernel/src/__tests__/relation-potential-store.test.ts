// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { fitRelationPotential, type RelationPotentialExample, type RelationPotentialFeatures } from "../relation-potential.js";
import {
  createInMemoryRelationPotentialModelStore,
  validateRelationPotentialAgainstIdentity,
  type RelationPotentialArtifactRecord,
  type RelationPotentialHoldoutRow
} from "../relation-potential-lifecycle.js";

function features(provenance: number, sourceAgreement: number): RelationPotentialFeatures {
  return {
    compatibility: 0.5,
    provenance,
    temporalFit: 1,
    modalityAgreement: 0,
    recurrence: 0,
    utility: 0.5,
    sourceAgreement,
    contradiction: 0
  };
}

function rows(prefix: string, count: number, positive: boolean): RelationPotentialExample[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${positive ? "p" : "n"}${index}`,
    features: positive ? features(0.9, 0.9) : features(0.1, 0.1),
    label: positive ? 1 : 0
  }));
}

function fittedRecord(tag: string, createdAt: number): RelationPotentialArtifactRecord {
  const datasets = {
    coefficientTraining: [...rows(`${tag}t`, 30, true), ...rows(`${tag}t`, 30, false)],
    calibrationFit: [...rows(`${tag}c`, 15, true), ...rows(`${tag}c`, 15, false)],
    evaluationHoldout: [...rows(`${tag}h`, 15, true), ...rows(`${tag}h`, 15, false)]
  };
  const model = fitRelationPotential(datasets, { iterations: 2000 });
  const holdout: RelationPotentialHoldoutRow[] = datasets.evaluationHoldout.map(row => ({ ...row, baseTransitionWeight: 0.4 }));
  const validation = validateRelationPotentialAgainstIdentity(model, holdout, model.datasetHash, 0.5);
  expect(validation.beatsIdentity).toBe(true);
  return {
    modelId: model.modelId,
    model,
    lifecycle: "validated",
    validation,
    trainingWindow: { edgeCount: 120 },
    createdAt
  };
}

describe("createInMemoryRelationPotentialModelStore", () => {
  it("returns nothing promoted before any promotion, however many artifacts are stored", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const record = fittedRecord("a", 100);
    await store.put(record);
    expect(await store.read(record.modelId)).toMatchObject({ lifecycle: "validated" });
    expect(await store.readPromoted()).toBeUndefined();
    expect(await store.list()).toHaveLength(1);
  });

  it("promote writes the single active record the read side returns, and demotes the previous one", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const first = fittedRecord("a", 100);
    const second = fittedRecord("b", 200);
    await store.put(first);
    await store.put(second);
    await store.promote({ modelId: first.modelId });
    expect(await store.readPromoted()).toMatchObject({ modelId: first.modelId, lifecycle: "promoted" });
    await store.promote({ modelId: second.modelId, expectedCurrentModelId: first.modelId });
    const promoted = await store.readPromoted();
    expect(promoted?.modelId).toBe(second.modelId);
    expect(promoted?.model.modelId).toBe(second.modelId);
    expect(await store.read(first.modelId)).toMatchObject({ lifecycle: "validated" });
    const listed = await store.list();
    expect(listed.filter(row => row.lifecycle === "promoted")).toHaveLength(1);
  });

  it("refuses to promote an artifact that was never stored", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    await expect(store.promote({ modelId: "relation-potential:missing" })).rejects.toThrow(/not stored; promotion refused/u);
  });

  it("refuses to promote a merely fitted artifact", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const record = { ...fittedRecord("a", 100), lifecycle: "fitted" as const };
    await store.put(record);
    await expect(store.promote({ modelId: record.modelId })).rejects.toThrow(/only a validated artifact may be promoted/u);
    expect(await store.readPromoted()).toBeUndefined();
  });

  it("refuses to promote a validated artifact whose validation lost to identity", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const base = fittedRecord("a", 100);
    const record: RelationPotentialArtifactRecord = {
      ...base,
      validation: { ...base.validation!, beatsIdentity: false }
    };
    await store.put(record);
    await expect(store.promote({ modelId: record.modelId })).rejects.toThrow(/did not beat identity/u);
  });

  it("refuses promotion when the expected current artifact does not match", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const first = fittedRecord("a", 100);
    const second = fittedRecord("b", 200);
    await store.put(first);
    await store.put(second);
    await store.promote({ modelId: first.modelId });
    await expect(store.promote({ modelId: second.modelId, expectedCurrentModelId: "relation-potential:other" }))
      .rejects.toThrow(/active artifact is/u);
    expect((await store.readPromoted())?.modelId).toBe(first.modelId);
  });

  it("refuses a record whose id does not match its frozen model", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const record = fittedRecord("a", 100);
    await expect(store.put({ ...record, modelId: "relation-potential:forged" }))
      .rejects.toThrow(/modelId must match the frozen model/u);
    expect(await store.list()).toHaveLength(0);
  });

  it("refuses a record carrying a tampered model", async () => {
    const store = createInMemoryRelationPotentialModelStore();
    const record = fittedRecord("a", 100);
    const tampered = {
      ...record,
      model: { ...record.model, coefficients: { ...record.model.coefficients, provenance: 99 } }
    };
    await expect(store.put(tampered)).rejects.toThrow(/nonnegative|modelId does not match/u);
    expect(await store.list()).toHaveLength(0);
  });
});
