// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type SemanticAnswerConstructState, type SemanticAnswerFact, arrayRecords, completeLearnedFactCoverage, currentSourceBoundFactEvidenceOwners, exactFactSurface, insufficientSupportConstructState, jsonRecord, learnedFactRouteAdmissibility, learnedFactRouteAdmissible, semanticAnswerConstructState, semanticAnswerFactKey, semanticFactImportanceRank, semanticFactKey, stringArrayFromJson } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { containsSurface, repairSurfaceDelimiterBalance, splitSurfaceSentences, tidySurface } from "./mouth-surface-text.js";


import { codeModelsFromRecords, generateLearnedCodeSurface } from "./code-construction.js";
import { realizeSourceCodeFunctions } from "./source-code-function-construction.js";
import { codeIntentFromDocumentation } from "./code-intent.js";
import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";
import type { CandidateSurface } from "./candidate.js";
import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";



import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { type LanguageMemoryRuntime, type LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { resolveDetailProfileId } from "./control-plane-profiles.js";
import { canonicalStringify, clamp01, featureSet, mean, toJsonValue, weightedJaccard } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";
import { sourceRelationConstructionBindingId } from "./graph-surface-alignment.js";

import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { structurallyCompleteSurface } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { candidateCommitmentInventory, prepareCommitmentInventory, candidateCommitmentsLicensed, candidateMayAssertAsKnown, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { literalResidueIsCorpusInvariant } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { type SourceOwnedSurface } from "./source-owned-surface.js";
import { realizeReversibleConstruction } from "./reversible-construction.js";

import { dominantScriptId, joinLexicalSurfaces } from "./segmentation-model.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-producers. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleLearnedSurface, admissibleMouthSurface, admittedSemanticSlotSurface, containsInternalSurfaceArtifact, containsStructuredCandidateTelemetry, containsSurfaceRealizerTelemetry, dominantConstructForce, exactSourceExcerptOwners, hasStructuredSurfaceShape, isCreativeRequested, looksLikeInternalDiagnosticCode, mouthEchoQuestionText, mouthSubjectText, preserveSurfaceExtent, partiallyCoveringLearnedSurface, questionEchoHits, semanticPreservation, sourceClaimForRealizedFact, sourceQuoteCoversRequest, stripInternalSurfaceArtifacts } from "./mouth-admission.js";
import { admissibleOwnedCandidateText, aggregateLanguageGeneration, assembleDiscourseSentences, ensureSurfaceSentence, framesForDiscourseUnit, generatedConstructSurface, generationImportedPriorIds, importSummaryCaveatSurface, inventionConstructState, isWorkspaceKernelSpeakInput, mouthSourceSurfaces, preserveImportSummaryCoverage, renderOwnedCandidateAlternatives, requiredTermsForDiscourseUnit, rhetoricalLatticeCandidateFromFrames, shouldAttemptGenerated, singleCoreFact, stringFrom, uniqueEvidenceIds, uniquePriorBoundFacts, uniqueStrings } from "./mouth-assembly.js";
import { ImportedSurfacePiece, LOCAL_ANSWER_RELATION_IDS, MouthGenerationWorkBudget, SentenceCandidate, SurfaceCandidate, claimMouthGenerationWork, counterexampleContentPlans, sourceContentPlans } from "./mouth-candidate-types.js";
import { constructionFormLiterals, conversationMemoryCandidate, conversationalActBindingCandidate, learnedTemporalCounterexampleCandidate, semanticTemporalCounterexampleSurface } from "./mouth-conversation.js";
import { creativeCandidatesFromFrames, dialogueContinuityContextSymbols, inventionSurfaceBinding, traceCreativeCandidateReachability, uniqueSurfaceCandidates } from "./mouth-creative.js";
import { ensureRuntimeCaveats } from "./mouth-repair.js";

export function surfaceCandidateFromKernelCandidate(candidate: CandidateSurface, discoursePlan: DiscoursePlan, input: SpeakInput): SurfaceCandidate | undefined {
  if (!kernelCandidateDirectSurfaceAllowed(candidate, input)) return undefined;
  if (!kernelCandidateSurfaceAdmissible(candidate, input)) return undefined;
  const invention = inventionConstructState(input.construct);
  const candidateInventionClaims = arrayRecords(jsonRecord(candidate.audit).claimBases)
    .filter(claim => claim.basis === "invented" && invention?.claimBasis.some(row => row.id === stringFrom(claim.claimId) && row.kind === "invention"))
    .map(claim => stringFrom(claim.claimId)).filter(Boolean);
  const selectedText = collapseRepeatedOwnedClaimRun(candidate.answer, candidate, input);
  const roleFact = currentSourceBoundRoleValueFact({ text: selectedText, contract: input.realizationContract,
    facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: input.evidence });
  const roleClaim = roleFact ? sourceClaimForRealizedFact(roleFact, selectedText, roleFact.evidenceIds ?? [], [], toJsonValue({
    schema: "scce.mouth.typed_bound_value.v1", subject: roleFact.subject, relationId: roleFact.relationId,
    relationRoleId: roleFact.relationRoleId, requestedSlotId: roleFact.requestedSlotId, sourceVersionId: roleFact.sourceVersionId,
    evidenceIds: roleFact.evidenceIds
  })) : undefined;
  const typedInventionBinding = invention && (candidate.constructIds ?? []).map(String).includes(String(invention.nodeId))
    && candidateInventionClaims.length
    ? inventionSurfaceBinding(invention)
    : undefined;
  return {
    id: candidate.id,
    style: `surface.path.kernel_selected.${candidate.kind}`,
    path: "generated",
    claimBasis: candidate.claimBases?.includes("invented") ? "invented" : undefined,
    text: selectedText,
    evidenceIds: roleFact?.evidenceIds as EvidenceId[] | undefined ?? candidate.evidenceIds,
    fit: clamp01(
      0.24 * candidate.scores.support +
      0.2 * candidate.scores.faithfulness +
      0.18 * candidate.scores.alphaPressure +
      0.18 * candidate.scores.evidenceCoverage +
      0.12 * candidate.scores.realizability -
      0.24 * candidate.scores.contradiction
    ),
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: [],
    // Preserve the typed decision provenance through realization. The judge
    // may have changed this candidate's rank from persisted discourse
    // feedback; dropping its audit here would make the spoken result appear
    // causally unrelated even though the selected surface came from it.
    audit: toJsonValue({
      source: "mouth.kernel-selected",
      selectedCandidateId: candidate.id,
      selectionAdjustment: candidate.selectionAdjustment ?? null,
      candidateAudit: candidate.audit
    }),
    ...(typedInventionBinding ? { inventionBinding: typedInventionBinding } : {}),
    ...(roleClaim ? { plannedClaims: [roleClaim] } : {}),
    exactSurface: kernelCandidateCarriesExactBoundSourceSurface(candidate, input)
      || kernelCandidateCarriesVerifiedSourceExcerptSurface(candidate, input)
  };
}

/** Collapse a repeated owned proposition only when the material between its two exact copies is itself a contiguous
 *  excerpt of that proposition. This removes overlap residue without dropping any separately asserted content. */
export function collapseRepeatedOwnedClaimRun(surface: string, candidate: CandidateSurface, input: SpeakInput): string {
  if (candidate.kind !== "proof-answer" && candidate.kind !== "ccr-extractive") return surface;
  const evidenceIds = new Set(candidate.evidenceIds.map(String));
  if (!evidenceIds.size) return surface;
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  for (const claim of input.claimBases ?? []) {
    if (!claim.evidenceIds.length || claim.evidenceIds.some(id => !evidenceIds.has(String(id))
      || !evidenceById.has(String(id))
      || exactSourceExcerptOwners(claim.text, [evidenceById.get(String(id))!]).length === 0)) continue;
    const claimText = tidySurface(claim.text);
    if (!claimText) continue;
    const occurrences: number[] = [];
    for (let start = surface.indexOf(claimText); start >= 0; start = surface.indexOf(claimText, start + claimText.length)) occurrences.push(start);
    for (let index = 0; index + 1 < occurrences.length; index++) {
      const first = occurrences[index]!;
      const second = occurrences[index + 1]!;
      if (second < first + claimText.length) continue;
      const gap = surface.slice(first + claimText.length, second).replace(/^[\s;,:]+|[\s;,:]+$/gu, "");
      if (gap && !claimText.includes(gap)) continue;
      return tidySurface(`${surface.slice(0, first)}${surface.slice(first, first + claimText.length)}${surface.slice(second + claimText.length)}`);
    }
  }
  return surface;
}

export function dialogueDetailProfileFromStyle(profile: UserStyleProfile | undefined): DetailProfileId | undefined {
  if (!profile) return undefined;
  const compactness = profile.weights[INTERACTION_FEATURE_IDS.compactness];
  if (typeof compactness !== "number" || !Number.isFinite(compactness)) return undefined;
  return resolveDetailProfileId({ styleDensity: 1 - clamp01(compactness) });
}

export function kernelCandidateCanPreempt(input: SpeakInput, candidate: SurfaceCandidate): boolean {
  if (input.selectedCandidate?.id === candidate.id && kernelCandidateCarriesExactBoundSourceSurface(input.selectedCandidate, input)) return true;
  if (input.selectedCandidate?.id === candidate.id && kernelCandidateCarriesVerifiedSourceExcerptSurface(input.selectedCandidate, input)) return true;
  if (input.selectedCandidate?.id === candidate.id
    && candidate.evidenceIds.length > 0
    && input.selectedCandidate.boundaries.some(boundary => (
      boundary === "selected-evidence-bound"
      || boundary === "local-evidence-certification-boundary"
      || boundary === "source-bound"
    ))) return true;
  if (semanticAnswerConstructState(input.construct)) return false;
  if (generatedConstructSurface(input.construct)) return false;
  if (isWorkspaceKernelSpeakInput(input)) return false;
  if (candidate.evidenceIds.length > 0) return true;
  return candidate.fit >= 0.42;
}

export function semanticSourceAnswerCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
  const slot = input.semanticInput?.slots.find(item => item.roleId === "mouth.role.source.answer");
  if (!slot || typeof slot.value !== "string" || !slot.evidenceIds?.length) return undefined;
  const evidenceIds = slot.evidenceIds.filter(id => input.evidence.some(span => span.id === id && span.status === "promoted"));
  if (!evidenceIds.length) return undefined;
  const text = tidySurface(slot.value);
  if (!admissibleMouthSurface(text)) return undefined;
  return {
    id: `candidate:generated:source-answer:${slot.id}`,
    style: "surface.path.generated.source_answer",
    path: "generated",
    text,
    evidenceIds,
    fit: 0.86,
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: []
  };
}

export function semanticReversibleConstructionCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const state = semanticAnswerConstructState(input.construct);
  if (!state?.certificationBoundary.externalFactCertification
    || state.forceId !== "output.force.source_bound_answer"
    || state.boundaryId !== "output.force.source_bound"
    || !planTargetsLanguageProfile(plan, input.languageProfile, input.languageMemory)) return undefined;
  const facts = uniquePriorBoundFacts(state.selectedFacts);
  const fact = singleCoreFact(facts);
  if (!fact) return undefined;
  if (!completeLearnedFactCoverage(state, fact)
    || !learnedFactRouteAdmissible(fact)
    || !fact.sourceVersionId
    || !fact.evidenceIds?.length) return undefined;
  const certifiedEvidenceIds = new Set(
    state.certificationBoundary.evidenceSpanIds
  );
  const certifiedSourceVersionIds = new Set(
    state.certificationBoundary.sourceVersionIds
  );
  const factEvidenceIds = new Set(fact.evidenceIds);
  const proofEvidenceIds = input.evidence
    .filter(span => span.status === "promoted"
      && jsonRecord(span.trustVector).forceClass === "direct_evidence"
      && certifiedEvidenceIds.has(String(span.id))
      && factEvidenceIds.has(String(span.id))
      && fact.sourceVersionId === String(span.sourceVersionId)
      && certifiedSourceVersionIds.has(String(span.sourceVersionId)))
    .map(span => String(span.id))
    .sort(compareSurfaceText);
  if (!proofEvidenceIds.length) return undefined;
  const proofEvidenceSet = new Set(proofEvidenceIds);
  const rows = (input.languageMemory.importedReversibleConstructions ?? [])
    .filter(construction =>
      profileInHydratedScope(construction.profileId, input.languageProfile, input.languageMemory)
      && construction.provenance.evidenceIds.some(id =>
        proofEvidenceSet.has(id)))
    .flatMap(construction => {
      const participantNodeIds = new Set(construction.graph.ports
        .flatMap(port => port.participantNodeId ? [port.participantNodeId] : []));
      if (!participantNodeIds.has(fact.sourceNodeId)
        || !participantNodeIds.has(fact.targetNodeId)) return [];
      const realized = realizeReversibleConstruction({
        construction,
        graphTargetIds: construction.graph.ports.map(port =>
          port.graphTargetId),
        profileId: input.languageProfile.id
      });
      if (realized.status !== "realized"
        || !exactSurfaceSatisfiesPlan(realized.text, input, plan)
        || !learnedProfileAcceptsSurface(
          input.languageProfile,
          realized.text
        )) return [];
      const evidenceIds = construction.provenance.evidenceIds
        .filter(id => proofEvidenceSet.has(id));
      if (!evidenceIds.length) return [];
      const calibrated = construction.calibration.probability;
      const fit = clamp01(calibrated ?? Math.min(
        construction.support.cycleRecall,
        construction.support.heldoutCoverage
      ));
      return [{
        id: `candidate:generated:reversible-construction:${
          hasher.digestHex(construction.id).slice(0, 20)
        }`,
        style: "surface.path.generated.reversible_construction",
        path: "generated" as const,
        text: realized.text,
        evidenceIds: evidenceIds as EvidenceId[],
        fit,
        importedPieceIds: [],
        discoursePlan,
        boundaryDecisions: [],
        exactSurface: true,
        audit: toJsonValue({
          schema: "scce.mouth.reversible_construction_candidate.v1",
          constructionId: construction.id,
          planId: construction.planId,
          graphTargetIds: realized.graphTargetIds,
          promotionModelId: construction.promotionModelId,
          creationSnapshotId: construction.creationSnapshot.id,
          sourceExact: true
        })
      }];
    });
  return rows.sort((left, right) =>
    right.fit - left.fit
    || compareSurfaceText(left.id, right.id))[0];
}

export function semanticAntiUnifiedConstructionCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const state = semanticAnswerConstructState(input.construct);
  if (!state?.certificationBoundary.externalFactCertification
    || state.forceId !== "output.force.source_bound_answer"
    || state.boundaryId !== "output.force.source_bound"
    || !planTargetsLanguageProfile(plan, input.languageProfile, input.languageMemory)) return undefined;
  const facts = uniquePriorBoundFacts(state.selectedFacts);
  const fact = singleCoreFact(facts);
  if (!fact) return undefined;
  if (!completeLearnedFactCoverage(state, fact)
    || !learnedFactRouteAdmissible(fact)
    || !fact.sourceVersionId
    || !fact.evidenceIds?.length
    || input.semanticInput?.authority !== "factual") return undefined;
  const relations = (input.semanticInput.relations ?? []).filter(relation =>
    relation.relationId === fact.relationId);
  if (relations.length !== 1) return undefined;
  const relation = relations[0]!;
  const connectedSlots = input.semanticInput.slots.filter(slot =>
    slot.id === relation.sourceSlotId || slot.id === relation.targetSlotId);
  const certifiedEvidenceIds = new Set(
    state.certificationBoundary.evidenceSpanIds
  );
  const certifiedSourceVersionIds = new Set(
    state.certificationBoundary.sourceVersionIds
  );
  const factEvidenceIds = new Set(fact.evidenceIds);
  const proofEvidenceIds = input.evidence
    .filter(span => span.status === "promoted"
      && jsonRecord(span.trustVector).forceClass === "direct_evidence"
      && certifiedEvidenceIds.has(String(span.id))
      && factEvidenceIds.has(String(span.id))
      && fact.sourceVersionId === String(span.sourceVersionId)
      && certifiedSourceVersionIds.has(String(span.sourceVersionId)))
    .map(span => String(span.id))
    .sort(compareSurfaceText);
  if (!proofEvidenceIds.length) return undefined;

  const rows = (input.languageMemory.importedPairedAntiUnifiedConstructions ?? [])
    .filter(construction =>
      construction.profileIds.includes(input.languageProfile.id))
    .flatMap(construction => {
      const bindings: AntiUnifiedBinding[] = [];
      const unrealizedGraphVariableIds: string[] = [];
      const optionalDecisions: Array<{
        graphVariableId: string;
        modelId: string;
        estimateId: string;
        probability: number;
      }> = [];
      for (const variable of construction.graphVariables) {
        if (variable.relationId !== relation.relationId) return [];
        if (variable.kind === "relation") {
          if (!fact.predicate) return [];
          if (variable.realization === "omitted") {
            const decision = supportedOptionalOmission({
              input,
              discoursePlan,
              variable,
              construction
            });
            if (!decision) return [];
            bindings.push({
              graphVariableId: variable.id,
              graphTargetId: fact.relationId,
              relationId: variable.relationId,
              ...(variable.valueKind ? { valueKind: variable.valueKind } : {}),
              surface: "",
              evidenceIds: proofEvidenceIds
            });
            unrealizedGraphVariableIds.push(variable.id);
            optionalDecisions.push(decision);
            continue;
          }
          bindings.push({
            graphVariableId: variable.id,
            graphTargetId: fact.relationId,
            relationId: variable.relationId,
            ...(variable.valueKind ? { valueKind: variable.valueKind } : {}),
            surface: fact.predicate,
            evidenceIds: proofEvidenceIds
          });
          continue;
        }
        const matches = connectedSlots.filter(slot =>
          Boolean(variable.roleId) && slot.roleId === variable.roleId);
        if (matches.length !== 1) return [];
        const slot = matches[0]!;
        const participantNodeId = slot.id === relation.sourceSlotId
          ? fact.sourceNodeId
          : fact.targetNodeId;
        if (variable.realization === "omitted") {
          const decision = supportedOptionalOmission({
            input,
            discoursePlan,
            variable,
            construction
          });
          if (!decision) return [];
          bindings.push({
            graphVariableId: variable.id,
            graphTargetId: participantNodeId,
            relationId: variable.relationId,
            participantNodeId,
            ...(variable.valueKind ? { valueKind: variable.valueKind } : {}),
            surface: "",
            evidenceIds: proofEvidenceIds
          });
          unrealizedGraphVariableIds.push(variable.id);
          optionalDecisions.push(decision);
          continue;
        }
        const surface = admittedSemanticSlotSurface(
          input,
          slot.roleId,
          slot.value
        );
        if (!surface) return [];
        bindings.push({
          graphVariableId: variable.id,
          graphTargetId: participantNodeId,
          relationId: variable.relationId,
          participantNodeId,
          ...(variable.valueKind ? { valueKind: variable.valueKind } : {}),
          surface,
          evidenceIds: proofEvidenceIds
        });
      }
      const realized = realizeAntiUnifiedConstruction({
        construction,
        bindings,
        unrealizedGraphVariableIds
      });
      if (realized.status !== "realized"
        || !exactSurfaceSatisfiesPlan(realized.text, input, plan)
        || !learnedProfileAcceptsSurface(
          input.languageProfile,
          realized.text
        )) return [];
      // A generalized construction speaks only if reading its own surface back returns the fragment it was given:
      // the reversible lane is round-tripped at compile time, this one is generalized and can only be checked here.
      const interpreted = interpretAntiUnifiedConstruction({
        construction,
        surface: realized.text,
        bindingCandidates: bindings
      });
      if (interpreted.status !== "interpreted"
        || canonicalStringify([...interpreted.graphTargetIds].sort())
          !== canonicalStringify([...new Set(realized.graphTargetIds)].sort())) return [];
      return [{
        id: `candidate:generated:paired-anti-unified-construction:${
          hasher.digestHex(construction.id).slice(0, 20)
        }`,
        style: "surface.path.generated.paired_anti_unified_construction",
        path: "generated" as const,
        text: realized.text,
        evidenceIds: proofEvidenceIds as EvidenceId[],
        fit: clamp01(Math.min(
          construction.support.minimumHeldoutCoverage,
          construction.support.minimumCycleRecall
        )),
        importedPieceIds: [],
        discoursePlan,
        boundaryDecisions: [],
        exactSurface: true,
        audit: toJsonValue({
          schema: "scce.mouth.paired_anti_unified_candidate.v1",
          constructionId: construction.id,
          sourceConstructionIds: construction.sourceConstructionIds,
          graphTargetIds: realized.graphTargetIds,
          graphVariableIds: realized.bindings.map(binding =>
            binding.graphVariableId),
          proofEvidenceIds,
          optionalNullRealization: {
            omittedGraphVariableIds: unrealizedGraphVariableIds,
            decisions: optionalDecisions
          },
          typedSemanticBindingsOnly: true,
          positionalSurfaceGuessing: false
        })
      }];
    });
  return rows.sort((left, right) =>
    right.fit - left.fit
    || compareSurfaceText(left.id, right.id))[0];
}

