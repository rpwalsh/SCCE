// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { EpistemicForce, EvidenceId, EvidenceSpan, FieldState, Hyperedge, JsonValue, LanguageProfile, RequestedAuthority, SemanticEntailmentResult, TurnLearningNeed } from "./types.js";
import type { InventionConstruct } from "./prediction.js";
import type { LanguageMemoryRuntime, LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import { attemptConstructRealization } from "./answer-realization.js";
import type { SemanticRealizationContract } from "./semantic-answer-construct.js";
import {
  COGNITIVE_OPERATOR_IDS,
  type ActivatedOperator,
  type CognitiveOperatorId,
  type TurnRequirementField
} from "./turn-requirements.js";
import type { ClaimBasis, CognitiveProposal } from "./cognitive-planner.js";
import type { CcrResult } from "./ccr.js";
import {
  PATCH_TRANSACTION_PLAN_SCHEMA,
  verifyPatchTransactionPlan,
  type PatchTransactionPlan
} from "./patch-transaction.js";
import { canonicalStringify, clamp01, featureSet, mean, toJsonValue, weightedJaccard } from "./primitives.js";
import { promotedSessionEvidence } from "./local-evidence-runtime.js";
import { estimatorScore, fallbackScore, featureScore, provisionalHeuristicScore, type ScoreTrace } from "./scoring/score-trace.js";
import { proseGistSurface } from "./evidence-gist.js";
import { type CalibrationModel, calibratedScoreTrace } from "./scoring/calibration.js";
import {
  CALIBRATION_IDS,
  CALIBRATION_TASK_CLASS_IDS,
  calibrateRuntimeScore,
  creativePreferenceScore,
  type CalibrationModelSet,
  type CreativePreferenceFeatureVector
} from "./calibration-spine.js";
import { boltzmannDistribution, freeEnergyObjective, leastActionPath } from "./equation-operators.js";
import { candidateCompatibleWithAuthority } from "./request-authority.js";
import type { CandidateField, CandidateQuality, CandidateSurface } from "./candidate-contract.js";
import {
  functionalCandidateGateFailures,
  type FunctionalSelectionGate
} from "./functional-cognition.js";
import { typedRelationTraces } from "./typed-relation-trace.js";
import {
  rankCreativeContinuations,
  type CreativeContinuationCandidate,
  type CreativeContinuationScore,
  type CreativeContinuationPolicy,
  type CreativeContinuationState
} from "./creative-continuation-learning.js";
export type { CandidateField, CandidateQuality, CandidateSurface } from "./candidate-contract.js";

export interface CandidateGenerationInput {
  requestText: string;
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
  field: FieldState;
  ccr: CcrResult;
  proofAnswer: string;
  learningNeeds: TurnLearningNeed[];
  locale?: string;
  calibrationModel?: CalibrationModel;
  calibrationModels?: CalibrationModelSet;
  calibrationTaskClass?: string;
  requestedAuthority?: RequestedAuthority;
  inventionCandidates?: readonly InventionConstruct[];
  /** Optional typed continuation identities selected by the runtime for live owner-preference scoring. */
  creativeContinuationState?: CreativeContinuationState;
  /** Runtime-scoped identity used to join regenerated continuation candidates to this turn. */
  candidateRunId?: string;
  creativeContinuationPolicy?: CreativeContinuationPolicy;
  creativeContinuationCandidates?: ReadonlyMap<string, CreativeContinuationCandidate>;
  requirementField?: TurnRequirementField;
  operatorActivations?: readonly ActivatedOperator[];
  cognitiveProposals?: readonly CognitiveProposal[];
  dialogueState?: JsonValue;
  workspacePlans?: readonly JsonValue[];
  actionPlans?: readonly JsonValue[];
  functionalGate?: FunctionalSelectionGate;
  /** What this turn's answer is required to preserve, compiled from the request and a proven graph fact.
   *  When present, proofAnswer() attempts real generation before falling back to source-exact text. */
  realizationContract?: SemanticRealizationContract;
  attestedAnswerSurface?: string;
  /** Current-turn owner assertions that the runtime explicitly admitted as promoted session evidence. */
  ownerSessionEvidenceIds?: ReadonlySet<string>;
  languageMemoryForRealization?: { languageMemory: LanguageMemoryRuntime; state: LanguageMemoryRuntimeState; languageProfile?: LanguageProfile };
  /** Promoted typed relations remain available beside the flattened activation field. */
  typedRelations?: readonly Hyperedge[];
  /** Proof evidence ids per typed dialogue referent; two or more emit one proof-answer per referent. */
  referentProofEvidenceIds?: readonly (readonly string[])[];
}

export function createCandidateEngine() {
  return {
    generate(input: CandidateGenerationInput): CandidateField {
      const proposalCandidates = (input.cognitiveProposals ?? [])
        .map((proposal, index) => proposalCandidate(input, proposal, index))
        .filter((candidate): candidate is CandidateSurface => Boolean(candidate));
      const hasCompatibleCognitiveProposal = input.requestedAuthority
        ? proposalCandidates.some(candidate => candidateCompatibleWithAuthority(candidate, input.requestedAuthority!))
        : proposalCandidates.length > 0;
      const candidatesBeforeFunctionalGate = [
        ...(input.requestedAuthority === "factual" && input.evidence.length > 0
          || operatorSupported(input, [COGNITIVE_OPERATOR_IDS.semanticProof, COGNITIVE_OPERATOR_IDS.evidenceActivation, COGNITIVE_OPERATOR_IDS.clarification])
          ? [proofAnswer(input), ...referentProofAnswers(input)]
          : []),
        ...(operatorSupported(input, [COGNITIVE_OPERATOR_IDS.sourceSynthesis, COGNITIVE_OPERATOR_IDS.evidenceActivation, COGNITIVE_OPERATOR_IDS.semanticProof])
          ? [ccrCandidate(input)]
          : []),
        ...proposalCandidates,
        ...(operatorSupported(input, [COGNITIVE_OPERATOR_IDS.workspaceRepair, COGNITIVE_OPERATOR_IDS.programPlanning])
          ? (input.workspacePlans ?? []).map((plan, index) => workspacePlanCandidate(input, plan, index))
          : []),
        ...(operatorSupported(input, [COGNITIVE_OPERATOR_IDS.actionPlanning])
          ? (input.actionPlans ?? []).map((plan, index) => actionPlanCandidate(input, plan, index))
          : []),
        ...(operatorSupported(input, [COGNITIVE_OPERATOR_IDS.dialogueContinuation, COGNITIVE_OPERATOR_IDS.clarification])
          ? [dialogueStateCandidate(input)]
          : []),
        ...(!hasCompatibleCognitiveProposal && operatorSupported(input, [
          COGNITIVE_OPERATOR_IDS.graphPropagation,
          COGNITIVE_OPERATOR_IDS.relationComposition,
          COGNITIVE_OPERATOR_IDS.temporalAnalysis,
          COGNITIVE_OPERATOR_IDS.causalAnalysis,
          COGNITIVE_OPERATOR_IDS.counterfactualConstruction,
          COGNITIVE_OPERATOR_IDS.analogy
        ]) ? [graphInferenceCandidate(input)] : []),
        ...((!hasCompatibleCognitiveProposal || input.requestedAuthority === "creative")
          && (input.requestedAuthority === "creative" || operatorSupported(input, [COGNITIVE_OPERATOR_IDS.invention]))
          && (input.requirementField === undefined
            || input.requestedAuthority === "creative"
            || operatorExplicitlyActive(input, [COGNITIVE_OPERATOR_IDS.invention]))
          ? (input.inventionCandidates ?? []).map((construct, index) => creativeCandidate(input, construct, index))
          : []),
      ].filter((candidate): candidate is CandidateSurface => Boolean(candidate));
      const functionallyRejected = candidatesBeforeFunctionalGate
        .map(candidate => ({
          candidate,
          failures: functionalCandidateGateFailures(candidate.kind, input.functionalGate)
        }))
        .filter(row => row.failures.length > 0);
      const supportedCandidates = candidatesBeforeFunctionalGate.filter(candidate =>
        functionalCandidateGateFailures(candidate.kind, input.functionalGate).length === 0
      );
      const recoveryCandidates = supportedCandidates.length === 0
        ? [proofAnswer(input)]
        : [];
      const candidates = supportedCandidates.length > 0 ? supportedCandidates : recoveryCandidates;
      const candidateOperators = candidateOperatorRows(
        candidates,
        input.requestedAuthority,
        input.calibrationModels,
        input.requirementField,
        input.creativeContinuationState,
        input.creativeContinuationPolicy,
        input.creativeContinuationCandidates
      );
      const candidateOperatorById = new Map(candidateOperators.map(row => [row.candidateId, row] as const));
      // The continuation policy is part of canonical creative authority, not
      // merely a probability hint. `candidateOperators` already computes the
      // policy-adjusted score from the exact offered structural identity, but
      // the judge reads `candidate.scores.creativeSelectionScore`. Keep those
      // two paths aligned before the field is handed to the judge; otherwise
      // durable owner feedback can move surface mass while the winner still
      // comes from the cold-start score.
      const policyScoredCandidates = candidates.map(candidate => {
        const operator = candidateOperatorById.get(candidate.id);
        const selectionScore = operator?.selectionScore;
        if (input.requestedAuthority !== "creative"
          || candidate.kind !== "creative-candidate"
          || typeof selectionScore !== "number"
          || !Number.isFinite(selectionScore)) return candidate;
        const baseSelectionScore = typeof candidate.scores.creativeSelectionScore === "number"
          && Number.isFinite(candidate.scores.creativeSelectionScore)
          ? candidate.scores.creativeSelectionScore
          : candidate.kind === "creative-candidate"
            ? creativeAuthorityScore(candidate, input.calibrationModels).score
            : undefined;
        const ownerAdjustment = operator?.selectionSource === "owner_observed_preference"
          ? operator.selectionAdjustment
            ?? (typeof baseSelectionScore === "number" && Number.isFinite(baseSelectionScore)
              ? selectionScore - baseSelectionScore
              : 0)
          : 0;
        return {
          ...candidate,
          scores: {
            ...candidate.scores,
            creativeSelectionScore: selectionScore
          },
          selectionAdjustment: (candidate.selectionAdjustment ?? 0) + ownerAdjustment,
          audit: toJsonValue({
            ...jsonRecord(candidate.audit),
            selectionScore,
            selectionSource: operator?.selectionSource ?? null,
            selectionAdjustment: operator?.selectionAdjustment ?? null,
            ownerAdjustment,
            continuationPolicyApplied: true
          })
        };
      });
      const rawTotal = policyScoredCandidates.reduce((sum, candidate) => sum + candidateMass(candidate), 0);
      const scoreTrace = policyScoredCandidates.flatMap(candidate => candidate.scoreTrace ?? []);
      const unnormalizedRawMass = policyScoredCandidates.map(candidate => {
        const base = rawTotal > 0 ? candidateMass(candidate) / rawTotal : 1 / Math.max(1, candidates.length);
        const operator = candidateOperatorById.get(candidate.id);
        if (input.requestedAuthority === "creative") {
          return {
            candidateId: candidate.id,
            mass: operator?.boltzmannProbability ?? base,
            reason: `${massReason(candidate)} creativeSelection=${(operator?.selectionScore ?? 0).toFixed(3)} temperature=0.280`
          };
        }
        return {
          candidateId: candidate.id,
          mass: clamp01(base * 0.68 + (operator?.boltzmannProbability ?? base) * 0.32),
          reason: `${massReason(candidate)} freeEnergy=${(operator?.freeEnergy ?? 0).toFixed(3)} leastAction=${(operator?.leastActionCost ?? 0).toFixed(3)}`
        };
      });
      const rawMassTotal = unnormalizedRawMass.reduce((sum, item) => sum + item.mass, 0);
      const rawMass = unnormalizedRawMass.map(item => ({ ...item, mass: rawMassTotal > 0 ? item.mass / rawMassTotal : item.mass }));
      const taskClass = input.calibrationTaskClass ?? (input.requestedAuthority === "creative"
        ? CALIBRATION_TASK_CLASS_IDS.creativeGeneration
        : input.requirementField ? CALIBRATION_TASK_CLASS_IDS.generalCognition : CALIBRATION_TASK_CLASS_IDS.sourceBoundQa);
      const calibratedMass = rawMass.map(item => {
        const calibrated = calibrateRuntimeScore({
          raw: item.mass,
          calibrationId: CALIBRATION_IDS.candidateMass,
          taskClass,
          modelSet: input.calibrationModels,
          fallbackModel: taskClass === CALIBRATION_TASK_CLASS_IDS.creativeGeneration ? undefined : input.calibrationModel,
          meaning: `calibrated candidate mass (${item.candidateId})`,
          provenance: ["candidate.ts:generate"],
          inputs: ["surfaceMass", "forceWeight", "support", "faithfulness", item.candidateId]
        });
        return { ...item, calibrated };
      });
      const calibratedTotal = calibratedMass.reduce((sum, item) => sum + item.calibrated.value, 0);
      const surfaceMass = calibratedMass.map(item => ({
        candidateId: item.candidateId,
        mass: calibratedTotal > 0 ? item.calibrated.value / calibratedTotal : item.mass,
        rawMass: item.mass,
        calibrated: item.calibrated.calibrated,
        calibrationId: item.calibrated.modelId,
        reason: item.reason
      })).sort((a, b) => b.mass - a.mass);
      const calibratedTraces: ScoreTrace[] = input.calibrationModel && taskClass !== CALIBRATION_TASK_CLASS_IDS.creativeGeneration
        ? surfaceMass.map(item => calibratedScoreTrace({
            raw: item.rawMass,
            model: input.calibrationModel!,
            meaning: `calibrated candidate mass (${item.candidateId})`,
            provenance: ["candidate.ts:generate"],
            inputs: ["surfaceMass", "forceWeight", "support", "faithfulness"]
          }))
        : calibratedMass.map(item => item.calibrated.scoreTrace).filter((trace): trace is ScoreTrace => Boolean(trace));
      const allTraces = [...scoreTrace, ...calibratedTraces];
      return {
        candidates: policyScoredCandidates,
        surfaceMass,
        scoreTrace: allTraces,
        audit: toJsonValue({
          candidates: candidates.map(compactCandidate),
          surfaceMass,
          rawMass,
          candidateOperators,
          operatorRoutingRecovery: supportedCandidates.length === 0,
          functionalGate: input.functionalGate ?? null,
          functionalGateRejected: functionallyRejected.map(row => ({
            candidateId: row.candidate.id,
            kind: row.candidate.kind,
            failures: row.failures
          })),
          scoreTrace: allTraces
        })
      };
    }
  };
}

function operatorSupported(input: CandidateGenerationInput, compatible: readonly CognitiveOperatorId[]): boolean {
  const routingEnabled = input.requirementField !== undefined || input.operatorActivations !== undefined;
  if (!routingEnabled) return true;
  const activeOperators = (input.operatorActivations ?? []).filter(operator => operator.active && operator.activation > 0);
  // A bootstrap brain can yield no active operator at all. Preserve the
  // pre-requirement safety lane only when the planner also produced no
  // proposal; once any operator or proposal exists, routing is strict.
  if (activeOperators.length === 0) return (input.cognitiveProposals?.length ?? 0) === 0;
  const compatibleIds = new Set<CognitiveOperatorId>(compatible);
  return activeOperators.some(operator => compatibleIds.has(operator.operatorId));
}

function operatorExplicitlyActive(input: CandidateGenerationInput, compatible: readonly CognitiveOperatorId[]): boolean {
  const compatibleIds = new Set<CognitiveOperatorId>(compatible);
  return (input.operatorActivations ?? []).some(operator =>
    operator.active && operator.activation > 0 && compatibleIds.has(operator.operatorId)
  );
}

function workspacePlanCandidate(
  input: CandidateGenerationInput,
  value: JsonValue,
  candidateIndex: number
): CandidateSurface | undefined {
  const plan = verifiedWorkspacePlan(value);
  if (!plan) return workspaceArtifactCandidate(input, value, candidateIndex);
  const paths = plan.operations.map(operation => operation.path);
  const quality = planCandidateQuality(input, {
    requirementCoverage: operatorActivation(input, [COGNITIVE_OPERATOR_IDS.workspaceRepair, COGNITIVE_OPERATOR_IDS.programPlanning]),
    executableCompleteness: 0.82,
    usefulness: 0.86,
    structure: 0.92,
    uncertaintyCalibration: 1
  });
  return {
    id: `workspace-plan:${plan.planHash}:${candidateIndex}`,
    kind: "workspace-proposal",
    answer: workspacePatchPlanSurface(plan),
    force: "conjectured",
    evidenceIds: [],
    scores: scoresFromQuality(input, quality),
    quality,
    proposalId: `workspace-plan:${plan.planHash}`,
    constructIds: [],
    claimBases: ["conjectured"],
    satisfiedRequirementIds: [],
    missedRequirementIds: [],
    boundaries: ["workspace-plan-not-authorized", "workspace-plan-not-executed"],
    audit: toJsonValue({
      source: "workspace.patch_transaction_plan",
      schemaVersion: plan.schemaVersion,
      planHash: plan.planHash,
      operations: plan.operations.map(operation => ({ kind: operation.kind, path: operation.path })),
      authorizationGranted: false,
      executionState: "not_executed",
      semanticFrame: {
        frameId: "semantic.workspace.patch_plan.v1",
        planId: plan.planHash,
        roleBindings: {
          operationIds: plan.operations.map((operation, index) => `${operation.kind}:${index}`),
          targetIds: paths
        },
        stateIds: ["state.authorization.absent.v1", "state.execution.pending.v1"]
      }
    })
  };
}

/**
 * A workspace proposal is already a complete, hash-verified transaction plan.
 * Keep its user-facing representation structural: the manifest carries the
 * proof identity and operation hashes, while each materialized file body is
 * copied byte-for-byte from the selected plan. No language-specific narration
 * is introduced here and the plan remains unauthorized and unexecuted.
 */
function workspacePatchPlanSurface(plan: PatchTransactionPlan): string {
  const manifest = {
    schemaVersion: plan.schemaVersion,
    planHash: plan.planHash,
    operations: plan.operations.map(operation => ({
      kind: operation.kind,
      path: operation.path,
      beforeContentHash: operation.beforeContentHash,
      afterContentHash: operation.afterContentHash
    }))
  };
  const materializedFiles = plan.operations.flatMap(operation => {
    if (operation.kind === "delete") return [];
    const content = operation.content.endsWith("\n") ? operation.content : `${operation.content}\n`;
    return [`\`${operation.path}\`\n\n\`\`\`\n${content}\`\`\``];
  });
  return [
    `\`\`\`json\n${JSON.stringify(manifest, null, 2)}\n\`\`\``,
    ...materializedFiles
  ].join("\n\n");
}

function workspaceArtifactCandidate(
  input: CandidateGenerationInput,
  value: JsonValue,
  candidateIndex: number
): CandidateSurface | undefined {
  const artifact = jsonRecord(value);
  if (artifact.schema !== "scce.workspace.proposed_artifact.v1") return undefined;
  const path = safeRelativePlanPath(artifact.path);
  const contentHash = cleanPlanToken(artifact.contentHash);
  const mediaType = cleanPlanToken(artifact.mediaType);
  const role = cleanPlanToken(artifact.role);
  if (!path || !contentHash || !mediaType || !role) return undefined;
  const quality = planCandidateQuality(input, {
    requirementCoverage: operatorActivation(input, [COGNITIVE_OPERATOR_IDS.workspaceRepair, COGNITIVE_OPERATOR_IDS.programPlanning]),
    executableCompleteness: 0.46,
    usefulness: 0.72,
    structure: 0.78,
    uncertaintyCalibration: 1
  });
  const proposalId = `workspace-artifact:${hash32(canonicalStringify({ path, contentHash, mediaType, role })).toString(16)}`;
  return {
    id: `${proposalId}:${candidateIndex}`,
    kind: "workspace-proposal",
    answer: "",
    force: "conjectured",
    evidenceIds: [],
    scores: scoresFromQuality(input, quality),
    quality,
    proposalId,
    constructIds: [],
    claimBases: ["conjectured"],
    satisfiedRequirementIds: [],
    missedRequirementIds: [],
    boundaries: ["workspace-artifact-not-byte-validated", "workspace-plan-not-authorized", "workspace-plan-not-executed"],
    audit: toJsonValue({
      source: "workspace.proposed_artifact",
      schema: artifact.schema,
      path,
      contentHash,
      mediaType,
      role,
      exactContentValidated: false,
      authorizationGranted: false,
      executionState: "not_executed",
      semanticFrame: {
        frameId: "semantic.workspace.artifact_proposal.v1",
        artifactId: proposalId,
        roleBindings: { targetId: path, contentId: contentHash, mediaTypeId: mediaType, roleId: role },
        stateIds: [
          "state.content_validation.absent.v1",
          "state.authorization.absent.v1",
          "state.execution.pending.v1"
        ]
      }
    })
  };
}

function verifiedWorkspacePlan(value: JsonValue): PatchTransactionPlan | undefined {
  const row = jsonRecord(value);
  if (row.schemaVersion !== PATCH_TRANSACTION_PLAN_SCHEMA) return undefined;
  try {
    const plan = value as unknown as PatchTransactionPlan;
    verifyPatchTransactionPlan(plan);
    return plan;
  } catch {
    return undefined;
  }
}

function actionPlanCandidate(
  input: CandidateGenerationInput,
  value: JsonValue,
  candidateIndex: number
): CandidateSurface | undefined {
  const plan = jsonRecord(value);
  const id = cleanPlanToken(plan.id);
  const capabilityId = cleanPlanToken(plan.capabilityId);
  const phase = cleanPlanToken(plan.phase);
  if (!id || !capabilityId || plan.status !== "planned" || !["read", "prepare", "commit"].includes(phase ?? "")) return undefined;
  const permission = jsonRecord(plan.permission);
  const suppliedPreview = cleanIncomingSurface(plan.previewSurface);
  const answer = suppliedPreview || actionPlanSurface({
    requestText: input.requestText,
    planId: id,
    capabilityId,
    phase: phase as "read" | "prepare" | "commit",
    input: jsonRecord(plan.input),
    permission
  });
  const quality = planCandidateQuality(input, {
    requirementCoverage: operatorActivation(input, [COGNITIVE_OPERATOR_IDS.actionPlanning]),
    executableCompleteness: 0.68,
    usefulness: 0.78,
    structure: 0.84,
    uncertaintyCalibration: 1
  });
  return {
    id: `action-plan:${id}:${candidateIndex}`,
    kind: "action-preview",
    answer,
    force: "conjectured",
    evidenceIds: [],
    scores: scoresFromQuality(input, quality),
    quality,
    proposalId: `action-plan:${id}`,
    constructIds: [],
    claimBases: ["conjectured"],
    satisfiedRequirementIds: [],
    missedRequirementIds: [],
    boundaries: ["action-plan-not-executed", ...(permission.allowed === false ? ["action-not-authorized"] : [])],
    audit: toJsonValue({
      source: "capability.plan",
      planId: id,
      capabilityId,
      phase,
      status: "planned",
      permission: toJsonValue(permission),
      actionReceiptId: null,
      executionState: "not_executed",
      semanticFrame: {
        frameId: "semantic.action.preview.v1",
        actionId: id,
        roleBindings: { capabilityId, phaseId: phase },
        stateIds: [
          ...(permission.allowed === false ? ["state.authorization.absent.v1"] : []),
          "state.execution.pending.v1"
        ],
        surfaceOriginId: suppliedPreview
          ? "surface.action.preview.input.v1"
          : "surface.action.preview.structural.v1"
      }
    })
  };
}

/**
 * Capability plans do not always carry a learned prose preview. Preserve the
 * selected meaning as a structural, non-executing artifact built only from
 * the request and the governed plan. This keeps realization language-neutral
 * and prevents an admitted action candidate from becoming an empty utterance.
 */
function actionPlanSurface(input: {
  requestText: string;
  planId: string;
  capabilityId: string;
  phase: "read" | "prepare" | "commit";
  input: Record<string, JsonValue | undefined>;
  permission: Record<string, JsonValue | undefined>;
}): string {
  const allowedOperations = stringArray(input.input.allowedOperations);
  const objectiveSurface = input.requestText.normalize("NFKC").trim().slice(0, 4096);
  const mode = cleanPlanToken(input.permission.mode) ?? null;
  const allowed = typeof input.permission.allowed === "boolean" ? input.permission.allowed : null;
  const dryRun = typeof input.permission.dryRun === "boolean" ? input.permission.dryRun : null;
  const plan = {
    artifactKind: "action-preview",
    planId: input.planId,
    capabilityId: input.capabilityId,
    phase: input.phase,
    status: "planned",
    objectiveSurface,
    allowedOperations,
    permission: { allowed, dryRun, mode },
    executionState: "not_executed"
  };
  return `\`\`\`json\n${JSON.stringify(plan, null, 2)}\n\`\`\``;
}

function dialogueStateCandidate(input: CandidateGenerationInput): CandidateSurface | undefined {
  const state = jsonRecord(input.dialogueState);
  const turnId = cleanPlanToken(state.turnId);
  const unresolvedSlots = stringArray(state.unresolvedSlots);
  if (!turnId || unresolvedSlots.length === 0) return undefined;
  const quality = planCandidateQuality(input, {
    requirementCoverage: operatorActivation(input, [COGNITIVE_OPERATOR_IDS.dialogueContinuation, COGNITIVE_OPERATOR_IDS.clarification]),
    executableCompleteness: 0.15,
    dialogueContinuity: 1,
    usefulness: 0.72,
    structure: 0.8,
    uncertaintyCalibration: 1
  });
  return {
    id: `dialogue-plan:${turnId}`,
    kind: "dialogue-continuation",
    answer: "",
    force: "unknown",
    evidenceIds: [],
    scores: scoresFromQuality(input, quality),
    quality,
    proposalId: `dialogue-plan:${turnId}`,
    constructIds: [],
    claimBases: ["learned_prior"],
    satisfiedRequirementIds: [],
    missedRequirementIds: unresolvedSlots,
    boundaries: ["dialogue-state-unresolved"],
    // This tier speaks a continuation because the turn could not answer, so it is scored as the fallback it is.
    scoreTrace: [
      fallbackScore({
        value: quality.dialogueContinuity,
        range: [0, 1],
        meaning: "dialogue continuation offered in place of an answer",
        inputs: [turnId, ...unresolvedSlots],
        provenance: ["candidate.ts:dialogueStateCandidate"],
        failureModes: ["continues the dialogue instead of answering when a real answer existed"],
        idSeed: `dialogue-plan:${turnId}:${unresolvedSlots.join("|")}`
      })
    ],
    audit: toJsonValue({
      source: "dialogue.state",
      turnId,
      activeTask: typeof state.activeTask === "string" ? state.activeTask : null,
      unresolvedSlotIds: unresolvedSlots,
      continuityLinkIds: stringArray(state.continuityLinks),
      semanticFrame: {
        frameId: "semantic.dialogue.continuation.v1",
        turnId,
        roleBindings: {
          activeTaskId: typeof state.activeTask === "string" ? state.activeTask : null,
          unresolvedSlotIds: unresolvedSlots,
          continuityLinkIds: stringArray(state.continuityLinks)
        },
        stateIds: ["state.dialogue.slot_resolution.pending.v1"]
      }
    })
  };
}

function planCandidateQuality(
  input: CandidateGenerationInput,
  patch: Partial<CandidateQuality>
): CandidateQuality {
  return finiteCandidateQuality({
    requirementCoverage: 0.6,
    truthSupport: 1,
    sourceFidelity: 1,
    novelty: 0.3,
    semanticPreservation: 1,
    transformationQuality: 0.5,
    inferentialContinuity: 0.7,
    explanatoryPower: 0.55,
    executableCompleteness: 0.5,
    dialogueContinuity: dialogueContinuityFromState(input.dialogueState),
    languageQuality: 0.82,
    usefulness: 0.7,
    coherence: 0.9,
    uncertaintyCalibration: 1,
    formatFit: 0.8,
    styleFit: 0.7,
    directness: 0.9,
    structure: 0.8,
    repetition: 0,
    contradiction: 0,
    unsupportedFactRate: 0,
    fakeFactualAuthority: 0,
    staleSourceRisk: 0,
    testWeakening: 0,
    telemetryLeak: 0,
    ...patch
  });
}

function scoresFromQuality(input: CandidateGenerationInput, quality: CandidateQuality): CandidateSurface["scores"] {
  return {
    support: quality.truthSupport,
    contradiction: quality.contradiction,
    faithfulness: quality.sourceFidelity,
    alphaPressure: clamp01(input.field.alphaTrace.surfaces.pressure),
    actionability: quality.usefulness,
    evidenceCoverage: quality.sourceFidelity,
    novelty: quality.novelty,
    realizability: quality.languageQuality,
    constraintCoverage: quality.requirementCoverage,
    graphCoherence: quality.coherence,
    languageRealizability: quality.languageQuality,
    usefulness: quality.usefulness,
    risk: clamp01(Math.max(quality.contradiction, quality.unsupportedFactRate)),
    repetition: quality.repetition,
    unsupportedFactualAssertion: quality.unsupportedFactRate
  };
}

function operatorActivation(input: CandidateGenerationInput, ids: readonly CognitiveOperatorId[]): number {
  if (input.requirementField === undefined && input.operatorActivations === undefined) return 1;
  const accepted = new Set<CognitiveOperatorId>(ids);
  return clamp01(Math.max(0, ...(input.operatorActivations ?? [])
    .filter(operator => operator.active && accepted.has(operator.operatorId))
    .map(operator => operator.activation)));
}

function dialogueContinuityFromState(value: JsonValue | undefined): number {
  const state = jsonRecord(value);
  if (!Object.keys(state).length) return 0.5;
  const links = stringArray(state.continuityLinks).length;
  const unresolved = stringArray(state.unresolvedSlots).length;
  const taskSupport = typeof state.activeTask === "string" && state.activeTask.trim() ? 0.2 : 0;
  return clamp01(0.45 + taskSupport + Math.min(0.3, links * 0.1) - Math.min(0.3, unresolved * 0.08));
}

function cleanPlanToken(value: JsonValue | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/\s+/gu, " ").trim();
  return clean && clean.length <= 240 ? clean : undefined;
}

