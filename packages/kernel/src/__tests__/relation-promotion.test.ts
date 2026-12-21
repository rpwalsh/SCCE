// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { createClock, createHasher } from "../primitives.js";
import { createIdFactory } from "../ids.js";
import {
  compileRelationPromotionModel,
  mergeRelationObservations,
  relationObservationsFromCandidates,
  relationPromotionDecision
} from "../relation-promotion.js";
import { graphFromStructuredSemanticCandidates } from "../typed-ingest.js";
import { assertCanonicalHyperedge } from "../hyperedge.js";
import type { StructuredSemanticCandidate } from "../structured-semantic-candidate.js";
import { canonicalTemporalCoordinates } from "../canonical-temporal.js";
import type { EvidenceId, SourceId, SourceVersionId } from "../types.js";

describe("relation observation source families", () => {
  it("keeps multi-dependency family ids bounded, stable and set-sensitive", () => {
    // Pooled-shard candidates carry one dependency group per member source
    // (~30 long source-version ids). Serializing that set into the family id
    // produced ~2.3 KB ids that overflowed the relation_observations
    // primary-key btree row limit (2704 bytes) in Postgres.
    const groups = Array.from({ length: 40 }, (_, index) =>
      `source-version:source_version_${String(index).padStart(4, "0")}${"a".repeat(48)}`);
    const withGroups = (dependencyGroupIds: string[], id: string) => ({
      ...separableCandidates(1)[0]!,
      id,
      provenance: {
        ...separableCandidates(1)[0]!.provenance,
        sourceIndependence: { independentSourceCount: 1, dependencyGroupIds, estimate: 1 }
      }
    });
    const [first] = relationObservationsFromCandidates([withGroups(groups, "candidate.set")]);
    const [reordered] = relationObservationsFromCandidates([withGroups([...groups].reverse(), "candidate.reordered")]);
    const [different] = relationObservationsFromCandidates([withGroups(groups.slice(1), "candidate.different")]);
    expect(first!.sourceFamilyId.startsWith("dependency_set:")).toBe(true);
    expect(first!.sourceFamilyId.length).toBeLessThan(100);
    expect(reordered!.sourceFamilyId).toBe(first!.sourceFamilyId);
    expect(different!.sourceFamilyId).not.toBe(first!.sourceFamilyId);
    // The full primary-key tuple must stay far under the btree row limit.
    const tupleBytes = Buffer.byteLength(first!.relationSeedId + first!.channel + first!.sourceFamilyId + first!.signature, "utf8");
    expect(tupleBytes).toBeLessThan(2704);
  });

  it("keeps a single dependency group as the family id verbatim", () => {
    const [observation] = relationObservationsFromCandidates(separableCandidates(1));
    expect(observation!.sourceFamilyId).toBe("source.0");
  });
});