export function supportedOptionalOmission(input: {
  input: SpeakInput;
  discoursePlan: DiscoursePlan;
  variable: {
    id: string;
    kind: "relation" | "incidence";
    relationId: string;
    portId?: string;
    roleId?: string;
    valueKind?: string;
  };
  construction: {
    populationPosteriors: Array<{
      posterior: Array<{ populationId: string; probability: number }>;
    }>;
  };
}): {
  graphVariableId: string;
  modelId: string;
  estimateId: string;
  probability: number;
} | undefined {
  const componentKey = optionalComponentKey(input.variable);
  const populationContextIds = uniqueStrings(
    input.construction.populationPosteriors.map(row =>
      optionalPopulationContextId(row.posterior))
  );
  const discourseStateIds = uniqueStrings([
    input.discoursePlan.id,
    ...input.discoursePlan.units.flatMap(unit => [
      unit.role,
      unit.groupId
    ])
  ]);
  for (const populationContextId of populationContextIds) {
    const constructionContextId = optionalConstructionContextId({
      populationContextId,
      relationId: input.variable.relationId
    });
    for (const model of input.input.languageMemory
      .optionalNullRealizationModels ?? []) {
      const decision = decideOptionalNullRealization({
        model,
        profileId: input.input.languageProfile.id,
        relationId: input.variable.relationId,
        componentKey,
        constructionContextId,
        populationContextId,
        meaningStatus: "present",
        discourseStateIds
      });
      if (decision.status === "unrealized_meaning") {
        return {
          graphVariableId: input.variable.id,
          modelId: model.id,
          estimateId: decision.estimateId,
          probability: decision.probability
        };
      }
    }
  }
  return undefined;
}

export interface LearnedConstructionCandidateRow {
  candidate: SurfaceCandidate;
  bundleId: string;
  constructionId: string;
}

export function semanticLearnedConstructionCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const done = (reason: string, extra?: Record<string, unknown>): undefined => {
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.learned_construction.reject",
      label: "mouth.speak",
      support: { reason, ...extra }
    });
    return undefined;
  };
  const state = semanticAnswerConstructState(input.construct);
  if (!state) return done("no_semantic_answer_state");
  if (state.forceId !== "output.force.source_bound_answer" || state.boundaryId !== "output.force.source_bound") {
    return done("force_or_boundary_mismatch", { forceId: state.forceId, boundaryId: state.boundaryId });
  }
  if (!planTargetsLanguageProfile(plan, input.languageProfile, input.languageMemory)) return done("target_language_mismatch", { planLanguage: plan.targetLanguage, targetLanguageIdentityId: plan.targetLanguageIdentityId ?? null, scopeLanguageId: input.languageMemory.scope.languageId ?? null, profileLanguage: input.languageProfile.id });
  const certifiedEvidenceIds = new Set(state.certificationBoundary.evidenceSpanIds);
  const certifiedSourceVersionIds = new Set(state.certificationBoundary.sourceVersionIds);
  const rows: LearnedConstructionCandidateRow[] = [];
  const facts = uniquePriorBoundFacts(state.selectedFacts);
  const fact = singleCoreFact(facts);
  if (!fact) return done("no_core_fact");
  if (!completeLearnedFactCoverage(state, fact)) {
    return done("incomplete_fact_coverage", {
      answerSlotCount: state.answerSlots.length,
      selectedRelationCount: state.selectedRelations.length,
      selectedRelation0: state.selectedRelations[0] ?? null,
      factRelationId: fact.relationId,
      selectedSubject: state.selectedSubject,
      factSubject: fact.subject
    });
  }
  if (!learnedFactRouteAdmissible(fact)) {
    return done("route_inadmissible", {
      forceClass: fact.forceClass,
      answerGrade: fact.answerGrade ?? null,
      finalQuestionFit: fact.finalQuestionFit ?? null,
      support: fact.support,
      activation: fact.activation,
      score: fact.score,
      overlap: fact.overlap,
      certificationPower: fact.certificationPower ?? null,
      semanticQuality: fact.semanticQuality ?? null,
      questionSlotScore: fact.questionSlotScore ?? null
    });
  }
  if (!exactFactSurface(fact.subject) || !exactFactSurface(fact.predicate) || !exactFactSurface(fact.object)) {
    return done("fact_surface_not_exact", { subject: fact.subject, predicate: fact.predicate, object: fact.object });
  }
  const factEvidenceIds = new Set(fact.evidenceIds ?? []);
  if (!factEvidenceIds.size || !fact.sourceVersionId) return done("no_fact_evidence_or_source_version", { evidenceCount: factEvidenceIds.size, sourceVersionId: fact.sourceVersionId ?? null });
  const currentOwners = currentSourceBoundFactEvidenceOwners(state, fact, input.evidence)
    .sort((left, right) => compareSurfaceText(String(left.id), String(right.id)));
  if (!currentOwners.length) {
    return done("no_current_source_fact_owners", {
      factEvidenceIds: [...factEvidenceIds],
      factSourceVersionId: fact.sourceVersionId,
      evidenceStatuses: input.evidence.filter(span => factEvidenceIds.has(String(span.id))).map(span => ({ id: String(span.id), status: span.status, forceClass: jsonRecord(span.trustVector).forceClass ?? null, sourceVersionId: String(span.sourceVersionId) }))
    });
  }
  const proofEvidence = state.certificationBoundary.externalFactCertification
    ? currentOwners.filter(span => jsonRecord(span.trustVector).forceClass === "direct_evidence"
      && certifiedEvidenceIds.has(String(span.id))
      && certifiedSourceVersionIds.has(String(span.sourceVersionId)))
    : [];
  const admissibleEvidence = proofEvidence.length ? proofEvidence : currentOwners;
  const routeAdmissibility = Math.max(...admissibleEvidence.map(span => learnedFactRouteAdmissibility(fact, span)));
  if (routeAdmissibility <= 0) return done("zero_route_admissibility");
  const proofEvidenceIds = admissibleEvidence.map(span => String(span.id));
  // Real bug, confirmed live: hydration brings in construction bundles from every profile in the turn's active
  // language scope (traced live -- 25 real bundles, all from OTHER profiles than the one arbitrarily chosen as
  // input.languageProfile, since selectLanguageProfileForSurface (language.ts) picks a cluster's alphabetically
  // -first member ID with no regard for which member owns trained bundles), but a bundle's own bindingId was
  // computed at training/promotion time using ITS OWN profile ID, not the turn's chosen representative -- so
  // even relaxing the profile-equality filter alone would still never match on the hash. Computed per-bundle,
  // using that bundle's own sourceProfileId, instead of once against input.languageProfile.id.
  const bundles = input.languageMemory.importedConstructionBundles
    .filter(bundle => profileInHydratedScope(bundle.sourceProfileId, input.languageProfile, input.languageMemory)
      && profileInHydratedScope(bundle.targetProfileId, input.languageProfile, input.languageMemory)
      && (bundle.bindingId === fact.relationId
        || bundle.bindingId === sourceRelationConstructionBindingId(hasher, bundle.sourceProfileId, fact.predicate)))
    .sort((left, right) => compareSurfaceText(left.id, right.id));
  if (!bundles.length) {
    return done("no_matching_bundles", {
      factPredicate: fact.predicate,
      factRelationId: fact.relationId,
      sourceRelationBindingId: sourceRelationConstructionBindingId(hasher, input.languageProfile.id, fact.predicate),
      profileId: input.languageProfile.id,
      scopeProfileCount: input.languageMemory.scope.profileIds.length,
      totalImportedBundles: input.languageMemory.importedConstructionBundles.length,
      importedBundleBindingIds: input.languageMemory.importedConstructionBundles.slice(0, 12).map(bundle => bundle.bindingId),
      importedBundleProfileIds: uniqueStrings(input.languageMemory.importedConstructionBundles.map(bundle => `${bundle.sourceProfileId}=>${bundle.targetProfileId}`)).slice(0, 12)
    });
  }

  for (const bundle of bundles) {
    for (const construction of bundle.constructions) {
      const candidate = learnedConstructionCandidateFromBundle({
        input,
        plan,
        discoursePlan,
        fact,
        bundle,
        construction,
        proofEvidenceIds,
        routeAdmissibility,
        hasher
      });
      if (candidate) rows.push({ candidate, bundleId: bundle.id, constructionId: construction.id });
    }
  }

  const winningRow = rows.sort((left, right) => (
    right.candidate.fit - left.candidate.fit
    || compareSurfaceText(left.bundleId, right.bundleId)
    || compareSurfaceText(left.constructionId, right.constructionId)
    || compareSurfaceText(left.candidate.id, right.candidate.id)
  ))[0];
  const winner = winningRow?.candidate;
  if (!winner) return done("bundles_matched_but_no_construction_bound", { bundleCount: bundles.length, constructionCount: bundles.reduce((sum, bundle) => sum + bundle.constructions.length, 0) });
  // Only rejections were traced, so a construction that did win left no id behind.
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.learned_construction.admit",
    label: "mouth.speak",
    counts: { rows: rows.length, bundles: bundles.length },
    support: {
      candidateId: winner.id,
      bundleId: winningRow.bundleId,
      constructionId: winningRow.constructionId,
      fit: winner.fit,
      factRelationId: fact.relationId
    }
  });
  return winner;
}

