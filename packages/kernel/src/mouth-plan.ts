// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type SemanticAnswerConstructState, type SemanticAnswerFact, invariantSymbols, jsonRecord, semanticAnswerConstructState, semanticFactFromRealizationConstraints, semanticFactKey } from "./mouth-source-facts.js";
import type { Mouth, ProofGateVerdict, ProofPosture, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { containsSurface, normalizeEvidenceSentence, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";
import type { TurnRequirementField } from "./turn-requirements.js";


import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";



import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { languageMemorySourceSurfaces, languageGenerationSurfaceAdequate, languageGenerationSurfaceFluent, languageGenerationSentenceEndingsAdequate, semanticFrameSurfaces, type LanguageGenerationResult, type LanguageDiscourseMove, type LanguageMemoryRuntime, type LanguageMemoryRuntimeState, type LanguageMemoryScore } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { boundaryProfileFor, DETAIL_PROFILE_IDS, detailPolicyForProfile, resolveDetailProfileId } from "./control-plane-profiles.js";
import { clamp01, toJsonValue } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentInventory, prepareCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./segmentation-model.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";
import { planTypedDiscourse } from "./typed-discourse-plan.js";

/** Split from mouth.ts (item 75): mouth-plan. mouth.ts holds createMouth and the facade re-exports. */
import { admittedSemanticSlotSurface, answerFromConstruct, answerPolicyFor, caveatFor, constructNodeForForce, dominantConstructForce, exactSourceExcerptOwners, forceAwareHydratedAnswerSurface, inferConstructForces, languageIdFromProfile, learningSurfaceOverride, normalizeStyle, obligationPointText, outputForceFromConstruct, registerIdFrom, requiredTermsFor, styleProfileFrom, surfaceCaveatReason } from "./mouth-admission.js";
import { generatedConstructSurface, hash32, inventionConstructState, outputForceFromInventionClaim, planHash, programPoint, programSurfaceSummary, uniquePriorBoundFacts } from "./mouth-assembly.js";
import { DetailPolicy, ForceAwareSurface, ImportedSurfacePiece, SentenceCandidate } from "./mouth-candidate-types.js";
import { dialogueDetailProfileFromStyle } from "./mouth-producers.js";
import { artifactPoint } from "./mouth-repair.js";

export function surfacePlanSummary(plan: SurfacePlan): JsonValue {
  const audit = jsonRecord(plan.audit);
  return toJsonValue({
    thesis: plan.thesis ?? null,
    pointCount: plan.orderedPoints.length,
    realizationFrames: plan.realizationFrames.length,
    evidenceBindings: plan.evidenceBindings.length,
    caveatBindings: plan.caveatBindings.length,
    requiredTerms: plan.requiredTerms.length,
    forbiddenSurfaces: plan.forbiddenSurfaces.length,
    constructForces: plan.constructForces,
    targetLanguage: plan.targetLanguage,
    targetLanguageIdentityId: plan.targetLanguageIdentityId ?? null,
    targetScript: plan.targetScript ?? null,
    styleProfileId: plan.styleProfileId,
    detailProfileId: plan.detailProfileId,
    registerId: plan.registerId ?? null,
    meterPatternId: plan.meterPatternId ?? null,
    forceAwareAnswerPolicy: audit.forceAwareAnswerPolicy ?? null
  });
}

export function realizationFrameSummary(plan: SurfacePlan): JsonValue {
  return toJsonValue(plan.realizationFrames.slice(0, 24).map(frame => ({
    id: frame.id,
    pointId: frame.pointId,
    role: frame.role,
    force: frame.force,
    constructForce: frame.constructForce,
    targetLanguage: frame.targetLanguage,
    targetScript: frame.targetScript ?? null,
    styleProfileId: frame.styleProfileId,
    detailProfileId: frame.detailProfileId,
    atomCount: frame.propositionAtoms.length,
    requiredTermCount: frame.requiredTerms.length,
    evidenceBinding: frame.evidenceBinding ? { evidenceId: frame.evidenceBinding.evidenceId, sourceVersionId: frame.evidenceBinding.sourceVersionId } : null,
    caveat: frame.caveat ? { reason: frame.caveat.reason, severity: frame.caveat.severity } : null,
    semanticFrameIds: frame.semanticFrameIds,
    ordering: frame.ordering,
    atoms: frame.propositionAtoms.slice(0, 8).map(atom => ({ id: atom.id, kind: atom.kind, source: atom.source, weight: atom.weight, textHash: hash32(atom.text).toString(16) })),
    requiredTerms: frame.requiredTerms.slice(0, 8).map(term => ({ id: term.id, source: term.source, weight: term.weight, textHash: hash32(term.text).toString(16) }))
  })));
}

export function discoursePlanSummary(plan: DiscoursePlan): JsonValue {
  return toJsonValue({
    id: plan.id,
    maxSentenceCount: plan.maxSentenceCount,
    targetDetailProfileId: plan.targetDetailProfileId,
    targetStyleProfileId: plan.targetStyleProfileId,
    boundaryProfileId: plan.boundaryProfile.id,
    boundarySource: plan.boundaryProfile.boundarySource,
    unitCount: plan.units.length,
    units: plan.units.map(unit => ({
      id: unit.id,
      role: unit.role,
      frameIds: unit.frameIds,
      groupId: unit.groupId,
      sentenceIndex: unit.sentenceIndex,
      boundaryBefore: unit.boundaryBefore,
      caveatPlacement: unit.caveatPlacement ?? null,
      examplePlacement: unit.examplePlacement ?? null,
      conclusionPlacement: unit.conclusionPlacement ?? null,
      generationExtent: unit.generationExtent
    })),
    audit: plan.audit
  });
}

export function sentenceSummary(sentence: SentenceCandidate, hashText: (text: string) => string): JsonValue {
  return toJsonValue({
    unitId: sentence.unitId,
    role: sentence.role,
    textHash: hashText(sentence.text),
    coveredRequiredTerms: sentence.coveredRequiredTerms,
    coveredPropositionAtoms: sentence.coveredPropositionAtoms,
    importedPriorIds: sentence.importedPriorIds,
    orderUsage: sentence.orderUsage,
    preservationScore: sentence.preservationScore,
    stopReason: sentence.stopReason
  });
}

export function importedIdsFrom(value: JsonValue, key: string): string[] {
  const record = jsonRecord(value);
  const direct = record[key];
  if (Array.isArray(direct)) return direct.filter((item): item is string => typeof item === "string");
  const selected = jsonRecord(record.selectedScoreAudit);
  const nested = selected[key];
  return Array.isArray(nested) ? nested.filter((item): item is string => typeof item === "string") : [];
}

export function selectedImportedIds(candidate: { importedPieceIds: string[] } | undefined, prefixes: readonly string[]): string[] {
  const ids = candidate?.importedPieceIds ?? [];
  return ids.filter(id => prefixes.some(prefix => id.startsWith(prefix)));
}

export type { ProofGateVerdict } from "./mouth-contracts.js";

export function proofGateVerdict(entailment: SemanticEntailmentResult): ProofGateVerdict | undefined {
  const scores = jsonRecord(entailment.proof.scores);
  const gate = jsonRecord(scores.semanticProofEngine);
  const verdict = gate.verdict;
  if (typeof verdict === "string" && isProofGateVerdict(verdict)) return verdict;
  for (const boundary of entailment.boundaries ?? []) {
    const marker = String(boundary);
    const prefix = "semantic-proof-engine:";
    if (!marker.startsWith(prefix)) continue;
    const value = marker.slice(prefix.length);
    if (isProofGateVerdict(value)) return value;
  }
  return undefined;
}

export function isProofGateVerdict(value: string): value is ProofGateVerdict {
  return value === "certified" ||
    value === "insufficient_evidence" ||
    value === "contradicted" ||
    value === "unsupported_prior_only" ||
    value === "source_bound_only" ||
    value === "ambiguous";
}

/**
 * Whether the proof gate admits the factual surface for this entailment.
 * In the default generative posture the gate never vetoes: certification
 * is computed and carried as provenance, and the factual surface competes
 * on its merits. Only the explicit grounded posture restores the strict
 * gate (verdict absent or certified admits; anything else blocks).
 */
export function proofGateAllowsFactualSurface(entailment: SemanticEntailmentResult, posture: ProofPosture = "generative"): boolean {
  if (posture !== "grounded") return true;
  const verdict = proofGateVerdict(entailment);
  return verdict === undefined || verdict === "certified";
}

export function proofSurfaceMarker(input: { evidenceRefs: readonly EvidenceId[]; entailment: SemanticEntailmentResult }): "proof" | "no_proof" {
  const verdict = proofGateVerdict(input.entailment);
  if (input.evidenceRefs.length > 0 && (verdict === undefined || verdict === "certified" || verdict === "source_bound_only" || verdict === "contradicted")) return "proof";
  return "no_proof";
}

export function applyProofSurfaceMarker(text: string, marker: "proof" | "no_proof", options: { exposeMarker?: boolean; preserveFormatting?: boolean } = {}): string {
  void marker;
  void options.exposeMarker;
  const clean = options.preserveFormatting ? text.normalize("NFC").trim() : tidySurface(text);
  return clean;
}

export function buildSurfacePlan(
  input: SpeakInput,
  correctionInfluence: CorrectionStyleInfluence,
  hashText: (text: string) => string,
  basePriorPieces?: readonly ImportedSurfacePiece[]
): SurfacePlan {
  const targetLanguage = correctionInfluence.targetLanguage ?? input.targetLanguage ?? languageIdFromProfile(input.languageProfile);
  const targetScript = correctionInfluence.scriptId ?? input.targetScript ?? input.languageProfile.scripts[0]?.script;
  const style = normalizeStyle(input.style, correctionInfluence);
  const styleProfileId = input.styleProfileId ?? styleProfileFrom(style, correctionInfluence);
  const registerVector = correctionInfluence.registerVector ?? input.registerVector;
  const registerId = input.registerId ?? registerIdFrom(registerVector);
  const meterPattern = correctionInfluence.meterPattern ?? input.meterPattern;
  const meterPatternId = input.meterPatternId ?? meterPattern?.id;
  const semanticAnswerConstruct = semanticAnswerConstructState(input.construct);
  const explicitDetailProfileId = input.detailProfileId ?? correctionInfluence.detailProfileId;
  const requirementDetailProfileId = explicitDetailProfileId
    ? undefined
    : detailProfileFromRequirementField(input.requirementField);
  const typedContinuationDetailProfileId = explicitDetailProfileId || requirementDetailProfileId
    ? undefined
    : input.dialoguePlanningHandoff
      && input.dialoguePlanningHandoff.referentIds.length > 0
      && input.dialoguePlanningHandoff.expansionMass >= 0.72
      ? DETAIL_PROFILE_IDS[2]
      : undefined;
  const styleDetailProfileId = dialogueDetailProfileFromStyle(input.dialogueUserStyleProfile);
  let detailSelectionSource = explicitDetailProfileId
    ? "explicit"
    : requirementDetailProfileId
      ? "turn_requirement_field"
      : typedContinuationDetailProfileId
        ? "typed_discourse_continuation"
      : "style_register";
  let detailProfileId = resolveDetailProfileId({
    explicitProfileId: explicitDetailProfileId ?? requirementDetailProfileId ?? typedContinuationDetailProfileId ?? styleDetailProfileId,
    styleDensity: style.density,
    registerVector
  });
  if (!explicitDetailProfileId && !requirementDetailProfileId && semanticAnswerConstruct && semanticAnswerConstruct.selectedFacts.length >= 2) {
    detailProfileId = DETAIL_PROFILE_IDS[2]!;
    detailSelectionSource = "semantic_answer_extent";
  }
  const detailPolicy = detailPolicyForProfile(detailProfileId, registerVector);
  const boundaryProfile = boundaryProfileFor({ scriptId: targetScript, metadata: input.languageProfile.ngramProfile });
  const constructForceInference = inferConstructForces(input);
  const constructForces = constructForceInference.rows.map(row => ({ id: row.id, weight: row.weight, source: row.source }));
  const forceAwareSurface = forceAwareHydratedAnswerSurface(input);
  const forceAwarePolicy = forceAwareSurface?.policy ?? answerPolicyFor(input);
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  const points = surfacePoints(input, evidenceById, constructForces, detailPolicy, hashText, forceAwareSurface);
  const requiredTerms = requiredTermsFor(input, basePriorPieces);
  const evidenceBindings = points.flatMap(point =>
    point.evidenceIds.map(evidenceId => {
      const span = evidenceById.get(String(evidenceId));
      return {
        pointId: point.id,
        evidenceId,
        sourceVersionId: String(span?.sourceVersionId ?? ""),
        support: point.support
      };
    })
  );
  const forceBindings = points.map(point => ({ pointId: point.id, force: point.force, constructForce: dominantConstructForce(constructForces), support: point.support, contradiction: point.contradiction }));
  const caveatBindings = points.flatMap(point => point.caveat ? [{ pointId: point.id, reason: point.caveat, severity: point.force === "contradicted" ? "high" as const : point.force === "underdetermined" ? "medium" as const : "low" as const }] : []);
  const plan: SurfacePlan = {
    thesis: points.find(point => point.role === "answer")?.id,
    orderedPoints: points,
    realizationFrames: [],
    requiredTerms,
    forbiddenSurfaces: [],
    evidenceBindings,
    forceBindings,
    caveatBindings,
    constructForces,
    targetLanguage,
    ...(input.targetLanguageIdentityId ? { targetLanguageIdentityId: input.targetLanguageIdentityId } : {}),
    targetScript,
    styleProfileId,
    style,
    registerId,
    registerVector,
    detailProfileId,
    boundaryProfile,
    meterPattern,
    meterPatternId,
    audit: toJsonValue({
      source: "mouth.surface-plan",
      requestedAuthority: input.requestedAuthority ?? null,
      targetLanguage,
      targetLanguageIdentityId: input.targetLanguageIdentityId ?? null,
      targetScript: targetScript ?? null,
      styleProfileId,
      registerId: registerId ?? null,
      detailProfileId,
      detailSelectionSource,
      detailRequirement: input.requirementField ? {
        brevityDetailBalance: input.requirementField.brevityDetailBalance,
        formatConstraintStrength: input.requirementField.formatConstraintStrength,
        inferentialDepth: input.requirementField.inferentialDepth,
        confidence: input.requirementField.confidence
      } : null,
      dialoguePlanningHandoff: input.dialoguePlanningHandoff ? {
        stateId: input.dialoguePlanningHandoff.stateId,
        activeTopicIds: input.dialoguePlanningHandoff.activeTopicIds,
        referentIds: input.dialoguePlanningHandoff.referentIds,
        claimIds: input.dialoguePlanningHandoff.claimIds,
        evidenceIds: input.dialoguePlanningHandoff.evidenceIds,
        openSlotIds: input.dialoguePlanningHandoff.openSlotIds,
        unresolvedMentionIds: input.dialoguePlanningHandoff.unresolvedMentionIds,
        continuityMass: input.dialoguePlanningHandoff.continuityMass,
        expansionMass: input.dialoguePlanningHandoff.expansionMass
      } : null,
      boundaryProfile: { id: boundaryProfile.id, scriptId: boundaryProfile.scriptId ?? null, boundarySource: boundaryProfile.boundarySource },
      meterPatternId: meterPatternId ?? null,
      detailPolicy: detailPolicy.audit,
      constructForces,
      constructForceInference: constructForceInference.audit,
      registerVector: registerVector ?? null,
      meterPattern: meterPattern ?? null,
      pointCount: points.length,
      requiredTerms: requiredTerms.slice(0, 24),
      evidenceBindings: evidenceBindings.length,
      caveatBindings: caveatBindings.length,
      forceAwareAnswerPolicy: forceAwarePolicy,
      hydratedImportSummary: forceAwareSurface ? jsonRecord(forceAwareSurface.trace) : null,
      semanticAnswer: semanticAnswerConstruct ? {
        forceId: semanticAnswerConstruct.forceId,
        boundaryId: semanticAnswerConstruct.boundaryId,
        factCount: semanticAnswerConstruct.selectedFacts.length,
        supportIds: semanticAnswerConstruct.supportIds,
        certificationBoundary: semanticAnswerConstruct.certificationBoundary
      } : null,
      field: {
        active: input.field.active.slice(0, 12),
        alpha: input.field.alphaTrace.alpha,
        contradictionMass: input.field.alphaTrace.contradictionMass
      }
    })
  };
  return { ...plan, realizationFrames: realizationFramesForPlan(plan, hashText) };
}

export function detailProfileFromRequirementField(requirement: TurnRequirementField | undefined): DetailProfileId | undefined {
  if (!requirement) return undefined;
  const detail = clamp01(requirement.brevityDetailBalance);
  const sequence = Math.max(clamp01(requirement.formatConstraintStrength), clamp01(requirement.inferentialDepth) * 0.72);
  if (detail >= 0.58 && sequence >= 0.68) return DETAIL_PROFILE_IDS[3]!;
  if (detail >= 0.68) return DETAIL_PROFILE_IDS[2]!;
  if (detail <= 0.32) return DETAIL_PROFILE_IDS[0]!;
  return undefined;
}

export function buildDiscoursePlan(plan: SurfacePlan, hashText: (text: string) => string): DiscoursePlan {
  const detailPolicy = detailPolicyForProfile(plan.detailProfileId, plan.registerVector);
  const maxSentenceCount = detailPolicy.maxSentenceCount;
  const orderedFrames = orderFramesForDiscourse(plan.realizationFrames, detailPolicy);
  const groupedSemanticAnswer = undefined as DiscourseUnit | undefined;
  const groupedFrameIds = new Set(groupedSemanticAnswer?.frameIds ?? []);
  const orderedItems = discourseItemsForFrames(orderedFrames.filter(frame => !groupedFrameIds.has(frame.id))).slice(0, Math.max(0, maxSentenceCount - (groupedSemanticAnswer ? 1 : 0)));
  const units: DiscourseUnit[] = [
    ...(groupedSemanticAnswer ? [groupedSemanticAnswer] : []),
    ...orderedItems.map((item, offset) => {
      const index = offset + (groupedSemanticAnswer ? 1 : 0);
      const frame = item.frame;
      const itemRole = item.role ?? frame.role;
      const role: DiscourseUnitRole = frame.role === "example" && frame.constructForce !== "CreativeConstruct" ? "artifact_summary" : frame.role;
      const unitRole = itemRole === "example" && frame.constructForce !== "CreativeConstruct" ? "artifact_summary" : itemRole;
      const unit: DiscourseUnit = {
        id: `disc:${hashText(`${plan.thesis ?? "surface"}:${frame.id}:${index}:${unitRole}`).slice(0, 16)}`,
        role: unitRole,
        frameIds: [frame.id],
        groupId: unitRole === "caveat" ? "discourse.group.caveat" : role === "artifact_summary" || role === "example" ? "discourse.group.example" : "discourse.group.answer",
        sentenceIndex: index,
        boundaryBefore: (index === 0 ? "none" : "sentence") as DiscourseBoundaryKind,
        caveatPlacement: unitRole === "caveat" ? "after_support" : undefined,
        examplePlacement: unitRole === "example" || unitRole === "artifact_summary" ? "after_support" : undefined,
        conclusionPlacement: unitRole === "conclusion" ? "final" : undefined,
        generationExtent: generationExtentForDiscourseUnit(frame, plan, detailPolicy),
        targetDetailProfileId: plan.detailProfileId,
        targetStyleProfileId: plan.styleProfileId,
        registerVector: plan.registerVector
      };
      return unit;
    })];
  return {
    id: `discourse:${hashText(JSON.stringify({ plan: planHash(plan, hashText), units: units.map(unit => [unit.role, unit.frameIds]) })).slice(0, 20)}`,
    units,
    maxSentenceCount,
    targetDetailProfileId: plan.detailProfileId,
    targetStyleProfileId: plan.styleProfileId,
    boundaryProfile: plan.boundaryProfile,
    registerVector: plan.registerVector,
    audit: toJsonValue({
      source: "mouth.discourse-plan",
      maxSentenceCount,
      targetDetailProfileId: plan.detailProfileId,
      targetStyleProfileId: plan.styleProfileId,
      boundaryProfileId: plan.boundaryProfile.id,
      boundarySource: plan.boundaryProfile.boundarySource,
      unitRoles: units.map(unit => unit.role),
      boundaryKinds: units.map(unit => unit.boundaryBefore)
    })
  };
}

export function discourseItemsForFrames(frames: readonly RealizationFrame[]): Array<{ frame: RealizationFrame; role?: DiscourseUnitRole }> {
  const out: Array<{ frame: RealizationFrame; role?: DiscourseUnitRole }> = [];
  for (const frame of frames) {
    out.push({ frame });
    if (frame.caveat && frame.role !== "caveat") out.push({ frame, role: "caveat" });
  }
  return out;
}

export function orderFramesForDiscourse(frames: readonly RealizationFrame[], detailPolicy: DetailPolicy): RealizationFrame[] {
  const answer = frames.find(frame => frame.role === "answer");
  const supports = frames.filter(frame => frame.role === "support").slice(0, detailPolicy.maxSupportPoints);
  const examples = frames.filter(frame => frame.role === "example").slice(0, detailPolicy.maxExamples);
  const instructions = frames.filter(frame => frame.role === "instruction").slice(0, detailPolicy.maxInstructions);
  const caveats = frames.filter(frame => frame.role === "caveat").slice(0, detailPolicy.maxCaveats);
  const conclusions = frames.filter(frame => frame.role === "conclusion").slice(0, 1);
  return uniqueFrames([...(answer ? [answer] : []), ...supports, ...examples, ...instructions, ...caveats, ...conclusions]);
}

export function uniqueFrames(frames: readonly RealizationFrame[]): RealizationFrame[] {
  const seen = new Set<string>();
  const out: RealizationFrame[] = [];
  for (const frame of frames) {
    if (seen.has(frame.id)) continue;
    seen.add(frame.id);
    out.push(frame);
  }
  return out;
}

export function generationExtentForDiscourseUnit(frame: RealizationFrame, plan: SurfacePlan, detailPolicy: DetailPolicy): number {
  void plan;
  const base = detailPolicy.baseSurfaceUnitTarget;
  const atomMass = Math.min(10, frame.propositionAtoms.length * 2);
  const supportMass = Math.round(detailPolicy.density * 8);
  return Math.max(8, Math.min(48, base + atomMass + supportMass));
}

export function surfacePoints(input: SpeakInput, evidenceById: Map<string, EvidenceSpan>, constructForces: readonly SurfacePlan["constructForces"][number][], detailPolicy: DetailPolicy, hashText: (text: string) => string, forceAwareSurface?: ForceAwareSurface): SurfacePoint[] {
  const out: SurfacePoint[] = [];
  const support = clamp01(input.entailment.support);
  const contradiction = clamp01(input.entailment.contradiction);
  const constructForce = dominantConstructForce(constructForces);
  const learningSurface = learningSurfaceOverride(input.learningDecision);
  const semanticAnswer = semanticAnswerConstructState(input.construct);
  const invention = inventionConstructState(input.construct);
  const generatedSurface = generatedConstructSurface(input.construct);
  const runtimeSurface = forceAwareSurface;
  const certifiedProofGate = proofGateVerdict(input.entailment) === "certified";
  const nonCertifiedProofGate = Boolean(proofGateVerdict(input.entailment) && !certifiedProofGate);
  if (semanticAnswer && !invention) {
    out.push(...semanticAnswerSurfacePoints({ semanticAnswer, construct: input.construct, constructForce, hashText, detailPolicy, evidence: input.evidence, entailment: input.entailment }));
  } else {
    const answerText = runtimeSurface?.text ?? answerFromConstruct(input, constructForce);
    if (answerText) out.push({
      id: `surface:${hashText(`answer:${answerText}`).slice(0, 16)}`,
      constructNodeId: constructNodeForForce(input.construct, constructForce),
      proposition: answerText,
      force: runtimeSurface?.force ?? generatedSurface?.force ?? learningSurface?.force ?? outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds: invention ? invention.basisEvidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 8) : input.entailment.evidenceIds.slice(0, 5),
      caveat: runtimeSurface?.caveat ?? learningSurface?.caveat ?? generatedSurface?.caveat ?? caveatFor(input.entailment),
      role: "answer",
      support: runtimeSurface ? runtimeSurface.support : generatedSurface ? (invention ? generatedSurface.support : Math.min(support, generatedSurface.support)) : learningSurface ? Math.min(support, 0.44) : support,
      contradiction: learningSurface?.force === "contradicted" ? Math.max(contradiction, 0.72) : contradiction,
      realizationConstraints: toJsonValue({ constructForce, preserve: "claim-force", detailProfileId: detailPolicy.id, generatedConstruct: generatedSurface?.trace ?? null, forceAwareAnswerPolicy: runtimeSurface?.policy ?? null, forceAwareTrace: runtimeSurface?.trace ?? null, learningDecision: input.learningDecision ? { id: input.learningDecision.id, decisionKindId: input.learningDecision.decisionKindId, safeToAssert: input.learningDecision.safeToAssert } : null })
    });
    else if (!(input.semanticInput?.slots ?? []).some(slot => slot.roleId !== "mouth.role.semantic.frame" && admittedSemanticSlotSurface(input, slot.roleId, slot.value))) out.push({
      id: `surface:${hashText("answer:empty").slice(0, 16)}`,
      constructNodeId: constructNodeForForce(input.construct, constructForce),
      proposition: "",
      force: learningSurface?.force ?? outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds: [],
      role: "answer",
      support,
      contradiction,
      realizationConstraints: toJsonValue({ constructForce, emptySurface: true })
    });
  }
  for (const [index, slot] of (invention ? [] : (input.semanticInput?.slots ?? [])).slice(0, 24).entries()) {
    if (slot.roleId === "mouth.role.semantic.frame") continue;
    const proposition = admittedSemanticSlotSurface(input, slot.roleId, slot.value);
    if (!proposition) continue;
    const evidenceIds = (slot.evidenceIds ?? []).filter(id => evidenceById.has(String(id))).slice(0, 8);
    out.push({
      id: `surface:${hashText(`semantic-slot:${slot.id}:${proposition}`).slice(0, 16)}`,
      proposition,
      force: outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds,
      role: index === 0 && !out.some(point => point.role === "answer") ? "answer" : "support",
      support: Math.max(0.2, support),
      contradiction,
      realizationConstraints: toJsonValue({
        schema: input.semanticInput?.schema,
        authority: input.semanticInput?.authority,
        slotId: slot.id,
        roleId: slot.roleId,
        sourceId: slot.sourceId ?? null,
        relations: (input.semanticInput?.relations ?? []).filter(relation => relation.sourceSlotId === slot.id || relation.targetSlotId === slot.id)
      })
    });
  }
  for (const obligation of (invention ? [] : input.entailment.obligations).slice(0, detailPolicy.maxSupportPoints + detailPolicy.maxCaveats + 2)) {
    if (obligation.status !== "satisfied" && obligation.status !== "contradicted" && obligation.status !== "underdetermined") continue;
    if (certifiedProofGate && obligation.status === "underdetermined") continue;
    if (certifiedProofGate && obligation.status === "contradicted") continue;
    // Grounded posture only: an uncertified gate verdict suppresses the
    // obligation's surface points outright. In the generative posture the
    // points are emitted with their own force and caveat -- the verdict
    // labels the answer, it does not delete its content.
    if (input.proofPosture === "grounded" && nonCertifiedProofGate && obligation.status !== "contradicted") continue;
    const proposition = obligationPointText(obligation.claimText, obligation.reason, obligation.status);
    if (!proposition || out.some(point => point.proposition === proposition)) continue;
    out.push({
      id: `surface:${hashText(`${obligation.id}:${proposition}`).slice(0, 16)}`,
      proposition,
      force: obligation.status === "contradicted" ? "contradicted" : obligation.status === "underdetermined" ? "underdetermined" : "entailed",
      evidenceIds: obligation.evidenceIds.slice(0, 5),
      caveat: obligation.status === "underdetermined" ? surfaceCaveatReason(obligation.reason) : undefined,
      role: obligation.status === "contradicted" ? "caveat" : "support",
      support: obligation.support,
      contradiction: obligation.contradiction,
      realizationConstraints: toJsonValue({ obligationId: obligation.id, obligationKind: obligation.kind, required: obligation.required })
    });
  }
  const licensedMissingCaveats = invention || input.entailment.evidenceIds.length === 0
    ? []
    : input.entailment.missing.filter(missing => jsonRecord(missing.audit).surfaceDispositionId === "surface.caveat.append");
  for (const missing of licensedMissingCaveats.slice(0, detailPolicy.maxCaveats)) {
    const caveat = surfaceCaveatReason(missing.reason);
    if (!caveat || out.some(point => point.caveat === caveat || point.proposition === caveat)) continue;
    out.push({
      id: `surface:${hashText(`missing:${missing.id}:${caveat}`).slice(0, 16)}`,
      proposition: caveat,
      force: "underdetermined",
      evidenceIds: missing.evidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 5),
      caveat,
      role: "caveat",
      support: Math.max(0.2, support),
      contradiction,
      realizationConstraints: toJsonValue({ missingId: missing.id, obligationId: missing.obligationId, missingKind: missing.kind, required: missing.required })
    });
  }
  if (invention) {
    for (const claim of invention.claimBasis.slice(0, Math.max(2, detailPolicy.maxSupportPoints + 1))) {
      if (!claim.surface || out.some(point => point.proposition === claim.surface)) continue;
      const evidenceIds = claim.kind === "factual_premise" || claim.force === "observed"
        ? claim.evidenceIds.filter(id => invention.basisEvidenceIds.includes(id) && evidenceById.has(String(id))).slice(0, 5)
        : [];
      out.push({
        id: `surface:${hashText(`invention-claim:${claim.id}:${claim.surface}`).slice(0, 16)}`,
        constructNodeId: invention.nodeId,
        proposition: claim.surface,
        force: outputForceFromInventionClaim(claim.force),
        evidenceIds,
        role: claim.kind === "performance_prediction" ? "conclusion" : "support",
        support: claim.force === "observed" ? Math.max(0.3, generatedSurface?.support ?? 0.3) : Math.max(0.2, (generatedSurface?.support ?? 0.3) * 0.8),
        contradiction,
        realizationConstraints: toJsonValue({
          constructForce: "CreativeConstruct",
          inventionClaimBasis: claim,
          proofStatusId: invention.proofStatusId
        })
      });
    }
  }
  // A ProgramGraph attached to an invention is the invention's artifact and
  // validation context, not a second answer proposition.  Promoting its file
  // manifest to a required instruction frame lets an old artifact summary
  // displace the typed proposal that the creative construct actually owns.
  if (input.construct.program && !invention) {
    const programSurface = programSurfaceSummary(input.construct.program);
    out.push({
      id: `surface:${hashText(`program:${input.construct.program.id}`).slice(0, 16)}`,
      proposition: programPoint(programSurface),
      force: "bounded",
      evidenceIds: input.entailment.evidenceIds.slice(0, 5),
      role: "instruction",
      support: Math.max(0.42, support),
      contradiction,
      realizationConstraints: toJsonValue({ constructForce: "ProgramConstruct", artifactCount: input.construct.program.files.length, programSurface })
    });
  }
  for (const artifact of (invention ? [] : input.construct.artifacts).filter(item => !input.construct.program?.files.some(file => file.artifactId === item.artifactId)).slice(0, 4)) {
    const proposition = artifactPoint(artifact);
    out.push({
      id: `surface:${hashText(`artifact:${artifact.artifactId}:${artifact.path}`).slice(0, 16)}`,
      proposition,
      force: constructForce === "CreativeConstruct" ? "creative" : "bounded",
      evidenceIds: constructForce === "CreativeConstruct" && invention
        ? invention.basisEvidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 5)
        : input.entailment.evidenceIds.slice(0, 3),
      role: constructForce === "CreativeConstruct" ? "example" : "support",
      support: Math.max(0.34, support),
      contradiction,
      realizationConstraints: toJsonValue({ constructForce, artifactId: artifact.artifactId, mediaType: artifact.mediaType, role: artifact.role })
    });
  }
  return out.slice(0, 12);
}

