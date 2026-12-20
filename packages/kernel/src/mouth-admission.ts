// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

import { calibrated } from "./calibrations/prod-calibrations.js";
import { sourceComputationResultVerified } from "./source-computation-acquisition.js";
import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { type SemanticAnswerFact, arrayRecords, insufficientSupportConstructState, invariantSymbols, jsonRecord, meaningSurvives, numberFromJson, semanticAnswerConstructState, semanticFactKey, sourceExcerptFacts, stringArrayFromJson, stringFromJson, surfaceIsVerbatimSource } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { collapseWhitespace, compactAnchorSurface, compactWholeWordSurface, containsSurface, extentUnitHasTerminalBoundary, normalizeEvidenceSentence, normalizeSurfaceEcho, removeEmptyLines, splitLines, splitSurfaceSentences, splitWhitespace, stripOuterSurfaceBoundary, surfaceCodePointLength, tidySurface, withoutBracketedAsides } from "./mouth-surface-text.js";

import type { CorrectionRuleRecord } from "./storage.js";



import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";

import { requestSubjectText } from "./turn-requirements.js";

import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace } from "./surface-linguistics.js";
import { answerCoversRequest, learnedRequestScaffoldingUnits, requestContentAnchorUnits } from "./local-evidence-runtime.js";
import { requestClosedClassWords } from "./closed-class-words.js";


import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";