export function learnedConstructionCandidateFromBundle(input: {
  input: SpeakInput;
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  fact: SemanticAnswerFact;
  bundle: DurableLanguageConstructionBundle;
  construction: LearnedConstruction;
  proofEvidenceIds: readonly string[];
  routeAdmissibility: number;
  hasher: Hasher;
}): SurfaceCandidate | undefined {
  if (input.construction.profileKey !== input.bundle.targetProfileId
    || !input.bundle.constructions.some(construction => construction.id === input.construction.id)) return undefined;
  const factSlots = [
    { slotIndex: 0, semanticId: input.fact.sourceNodeId, surface: input.fact.subject },
    { slotIndex: 1, semanticId: input.fact.relationId, surface: input.fact.predicate },
    { slotIndex: 2, semanticId: input.fact.targetNodeId, surface: input.fact.object }
  ];
  const factualOwners = input.input.evidence.filter(span => input.proofEvidenceIds.includes(String(span.id)));
  if (!factualOwners.some(owner => factSlots.every(slot => exactSourceExcerptOwners(slot.surface, [owner]).length > 0))) return undefined;
  const slotByRoleId = new Map(factSlots.map(slot => [
    languageConstructionRoleId(input.hasher, input.bundle.bindingId, slot.slotIndex),
    slot
  ]));
  const occurrenceSlotIndexes = constructionOccurrenceSlotIndexes(input.bundle);
  if (!occurrenceSlotIndexes) return undefined;
  const formClasses = input.bundle.formClasses.filter(formClass => formClass.constructionId === input.construction.id);
  const formClassByOccurrence = new Map(formClasses.map(formClass => [formClass.occurrenceId, formClass.id]));
  const seenSlotIndexes = new Set<number>();
  const slots: Array<SurfaceMeaningPlan["slots"][number]> = [];
  for (const occurrence of input.construction.roleOccurrences) {
    if (occurrence.realization !== "spoken") return undefined;
    const slotIndex = occurrenceSlotIndexes.get(occurrence.occurrenceId);
    const factSlot = slotIndex === undefined ? undefined : slotByRoleId.get(occurrence.roleId);
    if (!factSlot || factSlot.slotIndex !== slotIndex || seenSlotIndexes.has(slotIndex)) return undefined;
    const expectedOccurrenceId = languageConstructionOccurrenceId(input.hasher, input.bundle.bindingId, slotIndex, 0);
    if (occurrence.occurrenceId !== expectedOccurrenceId) return undefined;
    const formClassId = formClassByOccurrence.get(occurrence.occurrenceId);
    if (!formClassId) return undefined;
    seenSlotIndexes.add(slotIndex);
    slots.push({
      roleId: occurrence.roleId,
      occurrenceId: occurrence.occurrenceId,
      variants: [{
        id: opaqueSurfaceId(input.hasher, "variant", [input.bundle.id, input.construction.id, input.fact.relationId, factSlot.semanticId, factSlot.surface]),
        profileKey: input.input.languageProfile.id,
        surface: factSlot.surface,
        evidenceIds: [...input.proofEvidenceIds],
        support: input.routeAdmissibility,
        formClassId
      }]
    });
  }
  if (seenSlotIndexes.size !== factSlots.length || factSlots.some(slot => !seenSlotIndexes.has(slot.slotIndex))) return undefined;
  const plan: SurfaceMeaningPlan = {
    id: opaqueSurfaceId(input.hasher, "plan", [
      input.bundle.id,
      input.construction.id,
      input.fact.sourceNodeId,
      input.fact.relationId,
      input.fact.targetNodeId,
      input.proofEvidenceIds
    ]),
    profileKey: input.input.languageProfile.id,
    roleSignature: factSlots.map(slot => languageConstructionRoleId(input.hasher, input.bundle.bindingId, slot.slotIndex)),
    slots
  };
  const realized = realizeLearnedSurface({
    plan,
    constructions: [input.construction],
    formClasses,
    hasher: input.hasher,
    cycleConsistencyByConstructionId: input.input.cycleConsistencyByConstructionId
  });
  if (realized.status !== "realized") return undefined;
  const structuralLiterals = realized.realization.trace
    .filter(part => part.kind === "literal")
    .every(part => [...part.surface].every(isUnboundStructuralPoint));
  const literalInvariance = literalResidueIsCorpusInvariant({
    literals: input.construction.sequence
      .filter((part): part is Extract<LearnedConstructionPart, { kind: "literal" }> => part.kind === "literal")
      .map(part => ({ surface: part.surface, origins: part.origins })),
    sourceExamples: input.bundle.sourceExamples
  });
  const graphBoundExamples = input.bundle.sourceExamples.every(example => {
    const predicate = example.roles.find(role => role.slotIndex === 1)?.surface;
    const sourceRelationBinding = predicate
      ? sourceRelationConstructionBindingId(input.hasher, input.bundle.sourceProfileId, predicate)
      : undefined;
    return example.roles.length === factSlots.length && example.roles.every(role =>
      role.graphBinding?.relationId && role.graphBinding.roleId && role.graphBinding.valueKind
      && (role.graphBinding.relationId === input.bundle.bindingId || sourceRelationBinding === input.bundle.bindingId));
  });
  if (!structuralLiterals && (!graphBoundExamples || literalInvariance.status === "invalid")) return undefined;
  const authored = learnedConstructionAuthoredSurface(realized.realization, input.construction, input.bundle, input.input, input.plan);
  if (!exactSurfaceSatisfiesPlan(authored.text, input.input, input.plan)
    || !learnedProfileAcceptsSurface(input.input.languageProfile, realized.realization.text)) return undefined;
  const constructionCycleOutcome = evaluateConstructionCycleConsistency({
    construction: input.construction,
    realization: realized.realization,
    intendedSurface: intendedSurfaceFromTypedMeaning(plan, input.input.evidence, input.proofEvidenceIds),
    sourceTraceId: input.input.constructionCycleSourceTraceId,
    sourceRecordId: input.input.constructionCycleSourceTraceId,
    evidenceIds: input.proofEvidenceIds,
    createdAt: input.input.entailment.proof.createdAt
  });
  // The construction grammar chooses within one bundle, but Mouth may have
  // several profile-local bundles that produce equally admissible surfaces.
  // Keep the measured cycle result in that outer selection too.  Previously
  // `realizeLearnedSurface` received the prior map while every candidate's
  // fit remained `routeAdmissibility`, so the map could not affect which
  // learned construction Mouth finally selected.
  const cycleScore = learnedConstructionCycleScore(input.input, input.construction);
  return persistedLearnedSurfaceCandidate({
    input,
    realization: realized.realization,
    proofEvidenceIds: input.proofEvidenceIds,
    normalizedSupport: input.routeAdmissibility * cycleScore,
    constructionCycleOutcome,
    constructionCycleScore: cycleScore
  });
}

export function learnedConstructionAuthoredSurface(realization: LearnedRealization, construction: LearnedConstruction, bundle: DurableLanguageConstructionBundle, input: SpeakInput, plan: SurfacePlan): { text: string; claimText: string; formLiterals: readonly { id: string; text: string }[] } {
  const formLiterals = [...constructionFormLiterals(construction, bundle.sourceVersionIds)];
  const rules = (input.correctionRules ?? []).filter(rule =>
    (rule.ruleKind === "preferred_surface" || rule.ruleKind === "terminology_preference") && rule.pattern.trim() && rule.replacement?.trim());
  let claimText = realization.text;
  for (const part of [...realization.trace].reverse()) {
    if (part.kind !== "literal") continue;
    let surface = part.surface;
    for (const rule of rules) {
      if (!surface.includes(rule.pattern)) continue;
      surface = surface.replaceAll(rule.pattern, rule.replacement!);
      formLiterals.push({ id: String(rule.id), text: surface });
    }
    claimText = claimText.slice(0, part.outputStart) + surface + claimText.slice(part.outputEnd);
  }
  const withCaveats = ensureRuntimeCaveats(claimText, plan, mouthSourceSurfaces(input));
  return { claimText, text: withCaveats === tidySurface(claimText) ? claimText : withCaveats, formLiterals };
}

/**
 * Construction IDs are content-derived and include their profile scope.  A
 * score is applied only to the exact construction identity; an unobserved
 * construction keeps its evidence-derived route score unchanged.
 */
export function learnedConstructionCycleScore(input: SpeakInput, construction: LearnedConstruction): number {
  const scores = input.cycleConsistencyByConstructionId;
  if (!scores) return 1;
  const score = scores.get(construction.id);
  return score === undefined || !Number.isFinite(score) ? 1 : clamp01(score);
}

/**
 * The cycle's intended surface is assembled from the typed meaning plan's
 * role signature.  It carries source-derived slot labels and follows the
 * already selected semantic role order; it does not assume a language or a
 * universal clause order.
 */
export function intendedSurfaceFromTypedMeaning(
  plan: SurfaceMeaningPlan,
  evidence: readonly EvidenceSpan[],
  evidenceIds: readonly string[]
): string {
  const slotsByRole = new Map(plan.slots.map(slot => [slot.roleId, slot]));
  const slotSurfaces = plan.roleSignature
    .map(roleId => slotsByRole.get(roleId)?.variants[0]?.surface ?? "")
    .filter(surface => surface.trim().length > 0);
  const sourceSurface = evidence
    .filter(span => evidenceIds.includes(String(span.id)))
    .flatMap(span => splitSurfaceSentences(span.text).map(sentence => sentence.trim()).filter(Boolean))
    .filter(text => slotSurfaces.every(surface => text.includes(surface)))
    .sort((left, right) => left.length - right.length || left.localeCompare(right))[0];
  // A source span is the strongest intended surface because it preserves the
  // corpus language's own punctuation and discourse force.  The typed plan
  // remains a bounded fallback when the evidence span is larger or partial.
  return sourceSurface ?? slotSurfaces.join(" ").trim();
}

