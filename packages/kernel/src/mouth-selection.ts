// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Selection and final surface (item 75 split, extracted from createMouth
 * in mouth.ts without behavior change): Walsh surface-energy ranking,
 * the single selector, and the final-surface pipeline (preservation
 * repair, readability repair, caveats, proof marker, recomposition,
 * emitted-surface energy gate). createMouth keeps the producer-contract
 * registration and the SpokenOutput assembly.
 */
import { calibrated } from "./calibrations/prod-calibrations.js";
import { traceEvent } from "./debug/trace.js";
import {
  admissibleMouthSurface,
  appliesFactualSurfaceControl,
  dominantForce,
  finalFormattedSurface,
  finalTransformationBaseline,
  mouthClosedClass,
  outputEvidenceRefs,
  preservationFloor,
  recomposedFromSource,
  repairPreservation,
  semanticPreservation,
  preserveSurfaceExtent,
  stripInternalSurfaceArtifacts,
  surfaceEnergyCandidate,
  walshSurfaceEnergyContext
} from "./mouth-admission.js";
import { isGracefulDegradationCandidate, mouthSourceSurfaces, singleCoreFact, uniquePriorBoundFacts, uniqueStrings } from "./mouth-assembly.js";
import { DEFAULT_FACTUAL_SURFACE_EXTENT, type ImportedSurfacePiece, type SurfaceCandidate, type SurfaceRepairResult } from "./mouth-candidate-types.js";
import type { SpeakInput } from "./mouth-contracts.js";
import { applyProofSurfaceMarker, discoursePlanSummary, proofGateVerdict, proofSurfaceMarker, selectedImportedIds, sentenceSummary } from "./mouth-plan.js";
import { structuralCreativeSelectionBindingFromSurface } from "./mouth-creative.js";
import { languageGenerationSentenceEndingsAdequate } from "./language-memory-runtime.js";
import { kernelCandidateCarriesExactBoundSourceSurface } from "./mouth-producers.js";
import {
  admitRequestedContentPlan,
  ensureRuntimeCaveats,
  mouthProducerAuthorityAllows,
  mouthProducerAuthorityHits,
  protectedImportSummarySurface,
  repairSemanticAnswerFinalSurface,
  repairSurfaceReadability
} from "./mouth-repair.js";
import type { ScoredSurfaceCandidate } from "./mouth-scoring.js";
import { semanticAnswerConstructState } from "./mouth-source-facts.js";
import { collapseEmptyBracketLead, tidySurface } from "./mouth-surface-text.js";
import type { DiscoursePlan, SurfacePlan } from "./mouth-types.js";
import { toJsonValue } from "./primitives.js";
import { compileRealizationContract } from "./semantic-answer-construct.js";
import { rankBySurfaceEnergy, scoreSurfaceEnergy, type RankedSurfaceCandidate, type SurfaceEnergyResult } from "./walsh-surface-energy.js";
import type { CorrectionStyleInfluence } from "./correction-memory.js";
import type { LanguageMemoryRuntime } from "./language-memory-runtime.js";
import type { EvidenceId, JsonValue } from "./types.js";

export interface MouthSelectionDeps {
  input: SpeakInput;
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  correctionInfluence: CorrectionStyleInfluence;
  basePriorPieces: readonly ImportedSurfacePiece[];
  priorPieces: readonly ImportedSurfacePiece[];
  scoredCandidates: ScoredSurfaceCandidate[];
  creativeRequested: boolean;
  structuralCreativeFailClosed: boolean;
  kernelSelectedCandidate: SurfaceCandidate | undefined;
  learnedConstructionCandidate: SurfaceCandidate | undefined;
  reversibleConstructionCandidate: SurfaceCandidate | undefined;
  antiUnifiedConstructionCandidate: SurfaceCandidate | undefined;
  sourcePreservationRequested: boolean;
  rawCandidateCount: number;
  languageMemory: LanguageMemoryRuntime;
  hashText: (text: string) => string;
  markPhase: (id: string) => void;
}