import type { ContinueDecision } from "./learning-loop.js";
import { extractTemporalAnswerFromEvidence } from "./semantic-obligations.js";
import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { type SurfaceEnergyCandidate, type SurfaceEnergyContext, type SurfaceTransformationBaseline } from "./walsh-surface-energy.js";
import { languageGenerationSurfaceAdequate, languageGenerationSurfaceFluent, semanticFrameSurfaces, type LanguageGenerationResult, type LanguageMemoryRuntime } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";
import { detectCannedAnswerSpeech } from "./surface-quality.js";
import { type ConstructForceInferenceResult } from "./control-plane-profiles.js";
import { createHasher, clamp01, featureSet, toJsonValue, weightedJaccard } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";
import { containsUnresolvedSurfaceKey } from "./localization.js";
import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { SURFACE_REALIZATION_STRATEGY_IDS, evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";

import { isDegenerateBareSurface, isHeadingSurface, splitSurfaceSentences as splitUnicodeSurfaceSentences, splitTidySurfaceSentences, structurallyCompleteSurface, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";
import { CALIBRATION_TASK_CLASS_IDS } from "./calibration-spine.js";
import { type ConversationTurnSurface } from "./language-construction.js";
import { prepareCommitmentInventory, candidateCommitmentsLicensed, commitmentEvidenceText, type CandidateCommitmentInventory } from "./candidate-commitment-inventory.js";
import { CONVERSATIONAL_ACT_BINDING_SCHEMA, admitConversationalActBinding, literalResidueIsCorpusInvariant, conversationalActBindingId, conversationalActBindingRecordId, conversationalSurfaceMeaningPlan, type ConversationalActBinding, type ConversationalSlotFiller, type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./segmentation-model.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-admission. mouth.ts holds createMouth and the facade re-exports. */
import { arrayLength, countRecord, countWarningsWithPrefix, generatedConstructSurface, generationImportedPriorIds, governedActionPreviewSurface, graphNodeAnswerConstructRow, hash32, inventionConstructState, isWorkspaceKernelSpeakInput, jsonObjectSurface, mergeCounts, mouthCommitmentClosedClass, overlapsClaim, patternSurfaceKeys, programSurfaceSummary, sumNumbers, uniqueStrings } from "./mouth-assembly.js";
import { ForceAwareAnswerPolicy, ForceAwareAnswerPolicyId, ForceAwareSurface, ImportedSurfacePiece, SurfaceCandidate, mouthClosedClassScopes } from "./mouth-candidate-types.js";

import { ProofGateVerdict, proofGateAllowsFactualSurface, proofGateVerdict, realizationFramesForPlan } from "./mouth-plan.js";
import { factualProducerAuthority } from "./mouth-repair.js";

export function surfaceEnergyCandidate(
  candidate: SurfaceCandidate & {
    preservation: { score: number };
    score: { activation: number; fit: number };
    correction: { applied: Array<{ changed: boolean }> };
    forbiddenHits: readonly string[];
  },
  plan: SurfacePlan
): SurfaceEnergyCandidate {
  return {
    id: candidate.id,
    text: candidate.text,
    force: plan.forceBindings[0]?.force ?? dominantForce(plan),
    evidenceIds: candidate.evidenceIds.map(String),
    importedPieceIds: candidate.importedPieceIds,
    languageActivation: candidate.score.activation,
    languageFit: candidate.score.fit,
    semanticPreservation: candidate.preservation.score,
    semanticObligations: candidate.semanticObligations,
    correctionAppliedCount: candidate.correction.applied.filter(item => item.changed).length,
    forbiddenSurfaceHits: candidate.forbiddenHits,
    boundaryDecisions: candidate.boundaryDecisions,
    metadata: toJsonValue({ path: candidate.path, style: candidate.style })
  };
}

export function walshSurfaceEnergyContext(
  input: SpeakInput,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  correctionInfluence: CorrectionStyleInfluence,
  basePriorPieces?: readonly ImportedSurfacePiece[]
): SurfaceEnergyContext {
  const audit = jsonRecord(plan.audit);
  const forbiddenForms = Array.isArray(audit.forbiddenSurfaceForms) ? audit.forbiddenSurfaceForms.map(jsonRecord) : [];
  const priorPieces = importedSurfacePieces(input, plan, undefined, basePriorPieces);
  const evidenceBoundaryText = input.evidence.map(span => span.text || span.textPreview).join("\n");
  const supportBoundaryText = `${input.entailment.claim.text}\n${evidenceBoundaryText}`;
  const requiredEntityTerms = plan.requiredTerms.filter(term => term.weight >= 0.82 && containsSurface(evidenceBoundaryText, term.text));
  const requiredNumberTerms = plan.requiredTerms.filter(term => term.weight >= 0.82 && containsSurface(supportBoundaryText, term.text));
  return {
    construct: input.construct,
    requestedAuthority: input.requestedAuthority,
    requirementField: input.requirementField,
    selectedProposal: input.selectedProposal,
    claimBases: input.claimBases ?? input.selectedProposal?.claims,
    requiredOutputFeatures: input.requiredOutputFeatures ?? input.requirementField?.requiredFeatures,
    prohibitedOutputFeatures: input.prohibitedOutputFeatures ?? input.requirementField?.prohibitedFeatures,
    revisionConstraints: input.revisionConstraints,
    surfacePlan: plan,
    discoursePlan,
    proofVerdict: proofGateVerdict(input.entailment),
    forceClass: input.entailment.force,
    expectedForce: plan.forceBindings[0]?.force ?? forceFromEntailment(input.entailment),
    field: input.field,
    fieldSummary: {
      alphaPressure: input.field.alphaTrace.surfaces.pressure,
      ppfMass: input.field.ppf.slice(0, 8).reduce((sum, item) => sum + item.mass, 0),
      contradictionPressure: input.field.alphaTrace.surfaces.contradiction,
      actionability: input.field.alphaTrace.surfaces.actionability
    },
    languagePrior: {
      activation: input.languageMemory.competenceVector.generationReliability,
      fit: input.languageMemory.competenceVector.phraseFluency,
      support: input.languageMemory.importedLanguagePriorCount / Math.max(1, input.languageMemory.importedLanguagePriorCount + 12),
      importedPieceIds: priorPieces.map(piece => piece.id),
      surfaces: priorPieces.map(piece => piece.text).slice(0, 48)
    },
    correction: {
      rules: input.correctionRules ?? [],
      termRewrites: correctionInfluence.preferredTerms,
      styleVector: correctionInfluence.styleVector,
      registerVector: correctionInfluence.registerVector
    },
    styleVector: correctionInfluence.styleVector ?? [plan.style.density, plan.style.formality, plan.style.creativity],
    registerVector: correctionInfluence.registerVector ?? plan.registerVector,
    boundaryProfile: plan.boundaryProfile,
    requiredEntities: requiredEntityTerms.filter(term => !invariantSymbols(term.text).some(symbol => symbol.kind === "number")).map(term => term.text),
    requiredNumbers: dominantConstructForce(plan.constructForces) === "ProgramConstruct"
      ? []
      : uniqueStrings(requiredNumberTerms.flatMap(term => invariantSymbols(term.text)).filter(symbol => symbol.kind === "number").map(symbol => symbol.text)),
    requiredCaveats: plan.caveatBindings.map(binding => binding.reason),
    forbiddenSurfaces: forbiddenForms.map(form => ({
      id: typeof form.id === "string" ? form.id : "surface.form.unknown",
      text: typeof form.text === "string" ? form.text : undefined
    })),
    directQuoteBindings: directQuoteBindingsFromPlan(plan),
    learnedPriorEvidenceIds: input.evidence.filter(span => evidenceForceClass(span).startsWith("learned_")).map(span => String(span.id)),
    directEvidenceIds: input.evidence.filter(span => evidenceForceClass(span) === "direct_evidence").map(span => String(span.id)),
    evidenceTexts: admittedEvidenceTexts(input),
    calibrationModels: input.calibrationModels,
    calibrationTaskClass: input.calibrationTaskClass ?? (isCreativeRequested(input, plan) ? CALIBRATION_TASK_CLASS_IDS.creativeGeneration : CALIBRATION_TASK_CLASS_IDS.sourceBoundQa)
  };
}

export function finalTransformationBaseline(text: string, input: SpeakInput): SurfaceTransformationBaseline {
  const claims = input.claimBases ?? input.selectedProposal?.claims ?? [];
  const claimSurfaces = claims.map(claim => claim.text.trim()).filter(surface => surface && containsSurface(text, surface));
  const requestedSurfaces = (input.requiredOutputFeatures ?? [])
    .map(feature => "surface" in feature && typeof feature.surface === "string" ? feature.surface.trim() : "")
    .filter(surface => surface && containsSurface(text, surface));
  const codeLiterals = uniqueStrings(claims
    .flatMap(claim => invariantSymbols(claim.text))
    .filter(symbol => symbol.kind === "symbol" && text.includes(symbol.text))
    .map(symbol => symbol.text));
  const preserveFormat = (input.requirementField?.formatConstraintStrength ?? 0) >= 0.5;
  const lines = text.split(/\r?\n/u);
  return {
    requiredSurfaces: uniqueStrings([...claimSurfaces, ...requestedSurfaces]),
    requiredCodeLiterals: codeLiterals,
    minimumLineCount: preserveFormat ? Math.max(1, lines.length) : undefined,
    minimumListMarkerCount: preserveFormat ? lines.filter(line => /^\s*(?:[-*+] |\d+[.)] )/u.test(line)).length : undefined,
    minimumCodeFenceCount: preserveFormat ? (text.match(/```/gu) ?? []).length : undefined
  };
}

export function finalFormattedSurface(text: string, input: SpeakInput, plan: SurfacePlan): string | undefined {
  if ((input.requirementField?.formatConstraintStrength ?? 0) < 0.5) return undefined;
  const lineEnding = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/u);
  const hasStructuralFormat = lines.length > 1 || lines.some(line => /^\s*(?:[-*+] |\d+[.)] )/u.test(line)) || text.includes("```");
  if (!hasStructuralFormat) return undefined;
  const cleaned = lines
    .map(line => stripInternalSurfaceArtifactTokens(line).trimEnd())
    .join(lineEnding)
    .trim();
  if (!cleaned) return undefined;
  void plan;
  return cleaned;
}

export function directQuoteBindingsFromPlan(plan: SurfacePlan): Array<{ id: string; text: string }> {
  const out: Array<{ id: string; text: string }> = [];
  for (const frame of plan.realizationFrames) {
    const constraints = jsonRecord(frame.realizationConstraints);
    const direct = constraints.directQuoteBindings;
    if (!Array.isArray(direct)) continue;
    for (const item of direct.map(jsonRecord)) {
      if (typeof item.id === "string" && typeof item.text === "string") out.push({ id: item.id, text: item.text });
    }
  }
  return out.slice(0, 24);
}

export function evidenceForceClass(span: EvidenceSpan): string {
  for (const value of [span.trustVector, span.provenance, span.languageHints, span.scriptHints]) {
    const found = findForceClass(value);
    if (found) return found;
  }
  return "";
}

export function findForceClass(value: JsonValue | undefined): string | undefined {
  if (typeof value === "string") return value === "direct_evidence" || value.startsWith("learned_") || value === "profile_excerpt_evidence" || value === "unknown_prior" ? value : undefined;
  if (!value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findForceClass(item);
      if (found) return found;
    }
    return undefined;
  }
  const record = value as Record<string, JsonValue>;
  for (const key of ["forceClass", "force_class", "class"]) {
    const found = findForceClass(record[key]);
    if (found) return found;
  }
  for (const child of Object.values(record)) {
    const found = findForceClass(child);
    if (found) return found;
  }
  return undefined;
}

export function programBehaviorPreservation(obligations: NonNullable<SurfaceEnergyCandidate["semanticObligations"]>): { score: number; missingTerms: string[]; audit: JsonValue } {
  const covered = new Set(obligations.coveredIds);
  const required = uniqueStrings([...obligations.requiredIds]);
  const missingTerms = required.filter(id => !covered.has(id));
  const score = required.length ? 1 - missingTerms.length / required.length : 0;
  return { score, missingTerms, audit: toJsonValue({ source: "mouth.semantic-preservation", basis: "source_owned_program_behavior", score, requiredIds: required, missingTerms }) };
}

export function semanticPreservation(input: { text: string; plan: SurfacePlan; entailment: SemanticEntailmentResult }): { score: number; missingTerms: string[]; audit: JsonValue } {
  const normalizedText = input.text.normalize("NFKC").toLocaleLowerCase();
  const force = dominantConstructForce(input.plan.constructForces);
  // A translation renders one specific realized point, not everything
  // entailment.claim.text happens to carry -- when claim.text is a broader
  // composite (e.g. this turn's evidence anchoring pulled in unrelated
  // workspace facts alongside the actual translated sentence), a
  // "claim"-sourced required term absent from the realized points
  // themselves isn't something this translation was ever meant to
  // preserve. Mirrors the existing CreativeConstruct scoping below for the
  // same reason; only "claim"-sourced terms are scoped -- construct/
  // language-memory/correction-sourced required terms still apply in full.
  const translationConstruct = force === "TranslationConstruct";
  const realizedPointsText = input.plan.orderedPoints.map(point => point.proposition).join(" ");
  const requiredTerms = input.plan.requiredTerms.filter(term =>
    term.weight >= 0.45 && (!translationConstruct || term.source !== "claim" || containsSurface(realizedPointsText, term.text))
  );
  const missingTerms = requiredTerms.filter(term => !normalizedText.includes(term.text.normalize("NFKC").toLocaleLowerCase())).map(term => term.text);
  const requiredNumbers = invariantSymbols(force === "CreativeConstruct" || translationConstruct
    ? realizedPointsText
    : input.entailment.claim.text).filter(symbol => symbol.kind === "number").map(symbol => symbol.text);
  const missingNumbers = requiredNumbers.filter(number => !input.text.includes(number));
  const unsupportedNumbers = invariantSymbols(input.text)
    .filter(symbol => symbol.kind === "number")
    .map(symbol => symbol.text)
    .filter(number => !requiredNumbers.includes(number) && !input.plan.orderedPoints.some(point => point.proposition.includes(number)));
  const proofSensitive = force === "FactualConstruct" || force === "InferenceConstruct" || force === "TranslationConstruct";
  const penalty = missingTerms.length + missingNumbers.length * 2 + (proofSensitive ? unsupportedNumbers.length * 2 : 0);
  const score = clamp01(1 - penalty / Math.max(4, requiredTerms.length + requiredNumbers.length * 2 + (proofSensitive ? 2 : 0)));
  return {
    score,
    missingTerms: [...missingTerms, ...missingNumbers, ...unsupportedNumbers.map(number => `unsupported:${number}`)],
    audit: toJsonValue({
      source: "mouth.semantic-preservation",
      constructForce: force,
      requiredTerms,
      missingTerms,
      requiredNumbers,
      missingNumbers,
      unsupportedNumbers,
      score
    })
  };
}

export function outputEvidenceRefs(input: SpeakInput, plan: SurfacePlan, selectedEvidenceIds: readonly EvidenceId[] | undefined): EvidenceId[] {
  const planEvidenceIds = plan.evidenceBindings.map(binding => binding.evidenceId);
  const invention = inventionConstructState(input.construct);
  if (!invention) return [...new Set((selectedEvidenceIds ?? planEvidenceIds).map(id => id as EvidenceId))];
  const allowed = new Set(invention.basisEvidenceIds.map(String));
  const available = new Set(input.evidence.map(span => String(span.id)));
  const participatingIds = selectedEvidenceIds === undefined
    ? planEvidenceIds
    : selectedEvidenceIds;
  return [...new Set(participatingIds)]
    .filter(id => allowed.has(String(id)) && available.has(String(id)))
    .map(id => id as EvidenceId);
}

export function uncertaintyMarkers(plan: SurfacePlan, preservation: { score: number; missingTerms: string[] }, construct?: ConstructGraph): UncertaintyMarker[] {
  const markers: UncertaintyMarker[] = [];
  for (const point of plan.orderedPoints) {
    if (point.force === "underdetermined") markers.push({ pointId: point.id, reason: point.caveat ?? "underdetermined support", severity: "medium" });
    if (point.force === "contradicted") markers.push({ pointId: point.id, reason: point.caveat ?? point.proposition, severity: "high" });
  }
  const invention = construct ? inventionConstructState(construct) : undefined;
  for (const claim of invention?.claimBasis ?? []) {
    if (claim.kind !== "performance_prediction" && claim.force !== "conjectured") continue;
    markers.push({ pointId: claim.id, reason: "surface.uncertainty.untested_performance_claim", severity: "medium" });
  }
  if (invention?.untestedPerformanceClaim && !markers.some(marker => marker.reason === "surface.uncertainty.untested_performance_claim")) {
    markers.push({ pointId: invention.nodeId, reason: "surface.uncertainty.untested_performance_claim", severity: "medium" });
  }
  if (preservation.missingTerms.length) markers.push({ pointId: plan.thesis ?? "surface", reason: `surface.uncertainty.required_terms_missing:${preservation.missingTerms.length}`, severity: preservation.score < 0.5 ? "high" : "medium" });
  return markers.slice(0, 8);
}

export function normalizeStyle(style: StyleProfile | undefined, correctionInfluence: CorrectionStyleInfluence): Required<StyleProfile> {
  const name = correctionInfluence.tone ?? style?.name ?? "surface.style.default";
  return {
    name,
    density: clamp01(style?.density ?? calibrated("mouth.style_default.density")),
    formality: clamp01(style?.formality ?? calibrated("mouth.style_default.formality")),
    creativity: clamp01(style?.creativity ?? calibrated("mouth.style_default.creativity")),
    exposeProofTerms: Boolean(style?.exposeProofTerms)
  };
}

export function styleProfileFrom(style: Required<StyleProfile>, correctionInfluence: CorrectionStyleInfluence): StyleProfileId {
  if (correctionInfluence.styleTags.length) return `surface.style.corrected:${correctionInfluence.styleTags[0]}`;
  const densityBand = Math.round(style.density * 4);
  const formalityBand = Math.round(style.formality * 4);
  const creativityBand = Math.round(style.creativity * 4);
  return `surface.style.vector.${densityBand}.${formalityBand}.${creativityBand}`;
}

export function registerIdFrom(registerVector: RegisterVector | undefined): RegisterId | undefined {
  if (!registerVector?.length) return undefined;
  return `surface.register.vector.${registerVector.map(value => Math.round(clamp01(Math.abs(value)) * 9)).slice(0, 6).join(".")}`;
}

export function languageIdFromProfile(profile: LanguageProfile): string {
  return profile.id || "und";
}

export function inferConstructForces(input: SpeakInput): ConstructForceInferenceResult<ConstructOutputForce> {
  type ForceSignalSource = "construct_graph" | "semantic_proof" | "field_state" | "language_target" | "correction_rule";
  const rows: Array<{ id: ConstructOutputForce; weight: number; source: string; evidence: Array<{ signalId: string; source: ForceSignalSource; weight: number; support: number }> }> = [];
  const hasFamily = (suffix: string) => input.construct.nodes.some(node => node.kind === suffix || node.id.endsWith(suffix));
  const add = (id: ConstructOutputForce, weight: number, source: string, signalId: string, signalSource: ForceSignalSource, support = weight) => rows.push({
    id,
    weight: clamp01(weight),
    source,
    evidence: [{ signalId, source: signalSource, weight: clamp01(weight), support: clamp01(support) }]
  });
  const support = clamp01(input.entailment.support);
  const contradiction = clamp01(input.entailment.contradiction);
  // requestedAuthority alone no longer injects a maximum-weight (1.0)
  // construct force -- there is no such thing as a "creative turn"/
  // "translation turn" that content must conform to just because it was
  // routed that way. Real content signals below (an actual invention
  // construct, artifacts, a genuinely differing target language) already
  // carry high enough weight (0.74-0.78) to dominate when the content
  // actually is creative/translated; this stops an authority label with
  // no corresponding content from forcing that dominance by itself.
  add("ConversationConstruct", calibrated("mouth.force.conversation_base") + Math.max(0, calibrated("mouth.force.conversation_headroom") - support * calibrated("mouth.force.conversation_support_weight") - contradiction * calibrated("mouth.force.conversation_contradiction_weight")), "force.surface.default", "signal.surface.default", "field_state");
  add("ExplanationConstruct", calibrated("mouth.force.explanation_base") + Math.min(calibrated("mouth.force.explanation_obligation_cap"), input.entailment.obligations.length / calibrated("mouth.force.explanation_obligation_scale")), "force.semantic.obligations", "signal.semantic.obligation_count", "semantic_proof", input.entailment.obligations.length / 18);
  if (learningAllowsFactualSurface(input.learningDecision) && proofGateAllowsFactualSurface(input.entailment, input.proofPosture) && (input.entailment.force === "proved" || input.entailment.evidenceIds.length)) add("FactualConstruct", calibrated("mouth.force.factual_base") + support * calibrated("mouth.force.factual_support_weight"), "force.semantic.certified", "signal.semantic.certified_evidence", "semantic_proof", support);
  if (input.entailment.force === "inferred") add("InferenceConstruct", calibrated("mouth.force.inference_base") + support * calibrated("mouth.force.inference_support_weight"), "force.semantic.inferred", "signal.semantic.inferred_force", "semantic_proof", support);
  if (input.entailment.force === "conjectured" || input.entailment.force === "invented") add("ConjectureConstruct", calibrated("mouth.force.conjecture_base") + input.field.alphaTrace.surfaces.drift * calibrated("mouth.force.conjecture_drift_weight"), "force.field.drift", "signal.field.drift", "field_state", input.field.alphaTrace.surfaces.drift);
  if (input.construct.program || hasFamily("construct:program")) add("ProgramConstruct", input.construct.program ? calibrated("mouth.force.program_present") : calibrated("mouth.force.program_family_only"), "force.construct.program", "signal.construct.program", "construct_graph", input.construct.program ? 1 : 0.62);
  if (input.construct.artifacts.length && !input.construct.program) add("CreativeConstruct", calibrated("mouth.force.creative_artifact_base") + input.field.alphaTrace.surfaces.drift * calibrated("mouth.force.creative_artifact_drift_weight"), "force.construct.artifact", "signal.construct.artifact", "construct_graph", input.construct.artifacts.length / 6);
  if (input.construct.nodes.some(node => node.kind === "construct:prediction")) add("ConjectureConstruct", calibrated("mouth.force.prediction"), "force.construct.prediction", "signal.construct.prediction", "construct_graph", 0.74);
  if (input.construct.nodes.some(node => node.kind === "construct:invention")) add("CreativeConstruct", calibrated("mouth.force.invention"), "force.construct.invention", "signal.construct.invention", "construct_graph", 0.74);
  const semanticAnswer = semanticAnswerConstructState(input.construct);
  if (semanticAnswer) add("InferenceConstruct", calibrated("mouth.force.semantic_answer"), "force.construct.semantic_answer", "signal.construct.semantic_answer", "construct_graph", semanticAnswer.selectedFacts.length / Math.max(1, semanticAnswer.selectedFacts.length + 2));
  const targetIdentityDiffers = input.targetLanguageIdentityId
    ? input.languageMemory.scope.languageId !== input.targetLanguageIdentityId
    : input.targetLanguage !== languageIdFromProfile(input.languageProfile);
  if (!semanticAnswer && input.targetLanguage && input.targetLanguage !== "und" && targetIdentityDiffers) add("TranslationConstruct", calibrated("mouth.force.translation"), "force.language.target", "signal.language.target_differs", "language_target");
  if (hasFamily("construct:action_plan")) add("PlanningConstruct", calibrated("mouth.force.planning_base") + input.field.alphaTrace.surfaces.actionability * calibrated("mouth.force.planning_actionability_weight"), "force.construct.plan", "signal.construct.action_plan", "construct_graph", input.field.alphaTrace.surfaces.actionability);
  const importSummarySurface = forceAwareHydratedAnswerSurface(input);
  if (importSummarySurface) add("ImportSummaryConstruct", calibrated("mouth.force.import_summary"), "force.brain.learned_prior_summary", importSummarySurface.policy.reasonId, "field_state", importSummarySurface.support);
  if ((input.correctionRules ?? []).some(rule => rule.ruleKind === "preferred_surface" || rule.ruleKind === "terminology_preference" || rule.ruleKind === "script_preference")) add("RewriteConstruct", calibrated("mouth.force.rewrite"), "force.correction.surface", "signal.correction.surface_rule", "correction_rule");
  const ranked = rows.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id)).slice(0, 8);
  return {
    rows: ranked,
    audit: toJsonValue({
      source: "mouth.force-inference",
      mode: "structured_signals",
      rows: ranked.map(row => ({ id: row.id, weight: row.weight, source: row.source, evidence: row.evidence }))
    })
  };
}

export function dominantConstructForce(forces: readonly SurfacePlan["constructForces"][number][]): ConstructOutputForce {
  return forces[0]?.id ?? "ConversationConstruct";
}

export function isCreativeRequested(input: SpeakInput, plan?: SurfacePlan): boolean {
  return input.requestedAuthority === "creative" ||
    Boolean(inventionConstructState(input.construct)) ||
    Boolean(plan?.constructForces.some(force => force.id === "CreativeConstruct" && force.weight >= 0.4));
}

export function constructNodeForForce(construct: ConstructGraph, force: ConstructOutputForce): ConstructNodeId | undefined {
  if (force === "ProgramConstruct") return construct.nodes.find(node => node.kind === "construct:program")?.id ?? construct.program?.id;
  if (force === "CreativeConstruct") return inventionConstructState(construct)?.nodeId ?? construct.nodes.find(node => node.kind === "construct:invention")?.id;
  if (force === "PlanningConstruct") return construct.nodes.find(node => node.kind === "construct:action_plan")?.id;
  if (force === "TranslationConstruct") return construct.nodes.find(node => node.kind === "construct:translation")?.id;
  if (force === "ImportSummaryConstruct") return construct.nodes.find(node => node.kind === "construct:learning_plan")?.id ?? construct.nodes.find(node => node.kind === "construct:answer")?.id;
  if (force === "InferenceConstruct") return construct.nodes.find(node => node.kind === "construct:semantic_answer")?.id ?? construct.nodes.find(node => node.kind === "construct:graph_node_answer")?.id ?? construct.nodes.find(node => node.kind === "construct:answer")?.id ?? construct.nodes[0]?.id;
  return construct.nodes.find(node => node.kind === "construct:answer")?.id ?? construct.nodes[0]?.id;
}

export function outputForceFromConstruct(entailment: SemanticEntailmentResult, force: ConstructOutputForce): OutputForce {
  if (force === "CreativeConstruct") return "creative";
  if (force === "ConjectureConstruct") return "underdetermined";
  if (force === "InferenceConstruct") return "bounded";
  if (force === "ImportSummaryConstruct") return "underdetermined";
  return forceFromEntailment(entailment);
}

export function answerFromConstruct(input: SpeakInput, force: ConstructOutputForce): string {
  const generated = generatedConstructSurface(input.construct);
  if (generated && force !== "CreativeConstruct") return generated.text;
  if (insufficientSupportConstructState(input.construct)) return "";
  if (force === "ProgramConstruct" && input.construct.program) return "";
  if (force === "CreativeConstruct" || input.entailment.force === "invented") return "";
  // The subject, not the raw request: the span that answers the question is chosen by what the question is about.
  // Echo detection elsewhere in this file keeps the raw request, because repeating an instruction back is still an echo.
  return answerFromObligations(input.entailment, input.evidence, mouthSubjectText(input), { allowClaimBoundary: claimSurfaceBoundaryAllowed(input, force) });
}

export function answerPolicyFor(input: SpeakInput): ForceAwareAnswerPolicy {
  const proofVerdict = proofGateVerdict(input.entailment);
  if (input.requestedAuthority === "translation") return forceAwarePolicy("translation", "force.policy.requested_translation", false);
  if (input.requestedAuthority === "creative" || inventionConstructState(input.construct)) return forceAwarePolicy("creative", "force.policy.requested_creative", false);
  if (proofVerdict === "certified") return forceAwarePolicy("certified_fact", "force.policy.certified_fact", true);
  if (proofVerdict === "source_bound_only") return forceAwarePolicy("source_bound", "force.policy.source_bound", false);
  if (semanticAnswerConstructState(input.construct)) return forceAwarePolicy("inference", "force.policy.semantic_answer", false, "import_bound");
  if (graphNodeAnswerConstructRow(input.construct)) return forceAwarePolicy("inference", "force.policy.graph_node_answer", false, "import_bound");
  if (insufficientSupportConstructState(input.construct)) return forceAwarePolicy("conversation", "force.policy.insufficient_relevance", false);
  const importSummary = forceAwareHydratedAnswerSurface(input);
  if (importSummary) return importSummary.policy;
  if (input.entailment.force === "inferred") return forceAwarePolicy("inference", "force.policy.inference", false);
  if (input.entailment.force === "conjectured" || input.entailment.force === "invented") return forceAwarePolicy("conjecture", "force.policy.conjecture", false);
  return forceAwarePolicy("conversation", "force.policy.conversation", false);
}

export function forceAwarePolicy(policyId: ForceAwareAnswerPolicyId, reasonId: string, allowsExternalFactCertification: boolean, boundaryId?: ForceAwareAnswerPolicyId): ForceAwareAnswerPolicy {
  return { policyId, boundaryId, reasonId, allowsExternalFactCertification };
}

export function forceAwareHydratedAnswerSurface(input: SpeakInput): ForceAwareSurface | undefined {
  void input;
  return undefined;
}

export function importSummaryRequested(text: string): boolean {
  const units = new Set(splitWhitespace(tidySurface(text)).map(unit => stripOuterSurfaceBoundary(unit).toLocaleLowerCase()).filter(Boolean));
  const asksImport = units.has("scce2") || units.has("import") || units.has("imported") || units.has("shard") || units.has("brain-import");
  const asksInspect = units.has("summary") || units.has("status") || units.has("inspect") || units.has("debug");
  return asksImport && asksInspect;
}

export function importSummarySurfaceText(input: SpeakInput): string {
  void input;
  return "";
}

/** The request's own words decide which sentences survive; meaning decides whether the cut may be spoken. Pure. */
export function recomposedFromSource(text: string, input: SpeakInput): string | undefined {
  if (!surfaceIsVerbatimSource(text, input)) return undefined;
  const units = mouthCoverageUnits(input);
  const covers = (sentence: string) => units.some(unit => containsSurface(sentence.toLocaleLowerCase(), unit.toLocaleLowerCase()));
  // An aside carrying a number, a code, or a word the request asked about is content, and content is never cut.
  const trimmedText = withoutBracketedAsides(text, content =>
    covers(content) || invariantSymbols(content).some(symbol => symbol.kind !== "entity"));
  const sentences = splitUnicodeSurfaceSentences(trimmedText).map(sentence => sentence.trim()).filter(Boolean);
  if (!sentences.length) return undefined;
  // A continuation attaches to what precedes it, so a sentence answering the request carries the next one along.
  const covered = sentences.map((sentence, index) => index === 0 || covers(sentence));
  const kept = sentences.filter((_, index) => covered[index] === true || covered[index - 1] === true);
  const candidate = tidySurfaceText(kept.join(" ")).trim();
  if (!candidate || candidate === collapseWhitespace(text)) return undefined;
  if (!structurallyCompleteSurface(candidate)) return undefined;
  if (units.length && !covers(candidate)) return undefined;
  return meaningSurvives(candidate, sourceExcerptFacts(input), input) ? candidate : undefined;
}

export function brainImportSummary(markerValue: JsonValue | undefined): {
  activeBrainVersion: string;
  activeImportRunIds: string[];
  leadImportRunId: string;
  importRunCount: number;
  graphShardCount: number;
  graphNodeCount: number;
  graphEdgeCount: number;
  hyperedgeCount: number;
  learnedPriorCount: number;
  graphPriorCount: number;
  languagePriorCount: number;
  programPriorCount: number;
  directEvidenceCount: number;
  profileExcerptEvidenceCount: number;
  unsupportedSectionCount: number;
  unknownPriorCount: number;
} {
  const marker = jsonRecord(markerValue);
  const activeImportRunIds = stringArrayFromJson(marker.activeImportRunIds);
  const runs = arrayRecords(marker.runs);
  const forceClasses = mergeCounts(runs.map(run => countRecord(run.forceClasses)));
  const rowCounts = mergeCounts(runs.map(run => countRecord(run.rowCounts)));
  const unsupportedSectionCount = Math.max(
    0,
    numberFromJson(marker.unsupportedSectionCount),
    sumNumbers(runs.map(run => numberFromJson(run.unsupportedSectionCount))),
    sumNumbers(runs.map(run => arrayLength(run.unsupportedSections))),
    countWarningsWithPrefix(runs, "unsupported section ")
  );
  const unknownSectionCount = Math.max(
    0,
    numberFromJson(marker.unknownSectionCount),
    sumNumbers(runs.map(run => arrayLength(run.unknownSections))),
    countWarningsWithPrefix(runs, "unknown section ")
  );
  const graphShardCount = Math.max(0, forceClasses.learned_concept_prior ?? 0);
  const graphNodeCount = Math.max(0, rowCounts.graph_nodes ?? 0);
  const graphEdgeCount = Math.max(0, rowCounts.graph_edges ?? 0);
  const hyperedgeCount = Math.max(0, rowCounts.graph_hyperedges ?? 0);
  return {
    activeBrainVersion: stringFromJson(marker.activeBrainVersion),
    activeImportRunIds,
    leadImportRunId: activeImportRunIds[0] || stringFromJson(runs[0]?.importRunId) || "none",
    importRunCount: Math.max(activeImportRunIds.length, runs.length),
    graphShardCount,
    graphNodeCount,
    graphEdgeCount,
    hyperedgeCount,
    learnedPriorCount: numberFromJson(marker.importedLearnedPriorCount),
    graphPriorCount: numberFromJson(marker.importedGraphPriorCount),
    languagePriorCount: numberFromJson(marker.importedLanguagePriorCount),
    programPriorCount: numberFromJson(marker.importedProgramPriorCount),
    directEvidenceCount: numberFromJson(marker.importedDirectEvidenceCount),
    profileExcerptEvidenceCount: numberFromJson(marker.profileExcerptEvidenceCount),
    unsupportedSectionCount,
    unknownPriorCount: Math.max(numberFromJson(marker.unknownPriorCount), unknownSectionCount, forceClasses.unknown_prior ?? 0)
  };
}

/** A claim no source spells is a re-spelling of one, not a quotation: "at 2026-06-27t10 : 00" is not the logged time. */
export function obligationClaimSpelled(claimText: string, evidence: readonly EvidenceSpan[], claim: string): boolean {
  const needle = collapseWhitespace(claimText).trim().toLocaleLowerCase();
  if (!needle) return false;
  return [claim, ...evidence.map(span => span.text || span.textPreview || "")]
    .some(source => collapseWhitespace(source).toLocaleLowerCase().includes(needle));
}

export function answerFromObligations(entailment: SemanticEntailmentResult, evidence: readonly EvidenceSpan[], requestText: string, options: { allowClaimBoundary?: boolean } = {}): string {
  const proofVerdict = proofGateVerdict(entailment);
  if (proofVerdict === "contradicted") {
    const contradictionSurface = boundarySurfaceFromRuntime(entailment, evidence, proofVerdict);
    if (contradictionSurface) return contradictionSurface;
  }
  // The turn already chose its answer, and "selected-evidence-bound" is the marker saying so. Without this the mouth
  // re-derives a surface from obligations that were compiled against the ORIGINAL claim, so a turn could select one
  // sentence and speak another: measured on "Who was Charles Babbage?", the plan selected "Charles Babbage and Ada
  // Lovelace conceived the first programmable computer" and an obligation carrying unrelated trivia from the same
  // article won here instead. The bound text is a verified verbatim substring of its evidence, and it still has to
  // clear the same echo check every other branch does.
  const boundClaim = entailment.boundaries.includes("selected-evidence-bound") ? tidySurface(entailment.claim.text) : "";
  if (boundClaim && !questionEchoHits(boundClaim, requestText).length) return boundClaim;
  const satisfiedObligations = entailment.obligations.filter(item =>
    item.status === "satisfied" &&
    (options.allowClaimBoundary || item.evidenceIds.length > 0 || !questionEchoHits(item.claimText, requestText).length)
  );
  // Real bug, confirmed live: for "when was Ada Lovelace born?", the real
  // birth date sits inside a parenthetical aside in the source sentence
  // ("... (10 December 1815 - 27 November 1852) ..."), which this
  // obligation extractor's word-level splitting doesn't recognize as
  // answering "when...born". What it *does* mark "satisfied" is a set of
  // trivial fragments already present in the question itself --
  // "Ada Lovelace" (entity), "lovelace" (predicate), "when was ada
  // lovelace" (role) -- each one trivially true (the words appear in
  // evidence) but none of them an answer to anything. questionEchoHits
  // alone doesn't catch these: a short fragment doesn't have enough
  // n-gram overlap with the *full* question to register as an "echo" by
  // that check, even though it's a verbatim substring of it. A
  // source_version-kind claim is never natural-language content either
  // (it's a raw version-id hash). Excluding both classes and never
  // falling back to a merely-satisfied-but-uninformative fragment lets
  // this function's own existing degradation chain below (real evidence
  // sentence -> claim text -> honest boundary surface) only as a genuine
  // last resort: confirmed live that with no fallback at all, a query
  // where *nothing* satisfied is informative falls all the way through to
  // the unbounded raw-evidence-dump tier (the whole article, unclipped) --
  // a real regression, worse than a short wrong fragment. Still prefer an
  // informative satisfied obligation when one exists.
  const informative = satisfiedObligations.find(item =>
    item.kind !== "source_version" && !containsSurface(requestText, item.claimText) && obligationClaimSpelled(item.claimText, evidence, entailment.claim.text)
  );
  if (informative?.claimText) return informative.claimText;
  // Real answer, not a fallback fragment: the obligation machinery above
  // can only *verify* a date literal the claim already contains, so an
  // open "when was X born?" question -- no date of its own to verify --
  // never gets a satisfied temporal obligation no matter how good the
  // evidence is. extractTemporalAnswerFromEvidence pulls a real date
  // straight from evidence for recognizably temporal questions; returns
  // undefined (never a guess) for anything else.
  const temporalAnswer = extractTemporalAnswerFromEvidence(requestText, evidence);
  if (temporalAnswer) return temporalAnswer;
  // entailment.claim.text is usually just the raw question restated (an
  // echo risk, hence gated behind allowClaimBoundary below) -- but on the
  // graph-inference path it's reseeded to a real, complete, evidence-
  // derived sentence. When it genuinely diverges from the question and
  // doesn't echo it, that reseeded sentence is a better answer than an
  // arbitrary single-word satisfied obligation like "It".
  const reseededClaim = tidySurface(entailment.claim.text);
  if (reseededClaim && reseededClaim.length > requestText.length && !questionEchoHits(reseededClaim, requestText).length) return reseededClaim;
  // Same exclusion the informative branch above applies, which this fallback skipped: an obligation carrying
  // evidence clears satisfiedObligations even when its whole claim is a fragment of the question, so "What is the
  // capital of France?" answered "France" and "Who first synthesised Xylor-7?" answered "Xylor-7" -- verbatim
  // pieces of the question, each trivially true and neither an answer. The block above already states the rule
  // ("never falling back to a merely-satisfied-but-uninformative fragment"); it just was not applied here, so the
  // honest boundary surface below was unreachable whenever any fragment happened to be satisfied.
  const satisfied = [satisfiedObligations.find(item => item.kind !== "source_version"), satisfiedObligations[0]]
    .find(item => item?.claimText && !containsSurface(requestText, item.claimText) && obligationClaimSpelled(item.claimText, evidence, entailment.claim.text));
  if (satisfied?.claimText) return satisfied.claimText;
  // Real bug, confirmed live: this fallback used to hand back an entire
  // evidence span's full text/textPreview unbounded -- normalizeEvidenceSentence
  // only trims whitespace, it never actually extracts a sentence despite
  // the name. Reachable in practice (a satisfied-but-uninformative
  // fragment no longer masks it), it produced a multi-paragraph raw
  // article dump as "the answer". Taking just the first real sentence
  // keeps this an honest, evidence-backed last resort instead of a dump.
  // Heading-aware tidy segmentation, skipping heading-only segments: the
  // whitespace-collapsed split glued "# Title" onto the first prose
  // sentence and this fallback spoke the heading as part of the answer.
  const sourceText = evidence
    .flatMap(span => splitTidySurfaceSentences(span.textPreview || span.text || ""))
    .find(sentence => Boolean(sentence) && !isHeadingSurface(sentence));
  if (sourceText) return sourceText;
  const claimText = normalizeEvidenceSentence(entailment.claim.text);
  if (claimText && options.allowClaimBoundary) return claimText;
  if (proofVerdict === "source_bound_only") {
    const sourceBoundary = boundarySurfaceFromRuntime(entailment, evidence, proofVerdict);
    if (sourceBoundary) return sourceBoundary;
  }
  return unsupportedAnswerBoundarySurface();
}

export function claimSurfaceBoundaryAllowed(input: SpeakInput, force?: ConstructOutputForce): boolean {
  if (force === "TranslationConstruct") return true;
  if (input.construct.nodes.some(node => node.kind === "construct:translation" || node.kind === "construct:rewrite")) return true;
  if (input.entailment.obligations.some(obligation => obligation.kind === "transform" && obligation.status === "satisfied")) return true;
  return (input.correctionRules ?? []).some(rule =>
    Boolean(rule.replacement) &&
    (rule.ruleKind === "preferred_surface" ||
      rule.ruleKind === "terminology_preference" ||
      rule.ruleKind === "translation_preference" ||
      rule.ruleKind === "pronunciation_or_transliteration" ||
      rule.ruleKind === "script_preference")
  );
}

export function unsupportedAnswerBoundarySurface(locale?: string): string {
  void locale;
  return "";
}

export function obligationPointText(claimText: string, reason: string, status: string): string {
  const claim = claimText.trim();
  const spokenClaim = looksLikeInternalDiagnosticCode(claim.toLocaleLowerCase()) ? "" : claim;
  const spokenReason = surfaceCaveatReason(reason) ?? "";
  const base = normalizeEvidenceSentence(spokenClaim || spokenReason);
  if (!base) return "";
  if (status === "contradicted") return spokenReason || base;
  return base;
}

export function semanticSlotSurface(value: JsonValue): string {
  const surfaces: string[] = [];
  const visit = (item: JsonValue, depth: number) => {
    if (depth > 4 || surfaces.length >= 24) return;
    if (typeof item === "string") {
      const clean = normalizeEvidenceSentence(item);
      if (clean && !looksLikeInternalDiagnosticCode(clean.toLocaleLowerCase()) && !containsUnresolvedSurfaceKey(clean)) surfaces.push(clean);
      return;
    }
    if (typeof item === "number" || typeof item === "boolean") {
      surfaces.push(String(item));
      return;
    }
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
      return;
    }
    if (item && typeof item === "object") {
      for (const child of Object.values(item)) visit(child, depth + 1);
    }
  };
  visit(value, 0);
  return uniqueStrings(surfaces).join(" ");
}

export function admittedSemanticSlotSurface(input: SpeakInput, roleId: string, value: JsonValue): string {
  const surface = semanticSlotSurface(value);
  if (roleId !== "mouth.role.action.preview" || !surface) return surface;
  const governedSurface = governedActionPreviewSurface(input.selectedCandidate);
  return governedSurface && tidySurface(governedSurface) === tidySurface(surface) ? surface : "";
}

export function caveatFor(entailment: SemanticEntailmentResult): string | undefined {
  const proofVerdict = proofGateVerdict(entailment);
  if (proofVerdict && proofVerdict !== "certified") return boundarySurfaceFromRuntime(entailment, [], proofVerdict);
  if (entailment.verdict === "contradicted") return surfaceCaveatReason(entailment.counterexamples[0]?.reason);
  return undefined;
}

export function boundarySurfaceFromRuntime(entailment: SemanticEntailmentResult, evidence: readonly EvidenceSpan[], verdict: ProofGateVerdict): string {
  if (verdict === "contradicted") {
    const reason = surfaceCaveatReason(entailment.counterexamples[0]?.reason);
    if (reason) return reason;
  }
  if (verdict === "source_bound_only") {
    const excerpt = evidence.find(span => evidenceForceClass(span) === "profile_excerpt_evidence");
    const text = normalizeEvidenceSentence(excerpt?.textPreview || excerpt?.text || "");
    if (text) return text;
  }
  return "";
}

export function surfaceCaveatReason(reason: string | undefined): string | undefined {
  const clean = reason?.trim();
  if (!clean) return undefined;
  const lower = clean.toLocaleLowerCase();
  if (lower.startsWith("surface.")) return undefined;
  if (lower.startsWith("candidate-")) return undefined;
  if (lower.startsWith("proof-")) return undefined;
  if (looksLikeInternalDiagnosticCode(lower)) return undefined;
  if (lower.includes("-threshold")) return undefined;
  if (lower.includes("mapping-below")) return undefined;
  return clean;
}

export function looksLikeInternalDiagnosticCode(value: string): boolean {
  if (containsInternalSurfaceArtifact(value)) return true;
  if (/^[lp]+(?:\|[lp]+)*\s*:/u.test(value)) return true;
  let hasSeparator = false;
  for (const ch of value) if (ch === "-" || ch === "_" || ch === "." || ch === ":") hasSeparator = true;
  if (!hasSeparator) return false;
  let hasDigit = false;
  for (const ch of value) {
    if (ch === " " || ch === "\t" || ch === "\n") return false;
    if (ch === "-" || ch === "_" || ch === "." || ch === ":") continue;
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 48 && cp <= 57) {
      hasDigit = true;
      continue;
    }
    if (cp >= 97 && cp <= 122) continue;
    return false;
  }
  if (hasDigit) return false;
  return true;
}

