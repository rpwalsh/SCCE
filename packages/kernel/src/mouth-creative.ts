// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { arrayRecords, jsonRecord, stringArrayFromJson } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { containsSurface, splitSurfaceSentences, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";



import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";

import { createCreativeEventSpeechGrammarIndex } from "./creative-event-speech-grammar.js";
import { renderDocumentParagraphs } from "./document-plan.js";
import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { languageMemorySourceSurfaces, type LanguageDiscourseMove, type LanguageMemoryRuntime, type LanguageMemoryRuntimeState, type LanguageMemoryScore } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { boundaryFormsForKind, boundaryProfileFor, DETAIL_PROFILE_IDS, detailPolicyForProfile, isInlineBoundary, isTerminalBoundary, resolveDetailProfileId, type BoundaryProfile, type ConstructForceInferenceResult, type DetailProfilePolicy } from "./control-plane-profiles.js";
import { canonicalStringify, clamp01, toJsonValue } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentInventory, prepareCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./unicode-segmentation-v2.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-creative. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleLearnedSurface, admissibleMouthSurface, currentOwnerRequestEvidence, mouthEchoQuestionText, semanticPreservation, speakConversationTurns } from "./mouth-admission.js";
import { InventionConstructState, anchoredTextForFrames, assembleAnchoredSurfaces, generationImportedPriorIds, hash32, inventionConstructState, mouthSourceSurfaces, overlapsClaim, ownedSentenceSurface, stringFrom, uniqueStrings } from "./mouth-assembly.js";
import { CreativeArtifactBinding, DiscourseAssembly, ImportedSurfacePiece, InventionSurfaceBinding, LearnedResponseExtentHint, MOUTH_GENERATION_EXTENT_LIMIT, MouthGenerationWorkBudget, SentenceCandidate, SurfaceCandidate, claimMouthGenerationWork } from "./mouth-candidate-types.js";

import { codePointOffsetAtUtf16, opaqueSurfaceId } from "./mouth-producers.js";
import { artifactPoint } from "./mouth-repair.js";

export function creativeCandidatesFromFrames(
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  languageMemory: LanguageMemoryRuntime,
  priorPieces: readonly ImportedSurfacePiece[],
  generationWorkBudget: MouthGenerationWorkBudget
): SurfaceCandidate[] {
  const invention = inventionConstructState(input.construct);
  if (!invention) {
    const artifact = creativeArtifactCandidate(input, discoursePlan);
    traceCreativeCandidateReachability({
      discoursePlan,
      plan,
      hasInvention: false,
      hasLearnedProposal: false,
      rejectionReason: "no_invention"
    });
    return artifact ? [artifact] : [];
  }
  const learnedProposal = learnedCreativeProposalCandidate(invention, plan, discoursePlan, input, priorPieces);
  if (!plan.realizationFrames.length) {
    traceCreativeCandidateReachability({
      discoursePlan,
      plan,
      hasInvention: true,
      hasLearnedProposal: Boolean(learnedProposal),
      rejectionReason: learnedProposal ? undefined : learnedProposalRejectionReason(invention, input)
    });
    return learnedProposal ? [learnedProposal] : [];
  }
  const frames = plan.realizationFrames;
  const constraintsFirst = [...frames].sort((left, right) =>
    right.requiredTerms.length - left.requiredTerms.length ||
    left.ordering.index - right.ordering.index ||
    left.id.localeCompare(right.id)
  );
  const actionFirst = [...frames].sort((left, right) =>
    creativeRoleRank(left.role) - creativeRoleRank(right.role) ||
    left.ordering.index - right.ordering.index ||
    left.id.localeCompare(right.id)
  );
  const variants: Array<{ id: string; style: string; frames: RealizationFrame[]; contextSymbols: string[] }> = [
    {
      id: "meaning-first",
      style: "surface.path.generated.creative.meaning_first",
      frames: [...frames],
      contextSymbols: [invention.proposalSurface, ...invention.claimBasis.map(row => row.surface)]
    },
    {
      id: "constraint-first",
      style: "surface.path.generated.creative.constraint_first",
      frames: constraintsFirst,
      contextSymbols: [...invention.constraints.map(row => row.surface), invention.proposalSurface]
    },
    {
      id: "action-first",
      style: "surface.path.generated.creative.action_first",
      frames: actionFirst,
      contextSymbols: [...actionFirst.flatMap(frame => frame.propositionAtoms.map(atom => atom.text)).reverse(), invention.proposalSurface]
    }
  ];
  const evidenceIds = invention.basisEvidenceIds.filter(id => input.evidence.some(span => String(span.id) === String(id)));
  const creativeRequiredTerms = creativeRequestContentTerms(input);
  const out: SurfaceCandidate[] = learnedProposal ? [learnedProposal] : [];
  for (const variant of variants) {
    const anchoredAssembly = creativeAnchoredAssembly(variant.id, variant.frames, discoursePlan, input.languageMemory);
    const generationExtent = claimMouthGenerationWork(
      generationWorkBudget,
      creativeLearnedGenerationExtent(input, discoursePlan)
    );
    if (generationExtent === undefined) break;
    const generation = languageMemory.generate({
      state: input.languageMemory,
      targetLanguageProfile: input.languageProfile,
      contextSymbols: uniqueStrings([
        input.entailment.claim.text,
        ...(input.dialogueUserStyleProfile?.preferredVocabulary ?? []),
        ...dialogueContinuityContextSymbols(input),
        ...variant.contextSymbols
      ].filter(Boolean)),
      requiredTerms: creativeRequiredTerms,
      semanticFrameIds: uniqueStrings([
        ...variant.frames.flatMap(frame => frame.semanticFrameIds),
        ...input.languageMemory.importedSemanticFrames.map(frame => frame.id).slice(0, 64)
      ]),
      frames: variant.frames,
      generationExtent,
      styleProfileId: discoursePlan.targetStyleProfileId,
      registerVector: discoursePlan.registerVector,
      detailProfileId: discoursePlan.targetDetailProfileId
    });
    const generatedText = tidySurface(generation.text);
    const learnedText = admissibleLearnedSurface(generatedText, generation) ? generatedText : "";
    const anchoredText = admissibleMouthSurface(anchoredAssembly.text) ? tidySurface(anchoredAssembly.text) : "";
    const text = learnedText && !out.some(candidate => candidate.text === learnedText)
      ? learnedText
      : anchoredText;
    if (!text) continue;
    const importedPieceIds = uniqueStrings([
      ...generationImportedPriorIds(generation),
      ...priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).map(piece => piece.id)
    ]);
    const generatedSentenceCandidates = creativeSurfaceSentenceUnits(text, discoursePlan, generation.discourse.moves)
      .map((unit, index): SentenceCandidate => ({
        unitId: discoursePlan.units[index]?.id ?? `disc:creative:${variant.id}:${index}`,
        role: unit.role,
        text: unit.text,
        generation,
        coveredRequiredTerms: stringArrayFromJson(jsonRecord(generation.audit).requiredTermIdsCovered),
        coveredPropositionAtoms: stringArrayFromJson(jsonRecord(generation.audit).propositionAtomIdsCovered),
        importedPriorIds: generationImportedPriorIds(generation),
        orderUsage: generation.orderUsage,
        preservationScore: semanticPreservation({ text: unit.text, plan, entailment: input.entailment }).score,
        stopReason: generation.stoppedBy
      }));
    out.push({
      id: `candidate:generated:creative:${variant.id}`,
      style: variant.style,
      path: "generated",
      claimBasis: "invented",
      inventionBinding: inventionSurfaceBinding(invention),
      text,
      evidenceIds,
      fit: clamp01(0.46 + generation.confidence * 0.34 + invention.noveltyScore * 0.12 + (1 - invention.riskScore) * 0.08),
      importedPieceIds,
      generation,
      discoursePlan,
      sentenceCandidates: generatedSentenceCandidates.length > 0 ? generatedSentenceCandidates : [{
        unitId: `disc:creative:${variant.id}`,
        role: "answer",
        text,
        generation,
        coveredRequiredTerms: stringArrayFromJson(jsonRecord(generation.audit).requiredTermIdsCovered),
        coveredPropositionAtoms: stringArrayFromJson(jsonRecord(generation.audit).propositionAtomIdsCovered),
        importedPriorIds: generationImportedPriorIds(generation),
        orderUsage: generation.orderUsage,
        preservationScore: semanticPreservation({ text, plan, entailment: input.entailment }).score,
        stopReason: generation.stoppedBy
      }],
      boundaryDecisions: generation.text.trim() ? generation.discourse.boundaries.map(boundary => ({
        fromUnitId: boundary.betweenMoveIds[0],
        toUnitId: boundary.betweenMoveIds[1],
        kind: "sentence" as const,
        text: boundary.text,
        source: boundary.source,
        boundarySource: discoursePlan.boundaryProfile.boundarySource,
        repeatedBoundaryPenalty: 0
      })) : anchoredAssembly.boundaryDecisions
    });
  }
  traceCreativeCandidateReachability({
    discoursePlan,
    plan,
    hasInvention: true,
    hasLearnedProposal: Boolean(learnedProposal),
    rejectionReason: out.length ? undefined : learnedProposalRejectionReason(invention, input)
  });
  return out;
}