export function persistedLearnedSurfaceCandidate(input: {
  input: {
    input: SpeakInput;
    plan: SurfacePlan;
    discoursePlan: DiscoursePlan;
    fact: SemanticAnswerFact;
    bundle: DurableLanguageConstructionBundle;
    construction: LearnedConstruction;
    proofEvidenceIds: readonly string[];
    routeAdmissibility: number;
    hasher: Hasher;
  };
  realization: LearnedRealization;
  proofEvidenceIds: readonly string[];
  normalizedSupport: number;
  constructionCycleOutcome: ConstructionCycleConsistencyOutcome;
  constructionCycleScore: number;
}): SurfaceCandidate {
  const { fact, bundle, construction, discoursePlan, hasher } = input.input;
  const authored = learnedConstructionAuthoredSurface(input.realization, construction, bundle, input.input.input, input.input.plan);
  const constructionFormObservation = literalResidueIsCorpusInvariant({
    literals: construction.sequence
      .filter((part): part is Extract<LearnedConstructionPart, { kind: "literal" }> => part.kind === "literal")
      .map(part => ({ surface: part.surface, origins: part.origins })),
    sourceExamples: bundle.sourceExamples
  });
  return {
    id: `candidate:generated:learned-construction:${hasher.digestHex(input.realization.id).slice(0, 20)}`,
    style: "surface.path.generated.learned_construction",
    path: "generated",
    text: authored.text,
    evidenceIds: input.proofEvidenceIds.map(id => id as EvidenceId),
    fit: input.normalizedSupport,
    importedPieceIds: [bundle.id, construction.id],
    discoursePlan,
    boundaryDecisions: [],
    exactSurface: true,
    plannedClaims: [sourceClaimForRealizedFact(fact, authored.claimText, input.proofEvidenceIds, [bundle.id, construction.id],
      toJsonValue({ source: "learned_construction", selectedFactKey: semanticFactKey(fact), realizationId: input.realization.id, constructionId: construction.id }))],
    constructionFormLiterals: authored.formLiterals,
    constructionFormObservation,
    constructionCycleOutcome: input.constructionCycleOutcome,
    audit: toJsonValue({
      schema: "scce.mouth.learned_construction_candidate.v2",
      profile: {
        profileKey: input.input.input.languageProfile.id,
        profileSourceVersionId: input.input.input.languageProfile.sourceVersionId
      },
      selectedFact: {
        sourceNodeId: fact.sourceNodeId,
        relationId: fact.relationId,
        targetNodeId: fact.targetNodeId,
        proofEvidenceIds: input.proofEvidenceIds
      },
      bundle: {
        id: bundle.id,
        contentDigest: bundle.contentDigest,
        bindingId: bundle.bindingId,
        sourceProfileId: bundle.sourceProfileId,
        targetProfileId: bundle.targetProfileId,
        sourceVersionIds: bundle.sourceVersionIds,
        evidenceIds: bundle.evidenceIds,
        sourceExamples: bundle.sourceExamples.map(example => ({
          id: example.id,
          sourceVersionId: example.sourceVersionId,
          evidenceId: example.evidenceId,
          evidenceCharStart: example.evidenceCharStart,
          evidenceCharEnd: example.evidenceCharEnd,
          surfaceStartCodePoint: example.surfaceStartCodePoint,
          surfaceEndCodePoint: example.surfaceEndCodePoint,
          coordinateSystemId: "unicode.code_point.v1"
        }))
      },
      construction: {
        id: construction.id,
        patternEvidenceIds: construction.patternEvidenceIds,
        provenance: construction.provenance,
        support: construction.support
      },
      constructionCycleScore: input.constructionCycleScore,
      constructionFormObservation,
      realization: {
        id: input.realization.id,
        evidenceIds: input.realization.evidenceIds,
        provenance: input.realization.provenance,
        trace: input.realization.trace.map(part => ({
          ...part,
          outputStart: codePointOffsetAtUtf16(input.realization.text, part.outputStart),
          outputEnd: codePointOffsetAtUtf16(input.realization.text, part.outputEnd)
        })),
        coordinateSystemId: "unicode.code_point.v1",
        score: input.realization.score
      },
      constructionCycleOutcome: input.constructionCycleOutcome
    })
  };
}

export function constructionOccurrenceSlotIndexes(
  bundle: DurableLanguageConstructionBundle
): Map<string, number> | undefined {
  const out = new Map<string, number>();
  for (const example of bundle.sourceExamples) {
    for (const role of [...example.roles, ...example.nullRoles]) {
      const current = out.get(role.occurrenceId);
      if (current !== undefined && current !== role.slotIndex) return undefined;
      out.set(role.occurrenceId, role.slotIndex);
    }
  }
  return out;
}

/**
 * plan.targetLanguage is a locale-ish tag (defaults to "und" when the turn named no explicit target language
 * -- see localeFromMetadata); languageProfile.id is an opaque, content-hash-keyed learned-profile identity.
 * These are different ID spaces. Production supplies targetLanguageIdentityId when the selected learned identity is
 * known, and that opaque ID is checked against the active memory scope. Real bug, confirmed live: comparing them for exact equality unconditionally made every
 * construction-grammar and reversible-construction candidate permanently unreachable on any ordinary
 * (non-translation) turn, since "und" can never equal a profile hash -- traced via a live Apollo-11 probe
 * (mouth.learned_construction.reject: target_language_mismatch, planLanguage "und"). "und" honestly means "no
 * explicit language was requested," so it is treated as compatible with whichever profile is active, not as a
 * mismatch; an explicit non-"und" target (e.g. a translation request) still requires a real match.
 */
export function planTargetsLanguageProfile(plan: SurfacePlan, languageProfile: LanguageProfile, languageMemory: LanguageMemoryRuntimeState): boolean {
  // Locale/display targets and learned identities are different namespaces. When the caller supplies the opaque
  // identity binding, the active memory scope is the admission proof. A synthetic profile such as surface-und never
  // proves a match by its display-like name. Legacy direct Mouth callers retain the profile-ID/und contract.
  if (plan.targetLanguageIdentityId) return languageMemory.scope.languageId === plan.targetLanguageIdentityId;
  return plan.targetLanguage === "und" || plan.targetLanguage === languageProfile.id;
}

/**
 * A learned construction/reversible artifact's own profileId almost never equals the ONE representative
 * profile chosen for a turn (selectLanguageProfileForSurface picks a cluster's alphabetically-first member ID,
 * with no regard for which member owns trained artifacts -- confirmed live: 25 real hydrated bundles, all from
 * OTHER profiles than the active one). input.languageMemory.scope.profileIds is the same authoritative list
 * that already determined what got hydrated into this turn's languageMemory in the first place -- trusting it
 * for membership is not a relaxed/cheap check, it is the correct scope the exact-match comparison should have
 * used all along.
 */
export function profileInHydratedScope(profileId: string, activeProfile: LanguageProfile, languageMemory: LanguageMemoryRuntimeState): boolean {
  return profileId === activeProfile.id || languageMemory.scope.profileIds.includes(profileId);
}

export function exactSurfaceSatisfiesPlan(surface: string, input: SpeakInput, plan: SurfacePlan): boolean {
  if (input.maxLength && input.maxLength > 0 && [...surface].length > input.maxLength) return false;
  if (!planTargetsLanguageProfile(plan, input.languageProfile, input.languageMemory)) return false;
  if (plan.targetScript && !input.languageProfile.scripts.some(row => row.script === plan.targetScript)) return false;
  // The shared selector validates output features; unresolved revisions cannot use an exact surface.
  if (input.revisionConstraints?.length) return false;
  if (plan.caveatBindings.some(binding => !containsSurface(surface, binding.reason))) return false;
  if (input.learningDecision && (
    (input.learningDecision.answerWithCaveat && counterexampleContentPlans.get(input)?.text !== surface)
    || input.learningDecision.deferDueToInsufficientEvidence
    || (input.learningDecision.reportContradiction && counterexampleContentPlans.get(input)?.text !== surface)
    || input.learningDecision.reportUnsupported
  )) return false;
  if (input.style?.exposeProofTerms || input.meterPattern || input.meterPatternId) return false;
  return true;
}

export function exactSurfaceConstraintHits(
  surface: string,
  input: SpeakInput,
  plan: SurfacePlan,
  correctionApplications: readonly { changed: boolean }[]
): string[] {
  const hits: string[] = [];
  if (!exactSurfaceSatisfiesPlan(surface, input, plan)) hits.push("surface.exact.constraint_mismatch");
  if (correctionApplications.some(application => application.changed)) hits.push("surface.exact.correction_required");
  return hits;
}

export function codePointOffsetAtUtf16(surface: string, offset: number): number {
  return [...surface.slice(0, Math.max(0, offset))].length;
}

export function isUnboundStructuralPoint(point: string): boolean {
  return isTrimCodePoint(point) || /[\p{P}\p{Separator}]/u.test(point);
}

export function isTrimCodePoint(point: string): boolean {
  return point.trim().length === 0;
}

export function learnedProfileAcceptsSurface(profile: LanguageProfile, surface: string): boolean {
  const ranked = rankLanguageProfilesForSurface([profile], surface)[0];
  return Boolean(ranked && ranked.score >= 0.48 && ranked.trigramCoverage >= 0.24);
}

export function opaqueSurfaceId(hasher: Hasher, prefix: string, value: unknown): string {
  return `${prefix}.${hasher.digestHex(canonicalStringify([prefix, value])).slice(0, 24)}`;
}

export function compareSurfaceText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function kernelCandidateDirectSurfaceAllowed(candidate: CandidateSurface, input: SpeakInput): boolean {
  if (isTerminalNonAssertiveRuntimeMotionCandidate(candidate)) return true;
  if (candidate.kind === "translation" || candidate.kind === "transformation") return true;
  if (candidate.kind === "creative-candidate" && candidate.force === "invented" && candidate.claimBases?.includes("invented") === true) return true;
  if ((candidate.kind === "proof-answer" || candidate.kind === "ccr-extractive")
    && currentSourceBoundRoleValueFact({ text: candidate.answer, contract: input.realizationContract,
      facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: input.evidence })) return true;
  if (kernelCandidateCarriesExactBoundSourceSurface(candidate, input)) return true;
  if (kernelCandidateCarriesVerifiedSourceExcerptSurface(candidate, input)) return true;
  if ((candidate.kind === "proof-answer" || candidate.kind === "ccr-extractive") && candidate.evidenceIds.length > 0) {
    return candidate.boundaries.some(boundary => boundary === "selected-evidence-bound" || boundary === "local-evidence-certification-boundary" || boundary === "source-bound");
  }
  // Real bug, confirmed live: graphInferenceCandidate's own answer
  // (cleanGraphInferenceSurface) is a real, evidence/claim-derived
  // sentence, never fabricated -- but this function never recognized
  // "graph-inference" as a kind allowed to use it directly, so the
  // deterministic mouth always fell through to plan.orderedPoints
  // instead, which for "What is Star Trek?" held a broken fragment
  // ("would be produced,") instead of the real, complete evidence
  // sentence graphInferenceCandidate had already built correctly.
  // "graph-inference-not-direct-proof" (its own boundary marker) is
  // exactly the honest signal that it is real but weaker-confidence
  // reasoning, not a reason to discard a real, evidence-backed answer.
  if (candidate.kind === "graph-inference" && candidate.evidenceIds.length > 0) return true;
  return false;
}