export function stripInternalSurfaceArtifacts(text: string): string {
  const cleanedSentences: string[] = [];
  for (const sentence of splitSurfaceSentences(text)) {
    const stripped = stripInternalSurfaceArtifactTokens(sentence).trim();
    if (!stripped || containsOnlyInternalSurfaceArtifacts(stripped)) continue;
    cleanedSentences.push(stripped);
  }
  const cleaned = tidySurface(cleanedSentences.join(" "));
  if (cleaned) return cleaned;
  return tidySurface(stripInternalSurfaceArtifactTokens(text));
}

export function containsSurfaceRealizerTelemetry(text: string): boolean {
  const lower = text.toLocaleLowerCase();
  return lower.includes("scce.surface.realizer") ||
    lower.includes("surface.point=") ||
    lower.includes("surface.limit=") ||
    lower.includes("surface.grounding=") ||
    lower.includes("surface.ref=");
}

export function stripInternalSurfaceArtifactTokens(text: string): string {
  return text
    .replace(/\{[^{}]*scce\.surface\.realizer[^{}]*\}/giu, " ")
    .replace(/\bsemantic\.answer\.meaning_slot\.[A-Za-z0-9_.:-]+\b/giu, "")
    .replace(/\bsurface\.(?:point|limit|grounding|ref)\s*=\s*[^\n.?!]*(?:[.?!]|\n|$)/giu, " ")
    .replace(/\b(?:(?:language_profile|source_version|scce2_import_run|source_import_run|graph_node|graph_edge|proof_trace|relation_role|slot_graph|slot_answer)_[A-Za-z0-9_:.:-]+|(?:node|edge|relation|hyperedge)_[0-9a-f]{32,64})\b/giu, "")
    .replace(/\s+([,.;:!?])/gu, "$1")
    .replace(/\s{2,}/gu, " ");
}

