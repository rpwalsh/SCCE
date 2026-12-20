// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type InsufficientSupportConstructState, type SemanticAnswerFact, arrayRecords, currentSourceBoundFactEvidenceOwners, insufficientSupportConstructState, invariantSymbols, jsonRecord, numberFromJson, semanticAnswerConstructState, semanticAnswerFactKey, semanticFactFromRealizationConstraints, stringArrayFromJson } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { containsSurface, isLikelySentenceBoundary, normalizeEvidenceSentence, normalizeSurfaceEcho, splitWhitespace, stripOuterSurfaceBoundary, tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";
import { deriveClosedClassWords } from "./closed-class-words.js";
import { selectClarificationQuestion } from "./clarification-question.js";


import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { endsWithUnicodeQuestionMark, isLearnedPriorEvidence, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";
import type { CandidateSurface } from "./candidate.js";
import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";



import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";



import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { explainSurfaceEnergy, rankBySurfaceEnergy, scoreSurfaceEnergy, type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { languageMemorySourceSurfaces, type LanguageGenerationResult, type LanguageMemoryRuntime, type LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { boundaryFormsForKind, isInlineBoundary, isTerminalBoundary, type BoundaryProfile } from "./control-plane-profiles.js";
import { clamp01, featureSet, mean, toJsonValue, weightedJaccard } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces } from "./mouth-counterexample.js";

import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, splitSurfaceSentences as splitUnicodeSurfaceSentences } from "./surface-linguistics.js";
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

import { calibrated } from "./calibrations/prod-calibrations.js";
/** Split from mouth.ts (item 75): mouth-assembly. mouth.ts holds createMouth and the facade re-exports. */
import { admissibleLearnedSurface, admissibleMouthSurface, boundarySurfaceFromRuntime, discourseOwnsSourceExcerpt, dominantConstructForce, evidenceForceClass, exactSourceExcerptOwners, looksLikeInternalDiagnosticCode, mouthClosedClass, mouthCoverageUnits, mouthEchoQuestionText, mouthLanguageClosedClass, preserveSurfaceExtent, semanticPreservation } from "./mouth-admission.js";
import { DEFAULT_FACTUAL_SURFACE_EXTENT, DiscourseAssembly, ImportedSurfacePiece, LicensedContentPlan, MouthGenerationWorkBudget, SentenceCandidate, SurfaceCandidate, claimMouthGenerationWork, counterexampleContentPlans, sourceContentPlans } from "./mouth-candidate-types.js";
import { joinWordTokens } from "./mouth-conversation.js";
import { dialogueContinuityContextSymbols } from "./mouth-creative.js";
import { ProofGateVerdict, proofGateVerdict } from "./mouth-plan.js";
import { learnedConstructionAuthoredSurface, learnedProfileAcceptsSurface, planTargetsLanguageProfile, profileInHydratedScope } from "./mouth-producers.js";
import { learnedPriorRequiredFacts, selectedSourceContentPlans, sentenceBoundaryForInput, verifiedEntailmentPlans } from "./mouth-repair.js";

export function rhetoricalLatticeCandidateFromFrames(
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  languageMemory: LanguageMemoryRuntime,
  priorPieces: readonly ImportedSurfacePiece[],
  generationWorkBudget: MouthGenerationWorkBudget
): SurfaceCandidate | undefined {
  const state = semanticAnswerConstructState(input.construct);
  if (state && learnedPriorRequiredFacts(state).some(fact => fact.forceClass === "direct_evidence"
    && currentSourceBoundFactEvidenceOwners(state, fact, input.evidence).length === 0)) return undefined;
  const frames = plan.realizationFrames.filter(frame => semanticFactFromRealizationConstraints(frame.realizationConstraints));
  if (!frames.length) return undefined;
  const contextSymbols = uniqueStrings([
    input.entailment.claim.text,
    semanticAnswerConstructState(input.construct)?.selectedSubject ?? "",
    ...dialogueContinuityContextSymbols(input),
    ...frames.flatMap(frame => frame.propositionAtoms.map(atom => atom.text))
  ].filter(Boolean));
  const generationExtent = claimMouthGenerationWork(
    generationWorkBudget,
    Math.max(56, Math.min(192, discoursePlan.units.reduce((sum, unit) => sum + unit.generationExtent, 0) || 96))
  );
  if (generationExtent === undefined) return undefined;
  const generation = languageMemory.generate({
    state: input.languageMemory,
    targetLanguageProfile: input.languageProfile,
    contextSymbols,
    requiredTerms: [],
    semanticFrameIds: input.languageMemory.importedSemanticFrames.map(frame => frame.id).slice(0, 64),
    frames,
    generationExtent,
    styleProfileId: discoursePlan.targetStyleProfileId,
    registerVector: discoursePlan.registerVector,
    detailProfileId: discoursePlan.targetDetailProfileId
  });
  const learnedText = admissibleLearnedSurface(generation.text, generation) ? tidySurface(generation.text) : "";
  const text = learnedText;
  if (!text) return undefined;
  const evidenceIds = uniqueEvidenceIds(frames.flatMap(frame => frame.evidenceBinding?.evidenceId ? [frame.evidenceBinding.evidenceId] : []));
  const pieceIds = uniqueStrings([
    ...generationImportedPriorIds(generation),
    ...priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).map(piece => piece.id)
  ]);
  return {
    id: "candidate:generated:rhetorical-lattice",
    style: "surface.path.generated.rhetorical_sentence_lattice",
    path: "generated",
    text,
    evidenceIds,
    fit: clamp01(0.68 + generation.confidence * 0.24 + (generation.discourse.discourseScore ?? 0) * 0.08),
    importedPieceIds: pieceIds,
    generation,
    discoursePlan,
    sentenceCandidates: [{
      unitId: "disc:rhetorical-lattice",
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

export function preserveImportSummaryCoverage(
  text: string,
  plan: SurfacePlan,
  role: DiscourseUnitRole,
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  if (role !== "answer") return text;
  const summary = plan.orderedPoints.find(point => point.force === "underdetermined" && point.role === "answer")?.proposition ?? plan.orderedPoints[0]?.proposition ?? "";
  if (!summary.trim()) return text;
  const clean = tidySurface(text);
  if (!clean) return summary;
  const summaryHead = splitWhitespace(summary)[0] ?? "";
  const requiredNumbers = uniqueStrings(plan.orderedPoints.flatMap(point => invariantSymbols(point.proposition)).filter(symbol => symbol.kind === "number").map(symbol => symbol.text));
  const missingNumbers = requiredNumbers.filter(number => !clean.includes(number));
  if (summaryHead && clean.includes(summaryHead) && !containsSurface(clean, summary)) return summary;
  if (!missingNumbers.length) return clean;
  if (containsSurface(summary, clean) || weightedJaccard(featureSet(clean, 256), featureSet(summary, 256)) > 0.55) return summary;
  if (containsSurface(text, summary)) return text;
  return renderDiscourseUnitBoundary(
    clean,
    summary,
    "sentence",
    sentenceBoundaryForInput(plan),
    surfaceSources
  );
}

export function importSummaryCaveatSurface(frames: readonly RealizationFrame[], generatedText: string): string {
  return frames.find(frame => frame.caveat?.reason)?.caveat?.reason ?? generatedText;
}

export function governedActionPreviewCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
  const candidate = input.selectedCandidate;
  const surface = governedActionPreviewSurface(candidate);
  if (!candidate || !surface) return undefined;
  const audit = jsonRecord(candidate.audit);
  return {
    id: "candidate:generated:governed-action-preview",
    style: "surface.path.generated.governed_action_preview",
    path: "generated",
    text: surface,
    evidenceIds: candidate.evidenceIds,
    fit: 0.98,
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: [],
    exactSurface: true,
    audit: toJsonValue({ selectedCandidateId: candidate.id, source: "capability.plan", planId: audit.planId, capabilityId: audit.capabilityId })
  };
}

export function governedActionPreviewSurface(candidate: CandidateSurface | undefined): string | undefined {
  if (candidate?.kind !== "action-preview" || !candidate.boundaries.includes("action-plan-not-executed")) return undefined;
  const audit = jsonRecord(candidate.audit);
  const permission = jsonRecord(audit.permission);
  const planId = stringFrom(audit.planId);
  const capabilityId = stringFrom(audit.capabilityId);
  const phase = stringFrom(audit.phase);
  if (audit.source !== "capability.plan"
    || audit.status !== "planned"
    || audit.executionState !== "not_executed"
    || audit.actionReceiptId !== null
    || !planId
    || !capabilityId
    || !phase
    || !["read", "prepare", "commit"].includes(phase)
    || permission.dryRun !== true
    || !admissibleMouthSurface(candidate.answer)) return undefined;
  const document = jsonObjectSurface(candidate.answer);
  if (!document
    || document.artifactKind !== "action-preview"
    || document.planId !== planId
    || document.capabilityId !== capabilityId
    || document.phase !== phase
    || document.executionState !== "not_executed"
    || (document.status !== undefined && document.status !== "planned")
    || (document.actionReceiptId !== undefined && document.actionReceiptId !== null)) return undefined;
  if (document.permission !== undefined && jsonRecord(document.permission).dryRun !== true) return undefined;
  return candidate.answer;
}

export function jsonObjectSurface(surface: string): Record<string, JsonValue> | undefined {
  const clean = surface.trim();
  if (!clean) return undefined;
  const fenced = /^```json[\t ]*\r?\n([\s\S]*?)\r?\n```$/iu.exec(clean);
  const payload = fenced?.[1] ?? clean;
  if (!fenced && clean.startsWith("```")) return undefined;
  try {
    const parsed = JSON.parse(payload) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, JsonValue>
      : undefined;
  } catch {
    return undefined;
  }
}

export function constructAnchoredCandidate(plan: SurfacePlan, discoursePlan: DiscoursePlan, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[]): SurfaceCandidate | undefined {
  void priorPieces;
  const selectedKind = input.selectedCandidate?.kind;
  const programAuthorityCandidate = input.requestedAuthority === "program"
    && (selectedKind === "program-proposal" || selectedKind === "workspace-proposal");
  if (!programAuthorityCandidate && !programPlanSurfaceAvailable(plan) && !isWorkspaceKernelSpeakInput(input)) return undefined;
  const workspacePlanSurface = selectedWorkspacePlanSurface(input.selectedCandidate);
  if (workspacePlanSurface) {
    return {
      id: "candidate:generated:construct-anchored",
      style: "surface.path.generated.construct_anchored.workspace_plan",
      path: "generated",
      text: workspacePlanSurface,
      evidenceIds: input.selectedCandidate?.evidenceIds ?? [],
      fit: 0.98,
      importedPieceIds: [],
      discoursePlan,
      boundaryDecisions: [],
      exactSurface: true,
      audit: toJsonValue({ selectedCandidateId: input.selectedCandidate?.id ?? null, source: "workspace.patch_transaction_plan" })
    };
  }
  const points = plan.orderedPoints.filter(point => point.proposition.trim() && programOrArtifactSurfacePoint(point));
  const requestPathAnchors = invariantSymbols(input.entailment.claim.text)
    .filter(symbol => symbol.kind === "symbol" && (symbol.text.includes("/") || symbol.text.includes("\\")))
    .map(symbol => stripOuterSurfaceBoundary(symbol.text))
    .filter(Boolean);
  const requestFeatures = featureSet(input.entailment.claim.text, 256);
  const sourceRow = requestPathAnchors.length
    ? input.evidence
      .map(span => ({
        span,
        text: normalizeEvidenceSentence(span.text || span.textPreview || ""),
        fit: weightedJaccard(requestFeatures, featureSet(span.text || span.textPreview || "", 256))
      }))
      .filter(row => row.text && requestPathAnchors.some(anchor => containsSurface(row.text, anchor)) && admissibleMouthSurface(row.text))
      .sort((left, right) => right.fit - left.fit || right.span.alpha - left.span.alpha || String(left.span.id).localeCompare(String(right.span.id)))[0]
    : undefined;
  const pointText = ownedSentenceSurface(
    uniqueStrings(points.map(point => tidySurface(point.proposition))).slice(0, 6),
    mouthSourceSurfaces(input)
  );
  const text = sourceRow ? preserveSurfaceExtent(sourceRow.text, input.maxLength ?? 1200) : pointText;
  if (!admissibleMouthSurface(text)) return undefined;
  return {
    id: "candidate:generated:construct-anchored",
    style: "surface.path.generated.construct_anchored",
    path: "generated",
    text,
    evidenceIds: sourceRow ? [sourceRow.span.id] : uniqueEvidenceIds(points.flatMap(point => point.evidenceIds)),
    fit: 0.88,
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: []
  };
}

export function selectedWorkspacePlanSurface(candidate: CandidateSurface | undefined): string | undefined {
  if (candidate?.kind !== "workspace-proposal") return undefined;
  if (!candidate.boundaries.includes("workspace-plan-not-authorized") || !candidate.boundaries.includes("workspace-plan-not-executed")) return undefined;
  const audit = jsonRecord(candidate.audit);
  if (audit.source !== "workspace.patch_transaction_plan"
    || audit.authorizationGranted !== false
    || audit.executionState !== "not_executed"
    || typeof audit.planHash !== "string"
    || !Array.isArray(audit.operations)) return undefined;
  return admissibleMouthSurface(candidate.answer) ? candidate.answer : undefined;
}

/** A plan whose dominant force is a program and which holds program/artifact points can speak them; upstream routing does not decide that. */
export function programPlanSurfaceAvailable(plan: SurfacePlan): boolean {
  return dominantConstructForce(plan.constructForces) === "ProgramConstruct"
    && plan.orderedPoints.some(point => point.proposition.trim() && programOrArtifactSurfacePoint(point));
}

export function programOrArtifactSurfacePoint(point: SurfacePoint): boolean {
  const constraints = jsonRecord(point.realizationConstraints);
  return constraints.constructForce === "ProgramConstruct"
    || typeof constraints.artifactId === "string"
    || typeof constraints.programSurface === "object" && constraints.programSurface !== null;
}

export function supportBoundaryCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntime,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const supportState = insufficientSupportConstructState(input.construct);
  const importedLanguagePriorCount = input.languageMemory.importedLanguagePriorCount || numberFromJson(jsonRecord(input.brainMarker).importedLanguagePriorCount);
  const unanchoredImportedPrior = input.evidence.length === 0 && input.entailment.evidenceIds.length === 0 && importedLanguagePriorCount > 0;
  const verdict = proofGateVerdict(input.entailment) ?? (input.entailment.semanticVerdict === "contradicted"
    ? "contradicted" : supportState || unanchoredImportedPrior ? "insufficient_evidence" : undefined);
  if (verdict !== "contradicted" && verdict !== "source_bound_only") return undefined;
  // The source-bound boundary surface is the proof gate's veto made
  // speakable; it belongs to the grounded posture. In the generative
  // posture a source_bound_only verdict labels the regular answer
  // instead of replacing it. A contradicted verdict keeps its
  // counterexample candidate in every posture -- surfacing the
  // contradiction is content, not certification.
  if (verdict === "source_bound_only" && input.proofPosture !== "grounded") return undefined;
  if (verdict === "source_bound_only") {
    const text = supportBoundarySurfaceFromRuntime(input, verdict);
    if (!text) return undefined;
    return {
      id: "candidate:generated:proof-boundary",
      style: "surface.path.generated.proof_boundary",
      path: "generated",
      text,
      evidenceIds: [],
      fit: 0.84,
      importedPieceIds: [],
      discoursePlan,
      boundaryDecisions: []
    };
  }
  if (!planTargetsLanguageProfile(plan, input.languageProfile, input.languageMemory)) return undefined;
  const realized = realizeCounterexampleSurfaces({ entailment: input.entailment, evidence: input.evidence, hasher,
    bundles: input.languageMemory.importedConstructionBundles.filter(bundle =>
      profileInHydratedScope(bundle.sourceProfileId, input.languageProfile, input.languageMemory)
      && profileInHydratedScope(bundle.targetProfileId, input.languageProfile, input.languageMemory)) })
    .map(row => {
      const authored = learnedConstructionAuthoredSurface(row.realization, row.construction, row.bundle, input, plan);
      return { ...row, text: authored.text, formLiterals: [...authored.formLiterals] };
    })
    .filter(row => admissibleMouthSurface(row.text) && learnedProfileAcceptsSurface(input.languageProfile, row.text)
      && (!input.maxLength || [...row.text].length <= input.maxLength))
    .map(row => ({ row, score: languageMemory.score({ state: input.languageMemory, text: row.text, contextText: input.entailment.claim.text }).fit }))
    .sort((left, right) => right.score - left.score || right.row.support - left.row.support || left.row.id.localeCompare(right.row.id))[0]?.row;
  if (!realized) return undefined;
  counterexampleContentPlans.set(input, realized);
  return {
    id: "candidate:generated:proof-boundary",
    style: "surface.path.generated.proof_boundary",
    path: "generated",
    text: realized.text,
    evidenceIds: realized.evidenceIds,
    fit: realized.support,
    importedPieceIds: realized.importedPieceIds,
    constructionFormLiterals: realized.formLiterals,
    exactSurface: true,
    discoursePlan,
    boundaryDecisions: []
  };
}

/** An unsupported turn still names what it was about: the runtime's own boundary, else the request's focus, else the
 *  claim's own anchors. Returning nothing here is what produced a bare refusal with no subject. */
export function supportBoundarySurfaceFromRuntime(input: SpeakInput, verdict: ProofGateVerdict): string {
  const claimText = normalizeEvidenceSentence(input.entailment.claim.text);
  const runtimeBoundary = boundarySurfaceFromRuntime(input.entailment, input.evidence, verdict);
  const admissible = (value: string): boolean =>
    Boolean(value) && !containsSurface(value, claimText) && !looksLikeInternalDiagnosticCode(value.toLocaleLowerCase());
  if (admissible(runtimeBoundary)) return runtimeBoundary;
  const supportState = insufficientSupportConstructState(input.construct);
  const focus = supportState ? ensureSurfaceSentence(insufficientSupportFocus(supportState)) : "";
  if (admissible(focus)) return focus;
  const anchor = claimAnchorBoundarySurface(claimText);
  return admissible(anchor) ? anchor : "";
}

export function claimAnchorBoundarySurface(claimText: string): string {
  const units = splitWhitespace(claimText)
    .map(stripOuterSurfaceBoundary)
    .filter(Boolean);
  const searchUnits = claimText.includes("?") ? units.slice(1) : units;
  const spans: string[][] = [];
  let current: string[] = [];
  for (const unit of searchUnits) {
    if (orthographicAnchorUnit(unit)) current.push(unit);
    else if (current.length) {
      spans.push(current);
      current = [];
    }
  }
  if (current.length) spans.push(current);
  const selected = spans
    .filter(span => span.join("").length >= 3)
    .sort((left, right) => right.length - left.length || right.join(" ").length - left.join(" ").length)[0];
  return selected ? ensureSurfaceSentence(joinWordTokens(selected)) : "";
}

export function orthographicAnchorUnit(unit: string): boolean {
  if (!unit) return false;
  if (/^\p{N}+$/u.test(unit)) return false;
  return hasUppercaseLetter(unit) || hasUncasedNonLatinLetter(unit);
}

export function stripPossessiveSurfaceSuffix(unit: string): string {
  if (unit.length <= 2) return unit;
  const last = unit[unit.length - 1] ?? "";
  const previous = unit[unit.length - 2] ?? "";
  if ((previous === "'" || previous === "’") && (last === "s" || last === "S")) return unit.slice(0, -2);
  return unit;
}

export function isWorkspaceKernelSpeakInput(input: SpeakInput): boolean {
  return input.construct.nodes.some(node => node.id === "workspace.kernel.answer" || jsonRecord(node.metadata).schema === "scce.workspace_kernel.answer.v1");
}

export function anchoredTextForFrames(
  unit: DiscourseUnit,
  frames: readonly RealizationFrame[],
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  const atoms = frames.flatMap(frame => frame.propositionAtoms);
  const proofBoundarySurface = frames.some(frame => frame.force === "underdetermined" || frame.force === "contradicted");
  const preferredKinds: PropositionAtom["kind"][] =
    unit.role === "caveat" ? ["caveat", "claim", "surface"] :
      unit.role === "instruction" ? ["program", "claim", "surface"] :
        unit.role === "example" || unit.role === "artifact_summary" ? ["artifact", "program", "claim", "surface"] :
          ["claim", "program", "artifact", "surface"];
  const primary = preferredKinds
    .flatMap(kind => atoms.filter(atom => atom.kind === kind))
    .sort((left, right) => right.weight - left.weight || left.text.length - right.text.length)[0];
  let text = normalizeEvidenceSentence(primary?.text ?? frames[0]?.propositionAtoms[0]?.text ?? "");
  const requiredTerms = uniqueSurfaceTerms(frames.flatMap(frame => frame.requiredTerms))
    .filter(term => (!proofBoundarySurface && term.weight >= 0.82) || term.source === "language-memory" || term.source === "correction")
    .map(term => term.text)
    .filter(term => !containsSurface(text, term))
    .slice(0, 8);
  if (requiredTerms.length && text.length <= 420) {
    const extended = renderOwnedCandidateAlternatives({
      derivations: [[text, ...requiredTerms]],
      surfaceSources
    });
    if (extended.status !== "unresolved") {
      text = normalizeEvidenceSentence(extended.text);
    }
  }
  return text;
}

export function assembleAnchoredSurfaces(input: { discoursePlan: DiscoursePlan; surfaces: readonly { unit: DiscourseUnit; text: string }[]; languageMemory: LanguageMemoryRuntimeState }): DiscourseAssembly {
  const surfaceByUnitId = new Map<string, { unit: DiscourseUnit; text: string }>();
  for (const surface of input.surfaces) {
    if (!surfaceByUnitId.has(surface.unit.id)) surfaceByUnitId.set(surface.unit.id, surface);
  }
  const ordered = input.discoursePlan.units
    .map(unit => ({ unit, surface: surfaceByUnitId.get(unit.id) }))
    .filter((row): row is { unit: DiscourseUnit; surface: { unit: DiscourseUnit; text: string } } => Boolean(row.surface));
  if (!ordered.length) return { text: "", boundaryDecisions: [] };
  let text = tidySurface(ordered[0]!.surface.text);
  const decisions: DiscourseAssembly["boundaryDecisions"] = [];
  const usedBoundaries: string[] = [];
  for (let index = 1; index < ordered.length; index++) {
    const left = ordered[index - 1]!;
    const right = ordered[index]!;
    const decision = chooseDiscourseUnitBoundary({
      left: left.unit,
      right: right.unit,
      previousBoundaries: usedBoundaries,
      languageMemory: input.languageMemory,
      boundaryProfile: input.discoursePlan.boundaryProfile
    });
    const joined = realizeDiscourseUnitBoundary(
      text,
      right.surface.text,
      decision.kind,
      decision.text,
      languageMemorySourceSurfaces(input.languageMemory),
      {
        constructionId: input.discoursePlan.id,
        discourseStateId: `${left.unit.role}\u001f${right.unit.role}`,
        derivationShapeId: `${decision.kind}\u001f${input.discoursePlan.units.length}`
      }
    );
    if (joined.status === "unresolved") continue;
    usedBoundaries.push(decision.text);
    text = joined.text;
    decisions.push({
      fromUnitId: left.unit.id,
      toUnitId: right.unit.id,
      kind: decision.kind,
      text: decision.text,
      source: decision.source,
      boundarySource: decision.boundarySource,
      repeatedBoundaryPenalty: decision.repeatedBoundaryPenalty
    });
  }
  return { text: tidySurface(text), boundaryDecisions: decisions };
}

export function framesForDiscourseUnit(unit: DiscourseUnit, realizationFrameById: ReadonlyMap<string, RealizationFrame>): RealizationFrame[] {
  const frames = unit.frameIds.map(id => realizationFrameById.get(id)).filter((frame): frame is RealizationFrame => Boolean(frame));
  if (unit.role !== "caveat") return frames;
  return frames.map(frame => {
    const caveatText = frame.caveat?.reason;
    if (!caveatText) return frame;
    const caveatAtom = frame.propositionAtoms.find(atom => atom.kind === "caveat") ?? {
      id: `atom:${hash32(`${frame.id}:caveat:${caveatText}`).toString(16)}`,
      text: caveatText,
      kind: "caveat" as const,
      source: frame.pointId,
      weight: 0.96,
      evidenceIds: frame.evidenceBinding?.evidenceId ? [frame.evidenceBinding.evidenceId] : []
    };
    return {
      ...frame,
      role: "caveat" as const,
      propositionAtoms: [caveatAtom],
      requiredTerms: uniqueSurfaceTerms([
        ...frame.requiredTerms,
        { id: `surface.term:${hash32(caveatText).toString(16)}`, text: caveatText, source: "construct", weight: 0.96 }
      ])
    };
  });
}

export function requiredTermsForDiscourseUnit(unit: DiscourseUnit, frames: readonly RealizationFrame[], plan: SurfacePlan): SurfaceTerm[] {
  if (frames.some(frame => semanticFactFromRealizationConstraints(frame.realizationConstraints))) {
    return [];
  }
  const terms = [...frames.flatMap(frame => frame.requiredTerms), ...plan.requiredTerms.filter(term => term.weight >= 0.82)];
  if (unit.role === "caveat") {
    for (const frame of frames) {
      const caveatText = frame.caveat?.reason;
      if (caveatText) terms.push({ id: `surface.term:${hash32(caveatText).toString(16)}`, text: caveatText, source: "construct", weight: 0.96 });
    }
  }
  return uniqueSurfaceTerms(terms);
}

export function generationImportedPriorIds(generation: LanguageGenerationResult): string[] {
  return uniqueStrings([
    ...generation.importedLanguageUnitIdsUsed,
    ...generation.importedPhrasePatternIdsUsed,
    ...generation.importedObservationIdsUsed,
    ...generation.importedSemanticFrameIdsUsed,
    ...generation.importedNgramModelIdsUsed
  ]);
}

export function aggregateLanguageGeneration(sentences: readonly SentenceCandidate[], text: string): LanguageGenerationResult | undefined {
  const first = sentences[0]?.generation;
  if (!first) return undefined;
  const generations = sentences.map(sentence => sentence.generation);
  const audits = generations.map(generation => jsonRecord(generation.audit));
  return {
    ...first,
    text,
    symbols: generations.flatMap(generation => generation.symbols),
    phrasesUsed: uniqueStrings(generations.flatMap(generation => generation.phrasesUsed)),
    importedNgramModelIdsUsed: uniqueStrings(generations.flatMap(generation => generation.importedNgramModelIdsUsed)),
    importedObservationIdsUsed: uniqueStrings(generations.flatMap(generation => generation.importedObservationIdsUsed)),
    importedLanguageUnitIdsUsed: uniqueStrings(generations.flatMap(generation => generation.importedLanguageUnitIdsUsed)),
    importedPhrasePatternIdsUsed: uniqueStrings(generations.flatMap(generation => generation.importedPhrasePatternIdsUsed)),
    importedSemanticFrameIdsUsed: uniqueStrings(generations.flatMap(generation => generation.importedSemanticFrameIdsUsed)),
    orderUsage: generations.flatMap(generation => generation.orderUsage),
    averageInformation: mean(generations.map(generation => generation.averageInformation)),
    confidence: mean(generations.map(generation => generation.confidence)),
    stoppedBy: generations.some(generation => generation.stoppedBy === "generation_extent")
      ? "generation_extent"
      : generations.some(generation => generation.stoppedBy === "source_exhausted")
        ? "source_exhausted"
        : first.stoppedBy,
    audit: toJsonValue({
      ...jsonRecord(first.audit),
      source: "mouth.generated-selection.aggregate-language-generation",
      generatedSentenceCount: sentences.length,
      generatedSentences: sentences.map(sentence => ({
        unitId: sentence.unitId,
        role: sentence.role,
        stopReason: sentence.stopReason,
        preservationScore: sentence.preservationScore,
        importedPriorIds: sentence.importedPriorIds
      })),
      sentenceGenerationAudits: audits,
      semanticFactMaterialsUsed: audits.flatMap(audit => arrayRecords(audit.semanticFactMaterialsUsed)),
      answerRoleAssignments: audits.flatMap(audit => arrayRecords(audit.answerRoleAssignments)),
      selectedPieces: audits.flatMap(audit => arrayRecords(audit.selectedPieces)),
      demotedFacts: audits.flatMap(audit => arrayRecords(audit.demotedFacts)),
      requiredTermIdsCovered: uniqueStrings(audits.flatMap(audit => stringArrayFromJson(audit.requiredTermIdsCovered))),
      propositionAtomIdsCovered: uniqueStrings(audits.flatMap(audit => stringArrayFromJson(audit.propositionAtomIdsCovered))),
      warnings: uniqueStrings(audits.flatMap(audit => stringArrayFromJson(audit.warnings)))
    })
  };
}

export function arrayLength(value: JsonValue | undefined): number {
  return Array.isArray(value) ? value.length : 0;
}

export function countRecord(value: JsonValue | undefined): Record<string, number> {
  const record = jsonRecord(value);
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(record)) {
    const count = numberFromJson(raw);
    if (count > 0) out[key] = count;
  }
  return out;
}

export function countWarningsWithPrefix(runs: readonly Record<string, JsonValue>[], prefix: string): number {
  const normalizedPrefix = prefix.toLocaleLowerCase();
  let count = 0;
  for (const run of runs) {
    for (const warning of stringArrayFromJson(run.warnings)) {
      if (warning.toLocaleLowerCase().startsWith(normalizedPrefix)) count++;
    }
  }
  return count;
}

export function sumNumbers(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function mergeCounts(records: readonly Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const record of records) for (const [key, value] of Object.entries(record)) out[key] = (out[key] ?? 0) + value;
  return out;
}

export function uniqueSurfaceTerms(terms: readonly SurfaceTerm[]): SurfaceTerm[] {
  const byId = new Map<string, SurfaceTerm>();
  for (const term of terms) {
    const existing = byId.get(term.id);
    if (!existing || term.weight > existing.weight) byId.set(term.id, term);
  }
  return [...byId.values()].sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text)).slice(0, 32);
}

