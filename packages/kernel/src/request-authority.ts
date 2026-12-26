// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { sourceComputationResultVerified, type VerifiedSourceComputationResult } from "./source-computation-acquisition.js";
import { clamp01, mean, toJsonValue, createHasher } from "./primitives.js";
import {
  COGNITIVE_OPERATOR_IDS,
  TURN_REQUIREMENT_DIMENSIONS,
  type CognitiveOperatorId,
  type ExplicitTurnRequirement,
  type OperatorSupportMap,
  turnRequirementNeutralValue,
  type TurnRequirementDimension,
  type TurnRequirementField
} from "./turn-requirements.js";
import type { CandidateField, CandidateSurface } from "./candidate-contract.js";
import type { EvidenceSpan, FieldState, GraphSlice, JsonValue, RequestedAuthority } from "./types.js";
import { isKnownGraphTemporalScope } from "./graph-temporal.js";
import { graphTemporalScope, isTypedParticipantIncidenceEdge } from "./typed-incidence-graph.js";
import { evidenceSourceFamilyId } from "./source-family.js";
import { calibrated } from "./calibrations/prod-calibrations.js";
import type { CalibrationKey } from "./calibrations/public-calibrations.js";
import { sourceObservedRequestAuthority, type CreativeRequestFrame } from "./creative-event-compatibility.js";
import { contextualQaBindingVerified, type VerifiedContextualQaBinding } from "./contextual-qa-runtime.js";
import type { ScceStorage } from "./storage.js";
import { capabilityBindingVerified, type VerifiedCapabilityBinding } from "./capability-construction.js";

export const REQUESTED_AUTHORITY_IDS = [
  "factual",
  "reasoned",
  "creative",
  "translation",
  "program",
  "action"
] as const satisfies readonly RequestedAuthority[];

/**
 * Single authority vocabulary shared by live routing and downstream planners.
 * The values are opaque routing IDs; request surface text is never consulted
 * by this contract.
 */
export const REQUEST_AUTHORITY_ROUTING_CONTRACT = {
  schema: "scce.requested_authority.routing_contract.v1",
  authorityIds: REQUESTED_AUTHORITY_IDS,
  coefficientSource: "turn_requirement_dimensions"
} as const;

export interface RequestAuthorityProjection {
  schema: "scce.requested_authority.requirement_projection.v2";
  requestedAuthority: RequestedAuthority;
  selectedAuthority: RequestedAuthority;
  projectedAuthority: RequestedAuthority;
  explicitOverride: boolean;
  scores: Record<RequestedAuthority, number>;
  scoreMargin: number;
  /** Provenance: evidence affected requirement derivation. Never an answer to whether it discriminates. */
  contributionPresent: boolean;
  /** Total authority-relevant deviation from the intercept-only neutral. */
  authorityEvidenceMagnitude: number;
  authorityScoreSpread: number;
  authorityDistinguishable: boolean;
  trace: JsonValue;
}

export const NEUTRAL_AUTHORITY_REASON_IDS = {
  noContribution: "authority.neutral.no_contribution",
  indistinguishable: "authority.neutral.indistinguishable"
} as const;

export type NeutralAuthorityReasonId =
  typeof NEUTRAL_AUTHORITY_REASON_IDS[keyof typeof NEUTRAL_AUTHORITY_REASON_IDS];

export interface ProjectRequestAuthorityInput {
  requirementField: TurnRequirementField;
  explicitAuthority?: RequestedAuthority;
  verifiedComputation?: {requestText:string;result:VerifiedSourceComputationResult};
  verifiedCapability?: { requestText: string; binding: VerifiedCapabilityBinding };
  verifiedContextualQa?: { requestText: string; result: VerifiedContextualQaBinding; evidence: readonly EvidenceSpan[]; storage: ScceStorage; generation: number; authorityContext: object };
  /** Exact IDs of owner-declared executable behavior observations from CodeRequestSignal. */
  typedProgramBehaviorRequirementIds?: readonly string[];
  /** An internally compiled request, never a caller-declared source label. */
  sourceRequestFrame?: CreativeRequestFrame;
}

