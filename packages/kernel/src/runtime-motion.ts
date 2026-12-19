// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { type CandidateField, type CandidateSurface } from "./candidate.js";
import { prepareCommitmentInventory, candidateCommitmentsLicensed, type CommitmentEvidenceText } from "./candidate-commitment-inventory.js";
import { candidateCompatibleWithAuthority } from "./request-authority.js";
import { type DialogueState } from "./dialogue-pragmatics.js";
import { jsonRecord, kernelNumber, kernelString, kernelStringArray, namedSubjectAnchors, normalizePriorKey, uniqueKernelStrings } from "./kernel-answer-primitives.js";
import type { ConversationTurnSurface } from "./language-construction.js";
import type { LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import { cognitiveTopicForRequest } from "./learned-graph-prior-runtime.js";
import { type InventionConstruct } from "./prediction.js";
import { anchorSymbolUnits, redactSecrets, toJsonValue } from "./primitives.js";
import { graphNodePriorClass, isLearnedPriorClass } from "./proof-boundary.js";
import { collapseSurfaceWhitespace, ensureSurfaceSentence as ensureUnicodeSurfaceSentence, surfaceWords } from "./surface-linguistics.js";
import {
  type TurnRequirementField
} from "./turn-requirements.js";
import type {
  ConstructGraph,
  EvidenceSpan,
  FieldState,
  GraphSlice,
  JsonValue,
  RequestedAuthority
} from "./types.js";



export type RuntimeReplanTrigger = "authority_family_unavailable" | "coherence_support_failure";


/**
 * A bounded, content-addressed fingerprint of one candidate the judge
 * rejected in an attempt that then triggered a replan -- carried forward
 * across the replan's recursive turn() call so the next attempt can
 * recognize when it has regenerated the *same* hypothesis (by kind +
 * normalized-answer-text hash) with better evidence behind it this time,
 * rather than treating every attempt as a blank slate. This is real
 * across-attempt memory, not a fabricated one: it only ever records what
 * the judge actually rejected and why, and matching is exact-hash, never
 * fuzzy/guessed.
 */
export interface PriorRejectedHypothesis {
  kind: string;
  textHash: string;
  rejectionReasons: string[];
}

/**
 * A caller-supplied competing-claim search surface. The runtime deliberately
 * does not manufacture a language-specific negation/query template here;
 * interpretation and realization provide this surface upstream.
 */
export interface RuntimeAdversarialSearchRequest {
  searchKind: "counterclaim";
  querySurface: string;
  claimHash?: string;
  targetLanguageId?: string;
  intentId?: string;
  originalQueryHash?: string;
  realizationAudit?: JsonValue;
}

export interface RuntimeAdversarialSearchResult {
  searchKind: "counterclaim";
  attempted: boolean;
  querySurfaceHash?: string;
  targetLanguageId?: string;
  intentId?: string;
  claimHash?: string;
  originalQueryHash?: string;
  realizationAudit?: JsonValue;
  searchResultCount: number;
  fetchedSourceCount: number;
  ingestedSourceCount: number;
  ingestedEvidenceCount: number;
  sourceUris: string[];
  sourceLineageIds: string[];
  failures: string[];
}

export interface RuntimeAcquisitionProgress {
  phase: string;
  observedAtMonotonicMs: number;
  /** Bounded typed acquisition snapshot; this is the same field used by runtimeControl.onProgress. */
  cognition?: JsonValue;
}

export interface RuntimeReplanMotion {
  schema: "scce.runtime_motion.learn_hydrate_replan.v1";
  motionId: "motion.learn_hydrate_replan";
  guardId: string;
  attempt: 1;
  trigger: RuntimeReplanTrigger;
  requestedAuthority: RequestedAuthority;
  parentEpisodeId: string;
  queryHash: string;
  connectorConfigured: boolean;
  status: "hydrated" | "empty" | "unavailable" | "failed" | "awaiting_consent" | "refused" | "disabled_explicitly" | "held_for_review";
  /** A deployment gate (not the owner) refused network.search; `gate` names the variable. */
  disabled?: { reason: string; gate: string };
  /** Owner consent for network.search is pending on this approval plan. */
  consent?: { capabilityId: "network.search"; planId: string; granted: boolean };
  /** Fetched sources held for review when automatic source-qualified admission is disabled. */
  heldSources?: Array<{ id: string; uri: string; title: string; snippet: string }>;
  searchResultCount: number;
  fetchedSourceCount: number;
  ingestedSourceCount: number;
  ingestedEvidenceCount: number;
  sourceUris: string[];
  sourceSurfaces: string[];
  /** Bounded canonical-ingest receipt; used as retrieval seeds, never as proof or admission. */
  ingestedEvidenceIds?: string[];
  failures: string[];
  /** Bounded (top 8) rejected-candidate fingerprints from the attempt that triggered this replan. */
  priorRejectedHypotheses: PriorRejectedHypothesis[];
  /** Accepted source lineages after URI/content/dependency deduplication. */
  sourceLineageIds?: string[];
  acceptedSourceLineageCount?: number;
  duplicateSourceCount?: number;
  duplicateContentCount?: number;
  /** Coverage audit: source discovery can be incomplete without becoming fabricated evidence. */
  sourceCoverage?: { requestedLineages: number; acceptedLineages: number; searchLeadsExamined: number };
  /** Optional fifth, caller-derived competing-claim search. */
  adversarialSearch?: RuntimeAdversarialSearchResult;
}


export const RUNTIME_TERMINAL_INVENTION_POLICY_ID = "policy.runtime_motion.prior_invention_after_exhausted_acquisition.v1";


export function isTerminalNonAssertiveRuntimeMotionCandidate(candidate: CandidateSurface): boolean {
  if (candidate.kind !== "dialogue-continuation" || candidate.force !== "unknown" || candidate.evidenceIds.length > 0) return false;
  const audit = jsonRecord(candidate.audit);
  if (audit.schema !== "scce.runtime_motion_candidate.v1"
    || audit.source !== "kernel.runtime_decision_boundary"
    || audit.externalFactCertification !== false
    || audit.fakeEvidenceForbidden !== true) return false;
  const semanticFrame = jsonRecord(audit.semanticFrame);
  if (semanticFrame.frameId !== "semantic.runtime.motion.clarification.v1") return false;
  const boundaries = new Set(candidate.boundaries);
  return candidate.answer.trim().length > 0
    && boundaries.has("runtime-motion-non-assertive")
    && boundaries.has("runtime-motion-acquisition-exhausted")
    && boundaries.has("runtime-motion-no-fabricated-evidence");
}


/**
 * When a turn's force resolution is insufficient_support, the decline is the only speakable output, so an
 * evidence-free dialogue continuation — the terminal runtime-motion candidate above all — must not be
 * realized. The check is on the resolved force, not the surface shape: the motion surface is composed from
 * the request's own anchors, so shape-based echo guards exempt exactly the fragment this refuses ("What"
 * spoken back to "What is a creator?", live 2026-12-19, on a turn that had already resolved
 * insufficient_support before the mouth spoke).
 */
export function insufficientSupportSpeechRefused(candidate: CandidateSurface, assistantForce: string): boolean {
  if (assistantForce !== "insufficient_support") return false;
  return isTerminalNonAssertiveRuntimeMotionCandidate(candidate)
    || (candidate.kind === "dialogue-continuation" && candidate.evidenceIds.length === 0);
}

/** The non-assertive motion boundary: it marks a turn nothing resolved, never a selected meaning to realize. */
export function isNonAssertiveRuntimeMotionConstruct(construct: ConstructGraph): boolean {
  return construct.nodes.some(node => jsonRecord(node.metadata).schema === "scce.runtime_motion_construct.v1");
}


export function attachRuntimeDiagnosticConstruct(input: {
  construct: ConstructGraph;
  enabled: boolean;
  requestText: string;
  brainMarker: JsonValue;
  hasher: { digestHex(input: string | Uint8Array): string };
  locale?: string;
}): ConstructGraph {
  if (!input.enabled) return input.construct;
  const marker = jsonRecord(input.brainMarker);
  const graphPriorCount = kernelNumber(marker.importedGraphPriorCount);
  const languagePriorCount = kernelNumber(marker.importedLanguagePriorCount);
  const programPriorCount = kernelNumber(marker.importedProgramPriorCount);
  const nodeId = `construct:runtime-diagnostic:${input.hasher.digestHex(input.requestText).slice(0, 20)}`;
  const semanticFacts = runtimeDiagnosticSemanticFacts({ graphPriorCount, languagePriorCount, programPriorCount });
  return {
    ...input.construct,
    nodes: [
      ...input.construct.nodes.filter(node => node.kind !== "construct:runtime_diagnostic"),
      {
        id: nodeId,
        kind: "construct:runtime_diagnostic",
        label: "construct.runtime_diagnostic",
        metadata: toJsonValue({
           schema: "scce.runtime_diagnostic_construct.v1",
           semanticFacts,
           forceId: "output.force.import_bound",
          priorCounts: {
            graphPriorCount,
            languagePriorCount,
            programPriorCount
          },
          runtimeBoundary: "learned_priors_are_speakable_not_certifying",
          requestedCorrection: "do_not_bind_system_questions_to_world_graph_subjects"
        })
      }
    ],
    edges: [
      ...input.construct.edges,
      { source: nodeId, target: input.construct.nodes[0]?.id ?? "request", relation: "explains_runtime_boundary", weight: 0.86 }
    ]
  };
}


export function attachRuntimeMotionConstruct(input: {
  construct: ConstructGraph;
  requestText: string;
  motion?: RuntimeReplanMotion;
  answerSurface?: string;
  hasher: { digestHex(input: string | Uint8Array): string };
}): ConstructGraph {
  if (!input.motion) return input.construct;
  const answerSurface = input.answerSurface?.trim()
    || runtimeMotionFocusSurface(input.requestText, [], [], { requestTurnId: `turn.request:${input.motion.queryHash}` }).surface;
  const nodeId = `construct:runtime-motion:${input.hasher.digestHex(`${input.motion.guardId}\u001f${answerSurface}`).slice(0, 20)}`;
  const removedNodeIds = new Set(input.construct.nodes.filter(node => node.kind === "construct:runtime_diagnostic").map(node => node.id));
  const semanticFacts = [
    {
      subjectId: `request:${input.motion.queryHash}`,
      relationId: "motion.requires_resolution",
      objectId: `focus:${input.hasher.digestHex(answerSurface).slice(0, 20)}`,
      sourceLabel: answerSurface
    },
    {
      subjectId: input.motion.motionId,
      relationId: "motion.acquisition_status",
      objectId: `state.acquisition.${input.motion.status}.v1`
    },
    {
      subjectId: input.motion.motionId,
      relationId: "motion.requested_authority",
      objectId: `authority.${input.motion.requestedAuthority}`
    }
  ];
  return {
    ...input.construct,
    nodes: [
      ...input.construct.nodes.filter(node => !removedNodeIds.has(node.id)),
      {
        id: nodeId,
        // The existing Mouth recognizes this construct boundary; the schema
        // distinguishes a continuation motion from a runtime diagnostic.
        kind: "construct:runtime_diagnostic",
        label: input.motion.motionId,
        metadata: toJsonValue({
          schema: "scce.runtime_motion_construct.v1",
          motionId: input.motion.motionId,
          answerSurface,
          semanticFacts,
          semanticFrame: {
            frameId: "semantic.runtime.motion.clarification.v1",
            roleBindings: {
              focusId: semanticFacts[0]?.objectId ?? null,
              authorityId: `authority.${input.motion.requestedAuthority}`,
              acquisitionStateId: `state.acquisition.${input.motion.status}.v1`
            },
            stateIds: ["state.dialogue.slot_resolution.pending.v1"]
          },
          forceId: "output.force.non_assertive_clarification",
          runtimeBoundary: "motion.learn_hydrate_replan.exhausted",
          evidenceIds: [],
          fakeEvidenceForbidden: true,
          motion: input.motion
        })
      }
    ],
    edges: [
      ...input.construct.edges.filter(edge => !removedNodeIds.has(edge.source) && !removedNodeIds.has(edge.target)),
      { source: nodeId, target: input.construct.nodes.find(node => !removedNodeIds.has(node.id))?.id ?? "request", relation: "realizes_runtime_motion", weight: 1 }
    ]
  };
}


export function explicitRuntimeDiagnosticRequest(metadata: JsonValue | undefined): boolean {
  const record = jsonRecord(metadata);
  const control = jsonRecord(record.control);
  return record.runtimeDiagnostic === true || control.runtimeDiagnostic === true;
}


export function fastRuntimeBudgetRequested(metadata: JsonValue | undefined): boolean {
  const record = jsonRecord(metadata);
  const runtime = jsonRecord(record.runtime);
  return record.fastLocalEvidenceAnswer === true || runtime.fastLocalEvidenceAnswer === true;
}


/**
 * The real, explicitly requested conversation id for this turn, as
 * resolved server-side (`routes.ts`'s `dialogueConversationId`) and
 * threaded through `metadata.dialogue.conversationId`. Distinct from
 * `previousDialogueStateFromMetadata`'s `conversationId`: that one only
 * exists once a conversation already has a persisted prior turn, so a
 * conversation's very first turn has no `previousState` to carry it and
 * previously fell back to the shared `"conversation.default"` id instead
 * of the caller's real requested one -- this is the fix for that gap.
 */
export function requestedConversationIdFromMetadata(metadata: JsonValue | undefined): string | undefined {
  const record = jsonRecord(metadata);
  const dialogue = jsonRecord(record.dialogue);
  const conversationId = typeof dialogue.conversationId === "string" ? dialogue.conversationId.trim() : undefined;
  return conversationId || undefined;
}

export function previousDialogueStateFromMetadata(metadata: JsonValue | undefined): DialogueState | undefined {
  const record = jsonRecord(metadata);
  const dialogue = jsonRecord(record.dialogue);
  const state = jsonRecord(dialogue.previousState ?? record.previousDialogueState);
  const profile = jsonRecord(state.userStyleProfile);
  if (
    typeof state.conversationId !== "string"
    || typeof state.turnId !== "string"
    || typeof state.currentIntentId !== "string"
    || !Array.isArray(state.unresolvedSlots)
    || !Array.isArray(state.establishedFacts)
    || !Array.isArray(state.rejectedAssumptions)
    || !Array.isArray(state.interactionFeatures)
    || !Array.isArray(state.interactionSignals)
    || !Array.isArray(state.continuityLinks)
    || profile.schema !== "scce.dialogue.policy_profile.v1"
  ) return undefined;
  return state as unknown as DialogueState;
}


 function runtimeDiagnosticSemanticFacts(input: { graphPriorCount: number; languagePriorCount: number; programPriorCount: number }) {
  return [
    { subjectId: "runtime.scce", relationId: "runtime.routes_through", objectId: "component.kernel", ordinal: 1 },
    { subjectId: "runtime.scce", relationId: "runtime.routes_through", objectId: "component.graph_memory", ordinal: 2 },
    { subjectId: "runtime.scce", relationId: "runtime.routes_through", objectId: "component.mouth", ordinal: 3 },
    { subjectId: "runtime.scce", relationId: "runtime.prior_count", objectId: "prior.graph", value: input.graphPriorCount },
    { subjectId: "runtime.scce", relationId: "runtime.prior_count", objectId: "prior.language", value: input.languagePriorCount },
    { subjectId: "runtime.scce", relationId: "runtime.prior_count", objectId: "prior.program", value: input.programPriorCount }
  ];
}


export function uniqueInventionConstructs(rows: readonly InventionConstruct[]): InventionConstruct[] {
  const byId = new Map<string, InventionConstruct>();
  for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
  return [...byId.values()];
}


export function runtimeTerminalInventionPriorContext(input: {
  graph: GraphSlice;
  field: FieldState;
  languageMemoryState: LanguageMemoryRuntimeState;
  requirementField: TurnRequirementField;
}): { graph: GraphSlice; languageMemoryState: LanguageMemoryRuntimeState; eligiblePriorIds: ReadonlySet<string> } | undefined {
  const activeNodeIds = new Set(input.field.active.map(row => String(row.nodeId)));
  const graphNodes = input.graph.nodes.filter(node => activeNodeIds.has(String(node.id)) && isLearnedPriorClass(graphNodePriorClass(node)));
  const graphNodeIds = new Set(graphNodes.map(node => String(node.id)));
  const graphEdges = input.graph.edges.filter(edge => graphNodeIds.has(String(edge.source)) && graphNodeIds.has(String(edge.target)));
  const activeLanguageIds = new Set([
    ...input.requirementField.activatedFrameIds,
    ...input.requirementField.activatedPatternIds,
    ...input.requirementField.activatedPhraseUnitIds
  ]);
  const importedUnits = input.languageMemoryState.importedUnits.filter(row => activeLanguageIds.has(row.id));
  const importedPatterns = input.languageMemoryState.importedPatterns.filter(row => activeLanguageIds.has(row.id));
  const importedSemanticFrames = input.languageMemoryState.importedSemanticFrames.filter(row => activeLanguageIds.has(row.id));
  const eligiblePriorIds = new Set([
    ...graphNodeIds,
    ...importedUnits.map(row => row.id),
    ...importedPatterns.map(row => row.id),
    ...importedSemanticFrames.map(row => row.id)
  ]);
  if (!eligiblePriorIds.size) return undefined;
  return {
    graph: {
      ...input.graph,
      nodes: graphNodes,
      edges: graphEdges,
      hyperedges: []
    },
    languageMemoryState: {
      ...input.languageMemoryState,
      importedUnits,
      importedPatterns,
      importedObservations: [],
      importedSemanticFrames,
      importedLanguagePriorCount: importedUnits.length + importedPatterns.length + importedSemanticFrames.length
    },
    eligiblePriorIds
  };
}


export function runtimeTerminalInventionIsAdmissible(input: {
  invention: InventionConstruct;
  requestText: string;
  eligiblePriorIds: ReadonlySet<string>;
}): boolean {
  if (input.invention.proofStatusId !== "proof.status.generated_not_evidence" || input.invention.basisEvidenceIds.length) return false;
  const trace = jsonRecord(input.invention.trace);
  const selectedPriorIds = [
    ...kernelStringArray(trace.selectedGraphNodeIds),
    ...kernelStringArray(trace.selectedLanguagePriorIds)
  ];
  if (!selectedPriorIds.some(id => input.eligiblePriorIds.has(id))) return false;
  if (kernelNumber(trace.unsupportedFactualAssertion) > 0 || kernelNumber(trace.risk) > 0.66) return false;
  const proposalRealization = jsonRecord(trace.proposalRealization);
  const repetitionPenalty = kernelNumber(proposalRealization.repetitionPenalty, Number.POSITIVE_INFINITY);
  if (proposalRealization.path !== "learned_continuation") return false;
  if (!kernelStringArray(proposalRealization.sourcePieceIds).length) return false;
  if (repetitionPenalty < 0 || repetitionPenalty >= 0.5) return false;
  const claimBasis = Array.isArray(trace.claimBasis) ? trace.claimBasis.map(row => jsonRecord(row)) : [];
  if (!claimBasis.some(row => row.kind === "invention" && row.force === "invented")) return false;
  if (claimBasis.some(row => row.kind === "factual_premise" || kernelStringArray(row.evidenceIds).length > 0)) return false;
  const requestUnits = new Set(surfaceWords(input.requestText).map(unit => unit.toLocaleLowerCase()));
  const proposalUnits = uniqueKernelStrings(surfaceWords(input.invention.proposalSurface).map(unit => unit.toLocaleLowerCase()));
  const novelUnits = proposalUnits.filter(unit => !requestUnits.has(unit));
  const normalizedRequest = uniqueKernelStrings([...requestUnits]).join(" ");
  const normalizedProposal = proposalUnits.join(" ");
  return proposalUnits.length >= 4 && novelUnits.length >= 2 && normalizedProposal !== normalizedRequest;
}


export function runtimeCandidateReplanTrigger(
  field: CandidateField,
  authority: RequestedAuthority,
  evidence: readonly EvidenceSpan[]
): RuntimeReplanTrigger | undefined {
  // This triggers one bounded acquisition attempt (learnHydrateReplan),
  // never a hard rejection -- trying to find a real citation before
  // answering is a helpful action, not evidence-gating. When acquisition
  // is exhausted (inheritedRuntimeMotion already set), the turn still
  // proceeds to a real, honestly-uncited answer (verified: this is
  // exactly what kernel-local-evidence-anchor.test.ts's "keeps the
  // empty-memory acquisition floor non-assertive" and "does not escalate
  // an irrelevant semantic prior into creative output" already assert and
  // require -- removing this trigger broke both by skipping the
  // acquisition attempt those tests depend on).
  if (field.candidates.length === 0) return "authority_family_unavailable";
  if (authority !== "factual" && authority !== "reasoned") return undefined;
  // field is no longer authority-filtered (candidates of every kind
  // compete in the judge now) -- but this heuristic is specifically
  // asking "is there a good enough factual/reasoned candidate", so it
  // still needs to look only at the candidates that kind of authority
  // would actually produce, or an unrelated candidate's nonzero
  // support/evidence (e.g. a creative one) could mask a genuine absence
  // of real factual support.
  const relevant = field.candidates.filter(candidate => candidateCompatibleWithAuthority(candidate, authority));
  const hasEvidenceRoute = evidence.length > 0 || relevant.some(candidate => candidate.evidenceIds.length > 0);
  const hasSemanticSurface = relevant.some(candidate => candidate.answer.trim().length > 0);
  const support = Math.max(0, ...relevant.map(candidate => candidate.scores.support));
  return !hasSemanticSurface || !hasEvidenceRoute && support < 0.18
    ? "coherence_support_failure"
    : undefined;
}


export function runtimeMotionCandidateField(input: {
  base: CandidateField;
  requestText: string;
  authority: RequestedAuthority;
  motion: RuntimeReplanMotion;
  inventionCandidate?: CandidateSurface;
  unresolvedSlots?: readonly string[];
  learnedLanguageFrameIds?: readonly string[];
  /** Ranked source anchors already derived by the turn; keeps surface realization from reparsing request text. */
  focusAnchors?: readonly string[];
  /** Prior turns of this conversation, admitted evidence and the resident language: the surface's licence sources. */
  conversationTurns?: readonly ConversationTurnSurface[];
  evidenceTexts?: readonly CommitmentEvidenceText[];
  closedClass?: readonly string[];
  hasher: { digestHex(input: string | Uint8Array): string };
}): CandidateField {
  if (input.inventionCandidate?.kind === "creative-candidate" && input.inventionCandidate.force === "invented" && input.inventionCandidate.evidenceIds.length === 0) {
    const priorAudit = jsonRecord(input.base.audit);
    const candidateAudit = jsonRecord(input.inventionCandidate.audit);
    const constructId = kernelString(candidateAudit.constructId);
    const candidate: CandidateSurface = {
      ...input.inventionCandidate,
      id: `runtime-motion:${input.motion.guardId}:${input.inventionCandidate.id}`,
      evidenceIds: [],
      constructIds: uniqueKernelStrings([...(input.inventionCandidate.constructIds ?? []), ...(constructId ? [constructId] : [])]),
      claimBases: ["invented"],
      boundaries: uniqueKernelStrings([
        ...input.inventionCandidate.boundaries,
        "runtime-motion-acquisition-exhausted",
        "runtime-motion-prior-conditioned-invention",
        "runtime-motion-no-fabricated-evidence"
      ]),
      audit: toJsonValue({
        ...candidateAudit,
        schema: "scce.runtime_motion_invention_candidate.v1",
        runtimeMotion: input.motion,
        runtimePolicyId: RUNTIME_TERMINAL_INVENTION_POLICY_ID,
        requestedAuthority: input.authority,
        claimBases: ["invented"],
        externalFactCertification: false,
        generatedMaterialUsesEvidenceAsAuthority: false,
        fakeEvidenceForbidden: true
      })
    };
    return {
      ...input.base,
      candidates: [candidate],
      surfaceMass: [{ candidateId: candidate.id, mass: 1, reason: "runtime prior-conditioned invention" }],
      scoreTrace: candidate.scoreTrace ?? [],
      audit: toJsonValue({
        ...priorAudit,
        runtimeMotion: input.motion,
        runtimeMotionCandidate: candidate.audit,
        authorityAdmission: {
          schema: "scce.requested_authority.candidate_admission.v1",
          authority: input.authority,
          authorityUnavailable: input.base.candidates.length === 0,
          admittedCandidateIds: [candidate.id],
          continuationCandidateIds: [candidate.id],
          fallbackToGeneratedField: false,
          unrelatedAuthorityFallback: false,
          inventedTerminalContinuation: true,
          runtimePolicyId: RUNTIME_TERMINAL_INVENTION_POLICY_ID
        }
      })
    };
  }
  const focus = runtimeMotionFocusSurface(
    input.requestText,
    input.unresolvedSlots,
    input.focusAnchors,
    {
      requestTurnId: `turn.request:${input.motion.queryHash}`,
      ...(input.conversationTurns ? { conversationTurns: input.conversationTurns } : {}),
      ...(input.evidenceTexts ? { evidenceTexts: input.evidenceTexts } : {}),
      ...(input.closedClass ? { closedClass: input.closedClass } : {})
    }
  );
  const answer = focus.surface;
  if (!answer.trim()) {
    // Nothing the turn holds licensed any component; there is no surface to offer, and none is invented.
    const refusedAudit = jsonRecord(input.base.audit);
    return {
      ...input.base,
      audit: toJsonValue({
        ...refusedAudit,
        runtimeMotion: input.motion,
        runtimeMotionSurfaceRefused: focus.audit
      })
    };
  }
  const focusId = `focus:${input.hasher.digestHex(answer).slice(0, 20)}`;
  const unresolvedSlotIds = uniqueKernelStrings((input.unresolvedSlots ?? []).filter(Boolean)).slice(0, 12);
  const learnedLanguageFrameIds = uniqueKernelStrings((input.learnedLanguageFrameIds ?? []).filter(Boolean)).slice(0, 24);
  const candidate: CandidateSurface = {
    id: `runtime-motion:${input.motion.guardId}`,
    kind: "dialogue-continuation",
    answer,
    force: "unknown",
    evidenceIds: [],
    scores: {
      support: 0,
      contradiction: 0,
      faithfulness: 1,
      alphaPressure: 0,
      actionability: 0.48,
      evidenceCoverage: 0,
      novelty: 0,
      realizability: 1,
      usefulness: 0.68,
      risk: 0,
      unsupportedFactualAssertion: 0
    },
    constructIds: [],
    claimBases: [],
    satisfiedRequirementIds: [],
    missedRequirementIds: unresolvedSlotIds,
    boundaries: [
      "runtime-motion-non-assertive",
      "runtime-motion-acquisition-exhausted",
      "runtime-motion-no-fabricated-evidence"
    ],
    audit: toJsonValue({
      schema: "scce.runtime_motion_candidate.v1",
      source: "kernel.runtime_decision_boundary",
      motion: input.motion,
      semanticFrame: {
        frameId: "semantic.runtime.motion.clarification.v1",
        roleBindings: {
          focusId,
          requestedAuthorityId: `authority.${input.authority}`,
          unresolvedSlotIds,
          learnedLanguageFrameIds
        },
        stateIds: ["state.dialogue.slot_resolution.pending.v1"]
      },
      surfaceBasis: {
        source: "request_and_dialogue_slots",
        requestHash: input.motion.queryHash,
        unresolvedSlotIds,
        learnedLanguageFrameIds,
        licenceAudit: focus.audit
      },
      externalFactCertification: false,
      fakeEvidenceForbidden: true
    })
  };
  const priorAudit = jsonRecord(input.base.audit);
  const authorityAdmission = input.base.authorityAdmission ? {
    ...input.base.authorityAdmission,
    compatibleCandidateIds: uniqueKernelStrings([...input.base.authorityAdmission.compatibleCandidateIds, candidate.id]),
    admittedCandidateIds: uniqueKernelStrings([...input.base.authorityAdmission.admittedCandidateIds, candidate.id])
  } : undefined;
  return {
    ...input.base,
    // Add the runtime-motion continuation as one more option for the judge
    // to weigh, rather than replacing input.base.candidates outright: a
    // completed (or unavailable/failed) acquisition attempt is context for
    // this replan, not a reason to discard a candidate the field already
    // has that the judge might correctly still prefer -- exactly what the
    // comment above this function already says should happen, which the
    // candidates:[candidate] replacement this replaced did not actually do
    // (judge.select only ever saw this returned field, never the base one).
    candidates: [...input.base.candidates, candidate],
    ...(authorityAdmission ? { authorityAdmission } : {}),
    surfaceMass: [...input.base.surfaceMass, { candidateId: candidate.id, mass: 1, reason: "runtime motion continuation" }],
    audit: toJsonValue({
      ...priorAudit,
      runtimeMotion: input.motion,
      runtimeMotionCandidate: candidate.audit,
      authorityAdmission: {
        schema: "scce.requested_authority.candidate_admission.v1",
        authority: input.authority,
        authorityUnavailable: input.base.candidates.length === 0,
        admittedCandidateIds: authorityAdmission?.admittedCandidateIds ?? [...input.base.candidates.map(row => row.id), candidate.id],
        ...(authorityAdmission ? { compatibleCandidateIds: authorityAdmission.compatibleCandidateIds } : {}),
        continuationCandidateIds: [candidate.id],
        fallbackToGeneratedField: false,
        unrelatedAuthorityFallback: false
      }
    })
  };
}


/** What the turn holds that may license a unit of this surface. Nothing else may reach the user through it. */
export interface RuntimeMotionLicensingMaterial {
  /** Turn id for the request now being answered; its own span licenses its own words. */
  requestTurnId: string;
  conversationTurns?: readonly ConversationTurnSurface[];
  evidenceTexts?: readonly CommitmentEvidenceText[];
  /** The learned closed class of the language and corpus role this turn speaks in. */
  closedClass?: readonly string[];
}

export interface RuntimeMotionSurfaceLicenceAudit extends Record<string, JsonValue> {
  schema: "scce.runtime_motion.surface_licence_audit.v1";
  componentCount: number;
  admittedComponentCount: number;
  refusedComponents: string[];
  refusedUnits: string[];
  authorityIds: string[];
  focusBasis: RuntimeMotionFocusBasis;
  focusAnchor: string;
  focusDroppedContentUnits: string[];
}

/**
 * How the focus anchor was chosen. `closed_class_unmeasured` is not a decision: with no measured scaffolding class
 * there is no discriminativeness to rank by, and the anchor enumeration's own order is all the turn knows.
 */
export type RuntimeMotionFocusBasis = "discriminative_residue" | "closed_class_unmeasured";

export interface RuntimeMotionFocusSelection {
  anchor: string | undefined;
  basis: RuntimeMotionFocusBasis;
  /** Request content units this focus drops that another available anchor kept. Empty is the contract holding. */
  droppedContentUnits: string[];
}

/**
 * Collapse the turn's ranked source anchors to the one unresolved focus the motion may name.
 *
 * The anchor list is an enumeration of overlapping windows, not a discriminativeness ranking, so taking its last
 * element abstracted "What did Einstein discover?" to `did einstein`: it kept the scaffolding unit and destroyed
 * `discover`, the request's other content unit, which `einstein discover` -- present in the same list -- retained.
 * Composition may summarize common structure and may not eliminate a salient identity-bearing residue, so the focus
 * is the anchor that keeps the most of the request's measured content and carries the least scaffolding with it.
 */
export function runtimeMotionFocusAnchor(
  requestText: string,
  focusAnchors: readonly string[],
  closedClass: readonly string[] = []
): RuntimeMotionFocusSelection {
  const requestKey = normalizePriorKey(requestText);
  const candidates = uniqueKernelStrings(focusAnchors.map(normalizePriorKey).filter(anchor => anchor && anchor !== requestKey));
  const scaffolding = new Set(closedClass);
  if (!scaffolding.size || !candidates.length) {
    return { anchor: candidates.at(-1), basis: "closed_class_unmeasured", droppedContentUnits: [] };
  }
  const contentUnits = new Set(anchorSymbolUnits(requestText).filter(unit => !scaffolding.has(unit)));
  const keptUnits = (anchor: string) => anchorSymbolUnits(anchor).filter(unit => contentUnits.has(unit));
  const ranked = candidates
    .map((anchor, index) => {
      const kept = keptUnits(anchor);
      return { anchor, index, kept: kept.length, scaffolding: anchorSymbolUnits(anchor).length - kept.length };
    })
    // Equal residue leaves the enumeration's own preference for the most compact trailing window intact.
    .sort((left, right) => right.kept - left.kept || left.scaffolding - right.scaffolding || right.index - left.index);
  const chosen = ranked[0]!;
  const recoverable = new Set(candidates.flatMap(keptUnits));
  const keptByChosen = new Set(keptUnits(chosen.anchor));
  return {
    anchor: chosen.anchor,
    basis: "discriminative_residue",
    droppedContentUnits: [...recoverable].filter(unit => !keptByChosen.has(unit)).sort()
  };
}

function runtimeMotionFocusSurface(
  requestText: string,
  unresolvedSlots: readonly string[] = [],
  focusAnchors: readonly string[] = [],
  licensing: RuntimeMotionLicensingMaterial = { requestTurnId: "turn.request" }
): { surface: string; audit: RuntimeMotionSurfaceLicenceAudit } {
  // The subject the request names is what was not found: "No grounded source for: Greek goddess" named the
  // question's phrase, not Apollo (live 2026-09-10).
  // The turn has already ranked source anchors. A bounded anchor is a safer unresolved focus than the no-corpus
  // fallback, which is the request's whole content and therefore only an echo. This consumes typed turn state; it
  // does not infer question grammar or parse the request again at the Mouth boundary.
  const focusSelection = runtimeMotionFocusAnchor(requestText, focusAnchors, licensing.closedClass ?? []);
  const compactFocus = focusSelection.anchor;
  const namedSubject = compactFocus ?? namedSubjectAnchors(requestText)[0];
  const normalizedTopic = namedSubject && [...namedSubject].length >= 3 ? namedSubject : cognitiveTopicForRequest(requestText);
  const topic = requestSurfaceCase(normalizedTopic, requestText);
  const slotSurfaces = unresolvedSlots
    .map(runtimeMotionSlotSurface)
    .filter(Boolean)
    .slice(0, 3);
  const detail = uniqueKernelStrings([
    ...slotSurfaces
  ])
    .slice(0, 3);
  const boundedLead = [...topic].slice(0, 120).join("").trim();
  const boundedDetail = detail.map(value => [...value].slice(0, 80).join("").trim()).filter(Boolean);
  const components = uniqueKernelStrings([boundedLead, ...boundedDetail]).filter(Boolean);
  // The composer is where the licensing material is in hand, so the audit is here: a component is emitted only
  // when every externally meaningful unit of it is carried by the request, a conversation turn, admitted
  // evidence, or a typed slot value the turn holds. Refusal is by component, so a surviving unit stays contiguous.
  const licensed = licensedComponents(components, requestText, unresolvedSlots, licensing);
  // Licensing asks whether the turn CARRIES every unit, and the request carries all of its own, so a surface
  // built only from the request's words passes it and ships as an answer: "and Prejudice", "Eyre work", "call
  // help" (live 2026-09-16, book workload). With nothing retrieved, naming the subject back IS the honest
  // acquisition floor; with evidence in hand it is a fragment standing in for the answer that evidence holds.
  const requestUnits = new Set(anchorSymbolUnits(requestText));
  const speaks = (licensing.evidenceTexts?.length ?? 0) === 0
    || licensed.admitted.some(component => anchorSymbolUnits(component).some(unit => !requestUnits.has(unit)));
  return {
    surface: speaks ? ensureUnicodeSurfaceSentence(licensed.admitted.join(": ")) : "",
    audit: {
      schema: "scce.runtime_motion.surface_licence_audit.v1",
      componentCount: components.length,
      admittedComponentCount: speaks ? licensed.admitted.length : 0,
      refusedComponents: speaks ? licensed.refusedComponents : [...licensed.refusedComponents, ...licensed.admitted],
      refusedUnits: licensed.refusedUnits,
      authorityIds: licensed.authorityIds,
      focusBasis: focusSelection.basis,
      focusAnchor: focusSelection.anchor ?? "",
      focusDroppedContentUnits: focusSelection.droppedContentUnits
    }
  };
}


function licensedComponents(
  components: readonly string[],
  requestText: string,
  unresolvedSlots: readonly string[],
  licensing: RuntimeMotionLicensingMaterial
): { admitted: string[]; refusedComponents: string[]; refusedUnits: string[]; authorityIds: string[] } {
  const conversationTurns: ConversationTurnSurface[] = [
    ...(licensing.conversationTurns ?? []),
    { turnId: licensing.requestTurnId, turnIndex: (licensing.conversationTurns ?? []).length, surface: requestText }
  ];
  const slotValues = unresolvedSlots.filter(Boolean).map(value => ({ id: value, text: value }));
  const admitted: string[] = [];
  const refusedComponents: string[] = [];
  const refusedUnits: string[] = [];
  const authorityIds = new Set<string>();
  const prepared = prepareCommitmentInventory({
    evidenceTexts: licensing.evidenceTexts ?? [],
    conversationTurns,
    claimBases: [],
    slotValues,
    ...(licensing.closedClass ? { closedClass: licensing.closedClass } : {})
  });
  for (const component of components) {
    const inventory = prepared.inventory(component);
    for (const id of inventory.authorityIds) authorityIds.add(id);
    if (candidateCommitmentsLicensed(inventory)) {
      admitted.push(component);
      continue;
    }
    refusedComponents.push(component);
    for (const unit of inventory.unlicensedUnits) refusedUnits.push(unit.surface);
  }
  return { admitted, refusedComponents, refusedUnits: uniqueKernelStrings(refusedUnits), authorityIds: [...authorityIds].sort() };
}


 function requestSurfaceCase(value: string, requestText: string): string {
  if (!value) return "";
  const index = requestText.toLocaleLowerCase().indexOf(value.toLocaleLowerCase());
  return index >= 0 ? requestText.slice(index, index + value.length) : value;
}


/**
 * The readable part of an unresolved slot, or nothing when the slot is only an identifier.
 *
 * These values are ids first and surfaces second, and this joins whatever survives into the answer with ": ". The
 * prefix list below names the id families that existed when it was written, so any id coined later walks straight
 * through: "What is DNA?" was answered "DNA: missing_evidence:1" -- a slot counter, rendered to a user as prose.
 * Naming families cannot keep up, so shape decides instead. An identifier is one whitespace-free token carrying id
 * punctuation; a phrase has spaces. That holds for ids not yet invented, and it reads no lexicon of any language.
 */
 function runtimeMotionSlotSurface(value: string): string {
  const clean = collapseSurfaceWhitespace(value).trim();
  if (!clean) return "";
  if (/^(?:slot|state|role|feat|operator|semantic|authority)[.:_-]/iu.test(clean)) return "";
  if (!/\s/u.test(clean) && /[.:_]/u.test(clean) && /\p{Letter}/u.test(clean)) return "";
  return clean;
}


export function metadataWithRuntimeReplanMotion(metadata: JsonValue | undefined, motion: RuntimeReplanMotion): JsonValue {
  const record = jsonRecord(metadata);
  return toJsonValue({
    ...record,
    ...(!metadata || typeof metadata === "object" && !Array.isArray(metadata) ? {} : { ownerMetadata: metadata }),
    runtimeMotion: motion
  });
}


export function runtimeReplanMotionFromMetadata(metadata: JsonValue | undefined, expectedQueryHash: string): RuntimeReplanMotion | undefined {
  const row = jsonRecord(jsonRecord(metadata).runtimeMotion);
  if (
    row.schema !== "scce.runtime_motion.learn_hydrate_replan.v1"
    || row.motionId !== "motion.learn_hydrate_replan"
    || row.attempt !== 1
    || row.queryHash !== expectedQueryHash
    || typeof row.guardId !== "string"
    || typeof row.parentEpisodeId !== "string"
  ) return undefined;
  const trigger = row.trigger === "authority_family_unavailable" || row.trigger === "coherence_support_failure"
    ? row.trigger
    : undefined;
  const requestedAuthority = typeof row.requestedAuthority === "string" && ["factual", "reasoned", "creative", "translation", "program", "action"].includes(row.requestedAuthority)
    ? row.requestedAuthority as RequestedAuthority
    : undefined;
  const status = row.status === "hydrated" || row.status === "empty" || row.status === "unavailable" || row.status === "failed"
    ? row.status
    : undefined;
  if (!trigger || !requestedAuthority || !status) return undefined;
  return {
    schema: "scce.runtime_motion.learn_hydrate_replan.v1",
    motionId: "motion.learn_hydrate_replan",
    guardId: row.guardId,
    attempt: 1,
    trigger,
    requestedAuthority,
    parentEpisodeId: row.parentEpisodeId,
    queryHash: expectedQueryHash,
    connectorConfigured: row.connectorConfigured === true,
    status,
    searchResultCount: kernelNumber(row.searchResultCount),
    fetchedSourceCount: kernelNumber(row.fetchedSourceCount),
    ingestedSourceCount: kernelNumber(row.ingestedSourceCount),
    ingestedEvidenceCount: kernelNumber(row.ingestedEvidenceCount),
    sourceUris: Array.isArray(row.sourceUris) ? row.sourceUris.filter((value): value is string => typeof value === "string").slice(0, 3) : [],
    sourceSurfaces: Array.isArray(row.sourceSurfaces) ? row.sourceSurfaces.filter((value): value is string => typeof value === "string").slice(0, 6) : [],
    failures: Array.isArray(row.failures) ? row.failures.filter((value): value is string => typeof value === "string").slice(0, 6) : [],
    priorRejectedHypotheses: priorRejectedHypothesesFromRow(row.priorRejectedHypotheses)
  };
}

function priorRejectedHypothesesFromRow(value: JsonValue | undefined): PriorRejectedHypothesis[] {
  if (!Array.isArray(value)) return [];
  const rows: PriorRejectedHypothesis[] = [];
  for (const entry of value) {
    const record = jsonRecord(entry);
    if (typeof record.kind !== "string" || typeof record.textHash !== "string") continue;
    rows.push({
      kind: record.kind,
      textHash: record.textHash,
      rejectionReasons: Array.isArray(record.rejectionReasons)
        ? record.rejectionReasons.filter((reason): reason is string => typeof reason === "string").slice(0, 6)
        : []
    });
  }
  return rows.slice(0, 8);
}

/**
 * Builds the bounded, content-addressed rejected-hypothesis fingerprints
 * carried into a replan's recursive turn() call. `answer` is normalized
 * (collapsed whitespace) before hashing so an insignificant formatting
 * difference between attempts doesn't spuriously break a real match.
 */
export function priorRejectedHypothesesFromCandidates(
  rejected: readonly { candidate: Pick<CandidateSurface, "kind" | "answer">; reasons: readonly string[] }[],
  hasher: { digestHex(input: string): string }
): PriorRejectedHypothesis[] {
  return rejected.slice(0, 8).map(row => ({
    kind: row.candidate.kind,
    textHash: hasher.digestHex(collapseSurfaceWhitespace(row.candidate.answer).trim().toLocaleLowerCase()),
    rejectionReasons: [...row.reasons].slice(0, 6)
  }));
}

/**
 * True when `candidate` is a real revival of one of the prior attempt's
 * rejected hypotheses -- same kind, same normalized-answer-text hash. Used
 * to prove working memory's carried-forward record actually informed this
 * attempt's outcome, not just that the same text coincidentally recurred.
 */
export function reviveMatchingPriorRejectedHypothesis(
  candidate: Pick<CandidateSurface, "kind" | "answer">,
  priorRejectedHypotheses: readonly PriorRejectedHypothesis[],
  hasher: { digestHex(input: string): string }
): PriorRejectedHypothesis | undefined {
  const textHash = hasher.digestHex(collapseSurfaceWhitespace(candidate.answer).trim().toLocaleLowerCase());
  return priorRejectedHypotheses.find(prior => prior.kind === candidate.kind && prior.textHash === textHash);
}


export function runtimeMotionFailure(stage: string, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return `${stage}: ${redactSecrets(message)}`.slice(0, 320);
}


 function runtimeDiagnosticCounts(value: JsonValue): { graphPriorCount: number; languagePriorCount: number; programPriorCount: number } {
  const marker = jsonRecord(value);
  return {
    graphPriorCount: kernelNumber(marker.importedGraphPriorCount),
    languagePriorCount: kernelNumber(marker.importedLanguagePriorCount),
    programPriorCount: kernelNumber(marker.importedProgramPriorCount)
  };
}
