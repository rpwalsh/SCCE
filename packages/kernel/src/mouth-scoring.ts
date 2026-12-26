// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Candidate scoring (item 75 split, extracted from createMouth in mouth.ts
 * without behavior change): correction application, extent bounding,
 * preservation, language-memory scoring, per-producer forbidden-hit
 * collection and repair-outcome ranking for one candidate pool.
 */
import { clamp01 } from "./primitives.js";
import { collapseRepeatedTokenSpans } from "./mouth-surface-text.js";
import {
  appliesFactualSurfaceControl,
  forbiddenSurfaceHits,
  languagePriorLeakageHits,
  mouthEchoQuestionText,
  ownerConversationInput,
  preserveRequiredSurfaceValues,
  preserveSurfaceExtent,
  programBehaviorPreservation,
  questionEchoHits,
  semanticAnswerDriftHits,
  semanticPreservation,
  unanchoredImportedPriorHits,
  unlicensedCommitmentHits
} from "./mouth-admission.js";
import { GRACEFUL_DENIAL_STYLE, isWorkspaceKernelSpeakInput, narrativeConditioningCandidateCoverage, uniqueStrings } from "./mouth-assembly.js";
import { DEFAULT_FACTUAL_SURFACE_EXTENT, type ImportedSurfacePiece, type SurfaceCandidate } from "./mouth-candidate-types.js";
import { structuralCreativeLanguageScore, structuralCreativeSelectionBindingFromSurface } from "./mouth-creative.js";
import { exactSurfaceConstraintHits } from "./mouth-producers.js";
import {
  creativeSemanticDriftHits,
  generationStoppedAtExtent,
  mouthProducerAuthorityHits,
  repairSurfaceReadability,
  requestCoverageHits
} from "./mouth-repair.js";
import { languageGenerationSentenceEndingsAdequate, type LanguageMemoryRuntime, type LanguageMemoryScore } from "./language-memory-runtime.js";
import type { CorrectionMemory } from "./correction-memory.js";
import type { SpeakInput } from "./mouth-contracts.js";
import type { DiscoursePlan, SurfacePlan } from "./mouth-types.js";
import type { JsonValue } from "./types.js";

export type ScoredSurfaceCandidate = SurfaceCandidate & {
  correction: ReturnType<CorrectionMemory["applyText"]>;
  preservation: { score: number; missingTerms: string[]; audit: JsonValue };
  score: LanguageMemoryScore;
  forbiddenHits: string[];
  repairOutcome?: { changed: boolean; applied: boolean };
  narrativeCoverage?: number;
};

export interface MouthCandidateScoringDeps {
  input: SpeakInput;
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  priorPieces: readonly ImportedSurfacePiece[];
  creativeRequested: boolean;
  nearDuplicatePreservation: boolean;
  languageMemory: LanguageMemoryRuntime;
  correctionMemory: CorrectionMemory;
  hashText: (text: string) => string;
}

export function scoreMouthCandidates(candidates: readonly SurfaceCandidate[], deps: MouthCandidateScoringDeps): ScoredSurfaceCandidate[] {
  const { input, plan, discoursePlan, priorPieces, creativeRequested, nearDuplicatePreservation, languageMemory, correctionMemory, hashText } = deps;
  return candidates.map(candidate => {
  const appliedCorrection = correctionMemory.applyText({ text: candidate.text, rules: input.correctionRules ?? [] });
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
    : languageMemory.score({ state: input.languageMemory, text: bounded, contextText: input.entailment.claim.text });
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
  const commonProducerAuthorityHits = mouthProducerAuthorityHits(candidate, bounded, input, priorPieces, hashText);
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
}
