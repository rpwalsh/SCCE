// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.


import { type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import { jsonRecord, semanticAnswerConstructState } from "./mouth-source-facts.js";
import type { Mouth, SpeakInput, SpokenOutput, SurfaceCandidatePath, UncertaintyMarker } from "./mouth-contracts.js";
import { tidySurface } from "./mouth-surface-text.js";





import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";




import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";

import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";

import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";


import { SOURCE_CONFLICT_FORCE_ID } from "./local-evidence-runtime.js";
import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";



import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";

import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";


import type { CaveatBinding, ConstructNodeId, ConstructOutputForce, DetailProfileId, DiscourseBoundaryKind, DiscoursePlan, DiscourseUnit, DiscourseUnitRole, OutputForce, PropositionAtom, RealizationFrame, RegisterId, StyleProfile, StyleProfileId, SurfacePlan, SurfacePoint, SurfaceRole, SurfaceTerm } from "./mouth-types.js";
import { type SurfaceEnergyCandidate } from "./walsh-surface-energy.js";
import { type LanguageGenerationResult, type LanguageMemoryRuntimeState } from "./language-memory-runtime.js";
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";

import { type BoundaryProfile, type DetailProfilePolicy } from "./control-plane-profiles.js";
import { clamp01, toJsonValue } from "./primitives.js";
import { type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";


import { type LearnedCounterexampleSurface } from "./mouth-counterexample.js";

import { isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import { evaluateSurfaceContract, type SurfaceContractMaterial, type SurfaceRealizationStrategyId } from "./surface-contract.js";
import { intendedSemanticsFromFacts } from "./intended-semantics.js";
import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";

import { realizeLearnedSurface, CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, type ConversationTurnSurface, type LearnedConstruction, type LearnedConstructionPart, type LearnedConstructionSlot, type LearnedRealization, type SurfaceMeaningPlan } from "./language-construction.js";
import { commitmentEvidenceText } from "./candidate-commitment-inventory.js";
import { type LiteralInvarianceEvidence } from "./conversational-act-binding.js";

import { languageConstructionOccurrenceId, languageConstructionRoleId, type DurableLanguageConstructionBundle, type DurableCreativeEventConstruction } from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import { realizeSourceOwnedSurface, type SourceOwnedSurface, type SourceOwnedSurfaceRealization } from "./source-owned-surface.js";


import { dominantScriptId, joinLexicalSurfaces } from "./unicode-segmentation-v2.js";
import { interpretAntiUnifiedConstruction, realizeAntiUnifiedConstruction, type AntiUnifiedBinding } from "./paired-anti-unification.js";
import { decideOptionalNullRealization, optionalComponentKey, optionalConstructionContextId, optionalPopulationContextId } from "./optional-null-realization.js";


/** Split from mouth.ts (item 75): mouth-candidate-types. mouth.ts holds createMouth and the facade re-exports. */
import { mouthClosedClass, speakConversationTurns } from "./mouth-admission.js";
import { ensureSurfaceSentence, hash32, mouthCommitmentClosedClass, stringFrom, uniqueStrings } from "./mouth-assembly.js";

import { creativeResponseExtentHints, resolveLearnedCreativeGenerationExtent } from "./mouth-creative.js";

export interface LearnedResponseExtentHint {
  unitSurface: string;
  wordsPerUnit: number;
  requestSpan: { charStart: number; charEnd: number };
  sourcePatternId: string;
}
export const LOCAL_ANSWER_RELATION_IDS = {
  sourceQuote: "rel.1f7c4a92",
  polarityReject: "rel.8d64be21",
  temporalCounterexample: "rel.7f1c2a90"
} as const;

export type DetailPolicy = DetailProfilePolicy;

export interface ImportedSurfacePiece {
  id: string;
  kind: "suggestion" | "language_unit" | "phrase_pattern" | "semantic_frame" | "observation";
  text: string;
  support: number;
}

export type ForceAwareAnswerPolicyId =
  | "certified_fact"
  | "source_bound"
  | "import_bound"
  | "learned_prior_summary"
  | "inference"
  | "conjecture"
  | "creative"
  | "translation"
  | "conversation";

export interface ForceAwareAnswerPolicy {
  policyId: ForceAwareAnswerPolicyId;
  boundaryId?: ForceAwareAnswerPolicyId;
  reasonId: string;
  allowsExternalFactCertification: boolean;
}

export interface ForceAwareSurface {
  policy: ForceAwareAnswerPolicy;
  text: string;
  force: OutputForce;
  caveat?: string;
  support: number;
  requiresLanguageGeneration?: boolean;
  trace: JsonValue;
}

export interface SurfaceCandidate {
  conversationPlan?: ConversationPlanReceipt;
  id: string;
  style: string;
  path: SurfaceCandidatePath;
  claimBasis?: ClaimBasis;
  text: string;
  evidenceIds: EvidenceId[];
  fit: number;
  importedPieceIds: string[];
  semanticObligations?: SurfaceEnergyCandidate["semanticObligations"];
  generation?: LanguageGenerationResult;
  discoursePlan?: DiscoursePlan;
  sentenceCandidates?: SentenceCandidate[];
  boundaryDecisions?: DiscourseAssembly["boundaryDecisions"];
  exactSurface?: boolean;
  audit?: JsonValue;
  /** Frame literals this candidate speaks as form, keyed by the construction's corpus source versions. */
  constructionFormLiterals?: readonly { id: string; text: string }[];
  /** Produced only for a learned construction candidate that was actually realized. */
  constructionCycleOutcome?: ConstructionCycleConsistencyOutcome;
  constructionFormObservation?: LiteralInvarianceEvidence;
  /** Source-derived wording remains a proposal with its exact owner and the obligations it was built to carry. */
  contentPlan?: LicensedContentPlan;
  /** Typed factual authority is separate from candidate IDs and checked before factual selection. */
  producerAuthority?: MouthProducerAuthority;
  /** A creative surface is licensed only by the typed invention construct and its premise bindings. */
  inventionBinding?: InventionSurfaceBinding;
  plannedClaims?: readonly PlannedClaim[];
  claimBases?: readonly ClaimBasis[];
}

export interface InventionSurfaceBinding {
  schema: "scce.mouth.invention_surface_binding.v1";
  constructNodeId: string;
  realizationPath: string;
  semanticPlanId?: string;
  inventionClaimIds: string[];
  factualPremises: Array<{ claimId: string; surface: string; evidenceIds: string[] }>;
}

export interface CreativeArtifactBinding {
  schema: "scce.mouth.construct_artifact_binding.v1";
  artifacts: Array<{
    artifactId: string;
    path: string;
    mediaType: string;
    contentHash: string;
    role: string;
  }>;
  surfaceHash: string;
}

export interface LicensedContentPlan {
  schema: "scce.mouth.content_plan.v1";
  kind: "source_excerpt";
  ownerEvidenceId: EvidenceId;
  requestUnits: string[];
  /** The selected entailment claim a source surface is licensed to express. */
  requiredClaimText?: string;
  claimEvidenceIds?: EvidenceId[];
  discourseEvidenceIds?: EvidenceId[];
}

export type FactualProducerAuthority =
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "evidence_bound_proposition"; evidenceIds: EvidenceId[]; claims: PlannedClaim[] }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "source_excerpt"; evidenceIds: EvidenceId[]; contentPlan: LicensedContentPlan }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "verified_computation"; expression: string; exactResult: string; answer: string; validatorVersion: string }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "insufficient_support"; questionShapeId: string; requestedFocuses: string[] }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "premise_denial"; evidenceIds: EvidenceId[]; counterexampleId: string; excerpt: string };

