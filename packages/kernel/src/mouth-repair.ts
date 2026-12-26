// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { exactComputationForExpression } from "./exact-computation.js";
import { sourceComputationResultVerified } from "./source-computation-acquisition.js";
import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type SemanticAnswerConstructState, type SemanticAnswerFact, arrayRecords, currentSourceBoundFactEvidenceOwners, insufficientSupportConstructState, invariantSymbols, jsonRecord, semanticAnswerConstructState, semanticFactKey, stringArrayFromJson, stringFromJson } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { collapseEmptyBracketLead, collapseRepeatedInlineBoundaries, collapseRepeatedSentenceSegments, collapseRepeatedSurfaceSequences, collapseRepeatedSurfaceUnits, containsSurface, normalizeEvidenceSentence, normalizeSurfaceEcho, removeEmptyLines, repairSurfaceDelimiterBalance, stripOuterSurfaceBoundary, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation } from "./local-evidence-runtime.js";

import { surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";

import { requestSubjectText } from "./turn-requirements.js";

import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import { candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";



import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { type LanguageGenerationResult } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS } from "./dialogue-pragmatics.js";
import { detectCannedAnswerSpeech } from "./surface-quality.js";
import { boundaryFormsForKind } from "./control-plane-profiles.js";
import { createHasher, featureSet, toJsonValue, weightedJaccard } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";

import { sourceBoundFactSurfaceWitness } from "./mouth-source-realization-witness.js";
import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { splitSurfaceSentences as splitUnicodeSurfaceSentences } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentInventory, prepareCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { type SourceOwnedSurface } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./segmentation-model.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-repair. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleMouthSurface, boundarySurfaceFromRuntime, discourseOwnsSourceExcerpt, dominantConstructForce, exactSourceExcerptOwners, hasStructuredSurfaceShape, inheritMouthClosedClassScope, isCreativeRequested, mouthClosedClass, mouthCoverageUnits, mouthCoverageUnitsWithClosedClass, mouthEchoQuestionText, mouthLanguageClosedClass, mouthRelationRequired, questionEchoHits, semanticAnswerDriftHits, speakConversationTurns, surfaceCaveatReason, surfaceDashCount, unlicensedCommitmentHits } from "./mouth-admission.js";
import { GRACEFUL_DEGRADATION_STYLE, GRACEFUL_DENIAL_STYLE, governedActionPreviewSurface, hash32, inventionConstructState, isWorkspaceKernelSpeakInput, joinSurfaceClauses, ownedSentenceSurface, premiseDenialSurface, programPlanSurfaceAvailable, uniqueEvidenceIds, uniquePriorBoundFacts, uniqueStrings } from "./mouth-assembly.js";
import { FactualProducerAuthority, ImportedSurfacePiece, InventionSurfaceBinding, LOCAL_ANSWER_RELATION_IDS, MouthProducerAuthority, SurfaceCandidate, SurfaceRepairResult, counterexampleContentPlans, sourceContentPlans } from "./mouth-candidate-types.js";

import { creativeRequestContentTerms, licensedCreativeArtifactBinding, licensedInventionBinding, structuralCreativeSelectionBindingFromSurface } from "./mouth-creative.js";
import { proofGateVerdict } from "./mouth-plan.js";

export function verifiedComputationCandidate(input:SpeakInput,hasher:Hasher):SurfaceCandidate|undefined{
 const result=input.verifiedComputation;
 if(input.requestedAuthority==="creative"||input.requestedAuthority==="translation"||!sourceComputationResultVerified(result,input.requestText??"",hasher))return undefined;
 const candidate:SurfaceCandidate={id:`candidate:verified_computation:${hasher.digestHex(result!.evaluation.answer)}`,style:"surface.path.generated.verified_computation",path:"generated",text:result!.evaluation.answer,evidenceIds:[],fit:1,importedPieceIds:[],exactSurface:true,
  audit:toJsonValue({source:"mouth.source_owned_computation",sourcePatternIds:result!.patternIds,roleBindings:result!.roleBindings})};
 const authority=factualProducerAuthority(candidate,input);return authority?.kind==="verified_computation"?{...candidate,producerAuthority:authority}:undefined;
}

export function factualProducerAuthority(candidate: SurfaceCandidate, input: SpeakInput): FactualProducerAuthority | undefined {
  const proofGraph = input.entailment.proof.proofGraph;
  const computationBoundary = proofGraph.nodes.find(node => node.kind === "boundary" && node.label === "proof.boundary.deterministic_computation");
  const computationTransform = proofGraph.nodes.find(node => node.kind === "transform" && node.label === "proof.transform.deterministic_arithmetic");
  const boundaryMetadata = jsonRecord(computationBoundary?.metadata);
  const computationAudit = jsonRecord(computationTransform?.metadata);
  const expression = stringFromJson(computationAudit.expression);
  const exactResult = stringFromJson(computationAudit.resultText);
  const validatorVersion = stringFromJson(boundaryMetadata.validatorVersion);
  const independentlyComputed = expression ? exactComputationForExpression(expression) : undefined;
  if (boundaryMetadata.sourceEvidenceRequired === false
    && validatorVersion === "scce-deterministic-arithmetic-v1"
    && computationAudit.source === "kernel.turn.deterministic_exact_computation"
    && expression && exactResult && independentlyComputed?.resultText === exactResult
    && (!input.verifiedComputation || sourceComputationResultVerified(input.verifiedComputation,input.requestText??"",createHasher()))
    && candidate.text.trim() === `${expression} = ${exactResult}.`) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "verified_computation",
      expression,
      exactResult,
      answer: `${expression} = ${exactResult}.`,
      validatorVersion
    };
  }
  if (candidate.style === GRACEFUL_DENIAL_STYLE) {
    const audit = jsonRecord(candidate.audit);
    const excerpt = stringFromJson(audit.excerpt);
    const counterexampleId = stringFromJson(audit.counterexampleId);
    const ownerEvidenceId = stringFromJson(audit.ownerEvidenceId);
    const counterexample = input.entailment.counterexamples.find(row => row.id === counterexampleId);
    const owner = input.evidence.find(span => String(span.id) === ownerEvidenceId);
    if (!excerpt || !counterexample || !owner
      || (input.entailment.semanticVerdict !== "contradicted" && proofGateVerdict(input.entailment) !== "contradicted")
      || !counterexample.evidenceIds.some(id => String(id) === ownerEvidenceId)
      || !exactSourceExcerptOwners(excerpt, [owner]).length
      || candidate.text !== premiseDenialSurface(excerpt, input)) return undefined;
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "premise_denial",
      evidenceIds: [owner.id],
      counterexampleId: counterexample.id,
      excerpt
    };
  }
  if (candidate.contentPlan) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "source_excerpt",
      evidenceIds: [candidate.contentPlan.ownerEvidenceId],
      contentPlan: candidate.contentPlan
    };
  }
  const counterexamplePlan = counterexampleContentPlans.get(input);
  if (candidate.id === "candidate:generated:proof-boundary" && counterexamplePlan
    && candidate.text === counterexamplePlan.text
    && input.entailment.semanticVerdict === "contradicted"
    && input.entailment.counterexamples.some(counterexample => counterexample.id === counterexamplePlan.counterexampleId)) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1", kind: "evidence_bound_proposition",
      evidenceIds: [...counterexamplePlan.evidenceIds],
      claims: [{ id: `claim:mouth-counterexample:${counterexamplePlan.counterexampleId}`, text: counterexamplePlan.text,
        basis: "reasoned_inference", evidenceIds: [...counterexamplePlan.evidenceIds], priorIds: [counterexamplePlan.counterexampleId],
        graphNodeIds: [], graphEdgeIds: [], externallyFactual: true, hypothetical: false,
        trace: toJsonValue({ schema: "scce.mouth.counterexample_realization.v1", counterexampleId: counterexamplePlan.counterexampleId,
          supportedValue: counterexamplePlan.supportedValue, deniedValue: counterexamplePlan.deniedValue,
          formArtifactIds: counterexamplePlan.importedPieceIds }) }]
    };
  }
  const support = insufficientSupportConstructState(input.construct);
  const supportVerdict = proofGateVerdict(input.entailment) ?? (support ? "insufficient_evidence" : undefined);
  const licensedBoundary = supportVerdict === "insufficient_evidence"
    ? boundarySurfaceFromRuntime(input.entailment, input.evidence, supportVerdict)
    : "";
  if (support && licensedBoundary && normalizeEvidenceSentence(candidate.text) === normalizeEvidenceSentence(licensedBoundary)) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "insufficient_support",
      questionShapeId: support.questionShapeId,
      requestedFocuses: [...support.requestedFocuses]
    };
  }
  const candidateEvidenceIds = candidate.evidenceIds.length
    ? candidate.evidenceIds
    : input.entailment.evidenceIds;
  if (candidateEvidenceIds.length === 0) return undefined;
  const evidenceIds = uniqueEvidenceIds(candidateEvidenceIds);
  const ids = new Set(evidenceIds.map(String));
  const selectedClaims = (candidate.plannedClaims ?? input.claimBases ?? input.selectedProposal?.claims ?? []).filter(claim =>
    claim.evidenceIds.length > 0 && claim.evidenceIds.every(id => ids.has(String(id)))
  );
  const claims = selectedClaims.length ? selectedClaims : proofFrameClaims(input, evidenceIds);
  if (!claims.length || evidenceIds.some(id => !input.evidence.some(span => String(span.id) === String(id)))) return undefined;
  return {
    schema: "scce.mouth.factual_producer_authority.v1",
    kind: "evidence_bound_proposition",
    evidenceIds,
    claims: [...claims]
  };
}