export function kernelCandidateSurfaceAdmissible(candidate: CandidateSurface, input: SpeakInput): boolean {
  const answer = tidySurface(candidate.answer);
  if (!answer) return false;
  if (semanticAnswerConstructState(input.construct) && candidate.kind === "proof-answer" && !candidate.evidenceIds.length) return false;
  if (containsSurfaceRealizerTelemetry(answer)) return false;
  if (containsInternalSurfaceArtifact(answer)) return false;
  if (containsStructuredCandidateTelemetry(answer)) return false;
  // Admissibility is checked on the extent-bounded form that will
  // actually be emitted, not on material destined to be clipped away.
  if (!admissibleMouthSurface(preserveSurfaceExtent(answer, input.maxLength), undefined, input)) return false;
  if (looksLikeInternalDiagnosticCode(answer.toLocaleLowerCase())) return false;
  if (candidate.kind !== "creative-candidate" && input.requestedAuthority !== "creative" && !isTerminalNonAssertiveRuntimeMotionCandidate(candidate) && questionEchoHits(answer, mouthEchoQuestionText(input)).length && !evidenceBoundQuestionOverlapAllowed(candidate, input)) return false;
  return true;
}

export function evidenceBoundQuestionOverlapAllowed(candidate: CandidateSurface, input: SpeakInput): boolean {
  if (kernelCandidateCarriesExactBoundSourceSurface(candidate, input)) return true;
  if (candidate.kind !== "proof-answer" || !candidate.evidenceIds.length) return false;
  return candidate.boundaries.some(boundary => boundary === "selected-evidence-bound" || boundary === "local-evidence-certification-boundary");
}

export function kernelCandidateCarriesBoundSourceSurface(candidate: CandidateSurface): boolean {
  if (candidate.kind !== "reasoned-synthesis" && candidate.kind !== "causal-inference" && candidate.kind !== "temporal-inference") return false;
  if (!candidate.evidenceIds.length) return false;
  const semanticFrame = jsonRecord(jsonRecord(candidate.audit).semanticFrame);
  const origin = typeof semanticFrame.surfaceOriginId === "string" ? semanticFrame.surfaceOriginId : "";
  if (origin !== "surface.cognitive_proposal.bound_proof_evidence.v1"
    && origin !== "surface.cognitive_proposal.bound_selected_evidence.v1") return false;
  const candidateEvidenceIds = new Set(candidate.evidenceIds.map(String));
  const surfaceEvidenceIds = stringArrayFromJson(semanticFrame.surfaceEvidenceIds);
  return surfaceEvidenceIds.length > 0 && surfaceEvidenceIds.every(id => candidateEvidenceIds.has(id));
}

export function kernelCandidateCarriesExactBoundSourceSurface(candidate: CandidateSurface, input: SpeakInput): boolean {
  if (!kernelCandidateCarriesBoundSourceSurface(candidate)) return false;
  const semanticFrame = jsonRecord(jsonRecord(candidate.audit).semanticFrame);
  const surfaceEvidenceIds = stringArrayFromJson(semanticFrame.surfaceEvidenceIds);
  const participatingEvidenceIds = kernelCandidateParticipatingEvidenceIds(candidate, input);
  if (!surfaceEvidenceIds.every(id => participatingEvidenceIds.has(id))) return false;
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  const surfaceEvidence = surfaceEvidenceIds.map(id => evidenceById.get(id));
  if (surfaceEvidence.some((span): span is undefined => !span || span.status !== "promoted")) return false;
  const admittedEvidence = surfaceEvidence.filter((span): span is EvidenceSpan => Boolean(span));
  if (!admittedEvidence.every(span => evidenceLanguageCompatibleWithMouth(span, input))) return false;
  const answer = tidySurface(candidate.answer);
  if (!answer) return false;
  return admittedEvidence.some(span => {
    return [span.text, span.textPreview]
      .filter((surface): surface is string => typeof surface === "string")
      .some(surface => tidySurface(surface) === answer);
  });
}

export function kernelCandidateCarriesVerifiedSourceExcerptSurface(candidate: CandidateSurface, input: SpeakInput): boolean {
  if (candidate.kind !== "proof-answer" && candidate.kind !== "ccr-extractive") return false;
  const candidateEvidenceIds = new Set(candidate.evidenceIds.map(String));
  if (!candidateEvidenceIds.size) return false;
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  const admittedEvidence = [...candidateEvidenceIds]
    .map(id => evidenceById.get(id))
    .filter((span): span is EvidenceSpan => Boolean(span));
  if (admittedEvidence.length !== candidateEvidenceIds.size) return false;
  if (admittedEvidence.some(span => span.status !== "promoted" || !evidenceLanguageCompatibleWithMouth(span, input))) return false;
  const answer = tidySurface(candidate.answer);
  if (!answer || !admissibleMouthSurface(answer)) return false;
  return admittedEvidence.some(span => (
    [span.text, span.textPreview]
      .filter((surface): surface is string => typeof surface === "string")
      .some(surface => tidySurface(surface).includes(answer))
  ));
}

/**
 * Argument integrity for a composed factual surface: every fact the join
 * asserts must have its subject and object present INTACT in the final
 * text (tidy space, case-insensitive). This is the language-agnostic
 * boundary between composition and salad -- composed wording around the
 * arguments is free, but a truncated argument (`Mr.` where the fact's
 * object is `Mr. Spock`) means the surface no longer says what the
 * licensed claim says. Arguments the fact does not carry are not
 * required.
 */
export function factArgumentsIntactInSurface(
  text: string,
  facts: ReadonlyArray<{ subject: string; object: string }>
): boolean {
  const surface = tidySurface(text).toLocaleLowerCase();
  if (!surface) return false;
  return facts.every(fact => [fact.subject, fact.object]
    .map(argument => tidySurface(argument ?? "").toLocaleLowerCase())
    .filter(argument => argument.length >= 2)
    .every(argument => surface.includes(argument)));
}

export function kernelCandidateParticipatingEvidenceIds(candidate: CandidateSurface, input: SpeakInput): Set<string> {
  const audit = jsonRecord(candidate.audit);
  const claimBases = Array.isArray(audit.claimBases) ? audit.claimBases.map(jsonRecord) : [];
  const admissibleBases = new Set([
    "direct_evidence",
    "source_synthesis",
    "reasoned_inference",
    "causal_inference",
    "temporal_inference",
    "translated"
  ]);
  const semanticFrame = jsonRecord(audit.semanticFrame);
  const proofBoundSurface = semanticFrame.surfaceOriginId === "surface.cognitive_proposal.bound_proof_evidence.v1";
  const selectedBoundEvidenceIds = input.selectedCandidate?.id === candidate.id && proofBoundSurface && kernelCandidateCarriesBoundSourceSurface(candidate)
    ? candidate.evidenceIds
      .filter(id => input.evidence.some(span => String(span.id) === String(id) && span.status === "promoted"))
      .map(String)
    : [];
  return new Set([
    ...input.entailment.evidenceIds.map(String),
    ...input.entailment.proof.evidenceIds.map(String),
    ...selectedBoundEvidenceIds,
    ...claimBases
      .filter(claim => typeof claim.basis === "string" && admissibleBases.has(claim.basis))
      .flatMap(claim => stringArrayFromJson(claim.evidenceIds))
  ]);
}

export function evidenceLanguageCompatibleWithMouth(span: EvidenceSpan, input: SpeakInput): boolean {
  if (String(span.sourceVersionId) === String(input.languageProfile.sourceVersionId)) return true;
  const hints = jsonRecord(span.languageHints);
  const targetIds = new Set([
    String(input.languageProfile.id),
    String(input.targetLanguage ?? "")
  ].filter(Boolean));
  const declaredIds = [hints.profileId, hints.languageProfileId, hints.language]
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  if (declaredIds.some(id => targetIds.has(id))) return true;
  const scope = input.languageMemory.scope;
  if (scope.mode === "cluster"
    && scope.purityProven
    && !scope.degraded
    && declaredIds.some(id => scope.profileIds.includes(id))
    && scope.sourceVersionIds.includes(String(span.sourceVersionId))) return true;
  // A language scope admits by language: a span declaring a retained profile, or the language itself, belongs.
  if (scope.mode === "language"
    && scope.purityProven
    && !scope.degraded
    && declaredIds.some(id => scope.profileIds.includes(id) || id === scope.languageId)) return true;
  if (declaredIds.length) return false;
  const declaredScripts = new Set([
    ...arrayRecords(hints.scripts),
    ...arrayRecords(jsonRecord(span.scriptHints).dominantScripts)
  ].map(row => stringFrom(row.script)).filter((script): script is string => Boolean(script)));
  const targetScripts = new Set([
    ...input.languageProfile.scripts.map(row => row.script),
    input.targetScript
  ].filter((script): script is string => typeof script === "string" && script.length > 0));
  if (declaredScripts.size && [...declaredScripts].some(script => targetScripts.has(script))) return true;
  const requestScripts = contentScriptIds(input.entailment.claim.text);
  const evidenceScripts = contentScriptIds(span.text || span.textPreview);
  if (requestScripts.size
    && evidenceScripts.size
    && [...requestScripts].every(script => evidenceScripts.has(script))) return true;
  return learnedProfileAcceptsSurface(input.languageProfile, span.text || span.textPreview);
}

export function contentScriptIds(surface: string): Set<string> {
  return new Set([...surface]
    .filter(point => /[\p{Letter}\p{Mark}]/u.test(point))
    .map(learnedScriptIdForCharacter));
}

/**
 * The mouth's generated-code lane, finally producing what it has always selected.
 *
 * Five call sites in this file already treat `candidate:generated:code:` as a first-class surface -- exempt from
 * prose admissibility, exempt from the prompt-echo rule, selected ahead of every other candidate when a formal
 * language is named. Nothing produced one, so none of it ever ran. This composes the surface those rules were
 * written for, out of the code models the hydrated language memory is holding for that language.
 *
 * The candidate carries no claim that it builds. What it asserts is only that it was composed from a corpus of
 * the requested language, and the turn labels it accordingly.
 */