function safeRelativePlanPath(value: JsonValue | undefined): string | undefined {
  const clean = cleanPlanToken(value)?.replace(/\\/gu, "/");
  if (!clean || clean.startsWith("/") || /^[A-Za-z]:\//u.test(clean)) return undefined;
  const segments = clean.split("/");
  if (segments.some(segment => !segment || segment === "." || segment === "..")) return undefined;
  return clean;
}

function stringArray(value: JsonValue | undefined): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(cleanPlanToken).filter((item): item is string => Boolean(item)).slice(0, 64);
}

function proofAnswer(input: {
  requestText: string;
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
  field: FieldState;
  proofAnswer: string;
  locale?: string;
  requestedAuthority?: RequestedAuthority;
  realizationContract?: SemanticRealizationContract;
  /** The full source-exact sentence this turn already extracted, BEFORE any bare-value override (e.g. a
   *  temporal extractor narrowing it to just a date) -- the real, attested text a generation attempt should
   *  seed from. `proofAnswer` itself can be that narrower bare value, which carries no continuation history. */
  attestedAnswerSurface?: string;
  ownerSessionEvidenceIds?: ReadonlySet<string>;
  languageMemoryForRealization?: { languageMemory: LanguageMemoryRuntime; state: LanguageMemoryRuntimeState; languageProfile?: LanguageProfile };
}): CandidateSurface {
  // The contract, when present, is tried BEFORE the source-exact text this candidate would otherwise carry
  // verbatim: real generation from the corpus's own trained language model, verified against what the
  // request actually asked (see semantic-answer-construct.ts). Never a silent substitute -- a candidate that
  // fails the contract falls straight through to today's exact behavior, marked so the drop is measurable
  // rather than indistinguishable from a normal answer.
  const realizationAttempt = input.realizationContract && input.languageMemoryForRealization
    ? attemptConstructRealization(input.realizationContract, { ...input.languageMemoryForRealization, attestedSeedText: input.attestedAnswerSurface ?? input.proofAnswer })
    : undefined;
  const realized = realizationAttempt?.accepted ? realizationAttempt.surface : undefined;
  const answer = realized ? realized.text : normalizeCandidateAnswer(input.proofAnswer, input);
  const realizationOrigin: "learned_generation" | "source_exact" | "degraded_source_exact_fallback" = realized
    ? "learned_generation"
    : input.realizationContract
      ? "degraded_source_exact_fallback"
      : "source_exact";
  const proof = input.entailment.proof;
  const proofRoute = normalizedSemanticProofRoute(proof);
  // A plain session-owner assertion ("The release codename is Aster") can
  // win as this proof-answer candidate rather than the local-evidence-answer
  // one -- without this, its audit had no way to record that its bound
  // evidence is session-derived (kernel-training.test.ts's "typed
  // dialogue-act state" case), the same sessionBound concept
  // local-evidence-runtime.ts already tracks for its own answer plans.
  // entailment.evidenceIds alone can never surface a session turn here:
  // proof-boundary.ts's certifiesFactualProof gate requires external
  // exact-source semantics (a URI, version, byte/char range) that a
  // conversational session turn never has by nature -- it's the owner's
  // own words, not an externally versioned document. That gate correctly
  // keeps session turns out of the *certified-proof* evidence set, but it
  // must not also make them invisible to sessionBound, which only asks
  // "did this candidate's answer come from something the owner actually
  // said in this session" -- so a promoted session span counts as bound
  // whether or not the stricter certifying gate admitted it, matching how
  // local-evidence-runtime.ts already treats its own session evidence.
  const boundEvidence = input.evidence.filter(span =>
    input.entailment.evidenceIds.includes(span.id)
    || (promotedSessionEvidence(span) && input.ownerSessionEvidenceIds?.has(String(span.id)) === true));
  const surfacedOwnerEvidenceIds = boundEvidence
    .filter(span => promotedSessionEvidence(span)
      && input.ownerSessionEvidenceIds?.has(String(span.id)) === true
      && boundEvidenceSurface([span.id], input.evidence) === answer)
    .map(span => span.id);
  const availableEvidenceIds = new Set(input.evidence.map(span => String(span.id)));
  const candidateEvidenceIds = [...new Set([
    ...input.entailment.evidenceIds,
    ...surfacedOwnerEvidenceIds
  ])].filter(id => availableEvidenceIds.has(String(id)));
  return {
    id: candidateId("proof", input.entailment, answer),
    kind: "proof-answer",
    answer,
    force: evidenceBoundForce(input.entailment.force),
    evidenceIds: candidateEvidenceIds,
    scores: baseScores(input),
    boundaries: input.entailment.boundaries,
    audit: toJsonValue({
      source: "semantic-proof",
      proofId: proof.id,
      sessionBound: surfacedOwnerEvidenceIds.length > 0,
      realizationOrigin,
      ...(realizationAttempt ? { realizationAudit: realizationAttempt.diagnostic } : {}),
      semanticFrame: {
        frameId: "semantic.answer.proof.v1",
        claimId: proof.claimId,
        evidenceIds: candidateEvidenceIds,
        transformIds: proofRoute.transformIds,
        forceId: input.entailment.force,
        surfaceOriginId: answer ? "surface.semantic_proof.input.v1" : null
      }
    }),
    scoreTrace: [
      featureScore({
        value: input.entailment.support,
        range: [0, 1],
        meaning: "proof-backed candidate support",
        inputs: ["entailment.support"],
        provenance: ["candidate.ts:proofAnswer"]
      })
    ]
  };
}