export function semanticAnswerSurfacePoints(input: {
  semanticAnswer: SemanticAnswerConstructState;
  construct: ConstructGraph;
  constructForce: ConstructOutputForce;
  hashText: (text: string) => string;
  detailPolicy: DetailPolicy;
  evidence: readonly EvidenceSpan[];
  entailment: SemanticEntailmentResult;
}): SurfacePoint[] {
  const sourceFacts = uniquePriorBoundFacts(input.semanticAnswer.selectedFacts);
  const discourse = planTypedDiscourse({
    claims: sourceFacts.map(fact => ({
      id: semanticFactKey(fact),
      relationId: fact.relationId,
      forceClass: fact.forceClass,
      support: fact.support,
      activation: fact.activation,
      score: fact.score,
      contradiction: fact.contradiction,
      answerGrade: fact.answerGrade,
      finalQuestionFit: fact.finalQuestionFit,
      questionSlotScore: fact.questionSlotScore,
      pathScore: fact.pathScore,
      bridgeValue: fact.bridgeValue,
      roleScore: fact.roleScore
    })),
    relationOrder: input.semanticAnswer.selectedRelations,
    maxSupportPoints: input.detailPolicy.maxSupportPoints,
    maxCaveats: input.detailPolicy.maxCaveats
  });
  const factsByKey = new Map(sourceFacts.map(fact => [semanticFactKey(fact), fact]));
  const constructNodeId = constructNodeForForce(input.construct, input.constructForce);
  return discourse.units.flatMap(unit => {
    const fact = factsByKey.get(unit.claimId);
    if (!fact) return [];
    const index = unit.index;
    const support = Math.max(0.22, Math.min(0.76, Math.max(fact.support, fact.activation, fact.overlap)));
    const verdict = proofGateVerdict(input.entailment);
    // Observed force belongs to this typed proposition's actual source owner.
    // A certificate for another claim or a shared article is not sufficient.
    const observedOwner = fact.forceClass === "direct_evidence"
      && input.semanticAnswer.certificationBoundary.externalFactCertification
      && (verdict === undefined || verdict === "certified")
      && input.evidence.some(span => span.status === "promoted"
        && jsonRecord(span.trustVector).forceClass === "direct_evidence"
        && String(span.sourceVersionId) === fact.sourceVersionId
        && (fact.evidenceIds ?? []).includes(String(span.id))
        && input.semanticAnswer.certificationBoundary.evidenceSpanIds.includes(String(span.id))
        && input.semanticAnswer.certificationBoundary.sourceVersionIds.includes(String(span.sourceVersionId))
        && [fact.subject, fact.predicate, fact.object].every(surface =>
          exactSourceExcerptOwners(surface, [span]).length > 0));
    const force: OutputForce = unit.epistemicState === "contradicted" || verdict === "contradicted"
      ? "contradicted"
      : observedOwner ? "observed" : "bounded";
    return {
      id: `surface:${input.hashText(`semantic-answer:${fact.relationId}:${semanticFactKey(fact)}`).slice(0, 16)}`,
      constructNodeId,
      proposition: semanticQuestionMeaningSlot(fact, index),
      force,
      role: unit.role,
      support,
      contradiction: Math.max(fact.contradiction ?? 0, unit.epistemicState === "contradicted" ? 1 : 0),
      evidenceIds: input.semanticAnswer.certificationBoundary.externalFactCertification
        ? (fact.evidenceIds ?? []).map(id => id as EvidenceId)
        : [],
      realizationConstraints: toJsonValue({
        constructForce: input.constructForce,
        preserve: "semantic-answer-slots",
        typedDiscourseEpistemicState: unit.epistemicState,
        typedDiscourseUnitRole: unit.role,
        detailProfileId: input.detailPolicy.id,
        semanticAnswerFact: {
          subject: fact.subject,
          predicate: fact.predicate,
          object: fact.object,
          sourceNodeId: fact.sourceNodeId,
          targetNodeId: fact.targetNodeId,
          relationId: fact.relationId,
          forceClass: fact.forceClass,
          support: fact.support,
          activation: fact.activation,
          overlap: fact.overlap,
          score: fact.score,
          contradiction: Math.max(fact.contradiction ?? 0, unit.epistemicState === "contradicted" ? 1 : 0),
          sourceVersionId: fact.sourceVersionId ?? null,
          roleId: fact.roleId ?? null,
          alphaRhetoricalCentrality: fact.alphaRhetoricalCentrality ?? null,
          pathScore: fact.pathScore ?? null,
          roleScore: fact.roleScore ?? null,
          bridgeValue: fact.bridgeValue ?? null,
          backgroundPenalty: fact.backgroundPenalty ?? null,
          forceMeaning: fact.forceMeaning ?? null,
          certificationPower: fact.certificationPower ?? null,
          semanticQuality: fact.semanticQuality ?? null,
          graphQualityClassId: fact.graphQualityClassId ?? null,
          answerGrade: fact.answerGrade ?? null,
          cognitiveEdgeId: fact.cognitiveEdgeId ?? null,
          requestedSlotId: fact.requestedSlotId ?? null,
          relationRoleId: fact.relationRoleId ?? null,
          topicSenseId: fact.topicSenseId ?? null,
          finalQuestionFit: fact.finalQuestionFit ?? null,
          questionSlotId: fact.questionSlotId ?? null,
          questionSlotImportance: fact.questionSlotImportance ?? null,
          questionSlotScore: fact.questionSlotScore ?? null,
          questionSlotReasonIds: fact.questionSlotReasonIds ?? []
        },
        semanticAnswer: {
          questionShapeId: input.semanticAnswer.questionShapeId,
          selectedSubject: input.semanticAnswer.selectedSubject,
          forceId: input.semanticAnswer.forceId,
          boundaryId: input.semanticAnswer.boundaryId,
          answerSlotIds: input.semanticAnswer.answerSlots.filter(slot => slot.factKeys.includes(semanticFactKey(fact))).map(slot => slot.id),
          selectedRelations: input.semanticAnswer.selectedRelations,
          supportIds: input.semanticAnswer.supportIds,
          alphaRhetoricalPlan: input.semanticAnswer.alphaRhetoricalPlan ?? null,
          cognitiveFabric: input.semanticAnswer.cognitiveFabric ?? null,
          questionSlotPlan: input.semanticAnswer.questionSlotPlan ?? null,
          certificationBoundary: input.semanticAnswer.certificationBoundary
        }
      })
    };
  });
}