export function containsOnlyInternalSurfaceArtifacts(text: string): boolean {
  const stripped = stripInternalSurfaceArtifactTokens(text).replace(/[.,;:!?()\[\]{}"'`\s-]+/gu, "");
  return stripped.length === 0;
}

export function containsInternalSurfaceArtifact(text: string): boolean {
  return /scce\.surface\.realizer/iu.test(text) ||
    /\bsemantic\.answer\.meaning_slot\.[A-Za-z0-9_.:-]+\b/iu.test(text) ||
    /\bsurface\.(?:point|limit|grounding|ref)\s*=/iu.test(text) ||
    /\b(?:(?:language_profile|source_version|scce2_import_run|source_import_run|graph_node|graph_edge|proof_trace|relation_role|slot_graph|slot_answer)_[A-Za-z0-9_:.:-]+|(?:node|edge|relation|hyperedge)_[0-9a-f]{32,64})\b/iu.test(text) ||
    containsInternalGraphFeatureSurface(text);
}

/** Whether a surface carries request-pattern feature keys or the pattern separator; for callers outside the mouth
 *  (the creative section generator draws on the same learned models). Pure. */
export function surfaceCarriesInternalFeatureKeys(text: string): boolean {
  return containsInternalGraphFeatureSurface(text);
}

export function containsInternalGraphFeatureSurface(text: string): boolean {
  // Request-pattern feature keys ("any:what", "start:what", "end:...") and the invisible separator the pattern
  // compiler joins them with are not language: a learned surface built from them read "what year did ⁣ any:what
  // ⁣ start:what ⁣ What is Alaska's official state dinosaur?" (live 2026-09-10).
  return /(?:^|\s)(?:sym:[^\s|]+|bi:[^\s|]+\|[^\s|]+|tri:[^\s|]+\|[^\s|]+\|[^\s|]+|char:\S+|(?:any|start|end):\S+)(?:$|\s)/u.test(text)
    || /⁣/u.test(text);
}

export function containsStructuredCandidateTelemetry(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("{") && (
    /"schema"\s*:\s*"scce\.surface\.candidate\.v1"/iu.test(trimmed) ||
    /"candidateKind"\s*:/iu.test(trimmed) ||
    /"activeFeatures"\s*:/iu.test(trimmed) ||
    /"alphaSurfaces"\s*:/iu.test(trimmed) ||
    /"proofId"\s*:/iu.test(trimmed)
  );
}

export function admissibleMouthSurface(text: string, evidenceTexts?: readonly string[], input?: SpeakInput): boolean {
  const clean = tidySurface(text);
  if (!clean) return false;
  const exactSourceSpan = input && currentSourceBoundRoleValueFact({ text: clean, contract: input.realizationContract,
    facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: input.evidence })?.sourceSpan;
  if (isDegenerateBareSurface(clean) && !exactSourceSpan) return false;
  if (containsUnresolvedSurfaceKey(clean)) return false;
  if (containsSurfaceRealizerTelemetry(clean) || containsInternalSurfaceArtifact(clean) || containsStructuredCandidateTelemetry(clean)) return false;
  // A control-id shape the admitted corpus itself contains is source text,
  // not a leak; only a shape no admitted span contains is refused. Callers
  // that hand over the input have already named that corpus.
  const licensingTexts = evidenceTexts?.length ? evidenceTexts : input ? admittedEvidenceTexts(input) : undefined;
  return detectCannedAnswerSpeech(clean, licensingTexts?.length ? { evidenceTexts: licensingTexts } : {}).length === 0;
}

/** The text of every span this turn admitted, so a control-id shape the corpus itself contains is not a leak. */
export function admittedEvidenceTexts(input: SpeakInput): string[] {
  return input.evidence.map(span => String(span.text ?? span.textPreview ?? "")).filter(Boolean);
}

export function admissibleLearnedSurface(text: string, generation: LanguageGenerationResult): boolean {
  return admissibleMouthSurface(text)
    && languageGenerationSurfaceAdequate(generation)
    && generationImportedPriorIds(generation).length > 0;
}

/** Speakable and prior-bound, but short of full request coverage: a ranked fallback, never a reason for silence. */
export function partiallyCoveringLearnedSurface(text: string, generation: LanguageGenerationResult): boolean {
  return admissibleMouthSurface(text)
    && languageGenerationSurfaceFluent(generation)
    && generationImportedPriorIds(generation).length > 0;
}

export function forceFromEntailment(entailment: SemanticEntailmentResult): OutputForce {
  const proofVerdict = proofGateVerdict(entailment);
  if (proofVerdict === "certified") return entailment.force === "proved" ? "entailed" : "observed";
  if (proofVerdict === "contradicted") return "contradicted";
  if (proofVerdict === "source_bound_only") return "bounded";
  if (proofVerdict === "insufficient_evidence" || proofVerdict === "unsupported_prior_only" || proofVerdict === "ambiguous") return "underdetermined";
  if (entailment.verdict === "contradicted") return "contradicted";
  if (entailment.verdict === "underdetermined" || entailment.verdict === "unknown") return "underdetermined";
  if (entailment.force === "proved") return "entailed";
  return "observed";
}

export function learningAllowsFactualSurface(decision: ContinueDecision | undefined): boolean {
  return !decision || decision.safeToAssert || decision.continueAnswering;
}

export function learningSurfaceOverride(decision: ContinueDecision | undefined): { force: OutputForce; caveat?: string } | undefined {
  if (!decision || decision.continueAnswering) return undefined;
  if (decision.reportContradiction) return { force: "contradicted" };
  if (decision.answerWithCaveat || decision.deferDueToInsufficientEvidence || decision.reportUnsupported || decision.askClarification) return { force: "underdetermined" };
  return undefined;
}

export function dominantForce(plan: SurfacePlan): OutputForce {
  const constructForce = dominantConstructForce(plan.constructForces);
  if (constructForce === "CreativeConstruct") return "creative";
  if (plan.constructForces.some(force => force.id === "CreativeConstruct" && force.weight >= 0.4)) return "creative";
  if (plan.forceBindings.some(binding => binding.force === "contradicted")) return "contradicted";
  if (plan.forceBindings.some(binding => binding.force === "underdetermined")) return "underdetermined";
  return plan.forceBindings[0]?.force ?? "bounded";
}

export function requiredTermsFor(input: SpeakInput, basePriorPieces?: readonly ImportedSurfacePiece[]): SurfaceTerm[] {
  const terms = new Map<string, SurfaceTerm>();
  const add = (text: string, source: SurfaceTerm["source"], weight: number) => {
    const normalized = text.normalize("NFKC").trim();
    if (!normalized) return;
    if (looksLikeInternalDiagnosticCode(normalized.toLocaleLowerCase())) return;
    const id = `surface.term:${hash32(normalized).toString(16)}`;
    const existing = terms.get(normalized);
    if (!existing || weight > existing.weight) terms.set(normalized, { id, text: normalized, source, weight: clamp01(weight) });
  };
  const semanticAnswer = semanticAnswerConstructState(input.construct);
  if (semanticAnswer) return [];
  if (insufficientSupportConstructState(input.construct)) return [];
  if (!semanticAnswer && !isCreativeRequested(input) && learningAllowsFactualSurface(input.learningDecision) && proofGateAllowsFactualSurface(input.entailment, input.proofPosture)) {
    for (const symbol of invariantSymbols(mouthSubjectText(input))) add(symbol.text, "claim", symbol.kind === "number" ? 0.95 : symbol.kind === "symbol" ? 0.88 : 0.68);
    for (const obligation of input.entailment.obligations.slice(0, 20)) {
      if (obligation.kind === "quantity" || obligation.kind === "temporal" || obligation.kind === "symbol" || obligation.kind === "entity") {
        for (const symbol of invariantSymbols(obligation.claimText)) add(symbol.text, "obligation", obligation.required ? 0.82 : 0.48);
      }
    }
  }
  if (input.construct.program) {
    const program = programSurfaceSummary(input.construct.program);
    add(program.entrypoint, "construct", 0.96);
    for (const file of [...program.sourceFiles, ...program.testFiles].slice(0, 10)) add(file, "construct", 0.88);
    for (const command of [...program.observedValidation, ...program.sourceDerivedValidation].slice(0, 4)) add(command, "construct", 0.82);
  }
  for (const piece of importedSurfacePieces(input, undefined, undefined, basePriorPieces).filter(piece => piece.kind !== "suggestion" && piece.kind !== "observation").slice(0, 12)) {
    if (overlapsClaim(piece.text, input.entailment.claim.text)) add(piece.text, "language-memory", Math.min(0.36, piece.support));
  }
  return [...terms.values()].sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text)).slice(0, 40);
}