export function assembleDiscourseSentences(input: { discoursePlan: DiscoursePlan; sentences: readonly SentenceCandidate[]; languageMemory: LanguageMemoryRuntimeState }): DiscourseAssembly {
  const byUnit = new Map(input.sentences.map(sentence => [sentence.unitId, sentence]));
  const ordered = input.discoursePlan.units.map(unit => ({ unit, sentence: byUnit.get(unit.id) })).filter((row): row is { unit: DiscourseUnit; sentence: SentenceCandidate } => Boolean(row.sentence));
  if (!ordered.length) return { text: "", boundaryDecisions: [] };
  let text = tidySurface(ordered[0]!.sentence.text);
  const decisions: DiscourseAssembly["boundaryDecisions"] = [];
  const usedBoundaries: string[] = [];
  for (let index = 1; index < ordered.length; index++) {
    const left = ordered[index - 1]!;
    const right = ordered[index]!;
    const decision = chooseDiscourseUnitBoundary({
      left: left.unit,
      right: right.unit,
      previousBoundaries: usedBoundaries,
      languageMemory: input.languageMemory,
      boundaryProfile: input.discoursePlan.boundaryProfile
    });
    const joined = realizeDiscourseUnitBoundary(
      text,
      right.sentence.text,
      decision.kind,
      decision.text,
      languageMemorySourceSurfaces(input.languageMemory),
      {
        constructionId: input.discoursePlan.id,
        discourseStateId: `${left.unit.role}\u001f${right.unit.role}`,
        derivationShapeId: `${decision.kind}\u001f${input.discoursePlan.units.length}`
      }
    );
    if (joined.status === "unresolved") continue;
    usedBoundaries.push(decision.text);
    text = joined.text;
    decisions.push({
      fromUnitId: left.unit.id,
      toUnitId: right.unit.id,
      kind: decision.kind,
      text: decision.text,
      source: decision.source,
      boundarySource: decision.boundarySource,
      repeatedBoundaryPenalty: decision.repeatedBoundaryPenalty
    });
  }
  return { text: tidySurface(text), boundaryDecisions: decisions };
}

