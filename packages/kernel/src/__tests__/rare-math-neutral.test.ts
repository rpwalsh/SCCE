// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_COGNITIVE_OPERATOR_MODEL,
  DEFAULT_TURN_REQUIREMENT_MODEL,
  TURN_REQUIREMENT_DIMENSIONS,
  activateCognitiveOperators,
  deriveTurnRequirementField,
  turnRequirementNeutralValue
} from "../turn-requirements.js";
import { turnRequirementModelFromState } from "../turn-requirement-calibration.js";
import { REQUESTED_AUTHORITY_IDS, projectRequestAuthority, scoreRequestAuthority } from "../request-authority.js";
import { authorityRequirementCoefficients } from "../request-authority.js";
import { scoreSurfaceEnergy } from "../walsh-surface-energy.js";
import { boundaryProfileFor } from "../control-plane-profiles.js";
import { personalizedRandomWalkWithRestart } from "../ppf.js";
import { kneserNeyProbability, trainKneserNey } from "../kneser-ney.js";
import { createBm25SparseIndex, createSparseVector, createTypedSparseFeatureId } from "../sparse-ranking.js";
import { createHasher } from "../primitives.js";
import type { GraphEdge, GraphNode } from "../types.js";

/**
 * Pins the rare-math neutralization (docs/RARE_MATH_INVENTORY.md): no
 * hand-set prior or composition weight decides routing/ranking, while the
 * principled estimators (PPR, Kneser-Ney, BM25) keep their behaviour.
 */