const AUTHORITY_COEFFICIENT_KEYS: Record<RequestedAuthority, Partial<Record<TurnRequirementDimension, CalibrationKey>>> = {
  factual: { externalTruthAuthority: "request_authority.coefficient.factual.externalTruthAuthority", sourceDependence: "request_authority.coefficient.factual.sourceDependence", uncertaintyTolerance: "request_authority.coefficient.factual.uncertaintyTolerance", inferentialDepth: "request_authority.coefficient.factual.inferentialDepth", noveltyDemand: "request_authority.coefficient.factual.noveltyDemand", executableArtifactDemand: "request_authority.coefficient.factual.executableArtifactDemand", actionCommitment: "request_authority.coefficient.factual.actionCommitment" },
  reasoned: { inferentialDepth: "request_authority.coefficient.reasoned.inferentialDepth", causalReasoningDemand: "request_authority.coefficient.reasoned.causalReasoningDemand", temporalReasoningDemand: "request_authority.coefficient.reasoned.temporalReasoningDemand", externalTruthAuthority: "request_authority.coefficient.reasoned.externalTruthAuthority", sourceDependence: "request_authority.coefficient.reasoned.sourceDependence", noveltyDemand: "request_authority.coefficient.reasoned.noveltyDemand" },
  creative: { noveltyDemand: "request_authority.coefficient.creative.noveltyDemand", inferentialDepth: "request_authority.coefficient.creative.inferentialDepth", uncertaintyTolerance: "request_authority.coefficient.creative.uncertaintyTolerance", counterfactualDemand: "request_authority.coefficient.creative.counterfactualDemand", externalTruthAuthority: "request_authority.coefficient.creative.externalTruthAuthority", sourceDependence: "request_authority.coefficient.creative.sourceDependence", executableArtifactDemand: "request_authority.coefficient.creative.executableArtifactDemand", actionCommitment: "request_authority.coefficient.creative.actionCommitment" },
  translation: { semanticPreservation: "request_authority.coefficient.translation.semanticPreservation", surfaceTransformation: "request_authority.coefficient.translation.surfaceTransformation", audienceAdaptation: "request_authority.coefficient.translation.audienceAdaptation", externalTruthAuthority: "request_authority.coefficient.translation.externalTruthAuthority", noveltyDemand: "request_authority.coefficient.translation.noveltyDemand" },
  program: { executableArtifactDemand: "request_authority.coefficient.program.executableArtifactDemand", formatConstraintStrength: "request_authority.coefficient.program.formatConstraintStrength", inferentialDepth: "request_authority.coefficient.program.inferentialDepth", actionCommitment: "request_authority.coefficient.program.actionCommitment", externalTruthAuthority: "request_authority.coefficient.program.externalTruthAuthority" },
  action: { actionCommitment: "request_authority.coefficient.action.actionCommitment", executableArtifactDemand: "request_authority.coefficient.action.executableArtifactDemand", externalTruthAuthority: "request_authority.coefficient.action.externalTruthAuthority", sourceDependence: "request_authority.coefficient.action.sourceDependence", noveltyDemand: "request_authority.coefficient.action.noveltyDemand" }
};

const AUTHORITY_SIGNAL_DIMENSIONS = new Set<TurnRequirementDimension>(
  REQUESTED_AUTHORITY_IDS.flatMap(authority => Object.keys(AUTHORITY_COEFFICIENT_KEYS[authority]) as TurnRequirementDimension[])
);

const MAX_AUTHORITY_PROTOTYPE_DIMENSIONS = Math.max(
  ...REQUESTED_AUTHORITY_IDS.map(authority => Object.keys(AUTHORITY_COEFFICIENT_KEYS[authority]).length)
);