export function chooseDiscourseUnitBoundary(input: {
  left: DiscourseUnit;
  right: DiscourseUnit;
  previousBoundaries: readonly string[];
  languageMemory: LanguageMemoryRuntimeState;
  boundaryProfile: BoundaryProfile;
}): { kind: DiscourseBoundaryKind; text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; repeatedBoundaryPenalty: number } {
  const sentenceKind = input.right.boundaryBefore === "sentence" || input.right.role === "caveat" || input.right.role === "example" || input.right.role === "artifact_summary";
  const candidates = discourseTransitionCandidates(input.languageMemory, sentenceKind, input.boundaryProfile);
  const structural = sentenceKind ? sentenceBoundaryFor(input.languageMemory, input.boundaryProfile) : inlineBoundaryFor(input.languageMemory, input.boundaryProfile);
  const all = [...candidates, structural];
  const ranked = all
    .map(candidate => {
      const repeated = input.previousBoundaries.filter(boundary => boundary === candidate.text).length;
      const repeatedBoundaryPenalty = repeated ? Math.min(0.7, repeated * input.boundaryProfile.repeatedBoundaryPenalty) : 0;
      const roleFit = boundaryRoleFit(candidate.text, input.left.role, input.right.role, sentenceKind, input.boundaryProfile);
      return { ...candidate, repeatedBoundaryPenalty, score: clamp01(candidate.support * 0.5 + roleFit * 0.38 + (sentenceKind ? 0.12 : 0.06) - repeatedBoundaryPenalty) };
    })
    .sort((a, b) => b.score - a.score || a.text.localeCompare(b.text));
  const selected = ranked[0] ?? { ...structural, repeatedBoundaryPenalty: 0 };
  return {
    kind: sentenceKind ? "sentence" : "within_sentence",
    text: selected.text,
    source: selected.source,
    boundarySource: selected.boundarySource,
    repeatedBoundaryPenalty: selected.repeatedBoundaryPenalty ?? 0
  };
}