function referentProofAnswers(input: CandidateGenerationInput): CandidateSurface[] {
  const proofEvidenceIds = new Set(input.entailment.evidenceIds.map(String));
  const partitions = uniqueReferentPartitions((input.referentProofEvidenceIds ?? [])
    .map(ids => [...new Set(ids.map(String))].filter(id => proofEvidenceIds.has(id)).sort())
    .filter(ids => ids.length > 0));
  if (partitions.length < 2) return [];
  return partitions.flatMap(ids => {
    const scoped = new Set(ids);
    const entailment = {
      ...input.entailment,
      evidenceIds: input.entailment.evidenceIds.filter(id => scoped.has(String(id))),
      mappings: input.entailment.mappings.filter(mapping => mapping.evidenceIds.some(id => scoped.has(String(id))))
    };
    const surface = boundEvidenceSurface(entailment.evidenceIds, input.evidence);
    if (!surface) return [];
    const candidate = proofAnswer({ ...input, entailment, proofAnswer: surface, attestedAnswerSurface: surface, ownerSessionEvidenceIds: undefined });
    return [{ ...candidate, id: `${candidate.id}:referent:${hash32(ids.join("\u001f")).toString(16)}` }];
  });
}

function uniqueReferentPartitions(partitions: readonly string[][]): string[][] {
  const byKey = new Map(partitions.map(ids => [ids.join("\u001f"), ids] as const));
  return [...byKey.entries()].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([, ids]) => ids);
}