/** The proof lane stamps its claim identity in the selected candidate's audit
 *  (semanticFrame.claimId / semanticFrame.evidenceIds) -- a different namespace from the
 *  PlannedClaim inventories factualProducerAuthority reads. When that claimId is exactly
 *  this turn's entailment claim and the proof is about that claim, the claim is the real
 *  producer of an evidence-bound realization of the selected candidate, so it enters the
 *  same claim inventory here instead of dying as missing_producer_authority. */
function proofFrameClaims(input: SpeakInput, candidateEvidenceIds: readonly EvidenceId[]): PlannedClaim[] {
  const frame = jsonRecord(jsonRecord(input.selectedCandidate?.audit).semanticFrame);
  const claimId = stringFromJson(frame.claimId);
  if (!claimId || claimId !== input.entailment.claim.id
    || input.entailment.proof.claimId !== input.entailment.claim.id
    || !input.entailment.claim.text.trim()) return [];
  const frameEvidence = new Set(stringArrayFromJson(frame.evidenceIds));
  const boundIds = candidateEvidenceIds.filter(id => frameEvidence.has(String(id)));
  if (!boundIds.length) return [];
  return [{
    id: input.entailment.claim.id,
    text: input.entailment.claim.text,
    basis: "source_synthesis",
    evidenceIds: boundIds,
    priorIds: [],
    graphNodeIds: [],
    graphEdgeIds: [],
    externallyFactual: true,
    hypothetical: false,
    trace: toJsonValue({ source: "mouth.selected_proof_frame_claim", proofId: input.entailment.proof.id })
  }];
}

/** Proof-verified plans stay private to this Mouth invocation; caller-authored JSON cannot mint source authority. */
export const verifiedEntailmentPlans = new WeakMap<SpeakInput, { claim: PlannedClaim; evidenceIds: readonly EvidenceId[] }>();
export const selectedSourceContentPlans = new WeakMap<SpeakInput, { claimText: string; evidenceIds: readonly EvidenceId[] }>();
export const selectedEntailmentContentPlans = new WeakSet<SpeakInput>();

