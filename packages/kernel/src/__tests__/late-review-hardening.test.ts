// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { assistantForceClass } from "../assistant-force.js";
import { candidateCommitmentInventory, candidateCommitmentsLicensed, prepareCommitmentInventory } from "../candidate-commitment-inventory.js";
import { CAPABILITY_DEMONSTRATION_SCHEMA, compileCapabilityDemonstrations } from "../capability-construction.js";
import { deriveClosedClassWords } from "../closed-class-words.js";
import { createConnectorGovernance, defaultConnectorConfigs } from "../connector-governance.js";
import { trainKneserNey } from "../kneser-ney.js";
import { createCorrectionMemory, createIdFactory, createLanguageMemoryRuntime, createMouth } from "../index.js";
import { createPatchTransactionPlan } from "../patch-transaction.js";
import { createClock, createHasher, featureSet, toJsonValue } from "../primitives.js";
import { DEFAULT_POLICY } from "../safety.js";
import type { ConstructGraph, EvidenceSpan, FieldState, LanguageProfile, SemanticEntailmentResult } from "../types.js";

// Late mouth/agentic review findings: graceful degradation, closed-class
// fallback, capability-demonstration gating, explicit denial, connector
// commit deadlock, patch trust paths, prepared commitment inventory.

const DOC = [
  "The Zorblax pump moves 42 litres per minute.",
  "The Zorblax pump was built in 1998 by the Halden workshop.",
  "The pump is made of brass and oak and the pump is kept in the north shed.",
  "The workshop is in the valley and the valley is north of the river."
].join(" ");

describe("premise_contradicted force (7)", () => {
  it("labels a refuted premise as contradicted, not insufficient", () => {
    expect(assistantForceClass({ proofVerdict: "contradicted", contradiction: 0.9 })).toBe("premise_contradicted");
    expect(assistantForceClass({ proofVerdict: "insufficient_evidence", support: 0.01 })).toBe("insufficient_support");
  });
});

describe("capability demonstrations are opt-in (6)", () => {
  it("compiles nothing without an explicit request, and compiles with one", () => {
    const hasher = createHasher();
    const text = JSON.stringify({ schema: CAPABILITY_DEMONSTRATION_SCHEMA, examples: [{
      request: "α «𝒜» β «한국어»", capabilityId: "outlook.create_draft",
      payload: { subject: "𝒜", body: "한국어", to: ["owner@example.invalid"] },
      bindings: [{ path: ["subject"], startCodePoint: 3, endCodePoint: 4 }, { path: ["body"], startCodePoint: 9, endCodePoint: 12 }]
    }] });
    const contentHash = `sha256_${hasher.digestHex(text)}` as EvidenceSpan["contentHash"];
    const evidence = [{ id: "evidence.action", sourceId: "source.action", sourceVersionId: "version.action",
      contentHash, text, charStart: 0, charEnd: [...text].length, status: "promoted" }] as unknown as EvidenceSpan[];
    const owner = { sourceId: evidence[0]!.sourceId, sourceVersionId: evidence[0]!.sourceVersionId, contentHash, profileId: "profile.action" };
    expect(compileCapabilityDemonstrations({ sourceText: text, owner, evidence, hasher, updatedAt: 1 })).toEqual([]);
    expect(compileCapabilityDemonstrations({ sourceText: text, owner, evidence, hasher, updatedAt: 1, explicitRequest: false })).toEqual([]);
    expect(compileCapabilityDemonstrations({ sourceText: text, owner, evidence, hasher, updatedAt: 1, explicitRequest: true }).length).toBeGreaterThan(0);
  });
});

describe("patch trust paths (5)", () => {
  const plan = (path: string) => () => createPatchTransactionPlan({ operations: [{ kind: "create", path, content: "x" }] });
  it("refuses .git/.scce/config at any depth", () => {
    for (const path of [".git/config", "vendor/repo/.git/hooks/pre-commit", ".scce/state.json", "sub/.scce/config.json",
      "scce.config.json", "scce.qa-brain.config.json", ".env", "app/.env.local", ".ssh/id_ed25519", "nested/.ssh/authorized_keys"]) {
      expect(plan(path), path).toThrow(/host trust machinery/);
    }
  });
  it("still allows project content", () => {
    expect(plan("src/index.ts")).not.toThrow();
    expect(plan(".github/workflows/ci.yml")).not.toThrow();
    expect(plan("config/app.json")).not.toThrow();
  });
});