export function appliesFactualSurfaceControl(input: SpeakInput, candidate: SurfaceCandidate, plan: SurfacePlan): boolean {
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return false;
  if (input.requestedAuthority && input.requestedAuthority !== "factual" && input.requestedAuthority !== "reasoned") return false;
  const constructForce = dominantConstructForce(plan.constructForces);
  if (constructForce === "ProgramConstruct" || constructForce === "CreativeConstruct" || constructForce === "TranslationConstruct") return false;
  if (!input.requestedAuthority && constructForce !== "FactualConstruct") return false;
  return !hasStructuredSurfaceShape(candidate.text);
}

export function hasStructuredSurfaceShape(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (clean.includes("```")) return true;
  if (jsonObjectSurface(clean)) return true;
  const lines = splitLines(clean).filter(line => line.trim());
  if (lines.length <= 1) return false;
  return lines.some(line => /^\s*(?:[-*+] |\d+[.)] )/u.test(line))
    || lines.filter(line => line.includes("|")).length >= 2;
}

export function preserveRequiredSurfaceValues(before: string, candidate: string, plan: SurfacePlan): string {
  const requiredTerms = plan.requiredTerms.filter(term => term.weight >= 0.45).map(term => term.text);
  const requiredSymbols = plan.orderedPoints.flatMap(point => invariantSymbols(point.proposition)).map(symbol => symbol.text);
  const required = uniqueStrings([...requiredTerms, ...requiredSymbols]).filter(value => containsSurface(before, value));
  return required.every(value => containsSurface(candidate, value)) ? candidate : before;
}