export function discourseTransitionCandidates(state: LanguageMemoryRuntimeState, sentenceKind: boolean, profile: BoundaryProfile): Array<{ text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number; repeatedBoundaryPenalty?: number }> {
  const out: Array<{ text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number }> = [];
  const add = (text: string, source: string, support: number) => {
    const clean = tidySurface(text);
    if (!clean) return;
    if (sentenceKind && isInlineBoundary(profile, clean)) return;
    if (!sentenceKind && isTerminalBoundary(profile, clean)) return;
    out.push({ text: clean, source, boundarySource: "learned_prior", support: clamp01(support) });
  };
  for (const pattern of state.importedPatterns.slice(0, 256)) {
    for (const value of transitionStringsFromJson(pattern.patternJson)) add(value, `language_pattern:${pattern.id}`, pattern.support);
  }
  for (const unit of state.importedUnits.slice(0, 256)) {
    for (const value of transitionStringsFromJson(unit.metadata)) add(value, `language_unit:${unit.id}`, unit.alpha);
  }
  const seen = new Map<string, { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number }>();
  for (const candidate of out) {
    const existing = seen.get(candidate.text);
    if (!existing || candidate.support > existing.support) seen.set(candidate.text, candidate);
  }
  return [...seen.values()].sort((a, b) => b.support - a.support || a.text.localeCompare(b.text)).slice(0, 12);
}

export function transitionStringsFromJson(value: JsonValue | undefined): string[] {
  const out: string[] = [];
  const visit = (node: JsonValue | undefined, keyPath: readonly string[], depth: number) => {
    if (depth > 5 || out.length >= 96) return;
    if (typeof node === "string") {
      if (keyPath.some(isTransitionMetadataKey)) out.push(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const child of node) visit(child, keyPath, depth + 1);
      return;
    }
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    for (const [key, child] of Object.entries(node)) visit(child, [...keyPath, key], depth + 1);
  };
  visit(value, [], 0);
  return [...new Set(out)].slice(0, 32);
}

export function isTransitionMetadataKey(key: string): boolean {
  const normalized = key.toLocaleLowerCase();
  return normalized.includes("boundary") || normalized.includes("separator") || normalized.includes("connector") || normalized.includes("transition") || normalized.includes("joiner") || normalized.includes("cadence");
}

export function sentenceBoundaryFor(state: LanguageMemoryRuntimeState, profile: BoundaryProfile): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } {
  const observed = punctuationObservation(state, boundaryFormsForKind(profile, "sentence"));
  if (observed) return observed;
  const form = boundaryFormsForKind(profile, "sentence")[0] ?? "";
  return { text: form, source: profile.id, boundarySource: profile.boundarySource, support: profile.profileBoundaryWeight };
}

export function inlineBoundaryFor(state: LanguageMemoryRuntimeState, profile: BoundaryProfile): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } {
  const observed = punctuationObservation(state, boundaryFormsForKind(profile, "inline"));
  if (observed) return observed;
  const form = boundaryFormsForKind(profile, "inline")[0] ?? "";
  return { text: form, source: profile.id, boundarySource: profile.boundarySource, support: profile.profileBoundaryWeight };
}

export function punctuationObservation(state: LanguageMemoryRuntimeState, candidates: readonly string[]): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } | undefined {
  let best: { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } | undefined;
  for (const observation of state.importedObservations.slice(0, 2048)) {
    if (!candidates.includes(observation.symbol)) continue;
    const support = clamp01(Math.log2(1 + observation.count) * Math.max(0.1, observation.fieldWeight) / 10);
    if (!best || support > best.support) best = { text: observation.symbol, source: `ngram_observation:${observation.id}`, boundarySource: "learned_prior", support };
  }
  return best;
}

export function boundaryRoleFit(boundary: string, left: DiscourseUnitRole, right: DiscourseUnitRole, sentenceKind: boolean, profile: BoundaryProfile): number {
  if (sentenceKind && isTerminalBoundary(profile, boundary)) return right === "caveat" || right === "example" || right === "artifact_summary" ? 0.92 : 0.84;
  if (!sentenceKind && !isTerminalBoundary(profile, boundary)) return left === right ? 0.86 : 0.62;
  return 0.32;
}

export function renderDiscourseUnitBoundary(
  left: string,
  right: string,
  kind: DiscourseBoundaryKind,
  boundary: string,
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  return admissibleOwnedCandidateText(realizeDiscourseUnitBoundary(
    left,
    right,
    kind,
    boundary,
    surfaceSources
  ));
}

export function realizeDiscourseUnitBoundary(
  left: string,
  right: string,
  kind: DiscourseBoundaryKind,
  boundary: string,
  surfaceSources?: readonly SourceOwnedSurface[],
  _boundaryContext?: {
    constructionId?: string;
    discourseStateId?: string;
    derivationShapeId?: string;
  }
): SourceOwnedSurfaceRealization {
  if (!tidySurface(left)) {
    return {
      text: right,
      trace: [],
      unresolvedBoundaries: 0,
      status: "resolved"
    };
  }
  if (!tidySurface(right)) {
    return {
      text: left,
      trace: [],
      unresolvedBoundaries: 0,
      status: "resolved"
    };
  }
  const units = kind === "sentence" && hasTerminalBoundary(left)
    ? [left, right]
    : tidySurface(boundary)
      ? [left, boundary, right]
      : [left, right];
  return renderOwnedCandidateAlternatives({
    derivations: [units],
    surfaceSources
  });
}

export function hasTerminalBoundary(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  const last = clean[clean.length - 1] ?? "";
  return isLikelySentenceBoundary(last);
}

export function shouldAttemptGenerated(plan: SurfacePlan, state: LanguageMemoryRuntimeState): boolean {
  void plan;
  return state.models.length > 0 ||
    state.records.length > 0 ||
    state.importedUnits.length > 0 ||
    state.importedPatterns.length > 0 ||
    state.importedObservations.length > 0 ||
    state.importedSemanticFrames.length > 0;
}

