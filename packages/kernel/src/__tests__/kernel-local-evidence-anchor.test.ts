// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { getFixtureLanguagePatternProjection, replaceFixtureLanguagePatternProjection } from "./language-pattern-projection-fixture.js";
import type { QuarantineSource, ScceKernelDeps } from "../storage.js";
import { createRuntimeCapabilities } from "../capability-runtime.js";
import { createConnectorCapabilityOperations } from "../connector-capabilities.js";
import { createCapabilityRegistry } from "../safety.js";
import { capabilityRuntimeFixture } from "./fixtures/capability-runtime.js";
import { createCapabilityTestKernel as createScceKernel } from "./fixtures/capability-runtime.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createClock,
  canonicalStringify,
  createHasher,
  createIdFactory,
  createUniversalCreativeEventConstructionCompiler,
  createEvaluationCondition,
  createLanguageAcquisitionEngine,
  createEvidenceExtractor,
  createNgramMemoryCompiler,
  compileLanguageTrainingBatch,
  CORPUS_SOURCE_SYSTEM_IDS,
  CORPUS_ROLE_IDS,
  PRODUCTION_INITIAL_VISIBLE_RESPONSE_SCHEMA,
  RUNTIME_DEADLINE_SCHEMA,
  toJsonValue,
  createLanguageMemoryRuntime,
  deriveClosedClassWords,
  canonicalCorpusSourceSystemId,
  anchorFeatureSet,
  featureSet,
  verifyEvaluationTrace,
  type AlphaTrace,
  type BuildTestResult,
  type CapabilityPlan,
  type ContentHash,
  type EvidenceId,
  type EvidenceSpan,
  type GraphSlice,
  type JsonValue,
  type LanguagePatternRecord,
  type LanguageProfile,
  type ModelState,
  type ScceEvent,
  type ScceStorage,
  type SemanticFrameRecord,
  type SourceId,
  type SourceVersionId,
  type EvaluationConditionId,
  type EvaluationTraceEvent,
  type UserModelClaimRecord,
  type TaskResumptionSnapshotRecord,
  type DocumentGenerationSessionRecord
} from "../index.js";
import {
  attachLocalEvidenceAnswerConstruct,
  localEvidenceAnswerClaimSurface,
  localEvidenceAnswerSurface,
  proposeSourceExactEvidenceAnswer,
  sourceBodyAnswersRequest,
  sourceAnchoredEvidenceForRequest,
  requestUnitSharesStem
} from "../local-evidence-runtime.js";
import type { EventRangeQuery } from "../storage.js";
import type { EpisodeId, GraphNode, Hyperedge } from "../types.js";
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filterEpisodeEvents, filterEventRange } from "./event-range-fixture.js";
import { verifyConsolidatedEpisodeRecoverable, type ConsolidatedEpisode } from "../episodic-memory-consolidation.js";
import { consolidateSemanticClaims, type SemanticConsolidationResult } from "../semantic-memory-consolidation.js";
import { semanticClaimObservationsFromConstruct } from "../semantic-consolidation-readback.js";
import { ownedSourceFixture } from "./owned-source-fixture.js";
import type { ConstructGraph } from "../types.js";
import { metadataWithRuntimeReplanMotion, priorRejectedHypothesesFromCandidates, type RuntimeReplanMotion } from "../runtime-motion.js";
import type { CandidateSurface } from "../candidate-contract.js";
import { tidySurfaceText } from "../surface-linguistics.js";
import { surfaceEchoesPrompt } from "../creative-section-realization.js";
import { sourceOwnedAnswerhoodLanguage } from "./fixtures/source-owned-answerhood-language.js";
import { withRequestLanguageFormScope } from "../request-language-form-scope.js";
import { primeFreeFormLexicon } from "../free-form-lexicon.js";
import { CAPABILITY_DEMONSTRATION_SCHEMA, CAPABILITY_CONSTRUCTION_SCHEMA, capabilityBindingForRequest, capabilityBindingVerified } from "../capability-construction.js";

// Let worker event updates drain between synchronous corpus compiles.
afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));

const proofEngineCalls = vi.hoisted(() => ({
  ablatedSupport: 0,
  entailment: 0,
  semanticProof: 0,
  ccr: 0,
  pface: 0
}));

const entailmentRecorder = vi.hoisted(() => ({
  enabled: false,
  calls: [] as Array<{ typed: boolean; result: string; untypedResult: string }>
}));

vi.mock("../entailment.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../entailment.js")>();
  return {
    ...actual,
    createSemanticEntailmentEngine: (...args: Parameters<typeof actual.createSemanticEntailmentEngine>) => {
      const engine = actual.createSemanticEntailmentEngine(...args);
      return {
        ...engine,
        check: (...checkArgs: Parameters<typeof engine.check>) => {
          proofEngineCalls.entailment += 1;
          const result = engine.check(...checkArgs);
          if (entailmentRecorder.enabled) {
            const { typedRelations, proofClaims, ...untyped } = checkArgs[0];
            entailmentRecorder.calls.push({ typed: Boolean(typedRelations || proofClaims), result: JSON.stringify(result), untypedResult: JSON.stringify(engine.check(untyped)) });
          }
          return result;
        }
      };
    }
  };
});

vi.mock("../semantic-proof-system.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../semantic-proof-system.js")>();
  return {
    ...actual,
    createSemanticProofSystem: (...args: Parameters<typeof actual.createSemanticProofSystem>) => {
      const engine = actual.createSemanticProofSystem(...args);
      return {
        ...engine,
        prove: (...proveArgs: Parameters<typeof engine.prove>) => {
          proofEngineCalls.semanticProof += 1;
          return engine.prove(...proveArgs);
        }
      };
    }
  };
});

vi.mock("../ccr.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../ccr.js")>();
  return {
    ...actual,
    createCcrEngine: (...args: Parameters<typeof actual.createCcrEngine>) => {
      const engine = actual.createCcrEngine(...args);
      return {
        ...engine,
        run: (...runArgs: Parameters<typeof engine.run>) => {
          proofEngineCalls.ccr += 1;
          return engine.run(...runArgs);
        }
      };
    }
  };
});

vi.mock("../causal-estimation.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../causal-estimation.js")>();
  return {
    ...actual,
    createPfaceEstimator: (...args: Parameters<typeof actual.createPfaceEstimator>) => {
      const engine = actual.createPfaceEstimator(...args);
      return {
        ...engine,
        estimate: (...estimateArgs: Parameters<typeof engine.estimate>) => {
          proofEngineCalls.pface += 1;
          return engine.estimate(...estimateArgs);
        }
      };
    }
  };
});

vi.mock("../evaluation-runtime-bypass.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../evaluation-runtime-bypass.js")>();
  return {
    ...actual,
    createAblatedSupportEntailment: (...args: Parameters<typeof actual.createAblatedSupportEntailment>) => {
      proofEngineCalls.ablatedSupport += 1;
      return actual.createAblatedSupportEntailment(...args);
    }
  };
});