export function preserveSurfaceExtent(text: string, maxLength?: number, plan?: SurfacePlan): string {
  if (!maxLength || maxLength <= 0 || surfaceCodePointLength(text) <= maxLength) return text;
  const normalized = tidySurface(text);
  if (surfaceCodePointLength(normalized) <= maxLength) return normalized;
  const units = splitExtentUnits(normalized);
  const completedUnits = units.filter(extentUnitHasTerminalBoundary);
  const eligibleUnits = completedUnits.length ? completedUnits : units;
  const eligibleSurface = tidySurface(eligibleUnits.join(" "));
  const required = plan ? extentRequiredSurfaces(plan, eligibleSurface) : [];
  const selected: string[] = [];
  const selectedSet = new Set<string>();
  for (const unit of eligibleUnits
    .filter(unit => required.some(term => containsSurface(unit, term)))
    .sort((left, right) => extentCoverage(right, required) - extentCoverage(left, required) || surfaceCodePointLength(left) - surfaceCodePointLength(right))) {
    if (appendExtentUnit(selected, unit, maxLength)) selectedSet.add(unit);
  }
  for (const unit of eligibleUnits) {
    if (selectedSet.has(unit)) continue;
    if (!selected.length || surfaceCodePointLength(selected.join(" ")) < Math.floor(maxLength * 0.72)) {
      if (appendExtentUnit(selected, unit, maxLength)) selectedSet.add(unit);
    }
  }
  const ordered = eligibleUnits.filter(unit => selectedSet.has(unit));
  const candidate = tidySurface(ordered.join(" "));
  if (candidate && required.every(term => containsSurface(candidate, term) || !containsSurface(eligibleSurface, term))) return candidate;
  // appendExtentUnit rejects a unit outright if it alone would exceed
  // maxLength -- real encyclopedic prose regularly has individual
  // sentences longer than a ~560-char factual extent budget, so `selected`
  // can end up completely empty even though real, relevant content is
  // available. Falling straight to compactAnchorSurface in that case
  // discards every real sentence in favor of reassembling bare weighted
  // terms, which can degenerate to a single word (verified live: a real
  // multi-sentence biography answer collapsed to just "lovelace" this
  // way). Truncating the best available sentence at a whole-word boundary
  // keeps the answer real, readable prose instead of a term collage.
  if (!selected.length && eligibleUnits.length) {
    const best = eligibleUnits.find(unit => required.some(term => containsSurface(unit, term))) ?? eligibleUnits[0]!;
    const truncated = compactWholeWordSurface(best, maxLength);
    if (truncated) return truncated;
  }
  const anchorSurface = compactAnchorSurface(required, maxLength);
  if (anchorSurface) return anchorSurface;
  return compactWholeWordSurface(eligibleSurface, maxLength);
}

export function extentRequiredSurfaces(plan: SurfacePlan, candidateText: string): string[] {
  const weightedTerms = plan.requiredTerms
    .filter(term => term.weight >= 0.82)
    .map(term => term.text)
    .filter(term => containsSurface(candidateText, term));
  const symbols = plan.orderedPoints
    .flatMap(point => invariantSymbols(point.proposition))
    .map(symbol => symbol.text)
    .filter(symbol => containsSurface(candidateText, symbol));
  const caveats = plan.caveatBindings
    .map(binding => binding.reason)
    .filter(reason => containsSurface(candidateText, reason));
  return uniqueStrings([...weightedTerms, ...symbols, ...caveats])
    .filter(term => term.trim().length > 0)
    .sort((left, right) => right.length - left.length || left.localeCompare(right))
    .slice(0, 12);
}

export function splitExtentUnits(text: string): string[] {
  const units = splitUnicodeSurfaceSentences(text)
    .map(unit => tidySurface(unit))
    .filter(Boolean);
  return units.length ? units : [text];
}

export function extentCoverage(text: string, required: readonly string[]): number {
  return required.filter(term => containsSurface(text, term)).length;
}