export interface GeneratedConstructSurface {
  text: string;
  force: OutputForce;
  support: number;
  caveat: string;
  trace: JsonValue;
}

export interface InventionClaimBasisState {
  id: string;
  surface: string;
  force: "observed" | "inferred" | "invented" | "conjectured";
  evidenceIds: EvidenceId[];
  kind: "factual_premise" | "deduction" | "invention" | "performance_prediction";
}

export interface InventionConstraintState {
  id: string;
  surface: string;
  weight: number;
  satisfied: boolean;
}

export interface InventionConstructState {
  nodeId: ConstructNodeId;
  proposalSurface: string;
  realizationPath: string;
  semanticPlanId?: string;
  basisEvidenceIds: EvidenceId[];
  basisPriorIds: string[];
  noveltyScore: number;
  supportScore: number;
  riskScore: number;
  proofStatusId: string;
  claimBasis: InventionClaimBasisState[];
  constraints: InventionConstraintState[];
  untestedPerformanceClaim: boolean;
  trace: JsonValue;
}

export function generatedConstructSurface(construct: ConstructGraph): GeneratedConstructSurface | undefined {
  const invention = inventionConstructState(construct);
  if (invention) {
    return {
      text: compactHumanSentence([invention.proposalSurface]),
      force: "creative",
      support: invention.supportScore,
      caveat: "",
      trace: toJsonValue({
        schema: "scce.invention_construct.v1",
        constructId: invention.nodeId,
        noveltyScore: invention.noveltyScore,
        supportScore: invention.supportScore,
        riskScore: invention.riskScore,
        proofStatusId: invention.proofStatusId,
        basisEvidenceIds: invention.basisEvidenceIds,
        basisPriorIds: invention.basisPriorIds,
        claimBasis: invention.claimBasis,
        constraints: invention.constraints,
        untestedPerformanceClaim: invention.untestedPerformanceClaim
      })
    };
  }
  const semanticAnswer = semanticAnswerConstructState(construct);
  if (semanticAnswer) return undefined;
  const insufficient = insufficientSupportConstructState(construct);
  const graphNodeAnswer = graphNodeAnswerConstructRow(construct);
  if (graphNodeAnswer) {
    const metadata = graphNodeAnswer.metadata;
    const surface = stringFrom(metadata.answerSurface) || graphNodeAnswer.node.label;
    const selectedNodes = arrayRecords(metadata.selectedNodes);
    const support = clamp01(mean(selectedNodes.map(row => numberFrom(row.score, 0.32))));
    return {
      text: tidySurface(surface),
      force: "bounded",
      support: support || 0.32,
      caveat: "",
      trace: toJsonValue({
        schema: metadata.schema ?? "scce.graph_node_answer_construct.v1",
        constructId: graphNodeAnswer.node.id,
        forceId: metadata.forceId ?? "output.force.learned_graph_node_answer",
        boundaryId: metadata.boundaryId ?? "output.force.import_bound",
        selectedNodeIds: selectedNodes.map(row => stringFrom(row.nodeId)).filter(Boolean),
        certificationBoundary: metadata.certificationBoundary ?? null
      })
    };
  }
  const prediction = construct.nodes.map(node => ({ node, metadata: jsonRecord(node.metadata) })).find(row => row.node.kind === "construct:prediction" || row.metadata.schema === "scce.prediction_construct.v1");
  if (prediction) {
    const metadata = prediction.metadata;
    const surface = stringFrom(metadata.predictedSurface) || stringFrom(metadata.surface) || prediction.node.label;
    const support = numberFrom(metadata.supportScore, 0.38);
    const uncertainty = numberFrom(metadata.uncertaintyScore, clamp01(1 - support));
    const risk = numberFrom(metadata.riskScore, uncertainty);
    return {
      text: compactHumanSentence([surface]),
      force: "underdetermined",
      support,
      caveat: "",
      trace: toJsonValue({
        schema: metadata.schema ?? "scce.prediction_construct.v1",
        constructId: prediction.node.id,
        noveltyScore: numberFrom(metadata.noveltyScore, 0),
        supportScore: support,
        riskScore: risk,
        proofStatusId: metadata.proofStatusId ?? "proof.status.non_certifying_prediction"
      })
    };
  }
  const runtimeDiagnostic = construct.nodes.map(node => ({ node, metadata: jsonRecord(node.metadata) })).find(row => row.node.kind === "construct:runtime_diagnostic" || row.metadata.schema === "scce.runtime_diagnostic_construct.v1");
  if (runtimeDiagnostic) {
    const metadata = runtimeDiagnostic.metadata;
    return {
      text: compactHumanSentence([stringFrom(metadata.answerSurface) || runtimeDiagnostic.node.label]),
      force: "bounded",
      support: 0.74,
      caveat: "",
      trace: toJsonValue({
        schema: metadata.schema ?? "scce.runtime_diagnostic_construct.v1",
        constructId: runtimeDiagnostic.node.id,
        forceId: metadata.forceId ?? "output.force.import_bound",
        runtimeBoundary: metadata.runtimeBoundary ?? null,
        priorCounts: metadata.priorCounts ?? null
      })
    };
  }
  if (insufficient) return undefined;
  return undefined;
}

export function inventionConstructState(construct: ConstructGraph, selectedNodeId?: string): InventionConstructState | undefined {
  const row = construct.nodes
    .map(node => ({ node, metadata: jsonRecord(node.metadata) }))
    .find(item => (
      (!selectedNodeId || String(item.node.id) === selectedNodeId)
      && (item.node.kind === "construct:invention" || item.metadata.schema === "scce.invention_construct.v1")
    ));
  if (!row) return undefined;
  const trace = jsonRecord(row.metadata.trace);
  const proposalRealization = jsonRecord(trace.proposalRealization);
  const proposalSurface = tidySurface(stringFrom(row.metadata.proposalSurface) || stringFrom(row.metadata.title) || row.node.label);
  if (!proposalSurface) return undefined;
  const basisEvidenceIds = stringArrayFromJson(row.metadata.basisEvidenceIds).map(id => id as EvidenceId);
  const claimBasis = arrayRecords(trace.claimBasis).map((claim, index): InventionClaimBasisState => ({
    id: stringFrom(claim.id) || `invention.claim.${index + 1}`,
    surface: tidySurface(stringFrom(claim.surface) || ""),
    force: inventionClaimForce(claim.force),
    evidenceIds: stringArrayFromJson(claim.evidenceIds).map(id => id as EvidenceId),
    kind: inventionClaimKind(claim.kind)
  }));
  const constraints = arrayRecords(trace.constraints).map((constraint, index): InventionConstraintState => ({
    id: stringFrom(constraint.id) || `invention.constraint.${index + 1}`,
    surface: tidySurface(stringFrom(constraint.surface) || ""),
    weight: Math.max(0.000001, numberFrom(constraint.weight, 1)),
    satisfied: constraint.satisfied === true
  }));
  const untestedPerformanceClaim = trace.untestedPerformanceClaim === true || claimBasis.some(claim => claim.kind === "performance_prediction" || claim.force === "conjectured");
  return {
    nodeId: row.node.id,
    proposalSurface,
    realizationPath: stringFrom(proposalRealization.path) ?? "",
    ...(stringFrom(proposalRealization.semanticPlanId) ? { semanticPlanId: stringFrom(proposalRealization.semanticPlanId) } : {}),
    basisEvidenceIds,
    basisPriorIds: stringArrayFromJson(row.metadata.basisPriorIds),
    noveltyScore: clamp01(numberFrom(row.metadata.noveltyScore, 0)),
    supportScore: clamp01(numberFrom(row.metadata.supportScore, basisEvidenceIds.length ? 0.52 : 0.22)),
    riskScore: clamp01(numberFrom(row.metadata.riskScore, 0.44)),
    proofStatusId: stringFrom(row.metadata.proofStatusId) || "proof.status.generated_not_evidence",
    claimBasis,
    constraints,
    untestedPerformanceClaim,
    trace: row.metadata.trace ?? {}
  };
}

export function inventionClaimForce(value: JsonValue | undefined): InventionClaimBasisState["force"] {
  return value === "observed" || value === "inferred" || value === "invented" || value === "conjectured" ? value : "invented";
}

export function inventionClaimKind(value: JsonValue | undefined): InventionClaimBasisState["kind"] {
  return value === "factual_premise" || value === "deduction" || value === "invention" || value === "performance_prediction" ? value : "invention";
}

export function outputForceFromInventionClaim(force: InventionClaimBasisState["force"]): OutputForce {
  if (force === "observed") return "observed";
  if (force === "inferred") return "bounded";
  if (force === "conjectured") return "underdetermined";
  return "creative";
}

export function graphNodeAnswerConstructRow(construct: ConstructGraph): { node: ConstructGraph["nodes"][number]; metadata: Record<string, JsonValue> } | undefined {
  return construct.nodes
    .map(node => ({ node, metadata: jsonRecord(node.metadata) }))
    .find(row => row.node.kind === "construct:graph_node_answer" || row.metadata.schema === "scce.graph_node_answer_construct.v1");
}

export function insufficientSupportFocus(state: InsufficientSupportConstructState): string {
  const subject = tidySurface(state.selectedMainSubject);
  if (subject && !looksLikeInternalDiagnosticCode(subject.toLocaleLowerCase())) return subject;
  const focus = state.requestedFocuses.find(item => item && !looksLikeInternalDiagnosticCode(item.toLocaleLowerCase()));
  return focus ? displaySupportFocus(focus) : "";
}

export function displaySupportFocus(value: string): string {
  return splitWhitespace(tidySurface(value))
    .map(stripOuterSurfaceBoundary)
    .filter(Boolean)
    .join(" ");
}

export function mouthSourceSurfaces(input: SpeakInput): SourceOwnedSurface[] {
  const learned = languageMemorySourceSurfaces(input.languageMemory);
  const evidence = input.evidence
    .filter(span => span.status === "promoted")
    .map(span => ({
      id: String(span.id),
      lane: "evidence_span" as const,
      text: span.text || span.textPreview,
      evidenceIds: [String(span.id)],
      sourceVersionId: String(span.sourceVersionId)
    }))
    .filter(source => source.text.length > 0);
  return [...learned, ...evidence];
}