export function traceCreativeCandidateReachability(input: {
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  hasInvention: boolean;
  hasLearnedProposal: boolean;
  rejectionReason?: string;
}): void {
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.creative_candidate.reachability",
    label: "mouth.speak",
    counts: {
      discourseUnits: input.discoursePlan.units.length,
      realizationFrames: input.plan.realizationFrames.length,
      hasInvention: input.hasInvention ? 1 : 0,
      hasLearnedProposal: input.hasLearnedProposal ? 1 : 0
    },
    support: { rejectionReason: input.rejectionReason ?? null }
  });
}

/** Preserve the generated surface while exposing its discourse units to the trace and judge. */
export function creativeSurfaceSentenceUnits(
  text: string,
  discoursePlan?: DiscoursePlan,
  discourseMoves?: readonly LanguageDiscourseMove[]
): Array<{ text: string; role: DiscourseUnitRole }> {
  const discourseUnitByFrameId = new Map<string, { unit: DiscourseUnit; index: number }>();
  for (const [index, unit] of (discoursePlan?.units ?? []).entries()) {
    for (const frameId of unit.frameIds ?? []) {
      if (!discourseUnitByFrameId.has(frameId)) discourseUnitByFrameId.set(frameId, { unit, index });
    }
  }
  return splitSurfaceSentences(text)
    .map(sentence => tidySurface(sentence))
    .filter(Boolean)
    .map((sentence, index) => {
      const move = discourseMoves?.[index];
      let typedUnitRow: { unit: DiscourseUnit; index: number } | undefined;
      for (const frameId of move?.frameIds ?? []) {
        const row = discourseUnitByFrameId.get(frameId);
        if (row && (!typedUnitRow || row.index < typedUnitRow.index)) typedUnitRow = row;
      }
      return {
        text: sentence,
        // Learned discourse moves carry the semantic alignment. Position is
        // only a fallback for older generation results without frame IDs.
        role: typedUnitRow?.unit.role ?? discoursePlan?.units[index]?.role ?? (index === 0 ? "answer" : "support")
      };
    });
}

export function unitIntervalJsonNumber(value: JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : undefined;
}

