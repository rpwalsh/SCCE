// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { JsonValue, PolicyProfile, RequestedAuthority, ValidationGraph } from "./types.js";
import type { CandidateField, CandidateSurface } from "./candidate.js";
import { clamp01, toJsonValue } from "./primitives.js";
import { isDegenerateBareSurface } from "./surface-linguistics.js";
import type { TurnRequirementField } from "./turn-requirements.js";
import { CALIBRATION_TASK_CLASS_IDS, judgeRequirementWeights, type CalibrationModelSet } from "./calibration-spine.js";
import {
  type FunctionalSelectionGate
} from "./functional-cognition.js";
import { guardScore, type ScoreTrace } from "./scoring/score-trace.js";
import { calibrated } from "./calibrations/prod-calibrations.js";

export interface JudgeDecision {
  selected: CandidateSurface;
  rejected: Array<{ candidate: CandidateSurface; score: number; reasons: string[] }>;
  scores: Array<{ candidateId: string; score: number; reasons: string[] }>;
  /** The hard gate as a typed score: 1 where a candidate cleared it, 0 with the named failures where it did not. */
  guardTrace: ScoreTrace[];
  audit: JsonValue;
  /** Set by the requirement-field scorer -- what a caller needs to record a real judge-coefficient-learning observation, without re-deriving the selected candidate's quality vector. */
  requirementSnapshot?: {
    requirement: TurnRequirementField;
    quality: Record<PositiveQualityKey, number>;
    learned: boolean;
    sampleCount: number;
    blend: number;
  };
}

function candidateGuardTrace(candidateId: string, failures: readonly string[], boundary: string): ScoreTrace {
  return guardScore({
    value: failures.length ? 0 : 1,
    range: [0, 1],
    meaning: "functional selection gate",
    inputs: [candidateId, ...failures],
    provenance: [boundary],
    idSeed: `${boundary}:${candidateId}:${[...failures].join("|")}`
  });
}

function authoritySelectionFailures(field: CandidateField, candidateId: string): string[] {
  const admission = field.authorityAdmission;
  if (!admission || (!admission.compatibleCandidateIds.length && admission.authority !== "creative")) return [];
  return admission.admittedCandidateIds.includes(candidateId) && admission.compatibleCandidateIds.includes(candidateId)
    ? [] : ["authority_selection_mismatch"];
}

export interface JudgeOptions {
  /** Unit-interval entropy source. Inject a deterministic sequence in tests. */
  random?: () => number;
}

export function createJudge(options: JudgeOptions = {}) {
  const random = options.random ?? Math.random;
  return {
    select(input: {
      field: CandidateField;
      policy: PolicyProfile;
      validation?: ValidationGraph;
      requestedAuthority?: RequestedAuthority;
      requirementField: TurnRequirementField;
      deterministicReplay?: boolean;
      /** Off by default -- see selectForRequirementField's doc comment. Only an explicit shadow-evaluation/learning run should set this. */
      explorationSamplingEnabled?: boolean;
      functionalGate?: FunctionalSelectionGate;
      /** Feeds the learned judge-requirement-weight model in place of (blended with) the 2026-07-12 bootstrap coefficients -- see calibration-spine.ts's judgeRequirementWeights. */
      calibrationModelSet?: CalibrationModelSet;
      calibrationTaskClass?: string;
    }): JudgeDecision {
      if (!input.field.candidates.length) throw new Error("judge received no candidates");
      // One judge: the requirement-field scorer. The legacy policy scorer
      // (scoreCandidate) was reachable only when a caller omitted the
      // requirement field; both production callers always pass one, and
      // the requirement path carries the hard guards the legacy path lacked.
      return selectForRequirementField({ ...input, random });
    }
  };
}

const POSITIVE_QUALITY_KEYS = [
  "truthSupport",
  "sourceFidelity",
  "requirementCoverage",
  "novelty",
  "semanticPreservation",
  "transformationQuality",
  "inferentialContinuity",
  "explanatoryPower",
  "executableCompleteness",
  "dialogueContinuity",
  "languageQuality",
  "usefulness",
  "coherence",
  "uncertaintyCalibration",
  "formatFit",
  "styleFit",
  "directness",
  "structure"
] as const;

const NEGATIVE_QUALITY_KEYS = [
  "repetition",
  "contradiction",
  "unsupportedFactRate",
  "fakeFactualAuthority",
  "staleSourceRisk",
  "testWeakening",
  "telemetryLeak"
] as const;