export function learnedCodeSurfaceCandidate(input: SpeakInput): SurfaceCandidate | undefined {
  if (!input.codeLanguage) return undefined;
  const models = codeModelsFromRecords(input.languageMemory.records, input.codeLanguage);
  // What the request is about, read off this turn's own retrieval.
  //
  // A request is written in a human language and a code tokenizer reads every word of it as an identifier, so
  // the request's own words are admitted only where some code uses them as names. The rest comes from the
  // documentation corpus: every source file is trained twice, its tokens as code and its comments and identifier
  // words as documentation, and both carry the same path. Documentation this turn already retrieved therefore
  // names the code the request is about, without a second query and without a word of vocabulary written down.
  const known = new Set(models.flatMap(model => model.vocabulary));
  const intent = codeIntentFromDocumentation({
    requestText: input.requestText ?? "",
    documentation: input.evidence,
    knownSymbols: known,
    languageId: input.codeLanguage
  });
  const realized = realizeSourceCodeFunctions({ records: input.languageMemory.records, patterns: input.codeFunctionPatterns ?? input.languageMemory.importedPatterns, languageId: input.codeLanguage,
    requirements: input.programBehaviorRequirements ?? [] });
  if (!realized.length) {
    // No source-code-function patterns (the slice case): the KN code models
    // and the documentation intent above were computed and then discarded.
    // generateLearnedCodeSurface existed and was tested but called by
    // nothing in production; wire it as the composition fallback, labeled
    // unverified exactly as its own contract requires.
    if (!models.length) return undefined;
    const composed = generateLearnedCodeSurface({
      models,
      languageId: input.codeLanguage,
      requestText: input.requestText ?? "",
      requiredSymbols: intent.symbols
    });
    if (!composed?.text.trim()) return undefined;
    return {
      id: `candidate:generated:code:${input.codeLanguage}`,
      style: "surface.path.generated.code",
      path: "generated",
      text: composed.text,
      evidenceIds: [],
      fit: clamp01(0.42 + Math.min(0.3, composed.coveredSymbols.length * 0.06)),
      importedPieceIds: [],
      exactSurface: true,
      audit: toJsonValue({ source: "code-construction.generateLearnedCodeSurface", languageId: input.codeLanguage,
        verificationStatus: "kn_continuation_unverified", lines: composed.lines,
        coveredSymbols: composed.coveredSymbols, averageLogProbability: composed.averageLogProbability,
        intent: intent.audit })
    };
  }
  const text = realized.map(row => row.text).join("\n");
  return {
    id: `candidate:generated:code:${input.codeLanguage}`,
    style: "surface.path.generated.code",
    path: "generated",
    text,
    evidenceIds: [],
    fit: realized.reduce((sum, row) => sum + row.fitRequirementIds.length, 0) / Math.max(1, input.programBehaviorRequirements?.filter(row => row.verificationRole === "fit").length ?? 0),
    importedPieceIds: uniqueStrings(realized.flatMap(row => [row.sourceRecordId, row.constructionId])),
    semanticObligations: { kind: "program_behavior",
      requiredIds: (input.programBehaviorRequirements ?? []).filter(row => row.verificationRole === "fit").map(row => row.id),
      coveredIds: realized.flatMap(row => row.fitRequirementIds) },
    exactSurface: true,
    audit: toJsonValue({ source: "source-code-function-construction.realize", languageId: input.codeLanguage,
      verificationStatus: "fit_examples_only", constructions: realized.map(({ text: _text, ...row }) => row), intent: intent.audit })
  };
}

export function generatedCandidatesFromFrames(
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  languageMemory: LanguageMemoryRuntime,
  priorPieces: readonly ImportedSurfacePiece[],
  generationWorkBudget: MouthGenerationWorkBudget,
  hasher: Hasher
): SurfaceCandidate[] {
  const preflightCreative = isCreativeRequested(input, plan);
  const preflightSemanticState = preflightCreative ? undefined : semanticAnswerConstructState(input.construct);
  const preflightTemporalCounterexample = preflightSemanticState
    ? semanticTemporalCounterexampleSurface(
      preflightSemanticState.selectedFacts.length ? preflightSemanticState.selectedFacts : preflightSemanticState.activatedNeighborhood,
      mouthSourceSurfaces(input)
    )
    : undefined;
  if (preflightTemporalCounterexample) {
    const learned = learnedTemporalCounterexampleCandidate(discoursePlan, input);
    return learned ? [learned] : [];
  }
  const conversationMemory = preflightCreative
    ? undefined
    : conversationMemoryCandidate(input, discoursePlan, languageMemory, generationWorkBudget);
  // Chit-chat projects to the creative authority; the lane's own gate already skips a real invention construct.
  const actBound = conversationalActBindingCandidate(input, discoursePlan, hasher);
  const conversational = [...(actBound ? [actBound] : []), ...(conversationMemory ? [conversationMemory] : [])];
  if (!discoursePlan.units.length) {
    if (isCreativeRequested(input, plan)) {
      traceCreativeCandidateReachability({
        discoursePlan,
        plan,
        hasInvention: Boolean(inventionConstructState(input.construct)),
        hasLearnedProposal: false,
        rejectionReason: "empty_discourse_plan"
      });
    }
    return uniqueSurfaceCandidates(conversational);
  }
  const creativeRequested = isCreativeRequested(input, plan);
  const semanticAnswerState = creativeRequested ? undefined : semanticAnswerConstructState(input.construct);
  const isSemanticAnswer = Boolean(semanticAnswerState);
  const directEvidence = semanticAnswerState
    ? semanticDirectEvidenceCandidate(semanticAnswerState, discoursePlan, input)
    : undefined;
  const rhetoricalLattice = isSemanticAnswer
    ? rhetoricalLatticeCandidateFromFrames(plan, discoursePlan, input, languageMemory, priorPieces, generationWorkBudget)
    : undefined;
  const isInsufficientSupport = !creativeRequested && Boolean(insufficientSupportConstructState(input.construct));
  const isImportSummary = plan.constructForces.some(force => force.id === "ImportSummaryConstruct");
  if (isSemanticAnswer) return uniqueSurfaceCandidates([
    ...(directEvidence ? [directEvidence] : []),
    ...(rhetoricalLattice ? [rhetoricalLattice] : [])
  ]);
  if (isInsufficientSupport) return [];
  if (isImportSummary) return [];
  const creativeVariants = creativeRequested
    ? creativeCandidatesFromFrames(plan, discoursePlan, input, languageMemory, priorPieces, generationWorkBudget)
    : [];
  if (!shouldAttemptGenerated(plan, input.languageMemory)) {
    return uniqueSurfaceCandidates([...creativeVariants, ...conversational]);
  }
  const sentences: SentenceCandidate[] = [];
  const partialSentences: SentenceCandidate[] = [];
  const realizationFrameById = new Map<string, RealizationFrame>();
  for (const frame of plan.realizationFrames) {
    if (!realizationFrameById.has(frame.id)) realizationFrameById.set(frame.id, frame);
  }
  for (const unit of discoursePlan.units) {
    const frames = framesForDiscourseUnit(unit, realizationFrameById);
    if (!frames.length) continue;
    const unitTerms = requiredTermsForDiscourseUnit(unit, frames, plan);
    const unitPlan: SurfacePlan = { ...plan, realizationFrames: frames, requiredTerms: unitTerms };
    const contextSymbols = uniqueStrings([
      mouthSubjectText(input),
      ...dialogueContinuityContextSymbols(input),
      ...sentences.map(sentence => sentence.text)
    ].filter(Boolean));
    const generationExtent = claimMouthGenerationWork(generationWorkBudget, unit.generationExtent);
    if (generationExtent === undefined) break;
    const generation = languageMemory.generate({
      state: input.languageMemory,
      targetLanguageProfile: input.languageProfile,
      contextSymbols,
      requiredTerms: unitTerms,
      semanticFrameIds: input.languageMemory.importedSemanticFrames.map(frame => frame.id).slice(0, 64),
      frames,
      generationExtent,
      styleProfileId: unit.targetStyleProfileId,
      registerVector: unit.registerVector,
      detailProfileId: unit.targetDetailProfileId
    });
    const generatedText = isImportSummary && unit.role === "caveat"
      ? importSummaryCaveatSurface(frames, generation.text)
      : isImportSummary
        ? preserveImportSummaryCoverage(generation.text, unitPlan, unit.role, mouthSourceSurfaces(input))
        : generation.text;
    if (!admissibleLearnedSurface(generatedText, generation) && !partiallyCoveringLearnedSurface(generatedText, generation)) continue;
    const preservation = semanticPreservation({ text: generatedText, plan: unitPlan, entailment: input.entailment });
    const sentence: SentenceCandidate = {
      unitId: unit.id,
      role: unit.role,
      text: generatedText,
      generation,
      coveredRequiredTerms: stringArrayFromJson(jsonRecord(generation.audit).requiredTermIdsCovered),
      coveredPropositionAtoms: stringArrayFromJson(jsonRecord(generation.audit).propositionAtomIdsCovered),
      importedPriorIds: generationImportedPriorIds(generation),
      orderUsage: generation.orderUsage,
      preservationScore: preservation.score,
      stopReason: generation.stoppedBy
    };
    if (admissibleLearnedSurface(generatedText, generation)) sentences.push(sentence);
    else partialSentences.push(sentence);
  }
  // Reaching part of the request is a reason to rank a surface below a complete one, never a reason to say nothing.
  const spokenSentences = sentences.length ? sentences : partialSentences;
  if (!spokenSentences.length) return uniqueSurfaceCandidates([
    ...creativeVariants,
    ...conversational
  ]);
  const assembly = assembleDiscourseSentences({ discoursePlan, sentences: spokenSentences, languageMemory: input.languageMemory });
  // Selection and emission must score the same string, so the candidate carries the delimiter repair the emitted surface gets.
  const tidiedAssembly = tidySurface(assembly.text);
  const assembledText = dominantConstructForce(plan.constructForces) === "ProgramConstruct" || hasStructuredSurfaceShape(tidiedAssembly)
    ? tidiedAssembly
    : repairSurfaceDelimiterBalance(tidiedAssembly);
  if (!assembledText.trim()) return uniqueSurfaceCandidates([
    ...creativeVariants,
    ...conversational
  ]);
  const generatedIds = uniqueStrings(spokenSentences.flatMap(sentence => sentence.importedPriorIds));
  const pieceIds = uniqueStrings([...generatedIds, ...priorPieces.filter(piece => assembledText.includes(piece.text)).map(piece => piece.id)]);
  // The aggregate generation record describes the emitted surface, so it aggregates only the
  // sentences the assembly actually joined into it. A sentence whose boundary join was unresolved
  // never reaches the surface; letting its generation (often cut at its extent) poison the
  // aggregate marks a complete emitted sentence as an unfinished generation.
  const joinedUnitIds = new Set(assembly.boundaryDecisions.map(decision => decision.toUnitId));
  const baseUnitId = assembly.boundaryDecisions[0]?.fromUnitId
    ?? discoursePlan.units.find(unit => spokenSentences.some(sentence => sentence.unitId === unit.id))?.id;
  const contributingSentences = spokenSentences.filter(sentence => sentence.unitId === baseUnitId || joinedUnitIds.has(sentence.unitId));
  const aggregateGeneration = aggregateLanguageGeneration(contributingSentences.length ? contributingSentences : spokenSentences, assembledText);
  return uniqueSurfaceCandidates([
    {
    id: "candidate:generated:0",
    style: "surface.path.generated",
    path: "generated",
    text: assembledText,
    evidenceIds: [...new Set(discoursePlan.units
      .flatMap(unit => unit.frameIds)
      .map(id => realizationFrameById.get(id))
      .filter((frame): frame is RealizationFrame => Boolean(frame))
      .flatMap(frame => frame.evidenceBinding?.evidenceId ? [frame.evidenceBinding.evidenceId] : []))],
    fit: clamp01(0.58 + mean(spokenSentences.map(sentence => sentence.generation.confidence)) * 0.42),
    importedPieceIds: pieceIds,
    generation: aggregateGeneration,
    discoursePlan,
    sentenceCandidates: spokenSentences,
    boundaryDecisions: assembly.boundaryDecisions
    },
    ...creativeVariants,
    // A frame assembly does not retire the conversational candidate; both compete on the same energy ranking.
    ...conversational
  ]);
}