export function semanticQuestionMeaningSlot(fact: SemanticAnswerFact, index: number): string {
  const slot = fact.questionSlotId || fact.requestedSlotId || fact.relationRoleId || fact.roleId || "semantic_fact";
  return `semantic.answer.meaning_slot.${index + 1}.${hash32(slot).toString(16)}`;
}

export function realizationFramesForPlan(plan: SurfacePlan, hashText: (text: string) => string): RealizationFrame[] {
  const constructForce = dominantConstructForce(plan.constructForces);
  return plan.orderedPoints.map((point, index) => {
    const evidenceBinding = plan.evidenceBindings.find(binding => binding.pointId === point.id);
    const caveat = plan.caveatBindings.find(binding => binding.pointId === point.id);
    return {
      id: `frame:${hashText(`${point.id}:${index}:${point.force}`).slice(0, 16)}`,
      pointId: point.id,
      role: point.role,
      force: point.force,
      constructForce,
      propositionAtoms: propositionAtomsForPoint(point, plan.requiredTerms, hashText),
      requiredTerms: requiredTermsForPoint(point, plan.requiredTerms),
      forbiddenSurfaceIds: plan.forbiddenSurfaces,
      caveat,
      evidenceBinding,
      targetLanguage: plan.targetLanguage,
      targetScript: plan.targetScript,
      styleProfileId: plan.styleProfileId,
      registerVector: plan.registerVector,
      detailProfileId: plan.detailProfileId,
      semanticFrameIds: semanticFrameIdsFromPoint(point),
      ordering: {
        index,
        previousPointId: plan.orderedPoints[index - 1]?.id,
        nextPointId: plan.orderedPoints[index + 1]?.id,
        relation: "linear",
        weight: 1 / Math.max(1, index + 1)
      },
      realizationConstraints: point.realizationConstraints
    };
  });
}