function normalizeCandidateAnswer(answer: string, input: { requestText: string; entailment: SemanticEntailmentResult; evidence: EvidenceSpan[]; ownerSessionEvidenceIds?: ReadonlySet<string> }): string {
  const clean = cleanIncomingSurface(stripSurfaceRealizerArtifacts(answer));
  const request = input.requestText.replace(/\s+/g, " ").trim();
  const onlyEcho = clean && request && (clean === request || clean.toLocaleLowerCase() === request.toLocaleLowerCase());
  const proofRoute = normalizedSemanticProofRoute(input.entailment.proof);
  const proofHasRoute = input.entailment.evidenceIds.length > 0
    || proofRoute.transformIds.length > 0
    || proofRoute.edgeCount > 0;
  if (!proofHasRoute || !clean || onlyEcho || containsSurfaceRealizerTelemetry(answer) || containsProofDiagnosticSurface(clean)) {
    return boundEvidenceSurface(input.entailment.evidenceIds, input.evidence)
      || boundEvidenceSurface([...input.ownerSessionEvidenceIds ?? []] as EvidenceId[], input.evidence);
  }
  return clean;
}

function normalizedSemanticProofRoute(proof: SemanticEntailmentResult["proof"]): { transformIds: string[]; edgeCount: number } {
  const routedProof = proof as unknown as { transformIds?: unknown; proofGraph?: { edges?: unknown } };
  const transformIds = Array.isArray(routedProof.transformIds)
    ? routedProof.transformIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  return {
    transformIds,
    edgeCount: Array.isArray(routedProof.proofGraph?.edges) ? routedProof.proofGraph.edges.length : 0
  };
}

function stripSurfaceRealizerArtifacts(text: string): string {
  let out = text.replace(/\{[^{}]*scce\.surface\.realizer[^{}]*\}/giu, " ");
  const markers = ["surface.point=", "surface.limit=", "surface.grounding="];
  while (true) {
    const starts = markers.map(marker => out.indexOf(marker)).filter(index => index >= 0).sort((a, b) => a - b);
    const start = starts[0];
    if (start === undefined) break;
    const nextMarker = markers
      .map(marker => out.indexOf(marker, start + 1))
      .filter(index => index >= 0)
      .sort((a, b) => a - b)[0];
    const sentenceEnd = out.indexOf(". ", start);
    const end = nextMarker ?? (sentenceEnd >= 0 ? sentenceEnd + 2 : out.length);
    out = `${out.slice(0, start)} ${out.slice(end)}`;
  }
  return out;
}

function containsSurfaceRealizerTelemetry(answer: string): boolean {
  const lower = answer.toLocaleLowerCase();
  return lower.includes("scce.surface.realizer") ||
    lower.includes("surface.point=") ||
    lower.includes("surface.limit=") ||
    lower.includes("surface.grounding=") ||
    lower.includes("surface.ref=");
}

function containsProofDiagnosticSurface(answer: string): boolean {
  const lower = answer.toLocaleLowerCase();
  return lower.includes("hoeffding") ||
    lower.includes("faithfulness-lcb") ||
    lower.includes("proofid") ||
    lower.includes("proof_");
}

function looksStructuredTelemetry(answer: string): boolean {
  const trimmed = answer.trim();
  return (trimmed.startsWith("{") || trimmed.includes("{\"schema\"")) && (trimmed.includes("\"schema\"") || trimmed.includes("candidateKind") || trimmed.includes("proofId"));
}

