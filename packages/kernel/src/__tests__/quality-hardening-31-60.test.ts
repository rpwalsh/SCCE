// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { intendedSemanticsFromFacts } from "../intended-semantics.js";
import { declineFloorScale, scaledDeclineFloor } from "../decline-thresholds.js";
import {
  candidateCommitmentInventory,
  candidateCommitmentsLicensed
} from "../candidate-commitment-inventory.js";
import { evaluateSurfaceContract, SURFACE_REALIZATION_STRATEGY_IDS } from "../surface-contract.js";
import { meaningSurvivalVerdict, type SemanticAnswerFact } from "../mouth-source-facts.js";
import type { SpeakInput } from "../mouth-contracts.js";
import { GraphSliceCache, type RuntimeGraphSliceValue } from "../runtime-graph-cache.js";
import { createPatchTransactionPlan, hashPatchContent, patchPathTrustTier } from "../patch-transaction.js";
import { issueApprovalChallenge, verifyApprovalDecision } from "../approval-loopback.js";
import { createGovernedActionEnvelope } from "../governed-action.js";
import { createHasher } from "../primitives.js";
import {
  createBoundedDebugSession,
  planDebugAttempt,
  recordDebugAttempt,
  recordDebugReproduction
} from "../bounded-autonomous-debugging.js";
import type { ProgramDiagnostic, RepairOperation } from "../program-repair-kernel.js";
import { RepoMapCache } from "../repo-map-cache.js";
import { extractFileSymbols, localizationLanguages, measureLocalization } from "../issue-symbol-localization.js";
import { repoCognitionForTurn } from "../repo-cognition.js";
import { turnRequirementModelFromState, turnRequirementModelWeightCount } from "../turn-requirement-calibration.js";
import { DEFAULT_TURN_REQUIREMENT_MODEL, type TurnRequirementField } from "../turn-requirements.js";
import {
  buildJudgeRequirementModels,
  judgeRequirementModelFor,
  judgeRequirementObservation,
  CALIBRATION_TASK_CLASS_IDS,
  JUDGE_REQUIREMENT_QUALITY_KEYS,
  type CalibrationModelSet
} from "../calibration-spine.js";
import { DEFAULT_POLICY } from "../safety.js";

// Items 31-60 (calibration/quality/agentic): the kernel behaviours those
// items require, each asserted against the real function, not a fixture
// shaped to pass.

describe("deterministic intended semantics (36)", () => {
  const facts = [
    { subject: "Paris", predicate: "capital of", object: "Paris is the capital of France.", relationId: "rel.capital", sourceNodeId: "n1", targetNodeId: "n2" },
    { subject: "Berlin", predicate: "capital of", object: "Berlin is the capital of Germany.", relationId: "rel.capital", sourceNodeId: "n3", targetNodeId: "n4" }
  ];
  it("is order-independent and deduplicates", () => {
    const forward = intendedSemanticsFromFacts(facts);
    const reversed = intendedSemanticsFromFacts([...facts].reverse());
    const duplicated = intendedSemanticsFromFacts([...facts, facts[0]!]);
    expect(reversed.digest).toBe(forward.digest);
    expect(reversed.intendedText).toBe(forward.intendedText);
    expect(duplicated.relations).toHaveLength(2);
    expect(forward.relations[0]?.subject).toBe("Berlin");
  });
  it("drops object-less facts rather than diluting the gate", () => {
    expect(intendedSemanticsFromFacts([{ subject: "X", object: "  " }]).intendedText).toBe("");
  });
});

describe("commitment relation check (37)", () => {
  const evidence = [
    { id: "ev.france", text: "Paris is the capital of France" },
    { id: "ev.germany", text: "Berlin is the capital of Germany" }
  ];
  const inventory = (text: string) => candidateCommitmentInventory({
    text,
    evidenceTexts: evidence,
    conversationTurns: [{ turnId: "turn.1", turnIndex: 0, surface: "What is the capital?" }],
    claimBases: [],
    closedClass: ["is", "the", "of", "what"]
  });
  it("licenses a relation one source actually holds", () => {
    const result = inventory("Paris is the capital of France");
    expect(result.relationViolations).toEqual([]);
    expect(candidateCommitmentsLicensed(result)).toBe(true);
  });
  it("refuses a splice whose every word is licensed somewhere", () => {
    const result = inventory("Paris is the capital of Germany");
    expect(result.unlicensedUnits).toEqual([]);
    expect(result.relationViolations.length).toBeGreaterThan(0);
    expect(candidateCommitmentsLicensed(result)).toBe(false);
  });
});

