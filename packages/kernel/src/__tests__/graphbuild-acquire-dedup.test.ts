// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  createClock,
  createHasher,
  createIdFactory,
  createSourceGraphBuilder,
  createTypedIngestProjector,
  toJsonValue,
  type EvidenceSpan,
  type LanguageProfile,
  type SourceVersionId
} from "../index.js";

// Acquire-stage duplication pins (phase F): symbol adjacency lives once, in
// the symbol node's evidence association; chunk-node features stay in the
// graph-retrieval namespace instead of copying the evidence anchor index.
describe("source graph builder acquire dedup", () => {
  const clock = createClock({ fixedTime: 100, stepMs: 1 });
  const hasher = createHasher();
  const ids = createIdFactory({ clock, hasher, deterministicReplay: true, namespace: "graphbuild-dedup" });
  const builder = createSourceGraphBuilder({ idFactory: ids });
  const languageProfile = { id: "language.test", scripts: [{ script: "Latn", mass: 1 }] } as unknown as LanguageProfile;
  const sourceVersionId = "version.france" as SourceVersionId;

  function span(byteStart: number, text: string, features: string[]): EvidenceSpan {
    const contentHash = ids.contentHash(text);
    const byteEnd = byteStart + Buffer.byteLength(text);
    return {
      id: ids.evidenceId({ sourceVersionId, byteStart, byteEnd, spanHash: contentHash }),
      sourceId: ids.sourceId("graphbuild-dedup", "fixture://france"),
      sourceVersionId,
      chunkId: ids.chunkId({ sourceVersionId, byteStart, byteEnd, chunkHash: contentHash }),
      contentHash,
      mediaType: "text/plain",
      byteStart,
      byteEnd,
      charStart: byteStart,
      charEnd: byteStart + [...text].length,
      text,
      textPreview: text,
      languageHints: {},
      scriptHints: {},
      trustVector: { trust: 1 },
      provenance: toJsonValue({ uri: "fixture://france" }),
      features,
      status: "promoted",
      alpha: 0.9,
      observedAt: 100
    };
  }

  const first = span(0, "France is a country in Europe.", [
    "sym:france", "bi:france|is", "anchor:sym:france", "anchor:bi:france|is", "char:f"
  ]);
  const second = span(100, "Paris is the capital of France.", [
    "sym:paris", "sym:france", "bi:capital|of", "anchor:sym:paris", "char:p"
  ]);
  const graph = builder.build({
    sourceVersionId,
    uri: "fixture://france",
    mediaType: "text/plain",
    languageProfile,
    evidence: [first, second],
    observedAt: 100
  });

  it("stores no mentions edges; symbol evidence association is canonical", () => {
    const relations = graph.edges.map(edge => {
      const metadata = edge.metadata as Record<string, unknown> | null;
      return metadata?.relation;
    });
    expect(relations).not.toContain("mentions");
    const france = graph.nodes.find(node => node.features.length === 1 && node.features[0] === "sym:france");
    expect(france).toBeDefined();
    expect([...france!.evidenceIds].sort()).toEqual([first.id, second.id].sort());
    expect(france!.metadata).toEqual({});
  });

  it("stores no dead-namespace features and no representation duplicates", () => {
    // Every graph query seeds on sym/bi/tri only; predicate:/role:/uri:/
    // script:/section: features were GIN postings nothing could match.
    for (const node of graph.nodes) {
      for (const feature of node.features) {
        expect(feature.startsWith("sym:") || feature.startsWith("bi:") || feature.startsWith("tri:")).toBe(true);
      }
    }
    const propositions = graph.nodes.filter(node => {
      const representation = node.representation as Record<string, unknown> | null;
      return representation?.schema === "scce.proposition_node.v1";
    });
    expect(propositions.length).toBeGreaterThan(0);
    expect(propositions.every(node => node.features.length === 0)).toBe(true);
    const symbol = graph.nodes.find(node => node.features[0] === "sym:france");
    expect(symbol!.representation).toEqual({});
    for (const hyperedge of graph.hyperedges) {
      for (const port of hyperedge.participantPorts) {
        expect(port.portId.length).toBeLessThan(16);
        expect(port.evidenceIds).toEqual([]);
      }
    }
  });

  it("keeps chunk-node features in the graph-retrieval namespace", () => {
    const chunk = graph.nodes.find(node => {
      const representation = node.representation as Record<string, unknown> | null;
      return typeof representation?.chunkId === "string" && node.evidenceIds.includes(first.id);
    });
    expect(chunk).toBeDefined();
    expect(chunk!.features).toContain("sym:france");
    expect(chunk!.features.some(feature => feature.startsWith("anchor:") || feature.startsWith("char:"))).toBe(false);
  });
});