export const sourceContentPlans = new WeakMap<SpeakInput, readonly PlannedClaim[]>();
export const counterexampleContentPlans = new WeakMap<SpeakInput, LearnedCounterexampleSurface>();

export type MouthProducerAuthority = FactualProducerAuthority
  | { schema: "scce.mouth.producer_authority.v1"; kind: "learned_prior_proposition"; questionShapeId: string; boundaryId: string; factKeys: string[]; sourceSurfacePieceId?: string }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "licensed_invention"; binding: InventionSurfaceBinding | { semanticCandidateId: string; semanticPlanId: string; surfaceRealizationId: string } }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "construct_artifact_creative"; binding: CreativeArtifactBinding }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "learned_code"; language: string; intent: JsonValue }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "governed_action_preview"; planId: string; capabilityId: string }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "workspace_plan"; planId: string; authorizationGranted: false; executionState: "not_executed" }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "program_artifact"; artifactIds: string[] }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "translation"; sourceEvidenceIds: EvidenceId[] }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "conversation_bound"; importedPieceIds: string[]; actId?: string };

export interface SentenceCandidate {
  unitId: string;
  role: DiscourseUnitRole;
  text: string;
  generation: LanguageGenerationResult;
  coveredRequiredTerms: string[];
  coveredPropositionAtoms: string[];
  importedPriorIds: string[];
  orderUsage: LanguageGenerationResult["orderUsage"];
  preservationScore: number;
  stopReason: LanguageGenerationResult["stoppedBy"];
}

