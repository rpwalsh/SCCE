// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";

import { createRuntimeGraphRetrieval, discourseEvidenceAdmissionForRequest, learnedMorphologyPrefixIndex } from "../runtime-graph-retrieval.js";
import { createClock, createHasher } from "../primitives.js";
import { evidenceProofBoundary, isSourceContentEvidence } from "../proof-boundary.js";
import type { KneserNeyModel } from "../kneser-ney.js";
import type { LanguageContinuationPopulation, ScceKernelDeps } from "../storage.js";
import type {
  EvidenceSpan,
  GraphEdge,
  GraphNode,
  GraphSlice,
  GraphSliceQuery,
  Hyperedge
} from "../types.js";
import type { EvidenceSearchResult, SemanticFrameRecord } from "../storage.js";

describe("runtime hot graph retrieval", () => {
  it("does not license a prior owner scope for content only the current source carries", () => {
    const prior = evidenceSpan("evidence:prior", "Prior", "Einstein developed relativity.");
    const current = evidenceSpan("evidence:current", "Current", "Qevra is Nulom.");
    const language = new Set(["what", "is"]);
    expect(discourseEvidenceAdmissionForRequest("what is qevra", [prior], language).carriesRequest).toBe(false);
    expect(discourseEvidenceAdmissionForRequest("what is qevra", [current], language).carriesRequest).toBe(true);
  });

  it("retains carried relation content and measured scaffolding without erasing unmeasured requests", () => {
    const source = evidenceSpan("evidence:prior", "Prior", "Einstein was born in Ulm.");
    const language = new Set(["when", "was", "he"]);
    expect(discourseEvidenceAdmissionForRequest("when was he born", [source], language))
      .toEqual({ requestUnits: ["born"], carriesRequest: true });
    expect(discourseEvidenceAdmissionForRequest("zuv krel", [source], new Set()).carriesRequest).toBe(false);
    expect(discourseEvidenceAdmissionForRequest("zuv krel", [source], new Set(["zuv", "krel"])))
      .toEqual({ requestUnits: [], carriesRequest: true });
  });

  it("does not retain oversized evidence below the entry-count limit", async () => {
    vi.stubEnv("SCCE_SOURCE_ANCHOR_EVIDENCE_CACHE_MB", "1");
    try {
      const span = evidenceSpan("evidence:large", "large", "x".repeat(1024 * 1024));
      const fixture = runtimeFixture(graphSlice([], [], []), [span]);
      expect(await fixture.runtime.sourceAnchorEvidenceBatchCached([span.id])).toEqual([span]);
      expect(fixture.runtime.cacheOccupancy()).toMatchObject({ sourceAnchorEvidenceEntries: 0, sourceAnchorEvidenceBytes: 0 });
      await fixture.runtime.sourceAnchorEvidenceBatchCached([span.id]);
      expect(fixture.getEvidenceBatch).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("indexes learned morphology prefixes once per model set", () => {
    let vocabularyReads = 0;
    const model = { vocabulary: [] as string[], vocabularySize: 4 } as unknown as KneserNeyModel;
    Object.defineProperty(model, "vocabulary", {
      get: () => {
        vocabularyReads += 1;
        return ["die", "died", "dies", "dying", "unrelated"];
      }
    });
    const models = [model];
    const first = learnedMorphologyPrefixIndex(models);
    const second = learnedMorphologyPrefixIndex(models);
    expect(second).toBe(first);
    expect(vocabularyReads).toBe(1);
    expect(first.get("die")).toEqual(["die", "died", "dies"]);
    expect(first.get("unrel")).toEqual(["unrelated"]);
  });

  it("walks two resident hops and includes routed hyperedge members' already-resident evidence", async () => {
    const seed = graphNode("node:clock", ["sym:clock"], ["evidence:clock"]);
    const mechanism = graphNode("node:mechanism", ["sym:mechanism"]);
    const pressure = graphNode("node:pressure", ["sym:pressure"]);
    const beyondRadius = graphNode("node:beyond", ["sym:beyond"]);
    const tide = graphNode("node:tide", ["sym:tide"]);
    const graph = graphSlice(
      [seed, mechanism, pressure, beyondRadius, tide],
      [
        graphEdge("edge:one", seed, mechanism, 0.9),
        graphEdge("edge:two", mechanism, pressure, 0.8),
        graphEdge("edge:three", pressure, beyondRadius, 0.95)
      ],
      [graphHyperedge("hyperedge:clock-tide", [seed, tide], 0.85, ["evidence:clock"])]
    );
    const evidence = evidenceSpan("evidence:clock");
    const fixture = runtimeFixture(graph, [evidence]);

    const result = await fixture.runtime.graphForText("clock", {
      sourceAnchoringRequired: false,
      residentOnly: true
    });

    expect(result.graph.nodes.map(node => String(node.id))).toEqual(expect.arrayContaining([
      "node:clock",
      "node:mechanism",
      "node:pressure",
      "node:tide"
    ]));
    expect(result.graph.nodes.map(node => String(node.id))).not.toContain("node:beyond");
    expect(result.graph.edges.map(edge => String(edge.id))).toEqual(expect.arrayContaining([
      "edge:one",
      "edge:two"
    ]));
    expect(result.graph.edges.map(edge => String(edge.id))).not.toContain("edge:three");
    expect(result.graph.hyperedges.map(edge => String(edge.id))).toContain("hyperedge:clock-tide");
    expect(result.graph.query.radius).toBe(2);
    // The selected nodes/hyperedge reference "evidence:clock", and that
    // span is already resident in the hot neighborhood's own evidenceById
    // (loaded once when the neighborhood itself was built) -- so it must
    // surface here too, not be discarded. Losing it here previously made a
    // real, rank-matched node's evidence invisible to every downstream
    // consumer (source-anchor audit, invention planning), which in turn
    // caused sourceAnchoredEvidenceForRequest to see zero evidence and
    // filter this exact node back out of the graph.
    expect(result.evidence.map(span => String(span.id))).toEqual(["evidence:clock"]);
    expect(fixture.searchEvidence).not.toHaveBeenCalled();
    expect(fixture.getSlice).toHaveBeenCalledTimes(1);
  });

  it("enforces hard resident-query and per-node branch caps", async () => {
    const seeds = Array.from({ length: 24 }, (_, index) =>
      graphNode(`node:seed:${index}`, ["sym:clock"])
    );
    const firstHopEdgeNodes = seeds.flatMap((_, seedIndex) =>
      Array.from({ length: 8 }, (_, branchIndex) =>
        graphNode(`node:edge-hop:${seedIndex}:${branchIndex}`, [`sym:edge-hop-${seedIndex}-${branchIndex}`])
      )
    );
    const firstHopHyperNodes = seeds.flatMap((_, seedIndex) =>
      Array.from({ length: 8 }, (_, branchIndex) =>
        graphNode(`node:hyper-hop:${seedIndex}:${branchIndex}`, [`sym:hyper-hop-${seedIndex}-${branchIndex}`])
      )
    );
    const secondHopNodes = [...firstHopEdgeNodes, ...firstHopHyperNodes].map((_, index) =>
      graphNode(`node:second-hop:${index}`, [`sym:second-hop-${index}`])
    );
    const firstHopEdges = seeds.flatMap((seed, seedIndex) =>
      firstHopEdgeNodes
        .slice(seedIndex * 8, seedIndex * 8 + 8)
        .map((target, branchIndex) => graphEdge(
          `edge:first:${seedIndex}:${branchIndex}`,
          seed,
          target,
          1 - branchIndex * 0.01
        ))
    );
    const secondHopEdges = [...firstHopEdgeNodes, ...firstHopHyperNodes].map((source, index) =>
      graphEdge(`edge:second:${index}`, source, secondHopNodes[index]!, 0.9)
    );
    const hyperedges = seeds.map((seed, seedIndex) =>
      graphHyperedge(
        `hyperedge:${seedIndex}`,
        [
          seed,
          ...firstHopHyperNodes.slice(seedIndex * 8, seedIndex * 8 + 8)
        ],
        0.95
      )
    );
    const graph = graphSlice(
      [...seeds, ...firstHopEdgeNodes, ...firstHopHyperNodes, ...secondHopNodes],
      [...firstHopEdges, ...secondHopEdges],
      hyperedges
    );
    const fixture = runtimeFixture(graph);

    const result = await fixture.runtime.graphForText("clock", {
      sourceAnchoringRequired: false,
      residentOnly: true
    });

    expect(result.graph.nodes).toHaveLength(96);
    expect(result.graph.edges.length).toBeLessThanOrEqual(192);
    expect(result.graph.hyperedges.length).toBeLessThanOrEqual(48);
    const firstSeedTargets = new Set([
      ...result.graph.edges
        .filter(edge => String(edge.source) === "node:seed:0" || String(edge.target) === "node:seed:0")
        .map(edge => String(edge.source) === "node:seed:0" ? String(edge.target) : String(edge.source)),
      ...result.graph.hyperedges
        .filter(edge => edge.memberNodeIds.some(id => String(id) === "node:seed:0"))
        .flatMap(edge => edge.memberNodeIds.map(String).filter(id => id !== "node:seed:0"))
    ]);
    expect(firstSeedTargets.size).toBeLessThanOrEqual(8);
    expect(result.evidence).toEqual([]);
  });

  it("hydrates bounded missing topology once during warmup and reuses the resident cache", async () => {
    const seed = graphNode("node:clock", ["sym:clock"]);
    const mechanism = graphNode("node:mechanism", ["sym:mechanism"]);
    const tide = graphNode("node:tide", ["sym:tide"]);
    const unrelatedA = graphNode("node:unrelated:a", ["sym:unrelated-a"]);
    const unrelatedB = graphNode("node:unrelated:b", ["sym:unrelated-b"]);
    const edge = graphEdge("edge:clock-mechanism", seed, mechanism, 0.9);
    const hyperedge = graphHyperedge("hyperedge:clock-tide", [seed, tide], 0.85);
    const initialGraph = graphSlice([seed, unrelatedA, unrelatedB], [edge], [hyperedge]);
    const closureGraph = graphSlice([mechanism, tide], [], []);
    const fixture = runtimeFixture(initialGraph, [], closureGraph);

    const first = await fixture.runtime.graphForText("clock", {
      sourceAnchoringRequired: false,
      residentOnly: true
    });
    const second = await fixture.runtime.graphForText("clock", {
      sourceAnchoringRequired: false,
      residentOnly: true
    });

    expect(first.graph.nodes.map(node => String(node.id))).toEqual(expect.arrayContaining([
      "node:clock",
      "node:mechanism",
      "node:tide"
    ]));
    expect(first.graph.edges.map(row => String(row.id))).toContain("edge:clock-mechanism");
    expect(first.graph.hyperedges.map(row => String(row.id))).toContain("hyperedge:clock-tide");
    expect(first.evidence).toEqual([]);
    expect(second.graph.nodes.map(node => String(node.id))).toEqual(
      first.graph.nodes.map(node => String(node.id))
    );
    expect(second.evidence).toEqual([]);
    expect(fixture.getSlice).toHaveBeenCalledTimes(2);
    const closureQuery = fixture.getSlice.mock.calls[1]?.[0];
    expect(closureQuery?.seedNodeIds?.map(String)).toEqual(expect.arrayContaining([
      "node:mechanism",
      "node:tide"
    ]));
    expect(closureQuery?.limitNodes).toBe(2);
    expect(closureQuery?.limitEdges).toBe(0);
    expect(fixture.searchEvidence).not.toHaveBeenCalled();
    expect(fixture.kernelTrace.mock.calls
      .map(call => call[0])
      .find(event => event.label === "kernel.hot_neighborhood")
      ?.counts?.closureNodes).toBe(2);
  });

  it("uses unused closure capacity for already-closed resident nodes", async () => {
    vi.stubEnv("SCCE_HOT_NEIGHBORHOOD_NODES", "4");
    vi.stubEnv("SCCE_HOT_NEIGHBORHOOD_EDGES", "8");
    try {
      const graph = graphSlice([
        graphNode("node:first", ["sym:first"]),
        graphNode("node:second", ["sym:second"]),
        graphNode("node:third", ["sym:third"]),
        graphNode("node:tail", ["sym:tailmarker"])
      ], [], []);
      const fixture = runtimeFixture(graph);

      const result = await fixture.runtime.graphForText("tailmarker", {
        sourceAnchoringRequired: false,
        residentOnly: true
      });

      expect(fixture.getSlice).toHaveBeenCalledTimes(1);
      expect(fixture.getSlice.mock.calls[0]?.[0].limitNodes).toBe(4);
      expect(result.graph.nodes.map(node => String(node.id))).toContain("node:tail");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("traces retained closure nodes when they replace resident anchors", async () => {
    vi.stubEnv("SCCE_HOT_NEIGHBORHOOD_NODES", "4");
    vi.stubEnv("SCCE_HOT_NEIGHBORHOOD_EDGES", "8");
    try {
      const seed = graphNode("node:clock", ["sym:clock"]);
      const mechanism = graphNode("node:mechanism", ["sym:mechanism"]);
      const edge = graphEdge("edge:clock-mechanism", seed, mechanism, 0.9);
      const graph = graphSlice([
        seed,
        graphNode("node:second", ["sym:second"]),
        graphNode("node:third", ["sym:third"]),
        graphNode("node:fourth", ["sym:fourth"])
      ], [edge], []);
      const fixture = runtimeFixture(
        graph,
        [],
        graphSlice([mechanism], [], [])
      );

      const result = await fixture.runtime.graphForText("clock", {
        sourceAnchoringRequired: false,
        residentOnly: true
      });

      expect(result.graph.nodes.map(node => String(node.id))).toContain("node:mechanism");
      expect(fixture.kernelTrace.mock.calls
        .map(call => call[0])
        .find(event => event.label === "kernel.hot_neighborhood")
        ?.counts?.closureNodes).toBe(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps source-anchor semantic-frame lookup resident during a bounded factual turn", async () => {
    const semanticFrames = vi.fn(async (options?: { residentOnly?: boolean }): Promise<Array<{ frame: SemanticFrameRecord; surfaceUnits: string[] }>> => {
      expect(options).toEqual({ residentOnly: true });
      return [];
    });
    const fixture = runtimeFixture(graphSlice([], [], []), [], undefined, semanticFrames);
    fixture.searchEvidence.mockResolvedValue([]);

    const result = await fixture.runtime.graphForText("What was Charles Babbage known for?", {
      sourceAnchoringRequired: true,
      residentOnly: true
    });

    expect(result.evidence).toEqual([]);
    expect(semanticFrames).toHaveBeenCalledTimes(1);
    // No language class was supplied, so short units such as "was" remain source obligations. Five distinct
    // phrase queries and four symbol retries use the existing ordinary-turn budget, without deleting short words.
    expect(fixture.searchEvidence).toHaveBeenCalledTimes(9);
    expect(new Set(fixture.searchEvidence.mock.calls.map(call => JSON.stringify(call))).size).toBe(9);
  });

  it("keeps broad symbol postings out of a selective phrase query and uses them only for its empty-result retry", async () => {
    const fixture = runtimeFixture(graphSlice([], [], []));
    fixture.searchEvidence.mockResolvedValue([]);

    await fixture.runtime.graphForText("What was Charles Babbage known for?", {
      sourceAnchoringRequired: true,
      residentOnly: true
    });

    const featureQueries: string[][] = fixture.searchEvidence.mock.calls
      .map(call => (call as unknown as [{ features?: string[] }])[0]?.features ?? [])
      .filter(features => features.length > 0);
    expect(featureQueries.some(features => features.some(feature => feature.startsWith("anchor:bi:")))).toBe(true);
    expect(featureQueries.some(features => features.every(feature => feature.startsWith("anchor:sym:")))).toBe(true);
    for (const features of featureQueries.filter(features => features.some(feature => feature.startsWith("anchor:bi:")))) {
      expect(features.some(feature => feature.startsWith("anchor:sym:"))).toBe(false);
    }
  });

  it("spends the quoted-sequence query only for an explicit structural gap", async () => {
    const ordinaryFixture = runtimeFixture(graphSlice([], [], []));
    ordinaryFixture.searchEvidence.mockResolvedValue([]);

    await ordinaryFixture.runtime.graphForText("Orion valve pressure remains stable.", {
      sourceAnchoringRequired: true
    });
    const ordinaryCalls = ordinaryFixture.searchEvidence.mock.calls.length;

    // Each runtime owns a slice cache. Keep the controls independent so the
    // gap's structural retrieval mode is observed rather than served by the
    // ordinary request's empty cached result.
    const gapFixture = runtimeFixture(graphSlice([], [], []));
    gapFixture.searchEvidence.mockResolvedValue([]);
    await gapFixture.runtime.graphForText("Orion valve pressure remains stable ____.", {
      sourceAnchoringRequired: true
    });

    expect(gapFixture.searchEvidence.mock.calls.length).toBeGreaterThan(ordinaryCalls);
    const anchorSearch = gapFixture.kernelTrace.mock.calls
      .map(call => call[0])
      .find(event => event.stage === "graph.resolve.anchor_evidence_search");
    expect(anchorSearch?.support?.anchorFeatureGroups.length).toBeGreaterThan(5);
  });

  it("rejects cross-title mention evidence before hydrating a factual graph slice", async () => {
    const crossTitle = evidenceSpan(
      "evidence:lumen-engine",
      "Lumen Engine",
      "Armand Vega designed the Lumen Engine."
    );
    const fixture = runtimeFixture(graphSlice([], [], []));
    fixture.searchEvidence.mockResolvedValue([{
      span: crossTitle,
      score: 0.9,
      reason: "anchor mention"
    }]);

    const result = await fixture.runtime.graphForText("What was Armand Vega known for?", {
      sourceAnchoringRequired: true
    });

    expect(result.evidence).toEqual([]);
    expect(result.graph.nodes).toEqual([]);
    expect(result.graph.edges).toEqual([]);
    expect(fixture.getSlice).not.toHaveBeenCalled();
    expect(fixture.kernelTrace.mock.calls
      .map(call => call[0])
      .find(event => event.stage === "graph.resolve.anchor_admissibility")
      ?.support).toMatchObject({ sourceIdentityBoundEvidenceAbsent: true });
  });

  it.each(["direct_evidence", "profile_excerpt_evidence"])("hydrates source content independently of proof certification: %s", async forceClass => {
    const source = evidenceSpan(
      "evidence:armand-vega",
      "Armand Vega",
      "Armand Vega was an engineer."
    );
    source.trustVector = { forceClass };
    expect(isSourceContentEvidence(source)).toBe(true);
    expect(isSourceContentEvidence({ ...source, status: "quarantined" })).toBe(false);
    expect(isSourceContentEvidence({ ...source, trustVector: { forceClass: "learned_language_prior" } })).toBe(false);
    expect(evidenceProofBoundary(source).certifiesFactualProof).toBe(forceClass === "direct_evidence");
    const node = graphNode("node:armand-vega", ["sym:armand", "sym:vega"], [String(source.id)]);
    const fixture = runtimeFixture(graphSlice([node], [], []));
    fixture.searchEvidence.mockResolvedValue([{
      span: source,
      score: 0.9,
      reason: "source identity"
    }]);

    const result = await fixture.runtime.graphForText("What was Armand Vega known for?", {
      sourceAnchoringRequired: true
    });

    expect(result.evidence.map(span => String(span.id))).toEqual([String(source.id)]);
    expect(result.graph.nodes.map(row => String(row.id))).toEqual([String(node.id)]);
    expect(fixture.getSlice).toHaveBeenCalledTimes(1);
    expect(fixture.getSlice.mock.calls[0]?.[0]).toMatchObject({
      evidenceIds: [source.id],
      evidenceBoundOnly: true,
      radius: 0,
      limitNodes: expect.any(Number),
      limitEdges: expect.any(Number)
    });
    expect(fixture.getSlice.mock.calls[0]?.[0].limitNodes).toBeLessThanOrEqual(64);
    expect(fixture.getSlice.mock.calls[0]?.[0].limitEdges).toBeLessThanOrEqual(128);
  });

  it("searches evidence IDs before bounded graph materialization and widens only for missing proof coverage", async () => {
    const firstEvidence = evidenceSpan("evidence:first", "Clock", "The clock has a first mechanism.");
    const secondEvidence = evidenceSpan("evidence:second", "Clock", "The clock has a second mechanism.");
    const firstNode = graphNode("node:first", ["sym:clock"], [String(firstEvidence.id)]);
    const secondNode = graphNode("node:second", ["sym:mechanism"], [String(secondEvidence.id)]);
    const initialGraph = graphSlice([firstNode], [], []);
    const widenedGraph = graphSlice(
      [firstNode, secondNode],
      [graphEdge("edge:first-second", firstNode, secondNode, 0.9)],
      []
    );
    const fixture = runtimeFixture(initialGraph, [firstEvidence, secondEvidence]);
    fixture.searchEvidence.mockResolvedValue([
      { span: firstEvidence, score: 1, reason: "fixture" },
      { span: secondEvidence, score: 0.9, reason: "fixture" }
    ]);
    fixture.getSlice.mockImplementation(async query => query.radius === 0 ? initialGraph : widenedGraph);

    const result = await fixture.runtime.graphForTextUncached(
      "clock mechanism",
      ["sym:clock"],
      ["clock"],
      true
    );

    expect(fixture.searchEvidence).toHaveBeenCalledWith({ features: ["sym:clock"], limit: 40 });
    expect(result.graph.nodes.map(node => String(node.id))).toEqual(["node:first", "node:second"]);
    expect(result.graph.edges.map(edge => String(edge.id))).toEqual(["edge:first-second"]);
    expect(result.evidence.map(span => String(span.id))).toEqual([
      "evidence:first",
      "evidence:second"
    ]);
    expect(fixture.getSlice.mock.calls.map(([query]) => query.radius)).toEqual([0, 1]);
    expect(fixture.getSlice.mock.calls.every(([query]) =>
      query.evidenceBoundOnly === true
      && query.evidenceIds?.map(String).every(id => id === "evidence:first" || id === "evidence:second")
      && (query.limitNodes ?? 0) <= 64
      && (query.limitEdges ?? 0) <= 128
    )).toBe(true);
    expect(fixture.kernelTrace.mock.calls.map(([event]) => event.stage)).toContain("graph.resolve.evidence_first_widen");
  });

  it("single-flights repeated graph hydration and evidence loading across concurrent turns", async () => {
    const source = evidenceSpan("evidence:shared", "Clock", "The clock has a shared mechanism.");
    const node = graphNode("node:shared", ["sym:clock"], [String(source.id)]);
    const fixture = runtimeFixture(graphSlice([node], [], []), [source]);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    fixture.getSlice.mockImplementation(async query => {
      await gate;
      return {
        ...graphSlice([node], [], []),
        query,
        nodes: [node].slice(0, query.limitNodes ?? 1)
      };
    });

    const first = fixture.runtime.graphForEvidenceIds([String(source.id)]);
    await Promise.resolve();
    const second = fixture.runtime.graphForEvidenceIds([String(source.id)]);
    await Promise.resolve();

    expect(fixture.getSlice).toHaveBeenCalledTimes(1);
    release();
    const [firstValue, secondValue] = await Promise.all([first, second]);

    expect(secondValue).toBe(firstValue);
    expect(fixture.getEvidenceBatch).toHaveBeenCalledTimes(1);
    expect((await fixture.runtime.graphForEvidenceIds([String(source.id)])).graph.nodes).toEqual(firstValue.graph.nodes);
    expect(fixture.getSlice).toHaveBeenCalledTimes(1);
    expect(fixture.getEvidenceBatch).toHaveBeenCalledTimes(1);
  });

  it("shares the unrouted discourse proof lookup with the bounded resolver", async () => {
    const source = evidenceSpan("evidence:discourse-shared", "Clock", "The clock has a shared discourse proof.");
    const node = graphNode("node:discourse-shared", ["sym:clock"], [String(source.id)]);
    const fixture = runtimeFixture(graphSlice([node], [], []), [source]);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    fixture.getSlice.mockImplementation(async query => {
      await gate;
      return {
        ...graphSlice([node], [], []),
        query,
        nodes: [node].slice(0, query.limitNodes ?? 1)
      };
    });

    const first = fixture.runtime.graphForEvidenceIdsUnrouted([String(source.id)]);
    await Promise.resolve();
    const second = fixture.runtime.graphForEvidenceIdsUnrouted([String(source.id)]);
    await Promise.resolve();

    expect(fixture.getSlice).toHaveBeenCalledTimes(1);
    release();
    const [firstValue, secondValue] = await Promise.all([first, second]);
    expect(secondValue).toBe(firstValue);
    expect(fixture.getEvidenceBatch).toHaveBeenCalledTimes(1);
  });

  it("single-flights repeated source searches across concurrent factual turns", async () => {
    const fixture = runtimeFixture(graphSlice([], [], []));
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    fixture.searchEvidence.mockImplementation(async () => {
      await gate;
      return [];
    });

    const request = "What was Charles Babbage known for?";
    const first = fixture.runtime.graphForText(request, { sourceAnchoringRequired: true });
    await Promise.resolve();
    const second = fixture.runtime.graphForText(request, { sourceAnchoringRequired: true });
    await Promise.resolve();

    // The two turns keep their own admission/proof work, while equivalent
    // storage reads share the unresolved promise at the runtime boundary.
    expect(fixture.searchEvidence).toHaveBeenCalledTimes(5);
    expect(new Set(fixture.searchEvidence.mock.calls.map(call => JSON.stringify(call))).size).toBe(5);
    release();
    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(firstResult).toEqual(secondResult);
    expect(fixture.searchEvidence).toHaveBeenCalledTimes(9);
    expect(new Set(fixture.searchEvidence.mock.calls.map(call => JSON.stringify(call))).size).toBe(9);
  });

  it("reuses a completed anchor search across different requests until invalidated", async () => {
    const source = evidenceSpan("evidence:babbage", "Charles Babbage", "Charles Babbage designed the Analytical Engine.");
    const fixture = runtimeFixture(graphSlice([], [], []), [source]);
    fixture.searchEvidence.mockResolvedValue([{ span: source, score: 1, reason: "fixture" }]);

    await fixture.runtime.graphForText("What was Charles Babbage known for?", { sourceAnchoringRequired: true });
    const firstCalls = fixture.searchEvidence.mock.calls.map(call => JSON.stringify(call));
    expect(firstCalls.length).toBeGreaterThan(0);

    // A different request about the same subject shares anchor groups with
    // the first; those searches must not be re-issued to storage.
    await fixture.runtime.graphForText("When was Charles Babbage born?", { sourceAnchoringRequired: true });
    const secondCalls = fixture.searchEvidence.mock.calls.slice(firstCalls.length).map(call => JSON.stringify(call));
    expect(secondCalls.filter(call => firstCalls.includes(call))).toEqual([]);

    // Ingest invalidation drops the cached searches with every other cache.
    fixture.runtime.invalidate();
    await fixture.runtime.graphForText("What was Charles Babbage known for?", { sourceAnchoringRequired: true });
    const thirdCalls = fixture.searchEvidence.mock.calls
      .slice(firstCalls.length + secondCalls.length).map(call => JSON.stringify(call));
    expect(thirdCalls.some(call => firstCalls.includes(call))).toBe(true);
  });

  it("does not reuse a graph slice across cache identities", async () => {
    const source = evidenceSpan("evidence:identity", "Clock", "The clock has an identity-bound mechanism.");
    const node = graphNode("node:identity", ["sym:clock"], [String(source.id)]);
    const fixture = runtimeFixture(graphSlice([node], [], []), [source]);
    const first = await fixture.runtime.graphForEvidenceIds([String(source.id)]);
    fixture.runtime.invalidate();
    const second = await fixture.runtime.graphForEvidenceIds([String(source.id)]);

    expect(second).not.toBe(first);
    expect(fixture.getSlice).toHaveBeenCalledTimes(2);
    expect(fixture.getEvidenceBatch).toHaveBeenCalledTimes(2);
  });

  it("keeps retrieval policy on the typed caller boundary instead of recognizing code from request text", async () => {
    const prose = evidenceSpan("evidence:prose", "Rust", "Rust was created by Graydon Hoare.");
    const code = { ...evidenceSpan("evidence:code", "runtime.ts", "export function rustFact() { return 1; }"), mediaType: "text/typescript" };
    const fixture = runtimeFixture(graphSlice([], [], []), [prose, code]);
    fixture.searchEvidence.mockResolvedValue([
      { span: prose, score: 1, reason: "fixture" },
      { span: code, score: 0.9, reason: "fixture" }
    ]);

    const factual = await fixture.runtime.graphForTextUncached("What is Rust?", ["sym:rust"], ["rust"], true, false);
    expect(factual.evidence.map(span => String(span.id))).toEqual(["evidence:prose"]);

    const program = await fixture.runtime.graphForTextUncached("Inspect runtime.ts", ["sym:runtime"], ["runtime"], true, true);
    // The requested exact source owner leads; allowing source code preserves the unrelated prose candidate too.
    expect(program.evidence.map(span => String(span.id))).toEqual(["evidence:code", "evidence:prose"]);
  });

  it("does not reuse a warmed model-only function-unit cache when a continuation population is supplied", async () => {
    const fixture = runtimeFixture(graphSlice([], [], []));
    fixture.searchEvidence.mockResolvedValue([]);
    const languageModels = [emptyLanguageModel()];

    await fixture.runtime.graphForText("Who was Alpha Beta Gamma?", {
      sourceAnchoringRequired: true,
      languageModels
    });
    fixture.kernelTrace.mockClear();

    await fixture.runtime.graphForText("What was Alpha Beta Gamma known for?", {
      sourceAnchoringRequired: true,
      languageModels,
      continuationPopulation: continuationPopulation(["alpha", "beta"])
    });

    const searchedGroups = fixture.kernelTrace.mock.calls
      .map(call => call[0])
      .find(event => event.stage === "graph.resolve.anchor_evidence_search")
      ?.support?.anchorFeatureGroups as string[][] | undefined;
    const fullSubjectGroup = searchedGroups?.find(group => group.includes("anchor:bi:beta|gamma"));
    expect(fullSubjectGroup).toBeDefined();
    expect(fullSubjectGroup).not.toContain("anchor:bi:alpha|beta");
  });
});

function emptyLanguageModel(): KneserNeyModel {
  return {
    schema: "scce.kneser_ney.v2",
    order: 1,
    discount: 0.75,
    observedSymbolCount: 0,
    vocabularySize: 0,
    counts: {},
    contextCounts: {},
    continuationCounts: {},
    contextContinuationTypes: {},
    totalContinuationTypes: 0,
    unigramCounts: {},
    totalUnigramCount: 0,
    vocabulary: [],
    successorIndex: {},
    successorOverflowCounts: {},
    backoffWeights: {},
    baseContinuations: []
  };
}

function continuationPopulation(leading: readonly string[]): LanguageContinuationPopulation {
  const continuationCounts: Record<string, number> = {};
  for (let index = 0; index < 160; index += 1) {
    const first = String.fromCharCode(97 + Math.floor(index / 26));
    const second = String.fromCharCode(97 + (index % 26));
    continuationCounts[`fixture${first}${second}`] = 10_000 - index;
  }
  for (let index = 0; index < leading.length; index += 1) continuationCounts[leading[index]!] = 20_000 - index;
  return { languageId: "language.fixture", modelCount: 2_000, continuationCounts };
}

function runtimeFixture(
  graph: GraphSlice,
  evidence: EvidenceSpan[] = [],
  closureGraph?: GraphSlice,
  sourceAnchorSemanticFramesCached: (options?: { residentOnly?: boolean }) => Promise<Array<{ frame: SemanticFrameRecord; surfaceUnits: string[] }>> = async () => []
) {
  const getSlice = vi.fn(async (query: GraphSliceQuery) => {
    const selected = query.seedNodeIds?.length && closureGraph ? closureGraph : graph;
    return {
      ...selected,
      nodes: selected.nodes.slice(0, query.limitNodes ?? selected.nodes.length)
    };
  });
  const getEvidenceBatch = vi.fn(async () => evidence);
  const searchEvidence = vi.fn(async (): Promise<EvidenceSearchResult[]> => {
    throw new Error("resident creative graph retrieval must not search evidence");
  });
  const kernelTrace = vi.fn();
  const storage = {
    graph: { getSlice },
    evidence: { getEvidenceBatch, searchEvidence }
  } as unknown as ScceKernelDeps["storage"];
  const failures: string[] = [];
  const runtime = createRuntimeGraphRetrieval({
    deps: { storage },
    clock: createClock({ fixedTime: 1_000 }),
    hasher: createHasher(),
    candidates: undefined as never,
    failures,
    cacheMs: 60_000,
    kernelTrace,
    sourceAnchorSemanticFramesCached
  });
  return { runtime, failures, getSlice, getEvidenceBatch, searchEvidence, kernelTrace };
}

function graphSlice(nodes: GraphNode[], edges: GraphEdge[], hyperedges: Hyperedge[]): GraphSlice {
  return {
    nodes,
    edges,
    hyperedges,
    bounded: true,
    query: {}
  };
}

function graphNode(id: string, features: string[], evidenceIds: string[] = []): GraphNode {
  return {
    id: id as GraphNode["id"],
    typeId: "dimension:concept" as GraphNode["typeId"],
    representation: {},
    alpha: 0.7,
    evidenceIds: evidenceIds as GraphNode["evidenceIds"],
    features,
    createdAt: 1,
    updatedAt: 1,
    metadata: {}
  };
}

function graphEdge(
  id: string,
  source: GraphNode,
  target: GraphNode,
  potential: number
): GraphEdge {
  return {
    id: id as GraphEdge["id"],
    source: source.id,
    target: target.id,
    relationId: "relation:associated" as GraphEdge["relationId"],
    alpha: potential,
    weight: potential,
    temporalScope: { validFrom: 1 },
    evidenceIds: [],
    createdAt: 1,
    updatedAt: 1,
    metadata: {}
  };
}

function graphHyperedge(
  id: string,
  members: GraphNode[],
  potential: number,
  provenanceRefs: string[] = []
): Hyperedge {
  return {
    schema: "scce.hyperedge.v2",
    id: id as Hyperedge["id"],
    relationId: "relation:co-occurs" as Hyperedge["relationId"],
    participantPorts: members.map((node, index) => ({
      portId: `port.${index}`,
      roleId: "role.fixture",
      nodeId: node.id,
      valueKind: "fixture",
      realization: "observed",
      evidenceIds: provenanceRefs as Hyperedge["evidenceIds"]
    })),
    memberNodeIds: members.map(node => node.id),
    qualifiers: {},
    modality: {},
    evidenceIds: provenanceRefs as Hyperedge["evidenceIds"],
    weightVector: { alpha: potential },
    temporalScope: { validFrom: 1 },
    provenanceRefs,
    createdAt: 1,
    updatedAt: 1
  };
}

function evidenceSpan(
  id: string,
  title = "",
  text = "source evidence"
): EvidenceSpan {
  return {
    id: id as EvidenceSpan["id"],
    sourceId: "source:test" as EvidenceSpan["sourceId"],
    sourceVersionId: "source-version:test" as EvidenceSpan["sourceVersionId"],
    chunkId: "chunk:test" as EvidenceSpan["chunkId"],
    contentHash: "content:test" as EvidenceSpan["contentHash"],
    mediaType: "text/plain",
    byteStart: 0,
    byteEnd: 16,
    charStart: 0,
    charEnd: 16,
    text,
    textPreview: text,
    languageHints: {},
    scriptHints: {},
    trustVector: {},
    provenance: title ? {
      title,
      canonicalUri: `https://example.test/${encodeURIComponent(title)}`,
      sourceVersionId: "source-version:test",
      charRange: [0, text.length]
    } : {},
    features: ["sym:clock"],
    status: "promoted",
    alpha: 0.8,
    observedAt: 1
  };
}
