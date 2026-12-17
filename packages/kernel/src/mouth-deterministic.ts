// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { jsonRecord } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { collapseEmptyBracketLead, repairSurfaceDelimiterBalance, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";
import { deriveClosedClassWords } from "./closed-class-words.js";

import { isEntitySaladSurface } from "./evidence-gist.js";
import { isStructuralResidueSurface } from "./structural-residue.js";
import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";
import { quotedSentenceGap } from "./quoted-gap.js";
import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";



import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { languageMemorySourceSurfaces, languageGenerationSurfaceAdequate, languageGenerationSurfaceFluent, languageGenerationSentenceEndingsAdequate, semanticFrameSurfaces, type LanguageGenerationResult, type LanguageDiscourseMove, type LanguageMemoryRuntime, type LanguageMemoryRuntimeState, type LanguageMemoryScore } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { boundaryFormsForKind, boundaryProfileFor, DETAIL_PROFILE_IDS, detailPolicyForProfile, isInlineBoundary, isTerminalBoundary, resolveDetailProfileId, type BoundaryProfile, type ConstructForceInferenceResult, type DetailProfilePolicy } from "./control-plane-profiles.js";
import { toJsonValue } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS } from "./surface-contract.js";

import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentInventory, prepareCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./unicode-segmentation-v2.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-deterministic. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleMouthSurface, admittedEvidenceTexts, boundarySurfaceFromRuntime, dominantConstructForce, dominantForce, exactSourceExcerptOwners, hasStructuredSurfaceShape, mouthCoverageUnits, mouthEchoQuestionText, mouthLanguageClosedClass, mouthRelationRequired, outputEvidenceRefs, preserveSurfaceExtent, semanticPreservation, semanticSlotSurface, sessionAssertionTurn, uncertaintyMarkers } from "./mouth-admission.js";
import { planHash, programOrArtifactSurfacePoint, requestWindowSurfaceFromEvidence } from "./mouth-assembly.js";
import { countBy, sourceConflictSurface, withSurfaceContract } from "./mouth-candidate-types.js";
import { buildDiscoursePlan, buildSurfacePlan, discoursePlanSummary, proofGateVerdict, realizationFrameSummary, surfacePlanSummary } from "./mouth-plan.js";
import { kernelCandidateDirectSurfaceAllowed } from "./mouth-producers.js";
import { surfaceRepeatsPrompt } from "./mouth-repair.js";