/** The selected semantic proposition is a normal source-bound content plan; formal proof is an optional receipt. */
export function withSelectedEntailmentClaim(input: SpeakInput): SpeakInput {
  const rawClaimText = input.entailment.claim.text.trim();
  const claimText = (input.requirementField ? requestSubjectText(rawClaimText, input.requirementField) : rawClaimText).trim();
  if (!claimText || input.entailment.semanticVerdict !== "entailed" || !input.entailment.evidenceIds.length) return input;
  const knownOwners = new Set(input.evidence.map(span => String(span.id)));
  const evidenceIds = uniqueEvidenceIds(input.entailment.evidenceIds
    .filter(id => knownOwners.has(String(id)))
    .map(id => input.evidence.find(span => String(span.id) === String(id))?.id)
    .filter((id): id is EvidenceId => id !== undefined));
  if (!evidenceIds.length) return input;
  const existing = input.claimBases ?? input.selectedProposal?.claims ?? [];
  const sameClaim = existing.some(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(claimText)
    && claim.evidenceIds.length > 0
    && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
  if (sameClaim) {
    const normalized = input.claimBases ? input : { ...input, claimBases: existing };
    selectedEntailmentContentPlans.add(normalized);
    return normalized;
  }
  const planned: PlannedClaim = {
    id: `claim:selected-entailment:${input.entailment.claim.id}`,
    text: claimText,
    basis: "source_synthesis",
    evidenceIds,
    priorIds: [],
    graphNodeIds: [],
    graphEdgeIds: [],
    externallyFactual: true,
    hypothetical: false,
    trace: toJsonValue({ source: "mouth.selected_semantic_claim", proofReceiptOptional: true })
  };
  const normalized = { ...input, claimBases: [...existing, planned] };
  selectedEntailmentContentPlans.add(normalized);
  return normalized;
}

/** Selected semantic content is usable when its exact words have a real owner, whether or not a proof receipt exists. */
export function withSelectedSourceContentPlan(input: SpeakInput): SpeakInput {
  if (input.selectedCandidate) return input;
  const claims = [
    ...(input.claimBases ?? []),
    ...(input.entailment.claim.text.trim() ? [{
      text: input.entailment.claim.text,
      evidenceIds: input.entailment.evidenceIds
    }] : [])
  ];
  for (const claim of claims) {
    const claimText = claim.text.trim();
    if (!claimText) continue;
    const claimEvidenceIds = new Set(claim.evidenceIds.map(String));
    const admittedEvidenceIds = uniqueEvidenceIds(input.evidence
      .filter(span => claimEvidenceIds.has(String(span.id)) && exactSourceExcerptOwners(claimText, [span]).length > 0)
      .map(span => span.id));
    if (!admittedEvidenceIds.length) continue;
    selectedSourceContentPlans.set(input, { claimText, evidenceIds: admittedEvidenceIds });
    break;
  }
  return input;
}

/** Normalize the verified entailment claim into the same typed claim inventory all Mouth producers share. */
export function withVerifiedEntailmentClaim(input: SpeakInput): SpeakInput {
  const existing = input.claimBases ?? input.selectedProposal?.claims ?? [];
  const gate = jsonRecord(jsonRecord(input.entailment.proof.scores).semanticProofEngine);
  const gateVerdict = stringFromJson(gate.verdict);
  const certifiedEvidenceIds = stringArrayFromJson(gate.certifiedEvidenceIds);
  if (gateVerdict !== "certified"
    || input.entailment.verdict !== "entailed"
    || input.entailment.semanticVerdict !== "entailed"
    || !input.entailment.claim.text.trim()
    || input.entailment.proof.claimId !== input.entailment.claim.id
    || !input.entailment.proof.validatorVersion.trim()) {
    return input.claimBases ? input : { ...input, claimBases: existing };
  }
  const proofObligations = arrayRecords(gate.obligations);
  if (!proofObligations.length || proofObligations.some(obligation => obligation.passed !== true)) {
    return input.claimBases ? input : { ...input, claimBases: existing };
  }
  const knownOwners = new Set(input.evidence.map(span => String(span.id)));
  const proofOwners = new Set(input.entailment.proof.evidenceIds.map(String));
  const entailmentOwners = new Set(input.entailment.evidenceIds.map(String));
  const evidenceIds = uniqueEvidenceIds([...proofOwners]
    .filter(id => knownOwners.has(id) && entailmentOwners.has(id))
    .map(id => input.evidence.find(span => String(span.id) === id)?.id)
    .filter((id): id is EvidenceId => id !== undefined));
  if (!certifiedEvidenceIds.length || !evidenceIds.length) return input.claimBases ? input : { ...input, claimBases: existing };
  const alreadyBound = existing.some(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(input.entailment.claim.text)
    && claim.evidenceIds.length > 0
    && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
  if (alreadyBound) {
    const claim = existing.find(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(input.entailment.claim.text)
      && claim.evidenceIds.length > 0
      && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
    if (claim) {
      const normalized = input.claimBases ? input : { ...input, claimBases: existing };
      verifiedEntailmentPlans.set(normalized, { claim, evidenceIds: uniqueEvidenceIds(evidenceIds) });
      return normalized;
    }
  }
  const planned: PlannedClaim = {
    id: `claim:verified-entailment:${input.entailment.claim.id}`,
    text: input.entailment.claim.text,
    basis: "source_synthesis",
    evidenceIds,
    priorIds: [],
    graphNodeIds: [],
    graphEdgeIds: [],
    externallyFactual: true,
    hypothetical: false,
    trace: toJsonValue({
      schema: "scce.mouth.verified_entailment_claim.v1",
      proofId: input.entailment.proof.id,
      proofClaimId: input.entailment.proof.claimId,
      validatorVersion: input.entailment.proof.validatorVersion,
      gateVerdict,
      passedProofObligationCount: proofObligations.length,
      certifiedEvidenceIds: evidenceIds.map(String)
    })
  };
  const normalized = { ...input, claimBases: [...existing, planned] };
  verifiedEntailmentPlans.set(normalized, { claim: planned, evidenceIds: uniqueEvidenceIds(evidenceIds) });
  return normalized;
}

export function hasVerifiedEntailmentPlan(input: SpeakInput): boolean {
  return verifiedEntailmentPlans.has(input);
}

/** Admission is decided before wording selection: supported content with no surviving surface is unavailable;
 *  evidence that does not discriminate the asked relation is an epistemic insufficiency decision. */
export function admitRequestedContentPlan(
  input: SpeakInput,
  candidates: readonly (SurfaceCandidate & { forbiddenHits: string[] })[],
  creativeRequested: boolean,
  hashText: (text: string) => string
): { status: "supported" | "insufficient_support"; decisionId: string; reasonId: string; ownerEvidenceIds: string[] } {
  if (creativeRequested || input.requestedAuthority === "creative"
    || input.requestedAuthority === "translation"
    || input.requestedAuthority === "program"
    || input.requestedAuthority === "action") {
    return { status: "supported", decisionId: "content_plan.nonfactual_authority", reasonId: "nonfactual_authority", ownerEvidenceIds: [] };
  }
  const admittedCandidates = candidates.filter(candidate => candidate.producerAuthority
    && !candidate.forbiddenHits.length
    && mouthProducerAuthorityAllows(candidate, input, creativeRequested, hashText));
  const licensedOwners = uniqueStrings(admittedCandidates.flatMap(candidate => {
    if (candidate.producerAuthority?.schema === "scce.mouth.factual_producer_authority.v1") {
      return candidate.producerAuthority.kind === "evidence_bound_proposition" || candidate.producerAuthority.kind === "source_excerpt"
        || candidate.producerAuthority.kind === "premise_denial"
        ? candidate.producerAuthority.evidenceIds.map(String)
        : [];
    }
    return candidate.evidenceIds.map(String);
  }));
  if (admittedCandidates.length) {
    return { status: "supported", decisionId: "content_plan.selected_typed_claim", reasonId: "typed_claim_admitted", ownerEvidenceIds: licensedOwners };
  }
  if (hasVerifiedEntailmentPlan(input)) {
    return {
      status: "supported",
      decisionId: "content_plan.verified_entailment_claim",
      reasonId: "certified_proof_and_owned_obligations",
      ownerEvidenceIds: uniqueStrings((input.claimBases ?? []).flatMap(claim =>
        stringFromJson(jsonRecord(claim.trace).schema) === "scce.mouth.verified_entailment_claim.v1"
          ? claim.evidenceIds.map(String)
          : []))
    };
  }
  const state = semanticAnswerConstructState(input.construct);
  if (state && learnedPriorRequiredFacts(state).some(fact => fact.relationId !== LOCAL_ANSWER_RELATION_IDS.sourceQuote)) {
    return { status: "supported", decisionId: "content_plan.learned_graph_claim", reasonId: "planner_selected_fact_slots", ownerEvidenceIds: [] };
  }
  const selectedOwnerIds = new Set((input.selectedCandidate?.evidenceIds ?? []).map(String));
  const units = mouthCoverageUnits(input);
  const relationRequired = mouthRelationRequired(input);
  const closedClass = mouthLanguageClosedClass(input);
  const supportingOwners = input.evidence
    .filter(span => selectedOwnerIds.has(String(span.id)) && span.status === "promoted")
    .filter(span => {
      const text = String(span.text || span.textPreview || "");
      const sentences = splitUnicodeSurfaceSentences(text).map(sentence => sentence.trim()).filter(Boolean);
      const discriminates = (surface: string, pair: string[]) => answerCoversRequest(pair, span, units, input.requestText ?? "", {
        relationRequired,
        languageClosedClassWords: closedClass,
        valueBearingPair: pair.length > 1
      }) && evidenceDiscriminatesAskedRelation(surface, span, input.requestText ?? "", closedClass);
      // A fact and its qualifier in adjacent sentences (the speed-of-light
      // value beside its vacuum sentence) discriminate jointly; requiring
      // one sentence to carry both re-vetoed the proposer's pair at the
      // mouth (measured live, 2026-12-17).
      return sentences.some((sentence, index) => discriminates(sentence, [sentence])
        || (index + 1 < sentences.length
          && discriminates(`${sentence} ${sentences[index + 1]}`, [sentence, sentences[index + 1]!])));
    })
    .map(span => String(span.id));
  if (supportingOwners.length) {
    return { status: "supported", decisionId: "content_plan.owner_bound_relation", reasonId: "evidence_discriminates_asked_relation", ownerEvidenceIds: supportingOwners };
  }
  return {
    status: "insufficient_support",
    decisionId: "content_plan.no_supported_relation",
    reasonId: "no_selected_owner_discriminates_asked_relation",
    ownerEvidenceIds: []
  };
}

export function mouthProducerAuthority(
  candidate: SurfaceCandidate,
  input: SpeakInput,
  plan: SurfacePlan,
  creativeRequested: boolean,
  hashText: (text: string) => string
): MouthProducerAuthority | undefined {
  if (candidate.style === "surface.path.generated.code" && input.codeLanguage) {
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "learned_code",
      language: input.codeLanguage,
      intent: jsonRecord(candidate.audit).intent ?? null
    };
  }
  if (creativeRequested) {
    const binding = licensedCreativeBinding(candidate, input);
    if (binding) return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "licensed_invention",
      binding
    };
    const artifactBinding = licensedCreativeArtifactBinding(candidate, input, hashText);
    if (artifactBinding) return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "construct_artifact_creative",
      binding: artifactBinding
    };
  }
  // The terminal runtime-motion surface is composed by the runtime from
  // this turn's own anchors and asserts nothing; the commitment stage
  // still decides whether its units are licensed (see withSurfaceContract).
  // An insufficient-support construct is the turn saying it cannot answer:
  // the motion fragment does not override that verdict.
  if (input.selectedCandidate && candidate.id === input.selectedCandidate.id
    && isTerminalNonAssertiveRuntimeMotionCandidate(input.selectedCandidate)
    && !insufficientSupportConstructState(input.construct)) {
    return { schema: "scce.mouth.producer_authority.v1", kind: "runtime_motion", candidateId: candidate.id };
  }
  const factual = factualProducerAuthority(candidate, input);
  if (factual) return factual;
  const priorState = semanticAnswerConstructState(input.construct);
  if (priorState && !priorState.certificationBoundary.externalFactCertification && candidate.evidenceIds.length === 0) {
    const requiredFacts = learnedPriorRequiredFacts(priorState);
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "learned_prior_proposition",
      questionShapeId: priorState.questionShapeId,
      boundaryId: priorState.boundaryId,
      factKeys: requiredFacts.map(semanticFactKey),
      ...(stringFromJson(jsonRecord(candidate.audit).sourceSurfacePieceId)
        ? { sourceSurfacePieceId: stringFromJson(jsonRecord(candidate.audit).sourceSurfacePieceId) }
        : {})
    };
  }
  if (candidate.style === "surface.path.generated.governed_action_preview") {
    const audit = jsonRecord(candidate.audit);
    const planId = stringFromJson(audit.planId);
    const capabilityId = stringFromJson(audit.capabilityId);
    if (planId && capabilityId) return { schema: "scce.mouth.producer_authority.v1", kind: "governed_action_preview", planId, capabilityId };
  }
  if (candidate.style === "surface.path.generated.construct_anchored.workspace_plan") {
    const audit = jsonRecord(input.selectedCandidate?.audit);
    const planId = stringFromJson(audit.planHash);
    if (planId) return { schema: "scce.mouth.producer_authority.v1", kind: "workspace_plan", planId, authorizationGranted: false, executionState: "not_executed" };
  }
  if (candidate.style === "surface.path.generated.construct_anchored"
    && (input.requestedAuthority === "program" || programPlanSurfaceAvailable(plan))) {
    const artifactIds = uniqueStrings(input.construct.artifacts.map(artifact => String(artifact.artifactId)));
    if (artifactIds.length) return { schema: "scce.mouth.producer_authority.v1", kind: "program_artifact", artifactIds };
  }
  if (input.selectedCandidate?.kind === "translation" && candidate.style === "surface.path.kernel_selected.translation") {
    return { schema: "scce.mouth.producer_authority.v1", kind: "translation", sourceEvidenceIds: candidate.evidenceIds };
  }
  if (candidate.style === "surface.path.generated.conversational_act_binding" || candidate.style === "surface.path.generated.conversation_memory") {
    const audit = jsonRecord(candidate.audit);
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "conversation_bound",
      importedPieceIds: [...candidate.importedPieceIds],
      ...(stringFromJson(audit.actId) ? { actId: stringFromJson(audit.actId) } : {})
    };
  }
  return undefined;
}

