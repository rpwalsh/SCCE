// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  atemporalGraphTemporalScope,
  createInMemoryRelationPotentialModelStore,
  describeRelationPotentialCapability,
  scoreGraphEdgesWithRelationPotential,
  validateRelationPotentialAgainstIdentity,
  type GraphEdge,
  type ScceStorage
} from "@scce/kernel";
import { fitRelationPotentialFromGraph } from "../relation-potential-training.js";

/**
 * A graph whose corroboration is the only class signal: positives carry evidence from two source versions,
 * negatives from exactly one, and every edge shares weight and alpha, so the identity ordering (weight * alpha)
 * is a constant tie the fitted model must beat on ordering, not just on Brier.
 */
function fixtureStorage(perClass: number): { storage: ScceStorage; edges: GraphEdge[] } {
  const edges: GraphEdge[] = [];
  const versionByEvidence = new Map<string, string>();
  const edge = (index: number, positive: boolean): GraphEdge => {
    const evidenceIds = positive
      ? [`evidence.p${index}.a`, `evidence.p${index}.b`]
      : [`evidence.n${index}.a`];
    if (positive) {
      versionByEvidence.set(`evidence.p${index}.a`, `version.p${index}.a`);
      versionByEvidence.set(`evidence.p${index}.b`, `version.p${index}.b`);
    } else {
      versionByEvidence.set(`evidence.n${index}.a`, `version.n${index}.a`);
    }
    return {
      id: `edge.${positive ? "p" : "n"}${index}`,
      source: `node.source.${positive ? "p" : "n"}${index}`,
      target: `node.target.${positive ? "p" : "n"}${index}`,
      relationId: "relation.corroborates",
      alpha: 0.6,
      weight: 1.2,
      temporalScope: atemporalGraphTemporalScope(),
      evidenceIds,
      createdAt: 1_000,
      updatedAt: 1_000,
      metadata: {}
    } as GraphEdge;
  };
  for (let index = 0; index < perClass; index++) edges.push(edge(index, true), edge(index, false));
  const storage = {
    graph: {
      listEdgePage: async ({ limit, offset }: { limit: number; offset: number }) => edges.slice(offset, offset + limit)
    },
    evidence: {
      getEvidenceSourceVersions: async (ids: readonly string[]) =>
        ids.map(id => ({ id, sourceVersionId: versionByEvidence.get(id)! })).filter(row => row.sourceVersionId)
    }
  } as unknown as ScceStorage;
  return { storage, edges };
}

describe("fitRelationPotentialFromGraph end to end", () => {
  it("fits from the graph's own corroboration, validates against identity, promotes, and the read side returns it", async () => {
    const { storage, edges } = fixtureStorage(45);
    const report = await fitRelationPotentialFromGraph({ storage });
    expect(report.edgeCount).toBe(90);
    expect(report.labelledCount).toBe(90);
    expect(report.positiveCount).toBe(45);
    expect(report.datasetCounts.coefficientTraining).toBeGreaterThanOrEqual(8);
    expect(report.datasetCounts.calibrationFit).toBeGreaterThanOrEqual(8);
    expect(report.datasetCounts.evaluationHoldout).toBeGreaterThanOrEqual(8);
    const model = report.model;
    expect(model).not.toBeNull();
    expect(model!.coefficients.provenance).toBeGreaterThan(0);
    expect(model!.coefficients.sourceAgreement).toBeGreaterThan(0);

    const validation = validateRelationPotentialAgainstIdentity(model!, report.holdout, model!.datasetHash, report.fittedPriorEstimate);
    expect(validation.identityTransitionOrderingAuroc).toBe(0.5);
    expect(validation.scoredTransitionOrderingAuroc).toBeGreaterThan(0.5);
    expect(validation.beatsIdentity).toBe(true);

    const store = createInMemoryRelationPotentialModelStore();
    await store.put({
      modelId: model!.modelId,
      model: model!,
      lifecycle: validation.beatsIdentity ? "validated" : "rejected",
      validation,
      trainingWindow: { edgeCount: report.edgeCount, labelledCount: report.labelledCount },
      createdAt: 2_000
    });
    // Stored and validated is not yet production: the read side stays inert until promotion.
    expect(await store.readPromoted()).toBeUndefined();
    expect(describeRelationPotentialCapability({ artifact: "validated" }).status).toBe("inert_unconfigured");

    await store.promote({ modelId: model!.modelId });
    const promoted = await store.readPromoted();
    expect(promoted?.modelId).toBe(model!.modelId);
    const capability = describeRelationPotentialCapability({ artifact: "promoted", record: promoted });
    expect(capability.status).toBe("active");
    expect(capability.artifactId).toBe(model!.modelId);

    // The promoted model changes downstream transition weights versus the identity branch, which would
    // leave every alpha untouched: corroborated edges keep more alpha than single-source edges.
    const positive = edges.find(candidate => candidate.id === "edge.p0")!;
    const negative = edges.find(candidate => candidate.id === "edge.n0")!;
    const scored = scoreGraphEdgesWithRelationPotential(model!, [positive, negative], { snapshotTime: 1_000 });
    const scoredPositive = scored.edges.find(candidate => candidate.id === positive.id)!;
    const scoredNegative = scored.edges.find(candidate => candidate.id === negative.id)!;
    expect(scoredPositive.alpha).toBeLessThan(positive.alpha);
    expect(scoredPositive.alpha).toBeGreaterThan(scoredNegative.alpha);
    expect(scored.audit.find(row => row.edgeId === positive.id)?.modelId).toBe(model!.modelId);
  });

  it("fits nothing from an empty graph and says why", async () => {
    const storage = {
      graph: { listEdgePage: async () => [] },
      evidence: { getEvidenceSourceVersions: async () => [] }
    } as unknown as ScceStorage;
    const report = await fitRelationPotentialFromGraph({ storage });
    expect(report.model).toBeNull();
    expect(report.edgeCount).toBe(0);
    expect(report.skipped).toContain("no graph edges");
  });

  it("fits nothing when every labelled edge carries a single class", async () => {
    const singleClassEdges: GraphEdge[] = [];
    const versionByEvidence = new Map<string, string>();
    for (let index = 0; index < 30; index++) {
      versionByEvidence.set(`evidence.s${index}`, `version.s${index}`);
      singleClassEdges.push({
        id: `edge.s${index}`,
        source: `node.source.s${index}`,
        target: `node.target.s${index}`,
        relationId: "relation.corroborates",
        alpha: 0.6,
        weight: 1.2,
        temporalScope: atemporalGraphTemporalScope(),
        evidenceIds: [`evidence.s${index}`],
        createdAt: 1_000,
        updatedAt: 1_000,
        metadata: {}
      } as GraphEdge);
    }
    const singleClassStorage = {
      graph: { listEdgePage: async ({ limit, offset }: { limit: number; offset: number }) => singleClassEdges.slice(offset, offset + limit) },
      evidence: {
        getEvidenceSourceVersions: async (ids: readonly string[]) =>
          ids.map(id => ({ id, sourceVersionId: versionByEvidence.get(id)! })).filter(row => row.sourceVersionId)
      }
    } as unknown as ScceStorage;
    const report = await fitRelationPotentialFromGraph({ storage: singleClassStorage });
    expect(report.model).toBeNull();
    expect(report.positiveCount).toBe(0);
    expect(report.skipped.some(reason => /one label class|below/u.test(reason))).toBe(true);
  });
});