export interface MouthSelectionOutcome {
  selected: ScoredSurfaceCandidate | undefined;
  selectedEnergy: SurfaceEnergyResult | undefined;
  energyRows: RankedSurfaceCandidate[];
  byCandidateId: Map<string, ScoredSurfaceCandidate>;
  correctedCandidates: ScoredSurfaceCandidate[];
  contentPlanAdmission: ReturnType<typeof admitRequestedContentPlan>;
  semanticAnswerState: ReturnType<typeof semanticAnswerConstructState>;
  realization: {
    text: string;
    evidenceIds: string[];
    score: ReturnType<LanguageMemoryRuntime["score"]>;
    audit: JsonValue;
  };
  outputSurfaceText: string;
  selectedSurfaceEnergy: SurfaceEnergyResult;
  finalPreservation: { score: number; missingTerms: string[]; audit: JsonValue };
  readabilityRepair: SurfaceRepairResult;
  finalSurfacePreservation: { score: number; missingTerms: string[]; audit: JsonValue };
  outputSurfacePreservation: { score: number; missingTerms: string[]; audit: JsonValue };
  evidenceRefs: EvidenceId[];
  proofSurface: ReturnType<typeof proofSurfaceMarker>;
  protectedSelectedSurface: boolean;
}

export function selectAndFinalizeMouthSurface(deps: MouthSelectionDeps): MouthSelectionOutcome {
  const { input, plan, discoursePlan, correctionInfluence, basePriorPieces, priorPieces, scoredCandidates,
    creativeRequested, structuralCreativeFailClosed, kernelSelectedCandidate, learnedConstructionCandidate,
    reversibleConstructionCandidate, antiUnifiedConstructionCandidate, sourcePreservationRequested, rawCandidateCount,
    languageMemory, hashText, markPhase } = deps;
const energyContext = walshSurfaceEnergyContext(input, plan, discoursePlan, correctionInfluence, basePriorPieces);
const energyRows = rankBySurfaceEnergy(scoredCandidates.map(candidate => surfaceEnergyCandidate(candidate, plan)), energyContext);
markPhase("candidate_energy");
const byCandidateId = new Map(scoredCandidates.map(candidate => [candidate.id, candidate]));
const correctedCandidates = energyRows.map(row => byCandidateId.get(row.candidate.id)).filter((candidate): candidate is typeof scoredCandidates[number] => Boolean(candidate));
const semanticAnswerState = creativeRequested ? undefined : semanticAnswerConstructState(input.construct);
const contentPlanAdmission = admitRequestedContentPlan(input, scoredCandidates, creativeRequested, hashText);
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
  && mouthProducerAuthorityAllows(candidate, input, creativeRequested, hashText)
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
    rawCandidateCount,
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
markPhase("candidate_selection");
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
  score: selected?.score ?? languageMemory.score({ state: input.languageMemory, text: "", contextText: input.entailment.claim.text }),
  audit: toJsonValue({
    source: structuralCreativeFailClosed
      ? "surface.boundary.structural_realization_unavailable"
      : "mouth.generated-selection",
    discoursePlan: selected?.discoursePlan ? discoursePlanSummary(selected.discoursePlan) : null,
    boundaryDecisions: selected?.boundaryDecisions ?? [],
    generatedSentences: selected?.sentenceCandidates?.map(sentence => sentenceSummary(sentence, hashText)) ?? [],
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
  ? mouthProducerAuthorityHits(selected, outputSurfaceText, input, priorPieces, hashText)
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
  return {
    selected, selectedEnergy, energyRows, byCandidateId, correctedCandidates, contentPlanAdmission,
    semanticAnswerState, realization, outputSurfaceText, selectedSurfaceEnergy: emittedSurfaceEnergy,
    finalPreservation, readabilityRepair, finalSurfacePreservation, outputSurfacePreservation,
    evidenceRefs, proofSurface, protectedSelectedSurface
  };
}