export function propositionAtomsForPoint(point: SurfacePoint, requiredTerms: readonly SurfaceTerm[], hashText: (text: string) => string): PropositionAtom[] {
  const atoms: PropositionAtom[] = [];
  const add = (text: string, kind: PropositionAtom["kind"], source: string, weight: number, evidenceIds: readonly EvidenceId[] = point.evidenceIds) => {
    const clean = normalizeEvidenceSentence(text);
    if (!clean) return;
    const id = `atom:${hashText(`${point.id}:${kind}:${clean}`).slice(0, 16)}`;
    if (!atoms.some(atom => atom.id === id || atom.text === clean)) atoms.push({ id, text: clean, kind, source, weight: clamp01(weight), evidenceIds: [...evidenceIds] });
  };
  const semanticFact = semanticFactFromRealizationConstraints(point.realizationConstraints);
  if (semanticFact) {
    add(semanticFact.subject, "surface", semanticFact.sourceNodeId, 0.94);
    add(semanticFact.predicate, "surface", semanticFact.relationId, 0.9);
    add(semanticFact.object, "surface", semanticFact.targetNodeId, 0.9);
  } else {
    const primaryKind: PropositionAtom["kind"] = point.role === "instruction" ? "program" : point.role === "example" ? "artifact" : "claim";
    add(point.proposition, primaryKind, point.constructNodeId ?? point.id, Math.max(0.2, point.support));
  }
  if (point.caveat) add(point.caveat, "caveat", point.id, Math.max(0.2, point.contradiction));
  for (const symbol of invariantSymbols(point.proposition).slice(0, 16)) add(symbol.text, symbol.kind === "number" ? "quantity" : symbol.kind, point.id, symbol.kind === "number" ? 0.96 : 0.72);
  for (const term of requiredTerms.filter(term => containsSurface(point.proposition, term.text)).slice(0, 16)) add(term.text, term.text === point.proposition ? "surface" : "claim", term.source, term.weight, point.evidenceIds);
  return atoms.slice(0, 32);
}

export function requiredTermsForPoint(point: SurfacePoint, terms: readonly SurfaceTerm[]): SurfaceTerm[] {
  const semanticFact = semanticFactFromRealizationConstraints(point.realizationConstraints);
  if (semanticFact) return [];
  const local = terms.filter(term => containsSurface(point.proposition, term.text));
  const global = terms.filter(term => term.weight >= 0.8);
  const importedSurface = terms.filter(term => term.source === "language-memory" && term.weight >= 0.18).slice(0, 4);
  const correctionSurface = terms.filter(term => term.source === "correction" && term.weight >= 0.18).slice(0, 4);
  const byId = new Map<string, SurfaceTerm>();
  for (const term of [...local, ...global, ...importedSurface, ...correctionSurface]) byId.set(term.id, term);
  return [...byId.values()].sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text)).slice(0, 24);
}

export function semanticFrameIdsFromPoint(point: SurfacePoint): string[] {
  const constraints = jsonRecord(point.realizationConstraints);
  const direct = constraints.semanticFrameIds;
  return Array.isArray(direct) ? direct.filter((item): item is string => typeof item === "string") : [];
}