export function licensedCreativeBinding(
  candidate: SurfaceCandidate,
  input: SpeakInput
): InventionSurfaceBinding | { semanticCandidateId: string; semanticPlanId: string; surfaceRealizationId: string } | undefined {
  const inventionBinding = licensedInventionBinding(candidate, input);
  if (inventionBinding) return inventionBinding;
  const structuralBinding = structuralCreativeSelectionBindingFromSurface(candidate);
  if (!structuralBinding || input.selectedCandidate?.id !== structuralBinding.semanticCandidateId) return undefined;
  return structuralBinding;
}

export function mouthProducerAuthorityAllows(candidate: SurfaceCandidate, input: SpeakInput, creativeRequested: boolean, hashText: (text: string) => string): boolean {
  const authority = candidate.producerAuthority;
  if (!authority) return false;
  if (authority.schema === "scce.mouth.factual_producer_authority.v1") {
    return input.requestedAuthority !== "creative" && !creativeRequested;
  }
  switch (authority.kind) {
    case "learned_prior_proposition":
      return input.requestedAuthority !== "creative" && !creativeRequested;
    case "licensed_invention": {
      const binding = licensedCreativeBinding(candidate, input);
      return creativeRequested && Boolean(binding) && JSON.stringify(binding) === JSON.stringify(authority.binding);
    }
    case "construct_artifact_creative": {
      const binding = licensedCreativeArtifactBinding(candidate, input, hashText);
      return creativeRequested && Boolean(binding) && JSON.stringify(binding) === JSON.stringify(authority.binding);
    }
    case "learned_code":
      return input.codeLanguage === authority.language;
    case "governed_action_preview":
      return input.requestedAuthority === "action" && Boolean(governedActionPreviewSurface(input.selectedCandidate));
    case "workspace_plan":
      return (input.requestedAuthority === "program" || isWorkspaceKernelSpeakInput(input) || Boolean(input.construct.program))
        && authority.authorizationGranted === false
        && authority.executionState === "not_executed";
    case "program_artifact":
      return (input.requestedAuthority === "program" || Boolean(input.construct.program))
        && authority.artifactIds.every(id => input.construct.artifacts.some(artifact => String(artifact.artifactId) === id));
    case "translation":
      return input.requestedAuthority === "translation" && authority.sourceEvidenceIds.every(id => candidate.evidenceIds.map(String).includes(String(id)));
    case "runtime_motion":
      return Boolean(input.selectedCandidate && candidate.id === authority.candidateId
        && candidate.id === input.selectedCandidate.id
        && isTerminalNonAssertiveRuntimeMotionCandidate(input.selectedCandidate)
        && !insufficientSupportConstructState(input.construct));
    case "conversation_bound":
      return (authority.importedPieceIds.length > 0 || Boolean(authority.actId))
        && (candidate.style === "surface.path.generated.conversational_act_binding"
          || (candidate.style === "surface.path.generated.conversation_memory"
            && input.requestCommunicativeAct?.status === "active"
            && input.requestCommunicativeAct.actId !== DIALOGUE_ACT_IDS.neutral
            && input.requestCommunicativeAct.matchedPatternIds.length > 0
            && authority.actId === input.requestCommunicativeAct.actId
            && stringArrayFromJson(jsonRecord(candidate.audit).ownerTurnIds).some(turnId =>
              speakConversationTurns(input).some(turn => turn.turnId === turnId && turn.roleId === "session.role.owner"))));
  }
}