describe("held-out relation promotion", () => {
  it("promotes source-independent relations only after real held-out compression and recovery", () => {
    const candidates = separableCandidates(80);
    const model = compileRelationPromotionModel({ candidates });

    expect(model.schema).toBe("scce.relation_promotion_model.v2");
    expect(model.fitSourceFamilyIds.length).toBeGreaterThan(0);
    expect(model.holdoutSourceFamilyIds.length).toBeGreaterThan(0);
    expect(model.decisions).toHaveLength(2);
    expect(model.decisions.every(decision =>
      decision.promoted
      && decision.descriptionLength.gainNats > 0
      && decision.recovery.gain > 0
      && decision.controls.every(control => !control.promoted))).toBe(true);
  });

  it("does not turn duplicated observations from one source into independent support", () => {
    const base = separableCandidates(2);
    const candidates = Array.from({ length: 200 }, (_, index) => ({
      ...base[index % base.length]!,
      id: `duplicate.${index}`,
      sourceVersionId: `version.${index}` as SourceVersionId
    }));
    const model = compileRelationPromotionModel({ candidates });

    expect(model.decisions.every(decision => !decision.promoted)).toBe(true);
    expect(model.decisions.every(decision =>
      decision.reasons.includes("insufficient_independent_sources"))).toBe(true);
  });

  it("does not count mirrored source IDs in one dependency family as independent", () => {
    const candidates = separableCandidates(80).map((candidate, index) => ({
      ...candidate,
      sourceId: `mirror.${index}` as SourceId,
      provenance: {
        ...candidate.provenance,
        sourceIndependence: {
          independentSourceCount: 1,
          dependencyGroupIds: ["dependency.family.mirror"],
          estimate: 1
        }
      }
    }));
    const model = compileRelationPromotionModel({ candidates });

    expect(model.decisions.every(decision => !decision.promoted)).toBe(true);
    expect(model.decisions.every(decision =>
      decision.independentSourceCount === 1
      && decision.reasons.includes("insufficient_independent_sources"))).toBe(true);
  });

  it("keeps unpromoted proposals out of the ordinary graph", () => {
    const candidates = separableCandidates(2);
    const hasher = createHasher();
    const ids = createIdFactory({
      clock: createClock({ fixedTime: 1 }),
      hasher,
      namespace: "relation-proposal-isolation"
    });
    const graph = graphFromStructuredSemanticCandidates({
      candidates,
      observedAt: 1,
      ids,
      hasher
    });

    expect(graph).toEqual({ nodes: [], edges: [], hyperedges: [] });
  });

  it("stores a promoted candidate's provenance once, on the node's representation", () => {
    const candidates = separableCandidates(80);
    const model = compileRelationPromotionModel({ candidates });
    const hasher = createHasher();
    const ids = createIdFactory({
      clock: createClock({ fixedTime: 1 }),
      hasher,
      namespace: "relation-promotion-provenance"
    });
    const graph = graphFromStructuredSemanticCandidates({
      candidates: candidates.slice(0, 2),
      observedAt: 1,
      ids,
      hasher,
      relationPromotionModel: model
    });
    const relationNodes = graph.nodes.filter(node => node.features.some(feature => feature.startsWith("promoted-relation:")));

    expect(relationNodes).toHaveLength(2);
    for (const node of relationNodes) {
      const representation = node.representation as Record<string, any>;
      const metadata = node.metadata as Record<string, any>;
      expect(representation.provenance.admissionState).toBe("promoted");
      expect(representation.provenance.exactEvidenceIds.length).toBeGreaterThan(0);
      expect(metadata.admissionState).toBe("promoted");
      expect(metadata).not.toHaveProperty("candidateProvenance");
    }
  });

  it("keeps shuffled and random-repetition controls below the promotion boundary", () => {
    const model = compileRelationPromotionModel({ candidates: separableCandidates(120) });

    for (const decision of model.decisions) {
      expect(decision.controls.map(control => control.kind)).toEqual([
        "shuffled_relations",
        "duplicate_only",
        "random_repetition"
      ]);
      expect(decision.controls.every(control => !control.promoted)).toBe(true);
    }
  });

  it("marks candidate incidence as promoted only from the compiled model decision", () => {
    const candidates = separableCandidates(80);
    const model = compileRelationPromotionModel({ candidates });
    const hasher = createHasher();
    const ids = createIdFactory({
      clock: createClock({ fixedTime: 1 }),
      hasher,
      namespace: "relation-promotion-test"
    });
    const graph = graphFromStructuredSemanticCandidates({
      candidates: candidates.slice(0, 2),
      observedAt: 1,
      ids,
      hasher,
      relationPromotionModel: model
    });

    expect(relationPromotionDecision(model, candidates[0]!.relationSeedId)?.promoted).toBe(true);
    expect(graph.nodes.filter(node => node.features.some(feature => feature.startsWith("promoted-relation:")))).toHaveLength(2);
    expect(graph.bindings).toHaveLength(2);
    expect(graph.bindings?.every(binding =>
      binding.admission === "learned_promotion"
      && binding.promotionModelId === model.id
      && binding.promotionDecision?.relationSeedId === binding.relationSeedId
      && binding.promotionDecision?.promoted === true
      && binding.relationId === String(graph.hyperedges.find(edge =>
        edge.id === binding.hyperedgeId)?.relationId))).toBe(true);
    expect(graph.edges.every(edge =>
      typeof edge.metadata === "object"
      && edge.metadata !== null
      && !Array.isArray(edge.metadata)
      && edge.metadata.promoted === true)).toBe(true);
  });

  it("materializes promoted relations with arbitrary observed and omitted ports", () => {
    const trained = separableCandidates(80);
    const model = compileRelationPromotionModel({ candidates: trained });
    const hasher = createHasher();
    const ids = createIdFactory({
      clock: createClock({ fixedTime: 1 }),
      hasher,
      namespace: "arbitrary-relation-test"
    });
    const observedAndOmitted: StructuredSemanticCandidate = {
      ...trained[0]!,
      id: "candidate.arbitrary",
      qualifiers: { validFrom: 10, validTo: 20, quantity: 3 },
      temporalCoordinates: canonicalTemporalCoordinates({
        observedTime: 100,
        eventTime: 15,
        validFrom: 10,
        validTo: 20,
        provenance: { parserModelId: "fixture.temporal" }
      }),
      participants: [
        trained[0]!.participants[0]!,
        {
          portId: "port.omitted",
          value: null,
          valueKind: "unrealized_participant",
          realization: "omitted"
        }
      ]
    };
    const zeroArity: StructuredSemanticCandidate = {
      ...trained[0]!,
      id: "candidate.zero-arity",
      participants: [],
      qualifiers: { eventState: "observed_without_participants" }
    };
    const graph = graphFromStructuredSemanticCandidates({
      candidates: [observedAndOmitted, zeroArity],
      observedAt: 1,
      ids,
      hasher,
      relationPromotionModel: model
    });

    expect(graph.hyperedges).toHaveLength(2);
    expect(graph.hyperedges[0]).toMatchObject({
      schema: "scce.hyperedge.v2",
      qualifiers: { validFrom: 10, validTo: 20, quantity: 3 },
      temporalScope: {
        schema: "scce.temporal_coordinates.v1",
        observedTime: 100,
        eventTime: 15,
        validFrom: 10,
        validTo: 20
      }
    });
    expect(graph.hyperedges[0]!.participantPorts).toHaveLength(2);
    expect(graph.hyperedges[0]!.memberNodeIds).toHaveLength(1);
    expect(graph.hyperedges[0]!.participantPorts[1]).toMatchObject({
      nodeId: null,
      realization: "omitted"
    });
    expect(graph.nodes.some(node =>
      node.metadata
      && typeof node.metadata === "object"
      && !Array.isArray(node.metadata)
      && node.metadata.portId === "port.omitted")).toBe(false);
    expect(graph.edges).toHaveLength(0);
    expect(graph.hyperedges[1]!.participantPorts).toEqual([]);
    expect(graph.hyperedges[1]!.memberNodeIds).toEqual([]);
    expect(() => assertCanonicalHyperedge({
      ...graph.hyperedges[0]!,
      memberNodeIds: []
    })).toThrow(/must equal observed participant-port node IDs/u);
  });
  it("counts sources seen in earlier ingestion runs, so a corpus taken a batch at a time can still promote", () => {
    const everything = separableCandidates(80);
    const batch = everything.slice(0, 4);

    const batchOnly = compileRelationPromotionModel({ candidates: batch });
    expect(batchOnly.decisions.every(decision => !decision.promoted)).toBe(true);
    expect(batchOnly.decisions.some(decision =>
      decision.reasons.includes("missing_source_family_disjoint_holdout")
      || decision.reasons.includes("nonpositive_heldout_description_length_gain"))).toBe(true);

    const withHistory = compileRelationPromotionModel({
      candidates: batch,
      priorObservations: relationObservationsFromCandidates(everything.slice(4))
    });
    expect(withHistory.decisions.some(decision => decision.promoted)).toBe(true);
  });

  it("a repeated source family adds nothing that was not already observed", () => {
    const everything = separableCandidates(80);
    const observations = relationObservationsFromCandidates(everything);
    const merged = mergeRelationObservations(observations, observations);

    expect(merged).toHaveLength(observations.length);
  });
});

