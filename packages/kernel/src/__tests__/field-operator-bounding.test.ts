// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { createAlphaFieldEngine, type GraphEdge, type GraphNode } from "../index.js";

/**
 * Heat/wave/spectral field operators were removed in the rare-math
 * neutralization: they were diagnostic-only unless routing weights were
 * configured, in which case hand-set weights rescaled PPR mass. PPR mass
 * is now final, configured routing is accepted for config compatibility
 * and ignored, and diagnostics report the removal honestly.
 */
describe("field operators neutralized", () => {
  it("reports neutralized_removed and still builds the alpha trace on a dense graph", () => {
    const nodes = Array.from({ length: 64 }, (_, index) => node(index));
    const edges: GraphEdge[] = [];
    for (let source = 0; source < nodes.length; source++) {
      for (let target = source + 1; target < nodes.length; target++) {
        edges.push(edge(source, target));
      }
    }
    const field = createAlphaFieldEngine().activate({
      text: "anchor",
      nodes,
      edges,
      fieldOperatorDiagnostics: true
    });
    const diagnostics = field.ppfDiagnostics as {
      fieldOperators?: { cost?: { status?: string }; routing?: { status?: string } };
    };
    expect(field.alphaTrace.laplacian.nodes).toHaveLength(64);
    expect(diagnostics.fieldOperators?.cost?.status).toBe("neutralized_removed");
    expect(diagnostics.fieldOperators?.routing?.status).toBe("neutralized_removed");
    expect(field.ppf.reduce((sum, row) => sum + row.mass, 0)).toBeCloseTo(1, 12);
    const green = field.greenPotential as { answerabilityPotential?: number; supportPotential?: number };
    expect(green.answerabilityPotential).toBe(0);
    expect(green.supportPotential).toBe(0);
  });

  it("configured routing weights no longer move PPR mass", () => {
    const nodes = [node(0), node(1), node(2)];
    const edges = [edge(0, 1), edge(1, 2)];
    const unconfigured = createAlphaFieldEngine().activate({
      text: "anchor",
      nodes,
      edges,
      fieldOperatorDiagnostics: true
    });
    const configured = createAlphaFieldEngine({
      fieldOperatorRouting: { heatWeight: 1, waveWeight: 0, spectralWeight: 0 }
    }).activate({
      text: "anchor",
      nodes,
      edges
    });
    expect(configured.ppf).toEqual(unconfigured.ppf);
    expect(configured.ppf.reduce((sum, row) => sum + row.mass, 0)).toBeCloseTo(1, 12);
  });
});

function node(index: number): GraphNode {
  return {
    id: `node.${index}` as GraphNode["id"],
    typeId: "type.fixture" as GraphNode["typeId"],
    representation: { index },
    alpha: 1,
    evidenceIds: [],
    features: ["sym:anchor"],
    createdAt: 1,
    updatedAt: 1,
    metadata: {}
  };
}

function edge(source: number, target: number): GraphEdge {
  return {
    id: `edge.${source}.${target}` as GraphEdge["id"],
    source: `node.${source}` as GraphEdge["source"],
    target: `node.${target}` as GraphEdge["target"],
    relationId: "relation.fixture" as GraphEdge["relationId"],
    alpha: 1,
    weight: 1,
    temporalScope: { validFrom: 0 },
    evidenceIds: ["evidence.fixture" as GraphEdge["evidenceIds"][number]],
    createdAt: 1,
    updatedAt: 1,
    metadata: { modalityAgreement: 1, utility: 1 }
  };
}