function looksControlSurface(answer: string): boolean {
  const trimmed = answer.trim();
  return /^i18n[:.]/iu.test(trimmed)
    || /^\[?scce[:.]/iu.test(trimmed)
    || /^surface\.[\p{L}\p{N}_.-]+(?:=|$)/iu.test(trimmed);
}

function cleanIncomingSurface(value: JsonValue | undefined): string {
  if (typeof value !== "string") return "";
  const clean = value.replace(/\s+/gu, " ").trim();
  return clean
    && !looksStructuredTelemetry(clean)
    && !looksControlSurface(clean)
    && !containsProofDiagnosticSurface(clean)
    ? clean
    : "";
}

function boundEvidenceSurface(evidenceIds: readonly EvidenceId[], evidence: readonly EvidenceSpan[]): string {
  const boundIds = new Set(evidenceIds.map(String));
  for (const span of evidence) {
    if (!boundIds.has(String(span.id))) continue;
    const raw = typeof span.text === "string" && span.text ? span.text : typeof span.textPreview === "string" ? span.textPreview : "";
    const surface = cleanIncomingSurface(proseGistSurface(raw)) || cleanIncomingSurface(raw);
    if (surface) return surface;
  }
  return "";
}

function ccrCandidate(input: {
  requestText: string;
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
  field: FieldState;
  ccr: CcrResult;
  locale?: string;
  requestedAuthority?: RequestedAuthority;
}): CandidateSurface | undefined {
  if (!input.ccr.accepted) return undefined;
  return {
    id: candidateId("ccr", input.entailment, input.ccr.l3.answer),
    kind: "ccr-extractive",
    answer: input.ccr.l3.answer,
    force: evidenceBoundForce(input.entailment.force),
    evidenceIds: input.entailment.evidenceIds,
    scores: {
      ...baseScores(input),
      support: clamp01(input.entailment.support * 0.8 + mean(input.ccr.l2.survivors.map(item => item.score)) * 0.2),
      faithfulness: clamp01(input.entailment.faithfulnessLcb * 0.6 + mean(input.ccr.l3.sentences.map(item => item.lcb)) * 0.4)
      // realizability intentionally not overridden: baseScores(input) (spread above) already computes it for
      // real from entailment.contradiction/field risk/uncertainty, the same formula proofAnswer relies on.
      // The flat 0.95 this used to carry was an unearned magic number with no relationship to this specific
      // candidate's actual realizability.
    },
    boundaries: input.ccr.l3.abstentions,
    audit: input.ccr.audit,
    scoreTrace: [
      provisionalHeuristicScore({
        value: clamp01(input.entailment.support * 0.8 + mean(input.ccr.l2.survivors.map(item => item.score)) * 0.2),
        range: [0, 1],
        meaning: "ccr support blend",
        inputs: ["entailment.support", "ccr.l2.survivor.score"],
        provenance: ["candidate.ts:ccrCandidate"],
        failureModes: ["domain_shift", "sparse_ccr_survivors"]
      })
    ]
  };
}

function graphInferenceCandidate(input: {
  requestText: string;
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
  field: FieldState;
  locale?: string;
  requestedAuthority?: RequestedAuthority;
  typedRelations?: readonly Hyperedge[];
}): CandidateSurface | undefined {
  if (!input.entailment.evidenceIds.length && input.entailment.support < 0.34) return undefined;
  const top = input.field.causalMass.slice(0, 8);
  const typedRelations = typedRelationTraces(input.typedRelations ?? []);
  const entailmentEvidence = new Set(input.entailment.evidenceIds.map(String));
  const typedRelationSupport = typedRelations.length
    ? Math.max(...typedRelations.map(relation => {
      const overlap = relation.evidenceIds.filter(id => entailmentEvidence.has(id)).length;
      return relation.support * (overlap / Math.max(1, relation.evidenceIds.length));
    }))
    : 0;
  const support = typedRelations.length
    ? clamp01(mean(top.map(item => item.mass)) * 0.4 + input.entailment.support * 0.4 + typedRelationSupport * 0.2)
    : clamp01(mean(top.map(item => item.mass)) * 0.5 + input.entailment.support * 0.5);
  const answer = cleanGraphInferenceSurface(input);
  return {
    id: candidateId("graph", input.entailment, answer),
    kind: "graph-inference",
    answer,
    // Same honesty rule as evidenceBoundForce: this candidate is built from
    // real graph/causal-mass reasoning, never literary invention, so
    // entailment.force==="invented" here means near-zero support, not
    // fabricated content. "inferred" would overstate that confidence just
    // as much as "invented" would understate what this candidate actually
    // is -- "unknown" is the honest label, regardless of authority.
    force: input.entailment.force === "invented" ? "unknown" : "inferred",
    evidenceIds: input.entailment.evidenceIds,
    typedRelations,
    scores: {
      ...baseScores(input),
      support,
      // Real bug, confirmed live: this used to be a flat literal (novelty: 0.52) applied to every
      // graph-inference candidate regardless of whether its text differs from anything -- pure, unearned
      // score inflation with no relationship to genuine novelty, big enough on its own to flip the planner's
      // ranking against a proof-answer candidate with materially higher support (0.617 vs 0.500), identical
      // contradiction and faithfulness, for "When was Albert Einstein born?" -- a direct factual lookup where
      // novelty should carry no positive weight at all. baseScores(input).novelty (already spread above) is
      // the same real field.alphaTrace.surfaces.drift signal proof-answer and every other candidate kind
      // already uses; graph-inference now reports that honest value instead of a magic number bypassing it.
      // realizability: same fix, same reasoning -- baseScores(input)'s real formula, not a flat 0.72.
    },
    boundaries: [...input.entailment.boundaries, "graph-inference-not-direct-proof"],
    audit: toJsonValue({
      causalMass: top,
      semanticFrame: {
        frameId: "semantic.answer.graph_inference.v1",
        claimId: input.entailment.claim.id,
        evidenceIds: input.entailment.evidenceIds,
        causalNodeIds: top.map(item => item.nodeId),
        forceId: input.entailment.force,
        typedRelations,
        typedRelationSupport,
        surfaceOriginId: answer ? "surface.graph.claim_or_evidence.v1" : null
      }
    }),
    scoreTrace: [
      provisionalHeuristicScore({
        value: support,
        range: [0, 1],
        meaning: "graph inference support blend",
        inputs: ["causalMass.mean", "entailment.support", "typedRelations", "typedRelationSupport", "orderedPortDirection", "participantRoleIds", "participantValueKinds"],
        provenance: ["candidate.ts:graphInferenceCandidate"],
        failureModes: ["noisy_graph_density", "stale_causal_mass"]
      })
    ]
  };
}

function cleanGraphInferenceSurface(input: {
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
}): string {
  const routedProof = input.entailment.proof as unknown as { claim?: { text?: unknown } };
  const routedClaimText = typeof routedProof.claim?.text === "string" ? routedProof.claim.text : "";
  const claim = cleanIncomingSurface(input.entailment.claim?.text ?? routedClaimText);
  if (claim) return claim;
  return boundEvidenceSurface(input.entailment.evidenceIds, input.evidence);
}

function proposalCandidate(
  input: {
    entailment: SemanticEntailmentResult;
    evidence: EvidenceSpan[];
    field: FieldState;
    requirementField?: TurnRequirementField;
    operatorActivations?: readonly ActivatedOperator[];
    dialogueState?: JsonValue;
  },
  proposal: CognitiveProposal,
  candidateIndex: number
): CandidateSurface | undefined {
  const kind = candidateKindFromProposal(proposal);
  const force = epistemicForceFromProposal(proposal);
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span.id]));
  const declaredEvidenceIds = [
    ...proposal.evidenceIds,
    ...proposal.claims.flatMap(claim => claim.evidenceIds),
    ...proposal.relations.flatMap(relation => relation.evidenceIds),
    ...proposal.steps.flatMap(step => step.evidenceIds)
  ];
  let evidenceIds = [...new Set(declaredEvidenceIds.map(String))]
    .map(id => evidenceById.get(String(id)))
    .filter((id): id is EvidenceId => Boolean(id));
  const proposalAnswer = proposalSurface(proposal);
  let answer = proposalAnswer;
  let surfaceOriginId = proposalAnswer ? "surface.cognitive_proposal.input.v1" : undefined;
  if (!answer && reasonedProposalCanUseBoundEvidence(kind, proposal, input.entailment, input.evidence)) {
    const proofEvidenceIds = input.entailment.evidenceIds
      .map(id => evidenceById.get(String(id)))
      .filter((id): id is EvidenceId => Boolean(id));
    const boundFromProof = evidenceIds.length > 0 || proofEvidenceIds.length > 0;
    const recoveryEvidenceIds = evidenceIds.length
      ? evidenceIds
      : proofEvidenceIds.length
        ? proofEvidenceIds
        : input.evidence.map(span => span.id);
    const evidenceSurface = boundEvidenceSurface(recoveryEvidenceIds, input.evidence);
    if (evidenceSurface) {
      answer = evidenceSurface;
      evidenceIds = [...new Set([...evidenceIds, ...recoveryEvidenceIds].map(String))]
        .map(id => evidenceById.get(id))
        .filter((id): id is EvidenceId => Boolean(id));
      surfaceOriginId = boundFromProof
        ? "surface.cognitive_proposal.bound_proof_evidence.v1"
        : "surface.cognitive_proposal.bound_selected_evidence.v1";
    }
  }
  const quality = candidateQualityFromProposal(input, proposal, answer);
  const constructIds = [...new Set(proposal.constructIds)];
  const satisfiedRequirementIds = [...new Set(proposal.satisfiedRequirementIds)];
  const missedRequirementIds = [...new Set(proposal.missedRequirementIds)];
  return {
    id: `proposal:${proposal.id}:${candidateIndex}`,
    kind,
    answer,
    force,
    evidenceIds,
    scores: {
      support: quality.truthSupport,
      contradiction: quality.contradiction,
      faithfulness: quality.sourceFidelity,
      alphaPressure: clamp01(input.field.alphaTrace.surfaces.pressure),
      actionability: quality.usefulness,
      evidenceCoverage: quality.sourceFidelity,
      novelty: quality.novelty,
      realizability: quality.languageQuality,
      constraintCoverage: quality.requirementCoverage,
      graphCoherence: quality.coherence,
      languageRealizability: quality.languageQuality,
      usefulness: quality.usefulness,
      risk: clamp01(Math.max(quality.contradiction, quality.unsupportedFactRate, quality.fakeFactualAuthority)),
      repetition: quality.repetition,
      unsupportedFactualAssertion: quality.unsupportedFactRate
    },
    quality,
    proposalId: proposal.id,
    constructIds,
    claimBases: proposal.claims.map(claim => claim.basis),
    satisfiedRequirementIds: [...proposal.satisfiedRequirementIds],
    missedRequirementIds: [...proposal.missedRequirementIds],
    requestConstraintCounts: {
      satisfied: satisfiedRequirementIds.length,
      total: satisfiedRequirementIds.length + missedRequirementIds.length,
      constraintIds: [...new Set([...satisfiedRequirementIds, ...missedRequirementIds])].sort()
    },
    boundaries: [
      ...(quality.unsupportedFactRate > 0 ? ["unsupported-factual-claim"] : []),
      ...(quality.fakeFactualAuthority > 0 ? ["fake-factual-authority"] : []),
      ...(quality.contradiction > 0.5 ? ["material-contradiction"] : [])
    ],
    audit: toJsonValue({
      source: "cognitive-proposal",
      proposalId: proposal.id,
      operatorIds: proposal.operatorActivations.map(operator => operator.operatorId),
      claimBases: proposal.claims.map(claim => ({
        claimId: claim.id,
        basis: claim.basis,
        evidenceIds: claim.evidenceIds,
        actionReceiptId: claim.actionReceiptId ?? null,
        externallyFactual: claim.externallyFactual,
        trace: claim.trace
      })),
      semanticFrame: {
        frameId: "semantic.cognitive_proposal.v1",
        proposalId: proposal.id,
        candidateKindId: kind,
        claimIds: proposal.claims.map(claim => claim.id),
        relationIds: proposal.relations.map(relation => relation.id),
        stepIds: proposal.steps.map(step => step.id),
        artifactIds: proposal.artifacts.map(artifact => artifact.id),
        semanticFrameIds: proposal.semanticFrameIds,
        surfaceOriginId: surfaceOriginId ?? null,
        surfaceEvidenceIds: surfaceOriginId?.startsWith("surface.cognitive_proposal.bound_")
          ? evidenceIds.map(String)
          : []
      },
      constructIds,
      quality,
      proposalTrace: proposal.trace
    })
  };
}