export function safeNonNegativeInteger(value: JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

export function dialogueContinuityContextSymbols(input: SpeakInput): string[] {
  return [
    ...(input.dialogueContinuity?.activeTask ? [input.dialogueContinuity.activeTask] : []),
    ...(input.dialogueContinuity?.establishedFacts ?? []),
    ...(input.dialogueContinuity?.unresolvedSlots ?? [])
  ].map(value => value.trim()).filter(Boolean).slice(0, 12);
}

export function creativeRequestContentTerms(input: SpeakInput): SurfaceTerm[] {
  const frameTerms = input.creativeRequestFrame
    ? creativeRequestFrameContentTerms(input.creativeRequestFrame, input.requestText ?? mouthEchoQuestionText(input))
    : [];
  if (frameTerms.length) return frameTerms;
  // The request's learned control spans leave its content role intact.
  const claimText = mouthEchoQuestionText(input);
  const requestText = creativeRequestContentSurface(claimText, input.requirementField);
  const tokens = [...requestText.matchAll(/[\p{Letter}\p{Mark}\p{Number}_]+/gu)].map(match => {
    const utf16Start = match.index ?? 0;
    const text = match[0];
    const start = [...requestText.slice(0, utf16Start)].length;
    return { text, start, end: start + [...text].length };
  });
  const selected = tokens
    .filter(token => [...token.text].length >= 3 || [...token.text].every(char => /\p{Number}/u.test(char)));
  const bySurface = new Map<string, SurfaceTerm>();
  for (const token of selected) {
    const key = token.text.normalize("NFKC").toLocaleLowerCase();
    if (!key || bySurface.has(key)) continue;
    bySurface.set(key, {
      id: `surface.term:${hash32(`creative:${key}`).toString(16)}`,
      text: token.text,
      source: "construct",
      weight: 0.88
    });
  }
  return [...bySurface.values()];
}

/**
 * Project typed request roles into realization constraints without teaching
 * Mouth a source-language vocabulary. The compiler owns interpretation; this
 * function only preserves the compiler's verified spans through realization.
 */
export function creativeRequestFrameContentTerms(frame: CreativeRequestFrame, requestText: string): SurfaceTerm[] {
  const roles = frame.focus.span.text === requestText && frame.arguments.length
    ? frame.arguments
    : [frame.focus, ...frame.arguments];
  const bySurface = new Map<string, SurfaceTerm>();
  for (const role of roles) {
    const span = role.span;
    if (span.charStart < 0 || span.charEnd <= span.charStart || span.charEnd > requestText.length) continue;
    if (requestText.slice(span.charStart, span.charEnd) !== span.text) continue;
    const text = span.text.trim();
    if (!text) continue;
    const units = [...text.matchAll(/[\p{Letter}\p{Mark}\p{Number}_]+/gu)].map(match => match[0]).filter(unit => [...unit].length >= 3 || [...unit].every(char => /\p{Number}/u.test(char)));
    for (const unit of units) {
      const key = unit.normalize("NFKC").toLocaleLowerCase();
      if (!key || bySurface.has(key)) continue;
      bySurface.set(key, {
        id: `surface.term:${hash32(`creative:${key}`).toString(16)}`,
        text: unit,
        source: "construct",
        weight: 0.92
      });
    }
  }
  return [...bySurface.values()];
}

export function creativeResponseExtentHints(input: SpeakInput): LearnedResponseExtentHint[] {
  const hints: LearnedResponseExtentHint[] = [];
  const seen = new Set<string>();
  for (const requirement of input.requirementField?.requiredFeatures ?? []) {
    const trace = jsonRecord(requirement.trace);
    const activationTrace = jsonRecord(trace.activationTrace);
    const responseExtent = jsonRecord(activationTrace.responseExtent);
    const unitSurface = stringFrom(responseExtent.unitSurface);
    const wordsPerUnit = typeof responseExtent.wordsPerUnit === "number"
      && Number.isFinite(responseExtent.wordsPerUnit)
      ? responseExtent.wordsPerUnit
      : 0;
    if (!unitSurface || !Number.isFinite(wordsPerUnit) || wordsPerUnit <= 0) continue;
    const key = `${requirement.origin.learnedFrameOrPatternId}\u0001${requirement.origin.requestSpan.charStart}\u0001${unitSurface}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hints.push({
      unitSurface,
      wordsPerUnit,
      requestSpan: {
        charStart: requirement.origin.requestSpan.charStart,
        charEnd: requirement.origin.requestSpan.charEnd
      },
      sourcePatternId: requirement.origin.learnedFrameOrPatternId
    });
  }
  return hints;
}

export function creativeLearnedGenerationExtent(input: SpeakInput, discoursePlan: DiscoursePlan): number {
  const plannedExtent = discoursePlan.units.reduce(
    (total, unit) => total + unit.generationExtent,
    0
  ) || 64;
  return resolveLearnedCreativeGenerationExtent({
    requestText: input.entailment.claim.text,
    hints: creativeResponseExtentHints(input),
    plannedExtent
  });
}

export function resolveLearnedCreativeGenerationExtent(input: {
  requestText: string;
  hints: readonly LearnedResponseExtentHint[];
  plannedExtent: number;
  maxExtent?: number;
}): number {
  const maxExtent = Math.max(1, Math.floor(input.maxExtent ?? MOUTH_GENERATION_EXTENT_LIMIT));
  const requestPoints = [...input.requestText];
  const learnedExtent = input.hints
    .map(hint => {
      const prefix = requestPoints.slice(
        Math.max(0, hint.requestSpan.charStart - 32),
        hint.requestSpan.charStart
      ).join("");
      const numericSurfaces = prefix.match(/[0-9]+(?:[.,][0-9]+)*/gu) ?? [];
      const quantitySurface = numericSurfaces.at(-1);
      if (!quantitySurface) return 0;
      const quantity = Number(quantitySurface.replace(/,(?=[0-9]{3}(?:\D|$))/gu, ""));
      return Number.isFinite(quantity) && quantity > 0
        ? quantity * hint.wordsPerUnit
        : 0;
    })
    .filter(value => Number.isFinite(value) && value > 0)
    .sort((left, right) => right - left)[0] ?? 0;
  return Math.max(24, Math.min(
    maxExtent,
    Math.ceil(Math.max(input.plannedExtent, learnedExtent))
  ));
}

export function structuralCreativeSelectionBindingFromSurface(candidate: Pick<SurfaceCandidate, "id" | "audit">): {
  semanticCandidateId: string;
  semanticPlanId: string;
  surfaceRealizationId: string;
} | undefined {
  const binding = jsonRecord(jsonRecord(candidate.audit).selectionBinding);
  const semanticCandidateId = stringFrom(binding.semanticCandidateId);
  const semanticPlanId = stringFrom(binding.semanticPlanId);
  const surfaceRealizationId = stringFrom(binding.surfaceRealizationId);
  if (!semanticCandidateId || !semanticPlanId || !surfaceRealizationId) return undefined;
  if (surfaceRealizationId !== candidate.id) return undefined;
  return { semanticCandidateId, semanticPlanId, surfaceRealizationId };
}

export function structuralCreativeLanguageScore(candidate: SurfaceCandidate, input: SpeakInput): LanguageMemoryScore {
  const audit = jsonRecord(candidate.audit);
  const typedEventGraph = jsonRecord(audit.typedEventGraph);
  const importedBundleIds = uniqueStrings(
    arrayRecords(typedEventGraph.events)
      .map(event => stringFrom(event.constructionBundleId))
      .filter((id): id is string => Boolean(id))
  );
  const semanticSelectionValue = clamp01(
    input.selectedCandidate?.scores.languageRealizability
    ?? input.selectedCandidate?.scores.realizability
    ?? candidate.fit
  );
  const binding = structuralCreativeSelectionBindingFromSurface(candidate);
  return {
    activation: semanticSelectionValue,
    information: 0,
    fit: semanticSelectionValue,
    orderScores: [],
    audit: toJsonValue({
      source: "mouth.universal_structural_creative.score",
      role: "selected_semantic_plan_realization_feature",
      selectionCompetitive: false,
      calibrated: false,
      featureStatus: "provisional_uncalibrated",
      semanticCandidateId: binding?.semanticCandidateId ?? null,
      semanticPlanId: binding?.semanticPlanId ?? null,
      surfaceRealizationId: binding?.surfaceRealizationId ?? null,
      value: semanticSelectionValue,
      candidateScoreTrace: input.selectedCandidate?.scoreTrace ?? [],
      importedConstructionBundleIdsUsed: importedBundleIds,
      hiddenWeights: false
    })
  };
}

export function learnedCreativeProposalCandidate(
  invention: InventionConstructState,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[]
): SurfaceCandidate | undefined {
  const trace = jsonRecord(invention.trace);
  const realization = jsonRecord(trace.proposalRealization);
  const realizationPath = stringFrom(realization.path);
  if (realizationPath !== "learned_continuation" && realizationPath !== "learned_structural_composition") return undefined;
  const text = tidySurface(invention.proposalSurface);
  if (!text || !admissibleMouthSurface(text)) return undefined;
  // A plan skeleton that echoes the request is not a creative answer.
  if (surfaceEchoesPrompt(text, mouthEchoQuestionText(input))) return undefined;
  const evidenceIds = invention.basisEvidenceIds.filter(id => input.evidence.some(span => String(span.id) === String(id)));
  const sourcePieceIds = uniqueStrings([
    ...stringArrayFromJson(realization.sourcePieceIds),
    ...stringArrayFromJson(realization.structuralSourceIds),
    ...invention.basisPriorIds
  ]);
  return {
    id: "candidate:generated:creative:learned-proposal",
    style: "surface.path.generated.creative.learned_proposal",
    path: "generated",
    claimBasis: "invented",
    text,
    evidenceIds,
    fit: clamp01(0.72 + invention.supportScore * 0.12 + invention.noveltyScore * 0.1 + (1 - invention.riskScore) * 0.06),
    inventionBinding: inventionSurfaceBinding(invention),
    importedPieceIds: uniqueStrings([
      ...sourcePieceIds,
      ...priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).map(piece => piece.id)
    ]),
    discoursePlan,
    boundaryDecisions: []
  };
}

export function learnedProposalRejectionReason(invention: InventionConstructState, input: SpeakInput): string | undefined {
  const realizationPath = stringFrom(jsonRecord(jsonRecord(invention.trace).proposalRealization).path);
  if (realizationPath !== "learned_continuation" && realizationPath !== "learned_structural_composition") return "no_learned_realization_path";
  const text = tidySurface(invention.proposalSurface);
  if (!text || !admissibleMouthSurface(text)) return "invalid_surface";
  if (surfaceEchoesPrompt(text, mouthEchoQuestionText(input))) return "prompt_echo";
  return undefined;
}

/** Selected event ports bind only source-aligned grammar slots; the shared realizer owns every emitted byte. */
export function selectedStructuralCreativeCandidate(input: SpeakInput, discoursePlan: DiscoursePlan, hasher: Hasher, audit: Record<string, JsonValue>): SurfaceCandidate | undefined {
  const invention = inventionConstructState(input.construct);
  const frame = input.creativeRequestFrame;
  const selected = input.selectedCandidate;
  const reject = (reasonId: string, detail: Record<string, JsonValue> = {}): undefined => {
    Object.assign(audit, { status: "rejected", reasonId, ...detail });
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.selected_creative_event.realization", label: "mouth.speak", support: audit
    });
    return undefined;
  };
  audit.schema = "scce.mouth.selected_creative_event_realization.v1";
  if (!invention || invention.realizationPath !== "mouth_realization_deferred") {
    Object.assign(audit, { status: "bypassed_not_applicable", reasonId: "no_selected_event_plan" });
    return undefined;
  }
  if (!selected || selected.kind !== "creative-candidate" || !frame) return reject("selected_event_request_binding_missing");
  const selectedAudit = jsonRecord(selected.audit);
  const selectedConstructIds = new Set([...(selected.constructIds ?? []), ...stringArrayFromJson(selectedAudit.constructIds), stringFrom(selectedAudit.constructId)].filter(Boolean));
  if (!selectedConstructIds.has(String(invention.nodeId))) return reject("selected_event_construct_mismatch");
  const semanticPlan = jsonRecord(jsonRecord(invention.trace).structuralSemanticPlan);
  if (semanticPlan.schema !== "scce.structural_semantic_plan.v2" || semanticPlan.id !== invention.semanticPlanId
    || semanticPlan.selectionAuthority !== "candidate_engine_and_judge" || semanticPlan.surfaceRealizationCompetitive !== false) return reject("selected_event_semantic_plan_invalid");
  const events = arrayRecords(semanticPlan.events);
  audit.selectedBundleIds = semanticPlan.sourceBundleIds ?? [];
  audit.selectedEventCount = events.length;
  audit.realizedEventCount = 0;
  if (!events.length) return reject("selected_event_plan_empty");
  const turns = speakConversationTurns(input);
  const request = input.requestText ?? mouthEchoQuestionText(input);
  const ownerTurn = turns.find(turn => turn.roleId === "session.role.owner" && turn.surface === request);
  if (!ownerTurn) return reject("selected_event_owner_turn_missing");
  const requestPoints = [...request];
  const surfaces: string[] = [];
  const formLiterals: Array<{ id: string; text: string }> = [];
  const realizations: JsonValue[] = [];
  const grammarIndex = createCreativeEventSpeechGrammarIndex(input.languageMemory.importedConstructionBundles);
  const selectedEvents: Array<{ event: DurableCreativeEventConstruction; sourceBundle: DurableLanguageConstructionBundle; eventIndex: number;
    modelId: string; sourceObserved: boolean;
    replacements: Array<{ port: DurableCreativeEventConstruction["argumentFrame"]["bindings"][number]; span: CreativeRequestFrame["arguments"][number]["span"] }> }> = [];
  for (const [eventIndex, planned] of events.entries()) {
    const sourceBundle = input.languageMemory.importedConstructionBundles.find(bundle => bundle.id === planned.bundleId);
    const event = sourceBundle?.creativeEvents?.find(event => event.id === planned.eventId && event.constructionId === planned.constructionId
      && event.sourceVersionId === planned.sourceVersionId && event.evidenceId === planned.evidenceId && event.relationId === planned.relationId);
    if (!sourceBundle || !event || !stringArrayFromJson(semanticPlan.sourceBundleIds).includes(sourceBundle.id)) return reject("selected_event_source_witness_missing", { eventIndex, eventId: planned.eventId ?? null });
    const compatibility = creativeEventCompatibilityDecision(input.languageMemory.creativeEventCompatibilityModels, frame, event);
    if (!compatibility || compatibility.modelId !== planned.compatibilityModelId || compatibility.modelVersion !== planned.compatibilityModelVersion
      || (compatibility.qualification !== "source_observed" && !(compatibility.posterior! >= compatibility.threshold!))) return reject("selected_event_compatibility_refused", { eventIndex, eventId: event.id });
    const replacements = arrayRecords(planned.requestRoleBindings).map(binding => {
      const port = event.argumentFrame.bindings.find(port => port.roleId === binding.eventRoleId);
      const argument = frame.arguments.find(argument => argument.id === binding.requestArgumentId && argument.roleId === binding.requestRoleId);
      if (!port || !argument || binding.admissible !== true) return undefined;
      const roleDecision = creativeEventRoleDecision(input.languageMemory.creativeEventCompatibilityModels, frame, argument.roleId, port.roleId, event);
      if (!roleDecision || (roleDecision.qualification !== "source_observed" && !(roleDecision.posterior! >= roleDecision.threshold!))) return undefined;
      const span = argument.span;
      if (span.charStart < 0 || span.charEnd <= span.charStart || span.charEnd > requestPoints.length
        || requestPoints.slice(span.charStart, span.charEnd).join("") !== span.text
        || canonicalStringify(binding.requestSpan) !== canonicalStringify(span)) return undefined;
      return { port, span };
    });
    if (replacements.some(row => !row)) return reject("selected_event_request_role_refused", { eventIndex, eventId: event.id });
    selectedEvents.push({ event, sourceBundle, eventIndex, modelId: compatibility.modelId, sourceObserved: compatibility.qualification === "source_observed",
      replacements: replacements.filter((row): row is NonNullable<typeof row> => Boolean(row)) });
  }
  const firstEvent = selectedEvents[0]!;
  const sourceModel = selectedEvents.every(row => row.sourceObserved && row.modelId === firstEvent.modelId && row.event.profileId === firstEvent.event.profileId)
    ? input.languageMemory.creativeEventCompatibilityModels.find(model => model.id === firstEvent.modelId) : undefined;
  const utterances = sourceModel ? creativeSourceUtterances(sourceModel, firstEvent.event.profileId, hasher)
    .filter(utterance => frame.sourceActivationIds.includes(utterance.requestFrameId) && selectedEvents.every(row => utterance.eventIds.includes(row.event.id))) : [];
  if (utterances.length > 1) return reject("selected_source_utterance_ambiguous", { bindingIds: utterances.map(utterance => utterance.bindingId) });
  const utterance = utterances[0];
  if (sourceModel?.reliability === "source_observed" && !utterance) return reject("selected_source_utterance_speech_grammar_refused", { modelId: sourceModel.id });
  const speechBundleIds: string[] = [];
  let conversationPlan: ConversationPlanReceipt | undefined;
  audit.selectedConstructionForm = utterance ? { kind: "declared_source_reply", bindingId: utterance.bindingId } : { kind: "source_event_frame" };
  if (utterance) {
    const realized = realizeCreativeSourceUtterance({ utterance, bundles: input.languageMemory.importedConstructionBundles,
      frame, requestText: request, ownerTurnId: ownerTurn.turnId, turns, semanticPlanId: invention.semanticPlanId!, hasher,
      cycleConsistencyByConstructionId: input.cycleConsistencyByConstructionId });
    if (!realized) return reject("selected_source_utterance_speech_grammar_refused", { utteranceBindingId: utterance.bindingId });
    const sourceExample = realized.bundle.sourceExamples.find(example => example.id === realized.exampleId)!;
    const roles = sourceExample.roles.map(role => {
      const source = utterance.roles.find(source => source.slotIndex === role.slotIndex && source.occurrenceIndex === role.occurrenceIndex);
      const argument = source && frame.arguments.find(argument => argument.roleId === source.requestRoleId);
      return argument ? { roleId: role.roleId, occurrenceId: role.occurrenceId, sourceTurnId: ownerTurn.turnId,
        startCodePoint: argument.span.charStart, endCodePoint: argument.span.charEnd } : undefined;
    });
    if (roles.some(role => !role)) return reject("selected_source_utterance_role_receipt_missing");
    conversationPlan = { schema: "scce.conversation_plan_receipt.v1", authority: "conversation_bound", externallyFactual: false, evidenceIds: [],
      planId: realized.plan.id, continuationKey: utterance.requestFrameId, bundleId: realized.bundle.id, constructionId: realized.realization.constructionId,
      realizationId: realized.realization.id, profileId: realized.bundle.targetProfileId, sourceVersionIds: [...realized.bundle.sourceVersionIds],
      surfaceHash: hasher.digestHex(realized.realization.text), roles: roles.filter((role): role is NonNullable<typeof role> => Boolean(role)),
      realizationSteps: realized.realization.trace.filter(part => part.outputEnd > part.outputStart).map((part, order) => ({
        id: `part.${order}`, order, kind: part.kind,
        startCodePoint: codePointOffsetAtUtf16(realized.realization.text, part.outputStart), endCodePoint: codePointOffsetAtUtf16(realized.realization.text, part.outputEnd) })) };
    surfaces.push(realized.realization.text);
    speechBundleIds.push(realized.bundle.id);
    formLiterals.push({ id: `construction_form.${realized.realization.constructionId}.${utterance.sourceVersionId}`, text: realized.sourceSurface });
    for (const row of selectedEvents) realizations.push(toJsonValue({ eventId: row.event.id,
      constructionId: realized.realization.constructionId, exampleId: realized.exampleId, utteranceBindingId: utterance.bindingId }));
    audit.realizedEventCount = selectedEvents.length;
    audit.referenceBindings = utterance.requestRoles.flatMap(role => role.reference ? [{ requestRoleId: role.requestRoleId,
      patternId: role.reference.patternId, referentId: role.reference.referentId, propertyId: role.reference.propertyId,
      basis: role.reference.basis, occurrenceIds: role.reference.occurrences.map(occurrence => occurrence.sourceOccurrenceId) }] : []);
    audit.utteranceBindingId = utterance.bindingId;
  } else for (const { event, sourceBundle, eventIndex, replacements } of selectedEvents) {
    const grammar = grammarIndex.forEvent(event);
    if (!grammar.length) return reject("selected_event_source_speech_grammar_missing", { eventIndex, eventId: event.id, sourceBundleId: sourceBundle.id, sourceVersionId: event.sourceVersionId });
    let admitted: { text: string; constructionId: string; exampleId: string } | undefined;
    const grammarRejections = new Set<string>();
    for (const { bundle, example } of grammar) {
      const slots: Array<SurfaceMeaningPlan["slots"][number]> = example.roles.map((role, slotIndex) => {
        const replacement = replacements.find(row => row && example.surfaceStartCodePoint + role.startCodePoint === row.port.startCodePoint
          && example.surfaceStartCodePoint + role.endCodePoint === row.port.endCodePoint);
        const id = opaqueSurfaceId(hasher, "creative_slot", [invention.semanticPlanId, event.id, role.occurrenceId]);
        return { roleId: role.roleId, occurrenceId: role.occurrenceId, variants: [{ id, profileKey: bundle.targetProfileId,
          surface: replacement?.span.text ?? role.surface, evidenceIds: replacement ? [] : [example.evidenceId],
          ...(replacement ? { conversationInternalLicence: { schema: CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, variantId: id, slotIndex,
            conversationId: "conversation.current", sourceTurnId: ownerTurn.turnId, startCodePoint: replacement.span.charStart, endCodePoint: replacement.span.charEnd } } : {}) }] };
      });
      for (const role of example.nullRoles) slots.push({ roleId: role.roleId, occurrenceId: role.occurrenceId, realization: "null", variants: [], evidenceIds: [example.evidenceId] });
      const realized = realizeLearnedSurface({ hasher, constructions: bundle.constructions, formClasses: bundle.formClasses, conversationTurns: turns,
        cycleConsistencyByConstructionId: input.cycleConsistencyByConstructionId,
        plan: { id: opaqueSurfaceId(hasher, "creative_plan", [invention.semanticPlanId, eventIndex, example.id]), profileKey: bundle.targetProfileId,
          roleSignature: [...new Set(slots.map(slot => slot.roleId))], slots } });
      if (realized.status !== "realized") { grammarRejections.add(realized.rejection.code); continue; }
      admitted = { text: realized.realization.text, constructionId: realized.realization.constructionId, exampleId: example.id };
      speechBundleIds.push(bundle.id);
      formLiterals.push({ id: `construction_form.${realized.realization.constructionId}.${example.sourceVersionId}`, text: example.surface });
      break;
    }
    if (!admitted) return reject("selected_event_source_speech_grammar_refused", { eventIndex, eventId: event.id, grammarWitnesses: grammar.length, rejectionIds: [...grammarRejections].sort() });
    if (!surfaces.includes(admitted.text)) surfaces.push(admitted.text);
    realizations.push(toJsonValue({ eventId: event.id, ...admitted }));
    audit.realizedEventCount = realizations.length;
  }
  const text = renderDocumentParagraphs(surfaces);
  if (!text || !admissibleMouthSurface(text)) return reject("selected_event_document_refused");
  const id = `candidate:generated:creative:realizer:${hasher.digestHex(canonicalStringify([invention.semanticPlanId, realizations, text]))}`;
  Object.assign(audit, { status: "realized", reasonId: "selected_event_source_speech_grammar_realized", candidateId: id, realizations });
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.selected_creative_event.realization", label: "mouth.speak", support: audit
  });
  return { id, ...(conversationPlan ? { conversationPlan } : {}), style: "surface.path.generated.creative.source_construction", path: "generated", claimBasis: "invented", text,
    evidenceIds: [], fit: invention.supportScore, importedPieceIds: uniqueStrings([...stringArrayFromJson(semanticPlan.sourceBundleIds), ...speechBundleIds]), discoursePlan,
    inventionBinding: inventionSurfaceBinding(invention), constructionFormLiterals: formLiterals, exactSurface: true,
    audit: toJsonValue({ source: "mouth.selected_event_source_construction", realizations, referenceBindings: audit.referenceBindings ?? [],
      selectionBinding: { semanticCandidateId: selected.id, semanticPlanId: invention.semanticPlanId, surfaceRealizationId: id } }) };
}

export function selectedNonEventCreativeMouthHandoff(input: SpeakInput): boolean {
  if (input.requestedAuthority !== "creative") return false;
  const invention = inventionConstructState(input.construct);
  if (!invention) return false;
  const realization = jsonRecord(jsonRecord(invention.trace).proposalRealization);
  return realization.path === "mouth_non_event_realization_deferred";
}

export function inventionSurfaceBinding(invention: InventionConstructState): InventionSurfaceBinding | undefined {
  if (!invention.realizationPath) return undefined;
  const inventionClaimIds = invention.claimBasis
    .filter(claim => claim.kind === "invention" && claim.force === "invented")
    .map(claim => claim.id);
  if (!inventionClaimIds.length) return undefined;
  const factualPremises = invention.claimBasis
    .filter(claim => claim.kind === "factual_premise" && claim.evidenceIds.length > 0)
    .map(claim => ({ claimId: claim.id, surface: claim.surface, evidenceIds: uniqueStrings(claim.evidenceIds.map(String)) }));
  const premiseEvidenceIds = new Set(factualPremises.flatMap(premise => premise.evidenceIds));
  if (premiseEvidenceIds.size && [...premiseEvidenceIds].some(id => !invention.basisEvidenceIds.some(evidenceId => String(evidenceId) === id))) return undefined;
  return {
    schema: "scce.mouth.invention_surface_binding.v1",
    constructNodeId: String(invention.nodeId),
    realizationPath: invention.realizationPath,
    ...(invention.semanticPlanId ? { semanticPlanId: invention.semanticPlanId } : {}),
    inventionClaimIds,
    factualPremises
  };
}

export function licensedInventionBinding(candidate: SurfaceCandidate, input: SpeakInput): InventionSurfaceBinding | undefined {
  const state = inventionConstructState(input.construct);
  const binding = candidate.inventionBinding;
  if (!state || !binding || candidate.claimBasis !== "invented") return undefined;
  const expected = inventionSurfaceBinding(state);
  if (!expected
    || binding.schema !== expected.schema
    || binding.constructNodeId !== expected.constructNodeId
    || binding.realizationPath !== expected.realizationPath
    || binding.semanticPlanId !== expected.semanticPlanId
    || binding.inventionClaimIds.join("\u0000") !== expected.inventionClaimIds.join("\u0000")
    || JSON.stringify(binding.factualPremises) !== JSON.stringify(expected.factualPremises)) return undefined;
  const licensedEvidenceIds = new Set(expected.factualPremises.flatMap(premise => premise.evidenceIds));
  const candidateEvidenceIds = uniqueStrings(candidate.evidenceIds.map(String));
  if (candidateEvidenceIds.some(id => !licensedEvidenceIds.has(id))) return undefined;
  if ([...licensedEvidenceIds].some(id => !input.evidence.some(span => String(span.id) === id))) return undefined;
  return expected;
}

/**
 * One bounded learned continuation for an ordinary creative turn. This is
 * deliberately a normal candidate: the surface-energy judge still chooses
 * among it, learned constructions, and frame assembly.
 */
export function directCreativeSectionCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntime,
  budget: MouthGenerationWorkBudget
): SurfaceCandidate | undefined {
  const generationExtent = claimMouthGenerationWork(budget, 160);
  if (generationExtent === undefined) return undefined;
  const typedInvention = inventionConstructState(input.construct);
  const typedInventionBinding = typedInvention ? inventionSurfaceBinding(typedInvention) : undefined;
  const requestTerms = creativeRequestContentTerms(input);
  const realization = realizeCreativeSection({
    languageMemory,
    state: input.languageMemory,
    targetLanguageProfile: input.languageProfile,
    requestText: mouthEchoQuestionText(input),
    requirementField: input.requirementField,
    sectionGoal: input.requirementField
      ? creativeRequestContentSurface(mouthEchoQuestionText(input), input.requirementField)
      : input.entailment.claim.text,
    priorSurfaceTexts: input.evidence.filter(span => !currentOwnerRequestEvidence(span, input)).slice(0, 2).map(span => span.text).filter(Boolean),
    narrativeConditioning: input.narrativeConditioning,
    topicVocabulary: requestTerms.map(term => term.text),
    requiredContentTerms: requestTerms.map(term => term.text),
    casingSourceTexts: input.evidence.slice(0, 4).map(span => span.text).filter(Boolean),
    targetLanguage: input.targetLanguage,
    targetScript: input.targetScript,
    generationExtent
  });
  if (!realization.accepted || !admissibleMouthSurface(realization.text)) return undefined;
  // This lane is invented, so it has no evidence claim to validate. It still
  // must remain attached to the request-derived section meaning when typed
  // content terms were available; otherwise a fluent unrelated continuation
  // can outrank the frame-backed creative candidates.
  if (requestTerms.length && !requestTerms.some(term => containsSurface(realization.text, term.text))) return undefined;
  return {
    id: "candidate:generated:creative:direct-section",
    style: "surface.path.generated.creative.direct_section",
    path: "generated",
    claimBasis: "invented",
    text: realization.text,
    evidenceIds: [],
    fit: clamp01(0.68 + (realization.generationAudit?.confidence ?? 0) * 0.2),
    ...(typedInventionBinding ? { inventionBinding: typedInventionBinding } : {}),
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: [],
    audit: toJsonValue({
      source: "mouth.creative.direct_section",
      requestTermIds: requestTerms.map(term => term.id),
      realization: realization.generationAudit ?? null
    })
  };
}

export function creativeArtifactCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
  const artifactSurfaces = uniqueStrings(creativeArtifactSurfaceRows(input).map(row => row.surface).filter(Boolean));
  if (!artifactSurfaces.length) return undefined;
  const text = ownedSentenceSurface(artifactSurfaces, mouthSourceSurfaces(input));
  if (!admissibleMouthSurface(text)) return undefined;
  return {
    id: "candidate:generated:creative:artifact",
    style: "surface.path.generated.creative.artifact",
    path: "generated",
    claimBasis: "invented",
    text,
    evidenceIds: [],
    fit: 0.72,
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: []
  };
}

export function creativeArtifactSurfaceRows(input: SpeakInput): Array<{
  artifact: ConstructGraph["artifacts"][number];
  surface: string;
}> {
  return input.construct.artifacts.slice(0, 4).map(artifact => ({ artifact, surface: artifactPoint(artifact) }));
}

export function licensedCreativeArtifactBinding(
  candidate: SurfaceCandidate,
  input: SpeakInput,
  hashText: (text: string) => string
): CreativeArtifactBinding | undefined {
  if (candidate.style !== "surface.path.generated.creative.artifact" || candidate.claimBasis !== "invented") return undefined;
  const rows = creativeArtifactSurfaceRows(input).filter(row => Boolean(row.surface));
  if (!rows.length) return undefined;
  const expectedSurface = ownedSentenceSurface(uniqueStrings(rows.map(row => row.surface)), mouthSourceSurfaces(input));
  if (!expectedSurface || candidate.text !== expectedSurface) return undefined;
  const artifacts = rows.map(({ artifact }) => {
    const artifactId = String(artifact.artifactId);
    const path = String(artifact.path ?? "");
    const mediaType = String(artifact.mediaType ?? "");
    const contentHash = String(artifact.contentHash ?? "");
    const role = String(artifact.role ?? "");
    if (!artifactId || !path || !mediaType || !contentHash || !role
      || contentHash !== `sha256_${hashText(artifact.content)}`) return undefined;
    return { artifactId, path, mediaType, contentHash, role };
  });
  if (artifacts.some(artifact => !artifact)) return undefined;
  return {
    schema: "scce.mouth.construct_artifact_binding.v1",
    artifacts: artifacts as CreativeArtifactBinding["artifacts"],
    surfaceHash: hashText(expectedSurface)
  };
}

export function creativeAnchoredAssembly(
  variantId: string,
  frames: readonly RealizationFrame[],
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntimeState
): DiscourseAssembly {
  const discourseUnitByFrameId = new Map<string, DiscourseUnit>();
  for (const unit of discoursePlan.units) {
    for (const frameId of unit.frameIds) {
      if (!discourseUnitByFrameId.has(frameId)) discourseUnitByFrameId.set(frameId, unit);
    }
  }
  const units = frames.map((frame, index): DiscourseUnit => {
    const existing = discourseUnitByFrameId.get(frame.id);
    return {
      ...(existing ?? {
        role: frame.role,
        groupId: `discourse.group.creative.${frame.role}`,
        generationExtent: Math.max(12, frame.propositionAtoms.length * 6),
        targetDetailProfileId: discoursePlan.targetDetailProfileId,
        targetStyleProfileId: discoursePlan.targetStyleProfileId,
        registerVector: discoursePlan.registerVector
      }),
      id: `disc:creative:${variantId}:${index}`,
      frameIds: [frame.id],
      sentenceIndex: index,
      boundaryBefore: index === 0 ? "none" : "sentence"
    };
  });
  const variantPlan: DiscoursePlan = { ...discoursePlan, units };
  const surfaces = units.map((unit, index) => ({
    unit,
    text: anchoredTextForFrames(
      unit,
      frames[index] ? [frames[index]!] : [],
      languageMemorySourceSurfaces(languageMemory)
    )
  }));
  return assembleAnchoredSurfaces({ discoursePlan: variantPlan, surfaces, languageMemory });
}

export function creativeRoleRank(role: SurfaceRole): number {
  if (role === "instruction" || role === "conclusion") return 0;
  if (role === "answer") return 1;
  if (role === "support" || role === "example") return 2;
  return 3;
}

export function uniqueSurfaceCandidates(candidates: readonly SurfaceCandidate[]): SurfaceCandidate[] {
  const seen = new Set<string>();
  const out: SurfaceCandidate[] = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    out.push(candidate);
  }
  return out;
}