export function ownedSentenceSurface(
  values: readonly string[],
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  const units = values.filter(value => value.length > 0);
  return admissibleOwnedCandidateText(renderOwnedCandidateAlternatives({
    derivations: [units],
    surfaceSources
  }));
}

export function renderOwnedCandidateAlternatives(input: {
  derivations: readonly (readonly string[])[];
  surfaceSources?: readonly SourceOwnedSurface[];
}): SourceOwnedSurfaceRealization {
  return realizeSourceOwnedSurface(input);
}

export function admissibleOwnedCandidateText(realization: SourceOwnedSurfaceRealization): string {
  return realization.status === "unresolved" ? "" : realization.text;
}

export function ensureSurfaceSentence(value: string, boundary?: string): string {
  return ensureUnicodeSurfaceSentence(tidySurface(value), boundary);
}

/**
 * Real bug, confirmed live: an ordinary "who was X" factual question
 * routinely extracts 2+ real selectedFacts (e.g. one lead-sentence fact,
 * one supporting fact) from local-evidence-runtime.ts's localEvidenceAnswerFacts.
 * The three single-fact construction generators below used to require
 * `facts.length === 1`, so any multi-fact turn -- the common case, not an
 * edge case -- always fell through every genuine construction-grammar
 * generation path straight to the raw evidence-composed candidate,
 * producing a verbatim-leaning quote instead of synthesized prose. Picking
 * one real, representative fact (the one already marked "core" by
 * localEvidenceSemanticFact's own questionSlotImportance, falling back to
 * the first) instead of giving up lets real generation engage without
 * fabricating anything -- every field on the chosen fact is still a real,
 * evidence-backed value, just not literally the caller's entire fact list.
 */
export function singleCoreFact(facts: readonly SemanticAnswerFact[]): SemanticAnswerFact | undefined {
  return facts.find(fact => fact.questionSlotImportance === "core") ?? facts[0];
}

export function uniquePriorBoundFacts(facts: readonly SemanticAnswerFact[]): SemanticAnswerFact[] {
  const byKey = new Map<string, SemanticAnswerFact>();
  for (const fact of facts) {
    const key = [fact.subject, fact.predicate, fact.object].map(part => part.toLocaleLowerCase()).join("\u0001");
    const existing = byKey.get(key);
    if (!existing || fact.support + fact.activation + fact.overlap > existing.support + existing.activation + existing.overlap) byKey.set(key, fact);
  }
  return [...byKey.values()];
}

