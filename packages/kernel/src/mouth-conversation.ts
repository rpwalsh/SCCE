// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type SemanticAnswerFact, semanticAnswerConstructState, semanticFactKey } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { collapseRepeatedSentenceSegments, containsSurface, isBoundaryGlyph, isDigitChar, isLetterChar, normalizeEvidenceSentence, splitSurfaceSentences, splitWhitespace, stripOuterSurfaceBoundary, tidySurface } from "./mouth-surface-text.js";
import { sourceAlignedConversationalFillers } from "./conversational-source-alignment.js";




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



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { semanticFrameSurfaces, type LanguageGenerationResult, type LanguageMemoryRuntime, type LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS } from "./dialogue-pragmatics.js";

import { boundaryFormsForKind, boundaryProfileFor, DETAIL_PROFILE_IDS, detailPolicyForProfile, isInlineBoundary, isTerminalBoundary, resolveDetailProfileId, type BoundaryProfile, type ConstructForceInferenceResult, type DetailProfilePolicy } from "./control-plane-profiles.js";
import { canonicalStringify, clamp01, toJsonValue } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { isSentenceBoundarySymbol, surfaceWords } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot } from "./language-construction.js";
import { candidateCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";
import type { RequestCommunicativeActClassification } from "./request-communicative-act.js";
import { type DurableLanguageConstructionBundle } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { type SourceOwnedSurface } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./unicode-segmentation-v2.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-conversation. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleLearnedSurface, admissibleMouthSurface, admittedSemanticSlotSurface, containsInternalSurfaceArtifact, importSummaryRequested, looksLikeInternalDiagnosticCode, looksLikeOrphanLanguageFragment, mouthEchoQuestionText, mouthSubjectText, ownerConversationInput, questionEchoHits, sourceClaimForRealizedFact, speakCommitmentInventory, speakConversationTurns } from "./mouth-admission.js";
import { admissibleOwnedCandidateText, ensureSurfaceSentence, generatedConstructSurface, generationImportedPriorIds, isWorkspaceKernelSpeakInput, mouthCommitmentClosedClass, mouthSourceSurfaces, ownedSentenceSurface, patternSurfaceKeys, renderOwnedCandidateAlternatives, uniqueEvidenceIds, uniquePriorBoundFacts, uniqueStrings } from "./mouth-assembly.js";
import { LOCAL_ANSWER_RELATION_IDS, MouthGenerationWorkBudget, SurfaceCandidate, claimMouthGenerationWork, sourceContentPlans } from "./mouth-candidate-types.js";
import { dialogueContinuityContextSymbols } from "./mouth-creative.js";
import { codePointOffsetAtUtf16, compareSurfaceText, learnedConstructionCycleScore, profileInHydratedScope } from "./mouth-producers.js";