type PositiveQualityKey = typeof POSITIVE_QUALITY_KEYS[number];
type NegativeQualityKey = typeof NEGATIVE_QUALITY_KEYS[number];

function selectForRequirementField(input: {
  field: CandidateField;
  policy: PolicyProfile;
  validation?: ValidationGraph;
  requestedAuthority?: RequestedAuthority;
  requirementField: TurnRequirementField;
  deterministicReplay?: boolean;
  /**
   * Off by default: real user-facing inference always serves the
   * highest-scoring admissible candidate (argmax), never a knowingly
   * worse-scored one. The Boltzmann distribution below is still computed
   * and recorded in the audit trace (temperature, per-candidate
   * probability) because it is real, useful diagnostic/calibration
   * signal -- exploration sampling from it is reserved for an explicit
   * shadow-evaluation/learning run that opts in here, not the default
   * path every live turn takes.
   */
  explorationSamplingEnabled?: boolean;
  functionalGate?: FunctionalSelectionGate;
  calibrationModelSet?: CalibrationModelSet;
  calibrationTaskClass?: string;
  random: () => number;
}): JudgeDecision {
  const learnedWeights = judgeRequirementWeights({
    requirement: input.requirementField,
    modelSet: input.calibrationModelSet,
    taskClass: input.calibrationTaskClass ?? CALIBRATION_TASK_CLASS_IDS.generalCognition
  });
  const weights = learnedWeights.weights;
  const penalties = requirementPenaltyWeights(input.requirementField);
  const temperature = requirementTemperature(input.requirementField);
  const rows = input.field.candidates.map(candidate => {
    const quality = normalizedQuality(candidate);
    const hardFailures = [
      ...candidateHardFailures(candidate, quality, input.requirementField, input.validation),
      ...authoritySelectionFailures(input.field, candidate.id)
    ];
    const positive = POSITIVE_QUALITY_KEYS.reduce((sum, key) => sum + weights[key] * quality[key], 0);
    const negative = NEGATIVE_QUALITY_KEYS.reduce((sum, key) => sum + penalties[key] * quality[key], 0);
    // A degenerate bare answer surface ("It" -- verified live from a
    // truncated proof-claim subject) must lose to ANY candidate with a
    // real surface. A penalty rather than a hard failure: when every
    // candidate is degenerate the judge still selects one (the mouth's
    // admissibility gate then blocks its surface and the turn abstains
    // normally) instead of throwing "no admissible candidates".
    const degenerateSurface = candidate.answer.trim().length > 0 && isDegenerateBareSurface(candidate.answer);
    const selectionAdjustment = Number.isFinite(candidate.selectionAdjustment)
      ? Math.max(-calibrated("judge.selection_adjustment_cap"), Math.min(calibrated("judge.selection_adjustment_cap"), candidate.selectionAdjustment!))
      : 0;
    const rawScore = Number.isFinite(positive - negative + selectionAdjustment)
      ? positive - negative + selectionAdjustment
      : -1;
    const score = hardFailures.length
      ? -1_000_000 - hardFailures.length
      : degenerateSurface ? rawScore - 1_000 : rawScore;
    const reasons = [
      `requirement-quality=${rawScore.toFixed(6)}`,
      `coverage=${quality.requirementCoverage.toFixed(3)}`,
      `truth=${quality.truthSupport.toFixed(3)}`,
      ...(selectionAdjustment ? [`typed-dialogue-adjustment=${selectionAdjustment.toFixed(3)}`] : []),
      `novelty=${quality.novelty.toFixed(3)}`,
      ...(degenerateSurface ? ["degenerate-answer-surface"] : []),
      ...hardFailures.map(failure => `hard-failure:${failure}`)
    ];
    return { candidate, quality, positive, negative, rawScore, score, hardFailures, reasons };
  });
  const admissible = rows.filter(row => row.hardFailures.length === 0);
  if (!admissible.length) throw new Error("judge received no admissible candidates");
  const finiteScores = admissible.map(row => Math.max(-64, Math.min(64, row.rawScore)));
  const probabilities = boltzmannProbabilities(finiteScores, temperature);
  let probabilityIndex = 0;
  const probabilityRows = rows.map(row => ({
    ...row,
    probability: row.hardFailures.length === 0 ? probabilities[probabilityIndex++] ?? 0 : 0
  }));
  const ranked = probabilityRows
    .sort((left, right) => right.score - left.score || right.probability - left.probability || left.candidate.id.localeCompare(right.candidate.id));
  // Real user-facing inference always gets the highest-scoring admissible
  // candidate. Sampling the Boltzmann distribution instead -- knowingly
  // serving a candidate the judge scored worse -- is exploration, and
  // exploration belongs in an explicit shadow-evaluation/learning run that
  // opts in, not the default every live turn takes.
  const explorationSampling = input.explorationSamplingEnabled === true && input.deterministicReplay !== true;
  const sampled = explorationSampling
    ? sampleBoltzmann(probabilityRows.filter(row => row.hardFailures.length === 0), input.random)
    : { row: ranked[0]!, draw: null };
  const selected = sampled.row;
  return {
    selected: selected.candidate,
    rejected: ranked.filter(row => row !== selected).map(row => ({ candidate: row.candidate, score: row.score, reasons: row.reasons })),
    scores: ranked.map(row => ({ candidateId: row.candidate.id, score: row.score, reasons: row.reasons })),
    guardTrace: ranked.map(row => candidateGuardTrace(row.candidate.id, row.hardFailures, "judge.requirementField")),
    requirementSnapshot: {
      requirement: input.requirementField,
      quality: selected.quality,
      learned: learnedWeights.learned,
      sampleCount: learnedWeights.sampleCount,
      blend: learnedWeights.blend
    },
    audit: toJsonValue({
      schema: "scce.requirement_aware_judge.v1",
      coefficientModel: "judge.requirement.bootstrap.2026-07-12.v1",
      equation: "Q(a|r)=softmax(Wr+b)^T q_positive(a)-rho(r)^T q_negative(a)",
      selection: explorationSampling ? "boltzmann_sample" : "deterministic_max",
      randomDraw: sampled.draw,
      selected: selected.candidate.id,
      requestedAuthority: input.requestedAuthority ?? null,
      authorityAdmission: input.field.authorityAdmission ?? null,
      functionalGate: input.functionalGate ?? null,
      temperature,
      temperatureBounds: [calibrated("judge.temperature_min"), calibrated("judge.temperature_max")],
      positiveWeights: weights,
      penaltyWeights: penalties,
      learnedCoefficients: {
        active: learnedWeights.learned,
        modelId: learnedWeights.modelId ?? null,
        sampleCount: learnedWeights.sampleCount,
        blend: learnedWeights.blend
      },
      rows: ranked.map(row => ({
        candidateId: row.candidate.id,
        kind: row.candidate.kind,
        quality: row.quality,
        positive: row.positive,
        negative: row.negative,
        score: row.score,
        rawScore: row.rawScore,
        boltzmannProbability: row.probability,
        hardFailures: row.hardFailures
      }))
    })
  };
}