export function mouthProducerAuthorityHits(
  candidate: SurfaceCandidate,
  text: string,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[],
  hashText: (text: string) => string
): string[] {
  const authority = candidate.producerAuthority;
  if (!authority) return ["surface.reject.missing_producer_authority"];
  if (authority.schema === "scce.mouth.factual_producer_authority.v1") {
    return factualProducerAuthorityHits(candidate, text, input, priorPieces);
  }
  if (authority.kind === "learned_code") {
    return text === candidate.text && input.codeLanguage === authority.language
      ? [] : ["surface.reject.learned_code_changed_after_realization"];
  }
  if (authority.kind === "learned_prior_proposition") {
    const state = semanticAnswerConstructState(input.construct);
    const requiredFacts = state ? learnedPriorRequiredFacts(state) : [];
    if (!state || state.questionShapeId !== authority.questionShapeId || state.boundaryId !== authority.boundaryId
      || state.certificationBoundary.externalFactCertification
      || requiredFacts.map(semanticFactKey).join("\u0000") !== authority.factKeys.join("\u0000")) {
      return ["surface.reject.learned_prior_authority_mismatch"];
    }
    if (authority.sourceSurfacePieceId) {
      const owned = candidate.importedPieceIds.includes(authority.sourceSurfacePieceId)
        && priorPieces.some(piece => piece.id === authority.sourceSurfacePieceId
          && normalizeEvidenceSentence(piece.text) === normalizeEvidenceSentence(text));
      if (!owned) return ["surface.reject.learned_prior_surface_unowned"];
    }
    // Planner-selected fact keys already bind these propositions to the
    // request's answer slots. Repeating all raw request tokens for each fact
    // loses valid paraphrases (for example, "wrote notes" for a requested
    // contribution) and conflates the relation with its literal wording.
    return learnedPriorFactsSurviveSurface(text, requiredFacts, input)
      ? []
      : ["surface.reject.learned_prior_content_mismatch"];
  }
  if (authority.kind === "licensed_invention") {
    if (jsonRecord(candidate.audit).source === "mouth.selected_event_source_construction" && text !== candidate.text) {
      return ["surface.reject.creative_source_surface_changed"];
    }
    const binding = licensedCreativeBinding(candidate, input);
    return binding && JSON.stringify(binding) === JSON.stringify(authority.binding)
      ? []
      : ["surface.reject.invention_authority_mismatch"];
  }
  if (authority.kind === "construct_artifact_creative") {
    const binding = licensedCreativeArtifactBinding(candidate, input, hashText);
    return binding
      && JSON.stringify(binding) === JSON.stringify(authority.binding)
      && text === candidate.text
      && hashText(text) === authority.binding.surfaceHash
      ? []
      : ["surface.reject.construct_artifact_authority_mismatch"];
  }
  return [];
}

/** A complete imported surface may realize a learned proposition when it survives the shared fact validator. */
export function learnedPriorSurfaceCandidates(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  priorPieces: readonly ImportedSurfacePiece[]
): SurfaceCandidate[] {
  const state = semanticAnswerConstructState(input.construct);
  if (!state || state.certificationBoundary.externalFactCertification || input.requestedAuthority === "creative") return [];
  const requiredFacts = learnedPriorRequiredFacts(state);
  if (!requiredFacts.length) return [];
  return priorPieces
    .filter(piece => piece.kind === "language_unit" || piece.kind === "phrase_pattern" || piece.kind === "semantic_frame")
    .filter(piece => learnedPriorFactsSurviveSurface(piece.text, requiredFacts, input))
    .slice(0, 64)
    .map((piece, index) => ({
      id: `candidate:learned-prior-surface:${index}`,
      style: "surface.path.generated.learned_prior_surface",
      path: "generated" as const,
      text: piece.text,
      evidenceIds: [],
      fit: Math.max(0.2, Math.min(0.92, piece.support)),
      importedPieceIds: [piece.id],
      discoursePlan,
      audit: toJsonValue({ producer: "imported_language_surface", sourceSurfacePieceId: piece.id, factKeys: requiredFacts.map(semanticFactKey) })
    }));
}