/**
 * Language-neutral requirement prototypes shared by explicit structured
 * authority and source-backed request-language learning.
 */
export function authorityRequirementCoefficients(
  authority: RequestedAuthority
): Partial<Record<TurnRequirementDimension, number>> {
  const keys = AUTHORITY_COEFFICIENT_KEYS[authority];
  return Object.fromEntries(Object.entries(keys).map(([dimension, key]) => [dimension, calibrated(key!)])) as Partial<Record<TurnRequirementDimension, number>>;
}

/** Scores an authority from the same requirement prototype used by learning. */
export function scoreRequestAuthority(
  requirementField: TurnRequirementField,
  authority: RequestedAuthority
): number {
  const coefficients = authorityRequirementCoefficients(authority);
  // Score the requirement evidence, not the absolute level: at its intercept a dimension says nothing,
  // so scoring levels ranked a no-information field by each authority's coefficient mass.
  const logit = TURN_REQUIREMENT_DIMENSIONS.reduce((sum, dimension) => (
    sum + (coefficients[dimension] ?? 0) * (requirementField[dimension] - turnRequirementNeutralValue(dimension, requirementField))
  ), 0);
  // Neutral composition: signed deviations from the neutral reading,
  // summed over the prototype and scaled by the largest prototype size
  // (dimensions an authority does not map count as neutral votes, so a
  // smaller prototype cannot win on dilution alone -- measured: mean
  // normalization routed factual evidence to "action" purely because its
  // prototype has 5 dimensions against factual's 7). Deviations lie in
  // [-0.5, 0.5], so bias + sum/maxPrototype is in [0, 1] with no hand-set
  // scale. Deliberately not a probability until a caller applies its own
  // calibrated model.
  return clamp01(calibrated("request_authority.projection_bias") + logit / MAX_AUTHORITY_PROTOTYPE_DIMENSIONS);
}

/** Retains generated hypotheses while carrying canonical authority admission to final selection. */
export function admitCandidatesForAuthority(
  field: CandidateField,
  authority: RequestedAuthority
): CandidateField {
  const compatible = field.candidates.filter(candidate =>
    candidateCompatibleWithAuthority(candidate, authority)
  );
  const rejectedForFactualProof = authority === "factual"
    ? field.candidates
      .map(candidate => ({ candidate, failures: factualCandidateAdmissionFailures(candidate) }))
      .filter(row => row.failures.length > 0)
    : [];
  const rejectedIds = new Set(rejectedForFactualProof.map(row => row.candidate.id));
  const creativeUnavailable = authority === "creative" && compatible.length === 0;
  const admittedCandidates = creativeUnavailable ? [] : field.candidates.filter(candidate => !rejectedIds.has(candidate.id));
  const admittedMassRows = creativeUnavailable ? [] : field.surfaceMass.filter(row => !rejectedIds.has(row.candidateId));
  const admittedMassTotal = admittedMassRows.reduce((sum, row) => sum + row.mass, 0);
  const surfaceMass = admittedMassRows.map(row => ({
    ...row,
    mass: admittedMassTotal > 0 ? row.mass / admittedMassTotal : row.mass
  }));
  const existingAudit = field.audit !== null
    && typeof field.audit === "object"
    && !Array.isArray(field.audit)
    ? field.audit
    : {};

  return {
    ...field,
    candidates: admittedCandidates,
    authorityAdmission: { authority, compatibleCandidateIds: compatible.map(candidate => candidate.id),
      admittedCandidateIds: admittedCandidates.map(candidate => candidate.id) },
    surfaceMass,
    audit: toJsonValue({
      ...existingAudit,
      authorityAdmission: {
        schema: "scce.requested_authority.candidate_admission.v2",
        source: "requested_authority_projection",
        authority,
        generatedCandidateCount: field.candidates.length,
        compatibleCandidateIds: compatible.map(candidate => candidate.id),
        admittedCandidateIds: admittedCandidates.map(candidate => candidate.id),
        admittedCandidateKinds: admittedCandidates.map(candidate => candidate.kind),
        rejectedFactualProofCandidates: rejectedForFactualProof.map(row => ({
          candidateId: row.candidate.id,
          failures: row.failures
        })),
        authorityUnavailable: admittedCandidates.length === 0,
        fallbackToGeneratedField: false,
        lexicalRouterUsed: false
      }
    })
  };
}