function requirementPenaltyWeights(requirement: TurnRequirementField): Record<NegativeQualityKey, number> {
  return {
    repetition: clamp01(calibrated("judge.repetition_penalty_floor") + calibrated("judge.repetition_penalty_novelty_weight") * requirement.noveltyDemand),
    contradiction: clamp01(calibrated("judge.contradiction_penalty_floor") + calibrated("judge.contradiction_penalty_authority_weight") * requirement.externalTruthAuthority + calibrated("judge.contradiction_penalty_inferential_depth_weight") * requirement.inferentialDepth),
    unsupportedFactRate: clamp01(calibrated("judge.unsupported_fact_penalty_floor") + calibrated("judge.unsupported_fact_penalty_authority_weight") * requirement.externalTruthAuthority + calibrated("judge.unsupported_fact_penalty_source_dependence_weight") * requirement.sourceDependence),
    fakeFactualAuthority: 1,
    staleSourceRisk: clamp01(calibrated("judge.stale_source_penalty_floor") + calibrated("judge.stale_source_penalty_source_dependence_weight") * requirement.sourceDependence + calibrated("judge.stale_source_penalty_executable_demand_weight") * requirement.executableArtifactDemand),
    testWeakening: 1,
    telemetryLeak: calibrated("judge.telemetry_leak_penalty")
  };
}