export function learnedPriorFactsSurviveSurface(
  text: string,
  facts: readonly SemanticAnswerFact[],
  input: SpeakInput
): boolean {
  const state = semanticAnswerConstructState(input.construct);
  if (facts.some(fact => fact.forceClass === "direct_evidence"
    && (!state || currentSourceBoundFactEvidenceOwners(state, fact, input.evidence).length === 0))) return false;
  const sentences = splitUnicodeSurfaceSentences(text).map(sentence => sentence.trim()).filter(Boolean);
  if (!sentences.length || !facts.length) return false;
  const slotPlan = jsonRecord(state?.questionSlotPlan);
  const collectionMemberPlan = slotPlan.questionTypeId === QUESTION_TYPE_IDS.collectionMember
    && stringArrayFromJson(slotPlan.requiredSlots).includes(ANSWER_SLOT_IDS.memberRelation);
  if (collectionMemberPlan) {
    const selectedMemberFactKeys = new Set(arrayRecords(slotPlan.selectedAnswerCore)
      .filter(row => stringFromJson(row.slotId) === ANSWER_SLOT_IDS.memberRelation)
      .map(row => stringFromJson(row.factKey))
      .filter(Boolean));
    const plannedFactsMatch = selectedMemberFactKeys.size > 0
      && selectedMemberFactKeys.size === facts.length
      && facts.every(fact => selectedMemberFactKeys.has(semanticFactKey(fact))
        && fact.questionSlotId === ANSWER_SLOT_IDS.memberRelation
        && fact.questionSlotImportance === "core"
        && fact.answerGrade === true
        && fact.relationRoleId === RELATION_ROLE_IDS.graphRequestMembership);
    const topic = normalizeSurfaceEcho(state?.selectedSubject ?? "");
    const memberBindings = facts.map(fact => {
      const subject = normalizeSurfaceEcho(fact.subject);
      const object = normalizeSurfaceEcho(fact.object);
      const subjectIsTopic = Boolean(topic && subject.includes(topic));
      const objectIsTopic = Boolean(topic && object.includes(topic));
      if (subjectIsTopic === objectIsTopic) return undefined;
      return {
        member: subjectIsTopic ? fact.object : fact.subject,
        nonMember: subjectIsTopic ? fact.subject : fact.object
      };
    });
    const requestUnits = new Set(mouthCoverageUnits(input).map(unit => unit.toLocaleLowerCase()));
    const closedClass = mouthClosedClass(input);
    const memberResidueUnits = memberBindings.flatMap(binding => binding
      ? promptSurfaceUnits(binding.nonMember).map(unit => unit.toLocaleLowerCase())
        .filter(unit => unit.length > 2 && !requestUnits.has(unit) && !closedClass.has(unit))
      : []);
    const surfaceUnits = new Set(promptSurfaceUnits(text).map(unit => unit.toLocaleLowerCase()));
    return plannedFactsMatch
      && memberBindings.every(binding => Boolean(binding && containsSurface(text, binding.member)))
      && memberResidueUnits.every(unit => !surfaceUnits.has(unit));
  }
  const contracts = facts.map(fact => compileRealizationContract("", fact, {
    certified: false,
    externallyFactual: false
  }, mouthClosedClass(input)));
  const profileIds = new Set([String(input.languageProfile.id), ...input.languageMemory.scope.profileIds]);
  const survives = contracts.map(contract => sentences.map(sentence =>
    candidateSurvivesRealizationContract(sentence, contract).survives
      || Boolean(sourceBoundFactSurfaceWitness({ text: sentence, fact: contract.sourceFact,
        bundles: input.languageMemory.importedConstructionBundles, profileIds }))));
  return survives.every(rows => rows.some(Boolean))
    && sentences.every((_, index) => survives.some(rows => rows[index]));
}

export function learnedPriorRequiredFacts(state: SemanticAnswerConstructState): SemanticAnswerFact[] {
  const slotPlan = jsonRecord(state.questionSlotPlan);
  const coreKeys = arrayRecords(slotPlan.selectedAnswerCore).map(row => stringFromJson(row.factKey)).filter(Boolean);
  if (coreKeys.length) {
    const keySet = new Set(coreKeys);
    const selected = state.selectedFacts.filter(fact => keySet.has(semanticFactKey(fact)) || keySet.has(fact.relationId));
    if (selected.length) return selected;
  }
  const plan = jsonRecord(state.alphaRhetoricalPlan);
  const requiredRoles = new Set(stringArrayFromJson(plan.requiredRoleIds));
  if (requiredRoles.size) {
    const selected = state.selectedFacts.filter(fact => fact.roleId && requiredRoles.has(fact.roleId));
    if (selected.length) return selected;
  }
  return uniquePriorBoundFacts(state.selectedFacts);
}