describe("connector commit admission (4)", () => {
  it("explicit approval admits a commit-phase call; the operator grant alone does not", () => {
    const governance = createConnectorGovernance();
    const config = defaultConnectorConfigs().find(row => row.id === "outlook.graph")!;
    const quota = { connectorId: config.id, sessionId: "s", requestsUsed: 0, spendCents: 0, failures: 0, bytesRead: 0 };
    const policy = { ...DEFAULT_POLICY, allowMutation: true, alphaRiskCeiling: 1 };
    const grantOnly = governance.admit({ config: { ...config, enabled: true }, quota, phase: "commit", policy, temporaryOperatorGrant: true });
    expect(grantOnly.allowed).toBe(false);
    const approved = governance.admit({ config: { ...config, enabled: true }, quota, phase: "commit", policy, approved: true });
    expect(approved.allowed).toBe(true);
  });
});

describe("prepared commitment inventory + closed-class fallback (2, 3)", () => {
  it("prepared inventory matches the one-shot inventory", () => {
    const material = {
      evidenceTexts: [{ id: "ev.1", text: DOC }],
      conversationTurns: [{ turnId: "t1", turnIndex: 0, surface: "How much does the Zorblax pump move?" }],
      claimBases: [],
      closedClass: ["the", "is", "of", "in"]
    };
    const prepared = prepareCommitmentInventory(material);
    for (const text of ["The Zorblax pump moves 42 litres per minute", "The Zorblax pump moves 99 litres"]) {
      expect(prepared.inventory(text)).toEqual(candidateCommitmentInventory({ ...material, text }));
    }
  });

  it("a one-document brain derives a closed class that licenses its own sentence", () => {
    const model = trainKneserNey(DOC, { order: 3 });
    const closedClass = [...deriveClosedClassWords({ models: [model] })];
    expect(closedClass.length).toBeGreaterThan(0);
    const inventory = candidateCommitmentInventory({
      text: "The Zorblax pump moves 42 litres per minute.",
      evidenceTexts: [{ id: "ev.1", text: DOC }],
      conversationTurns: [{ turnId: "t1", turnIndex: 0, surface: "How much does the Zorblax pump move?" }],
      claimBases: [],
      closedClass
    });
    expect(inventory.closedClassMeasured).toBe(true);
    expect(candidateCommitmentsLicensed(inventory)).toBe(true);
  });
});

// --- Mouth composition: 1-doc brain answers its own doc; false premise gets an explicit No (1, 7, 9) ---

const clock = createClock({ fixedTime: 31_000, stepMs: 1 });
const hasher = createHasher();
const ids = () => createIdFactory({ clock, hasher, deterministicReplay: true });
const languageRuntime = () => createLanguageMemoryRuntime({ idFactory: ids(), hasher });

function evidenceSpan(text: string): EvidenceSpan {
  const bytes = Buffer.from(text);
  const contentHash = ids().contentHash(bytes);
  const sourceVersionId = ids().sourceVersionId(bytes);
  return {
    id: ids().evidenceId({ sourceVersionId, byteStart: 0, byteEnd: bytes.length, spanHash: contentHash }),
    sourceId: ids().sourceId("fixture", "fixture://zorblax"),
    sourceVersionId,
    chunkId: ids().chunkId({ sourceVersionId, byteStart: 0, byteEnd: bytes.length, chunkHash: contentHash }),
    contentHash,
    mediaType: "text/plain",
    byteStart: 0,
    byteEnd: bytes.length,
    charStart: 0,
    charEnd: text.length,
    text,
    textPreview: text,
    languageHints: {},
    scriptHints: { script: "Latn" },
    trustVector: { forceClass: "direct_evidence" },
    provenance: { sourceSystem: "fixture", provenanceClass: "direct_evidence", uri: "fixture://zorblax", title: "Zorblax pump", sourceVersionId },
    features: featureSet(text, 128),
    status: "promoted",
    alpha: 0.9,
    observedAt: clock.now()
  } as EvidenceSpan;
}

