// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

import { sourceComputationResultVerified } from "./source-computation-acquisition.js";
import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { insufficientSupportConstructState, jsonRecord, semanticAnswerConstructState } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { collapseEmptyBracketLead, collapseRepeatedTokenSpans, normalizeEvidenceSentence, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";


import { isEntitySaladSurface } from "./evidence-gist.js";

import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";



import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import { compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy } from "./walsh-surface-energy.js";
import { languageGenerationSentenceEndingsAdequate, type LanguageMemoryRuntime } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { boundaryFormsForKind, boundaryProfileFor, DETAIL_PROFILE_IDS, detailPolicyForProfile, isInlineBoundary, isTerminalBoundary, resolveDetailProfileId, type BoundaryProfile, type ConstructForceInferenceResult, type DetailProfilePolicy } from "./control-plane-profiles.js";
import { clamp01, toJsonValue } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS } from "./surface-contract.js";

import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentsLicensed } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./segmentation-model.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";

import { calibrated } from "./calibrations/prod-calibrations.js";
/**
 * Mouth facade + createMouth (item 75 split). Lanes: mouth-candidate-types
 * (barrier: candidate/plan types and shared state), mouth-plan,
 * mouth-producers, mouth-creative, mouth-conversation, mouth-assembly,
 * mouth-admission, mouth-repair. SpeakInput and the surface types
 * re-export from mouth-contracts/mouth-types as before. There is one
 * realizer: the learned mouth. No deterministic fallback speaks in its
 * place, on a deadline or otherwise.
 */
import { admissibleMouthSurface, appliesFactualSurfaceControl, applySurfacePlanCorrections, dominantForce, finalFormattedSurface, finalTransformationBaseline, forbiddenSurfaceHits, importedSurfacePieces, isCreativeRequested, languagePriorLeakageHits, mouthClosedClass, mouthEchoQuestionText, outputEvidenceRefs, ownerConversationInput, preservationFloor, preserveRequiredSurfaceValues, preserveSurfaceExtent, programBehaviorPreservation, questionEchoHits, recomposedFromSource, repairPreservation, semanticAnswerDriftHits, semanticPreservation, sessionAssertionTurn, speakCommitmentInventory, stripInternalSurfaceArtifacts, surfaceEnergyCandidate, unanchoredImportedPriorHits, uncertaintyMarkers, unlicensedCommitmentHits, walshSurfaceEnergyContext } from "./mouth-admission.js";
import { GRACEFUL_DENIAL_STYLE, constructAnchoredCandidate, governedActionPreviewCandidate, gracefulDegradationCandidate, inventionConstructState, isGracefulDegradationCandidate, isWorkspaceKernelSpeakInput, mouthSourceSurfaces, narrativeConditioningCandidateCoverage, planHash, selectedSourceSynthesisCandidate, singleCoreFact, sourceExcerptContentCandidate, supportBoundaryCandidate, uniquePriorBoundFacts, uniqueStrings } from "./mouth-assembly.js";
import { DEFAULT_FACTUAL_SURFACE_EXTENT, SELECTED_MOUTH_PRODUCER_TOKEN, SurfaceRepairResult, createMouthGenerationWorkBudget, mouthClosedClassScopes, selectedMouthProducerContracts, selectedMouthProducerInvocationByToken, withSurfaceContract } from "./mouth-candidate-types.js";
import { constructionFormLiterals, conversationMemoryCandidate } from "./mouth-conversation.js";
import { directCreativeSectionCandidate, selectedNonEventCreativeMouthHandoff, selectedStructuralCreativeCandidate, structuralCreativeLanguageScore, structuralCreativeSelectionBindingFromSurface } from "./mouth-creative.js";
import { applyProofSurfaceMarker, buildDiscoursePlan, buildSurfacePlan, discoursePlanSummary, importedIdsFrom, proofGateVerdict, proofSurfaceMarker, realizationFrameSummary, selectedImportedIds, sentenceSummary, surfacePlanSummary } from "./mouth-plan.js";
import { exactSurfaceConstraintHits, generatedCandidatesFromFrames, kernelCandidateCanPreempt, kernelCandidateCarriesExactBoundSourceSurface, kernelCandidateCarriesVerifiedSourceExcerptSurface, learnedCodeSurfaceCandidate, semanticAntiUnifiedConstructionCandidate, semanticLearnedConstructionCandidate, semanticReversibleConstructionCandidate, semanticSourceAnswerCandidate, surfaceCandidateFromKernelCandidate } from "./mouth-producers.js";
import { admitRequestedContentPlan, creativeSemanticDriftHits, ensureRuntimeCaveats, generationStoppedAtExtent, hasVerifiedEntailmentPlan, learnedPriorSurfaceCandidates, mouthProducerAuthority, mouthProducerAuthorityAllows, mouthProducerAuthorityHits, protectedImportSummarySurface, repairSemanticAnswerFinalSurface, repairSurfaceReadability, requestCoverageHits, surfaceRepeatsPrompt, verifiedComputationCandidate, withSelectedEntailmentClaim, withSelectedSourceContentPlan, withVerifiedEntailmentClaim } from "./mouth-repair.js";
export type {
  CaveatBinding,
  ConstructNodeId,
  ConstructOutputForce,
  DetailProfileId,
  DiscourseBoundaryKind,
  DiscoursePlan,
  DiscourseUnit,
  DiscourseUnitRole,
  EvidenceBinding,
  ForceBinding,
  LanguageId,
  MeterPatternId,
  OutputForce,
  PropositionAtom,
  RealizationFrame,
  RealizationOrdering,
  RegisterId,
  ScriptId,
  StyleProfile,
  StyleProfileId,
  SurfaceFormId,
  SurfacePlan,
  SurfacePoint,
  SurfaceRole,
  SurfaceTerm
} from "./mouth-types.js";

export type {
  UncertaintyMarker,
  InspectRef,
  RealizationTrace,
  MouthSemanticSlot,
  MouthSemanticRelation,
  MouthSemanticInput,
  ProofGateVerdict,
  ProofPosture,
  SpeakInput,
  SpokenOutput,
  Mouth
} from "./mouth-contracts.js";