describe("round trip decides withholding (35)", () => {
  const material = {
    requestText: "How much does the pump move?",
    evidenceTexts: [{ id: "ev.1", text: "the pump moves 42 litres" }],
    intendedText: "the pump moves 42 litres",
    closedClass: ["the", "moves"]
  };
  it("withholds a surface that mutates a quantity, even when commitments do not decide", () => {
    const result = evaluateSurfaceContract({
      surface: "the pump moves 99 litres",
      strategyId: SURFACE_REALIZATION_STRATEGY_IDS.deterministic,
      material,
      commitmentsDecide: false
    });
    expect(result.withheld).toBe(true);
    expect(result.surface).toBe("");
    const audit = result.audit as { roundTrip: { decides: boolean; rejectionKind: string; withheld: boolean } };
    expect(audit.roundTrip.decides).toBe(true);
    expect(audit.roundTrip.withheld).toBe(true);
  });
  it("emits a faithful surface", () => {
    const result = evaluateSurfaceContract({
      surface: "the pump moves 42 litres",
      strategyId: SURFACE_REALIZATION_STRATEGY_IDS.deterministic,
      material,
      commitmentsDecide: true
    });
    expect(result.withheld).toBe(false);
  });
});

describe("meaningSurvives has no default-true (38)", () => {
  const fact = {
    subject: "France",
    predicate: "states",
    object: "Paris is the capital of France. It was founded in 250 BC."
  } as SemanticAnswerFact;
  const noVerifier = {} as SpeakInput;
  it("earns survival for a source subset without a verifier", () => {
    const verdict = meaningSurvivalVerdict("Paris is the capital of France.", [fact], noVerifier);
    expect(verdict.survives).toBe(true);
    expect(verdict.basis).toBe("source_subset");
  });
  it("refuses an invented invariant symbol without a verifier", () => {
    const verdict = meaningSurvivalVerdict("Paris is the capital of France since 1789.", [fact], noVerifier);
    expect(verdict.survives).toBe(false);
  });
  it("refuses when there are no facts at all", () => {
    expect(meaningSurvivalVerdict("Anything at all.", [], noVerifier).survives).toBe(false);
  });
});

describe("decline thresholds for small brains (39)", () => {
  it("relaxes floors for a tiny brain that shows direct evidence", () => {
    const scale = declineFloorScale({ brainEvidenceCount: 1, directEvidenceCount: 1, maxSubjectAffinity: 0.9, maxQuestionOverlap: 0.8 });
    expect(scale.smallBrain).toBe(true);
    expect(scale.relaxationApplies).toBe(true);
    expect(scale.scale).toBeLessThan(1);
    expect(scaledDeclineFloor(0.22, scale)).toBeLessThan(0.22);
    expect(scaledDeclineFloor(0.22, scale)).toBeGreaterThan(0);
  });
  it("gives no relaxation when the small brain does not hold the answer", () => {
    const scale = declineFloorScale({ brainEvidenceCount: 1, directEvidenceCount: 0, maxSubjectAffinity: 0.05, maxQuestionOverlap: 0.01 });
    expect(scale.relaxationApplies).toBe(false);
    expect(scale.scale).toBe(1);
  });
  it("does not scale a reference-size brain", () => {
    const scale = declineFloorScale({ brainEvidenceCount: 1_000_000, directEvidenceCount: 3, maxSubjectAffinity: 0.9, maxQuestionOverlap: 0.9 });
    expect(scale.scale).toBe(1);
    expect(scale.smallBrain).toBe(false);
  });
});