export interface DiscourseAssembly {
  text: string;
  boundaryDecisions: Array<{ fromUnitId: string; toUnitId: string; kind: DiscourseBoundaryKind; text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; repeatedBoundaryPenalty: number }>;
}

export interface SurfaceRepairResult {
  text: string;
  changed: boolean;
  audit: JsonValue;
}

export const DEFAULT_FACTUAL_SURFACE_EXTENT = 560;

export interface MouthGenerationWorkBudget {
  readonly startedAtMs: number;
  readonly deadlineAtMs: number;
  readonly maxExtent: number;
  remainingCalls: number;
  admittedCalls: number;
  deniedCalls: number;
}

export const MOUTH_GENERATION_EXTENT_LIMIT = 64;
export const MOUTH_LONG_FORM_GENERATION_EXTENT_LIMIT = 256;
export const MOUTH_GENERATION_WINDOW_MS = 2_500;

export function createMouthGenerationWorkBudget(startedAtMs: number, input: SpeakInput): MouthGenerationWorkBudget {
  const maxExtent = mouthGenerationExtentLimit(input);
  return {
    startedAtMs,
    deadlineAtMs: startedAtMs + MOUTH_GENERATION_WINDOW_MS,
    maxExtent,
    remainingCalls: mouthGenerationCallLimit(input),
    admittedCalls: 0,
    deniedCalls: 0
  };
}

// There is no such thing as a "creative turn" that gets room to think and
// a "factual turn" that doesn't -- inference, deduction, and long-form
// explanation all deserve the same generation room a story does. Every
// turn now gets the same (generous, long-form) call budget and extent
// ceiling; a genuinely short answer still stops early on its own via
// continueBoundedProse's natural "eos"/probability-floor stopping
// conditions, so this doesn't force brevity-appropriate answers to run
// on -- it just stops truncating a real, deep, or multilingual answer at
// an arbitrary small limit just because the turn wasn't labeled creative.
export function mouthGenerationCallLimit(input: SpeakInput): number {
  const hasLongFormPrior = input.languageMemory.importedPatterns.some(pattern =>
    pattern.patternKind === "discourse" || pattern.patternKind === "narrative"
  );
  const hasCreativeStructure = input.languageMemory.importedConstructionBundles.some(bundle =>
    (bundle.creativeEvents?.length ?? 0) > 0
  ) || input.languageMemory.creativeEventCompatibilityModels.length > 0;
  return hasLongFormPrior || hasCreativeStructure ? 3 : 2;
}