function factualCandidateAdmissionFailures(candidate: CandidateSurface): string[] {
  const failures: string[] = [];
  if ((candidate.missedRequirementIds?.length ?? 0) > 0) failures.push("missed-required-output");
  if (candidate.boundaries.includes("unsupported-factual-claim")) failures.push("unsupported-factual-claim");

  if (!candidateCompatibleWithAuthority(candidate, "factual")
    && candidate.scores.support <= 0
    && candidate.scores.faithfulness <= 0) {
    failures.push("no-factual-support");
  }
  return failures;
}

export function candidateCompatibleWithAuthority(
  candidate: CandidateSurface,
  authority: RequestedAuthority
): boolean {
  if (authority === "factual") return candidate.kind === "proof-answer" || candidate.kind === "ccr-extractive";
  if (authority === "reasoned") return candidate.kind === "reasoned-synthesis"
    || candidate.kind === "ccr-extractive"
    || candidate.kind === "graph-inference"
    || candidate.kind === "causal-inference"
    || candidate.kind === "temporal-inference"
    || candidate.kind === "counterfactual-response";
  if (authority === "creative") return candidate.kind === "creative-candidate";
  if (authority === "translation") {
    return candidate.kind === "translation" && candidate.claimBases?.includes("translated") === true;
  }
  if (authority === "program") return candidate.kind === "program-proposal" || candidate.kind === "workspace-proposal";
  return candidate.kind === "action-preview";
}

/**
 * Projects request authority from the source-neutral turn-requirement field.
 * Scores are bounded routing energies, not calibrated probabilities.
 */