export function appendExtentUnit(selected: string[], unit: string, maxLength: number): boolean {
  const next = tidySurface([...selected, unit].join(" "));
  if (surfaceCodePointLength(next) > maxLength) return false;
  selected.push(unit);
  return true;
}

export function applySurfacePlanCorrections(
  plan: SurfacePlan,
  rules: readonly CorrectionRuleRecord[],
  influence: CorrectionStyleInfluence,
  hashText: (text: string) => string,
  rejectedAssumptions: readonly string[] = []
): SurfacePlan {
  // A semantic-error report is feedback about a prior answer, never evidence
  // that its asserted inverse is true.  Letting it forbid a factual surface
  // would allow an owner to suppress a sourced answer merely by repeatedly
  // denying it.  It remains a durable, inspectable boundary observation for
  // proof/review; only a presentation note may constrain realization here.
  const forbiddenForms = rules
    .filter(rule => rule.ruleKind === "surface_note" && rule.pattern.trim())
    .map(rule => ({ id: `surface.form:${hashText(rule.pattern).slice(0, 16)}`, ruleId: rule.id, text: rule.pattern, textHash: hashText(rule.pattern), ruleKind: rule.ruleKind }))
    .slice(0, 64);
  const rejectedForms = rejectedAssumptions
    .map(text => text.trim())
    .filter(Boolean)
    .slice(0, 32)
    .map(text => ({ id: `surface.form:${hashText(`dialogue-rejected:${text}`).slice(0, 16)}`, ruleId: "dialogue.rejected_assumption", text, textHash: hashText(text), ruleKind: "surface_note" as const }));
  const allForbiddenForms = [...forbiddenForms, ...rejectedForms];
  const correctedPoints = plan.orderedPoints.map(point => {
    const preferred = influence.preferredTerms.reduce((text, item) => text.split(item.pattern).join(item.replacement), point.proposition);
    return preferred === point.proposition ? point : { ...point, proposition: preferred, realizationConstraints: toJsonValue({ ...jsonRecord(point.realizationConstraints), correctedBySurfacePlan: true }) };
  });
  const corrected: SurfacePlan = {
    ...plan,
    orderedPoints: correctedPoints,
    forbiddenSurfaces: [...new Set([...plan.forbiddenSurfaces, ...allForbiddenForms.map(form => form.id)])],
    targetLanguage: influence.targetLanguage ?? plan.targetLanguage,
    targetScript: influence.scriptId ?? plan.targetScript,
    registerVector: influence.registerVector ?? plan.registerVector,
    meterPattern: influence.meterPattern ?? plan.meterPattern,
    audit: toJsonValue({
      ...jsonRecord(plan.audit),
      correctionInfluence: influence.audit,
      forbiddenSurfaceForms: allForbiddenForms.map(form => ({ id: form.id, ruleId: form.ruleId, text: form.text, textHash: form.textHash, ruleKind: form.ruleKind })),
      preferredSurfaceCount: influence.preferredTerms.length
    })
  };
  return { ...corrected, realizationFrames: realizationFramesForPlan(corrected, hashText) };
}

export function forbiddenSurfaceHits(text: string, plan: SurfacePlan): string[] {
  const audit = jsonRecord(plan.audit);
  const forms = Array.isArray(audit.forbiddenSurfaceForms) ? audit.forbiddenSurfaceForms : [];
  const hits: string[] = [];
  for (const id of plan.forbiddenSurfaces) {
    const form = forms.map(jsonRecord).find(row => row.id === id);
    const ruleId = typeof form?.ruleId === "string" ? form.ruleId : id;
    const surface = typeof form?.text === "string" ? form.text : undefined;
    if (surface && text.includes(surface)) hits.push(ruleId);
  }
  return hits;
}

export function semanticAnswerDriftHits(text: string, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[]): string[] {
  const state = semanticAnswerConstructState(input.construct);
  if (!state) return [];
  const allowed = uniqueStrings([
    state.selectedSubject,
    ...state.selectedFacts.flatMap(fact => [fact.subject, fact.predicate, fact.object])
  ]).filter(value => splitWhitespace(value).length > 0);
  const hits: string[] = [];
  for (const piece of priorPieces) {
    if (!piece.text || !containsSurface(text, piece.text)) continue;
    const aligned = allowed.some(value =>
      containsSurface(value, piece.text) ||
      containsSurface(piece.text, value) ||
      overlapsClaim(piece.text, value)
    );
    if (!aligned) hits.push(`semantic-answer-drift:${hash32(piece.text).toString(16)}`);
  }
  if (surfaceDashCount(text) > 2) hits.push("semantic-answer-boundary-drift");
  return hits;
}

export function mouthEchoQuestionText(input: SpeakInput): string {
  if (sessionAssertionTurn(input)) return "";
  return input.requestText ?? "";
}

/**
 * The request minus the instruction spans the corpus has learned to recognise: what the turn is actually about.
 *
 * A request can carry an instruction as well as a subject -- "Answer directly without a follow-up question: <the
 * question>" -- and the instruction is not part of the answer. Passing the whole claim as generation context and
 * as required terms told the realizer that the instruction's own words had to appear, and they did: a correct
 * sentence came out followed by the request talking about itself. An answer is not made correct by containing the
 * words of the question. This was applied on creative turns only; every other turn used the raw claim.
 *
 * requestSubjectText returns the text unchanged when no learned pattern or frame matched it, and when what is left
 * would be shorter than two words, so a corpus that has learned no instruction language behaves exactly as before.
 */
export function mouthSubjectText(input: SpeakInput): string {
  const questionText = mouthEchoQuestionText(input);
  return input.requirementField ? requestSubjectText(questionText, input.requirementField) : questionText;
}

export function questionEchoHits(text: string, question: string): string[] {
  const cleanQuestion = tidySurface(question);
  const normalizedText = normalizeSurfaceEcho(text);
  const normalizedQuestion = normalizeSurfaceEcho(cleanQuestion);
  if (!normalizedText || !normalizedQuestion) return [];
  const hits: string[] = [];
  const overlap = weightedJaccard(featureSet(normalizedText, 256), featureSet(normalizedQuestion, 256));
  if (normalizedText === normalizedQuestion) hits.push("surface.reject.echo.exact");
  if (overlap >= 0.92 && preservesQuestionShape(text, question)) hits.push("surface.reject.echo.question_shape");
  if (overlap >= 0.86 && normalizedText.length <= normalizedQuestion.length + 8) hits.push("surface.reject.echo.minor_cleanup");
  return uniqueStrings(hits);
}

export function languagePriorLeakageHits(text: string, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[], candidate?:SurfaceCandidate): string[] {
  if (semanticAnswerConstructState(input.construct) || input.construct.program) return [];
  if (generatedConstructSurface(input.construct)) return [];
  const hits: string[] = [];
  const computationOwner=candidate?.producerAuthority?.kind === "verified_computation" ? factualProducerAuthority(candidate,input) : undefined;
  const ownedComputation=computationOwner?.kind === "verified_computation" ? computationOwner.answer : undefined;
  const supportText = [...input.evidence.map(span => `${span.textPreview} ${span.text}`), ...(ownedComputation?[ownedComputation]:[])].join(" ");
  const supportFeatures = featureSet([supportText, input.entailment.claim.text].join(" "), 512);
  const textFeatures = featureSet(text, 512);
  const coverage = supportFeatures.length ? weightedJaccard(textFeatures, supportFeatures) : 0;
  const priorMass = priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).length;
  const unanchored = !ownedComputation && input.evidence.length === 0 && input.entailment.evidenceIds.length === 0 && !generatedConstructSurface(input.construct) && !isWorkspaceKernelSpeakInput(input);
  if (priorMass > 0 && unanchored) hits.push("surface.reject.language_prior_unanchored");
  else if (priorMass > 0 && coverage < 0.08 && input.evidence.length === 0) hits.push("surface.reject.language_prior_unanchored");
  if (looksLikeOrphanLanguageFragment(text)) hits.push("surface.reject.orphan_language_fragment");
  return hits;
}

export function unanchoredImportedPriorHits(candidate: SurfaceCandidate, input: SpeakInput, text?: string): string[] {
  if (!candidate.importedPieceIds.length) return [];
  // The language model chose the wording; whether it may say this is decided unit by unit, not by which lane spoke.
  if (candidate.style === "surface.path.generated.conversation_memory") {
    return candidateCommitmentsLicensed(speakCommitmentInventory(text ?? candidate.text, input))
      ? []
      : ["surface.reject.language_prior_unanchored"];
  }
  if (input.evidence.length > 0) return [];
  if (semanticAnswerConstructState(input.construct) || input.construct.program || isWorkspaceKernelSpeakInput(input)) return [];
  if (candidate.style === "surface.path.generated.construct_anchored") return [];
  return ["surface.reject.language_prior_unanchored"];
}

/** Every turn of this conversation that could license a unit, including the request now being answered. */
export function speakConversationTurns(input: SpeakInput): ConversationTurnSurface[] {
  const supplied = [...(input.conversationTurns ?? [])];
  const requestText = input.requestText ?? mouthEchoQuestionText(input);
  const highest = supplied.reduce((index, turn) => Math.max(index, turn.turnIndex), -1);
  if (requestText.trim() && !supplied.some(turn => input.requestTurnId ? turn.turnId === input.requestTurnId : turn.surface === requestText && turn.roleId === "session.role.owner")) {
    supplied.push({ turnId: input.requestTurnId ?? "conversation.turn.request", turnIndex: highest + 1, surface: requestText, roleId: "session.role.owner" });
  }
  return supplied;
}

export function ownerConversationInput(input: SpeakInput): SpeakInput {
  return inheritMouthClosedClassScope(input, { ...input, conversationTurns: speakConversationTurns(input).filter(turn => turn.roleId === "session.role.owner") });
}

/**
 * Commitment material is a pure function of the speak input, but the hot
 * path rebuilt it for every candidate: evidence spans re-split into
 * asserted/exhibited text, conversation turns re-assembled, the verified
 * computation re-checked. Candidates per turn are many; inputs are one.
 * Cache the material on the input's identity (WeakMap, so a retired turn
 * is collectible) and let each candidate pay only for its own units.
 */
export const speakCommitmentMaterialCache = new WeakMap<SpeakInput, {
  evidenceTexts: ReturnType<typeof commitmentEvidenceText>[];
  conversationTurns: ConversationTurnSurface[];
  claimBases: NonNullable<SpeakInput["claimBases"]>;
  slotValues: { id: string; text: string }[];
  closedClass: readonly string[];
  prepared: ReturnType<typeof prepareCommitmentInventory>;
}>();