function entailment(input: {
  claimText: string;
  verdict: "entailed" | "contradicted";
  evidence: EvidenceSpan;
}): SemanticEntailmentResult {
  const contradicted = input.verdict === "contradicted";
  return {
    claim: { id: "claim:zorblax", text: input.claimText },
    verdict: input.verdict,
    semanticVerdict: input.verdict,
    force: contradicted ? "contradicted" : "proved",
    support: contradicted ? 0.1 : 0.92,
    contradiction: contradicted ? 0.95 : 0,
    faithfulnessLcb: 0.9,
    confidence: { verdict: input.verdict, support: 0.9, contradiction: contradicted ? 0.95 : 0, faithfulnessLcb: 0.9, supportingEvidence: 1, sourceVersions: [], structuralCoverage: 1, roleCoverage: 1, relationCompatibility: 1, transformationSupport: 1, causalMass: 0, stability: 1, satisfiedObligations: 1, requiredObligations: 1 },
    scores: {},
    obligations: [],
    mappings: [],
    transforms: [],
    counterexamples: contradicted ? [{
      id: "counterexample:zorblax-quantity",
      kind: "quantity",
      claimText: "99 litres",
      evidenceIds: [input.evidence.id],
      sourceVersionIds: [input.evidence.sourceVersionId],
      contradiction: 0.95,
      reason: "quantity-mismatch",
      audit: toJsonValue({ metadata: { matched: { kind: "quantity", value: "42 litres" } } })
    }] : [],
    missing: [],
    proof: {
      id: "proof:zorblax",
      claimId: "claim:zorblax",
      verdict: contradicted ? "contradicted" : "proved",
      confidence: {},
      proofGraph: { nodes: [], edges: [] },
      evidenceIds: [input.evidence.id],
      transformIds: [],
      scores: {},
      validatorVersion: "fixture",
      createdAt: clock.now()
    },
    evidenceIds: [input.evidence.id],
    boundaries: []
  } as unknown as SemanticEntailmentResult;
}

async function speak(input: { requestText: string; claimText: string; verdict: "entailed" | "contradicted" }) {
  const evidence = evidenceSpan(DOC);
  const trained = trainKneserNey(DOC, { order: 3 });
  const languageMemory = languageRuntime().hydrateFromImportedBrain({
    importRunId: "one-doc",
    models: [{
      id: "ngram:one-doc:3",
      streamId: "stream.one-doc",
      languageHint: "fixture",
      maxOrder: trained.order,
      discount: trained.discount,
      modelJson: { model: trained as never, sourceSystem: "fixture" },
      updatedAt: 1
    }],
    observations: [],
    units: [],
    patterns: [],
    semanticFrames: []
  });
  const construct = {
    id: ids().constructId({ fixture: "one-doc" }),
    episodeId: ids().episodeId(),
    forceVector: {},
    nodes: [{ id: "family:answer", kind: "construct:answer", label: "fixture.answer", metadata: {} }],
    edges: [],
    artifacts: []
  } as unknown as ConstructGraph;
  const field = {
    requestFeatures: featureSet(input.requestText, 64),
    seeds: [], active: [], ppf: [], ppfDiagnostics: {},
    alphaTrace: { alpha: 0.7, thresholds: { virtual: 0.49, visible: 0.7, bonded: 0.84, structural: 0.51 }, relations: [], adjacency: { nodes: [], values: [] }, laplacian: { nodes: [], values: [] }, normalizedLaplacian: { nodes: [], values: [] }, surfaces: { pressure: 0.2, drift: 0, contradiction: 0, bond: 0, risk: 0, actionability: 0.4 }, contradictionMass: 0, bondedLeakage: 0 },
    causalMass: []
  } as unknown as FieldState;
  const languageProfile = {
    id: "fixture-language",
    sourceVersionId: evidence.sourceVersionId,
    scripts: [{ script: "Latn", mass: 1 }],
    symbolShapes: [], charNgrams: [], direction: "ltr", entropy: 0.2, createdAt: clock.now()
  } as unknown as LanguageProfile;
  return createMouth({
    languageMemory: languageRuntime(),
    correctionMemory: createCorrectionMemory({ idFactory: ids(), hasher }),
    hashText: text => hasher.digestHex(text)
  }).speak({
    construct,
    field,
    languageProfile,
    evidence: [evidence],
    entailment: entailment({ claimText: input.claimText, verdict: input.verdict, evidence }),
    languageMemory,
    requestText: input.requestText,
    requestedAuthority: "factual"
  });
}

describe("mouth composition on a one-document brain (9)", () => {
  it("answers its own document when nothing synthesized survives", async () => {
    const spoken = await speak({
      requestText: "How much does the Zorblax pump move?",
      claimText: "The Zorblax pump moves 42 litres per minute.",
      verdict: "entailed"
    });
    expect(spoken.text).toContain("42 litres");
    expect(spoken.realizationAvailability.status).toBe("realized");
  });

  it("gives a false premise an explicit No with the supported value", async () => {
    const spoken = await speak({
      requestText: "Does the Zorblax pump move 99 litres per minute?",
      claimText: "The Zorblax pump moves 99 litres per minute.",
      verdict: "contradicted"
    });
    expect(spoken.text.startsWith("No.")).toBe(true);
    expect(spoken.text).toContain("42 litres");
    expect(spoken.text).not.toContain("99");
  });
});