/** Every factual candidate is checked through its explicit producer contract before the shared energy selector ranks it. */
export function factualProducerAuthorityHits(
  candidate: SurfaceCandidate,
  text: string,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[]
): string[] {
  const authority = candidate.producerAuthority;
  if (!authority || authority.schema !== "scce.mouth.factual_producer_authority.v1") return ["surface.reject.missing_factual_producer_authority"];
  const caveatBindings = new Set(input.entailment.missing
    .map(row => surfaceCaveatReason(row.reason))
    .filter((reason): reason is string => Boolean(reason && admissibleMouthSurface(reason))));
  const normalizedText = normalizeEvidenceSentence(text);
  const normalizedCandidate = normalizeEvidenceSentence(candidate.text);
  if (candidate.style === "surface.path.generated.learned_construction" && normalizedText !== normalizedCandidate) {
    return ["surface.reject.factual_surface_mutated_after_selection"];
  }
  const normalizedCaveats = [...caveatBindings]
    .map(normalizeEvidenceSentence)
    .filter(reason => reason && normalizedText.endsWith(reason));
  const baseSurface = normalizedCaveats.reduce((surface, reason) => {
    return surface.slice(0, -reason.length).replace(/[\s.;,:—–-]+$/u, "");
  }, normalizedText);
  const caveatIsExact = normalizedCaveats.every(reason => caveatBindings.has(reason));
  if (!caveatIsExact || !normalizedCandidate) return ["surface.reject.factual_surface_mutated_after_selection"];
  // The actual emitted surface is validated below. Remove only the exact typed
  // nonfactual caveat suffix from the proposition check; its wording remains
  // authorized by the selected discourse plan and the entailment's missing item.
  text = baseSurface;
  const requiredSourceClaims = sourceContentPlans.get(input) ?? [];
  if (requiredSourceClaims.some(claim => !normalizeEvidenceSentence(text).includes(normalizeEvidenceSentence(claim.text)))) {
    return ["surface.reject.incomplete_source_content_plan"];
  }
  if (requiredSourceClaims.length && splitUnicodeSurfaceSentences(text).some(sentence => !requiredSourceClaims.some(claim =>
    stripOuterSurfaceBoundary(normalizeEvidenceSentence(claim.text)).includes(stripOuterSurfaceBoundary(normalizeEvidenceSentence(sentence)))))) {
    return ["surface.reject.extra_source_content"];
  }
  if (authority.kind === "verified_computation") {
    const current = factualProducerAuthority(candidate, input);
    return current?.kind === "verified_computation"
      && current.validatorVersion === authority.validatorVersion
      && current.expression === authority.expression
      && current.exactResult === authority.exactResult
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(authority.answer)
      ? []
      : ["surface.reject.computation_certificate_mismatch"];
  }
  if (authority.kind === "insufficient_support") {
    const support = insufficientSupportConstructState(input.construct);
    const verdict = proofGateVerdict(input.entailment) ?? (support ? "insufficient_evidence" : undefined);
    const licensedBoundary = verdict === "insufficient_evidence"
      ? boundarySurfaceFromRuntime(input.entailment, input.evidence, verdict)
      : "";
    return support
      && support.questionShapeId === authority.questionShapeId
      && support.requestedFocuses.join("\u0000") === authority.requestedFocuses.join("\u0000")
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(licensedBoundary)
      ? []
      : ["surface.reject.factual_abstention_plan_mismatch"];
  }
  if (authority.kind === "premise_denial") {
    const current = factualProducerAuthority(candidate, input);
    const scopedInput: SpeakInput = inheritMouthClosedClassScope(input, { ...input, evidence: input.evidence.filter(span => authority.evidenceIds.some(id => String(id) === String(span.id))), claimBases: [] });
    return current?.kind === "premise_denial"
      && current.counterexampleId === authority.counterexampleId
      && current.excerpt === authority.excerpt
      && text === premiseDenialSurface(authority.excerpt, input)
      ? unlicensedCommitmentHits(text, scopedInput, candidate.constructionFormLiterals)
      : ["surface.reject.premise_denial_mismatch"];
  }
  const ids = new Set(authority.evidenceIds.map(String));
  const owners = input.evidence.filter(span => ids.has(String(span.id)));
  if (owners.length !== ids.size || ids.size === 0) return ["surface.reject.factual_authority_owner_missing"];
  if (authority.kind === "source_excerpt") {
    const plan = authority.contentPlan;
    const owner = owners.find(span => String(span.id) === String(plan.ownerEvidenceId));
    const expectedUnits = mouthCoverageUnits(input);
    const planUnitsMatch = plan.requestUnits.length === expectedUnits.length
      && plan.requestUnits.every((unit, index) => unit === expectedUnits[index]);
    const explicitlyPreservedSelectedClaim = plan.requiredClaimText === input.entailment.claim.text
      && plan.claimEvidenceIds?.length === 1
      && plan.claimEvidenceIds.every(id => String(id) === String(plan.ownerEvidenceId))
      && input.selectedCandidate?.evidenceIds.some(id => String(id) === String(plan.ownerEvidenceId))
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText)
      && exactSourceExcerptOwners(plan.requiredClaimText, owners).some(span => String(span.id) === String(plan.ownerEvidenceId));
    const discourseBoundClaim = plan.discourseEvidenceIds?.length === 1
      && String(plan.discourseEvidenceIds[0]) === String(plan.ownerEvidenceId)
      && plan.requiredClaimText !== undefined
      && discourseOwnsSourceExcerpt(input, plan.requiredClaimText, plan.ownerEvidenceId)
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText);
    const claimBound = discourseBoundClaim || plan.requiredClaimText === undefined
      || (plan.requiredClaimText === input.entailment.claim.text
        && Boolean(plan.claimEvidenceIds?.length)
        && (explicitlyPreservedSelectedClaim || plan.claimEvidenceIds!.every(id => input.entailment.evidenceIds.map(String).includes(String(id))
          && input.evidence.some(span => String(span.id) === String(id) && exactSourceExcerptOwners(plan.requiredClaimText!, [span]).length > 0)))
        && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText));
    if (!owner || !planUnitsMatch || !claimBound || !exactSourceExcerptOwners(text, [owner]).length) {
      return ["surface.reject.source_excerpt_license_mismatch"];
    }
  } else {
    const claims = authority.claims;
    if (!claims.length || claims.some(claim =>
      claim.evidenceIds.length === 0 || claim.evidenceIds.some(id => !ids.has(String(id)))
    )) return ["surface.reject.factual_claim_authority_mismatch"];
  }
  const scopedInput: SpeakInput = inheritMouthClosedClassScope(input, {
    ...input,
    evidence: owners,
    claimBases: authority.kind === "evidence_bound_proposition" ? authority.claims : []
  });
  const roleValue = currentSourceBoundRoleValueFact({ text, contract: input.realizationContract,
    facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: owners });
  const quotation = authority.kind === "source_excerpt";
  const discourseBound = quotation && authority.contentPlan.discourseEvidenceIds?.length === 1
    && discourseOwnsSourceExcerpt(input, text, authority.contentPlan.discourseEvidenceIds[0]!);
  const verifiedExactClaimExcerpt = authority.kind === "source_excerpt"
    && !input.requestText
    && (() => {
      const verified = verifiedEntailmentPlans.get(input);
      const selected = selectedSourceContentPlans.get(input);
      const plan = authority.contentPlan;
      const authorizedText = selected?.claimText ?? verified?.claim.text;
      const authorizedEvidenceIds = selected?.evidenceIds ?? verified?.evidenceIds ?? [];
      return Boolean(authorizedText
        && plan.requiredClaimText === authorizedText
        && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(authorizedText)
        && plan.claimEvidenceIds?.some(id => String(id) === String(plan.ownerEvidenceId))
        && authorizedEvidenceIds.some(id => String(id) === String(plan.ownerEvidenceId))
        && exactSourceExcerptOwners(text, owners).some(span => String(span.id) === String(plan.ownerEvidenceId)));
    })();
  return uniqueStrings([
    // Planned source quotes carry source fidelity, not a resolved relation/value.
    // Only typed realizations may replace request coverage with their selected-claim contract.
    ...(candidate.plannedClaims?.length && candidate.id !== "candidate:generated:semantic-direct-evidence"
      || discourseBound || verifiedExactClaimExcerpt
      // The graceful floor's license is the entailment verdict plus exact
      // ownership; re-judging it by request coverage defeats it on a small
      // brain, whose corpus never contained the question's own words.
      || candidate.style === GRACEFUL_DEGRADATION_STYLE ? [] : requestCoverageHits(text, candidate, scopedInput, false)),
    ...(authority.kind === "evidence_bound_proposition" && !roleValue ? semanticAnswerDriftHits(text, scopedInput, priorPieces) : []),
    ...(verifiedExactClaimExcerpt ? [] : questionEchoHits(text, mouthEchoQuestionText(input))),
    ...unlicensedCommitmentHits(text, scopedInput, candidate.constructionFormLiterals),
    ...(input.realizationContract && !roleValue && !candidateSurvivesRealizationContract(text, input.realizationContract).survives
      ? ["surface.reject.realization_contract"]
      : []),
    ...(quotation && !exactSourceExcerptOwners(text, owners).length ? ["surface.reject.source_excerpt_owner"] : [])
  ]);
}

/** Corpus-oriented truth at the mouth: a sourced surface that shares none of the request's content units (nor its source title) speaks about something else. Pure. */
export function requestCoverageHits(text: string, candidate: SurfaceCandidate, input: SpeakInput, quotation: boolean): string[] {
  if (quotation || input.codeLanguage) return [];
  const closedClass = mouthLanguageClosedClass(input);
  const units = mouthCoverageUnitsWithClosedClass(input, closedClass);
  if (!units.length) return [];
  const ids = new Set([...candidate.evidenceIds, ...(candidate.id === input.selectedCandidate?.id ? input.selectedCandidate?.evidenceIds ?? [] : [])].map(String));
  const bound = input.evidence.filter(span => ids.has(String(span.id)));
  const spans = bound.length ? bound : input.evidence;
  if (!spans.length) return [];
  const coverageSpans = exactSourceExcerptOwners(text, spans);
  const checkedSpans = coverageSpans.length ? coverageSpans : spans;
  return checkedSpans.some(span => answerCoversRequest([text], span, units, input.requestText ?? "", { relationRequired: closedClass.size > 0, languageClosedClassWords: closedClass })) ? [] : ["surface.reject.request_coverage"];
}

/** A surface repeats the request when it echoes it or when every content unit it carries is already in the request: it adds nothing. Pure. */
export function surfaceRepeatsPrompt(surface: string, prompt: string): boolean {
  if (!prompt.trim()) return false;
  if (surfaceEchoesPrompt(surface, prompt)) return true;
  const promptUnits = new Set(promptSurfaceUnits(collapsePromptWhitespace(prompt).toLocaleLowerCase()).filter(unit => unit.length >= 3));
  const units = promptSurfaceUnits(collapsePromptWhitespace(surface).toLocaleLowerCase()).filter(unit => unit.length >= 3);
  return units.length > 0 && units.every(unit => promptUnits.has(unit));
}