export function sameSurfaceEntity(left: string, right: string): boolean {
  const a = tidySurface(left).toLocaleLowerCase();
  const b = tidySurface(right).toLocaleLowerCase();
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

export interface ProgramSurfaceSummary {
  programId: string;
  entrypoint: string;
  fileCount: number;
  sourceFiles: string[];
  configFiles: string[];
  testFiles: string[];
  docFiles: string[];
  observedValidation: string[];
  sourceDerivedValidation: string[];
  hydrationSchema?: string;
  hydrationValid?: boolean;
  symbolCount: number;
  missingDependencies: string[];
}

export function programSurfaceSummary(program: NonNullable<ConstructGraph["program"]>): ProgramSurfaceSummary {
  const filesByRole = (role: "source" | "test" | "config" | "doc") => program.files.filter(file => file.role === role).map(file => file.path).slice(0, 12);
  const validations = program.hydration?.validations ?? [];
  const commandText = (item: typeof validations[number]) => [item.command.command, ...item.command.args].filter(Boolean).join(" ");
  return {
    programId: program.id,
    entrypoint: program.entrypoint,
    fileCount: program.files.length,
    sourceFiles: filesByRole("source"),
    configFiles: filesByRole("config"),
    testFiles: filesByRole("test"),
    docFiles: filesByRole("doc"),
    observedValidation: validations.filter(item => item.commandSource === "program.validation.command.observed").map(commandText),
    sourceDerivedValidation: validations.filter(item => item.commandSource === "program.validation.command.source_derived").map(commandText),
    hydrationSchema: program.hydration?.schema,
    hydrationValid: program.hydration?.valid,
    symbolCount: program.hydration?.symbols.length ?? 0,
    missingDependencies: program.hydration?.dependencies.filter(dep => dep.missing).map(dep => dep.packageName).slice(0, 8) ?? []
  };
}

export function programPoint(summary: ProgramSurfaceSummary): string {
  const sourceFiles = summary.sourceFiles.length ? joinSurfaceClauses(summary.sourceFiles) : "";
  const testFiles = summary.testFiles.length ? joinSurfaceClauses(summary.testFiles) : "";
  const observed = summary.observedValidation.length ? joinSurfaceClauses(summary.observedValidation) : "";
  const sourceDerived = summary.sourceDerivedValidation.length ? joinSurfaceClauses(summary.sourceDerivedValidation) : "";
  const missing = summary.missingDependencies.length ? joinSurfaceClauses(summary.missingDependencies) : "";
  return compactHumanSentence([
    summary.entrypoint,
    sourceFiles,
    testFiles,
    observed,
    sourceDerived,
    missing
  ]);
}

export function compactHumanSentence(parts: readonly string[]): string {
  const joined = parts.map(part => part.trim()).filter(Boolean).join(" ");
  const clean = tidySurface(joined);
  if (!clean) return clean;
  const last = clean[clean.length - 1] ?? "";
  return isLikelySentenceBoundary(last) ? clean : `${clean}.`;
}

export function joinHuman(values: readonly string[]): string {
  const clean = values.map(value => value.trim()).filter(Boolean);
  if (clean.length <= 1) return clean[0] ?? "";
  return clean.join(", ");
}

export function joinSurfaceClauses(values: readonly string[]): string {
  return values.map(value => value.trim()).filter(Boolean).join(": ");
}

export function stringFrom(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function numberFrom(value: JsonValue | undefined, defaultValue: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : clamp01(defaultValue);
}

export function scoreLabel(value: number): string {
  return value.toFixed(2);
}

export function planHash(plan: SurfacePlan, hashText: (text: string) => string): string {
  return hashText(JSON.stringify({ thesis: plan.thesis, points: plan.orderedPoints.map(point => [point.id, point.force]), targetLanguage: plan.targetLanguage, targetLanguageIdentityId: plan.targetLanguageIdentityId ?? null, targetScript: plan.targetScript ?? null, detailProfileId: plan.detailProfileId, constructForces: plan.constructForces.map(force => [force.id, force.weight]) })).slice(0, 24);
}

export function patternSurfaceKeys(pattern: { patternJson: JsonValue }): string[] {
  const json = jsonRecord(pattern.patternJson);
  const counts = jsonRecord(json.counts);
  const out = Object.keys(counts);
  if (out.length) return out.slice(0, 64);
  for (const value of Object.values(json)) {
    if (typeof value === "string" && value.trim()) out.push(value.trim());
    if (Array.isArray(value)) {
      for (const item of value) if (typeof item === "string" && item.trim()) out.push(item.trim());
    }
  }
  return [...new Set(out)].slice(0, 64);
}

export function overlapsClaim(text: string, claimText: string): boolean {
  const a = featureSet(text, 128);
  const b = featureSet(claimText, 128);
  return weightedJaccard(a, b) > 0.04 || invariantSymbols(text).some(symbol => claimText.includes(symbol.text));
}

export function uniqueEvidenceIds(values: readonly EvidenceId[]): EvidenceId[] {
  const seen = new Set<string>();
  const out: EvidenceId[] = [];
  for (const value of values) {
    const key = String(value);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

export function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function clarificationCandidate(
  facts: readonly SemanticAnswerFact[],
  generation: SurfaceCandidate["generation"],
  discoursePlan: DiscoursePlan
): SurfaceCandidate | undefined {
  const selected = clarificationSurfaceFromFacts(facts);
  if (!selected) return undefined;
  const { surface, selectedKey, evidenceIds } = selected;
  return {
    id: `candidate:generated:clarification:${selectedKey}`,
    style: "surface.path.generated.clarification",
    path: "generated",
    text: `${surface}?`,
    evidenceIds: evidenceIds.slice(0, 5) as EvidenceSpan["id"][],
    fit: 0.5,
    importedPieceIds: [],
    generation,
    discoursePlan,
    boundaryDecisions: []
  };
}

/** One expected-information-gain selection, shared by the candidate above and by any caller that needs only the surface. */
export function clarificationSurfaceFromFacts(facts: readonly SemanticAnswerFact[]): { surface: string; selectedKey: string; evidenceIds: readonly string[] } | undefined {
  const usable = facts.filter(fact => (fact.evidenceIds ?? []).length > 0 && (fact.subject || fact.object));
  if (!usable.length) return undefined;
  const keys = usable.map(fact => semanticAnswerFactKey(fact));
  // Fact supports are masses over competing readings, not independent scores: normalized here so the unallocated
  // mass is explicit, and the leading reading is the fallback when no question separates them.
  const hypothesisSet = normalizeHypothesisSet(usable.map((fact, index) => ({
    id: `hypothesis:${index}`,
    mass: Math.max(0.01, Number((fact as { support?: number }).support ?? 0.5))
  })));
  const result = selectClarificationQuestion({
    hypotheses: hypothesisSet.hypotheses.map((hypothesis, index) => ({
      id: hypothesis.id,
      weight: Math.max(0.01, hypothesis.mass),
      trueFactIds: new Set([keys[index]!])
    })),
    candidateFactIds: keys
  });
  const leadingIndex = Number(mostLikelyHypothesis(hypothesisSet)?.id.split(":")[1] ?? 0);
  const selectedKey = result.selected?.factId ?? keys[leadingIndex] ?? keys[0]!;
  const fact = usable[Math.max(0, keys.indexOf(selectedKey))]!;
  const surface = [fact.subject, fact.predicate, fact.object].map(part => String(part ?? "").trim()).filter(Boolean).join(" ");
  return surface ? { surface, selectedKey, evidenceIds: (fact.evidenceIds ?? []).map(String) } : undefined;
}

/** Template, wiki-link, table or reference markup: apparatus a prose window must not carry. */
export const windowStructuralMarkup = new RegExp("[{]{2}|[[]{2}|[|]-|<ref|[=]{2,}", "u");


export const GRACEFUL_DEGRADATION_STYLE = "surface.path.generated.graceful_degradation";
export const GRACEFUL_DENIAL_STYLE = "surface.path.generated.premise_denial";

export function isGracefulDegradationCandidate(candidate: { style: string }): boolean {
  return candidate.style === GRACEFUL_DEGRADATION_STYLE || candidate.style === GRACEFUL_DENIAL_STYLE;
}

/**
 * The closed class commitment judging uses: the identity's measured class
 * when the turn has one, otherwise the class derived from the resident
 * models/population. A one-document brain has no identity class (document
 * share cannot separate form from content in a single document), and
 * judging its surfaces with no closed class at all made every function
 * word an unlicensed commitment -- the 1-doc cliff. The derived class is
 * the same measurement the rest of the mouth already reads.
 */
export const derivedCommitmentClosedClassCache = new WeakMap<object, readonly string[]>();

export function mouthCommitmentClosedClass(input: SpeakInput): readonly string[] {
  const measured = input.languageMemory?.closedClass;
  if (measured?.length) return measured;
  const state = input.languageMemory;
  if (!state) return [];
  const cached = derivedCommitmentClosedClassCache.get(state);
  if (cached) return cached;
  const derived = [...deriveClosedClassWords({ models: state.models ?? [], continuationPopulation: state.continuationPopulation })];
  derivedCommitmentClosedClassCache.set(state, derived);
  return derived;
}

/** Coverage of the committed narrative state in a creative candidate: established values and open-setup surfaces it carries. */
export function narrativeConditioningCandidateCoverage(
  text: string,
  conditioning: NonNullable<SpeakInput["narrativeConditioning"]>
): number {
  const surfaces = [
    ...conditioning.establishedFacts.map(fact => typeof fact.value === "string" ? fact.value : ""),
    ...(conditioning.openSetupSurfaces ?? []).map(row => row.surface)
  ].map(value => value.trim()).filter(value => value.length >= 3);
  if (!surfaces.length) return 0;
  const covered = surfaces.filter(surface => containsSurface(text, surface)).length;
  return clamp01(covered / surfaces.length);
}

/**
 * The explicit denial surface for a refuted premise: the denial marker plus
 * the exact counterexample excerpt that carries the supported value. The
 * marker is form, licensed as a construction literal; every content word
 * is the source's own. Non-Latin requests get the excerpt alone rather
 * than a marker in a language the turn is not speaking -- the typed force
 * (premise_contradicted) still says No.
 */
export function premiseDenialSurface(excerpt: string, input: SpeakInput): string {
  const sentence = ensureSurfaceSentence(normalizeEvidenceSentence(excerpt));
  const probe = input.requestText ?? input.entailment.claim.text;
  return /\p{Script=Latin}/u.test(probe) ? `No. ${sentence}` : sentence;
}

/**
 * Graceful degradation as a normal licensed candidate: when the turn is
 * entailed, the deterministic request window / exact span; when the
 * premise is contradicted, the explicit denial over the counterexample
 * excerpt. Same producer-authority and commitment validation as every
 * other candidate; selection treats it as the floor (see speak()).
 */
export function gracefulDegradationCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan
): SurfaceCandidate | undefined {
  if (input.requestedAuthority && input.requestedAuthority !== "factual" && input.requestedAuthority !== "reasoned") return undefined;
  const gate = proofGateVerdict(input.entailment);
  const contradicted = input.entailment.semanticVerdict === "contradicted" || gate === "contradicted";
  if (contradicted) {
    for (const counterexample of input.entailment.counterexamples) {
      const owners = input.evidence.filter(span => counterexample.evidenceIds.some(id => String(id) === String(span.id))
        && span.status === "promoted");
      const matched = jsonRecord(jsonRecord(jsonRecord(counterexample.audit).metadata).matched);
      const supportedValue = typeof matched.value === "string" ? matched.value.trim() : "";
      for (const owner of owners) {
        const sentences = splitUnicodeSurfaceSentences(String(owner.text ?? owner.textPreview ?? ""))
          .map(sentence => normalizeEvidenceSentence(sentence)).filter(Boolean);
        const excerpt = sentences.find(sentence => supportedValue && containsSurface(sentence, supportedValue))
          ?? sentences.find(sentence => mouthCoverageUnits(input).some(unit => containsSurface(sentence, unit)))
          ?? sentences[0];
        if (!excerpt || surfaceIsSourceApparatus(excerpt) || !exactSourceExcerptOwners(excerpt, [owner]).length) continue;
        const text = premiseDenialSurface(excerpt, input);
        if (!admissibleMouthSurface(text)) continue;
        return {
          id: "candidate:generated:premise-denial",
          style: GRACEFUL_DENIAL_STYLE,
          path: "generated",
          text,
          evidenceIds: [owner.id],
          fit: 0.05,
          importedPieceIds: [],
          discoursePlan,
          exactSurface: true,
          constructionFormLiterals: [{ id: "premise_denial.marker", text: "No" }],
          audit: toJsonValue({
            source: "mouth.graceful_degradation.premise_denial",
            excerpt,
            ownerEvidenceId: String(owner.id),
            counterexampleId: counterexample.id
          })
        };
      }
    }
    return undefined;
  }
  const entailed = input.entailment.semanticVerdict === "entailed" || input.entailment.verdict === "entailed" || gate === "certified";
  if (!entailed) return undefined;
  let window = requestWindowSurfaceFromEvidence(input, plan);
  if (!window) {
    // Exact-span fallback: the entailment's own evidence sentence carrying
    // the most request coverage units. Still the source's exact words,
    // still owner-bound; it exists for the small-brain case where the
    // request-window machinery (relation discrimination over a corpus)
    // has too little corpus to discriminate with.
    //
    // Coverage alone is not answerhood. Measured live on the activated
    // SimpleWiki brain (2026-12-17): the proposer correctly proposed
    // nothing for "Who wrote Pride and Prejudice?" (article absent from
    // the ingested prefix), and this fallback then spoke a dialogue
    // span's own question -- "Who wrote the TV show Fleabag?" -- because
    // it carried two coverage units. The wine-cork question answered the
    // hexagon question and running advice answered minutes-in-a-week the
    // same way. A fallback sentence must pass the same answerhood gate
    // the proposer applies (subject + relation carriage, one framing
    // unit tolerated), and a question sentence is never a factual
    // answer surface. Absent-topic factual requests decline.
    const units = mouthCoverageUnits(input);
    const closedClass = mouthClosedClass(input);
    const boundIds = new Set(input.entailment.evidenceIds.map(String));
    const spans = input.evidence.filter(span => span.status === "promoted" && !isLearnedPriorEvidence(span)
      && (!boundIds.size || boundIds.has(String(span.id))));
    let best: { sentence: string; coverage: number } | undefined;
    for (const span of spans) {
      for (const raw of splitUnicodeSurfaceSentences(String(span.text ?? span.textPreview ?? ""))) {
        const sentence = normalizeEvidenceSentence(raw);
        if (!sentence || surfaceIsSourceApparatus(sentence) || endsWithUnicodeQuestionMark(sentence)) continue;
        const coverage = units.filter(unit => containsSurface(sentence, unit)).length;
        if (!coverage || (best && coverage <= best.coverage)) continue;
        if (!answerCoversRequest([sentence], span, units, input.requestText ?? "", {
          relationRequired: closedClass.size > 0, languageClosedClassWords: closedClass
        })) continue;
        best = { sentence, coverage };
      }
    }
    window = best?.sentence ?? "";
  }
  if (!window) return undefined;
  const owner = exactSourceExcerptOwners(window, input.evidence.filter(span => span.status === "promoted"))[0]
    ?? exactSourceExcerptOwners(window, input.evidence)[0];
  if (!owner) return undefined;
  const contentPlan: LicensedContentPlan = {
    schema: "scce.mouth.content_plan.v1",
    kind: "source_excerpt",
    ownerEvidenceId: owner.id,
    requestUnits: mouthCoverageUnits(input)
  };
  return {
    id: "candidate:generated:graceful-degradation",
    style: GRACEFUL_DEGRADATION_STYLE,
    path: "generated",
    text: window,
    evidenceIds: [owner.id],
    fit: 0.05,
    importedPieceIds: [],
    discoursePlan,
    exactSurface: true,
    contentPlan,
    audit: toJsonValue({
      source: "mouth.graceful_degradation.request_window",
      ownerEvidenceId: String(owner.id),
      contentPlan
    })
  };
}

export function requestWindowSurfaceFromEvidence(input: SpeakInput, plan: SurfacePlan): string {
  if (!mouthCoverageUnits(input).length) return "";
  const boundIds = new Set((input.selectedCandidate?.evidenceIds ?? []).map(String));
  const bound = input.evidence.filter(span => boundIds.has(String(span.id)));
  const searched = bound.length ? bound : input.evidence;
  const selected = localEvidenceAnswerSurface({ requestText: input.requestText ?? "", selectedEvidence: searched,
    explicitContextEvidenceIds: input.explicitContextEvidenceIds,
    closedClassWords: mouthClosedClass(input), functionSymbols: mouthLanguageClosedClass(input) });
  if (!selected) return "";
  const text = localEvidenceAnswerClaimSurface(selected);
  if (!text || surfaceIsSourceApparatus(text) || windowStructuralMarkup.test(text)) return "";
  const extent = preserveSurfaceExtent(tidySurface(text), input.maxLength ?? DEFAULT_FACTUAL_SURFACE_EXTENT, plan);
  return extent === tidySurface(text) ? extent : "";
}


/** A licensed excerpt is a normal candidate: it keeps its source owner and enters ordinary Mouth validation/ranking. */
export function selectedSourceSynthesisCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan
): SurfaceCandidate | undefined {
  if (input.requestedAuthority && input.requestedAuthority !== "factual" && input.requestedAuthority !== "reasoned") return undefined;
  if (input.entailment.semanticVerdict !== "entailed") return undefined;
  const selectedClaimId = `claim:selected-entailment:${input.entailment.claim.id}`;
  const selectedClaim = (input.claimBases ?? []).find(claim => claim.id === selectedClaimId && claim.basis === "source_synthesis");
  const claimText = (selectedClaim?.text ?? input.entailment.claim.text).trim();
  if (!claimText) return undefined;
  const owners = new Set((selectedClaim?.evidenceIds ?? input.entailment.evidenceIds).map(String));
  const evidenceIds = uniqueEvidenceIds(input.evidence
    .filter(span => owners.has(String(span.id)) && span.status === "promoted")
    .map(span => span.id));
  if (!evidenceIds.length) return undefined;
  return {
    id: "candidate:selected-source-synthesis",
    style: "surface.path.selected-source-synthesis",
    path: "generated",
    text: claimText,
    evidenceIds,
    fit: 0.36,
    importedPieceIds: [],
    discoursePlan,
    audit: toJsonValue({ source: "mouth.selected_semantic_claim", ownerEvidenceIds: evidenceIds.map(String) })
  };
}

/** A licensed excerpt is a normal candidate: it keeps its source owner and enters ordinary Mouth validation/ranking. */
export function sourceExcerptContentCandidate(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan
): SurfaceCandidate | undefined {
  const verifiedPlan = input.selectedCandidate ? undefined : verifiedEntailmentPlans.get(input);
  const sourcePlan = input.selectedCandidate ? undefined : selectedSourceContentPlans.get(input);
  const sourceBoundProfileExcerptIds = proofGateVerdict(input.entailment) === "source_bound_only"
    ? input.evidence.filter(span => span.status === "promoted" && evidenceForceClass(span) === "profile_excerpt_evidence").map(span => span.id)
    : [];
  const boundIds = new Set((input.selectedCandidate?.evidenceIds ?? sourcePlan?.evidenceIds ?? verifiedPlan?.evidenceIds ?? sourceBoundProfileExcerptIds).map(String));
  if (!boundIds.size) return undefined;
  const semanticState = semanticAnswerConstructState(input.construct);
  const selectedClaimText = sourcePlan?.claimText ?? verifiedPlan?.claim.text ?? (semanticState ? input.entailment.claim.text : "");
  const claimText = selectedClaimText ? normalizeEvidenceSentence(selectedClaimText) : "";
  const claimEvidenceIds = sourcePlan
    ? sourcePlan.evidenceIds.filter(id => boundIds.has(String(id))
      && input.evidence.some(span => String(span.id) === String(id) && exactSourceExcerptOwners(claimText, [span]).length > 0))
    : verifiedPlan
      ? verifiedPlan.evidenceIds.filter(id => boundIds.has(String(id))
      && input.evidence.some(span => String(span.id) === String(id) && exactSourceExcerptOwners(claimText, [span]).length > 0))
      : semanticState
        ? input.entailment.evidenceIds.filter(id => boundIds.has(String(id))
          && input.evidence.some(span => String(span.id) === String(id) && exactSourceExcerptOwners(claimText, [span]).length > 0))
        : [];
  const requestForStateBinding = input.requestText ?? input.entailment.claim.text;
  const semanticStateBindsRequest = Boolean(semanticState?.selectedSubject.trim())
    && normalizeSurfaceEcho(requestForStateBinding).includes(normalizeSurfaceEcho(semanticState!.selectedSubject));
  const requestSequences = requestSentenceSequences(mouthEchoQuestionText(input));
  const nearDuplicatePreservation = requestSequences.length > 0
    && input.evidence.some(span => spanContainsRequestNearDuplicateSentence(span, requestSequences));
  const sourcePreservationRequested = (input.requirementField?.semanticPreservation ?? 0) >= calibrated("turn_requirements.source_preservation_floor")
    || nearDuplicatePreservation;
  // A planner-selected graph may be stale or unrelated to this request. It
  // only binds the excerpt when its certified claim text and owner agree;
  // otherwise an explicitly requested exact-source preservation plan may
  // use the ordinary owner-bound request window, which still has to satisfy
  // the same relation and coverage checks below.
  const selectedExcerptOwned = Boolean(input.selectedCandidate?.answer)
    && input.selectedCandidate!.evidenceIds.some(id => boundIds.has(String(id)))
    && exactSourceExcerptOwners(input.selectedCandidate!.answer, input.evidence.filter(span => boundIds.has(String(span.id)))).length > 0;
  const preservedSelectedClaim = Boolean(input.selectedCandidate?.answer)
    && selectedExcerptOwned
    && normalizeEvidenceSentence(input.selectedCandidate!.answer) === normalizeEvidenceSentence(selectedClaimText || input.entailment.claim.text);
  const discourseBoundSelectedClaim = selectedExcerptOwned && input.selectedCandidate!.evidenceIds.some(id =>
    discourseOwnsSourceExcerpt(input, input.selectedCandidate!.answer, id));
  const exactPlannedExcerptWithoutQuestion = !input.requestText
    && input.selectedCandidate?.kind === "proof-answer";
  const selectedSourceExcerpt = selectedExcerptOwned
    && (discourseBoundSelectedClaim || (semanticStateBindsRequest
      ? preservedSelectedClaim
      : (sourcePreservationRequested || exactPlannedExcerptWithoutQuestion)));
  const sourceBoundProfileExcerpt = proofGateVerdict(input.entailment) === "source_bound_only" && !input.requestText
    ? input.evidence.find(span => boundIds.has(String(span.id)) && evidenceForceClass(span) === "profile_excerpt_evidence")
    : undefined;
  const window = discourseBoundSelectedClaim ? input.selectedCandidate!.answer : claimEvidenceIds.length
    ? claimText
    : selectedSourceExcerpt
      ? input.selectedCandidate!.answer
    : sourceBoundProfileExcerpt
      ? normalizeEvidenceSentence(sourceBoundProfileExcerpt.textPreview || sourceBoundProfileExcerpt.text)
    : semanticStateBindsRequest && !sourcePreservationRequested
      ? ""
      : requestWindowSurfaceFromEvidence(input, plan);
  if (!window) return undefined;
  const owner = input.evidence.find(span => boundIds.has(String(span.id))
    && exactSourceExcerptOwners(window, [span]).length > 0);
  if (!owner) return undefined;
  if (discourseBoundSelectedClaim) sourceContentPlans.set(input, [{
    id: `selected-source:${input.selectedCandidate!.id}`, text: window, basis: "direct_evidence",
    evidenceIds: [owner.id], priorIds: [], graphNodeIds: [], graphEdgeIds: [],
    externallyFactual: true, hypothetical: false,
    trace: toJsonValue({ source: "discourse_bound_source_content_plan", selectedCandidateId: input.selectedCandidate!.id })
  }]);
  const contentPlan: LicensedContentPlan = {
    schema: "scce.mouth.content_plan.v1",
    kind: "source_excerpt",
    ownerEvidenceId: owner.id,
    requestUnits: mouthCoverageUnits(input),
    ...(discourseBoundSelectedClaim ? { requiredClaimText: input.selectedCandidate!.answer, discourseEvidenceIds: [owner.id] } : {}),
    ...(!discourseBoundSelectedClaim && (claimEvidenceIds.some(id => String(id) === String(owner.id)) || (preservedSelectedClaim && String(owner.id) === String(input.selectedCandidate?.evidenceIds.find(id => boundIds.has(String(id))))))
      ? { requiredClaimText: selectedClaimText || input.entailment.claim.text, claimEvidenceIds: [owner.id] }
      : {})
  };
  return {
    id: input.selectedCandidate?.answer && normalizeEvidenceSentence(input.selectedCandidate.answer) === normalizeEvidenceSentence(window)
      ? input.selectedCandidate.id
      : "candidate:generated:source-excerpt",
    style: input.selectedCandidate?.answer && normalizeEvidenceSentence(input.selectedCandidate.answer) === normalizeEvidenceSentence(window)
      ? `surface.path.kernel_selected.${input.selectedCandidate.kind}`
      : "surface.path.source-excerpt-content-plan",
    path: "generated",
    text: window,
    evidenceIds: [owner.id],
    fit: 0.42,
    importedPieceIds: [],
    discoursePlan,
    exactSurface: true,
    contentPlan,
    audit: toJsonValue({
      source: "mouth.licensed-content-plan",
      ownerEvidenceId: String(owner.id),
      sourceExcerpt: true,
      contentPlan,
      selectedCandidateId: input.selectedCandidate?.id ?? null
    })
  };
}

/** Heading and list markers removed; every remaining word is the source's own. Pure. */
export function withoutListAndHeadingMarkers(text: string): string {
  return text
    .replace(/={2,}\s*([^=]+?)\s*={2,}/gu, "$1:")
    .replace(/(^|\s)[*#]+\s+/gu, "$1")
    .replace(/\s{2,}/gu, " ")
    // A bracket left opening with a separator is the hole a removed template leaves behind: the Ada Lovelace lead
    // reads "(; 10 December 1815" because the source is "(; {{IPA|...}} 10 December 1815". Punctuation only; no
    // word changes. Confined to this window, never to tidySurfaceText -- that function defines the space source
    // excerpt verification compares in, and changing it there silently invalidated verified answers.
    .replace(/([([{])\s*[;:,\u060C\u3001]+\s*/gu, "$1")
    .replace(/\s*[;:,\u060C\u3001]+\s*([)\]}])/gu, "$1")
    .replace(/\s*[([{]\s*[)\]}]/gu, "")
    .trim();
}


/**
 * Whether a surface is source apparatus rather than prose: a citation block, link list, template or table row.
 *
 * Two independent markers, or one link occupying a quarter of the surface, is apparatus. One inline citation in an
 * otherwise prose sentence is not -- a certified answer is often cut from a sentence that carries one. Pure.
 */
export function surfaceIsSourceApparatus(text: string): boolean {
  if (!text) return false;
  const markers = (text.match(/https?:\/\/|\{\{|\[\[|\|-|<ref|\[http/gu) ?? []).length;
  if (markers >= 2) return true;
  const linked = (text.match(/https?:\/\/\S+/gu) ?? []).join("").length;
  return linked / Math.max(1, text.length) >= 0.25;
}
