// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Candidate generation (item 75 split, extracted from createMouth in
 * mouth.ts without behavior change): surface/discourse plan construction,
 * every producer lane's candidate, the raw pool assembly, admissibility
 * filtering and producer-authority attachment. createMouth keeps
 * scoring, selection and final-surface work.
 */
import { calibrated } from "./calibrations/prod-calibrations.js";
import { candidateCommitmentsLicensed } from "./candidate-commitment-inventory.js";
import { sourceComputationResultVerified } from "./source-computation-acquisition.js";
import { traceEvent } from "./debug/trace.js";
import { isEntitySaladSurface } from "./evidence-gist.js";
import { requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";
import {
  admissibleMouthSurface,
  applySurfacePlanCorrections,
  importedSurfacePieces,
  isCreativeRequested,
  mouthEchoQuestionText,
  preserveSurfaceExtent,
  sessionAssertionTurn,
  speakCommitmentInventory
} from "./mouth-admission.js";
import {
  constructAnchoredCandidate,
  governedActionPreviewCandidate,
  gracefulDegradationCandidate,
  inventionConstructState,
  selectedSourceSynthesisCandidate,
  sourceExcerptContentCandidate,
  supportBoundaryCandidate
} from "./mouth-assembly.js";
import type { ImportedSurfacePiece, MouthGenerationWorkBudget, SurfaceCandidate } from "./mouth-candidate-types.js";
import type { SpeakInput } from "./mouth-contracts.js";
import { directCreativeSectionCandidate, selectedNonEventCreativeMouthHandoff, selectedStructuralCreativeCandidate } from "./mouth-creative.js";
import { buildDiscoursePlan, buildSurfacePlan } from "./mouth-plan.js";
import {
  generatedCandidatesFromFrames,
  kernelCandidateCanPreempt,
  kernelCandidateCarriesExactBoundSourceSurface,
  kernelCandidateCarriesVerifiedSourceExcerptSurface,
  learnedCodeSurfaceCandidate,
  semanticAntiUnifiedConstructionCandidate,
  semanticLearnedConstructionCandidate,
  semanticReversibleConstructionCandidate,
  semanticSourceAnswerCandidate,
  surfaceCandidateFromKernelCandidate
} from "./mouth-producers.js";
import { learnedPriorSurfaceCandidates, mouthProducerAuthority, surfaceRepeatsPrompt, verifiedComputationCandidate } from "./mouth-repair.js";
import { jsonRecord, semanticAnswerConstructState } from "./mouth-source-facts.js";
import { normalizeEvidenceSentence } from "./mouth-surface-text.js";
import type { DiscoursePlan, SurfacePlan } from "./mouth-types.js";
import { toJsonValue } from "./primitives.js";
import { isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import type { CorrectionStyleInfluence } from "./correction-memory.js";
import type { LanguageMemoryRuntime } from "./language-memory-runtime.js";
import type { Hasher, JsonValue } from "./types.js";

export interface MouthCandidateGenerationDeps {
  input: SpeakInput;
  correctionInfluence: CorrectionStyleInfluence;
  languageMemory: LanguageMemoryRuntime;
  hashText: (text: string) => string;
  constructionHasher: Hasher;
  generationWorkBudget: MouthGenerationWorkBudget;
  markPhase: (id: string) => void;
}

export interface MouthCandidateGeneration {
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  creativeRequested: boolean;
  basePriorPieces: ImportedSurfacePiece[];
  priorPieces: ImportedSurfacePiece[];
  kernelSelectedCandidate: SurfaceCandidate | undefined;
  structuralCreativeCandidate: SurfaceCandidate | undefined;
  structuralCreativeFailClosed: boolean;
  structuralCreativeDecision: Record<string, JsonValue>;
  learnedConstructionCandidate: SurfaceCandidate | undefined;
  reversibleConstructionCandidate: SurfaceCandidate | undefined;
  antiUnifiedConstructionCandidate: SurfaceCandidate | undefined;
  nearDuplicatePreservation: boolean;
  sourcePreservationRequested: boolean;
  rawCandidates: SurfaceCandidate[];
}

export function generateMouthCandidates(deps: MouthCandidateGenerationDeps): MouthCandidateGeneration {
  const { input, correctionInfluence, languageMemory, hashText, constructionHasher, generationWorkBudget, markPhase } = deps;
const nonEventCreativeMouthHandoff = selectedNonEventCreativeMouthHandoff(input);
const basePriorPieces = importedSurfacePieces(input, undefined, undefined);
markPhase("base_prior_pieces");
const rawPlan = buildSurfacePlan(input, correctionInfluence, hashText, basePriorPieces);
markPhase("surface_plan");
const plan = applySurfacePlanCorrections(rawPlan, input.correctionRules ?? [], correctionInfluence, hashText, input.dialogueRejectedAssumptions);
markPhase("surface_plan_corrections");
const discoursePlan = buildDiscoursePlan(plan, hashText);
markPhase("discourse_plan");
const creativeRequested = isCreativeRequested(input, plan);
// Long-form creative generation already uses this direct, learned
// section realizer. Ordinary creative turns used to leave the same
// candidate permanently undefined, then rely only on frame assembly.
// Keep both paths: this is a candidate, not an authority override.
const directCreativeCandidate = creativeRequested
  ? directCreativeSectionCandidate(input, discoursePlan, languageMemory, generationWorkBudget)
  : undefined;
const structuralCreativeDecision: Record<string, JsonValue> = {};
const structuralCreativeCandidate = selectedStructuralCreativeCandidate(input, discoursePlan, constructionHasher, structuralCreativeDecision);
markPhase("structural_creative_realization");
const structuralCreativeBound = Boolean(structuralCreativeCandidate);
const structuralCreativeFailClosed = inventionConstructState(input.construct)?.realizationPath === "mouth_realization_deferred" && !structuralCreativeCandidate;
markPhase("structural_admission");
const priorPieces = structuralCreativeBound
  ? basePriorPieces
  : importedSurfacePieces(input, plan, languageMemory, basePriorPieces);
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
    ? { ...proposedSourceExcerptCandidate, id: `candidate:source-excerpt:${hashText(proposedSourceExcerptCandidate.id)}` }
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
    : generatedCandidatesFromFrames(plan, discoursePlan, input, languageMemory, priorPieces, generationWorkBudget, constructionHasher);
const learnedPriorCandidates = learnedPriorSurfaceCandidates(input, discoursePlan, priorPieces);
// If frame realization reproduces an admitted imported surface exactly,
// keep the candidate that names that surface's owner.  Treating the same
// bytes as a generic rhetorical product loses the only provenance that
// distinguishes observed language from independently generated prose.
const generatedCandidatesWithOwnedDuplicatesRemoved = generatedCandidates.filter(candidate =>
  !learnedPriorCandidates.some(prior =>
    normalizeEvidenceSentence(prior.text) === normalizeEvidenceSentence(candidate.text)));
markPhase("candidate_setup");
const supportBoundary = creativeRequested ? undefined : supportBoundaryCandidate(input, plan, discoursePlan, languageMemory, constructionHasher);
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
        textHash: hashText(candidate.text),
        textHead: candidate.text.slice(0, 120)
      }
    });
  }
  return rejectionReason === undefined;
})
  .map(candidate => {
    const producerAuthority = mouthProducerAuthority(candidate, input, plan, creativeRequested, hashText);
    const authorityEvidenceIds = producerAuthority?.schema === "scce.mouth.factual_producer_authority.v1"
      && (producerAuthority.kind === "evidence_bound_proposition" || producerAuthority.kind === "source_excerpt")
      ? producerAuthority.evidenceIds
      : candidate.evidenceIds;
    return { ...candidate, evidenceIds: authorityEvidenceIds, producerAuthority };
  });
  return {
    plan, discoursePlan, creativeRequested, basePriorPieces, priorPieces,
    kernelSelectedCandidate, structuralCreativeCandidate, structuralCreativeFailClosed, structuralCreativeDecision,
    learnedConstructionCandidate, reversibleConstructionCandidate, antiUnifiedConstructionCandidate,
    nearDuplicatePreservation, sourcePreservationRequested, rawCandidates
  };
}