export function mouthGenerationExtentLimit(input: SpeakInput): number {
  const learnedLongForm = learnedLongFormExtent(input.languageMemory);
  const explicitLearnedExtent = resolveLearnedCreativeGenerationExtent({
    requestText: input.entailment.claim.text,
    hints: creativeResponseExtentHints(input),
    plannedExtent: 0,
    maxExtent: MOUTH_LONG_FORM_GENERATION_EXTENT_LIMIT
  });
  const requested = Math.max(MOUTH_GENERATION_EXTENT_LIMIT, learnedLongForm, explicitLearnedExtent);
  return Math.max(
    MOUTH_GENERATION_EXTENT_LIMIT,
    Math.min(MOUTH_LONG_FORM_GENERATION_EXTENT_LIMIT, Math.ceil(requested))
  );
}

export function learnedLongFormExtent(state: LanguageMemoryRuntimeState): number {
  let paragraphTarget = 0;
  let sentenceTarget = 0;
  let sentenceLengthTarget = 0;
  let paragraphLengthTarget = 0;
  let dialogueBoost = 0;
  for (const pattern of state.importedPatterns) {
    if (pattern.patternKind !== "discourse" && pattern.patternKind !== "narrative") continue;
    const record = jsonRecord(pattern.patternJson);
    const schema = stringFrom(record.schema);
    if (schema === "scce.long_form_discourse_pattern.v1") {
      paragraphTarget = Math.max(paragraphTarget, finitePositiveNumber(record.paragraphCount));
      sentenceTarget = Math.max(sentenceTarget, finitePositiveNumber(record.sentenceCount));
      sentenceLengthTarget = Math.max(sentenceLengthTarget, percentileNumber(numberArray(record.sentenceSymbolLengths), 0.75));
      paragraphLengthTarget = Math.max(paragraphLengthTarget, percentileNumber(numberArray(record.paragraphSymbolLengths), 0.5));
      dialogueBoost = Math.max(dialogueBoost, objectEntryMass(record.dialogueTurnMarkers));
    }
    if (schema === "scce.narrative_surface_pattern.v1") {
      dialogueBoost = Math.max(dialogueBoost, finitePositiveNumber(record.dialogueTurnRate) * 24);
      paragraphTarget = Math.max(paragraphTarget, objectEntryMass(record.paragraphShapeTransitions));
    }
  }
  const discourseExtent = Math.max(
    paragraphTarget > 1 && paragraphLengthTarget > 0 ? paragraphTarget * paragraphLengthTarget : 0,
    sentenceTarget > 2 && sentenceLengthTarget > 0 ? sentenceTarget * sentenceLengthTarget : 0,
    paragraphTarget > 1 ? paragraphTarget * 32 : 0,
    sentenceTarget > 2 ? sentenceTarget * 12 : 0
  );
  return Math.max(0, Math.min(
    MOUTH_LONG_FORM_GENERATION_EXTENT_LIMIT,
    Math.ceil(discourseExtent + dialogueBoost)
  ));
}

export function finitePositiveNumber(value: JsonValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

export function numberArray(value: JsonValue | undefined): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    : [];
}

export function percentileNumber(values: readonly number[], percentile: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.max(0, Math.min(sorted.length - 1, Math.floor(clamp01(percentile) * (sorted.length - 1))));
  return sorted[index] ?? 0;
}

export function objectEntryMass(value: JsonValue | undefined): number {
  if (Array.isArray(value)) {
    return value.reduce<number>((sum, entry) => {
      if (!Array.isArray(entry) || entry.length < 2) return sum;
      const count = entry[1];
      return sum + (typeof count === "number" && Number.isFinite(count) && count > 0 ? count : 0);
    }, 0);
  }
  if (!value || typeof value !== "object") return 0;
  return Object.values(value).reduce<number>((sum, item) => (
    sum + (typeof item === "number" && Number.isFinite(item) && item > 0 ? item : 0)
  ), 0);
}