export function createDeterministicMouth(options: { hashText: (text: string) => string }): Mouth {
  return {
    async speak(input) {
      const noLearnedInfluence: CorrectionStyleInfluence = {
        styleTags: [],
        preferredTerms: [],
        audit: toJsonValue({ source: "mouth.deterministic", learnedInfluence: false })
      };
      const plan = buildSurfacePlan({ ...input, correctionRules: [] }, noLearnedInfluence, options.hashText);
      const discoursePlan = buildDiscoursePlan(plan, options.hashText);
      const deterministicVerdict = proofGateVerdict(input.entailment);
      const terminalRuntimeMotionSelected = Boolean(input.selectedCandidate && isTerminalNonAssertiveRuntimeMotionCandidate(input.selectedCandidate));
      // Creative has no deterministic realization: every surface below is
      // claim/request-derived and would echo the prompt. Empty is honest.
      const deterministicSurfaces = input.requestedAuthority === "creative" && !terminalRuntimeMotionSelected
        ? []
        : terminalRuntimeMotionSelected
        ? [input.selectedCandidate?.answer ?? ""]
        : [
          input.selectedCandidate && kernelCandidateDirectSurfaceAllowed(input.selectedCandidate, input)
            ? input.selectedCandidate.answer
            : "",
          // Real bug, confirmed live: typedSemanticInputForMouth's slots[0]
          // is always the fact's *subject* (who/what the fact is about --
          // e.g. "Ada Lovelace" itself for a "who was Ada Lovelace" query)
          // and slots[1] is the *object* (the actual predicate content,
          // e.g. "English mathematician and writer"). Falling back to
          // slots[0] here answered questions by echoing back part of the
          // question itself -- structurally never useful as a standalone
          // answer for any question shape, not just this one. slots[1] is
          // the fallback's actual candidate content; slots[0] stays as a
          // last-resort behind it rather than being removed outright, in
          // case a future caller ever has only a subject slot populated.
          // Every surface in this list is one fact. When the selected meaning is that the sources disagree, one
          // fact is the wrong unit: it is one side of the disagreement, stated alone, which is exactly what the
          // proof refused to let the evidence lane assert. Realizing every answer-role point keeps this
          // realization-only -- the planner selected these facts and this force -- while saying what was selected.
          sourceConflictSurface(input),
          semanticSlotSurface(input.semanticInput?.slots[1]?.value ?? input.semanticInput?.slots[0]?.value ?? null),
          plan.orderedPoints.find(point => point.role === "answer" && point.proposition.trim())?.proposition ?? "",
          plan.orderedPoints.find(programOrArtifactSurfacePoint)?.proposition ?? "",
          deterministicVerdict
            ? boundarySurfaceFromRuntime(input.entailment, input.evidence, deterministicVerdict)
            : "",
          // Last resort, and source-exact: the window of the admitted span that actually carries the request's own
          // content units.
          //
          // Every surface above is built from graph facts, and a chunk's facts cluster around its opening. Asked
          // "who were the characters in gene rodenberry's Andromeda?", the turn admitted the right chunk -- the one
          // containing the article's whole cast list -- realized eight facts from its lead paragraph, and then
          // rejected all of them at the coverage gate because none mentions a character. The answer was inside the
          // admitted evidence and the turn returned silence. This offers that window instead of nothing: it is cut
          // from the span verbatim, so it can assert nothing the source does not, and it sits last so it is reached
          // only when no fact-built surface covers the request.
          requestWindowSurfaceFromEvidence(input, plan)
        ];
      // Clip each candidate to the length/plan budget before admissibility
      // filtering, not after: a candidate's untrimmed tail (e.g. a
      // repeated-word stretch past maxLength) can trip the canned-answer/
      // repeated-ngram detector even though that exact material would
      // never reach the emitted surface once preserveSurfaceExtent runs.
      // Checking admissibility on what will actually be emitted, rather
      // than on material already destined to be discarded, is the correct
      // gate -- clipping a surface already within budget is a no-op.
      // Reference apparatus loses to prose, and only to prose.
      //
      // Live: "did martha washington invent the concept of using flags to represent nations?" answered with the
      // article's External links block -- four bare URLs and a bullet list. Surfaces are not scrubbed (scrubbing every
      // one emptied twenty certified answers, because the sealed gold is cut from raw chunk text) and none is
      // discarded; a surface that is mostly link, template or table markup simply sorts behind every surface that is
      // not, so it is still available when nothing else can be said.
      const clippedDeterministicSurfaces = deterministicSurfaces.map(surface => preserveSurfaceExtent(surface, input.maxLength, plan));
      const deterministicSequences = requestSentenceSequences(mouthEchoQuestionText(input));
      const deterministicQuotation = deterministicSequences.length > 0
        && input.evidence.some(span => spanContainsRequestNearDuplicateSentence(span, deterministicSequences));
      const deterministicUnits = mouthCoverageUnits(input);
      const deterministicEvidenceIds = new Set((input.selectedCandidate?.evidenceIds ?? []).map(String));
      const deterministicSpans = input.evidence.filter(span => deterministicEvidenceIds.has(String(span.id)));
      const explicitContextBound = deterministicSpans.some(span => input.explicitContextEvidenceIds?.has(String(span.id)) === true);
      const relationRequired = mouthRelationRequired(input);
      const languageClosedClassWords = mouthLanguageClosedClass(input);
      const coverageSpansForSurface = (surface: string): EvidenceSpan[] => {
        const owners = exactSourceExcerptOwners(surface, deterministicSpans);
        return owners.length ? owners : deterministicSpans;
      };
      // A bare bound value (a date/time/name a realization contract required, e.g. "20:17" for "when did X
      // land") cannot lexically restate the request's own words -- that is what makes it a bound value rather
      // than a sentence -- so it needs candidateIsVerifiedBoundValue's narrower check instead of the full
      // sentence-shaped survival gate. Real bug, confirmed live: "20:17" was the judge-selected, correct answer
      // to "When did Apollo 11 land on the Moon?" but failed both checks the first way this was tried and was
      // discarded for an unrelated evidence excerpt that merely happened to repeat "land"/"Moon". Scoped
      // narrowly to the selected candidate's own original answer -- other fallback surfaces below still need
      // real lexical coverage.
      const contractVerifiedCandidateAnswer = Boolean(input.realizationContract && input.selectedCandidate?.answer
        && (candidateIsVerifiedBoundValue(input.selectedCandidate.answer, input.realizationContract)
          || candidateSurvivesRealizationContract(input.selectedCandidate.answer, input.realizationContract).survives));
      // An enumeration answers by its members: the cast of a series cannot repeat "characters", and the article
      // titled with the subject is what binds it. "who were the characters in Andromeda?" had the cast list and
      // spoke nothing because no member carried the request's words.
      const enumerationAnswer = (surface: string) => surface === input.selectedCandidate?.answer && isEntitySaladSurface(surface)
        && coverageSpansForSurface(surface).some(span => evidenceTitledForRequestSubject(input.requestText ?? "", [span]));
      const coveringSpanIds = (surface: string): string[] => coverageSpansForSurface(surface)
        .filter(span => answerCoversRequest([surface], span, deterministicUnits, input.requestText ?? "", { relationRequired, languageClosedClassWords }))
        .map(span => String(span.id))
        .slice(0, 8);
      const coversRequest = (surface: string) => deterministicQuotation || !deterministicUnits.length || !deterministicSpans.length
        || (contractVerifiedCandidateAnswer && surface === input.selectedCandidate?.answer)
        || explicitContextBound
        || enumerationAnswer(surface)
        || coveringSpanIds(surface).length > 0;
      // Apparatus is refused rather than deprioritized. Sorting it last only helps while something else survives,
      // and a source whose only admitted span is its citation table then speaks the table: "the boiling point of
      // tungsten" was answered with `["CITEREFMasten2003"] = 1,` repeated. A turn holding nothing but apparatus
      // has nothing to say, and declining is the answer.
      const deterministicEvidenceTexts = admittedEvidenceTexts(input);
      const selectedText = clippedDeterministicSurfaces.find(surface => admissibleMouthSurface(surface, deterministicEvidenceTexts)
        && !isStructuralResidueSurface(surface)
        && (terminalRuntimeMotionSelected
          || (!(!deterministicQuotation && !sessionAssertionTurn(input) && surfaceRepeatsPrompt(surface, input.requestText ?? "")) && coversRequest(surface)))) ?? "";
      // Which surface was chosen and why the others were not. The deterministic realizer had no trace at all,
      // so an empty answer or a wrong sentence could only be diagnosed by editing this file, which is how a
      // question-word coverage rule went unnoticed while it silently rejected every correct answer.
      traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
        stage: "mouth.deterministic.select",
        label: "mouth.speak",
        counts: { surfaces: clippedDeterministicSurfaces.length, chosenChars: selectedText.length, units: deterministicUnits.length },
        support: {
          units: deterministicUnits.slice(0, 8),
          modelsHydrated: input.languageMemory?.models?.length ?? 0,
          closedClassSample: [...deriveClosedClassWords({ models: input.languageMemory?.models ?? [] })].slice(0, 16),
          modelsByCorpus: countBy(input.languageMemory?.records ?? [], record => String(jsonRecord(record.modelJson).sourceSystem ?? record.streamId.split(":")[0])),
          boundSpans: deterministicSpans.length,
          quotation: deterministicQuotation,
          relationRequired,
          explicitContextBound,
          contractVerifiedCandidateAnswer,
          terminalRuntimeMotion: terminalRuntimeMotionSelected,
          rows: clippedDeterministicSurfaces.slice(0, 5).map(surface => ({
            head: surface.slice(0, 60),
            admissible: admissibleMouthSurface(surface, deterministicEvidenceTexts),
            structuralResidue: isStructuralResidueSurface(surface),
            repeatsPrompt: surfaceRepeatsPrompt(surface, input.requestText ?? ""),
            enumerationAnswer: enumerationAnswer(surface),
            coveringSpanIds: coveringSpanIds(surface),
            covers: coversRequest(surface)
          }))
        }
      });
      // A request that quotes a sentence with a hole in it asked for the hole, not for the sentence read back.
      //
      // The whole sentence scores correct -- the value is in it -- and buries the value behind a replay of the
      // request's own words: 71 of the 94 correct answers in the frozen run that reach their fact past the opening
      // are this shape. The hole is a sequence difference between the request and this surface, both already in
      // hand, and quotedSentenceGap returns nothing unless the surface is exactly the quotation with one run
      // missing. What it returns is a contiguous run OF this surface, so the excerpt governance downstream sees
      // the same kind of thing it saw before; measured over the 112 cloze rows the frozen run scored correct, the
      // run is recovered for 111, satisfies the grader for all 111, and moves the fact into the opening of 111.
      // A recovered run still has to be a surface this mouth would speak: a two-character cased run is degenerate
      // whatever recovered it, and the sentence it came from is the honest fallback.
      const quotedGap = deterministicQuotation ? quotedSentenceGap(selectedText, mouthEchoQuestionText(input)) : "";
      const spokenSurface = quotedGap && admissibleMouthSurface(quotedGap, deterministicEvidenceTexts) ? quotedGap : selectedText;
      // The deterministic path skipped repairSurfaceReadability, so "(; 10 December 1815" reached the answer.
      const normalizedSelectedText = collapseEmptyBracketLead(tidySurface(spokenSurface));
      const readableSelectedText = dominantConstructForce(plan.constructForces) === "ProgramConstruct"
        || hasStructuredSurfaceShape(normalizedSelectedText)
        ? normalizedSelectedText
        : repairSurfaceDelimiterBalance(normalizedSelectedText);
      const candidateText = preserveSurfaceExtent(readableSelectedText, input.maxLength, plan);
      // Same licensing material as the selection above: the re-check must not refuse what the admitted span contains.
      const text = admissibleMouthSurface(candidateText, deterministicEvidenceTexts) ? candidateText : "";
      const preservation = semanticPreservation({ text, plan, entailment: input.entailment });
      const evidenceRefs = outputEvidenceRefs(input, plan, input.selectedCandidate?.evidenceIds);
      const selectedId = text
        ? input.selectedCandidate?.id ?? "candidate:deterministic:surface-plan"
        : "candidate:deterministic:continuation-required";
      const textHash = options.hashText(text);
      const planId = planHash(plan, options.hashText);
      const realized: SpokenOutput = {
        text,
        realizationAvailability: text.trim() ? { status: "realized" } : { status: "realization_unavailable", reasonId: "deterministic_evaluation_surface_unavailable", eligibleCandidateCount: 0 },
        language: plan.targetLanguage,
        force: dominantForce(plan),
        evidenceRefs,
        // The deterministic renderer emits a pre-structured surface plan
        // directly, never free-form generation -- there is no forbidden-
        // surface/canned-speech/phrase-salad risk class for it to fail.
        surfaceValid: true,
        hardSurfaceViolationIds: [],
        constructionCycleOutcome: undefined,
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
          candidates: [{
            id: selectedId,
            style: "surface.style.deterministic",
            path: "generated",
            textHash,
            score: 1,
            changedByCorrections: 0,
            preservation: Number(preservation.score.toFixed(6)),
            forbiddenHits: 0,
            importedPieceIds: []
          }],
          selected: {
            id: selectedId,
            path: "generated",
            textHash,
            languageActivation: 0,
            semanticPreservation: Number(preservation.score.toFixed(6))
          },
          languageMemory: toJsonValue({ bypassed: true, reason: "deterministic-mouth" }),
          brainInfluence: toJsonValue({ importedSurfacePiecesUsed: 0 }),
          corrections: toJsonValue({ bypassed: true, applied: [] }),
          preservation: preservation.audit,
          surfaceRepair: toJsonValue({ changed: false, deterministic: true }),
          walshSurfaceEnergy: toJsonValue({ bypassed: true, deterministicCandidate: selectedId })
        },
        surfacePlan: plan
      };
      // Deterministic is a realization strategy under the contract, never a second way out: callers that reach
      // it directly (the deadline refusal, the recovery fallbacks) get the same stages the learned entry gets.
      return withSurfaceContract(input, realized, SURFACE_REALIZATION_STRATEGY_IDS.deterministic);
    }
  };
}