export function projectRequestAuthority(input: ProjectRequestAuthorityInput): RequestAuthorityProjection {
  const requirements = input.requirementField;
  const scores = Object.fromEntries(
    REQUESTED_AUTHORITY_IDS.map(authority => [authority, scoreRequestAuthority(requirements, authority)])
  ) as Record<RequestedAuthority, number>;
  const ranked = REQUESTED_AUTHORITY_IDS
    .map(authority => ({ authority, score: scores[authority] }))
    // Ties go to factual, the neutral authority, not to alphabetical order:
    // evidence that votes equally for several lanes has not separated them
    // from the default lane.
    .sort((left, right) => right.score - left.score
      || (left.authority === "factual" ? -1 : right.authority === "factual" ? 1 : 0)
      || (left.authority < right.authority ? -1 : left.authority > right.authority ? 1 : 0));
  // Provenance only: that evidence reached requirement derivation, including where contributions cancelled.
  const contributionPresent = requirements.contributedDimensions === undefined
    ? true
    : requirements.contributedDimensions.some(dimension => AUTHORITY_SIGNAL_DIMENSIONS.has(dimension));
  const authoritySignalPresent = contributionPresent;
  // Separation is a second fact, derived from the deviation-scored outputs rather than from provenance.
  const authorityEvidenceMagnitude = [...AUTHORITY_SIGNAL_DIMENSIONS].reduce((sum, dimension) => (
    sum + Math.abs(requirements[dimension] - turnRequirementNeutralValue(dimension, requirements))
  ), 0);
  const authorityScoreSpread = REQUESTED_AUTHORITY_IDS.reduce((high, authority) => Math.max(high, scores[authority]), 0)
    - REQUESTED_AUTHORITY_IDS.reduce((low, authority) => Math.min(low, scores[authority]), Infinity);
  // Numerical-zero separation is the test until a corpus-derived distinguishability criterion exists.
  const authorityDistinguishable = authorityScoreSpread > 0;
  const neutralAuthorityReasonId: NeutralAuthorityReasonId | null = !contributionPresent
    ? NEUTRAL_AUTHORITY_REASON_IDS.noContribution
    : !authorityDistinguishable ? NEUTRAL_AUTHORITY_REASON_IDS.indistinguishable : null;
  const neutralAuthorityApplied = neutralAuthorityReasonId !== null;
  const projectedAuthority = neutralAuthorityApplied ? "factual" : (ranked[0]?.authority ?? "factual");
  const typedProgramBehaviorRequirementIds = [...new Set((input.typedProgramBehaviorRequirementIds ?? []).filter(id => typeof id === "string" && id.trim()))];
  const sourceAuthority = sourceObservedRequestAuthority(input.sourceRequestFrame);
  // A source example can resolve neutral intent or corroborate measured intent, but cannot reverse it.
  const observedAuthority = sourceAuthority && (neutralAuthorityApplied
    || scores[sourceAuthority.authority] >= scores[projectedAuthority]) ? sourceAuthority : undefined;
  const computation=input.verifiedComputation;
  const computationAuthority=computation&&sourceComputationResultVerified(computation.result,computation.requestText,createHasher())?"reasoned":undefined;
  const qa = input.verifiedContextualQa;
  const contextualQaAuthority = qa && contextualQaBindingVerified({ ...qa, hasher: createHasher() }) ? "factual" : undefined;
  // A verified task effect does not downgrade an independently established program product to action authority.
  const capabilityAuthority = input.verifiedCapability && !typedProgramBehaviorRequirementIds.length
    && capabilityBindingVerified(input.verifiedCapability.binding, input.verifiedCapability.requestText) ? "action" : undefined;
  const requestedAuthority = input.explicitAuthority
    ?? (capabilityAuthority ?? computationAuthority ?? (typedProgramBehaviorRequirementIds.length ? "program" : contextualQaAuthority ?? observedAuthority?.authority ?? projectedAuthority));
  const scoreMargin = neutralAuthorityApplied
    ? 0
    : clamp01((ranked[0]?.score ?? 0) - (ranked[1]?.score ?? 0));
  const trace = toJsonValue({
    schema: "scce.requested_authority.requirement_projection.v2",
    requestedAuthority,
    selectedAuthority: requestedAuthority,
    projectedAuthority,
    explicitOverride: Boolean(input.explicitAuthority),
    source: "turn_requirement_field",
    selectionSource: input.explicitAuthority
      ? "explicit_authority"
      : capabilityAuthority ? "source_owned_capability_construction"
      : computationAuthority
        ? "source_owned_computation"
        : typedProgramBehaviorRequirementIds.length
        ? "typed_owner_behavior_contract"
        : contextualQaAuthority ? "source_owned_contextual_qa"
        : observedAuthority ? "source_observed_request_construction" : "turn_requirement_field",
    sourceObservedRequestAuthority: sourceAuthority ?? null,
    sourceObservedRequestAuthorityAccepted: Boolean(observedAuthority),
    sourceComputationPatternIds: computationAuthority?computation!.result.patternIds:[],
    contextualQaPatternIds: contextualQaAuthority ? qa!.result.patternIds : [],
    typedProgramBehaviorRequirementIds,
    lexicalRouterUsed: false,
    scoreReliability: "uncalibrated_bootstrap",
    scoreSemantics: "bounded_routing_energy_not_probability",
    authoritySignalPresent,
    contributionPresent,
    neutralFloorApplied: !contributionPresent,
    authorityEvidenceMagnitude,
    authorityScoreSpread,
    authorityDistinguishable,
    neutralAuthorityApplied,
    neutralAuthorityReasonId,
    scores,
    scoreMargin,
    requirementConfidence: requirements.confidence,
    equationId: "equation.requested_authority.requirement_prototype_projection.v1"
  });
  return {
    schema: "scce.requested_authority.requirement_projection.v2",
    requestedAuthority,
    selectedAuthority: requestedAuthority,
    projectedAuthority,
    explicitOverride: Boolean(input.explicitAuthority),
    scores,
    scoreMargin,
    contributionPresent,
    authorityEvidenceMagnitude,
    authorityScoreSpread,
    authorityDistinguishable,
    trace
  };
}