describe("graph slice cache (45)", () => {
  const slice = (nodes: number): RuntimeGraphSliceValue => ({
    graph: {
      nodes: Array.from({ length: nodes }, (_, i) => ({
        id: `n${i}`, typeId: "type.test", representation: null, alpha: 0.5,
        evidenceIds: [], features: [], createdAt: 0, updatedAt: 0, metadata: null
      })) as unknown as RuntimeGraphSliceValue["graph"]["nodes"],
      edges: [],
      hyperedges: [],
      bounded: true,
      query: { evidenceIds: [] }
    },
    evidence: []
  });
  it("expires negative slices quickly and positive slices on the TTL", () => {
    let now = 0;
    const cache = new GraphSliceCache({ maxEntries: 8, maxBytes: 10_000_000, ttlMs: 1000, negativeTtlMs: 100, now: () => now });
    cache.set("empty", slice(0), "postgres");
    cache.set("full", slice(3), "postgres");
    now = 150;
    expect(cache.get("empty")).toBeUndefined();
    expect(cache.get("full")).toBeDefined();
    now = 1200;
    expect(cache.get("full")).toBeUndefined();
    expect(cache.stats().expirations).toBe(2);
  });
  it("evicts least-recently-used and returns copies a caller cannot poison", () => {
    const cache = new GraphSliceCache({ maxEntries: 2, maxBytes: 10_000_000, ttlMs: 60_000, now: () => 0 });
    cache.set("a", slice(1), "postgres");
    cache.set("b", slice(1), "postgres");
    const hit = cache.get("a")!;
    hit.graph.nodes.push({ id: "poison" } as never);
    cache.set("c", slice(1), "postgres");
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")?.graph.nodes).toHaveLength(1);
  });
});

describe("patch trusted-host boundary (56)", () => {
  const plan = (path: string) => () => createPatchTransactionPlan({ operations: [{ kind: "create", path, content: "x" }] });
  it("refuses host trust machinery and host-normalization collisions", () => {
    expect(plan(".git/hooks/pre-commit")).toThrow(/host trust/);
    expect(plan(".ssh/authorized_keys")).toThrow(/host trust/);
    expect(plan("src/config. /a.ts")).toThrow();
    expect(plan("src/a.ts:stream")).toThrow(/colon/);
    expect(plan("src/CON.ts")).toThrow(/reserved/);
    expect(plan("src/ok.ts")).not.toThrow();
    expect(plan(".github/workflows/ci.yml")).not.toThrow();
  });
  it("refuses case-folded duplicate paths", () => {
    expect(() => createPatchTransactionPlan({
      operations: [
        { kind: "create", path: "Src/A.ts", content: "x" },
        { kind: "create", path: "src/a.ts", content: "y" }
      ]
    })).toThrow(/duplicate/);
  });
  it("classifies host-config paths for approval routing", () => {
    expect(patchPathTrustTier("package.json")).toBe("host_config");
    expect(patchPathTrustTier("src/index.ts")).toBe("project");
  });
});

describe("approval loopback (57)", () => {
  const challenge = issueApprovalChallenge({
    proposalId: "p1", attestation: "abc", proposerId: "autonomous-loop", issuedAt: 100, expiresAt: 1000
  });
  const decide = (overrides: Partial<{ approverId: string; approved: boolean; decidedAt: number; challengeHash: string }> = {}) => ({
    challengeHash: challenge.challengeHash,
    approverId: "operator:sarah",
    approved: true,
    decidedAt: 500,
    ...overrides
  });
  it("accepts a named second party inside the lifetime", () => {
    expect(verifyApprovalDecision({ challenge, decision: decide(), now: 500 }).ok).toBe(true);
  });
  it("refuses self-approval, replay, expiry and challenge mismatch", () => {
    expect(verifyApprovalDecision({ challenge, decision: decide({ approverId: "autonomous-loop" }), now: 500 }))
      .toMatchObject({ ok: false, reason: "approval_self_approval" });
    expect(verifyApprovalDecision({
      challenge, decision: decide(), now: 500,
      consumedChallengeHashes: new Set([challenge.challengeHash])
    })).toMatchObject({ ok: false, reason: "approval_replayed" });
    expect(verifyApprovalDecision({ challenge, decision: decide({ decidedAt: 2000 }), now: 2000 }))
      .toMatchObject({ ok: false, reason: "approval_expired" });
    expect(verifyApprovalDecision({ challenge, decision: decide({ challengeHash: "other" }), now: 500 }))
      .toMatchObject({ ok: false, reason: "approval_challenge_mismatch" });
    expect(verifyApprovalDecision({ challenge, decision: undefined, now: 500 }))
      .toMatchObject({ ok: false, reason: "approval_missing" });
  });
  it("governed verify requires a decision, not a boolean, for operator-approved actions", () => {
    const governed = createGovernedActionEnvelope({ hasher: createHasher() });
    const policy = { ...DEFAULT_POLICY, allowMutation: true, alphaRiskCeiling: 1 };
    const proposal = governed.propose({
      capability: { id: "filesystem.write", kind: "filesystem", mutates: true, risk: 0, metadata: {} },
      payload: { path: "a.ts" },
      policy,
      now: 1000,
      auditIntact: true,
      rollbackAvailable: true,
      killSwitchActive: true
    });
    expect(proposal.authority).toBe("operator_approved");
    const booleanOnly = governed.verify({ proposal, payload: { path: "a.ts" }, policy, now: 1100, approved: true });
    expect(booleanOnly.ok).toBe(false);
    expect(booleanOnly.reason).toBe("approval_missing");
    const approvalChallenge = governed.approvalChallengeFor(proposal);
    const decided = governed.verify({
      proposal,
      payload: { path: "a.ts" },
      policy,
      now: 1100,
      approved: true,
      approvalDecision: {
        challengeHash: approvalChallenge.challengeHash,
        approverId: "operator:sarah",
        approved: true,
        decidedAt: 1050
      }
    });
    expect(decided.ok).toBe(true);
    const replay = governed.verify({
      proposal,
      payload: { path: "a.ts" },
      policy,
      now: 1200,
      approved: true,
      approvalDecision: {
        challengeHash: approvalChallenge.challengeHash,
        approverId: "operator:sarah",
        approved: true,
        decidedAt: 1050
      }
    });
    expect(replay.ok).toBe(false);
    expect(replay.reason).toBe("approval_replayed");
  });
});