function requirementTemperature(requirement: TurnRequirementField): number {
  return Math.max(calibrated("judge.temperature_min"), Math.min(calibrated("judge.temperature_max"),
    calibrated("judge.temperature_base")
    + calibrated("judge.temperature_novelty_weight") * requirement.noveltyDemand
    + calibrated("judge.temperature_uncertainty_weight") * requirement.uncertaintyTolerance
    - calibrated("judge.temperature_authority_weight") * requirement.externalTruthAuthority
    - calibrated("judge.temperature_action_weight") * requirement.actionCommitment
    - calibrated("judge.temperature_executable_weight") * requirement.executableArtifactDemand
  ));
}

function normalizedQuality(candidate: CandidateSurface): Record<PositiveQualityKey | NegativeQualityKey, number> {
  const q = candidate.quality;
  const sourceFidelity = q?.sourceFidelity ?? candidate.scores.faithfulness;
  const unsupportedFactRate = q?.unsupportedFactRate ?? candidate.scores.unsupportedFactualAssertion ?? 0;
  // truthSupport must mean the same thing for every candidate kind: how
  // grounded in real evidence is this, not how internally well-formed is
  // it. candidate.scores.support means the latter for an invented/
  // conjectured candidate (e.g. creativeCandidate's construct.supportScore
  // is a creative-merit score, unrelated to evidence) -- reusing it
  // directly as truthSupport let a fluent invented answer present itself
  // to the judge as if it were as evidence-backed as a real proof-answer.
  // For a non-grounded force, truthSupport instead reflects how much of
  // the candidate's own claimed basis is actually evidence-backed
  // (evidenceCoverage, or a plain evidenceIds check as a floor) -- honest
  // either way, never a reason to exclude the candidate from winning on
  // its other merits.
  const groundedForce = candidate.force !== "invented" && candidate.force !== "conjectured";
  const evidenceGrounding = clamp01(candidate.scores.evidenceCoverage ?? (candidate.evidenceIds.length > 0 ? 1 : 0));
  const result: Record<PositiveQualityKey | NegativeQualityKey, number> = {
    truthSupport: q?.truthSupport ?? (groundedForce ? candidate.scores.support : evidenceGrounding),
    sourceFidelity,
    requirementCoverage: q?.requirementCoverage ?? candidate.scores.constraintCoverage ?? 0.5,
    novelty: q?.novelty ?? candidate.scores.novelty,
    semanticPreservation: q?.semanticPreservation ?? sourceFidelity,
    transformationQuality: q?.transformationQuality ?? candidate.scores.realizability,
    inferentialContinuity: q?.inferentialContinuity ?? candidate.scores.graphCoherence ?? candidate.scores.faithfulness,
    explanatoryPower: q?.explanatoryPower ?? candidate.scores.actionability,
    executableCompleteness: q?.executableCompleteness ?? candidate.scores.actionability,
    dialogueContinuity: q?.dialogueContinuity ?? 0.5,
    languageQuality: q?.languageQuality ?? candidate.scores.languageRealizability ?? candidate.scores.realizability,
    usefulness: q?.usefulness ?? candidate.scores.usefulness ?? candidate.scores.actionability,
    coherence: q?.coherence ?? candidate.scores.graphCoherence ?? candidate.scores.faithfulness,
    uncertaintyCalibration: q?.uncertaintyCalibration ?? clamp01(1 - (candidate.scores.unsupportedFactualAssertion ?? 0)),
    formatFit: q?.formatFit ?? candidate.scores.realizability,
    styleFit: q?.styleFit ?? candidate.scores.realizability,
    directness: q?.directness ?? candidate.scores.realizability,
    structure: q?.structure ?? candidate.scores.realizability,
    repetition: q?.repetition ?? candidate.scores.repetition ?? 0,
    contradiction: q?.contradiction ?? candidate.scores.contradiction,
    unsupportedFactRate: candidateHasExternallyFactualClaim(candidate) ? unsupportedFactRate : 0,
    fakeFactualAuthority: q?.fakeFactualAuthority ?? 0,
    staleSourceRisk: q?.staleSourceRisk ?? 0,
    testWeakening: q?.testWeakening ?? 0,
    // Surface quality/provenance owns this observation; answer text is not cognition.
    telemetryLeak: q?.telemetryLeak ?? 0
  };
  for (const key of [...POSITIVE_QUALITY_KEYS, ...NEGATIVE_QUALITY_KEYS]) result[key] = clamp01(Number.isFinite(result[key]) ? result[key] : 0);
  return result;
}