export function conversationMemoryCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntime,
  generationWorkBudget: MouthGenerationWorkBudget
): SurfaceCandidate | undefined {
  const classification = input.requestCommunicativeAct;
  const classificationIsActive = classification?.status === "active"
    && classification.actId !== DIALOGUE_ACT_IDS.neutral
    && classification.matchedPatternIds.length > 0;
  const traceCandidateDecision = (reason: string, surface: string | null, refusals: readonly string[], turns: readonly ConversationTurnSurface[]) => {
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.conversation_memory.candidate",
      label: "mouth.speak",
      counts: { attempts: refusals.length + (surface ? 1 : 0), produced: surface ? 1 : 0 },
      support: {
        reason,
        actStatus: classification?.status ?? null,
        classifiedActId: classification?.actId ?? null,
        matchedPatternIds: classification?.matchedPatternIds ?? [],
        observedTurnIds: turns.map(turn => turn.turnId),
        ownerTurnIds: turns.filter(turn => turn.roleId === "session.role.owner").map(turn => turn.turnId),
        surface,
        refusals: refusals.slice(0, 8)
      }
    });
  };
  const observedTurns = speakConversationTurns(input);
  if (!classificationIsActive) {
    traceCandidateDecision("no_active_non_neutral_owner_act", null, [], observedTurns);
    return undefined;
  }
  const ownerTurns = observedTurns.filter(turn => turn.roleId === "session.role.owner");
  if (!ownerTurns.length) {
    traceCandidateDecision("no_owner_turn_context", null, [], observedTurns);
    return undefined;
  }
  if (semanticAnswerConstructState(input.construct)) return undefined;
  // The runtime-motion boundary is not a selected meaning; treating it as one left this producer unreachable.
  if (generatedConstructSurface(input.construct) && !isNonAssertiveRuntimeMotionConstruct(input.construct)) return undefined;
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return undefined;
  // Evidence presence never suppresses this lane (same rule the act-binding
  // lane states): retrieval finds something for almost every chat prompt, so
  // the old evidence check made conversation memory unreachable in practice.
  // What licenses the surface is commitment licensing below, not an empty
  // evidence list; semantic-answer and generated constructs still block.
  if (importSummaryRequested(input.entailment.claim.text)) return undefined;
  // The conversation's own turns are what can license this surface, so they are also what it is conditioned on.
  const conversationContext = uniqueStrings(observedTurns.flatMap(turn => splitWhitespace(turn.surface)));
  let generation: LanguageGenerationResult | undefined;
  let text: string | undefined;
  const refusals: string[] = [];
  const generationExtent = claimMouthGenerationWork(
    generationWorkBudget,
    Math.max(18, Math.min(72, discoursePlan.units[0]?.generationExtent ?? 36))
  );
  if (generationExtent === undefined) return undefined;
  // Re-samples of the same discourse unit, not extra units: the call budget counts units, its deadline bounds this.
  // Cost bound: 12 deterministic draws, stopped early by the budget's own latency deadline.
  for (let attempt = 0; attempt < 12 && !text && Date.now() < generationWorkBudget.deadlineAtMs; attempt++) {
    const sampled = languageMemory.generate({
      state: input.languageMemory,
      targetLanguageProfile: input.languageProfile,
      // Generic conversation has no realization frames, but it can still have
      // semantic material selected by the runtime (for example a referent or a
      // requested discourse object). Keep those surfaces as bounded generation
      // context so the learned realizer can stay on topic. They are deliberately
      // not required terms, evidence, or candidate authority.
      contextSymbols: uniqueStrings([
        mouthSubjectText(input),
        ...(input.dialogueUserStyleProfile?.preferredVocabulary ?? []),
        ...dialogueContinuityContextSymbols(input),
        ...(input.semanticInput?.slots ?? [])
          .slice(0, 8)
          .map(slot => admittedSemanticSlotSurface(input, slot.roleId, slot.value))
          .filter(Boolean),
        ...conversationContext
      ]).slice(-9),
      requiredTerms: [],
      frames: [],
      generationExtent,
      ...(attempt > 0 ? { choiceSeed: `conversation-memory:${attempt}` } : {}),
      styleProfileId: discoursePlan.targetStyleProfileId,
      registerVector: discoursePlan.registerVector,
      detailProfileId: discoursePlan.targetDetailProfileId
    });
    const generatedText = usableConversationMemoryText(sampled.text, mouthEchoQuestionText(input));
    const admissible = generatedText && admissibleLearnedSurface(generatedText, sampled) ? generatedText : undefined;
    if (!admissible) { refusals.push(`inadmissible:${sampled.text.slice(0, 48)}`); continue; }
    if (isBoundaryGlyph(admissible) || ![...admissible].some(char => isLetterChar(char) || isDigitChar(char)) || looksLikeOrphanLanguageFragment(admissible)) { refusals.push(`fragment:${admissible.slice(0, 48)}`); continue; }
    if (questionEchoHits(admissible, mouthEchoQuestionText(input)).length) { refusals.push(`echo:${admissible.slice(0, 48)}`); continue; }
    // Replaces the turn-verdict gate: what licenses this surface is its own units' provenance, not what the turn proved.
    const inventory = speakCommitmentInventory(admissible, ownerConversationInput(input));
    if (!candidateCommitmentsLicensed(inventory)) { refusals.push(`unlicensed:${inventory.unlicensedUnits.map(unit => unit.surface).join(",")}`); continue; }
    generation = sampled;
    text = admissible;
  }
  traceCandidateDecision("active_non_neutral_owner_act", text ?? null, refusals, observedTurns);
  if (!generation || !text) return undefined;
  return {
    id: "candidate:generated:conversation-memory",
    style: "surface.path.generated.conversation_memory",
    path: "generated",
    text,
    evidenceIds: [],
    audit: {
      actId: classification.actId,
      matchedPatternIds: [...classification.matchedPatternIds],
      conversationTurnIds: observedTurns.map(turn => turn.turnId),
      ownerTurnIds: ownerTurns.map(turn => turn.turnId)
    },
    fit: clamp01(0.46 + generation.confidence * 0.32 + input.languageMemory.competenceVector.generationReliability * 0.18),
    importedPieceIds: generationImportedPriorIds(generation),
    generation,
    discoursePlan,
    boundaryDecisions: generation.discourse.boundaries.map(boundary => ({
      fromUnitId: boundary.betweenMoveIds[0],
      toUnitId: boundary.betweenMoveIds[1],
      kind: "sentence" as const,
      text: boundary.text,
      source: boundary.source,
      boundarySource: discoursePlan.boundaryProfile.boundarySource,
      repeatedBoundaryPenalty: 0
    }))
  };
}

/**
 * The conversation-bound lane: a learned construction supplies the form, this conversation's own turns supply
 * every filler, and `admitConversationalActBinding` decides whether the pair is licensed at all. The candidate
 * competes in the same field on the same quantities; nothing here can carry an evidence id or a relation id.
 */