export function createMouth(options: { languageMemory: LanguageMemoryRuntime; correctionMemory: CorrectionMemory; hashText: (text: string) => string; hasher?: Hasher }): Mouth {
  const constructionHasher: Hasher = options.hasher ?? { digestHex: options.hashText };
  const learned: Mouth = {
    async speak(input) {
      const mouthStartedAt = Date.now();
      const generationWorkBudget = createMouthGenerationWorkBudget(mouthStartedAt, input);
      let mouthPhaseStartedAt = mouthStartedAt;
      const mouthPhaseMs: Record<string, number> = {};
      const markMouthPhase = (id: string) => {
        const now = Date.now();
        mouthPhaseMs[id] = now - mouthPhaseStartedAt;
        mouthPhaseStartedAt = now;
      };
      const correctionInfluence = options.correctionMemory.styleFromRules({
        rules: input.correctionRules ?? [],
        context: { targetLanguageId: input.targetLanguage, targetScriptId: input.targetScript, registerVector: input.registerVector, meterPattern: input.meterPattern, surfaceKind: input.construct.program ? "program" : "answer" }
      });
      markMouthPhase("correction_influence");
      // Structural creative output goes through learned language memory and
      // corpus-anchored assembly; no language-specific realizer lane is used.
      const nonEventCreativeMouthHandoff = selectedNonEventCreativeMouthHandoff(input);
      const basePriorPieces = importedSurfacePieces(input, undefined, undefined);
      markMouthPhase("base_prior_pieces");
      const rawPlan = buildSurfacePlan(input, correctionInfluence, options.hashText, basePriorPieces);
      markMouthPhase("surface_plan");
      const plan = applySurfacePlanCorrections(rawPlan, input.correctionRules ?? [], correctionInfluence, options.hashText, input.dialogueRejectedAssumptions);
      markMouthPhase("surface_plan_corrections");
      const discoursePlan = buildDiscoursePlan(plan, options.hashText);
      markMouthPhase("discourse_plan");
      const creativeRequested = isCreativeRequested(input, plan);
      // Long-form creative generation already uses this direct, learned
      // section realizer. Ordinary creative turns used to leave the same
      // candidate permanently undefined, then rely only on frame assembly.
      // Keep both paths: this is a candidate, not an authority override.
      const directCreativeCandidate = creativeRequested
        ? directCreativeSectionCandidate(input, discoursePlan, options.languageMemory, generationWorkBudget)
        : undefined;
      const structuralCreativeDecision: Record<string, JsonValue> = {};
      const structuralCreativeCandidate = selectedStructuralCreativeCandidate(input, discoursePlan, constructionHasher, structuralCreativeDecision);
      markMouthPhase("structural_creative_realization");
      const structuralCreativeBound = Boolean(structuralCreativeCandidate);
      const structuralCreativeFailClosed = inventionConstructState(input.construct)?.realizationPath === "mouth_realization_deferred" && !structuralCreativeCandidate;
      markMouthPhase("structural_admission");
      const priorPieces = structuralCreativeBound
        ? basePriorPieces
        : importedSurfacePieces(input, plan, options.languageMemory, basePriorPieces);
      const unlicensedKernelCandidate = structuralCreativeBound || nonEventCreativeMouthHandoff
        ? undefined
        : input.selectedCandidate ? surfaceCandidateFromKernelCandidate(input.selectedCandidate, discoursePlan, input) : undefined;
      const governedActionPreview = structuralCreativeBound ? undefined : governedActionPreviewCandidate(input, discoursePlan);
      const proposedSourceExcerptCandidate = structuralCreativeBound || creativeRequested
        ? undefined
        : sourceExcerptContentCandidate(input, plan, discoursePlan);
      const sourceExcerptReusesKernelCandidate = Boolean(unlicensedKernelCandidate && proposedSourceExcerptCandidate
        && !currentSourceBoundRoleValueFact({ text: unlicensedKernelCandidate.text, contract: input.realizationContract,
          facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: input.evidence })
        && unlicensedKernelCandidate.id === proposedSourceExcerptCandidate.id
        && normalizeEvidenceSentence(unlicensedKernelCandidate.text) === normalizeEvidenceSentence(proposedSourceExcerptCandidate.text));
      const kernelSelectedCandidate = sourceExcerptReusesKernelCandidate
        ? {
          ...unlicensedKernelCandidate!,
          contentPlan: proposedSourceExcerptCandidate!.contentPlan,
          exactSurface: true,
          audit: toJsonValue({
            ...jsonRecord(unlicensedKernelCandidate!.audit),
            licensedContentPlan: proposedSourceExcerptCandidate!.contentPlan,
            sourceExcerptOwnerEvidenceId: String(proposedSourceExcerptCandidate!.contentPlan?.ownerEvidenceId ?? "")
          })
        }
        : unlicensedKernelCandidate;
      const sourceExcerptCandidate = sourceExcerptReusesKernelCandidate ? undefined
        : proposedSourceExcerptCandidate && proposedSourceExcerptCandidate.id === kernelSelectedCandidate?.id
          ? { ...proposedSourceExcerptCandidate, id: `candidate:source-excerpt:${options.hashText(proposedSourceExcerptCandidate.id)}` }
          : proposedSourceExcerptCandidate;
      const selectedClaimCandidate = selectedSourceSynthesisCandidate(input, discoursePlan);
      const semanticSourceCandidate = structuralCreativeBound ? undefined : semanticSourceAnswerCandidate(input, discoursePlan);
      const learnedConstructionCandidate = structuralCreativeBound
        ? undefined
        : semanticLearnedConstructionCandidate(input, plan, discoursePlan, constructionHasher);
      const reversibleConstructionCandidate = structuralCreativeBound
        ? undefined
        : semanticReversibleConstructionCandidate(
          input,
          plan,
          discoursePlan,
          constructionHasher
        );
      const antiUnifiedConstructionCandidate = structuralCreativeBound
        ? undefined
        : semanticAntiUnifiedConstructionCandidate(
          input,
          plan,
          discoursePlan,
          constructionHasher
        );
      const constructAnchored = structuralCreativeBound || nonEventCreativeMouthHandoff
        ? undefined
        : constructAnchoredCandidate(plan, discoursePlan, input, priorPieces);
      // Exact source-excerpt reproduction is only appropriate when the
      // request itself calls for preserving the source's exact wording
      // (explicit quotation, exact legal/contract text, code, an
      // identifier, etc) -- not for an ordinary conversational factual
      // question. Without this gate, kernelCandidateCarriesVerifiedSourceExcerptSurface
      // returns true for almost any evidence-grounded "proof-answer"
      // candidate (its answer text is, by construction, a literal
      // substring of the source), which unconditionally suppressed
      // generatedCandidates below and forced a raw Wikipedia excerpt as
      // the answer to *every* well-supported factual request instead of
      // a synthesized, conversational one (verified live: "who was Ada
      // Lovelace..." always returned a verbatim/collapsed source excerpt
      // even though nothing about the request asked for exact wording).
      // A near-duplicate request spells the source's own wording; it IS a
      // source-preservation request even when no field flag says so.
      const mouthRequestSequences = requestSentenceSequences(mouthEchoQuestionText(input));
      const nearDuplicatePreservation = mouthRequestSequences.length > 0
        && input.evidence.some(span => spanContainsRequestNearDuplicateSentence(span, mouthRequestSequences));
      const sourcePreservationRequested = (input.requirementField?.semanticPreservation ?? 0) >= calibrated("turn_requirements.source_preservation_floor")
        || nearDuplicatePreservation;
      const preserveEvidenceBackedKernelCandidate = Boolean(
        sourcePreservationRequested &&
        kernelSelectedCandidate &&
        input.requestedAuthority !== "creative" &&
        input.selectedCandidate &&
        (kernelCandidateCarriesVerifiedSourceExcerptSurface(input.selectedCandidate, input)
          || (
            !semanticAnswerConstructState(input.construct)
            && (input.selectedCandidate.kind === "proof-answer"
              || kernelCandidateCarriesExactBoundSourceSurface(input.selectedCandidate, input))
          )) &&
        input.selectedCandidate.evidenceIds.length > 0 &&
        kernelCandidateCanPreempt(input, kernelSelectedCandidate)
      );
      const generatedCandidates = structuralCreativeCandidate
        ? [structuralCreativeCandidate]
        : structuralCreativeFailClosed || preserveEvidenceBackedKernelCandidate
          ? []
          : generatedCandidatesFromFrames(plan, discoursePlan, input, options.languageMemory, priorPieces, generationWorkBudget, constructionHasher);
      const learnedPriorCandidates = learnedPriorSurfaceCandidates(input, discoursePlan, priorPieces);
      // If frame realization reproduces an admitted imported surface exactly,
      // keep the candidate that names that surface's owner.  Treating the same
      // bytes as a generic rhetorical product loses the only provenance that
      // distinguishes observed language from independently generated prose.
      const generatedCandidatesWithOwnedDuplicatesRemoved = generatedCandidates.filter(candidate =>
        !learnedPriorCandidates.some(prior =>
          normalizeEvidenceSentence(prior.text) === normalizeEvidenceSentence(candidate.text)));
      markMouthPhase("candidate_setup");
      const supportBoundary = creativeRequested ? undefined : supportBoundaryCandidate(input, plan, discoursePlan, options.languageMemory, constructionHasher);
      // Graceful degradation: the deterministic request window / exact span
      // (and, for a refuted premise, the explicit denial) as a normal
      // licensed candidate in the learned pool. It is fallback-only in
      // selection below: it speaks when nothing better survives, never
      // instead of a synthesized answer that did.
      const gracefulDegradation = creativeRequested || structuralCreativeBound
        ? undefined
        : gracefulDegradationCandidate(input, plan, discoursePlan);
      // An echo of the request is never an answer. For a creative turn
      // that holds unconditionally; elsewhere it holds whenever nothing
      // grounds the surface, because a candidate with no promoted
      // evidence has nothing to say that is not already in the question.
      // Live-verified: "What is the boiling point of tungsten?" returned
      // "what boiling point", and "What is the capital city of Mongolia?"
      // returned "Mongolia" -- both HTTP 200, both zero-evidence
      // runtime-motion candidates, both fabricated successes on
      // questions this corpus cannot answer.
      const groundedSurfaceAvailable = input.evidence.some(span => span.status === "promoted")
        || input.entailment.evidenceIds.length > 0
        || (semanticAnswerConstructState(input.construct)?.selectedFacts.length ?? 0) > 0;
      // Code composed the way prose is: the same predict-from-learned-symbols engine, over the corpus for the
      // formal language this request names. Absent a trained corpus for that language this produces nothing and
      // the turn answers as it did before -- a language never shown to the system is one it declines to write.
      const learnedCodeCandidate = learnedCodeSurfaceCandidate(input);
      const computedCandidate = verifiedComputationCandidate(input, constructionHasher);
      if(input.verifiedComputation) traceEvent((globalThis as {__sccTrace?:Parameters<typeof traceEvent>[0]}).__sccTrace,{stage:"mouth.computation.candidate",label:"mouth.speak",counts:{present:computedCandidate?1:0},support:{certificateValid:sourceComputationResultVerified(input.verifiedComputation,input.requestText??"",constructionHasher)}});
      const rawCandidatePool = computedCandidate ? [computedCandidate] : structuralCreativeCandidate ? [structuralCreativeCandidate] : structuralCreativeFailClosed ? [] : [
        ...(directCreativeCandidate ? [directCreativeCandidate] : []),
        ...learnedPriorCandidates,
        ...(learnedCodeCandidate ? [learnedCodeCandidate] : []),
        ...(kernelSelectedCandidate ? [kernelSelectedCandidate] : []),
        ...(governedActionPreview ? [governedActionPreview] : []),
        ...(sourceExcerptCandidate ? [sourceExcerptCandidate] : []),
        ...(selectedClaimCandidate ? [selectedClaimCandidate] : []),
        ...(semanticSourceCandidate && semanticSourceCandidate.id !== kernelSelectedCandidate?.id ? [semanticSourceCandidate] : []),
        ...(reversibleConstructionCandidate
          ? [reversibleConstructionCandidate]
          : []),
        ...(antiUnifiedConstructionCandidate
          ? [antiUnifiedConstructionCandidate]
          : []),
        ...(learnedConstructionCandidate ? [learnedConstructionCandidate] : []),
        ...(constructAnchored ? [constructAnchored] : []),
        ...generatedCandidatesWithOwnedDuplicatesRemoved.filter(candidate => candidate.id !== kernelSelectedCandidate?.id),
        ...(supportBoundary && supportBoundary.id !== kernelSelectedCandidate?.id ? [supportBoundary] : []),
        // Not deduplicated against same-text candidates: those may fail
        // coverage/authority checks the graceful floor is licensed past,
        // and dedupe would delete the floor exactly when it is needed.
        ...(gracefulDegradation ? [gracefulDegradation] : [])
      ];
      const rawCandidates = rawCandidatePool.filter(candidate => {
        const codeCandidate = candidate.id.startsWith("candidate:generated:code:");
        // The terminal runtime-motion surface is composed from the request's
        // own anchors and asserts nothing: echo, entity-roster and
        // commitment pre-filters would refuse it for the shape that makes
        // it a clarification. The surface contract's commitment stage is
        // the gate that decides whether its units are licensed.
        const terminalMotionCandidate = Boolean(input.selectedCandidate
          && candidate.id === input.selectedCandidate.id
          && isTerminalNonAssertiveRuntimeMotionCandidate(input.selectedCandidate));
        let rejectionReason: string | undefined;
        // Admissibility is checked on the extent-bounded form that will
        // actually be emitted: a candidate's untrimmed tail past maxLength
        // can trip the repeated-ngram detector even though that material
        // would never reach the surface.
        if (codeCandidate ? !candidate.text.trim().length : !admissibleMouthSurface(preserveSurfaceExtent(candidate.text, input.maxLength, plan), undefined, input)) {
          rejectionReason = "inadmissible_surface";
        } else if (!terminalMotionCandidate && !nearDuplicatePreservation && !sessionAssertionTurn(input) && !codeCandidate && candidate.producerAuthority?.kind !== "verified_computation" && surfaceRepeatsPrompt(candidate.text, input.requestText ?? "")) {
          // An echo of the request is never an answer, grounded or not; a quotation the corpus holds is recall, not an echo.
          rejectionReason = "surface_repeats_prompt";
        } else if (!terminalMotionCandidate && candidate.evidenceIds.length === 0 && isEntitySaladSurface(candidate.text)) {
          // A candidate that cites nothing, in a turn that promoted nothing, asserts on air: only surfaces that do not
          // assert survive it (the proof boundary, a clarification, compiler-owned code, this session's own memory).
          // A run of proper nouns with almost no lowercase between them, citing nothing, is the entity roster this guard
          // was written for. A cited sentence about people and works is not, however many capitals it carries.
          rejectionReason = "entity_salad_surface";
        } else if (!(terminalMotionCandidate
          || groundedSurfaceAvailable
          || candidate.evidenceIds.length > 0
          || candidate.id === supportBoundary?.id
          || codeCandidate
          || candidate.id.startsWith("candidate:generated:clarification")
          // Not "which producer made it": whether every unit it would commit the system to is licensed by some authority.
          || candidateCommitmentsLicensed(speakCommitmentInventory(candidate.text, input, candidate.constructionFormLiterals))
          || candidate.claimBasis === "invented"
          || creativeRequested)) {
          rejectionReason = "unlicensed_commitments";
        }
        if (rejectionReason && (candidate === computedCandidate || candidate.id.startsWith("candidate:generated:creative:"))) {
          traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
            stage: candidate === computedCandidate ? "mouth.computation_candidate.filtered" : "mouth.creative_candidate.filtered",
            label: "mouth.speak",
            counts: { candidates: 1 },
            support: {
              candidateId: candidate.id,
              rejectionReason,
              textHash: options.hashText(candidate.text),
              textHead: candidate.text.slice(0, 120)
            }
          });
        }
        return rejectionReason === undefined;
      })
        .map(candidate => {
          const producerAuthority = mouthProducerAuthority(candidate, input, plan, creativeRequested, options.hashText);
          const authorityEvidenceIds = producerAuthority?.schema === "scce.mouth.factual_producer_authority.v1"
            && (producerAuthority.kind === "evidence_bound_proposition" || producerAuthority.kind === "source_excerpt")
            ? producerAuthority.evidenceIds
            : candidate.evidenceIds;
          return { ...candidate, evidenceIds: authorityEvidenceIds, producerAuthority };
        });
      const scoredCandidates = rawCandidates.map(candidate => {
        const appliedCorrection = options.correctionMemory.applyText({ text: candidate.text, rules: input.correctionRules ?? [] });
        const structuralCandidateSurface = Boolean(structuralCreativeSelectionBindingFromSurface(candidate));
        const protectedCandidateSurface = candidate.exactSurface || structuralCandidateSurface;
        const corrected = protectedCandidateSurface
          ? { text: candidate.text, applied: appliedCorrection.applied }
          : appliedCorrection;
        const factualSurfaceControl = !protectedCandidateSurface && appliesFactualSurfaceControl(input, candidate, plan);
        const repetitionControlled = factualSurfaceControl
          ? preserveRequiredSurfaceValues(corrected.text, collapseRepeatedTokenSpans(corrected.text), plan)
          : corrected.text;
        const bounded = protectedCandidateSurface
          ? candidate.text
          : preserveSurfaceExtent(
            repetitionControlled,
            input.maxLength ?? (factualSurfaceControl ? DEFAULT_FACTUAL_SURFACE_EXTENT : undefined),
            plan
          );
        const preservation = candidate.semanticObligations?.kind === "program_behavior"
          ? programBehaviorPreservation(candidate.semanticObligations)
          : semanticPreservation({ text: bounded, plan, entailment: input.entailment });
        const score = structuralCreativeSelectionBindingFromSurface(candidate)
          ? structuralCreativeLanguageScore(candidate, input)
          : options.languageMemory.score({ state: input.languageMemory, text: bounded, contextText: input.entailment.claim.text });
        const workspaceAnchoredCandidate = candidate.id === "candidate:generated:construct-anchored"
          && (isWorkspaceKernelSpeakInput(input) || input.requestedAuthority === "program");
        const governedActionCandidate = candidate.id === "candidate:generated:governed-action-preview";
        const proofBoundaryCandidate = candidate.id === "candidate:generated:proof-boundary";
        const semanticLearnedConstructionCandidate = candidate.id.startsWith("candidate:generated:learned-construction:");
        const learnedCodeCandidate = candidate.style === "surface.path.generated.code";
        const semanticReversibleConstructionCandidate =
          candidate.id.startsWith(
            "candidate:generated:reversible-construction:"
          );
        // A licensed literal substitution already present in the candidate fulfills that correction rule.
        const pendingExactCorrections = appliedCorrection.applied.filter(application =>
          !candidate.constructionFormLiterals?.some(literal => literal.id === String(application.ruleId)
            && application.replacement && literal.text.includes(application.replacement)
            && candidate.text.includes(literal.text)));
        const exactConstraintHits = protectedCandidateSurface
          ? exactSurfaceConstraintHits(candidate.text, input, plan, pendingExactCorrections)
          : [];
        const terminalMotionCandidate = candidate.producerAuthority?.kind === "runtime_motion";
        const conversationMemoryCandidate = candidate.id === "candidate:generated:conversation-memory";
        const conversationContextCandidate = conversationMemoryCandidate && !candidate.generation;
        // Conversation-bound speech answers the turn, not a source: what licenses it is its own units' authority.
        const conversationBoundCandidate = candidate.style === "surface.path.generated.conversational_act_binding";
        const creativeSurfaceCandidate = creativeRequested || candidate.claimBasis === "invented";
        const structuralCreativeCandidateBound = Boolean(
          structuralCreativeSelectionBindingFromSurface(candidate)
        );
        const commonProducerAuthorityHits = mouthProducerAuthorityHits(candidate, bounded, input, priorPieces, options.hashText);
        const forbiddenHits = creativeSurfaceCandidate
          ? uniqueStrings([
            ...forbiddenSurfaceHits(bounded, plan),
            ...(languageGenerationSentenceEndingsAdequate(bounded, input.languageMemory) ? [] : ["surface.reject.unattested_sentence_ending"]),
            ...(structuralCreativeCandidateBound ? [] : creativeSemanticDriftHits(bounded, input))
          ])
          : learnedCodeCandidate
            ? forbiddenSurfaceHits(bounded, plan)
          : terminalMotionCandidate
            ? forbiddenSurfaceHits(bounded, plan)
          : candidate.style === GRACEFUL_DENIAL_STYLE
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...unlicensedCommitmentHits(bounded, input, candidate.constructionFormLiterals)
            ])
          : candidate.contentPlan
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...questionEchoHits(bounded, mouthEchoQuestionText(input)),
              ...unlicensedCommitmentHits(bounded, input)
            ])
          : workspaceAnchoredCandidate || governedActionCandidate
          ? []
          : proofBoundaryCandidate
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...semanticAnswerDriftHits(bounded, input, priorPieces),
              ...unanchoredImportedPriorHits(candidate, input),
              ...exactConstraintHits
            ])
          : semanticLearnedConstructionCandidate
            || semanticReversibleConstructionCandidate
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...semanticAnswerDriftHits(bounded, input, priorPieces),
              ...exactConstraintHits
            ])
          : conversationBoundCandidate
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...questionEchoHits(bounded, mouthEchoQuestionText(input)),
              ...unlicensedCommitmentHits(bounded, input, candidate.constructionFormLiterals)
            ])
          : conversationMemoryCandidate
            ? uniqueStrings([
              ...forbiddenSurfaceHits(bounded, plan),
              ...(conversationContextCandidate ? [] : questionEchoHits(bounded, mouthEchoQuestionText(input))),
              ...unlicensedCommitmentHits(bounded, ownerConversationInput(input)),
              ...unanchoredImportedPriorHits(candidate, input, bounded)
            ])
          : uniqueStrings([
            ...forbiddenSurfaceHits(bounded, plan),
            ...semanticAnswerDriftHits(bounded, input, priorPieces),
            ...(candidate.producerAuthority?.kind === "verified_computation" ? [] : questionEchoHits(bounded, mouthEchoQuestionText(input))),
            ...languagePriorLeakageHits(bounded, input, priorPieces, candidate),
            ...unanchoredImportedPriorHits(candidate, input),
            // Factual producer validation owns request and selected-plan coverage.
            ...(candidate.producerAuthority?.schema === "scce.mouth.factual_producer_authority.v1"
              ? [] : requestCoverageHits(bounded, candidate, input, nearDuplicatePreservation)),
            // Generated prose cut at its budget mid-word ("...the analytical engine wri") is not a surface any
            // selection chain may fall through to; measured live on "Who was Ada Lovelace?".
            ...(generationStoppedAtExtent(candidate.generation) ? ["surface.reject.unfinished_generation"] : [])
          ]);
        const allForbiddenHits = uniqueStrings([...forbiddenHits, ...commonProducerAuthorityHits]);
        // Repair outcome feeds ranking, not just post-selection cleanup: a
        // surface readability repair can fix (and whose repaired form keeps
        // its preservation) ranks as its repaired self; a surface repair
        // cannot fix keeps its hits and is demoted below repairable peers.
        const repairOutcome = !protectedCandidateSurface && !creativeSurfaceCandidate
          ? repairSurfaceReadability({ text: bounded, plan, discoursePlan, preservation })
          : undefined;
        const repairedBounded = repairOutcome?.changed
          && semanticPreservation({ text: repairOutcome.text, plan, entailment: input.entailment }).score >= preservation.score
          ? repairOutcome.text : bounded;
        const repairFit = repairOutcome
          ? repairedBounded !== bounded ? 1.05 : repairOutcome.changed ? 0.9 : 1
          : 1;
        // Narrative-state conditioning reranks creative candidates: a
        // surface carrying the established facts / open setups the session
        // committed to outranks one that ignores the story so far.
        const narrativeCoverage = creativeSurfaceCandidate && input.narrativeConditioning
          ? narrativeConditioningCandidateCoverage(repairedBounded, input.narrativeConditioning)
          : undefined;
        const rankedScore = narrativeCoverage === undefined ? score
          : { ...score, fit: clamp01(score.fit * 0.7 + narrativeCoverage * 0.3), activation: clamp01(score.activation * 0.85 + narrativeCoverage * 0.15) };
        const adjustedFit = (allForbiddenHits.length ? candidate.fit * 0.1 : candidate.fit) * repairFit;
        return { ...candidate, fit: adjustedFit, text: repairedBounded, correction: corrected, preservation, score: rankedScore, forbiddenHits: allForbiddenHits,
          repairOutcome: repairOutcome ? { changed: repairOutcome.changed, applied: repairedBounded !== bounded } : undefined,
          ...(narrativeCoverage === undefined ? {} : { narrativeCoverage }) };
      });
      markMouthPhase("candidate_scoring");
      const energyContext = walshSurfaceEnergyContext(input, plan, discoursePlan, correctionInfluence, basePriorPieces);
      const energyRows = rankBySurfaceEnergy(scoredCandidates.map(candidate => surfaceEnergyCandidate(candidate, plan)), energyContext);
      markMouthPhase("candidate_energy");
      const byCandidateId = new Map(scoredCandidates.map(candidate => [candidate.id, candidate]));
      const correctedCandidates = energyRows.map(row => byCandidateId.get(row.candidate.id)).filter((candidate): candidate is typeof scoredCandidates[number] => Boolean(candidate));
      const semanticAnswerState = creativeRequested ? undefined : semanticAnswerConstructState(input.construct);
      const contentPlanAdmission = admitRequestedContentPlan(input, scoredCandidates, creativeRequested, options.hashText);
      traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
        stage: "mouth.content-plan.admission",
        label: "mouth.speak",
        support: contentPlanAdmission
      });
      const semanticCoreFact = semanticAnswerState ? singleCoreFact(uniquePriorBoundFacts(semanticAnswerState.selectedFacts)) : undefined;
      const semanticRealizationContract = semanticCoreFact
        ? compileRealizationContract(input.requestText ?? "", semanticCoreFact, {
          certified: semanticAnswerState!.certificationBoundary.directEvidenceCount > 0,
          externallyFactual: semanticAnswerState!.certificationBoundary.externalFactCertification
        }, mouthClosedClass(input))
        : undefined;
      const selectable = (candidate: typeof scoredCandidates[number] | undefined): candidate is typeof scoredCandidates[number] => Boolean(
        candidate && candidate.producerAuthority && !candidate.forbiddenHits.length
        && mouthProducerAuthorityAllows(candidate, input, creativeRequested, options.hashText)
      );
      const rankedSelectable = energyRows
        .filter(row => row.result.valid)
        .map(row => byCandidateId.get(row.candidate.id))
        .filter(selectable);
      // The graceful-degradation candidate is in the pool and fully
      // validated, but it is the floor, not a competitor: it is selected
      // only when no synthesized candidate survived.
      const selected = rankedSelectable.find(candidate => !isGracefulDegradationCandidate(candidate))
        ?? rankedSelectable.find(candidate => isGracefulDegradationCandidate(candidate));
      const selectedEnergy = energyRows.find(row => row.candidate.id === selected?.id)?.result;
      // The single selector records which typed producer authority won and why all other ranked candidates failed.
      traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
        stage: "mouth.candidate.select",
        label: "mouth.speak",
        support: {
          selectedSource: selected?.producerAuthority?.kind ?? "none",
          selectedId: selected?.id ?? null,
          hasInputSelectedCandidate: Boolean(input.selectedCandidate),
          inputSelectedCandidateId: input.selectedCandidate?.id ?? null,
          hasKernelSelectedCandidate: Boolean(kernelSelectedCandidate),
          rawCandidateCount: rawCandidates.length,
          scoredCandidateCount: scoredCandidates.length,
          hasSemanticAnswerState: Boolean(semanticAnswerState),
          learnedConstructionCandidateId: learnedConstructionCandidate?.id ?? null,
          reversibleConstructionCandidateId: reversibleConstructionCandidate?.id ?? null,
          antiUnifiedConstructionCandidateId: antiUnifiedConstructionCandidate?.id ?? null,
          eligibleCandidateCount: energyRows.filter(row => row.result.valid && Boolean(byCandidateId.get(row.candidate.id)?.producerAuthority)).length,
          semanticCoreFactSubject: semanticCoreFact?.subject ?? null,
          semanticCoreFactPredicate: semanticCoreFact?.predicate ?? null,
          semanticCoreFactObject: semanticCoreFact?.object ?? null,
          semanticContractRelationUnits: semanticRealizationContract?.requiredRelationUnits ?? null,
          semanticContractAtomCount: semanticRealizationContract?.requiredAtoms.length ?? null,
          contentPlanAdmission,
          // Why a lane lost, per candidate: an empty answer with one raw candidate was otherwise unexplainable.
          candidates: energyRows.slice(0, 8).map(row => ({
            id: row.candidate.id,
            valid: row.result.valid,
            hardViolations: row.result.hardViolations.slice(0, 4),
            forbiddenHits: byCandidateId.get(row.candidate.id)?.forbiddenHits.slice(0, 4) ?? [],
            evidenceIds: byCandidateId.get(row.candidate.id)?.evidenceIds.length ?? 0,
            producerAuthority: byCandidateId.get(row.candidate.id)?.producerAuthority
              ? toJsonValue(byCandidateId.get(row.candidate.id)!.producerAuthority)
              : null,
            text: byCandidateId.get(row.candidate.id)?.text.slice(0, 200) ?? null,
            tail: byCandidateId.get(row.candidate.id)?.text.slice(-40) ?? null,
            length: byCandidateId.get(row.candidate.id)?.text.length ?? 0
          }))
        }
      });
      markMouthPhase("candidate_selection");
      const selectedBoundSourceSurface = Boolean(
        selected &&
        input.selectedCandidate?.id === selected.id &&
        kernelCandidateCarriesExactBoundSourceSurface(input.selectedCandidate, input)
      );
      const finalEnergyContext = input.requirementField
        ? {
          ...energyContext,
          transformationBaseline: finalTransformationBaseline(selected?.text ?? "", input),
          minimumSemanticPreservation: selectedBoundSourceSurface
            ? 0
            : input.selectedProposal || input.requirementField.semanticPreservation >= calibrated("turn_requirements.source_preservation_floor")
            ? preservationFloor(plan)
            : 0
        }
        : energyContext;
      const realization = {
        text: selected?.text ?? "",
        evidenceIds: selected?.evidenceIds.map(String) ?? [],
        score: selected?.score ?? options.languageMemory.score({ state: input.languageMemory, text: "", contextText: input.entailment.claim.text }),
        audit: toJsonValue({
          source: structuralCreativeFailClosed
            ? "surface.boundary.structural_realization_unavailable"
            : "mouth.generated-selection",
          discoursePlan: selected?.discoursePlan ? discoursePlanSummary(selected.discoursePlan) : null,
          boundaryDecisions: selected?.boundaryDecisions ?? [],
          generatedSentences: selected?.sentenceCandidates?.map(sentence => sentenceSummary(sentence, options.hashText)) ?? [],
          generation: selected?.generation?.audit ?? null,
          candidateAudit: selected?.audit ?? null,
          score: selected?.score.audit ?? null,
          importedNgramModelIdsUsed: uniqueStrings([...(selected?.sentenceCandidates?.flatMap(sentence => sentence.generation.importedNgramModelIdsUsed) ?? selected?.generation?.importedNgramModelIdsUsed ?? []), ...selectedImportedIds(selected, ["model:", "ngram:"])]),
          importedObservationIdsUsed: uniqueStrings([...(selected?.sentenceCandidates?.flatMap(sentence => sentence.generation.importedObservationIdsUsed) ?? selected?.generation?.importedObservationIdsUsed ?? []), ...selectedImportedIds(selected, ["obs:", "observation:"])]),
          importedLanguageUnitIdsUsed: uniqueStrings([...(selected?.sentenceCandidates?.flatMap(sentence => sentence.generation.importedLanguageUnitIdsUsed) ?? selected?.generation?.importedLanguageUnitIdsUsed ?? []), ...selectedImportedIds(selected, ["unit:"])]),
          importedPhrasePatternIdsUsed: uniqueStrings([...(selected?.sentenceCandidates?.flatMap(sentence => sentence.generation.importedPhrasePatternIdsUsed) ?? selected?.generation?.importedPhrasePatternIdsUsed ?? []), ...selectedImportedIds(selected, ["pattern:"])]),
          importedSemanticFrameIdsUsed: uniqueStrings([...(selected?.sentenceCandidates?.flatMap(sentence => sentence.generation.importedSemanticFrameIdsUsed) ?? selected?.generation?.importedSemanticFrameIdsUsed ?? []), ...selectedImportedIds(selected, ["frame:"])]),
        })
      };
      const selectedPreservation = selected?.preservation ?? semanticPreservation({ text: realization.text, plan, entailment: input.entailment });
      const exactSelectedSurface = selected?.exactSurface === true;
      const sourceStructuralCreativeSurface = Boolean(
        selected && structuralCreativeSelectionBindingFromSurface(selected)
      );
      const protectedSelectedSurface = exactSelectedSurface || sourceStructuralCreativeSurface;
      const preservationText = !protectedSelectedSurface && (selectedPreservation.score < preservationFloor(plan) || Boolean(selected?.forbiddenHits.length))
        ? repairPreservation({ text: realization.text, plan, preservation: selectedPreservation })
        : realization.text;
      const preservationChecked = preservationText === realization.text ? selectedPreservation : semanticPreservation({ text: preservationText, plan, entailment: input.entailment });
      const readabilityRepair: SurfaceRepairResult = exactSelectedSurface || sourceStructuralCreativeSurface
        ? {
          text: preservationText,
          changed: false,
          audit: toJsonValue({
            schema: "mouth.surface-repair.v1",
            skipped: true,
            reasonId: exactSelectedSurface
              ? "surface.repair.exact_learned_construction"
              : "surface.repair.source_structural_invariants"
          })
        }
        : repairSurfaceReadability({ text: preservationText, plan, discoursePlan, preservation: preservationChecked });
      const repairedPreservation = readabilityRepair.changed ? semanticPreservation({ text: readabilityRepair.text, plan, entailment: input.entailment }) : preservationChecked;
      const finalText = protectedSelectedSurface
        ? realization.text
        : repairedPreservation.score < preservationFloor(plan) ? preservationText : readabilityRepair.text;
      const finalPreservation = finalText === preservationText ? preservationChecked : repairedPreservation;
      const caveatCheckedText = protectedSelectedSurface
        ? finalText
        : ensureRuntimeCaveats(finalText, plan, mouthSourceSurfaces(input));
      const artifactCleanedText = protectedSelectedSurface ? caveatCheckedText : stripInternalSurfaceArtifacts(tidySurface(caveatCheckedText));
      const repairedFinalSurfaceText = protectedSelectedSurface
        ? artifactCleanedText
        : repairSemanticAnswerFinalSurface(artifactCleanedText, input.construct);
      const finalFactualSurfaceControl = Boolean(selected && !protectedSelectedSurface && appliesFactualSurfaceControl(input, selected, plan));
      const finalSurfaceText = protectedSelectedSurface
        ? repairedFinalSurfaceText
        : preserveSurfaceExtent(
          repairedFinalSurfaceText,
          finalFactualSurfaceControl ? input.maxLength ?? DEFAULT_FACTUAL_SURFACE_EXTENT : undefined,
          plan
        );
      const finalSurfacePreservation = finalSurfaceText === finalText ? finalPreservation : semanticPreservation({ text: finalSurfaceText, plan, entailment: input.entailment });
      const protectedSurfaceText = protectedSelectedSurface ? finalSurfaceText : protectedImportSummarySurface(plan, finalSurfaceText);
      const protectedSurfacePreservation = protectedSurfaceText === finalSurfaceText ? finalSurfacePreservation : semanticPreservation({ text: protectedSurfaceText, plan, entailment: input.entailment });
      const evidenceRefs = outputEvidenceRefs(input, plan, selected?.evidenceIds);
      const formatProtectedSurfaceText = protectedSelectedSurface
        ? selected?.text
        : selected?.text ? finalFormattedSurface(selected.text, input, plan) : undefined;
      const unmarkedOutputSurfaceText = admissibleMouthSurface(formatProtectedSurfaceText ?? protectedSurfaceText, undefined, input)
        ? (formatProtectedSurfaceText ?? protectedSurfaceText)
        : "";
      const proofSurface = proofSurfaceMarker({ evidenceRefs, entailment: input.entailment });
      const preserveRequestedFormat = Boolean(formatProtectedSurfaceText);
      let outputSurfaceText = protectedSelectedSurface
        ? unmarkedOutputSurfaceText
        : applyProofSurfaceMarker(unmarkedOutputSurfaceText, proofSurface, { exposeMarker: Boolean(input.style?.exposeProofTerms), preserveFormatting: preserveRequestedFormat });
      // Reciting a passage is not answering it. When the surface is the source verbatim, it is cut back to what
      // the request actually asked for; the passage stays reachable through the citation.
      const recomposed = !input.codeLanguage && !creativeRequested && !sourcePreservationRequested
        ? recomposedFromSource(outputSurfaceText, input)
        : undefined;
      if (recomposed) outputSurfaceText = recomposed;
      // Stripping a template leaves the separator that belonged to it: 1,426 promoted spans in this corpus read
      // "Countess of Lovelace' ( ; 10 December 1815". Surface repair already collapses that, but a source-grounded
      // excerpt is emitted without passing through it, so the debris reached the answer. Punctuation only.
      if (!input.codeLanguage) outputSurfaceText = collapseEmptyBracketLead(outputSurfaceText);
      let outputSurfacePreservation = outputSurfaceText === protectedSurfaceText ? protectedSurfacePreservation : semanticPreservation({ text: outputSurfaceText, plan, entailment: input.entailment });
      const finalProducerAuthorityHits = selected?.producerAuthority
        ? mouthProducerAuthorityHits(selected, outputSurfaceText, input, priorPieces, options.hashText)
        : [];
      let emittedSurfaceEnergy = scoreSurfaceEnergy({
        id: selected?.id ?? "candidate:generated:emitted-surface",
        text: outputSurfaceText,
        force: plan.forceBindings[0]?.force ?? dominantForce(plan),
        evidenceIds: evidenceRefs.map(String),
        importedPieceIds: selected?.importedPieceIds ?? [],
        languageActivation: realization.score.activation,
        languageFit: realization.score.fit,
        semanticPreservation: outputSurfacePreservation.score,
        semanticObligations: selected?.semanticObligations,
        correctionAppliedCount: selected?.correction.applied.filter(item => item.changed).length ?? 0,
        forbiddenSurfaceHits: uniqueStrings([
          ...(creativeRequested && !languageGenerationSentenceEndingsAdequate(outputSurfaceText, input.languageMemory)
            ? ["surface.reject.unattested_sentence_ending"] : []),
          ...finalProducerAuthorityHits
        ]),
        boundaryDecisions: selected?.boundaryDecisions ?? [],
        metadata: toJsonValue({ path: selected?.path ?? "generated", style: selected?.style ?? "surface.path.generated.emitted", emittedSurface: true, selectedCandidateId: selected?.id ?? null })
      }, finalEnergyContext);
      if (!emittedSurfaceEnergy.valid) outputSurfaceText = "";
      // Final validation failure withholds this surface and exposes the
      // violation to production-turn-runtime.ts as a typed outcome.
      markMouthPhase("final_surface");
      // Selection precedes repair and formatting. The actual emitted text
      // must pass its own gates; a valid earlier candidate cannot certify it.
      const selectedSurfaceEnergy = emittedSurfaceEnergy;
      const selectedStructuralBinding = selected
        ? structuralCreativeSelectionBindingFromSurface(selected)
        : undefined;
      // The final contract must recheck the surface against the producer that
      // actually won the shared selector. The kernel's input candidate can be
      // a different lane (for example, an exhausted runtime-motion proposal),
      // and the selected learned construction's source-version-bound form is
      // not derivable from that stale input candidate or from a trace record.
      if (selected?.producerAuthority && selectedSurfaceEnergy.valid && outputSurfaceText.trim()) {
        const authority = selected.producerAuthority;
        const ownerEvidenceIds = authority.schema === "scce.mouth.factual_producer_authority.v1"
          && (authority.kind === "source_excerpt" || authority.kind === "evidence_bound_proposition")
          ? authority.evidenceIds.map(String)
          : selected.evidenceIds.map(String);
        selectedMouthProducerContracts.set(input, {
          ...(selected.conversationPlan && selected.text === outputSurfaceText
            && selected.conversationPlan.surfaceHash === constructionHasher.digestHex(outputSurfaceText)
            ? { conversationPlan: { receipt: selected.conversationPlan, surface: outputSurfaceText } } : {}),
          ownerEvidenceIds,
          constructionFormLiterals: (selected.constructionFormLiterals ?? []).map(row => ({ id: row.id, text: row.text })),
          producerOwnedSlotValues: authority.kind === "verified_computation"
            ? [{id:`computation:${input.entailment.proof.id}`,text:selected.text}]
            : authority.kind === "construct_artifact_creative"
            ? [{ id: authority.binding.artifacts.map(artifact => artifact.artifactId).join("\u0000"), text: selected.text }]
            : authority.kind === "learned_code"
              ? [{ id: selected.id, text: selected.text }]
            : [],
          commitmentsWereChecked: selected.style === "surface.path.generated.conversational_act_binding"
            || isGracefulDegradationCandidate(selected)
            || Boolean(selected.contentPlan)
            || authority.kind === "runtime_motion"
            || authority.kind === "construct_artifact_creative"
            || authority.kind === "learned_code"
            || authority.kind === "verified_computation",
          validateSurface: text => mouthProducerAuthorityHits(selected, text, input, priorPieces, options.hashText)
        });
      }
      return {
        text: outputSurfaceText,
        realizationAvailability: outputSurfaceText.trim()
          ? { status: "realized" }
          : selected?.producerAuthority?.kind === "insufficient_support"
            || contentPlanAdmission.status === "insufficient_support"
            || insufficientSupportConstructState(input.construct) !== undefined
            || (!semanticAnswerState && (proofGateVerdict(input.entailment) === "insufficient_evidence"
              || proofGateVerdict(input.entailment) === "source_bound_only"))
            ? { status: "insufficient_support", decisionId: contentPlanAdmission.decisionId, reasonId: contentPlanAdmission.reasonId }
            : { status: "realization_unavailable", reasonId: selected ? "final_surface_rejected" : "no_eligible_candidate", eligibleCandidateCount: energyRows.filter(row => row.result.valid && Boolean(byCandidateId.get(row.candidate.id)?.producerAuthority)).length },
        language: plan.targetLanguage,
        force: !outputSurfaceText.trim() && contentPlanAdmission.status === "insufficient_support"
          ? "underdetermined"
          : !outputSurfaceText.trim() && hasVerifiedEntailmentPlan(input)
            ? "entailed"
          : dominantForce(plan),
        evidenceRefs: outputSurfaceText.trim() ? evidenceRefs : [],
        surfaceValid: selectedSurfaceEnergy.valid,
        hardSurfaceViolationIds: selectedSurfaceEnergy.hardViolations.map(violation => violation.id),
        proofProvenance: { verdict: proofGateVerdict(input.entailment), certified: proofGateVerdict(input.entailment) === "certified", posture: input.proofPosture ?? "generative" },
        constructionCycleOutcome: selected?.constructionCycleOutcome,
        uncertainty: [
          ...uncertaintyMarkers(plan, outputSurfacePreservation, input.construct),
          ...(selected?.constructionFormObservation?.status === "observed_once"
            ? [{ pointId: selected.id, reason: "surface.uncertainty.source_observed_form", severity: "low" as const }]
            : [])
        ],
        inspectRefs: [
          { kind: "proof", id: String(input.entailment.proof.id) },
          { kind: "construct", id: String(input.construct.id) },
          { kind: "surface", id: planHash(plan, options.hashText) },
          { kind: "language-memory", id: input.languageMemory.streamIds[0] ?? "language-memory" },
          ...(input.correctionRules ?? []).slice(0, 8).map(rule => ({ kind: "correction" as const, id: rule.id }))
        ],
        realizationTrace: {
          planHash: planHash(plan, options.hashText),
          surfacePlan: surfacePlanSummary(plan),
          discoursePlan: discoursePlanSummary(discoursePlan),
          realizationFrames: realizationFrameSummary(plan),
          candidates: correctedCandidates.map(candidate => {
            const binding = structuralCreativeSelectionBindingFromSurface(candidate);
            return {
              id: candidate.id,
              style: candidate.style,
              path: candidate.path,
              textHash: options.hashText(candidate.text),
              textPreview: candidate.text.slice(0, 180),
              score: Number(candidate.score.activation.toFixed(6)),
              changedByCorrections: candidate.correction.applied.filter(item => item.changed).length,
              preservation: Number(candidate.preservation.score.toFixed(6)),
              forbiddenHits: candidate.forbiddenHits.length,
              forbiddenHitIds: candidate.forbiddenHits.slice(0, 8),
              importedPieceIds: candidate.importedPieceIds,
              semanticCandidateId: binding?.semanticCandidateId,
              semanticPlanId: binding?.semanticPlanId,
              surfaceRealizationId: binding?.surfaceRealizationId,
              audit: candidate.audit
            };
          }),
          selected: {
            id: selected?.id ?? (structuralCreativeFailClosed
              ? "surface.boundary.structural_realization_unavailable"
              : "language-memory-selected"),
            path: selected?.path ?? "generated",
            textHash: options.hashText(outputSurfaceText),
            languageActivation: realization.score.activation,
            semanticPreservation: outputSurfacePreservation.score,
            semanticCandidateId: selectedStructuralBinding?.semanticCandidateId,
            semanticPlanId: selectedStructuralBinding?.semanticPlanId,
            surfaceRealizationId: selectedStructuralBinding?.surfaceRealizationId,
            audit: selected?.producerAuthority
              ? toJsonValue({ source: "mouth.selected-factual-producer", producerAuthority: selected.producerAuthority, candidateAudit: selected.audit ?? null })
              : selected?.audit,
            proofSurface
          },
          languageMemory: toJsonValue({
            realization: realization.audit,
            selectedGeneration: selected?.generation?.audit ?? null,
            structuralCreative: {
              selectionBound: inventionConstructState(input.construct)?.realizationPath === "mouth_realization_deferred",
              preflightAdmitted: Boolean(structuralCreativeCandidate),
              realizationAdmitted: Boolean(structuralCreativeCandidate),
              failClosed: structuralCreativeFailClosed,
              unavailableReasonId: structuralCreativeFailClosed
                ? "surface.boundary.structural_realization_unavailable"
                : null,
              languageProfileId: input.languageProfile.id,
              scope: input.languageMemory.scope,
              hydratedBundleIds: input.languageMemory.importedConstructionBundles.map(bundle => bundle.id),
              selectedBundleIds: structuralCreativeDecision.selectedBundleIds ?? [],
              selectedEventCount: structuralCreativeDecision.selectedEventCount ?? 0,
              decision: structuralCreativeDecision
            },
            mouthPerformance: {
              phaseMs: mouthPhaseMs,
              measuredMs: Date.now() - mouthStartedAt,
              generationWorkBudget: {
                // The real limit this turn was actually given, not the
                // module-level default constant -- callLimit varies by
                // learned long-form/creative-structure priors (see
                // mouthGenerationCallLimit), and admittedCalls+remainingCalls
                // always equals whatever that computed limit was.
                callLimit: generationWorkBudget.admittedCalls + generationWorkBudget.remainingCalls,
                extentLimit: generationWorkBudget.maxExtent,
                admittedCalls: generationWorkBudget.admittedCalls,
                deniedCalls: generationWorkBudget.deniedCalls,
                remainingCalls: generationWorkBudget.remainingCalls
              }
            }
          }),
          brainInfluence: toJsonValue({
            activeBrainVersion: jsonRecord(input.brainMarker).activeBrainVersion ?? null,
            activeImportRunIds: jsonRecord(input.brainMarker).activeImportRunIds ?? [],
            importedLanguagePriorCount: input.languageMemory.importedLanguagePriorCount,
            importedNgramModelIdsUsed: importedIdsFrom(realization.audit, "importedNgramModelIdsUsed"),
            importedObservationIdsUsed: importedIdsFrom(realization.audit, "importedObservationIdsUsed"),
            importedLanguageUnitIdsUsed: importedIdsFrom(realization.audit, "importedLanguageUnitIdsUsed"),
            importedPhrasePatternIdsUsed: importedIdsFrom(realization.audit, "importedPhrasePatternIdsUsed"),
            importedSemanticFrameIdsUsed: importedIdsFrom(realization.audit, "importedSemanticFrameIdsUsed"),
            generatedSurfacePieces: priorPieces.filter(piece => correctedCandidates.some(candidate => candidate.importedPieceIds.includes(piece.id))).map(piece => ({ id: piece.id, kind: piece.kind, textHash: options.hashText(piece.text), support: piece.support })).slice(0, 32)
          }),
          corrections: toJsonValue({
            influence: correctionInfluence.audit,
            plan: jsonRecord(plan.audit).correctionInfluence ?? null,
            rules: (input.correctionRules ?? []).slice(0, 24).map(rule => ({
              id: rule.id,
              kind: rule.ruleKind,
              scope: rule.scope,
              pattern: rule.pattern,
              replacement: rule.replacement ?? null,
              weight: rule.weight
            })),
            applied: correctedCandidates.flatMap(candidate => candidate.correction.applied).filter(item => item.changed).slice(0, 24)
          }),
          preservation: finalSurfacePreservation.audit,
          surfaceRepair: readabilityRepair.audit,
          walshSurfaceEnergy: toJsonValue({
            requirementContext: input.requirementField ? {
              confidence: input.requirementField.confidence,
              selectedProposalId: input.selectedProposal?.id ?? null,
              claimBases: (input.claimBases ?? input.selectedProposal?.claims ?? []).map(claim => ({ claimId: claim.id, basis: claim.basis, evidenceIds: claim.evidenceIds })),
              requiredOutputFeatureIds: (input.requiredOutputFeatures ?? input.requirementField.requiredFeatures).map(feature => feature.id),
              prohibitedOutputFeatureIds: (input.prohibitedOutputFeatures ?? input.requirementField.prohibitedFeatures).map(feature => feature.id),
              revisionConstraintIds: (input.revisionConstraints ?? []).map(constraint => constraint.defectId)
            } : null,
            selected: explainSurfaceEnergy(selectedSurfaceEnergy),
            selectedCandidate: selectedEnergy ? explainSurfaceEnergy(selectedEnergy) : null,
            emitted: explainSurfaceEnergy(emittedSurfaceEnergy),
            selectedScoreTrace: selectedSurfaceEnergy.scoreTrace,
            emittedScoreTrace: emittedSurfaceEnergy.scoreTrace,
            ranked: energyRows.slice(0, 12).map(row => ({
              rank: row.rank,
              candidateId: row.candidate.id,
              valid: row.result.valid,
              energy: row.result.energy,
              proofVerdictUsed: row.result.proofVerdictUsed ?? null,
              hardViolations: row.result.hardViolations.map(item => item.id),
              scoreTrace: row.result.scoreTrace,
              components: row.result.components.map(component => ({ id: component.id, raw: component.raw, contribution: component.contribution, polarity: component.polarity }))
            }))
          })
        },
        surfacePlan: plan
      };
    }
  };
  return {
    async speak(input) {
      const realizationInput = withSelectedSourceContentPlan(withVerifiedEntailmentClaim(withSelectedEntailmentClaim({ ...input })));
      mouthClosedClassScopes.set(realizationInput, {});
      try {
        const spoken = await learned.speak(realizationInput);
        const producer = selectedMouthProducerContracts.get(realizationInput);
        if (producer) {
          const token = {};
          selectedMouthProducerInvocationByToken.set(token, { contract: producer, normalizedInput: realizationInput, invocationInput: input });
          // Private symbol data survives the production wrapper's shallow copy but is never serialized as trace or API data.
          Object.defineProperty(spoken, SELECTED_MOUTH_PRODUCER_TOKEN, { value: token, enumerable: true });
        }
        return withSurfaceContract(realizationInput, spoken, SURFACE_REALIZATION_STRATEGY_IDS.learned);
      } finally {
        mouthClosedClassScopes.delete(realizationInput);
      }
    }
  };
}