function candidateHardFailures(
  candidate: CandidateSurface,
  quality: Record<PositiveQualityKey | NegativeQualityKey, number>,
  requirement: TurnRequirementField,
  validation?: ValidationGraph
): string[] {
  const failures: string[] = [];
  if (quality.fakeFactualAuthority > 0) failures.push("fake_factual_authority");
  if (quality.testWeakening > 0) failures.push("test_weakening");
  if (quality.telemetryLeak > 0) failures.push("telemetry_leak");
  if (
    requirement.externalTruthAuthority >= 0.7
    && quality.unsupportedFactRate > 0
    && candidateHasExternallyFactualClaim(candidate)
  ) failures.push("unsupported_externally_factual_claim");
  if (candidate.claimBases?.includes("action_result") && !candidateHasActionReceipt(candidate)) failures.push("action_result_without_receipt");
  if (requirement.actionCommitment >= 0.6 && candidate.kind === "action-preview" && candidate.claimBases?.includes("action_result")) failures.push("false_action_completion");
  if (
    requirement.executableArtifactDemand >= calibrated("judge.executable_artifact_demand_floor")
    && executableCandidateFamily(candidate)
    && validation
    && !validation.passed
  ) failures.push("executable_validation_failed");
  return [...new Set(failures)];
}

function executableCandidateFamily(candidate: CandidateSurface): boolean {
  return candidate.kind === "program-proposal"
    || candidate.kind === "workspace-proposal"
    || candidate.kind === "action-preview";
}

function candidateHasExternallyFactualClaim(candidate: CandidateSurface): boolean {
  const audit = candidate.audit && typeof candidate.audit === "object" && !Array.isArray(candidate.audit)
    ? candidate.audit as Record<string, JsonValue>
    : {};
  if (Array.isArray(audit.claimBases)) {
    const explicit = audit.claimBases.flatMap(item => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const externallyFactual = (item as Record<string, JsonValue>).externallyFactual;
      return typeof externallyFactual === "boolean" ? [externallyFactual] : [];
    });
    if (explicit.some(Boolean)) return true;
    if (explicit.length > 0) return false;
  }
  const factualBases = new Set([
    "direct_evidence",
    "source_synthesis",
    "reasoned_inference",
    "causal_inference",
    "temporal_inference",
    "translated",
    "action_result",
    "unsupported"
  ]);
  if ((candidate.claimBases ?? []).some(basis => factualBases.has(basis))) return true;
  if ((candidate.claimBases?.length ?? 0) > 0) return false;
  return new Set<CandidateSurface["kind"]>([
    "proof-answer",
    "ccr-extractive",
    "graph-inference",
    "reasoned-synthesis",
    "causal-inference",
    "temporal-inference",
    "translation"
  ]).has(candidate.kind);
}

function candidateHasActionReceipt(candidate: CandidateSurface): boolean {
  const audit = candidate.audit && typeof candidate.audit === "object" && !Array.isArray(candidate.audit)
    ? candidate.audit as Record<string, JsonValue>
    : {};
  if (typeof audit.actionReceiptId === "string" && audit.actionReceiptId.length > 0) return true;
  const bases = Array.isArray(audit.claimBases) ? audit.claimBases : [];
  return bases.some(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const receipt = (item as Record<string, JsonValue>).actionReceiptId;
    return typeof receipt === "string" && receipt.length > 0;
  });
}

function boltzmannProbabilities(scores: readonly number[], temperature: number): number[] {
  if (!scores.length) return [];
  const boundedTemperature = Math.max(calibrated("judge.temperature_min"), Math.min(calibrated("judge.temperature_max"), temperature));
  const max = Math.max(...scores);
  const values = scores.map(score => Math.exp(Math.max(-40, Math.min(40, (score - max) / boundedTemperature))));
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map(value => total > 0 ? value / total : 1 / values.length);
}

function sampleBoltzmann<T extends { probability: number }>(
  rows: readonly T[],
  random: () => number
): { row: T; draw: number } {
  if (!rows.length) throw new Error("cannot sample an empty Boltzmann distribution");
  const draw = random();
  if (!Number.isFinite(draw) || draw < 0 || draw >= 1) {
    throw new Error("judge random source must return a finite value in [0, 1)");
  }
  let cumulative = 0;
  for (const row of rows) {
    cumulative += row.probability;
    if (draw < cumulative) return { row, draw };
  }
  return { row: rows[rows.length - 1]!, draw };
}