export function claimMouthGenerationWork(budget: MouthGenerationWorkBudget, requestedExtent: number): number | undefined {
  if (budget.remainingCalls <= 0 || Date.now() >= budget.deadlineAtMs) {
    budget.deniedCalls += 1;
    return undefined;
  }
  budget.remainingCalls -= 1;
  budget.admittedCalls += 1;
  return Math.max(1, Math.min(budget.maxExtent, Math.floor(requestedExtent)));
}

/** The turn's own licensing material, read off the speak input every strategy already receives. */
export interface SelectedMouthProducerContract {
  conversationPlan?: { receipt: ConversationPlanReceipt; surface: string };
  ownerEvidenceIds: readonly string[];
  constructionFormLiterals: readonly { id: string; text: string }[];
  /** Exact typed output content owned by the selected construct artifact producer, not documentary evidence. */
  producerOwnedSlotValues: readonly { id: string; text: string }[];
  commitmentsWereChecked: boolean;
  validateSurface: (text: string) => readonly string[];
}

export const selectedMouthProducerContracts = new WeakMap<SpeakInput, SelectedMouthProducerContract>();
export const mouthClosedClassScopes = new WeakMap<SpeakInput, { words?: ReadonlySet<string> }>();
export const selectedMouthProducerInvocationByToken = new WeakMap<object, {
  contract: SelectedMouthProducerContract;
  normalizedInput: SpeakInput;
  invocationInput: SpeakInput;
}>();
export const SELECTED_MOUTH_PRODUCER_TOKEN = Symbol("scce.selected-mouth-producer-contract");

export function selectedMouthProducerFor(input: SpeakInput, spoken: SpokenOutput): SelectedMouthProducerContract | undefined {
  const token = (spoken as SpokenOutput & { [SELECTED_MOUTH_PRODUCER_TOKEN]?: object })[SELECTED_MOUTH_PRODUCER_TOKEN];
  if (token) {
    const invocation = selectedMouthProducerInvocationByToken.get(token);
    if (invocation && (input === invocation.normalizedInput || input === invocation.invocationInput)) return invocation.contract;
  }
  // This fallback is only for the normalized invocation object and its
  // private candidate map; outer wrappers must carry the output's own token.
  return selectedMouthProducerContracts.get(input);
}

export function selectedConversationPlanForOutput(input: SpeakInput, spoken: SpokenOutput): ConversationPlanReceipt | undefined {
  const plan = selectedMouthProducerFor(input, spoken)?.conversationPlan;
  return plan && spoken.surfaceValid && spoken.realizationAvailability.status === "realized" && spoken.text === plan.surface
    ? structuredClone(plan.receipt) : undefined;
}

export function surfaceContractMaterial(input: SpeakInput, producer?: SelectedMouthProducerContract): SurfaceContractMaterial {
  const construct = semanticAnswerConstructState(input.construct);
  // Canonical intended semantics: same selected facts, same intended meaning,
  // whatever order ranking left them in (intended-semantics.ts).
  const intended = intendedSemanticsFromFacts(construct?.selectedFacts ?? []);
  const intendedText = intended.intendedText;
  const slots = input.dialogueContinuity?.unresolvedSlots ?? [];
  return {
    requestText: input.requestText ?? "",
    // Use the same completed turn set as the candidate-time commitment inventory.
    conversationTurns: speakConversationTurns(input),
    evidenceTexts: input.evidence
      .filter(span => !producer?.ownerEvidenceIds.length || producer.ownerEvidenceIds.includes(String(span.id)))
      .map(commitmentEvidenceText),
    claimBases: producer ? input.claimBases ?? [] : input.claimBases ?? input.selectedProposal?.claims ?? [],
    slotValues: producer ? producer.producerOwnedSlotValues : slots.map(slot => ({ id: String(slot), text: String(slot) })),
    ...(producer?.constructionFormLiterals.length ? { constructionFormLiterals: producer.constructionFormLiterals } : {}),
    closedClass: mouthCommitmentClosedClass(input),
    ...(intendedText ? { intendedText, intendedRelations: intended.relations, intendedDigest: intended.digest } : {})
  };
}