export function conversationalActBindingCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const classification = input.requestCommunicativeAct;
  // A lane that returns before it traces cannot be told apart from one that traced nothing; name the gate instead.
  const skip = (reason: string): undefined => {
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.conversational_act_binding.skipped",
      label: "mouth.speak",
      support: { reason, actId: classification?.actId ?? null, status: classification?.status ?? null }
    });
    return undefined;
  };
  if (!classification || classification.status !== "active") return skip("act_not_active");
  if (classification.actId === DIALOGUE_ACT_IDS.neutral) return skip("act_is_neutral");
  // Evidence presence never suppresses this lane; it only bounds what the candidate is licensed to assert.
  if (semanticAnswerConstructState(input.construct)) return skip("semantic_answer_construct");
  if (generatedConstructSurface(input.construct) && !isNonAssertiveRuntimeMotionConstruct(input.construct)) return skip("generated_construct_surface");
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return skip("program_or_workspace");

  const turns = speakConversationTurns(input);
  const contentSpans = turns
    .map(turn => ({ turn, span: conversationTurnContentSpan(turn, input) }))
    .flatMap(row => (row.span ? [{ turn: row.turn, span: row.span }] : []))
    .sort((left, right) => right.turn.turnIndex - left.turn.turnIndex);
  if (!contentSpans.length) return skip("no_conversation_content_span");
  const currentTurn = turns.reduce((latest, turn) => (turn.turnIndex > latest.turnIndex ? turn : latest), turns[0]!);
  const conversationId = input.conversationId ?? `conversation.${hasher.digestHex(canonicalStringify(turns.map(turn => turn.turnId)))}`;

  const hydrated = input.languageMemory.importedConstructionBundles
    .filter(bundle => profileInHydratedScope(bundle.sourceProfileId, input.languageProfile, input.languageMemory)
      && profileInHydratedScope(bundle.targetProfileId, input.languageProfile, input.languageMemory));
  // The frame must be one this act induced: a predicate-keyed bundle is the factual lane's form, not a move.
  const scoped = hydrated
    .filter(bundle => bundle.bindingId === conversationalActBindingId(hasher, bundle.targetProfileId, classification.actId))
    .sort((left, right) => compareSurfaceText(left.id, right.id));
  const previousPlan = input.previousConversationPlan;
  const continuation = previousPlan && previousPlan.conversationId === conversationId && previousPlan.receipt.continuationKey === classification.actId
    && conversationPlanReceiptIsCurrent(previousPlan.receipt, hydrated) ? previousPlan : undefined;
  const rows: Array<{ candidate: SurfaceCandidate; bundleId: string; constructionId: string; cost: number; continues: boolean; literalInvariance: LiteralInvarianceEvidence }> = [];
  const refusals: string[] = [];
  for (const bundle of scoped) {
    for (const construction of bundle.constructions) {
      const literalInvariance = literalResidueIsCorpusInvariant({
        literals: construction.sequence
          .filter((part): part is Extract<LearnedConstructionPart, { kind: "literal" }> => part.kind === "literal")
          .map(part => ({ surface: part.surface, origins: part.origins })),
        sourceExamples: bundle.sourceExamples.map(example => ({
          id: example.id,
          sourceVersionId: example.sourceVersionId,
          evidenceId: example.evidenceId
        }))
      });
      const produced = conversationalActBindingRow({
        input,
        discoursePlan,
        bundle,
        construction,
        classification,
        turns,
        contentSpans,
        currentTurn,
        conversationId,
        literalInvariance,
        hasher
      });
      if (typeof produced === "string") refusals.push(produced);
      else if (produced) {
        rows.push({
          candidate: produced,
          bundleId: bundle.id,
          constructionId: construction.id,
          cost: residentSurfaceCost(produced.text, input.languageMemory.models),
          continues: continuation?.receipt.bundleId === bundle.id && continuation.receipt.constructionId === construction.id,
          literalInvariance
        });
      }
    }
  }
  // Support separates the constructions; where it does not (14 of this corpus's share one value), the resident
  // language's own cost for the realized surface does, instead of the bundle id ordering that decided it before.
  const winner = rows.sort((left, right) => (
    right.candidate.fit - left.candidate.fit
    || Number(right.continues) - Number(left.continues)
    || left.cost - right.cost
    || compareSurfaceText(left.bundleId, right.bundleId)
    || compareSurfaceText(left.constructionId, right.constructionId)
  ))[0];
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.conversational_act_binding.candidate",
    label: "mouth.speak",
    counts: { bundles: scoped.length, constructions: scoped.reduce((count, bundle) => count + bundle.constructions.length, 0), rows: rows.length, contentSpans: contentSpans.length },
    support: {
      actId: classification.actId,
      logOddsOverNeutral: classification.logOddsOverNeutral,
      surface: winner?.candidate.text ?? null,
      bundleId: winner?.bundleId ?? null,
      constructionId: winner?.constructionId ?? null,
      continuationOf: winner?.continues ? continuation?.id ?? null : null,
      literalInvariance: winner?.literalInvariance ?? null,
      refusals: refusalCountsByReason(refusals)
    }
  });
  return winner?.candidate;
}

/** Refusal reasons with how many rows each stopped, most first: one unique example never showed the shape. */
export function refusalCountsByReason(refusals: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const reason of refusals) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return Object.fromEntries([...counts].sort((left, right) => right[1] - left[1] || compareSurfaceText(left[0], right[0])).slice(0, 16));
}