function reasonedProposalCanUseBoundEvidence(
  kind: CandidateSurface["kind"],
  proposal: CognitiveProposal,
  entailment: SemanticEntailmentResult,
  evidence: readonly EvidenceSpan[]
): boolean {
  if (kind !== "reasoned-synthesis" && kind !== "causal-inference" && kind !== "temporal-inference") return false;
  if (evidence.length === 0 || entailment.support <= entailment.contradiction) return false;
  return proposal.claims.some(claim =>
    claim.basis === "reasoned_inference"
    || claim.basis === "causal_inference"
    || claim.basis === "temporal_inference"
    || claim.basis === "source_synthesis"
    || claim.basis === "direct_evidence"
  );
}

function proposalSurface(proposal: CognitiveProposal): string {
  const claims = proposal.claims
    .map(claim => cleanIncomingSurface(claim.text))
    .filter(Boolean);
  const steps = [...proposal.steps]
    .sort((left, right) => left.order - right.order)
    .map(step => cleanIncomingSurface(step.text))
    .filter(Boolean);
  const distinctClaims = [...new Set(claims)];
  const surfaces = steps.length ? [...steps, ...distinctClaims.filter(claim => !steps.includes(claim))] : distinctClaims.slice(0, 8);
  return surfaces.join(" ").trim();
}

function candidateKindFromProposal(proposal: CognitiveProposal): CandidateSurface["kind"] {
  const bases = new Set(proposal.claims.map(claim => claim.basis));
  const operators = new Set(proposal.operatorActivations.filter(row => row.active).map(row => row.operatorId));
  if (bases.has("counterfactual")) return "counterfactual-response";
  if (bases.has("causal_inference")) return "causal-inference";
  if (bases.has("temporal_inference")) return "temporal-inference";
  if (bases.has("translated")) return "translation";
  if (operators.has("operator.cognition.workspace_repair.v1")) return "workspace-proposal";
  if (operators.has("operator.cognition.action_planning.v1")) return "action-preview";
  // Incidental artifacts (e.g. a reasoning chain that happens to touch
  // construct nodes with file metadata) must not alone relabel an ordinary
  // reasoning proposal as a program-proposal -- only real program-planning
  // activation does.
  if (operators.has("operator.cognition.program_planning.v1")) return "program-proposal";
  // Program planning is a typed construction authority. Its design claims
  // are intentionally invented (they describe a proposed implementation),
  // but that does not turn the proposal into a creative answer. Keep the
  // operator provenance ahead of the claim basis so program requests cannot
  // route their own implementation plan through the creative surface.
  if (bases.has("invented")) return "creative-candidate";
  if (operators.has("operator.cognition.transformation.v1")) return "transformation";
  return "reasoned-synthesis";
}

function epistemicForceFromProposal(proposal: CognitiveProposal): EpistemicForce {
  const bases = new Set(proposal.claims.map(claim => claim.basis));
  if (bases.has("unsupported")) return "unknown";
  if (bases.has("conjectured") || bases.has("counterfactual")) return "conjectured";
  if (bases.has("invented")) return "invented";
  if (proposal.claims.length > 0 && proposal.claims.every(claim => claim.basis === "direct_evidence")) return "observed";
  if (proposal.claims.some(claim => claim.basis === "reasoned_inference" || claim.basis === "causal_inference" || claim.basis === "temporal_inference" || claim.basis === "source_synthesis" || claim.basis === "translated")) return "inferred";
  return "unknown";
}

/**
 * Whether a planned claim carries the backing its basis promises, judged
 * the same way the planner judges admissibility (claimBasisIsAdmissible in
 * cognitive-planner.ts) with one tightening: evidence ids must resolve to
 * this turn's evidence, so a citation of a span the turn never admitted
 * earns nothing. The narrower rule this replaces counted only
 * direct/source-synthesis claims with any evidence id and reasoned claims
 * with evidence/edges, so causal/temporal conclusions over real premises,
 * translated and learned-prior claims, and every non-factual synthesis
 * claim backed by graph edges or proposal-level evidence scored
 * support 0 -- the judge then favored the verbatim lead over multi-source
 * synthesis no matter how well backed the synthesis was. Invented,
 * conjectured, counterfactual and unsupported claims earn no truth
 * support here; their other merits still compete, and the mouth's
 * round-trip/commitment gates still decide what may be spoken.
 */
function claimHasHonestSupport(
  claim: CognitiveProposal["claims"][number],
  resolvedEvidenceIds: ReadonlySet<string>
): boolean {
  if (!claim.text.trim()) return false;
  const resolvedEvidence = claim.evidenceIds.some(id => resolvedEvidenceIds.has(String(id)));
  switch (claim.basis) {
    case "direct_evidence":
    case "source_synthesis":
      return resolvedEvidence;
    case "reasoned_inference":
    case "causal_inference":
    case "temporal_inference":
      return resolvedEvidence || claim.graphEdgeIds.length > 0 || claim.priorIds.length > 0;
    case "learned_prior":
    case "translated":
      return resolvedEvidence || claim.priorIds.length > 0 || claim.graphNodeIds.length > 0;
    case "action_result":
      return Boolean(claim.actionReceiptId);
    case "counterfactual":
    case "invented":
    case "conjectured":
    case "unsupported":
      return false;
  }
}

function candidateQualityFromProposal(
  input: { entailment: SemanticEntailmentResult; evidence: readonly EvidenceSpan[]; requirementField?: TurnRequirementField; dialogueState?: JsonValue },
  proposal: CognitiveProposal,
  answer: string
): CandidateQuality {
  const resolvedEvidenceIds = new Set(input.evidence.map(span => String(span.id)));
  const factual = proposal.claims.filter(claim => claim.externallyFactual);
  const supportedFactual = factual.filter(claim => claimHasHonestSupport(claim, resolvedEvidenceIds));
  const unsupportedFactRate = factual.length ? clamp01((factual.length - supportedFactual.length) / factual.length) : 0;
  const fakeFactualAuthority = proposal.quality.hardFailures.some(failure => failure.includes("fake") || failure.includes("attribution"))
    || factual.some(claim => (claim.basis === "direct_evidence" || claim.basis === "source_synthesis")
      && !claim.evidenceIds.some(id => resolvedEvidenceIds.has(String(id)))) ? 1 : 0;
  const actionWithoutReceipt = proposal.claims.some(claim => claim.basis === "action_result" && !claim.actionReceiptId);
  const reasoning = proposal.quality.reasoning;
  const invention = proposal.quality.invention;
  const requirementCoverage = clamp01(reasoning.requirementCoverage);
  // A proposal with zero externally-factual claims (pure invention/
  // conjecture) correctly has nothing to fail unsupportedFactRate/
  // sourceFidelity on -- but "nothing to fail" must not silently become
  // "fully grounded" (the old `: 1` fallback). Groundedness for that
  // content is instead how much of it is honestly backed for its basis --
  // resolved evidence, graph edges, priors -- honestly at or near 0 for
  // fully invented content, not a free pass that let an invented answer's
  // own quality object present truthSupport/sourceFidelity as if it were
  // as evidence-backed as a real proof-answer. Counting only claim-level
  // evidence ids here scored graph-backed synthesis (topology/composition
  // claims whose evidence rides on the proposal and its relations) at
  // exactly 0.
  const overallEvidenceGrounding = proposal.claims.length
    ? clamp01(proposal.claims.filter(claim => claimHasHonestSupport(claim, resolvedEvidenceIds)).length / proposal.claims.length)
    : 0;
  const sourceFidelity = factual.length ? clamp01(supportedFactual.length / factual.length) : overallEvidenceGrounding;
  const executableCompleteness = proposal.artifacts.length
    ? clamp01(mean(proposal.artifacts.map(artifact => artifact.completion)))
    : clamp01(1 - (input.requirementField?.executableArtifactDemand ?? 0));
  return finiteCandidateQuality({
    requirementCoverage,
    truthSupport: clamp01((factual.length ? 1 - unsupportedFactRate : overallEvidenceGrounding) * (1 - input.entailment.contradiction)),
    sourceFidelity,
    novelty: clamp01(invention?.novelty ?? 0.38),
    semanticPreservation: clamp01(1 - (proposal.missedRequirementIds.length ? 0.24 : 0)),
    transformationQuality: clamp01(proposal.claims.some(claim => claim.basis === "translated") ? 0.82 : requirementCoverage),
    inferentialContinuity: clamp01(reasoning.relationContinuity),
    explanatoryPower: clamp01(reasoning.explanatoryPower),
    executableCompleteness,
    dialogueContinuity: clamp01(
      dialogueContinuityFromState(input.dialogueState)
      - Math.max(0, (input.requirementField?.dialogueDependence ?? 0) - requirementCoverage) * 0.5
    ),
    languageQuality: clamp01(invention?.languageRealizability ?? 0.74),
    usefulness: clamp01(reasoning.usefulness),
    coherence: clamp01(1 - reasoning.internalContradiction),
    uncertaintyCalibration: clamp01(proposal.claims.some(claim => claim.basis === "conjectured" || claim.basis === "counterfactual") ? 1 : 1 - unsupportedFactRate),
    formatFit: requirementCoverage,
    styleFit: clamp01(invention?.styleFit ?? 0.7),
    directness: clamp01(proposal.steps.length > 0 ? 0.76 : 0.82),
    structure: clamp01(proposal.relations.length || proposal.steps.length ? 0.86 : 0.68),
    repetition: clamp01(invention?.repetition ?? repeatedSurfaceRate(answer)),
    contradiction: clamp01(Math.max(input.entailment.contradiction, reasoning.internalContradiction)),
    unsupportedFactRate,
    fakeFactualAuthority,
    staleSourceRisk: proposal.quality.hardFailures.some(failure => failure.includes("stale")) ? 1 : 0,
    testWeakening: proposal.quality.hardFailures.some(failure => failure.includes("test_weakening")) ? 1 : 0,
    telemetryLeak: looksStructuredTelemetry(answer) ? 1 : actionWithoutReceipt ? 0 : 0
  });
}