function separableCandidates(count: number): StructuredSemanticCandidate[] {
  return Array.from({ length: count }, (_, index) => {
    const first = index % 2 === 0;
    const kind = first ? "link" as const : "date" as const;
    const relationSeedId = first ? "relation_seed.first" : "relation_seed.second";
    const valueKinds = first
      ? ["anchor_surface", "target_ref"]
      : ["date_surface", "time_context"];
    return {
      schema: "scce.semantic_candidate.v2",
      id: `candidate.${index}`,
      kind,
      channel: "source_declared_structured",
      relationSeedId,
      sourceId: `source.${index}` as SourceId,
      sourceVersionId: `version.${index}` as SourceVersionId,
      participants: valueKinds.map((valueKind, port) => ({
        portId: `port.${port}`,
        value: `${valueKind}.${index}`,
        valueKind,
        realization: "observed"
      })),
      qualifiers: {},
      evidenceIds: [`evidence.${index}` as EvidenceId],
      temporalCoordinates: canonicalTemporalCoordinates({ observedTime: index }),
      support: 1,
      provenance: {
        exactEvidenceIds: [`evidence.${index}` as EvidenceId],
        extractionChannel: "source_declared_structured",
        anchors: [],
        assumptions: [],
        transformations: [],
        alternativeInterpretations: [],
        sourceIndependence: {
          independentSourceCount: 1,
          dependencyGroupIds: [`source.${index}`],
          estimate: 1
        },
        producer: { modelId: "fixture", snapshotId: "fixture.snapshot" },
        admissionState: "proposed",
        normalizationContractId: "fixture.normalization",
        participantIdentityIds: []
      }
    };
  });
}