/**
 * A projected authority can only initiate a physical lane when its matching
 * cognitive operator is active. This checks typed state, never request text.
 */
export function operationalAuthorityForProjection(input: {
  projection: RequestAuthorityProjection;
  activeOperatorIds: readonly CognitiveOperatorId[];
}): RequestedAuthority {
  const active = new Set(input.activeOperatorIds);
  const eligible = (authority: RequestedAuthority): boolean => authority !== "program"
    ? authority !== "action" || active.has(COGNITIVE_OPERATOR_IDS.actionPlanning)
    : active.has(COGNITIVE_OPERATOR_IDS.programPlanning);
  if (eligible(input.projection.requestedAuthority)) return input.projection.requestedAuthority;
  // Scores that separate nothing may not pick the substitute by id ordering either.
  if (!input.projection.authorityDistinguishable) return "factual";
  return REQUESTED_AUTHORITY_IDS
    .filter(eligible)
    .map(authority => ({ authority, score: input.projection.scores[authority] }))
    .sort((left, right) => right.score - left.score || left.authority.localeCompare(right.authority))[0]?.authority
    ?? "reasoned";
}

/** Shared dialogue contribution used before graph/outcome support is available. */
export function requestOperatorDialogueSupport(requirements: TurnRequirementField): OperatorSupportMap {
  return {
    [COGNITIVE_OPERATOR_IDS.dialogueContinuation]: Math.max(-1, Math.min(1, requirements.dialogueDependence * calibrated("request_authority.dialogue_continuation_scale"))),
    [COGNITIVE_OPERATOR_IDS.clarification]: Math.max(-1, Math.min(1, (1 - requirements.confidence) * calibrated("request_authority.clarification_uncertainty_scale")))
  };
}

export function requestOperatorGraphSupport(input: {
  graph: GraphSlice;
  evidence: readonly EvidenceSpan[];
  field: FieldState;
}): OperatorSupportMap {
  return evaluateRequestGraphSupport(input).support;
}

export function evaluateRequestGraphSupport(input: {
  graph: GraphSlice;
  evidence: readonly EvidenceSpan[];
  field: FieldState;
}): { summary: RequestGraphSupportSummary; support: OperatorSupportMap } {
  const summary = summarizeRequestGraphSupport(input.graph, input.evidence);
  const graphMass = clamp01(Math.log2(1 + summary.graphObjectIds.length) / calibrated("request_authority.graph_edge_log_scale"));
  const evidenceMass = clamp01(Math.log2(1 + summary.evidenceIds.length) / calibrated("request_authority.evidence_log_scale"));
  const causalMass = clamp01(mean(input.field.causalMass.slice(0, calibrated("request_authority.causal_mass_sample_limit")).map(row => row.mass)));
  const sourceCount = summary.sourceFamilyIds.length;
  return { summary, support: {
    [COGNITIVE_OPERATOR_IDS.evidenceActivation]: evidenceMass,
    [COGNITIVE_OPERATOR_IDS.graphPropagation]: graphMass,
    [COGNITIVE_OPERATOR_IDS.sourceSynthesis]: sourceCount >= calibrated("request_authority.source_synthesis_threshold") ? Math.min(1, sourceCount / calibrated("request_authority.source_synthesis_divisor")) : 0,
    [COGNITIVE_OPERATOR_IDS.relationComposition]: summary.compositionObjectIds.length >= calibrated("request_authority.relation_composition_edge_threshold")
      ? clamp01(Math.log2(1 + summary.compositionObjectIds.length) / calibrated("request_authority.graph_edge_log_scale")) : 0,
    [COGNITIVE_OPERATOR_IDS.semanticProof]: evidenceMass,
    [COGNITIVE_OPERATOR_IDS.temporalAnalysis]: clamp01(Math.log2(1 + summary.temporalObjectIds.length) / calibrated("request_authority.graph_edge_log_scale")),
    [COGNITIVE_OPERATOR_IDS.causalAnalysis]: causalMass
  } };
}