describe("rare-math neutral composition", () => {
  it("reads every turn-requirement dimension at 0.5 with no evidence (was sigmoid(-1.4)=0.19782)", () => {
    const field = deriveTurnRequirementField({ requestText: "opaque fixture" });
    for (const dimension of TURN_REQUIREMENT_DIMENSIONS) {
      expect(DEFAULT_TURN_REQUIREMENT_MODEL.intercepts[dimension]).toBe(0);
      expect(field[dimension]).toBeCloseTo(0.5, 12);
      expect(turnRequirementNeutralValue(dimension)).toBeCloseTo(0.5, 12);
    }
    expect(field.contributedDimensions).toEqual([]);
  });

  it("drops stored legacy intercepts instead of resurrecting the bootstrap prior", () => {
    const model = turnRequirementModelFromState({
      schema: DEFAULT_TURN_REQUIREMENT_MODEL.schema,
      id: "stored",
      version: 7,
      reliability: "calibrated",
      intercepts: { noveltyDemand: -1.4, inferentialDepth: -1.4 },
      activationWeights: { noveltyDemand: { "frame:a": 0.5 } }
    });
    expect(model.intercepts.noveltyDemand).toBe(0);
    expect(model.intercepts.inferentialDepth).toBe(0);
    // Learned activation weights (the calibrated part) survive.
    expect(model.activationWeights.noveltyDemand?.["frame:a"]).toBe(0.5);
    expect(model.reliability).toBe("calibrated");
  });

  it("activates no cognitive operator on a neutral field, and sign-only weights move it", () => {
    const neutral = deriveTurnRequirementField({ requestText: "opaque fixture" });
    const operators = activateCognitiveOperators({ requirementField: neutral });
    expect(operators).toHaveLength(17);
    for (const operator of operators) {
      expect(operator.activation).toBeCloseTo(0.5, 12);
      expect(operator.active).toBe(false);
      const weights = Object.values(DEFAULT_COGNITIVE_OPERATOR_MODEL.requirementWeights[operator.operatorId] ?? {});
      expect(weights.every(weight => weight === 1 || weight === -1)).toBe(true);
    }
    const causal = deriveTurnRequirementField({
      requestText: "opaque fixture",
      explicitRequirements: [{
        dimension: "causalReasoningDemand",
        value: 0.95,
        confidence: 1,
        semanticRoleId: "role.fixture",
        learnedFrameOrPatternId: "frame.fixture.causal",
        sourceActivationId: "activation.fixture"
      }]
    });
    const causalOperator = activateCognitiveOperators({ requirementField: causal })
      .find(operator => operator.operatorId === "operator.cognition.causal_analysis.v1");
    expect(causalOperator?.active).toBe(true);
  });

  it("scores every authority at 0.5 on a neutral field with sign-only coefficients", () => {
    const neutral = deriveTurnRequirementField({ requestText: "opaque fixture" });
    for (const authority of REQUESTED_AUTHORITY_IDS) {
      expect(scoreRequestAuthority(neutral, authority)).toBeCloseTo(0.5, 12);
      const coefficients = Object.values(authorityRequirementCoefficients(authority));
      expect(coefficients.length).toBeGreaterThan(0);
      expect(coefficients.every(coefficient => coefficient === 1 || coefficient === -1)).toBe(true);
    }
    const projection = projectRequestAuthority({ requirementField: neutral });
    expect(projection.authorityDistinguishable).toBe(false);
    expect(projection.projectedAuthority).toBe("factual");
  });

  it("weighs every surface-energy component at lambda 1", () => {
    const result = scoreSurfaceEnergy(
      { id: "surface:fixture", text: "A bounded answer preserves the claim.", force: "bounded", semanticPreservation: 0.9 },
      {
        requirementField: deriveTurnRequirementField({ requestText: "opaque fixture" }),
        surfacePlan: {
          thesis: "point.fixture",
          orderedPoints: [{
            id: "point.fixture", constructNodeId: "construct.fixture",
            proposition: "A bounded answer preserves the claim.", force: "bounded",
            evidenceIds: [], role: "answer", support: 0.72, contradiction: 0.02,
            realizationConstraints: {}
          }],
          realizationFrames: [], requiredTerms: [], forbiddenSurfaces: [],
          evidenceBindings: [], forceBindings: [], caveatBindings: [],
          constructForces: [{ id: "InferenceConstruct", weight: 1, source: "fixture" }],
          targetLanguage: "fixture-language", targetScript: "fixture-script",
          styleProfileId: "surface.style.fixture",
          style: { name: "fixture", density: 0.58, formality: 0.42, creativity: 0.2, exposeProofTerms: false },
          detailProfileId: "surface.detail.1",
          boundaryProfile: boundaryProfileFor({ scriptId: "fixture-script" }),
          audit: {}
        },
        requiredEntities: [], requiredNumbers: [], requiredCaveats: []
      } as never
    );
    expect(result.components.length).toBeGreaterThan(0);
    expect(result.components.every(component => component.lambda === 1)).toBe(true);
  });

  it("keeps PPR mass normalized with restart mass on the seed", () => {
    const nodes = [node("a"), node("b"), node("c")];
    const edges = [edge("a", "b"), edge("b", "c"), edge("c", "b")];
    const rank = personalizedRandomWalkWithRestart({
      nodes,
      edges,
      personalization: [{ nodeId: "a" as GraphNode["id"], weight: 1 }],
      relationPolicies: [{ relationId: "relation.fixture", direction: "directed" }],
      restartProbability: 0.15
    });
    expect(rank.reduce((sum, row) => sum + row.mass, 0)).toBeCloseTo(1, 9);
    expect(rank.every(row => row.mass > 0)).toBe(true);
    // The seed has no incoming edges, so its mass is exactly the restart
    // probability; downstream nodes accumulate the continued walk.
    const mass = new Map(rank.map(row => [String(row.nodeId), row.mass]));
    expect(mass.get("a")!).toBeCloseTo(0.15, 9);
  });

  it("keeps Kneser-Ney continuation ordering", () => {
    const model = trainKneserNey("the cat sat. the cat ran. the dog sat. a cat sat.", { order: 3 });
    const cat = kneserNeyProbability(model, ["the"], "cat");
    const dog = kneserNeyProbability(model, ["the"], "dog");
    expect(cat).toBeGreaterThan(dog);
    expect(cat).toBeGreaterThan(0);
    expect(cat).toBeLessThanOrEqual(1);
  });

  it("keeps BM25 rare-term ranking", () => {
    const hasher = createHasher();
    const common = createTypedSparseFeatureId({ familyId: "family.01", value: "value.01", hasher });
    const rare = createTypedSparseFeatureId({ familyId: "family.01", value: "value.02", hasher });
    const index = createBm25SparseIndex([
      { id: "node.01", features: createSparseVector([{ id: common, value: 1 }, { id: rare, value: 1 }]) },
      { id: "node.02", features: createSparseVector([{ id: common, value: 1 }]) },
      { id: "node.03", features: createSparseVector([{ id: common, value: 1 }]) }
    ]);
    const ranked = index.rank(createSparseVector([{ id: common, value: 1 }, { id: rare, value: 1 }]));
    expect(ranked[0]?.documentId).toBe("node.01");
  });
});

function node(id: string): GraphNode {
  return {
    id: id as GraphNode["id"],
    typeId: "type.fixture" as GraphNode["typeId"],
    representation: { id },
    alpha: 1,
    evidenceIds: [],
    features: [],
    createdAt: 1,
    updatedAt: 1,
    metadata: {}
  };
}

function edge(source: string, target: string): GraphEdge {
  return {
    id: `edge.${source}.${target}` as GraphEdge["id"],
    source: source as GraphEdge["source"],
    target: target as GraphEdge["target"],
    relationId: "relation.fixture" as GraphEdge["relationId"],
    alpha: 1,
    weight: 1,
    temporalScope: { validFrom: 0 },
    evidenceIds: [],
    createdAt: 1,
    updatedAt: 1,
    metadata: {}
  };
}