/** One (bundle, construction) attempt. Returns the candidate, or the refusal id that stopped it. */
export function conversationalActBindingRow(input: {
  input: SpeakInput;
  discoursePlan: DiscoursePlan;
  bundle: DurableLanguageConstructionBundle;
  construction: LearnedConstruction;
  classification: RequestCommunicativeActClassification;
  turns: readonly ConversationTurnSurface[];
  contentSpans: readonly { turn: ConversationTurnSurface; span: ConversationTurnContentSpan }[];
  currentTurn: ConversationTurnSurface;
  conversationId: string;
  literalInvariance: LiteralInvarianceEvidence;
  hasher: Hasher;
}): SurfaceCandidate | string | undefined {
  const { construction, hasher } = input;
  if (construction.profileKey !== input.bundle.targetProfileId) return "construction_not_bundle_local";
  const occurrences = construction.roleOccurrences;
  if (!occurrences.length || occurrences.some(occurrence => occurrence.realization !== "spoken")) return "unspoken_occurrence";

  // Slot order follows the construction's own occurrence order; the conversation's own recency orders the fillers.
  const chosen = [...input.contentSpans].slice(0, occurrences.length).reverse();
  const sourceAligned = input.bundle.sourceExamples.some(example => example.antecedent)
    ? sourceAlignedConversationalFillers({ bundle: input.bundle, construction, turn: input.currentTurn }) : undefined;
  if (input.bundle.sourceExamples.some(example => example.antecedent) && !sourceAligned) return "no_source_request_role_alignment";
  const requiredTurnSpans = sourceAligned ? new Set(sourceAligned.fillers.map(filler => filler.sourceTurnId)).size : occurrences.length;
  if (requiredTurnSpans > input.contentSpans.length) return "not_enough_conversation_spans";
  const slotParts = construction.sequence.filter((part): part is LearnedConstructionSlot => part.kind === "slot");
  const fillers: ConversationalSlotFiller[] = sourceAligned?.fillers ?? [];
  for (const [slotIndex, occurrence] of (sourceAligned ? [] : occurrences).entries()) {
    const row = chosen[slotIndex]!;
    const slot = slotParts.find(part => part.occurrenceId === occurrence.occurrenceId && part.roleId === occurrence.roleId)
      ?? slotParts[slotIndex];
    const filler = slotSizedFiller(row.span, row.turn, slot, constructionSlotFrameContext(construction, slot), input.input.languageMemory.models);
    if (!filler) return "no_slot_sized_filler";
    fillers.push({ slotIndex, surface: filler.surface, sourceTurnId: row.turn.turnId, startCodePoint: filler.startCodePoint, endCodePoint: filler.endCodePoint });
  }
  const binding: ConversationalActBinding = {
    schema: CONVERSATIONAL_ACT_BINDING_SCHEMA,
    id: conversationalActBindingRecordId(hasher, {
      actId: input.classification.actId,
      bindingId: conversationalActBindingId(hasher, construction.profileKey, input.classification.actId),
      profileKey: construction.profileKey,
      conversationId: input.conversationId,
      turnId: input.currentTurn.turnId,
      turnIndex: input.currentTurn.turnIndex,
      fillers
    }),
    actId: input.classification.actId,
    bindingId: conversationalActBindingId(hasher, construction.profileKey, input.classification.actId),
    profileKey: construction.profileKey,
    conversationId: input.conversationId,
    turnId: input.currentTurn.turnId,
    turnIndex: input.currentTurn.turnIndex,
    fillers
  };
  const admission = admitConversationalActBinding({
    binding,
    classification: input.classification,
    conversationTurns: input.turns,
    literalInvariance: input.literalInvariance,
    hasher
  });
  if (admission.status !== "admissible") return admission.reasonIds.join("|");

  const { plan } = conversationalSurfaceMeaningPlan({
    binding: admission.binding,
    roleIdForSlot: slotIndex => occurrences[slotIndex]!.roleId,
    occurrenceIdForSlot: slotIndex => occurrences[slotIndex]!.occurrenceId,
    formClassIdForSlot: slotIndex => input.bundle.formClasses
      .find(formClass => formClass.constructionId === construction.id && formClass.occurrenceId === occurrences[slotIndex]!.occurrenceId)?.id,
    hasher
  });
  const realized = realizeLearnedSurface({
    plan,
    constructions: [construction],
    formClasses: input.bundle.formClasses.filter(formClass => formClass.constructionId === construction.id),
    hasher,
    conversationTurns: input.turns,
    ...(input.input.cycleConsistencyByConstructionId ? { cycleConsistencyByConstructionId: input.input.cycleConsistencyByConstructionId } : {})
  });
  if (realized.status !== "realized") return `realization:${realized.rejection.code}`;
  // The literal frame keeps the corpus evidence it was induced from as form provenance; a filler may carry none.
  if (realized.realization.trace.some(part => part.kind === "slot" && part.evidenceIds.length)) return "filler_carried_evidence";

  if (!usableConversationMemoryText(realized.realization.text, mouthEchoQuestionText(input.input))) return `unusable_surface:${realized.realization.text.slice(0, 64)}`;
  const text = realized.realization.text;
  const formLiterals = constructionFormLiterals(construction, input.bundle.sourceVersionIds);
  const inventory = speakCommitmentInventory(text, input.input, formLiterals);
  if (!candidateCommitmentsLicensed(inventory)) return `unlicensed:${inventory.unlicensedUnits.map(unit => unit.surface).join(",")}`;
  if (candidateMayAssertAsKnown(inventory)) return "asserts_as_known";

  const conversationPlan: ConversationPlanReceipt = {
    schema: "scce.conversation_plan_receipt.v1", authority: "conversation_bound", externallyFactual: false, evidenceIds: [],
    planId: plan.id, continuationKey: admission.move.actId, bundleId: input.bundle.id, constructionId: construction.id,
    realizationId: realized.realization.id, profileId: construction.profileKey, sourceVersionIds: [...input.bundle.sourceVersionIds],
    surfaceHash: hasher.digestHex(text), roles: fillers.map((filler, index) => ({ roleId: occurrences[index]!.roleId,
      occurrenceId: occurrences[index]!.occurrenceId, sourceTurnId: filler.sourceTurnId, startCodePoint: filler.startCodePoint, endCodePoint: filler.endCodePoint })),
    realizationSteps: realized.realization.trace.filter(part => part.outputEnd > part.outputStart).map((part, order) => ({
      id: `part.${order}`, order, kind: part.kind, startCodePoint: codePointOffsetAtUtf16(text, part.outputStart),
      endCodePoint: codePointOffsetAtUtf16(text, part.outputEnd) }))
  };

  return {
    conversationPlan,
    ...(formLiterals.length ? { constructionFormLiterals: formLiterals } : {}),
    id: `candidate:generated:conversational-act-binding:${hasher.digestHex(realized.realization.id).slice(0, 20)}`,
    style: "surface.path.generated.conversational_act_binding",
    exactSurface: true,
    path: "generated",
    text,
    evidenceIds: [],
    fit: clamp01(construction.support) * learnedConstructionCycleScore(input.input, construction),
    importedPieceIds: [],
    discoursePlan: input.discoursePlan,
    audit: toJsonValue({
      bindingId: admission.binding.bindingId,
      actId: admission.move.actId,
      authorityClassId: admission.move.authorityClassId,
      constructionId: construction.id,
      realizationId: realized.realization.id
    })
  };
}