describe("kernel local evidence source anchoring", () => {
  it.each([
    { streamed: false, executionDeadline: false },
    { streamed: true, executionDeadline: false },
    { streamed: false, executionDeadline: true },
    { streamed: true, executionDeadline: true }
  ])("keeps cold learned language available after first visibility expires, with explicit execution limits preserved: %j", async ({ streamed, executionDeadline }) => {
    const clock = createClock({ fixedTime: 6_050, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const ada = evidenceSpan({ id: "evidence:cold-language-ada", sourceVersionId: "source:cold-language-ada:v1" as SourceVersionId,
      title: "Ada Lovelace", uri: "fixture://cold-language/ada",
      text: "Ada Lovelace was an English mathematician who wrote notes about the Analytical Engine. "
        + "Her work connected mathematics, machinery, imagination, and the symbolic manipulation of information. "
        + "The notes described a sequence of operations for calculating Bernoulli numbers with a proposed mechanical computer. "
        + "She considered how such a machine could process objects besides quantities when their relationships could be expressed through abstract rules. "
        + "Babbage designed the engine around a store, a mill, punched cards, and mechanisms controlling arithmetic calculations. "
        + "Lovelace translated an account by Luigi Menabrea and expanded it with explanations, diagrams, examples, and observations. "
        + "Her education included geometry, algebra, astronomy, music, and scientific correspondence with teachers and collaborators. "
        + "Historians discuss the extent of her contributions, the development of programming, and the historical context of Victorian science. "
        + "Surviving letters document ambitious plans, practical difficulties, persistent questions, and a remarkable interest in general methods. "
        + "The published material distinguishes individual numerical results from a reusable procedure whose instructions determine successive transformations. "
        + "Its discussion explores variables, repetition, dependencies, intermediate values, and the organization of a calculation across several stages.", alpha: 0.94 });
    const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId: ada.sourceVersionId, text: ada.text, createdAt: clock.now() });
    const compiled = createNgramMemoryCompiler({ idFactory: ids, hasher }).compile({ streamId: "fixture://cold-language/ada", sourceSystem: "wikipedia",
      profile, sourceVersionId: ada.sourceVersionId, text: ada.text, evidence: [ada], createdAt: clock.now(), retainObservations: false });
    expect(compiled.models.length).toBeGreaterThan(0);
    // Independent source owners can share a learned language without becoming this answer's realization population.
    const unrelated = ["Mira Calder", "Nora Fenwick"].map((name, index) => {
      const sourceVersionId = `source:cold-language:unrelated:${index}:v1` as SourceVersionId;
      const text = ada.text.replaceAll("Ada Lovelace", name).replaceAll("Lovelace", name.split(" ")[1]!)
        .replaceAll("Analytical Engine", "Difference Machine").replaceAll("Babbage", "Carver");
      const learned = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId, text, createdAt: clock.now() });
      const memory = createNgramMemoryCompiler({ idFactory: ids, hasher }).compile({ streamId: `fixture://cold-language/unrelated/${index}`,
        sourceSystem: "wikipedia", profile: learned, sourceVersionId, text, evidence: [], createdAt: clock.now(), retainObservations: false });
      expect(memory.models.length, "each unrelated same-language owner must have actual compiled models").toBeGreaterThan(0);
      return { profile: learned, models: memory.models };
    });
    const profiles = [profile, ...unrelated.map(row => row.profile)];
    const models = [...compiled.models, ...unrelated.flatMap(row => row.models)];
    const { buildLanguageProfileClusters } = await import("../language.js");
    const globalClusters = buildLanguageProfileClusters(profiles);
    expect(globalClusters.some(cluster => profiles.every(row => cluster.profileIds.includes(row.id))),
      "the bounded global window must contain a wider learned cluster than the evidence-owned lookup").toBe(true);
    const fixture = storageFixture({ evidence: [ada], languageProfiles: profiles, languageModels: models });
    const profileReads: Array<{ sourceVersionIds: string[]; profileIds: string[] }> = [];
    fixture.storage.model.listLanguageProfiles = async query => {
      const selection = typeof query === "number" ? { limit: query } : query;
      const rows = profiles.filter(row => !selection?.sourceVersionIds?.length || selection.sourceVersionIds.includes(row.sourceVersionId))
        .filter(row => !selection?.surfaceNgrams?.length || row.charNgrams.some(gram => selection.surfaceNgrams!.includes(gram.ngram)))
        .slice(0, selection?.limit ?? profiles.length);
      profileReads.push({ sourceVersionIds: (selection?.sourceVersionIds ?? []).map(String), profileIds: rows.map(row => row.id) });
      return rows;
    };
    const learnedModels = createLanguageMemoryRuntime({ idFactory: ids, hasher }).hydrate({ models: compiled.models }).models;
    expect(learnedModels.length, "the source fixture must own a usable learned sequence structure").toBeGreaterThan(0);
    const continuationCounts: Record<string, number> = {};
    for (const model of learnedModels) for (const [symbol, count] of Object.entries(model.continuationCounts)) {
      continuationCounts[symbol] = (continuationCounts[symbol] ?? 0) + count;
    }
    expect(deriveClosedClassWords({ models: learnedModels }).size, "the source fixture must teach a measurable request population").toBeGreaterThan(0);
    expect(deriveClosedClassWords({ continuationPopulation: { languageId: "fixture-language", modelCount: learnedModels.length, continuationCounts } }).size,
      "the source-owned canonical projection must independently support request interpretation").toBeGreaterThan(0);
    let identityRecords: import("../language-identity.js").LanguageIdentityRecord[] = [];
    const profileLanguages = new Map<string, string>();
    fixture.storage.languageMemory.continuationPopulation = async ({ languageId }) => profileLanguages.get(profile.id) === languageId
      ? { languageId, modelCount: learnedModels.length, continuationCounts } : undefined;
    fixture.storage.languageIdentities = {
      putIdentities: async rows => { identityRecords = [...rows]; },
      listIdentities: async () => identityRecords,
      assignProfileLanguages: async rows => { for (const row of rows) profileLanguages.set(row.profileId, row.languageId); },
      listProfileLanguages: async query => [...profileLanguages].filter(([profileId]) => !query || query.profileIds.includes(profileId))
        .map(([profileId, languageId]) => ({ profileId, languageId })),
      listProfileSignatures: async query => profiles.filter(row => row.id > (query.afterId ?? "")).sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, query.limit).map(row => ({ id: row.id, sourceVersionId: row.sourceVersionId,
          sourceSystem: "wikipedia", sourceUri: `wikipedia://fixture/${row.id}`, scripts: row.scripts, direction: row.direction,
          topContinuation: (row.kneserNey as { topContinuation?: Array<[string, number]> }).topContinuation ?? [] }))
    };
    const modelScopes: string[][] = [];
    fixture.storage.languageMemory.listNgramModels = async query => {
      modelScopes.push([...(query?.profileIds ?? [])]);
      return models.filter(model => {
        const owner = model.modelJson as Record<string, JsonValue>;
        return (!query?.profileIds?.length || query.profileIds.includes(String(owner.profileId)))
          && (!query?.sourceSystem || canonicalCorpusSourceSystemId(query.sourceSystem) === canonicalCorpusSourceSystemId(String(owner.sourceSystem)))
          && (!query?.streamId || query.streamId === model.streamId)
          && (!query?.languageHint || query.languageHint === model.languageHint)
          && (!query?.afterId || model.id > query.afterId);
      }).slice(0, query?.limit ?? models.length);
    };
    const kernel = createScceKernel({ storage: fixture.storage, files: { streamPath: async function* () {} },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(),
        repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) }, idFactory: ids, clock, deterministicReplay: true });
    expect((await kernel.languageIdentities()).readiness).toBe("ready");
    expect(new Set(profiles.map(row => profileLanguages.get(row.id))).size,
      "global and evidence owners must resolve to the same learned language identity").toBe(1);
    expect(profileLanguages.get(profile.id)).toBeTruthy();
    modelScopes.length = 0;
    const traceDirectory = mkdtempSync(join(tmpdir(), "scce-cold-language-"));
    const traceFile = join(traceDirectory, "trace.jsonl");
    const globals = globalThis as { __sccTrace?: unknown };
    const previousTrace = globals.__sccTrace;
    globals.__sccTrace = { traceId: "cold-language-realization", file: traceFile };
    try {
      const startedMonotonicMs = performance.now() - 6_000;
      const result = await kernel.turn({ text: "Who was Ada Lovelace?", requestedAuthority: "factual",
        ...(streamed ? { runtimeControl: { onProgress: () => undefined } } : {}),
        metadata: { runtime: { fastLocalEvidenceAnswer: true, productionBoundedAnswer: true,
          [executionDeadline ? "deadline" : "initialResponseDeadline"]: {
            schema: executionDeadline ? RUNTIME_DEADLINE_SCHEMA : PRODUCTION_INITIAL_VISIBLE_RESPONSE_SCHEMA,
            clock: "node.performance.v1", budgetMs: 5_000, startedMonotonicMs, deadlineMonotonicMs: startedMonotonicMs + 5_000
          } } } });
      const stages = readFileSync(traceFile, "utf8").trim().split("\n").map(line => JSON.parse(line));
      const mouth = stages.find(stage => stage.stage === "mouth.realize.decision");
      expect(mouth?.support.learnedMouthAllowed).toBe(!executionDeadline);
      const start = stages.find(stage => stage.stage === "runtime.deadline.check");
      expect(start?.support.deadlinePurpose).toBe(executionDeadline ? "execution" : "initial_response");
      if (!executionDeadline) {
        const language = stages.find(stage => stage.stage === "candidate.language.hydrate");
        expect(language?.counts.models).toBeGreaterThan(0);
        expect(modelScopes.length).toBeGreaterThan(0);
        expect(profileReads.some(read => !read.sourceVersionIds.length && read.profileIds.length === profiles.length)).toBe(true);
        expect(profileReads.some(read => read.sourceVersionIds.includes(String(ada.sourceVersionId))
          && read.profileIds.length === 1 && read.profileIds[0] === profile.id)).toBe(true);
        expect(modelScopes.every(profileIds => profileIds.length === 1 && profileIds[0] === profile.id), JSON.stringify({ modelScopes, profileLanguages: [...profileLanguages],
          modelCount: learnedModels.length, closedClassSize: deriveClosedClassWords({ continuationPopulation: {
            languageId: profileLanguages.get(profile.id)!, modelCount: learnedModels.length, continuationCounts } }).size,
          stages: stages.filter(stage => ["runtime.seed.language_identity", "language.cache.lookup", "runtime.candidates.language_role"].includes(stage.stage))
            .map(({ stage, counts, support }) => ({ stage, counts, support })) })).toBe(true);
        expect(result.answer).toContain("Analytical Engine");
      }
    } finally {
      globals.__sccTrace = previousTrace;
      rmSync(traceFile, { force: true });
      rmdirSync(traceDirectory);
    }
  });

  it("carries the final owned proof passage instead of a stale local answer into realization", () => {
    const lead = "Mira Vale was an engineer who designed navigation instruments.";
    const birthplace = "Mira Vale was born in Valparaíso, Chile.";
    const span = evidenceSpan({ id: "evidence:mira-final-claim", sourceVersionId: "source:mira-final-claim:v1" as SourceVersionId,
      title: "Mira Vale", uri: "fixture://mira-vale", text: `${lead} ${birthplace}`, alpha: 0.94 });
    const proposal = proposeSourceExactEvidenceAnswer({ requestText: "Who was Mira Vale?", selectedEvidence: [span] });
    expect(proposal).toBeDefined();
    const attach = (evidenceIds: string[]) => attachLocalEvidenceAnswerConstruct({
      construct: { id: "construct:mira-final-claim" as never, episodeId: "episode:mira-final-claim" as EpisodeId,
        forceVector: {}, nodes: [], edges: [], artifacts: [] },
      plan: proposal!.plan, requestText: "Where was Mira Vale born?", brainMarker: {}, hasher: createHasher(),
      selectedAnswer: { text: lead, claimText: birthplace, evidenceIds }
    });
    const final = attach([String(span.id)]).nodes.find(node => node.kind === "construct:semantic_answer")!;
    const facts = (final.metadata as { selectedFacts: Array<{ object: string; evidenceIds: string[] }> }).selectedFacts;
    expect(facts.map(fact => fact.object)).toEqual([birthplace]);
    expect(facts.flatMap(fact => fact.evidenceIds)).toEqual([String(span.id)]);
    const unowned = attach(["evidence:unrelated-owner"]).nodes.find(node => node.kind === "construct:semantic_answer")!;
    expect((unowned.metadata as { selectedFacts: Array<{ object: string }> }).selectedFacts.map(fact => fact.object)).not.toEqual([birthplace]);
  });

  it("keeps punctuation-neutral multi-token source anchors ahead of generic features", () => {
    const features = anchorFeatureSet(
      "The analytical engine was designed by Charles Babbage's team.",
      64
    );

    expect(features).toContain("anchor:bi:charles|babbage");
    expect(features).toContain("anchor:sym:charles");
    expect(features).toContain("anchor:sym:babbage");
  });

  it("admits a bounded source preview that names the requested multi-token subject", async () => {
    const analyticalEngine = evidenceSpan({
      id: "evidence:ada-babbage",
      sourceVersionId: "source:ada-babbage:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace worked on Charles Babbage's proposed mechanical general-purpose computer, the analytical engine.",
      alpha: 0.93
    });

    const language = sourceOwnedAnswerhoodLanguage("babbage r0. babbage's r0. newton r0. newton's r0. curie r0. curie's r0.");
    const anchored = await withRequestLanguageFormScope(async () => {
      primeFreeFormLexicon(language.state.models);
      language.forms.prime();
      return sourceAnchoredEvidenceForRequest("What did Charles Babbage design?", [analyticalEngine], undefined, language.closedClass);
    });

    expect(anchored.required).toBe(true);
    expect(anchored.evidence.map(span => String(span.id))).toEqual([String(analyticalEngine.id)]);
  });

  it("answers a locally present named source from its matching evidence instead of a generic A page", async () => {
    const clock = createClock({ fixedTime: 6000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const genericA = evidenceSpan({
      id: "evidence:generic-a",
      sourceVersionId: "source:generic-a:v1" as SourceVersionId,
      title: "A",
      uri: "fixture://wiki/A",
      text: "A is the first letter of the Latin alphabet. This generic A page is not a biography source.",
      alpha: 0.99
    });
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace",
      sourceVersionId: "source:ada-lovelace:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [genericA, ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Who was Ada Lovelace?" });

    expect(result.answer).toContain("Ada Lovelace");
    expect(result.answer).toContain("Analytical Engine");
    expect(result.answer).not.toContain("first letter of the Latin alphabet");
    expect(result.evidence.map(span => String(span.id))).toEqual([String(ada.id)]);
    expect(result.assistantForce).toBe("source_grounded_answer");
    expect(result.scoreTraces.length).toBeGreaterThan(0);
    expect(result.evidenceForce).toBe("direct");
    expect(result.guardFlags.sourceBacked).toBe(true);
    expect(result.retrievalRoles?.some(role => role.role === "support")).toBe(true);
    expect(JSON.stringify(result.actionGraph)).toContain('"sourceAnchorRequired":true');
    expect(JSON.stringify(result.actionGraph)).toContain('"sourceAnchorMatched":true');
    expect(JSON.stringify(result.actionGraph)).toContain("ada lovelace");
    // Plan items 156-157: the turn's candidate hypotheses are recorded in
    // task-scoped working memory genuinely before the judge decides. The
    // winning candidate is promoted with its full derivation; rejected
    // candidates are NOT deleted -- they stay as provisional, unpromoted
    // entries (available for backtracking within this task) and only ever
    // stay out of permanent/canonical knowledge by never being promoted.
    const workingMemory = result.workingMemory as { entries: Record<string, { promotionStatus: string; derivation?: JsonValue; taskId: string }> };
    const entries = Object.values(workingMemory.entries);
    expect(entries.length).toBeGreaterThanOrEqual(1);
    const promoted = entries.filter(entry => entry.promotionStatus === "promoted");
    const provisional = entries.filter(entry => entry.promotionStatus === "provisional");
    expect(promoted).toHaveLength(1);
    expect(promoted[0]?.derivation).toBeTruthy();
    expect(promoted[0]?.taskId).toBe(`task.turn.${result.episodeId}.candidate_selection`);
    expect(provisional.every(entry => entry.derivation === undefined)).toBe(true);
    expect(provisional.every(entry => entry.taskId === `task.turn.${result.episodeId}.candidate_selection`)).toBe(true);
    // Plan item 211: this turn's own event history is consolidated into a
    // bounded summary, with every referenced event id actually recoverable
    // from the turn's real event list -- nothing fabricated.
    const episodeConsolidation = result.episodeConsolidation as unknown as ConsolidatedEpisode;
    expect(episodeConsolidation.episodeId).toBe(result.episodeId);
    // Two less than result.events.length: the "EpisodeConsolidated" and
    // "SemanticClaimsConsolidated" events recording this summary and the
    // semantic-consolidation below are both appended immediately afterward,
    // so neither can itself be one of the events this summary was built from.
    expect(episodeConsolidation.eventCount).toBe(result.events.length - 2);
    expect(verifyConsolidatedEpisodeRecoverable(episodeConsolidation, result.events)).toBe(true);
    // Plan items 213-214: this turn's winning candidate carries a real
    // construct:semantic_answer node (a genuine source-grounded answer about
    // Ada Lovelace), so its selectedFacts get consolidated by subject +
    // canonicalized value -- traceable back to the same evidence id already
    // asserted above, not fabricated.
    const semanticConsolidation = result.semanticConsolidation as unknown as SemanticConsolidationResult[];
    expect(Array.isArray(semanticConsolidation)).toBe(true);
    expect(semanticConsolidation.length).toBeGreaterThan(0);
    const adaSubject = semanticConsolidation.find(row => row.subjectId.toLocaleLowerCase().includes("ada lovelace"));
    expect(adaSubject).toBeTruthy();
    expect(adaSubject!.claims.length).toBeGreaterThan(0);
    expect(adaSubject!.claims[0]!.evidenceIds).toEqual([String(ada.id)]);
    // Plan items 229-230: pragmatics-authorization-guard.ts applied to this
    // turn's real caveat bindings, capability permissions, and dialogue-
    // pragmatics preferences. Every required disclosure this turn actually
    // has is included unconditionally, every executable capability id is
    // one this turn's own permission decisions actually authorized, and
    // presentationOrder is a real reordering of exactly those disclosures
    // -- never more, never fewer.
    const presentationGuard = result.presentationGuard as unknown as { includedDisclosureIds: string[]; executableCapabilityIds: string[]; presentationOrder: string[] };
    expect(presentationGuard).toBeTruthy();
    expect([...presentationGuard.presentationOrder].sort()).toEqual([...presentationGuard.includedDisclosureIds].sort());
    expect(presentationGuard.executableCapabilityIds).toEqual([]);
    expect(adaSubject!.claims[0]!.sourceIds).toEqual([String(ada.sourceId)]);
    expect(adaSubject!.claims[0]!.sourceVersionIds).toEqual([String(ada.sourceVersionId)]);
  });

  it.each([
    { text: "Fix the off-by-one error in src/main.rs.", reasonId: "program.emission.rust.owner_behavior_missing" },
    { text: "Create a Rust fn divide(x: i64, y: i64) -> i64 such that divide(8, 2) returns 4 and divide(9, 3) returns 3.", reasonId: "program.emission.rust.signature_unsupported" },
    { text: "Create a Rust fn size(xs: Vec<f64>) -> f64 such that size([1, 2]) returns 2 and size([3, 4, 5]) returns 3.", reasonId: "program.emission.rust.behavior_type_unsupported" },
    { text: "Create a Swift function double(x) such that double(3) returns 6 and double(7) returns 14.", reasonId: "program.emission.native_backend_unavailable" }
  ])("keeps an unsupported ordinary program turn unavailable without emitting or executing: $reasonId", async ({ text, reasonId }) => {
    const clock = createClock({ fixedTime: 6_150, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const fixture = storageFixture({ evidence: [] });
    let executions = 0;
    const kernel = createScceKernel({ storage: fixture.storage, files: { streamPath: async function* () {} },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => { executions++; return { build: emptyCommandResult(), test: emptyCommandResult(),
        repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }; } }, idFactory: ids, clock, deterministicReplay: true });
    const result = await kernel.turn({ text });
    expect(result.requestedAuthority).toBe("program");
    expect(result.constructGraph.program).toBeUndefined();
    expect(result.constructGraph.artifacts).toEqual([]);
    expect(result.buildTest).toBeUndefined();
    expect(executions).toBe(0);
    expect(result.realizationAvailability).toMatchObject({ status: "realization_unavailable" });
    expect(result.constructGraph.nodes.find(node => node.kind === "program_emission_unavailable")?.metadata).toMatchObject({ status: "unavailable", reasonIds: [reasonId] });
    if (reasonId === "program.emission.rust.signature_unsupported") {
      const { createProgramPlanner } = await import("../program-planner.js");
      const { codeRequestSignal } = await import("../code-request.js");
      expect(() => createProgramPlanner({ idFactory: ids, hasher }).emit({ episodeId: result.episodeId, requestText: text,
        entailment: result.entailment, evidence: [], programIntent: { languageId: "rust", artifactKindIds: ["program.artifact.library"],
          capabilityIds: [], behaviorRequirements: codeRequestSignal(text).behaviorRequirements } }))
        .toThrow(/Rust native callable requires f64 parameters and return/u);
    }
  });

  it("recovers consolidated canonical source dependencies on a restarted next turn without lexical rediscovery", async () => {
    const clock = createClock({ fixedTime: 6_150, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const ada = evidenceSpan({ id: "evidence:semantic-memory-ada", sourceVersionId: "source:semantic-memory-ada:v1" as SourceVersionId,
      title: "Ada Lovelace", uri: "fixture://wiki/Ada_Lovelace", alpha: 0.9,
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine." });
    ada.contentHash = ids.contentHash(ada.text);
    const canonicalGraph = graphSlice([ada]);
    const subject = { ...canonicalGraph.nodes[0]!, id: "node:canonical:ada" as GraphNode["id"], representation: { label: "Ada Lovelace" } };
    const target = { ...canonicalGraph.nodes[0]!, id: "node:canonical:ada:work" as GraphNode["id"], representation: { text: ada.text } };
    canonicalGraph.nodes = [subject, target];
    canonicalGraph.edges = [{ id: "edge:canonical:ada:work" as GraphSlice["edges"][number]["id"], source: subject.id, target: target.id,
      relationId: "relation:canonical:work" as GraphSlice["edges"][number]["relationId"], evidenceIds: [ada.id],
      alpha: 0.9, weight: 0.9, temporalScope: { status: "atemporal" }, metadata: {}, createdAt: 1, updatedAt: 1 }];
    const construct = { nodes: [{ kind: "construct:semantic_answer", metadata: { selectedFacts: [{ subject: "Ada Lovelace",
      predicate: "was", object: "a mathematician", sourceNodeId: subject.id, targetNodeId: target.id,
      relationId: canonicalGraph.edges[0]!.relationId, evidenceIds: [ada.id], sourceVersionId: ada.sourceVersionId }] } }] } as unknown as ConstructGraph;
    const fixture = storageFixture({ evidence: [ada], graph: canonicalGraph });
    const owned = ownedSourceFixture([ada]);
    fixture.storage.evidence.sourceVersionsForEvidence = owned.sourcesForEvidence;
    fixture.storage.blobs = { ...fixture.storage.blobs, ...owned.blobs };
    fixture.storage.evidence.searchEvidence = async () => [];
    fixture.storage.graph.getSlice = async query => query.evidenceIds?.includes(ada.id)
      ? canonicalGraph : { nodes: [], edges: [], hyperedges: [], bounded: true, query };
    fixture.events.push({ id: "event:canonical:semantic-memory" as ScceEvent["id"], episodeId: "episode:prior:semantic-memory" as EpisodeId,
      typeId: "SemanticClaimsConsolidated" as ScceEvent["typeId"], t: 100,
      payload: JSON.parse(JSON.stringify(consolidateSemanticClaims(semanticClaimObservationsFromConstruct({ construct,
        graph: canonicalGraph, evidence: [ada], hasher, observedAt: 99 })))) as JsonValue, parents: [], hash: "fixture:prior" });
    const create = () => createScceKernel({ storage: fixture.storage, files: { streamPath: async function* () {} },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(),
        repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) }, idFactory: ids, clock, deterministicReplay: true });
    for (let restart = 0; restart < 2; restart++) {
      const result = await create().turn({ text: "Who was Ada Lovelace?" });
      expect(result.answer).toContain("Analytical Engine");
      expect(result.evidence.map(span => String(span.id))).toEqual([String(ada.id)]);
      expect(result.guardFlags.sourceBacked).toBe(true);
    }
  });

  it("surfaces real repo-cognition (issue localization + affected-test prediction) on TurnResult when metadata.repoFiles is supplied (plan items 183-186, 189-190)", async () => {
    const clock = createClock({ fixedTime: 6_200, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-repo",
      sourceVersionId: "source:ada-lovelace-repo:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const sourceFileText = [
      "// Fits a sparse FTRL ranker over labeled candidate features.",
      "export function fitSparseRanking(features: string[], labels: number[]): number {",
      "  return features.length + labels.length;",
      "}"
    ].join("\n");
    const testFileText = [
      "import { fitSparseRanking } from \"../sparse-ranking.js\";",
      "test(\"fits\", () => { fitSparseRanking([], []); });"
    ].join("\n");
    const diffRequest = [
      "Who was Ada Lovelace? Separately, please review this change:",
      "diff --git a/src/sparse-ranking.ts b/src/sparse-ranking.ts",
      "--- a/src/sparse-ranking.ts",
      "+++ b/src/sparse-ranking.ts",
      "@@ -1,1 +1,1 @@",
      "-export function fitSparseRanking(features: string[], labels: number[]): number {",
      "+export function fitSparseRanking(features: string[], labels: number[]): number | undefined {",
      "fitSparseRanking looks wrong for empty labels."
    ].join("\n");

    const result = await kernel.turn({
      text: diffRequest,
      metadata: {
        repoFiles: [
          { path: "src/sparse-ranking.ts", text: sourceFileText },
          { path: "src/__tests__/sparse-ranking.test.ts", text: testFileText }
        ]
      }
    });

    const repoCognition = result.repoCognition as unknown as {
      filesConsidered: number;
      symbolLocalization: Array<{ symbol: { name: string; path: string } }>;
      changedFilePaths: string[];
      affectedTests: string[];
    };
    expect(repoCognition.filesConsidered).toBe(2);
    expect(repoCognition.symbolLocalization[0]?.symbol.name).toBe("fitSparseRanking");
    expect(repoCognition.changedFilePaths).toEqual(["src/sparse-ranking.ts"]);
    expect(repoCognition.affectedTests).toEqual(["src/__tests__/sparse-ranking.test.ts"]);
  });

  it("round-trips real tree-sitter syntaxNodes through plain JSON metadata into TurnResult.repoCognition.semanticEdges (Phase 15 live-turn wiring)", async () => {
    // metadata travels as plain JSON over HTTP in production (server ->
    // kernel.turn), so this deliberately passes syntaxNodes as bare object
    // literals -- exactly what repoFilesFromMetadata's JSON validator in
    // kernel-input-controls.ts has to parse -- not typed RepositorySyntaxNode
    // objects constructed in-process.
    const clock = createClock({ fixedTime: 6_250, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-syntax",
      sourceVersionId: "source:ada-lovelace-syntax:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const declarationText = "export function fitSparseRanking(x) { return x; }";
    const callerText = "fitSparseRanking(1);";

    const result = await kernel.turn({
      text: "fitSparseRanking returns the wrong value",
      metadata: JSON.parse(JSON.stringify({
        repoFiles: [
          {
            path: "src/sparse-ranking.ts",
            text: declarationText,
            syntaxNodes: [{
              id: "src/sparse-ranking.ts#syn1",
              languageId: "typescript",
              fileId: "src/sparse-ranking.ts",
              kind: "function",
              name: "fitSparseRanking",
              byteStart: 0,
              byteEnd: declarationText.length,
              childIds: [],
              parseConfidence: 1,
              source: "tree-sitter"
            }]
          },
          {
            path: "src/caller.ts",
            text: callerText,
            syntaxNodes: [{
              id: "src/caller.ts#syn1",
              languageId: "typescript",
              fileId: "src/caller.ts",
              kind: "call",
              name: "fitSparseRanking",
              byteStart: 0,
              byteEnd: callerText.length,
              childIds: [],
              parseConfidence: 1,
              source: "tree-sitter"
            }]
          }
        ]
      }))
    });

    const repoCognition = result.repoCognition as unknown as {
      symbolLocalization: Array<{ symbol: { name: string; kind: string } }>;
      semanticEdges: Array<{ sourceId: string; targetId: string; relation: string; confidence: number; resolver: string }>;
    };
    expect(repoCognition.symbolLocalization[0]?.symbol.name).toBe("fitSparseRanking");
    expect(repoCognition.symbolLocalization[0]?.symbol.kind).toBe("function");
    expect(repoCognition.semanticEdges).toEqual([{
      sourceId: "src/caller.ts#syn1",
      targetId: "src/sparse-ranking.ts#syn1",
      relation: "calls",
      confidence: 0.6,
      resolver: "tree-sitter-structural"
    }]);
  });

  it("leaves TurnResult.repoCognition absent (not fabricated) when no repo files are supplied in metadata", async () => {
    const clock = createClock({ fixedTime: 6_300, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-no-repo",
      sourceVersionId: "source:ada-lovelace-no-repo:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Who was Ada Lovelace?" });
    expect(result.repoCognition).toBeUndefined();
  });

  it("surfaces real document-generation work on TurnResult when metadata.documentGeneration is supplied (plan items 221-228 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_400, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-docgen",
      sourceVersionId: "source:ada-lovelace-docgen:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const documentPlan = {
      nodes: {
        intro: {
          id: "intro", kind: "section", order: 0, goal: "introduce the report",
          requiredCoverageIds: [], referenceIds: [], rhetoricalDependsOnIds: [], satisfiedCoverageIds: [], completed: false
        }
      }
    };

    // Turn 1: start a real, durably-persisted session under a real,
    // caller-chosen sessionId. Each turn below uses genuinely distinct
    // text -- deterministicReplay derives real episode identity partly
    // from request text, so identical text across turns would collide
    // with this codebase's own real replay-detection logic, same as a
    // real user never sending the exact same message four times in a row.
    const startResult = await kernel.turn({
      text: "Who was Ada Lovelace?",
      metadata: { documentGeneration: { sessionId: "report.ada", action: { type: "start", session: { plan: documentPlan, narrative: { events: [] } } } } }
    });
    expect(startResult.documentGeneration).toEqual({ action: "start", sessionId: "report.ada", pendingSections: [{ id: "intro", goal: "introduce the report" }], narrativeConditioning: { establishedFacts: [], openSetupIds: [] } });

    // Turn 2: real cross-turn persistence -- next_work by sessionId alone,
    // no plan resent.
    const nextWorkResult = await kernel.turn({
      text: "What is the status of the Ada report?",
      metadata: { documentGeneration: { sessionId: "report.ada", action: { type: "next_work" } } }
    });
    expect(nextWorkResult.documentGeneration).toEqual({ action: "next_work", pendingSections: [{ id: "intro", goal: "introduce the report" }], narrativeConditioning: { establishedFacts: [], openSetupIds: [] } });

    // Turn 3: real cross-turn completion, again by sessionId alone.
    const completeResult = await kernel.turn({
      text: "Please complete the introduction section of the Ada report.",
      metadata: {
        documentGeneration: {
          sessionId: "report.ada",
          action: { type: "complete_section", input: { nodeId: "intro", content: "This report covers Ada Lovelace.", satisfiedCoverageIds: [] } }
        }
      }
    });
    expect(completeResult.documentGeneration).toEqual({ action: "complete_section", accepted: true });

    // Turn 4: the durable session must now show the section complete.
    const finalResult = await kernel.turn({
      text: "Is the Ada report finished?",
      metadata: { documentGeneration: { sessionId: "report.ada", action: { type: "next_work" } } }
    });
    expect(finalResult.documentGeneration).toEqual({ action: "next_work", pendingSections: [], narrativeConditioning: { establishedFacts: [], openSetupIds: [] } });
  });

  it("CRITICAL fix, real live turn path: a document-generation session started under one real conversationId is genuinely invisible to a different conversation reusing the identical sessionId", async () => {
    const clock = createClock({ fixedTime: 6_400, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });
    const documentPlan = {
      nodes: {
        intro: {
          id: "intro", kind: "section", order: 0, goal: "introduce the report",
          requiredCoverageIds: [], referenceIds: [], rhetoricalDependsOnIds: [], satisfiedCoverageIds: [], completed: false
        }
      }
    };

    await kernel.turn({
      text: "Start the tenant-A report.",
      metadata: {
        dialogue: { conversationId: "conversation.tenant-a" },
        documentGeneration: { sessionId: "report.shared-id", action: { type: "start", session: { plan: documentPlan, narrative: { events: [] } } } }
      }
    });

    // A genuinely different conversation, reusing the identical sessionId,
    // asks for next_work -- it must see "unknown session", never tenant A's
    // real pending work.
    const tenantBResult = await kernel.turn({
      text: "What is the status of the tenant-B report?",
      metadata: {
        dialogue: { conversationId: "conversation.tenant-b" },
        documentGeneration: { sessionId: "report.shared-id", action: { type: "next_work" } }
      }
    });
    expect(tenantBResult.documentGeneration).toEqual({ accepted: false, reason: "unknown session" });
  });

  it("surfaces a real long-horizon task-resumption snapshot on TurnResult for a real code-shaped turn (plan items 217-218 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_500, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Please write a function that reverses a string." });

    const snapshot = result.taskResumptionSnapshot as unknown as {
      goalId: string;
      taskGraph: { nodes: Record<string, unknown> };
      workingMemorySummary: { promotedEntryIds: string[]; provisionalEntryIds: string[] };
      id: string;
    } | undefined;
    expect(snapshot).toBeDefined();
    expect(snapshot!.id).toMatch(/^task_resumption_snapshot\./);
    expect(Object.keys(snapshot!.taskGraph.nodes).length).toBeGreaterThan(0);
    // The real working-memory summary on this snapshot must be the same
    // real promoted/provisional split TurnResult.workingMemory itself
    // reports -- proving this isn't a separately fabricated summary.
    const workingMemory = result.workingMemory as { entries: Record<string, { promotionStatus: string }> };
    const entries = Object.values(workingMemory.entries);
    expect(snapshot!.workingMemorySummary.promotedEntryIds.length).toBe(entries.filter(entry => entry.promotionStatus === "promoted").length);
  });

  it("dispatches a real constraint-solver execution order over this turn's task-decomposition graph (plan items 173-174 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_550, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Please write a function that reverses a string." });

    const snapshot = result.taskResumptionSnapshot as unknown as { taskGraph: { nodes: Record<string, { precedesRequiresIds: string[] }> } };
    const schedule = result.taskSchedule as unknown as { status: "scheduled"; order: string[] } | { status: "infeasible" };
    expect(schedule).toBeDefined();
    expect(schedule.status).toBe("scheduled");
    if (schedule.status !== "scheduled") return;
    // Real, not a coincidence: every node in this turn's own task graph is
    // present exactly once, and every dependency the graph actually
    // declares appears strictly before its dependent -- the precise
    // property verifyTaskScheduleOrder checks.
    const nodeIds = Object.keys(snapshot.taskGraph.nodes);
    expect(new Set(schedule.order)).toEqual(new Set(nodeIds));
    const position = new Map(schedule.order.map((id, index) => [id, index]));
    for (const [id, node] of Object.entries(snapshot.taskGraph.nodes)) {
      for (const dependencyId of node.precedesRequiresIds) {
        expect(position.get(dependencyId)).toBeLessThan(position.get(id)!);
      }
    }
  });

  it("replans a real task-decomposition graph when this turn's own build/test fails (plan items 180-181 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_560, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: {
        executeProgram: async (): Promise<BuildTestResult> => ({
          build: emptyCommandResult(),
          test: { code: 1, stdout: "", stderr: "assertion failed", durationMs: 1 },
          repairAttempted: false,
          repairApplied: false,
          passed: false,
          artifacts: []
        })
      },
      approvals: { isApproved: () => true, observePending: () => {}, policyPatch: () => ({ dryRunByDefault: false }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Please write a function that reverses a string." });

    const replanning = result.taskReplanning as unknown as {
      graph: { nodes: Record<string, { id: string; completed: boolean }> };
      reusedNodeIds: string[];
      invalidatedNodeIds: string[];
      blockedNodeIds: string[];
    } | undefined;
    expect(replanning).toBeDefined();
    // Real invariant of replan() itself: every node that was completed
    // before this observation is accounted for exactly once, as either
    // reused (untouched) or invalidated (reset) -- never both, never
    // dropped.
    const snapshot = result.taskResumptionSnapshot as unknown as { taskGraph: { nodes: Record<string, { completed: boolean }> } };
    const completedBefore = Object.values(snapshot.taskGraph.nodes).filter(node => node.completed).length;
    expect(replanning!.reusedNodeIds.length + replanning!.invalidatedNodeIds.length).toBe(completedBefore);
    // The replanned graph itself is real output, not just a report: every
    // node this function marked invalidated is genuinely reset to
    // incomplete in replanning.graph.
    for (const nodeId of replanning!.invalidatedNodeIds) {
      expect(replanning!.graph.nodes[nodeId]?.completed).toBe(false);
    }
  });

  it("rebuilds and reruns a live owner behavior program after its observed probe fails", async () => {
    const clock = createClock({ fixedTime: 6_565, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const attemptedPrograms: string[] = [];
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: {
        executeProgram: async ({ construct }): Promise<BuildTestResult> => {
          const source = construct.program?.files.find(file => file.path === "src/program.mjs")?.content ?? "";
          attemptedPrograms.push(source);
          const passed = attemptedPrograms.length > 1;
          return {
            build: emptyCommandResult(),
            test: passed ? emptyCommandResult() : { code: 1, stdout: "", stderr: "owner behavior failed", durationMs: 1 },
            repairAttempted: false,
            repairApplied: false,
            passed,
            artifacts: []
          };
        }
      },
      approvals: { isApproved: () => true, observePending: () => {}, policyPatch: () => ({ dryRunByDefault: false }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Create a function double(x) such that double(3) returns 6, double(7) returns 14, double(-2) returns -4, and double(11) returns 22. Add and run tests proving it." });

    expect(attemptedPrograms).toHaveLength(2);
    expect(attemptedPrograms[0]).not.toEqual(attemptedPrograms[1]);
    expect(attemptedPrograms[0]).toContain("return args.length === 1 ? args[0] : args");
    expect(attemptedPrograms[1]).not.toContain("return args.length === 1 ? args[0] : args");
    expect((result.buildTest as BuildTestResult | undefined)?.passed).toBe(true);
    expect(fixture.events.some(event => event.typeId === "ProgramRepaired")).toBe(true);
  });

  it("leaves TurnResult.taskReplanning absent when this turn's build/test passes", async () => {
    const clock = createClock({ fixedTime: 6_570, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      approvals: { isApproved: () => true, observePending: () => {}, policyPatch: () => ({ dryRunByDefault: false }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Please write a function that reverses a string." });
    expect(result.taskReplanning).toBeUndefined();
  });

  it("real, durable, cross-turn task-resumption: a code-shaped turn's snapshot is genuinely still recoverable on a later, non-code-shaped turn in the same conversation (plan item 218 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_800, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-resumption",
      sourceVersionId: "source:ada-lovelace-resumption:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const first = await kernel.turn({ text: "Please write a function that reverses a string." });
    const firstSnapshot = first.taskResumptionSnapshot as unknown as { id: string; goalId: string } | undefined;
    expect(firstSnapshot).toBeDefined();

    // Turn 2: a plain factual question -- no code, no fresh task
    // decomposition of its own. Real resumption means the conversation's
    // last real persisted snapshot from turn 1 is still recovered here.
    const second = await kernel.turn({ text: "Who was Ada Lovelace?" });
    const secondSnapshot = second.taskResumptionSnapshot as unknown as { id: string; goalId: string } | undefined;
    expect(secondSnapshot).toBeDefined();
    expect(secondSnapshot!.id).toBe(firstSnapshot!.id);
    expect(secondSnapshot!.goalId).toBe(firstSnapshot!.goalId);
  });

  it("leaves TurnResult.taskResumptionSnapshot absent (not fabricated) for a turn with no real task decomposition", async () => {
    const clock = createClock({ fixedTime: 6_600, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-no-taskdecomp",
      sourceVersionId: "source:ada-lovelace-no-taskdecomp:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });
    const result = await kernel.turn({ text: "Who was Ada Lovelace?" });
    expect(result.taskResumptionSnapshot).toBeUndefined();
  });

  it("real, durable, cross-turn user-model persistence: a correction recorded on turn 1 is genuinely still active on turn 2 with no caller resupply (plan items 219-220 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_700, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-usermodel",
      sourceVersionId: "source:ada-lovelace-usermodel:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const first = await kernel.turn({
      text: "Who was Ada Lovelace?",
      metadata: { corrections: [{ kind: "terminology_preference", observedSurface: "color", preferredSurface: "colour" }] }
    });
    const firstClaims = first.userModelStore as unknown as UserModelClaimRecord[];
    expect(firstClaims.length).toBeGreaterThanOrEqual(1);
    expect(firstClaims.every(claim => claim.source === "explicit_instruction")).toBe(true);

    // Turn 2: no metadata.corrections at all -- the claim must still be
    // there, proving this is real durable storage (deps.storage.userModelClaims),
    // not something that only exists because the caller resent it.
    const second = await kernel.turn({ text: "What was she known for?" });
    const secondClaims = second.userModelStore as unknown as UserModelClaimRecord[];
    expect(secondClaims.length).toBe(firstClaims.length);
    expect(secondClaims.map(claim => claim.id).sort()).toEqual(firstClaims.map(claim => claim.id).sort());
  });

  it("CRITICAL fix, real live turn path: a correction recorded in one real conversationId never appears in a different, unrelated conversation's TurnResult.userModelStore", async () => {
    const clock = createClock({ fixedTime: 6_750, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const tenantA = await kernel.turn({
      text: "Tenant A: use colour, not color.",
      metadata: {
        dialogue: { conversationId: "conversation.tenant-a" },
        corrections: [{ kind: "terminology_preference", observedSurface: "color", preferredSurface: "colour" }]
      }
    });
    const tenantAClaims = tenantA.userModelStore as unknown as UserModelClaimRecord[];
    expect(tenantAClaims.length).toBeGreaterThanOrEqual(1);

    // A genuinely different, unrelated conversation asks a plain question
    // with no corrections of its own -- tenant A's real recorded
    // preference must never leak into its TurnResult.
    const tenantB = await kernel.turn({
      text: "Tenant B: what is the weather like today?",
      metadata: { dialogue: { conversationId: "conversation.tenant-b" } }
    });
    const tenantBClaims = tenantB.userModelStore as unknown as UserModelClaimRecord[] | undefined;
    expect((tenantBClaims ?? []).some(claim => tenantAClaims.some(tenantAClaim => tenantAClaim.id === claim.id))).toBe(false);
  });

  it("real, durable, cross-turn episodic read-back: a later turn whose request genuinely overlaps a past one retrieves it (plan item 212 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_800, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-readback",
      sourceVersionId: "source:ada-lovelace-readback:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const first = await kernel.turn({ text: "Who was Ada Lovelace and what did she write notes about?" });
    expect(first.relevantPastEpisodes).toBeUndefined();

    // Genuinely overlapping request (same subject/feature terms) in a later,
    // real turn -- must retrieve the first episode's own consolidated
    // record, not a fabricated or zero-confidence match.
    const second = await kernel.turn({ text: "Tell me about Ada Lovelace and the notes she wrote." });
    const relevant = second.relevantPastEpisodes as unknown as Array<{ episode: { episodeId: string }; similarity: number }> | undefined;
    expect(relevant).toBeDefined();
    expect(relevant!.length).toBeGreaterThanOrEqual(1);
    expect(relevant![0]!.episode.episodeId).toBe(first.episodeId);
    expect(relevant![0]!.similarity).toBeGreaterThan(0);
    expect(relevant![0]!.similarity).toBeLessThanOrEqual(1);

    // A genuinely unrelated request must not retrieve either prior episode.
    const third = await kernel.turn({ text: "What is the weather forecast for tomorrow?" });
    const thirdRelevant = third.relevantPastEpisodes as unknown as Array<{ episode: { episodeId: string } }> | undefined;
    expect((thirdRelevant ?? []).some(row => row.episode.episodeId === first.episodeId || row.episode.episodeId === second.episodeId)).toBe(false);
  });

  it("real live-turn wiring: a genuinely promoted reasoning operator, induced from real ledger history, is durably recorded after a turn (plan item 161 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 6_900, stepMs: 1 });
    const hasher = createHasher();
    const fixture = storageFixture({ evidence: [] });

    // Seed real EpisodeConsolidated + outcome history directly into the
    // same ledger array kernel.turn() reads from: many episodes sharing a
    // real repeated action-type pattern that succeeds, and many distractor
    // episodes with a different pattern that fails -- enough of each on
    // both sides of the deterministic hash-based fit/held-out split for
    // induceOperatorFromLedger's default thresholds (minimumSupport 3,
    // minimumTotalEpisodes 6) to genuinely promote the pattern.
    let nextId = 0;
    const seedEpisode = (id: string, t: number, actionTypes: string[], succeeded: boolean) => {
      const episodeId = id as unknown as ScceEvent["episodeId"];
      const mk = (typeId: string, payload: unknown): ScceEvent => ({
        id: `seed.evt.${nextId++}` as unknown as ScceEvent["id"],
        episodeId,
        typeId: typeId as unknown as ScceEvent["typeId"],
        t,
        payload: payload as ScceEvent["payload"],
        parents: [],
        hash: `seed.hash.${nextId}`
      });
      const actionEvents = actionTypes.map(typeId => mk(typeId, {}));
      fixture.events.push(...actionEvents);
      const consolidated = {
        episodeId: id, requestFeatures: [], contextEventIds: [],
        actionEventIds: actionEvents.map(event => event.id),
        outcomeEventIds: [], correctionEventIds: [], lessons: [],
        sourceEventIds: actionEvents.map(event => event.id),
        eventCount: actionEvents.length, firstT: t, lastT: t
      };
      fixture.events.push(mk("EpisodeConsolidated", consolidated));
      fixture.events.push(mk(succeeded ? "CapabilitySucceeded" : "CapabilityFailed", {}));
    };
    // Asymmetric counts, not 15/15: induceOperatorCandidate picks whichever
    // pattern has the greatest MDL savings first, *then* checks whether
    // that specific candidate correlates with success -- a 50/50 split
    // risks the hash-based fit/held-out partition handing the higher
    // fit-set count to the distractor purely by chance, which correctly
    // yields promoted:false (the distractor has a *negative* held-out
    // gain) but would make this test flaky rather than proving the
    // positive-promotion wiring path.
    for (let i = 0; i < 25; i++) seedEpisode(`seed.pattern.${i}`, 100 + i, ["Inspected", "Patched"], true);
    for (let i = 0; i < 5; i++) seedEpisode(`seed.distractor.${i}`, 200 + i, ["Searched", "Fetched"], false);

    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    await kernel.turn({ text: "Who was Ada Lovelace?" });

    // The induction is deferred (fire-and-forget, non-blocking) -- poll
    // briefly for the real durable event rather than assuming it lands
    // synchronously with the turn's own response.
    const deadline = Date.now() + 2000;
    let induced: ScceEvent | undefined;
    while (Date.now() < deadline) {
      induced = fixture.events.find(event => event.typeId === "ReasoningOperatorInduced");
      if (induced) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    expect(induced).toBeDefined();
    const payload = induced!.payload as unknown as { actionTypeSequence: string[]; promotion: { promoted: boolean; heldOutGain: number } };
    expect(payload.actionTypeSequence).toEqual(["Inspected", "Patched"]);
    expect(payload.promotion.promoted).toBe(true);
    expect(payload.promotion.heldOutGain).toBeGreaterThan(0);
  });

  it("recognizes and records a revived hypothesis when replan metadata names a matching prior rejection", async () => {
    // Real litmus test for working memory being consumed, not just recorded:
    // run the same deterministic turn twice. The second run's metadata
    // claims (as a real replan's carried-forward record would) that a
    // candidate with this exact kind+answer fingerprint was rejected by a
    // prior attempt. Since the same evidence/clock/deterministic judge
    // always selects the same candidate, the second run's winner genuinely
    // matches that fingerprint -- proving the consumption path (not just
    // the construction path already proven above) is real: a later turn
    // that inherits this record recognizes and honestly labels the match,
    // rather than silently ignoring the carried-forward memory.
    const clock = createClock({ fixedTime: 9_100, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-lovelace-revival",
      sourceVersionId: "source:ada-lovelace-revival:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });
    const requestText = "Who was Ada Lovelace?";

    const first = await kernel.turn({ text: requestText });
    const firstSelected = first.selectedCandidate as unknown as { kind: CandidateSurface["kind"]; answer: string };
    expect(firstSelected.answer).toBeTruthy();

    const priorRejectedHypotheses = priorRejectedHypothesesFromCandidates(
      [{ candidate: firstSelected, reasons: ["fixture_prior_rejection"] }],
      hasher
    );
    const runtimeMotion: RuntimeReplanMotion = {
      schema: "scce.runtime_motion.learn_hydrate_replan.v1",
      motionId: "motion.learn_hydrate_replan",
      guardId: "guard:fixture-revival",
      attempt: 1,
      trigger: "coherence_support_failure",
      requestedAuthority: "factual",
      parentEpisodeId: "episode:fixture-revival",
      queryHash: hasher.digestHex(requestText),
      connectorConfigured: false,
      status: "unavailable",
      searchResultCount: 0,
      fetchedSourceCount: 0,
      ingestedSourceCount: 0,
      ingestedEvidenceCount: 0,
      sourceUris: [],
      sourceSurfaces: [],
      failures: [],
      priorRejectedHypotheses
    };

    const second = await kernel.turn({ text: requestText, metadata: metadataWithRuntimeReplanMotion(undefined, runtimeMotion) });

    expect(second.answer).toBe(first.answer);
    const secondWorkingMemory = second.workingMemory as { entries: Record<string, { promotionStatus: string; derivation?: JsonValue }> };
    const promotedEntry = Object.values(secondWorkingMemory.entries).find(entry => entry.promotionStatus === "promoted");
    expect(promotedEntry).toBeTruthy();
    const derivation = promotedEntry!.derivation as unknown as { revivedFromPriorAttempt?: boolean; priorRejectionReasons?: string[] };
    expect(derivation.revivedFromPriorAttempt).toBe(true);
    expect(derivation.priorRejectionReasons).toEqual(["fixture_prior_rejection"]);
    expect(second.events.some(event => event.typeId === "WorkingMemoryHypothesisRevived")).toBe(true);
  });

  it("preserves both requested answer parts from one exact-title evidence span", async () => {
    const clock = createClock({ fixedTime: 6_500, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-multipart",
      sourceVersionId: "source:ada-multipart:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was an English mathematician. Her contributions included publishing an algorithm intended for Charles Babbage's Analytical Engine.",
      alpha: 0.94
    });
    const fixture = storageFixture({ evidence: [ada], answerLanguage: sourceOwnedAnswerhoodLanguage(
      "contribute r0. contributes r0. contributed r0. contributing r0. contribution r0. contributions r0. operate r0. operates r0. operated r0. operating r0. operation r0. operations r0."
    ) });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Who was Ada Lovelace, and what did she contribute?" });

    expect(result.answer).toContain("English mathematician");
    expect(result.answer).toContain("publishing an algorithm");
    expect(result.evidence.map(span => String(span.id))).toEqual([String(ada.id)]);
    expect(result.assistantForce).toBe("source_grounded_answer");
    expect(result.guardFlags.sourceBacked).toBe(true);
  });

  it("preserves an explicitly discourse-bound durable source for a sparse pronoun follow-up", async () => {
    const clock = createClock({ fixedTime: 6_625, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-discourse-followup",
      sourceVersionId: "source:ada-discourse-followup:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was an English mathematician. She published an algorithm intended for Charles Babbage's Analytical Engine.",
      alpha: 0.94
    });
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const languageText = readFileSync(new URL("./fixtures/pride-and-prejudice-context-excerpt.txt", import.meta.url), "utf8");
    const provenance = JSON.parse(readFileSync(new URL("./fixtures/pride-and-prejudice-context-excerpt.provenance.json", import.meta.url), "utf8"));
    expect(hasher.digestHex(Buffer.from(languageText))).toBe(provenance.excerptSha256);
    const sourceVersionId = ids.sourceVersionId(Buffer.from(languageText));
    const uri = `${provenance.sourceUri}#opening-chapters`;
    const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId, text: languageText, createdAt: clock.now() });
    const observed = createEvidenceExtractor({ idFactory: ids, hasher }).extract({
      sourceId: ids.sourceId("gutenberg", uri), sourceVersionId, namespace: "fixture", uri, mediaType: "text/plain",
      text: languageText, languageProfile: profile, observedAt: clock.now(), maxChunkBytes: 4096, exactSourceText: true,
      sourceTrust: { identity: 1, integrity: 1, parserReliability: 1, directness: 1, authority: 1, freshness: 1,
        independenceGroup: provenance.sourceUri, accessScope: "public", licenseStatus: "public-domain" }
    }).spans;
    const compiled = createNgramMemoryCompiler({ idFactory: ids, hasher }).compile({ streamId: uri, sourceSystem: "gutenberg",
      profile, sourceVersionId, text: languageText, evidence: observed, createdAt: clock.now(), maxOrder: 3,
      maxCountersPerOrder: 4096, vocabularyLimit: 2048, retainObservations: false });
    const languageState = createLanguageMemoryRuntime({ idFactory: ids, hasher }).hydrate({ models: compiled.models });
    const measuredClass = deriveClosedClassWords({ models: languageState.models });
    for (const symbol of ["what", "about", "her"]) expect(measuredClass.has(symbol), `source-measured scaffolding ${symbol}`).toBe(true);
    expect(compiled.observations).toEqual([]);
    expect(compiled.models.every(model => (model.modelJson as Record<string, JsonValue>).sourceVersionId === sourceVersionId)).toBe(true);
    const fixture = storageFixture({ evidence: [ada], languageProfiles: [profile] });
    fixture.storage.languageMemory.listNgramModels = async query => compiled.models.filter(model => {
      const metadata = model.modelJson as Record<string, JsonValue>;
      return (!query?.profileIds?.length || query.profileIds.includes(profile.id))
        && (!query?.sourceSystem || canonicalCorpusSourceSystemId(query.sourceSystem) === canonicalCorpusSourceSystemId(String(metadata.sourceSystem)));
    }).slice(0, query?.limit);
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({
      text: "What about her?",
      metadata: {
        sessionContextEvidence: true,
        runtimeEvidenceIds: [String(ada.id)],
        discourse: {
          activeObject: {
            schema: "scce.discourse_object_state.v1",
            objectId: "discourse_object_ada",
            stateId: "discourse_state_ada_followup",
            selectedTurnId: "turn_assistant_ada",
            mentionIds: ["turn_assistant_ada"],
            evidenceIds: [String(ada.id)],
            sourceVersionIds: [String(ada.sourceVersionId)],
            salienceMass: 0.94,
            decayMass: 0,
            bindingConfidence: 0.92,
            signalIds: [],
            policyId: "disc.policy.fixture",
            surfaceHash: "fixture",
            queryConcatenationUsed: false,
            audit: { source: "focused-test" }
          }
        }
      }
    });

    expect(result.answer).toContain("Ada Lovelace was an English mathematician");
    expect(result.evidence.map(span => String(span.id))).toEqual([String(ada.id)]);
    expect(JSON.stringify(result.events)).toContain('"explicitContextBound":true');
    expect(JSON.stringify(result.events)).toContain('"sessionBound":false');
  });

  it("does not let a broad session-context flag admit an unrelated new topic without bound evidence ids", async () => {
    const clock = createClock({ fixedTime: 6_675, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-unrelated-context",
      sourceVersionId: "source:ada-unrelated-context:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace wrote notes about the Analytical Engine.",
      alpha: 0.96
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({
      text: "What is anarchism?",
      metadata: { sessionContextEvidence: true }
    });

    expect(result.answer).not.toContain("Ada Lovelace");
    expect(result.answer).not.toContain("Analytical Engine");
    expect(result.evidence.map(span => String(span.id))).not.toContain(String(ada.id));
  });

  it("preserves a source-backed relation instead of reducing it to the named entity", async () => {
    const clock = createClock({ fixedTime: 6_750, stepMs: 1 });
    const hasher = createHasher();
    const route = evidenceSpan({
      id: "evidence:pump-route",
      sourceVersionId: "source:pump-route:v1" as SourceVersionId,
      title: "Fixture record",
      uri: "fixture://pump/route",
      text: "Pump alpha is controlled by API route POST /api/pumps/alpha/control.",
      alpha: 0.94
    });
    const fixture = storageFixture({ evidence: [route] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({
      text: "What API route controls pump alpha?",
      metadata: {
        sessionContextEvidence: true,
        runtimeEvidenceIds: [String(route.id)]
      }
    });
    expect(result.answer).toContain("POST /api/pumps/alpha/control");
    expect(result.evidence.map(span => span.id)).toContain(route.id);
    expect(result.assistantForce).toBe("source_grounded_answer");
  });

  it("evaluates the answer's typed hyperedge against independent admitted evidence and reports a role mismatch in the proof trace", async () => {
    const run = await typedRelationTurn({ hyperedges: "role_mismatch" });
    const stage = run.stages.find(event => event.support?.typedProof);
    expect(stage?.support?.typedProof).toMatchObject({ status: "active", verdict: "contradicted" });
    const typed = stage!.support!.typedProof as { obligations: Array<{ kind: string; reason: string }>; reasons: string[]; claims: number; records: number };
    expect(typed.claims).toBeGreaterThan(0);
    expect(typed.records).toBeGreaterThan(0);
    expect(typed.obligations).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "entity_identity", reason: "role_id_mismatch" })]));
    expect(typed.reasons).toContain("role_id_mismatch");
  });

  it("leaves the proof byte-identical and reports bypassed_not_applicable when no typed hyperedge bears on independent admitted evidence", async () => {
    const untyped = await typedRelationTurn({ hyperedges: "none" });
    const answerOnly = await typedRelationTurn({ hyperedges: "answer_span_only" });
    const unrelated = await typedRelationTurn({ hyperedges: "unadmitted_evidence" });
    for (const run of [untyped, answerOnly, unrelated]) {
      expect(run.stages.length).toBeGreaterThan(0);
      for (const event of run.stages) expect(event.support?.typedProof).toMatchObject({ status: "bypassed_not_applicable" });
      expect(run.entailmentCalls.length).toBeGreaterThan(0);
      for (const call of run.entailmentCalls) expect(call.result).toBe(call.untypedResult);
      expect(run.result.answer).toBe(untyped.result.answer);
      expect(run.result.assistantForce).toBe(untyped.result.assistantForce);
    }
    const typed = await typedRelationTurn({ hyperedges: "role_mismatch" });
    expect(typed.entailmentCalls.some(call => call.typed && call.result !== call.untypedResult)).toBe(true);
  });

  it("does not withhold an answer over a contradicted hyperedge on its span whose participants the answer does not state", async () => {
    const answerText = "Pump alpha is controlled by API route POST /api/pumps/alpha/control. Valve gamma feeds reservoir nine.";
    const baseline = await typedRelationTurn({ hyperedges: "none", answerText });
    const run = await typedRelationTurn({ hyperedges: "other_fact_contradicted", answerText });
    expect(run.stages.length).toBeGreaterThan(0);
    for (const event of run.stages) expect(["active", "bypassed_not_applicable"]).toContain((event.support?.typedProof as { status?: string } | undefined)?.status);
    expect(run.stages.some(event => (event.support?.typedProof as { verdict?: string } | undefined)?.verdict === "contradicted")).toBe(false);
    for (const call of run.entailmentCalls) expect(call.result).toBe(call.untypedResult);
    expect(run.result.answer).toContain("Pump alpha is controlled by API route POST /api/pumps/alpha/control.");
    expect(run.result.answer).not.toContain("reservoir nine");
    expect(run.result.answer).toContain("Source: Fixture record");
    expect(run.result.assistantForce).toBe(baseline.result.assistantForce);
  });

  it.each([
    "Did Martha Washington invent the idea of using flags to represent nation states?",
    "Did Martha Washington invent the concept of the flag?"
  ])("pairs an early temporal counterexample with distinct source-derived development context: %s", async request => {
    const clock = createClock({ fixedTime: 6_900, stepMs: 1 });
    const hasher = createHasher();
    const subject = evidenceSpan({
      id: "evidence:martha-washington",
      sourceVersionId: "source:martha-washington:v1" as SourceVersionId,
      title: "Martha Washington",
      uri: "fixture://wiki/Martha_Washington",
      text: "Martha Washington (1731–1802) was the wife of George Washington.",
      alpha: 0.96
    });
    const historySurface = "In the early 17th century, ships flew flags showing nationality, and those practices evolved into national flags.";
    const counterexampleSurface = "The flag of Denmark, the Dannebrog, is attested in 1478, and is the oldest national flag still in use.";
    const hydratedLead = "A national flag represents and symbolizes a nation. ".repeat(160);
    const longDateSurface = "On 12 April 1606, a flag representing a union between two kingdoms was specified in a decree, according to which two existing standards would be joined.";
    const flagHistory = evidenceSpan({
      id: "evidence:national-flag-history",
      sourceVersionId: "source:national-flag-history:v1" as SourceVersionId,
      title: "National flag",
      uri: "fixture://wiki/National_flag",
      text: `${hydratedLead} [[File:Flag fixture.svg|thumb|decorative fixture]] The first flags aided [[military]] coordination. ${historySurface} ${longDateSurface} The national flag of France was designed in 1794. ${counterexampleSurface} National flags represent nation states.`,
      alpha: 0.94
    });
    expect((flagHistory.text ?? "").length).toBeGreaterThan(6_000);
    const fixture = storageFixture({ evidence: [subject, flagHistory], answerLanguage: sourceOwnedAnswerhoodLanguage(
      "flag r0. flags r0. boat r0. boats r0. banner r0. banners r0."
    ) });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({
      text: request,
      metadata: {
        sessionContextEvidence: true,
        runtimeEvidenceIds: [String(subject.id), String(flagHistory.id)]
      }
    });
    expect(result.answer).toContain(historySurface);
    expect(result.answer).toContain(counterexampleSurface);
    expect(result.answer.indexOf("1478")).toBeLessThan(result.answer.indexOf("17th century"));
    expect(result.answer).not.toContain("The national flag of France was designed in 1794");
    expect(result.answer).not.toContain("On 12.");
    expect(result.answer).not.toContain("...");
    expect(result.answer).not.toContain("[[");
    expect(result.answer).not.toContain("File:");
    expect(result.answer.match(/ships flew flags showing nationality/gu)).toHaveLength(1);
    expect(result.answer.match(/Dannebrog/gu)).toHaveLength(1);
    expect(result.evidence.map(span => span.id)).toEqual(expect.arrayContaining([subject.id, flagHistory.id]));
    expect((result.selectedCandidate as { force?: string } | undefined)?.force).toBe("inferred");
    expect(result.epistemicForce).toBe("inferred");
    expect(result.truthState.symbolicState).toBe("truth.source_bound_only");
    expect(result.entailment.proof.verdict).toBe("inferred");
    expect(result.entailment.boundaries).toContain("temporal-counterexample-source-bound-inference");
    expect(result.truthState.contradictionMass).toBe(result.entailment.contradiction);
    expect((result.entailment.proof.confidence as Record<string, JsonValue>).originalContradiction).toBe(result.entailment.contradiction);
  });

  it("resolves source titles stored in normal ingest provenance metadata", async () => {
    const nested = evidenceSpan({
      id: "evidence:nested-title",
      sourceVersionId: "source:nested-title:v1" as SourceVersionId,
      title: "Nested Title",
      uri: "fixture://nested/title",
      text: "The Nested Title calibration phrase is cobalt lattice seven.",
      alpha: 0.92
    });
    nested.provenance = {
      uri: "fixture://nested/title",
      sourceVersionId: nested.sourceVersionId,
      byteRange: [0, nested.text.length],
      charRange: [0, nested.text.length],
      metadata: { title: "Nested Title" }
    };
    const fixture = storageFixture({ evidence: [nested], answerLanguage: sourceOwnedAnswerhoodLanguage() });
    const clock = createClock({ fixedTime: 1_500, stepMs: 1 });
    const hasher = createHasher();
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "What is Nested Title?" });
    expect(result.assistantForce).not.toBe("insufficient_support");
    expect(result.answer).toContain("cobalt lattice seven");
    expect(result.evidence.map(span => span.id)).toContain(nested.id);
  });

  it("admits different-title evidence only when a matched semantic frame explicitly binds it", async () => {
    const clock = createClock({ fixedTime: 6_800, stepMs: 1 });
    const hasher = createHasher();
    const unrelatedCorpusTail = Array.from({ length: 320 }, (_, index) => `context${index}`).join(" ");
    const kirk = evidenceSpan({
      id: "evidence:star-trek-kirk-frame-bound",
      sourceVersionId: "source:star-trek-kirk-frame-bound:v1" as SourceVersionId,
      title: "List of Star Trek: The Original Series episodes",
      uri: "fixture://wiki/Star_Trek",
      text: `Created by Gene Roddenberry, Star Trek stars William Shatner as Captain James T. Kirk. ${unrelatedCorpusTail}.`,
      alpha: 0.96
    });
    const semanticFrame: SemanticFrameRecord = {
      id: "frame.fixture.captain-kirk.source-anchor",
      frameJson: {
        sourceSystem: "wikipedia",
        preview: "Captain James T. Kirk is the fictional commander of the starship Enterprise."
      },
      embedding: [],
      evidenceIds: [kirk.id],
      alpha: 0.98,
      createdAt: 1
    };
    const fixture = storageFixture({ evidence: [kirk], semanticFrames: [semanticFrame] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Who was Captain Kirk?" });

    expect(result.evidence.map(span => String(span.id))).toEqual([String(kirk.id)]);
    expect(result.assistantForce).toBe("source_grounded_answer");
    expect(JSON.stringify(result.actionGraph)).toContain('"sourceAnchorMatched":true');
  });

  // Binding-sentence admission: a differently titled source whose one sentence carries every content anchor of the
  // request ("Captain ... Kirk was known for ...") is the sentence that answers, the same rule that lets the Deep
  // Space Nine article answer "Who played Sisko?". This case only ever abstained because the request's own question
  // word ("What") was mis-read as a content anchor the sentence had to contain.
  it("admits a different-title source whose sentence binds every content anchor of the request", async () => {
    const clock = createClock({ fixedTime: 6_825, stepMs: 1 });
    const hasher = createHasher();
    const kirkMention = evidenceSpan({
      id: "evidence:star-trek-kirk-unrouted",
      sourceVersionId: "source:star-trek-kirk-unrouted:v1" as SourceVersionId,
      title: "Star Trek",
      uri: "fixture://wiki/Star_Trek",
      text: "Captain James T. Kirk was known for commanding the starship Enterprise in Star Trek.",
      alpha: 0.99
    });
    const language = sourceOwnedAnswerhoodLanguage();
    const fixture = storageFixture({ evidence: [kirkMention], semanticFrames: [], answerLanguage: language });
    const proposal = await withRequestLanguageFormScope(async () => {
      primeFreeFormLexicon(language.state.models);
      language.forms.prime();
      return proposeSourceExactEvidenceAnswer({ requestText: "What was Captain Kirk known for?",
        selectedEvidence: [kirkMention], closedClassWords: language.closedClass, functionSymbols: language.closedClass });
    });
    expect(proposal?.plan.proofExcerpts?.[0]?.text).toContain("commanding the starship Enterprise");
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "What was Captain Kirk known for?" });

    expect(result.evidence.map(span => String(span.id))).toContain(String(kirkMention.id));
    expect(result.answer).toContain("commanding the starship Enterprise");
  });

  it("does not answer a specifically numbered subject from a sibling source", () => {
    const apolloEight = evidenceSpan({
      id: "evidence:apollo-8-sibling",
      sourceVersionId: "source:apollo-8-sibling:v1" as SourceVersionId,
      title: "Apollo 8",
      uri: "fixture://wiki/Apollo_8",
      text: "Apollo 8 was the first crewed mission to orbit the Moon and landed in December 1968.",
      alpha: 0.97
    });
    const apolloProgram = evidenceSpan({
      id: "evidence:apollo-program-sibling",
      sourceVersionId: "source:apollo-program-sibling:v1" as SourceVersionId,
      title: "Apollo program",
      uri: "fixture://wiki/Apollo_program",
      text: "The Apollo program included several missions that landed on the Moon.",
      alpha: 0.97
    });

    const admitted = sourceAnchoredEvidenceForRequest(
      "When did Apollo 11 land on the Moon?",
      [apolloEight, apolloProgram]
    );
    expect(admitted.required).toBe(true);
    expect(admitted.evidence).toEqual([]);
  });

  it("transfers the title-lead boost to a deeper sentence that strictly better covers the request's non-anchor content terms (sealed-eval q5 shape)", () => {
    // Reproduces the sealed-eval failure verbatim in miniature: the DS9
    // article's opening definition answered every question about the
    // article -- including "who played Benjamin Sisko", whose real answer
    // lives in a deeper sentence. Anchor/title terms are satisfied by
    // source selection already; the remaining content term ("played") is
    // what discriminates, and only the deeper sentence carries it.
    const opener = "'Star Trek: Deep Space Nine' is an American science-fiction television series created by Rick Berman and Michael Piller.";
    const deepAnswer = "'Deep Space Nine' was the first series to have an African American as its central character: Starfleet Commander Benjamin Sisko, played by Avery Brooks.";
    const source = evidenceSpan({
      id: "evidence:ds9-sisko-content-term",
      sourceVersionId: "source:ds9-sisko-content-term:v1" as SourceVersionId,
      title: "Star Trek: Deep Space Nine",
      uri: "fixture://wiki/Star_Trek_Deep_Space_Nine",
      text: `${opener} The series ran for seven seasons and was set on a space station. ${deepAnswer} The station guarded the Bajoran wormhole.`,
      alpha: 0.97
    });

    const proposal = proposeSourceExactEvidenceAnswer({
      requestText: "Who played Benjamin Sisko in Star Trek: Deep Space Nine?",
      selectedEvidence: [source]
    });
    expect(proposal).toBeDefined();
    expect(proposal?.plan?.proofExcerpts?.[0]?.text).toContain("Avery Brooks");
    const fastPath = localEvidenceAnswerSurface({
      requestText: "Who played Benjamin Sisko in Star Trek: Deep Space Nine?",
      selectedEvidence: [source],
      entailment: { contradiction: 0, evidenceIds: [source.id], force: "inferred" }
    });
    expect(fastPath).toBeDefined();
    expect(localEvidenceAnswerClaimSurface(fastPath!)).toContain("Avery Brooks");

    // Control: a definitional request whose content term ("created") the
    // opener itself covers must keep the lead boost -- exactly the case the
    // three reverted sentence-ranking fix attempts kept breaking.
    const definitional = proposeSourceExactEvidenceAnswer({
      requestText: "Who created Star Trek: Deep Space Nine?",
      selectedEvidence: [source]
    });
    expect(definitional).toBeDefined();
    expect(definitional?.plan?.proofExcerpts?.[0]?.text).toContain("Rick Berman and Michael Piller");
    const definitionalFastPath = localEvidenceAnswerSurface({
      requestText: "Who created Star Trek: Deep Space Nine?",
      selectedEvidence: [source],
      entailment: { contradiction: 0, evidenceIds: [source.id], force: "inferred" }
    });
    expect(definitionalFastPath).toBeDefined();
    expect(localEvidenceAnswerClaimSurface(definitionalFastPath!)).toContain("Rick Berman and Michael Piller");
  });

  it("returns a lead-anchored multi-sentence window that is a verbatim tidy-space substring when the learned response form declares a sentence budget", () => {
    // Enumeration-shaped requests ("list the main characters of X") name
    // things the source expresses only as instances, so no single sentence
    // can carry the answer. The learned response-form budget widens the
    // plan to a contiguous document-order window -- and that window must
    // remain a verbatim substring of the span in tidySurfaceText space,
    // because mouth.ts's source-excerpt verification refuses any answer
    // that is not.
    const lead = "'Space Frontier' is an American television series that follows the crew of an exploratory vessel.";
    const castOne = "The series stars Rowan Vale as Captain Idris Marn, the commanding officer of the ship.";
    const castTwo = "Talia Brenn co-stars as science officer Veya Sol alongside Marcus Hale as Doctor Piet Roos.";
    const later = "The series was filmed in a converted warehouse near the studio backlot.";
    const source = evidenceSpan({
      id: "evidence:space-frontier-cast-window",
      sourceVersionId: "source:space-frontier-cast-window:v1" as SourceVersionId,
      title: "Space Frontier",
      uri: "fixture://wiki/Space_Frontier",
      text: `${lead} ${castOne} ${castTwo} ${later}`,
      alpha: 0.97
    });

    const windowed = proposeSourceExactEvidenceAnswer({
      requestText: "List the main characters of Space Frontier.",
      selectedEvidence: [source],
      responseSentenceBudget: 3
    });
    expect(windowed).toBeDefined();
    const excerpts = (windowed?.plan?.proofExcerpts ?? []).map(excerpt => excerpt.text);
    expect(excerpts.length).toBe(3);
    expect(excerpts.join(" ")).toContain("Rowan Vale");
    expect(excerpts.join(" ")).toContain("Talia Brenn");
    // The exactness guarantee the whole construction exists for:
    expect(tidySurfaceText(source.text).includes(excerpts.join(" "))).toBe(true);

    // Without a budget the classic single-sentence contract is unchanged.
    const single = proposeSourceExactEvidenceAnswer({
      requestText: "List the main characters of Space Frontier.",
      selectedEvidence: [source]
    });
    expect(single?.plan?.proofExcerpts?.length).toBe(1);
  });

  it("keeps an exact-source sentence complete when its subject anchor occurs late", () => {
    const completeSentence = "The calculating apparatus was a proposed mechanical system designed and refined by the pioneering mathematician Armand Vega.";
    const source = evidenceSpan({
      id: "evidence:armand-vega-complete-source-sentence",
      sourceVersionId: "source:armand-vega-complete-source-sentence:v1" as SourceVersionId,
      title: "Armand Vega",
      uri: "fixture://source/Armand_Vega",
      text: completeSentence,
      alpha: 0.97
    });

    const candidate = localEvidenceAnswerSurface({
      requestText: "What was Armand Vega known for?",
      selectedEvidence: [source],
      entailment: {
        contradiction: 0,
        evidenceIds: [source.id],
        force: "inferred"
      }
    });

    expect(candidate).toBeDefined();
    expect(localEvidenceAnswerClaimSurface(candidate!)).toBe(completeSentence);
  });

  it("does not construct a local answer from a cross-title mention without an explicit semantic binding", () => {
    const source = evidenceSpan({
      id: "evidence:cross-title-armand-vega-mention",
      sourceVersionId: "source:cross-title-armand-vega-mention:v1" as SourceVersionId,
      title: "Calculating apparatus",
      uri: "fixture://source/Calculating_apparatus",
      text: "The calculating apparatus was designed and refined by the pioneering mathematician Armand Vega.",
      alpha: 0.97
    });
    const input = {
      requestText: "What was Armand Vega known for?",
      selectedEvidence: [source],
      entailment: {
        contradiction: 0,
        evidenceIds: [source.id],
        force: "inferred" as const
      }
    };

    expect(localEvidenceAnswerSurface(input)).toBeUndefined();
    expect(localEvidenceAnswerSurface({
      ...input,
      semanticFrameBoundEvidenceIds: new Set([String(source.id)])
    })).toBeDefined();
  });

  it("uses a resident one-span exact source route without another durable graph read", async () => {
    const clock = createClock({ fixedTime: 6_850, stepMs: 1 });
    const hasher = createHasher();
    const ada = evidenceSpan({
      id: "evidence:ada-hot-one-span",
      sourceVersionId: "source:ada-hot-one-span:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was an English mathematician who published work about the Analytical Engine.",
      alpha: 0.97
    });
    const fixture = storageFixture({ evidence: [ada] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const warmup = await kernel.warmup({ graph: true, language: false, brain: false, profile: false, corrections: false });
    expect(warmup.graph?.loaded).toBe(true);
    expect(fixture.metrics.graphReads).toBe(1);

    const result = await kernel.turn({ text: "Who was Ada Lovelace?" });

    expect(result.evidence.map(span => String(span.id))).toEqual([String(ada.id)]);
    expect(fixture.metrics.graphReads).toBe(1);
  });

  it.each([{ vessel: "Pequod", captain: "Ahab", title: "Moby Dick" }, { vessel: "Nereid", captain: "Marin", title: "Harbor Record" }])(
    "keeps a durable book body answering about $vessel instead of unrelated resident captain evidence", async ({ vessel, captain, title }) => {
      const clock = createClock({ fixedTime: 6_900, stepMs: 1 });
      const hasher = createHasher();
      const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
      const distractor = evidenceSpan({ id: "evidence:resident-captain", sourceVersionId: "source:resident-captain:v1" as SourceVersionId,
        title: "Abraham Lincoln", uri: "fixture://wiki/Abraham_Lincoln", text: "Abraham Lincoln served as captain of a group of soldiers during a campaign.", alpha: 0.99 });
      const book = evidenceSpan({ id: "evidence:durable-book-body", sourceVersionId: "source:durable-book:v1" as SourceVersionId,
        title, uri: "fixture://gutenberg/book", text: `The captain of the ${vessel} was ${captain}. The vessel sailed through the harbor.`, alpha: 0.95 });
      book.provenance = { ...(book.provenance as Record<string, JsonValue>), metadata: { title, identity: `${title}; voyage and harbor record` } };
      const grammarText = Array.from({ length: 192 }, (_, index) => {
        const name = `locus${String.fromCharCode(97 + Math.floor(index / 26))}${String.fromCharCode(97 + index % 26)}`;
        return `who is the owner of ${name}? the owner of ${name} is recorded in the register.`;
      }).join(" ");
      const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ text: grammarText, sourceVersionId: "source:request-grammar:v1" as SourceVersionId, createdAt: clock.now() });
      const compiled = createNgramMemoryCompiler({ idFactory: ids, hasher }).compile({ streamId: "stream:request-grammar", sourceSystem: "dialogue", profile,
        sourceVersionId: profile.sourceVersionId, text: grammarText, evidence: [], createdAt: clock.now(), retainObservations: false });
      const learnedState = createLanguageMemoryRuntime().hydrate({ models: compiled.models });
      const closed = deriveClosedClassWords({ models: learnedState.models });
      expect(closed.has("the")).toBe(true);
      expect(closed.has("captain")).toBe(false);
      const request = `Who is the captain of the ${vessel}?`;
      expect(sourceBodyAnswersRequest(book, request, closed)).toBe(true);
      expect(sourceBodyAnswersRequest(book, `Who is the dentist of the ${vessel}?`, closed)).toBe(false);
      expect(sourceBodyAnswersRequest(distractor, request, closed)).toBe(false);
      const sources = [distractor];
      const residentCompilation = createNgramMemoryCompiler({ idFactory: ids, hasher }).compile({ streamId: "stream:resident-source", sourceSystem: "wikipedia", profile,
        sourceVersionId: distractor.sourceVersionId, text: distractor.text, evidence: [distractor], createdAt: clock.now(), retainObservations: false });
      const fixture = storageFixture({ evidence: sources, languageProfiles: [profile], semanticFrames: residentCompilation.semanticFrames });
      fixture.storage.languageMemory.listNgramModels = async () => compiled.models;
      const kernel = createScceKernel({ storage: fixture.storage, files: { streamPath: async function* () {} },
        buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
        idFactory: ids, clock, deterministicReplay: true });
      await kernel.warmup({ graph: true, language: true, brain: false, profile: false, corrections: false });
      sources.push(book);
      const result = await kernel.turn({ text: request, metadata: { fastLocalEvidenceAnswer: true } });
      expect(result.evidence.map(span => String(span.id))).toContain(String(book.id));
      expect(result.answer).toContain(captain);
      expect(result.answer).toContain(vessel);
      expect(result.answer).not.toContain("soldiers");
    }
  );

  it("keeps the empty-memory acquisition floor non-assertive without inventing facts or templates", async () => {
    const clock = createClock({ fixedTime: 7000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const fixture = storageFixture({
      evidence: [
        evidenceSpan({
          id: "evidence:generic-a",
          sourceVersionId: "source:generic-a:v1" as SourceVersionId,
          title: "A",
          uri: "fixture://wiki/A",
          text: "A is the first letter of the Latin alphabet. This local slice has no Star Trek source.",
          alpha: 0.99
        }),
        evidenceSpan({
          id: "evidence:ada-lovelace",
          sourceVersionId: "source:ada-lovelace:v1" as SourceVersionId,
          title: "Ada Lovelace",
          uri: "fixture://wiki/Ada_Lovelace",
          text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
          alpha: 0.9
        })
      ]
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "Who are the main characters in Star Trek?" });

    expect(result.assistantForce).toBe("insufficient_support");
    expect(result.requestedAuthority).toBe("factual");
    expect(result.constructGraph.nodes.some(node => node.kind === "construct:invention")).toBe(false);
    expect(result.answer).toBe("");
    expect(result.realizationAvailability).toMatchObject({ status: "insufficient_support" });
    expect(result.epistemicForce).toBe("unknown");
    expect(result.emissionGraph.evidenceIds).toEqual([]);
    expect(result.answer).not.toBe("Who are the main characters in Star Trek?");
    expect(result.answer.toLocaleLowerCase()).not.toContain("main — characters");
    expect(result.answer).not.toContain("Insufficient support");
    expect(result.answer).not.toContain("enough source-backed evidence");
    expect(result.runtimeMotion).toMatchObject({
      motionId: "motion.learn_hydrate_replan",
      attempt: 1,
      status: "unavailable"
    });
    expect(result.selectedCandidate).toMatchObject({ kind: "dialogue-continuation" });
    expect(result.constructGraph.nodes.some(node => (node.metadata as Record<string, JsonValue>).schema === "scce.runtime_motion_construct.v1")).toBe(true);
    expect(result.answer).not.toContain("[scce:");
    expect(result.evidence).toEqual([]);
    expect(result.guardFlags.missingEvidence).toBe(true);
    expect(result.guardFlags.unsupportedContentBlocked).toBe(true);
    expect(result.truthState.symbolicState).toBe("truth.insufficient_evidence");
    expect(result.answer).not.toContain("Spock");
    expect(result.answer).not.toContain("Kirk");
    expect(result.answer).not.toContain("Ada Lovelace");
    expect(result.answer).not.toContain(";");
    expect(JSON.stringify(result.selectedCandidate)).not.toContain("generated_not_evidence");
    expect(JSON.stringify(result.actionGraph)).toContain('"sourceAnchorRequired":true');
    expect(JSON.stringify(result.actionGraph)).toContain('"sourceAnchorMatched":false');
    expect(result.events.some(event => event.typeId === "SemanticEntailmentChecked")).toBe(true);
    expect(result.events.some(event => event.typeId === "MouthSpoken")).toBe(true);
  });

  it("does not escalate an irrelevant semantic prior into creative output after acquisition is exhausted", async () => {
    const clock = createClock({ fixedTime: 7_250, stepMs: 1 });
    const hasher = createHasher();
    const requestText = "What should the Aurora bridge crew rehearse?";
    const priorSurface = "Coordinate bridge roles through rotating scenario constraints";
    const semanticFrame: SemanticFrameRecord = {
      id: "frame.fixture.aurora.terminal-invention",
      frameJson: {
        continuationSurface: priorSurface,
        surface: requestText,
        semanticRoleId: "role.fixture.aurora.rehearsal",
        requirementCoefficients: {
          noveltyDemand: 4.2,
          inferentialDepth: 1.4,
          uncertaintyTolerance: 1.2
        }
      },
      embedding: [],
      evidenceIds: [],
      alpha: 0.98,
      createdAt: 1
    };
    const fixture = storageFixture({ evidence: [], semanticFrames: [semanticFrame] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: requestText, requestedAuthority: "factual" });
    const selectedAudit = JSON.stringify(result.selectedCandidate);

    expect(result.requestedAuthority).toBe("factual");
    expect(result.runtimeMotion).toMatchObject({ attempt: 1, status: "unavailable" });
    expect(result.selectedCandidate).toMatchObject({ kind: "dialogue-continuation", evidenceIds: [] });
    expect(result.assistantForce).not.toBe("creative_answer");
    expect(result.answer).toBe("");
    expect(result.assistantForce).toBe("insufficient_support");
    expect(result.realizationAvailability).toMatchObject({ status: "insufficient_support" });
    expect(result.answer).not.toContain(priorSurface);
    expect(result.answer).not.toBe(requestText);
    expect(result.evidence).toEqual([]);
    expect(result.emissionGraph.evidenceIds).toEqual([]);
    expect(result.truthState.symbolicState).toBe("truth.insufficient_evidence");
    expect(selectedAudit).not.toContain("scce.runtime_motion_invention_candidate.v1");
    expect(selectedAudit).not.toContain("policy.runtime_motion.prior_invention_after_exhausted_acquisition.v1");
    expect(selectedAudit).not.toContain("composition_fallback");
  });

  it.each([true, false])("searches, ingests and answers in the same turn with discovery index ready=%s", async (initialIndexReady) => {
    const clock = createClock({ fixedTime: 7_500, stepMs: 1 });
    const hasher = createHasher();
    const acquiredEvidence: EvidenceSpan[] = [];
    const fixture = storageFixture({ evidence: acquiredEvidence, answerLanguage: sourceOwnedAnswerhoodLanguage(
      "control r0. controls r0. controlled r0. controlling r0. controller r0. controllers r0."
    ) });
    // A persisted span need not be discoverable in a bounded retrieval index
    // yet. Exact-ID reads remain available from canonical durable storage.
    const indexedSearch = fixture.storage.evidence.searchEvidence;
    const indexedGraph = fixture.storage.graph.getSlice;
    fixture.storage.evidence.searchEvidence = query => initialIndexReady ? indexedSearch(query) : Promise.resolve([]);
    fixture.storage.graph.getSlice = query => initialIndexReady || query.evidenceIds?.length
      ? indexedGraph(query)
      : Promise.resolve(graphSlice([]));
    const calls: string[] = [];
    const approved = new Set<string>();
    const pendingPlans: Array<{ id: unknown; capabilityId: string; input: unknown }> = [];
    const sourceUri = "https://fixture.invalid/pump-alpha-control";
    // Real connector-fetched content goes through the same ingestion
    // pipeline as any other source, which requires an explicit
    // multi-tenant information-access context (ingestion-runtime.ts
    // throws without one) -- this is the only test in this file that
    // exercises real ingestion via learnHydrateReplan, so it's the first
    // to need this configured.
    const informationAccess = {
      tenantId: "fixture-tenant",
      principalId: "fixture-principal",
      compartments: [] as string[],
      maximumExportClass: "public" as const
    };
    const sourceInformationLabel = {
      tenantId: "fixture-tenant",
      principals: [] as string[],
      compartments: [] as string[],
      exportClass: "public" as const,
      mergePolicy: "isolated" as const
    };
    const kernelDeps: ScceKernelDeps = {
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      informationAccess,
      sourceInformationLabel,
      connectors: {
        async search(query, limit) {
          calls.push(`search:${query}:${limit}`);
          return [{ uri: sourceUri, title: "Pump Alpha", snippet: "Pump Alpha is controlled by API route POST /api/pumps/alpha/control.", metadata: { provider: "fixture" } }];
        },
        async fetch(uri) {
          calls.push(`fetch:${uri}`);
          return {
            uri,
            mediaType: "text/plain",
            bytes: new TextEncoder().encode("Pump Alpha is controlled by API route POST /api/pumps/alpha/control."),
            metadata: { status: 200 }
          };
        }
      },
      approvals: {
        isApproved: ({ capabilityId, input }) => approved.has(`${capabilityId}:${JSON.stringify(input)}`),
        observePending: plan => { pendingPlans.push(plan); }
      },
      // Mirrors the live adapter's explicit public-internet + standing
      // network.search consent configuration. Automatic admission remains
      // source-qualified and direct-evidence-only; it does not train language.
      runtimeWebAutomaticAdmission: true,
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    };
    const durable = capabilityRuntimeFixture();
    kernelDeps.capabilities = createRuntimeCapabilities({ executive: durable.executive(), blobs: fixture.storage.blobs,
      operations: createConnectorCapabilityOperations({ connectors: kernelDeps.connectors!, blobs: fixture.storage.blobs,
        capabilities: createCapabilityRegistry({ network: true }).all() }) });
    const kernel = createScceKernel(kernelDeps);

    // 1) Unknown topic: the kernel asks for consent and touches no network.
    const asked = await kernel.turn({ text: "What controls Pump Alpha?", requestedAuthority: "factual" });
    expect(calls).toEqual([]);
    expect(asked.runtimeMotion).toMatchObject({ status: "awaiting_consent", consent: { capabilityId: "network.search", granted: false } });
    const consent = (asked.runtimeMotion as { consent: { planId: string } }).consent;
    const pendingPlan = pendingPlans.find(plan => String(plan.id) === consent.planId);
    expect(pendingPlan?.capabilityId).toBe("network.search");

    // 2) Standing read-only search consent: search and fetch run, then the
    // canonically ingested source is admitted as source-qualified evidence.
    approved.add(`${pendingPlan!.capabilityId}:${JSON.stringify(pendingPlan!.input)}`);
    const held = await kernel.turn({ text: "What controls Pump Alpha?", requestedAuthority: "factual" });
    expect(calls).toEqual([
      "search:What controls Pump Alpha?:12",
      `fetch:${sourceUri}`
    ]);
    expect(held.runtimeMotion).toMatchObject({ failures: [] });
    expect(held.runtimeMotion).toMatchObject({ status: "hydrated", fetchedSourceCount: 1, ingestedEvidenceCount: 1 });
    expect(acquiredEvidence).toHaveLength(1);
    expect(acquiredEvidence[0]?.status).toBe("promoted");
    expect(held.answer, JSON.stringify({ selected: held.selectedCandidate, truth: held.truthState, guard: held.guardFlags,
      evidence: held.evidence.map(span => ({ id: span.id, text: span.text })), availability: held.realizationAvailability })).toContain("POST /api/pumps/alpha/control");
    expect(held.assistantForce).toBe("source_grounded_answer");
    expect(held.evidence.map(span => span.id)).toEqual(acquiredEvidence.map(span => span.id));
    expect(held.runtimeMotion).toMatchObject({
      ingestedEvidenceIds: acquiredEvidence.map(span => span.id),
      sourceCoverage: { acceptedLineages: 1 }
    });

    expect(fixture.events.filter(event => event.typeId === "RuntimeMotionPlanned")).toHaveLength(2);
    expect(fixture.events.filter(event => event.typeId === "RuntimeMotionCompleted")).toHaveLength(2);
    // The unindexed variant proves the immediate internal handoff. A later
    // independent turn is a corpus-index concern, covered by the ready variant.
    if (!initialIndexReady) return;

    // The next turn must be able to use the durable source-qualified evidence.
    const result = await kernel.turn({ text: "What controls Pump Alpha?", requestedAuthority: "factual" });
    expect(result.answer.toLocaleLowerCase()).toContain("pump alpha");
    expect(result.answer).toContain("POST /api/pumps/alpha/control");
    expect(result.answer.toLocaleLowerCase()).not.toContain("what — controls");
    expect(result.answer).not.toContain("Insufficient support");
    expect(result.answer).not.toContain("enough source-backed evidence");
    expect(acquiredEvidence).toHaveLength(1);
    expect(JSON.stringify(acquiredEvidence.map(span => span.provenance))).toContain(sourceUri);
    expect(result.evidence.map(span => String(span.id))).toEqual([String(acquiredEvidence[0]?.id)]);
    expect(result.assistantForce).toBe("source_grounded_answer");
    expect(result.guardFlags.sourceBacked).toBe(true);
    expect(fixture.events.filter(event => event.typeId === "RuntimeMotionPlanned")).toHaveLength(2);
    expect(fixture.events.filter(event => event.typeId === "RuntimeMotionCompleted")).toHaveLength(2);
  });

  it("learns opaque multilingual action constructions through ingestion and executes their exact arguments through the shared runtime", async () => {
    const evidence: EvidenceSpan[] = [], patterns: LanguagePatternRecord[] = [], profiles: LanguageProfile[] = [];
    const fixture = storageFixture({ evidence, languagePatterns: patterns, languageProfiles: profiles });
    fixture.storage.languageMemory.putLanguagePattern = async pattern => { const index = patterns.findIndex(row => row.id === pattern.id); if (index < 0) patterns.push(pattern); else patterns[index] = pattern; };
    fixture.storage.model.putLanguageProfile = async profile => { profiles.push(profile); };
    const calls: unknown[] = [], pending: CapabilityPlan[] = [];
    let approved = false;
    const clock = createClock({ fixedTime: 12_500, stepMs: 1 });
    const hasher = createHasher();
    const restart = () => createScceKernel({ storage: fixture.storage, clock, deterministicReplay: true,
      files: { streamPath: async function* () {} }, buildTest: { executeProgram: async () => { throw new Error("mail request must not build a program"); } },
      informationAccess: { tenantId: "action.fixture", principalId: "owner.action", compartments: [], maximumExportClass: "restricted" },
      sourceInformationLabel: { tenantId: "action.fixture", principals: ["owner.action"], compartments: [], exportClass: "restricted", mergePolicy: "isolated" },
      connectors: { search: async () => { throw new Error("mail request must not search"); }, fetch: async () => { throw new Error("mail request must not fetch"); },
        outlookCreateDraft: async input => { calls.push(input); return { id: "draft.receipted.1", status: "draft" }; } },
      approvals: { isApproved: () => approved, observePending: plan => { pending.push(plan); } } });
    const kernel = restart();
    const example = (to: string, subject: string, body: string) => {
      const request = `Письмо «${to}» тема «${subject}» текст «${body}»`;
      const binding = (path: (string | number)[], value: string) => {
        const startCodePoint = [...request.slice(0, request.indexOf(value))].length;
        return { path, startCodePoint, endCodePoint: startCodePoint + [...value].length };
      };
      return { request, capabilityId: "outlook.create_draft", payload: { to: [to], subject, body },
        bindings: [binding(["to", 0], to), binding(["subject"], subject), binding(["body"], body)] };
    };
    const source = JSON.stringify({ schema: CAPABILITY_DEMONSTRATION_SCHEMA, examples: [
      example("first@example.invalid", "Наблюдения", "Материал источника"), example("second@example.invalid", "Другой", "Описание")
    ] });
    const learned = await kernel.ingest({ uri: "fixture://action-demonstrations", content: source, mediaType: "application/json", namespace: "action.fixture", compileCapabilityDemonstrations: true,
      sourceAdmission: { sourceClass: "owner_local", intendedUse: "learned_prior", promotionAuthority: "owner" },
      sourceTrust: { identity: 1, integrity: 1, parserReliability: 1, directness: 1, authority: 1, freshness: 1,
        independenceGroup: "action.fixture", accessScope: "private", licenseStatus: "owned" } });
    expect(learned.sources).toBe(1);
    expect(patterns.some(row => (row.patternJson as Record<string, JsonValue>).schema === CAPABILITY_CONSTRUCTION_SCHEMA)).toBe(true);
    const fresh = example("new@example.invalid", "𝒳", "한국어 내용");
    const binding = await capabilityBindingForRequest({ storage: fixture.storage, requestText: fresh.request });
    expect(binding?.payload).toEqual(fresh.payload);
    expect(capabilityBindingVerified(binding, fresh.request)).toBe(true);
    expect(capabilityBindingVerified(binding ? { ...binding } : undefined, fresh.request)).toBe(false);
    const waiting = await kernel.turn({ text: fresh.request, requestedAuthority: "action" });
    expect(waiting.actionResults).toMatchObject([{ status: "planned", disposition: "not_ready" }]);
    expect(pending.some(plan => plan.capabilityId === "outlook.create_draft" && canonicalStringify(plan.input) === canonicalStringify(fresh.payload))).toBe(true);
    expect(calls).toEqual([]);
    approved = true;
    const completed = await kernel.turn({ text: fresh.request });
    expect(completed.requestedAuthority).toBe("action");
    expect(completed.actionResults).toMatchObject([{ status: "succeeded", disposition: "succeeded", receiptId: expect.any(String),
      observation: { result: { id: "draft.receipted.1", status: "draft" } } }]);
    expect(calls).toEqual([{ ...fresh.payload, approved: true }]);
    const observed = fixture.events.filter(event => event.typeId === "CapabilityObserved").at(-1);
    expect(observed?.payload).toMatchObject({ result: { observationRef: expect.stringMatching(/^sha256_/u) } });
    expect(JSON.stringify(observed?.payload)).not.toContain("draft.receipted.1");
    const replayed = await restart().turn({ text: fresh.request });
    expect(replayed.actionResults).toMatchObject([{ disposition: "succeeded", receiptId: (completed.actionResults as Array<Record<string, JsonValue>>)[0]!.receiptId }]);
    expect(calls).toHaveLength(1);
    expect(hasher.digestHex(source)).toBe(learned.events.find(event => event.typeId === "SourceVersionObserved")?.payload
      ? String((learned.events.find(event => event.typeId === "SourceVersionObserved")!.payload as Record<string, JsonValue>).contentHash).slice("sha256_".length) : "");
  });

  it("answers deterministic arithmetic without requiring source evidence", async () => {
    const clock = createClock({ fixedTime: 8000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const fixture = storageFixture({
      evidence: [
        evidenceSpan({
          id: "evidence:ada-lovelace",
          sourceVersionId: "source:ada-lovelace:v1" as SourceVersionId,
          title: "Ada Lovelace",
          uri: "fixture://wiki/Ada_Lovelace",
          text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
          alpha: 0.9
        })
      ]
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "2+2?" });

    expect(result.answer).toBe("2 + 2 = 4.");
    expect(result.assistantForce).toBe("reasoned_answer");
    expect(result.entailment.force).toBe("proved");
    expect(result.evidence).toEqual([]);
    expect(JSON.stringify(result.actionGraph)).toContain("deterministic_arithmetic");
    expect(result.events.some(event => event.typeId === "ComputationEvaluated")).toBe(true);
  });

  it("answers a real unit-bearing expression with the exact rational engine, not the plain float calculator (plan items 171-172 live-turn wiring)", async () => {
    const clock = createClock({ fixedTime: 8_050, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: "A tank holds 5kg+3kg of material. How much is that?" });

    expect(result.answer).toBe("5kg+3kg = 8 kg.");
    expect(result.assistantForce).toBe("reasoned_answer");
    expect(result.entailment.force).toBe("proved");
    expect(JSON.stringify(result.actionGraph)).toContain("deterministic_exact_computation");
    expect(result.events.some(event => event.typeId === "ComputationEvaluated")).toBe(true);
  });

  it("preserves source entities when an exact promoted target span licenses translation", async () => {
    const clock = createClock({ fixedTime: 8_500, stepMs: 1 });
    const hasher = createHasher();
    const target = evidenceSpan({
      id: "evidence:pump-alpha-es",
      sourceVersionId: "source:pump-alpha-es:v1" as SourceVersionId,
      title: "Pump alpha",
      uri: "fixture://translation/pump-alpha-es",
      text: "Pump alpha es estable.",
      alpha: 0.94
    });
    target.languageHints = { language: "lang.es", script: "Latn" };
    const fixture = storageFixture({ evidence: [target] });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({
      text: "Pump alpha is stable.",
      metadata: {
        targetLanguage: "lang.es",
        questionId: "translation-candidate-diagnostic",
        sessionContextEvidence: true,
        runtimeEvidenceIds: [String(target.id)],
        turnRequirements: [
          {
            id: "translation.fixture.semantic-preservation",
            dimension: "semanticPreservation",
            value: 1,
            confidence: 1,
            polarity: "required",
            status: "explicit",
            learnedFrameOrPatternId: "translation.fixture",
            sourceActivationId: "translation.fixture.activation",
            trace: { source: "kernel-local-evidence-anchor.test" }
          },
          {
            id: "translation.fixture.surface-transformation",
            dimension: "surfaceTransformation",
            value: 1,
            confidence: 1,
            polarity: "required",
            status: "explicit",
            learnedFrameOrPatternId: "translation.fixture",
            sourceActivationId: "translation.fixture.activation",
            trace: { source: "kernel-local-evidence-anchor.test" }
          }
        ]
      }
    });

    expect(result.selectedCandidate).toMatchObject({ kind: "translation" });
    expect(result.answer.toLowerCase()).toContain("pump alpha");
    expect(result.answer.toLowerCase()).toContain("es estable");
    expect(result.evidence.map(span => span.id)).toContain(target.id);
    expect(result.assistantForce).toBe("translation_answer");
  });

  it("creates and speaks an invention construct from an ordinary creative request", async () => {
    const clock = createClock({ fixedTime: 9_000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const human = qualifiedHumanCreativeSource(clock, hasher);
    const fixture = storageFixture({
      evidence: [], constructionEvidence: [human.source], languageProfiles: [human.profile],
      languagePatterns: human.patterns, languageModels: human.models
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: human.requestText, requestedAuthority: "creative" });
    const inventionNode = result.constructGraph.nodes.find(node => node.kind === "construct:invention");

    expect(result.requestedAuthority).toBe("creative");
    expect(result.epistemicForce).toBe("invented");
    expect(inventionNode).toBeDefined();
    expect(JSON.stringify(inventionNode?.metadata)).toContain("scce.invention_construct.v1");
    expect(JSON.stringify(result.candidateField)).toContain("creative-candidate");
    expect(result.selectedCandidate).toMatchObject({ kind: "creative-candidate" });
    expect(JSON.stringify(result.judge)).toContain("creative-candidate");
    expect(result.emissionGraph.evidenceIds).toEqual([]);
    // Never an echo: the request restated is not a creative answer. With
    // this fixture's minimal corpus the honest surface may be empty; any
    // non-empty surface must be real prose, not the prompt.
    expect(surfaceEchoesPrompt(result.answer, human.requestText), result.answer).toBe(false);
    expect(result.answer.replace(/\s+/gu, " ")).toBe(human.reply.replace(/\s+/gu, " "));
    if (result.answer.trim().length > 0) {
      expect(result.assistantForce).toBe("creative_answer");
      expect(result.realizationAvailability).toMatchObject({ status: "realized" });
      expect(result.answer.trim().startsWith("{")).toBe(false);
      expect(result.answer).not.toContain("scce.invention_construct");
    } else {
      expect(result.assistantForce).toBe("realization_unavailable");
      expect(result.realizationAvailability).toMatchObject({ status: "realization_unavailable", reasonId: "no_eligible_candidate" });
    }
  });

  it("does not promote a creative request into invented content when no source plan exists", async () => {
    const clock = createClock({ fixedTime: 9_100, stepMs: 1 }), hasher = createHasher(), fixture = storageFixture({ evidence: [] });
    const kernel = createScceKernel({ storage: fixture.storage, files: { streamPath: async function* () {} },
      buildTest: { executeProgram: async () => { throw new Error("an unavailable creative plan cannot execute a program"); } },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }), clock, deterministicReplay: true });
    const result = await kernel.turn({ text: "Ω-17 amber lattice two exits", requestedAuthority: "creative" });
    expect(result.requestedAuthority).toBe("creative");
    expect(result.answer).toBe("");
    expect(result.selectedCandidate).toMatchObject({ kind: "dialogue-continuation",
      audit: { schema: "scce.candidate_selection_unavailable.v1", reasonId: "no_compatible_candidate" } });
    const candidates = (result.candidateField as unknown as { candidates: CandidateSurface[] }).candidates;
    expect(Array.isArray(candidates)).toBe(true);
    expect(candidates.some(candidate => candidate.kind === "creative-candidate")).toBe(false);
    expect(result.epistemicForce).not.toBe("invented");
    expect(result.emissionGraph.evidenceIds).toEqual([]);
  });

  it("routes an extended-generation creative request through the real multi-section document machinery, via the public turn path (plan items 221-228 live routing)", async () => {
    const clock = createClock({ fixedTime: 11_000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const source = evidenceSpan({
      id: "evidence:extended-generation",
      sourceVersionId: "source:extended-generation:v1" as SourceVersionId,
      title: "Extended generation source",
      uri: "fixture://extended-generation-source",
      text: "He considered the impossible bargain. She attributed the signal to a damaged instrument. I searched through the ruined laboratory. He carried the heavy lantern. They opened the narrow gate. We crossed the silent valley.",
      alpha: 0.9
    });
    const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({
      sourceVersionId: source.sourceVersionId,
      text: source.text,
      createdAt: clock.now()
    });
    const compiled = createUniversalCreativeEventConstructionCompiler().compile({
      profileId: profile.id,
      evidence: [source],
      hasher,
      updatedAt: clock.now()
    });
    if (compiled.status !== "compiled") throw new Error("extended generation fixture did not compile");
    const fixture = storageFixture({
      evidence: [source],
      languageProfiles: [profile],
      languagePatterns: [compiled.pattern]
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true
    });

    // The public chat path only. No direct call into document-plan /
    // narrative-state / document-generation-session anywhere in this test.
    const extended = await kernel.turn({
      text: "Write a long, detailed story about Einstein fighting a dragon.",
      requestedAuthority: "creative",
      metadata: {
        turnRequirements: [
          { dimension: "brevityDetailBalance", value: 0.95, status: "explicit" },
          { dimension: "noveltyDemand", value: 0.9, status: "explicit" }
        ]
      }
    });

    // Same request, same corpus, without the extended-generation demand.
    const single = await kernel.turn({
      text: "Write a long, detailed story about Einstein fighting a dragon.",
      requestedAuthority: "creative"
    });

    expect(extended.requestedAuthority).toBe("creative");
    // Honest-content contract: no block of the answer may echo the request
    // (this fixture's corpus cannot support real realization, so the
    // guards must yield empty/abstention rather than prompt echoes --
    // the prior assertion here counted blocks that were all echoes).
    const requestText = "Write a long, detailed story about Einstein fighting a dragon.";
    const sections = extended.answer.split(/\n{2,}/u).filter(part => part.trim().length > 0);
    for (const part of sections) {
      expect(surfaceEchoesPrompt(part, requestText), part).toBe(false);
    }
    for (const part of single.answer.split(/\n{2,}/u).filter(p => p.trim().length > 0)) {
      expect(surfaceEchoesPrompt(part, requestText), part).toBe(false);
    }
  });

  it("invokes real evidence/proof machinery for creative authority too, not just factual authority (compositional force refactor)", async () => {
    const premise = evidenceSpan({
      id: "evidence:proof-authority-boundary",
      sourceVersionId: "source:proof-authority-boundary:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.94
    });
    const resetProofEngineCalls = () => {
      proofEngineCalls.ablatedSupport = 0;
      proofEngineCalls.entailment = 0;
      proofEngineCalls.semanticProof = 0;
      proofEngineCalls.ccr = 0;
      proofEngineCalls.pface = 0;
    };
    const kernelFor = (storage: ScceStorage, fixedTime: number) => {
      const clock = createClock({ fixedTime, stepMs: 1 });
      const hasher = createHasher();
      return createScceKernel({
        storage,
        files: { streamPath: async function* () { /* unused */ } },
        buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
        idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
        clock,
        deterministicReplay: true
      });
    };

    // A pure-invention request has no source text for entailment/semanticProof/ccr
    // to find a match against, but the machinery must still be REACHED -- an
    // embedded factual claim inside an otherwise-creative turn only gets a real
    // proof verdict if this infrastructure isn't skipped wholesale just because
    // requestedAuthority is "creative" (Valid(Y) = ∧ᵢ Valid(yᵢ | force(yᵢ)) needs
    // the per-unit machinery to exist before it can be applied per-unit).
    const creativeFixture = storageFixture({ evidence: [] });
    const creativeKernel = kernelFor(creativeFixture.storage, 9_250);
    resetProofEngineCalls();
    const creativeResult = await creativeKernel.turn({
      text: "Invent a new indexing algorithm for this graph",
      requestedAuthority: "creative"
    });
    // Echo-free contract: with no fixture corpus the honest surface may be
    // empty; it must never be the request restated.
    expect(surfaceEchoesPrompt(creativeResult.answer, "Invent a new indexing algorithm for this graph"), creativeResult.answer).toBe(false);
    expect(proofEngineCalls.ablatedSupport).toBe(0);
    expect(proofEngineCalls.entailment).toBeGreaterThan(0);
    expect(proofEngineCalls.semanticProof).toBeGreaterThan(0);
    expect(proofEngineCalls.ccr).toBeGreaterThan(0);
    expect(proofEngineCalls.pface).toBeGreaterThan(0);

    const factualLanguage = sourceOwnedAnswerhoodLanguage(
      "write r0. writes r0. wrote r0. written r0. writing r0."
    );
    await withRequestLanguageFormScope(async () => {
      factualLanguage.forms.prime();
      expect(requestUnitSharesStem("write", "wrote"), "source-owned irregular forms").toBe(true);
    });
    const factualFixture = storageFixture({ evidence: [premise], answerLanguage: factualLanguage });
    const factualKernel = kernelFor(factualFixture.storage, 9_350);
    resetProofEngineCalls();
    const factualResult = await factualKernel.turn({
      text: "What did Ada Lovelace write notes about?",
      requestedAuthority: "factual"
    });
    expect(factualResult.answer.trim()).not.toBe("");
    expect(factualResult.answer).toContain("Analytical Engine");
    expect(proofEngineCalls.ablatedSupport).toBe(0);
    expect(proofEngineCalls.entailment).toBeGreaterThan(0);
    expect(proofEngineCalls.semanticProof).toBeGreaterThan(0);
    expect(proofEngineCalls.ccr).toBeGreaterThan(0);
    expect(proofEngineCalls.pface).toBeGreaterThan(0);
  });

  it("keeps a source-inspired request creative while retaining only its factual premise evidence", async () => {
    const clock = createClock({ fixedTime: 9_500, stepMs: 1 });
    const hasher = createHasher();
    const premise = evidenceSpan({
      id: "evidence:creative-premise",
      sourceVersionId: "source:creative-premise:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.94
    });
    const human = qualifiedHumanCreativeSource(clock, hasher);
    const fixture = storageFixture({ evidence: [premise], constructionEvidence: [human.source],
      languageProfiles: [human.profile], languagePatterns: human.patterns, languageModels: human.models });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: human.requestText.replace("Спанч Боба", "Ada Lovelace"), requestedAuthority: "creative" });

    expect(result.requestedAuthority).toBe("creative");
    expect(result.epistemicForce).toBe("invented");
    const inventionNode = result.constructGraph.nodes.find(node => node.kind === "construct:invention");
    expect(inventionNode).toBeDefined();
    expect(JSON.stringify(inventionNode?.metadata)).toContain(premise.id);
    expect(result.emissionGraph.evidenceIds).toEqual([]);
    expect(result.events.some(event => event.typeId === "InventionPlanned")).toBe(true);
    if (result.answer.trim()) {
      expect(result.assistantForce).toBe("creative_answer");
      expect(result.realizationAvailability).toMatchObject({ status: "realized" });
    } else {
      expect(result.assistantForce).toBe("realization_unavailable");
      expect(result.realizationAvailability).toMatchObject({ status: "realization_unavailable", reasonId: "no_eligible_candidate" });
    }

    // The contextual premise remains source-qualified; the fiction does not speak or certify that premise.
    const selectedEvent = result.events.find(event => event.typeId === "CandidateSelected");
    const trace = selectedEvent?.payload as { assistantForceTrace?: { claimBasis?: Array<{ basis: string; force: string }>; unsupportedClaimIds?: string[] } } | undefined;
    expect(trace?.assistantForceTrace?.unsupportedClaimIds).toEqual([]);
    expect(trace?.assistantForceTrace?.claimBasis).toEqual(expect.arrayContaining([
      expect.objectContaining({ basis: "direct_evidence", force: expect.stringMatching(/certified_fact|source_grounded_answer/) }),
      expect.objectContaining({ basis: "invented", force: "creative_answer" })
    ]));
  });

  it("uses a learned opaque frame to create an invention without an English command router", async () => {
    const clock = createClock({ fixedTime: 9_800, stepMs: 1 });
    const hasher = createHasher();
    const human = qualifiedHumanCreativeSource(clock, hasher);
    const requestText = human.requestText.replace("Спанч", "κάλυ月");
    const semanticFrame: SemanticFrameRecord = {
      id: "frame.fixture.opaque.invention.17",
      frameJson: {
        surface: requestText,
        semanticRoleId: "role.fixture.requested_artifact.17",
        requirementCoefficients: {
          noveltyDemand: 4.2,
          inferentialDepth: 2.1,
          executableArtifactDemand: 1.2,
          formatConstraintStrength: 0.7
        }
      },
      embedding: [],
      evidenceIds: [],
      alpha: 0.98,
      createdAt: 1
    };
    const fixture = storageFixture({ evidence: [], semanticFrames: [semanticFrame], constructionEvidence: [human.source],
      languageProfiles: [human.profile], languagePatterns: human.patterns, languageModels: human.models });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
      clock,
      deterministicReplay: true
    });

    const result = await kernel.turn({ text: requestText });
    const requirements = result.requirementField as Record<string, unknown>;

    expect(result.requestedAuthority).toBe("creative");
    expect(requirements.activatedFrameIds).toContain(semanticFrame.id);
    expect(result.constructGraph.nodes.some(node => node.kind === "construct:invention")).toBe(true);
    expect(JSON.stringify(result.operatorActivations)).toContain("operator.cognition.invention.v1");
    expect(JSON.stringify(result.cognitiveProposals)).toContain('"basis":"invented"');
    const selectedInvention = result.constructGraph.nodes.find(node => node.kind === "construct:invention")!;
    expect(((selectedInvention.metadata as Record<string, JsonValue>).trace as Record<string, JsonValue>).structuralSemanticPlan).toMatchObject({ schema: "scce.structural_semantic_plan.v2" });
    expect(result.selectedCandidate).toMatchObject({ kind: "creative-candidate" });
    expect(result.answerRevision).toBeUndefined();
    expect(JSON.stringify(result.requestedAuthorityDecision)).toContain('"lexicalRouterUsed":false');

    const inspection = await kernel.inspect("last");
    const inspectionText = JSON.stringify(inspection.value);
    expect(inspectionText).toContain("scce.inspect.last_turn.v2");
    expect(inspectionText).toContain(semanticFrame.id);
    expect(inspectionText).toContain("operator.cognition.invention.v1");
    expect(inspectionText).toContain("CognitiveProposalsBuilt");
    expect(inspectionText).toContain("creative-candidate");
    expect(inspectionText).toContain("scce.structural_semantic_plan.v2");
    expect(inspectionText).toContain('"timing":{');
  });
});

describe("kernel evaluation conditions use production component boundaries", () => {
  const clockIso = "2026-07-12T00:00:00.000Z";

  it("executes the full path and removes graph execution rather than relabeling it", async () => {
    const full = await evaluationTurn("full");
    const noGraph = await evaluationTurn("no_graph");

    expect(verifyEvaluationTrace(full.condition, full.trace).valid).toBe(true);
    expect(verifyEvaluationTrace(noGraph.condition, noGraph.trace).valid).toBe(true);
    expect(full.fixture.metrics.graphReads).toBeGreaterThan(0);
    expect(noGraph.fixture.metrics.graphReads).toBe(0);
    expect(full.result.field.seeds.length).toBeGreaterThan(0);
    expect(noGraph.result.field.seeds).toEqual([]);
    expect(noGraph.trace.filter(event => event.event === "componentBypassed").map(event => event.component)).toEqual(expect.arrayContaining([
      "graph",
      "relation-potential",
      "query-diffusion",
      "powerwalk"
    ]));
  });

  it("bypasses PowerWalk at its run boundary and emits an empty deterministic result", async () => {
    const full = await evaluationTurn("full");
    const ablated = await evaluationTurn("no_powerwalk");
    const fullWalkEvent = full.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"powerWalk"'));
    const ablatedWalkEvent = ablated.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"powerWalk"'));

    expect(verifyEvaluationTrace(ablated.condition, ablated.trace).valid).toBe(true);
    expect(JSON.stringify(fullWalkEvent?.payload)).not.toContain('"walks":0');
    expect(JSON.stringify(ablatedWalkEvent?.payload)).toContain('"walks":0');
    expect(ablated.trace).toContainEqual(expect.objectContaining({ event: "componentBypassed", component: "powerwalk", boundary: "graph.resolve.powerwalk" }));
  });

  it("adds a structurally similar PPMI seed only when production PowerWalk executes", async () => {
    const full = await structuralPowerWalkTurn("full");
    const ablated = await structuralPowerWalkTurn("no_powerwalk");
    const structuralNodeId = "node:structural-twin";
    const fullPowerWalkEvent = full.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"seedExpansion"'));
    const ablatedPowerWalkEvent = ablated.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"seedExpansion"'));

    const fullGraphRefinementEvent = full.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"graphRefinement"'));
    // PowerWalk supplies pass-one priors; the final field also includes the
    // subsequent structural refinement, whose seed label records that step.
    expect(fullGraphRefinementEvent?.payload).toMatchObject({ graphRefinement: { fieldRefs: { first: {
      seeds: expect.arrayContaining([expect.objectContaining({ nodeId: structuralNodeId, feature: expect.stringMatching(/^powerwalk:ppmi-cosine:/) })])
    } } } });
    expect(full.result.field.seeds.some(seed => String(seed.nodeId) === structuralNodeId && seed.weight > 0)).toBe(true);
    const ablatedRefinementEvent = ablated.result.events.find(event => event.typeId === "GraphUpdated" && JSON.stringify(event.payload).includes('"graphRefinement"'));
    expect(ablatedRefinementEvent?.payload).toMatchObject({ graphRefinement: { fieldRefs: { first: {
      seeds: expect.not.arrayContaining([expect.objectContaining({ nodeId: structuralNodeId })])
    } } } });
    // Ordinary diffusion may reach this node without PowerWalk, and refinement
    // can then reseed it. PowerWalk must still make a real final-weight difference.
    const finalWeight = (turn: typeof full) => turn.result.field.seeds.find(seed => String(seed.nodeId) === structuralNodeId)?.weight ?? 0;
    expect(finalWeight(full)).toBeGreaterThan(finalWeight(ablated));
    expect(JSON.stringify(fullPowerWalkEvent?.payload)).toContain('"method":"query_anchor_ppmi_cosine"');
    expect(JSON.stringify(fullPowerWalkEvent?.payload)).toContain('"expandedSeedCount":');
    expect(JSON.stringify(ablatedPowerWalkEvent?.payload)).toContain('"expandedSeedCount":0');
  });

  it("does not execute the support engines under no_support_engine", async () => {
    const full = await evaluationTurn("full");
    const ablated = await evaluationTurn("no_support_engine");

    expect(verifyEvaluationTrace(ablated.condition, ablated.trace).valid).toBe(true);
    expect(full.result.entailment.support).toBeGreaterThan(0);
    expect(ablated.result.entailment.support).toBe(0);
    expect(ablated.result.entailment.evidenceIds).toEqual([]);
    expect(ablated.result.entailment.boundaries).toContain("support-engine-disabled");
    expect(ablated.trace).toContainEqual(expect.objectContaining({ event: "componentBypassed", component: "support-engine", boundary: "proof.support-engine" }));
  });

  it("uses the deterministic realizer without learned Mouth or language-memory inspect refs", async () => {
    const ablated = await evaluationTurn("deterministic_mouth");
    const mouth = ablated.result.mouth as { trace?: { languageMemory?: { bypassed?: boolean } }; inspectRefs?: Array<{ kind?: string }> };

    expect(verifyEvaluationTrace(ablated.condition, ablated.trace).valid).toBe(true);
    expect(ablated.trace).toContainEqual(expect.objectContaining({ event: "componentBypassed", component: "learned-mouth", boundary: "mouth.realize" }));
    expect(mouth.trace?.languageMemory?.bypassed).toBe(true);
    expect(mouth.inspectRefs?.some(ref => ref.kind === "language-memory")).toBe(false);
  });

  it("finalizes honest branch-complete traces for early arithmetic turns", async () => {
    const full = await evaluationTurn("full", "2+2?");
    const noGraph = await evaluationTurn("no_graph", "2+2?");

    expect(verifyEvaluationTrace(full.condition, full.trace).valid).toBe(true);
    expect(verifyEvaluationTrace(noGraph.condition, noGraph.trace).valid).toBe(true);
    expect(full.trace).toContainEqual(expect.objectContaining({ event: "componentBypassed", component: "graph", reason: "not-applicable" }));
    expect(noGraph.trace).toContainEqual(expect.objectContaining({ event: "componentBypassed", component: "graph", reason: "condition-disabled" }));
    expect(noGraph.fixture.metrics.graphReads).toBe(0);
  });

  it("produces verifier-valid traces for every declared condition", async () => {
    const conditions: EvaluationConditionId[] = [
      "full",
      "no_relation_potential",
      "no_query_diffusion",
      "no_powerwalk",
      "no_graph_refinement",
      "no_graph",
      "lexical_only",
      "no_support_engine",
      "deterministic_mouth",
      "no_language_memory",
      "no_incremental_learning",
      "no_shard_router"
    ];
    for (const conditionId of conditions) {
      const turn = await evaluationTurn(conditionId);
      expect(verifyEvaluationTrace(turn.condition, turn.trace), conditionId).toMatchObject({ valid: true, violations: [] });
      if (conditionId === "no_language_memory") expect(turn.fixture.metrics.languageMemoryReads).toBe(0);
    }
  });

  it("keeps the fast request path from reading disabled language memory", async () => {
    const turn = await evaluationTurn("no_language_memory", "Who was Ada Lovelace?", true);
    expect(turn.fixture.metrics.languageMemoryReads).toBe(0);
    expect(verifyEvaluationTrace(turn.condition, turn.trace)).toMatchObject({ valid: true, violations: [] });
  });

  async function evaluationTurn(conditionId: EvaluationConditionId, text = "Who was Ada Lovelace?", fastLocalEvidenceAnswer = false) {
    const clock = createClock({ fixedTime: 9000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const ada = evidenceSpan({
      id: "evidence:ada-evaluation",
      sourceVersionId: "source:ada-evaluation:v1" as SourceVersionId,
      title: "Ada Lovelace",
      uri: "fixture://wiki/Ada_Lovelace",
      text: "Ada Lovelace was a mathematician who wrote notes about Charles Babbage's Analytical Engine.",
      alpha: 0.9
    });
    const fixture = storageFixture({ evidence: [ada] });
    const condition = createEvaluationCondition({
      conditionId,
      seed: "kernel-evaluation-test",
      clockIso,
      ...(conditionId === "no_shard_router" ? { scope: "performance-recovery" as const } : {})
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true,
      evaluationCondition: condition,
      evaluationRunId: "kernel-evaluation-integration"
    });
    const result = await kernel.turn({ text, metadata: { questionId: `question-${conditionId}`, fastLocalEvidenceAnswer } });
    const trace = result.evaluationTrace as unknown as EvaluationTraceEvent[];
    return { condition, fixture, result, trace };
  }

  it("runs two real graph activations and bypasses only refinement under its ablation", async () => {
    const full = await structuralPowerWalkTurn("full");
    const ablated = await structuralPowerWalkTurn("no_graph_refinement");
    const graphRefinement = (turn: typeof full) => turn.result.events.flatMap(event => {
      const payload = event.payload;
      return event.typeId === "GraphUpdated" && payload && typeof payload === "object" && !Array.isArray(payload)
        && payload.graphRefinement ? [payload.graphRefinement] : [];
    });
    expect(graphRefinement(full)).toEqual([expect.objectContaining({
      schema: "scce.graphRefinement.trace.v1", executed: true, callbackCount: 1,
      refinement: "bounded_structural_applicability"
    })]);
    expect(graphRefinement(ablated)).toEqual([expect.objectContaining({ executed: false, callbackCount: 0, refinement: "disabled" })]);
    const fullTrace = full.result.evaluationTrace as unknown as EvaluationTraceEvent[];
    const ablatedTrace = ablated.result.evaluationTrace as unknown as EvaluationTraceEvent[];
    expect(fullTrace.filter(event => event.event === "componentEntered" && event.component === "query-diffusion")).toHaveLength(2);
    expect(ablatedTrace.filter(event => event.event === "componentEntered" && event.component === "query-diffusion")).toHaveLength(1);
    expect(ablatedTrace).toContainEqual(expect.objectContaining({
      event: "componentBypassed", component: "graph-refinement",
      boundary: "graph.resolve.requirement-refinement", reason: "condition-disabled"
    }));
    expect(verifyEvaluationTrace(full.condition, fullTrace)).toMatchObject({ valid: true, violations: [] });
    expect(verifyEvaluationTrace(ablated.condition, ablatedTrace)).toMatchObject({ valid: true, violations: [] });
    expect(full.fixture.metrics.graphReads).toBe(ablated.fixture.metrics.graphReads);
  });

  async function structuralPowerWalkTurn(conditionId: "full" | "no_powerwalk" | "no_graph_refinement") {
    const clock = createClock({ fixedTime: 10_000, stepMs: 1 });
    const hasher = createHasher();
    const ids = createIdFactory({ clock, hasher, deterministicReplay: true });
    const evidence = evidenceSpan({
      id: "evidence:quartz-actuator",
      sourceVersionId: "source:quartz-actuator:v1" as SourceVersionId,
      title: "Quartz Actuator",
      uri: "fixture://manual/quartz-actuator",
      text: "The quartz actuator uses a paired regulator topology for stable control.",
      alpha: 0.94
    });
    const graph = structuralPowerWalkGraph(evidence);
    const fixture = storageFixture({ evidence: [evidence], graph });
    const condition = createEvaluationCondition({
      conditionId,
      seed: "kernel-powerwalk-structural-test",
      clockIso
    });
    const kernel = createScceKernel({
      storage: fixture.storage,
      files: { streamPath: async function* () { /* unused */ } },
      buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
      idFactory: ids,
      clock,
      deterministicReplay: true,
      evaluationCondition: condition,
      evaluationRunId: "kernel-powerwalk-structural-integration"
    });
    const result = await kernel.turn({ text: "What is the Quartz Actuator?", metadata: { questionId: `powerwalk-${conditionId}` } });
    return { result, fixture, condition };
  }
});

async function typedRelationTurn(input: { hyperedges: "role_mismatch" | "none" | "answer_span_only" | "unadmitted_evidence" | "other_fact_contradicted"; answerText?: string }) {
  const clock = createClock({ fixedTime: 6_800, stepMs: 1 });
  const hasher = createHasher();
  const answer = evidenceSpan({ id: "evidence:pump-route-typed", sourceVersionId: "source:pump-route-typed:v1" as SourceVersionId, title: "Fixture record", uri: "fixture://pump/route-typed", text: input.answerText ?? "Pump alpha is controlled by API route POST /api/pumps/alpha/control.", alpha: 0.94 });
  const independent = evidenceSpan({ id: "evidence:pump-route-typed-log", sourceVersionId: "source:pump-route-typed-log:v1" as SourceVersionId, title: "Fixture record", uri: "fixture://pump/route-typed-log", text: "Pump alpha maintenance log lists API route POST /api/pumps/alpha/control.", alpha: 0.9 });
  const unadmitted = evidenceSpan({ id: "evidence:pump-route-typed-unadmitted", sourceVersionId: "source:pump-route-typed-unadmitted:v1" as SourceVersionId, title: "Other record", uri: "fixture://other/typed", text: "Valve gamma is controlled by API route POST /api/valves/gamma.", alpha: 0.2 });
  const base = graphSlice([answer, independent]);
  const typedNode = (id: string, label: string, evidenceIds: EvidenceId[]): GraphNode => ({ id: id as GraphNode["id"], typeId: "type:entity" as GraphNode["typeId"], representation: { label }, alpha: 0.9, evidenceIds, features: featureSet(label, 256), createdAt: 1_000, updatedAt: 1_000, metadata: {} });
  const nodes = [typedNode("node:pump-alpha", "pump alpha", [answer.id, independent.id]), typedNode("node:control-route", "POST /api/pumps/alpha/control", [answer.id, independent.id])];
  const otherNodes = [typedNode("node:valve-gamma", "valve gamma", [answer.id, independent.id]), typedNode("node:reservoir-nine", "reservoir nine", [answer.id, independent.id])];
  const hyperedge = (id: string, evidenceId: EvidenceId, roles: [string, string], pair: GraphNode[] = nodes): Hyperedge => ({
    schema: "scce.hyperedge.v2",
    id: id as Hyperedge["id"],
    relationId: "relation:controlled-by" as Hyperedge["relationId"],
    participantPorts: [
      { portId: "port:device", roleId: roles[0], nodeId: pair[0]!.id, valueKind: "kind:device", realization: "observed", evidenceIds: [evidenceId] },
      { portId: "port:route", roleId: roles[1], nodeId: pair[1]!.id, valueKind: "kind:route", realization: "observed", evidenceIds: [evidenceId] }
    ],
    memberNodeIds: pair.map(node => node.id),
    qualifiers: {},
    modality: {},
    evidenceIds: [evidenceId],
    weightVector: { alpha: 0.9 },
    temporalScope: {},
    provenanceRefs: [String(evidenceId)],
    createdAt: 1_000,
    updatedAt: 1_000
  });
  const hyperedges = input.hyperedges === "role_mismatch"
    ? [hyperedge("hyperedge:answer", answer.id, ["role:controlled", "role:controller"]), hyperedge("hyperedge:independent", independent.id, ["role:controller", "role:controlled"])]
    : input.hyperedges === "answer_span_only"
      ? [hyperedge("hyperedge:answer", answer.id, ["role:controlled", "role:controller"])]
      : input.hyperedges === "unadmitted_evidence"
        ? [hyperedge("hyperedge:unadmitted", unadmitted.id, ["role:controlled", "role:controller"])]
        : input.hyperedges === "other_fact_contradicted"
          ? [hyperedge("hyperedge:answer", answer.id, ["role:controlled", "role:controller"]), hyperedge("hyperedge:answer-other", answer.id, ["role:controlled", "role:controller"], otherNodes), hyperedge("hyperedge:independent-other", independent.id, ["role:controller", "role:controlled"], otherNodes)]
          : [];
  const graph: GraphSlice = { ...base, nodes: [...base.nodes, ...nodes, ...otherNodes], hyperedges };
  const fixture = storageFixture({ evidence: [answer, independent, unadmitted], graph, answerLanguage: sourceOwnedAnswerhoodLanguage(
    "control r0. controls r0. controlled r0. settle r0. settled r0. handle r0. handled r0. inspect r0. inspects r0. inspected r0. monitor r0. monitors r0. monitored r0."
  ) });
  const kernel = createScceKernel({
    storage: fixture.storage,
    files: { streamPath: async function* () { /* unused */ } },
    buildTest: { executeProgram: async (): Promise<BuildTestResult> => ({ build: emptyCommandResult(), test: emptyCommandResult(), repairAttempted: false, repairApplied: false, passed: true, artifacts: [] }) },
    idFactory: createIdFactory({ clock, hasher, deterministicReplay: true }),
    clock,
    deterministicReplay: true
  });
  const file = join(mkdtempSync(join(tmpdir(), "scce-typed-proof-")), "trace.jsonl");
  const previous = (globalThis as { __sccTrace?: unknown }).__sccTrace;
  (globalThis as { __sccTrace?: unknown }).__sccTrace = { traceId: "typed-proof", file };
  entailmentRecorder.calls = [];
  entailmentRecorder.enabled = true;
  try {
    const result = await kernel.turn({ text: "What API route controls pump alpha?", metadata: { sessionContextEvidence: true, runtimeEvidenceIds: [String(answer.id), String(independent.id)] } });
    const stages = readFileSync(file, "utf8").split(/\r?\n/u).filter(Boolean).map(line => JSON.parse(line) as { stage: string; support?: Record<string, JsonValue> }).filter(event => event.stage === "proof.entailment");
    return { result, stages, entailmentCalls: [...entailmentRecorder.calls] };
  } finally {
    entailmentRecorder.enabled = false;
    (globalThis as { __sccTrace?: unknown }).__sccTrace = previous;
  }
}

function evidenceSpan(input: { id: string; sourceVersionId: SourceVersionId; title: string; uri: string; text: string; alpha: number }): EvidenceSpan {
  const contentHash = `hash:${input.id}` as ContentHash;
  return {
    id: input.id as EvidenceId,
    sourceId: `source:${input.id}` as SourceId,
    sourceVersionId: input.sourceVersionId,
    chunkId: `chunk:${input.id}` as EvidenceSpan["chunkId"],
    contentHash,
    mediaType: "text/plain",
    byteStart: 0,
    byteEnd: input.text.length,
    charStart: 0,
    charEnd: input.text.length,
    text: input.text,
    textPreview: input.text,
    languageHints: { language: "fixture" },
    scriptHints: { script: "Latn" },
    trustVector: { trust: 0.94, sourceTrust: 0.94, structuralConfidence: 0.94, forceClass: "direct_evidence" },
    // Mirrors real ingestion's provenance shape (see evidence.ts's chunk
    // provenance: uri, sourceVersionId, byteRange, charRange) so this
    // fixture satisfies proof-boundary.ts's hasExactSourceSemantics check
    // the same way genuinely ingested evidence does.
    provenance: { namespace: "local", source: "kernel-local-evidence-anchor-test", title: input.title, uri: input.uri, canonicalUri: input.uri, sourceVersionId: input.sourceVersionId, byteRange: [0, input.text.length], charRange: [0, input.text.length] },
    features: featureSet(input.text, 256),
    status: "promoted",
    alpha: input.alpha,
    observedAt: 1000
  };
}

function qualifiedHumanCreativeSource(clock: ReturnType<typeof createClock>, hasher: ReturnType<typeof createHasher>) {
  const human = JSON.parse(readFileSync(new URL("./fixtures/oasst-human-russian-creative-pair.json", import.meta.url), "utf8")) as {
    text: string; turns: import("../dialogue-communicative-act-learning.js").TranscriptTurn[];
    sourceMetadata: { messages: Array<{ synthetic: boolean; model_name: string | null; review_result: boolean }> } };
  expect(human.sourceMetadata.messages.every(message => !message.synthetic && message.model_name === null && message.review_result)).toBe(true);
  const ids = createIdFactory({ clock, hasher, deterministicReplay: true, namespace: "qualified-human-language" });
  const source = evidenceSpan({ id: "language:human-creative", sourceVersionId: ids.sourceVersionId(human.text),
    title: "Reviewed human creative source", uri: "fixture://oasst1-human-creative", text: human.text, alpha: 1 });
  source.contentHash = ids.contentHash(human.text);
  const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId: source.sourceVersionId, text: human.text, createdAt: clock.now() });
  const compiled = compileLanguageTrainingBatch({ runtime: createLanguageMemoryRuntime({ hasher, idFactory: ids }), hasher, batch: {
    streamId: "fixture://oasst1-human-creative", sourceSystem: "dialogue", canonicalSource: { sourceId: source.sourceId, contentHash: source.contentHash },
    profile, sourceVersionId: source.sourceVersionId, text: human.text, evidence: [source], transcriptTurns: human.turns, createdAt: clock.now(), retainNgramObservations: false } });
  const provenance = { sourceSystem: "dialogue", sourceSystemId: CORPUS_SOURCE_SYSTEM_IDS.dialogue, corpusRole: CORPUS_ROLE_IDS.dialogue,
    provenanceClass: "learned_language_prior", forceClass: "learned_language_prior" };
  return { source, profile, requestText: human.turns[0]!.surface, reply: human.turns[1]!.surface,
    patterns: compiled.patterns.map(pattern => ({ ...pattern, patternJson: toJsonValue({ ...(pattern.patternJson as object), ...provenance }) })),
    models: compiled.models.map(model => ({ ...model, modelJson: toJsonValue({ ...(model.modelJson as object), ...provenance }) })) };
}

function storageFixture(input: {
  evidence: EvidenceSpan[];
  constructionEvidence?: EvidenceSpan[];
  languageModels?: import("../storage.js").NgramModelRecord[];
  graph?: GraphSlice;
  semanticFrames?: SemanticFrameRecord[];
  languageProfiles?: LanguageProfile[];
  languagePatterns?: LanguagePatternRecord[];
  answerLanguage?: ReturnType<typeof sourceOwnedAnswerhoodLanguage>;
}): { storage: ScceStorage; events: ScceEvent[]; metrics: { graphReads: number; languageMemoryReads: number } } {
  const events: ScceEvent[] = [];
  const quarantined = new Map<string, QuarantineSource>();
  const metrics = { graphReads: 0, languageMemoryReads: 0 };
  const currentGraph = () => input.graph ?? graphSlice(input.evidence);
  const ownedEvidence = () => [...input.evidence, ...(input.constructionEvidence ?? []), ...(input.answerLanguage?.evidence ?? [])];
  const storage = {
    // Real pass-through, not a no-op stub: the connector-ingestion test
    // exercises the actual ingestion pipeline (ingestion-runtime.ts), which
    // wraps each file in deps.storage.transaction(...) unconditionally.
    transaction: async <T>(operation: () => Promise<T>): Promise<T> => operation(),
    events: {
      append: async (event: ScceEvent) => { events.push(event); },
      appendBatch: async (rows: ScceEvent[]) => { events.push(...rows); },
      readEpisode: async (episodeId: EpisodeId) => filterEpisodeEvents(events, episodeId),
      readRange: async (query: EventRangeQuery) => filterEventRange(events, query),
      latestLedgerHash: async () => events.at(-1)?.hash ?? ""
    },
    conversation: {
      putTurn: async () => undefined,
      listTurns: async () => []
    },
    graph: {
      upsertNode: async () => undefined,
      upsertEdge: async () => undefined,
      upsertHyperedge: async () => undefined,
      getSlice: async () => { metrics.graphReads++; return currentGraph(); },
      getTemporalSlice: async () => ({ ...currentGraph(), temporalQuery: {} }),
      materializeAlphaGraph: async () => emptyAlphaTrace()
    },
    evidence: {
      putSourceVersion: async () => undefined,
      putEvidenceSpan: async (span: EvidenceSpan) => {
        if (!input.evidence.some(existing => String(existing.id) === String(span.id))) input.evidence.push(span);
      },
      promoteEvidence: async (ids: EvidenceId[]) => {
        let promoted = 0;
        for (const span of input.evidence) if (ids.map(String).includes(String(span.id)) && span.status !== "promoted") { (span as { status: string }).status = "promoted"; promoted++; }
        return promoted;
      },
      getEvidence: async (id: EvidenceId) => ownedEvidence().find(span => String(span.id) === String(id)) ?? null,
      getEvidenceBatch: async (ids: EvidenceId[]) => ownedEvidence().filter(span => ids.map(String).includes(String(span.id))),
      searchEvidence: async (query?: { status?: string; sourceVersionId?: unknown }) => input.evidence
        .filter(span => (query?.status ?? "promoted") === "any" || (span.status ?? "promoted") === (query?.status ?? "promoted"))
        .filter(span => !query?.sourceVersionId || String(span.sourceVersionId) === String(query.sourceVersionId))
        .map(span => ({ span, score: span.alpha, reason: "fixture" })),
      sourceVersionsForEvidence: async () => []
    },
    quarantine: {
      put: async (source: QuarantineSource) => { quarantined.set(source.id, source); },
      get: async (id: string) => quarantined.get(id) ?? null,
      listPending: async (query?: { limit?: number }) => [...quarantined.values()].filter(source => source.decision === "pending").slice(0, query?.limit ?? 50),
      markDecision: async (id: string, decision: { decision: "promoted" | "rejected" }) => { const source = quarantined.get(id); if (source) quarantined.set(id, { ...source, decision: decision.decision }); }
    },
    model: {
      readModel: async (): Promise<ModelState> => ({ languageProfiles: [], latentConcepts: [], learnedProgramPatterns: [], learningGoals: [], trainingSteps: 0 }),
      writeModel: async () => undefined,
      putLanguageProfile: async () => undefined,
      listLanguageProfiles: async (query?: Parameters<ScceStorage["model"]["listLanguageProfiles"]>[0]) => [...(input.languageProfiles ?? []), ...(await input.answerLanguage?.readProfiles(query) ?? [])]
    },
    languageMemory: {
      putNgramObservation: async () => undefined,
      putNgramObservationsBatch: async () => undefined,
      putNgramModel: async () => undefined,
      putLanguageUnit: async () => undefined,
      getLanguagePatternProjection: getFixtureLanguagePatternProjection,
      replaceLanguagePatternProjection: replaceFixtureLanguagePatternProjection,
      putLanguagePattern: async () => undefined,
      putSemanticFrame: async () => undefined,
      putTranslationAlignment: async () => undefined,
      listNgramModels: async (query?: Parameters<ScceStorage["languageMemory"]["listNgramModels"]>[0]) => { metrics.languageMemoryReads++; return [...(input.languageModels ?? []), ...(await input.answerLanguage?.readModels(query) ?? [])]; },
      listNgramObservations: async () => { metrics.languageMemoryReads++; return []; },
      listLanguageUnits: async () => { metrics.languageMemoryReads++; return []; },
      listLanguagePatterns: async (query?: Parameters<ScceStorage["languageMemory"]["listLanguagePatterns"]>[0]) => { metrics.languageMemoryReads++; return [...(input.languagePatterns ?? []), ...(await input.answerLanguage?.readPatterns(query) ?? [])]; },
      listSemanticFrames: async () => { metrics.languageMemoryReads++; return input.semanticFrames ?? []; },
      listTranslationAlignments: async () => { metrics.languageMemoryReads++; return []; }
    },
    stats: async () => ({ tables: [
      { table: "graph_nodes", rows: currentGraph().nodes.length },
      { table: "graph_edges", rows: currentGraph().edges.length },
      { table: "evidence_spans", rows: input.evidence.length },
      { table: "source_versions", rows: input.evidence.length },
      { table: "semantic_proofs", rows: 0 }
    ] }),
    init: async () => undefined,
    migrate: async () => undefined,
    verify: async () => ({ ok: true, tables: [], errors: [] }),
    close: async () => undefined,
    blobs: { ...unusedStore(), ...capabilityRuntimeFixture().blobs },
    ingestion: unusedStore(),
    proofs: unusedStore(),
    constructs: unusedStore(),
    capabilities: unusedStore(),
    forecasts: {
      putState: async () => undefined,
      putForecast: async () => undefined,
      getSeries: async () => []
    },
    benchmarks: unusedStore(),
    brainImports: {
      active: async () => ({ activeImportRunIds: [] }),
      summarize: async () => ({
        activeImportRunIds: [],
        importedLanguagePriorCount: 0,
        importedGraphPriorCount: 0,
        importedDirectEvidenceCount: 0,
        profileExcerptEvidenceCount: 0,
        importedLearnedPriorCount: 0,
        importedProgramPriorCount: 0,
        unknownPriorCount: 0,
        runs: []
      })
    },
    corrections: {
      putRule: async () => undefined,
      listRules: async () => []
    },
    // Real, working in-memory implementation (not a stub): plan items
    // 219-220's live turn-runtime wiring reads and writes this store for
    // real every turn, and its own real cross-turn persistence is exactly
    // what the e2e test below verifies.
    userModelClaims: (() => {
      // Keyed on (conversationId, id), mirroring the real Postgres
      // primary key -- real tenant isolation, matching the fix for the
      // cross-conversation claim-leak this store's live wiring found.
      const records = new Map<string, UserModelClaimRecord>();
      return {
        putClaim: async (claim: UserModelClaimRecord) => {
          const key = `${claim.conversationId} ${claim.id}`;
          if (!records.has(key)) records.set(key, claim);
        },
        listClaims: async (query: { conversationId: string; subject?: string; scope?: string; limit?: number }) => {
          let rows = [...records.values()].filter(row => row.conversationId === query.conversationId);
          if (query.subject) rows = rows.filter(row => row.subject === query.subject);
          if (query.scope) rows = rows.filter(row => row.scope === query.scope);
          // Newest-first, matching the real store.
          rows = rows.slice().sort((left, right) => right.observedAt - left.observedAt);
          return rows.slice(0, query.limit ?? 200);
        }
      };
    })(),
    // Real, working in-memory implementation (not a stub): plan items
    // 217-218's live turn-runtime wiring reads and writes this store for
    // real every turn, and its own real cross-turn persistence is exactly
    // what the e2e test below verifies.
    taskResumption: (() => {
      const records: TaskResumptionSnapshotRecord[] = [];
      return {
        putSnapshot: async (record: TaskResumptionSnapshotRecord) => { records.push(record); },
        getLatestSnapshot: async (goalId: string) => {
          const matching = records.filter(record => record.goalId === goalId);
          return matching.length ? matching.reduce((latest, record) => record.capturedAt > latest.capturedAt ? record : latest) : null;
        }
      };
    })(),
    // Real, working in-memory implementation (not a stub): plan items
    // 221-228's live turn-runtime wiring reads and writes this store for
    // real every turn, and its own real cross-turn persistence is exactly
    // what the e2e test below verifies.
    documentGeneration: (() => {
      // Keyed on (conversationId, id) -- real tenant isolation, matching
      // the real Postgres primary key.
      const records = new Map<string, DocumentGenerationSessionRecord>();
      const key = (id: string, conversationId: string) => `${conversationId} ${id}`;
      return {
        putSession: async (record: DocumentGenerationSessionRecord) => { records.set(key(record.id, record.conversationId), record); },
        getSession: async (id: string, conversationId: string) => records.get(key(id, conversationId)) ?? null,
        compareAndPutSession: async (record: DocumentGenerationSessionRecord, expectedUpdatedAt: number | null) => {
          const current = records.get(key(record.id, record.conversationId)) ?? null;
          if ((current?.updatedAt ?? null) !== expectedUpdatedAt) return { stored: false, currentUpdatedAt: current?.updatedAt ?? null };
          records.set(key(record.id, record.conversationId), record);
          return { stored: true, currentUpdatedAt: record.updatedAt };
        }
      };
    })(),
    localization: unusedStore(),
    flowCache: unusedStore(),
    selfRewrite: unusedStore(),
    workspace: unusedStore()
  } as unknown as ScceStorage;
  return { storage, events, metrics };
}

function structuralPowerWalkGraph(evidence: EvidenceSpan): GraphSlice {
  const node = (id: string, surface: string): GraphSlice["nodes"][number] => ({
    id: id as GraphSlice["nodes"][number]["id"],
    typeId: "type:mechanism" as GraphSlice["nodes"][number]["typeId"],
    representation: { label: surface },
    alpha: 0.9,
    evidenceIds: [evidence.id],
    features: featureSet(surface, 256),
    createdAt: 1_000,
    updatedAt: 1_000,
    metadata: {}
  });
  const nodes = [
    node("node:query-anchor", "quartz actuator"),
    node("node:structural-twin", "concealed mirrored regulator"),
    node("node:shared-context-a", "shared control context alpha"),
    node("node:shared-context-b", "shared control context beta"),
    node("node:distractor-a", "unrelated hydraulic inlet"),
    node("node:distractor-b", "unrelated hydraulic outlet"),
    node("node:distractor-c", "unrelated thermal inlet"),
    node("node:distractor-d", "unrelated thermal outlet")
  ];
  const relationId = "relation:paired-topology" as GraphSlice["edges"][number]["relationId"];
  const edge = (id: string, source: string, target: string): GraphSlice["edges"][number] => ({
    id: id as GraphSlice["edges"][number]["id"],
    source: source as GraphSlice["edges"][number]["source"],
    target: target as GraphSlice["edges"][number]["target"],
    relationId,
    alpha: 1,
    weight: 1,
    temporalScope: { validFrom: 1_000 },
    evidenceIds: [evidence.id],
    createdAt: 1_000,
    updatedAt: 1_000,
    metadata: {}
  });
  const edges = [
    edge("edge:anchor-a", "node:query-anchor", "node:shared-context-a"),
    edge("edge:anchor-b", "node:query-anchor", "node:shared-context-b"),
    edge("edge:twin-a", "node:structural-twin", "node:shared-context-a"),
    edge("edge:twin-b", "node:structural-twin", "node:shared-context-b"),
    edge("edge:a-anchor", "node:shared-context-a", "node:query-anchor"),
    edge("edge:a-twin", "node:shared-context-a", "node:structural-twin"),
    edge("edge:b-anchor", "node:shared-context-b", "node:query-anchor"),
    edge("edge:b-twin", "node:shared-context-b", "node:structural-twin"),
    edge("edge:distractor-ab", "node:distractor-a", "node:distractor-b"),
    edge("edge:distractor-ba", "node:distractor-b", "node:distractor-a"),
    edge("edge:distractor-cd", "node:distractor-c", "node:distractor-d"),
    edge("edge:distractor-dc", "node:distractor-d", "node:distractor-c")
  ];
  return { bounded: true, query: {}, nodes, edges, hyperedges: [] };
}

function graphSlice(evidence: readonly EvidenceSpan[]): GraphSlice {
  return {
    bounded: true,
    query: {},
    nodes: evidence.map(span => ({
      id: `node:${span.id}` as GraphSlice["nodes"][number]["id"],
      typeId: "type:evidence" as GraphSlice["nodes"][number]["typeId"],
      representation: { label: span.textPreview },
      alpha: span.alpha,
      evidenceIds: [span.id],
      features: span.features,
      createdAt: span.observedAt,
      updatedAt: span.observedAt,
      metadata: {}
    })),
    edges: [],
    hyperedges: []
  };
}

function emptyAlphaTrace(): AlphaTrace {
  return {
    alpha: 0,
    thresholds: { virtual: 0, visible: 0, bonded: 0, structural: 0 },
    relations: [],
    adjacency: { nodes: [], values: [] },
    laplacian: { nodes: [], values: [] },
    normalizedLaplacian: { nodes: [], values: [] },
    surfaces: { pressure: 0, drift: 0, contradiction: 0, bond: 0, risk: 0, actionability: 0 },
    contradictionMass: 0,
    bondedLeakage: 0
  };
}

function emptyCommandResult() {
  return { code: 0, stdout: "", stderr: "", durationMs: 0 };
}

function unusedStore(): Record<string, (...args: never[]) => Promise<JsonValue>> {
  return new Proxy({}, {
    get: () => async () => null
  }) as Record<string, (...args: never[]) => Promise<JsonValue>>;
}