/**
 * The evaluation ablation's bypass when the learned mouth is disabled
 * (`no_learned_mouth`): no surface at all, honestly unavailable. There is
 * no second realizer to fall back to, so ablating the mouth measures
 * exactly what the mouth contributes. Production turns never call this.
 */
export function unavailableSpokenOutput(
  input: SpeakInput,
  hashText: (text: string) => string,
  reasonId: string
): SpokenOutput {
  const noLearnedInfluence: CorrectionStyleInfluence = {
    styleTags: [],
    preferredTerms: [],
    audit: toJsonValue({ source: "mouth.unavailable", learnedInfluence: false })
  };
  const plan = buildSurfacePlan({ ...input, correctionRules: [] }, noLearnedInfluence, hashText);
  const discoursePlan = buildDiscoursePlan(plan, hashText);
  const preservation = semanticPreservation({ text: "", plan, entailment: input.entailment });
  const planId = planHash(plan, hashText);
  const spoken: SpokenOutput = {
    text: "",
    realizationAvailability: { status: "realization_unavailable", reasonId, eligibleCandidateCount: 0 },
    language: plan.targetLanguage,
    force: dominantForce(plan),
    evidenceRefs: [],
    surfaceValid: true,
    hardSurfaceViolationIds: [],
    proofProvenance: { verdict: proofGateVerdict(input.entailment), certified: proofGateVerdict(input.entailment) === "certified", posture: input.proofPosture ?? "generative" },
    uncertainty: uncertaintyMarkers(plan, preservation, input.construct),
    inspectRefs: [
      { kind: "proof", id: String(input.entailment.proof.id) },
      { kind: "construct", id: String(input.construct.id) },
      { kind: "surface", id: planId }
    ],
    realizationTrace: {
      planHash: planId,
      surfacePlan: surfacePlanSummary(plan),
      discoursePlan: discoursePlanSummary(discoursePlan),
      realizationFrames: realizationFrameSummary(plan),
      candidates: [],
      selected: {
        id: "candidate:unavailable:continuation-required",
        path: "generated",
        textHash: hashText(""),
        languageActivation: 0,
        semanticPreservation: Number(preservation.score.toFixed(6))
      },
      languageMemory: toJsonValue({ bypassed: true, reason: reasonId }),
      brainInfluence: toJsonValue({ importedSurfacePiecesUsed: 0 }),
      corrections: toJsonValue({ bypassed: true, applied: [] }),
      preservation: preservation.audit,
      surfaceRepair: toJsonValue({ changed: false }),
      walshSurfaceEnergy: toJsonValue({ bypassed: true })
    },
    surfacePlan: plan
  };
  return withSurfaceContract(input, spoken, SURFACE_REALIZATION_STRATEGY_IDS.learned);
}

export { inferConstructForces, surfaceCarriesInternalFeatureKeys } from "./mouth-admission.js";
export { DEFAULT_FACTUAL_SURFACE_EXTENT, selectedConversationPlanForOutput, withSurfaceContract } from "./mouth-candidate-types.js";
export { creativeSurfaceSentenceUnits, creativeRequestFrameContentTerms, resolveLearnedCreativeGenerationExtent } from "./mouth-creative.js";