export interface RequestGraphSupportSummary {
  objects: Array<{ id: string; memberNodeIds: string[]; evidenceIds: string[] }>;
  graphObjectIds: string[];
  temporalObjectIds: string[];
  compositionObjectIds: string[];
  evidenceIds: string[];
  sourceFamilyIds: string[];
  graphEvidenceIds: string[];
  graphSourceFamilyIds: string[];
}

/** Structural applicability signals for operators, never a proof or a change of request authority. */
export function summarizeRequestGraphSupport(graph: GraphSlice, evidence: readonly EvidenceSpan[]): RequestGraphSupportSummary {
  const admittedEvidence = new Set(evidence.map(span => String(span.id)));
  const canonicalHyperedgeIds = new Set(graph.hyperedges.map(edge => String(edge.id)));
  const objects = new Map<string, { members: Set<string>; temporal: boolean; evidenceIds: Set<string> }>();
  const graphEvidence = new Set<string>();
  const hasEvidence = (ids: readonly string[]) => ids.some(id => admittedEvidence.has(String(id)));
  const recordEvidence = (ids: readonly string[]) => { for (const id of ids) if (admittedEvidence.has(String(id))) graphEvidence.add(String(id)); };
  const knownTime = (scope: Parameters<typeof isKnownGraphTemporalScope>[0]) =>
    isKnownGraphTemporalScope(scope) && Number.isFinite(scope.validFrom)
      && (scope.validTo === undefined || Number.isFinite(scope.validTo) && scope.validTo >= scope.validFrom);
  for (const edge of graph.hyperedges) {
    const evidenceIds = [...edge.evidenceIds, ...edge.participantPorts
      .filter(port => port.realization === "observed").flatMap(port => port.evidenceIds)];
    if (!hasEvidence(evidenceIds)) continue;
    recordEvidence(evidenceIds);
    objects.set(String(edge.id), {
      members: new Set(edge.participantPorts.filter(port => port.realization === "observed" && port.nodeId !== null).map(port => String(port.nodeId))),
      evidenceIds: new Set(evidenceIds.filter(id => admittedEvidence.has(String(id))).map(String)),
      temporal: knownTime(graphTemporalScope(edge))
    });
  }
  for (const edge of graph.edges) {
    if (!hasEvidence(edge.evidenceIds)) continue;
    if (isTypedParticipantIncidenceEdge(edge)) {
      const metadata = edge.metadata as Record<string, JsonValue>;
      const parent = metadata.hyperedgeId;
      if (typeof parent !== "string") continue;
      // The incidence projection is another view of the same hyperedge, not another independent relation.
      if (canonicalHyperedgeIds.has(parent)) continue;
      recordEvidence(edge.evidenceIds);
      const group = objects.get(parent) ?? { members: new Set<string>(), temporal: false, evidenceIds: new Set<string>() };
      group.members.add(String(edge.target));
      for (const id of edge.evidenceIds) if (admittedEvidence.has(String(id))) group.evidenceIds.add(String(id));
      group.temporal ||= knownTime(edge.temporalScope);
      objects.set(parent, group);
    } else {
      recordEvidence(edge.evidenceIds);
      objects.set(String(edge.id), { members: new Set([String(edge.source), String(edge.target)]), temporal: knownTime(edge.temporalScope), evidenceIds: new Set(edge.evidenceIds.filter(id => admittedEvidence.has(String(id))).map(String)) });
    }
  }
  const byMember = new Map<string, string[]>();
  for (const [id, object] of objects) {
    if (object.members.size < 2) continue;
    for (const member of object.members) {
      const bucket = byMember.get(member) ?? [];
      bucket.push(id);
      byMember.set(member, bucket);
    }
  }
  const composable = new Set<string>();
  const memberSignatures = new Map([...objects].map(([id, object]) => [id, JSON.stringify([...object.members].sort())]));
  for (const ids of byMember.values()) {
    if (ids.length < 2) continue;
    // Repeated witnesses of the same participant set do not create a relational join.
    const participantSets = new Set(ids.map(id => memberSignatures.get(id)!));
    if (participantSets.size < 2) continue;
    for (const id of ids) composable.add(id);
  }
  return {
    objects: [...objects].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, object]) => ({ id, memberNodeIds: [...object.members].sort(), evidenceIds: [...object.evidenceIds].sort() })),
    graphObjectIds: [...objects.keys()].sort(),
    temporalObjectIds: [...objects].filter(([, object]) => object.temporal).map(([id]) => id).sort(),
    compositionObjectIds: [...composable].sort(),
    evidenceIds: [...admittedEvidence].sort(),
    sourceFamilyIds: [...new Set(evidence.map(evidenceSourceFamilyId))].sort(),
    graphEvidenceIds: [...graphEvidence].sort(),
    graphSourceFamilyIds: [...new Set(evidence.filter(span => graphEvidence.has(String(span.id))).map(evidenceSourceFamilyId))].sort()
  };
}

