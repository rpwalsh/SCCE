// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  boundaryProfileFor,
  createClock,
  createCorrectionMemory,
  createHasher,
  createIdFactory,
  createInventionConstruct,
  createLanguageMemoryRuntime,
  createMouth,
  createSemanticEntailmentEngine,
  deriveTurnRequirementField,
  creativeRequestFrameContentTerms,
  creativeSurfaceSentenceUnits,
  INTERACTION_FEATURE_IDS,
  detailPolicyForProfile,
  featureSet,
  inventionConstructNode,
  scoreSurfaceEnergy,
  toJsonValue,
  type CandidateSurface,
  type ConstructGraph,
  type DiscoursePlan,
  type EvidenceId,
  type EvidenceSpan,
  type FieldState,
  type JsonValue,
  type LanguageProfile,
  type LanguageGenerationInput,
  type SourceVersion,
  type SurfaceEnergyComponent,
  type SurfaceEnergyContext,
  type SurfacePlan
} from "../index.js";

describe("creative Mouth production boundary", () => {
  it("preserves creative subject control when the current owner request is also session evidence", async () => {
    const clock = createClock({ fixedTime: 86000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const languageRuntime = createLanguageMemoryRuntime({ idFactory: ids, hasher });
    const generated: LanguageGenerationInput[] = [];
    const generate = languageRuntime.generate.bind(languageRuntime);
    languageRuntime.generate = input => { generated.push(input); return generate(input); };
    const requestText = "Write a short scene about a sailor who befriends a clockmaker.";
    const source = sourceVersion(ids, clock.now());
    const owner = { ...evidenceSpan(ids, source, requestText, 0, clock.now()), mediaType: "application/scce-session-turn+json",
      provenance: { sourceSystem: "conversation-session", roleId: "session.role.owner" },
      trustVector: { forceClass: "session_owner_turn_evidence" } };
    const field = emptyField(requestText, 0.68);
    const entailment = createSemanticEntailmentEngine({ idFactory: ids, hasher }).check({ text: requestText,
      evidence: [owner], nodes: [], field, createdAt: clock.now() });
    const construct = creativeConstruct(owner.id, ids);
    const requirementField = { ...deriveTurnRequirementField({ requestText }), trace: { activations: [
      { id: "source.control", kind: "pattern", requestSpanRole: "control", span: { charStart: 0, charEnd: [..."Write a short scene about"].length } }
    ] } };
    const mouth = createMouth({ languageMemory: languageRuntime, correctionMemory: createCorrectionMemory({ idFactory: ids, hasher }),
      hashText: text => hasher.digestHex(text) });
    await mouth.speak({ requestText, requirementField, construct, field, languageProfile: languageProfile(source, clock.now()), evidence: [owner],
      entailment, languageMemory: languageRuntime.hydrate({ models: [], units: [], patterns: [] }),
      selectedCandidate: creativeCandidate(construct, owner.id, owner.id), requestedAuthority: "creative" });
    const section = generated.find(input => input.frames?.some(frame => frame.id === "frame:creative-section"));
    expect(section).toBeDefined();
    expect(section?.choiceSeed).toContain("a sailor who befriends a clockmaker.");
    expect(section?.choiceSeed).not.toContain("Write a short scene about");
    expect(section?.contextSymbols).not.toContain(requestText);
    // Long-anchor content terms steer as trailing context (ec72305: seed is
    // context, not prompt echo); the instruction itself must not be context.
    for (const instruction of ["write", "short", "scene", "about"]) {
      expect(section?.contextSymbols?.map(symbol => symbol.toLowerCase())).not.toContain(instruction);
    }
  });
  it("carries typed request role spans into creative realization constraints", () => {
    const requestText = "Compose a fable about river stones";
    const span = (text: string, charStart: number) => ({
      text,
      charStart,
      charEnd: charStart + text.length,
      byteStart: charStart,
      byteEnd: charStart + Buffer.byteLength(text),
      language: "fixture",
      script: "fixture"
    });
    const frame = {
      schema: "scce.creative_request_frame.v1" as const,
      id: "frame:fixture",
      compilerId: "compiler:fixture",
      focus: { id: "role:focus", roleId: "role.focus", span: span("fable", 10) },
      arguments: [{ id: "role:about", roleId: "role.argument", span: span("river stones", 22) }],
      sourceActivationIds: []
    };
    expect(creativeRequestFrameContentTerms(frame, requestText).map(term => term.text)).toEqual(["fable", "river", "stones"]);
  });
  it("does not turn a full-request frame focus into creative content", () => {
    const requestText = "Write a short scene about a sailor who befriends a clockmaker.";
    const start = requestText.indexOf("sailor");
    const clockmaker = requestText.indexOf("clockmaker");
    const span = (text: string, charStart: number) => ({ text, charStart, charEnd: charStart + [...text].length,
      byteStart: Buffer.byteLength(requestText.slice(0, charStart)), byteEnd: Buffer.byteLength(requestText.slice(0, charStart) + text) });
    const frame = { schema: "scce.creative_request_frame.v1" as const, id: "frame.source", compilerId: "compiler.source",
      focus: { id: "focus", roleId: "scce.request.role.focus", span: span(requestText, 0) },
      arguments: [
        { id: "subject", roleId: "role.subject", span: span("sailor", start) },
        { id: "companion", roleId: "role.companion", span: span("clockmaker", clockmaker) }
      ], sourceActivationIds: ["source.pattern"] };
    expect(creativeRequestFrameContentTerms(frame, requestText).map(term => term.text)).toEqual(["sailor", "clockmaker"]);
  });
  it("keeps a generated multi-sentence surface as ordered discourse units", () => {
    const units = creativeSurfaceSentenceUnits("The premise stays bounded. The second move explains how updates remain reversible.");

    expect(units).toEqual([
      { text: "The premise stays bounded.", role: "answer" },
      { text: "The second move explains how updates remain reversible.", role: "support" }
    ]);
  });

  it("keeps the admitted discourse roles when creative sentences align with its plan", () => {
    const plan = {
      units: [
        { id: "disc:creative:instruction", role: "instruction" },
        { id: "disc:creative:conclusion", role: "conclusion" }
      ]
    } as DiscoursePlan;

    const units = creativeSurfaceSentenceUnits("First motion. Second motion.", plan);

    expect(units).toEqual([
      { text: "First motion.", role: "instruction" },
      { text: "Second motion.", role: "conclusion" }
    ]);
  });

  it("binds reordered generated sentences through learned move frame ids", () => {
    const plan = {
      units: [
        { id: "disc:instruction", role: "instruction", frameIds: ["frame:instruction"] },
        { id: "disc:conclusion", role: "conclusion", frameIds: ["frame:conclusion"] }
      ]
    } as DiscoursePlan;
    const moves = [
      { id: "move:conclusion", role: "opaque", text: "Second.", sourcePieceIds: [], frameIds: ["frame:conclusion"], atomIds: [], support: 1, information: 1, symbolCount: 1 },
      { id: "move:instruction", role: "opaque", text: "First.", sourcePieceIds: [], frameIds: ["frame:instruction"], atomIds: [], support: 1, information: 1, symbolCount: 1 }
    ];
    expect(creativeSurfaceSentenceUnits("Second. First.", plan, moves)).toEqual([
      { text: "Second.", role: "conclusion" },
      { text: "First.", role: "instruction" }
    ]);
  });

  it("implements the exact creative surface equation without treating invented content as a fake fact", () => {
    const plan = creativeSurfacePlan("Constraint-safe graph index with bounded updates");
    const construct = creativeConstruct("evidence:premise" as EvidenceId);
    const context: SurfaceEnergyContext = {
      construct,
      requestedAuthority: "creative",
      surfacePlan: plan,
      expectedForce: "creative",
      proofVerdict: "insufficient_evidence",
      fieldSummary: { contradictionPressure: 0.11, actionability: 0.72 },
      languagePrior: { surfaces: ["ordinary tree index"], activation: 0.74, fit: 0.81 },
      styleVector: [0.62, 0.45, 0.72],
      requiredEntities: [],
      requiredNumbers: [],
      requiredCaveats: []
    };

    const result = scoreSurfaceEnergy({
      id: "surface:creative:equation",
      text: "Constraint-safe graph index with bounded updates",
      force: "creative",
      evidenceIds: [],
      languageActivation: 0.74,
      languageFit: 0.81,
      semanticPreservation: 0.91,
      importedPieceIds: []
    }, context);

    const byId = new Map(result.components.map(component => [component.id, component]));
    // Neutral composition: every component weighs 1.
    const expected =
      raw(byId, "surface.creative.meaning_preservation") +
      raw(byId, "surface.creative.constraint_coverage") +
      raw(byId, "surface.creative.kn_fluency") +
      raw(byId, "surface.creative.style_fit") +
      raw(byId, "surface.creative.surface_novelty") +
      raw(byId, "surface.creative.actionability") -
      raw(byId, "surface.creative.repetition") -
      raw(byId, "surface.creative.contradiction_leak") -
      raw(byId, "surface.creative.fake_factual_authority") -
      raw(byId, "surface.creative.learned_prior_citation_risk");

    expect(result.valid).toBe(true);
    expect(raw(byId, "surface.creative.fake_factual_authority")).toBe(0);
    expect(result.surfaceScore).toBeCloseTo(expected, 8);
    expect(result.energy).toBeCloseTo(-expected, 8);
    expect(JSON.stringify(result.trace)).toContain("surface.creative.bootstrap.v1");

    const externallyAssertive = scoreSurfaceEnergy({
      id: "surface:creative:fake-authority",
      text: "Constraint-safe graph index with bounded updates",
      force: "observed",
      evidenceIds: [],
      languageFit: 0.81,
      semanticPreservation: 0.91
    }, context);
    expect(raw(new Map(externallyAssertive.components.map(component => [component.id, component])), "surface.creative.fake_factual_authority")).toBe(1);
  });

  it("answers a creative request through the surviving generation path, never through the removed structural-creative realizer", async () => {
    const clock = createClock({ fixedTime: 87000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const languageRuntime = createLanguageMemoryRuntime({ idFactory: ids, hasher });
    const generationContexts: string[][] = [];
    const generate = languageRuntime.generate.bind(languageRuntime);
    languageRuntime.generate = input => {
      generationContexts.push([...(input.contextSymbols ?? [])]);
      return generate(input);
    };
    const source = sourceVersion(ids, clock.now());
    const premise = evidenceSpan(ids, source, "The graph uses bounded-degree adjacency lists.", 0, clock.now());
    const unrelated = evidenceSpan(ids, source, "An unrelated benchmark reports a fixed latency after the observatory beacon.", 128, clock.now());
    const field = emptyField("Invent a bounded graph index", 0.68);
    const entailment = createSemanticEntailmentEngine({ idFactory: ids, hasher }).check({
      text: "Invent a bounded graph index",
      evidence: [premise, unrelated],
      nodes: [],
      field,
      createdAt: clock.now()
    });
    const construct = creativeConstruct(premise.id, ids);
    const selectedCandidate = creativeCandidate(construct, premise.id, unrelated.id);
    const mouth = createMouth({
      languageMemory: languageRuntime,
      correctionMemory: createCorrectionMemory({ idFactory: ids, hasher }),
      hashText: text => hasher.digestHex(text)
    });
    const languageMemory = languageRuntime.hydrateFromImportedBrain({
      importRunId: "creative-mouth",
      models: [],
      observations: [],
      units: [],
      patterns: [],
      semanticFrames: []
    });
    const input = {
      construct,
      field,
      languageProfile: languageProfile(source, clock.now()),
      evidence: [premise, unrelated],
      entailment: { ...entailment, force: "invented" as const, evidenceIds: [premise.id, unrelated.id] },
      languageMemory,
      selectedCandidate,
      requestedAuthority: "creative" as const,
      dialogueUserStyleProfile: {
        schema: "scce.dialogue.policy_profile.v1" as const,
        weights: {},
        preferredVocabulary: ["river"],
        rejectedPhrases: []
      },
      dialogueContinuity: {
        activeTask: "river continuity",
        establishedFacts: ["river fact"],
        unresolvedSlots: ["river unresolved"]
      },
      calibrationTaskClass: "task.creative_generation"
    };

    const first = await mouth.speak(input);
    const second = await mouth.speak(input);
    const correctedTurn = await mouth.speak({ ...input, dialogueRejectedAssumptions: ["bounded graph index"] });
    const compact = await mouth.speak({
      ...input,
      dialogueUserStyleProfile: { ...input.dialogueUserStyleProfile, weights: { [INTERACTION_FEATURE_IDS.compactness]: 0.92 } }
    });
    const expanded = await mouth.speak({
      ...input,
      dialogueUserStyleProfile: { ...input.dialogueUserStyleProfile, weights: { [INTERACTION_FEATURE_IDS.compactness]: 0.08 } }
    });
    const structuralTrace = record(record(first.realizationTrace.languageMemory).structuralCreative);
    const selectedAudit = record(first.realizationTrace.selected.audit);
    const producerAuthority = record(selectedAudit.producerAuthority);
    const inventionBinding = record(producerAuthority.binding);
    for (const result of [first, second, correctedTurn, compact, expanded]) {
      const emitted = record(record(result.realizationTrace.walshSurfaceEnergy).emitted);
      expect(result.surfaceValid).toBe(emitted.valid);
      expect(result.hardSurfaceViolationIds).toEqual(
        (emitted.hardViolations as Array<{ id: string }>).map(violation => violation.id)
      );
    }

    expect(first.force).toBe("creative");
    expect(first.text.trim().length).toBeGreaterThan(0);
    expect(first.text).toBe(second.text);
    expect(producerAuthority.kind).toBe("licensed_invention");
    expect(inventionBinding.schema).toBe("scce.mouth.invention_surface_binding.v1");
    expect(JSON.stringify(inventionBinding.factualPremises)).toContain(String(premise.id));
    expect(JSON.stringify(inventionBinding.factualPremises)).not.toContain(String(unrelated.id));
    expect(generationContexts.some(context => context.includes("river"))).toBe(true);
    expect(generationContexts.some(context => context.includes("river continuity"))).toBe(true);
    // Supplied material must hand the generator its ordered continuation
    // point. Length-ranked opening units previously dropped this final
    // source anchor, so an expansion could restart with a canned prefix.
    expect(generationContexts.some(context => context.includes("beacon"))).toBe(true);
    expect(JSON.stringify(correctedTurn.surfacePlan.audit)).toContain("bounded graph index");
    expect(record(compact.realizationTrace.discoursePlan).targetDetailProfileId)
      .not.toBe(record(expanded.realizationTrace.discoursePlan).targetDetailProfileId);
    // The structural-creative narrative realizer (english-structural-realizer.ts)
    // is fully removed: this lane is permanently absent, not conditionally gated.
    expect(structuralTrace).toMatchObject({
      selectionBound: false,
      preflightAdmitted: false,
      realizationAdmitted: false
    });

    const untyped = await mouth.speak({
      ...input,
      construct: { ...construct, nodes: [] },
      selectedCandidate: { ...selectedCandidate, id: "candidate:generated:creative:spoof", claimBases: ["invented"] }
    });
    expect(untyped.text).toBe("");
    expect(untyped.realizationAvailability.status).toBe("realization_unavailable");
  });

});

function creativeConstruct(basisEvidenceId: EvidenceId, ids?: ReturnType<typeof createIdFactory>): ConstructGraph {
  const invention = {
    ...createInventionConstruct({
      id: "invention:bounded-index",
      title: "Bounded graph index",
      proposalSurface: "Constraint-safe graph index with bounded updates and a validation pass.",
      artifactKindIds: ["artifact.algorithm"],
      basisEvidenceIds: [basisEvidenceId],
      basisPriorIds: ["prior:graph-pattern"],
      noveltyScore: 0.78,
      supportScore: 0.61,
      riskScore: 0.27
    }),
    trace: toJsonValue({
      source: "invention-planner",
      constraintCoverage: 1,
      graphCoherence: 0.74,
      novelty: 0.78,
      languageRealizability: 0.81,
      usefulness: 0.76,
      risk: 0.27,
      repetition: 0.04,
      unsupportedFactualAssertion: 0,
      proposalRealization: {
        path: "learned_structural_composition",
        sourcePieceIds: ["prior:graph-pattern"],
        structuralSourceIds: ["prior:graph-pattern"],
        structuralSentenceCount: 1
      },
      constraints: [
        { id: "constraint:bounded", surface: "bounded updates", weight: 1, satisfied: true },
        { id: "constraint:validation", surface: "validation pass", weight: 0.8, satisfied: true }
      ],
      claimBasis: [
        { id: "claim:premise", surface: "bounded-degree adjacency lists", force: "observed", evidenceIds: [basisEvidenceId], kind: "factual_premise" },
        { id: "claim:invention", surface: "constraint-safe graph index", force: "invented", evidenceIds: [], kind: "invention" },
        { id: "claim:performance", surface: "lower update cost in an untested workload", force: "conjectured", evidenceIds: [], kind: "performance_prediction" }
      ],
      untestedPerformanceClaim: true
    })
  };
  return {
    id: ids?.constructId({ fixture: "creative-mouth" }) ?? "construct:creative-mouth" as ConstructGraph["id"],
    episodeId: ids?.episodeId() ?? "episode:creative-mouth" as ConstructGraph["episodeId"],
    forceVector: {},
    nodes: [
      {
        id: "construct:insufficient",
        kind: "construct:insufficient_support",
        label: "prior boundary",
        metadata: toJsonValue({ schema: "scce.insufficient_support_construct.v1" })
      },
      inventionConstructNode(invention)
    ],
    edges: [],
    artifacts: []
  };
}

function creativeCandidate(construct: ConstructGraph, premise: EvidenceId, unrelated: EvidenceId): CandidateSurface {
  const proposal = record(construct.nodes.find(node => node.kind === "construct:invention")?.metadata).proposalSurface;
  return {
    id: "candidate:creative:selected",
    kind: "creative-candidate",
    answer: typeof proposal === "string" ? proposal : "Constraint-safe graph index with bounded updates.",
    force: "invented",
    evidenceIds: [premise, unrelated],
    scores: {
      support: 0.61,
      contradiction: 0.05,
      faithfulness: 0.86,
      alphaPressure: 0.62,
      actionability: 0.76,
      evidenceCoverage: 0.5,
      novelty: 0.78,
      realizability: 0.81,
      constraintCoverage: 1,
      graphCoherence: 0.74,
      languageRealizability: 0.81,
      usefulness: 0.76,
      risk: 0.27,
      repetition: 0.04,
      unsupportedFactualAssertion: 0,
      creativeSelectionScore: 0.69
    },
    boundaries: ["generated-not-evidence"],
    audit: {}
  };
}

function creativeSurfacePlan(proposition: string): SurfacePlan {
  const detailProfileId = "surface.detail.profile.1";
  const detail = detailPolicyForProfile(detailProfileId, undefined);
  const boundary = boundaryProfileFor({ scriptId: "fixture-script" });
  const pointId = "surface:creative:point";
  return {
    thesis: pointId,
    orderedPoints: [{
      id: pointId,
      constructNodeId: "invention:bounded-index",
      proposition,
      force: "creative",
      evidenceIds: [],
      role: "answer",
      support: 0.61,
      contradiction: 0.02,
      realizationConstraints: {}
    }],
    realizationFrames: [],
    requiredTerms: [],
    forbiddenSurfaces: [],
    evidenceBindings: [],
    forceBindings: [{ pointId, force: "creative", constructForce: "CreativeConstruct", support: 0.61, contradiction: 0.02 }],
    caveatBindings: [],
    constructForces: [{ id: "CreativeConstruct", weight: 1, source: "fixture" }],
    targetLanguage: "fixture-language",
    targetScript: "fixture-script",
    styleProfileId: "surface.style.fixture",
    style: { name: "fixture", density: detail.density, formality: 0.45, creativity: 0.72, exposeProofTerms: false },
    detailProfileId,
    boundaryProfile: boundary,
    audit: {}
  };
}

function sourceVersion(ids: ReturnType<typeof createIdFactory>, now: number): SourceVersion {
  const text = "The graph uses bounded-degree adjacency lists. An unrelated benchmark reports a fixed latency.";
  const bytes = Buffer.from(text);
  const uri = "fixture://creative-mouth/source";
  return {
    sourceId: ids.sourceId("fixture", uri),
    sourceVersionId: ids.sourceVersionId(bytes),
    namespace: "fixture",
    canonicalUri: uri,
    contentHash: ids.contentHash(bytes),
    mediaType: "text/plain",
    observedAt: now,
    byteLength: bytes.length,
    sourceTrust: { identity: 0.9, integrity: 0.9, parserReliability: 0.9, directness: 0.9, authority: 0.9, freshness: 0.9, independenceGroup: "fixture:creative-mouth", accessScope: "fixture", licenseStatus: "fixture" },
    metadata: {}
  };
}

function evidenceSpan(ids: ReturnType<typeof createIdFactory>, source: SourceVersion, text: string, byteStart: number, now: number): EvidenceSpan {
  const bytes = Buffer.from(text);
  const contentHash = ids.contentHash(bytes);
  return {
    id: ids.evidenceId({ sourceVersionId: source.sourceVersionId, byteStart, byteEnd: byteStart + bytes.length, spanHash: contentHash }),
    sourceId: source.sourceId,
    sourceVersionId: source.sourceVersionId,
    chunkId: ids.chunkId({ sourceVersionId: source.sourceVersionId, byteStart, byteEnd: byteStart + bytes.length, chunkHash: contentHash }),
    contentHash,
    mediaType: source.mediaType,
    byteStart,
    byteEnd: byteStart + bytes.length,
    charStart: byteStart,
    charEnd: byteStart + text.length,
    text,
    textPreview: text,
    languageHints: {},
    scriptHints: {},
    trustVector: { sourceTrust: source.sourceTrust, forceClass: "direct_evidence" },
    provenance: { sourceSystem: "fixture", provenanceClass: "direct_evidence", sourceVersionId: source.sourceVersionId },
    features: featureSet(text, 96),
    status: "promoted",
    alpha: 0.88,
    observedAt: now
  };
}

function languageProfile(source: SourceVersion, now: number): LanguageProfile {
  return {
    id: "fixture-language",
    sourceVersionId: source.sourceVersionId,
    scripts: [{ script: "fixture-script", mass: 1 }],
    symbolShapes: [],
    charNgrams: [],
    direction: "unknown",
    entropy: 0.2,
    createdAt: now
  };
}

function emptyField(request: string, actionability: number): FieldState {
  const matrix = { nodes: [], values: [] };
  return {
    requestFeatures: featureSet(request, 64),
    seeds: [],
    active: [],
    ppf: [],
    ppfDiagnostics: {},
    alphaTrace: {
      alpha: 0.7,
      thresholds: { virtual: 0.49, visible: 0.7, bonded: 0.8366600265340756, structural: 0.51 },
      relations: [],
      adjacency: matrix,
      laplacian: matrix,
      normalizedLaplacian: matrix,
      surfaces: { pressure: 0.2, drift: 0.38, contradiction: 0.04, bond: 0.1, risk: 0.12, actionability },
      contradictionMass: 0.04,
      bondedLeakage: 0
    },
    causalMass: []
  };
}

function raw(components: Map<string, SurfaceEnergyComponent>, id: string): number {
  const component = components.get(id);
  if (!component) throw new Error(`missing component ${id}`);
  return component.raw;
}

function record(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}