function finiteCandidateQuality(quality: CandidateQuality): CandidateQuality {
  const out = { ...quality };
  for (const key of Object.keys(out) as Array<keyof CandidateQuality>) {
    out[key] = clamp01(Number.isFinite(out[key]) ? out[key] : 0);
  }
  return out;
}

function repeatedSurfaceRate(text: string): number {
  const units = (text.toLocaleLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []);
  if (units.length < 2) return 0;
  return clamp01(1 - new Set(units).size / units.length);
}

// proofAnswer/ccrCandidate are built from real evidence retrieval, never
// literary invention -- when proof-calculus.ts's forceFrom() lands on
// "invented" for one of these, it means "support < 0.12" (its bottom
// confidence rung), not "this is fabricated content." That label collides
// with genuinely creative/fabricated force elsewhere in the pipeline
// (mouth.ts branches on force === "invented" as a creative signal), so it
// gets relabeled here -- but honestly: "unknown" (real uncertainty), never
// upgraded to "observed" just because some evidenceIds happen to be
// attached, and never gated on requestedAuthority. Proof must never lie
// about how confident it is, in either direction, regardless of what kind
// of turn this is.
function evidenceBoundForce(force: EpistemicForce): EpistemicForce {
  return force === "invented" ? "unknown" : force;
}

function creativeCandidate(input: {
  entailment: SemanticEntailmentResult;
  evidence: EvidenceSpan[];
  field: FieldState;
  calibrationModels?: CalibrationModelSet;
  calibrationTaskClass?: string;
  candidateRunId?: string;
}, construct: InventionConstruct, candidateIndex: number): CandidateSurface | undefined {
  const answer = construct.proposalSurface.replace(/\s+/gu, " ").trim();
  if (!answer) return undefined;
  const metrics = creativeMetricsFromConstruct(construct);
  const selection = creativePreferenceScore({
    features: metrics,
    modelSet: input.calibrationModels,
    taskClass: CALIBRATION_TASK_CLASS_IDS.creativeGeneration
  });
  const trace = jsonRecord(construct.trace);
  const requestConstraintCounts = constraintCountsFromTrace(trace.constraints);
  const constraintFraction = requestConstraintCounts.total > 0
    ? requestConstraintCounts.satisfied / requestConstraintCounts.total
    : undefined;
  const selectionScore = selection.score ?? constraintFraction;
  const factualClaimEvidenceIds = factualPremiseEvidenceIds(trace.claimBasis);
  const factualBasisIds = factualClaimEvidenceIds
    ? construct.basisEvidenceIds.filter(id => factualClaimEvidenceIds.has(String(id)))
    : construct.basisEvidenceIds;
  const knownEvidence = new Map(input.evidence.map(span => [String(span.id), span.id]));
  const premiseEvidenceIds = [...new Set(factualBasisIds)]
    .map(id => knownEvidence.get(String(id)))
    .filter((id): id is EvidenceId => Boolean(id));
  const scoreTrace = selection.source === "pairwise_preference"
    ? estimatorScore({
        value: Math.max(-64, Math.min(64, selection.score!)),
        range: [-65, 65],
        meaning: "creative candidate pairwise preference score",
        inputs: [...creativeFeatureInputs(metrics), `modelHash:${selection.modelHash ?? "missing"}`],
        provenance: ["candidate.ts:creativeCandidate", selection.modelId ?? "creative.preference.model.missing"],
        failureModes: ["sparse_preference_pairs", "preference_distribution_shift"]
      })
    : constraintFraction === undefined
      ? undefined
      : featureScore({
          value: constraintFraction,
          range: [0, 1],
          meaning: "fraction of actual request constraints satisfied",
          inputs: [`requestConstraintsSatisfied:${requestConstraintCounts.satisfied}`, `requestConstraintsTotal:${requestConstraintCounts.total}`],
          provenance: ["candidate.ts:creativeCandidate", "invention-planner.ts:constraintRows"]
        });
  return {
    id: `creative:${construct.id}:${candidateIndex}${input.candidateRunId ? `:${input.candidateRunId}` : ""}`,
    kind: "creative-candidate",
    answer,
    force: "invented",
    evidenceIds: premiseEvidenceIds,
    scores: {
      support: clamp01(construct.supportScore),
      contradiction: clamp01(Math.max(input.entailment.contradiction, metrics.risk)),
      faithfulness: metrics.graphCoherence,
      alphaPressure: clamp01(input.field.alphaTrace.surfaces.pressure),
      actionability: metrics.usefulness,
      evidenceCoverage: construct.basisEvidenceIds.length
        ? clamp01(premiseEvidenceIds.length / construct.basisEvidenceIds.length)
        : 0,
      novelty: metrics.novelty,
      realizability: metrics.languageRealizability,
      constraintCoverage: metrics.constraintCoverage,
      graphCoherence: metrics.graphCoherence,
      languageRealizability: metrics.languageRealizability,
      usefulness: metrics.usefulness,
      risk: metrics.risk,
      repetition: metrics.repetition,
      unsupportedFactualAssertion: metrics.unsupportedFactualAssertion,
      ...(selectionScore === undefined ? {} : { creativeSelectionScore: selectionScore })
    },
    requestConstraintCounts,
    boundaries: [
      "generated-material-not-evidence",
      ...(metrics.unsupportedFactualAssertion > 0 ? ["unsupported-factual-assertion-penalized"] : []),
      ...(metrics.risk > 0.66 ? ["creative-risk-material"] : [])
    ],
    audit: toJsonValue({
      source: "invention.construct",
      constructId: construct.id,
      proofStatusId: construct.proofStatusId,
      creativeMetrics: metrics,
      requestConstraintCounts,
      selectionScore: selectionScore ?? null,
      selectionSource: selection.source === "pairwise_preference"
        ? selection.source
        : constraintFraction === undefined ? "untrained_neutral" : "request_constraints",
      preferenceModelId: selection.modelId ?? null,
      preferenceModelHash: selection.modelHash ?? null,
      claimBasis: trace.claimBasis ?? null,
      factualPremiseEvidenceIds: premiseEvidenceIds,
      droppedNonFactualBasisEvidenceIds: factualClaimEvidenceIds
        ? construct.basisEvidenceIds.filter(id => !factualClaimEvidenceIds.has(String(id)))
        : [],
      droppedUnknownBasisEvidenceIds: factualBasisIds.filter(id => !knownEvidence.has(String(id))),
      generatedMaterialRequiresEvidence: false,
      fakeCitationForbidden: true
    }),
    scoreTrace: scoreTrace ? [scoreTrace] : []
  };
}

function baseScores(input: { requestText: string; entailment: SemanticEntailmentResult; evidence: EvidenceSpan[]; field: FieldState }) {
  const requestFeatures = featureSet(input.requestText, 512);
  const evidenceCoverage = input.evidence.length ? mean(input.evidence.map(span => weightedJaccard(requestFeatures, span.features))) : 0;
  const green = greenPotentialTerms(input.field);
  return {
    support: clamp01(input.entailment.support * 0.82 + green.answerabilityPotential * 0.18),
    contradiction: clamp01(Math.max(input.entailment.contradiction, green.contradictionPotential * 0.42)),
    faithfulness: input.entailment.faithfulnessLcb,
    alphaPressure: clamp01(input.field.alphaTrace.surfaces.pressure * 0.72 + green.fieldEnergy * 0.28),
    actionability: clamp01(input.field.alphaTrace.surfaces.actionability * 0.76 + green.answerabilityPotential * 0.24),
    evidenceCoverage,
    novelty: input.field.alphaTrace.surfaces.drift,
    realizability: clamp01(1 - input.entailment.contradiction - input.field.alphaTrace.surfaces.risk * 0.35 - green.uncertaintyPotential * 0.12)
  };
}

function greenPotentialTerms(field: FieldState): {
  answerabilityPotential: number;
  contradictionPotential: number;
  uncertaintyPotential: number;
  fieldEnergy: number;
} {
  const row = jsonRecord(field.greenPotential);
  return {
    answerabilityPotential: clamp01(numberFromJson(row.answerabilityPotential)),
    contradictionPotential: clamp01(numberFromJson(row.contradictionPotential)),
    uncertaintyPotential: clamp01(numberFromJson(row.uncertaintyPotential)),
    fieldEnergy: clamp01(numberFromJson(row.fieldEnergy))
  };
}

function jsonRecord(value: JsonValue | undefined): Record<string, JsonValue | undefined> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, JsonValue | undefined> : {};
}