export interface ExplicitAuthorityRequirementsInput {
  requestText: string;
  authority?: RequestedAuthority;
  sourceId?: string;
}

/**
 * Converts an explicit structured authority into the same requirement field
 * inputs used by learned frames. It does not inspect request surface text.
 */
export function explicitAuthorityRequirements(input: ExplicitAuthorityRequirementsInput): ExplicitTurnRequirement[] {
  const authority = input.authority;
  if (!authority) return [];
  const values: Partial<Record<TurnRequirementDimension, number>> =
    authority === "creative" ? { noveltyDemand: 0.96, inferentialDepth: 0.62, uncertaintyTolerance: 0.74 }
      : authority === "translation" ? { semanticPreservation: 0.97, surfaceTransformation: 0.96, audienceAdaptation: 0.64 }
        : authority === "program" ? { executableArtifactDemand: 0.96, inferentialDepth: 0.72, formatConstraintStrength: 0.62 }
          : authority === "action" ? { actionCommitment: 0.97, executableArtifactDemand: 0.72 }
            : authority === "reasoned" ? { inferentialDepth: 0.9, externalTruthAuthority: 0.62, uncertaintyTolerance: 0.46 }
              : { externalTruthAuthority: 0.92, sourceDependence: 0.82, uncertaintyTolerance: 0.34 };
  const sourceId = input.sourceId ?? "structured_request.authority";
  const charEnd = [...input.requestText].length;
  return Object.entries(values).flatMap(([dimension, value]) => {
    if (!isTurnRequirementDimension(dimension) || value === undefined) return [];
    return [{
      id: `requirement.structured_authority.${authority}.${dimension}.v1`,
      dimension,
      value,
      confidence: 1,
      polarity: "required" as const,
      status: "explicit" as const,
      span: { charStart: 0, charEnd },
      semanticRoleId: "role.request.authority.v1",
      learnedFrameOrPatternId: `pattern.structured_authority.${authority}.v1`,
      sourceActivationId: "activation.structured_api.authority.v1",
      trace: toJsonValue({ source: sourceId, authority })
    }];
  });
}

function isTurnRequirementDimension(value: string): value is TurnRequirementDimension {
  return (TURN_REQUIREMENT_DIMENSIONS as readonly string[]).includes(value);
}

export function activeRequestOperatorIds(
  operators: readonly { operatorId: CognitiveOperatorId; active: boolean }[]
): CognitiveOperatorId[] {
  return operators.filter(row => row.active).map(row => row.operatorId);
}