export function semanticDirectEvidenceCandidate(
  state: SemanticAnswerConstructState,
  discoursePlan: DiscoursePlan,
  input: SpeakInput
): SurfaceCandidate | undefined {
  if (!state.certificationBoundary.externalFactCertification) return undefined;
  if (state.forceId !== "output.force.source_bound_answer" || state.boundaryId !== "output.force.source_bound") return undefined;
  const certifiedEvidenceIds = new Set(state.certificationBoundary.evidenceSpanIds);
  const certifiedSourceVersionIds = new Set(state.certificationBoundary.sourceVersionIds);
  if (!certifiedEvidenceIds.size || !certifiedSourceVersionIds.size) return undefined;
  const rows = uniquePriorBoundFacts(state.selectedFacts)
    .filter(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.sourceQuote)
    .filter(fact => fact.forceClass === "direct_evidence")
    .map(fact => {
      const evidenceIds = uniqueStrings((fact.evidenceIds ?? []).filter(id => certifiedEvidenceIds.has(id)));
      const sourceCertified = Boolean(fact.sourceVersionId && certifiedSourceVersionIds.has(fact.sourceVersionId));
      const surface = stripInternalSurfaceArtifacts(tidySurface(fact.object || fact.predicate));
      return {
        fact,
        evidenceIds,
        sourceCertified,
        surface: ensureSurfaceSentence(surface)
      };
    })
    .filter(row => row.evidenceIds.length > 0 && row.sourceCertified && admissibleMouthSurface(row.surface))
    .sort((left, right) => (
      semanticFactImportanceRank(left.fact.questionSlotImportance) - semanticFactImportanceRank(right.fact.questionSlotImportance)
      || (right.fact.questionSlotScore ?? 0) - (left.fact.questionSlotScore ?? 0)
      || right.fact.support - left.fact.support
      || compareSurfaceText(left.surface, right.surface)
    ));
  const selected: typeof rows = [];
  // This dedup check runs O(rows * selected) comparisons; featureSet(...,
  // 256) tokenizes and hashes the whole surface, so recomputing it fresh
  // for the same row/existing surface on every comparison (rather than
  // once per distinct surface) was needless repeated allocation.
  const surfaceFeatures = new Map<string, string[]>();
  const featuresFor = (surface: string): string[] => {
    let features = surfaceFeatures.get(surface);
    if (!features) {
      features = featureSet(surface, 256);
      surfaceFeatures.set(surface, features);
    }
    return features;
  };
  for (const row of rows) {
    if (selected.some(existing => (
      containsSurface(existing.surface, row.surface)
      || containsSurface(row.surface, existing.surface)
      || weightedJaccard(featuresFor(existing.surface), featuresFor(row.surface)) > 0.88
    ))) continue;
    selected.push(row);
    if (selected.length >= Math.max(1, Math.min(4, discoursePlan.units.length || 2))) break;
  }
  if (!selected.length) return undefined;
  // Source quotes certify their passages, not answerhood. Validate the complete plan
  // before binding all producers to it; different facts may answer different request parts.
  if (!input.evidence.some(span => selected.some(row => row.evidenceIds.includes(String(span.id)))
    && sourceQuoteCoversRequest(selected.map(row => row.surface), span, input))) return undefined;
  if (!sourceContentPlans.has(input)) sourceContentPlans.set(input, selected.map(row => sourceClaimForRealizedFact(row.fact, row.surface, row.evidenceIds, [],
    toJsonValue({ source: "semantic_source_content_plan", selectedFactKey: semanticFactKey(row.fact) }))));
  let text = "";
  let resolved: typeof selected = [];
  for (const attempt of [selected]) {
    const attemptSurfaces = attempt.map(row => row.surface);
    const licensedEvidenceIds = new Set(uniqueStrings(attempt.flatMap(row => row.evidenceIds)));
    const observedSourceSpan = exactObservedSourceSpan(
      input.evidence,
      [...licensedEvidenceIds],
      attemptSurfaces
    );
    const joined = renderOwnedCandidateAlternatives({
      derivations: [attemptSurfaces],
      surfaceSources: [
        ...mouthSourceSurfaces(input).filter(source => (
          (source.evidenceIds?.length ?? 0) > 0
          && source.evidenceIds!.every(id => licensedEvidenceIds.has(String(id)))
        )),
        ...(observedSourceSpan ? [observedSourceSpan] : [])
      ]
    });
    const attemptText = admissibleOwnedCandidateText(joined);
    const ownerEvidenceLicensed = attemptSurfaces.length <= 1 || Boolean(
      joined.owner?.evidenceIds.length
      && joined.owner.evidenceIds.every(id => licensedEvidenceIds.has(String(id)))
    );
    const surfaceAdmissible = ownerEvidenceLicensed && Boolean(attemptText) && admissibleMouthSurface(attemptText);
    const surfaceComplete = Boolean(attemptText) && structurallyCompleteSurface(attemptText);
    const argumentsPreserved = Boolean(attemptText) && factArgumentsIntactInSurface(attemptText, attempt.map(row => row.fact));
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.source_content.realization", label: "mouth.speak",
      counts: { facts: attempt.length, chars: attemptText.length },
      support: { realizationStatus: joined.status, ownerEvidenceLicensed, surfaceAdmissible, surfaceComplete, argumentsPreserved }
    });
    // Claim authority and surface quality are separate judgments (the
    // architecture's own doctrine). The CLAIMS here are already licensed:
    // every fact came from the graph with its own evidenceIds and
    // support. What must be checked is the SURFACE: structural
    // completeness (balanced quoting, no fragment-initial sentences,
    // terminal boundary) and argument integrity -- each fact's subject
    // and object must survive INTACT in the composed text, which is
    // exactly what the live stitching failures broke (`Leonard Nimoy as
    // Mr. "Where No Man."` lost the object "Mr. Spock" mid-title). A
    // verbatim-substring requirement here was wrong: it banned honest
    // composition along with the salad, collapsing the chatbot into a
    // quotation engine.
    if (surfaceAdmissible && surfaceComplete && argumentsPreserved) {
      text = attemptText;
      resolved = attempt;
      break;
    }
  }
  if (!text) return undefined;
  const evidenceIds = uniqueEvidenceIds(resolved.flatMap(row => row.evidenceIds.map(id => id as EvidenceId)));
  if (!evidenceIds.length || evidenceIds.some(id => !input.evidence.some(span => span.id === id && span.status === "promoted"))) return undefined;
  return {
    id: "candidate:generated:semantic-direct-evidence",
    style: "surface.path.generated.semantic_direct_evidence",
    path: "generated",
    text,
    evidenceIds,
    plannedClaims: resolved.map(row => sourceClaimForRealizedFact(row.fact, row.surface, row.evidenceIds, [],
      toJsonValue({ source: "semantic_direct_evidence", selectedFactKey: semanticFactKey(row.fact) }))),
    fit: clamp01(0.82 + mean(resolved.map(row => row.fact.support)) * 0.14),
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: [],
    audit: toJsonValue({
      schema: "scce.mouth.semantic_direct_evidence.v1",
      factKeys: resolved.map(row => semanticAnswerFactKey(row.fact)),
      evidenceIds: evidenceIds.map(String),
      sourceVersionIds: uniqueStrings(resolved.map(row => row.fact.sourceVersionId ?? "").filter(Boolean)),
      externalFactCertification: true
    })
  };
}

export function exactObservedSourceSpan(
  evidence: readonly EvidenceSpan[],
  admittedEvidenceIds: readonly string[],
  requiredSurfaces: readonly string[]
): SourceOwnedSurface & { evidenceIds: string[] } | undefined {
  const admitted = new Set(admittedEvidenceIds);
  const row = evidence
    .filter(span => admitted.has(String(span.id)) && span.status === "promoted")
    .map(span => ({ span, text: span.text || span.textPreview }))
    .filter(item =>
      item.text.trim().length > 0
      && requiredSurfaces.every(surface => containsSurface(item.text, surface)))
    .sort((left, right) =>
      left.text.length - right.text.length
      || String(left.span.id).localeCompare(String(right.span.id)))[0];
  if (!row) return undefined;
  return {
    id: String(row.span.id),
    lane: "evidence_span",
    text: row.text,
    evidenceIds: [String(row.span.id)],
    sourceVersionId: String(row.span.sourceVersionId)
  };
}