/**
 * The span of a turn its own units make externally meaningful, from the first such unit to the last. The
 * measured closed class decides which units those are, so no word list or position rule picks the filler.
 */
export function conversationTurnContentSpan(
  turn: ConversationTurnSurface,
  input: SpeakInput
): ConversationTurnContentSpan | undefined {
  const inventory = candidateCommitmentInventory({
    text: turn.surface,
    evidenceTexts: [],
    conversationTurns: [turn],
    claimBases: [],
    closedClass: mouthCommitmentClosedClass(input)
  });
  const meaningful = inventory.units.filter(unit => unit.externallyMeaningful);
  const first = meaningful[0];
  const last = meaningful[meaningful.length - 1];
  if (!first || !last) return undefined;
  const surface = [...turn.surface].slice(first.startCodePoint, last.endCodePoint).join("");
  if (!surface) return undefined;
  const units = inventory.units
    .filter(unit => unit.startCodePoint >= first.startCodePoint && unit.endCodePoint <= last.endCodePoint)
    .map(unit => ({
      surface: unit.surface,
      startCodePoint: unit.startCodePoint,
      endCodePoint: unit.endCodePoint,
      externallyMeaningful: unit.externallyMeaningful
    }));
  return { surface, startCodePoint: first.startCodePoint, endCodePoint: last.endCodePoint, units };
}

export interface ConversationTurnContentSpan {
  surface: string;
  startCodePoint: number;
  endCodePoint: number;
  /** The span's own units, so a slot can be filled at the size its corpus occurrences show it holds. */
  units: readonly { surface: string; startCodePoint: number; endCodePoint: number; externallyMeaningful: boolean }[];
}

/**
 * The filler one slot takes from one turn: a window of the turn's content span whose unit count is one the
 * slot's own corpus occurrences were observed to hold, chosen by the resident language's own measure of the
 * frame with that window in it. No length constant and no position rule: both quantities are measured.
 */
export function slotSizedFiller(
  span: ConversationTurnContentSpan,
  turn: ConversationTurnSurface,
  slot: LearnedConstructionSlot | undefined,
  frameContext: { before: string; after: string },
  models: readonly KneserNeyModel[]
): { surface: string; startCodePoint: number; endCodePoint: number } | undefined {
  const observed = uniqueStrings((slot?.origins ?? []).map(origin => origin.observedSurface))
    .map(surface => surfaceWords(surface).length)
    .filter(count => count > 0);
  if (!observed.length || !span.units.length) return undefined;
  const points = [...turn.surface];
  const sizes = [...new Set(observed)].filter(size => size <= span.units.length).sort((left, right) => left - right);
  const windows = sizes.flatMap(size => span.units
    .map((_, start) => start)
    .filter(start => start + size <= span.units.length)
    // A window of pure form names nothing: the slot is where the corpus varied with what was being talked about.
    .filter(start => span.units.slice(start, start + size).some(unit => unit.externallyMeaningful))
    .map(start => {
      const startCodePoint = span.units[start]!.startCodePoint;
      const endCodePoint = span.units[start + size - 1]!.endCodePoint;
      const content = span.units.slice(start, start + size).filter(unit => unit.externallyMeaningful).length;
      return { surface: points.slice(startCodePoint, endCodePoint).join(""), startCodePoint, endCodePoint, content };
    }))
    .filter(window => window.surface.trim().length > 0);
  if (!windows.length) return undefined;
  const scored = windows.map(window => ({
    window,
    cost: residentSurfaceCost(`${frameContext.before}${window.surface}${frameContext.after}`, models)
  }));
  // What the slot is for is what the turn is about; cost decides only among the runs that carry as much of it.
  return scored.sort((left, right) => (
    right.window.content - left.window.content
    || left.cost - right.cost
    || compareSurfaceText(left.window.surface, right.window.surface)
  ))[0]?.window;
}

/**
 * The construction's frame literals as form, keyed by the source versions it was induced over. Corpus provenance
 * of a form, not documentary evidence: these ids license the literal being spoken and can never cite a claim.
 */
export function constructionFormLiterals(
  construction: LearnedConstruction,
  sourceVersionIds: readonly string[]
): readonly { id: string; text: string }[] {
  if (!sourceVersionIds.length) return [];
  const text = construction.sequence
    .flatMap(part => (part.kind === "literal" ? [part.surface] : []))
    .join(" ")
    .trim();
  return text ? uniqueStrings([...sourceVersionIds]).map(id => ({ id: `construction_form.${construction.id}.${id}`, text })) : [];
}

/** The construction's own literals either side of one slot: the frame context a filler is measured inside. */
export function constructionSlotFrameContext(
  construction: LearnedConstruction,
  slot: LearnedConstructionSlot | undefined
): { before: string; after: string } {
  const index = slot ? construction.sequence.indexOf(slot) : -1;
  if (index < 0) return { before: "", after: "" };
  const literal = (part: LearnedConstructionPart | undefined) => (part?.kind === "literal" ? part.surface : "");
  return { before: literal(construction.sequence[index - 1]), after: literal(construction.sequence[index + 1]) };
}