describe("typed observation evidence binding", () => {
  it("binds heading/figure nodes to containing spans, not every span", () => {
    const clock = createClock({ fixedTime: 100, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true, namespace: "typed-binding" });
    const sourceVersionId = "version.earth" as SourceVersionId;
    const makeSpan = (byteStart: number, text: string): EvidenceSpan => {
      const contentHash = ids.contentHash(text);
      const byteEnd = byteStart + Buffer.byteLength(text);
      return {
        id: ids.evidenceId({ sourceVersionId, byteStart, byteEnd, spanHash: contentHash }),
        sourceId: ids.sourceId("typed-binding", "fixture://earth"),
        sourceVersionId,
        chunkId: ids.chunkId({ sourceVersionId, byteStart, byteEnd, chunkHash: contentHash }),
        contentHash,
        mediaType: "text/plain",
        byteStart,
        byteEnd,
        charStart: byteStart,
        charEnd: byteStart + [...text].length,
        text,
        textPreview: text,
        languageHints: {},
        scriptHints: {},
        trustVector: { trust: 1 },
        provenance: toJsonValue({ uri: "fixture://earth" }),
        features: [],
        status: "promoted",
        alpha: 0.9,
        observedAt: 100
      };
    };
    const first = makeSpan(0, "Earth is the third planet. The blue marble photograph shows it from space.");
    const second = makeSpan(200, "Geology section. The crust is thin compared with the mantle below it.");
    const projection = createTypedIngestProjector({ idFactory: ids, hasher }).project({
      sourceId: first.sourceId,
      sourceVersionId,
      uri: "fixture://earth",
      mediaType: "text/plain",
      text: `${first.text}\n${second.text}`,
      metadata: toJsonValue({
        structure: {
          headings: [{ text: "Geology section", level: 1, charStart: 200 }],
          figures: [{ id: "earth.jpg", caption: "The blue marble photograph" }]
        }
      }),
      evidence: [first, second],
      observedAt: 100
    });
    const byKind = (kind: string) => projection.graphNodes.filter(node => {
      const representation = node.representation as Record<string, unknown> | null;
      return representation?.kind === kind;
    });
    const headings = byKind("document_structure").filter(node =>
      (node.representation as Record<string, unknown>).title === "Geology section");
    expect(headings.length).toBeGreaterThan(0);
    for (const node of headings) expect(node.evidenceIds).toEqual([second.id]);
    const figures = byKind("figure");
    expect(figures.length).toBeGreaterThan(0);
    for (const node of figures) expect(node.evidenceIds).toEqual([first.id]);
    // No typed node associates to both spans for this two-span article.
    for (const node of projection.graphNodes) expect(node.evidenceIds.length).toBeLessThanOrEqual(1);
    // Representation carries no duplicated evidence/provenance payload.
    for (const node of [...headings, ...figures]) {
      const representation = node.representation as Record<string, unknown>;
      expect(representation.evidenceIds).toBeUndefined();
      expect(representation.provenance).toBeUndefined();
    }
  });
});