describe("reproduce-first and test-feedback budget (51, 53)", () => {
  const diagnostic = (id = "diag.1"): ProgramDiagnostic => ({
    id, class: "type", message: "Cannot find name 'x'.", raw: "error", confidence: 1, path: "fixture.ts", line: 3
  });
  const operation = (id = "op.1"): RepairOperation => ({ id, kind: "replace", path: "fixture.ts", reason: "declare x", risk: 0.1 });
  const budget = { maxAttempts: 10, maxWallClockMs: 60_000, maxMutatedFiles: 3 };

  it("refuses to plan a patch before a failing reproduction is recorded", () => {
    const session = createBoundedDebugSession(budget, 0);
    expect(planDebugAttempt(session, [diagnostic()], [operation()]).permitted).toBe(false);
    const passing = recordDebugReproduction(session, { commandId: "test", exitCode: 0, diagnostics: [], now: 1 });
    expect(planDebugAttempt(passing, [diagnostic()], [operation()]).permitted).toBe(false);
    const reproduced = recordDebugReproduction(session, { commandId: "test", exitCode: 1, diagnostics: [diagnostic()], now: 1 });
    expect(planDebugAttempt(reproduced, [diagnostic()], [operation()]).permitted).toBe(true);
  });

  it("stops iterating on test feedback after stagnant attempts", () => {
    let session = recordDebugReproduction(createBoundedDebugSession(budget, 0), {
      commandId: "test", exitCode: 1, diagnostics: [diagnostic()], now: 0
    });
    let decision;
    for (let attempt = 0; attempt < 3; attempt++) {
      ({ session, decision } = recordDebugAttempt(session, {
        now: 100 * (attempt + 1),
        diagnosticsBefore: [diagnostic()],
        operations: [operation(`op.${attempt}`)],
        mutatedPaths: ["fixture.ts"],
        buildSucceeded: true,
        testsSucceeded: false,
        diagnosticsAfter: [diagnostic()]
      }));
    }
    expect(decision!.outcome).toBe("stopped_test_feedback_budget");
    expect(session.testRunsUsed).toBe(3);
  });

  it("refuses planning once the test-run budget is spent", () => {
    let session = recordDebugReproduction(
      createBoundedDebugSession({ ...budget, maxTestRuns: 1 }, 0),
      { commandId: "test", exitCode: 1, diagnostics: [diagnostic()], now: 0 }
    );
    ({ session } = recordDebugAttempt(session, {
      now: 100, diagnosticsBefore: [diagnostic()], operations: [operation()],
      mutatedPaths: ["fixture.ts"], buildSucceeded: true, testsSucceeded: false,
      diagnosticsAfter: [diagnostic("diag.2")]
    }));
    const plan = planDebugAttempt(session, [diagnostic("diag.2")], [operation("op.2")]);
    expect(plan.permitted).toBe(false);
    expect(plan.reason).toMatch(/test-feedback budget/);
  });
});