/** How costly a surface is under the best resident model. The best realizer this population offers, never a mixture. */
export function residentSurfaceCost(text: string, models: readonly KneserNeyModel[]): number {
  const measured = models
    .map(model => kneserNeyPerplexity(model, text))
    .filter(value => Number.isFinite(value));
  return measured.length ? Math.min(...measured) : 0;
}

export function usableConversationMemoryText(text: string, question: string): string | undefined {
  const clean = tidySurface(text);
  if (!clean) return undefined;
  if (isBoundaryGlyph(clean) || ![...clean].some(char => isLetterChar(char) || isDigitChar(char)) || looksLikeOrphanLanguageFragment(clean)) return undefined;
  if (questionEchoHits(clean, question).length) return undefined;
  return clean;
}

/** Joins already-selected word tokens with the spacing their own scripts use, so unspaced scripts do not accumulate spurious separators. */
export function joinWordTokens(tokens: readonly string[]): string {
  return joinLexicalSurfaces(tokens.map(text => ({ text, scriptId: dominantScriptId(text) })));
}

export function conversationContextSurface(text: string, generationExtent: number): string | undefined {
  const clean = tidySurface(text);
  if (!clean || /[?？؟]/u.test(clean)) return undefined;
  const tokens = splitWhitespace(clean)
    .map(stripOuterSurfaceBoundary)
    .filter(token => [...token].some(char => isLetterChar(char) || isDigitChar(char)));
  if (tokens.length < 4) return undefined;
  const selected = tokens.slice(tokens.length > 5 ? 1 : 0, Math.max(tokens.length, 1)).slice(0, Math.max(4, Math.min(24, generationExtent)));
  const surface = ensureSurfaceSentence(joinWordTokens(selected));
  if (!surface || questionEchoHits(surface, text).includes("surface.reject.echo.exact")) return undefined;
  return surface;
}

export function observedTerminalBoundary(texts: readonly string[]): string {
  for (const text of texts) {
    for (const char of text) {
      if (isSentenceBoundarySymbol(char)) return char;
    }
  }
  return "";
}

export function semanticTemporalCounterexampleSurface(
  facts: readonly SemanticAnswerFact[],
  surfaceSources?: readonly SourceOwnedSurface[]
): string | undefined {
  const rejection = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.polarityReject);
  const support = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.temporalCounterexample);
  if (!rejection || !support) return undefined;
  const supportSurface = temporalSupportSurface(support, surfaceSources);
  return supportSurface || undefined;
}