export function creativeSemanticDriftHits(text: string, input: SpeakInput): string[] {
  if (!isCreativeRequested(input)) return [];
  const requestTerms = creativeRequestContentTerms(input)
    .map(term => term.text)
    .filter(term => [...term].length >= 3);
  if (requestTerms.length) {
    const covered = requestTerms.filter(term => containsSurface(text, term));
    const requiredCoverage = requestTerms.length <= 2 ? requestTerms.length : Math.max(2, Math.ceil(requestTerms.length * 0.5));
    if (covered.length < requiredCoverage) return ["surface.reject.creative_request_drift"];
  }
  const invention = inventionConstructState(input.construct);
  const anchors = uniqueStrings([
    invention?.proposalSurface ?? "",
    ...(invention?.claimBasis.map(claim => claim.surface) ?? []),
    ...input.construct.artifacts.flatMap(artifact => [artifact.path, artifact.content])
  ].map(normalizeEvidenceSentence).filter(Boolean));
  if (!anchors.length) return [];
  if (requestTerms.some(term => containsSurface(text, term))) return [];
  const textFeatures = featureSet(text, 256);
  const aligned = anchors.some(anchor =>
    containsSurface(text, anchor) ||
    containsSurface(anchor, text) ||
    weightedJaccard(textFeatures, featureSet(anchor, 256)) >= 0.08
  );
  return aligned ? [] : ["surface.reject.creative_semantic_drift"];
}

/**
 * A bracket whose first element is empty, left by a source template that rendered to nothing: "(; 10 December
 * 1815" should read "(10 December 1815". Punctuation shape only, so it holds in any script, and it removes no
 * word from the surface. Real effect beyond reading: the runtime coherence debris check treats "(;" as source
 * leakage and demotes an otherwise well-grounded answer to insufficient support. Pure.
 */
/** The generator's own stop reason: a discourse that ran to its symbol extent stopped at a budget, not at a boundary.
 *  A completed discourse with no terminal mark -- a list of paths and commands -- is finished; a punctuation test
 *  rejected exactly those (three program and typed-evidence surfaces spoke nothing). Pure. */
export function generationStoppedAtExtent(generation: LanguageGenerationResult | undefined): boolean {
  return generation?.stoppedBy === "generation_extent";
}

export function repairSurfaceReadability(input: { text: string; plan: SurfacePlan; discoursePlan: DiscoursePlan; preservation: { missingTerms: string[] } }): SurfaceRepairResult {
  const before = tidySurface(input.text);
  const deduped = collapseRepeatedSurfaceUnits(before);
  const sequenceDeduped = collapseRepeatedSurfaceSequences(deduped);
  const sentenceDeduped = collapseRepeatedSentenceSegments(sequenceDeduped);
  const delimiterBalanced = dominantConstructForce(input.plan.constructForces) === "ProgramConstruct"
    || hasStructuredSurfaceShape(sentenceDeduped)
    ? sentenceDeduped
    : repairSurfaceDelimiterBalance(sentenceDeduped);
  const boundaryLimited = collapseRepeatedInlineBoundaries(delimiterBalanced, sentenceBoundaryForInput(input.plan), boundaryFormsForKind(input.plan.boundaryProfile, "inline"));
  const normalized = removeEmptyLines(collapseEmptyBracketLead(boundaryLimited));
  const requiredTerms = input.plan.requiredTerms.filter(term => term.weight >= 0.45).map(term => term.text);
  const requiredSymbols = input.plan.orderedPoints.flatMap(point => invariantSymbols(point.proposition)).map(symbol => symbol.text);
  const preservesTerms = requiredTerms.every(term => containsSurface(normalized, term) || !containsSurface(before, term));
  const preservesSymbols = requiredSymbols.every(symbol => containsSurface(normalized, symbol) || !containsSurface(before, symbol));
  const text = preservesTerms && preservesSymbols ? normalized : before;
  const changed = text !== before;
  return {
    text,
    changed,
    audit: toJsonValue({
      source: "mouth.surface-repair",
      changed,
      boundaryProfileId: input.plan.boundaryProfile.id,
      boundarySource: input.plan.boundaryProfile.boundarySource,
      beforeHash: hash32(before).toString(16),
      afterHash: hash32(text).toString(16),
      discoursePlanId: input.discoursePlan.id,
      unitCount: input.discoursePlan.units.length,
      missingTermsBeforeRepair: input.preservation.missingTerms,
      operations: {
        collapsedRepeatedSurfaceUnits: deduped !== before,
        collapsedRepeatedSurfaceSequences: sequenceDeduped !== deduped,
        collapsedRepeatedSentences: sentenceDeduped !== sequenceDeduped,
        repairedDelimiterBalance: delimiterBalanced !== sentenceDeduped,
        collapsedRepeatedBoundaries: boundaryLimited !== delimiterBalanced,
        normalizedWhitespace: normalized !== boundaryLimited,
        preservationRollback: text === before && normalized !== before
      },
      requiredTermCount: requiredTerms.length,
      requiredSymbolCount: requiredSymbols.length
    })
  };
}

export function ensureRuntimeCaveats(
  text: string,
  plan: SurfacePlan,
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  const clean = tidySurface(text);
  if (!clean) return clean;
  const points = new Map(plan.orderedPoints.map(point => [point.id, point]));
  const caveats = uniqueStrings(plan.caveatBindings
    .map(binding => {
      const point = points.get(binding.pointId);
      if (!point || point.caveat !== binding.reason || point.support <= 0) return "";
      const reason = surfaceCaveatReason(binding.reason);
      return reason && admissibleMouthSurface(reason) ? reason : "";
    })
    .filter(Boolean))
    .filter(reason => !containsSurface(clean, reason));
  if (!caveats.length) return clean;
  const extended = ownedSentenceSurface([clean, ...caveats], surfaceSources);
  return extended || clean;
}

export function repairSemanticAnswerFinalSurface(text: string, construct: ConstructGraph): string {
  const state = semanticAnswerConstructState(construct);
  if (!state) return text;
  if (surfaceDashCount(text) <= 2 && !detectCannedAnswerSpeech(text).length) return text;
  return text;
}

export function protectedImportSummarySurface(plan: SurfacePlan, repairedText: string): string {
  void plan;
  return repairedText;
}

export function sentenceBoundaryForInput(plan: SurfacePlan): string {
  return boundaryFormsForKind(plan.boundaryProfile, "sentence")[0] ?? "";
}

export function artifactPoint(artifact: ConstructGraph["artifacts"][number]): string {
  const path = normalizeEvidenceSentence(artifact.path);
  const content = normalizeEvidenceSentence(artifact.content);
  if (!path) return content;
  if (!content || containsSurface(path, content) || containsSurface(content, path)) return content || path;
  return joinSurfaceClauses([path, content]);
}