describe("repo map cache / incremental index (60)", () => {
  it("re-extracts only changed files and forgets removed ones", () => {
    const cache = new RepoMapCache();
    const first = cache.update([
      { path: "src/a.ts", text: "export function alpha() { return 1; }\n" },
      { path: "src/b.ts", text: "export function beta() { return 2; }\n" }
    ]);
    expect(first.report.reextractedPaths).toEqual(["src/a.ts", "src/b.ts"]);
    const second = cache.update([
      { path: "src/a.ts", text: "export function alpha() { return 1; }\n" },
      { path: "src/b.ts", text: "export function betaRenamed() { return 2; }\n" }
    ]);
    expect(second.report.reusedPaths).toEqual(["src/a.ts"]);
    expect(second.report.reextractedPaths).toEqual(["src/b.ts"]);
    expect(second.symbols.map(symbol => symbol.name).sort()).toEqual(["alpha", "betaRenamed"]);
    const third = cache.update([{ path: "src/a.ts", text: "export function alpha() { return 1; }\n" }]);
    expect(third.report.removedPaths).toEqual(["src/b.ts"]);
  });
});

describe("coding spine languages and localization measurement (58, 52)", () => {
  it("extracts declarations across languages, not just TypeScript", () => {
    expect(extractFileSymbols("pkg/mod.py", "class Widget:\n    pass\n\ndef build_widget():\n    pass\n").map(s => s.name))
      .toEqual(expect.arrayContaining(["Widget", "build_widget"]));
    expect(extractFileSymbols("pkg/main.go", "package main\n\nfunc RunServer() {}\n\ntype Config struct {}\n").map(s => s.name))
      .toEqual(expect.arrayContaining(["RunServer", "Config"]));
    expect(extractFileSymbols("src/lib.rs", "pub fn parse_input() {}\n\npub struct Parser {}\n").map(s => s.name))
      .toEqual(expect.arrayContaining(["parse_input", "Parser"]));
    expect(extractFileSymbols("src/Main.java", "public class Main {}\n").map(s => s.name)).toContain("Main");
    expect(extractFileSymbols("notes/readme.md", "export function notCode() {}\n")).toEqual([]);
    expect(localizationLanguages()).toEqual(expect.arrayContaining(["py", "go", "rs", "java", "ts"]));
  });
  it("measures recall and MRR per language from the real ranking", () => {
    const symbols = [
      ...extractFileSymbols("src/pump.ts", "// pump pressure control\nexport function regulatePumpPressure() {}\n"),
      ...extractFileSymbols("src/valve.py", "# valve timing\ndef adjust_valve_timing():\n    pass\n")
    ];
    const measurement = measureLocalization([
      { issueText: "pump pressure regulation is wrong", symbols, expectedSymbolIds: ["src/pump.ts#regulatePumpPressure"], language: "ts" },
      { issueText: "valve timing adjustment broken", symbols, expectedSymbolIds: ["src/valve.py#adjust_valve_timing"], language: "py" }
    ]);
    expect(measurement.cases).toBe(2);
    expect(measurement.recallAt5).toBe(1);
    expect(measurement.byLanguage.py?.cases).toBe(1);
    expect(measurement.meanReciprocalRank).toBeGreaterThan(0);
  });
});