function numberFromJson(value: JsonValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function candidateMass(candidate: CandidateSurface): number {
  if (candidate.quality) {
    const q = candidate.quality;
    return clamp01(
      0.16 * q.requirementCoverage +
      0.12 * q.truthSupport +
      0.10 * q.sourceFidelity +
      0.10 * q.novelty +
      0.10 * q.inferentialContinuity +
      0.10 * q.executableCompleteness +
      0.08 * q.languageQuality +
      0.08 * q.usefulness +
      0.08 * q.coherence +
      0.08 * q.uncertaintyCalibration -
      0.22 * q.repetition -
      0.34 * q.contradiction -
      0.52 * q.unsupportedFactRate -
      0.90 * q.fakeFactualAuthority -
      1.00 * q.testWeakening -
      0.70 * q.telemetryLeak
    );
  }
  const s = candidate.scores;
  return clamp01(
    0.24 * forceWeight(candidate.force) +
      0.18 * s.support +
      0.14 * s.faithfulness +
      0.12 * s.alphaPressure +
      0.1 * s.evidenceCoverage +
      0.1 * s.actionability +
      0.08 * s.realizability +
      0.04 * s.novelty -
      0.2 * s.contradiction
  );
}

function candidateOperatorRows(
  candidates: readonly CandidateSurface[],
  requestedAuthority?: RequestedAuthority,
  calibrationModels?: CalibrationModelSet,
  requirementField?: TurnRequirementField,
  creativeContinuationState?: CreativeContinuationState,
  creativeContinuationPolicy?: CreativeContinuationPolicy,
  creativeContinuationCandidates?: ReadonlyMap<string, CreativeContinuationCandidate>
): Array<{
  candidateId: string;
  freeEnergy: number;
  boltzmannProbability: number;
  leastActionCost: number;
  leastActionReachable: boolean;
  selectionScore?: number;
  selectionSource?: string;
  selectionAdjustment?: number;
}> {
  const energies = candidates.map(candidate => {
    const complexity = Math.log2(2 + surfaceUnitCount(candidate.answer)) / 8;
    const error = clamp01(candidate.scores.contradiction * 0.48 + (1 - candidate.scores.faithfulness) * 0.34 + (1 - candidate.scores.realizability) * 0.18);
    const utility = clamp01(candidate.scores.actionability * 0.44 + candidate.scores.support * 0.36 + candidate.scores.evidenceCoverage * 0.2);
    return freeEnergyObjective({ error, complexity, utility, lambda: 0.26, gamma: 0.34 });
  });
  const continuationScores = requestedAuthority === "creative"
    && creativeContinuationState
    && creativeContinuationPolicy
    && creativeContinuationCandidates
    ? new Map<string, CreativeContinuationScore>((() => {
      const offered: CreativeContinuationCandidate[] = [];
      const candidateByContinuationId = new Map<string, string>();
      for (const candidate of candidates) {
        const continuation = creativeContinuationCandidates.get(candidate.id);
        if (!continuation) continue;
        offered.push(continuation);
        candidateByContinuationId.set(continuation.candidateId, candidate.id);
      }
      return rankCreativeContinuations({
        state: creativeContinuationState,
        candidates: offered,
        policy: creativeContinuationPolicy
      }).flatMap(ranked => {
        const candidateId = candidateByContinuationId.get(ranked.candidate.candidateId);
        return candidateId ? [[candidateId, ranked] as const] : [];
      });
    })())
    : undefined;
  const ownerPreferenceActive = [...(continuationScores?.values() ?? [])]
    .some(row => row.source === "owner_observed_preference");
  const creativeSelections = requestedAuthority === "creative"
    ? candidates.map(candidate => {
      const continuation = continuationScores?.get(candidate.id);
      return creativeAuthorityScore(
        candidate,
        calibrationModels,
        continuation?.score ?? (ownerPreferenceActive ? 0 : undefined),
        continuation?.source ?? (ownerPreferenceActive ? "owner_observed_preference" : undefined),
        hasCommonConstraintUniverse(candidates.filter(row => row.kind === "creative-candidate"))
      );
    })
    : undefined;
  const temperature = requirementField
    ? Math.max(0.08, Math.min(0.45, 0.24 + 0.14 * requirementField.noveltyDemand + 0.08 * requirementField.uncertaintyTolerance - 0.10 * requirementField.externalTruthAuthority - 0.10 * requirementField.actionCommitment))
    : candidates.some(candidate => candidate.force === "invented") ? 0.28 : 0.16;
  const probabilities = creativeSelections
    ? boltzmannDistribution({ energies: creativeSelections.map(item => -item.score), temperature: 0.28 })
    : boltzmannDistribution({ energies, temperature });
  const nodes = ["request", ...candidates.map(candidate => candidate.id)];
  const edges = candidates.map((candidate, index) => ({ source: "request", target: candidate.id, cost: energies[index] ?? 1, id: `candidate.edge.${index}` }));
  return candidates.map((candidate, index) => {
    const path = leastActionPath({ nodes, edges, source: "request", target: candidate.id });
    return {
      candidateId: candidate.id,
      freeEnergy: energies[index] ?? 0,
      boltzmannProbability: probabilities[index] ?? 0,
      leastActionCost: Number.isFinite(path.cost) ? path.cost : 1,
      leastActionReachable: path.reachable,
      selectionScore: creativeSelections?.[index]?.score,
      selectionSource: creativeSelections?.[index]?.source,
      selectionAdjustment: continuationScores?.get(candidate.id)?.ownerAdjustment
    };
  });
}

function creativeAuthorityScore(candidate: CandidateSurface, calibrationModels?: CalibrationModelSet, continuationScore?: number, continuationSource?: string, allowConstraintObjective = true): { score: number; source: string } {
  const features = creativeFeaturesFromCandidate(candidate);
  if (features) {
    const selection = creativePreferenceScore({
      features,
      modelSet: calibrationModels,
      taskClass: CALIBRATION_TASK_CLASS_IDS.creativeGeneration
    });
    return {
      score: continuationScore ?? selection.score ?? (allowConstraintObjective ? requestConstraintFraction(candidate.requestConstraintCounts) : undefined) ?? 0,
      source: continuationSource ?? (selection.source === "pairwise_preference"
        ? selection.source
        : allowConstraintObjective && candidate.requestConstraintCounts?.total ? "request_constraints" : "untrained_neutral")
    };
  }
  return { score: 0, source: "noncreative_authority_mismatch" };
}

function surfaceUnitCount(text: string): number {
  return (text.match(/[\p{L}\p{N}_]+/gu) ?? []).length;
}

function creativeMetricsFromConstruct(construct: InventionConstruct): CreativePreferenceFeatureVector {
  const trace = jsonRecord(construct.trace);
  return {
    constraintCoverage: metric(trace.constraintCoverage, construct.supportScore),
    graphCoherence: metric(trace.graphCoherence, construct.supportScore),
    novelty: metric(trace.novelty, construct.noveltyScore),
    languageRealizability: metric(trace.languageRealizability, 0),
    usefulness: metric(trace.usefulness, construct.supportScore),
    risk: metric(trace.risk, construct.riskScore),
    repetition: metric(trace.repetition, 0),
    unsupportedFactualAssertion: metric(trace.unsupportedFactualAssertion, 0)
  };
}

function constraintCountsFromTrace(value: JsonValue | undefined): { satisfied: number; total: number; constraintIds: string[] } {
  if (!Array.isArray(value)) return { satisfied: 0, total: 0, constraintIds: [] };
  const rows = value.filter((item): item is Record<string, JsonValue> => Boolean(item && typeof item === "object" && !Array.isArray(item)));
  const byId = new Map(rows
    .filter(row => typeof row.id === "string" && typeof row.satisfied === "boolean")
    .map(row => [row.id as string, row.satisfied as boolean] as const));
  return { satisfied: [...byId.values()].filter(Boolean).length, total: byId.size, constraintIds: [...byId.keys()].sort() };
}

function requestConstraintFraction(counts: CandidateSurface["requestConstraintCounts"]): number | undefined {
  return counts && counts.total > 0 ? counts.satisfied / counts.total : undefined;
}

function hasCommonConstraintUniverse(candidates: readonly CandidateSurface[]): boolean {
  if (!candidates.length) return false;
  const first = candidates[0]?.requestConstraintCounts?.constraintIds;
  if (!first?.length) return false;
  const key = first.join("\u001f");
  return candidates.every(candidate => candidate.requestConstraintCounts?.constraintIds.join("\u001f") === key);
}

function creativeFeaturesFromCandidate(candidate: CandidateSurface): CreativePreferenceFeatureVector | undefined {
  const scores = candidate.scores;
  if (candidate.kind !== "creative-candidate") return undefined;
  return {
    constraintCoverage: clamp01(scores.constraintCoverage ?? 0),
    graphCoherence: clamp01(scores.graphCoherence ?? 0),
    novelty: clamp01(scores.novelty),
    languageRealizability: clamp01(scores.languageRealizability ?? scores.realizability),
    usefulness: clamp01(scores.usefulness ?? scores.actionability),
    risk: clamp01(scores.risk ?? scores.contradiction),
    repetition: clamp01(scores.repetition ?? 0),
    unsupportedFactualAssertion: clamp01(scores.unsupportedFactualAssertion ?? 0)
  };
}

function creativeFeatureInputs(features: CreativePreferenceFeatureVector): string[] {
  return [
    `constraintCoverage:${features.constraintCoverage}`,
    `graphCoherence:${features.graphCoherence}`,
    `novelty:${features.novelty}`,
    `languageRealizability:${features.languageRealizability}`,
    `usefulness:${features.usefulness}`,
    `risk:${features.risk}`,
    `repetition:${features.repetition}`,
    `unsupportedFactualAssertion:${features.unsupportedFactualAssertion}`
  ];
}

function metric(value: JsonValue | undefined, fallback: number): number {
  return clamp01(finiteNumber(value) ?? fallback);
}

function finiteNumber(value: JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function factualPremiseEvidenceIds(value: JsonValue | undefined): Set<string> | undefined {
  if (!Array.isArray(value)) return undefined;
  const evidenceIds = new Set<string>();
  for (const item of value) {
    const row = jsonRecord(item);
    const factualPremise = row.kind === "factual_premise" && (row.force === "observed" || row.force === "proved");
    if (!factualPremise || !Array.isArray(row.evidenceIds)) continue;
    for (const evidenceId of row.evidenceIds) if (typeof evidenceId === "string") evidenceIds.add(evidenceId);
  }
  return evidenceIds;
}

function forceWeight(force: EpistemicForce): number {
  if (force === "proved") return 1;
  if (force === "observed") return 0.86;
  if (force === "inferred") return 0.66;
  if (force === "conjectured") return 0.48;
  if (force === "invented") return 0.66;
  return 0.18;
}

function candidateId(kind: string, entailment: SemanticEntailmentResult, answer: string): string {
  return `${kind}:${entailment.proof.id}:${answer.length}:${Math.abs(hash32(answer)).toString(16)}`;
}

function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function compactCandidate(candidate: CandidateSurface): JsonValue {
  return toJsonValue({ id: candidate.id, kind: candidate.kind, force: candidate.force, scores: candidate.scores, boundaries: candidate.boundaries, evidenceIds: candidate.evidenceIds });
}

function massReason(candidate: CandidateSurface): string {
  const s = candidate.scores;
  return `force=${candidate.force} support=${s.support.toFixed(3)} faith=${s.faithfulness.toFixed(3)} alpha=${s.alphaPressure.toFixed(3)} contradiction=${s.contradiction.toFixed(3)}`;
}

function proofMetrics(entailment: SemanticEntailmentResult): JsonValue {
  return toJsonValue({
    force: entailment.force,
    support: entailment.support,
    contradiction: entailment.contradiction,
    faithfulnessLcb: entailment.faithfulnessLcb,
    proofId: entailment.proof.id
  });
}

export function structuredSurface(value: JsonValue): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return String(value ?? "");
  const record = value as Record<string, JsonValue>;
  return canonicalStringify({
    schema: "scce.surface.candidate.v1",
    ...record
  });
}