export function speakCommitmentMaterial(input: SpeakInput) {
  const cached = speakCommitmentMaterialCache.get(input);
  if (cached) return cached;
  const base = {
    evidenceTexts: input.evidence.map(commitmentEvidenceText),
    conversationTurns: speakConversationTurns(input),
    claimBases: input.claimBases ?? [],
    slotValues: sourceComputationResultVerified(input.verifiedComputation, input.requestText ?? "", createHasher())
      ? [{ id: `computation:${input.entailment.proof.id}`, text: input.verifiedComputation!.evaluation.answer }] : [],
    closedClass: mouthCommitmentClosedClass(input)
  };
  const material = { ...base, prepared: prepareCommitmentInventory(base) };
  speakCommitmentMaterialCache.set(input, material);
  return material;
}

export function speakCommitmentInventory(
  text: string,
  input: SpeakInput,
  constructionFormLiterals?: readonly { id: string; text: string }[]
): CandidateCommitmentInventory {
  return speakCommitmentMaterial(input).prepared.inventory(text, constructionFormLiterals);
}

/** A unit that names something in the world and cites nothing: the assertion-on-air this admission exists to refuse. */
export function unlicensedCommitmentHits(
  text: string,
  input: SpeakInput,
  constructionFormLiterals?: readonly { id: string; text: string }[]
): string[] {
  const inventory = speakCommitmentInventory(text, input, constructionFormLiterals);
  return candidateCommitmentsLicensed(inventory)
    ? []
    : ["surface.reject.unlicensed_commitment"];
}

export function preservesQuestionShape(text: string, question: string): boolean {
  const cleanText = tidySurface(text);
  const cleanQuestion = tidySurface(question);
  const textLast = cleanText[cleanText.length - 1] ?? "";
  const questionLast = cleanQuestion[cleanQuestion.length - 1] ?? "";
  return textLast === questionLast || questionLast === "?";
}

export function looksLikeOrphanLanguageFragment(text: string): boolean {
  const clean = tidySurface(text);
  if (!clean) return true;
  const symbols = splitWhitespace(clean);
  if (symbols.length <= 2 && clean.length <= 16) return true;
  if (symbols.length <= 8 && (symbols[0]?.endsWith(",") || symbols[0]?.endsWith("-") || symbols[0]?.endsWith("–"))) return true;
  let quoteCount = 0;
  for (const char of clean) if (char === "\"" || char === "'") quoteCount++;
  if (quoteCount % 2 === 1 && symbols.length < 12) return true;
  return false;
}

export function surfaceDashCount(text: string): number {
  let count = 0;
  for (const char of text) if (char === "–" || char === "—") count++;
  return count;
}

export function importedSurfacePieces(
  input: SpeakInput,
  plan: SurfacePlan | undefined,
  languageMemory: LanguageMemoryRuntime | undefined,
  basePriorPieces?: readonly ImportedSurfacePiece[]
): ImportedSurfacePiece[] {
  const context = plan?.orderedPoints[0]?.proposition ?? input.entailment.claim.text;
  const pieces: ImportedSurfacePiece[] = [];
  for (const suggestion of languageMemory?.suggest({ state: input.languageMemory, context, limit: 16 }) ?? []) {
    if (suggestion.symbol.trim()) pieces.push({ id: `suggestion:${hash32(suggestion.symbol).toString(16)}`, kind: "suggestion", text: suggestion.symbol, support: suggestion.support });
  }
  if (basePriorPieces) pieces.push(...basePriorPieces);
  else {
    for (const unit of input.languageMemory.importedUnits.slice(0, 256)) {
      if (unit.unitKind !== "phrase" && unit.unitKind !== "symbol") continue;
      pieces.push({ id: unit.id, kind: "language_unit", text: unit.text, support: unit.alpha });
    }
    for (const observation of input.languageMemory.importedObservations.slice(0, 512)) {
      pieces.push({ id: observation.id, kind: "observation", text: [...observation.history.slice(-4), observation.symbol].join(" "), support: Math.log2(1 + observation.count) * Math.max(0.1, observation.fieldWeight) / 12 });
    }
    for (const pattern of input.languageMemory.importedPatterns.slice(0, 256)) {
      for (const surface of patternSurfaceKeys(pattern).slice(0, 8)) pieces.push({ id: pattern.id, kind: "phrase_pattern", text: surface, support: pattern.support });
    }
    for (const frame of input.languageMemory.importedSemanticFrames.slice(0, 256)) {
      for (const surface of semanticFrameSurfaces(frame).slice(0, 8)) pieces.push({ id: frame.id, kind: "semantic_frame", text: surface, support: frame.alpha });
    }
  }
  const seen = new Set<string>();
  return pieces
    .map(piece => ({ ...piece, text: normalizeEvidenceSentence(piece.text) }))
    .filter(piece => piece.text && piece.support > 0)
    .filter(piece => {
      const key = `${piece.kind}:${piece.id}:${piece.text}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.support - a.support || a.text.localeCompare(b.text))
    .slice(0, 256);
}

export function preservationFloor(plan: SurfacePlan): number {
  const force = dominantConstructForce(plan.constructForces);
  if (force === "CreativeConstruct") return 0.28;
  if (force === "ConjectureConstruct") return 0.42;
  if (force === "FactualConstruct" || force === "TranslationConstruct") return 0.62;
  return 0.5;
}

export function repairPreservation(input: { text: string; plan: SurfacePlan; preservation: { missingTerms: string[] } }): string {
  void input.plan;
  void input.preservation;
  return removeEmptyLines(input.text);
}

/** Coverage retains short content values ("wax", "DNA"); retrieval's four-character cutoff is not answer authority. */
export function mouthCoverageUnits(input: SpeakInput): string[] {
  return mouthCoverageUnitsWithClosedClass(input, mouthClosedClass(input));
}

export function mouthCoverageUnitsWithClosedClass(input: SpeakInput, closedClass: ReadonlySet<string>): string[] {
  // A translation carries the source, not the request; it is judged by preservation, not coverage.
  if (!input.requestText || sessionAssertionTurn(input) || input.requestedAuthority === "translation") return [];
  const scaffolding = learnedRequestScaffoldingUnits(input.requestText, closedClass);
  return requestContentAnchorUnits(input.requestText).filter(unit => !scaffolding.has(unit));
}

export function sourceQuoteCoversRequest(sentences: readonly string[], span: EvidenceSpan, input: SpeakInput): boolean {
  const words = mouthClosedClass(input);
  const units = mouthCoverageUnitsWithClosedClass(input, words);
  return !units.length || answerCoversRequest(sentences, span, units, input.requestText ?? "", {
    relationRequired: words.size > 0, languageClosedClassWords: words
  });
}

/** Request-language controls survive a change of realization profile. Standalone callers derive their own scope. */
export function mouthClosedClass(input: SpeakInput): Set<string> {
  // Source/profile selection can change the realization model. Its topical
  // continuation ranks must not erase obligations from the already-parsed request.
  if (input.requestClosedClassWords !== undefined) return new Set(input.requestClosedClassWords);
  const scope = mouthClosedClassScopes.get(input);
  if (scope?.words) return new Set(scope.words);
  const words = requestClosedClassWords({
    requestText: input.requestText ?? "",
    models: input.languageMemory?.models ?? [],
    continuationPopulation: input.languageMemory?.continuationPopulation,
    identityClosedClassWords: new Set(input.languageMemory?.closedClass ?? []),
    patterns: [...(input.requestControlPatterns ?? []), ...(input.languageMemory?.importedPatterns ?? [])],
    authority: input.requestedAuthority
  });
  if (scope) scope.words = new Set(words);
  return words;
}

export function inheritMouthClosedClassScope(input: SpeakInput, derived: SpeakInput): SpeakInput {
  const scope = mouthClosedClassScopes.get(input);
  if (scope) mouthClosedClassScopes.set(derived, scope);
  return derived;
}

/** Content and relation checks share the same source-witnessed request scaffolding. */
export function mouthLanguageClosedClass(input: SpeakInput): Set<string> {
  return mouthClosedClass(input);
}

/** Learned request scaffolding permits relation-specific coverage; an empty set keeps every content obligation. */
export function mouthRelationRequired(input: SpeakInput): boolean {
  return mouthLanguageClosedClass(input).size > 0;
}

/** An owner assertion bound as session evidence is confirmed by restating it; it is not a question to cover or an echo to reject. Pure. */
export function sessionAssertionTurn(input: SpeakInput): boolean {
  if (input.requestedAuthority === "creative") return false;
  return input.evidence.some(span => currentOwnerRequestEvidence(span, input));
}

export function currentOwnerRequestEvidence(span: EvidenceSpan, input: SpeakInput): boolean {
  return span.mediaType === "application/scce-session-turn+json"
    && jsonRecord(span.provenance).sourceSystem === "conversation-session"
    && jsonRecord(span.provenance).roleId === "session.role.owner"
    && jsonRecord(span.trustVector).forceClass === "session_owner_turn_evidence"
    && normalizeEvidenceSentence(span.text) === normalizeEvidenceSentence(input.requestText ?? "");
}

/** Source ownership for a deterministic surface: whitespace/case normalization may differ, but the words must remain
 * an exact contiguous excerpt of the evidence that licensed the surface. This keeps attached spans from combining
 * their subject and relation to admit prose taken from another source. */
export function exactSourceExcerptOwners(surface: string, spans: readonly EvidenceSpan[]): EvidenceSpan[] {
  const normalizedSurface = collapsePromptWhitespace(surface).trim().toLocaleLowerCase();
  if (!normalizedSurface) return [];
  return spans.filter(span => collapsePromptWhitespace(String(span.text ?? span.textPreview ?? ""))
    .toLocaleLowerCase().includes(normalizedSurface));
}

export function discourseOwnsSourceExcerpt(input: SpeakInput, text: string, ownerId: EvidenceId): boolean {
  return input.explicitContextEvidenceIds?.has(String(ownerId)) === true
    && input.selectedCandidate?.evidenceIds.includes(ownerId) === true
    && normalizeEvidenceSentence(input.selectedCandidate.answer) === normalizeEvidenceSentence(text);
}

export function sourceClaimForRealizedFact(fact: SemanticAnswerFact, text: string, evidenceIds: readonly string[], priorIds: string[], trace: JsonValue): PlannedClaim {
  return {
    id: semanticFactKey(fact), text, basis: "direct_evidence",
    evidenceIds: evidenceIds.map(id => id as EvidenceId), priorIds,
    graphNodeIds: [fact.sourceNodeId, fact.targetNodeId].filter(Boolean), graphEdgeIds: [],
    externallyFactual: true, hypothetical: false, trace
  };
}

