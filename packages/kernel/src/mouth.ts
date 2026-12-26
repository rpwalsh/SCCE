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
import { scoreMouthCandidates } from "./mouth-scoring.js";
import { generateMouthCandidates } from "./mouth-candidates.js";
import { selectAndFinalizeMouthSurface } from "./mouth-selection.js";
/**
 * Mouth facade + createMouth (item 75 split). Lanes: mouth-candidate-types
 * (barrier: candidate/plan types and shared state), mouth-plan,
 * mouth-producers, mouth-creative, mouth-conversation, mouth-assembly,
 * mouth-admission, mouth-repair, and the createMouth sections extracted
 * as mouth-candidates (generation), mouth-scoring (scoring) and
 * mouth-selection (selection + final surface). SpeakInput and the surface types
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
      const generation = generateMouthCandidates({
        input, correctionInfluence, languageMemory: options.languageMemory, hashText: options.hashText,
        constructionHasher, generationWorkBudget, markPhase: markMouthPhase
      });
      const { plan, discoursePlan, creativeRequested, basePriorPieces, priorPieces,
        kernelSelectedCandidate, structuralCreativeCandidate, structuralCreativeFailClosed, structuralCreativeDecision,
        learnedConstructionCandidate, reversibleConstructionCandidate, antiUnifiedConstructionCandidate,
        nearDuplicatePreservation, sourcePreservationRequested, rawCandidates } = generation;
      const scoredCandidates = scoreMouthCandidates(rawCandidates, {
        input, plan, discoursePlan, priorPieces, creativeRequested, nearDuplicatePreservation,
        languageMemory: options.languageMemory, correctionMemory: options.correctionMemory, hashText: options.hashText
      });
      markMouthPhase("candidate_scoring");
      const selection = selectAndFinalizeMouthSurface({
        input, plan, discoursePlan, correctionInfluence, basePriorPieces, priorPieces, scoredCandidates,
        creativeRequested, structuralCreativeFailClosed, kernelSelectedCandidate, learnedConstructionCandidate,
        reversibleConstructionCandidate, antiUnifiedConstructionCandidate, sourcePreservationRequested,
        languageMemory: options.languageMemory, hashText: options.hashText, markPhase: markMouthPhase,
        rawCandidateCount: rawCandidates.length
      });
      const { selected, selectedEnergy, energyRows, byCandidateId, correctedCandidates, contentPlanAdmission,
        semanticAnswerState, realization, outputSurfaceText, selectedSurfaceEnergy, finalPreservation,
        readabilityRepair, finalSurfacePreservation, outputSurfacePreservation, evidenceRefs, proofSurface,
        protectedSelectedSurface } = selection;
      // Final validation failure withholds this surface and exposes the
      // violation to production-turn-runtime.ts as a typed outcome.
      markMouthPhase("final_surface");
      // Selection precedes repair and formatting. The actual emitted text
      // must pass its own gates; a valid earlier candidate cannot certify it.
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
            emitted: explainSurfaceEnergy(selectedSurfaceEnergy),
            selectedScoreTrace: selectedSurfaceEnergy.scoreTrace,
            emittedScoreTrace: selectedSurfaceEnergy.scoreTrace,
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