describe("multi-file planning (55)", () => {
  it("plans a three-file change, predicts affected tests, and hashes every file", () => {
    const files = [
      { path: "src/pump.ts", text: "export function regulatePump() { return 1; }\n" },
      { path: "src/controller.ts", text: "import { regulatePump } from \"./pump.js\";\nexport function run() { return regulatePump(); }\n" },
      { path: "src/__tests__/controller.test.ts", text: "import { run } from \"../controller.js\";\n" },
      { path: "src/unrelated.ts", text: "export function other() { return 0; }\n" }
    ];
    const cognition = repoCognitionForTurn({
      requestText: "fix regulatePump\n\ndiff --git a/src/pump.ts b/src/pump.ts",
      files,
      repoMapCache: new RepoMapCache()
    });
    expect(cognition?.changedFilePaths).toEqual(["src/pump.ts"]);
    expect(cognition?.affectedTests).toContain("src/__tests__/controller.test.ts");
    expect(cognition?.repoMap?.filesConsidered).toBe(4);

    const plan = createPatchTransactionPlan({
      operations: [
        { kind: "replace", path: "src/pump.ts", baseContentHash: hashPatchContent(files[0]!.text), content: "export function regulatePump() { return 2; }\n" },
        { kind: "replace", path: "src/controller.ts", baseContentHash: hashPatchContent(files[1]!.text), content: files[1]!.text },
        { kind: "create", path: "src/pump-limits.ts", content: "export const MAX_PRESSURE = 10;\n" }
      ]
    });
    expect(plan.operations).toHaveLength(3);
    expect(plan.operations.map(op => op.path)).toEqual(["src/controller.ts", "src/pump-limits.ts", "src/pump.ts"]);
    expect(plan.planHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});

describe("turn-requirement fitted shipping path (50)", () => {
  it("sanitizes a corrupt stored model instead of poisoning routing", () => {
    const model = turnRequirementModelFromState({
      schema: DEFAULT_TURN_REQUIREMENT_MODEL.schema,
      id: "stored",
      version: 7,
      reliability: "calibrated",
      intercepts: { noveltyDemand: Number.NaN, inferentialDepth: 99 },
      activationWeights: {
        noveltyDemand: { "frame:a": 50, "frame:b": Number.POSITIVE_INFINITY, "frame:c": 0.5 }
      }
    });
    expect(model.intercepts.noveltyDemand).toBe(DEFAULT_TURN_REQUIREMENT_MODEL.intercepts.noveltyDemand);
    // Stored intercepts are dropped (never fitted): neutral 0, not the clamped stored 99.
    expect(model.intercepts.inferentialDepth).toBe(0);
    expect(turnRequirementModelWeightCount(model)).toBe(2);
    expect(model.reliability).toBe("calibrated");
  });
  it("does not call an empty stored model calibrated", () => {
    const model = turnRequirementModelFromState({
      schema: DEFAULT_TURN_REQUIREMENT_MODEL.schema,
      reliability: "calibrated",
      intercepts: {},
      activationWeights: {}
    });
    expect(model.reliability).toBe("uncalibrated_bootstrap");
  });
});

describe("judge fit by task class on the default path (49)", () => {
  it("fits per-class models where a class earned its samples, pooled otherwise", () => {
    const quality = Object.fromEntries(JUDGE_REQUIREMENT_QUALITY_KEYS.map(key => [key, 0.5])) as Record<typeof JUDGE_REQUIREMENT_QUALITY_KEYS[number], number>;
    const requirement = {
      externalTruthAuthority: 0.5, sourceDependence: 0.5, noveltyDemand: 0.1, inferentialDepth: 0.3,
      semanticPreservation: 0.2, surfaceTransformation: 0.1, executableArtifactDemand: 0.8,
      actionCommitment: 0.1, dialogueDependence: 0.1, uncertaintyTolerance: 0.5,
      formatConstraintStrength: 0.2, audienceAdaptation: 0.3, brevityDetailBalance: 0.5,
      temporalReasoningDemand: 0.1, causalReasoningDemand: 0.3, counterfactualDemand: 0.1,
      requiredFeatures: [], prohibitedFeatures: [], activatedFrameIds: [], activatedPatternIds: [],
      activatedPhraseUnitIds: [], activatedDialogueMoveIds: [], activatedConstructIds: [], trace: {}
    } as unknown as TurnRequirementField;
    const observations = [
      ...Array.from({ length: 30 }, (_, i) => judgeRequirementObservation({
        requirement, qualityPositive: quality, outcome: i % 2 === 0,
        taskClass: CALIBRATION_TASK_CLASS_IDS.codeAnswer, sourceRecordId: `code.${i}`, createdAt: 1000 + i
      })),
      ...Array.from({ length: 5 }, (_, i) => judgeRequirementObservation({
        requirement, qualityPositive: quality, outcome: true,
        taskClass: CALIBRATION_TASK_CLASS_IDS.creativeGeneration, sourceRecordId: `creative.${i}`, createdAt: 2000 + i
      }))
    ];
    const models = buildJudgeRequirementModels({ observations });
    expect(models[CALIBRATION_TASK_CLASS_IDS.codeAnswer]?.sampleCount).toBe(30);
    expect(models[CALIBRATION_TASK_CLASS_IDS.creativeGeneration]).toBeUndefined();
    expect(models[CALIBRATION_TASK_CLASS_IDS.generalCognition]?.sampleCount).toBe(35);
    const modelSet = { judgeRequirementModels: models } as unknown as CalibrationModelSet;
    expect(judgeRequirementModelFor({ modelSet, taskClass: CALIBRATION_TASK_CLASS_IDS.creativeGeneration })?.taskClass)
      .toBe(CALIBRATION_TASK_CLASS_IDS.generalCognition);
    expect(judgeRequirementModelFor({ modelSet, taskClass: CALIBRATION_TASK_CLASS_IDS.codeAnswer })?.taskClass)
      .toBe(CALIBRATION_TASK_CLASS_IDS.codeAnswer);
  });
});