/**
 * The single exit. Whichever strategy realized the surface, it leaves through here carrying the contract's
 * stages, and the commitment stage decides emission for the turns whose sibling producer already gated on it.
 */
export function withSurfaceContract(input: SpeakInput, spoken: SpokenOutput, strategyId: SurfaceRealizationStrategyId): SpokenOutput {
  // If the learned selector withheld a terminal motion candidate, retain its
  // attempted text only as audit input. This keeps the contract honest about
  // why a candidate did not reach the user without creating a second speech
  // path or changing the selected surface.
  const producer = selectedMouthProducerFor(input, spoken);
  const terminalMotionFallback = !producer && Boolean(input.selectedCandidate && isTerminalNonAssertiveRuntimeMotionCandidate(input.selectedCandidate));
  const auditedSurface = spoken.text || (terminalMotionFallback && input.selectedCandidate
    ? input.selectedCandidate.answer
    : "");
  const producerValidationHits = auditedSurface.trim()
    ? producer?.validateSurface(auditedSurface) ?? []
    : [];
  const result = evaluateSurfaceContract({
    surface: auditedSurface,
    strategyId,
    material: surfaceContractMaterial(input, producer),
    // The runtime-motion composer already refuses an unlicensed component; a turn that reaches the boundary
    // holding nothing but that motion keeps the stricter of the two gates rather than the looser one.
    commitmentsDecide: producer?.commitmentsWereChecked ?? (terminalMotionFallback || Boolean(auditedSurface.trim())),
    discoursePlanId: String(jsonRecord(spoken.realizationTrace.discoursePlan).id ?? "") || null
  });
  const withheld = result.withheld || producerValidationHits.length > 0;
  const finalSurface = withheld ? "" : result.surface;
  const audit = toJsonValue({
    ...jsonRecord(result.audit),
    producerValidation: { applied: Boolean(producer), hitIds: [...producerValidationHits] },
    surfaceTextHash: hash32(finalSurface).toString(16),
    surface: { ...jsonRecord(jsonRecord(result.audit).surface), emitted: !withheld && Boolean(finalSurface.trim()), withheld, chars: withheld ? 0 : finalSurface.length }
  });
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.surface_contract",
    label: "mouth.speak",
    counts: { inputChars: spoken.text.length, emittedChars: finalSurface.length },
    support: { contract: audit,
      modelsHydrated: input.languageMemory?.models?.length ?? 0,
      closedClassSample: [...mouthClosedClass(input)].slice(0, 16),
      modelsByCorpus: countBy(input.languageMemory?.records ?? [], record => String(jsonRecord(record.modelJson).sourceSystem ?? record.streamId.split(":")[0]))
    }
  });
  const trace = { ...spoken.realizationTrace, surfaceContract: audit };
  return withheld
    ? { ...spoken, text: "", evidenceRefs: [], realizationTrace: trace }
    : { ...spoken, realizationTrace: trace };
}

export function sourceConflictSurface(input: SpeakInput): string {
  const state = semanticAnswerConstructState(input.construct);
  if (!state || state.forceId !== SOURCE_CONFLICT_FORCE_ID) return "";
  const statements = uniqueStrings(state.selectedFacts
    .map(fact => ensureSurfaceSentence(tidySurface(fact.object)))
    .filter(Boolean));
  return statements.length > 1 ? statements.join(" ") : "";
}

export function countBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) { const k = key(row).slice(0, 32); out[k] = (out[k] ?? 0) + 1; }
  return out;
}