export function temporalSupportSurface(fact: SemanticAnswerFact, surfaceSources?: readonly SourceOwnedSurface[]): string {
  const factEvidenceIds = new Set((fact.evidenceIds ?? []).map(String));
  const exactSourceSurface = (surfaceSources ?? [])
    .filter(source => (
      source.evidenceIds?.some(id => factEvidenceIds.has(String(id)))
      && (source.text === fact.object || source.text.includes(fact.object))
    ))
    .sort((left, right) => left.text.length - right.text.length || left.id.localeCompare(right.id))[0]?.text
    ?? fact.object;
  const marker = stripOuterSurfaceBoundary(normalizeEvidenceSentence(fact.predicate));
  const withoutListMarkup = normalizeEvidenceSentence(fact.object)
    .split(/\r?\n/u)
    .map(line => line.replace(/^\s*[*#;:|]+\s*/u, ""))
    .join(" ")
    .replace(/^\s*[*#;:|]+\s*/u, "");
  const cleaned = collapseRepeatedSentenceSegments(withoutListMarkup);
  if (!cleaned) return "";
  const sentences = splitSurfaceSentences(cleaned).map(tidySurface).filter(Boolean);
  if (!marker || sentences.length < 2) return exactSourceSurface;
  const markerIndex = sentences.findIndex(sentence => containsSurface(sentence, marker));
  if (markerIndex <= 0) return exactSourceSurface;
  const reorderedSentences = [sentences[markerIndex]!, ...sentences.filter((_, index) => index !== markerIndex)];
  const reordered = ownedSentenceSurface(reorderedSentences, surfaceSources);
  // Reordering is a new multi-unit derivation. If no single learned/source
  // surface owns it, preserve the original source-owned fact surface.
  return reordered || exactSourceSurface;
}

export interface LearnedNegativeBridge {
  requestHead: string;
  bridge: string;
  priorIds: string[];
  confidence: number;
}

export function learnedTemporalCounterexampleCandidate(discoursePlan: DiscoursePlan, input: SpeakInput): SurfaceCandidate | undefined {
  const state = semanticAnswerConstructState(input.construct);
  if (!state?.certificationBoundary.externalFactCertification) return undefined;
  const facts = uniquePriorBoundFacts(state.selectedFacts.length ? state.selectedFacts : state.activatedNeighborhood);
  const rejection = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.polarityReject);
  const support = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.temporalCounterexample);
  if (!rejection || !support) return undefined;
  const subject = normalizeEvidenceSentence(rejection.subject || state.selectedSubject);
  const predicate = stripOuterSurfaceBoundary(normalizeEvidenceSentence(rejection.object || rejection.predicate));
  const supportSurface = temporalSupportSurface(support, mouthSourceSurfaces(input));
  if (!subject || !predicate || !supportSurface) return undefined;
  const bridge = learnedNegativeBridge({
    requestText: input.entailment.claim.text,
    subject,
    predicate,
    languageMemory: input.languageMemory
  });
  const evidenceIds = uniqueEvidenceIds([
    ...(rejection.evidenceIds ?? []).map(id => id as EvidenceId),
    ...(support.evidenceIds ?? []).map(id => id as EvidenceId),
    ...state.certificationBoundary.evidenceSpanIds.map(id => id as EvidenceId)
  ]);
  const supportClaim = { ...sourceClaimForRealizedFact(support, supportSurface, evidenceIds, [],
    toJsonValue({ source: "temporal_counterexample", selectedFactKey: semanticFactKey(support) })), basis: "temporal_inference" as const };
  const sourceOnlyCandidate = (): SurfaceCandidate | undefined => {
    if (!admissibleMouthSurface(supportSurface) || questionEchoHits(supportSurface, mouthEchoQuestionText(input)).length) return undefined;
    sourceContentPlans.set(input, [supportClaim]);
    return {
      id: "candidate:generated:semantic-temporal-counterexample",
      style: "surface.path.generated.semantic_temporal_counterexample.source",
      path: "generated",
      text: supportSurface,
      evidenceIds,
      plannedClaims: [supportClaim],
      fit: 0.78,
      importedPieceIds: [],
      discoursePlan,
      boundaryDecisions: []
    };
  };
  if (!bridge) return sourceOnlyCandidate();
  const conclusionTokens = [subject, bridge.requestHead, bridge.bridge, predicate].filter(Boolean);
  const conclusionRealization = renderOwnedCandidateAlternatives({
    derivations: [
      conclusionTokens,
      [subject, bridge.bridge, predicate].filter(Boolean)
    ],
    surfaceSources: mouthSourceSurfaces(input)
  });
  // This is a new multi-unit derivation. Without one construction/source
  // owner it stays unresolved; no universal separator is permitted.
  const conclusion = admissibleOwnedCandidateText(conclusionRealization);
  if (!conclusion) return sourceOnlyCandidate();
  if (containsInternalSurfaceArtifact(conclusion) || conclusion.includes("¬")) return undefined;
  const text = ownedSentenceSurface(
    [conclusion, supportSurface],
    mouthSourceSurfaces(input)
  );
  if (!admissibleMouthSurface(text) || questionEchoHits(text, mouthEchoQuestionText(input)).length) return undefined;
  const conclusionClaim = { ...sourceClaimForRealizedFact(rejection, conclusion, evidenceIds, bridge.priorIds,
    toJsonValue({ source: "temporal_counterexample", selectedFactKey: semanticFactKey(rejection) })), basis: "temporal_inference" as const };
  sourceContentPlans.set(input, [conclusionClaim, supportClaim]);
  return {
    id: "candidate:generated:semantic-temporal-counterexample",
    style: "surface.path.generated.semantic_temporal_counterexample",
    path: "generated",
    text,
    evidenceIds,
    plannedClaims: [conclusionClaim, supportClaim],
    fit: clamp01(0.78 + bridge.confidence * 0.18),
    importedPieceIds: bridge.priorIds,
    discoursePlan,
    boundaryDecisions: []
  };
}

export function learnedNegativeBridge(input: {
  requestText: string;
  subject: string;
  predicate: string;
  languageMemory: LanguageMemoryRuntimeState;
}): LearnedNegativeBridge | undefined {
  const request = learnedSurfaceTokens(input.requestText);
  const subject = learnedSurfaceTokens(input.subject);
  if (!request.length || !subject.length) return undefined;
  const subjectStart = surfaceTokenSubsequenceIndex(request, subject);
  if (subjectStart <= 0) return undefined;
  const requestedHead = request[0];
  if (!requestedHead) return undefined;
  const excluded = new Set([
    ...request.map(token => token.key),
    ...learnedSurfaceTokens(input.predicate).map(token => token.key)
  ]);
  const rows = learnedLanguageSurfaceRows(input.languageMemory);
  const candidates = new Map<string, {
    surfaceMass: Map<string, number>;
    headMass: Map<string, number>;
    occurrences: number;
    supportMass: number;
    priorIds: Set<string>;
  }>();
  let continuationCount = 0;
  for (const row of rows) {
    const tokens = learnedSurfaceTokens(row.text);
    const seenInRow = new Set<string>();
    for (let index = 0; index < tokens.length - 1; index++) {
      const head = tokens[index];
      const next = tokens[index + 1];
      if (!head || !next || head.key !== requestedHead.key) continue;
      if (!learnedBridgeToken(next.surface) || excluded.has(next.key)) continue;
      continuationCount++;
      const candidate = candidates.get(next.key) ?? {
        surfaceMass: new Map<string, number>(),
        headMass: new Map<string, number>(),
        occurrences: 0,
        supportMass: 0,
        priorIds: new Set<string>()
      };
      candidate.occurrences++;
      candidate.supportMass += Math.max(0.05, row.support);
      candidate.surfaceMass.set(next.surface, (candidate.surfaceMass.get(next.surface) ?? 0) + Math.max(0.05, row.support));
      candidate.headMass.set(head.surface, (candidate.headMass.get(head.surface) ?? 0) + Math.max(0.05, row.support));
      if (!seenInRow.has(next.key)) candidate.priorIds.add(row.id);
      seenInRow.add(next.key);
      candidates.set(next.key, candidate);
    }
  }
  const ranked = [...candidates.entries()]
    .filter(([, candidate]) => candidate.occurrences >= 3 && candidate.priorIds.size >= 3)
    .map(([key, candidate]) => ({
      key,
      ...candidate,
      score: candidate.occurrences + candidate.priorIds.size * 0.8 + candidate.supportMass * 0.2
    }))
    .sort((left, right) => right.score - left.score || right.occurrences - left.occurrences || left.key.localeCompare(right.key));
  const selected = ranked[0];
  if (!selected || continuationCount <= 0) return undefined;
  const runner = ranked[1];
  const share = selected.occurrences / continuationCount;
  const dominance = runner ? selected.score / Math.max(0.001, runner.score) : Number.POSITIVE_INFINITY;
  if (share < 0.45 && dominance < 1.6) return undefined;
  const bridge = strongestLearnedSurface(selected.surfaceMass);
  const requestHead = strongestLearnedSurface(selected.headMass);
  if (!bridge || !requestHead) return undefined;
  return {
    requestHead,
    bridge,
    priorIds: [...selected.priorIds].sort().slice(0, 24),
    confidence: clamp01(0.42 + Math.min(0.4, share * 0.5) + Math.min(0.18, Math.max(0, dominance - 1) * 0.12))
  };
}

export function learnedLanguageSurfaceRows(state: LanguageMemoryRuntimeState): Array<{ id: string; text: string; support: number }> {
  const rows: Array<{ id: string; text: string; support: number }> = [];
  for (const frame of state.importedSemanticFrames.slice(0, 2048)) {
    for (const surface of learnedSemanticFrameSurfaces(frame).slice(0, 4)) rows.push({ id: frame.id, text: surface, support: frame.alpha });
  }
  for (const unit of state.importedUnits.slice(0, 512)) {
    if (unit.unitKind === "phrase" || unit.unitKind === "symbol") rows.push({ id: unit.id, text: unit.text, support: unit.alpha });
  }
  for (const pattern of state.importedPatterns.slice(0, 256)) {
    for (const surface of patternSurfaceKeys(pattern).slice(0, 8)) rows.push({ id: pattern.id, text: surface, support: pattern.support });
  }
  for (const observation of state.importedObservations.slice(0, 1200)) {
    rows.push({ id: observation.id, text: [...observation.history.slice(-4), observation.symbol].join(" "), support: clamp01(Math.log2(1 + observation.count) * Math.max(0.1, observation.fieldWeight) / 12) });
  }
  const seen = new Set<string>();
  return rows.filter(row => {
    const text = normalizeEvidenceSentence(row.text);
    const key = `${row.id}\u0001${text}`;
    if (!text || seen.has(key)) return false;
    seen.add(key);
    row.text = text;
    return true;
  });
}

export function learnedSemanticFrameSurfaces(frame: LanguageMemoryRuntimeState["importedSemanticFrames"][number]): string[] {
  const surfaces = [...semanticFrameSurfaces(frame)];
  const visit = (value: JsonValue | undefined, depth: number) => {
    if (depth > 4 || surfaces.length >= 32) return;
    if (typeof value === "string") {
      const clean = normalizeEvidenceSentence(value);
      if (splitWhitespace(clean).length >= 4 && [...clean].some(isLetterChar) && !looksLikeInternalDiagnosticCode(clean.toLocaleLowerCase())) surfaces.push(clean);
      return;
    }
    if (Array.isArray(value)) {
      for (const child of value) visit(child, depth + 1);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const child of Object.values(value)) visit(child, depth + 1);
  };
  visit(frame.frameJson, 0);
  return uniqueStrings(surfaces);
}

export function learnedSurfaceTokens(text: string): Array<{ surface: string; key: string }> {
  return splitWhitespace(tidySurface(text))
    .map(stripOuterSurfaceBoundary)
    .map(surface => surface.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(surface => [...surface].some(char => isLetterChar(char) || isDigitChar(char)))
    .map(surface => ({ surface, key: surface.normalize("NFKC").toLocaleLowerCase() }));
}

export function surfaceTokenSubsequenceIndex(haystack: readonly { key: string }[], needle: readonly { key: string }[]): number {
  if (!needle.length || needle.length > haystack.length) return -1;
  for (let index = 0; index <= haystack.length - needle.length; index++) {
    if (needle.every((token, offset) => haystack[index + offset]?.key === token.key)) return index;
  }
  return -1;
}

export function learnedBridgeToken(surface: string): boolean {
  const chars = [...surface];
  if (!chars.length || chars.length > 24) return false;
  if (!chars.some(isLetterChar) || chars.some(isDigitChar)) return false;
  return !containsInternalSurfaceArtifact(surface) && !looksLikeInternalDiagnosticCode(surface.toLocaleLowerCase());
}

export function strongestLearnedSurface(values: ReadonlyMap<string, number>): string | undefined {
  return [...values.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0];
}

export function entitySurfaceOverlap(entity: string, surface: string): boolean {
  const entityUnits = surfaceEntityUnits(entity);
  if (!entityUnits.length) return false;
  const surfaceUnits = new Set(surfaceEntityUnits(surface));
  if (!surfaceUnits.size) return false;
  const hits = entityUnits.filter(unit => surfaceUnits.has(unit)).length;
  return hits >= Math.min(2, entityUnits.length) || hits / entityUnits.length >= 0.5;
}

export function surfaceEntityUnits(text: string): string[] {
  return splitWhitespace(text.normalize("NFKC").toLocaleLowerCase())
    .map(unit => stripOuterSurfaceBoundary(unit).replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter(unit => [...unit].length >= 3);
}

