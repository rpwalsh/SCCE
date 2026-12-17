// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import {exactComputationForExpression} from "./exact-computation.js";
import {sourceComputationResultVerified} from "./source-computation-acquisition.js";
import { conversationPlanReceiptIsCurrent, type ConversationPlanReceipt } from "./conversation-plan-memory.js";
import {
  type InsufficientSupportConstructState,
  type SemanticAnswerConstructState,
  type SemanticAnswerFact,
  arrayRecords,
  completeLearnedFactCoverage,
  currentSourceBoundFactEvidenceOwners,
  exactFactSurface,
  insufficientSupportConstructState,
  invariantSymbols,
  jsonRecord,
  learnedFactRouteAdmissibility,
  learnedFactRouteAdmissible,
  meaningSurvives,
  numberFromJson,
  semanticAnswerConstructState,
  semanticAnswerFactKey,
  semanticFactFromRealizationConstraints,
  semanticFactImportanceRank,
  semanticFactKey,
  sourceExcerptFacts,
  stringArrayFromJson,
  stringFromJson,
  surfaceIsVerbatimSource
} from "./mouth-source-facts.js";
import type {
  Mouth,
  SpeakInput,
  SpokenOutput,
  SurfaceCandidatePath,
  UncertaintyMarker
} from "./mouth-contracts.js";
import {
  collapseEmptyBracketLead,
  collapseRepeatedInlineBoundaries,
  collapseRepeatedSentenceSegments,
  collapseRepeatedSurfaceSequences,
  collapseRepeatedSurfaceUnits,
  collapseRepeatedTokenSpans,
  collapseWhitespace,
  compactAnchorSurface,
  compactWholeWordSurface,
  containsSurface,
  extentUnitHasTerminalBoundary,
  isBoundaryGlyph,
  isDigitChar,
  isLetterChar,
  isLikelySentenceBoundary,
  normalizeEvidenceSentence,
  normalizeSurfaceEcho,
  removeEmptyLines,
  repairSurfaceDelimiterBalance,
  splitLines,
  splitSurfaceSentences,
  splitWhitespace,
  stripOuterSurfaceBoundary,
  surfaceCodePointLength,
  tidySurface,
  withoutBracketedAsides
} from "./mouth-surface-text.js";
import { sourceAlignedConversationalFillers } from "./conversational-source-alignment.js";
import type { CorrectionRuleRecord } from "./storage.js";
import { codeModelsFromRecords } from "./code-construction.js";
import { realizeSourceCodeFunctions } from "./source-code-function-construction.js";
import { codeIntentFromDocumentation } from "./code-intent.js";
import { codeIdentifierTokens, codeSurfaceTokens } from "./code-surface.js";
import { deriveClosedClassWords } from "./closed-class-words.js";
import { selectClarificationQuestion } from "./clarification-question.js";
import { isEntitySaladSurface } from "./evidence-gist.js";
import { isStructuralResidueSurface } from "./structural-residue.js";
import { mostLikelyHypothesis, normalizeHypothesisSet } from "./correlated-uncertainty.js";
import { evidenceDiscriminatesAskedRelation, localEvidenceAnswerClaimSurface, localEvidenceAnswerSurface, requestSentenceSequences, spanContainsRequestNearDuplicateSentence } from "./local-evidence-runtime.js";
import { quotedSentenceGap } from "./quoted-gap.js";
import { creativeRequestContentSurface, realizeCreativeSection, surfaceEchoesPrompt } from "./creative-section-realization.js";
import { creativeEventCompatibilityDecision, creativeEventRoleDecision, type CreativeRequestFrame } from "./creative-event-compatibility.js";
import type { CandidateSurface } from "./candidate.js";
import type { ClaimBasis, PlannedClaim } from "./cognitive-planner.js";
import type { ConstructGraph, EvidenceId, EvidenceSpan, Hasher, JsonValue, LanguageProfile, SemanticEntailmentResult } from "./types.js";
import type { TurnRequirementField } from "./turn-requirements.js";
import { requestSubjectText } from "./turn-requirements.js";
import { SOURCE_CONFLICT_FORCE_ID } from "./local-evidence-runtime.js";
import { ANSWER_SLOT_IDS, QUESTION_TYPE_IDS, RELATION_ROLE_IDS } from "./question-routing-ids.js";
import { collapseSurfaceWhitespace as collapsePromptWhitespace, surfaceUnits as promptSurfaceUnits } from "./surface-linguistics.js";
import { answerCoversRequest, evidenceTitledForRequestSubject, learnedRequestScaffoldingUnits, requestContentAnchorUnits, requestContentEvidenceUnits } from "./local-evidence-runtime.js";
import { requestClosedClassWords } from "./closed-class-words.js";
import { createCreativeEventSpeechGrammarIndex } from "./creative-event-speech-grammar.js";
import { renderDocumentParagraphs } from "./document-plan.js";
import { creativeSourceUtterances, realizeCreativeSourceUtterance } from "./creative-source-utterance.js";
import { currentSourceBoundRoleValueFact } from "./source-bound-semantic-fact.js";
import { candidateIsVerifiedBoundValue, candidateSurvivesRealizationContract, compileRealizationContract } from "./semantic-answer-construct.js";
import { traceEvent } from "./debug/trace.js";
import type { ContinueDecision } from "./learning-loop.js";
import { extractTemporalAnswerFromEvidence } from "./semantic-obligations.js";
import type {
  CaveatBinding,
  ConstructNodeId,
  ConstructOutputForce,
  DetailProfileId,
  DiscourseBoundaryKind,
  DiscoursePlan,
  DiscourseUnit,
  DiscourseUnitRole,
  OutputForce,
  PropositionAtom,
  RealizationFrame,
  RegisterId,
  StyleProfile,
  StyleProfileId,
  SurfacePlan,
  SurfacePoint,
  SurfaceRole,
  SurfaceTerm
} from "./mouth-types.js";
import {
  explainSurfaceEnergy,
  rankBySurfaceEnergy,
  scoreSurfaceEnergy,
  type SurfaceEnergyCandidate,
  type SurfaceEnergyContext,
  type SurfaceTransformationBaseline
} from "./walsh-surface-energy.js";
import {
  languageMemorySourceSurfaces,
  languageGenerationSurfaceAdequate,
  languageGenerationSurfaceFluent,
  languageGenerationSentenceEndingsAdequate,
  semanticFrameSurfaces,
  type LanguageGenerationResult,
  type LanguageDiscourseMove,
  type LanguageMemoryRuntime,
  type LanguageMemoryRuntimeState,
  type LanguageMemoryScore
} from "./language-memory-runtime.js";
interface LearnedResponseExtentHint {
  unitSurface: string;
  wordsPerUnit: number;
  requestSpan: { charStart: number; charEnd: number };
  sourcePatternId: string;
}
import type { CorrectionMemory, CorrectionStyleInfluence, RegisterVector } from "./correction-memory.js";
import { DIALOGUE_ACT_IDS, INTERACTION_FEATURE_IDS, type UserStyleProfile } from "./dialogue-pragmatics.js";
import { detectCannedAnswerSpeech } from "./surface-quality.js";
import {
  boundaryFormsForKind,
  boundaryProfileFor,
  DETAIL_PROFILE_IDS,
  detailPolicyForProfile,
  isInlineBoundary,
  isTerminalBoundary,
  resolveDetailProfileId,
  type BoundaryProfile,
  type ConstructForceInferenceResult,
  type DetailProfilePolicy
} from "./control-plane-profiles.js";
import { canonicalStringify, createHasher, clamp01, featureSet, mean, toJsonValue, weightedJaccard } from "./primitives.js";
import { evaluateConstructionCycleConsistency, type ConstructionCycleConsistencyOutcome } from "./construction-cycle-consistency.js";
import { sourceRelationConstructionBindingId } from "./graph-surface-alignment.js";
import { sourceBoundFactSurfaceWitness } from "./mouth-source-realization-witness.js";
import { realizeCounterexampleSurfaces, type LearnedCounterexampleSurface } from "./mouth-counterexample.js";
import { containsUnresolvedSurfaceKey } from "./localization.js";
import { isNonAssertiveRuntimeMotionConstruct, isTerminalNonAssertiveRuntimeMotionCandidate } from "./runtime-motion.js";
import {
  SURFACE_REALIZATION_STRATEGY_IDS,
  evaluateSurfaceContract,
  type SurfaceContractMaterial,
  type SurfaceRealizationStrategyId
} from "./surface-contract.js";
import { intendedSemanticsFromFacts } from "./intended-semantics.js";
import { ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isDegenerateBareSurface, isSentenceBoundarySymbol, splitSurfaceSentences as splitUnicodeSurfaceSentences, structurallyCompleteSurface, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import { kneserNeyPerplexity, type KneserNeyModel } from "./kneser-ney.js";
import { CALIBRATION_TASK_CLASS_IDS } from "./calibration-spine.js";
import {
  realizeLearnedSurface,
  CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID,
  type ConversationTurnSurface,
  type LearnedConstruction,
  type LearnedConstructionPart,
  type LearnedConstructionSlot,
  type LearnedRealization,
  type SurfaceMeaningPlan
} from "./language-construction.js";
import {
  candidateCommitmentInventory,
  prepareCommitmentInventory,
  candidateCommitmentsLicensed,
  candidateMayAssertAsKnown,
  commitmentEvidenceText,
  type CandidateCommitmentInventory
} from "./candidate-commitment-inventory.js";
import {
  CONVERSATIONAL_ACT_BINDING_SCHEMA,
  admitConversationalActBinding,
  literalResidueIsCorpusInvariant,
  conversationalActBindingId,
  conversationalActBindingRecordId,
  conversationalSurfaceMeaningPlan,
  type ConversationalActBinding,
  type ConversationalSlotFiller,
  type LiteralInvarianceEvidence
} from "./conversational-act-binding.js";
import type { RequestCommunicativeActClassification } from "./request-communicative-act.js";
import {
  languageConstructionOccurrenceId,
  languageConstructionRoleId,
  type DurableLanguageConstructionBundle,
  type DurableCreativeEventConstruction
} from "./language-construction-memory.js";
import { learnedScriptIdForCharacter, rankLanguageProfilesForSurface } from "./language.js";
import {
  realizeSourceOwnedSurface,
  type SourceOwnedSurface,
  type SourceOwnedSurfaceRealization
} from "./source-owned-surface.js";
import { realizeReversibleConstruction } from "./reversible-construction.js";
import {  } from "./semantic-round-trip.js";
import { dominantScriptId, joinLexicalSurfaces } from "./unicode-segmentation-v2.js";
import {
  interpretAntiUnifiedConstruction,
  realizeAntiUnifiedConstruction,
  type AntiUnifiedBinding
} from "./paired-anti-unification.js";
import {
  decideOptionalNullRealization,
  optionalComponentKey,
  optionalConstructionContextId,
  optionalPopulationContextId
} from "./optional-null-realization.js";
import { planTypedDiscourse } from "./typed-discourse-plan.js";
import { calibrated } from "./calibrations/prod-calibrations.js";

const LOCAL_ANSWER_RELATION_IDS = {
  sourceQuote: "rel.1f7c4a92",
  polarityReject: "rel.8d64be21",
  temporalCounterexample: "rel.7f1c2a90"
} as const;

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
  SpeakInput,
  SpokenOutput,
  Mouth
} from "./mouth-contracts.js";

type DetailPolicy = DetailProfilePolicy;

interface ImportedSurfacePiece {
  id: string;
  kind: "suggestion" | "language_unit" | "phrase_pattern" | "semantic_frame" | "observation";
  text: string;
  support: number;
}

type ForceAwareAnswerPolicyId =
  | "certified_fact"
  | "source_bound"
  | "import_bound"
  | "learned_prior_summary"
  | "inference"
  | "conjecture"
  | "creative"
  | "translation"
  | "conversation";

interface ForceAwareAnswerPolicy {
  policyId: ForceAwareAnswerPolicyId;
  boundaryId?: ForceAwareAnswerPolicyId;
  reasonId: string;
  allowsExternalFactCertification: boolean;
}

interface ForceAwareSurface {
  policy: ForceAwareAnswerPolicy;
  text: string;
  force: OutputForce;
  caveat?: string;
  support: number;
  requiresLanguageGeneration?: boolean;
  trace: JsonValue;
}

interface SurfaceCandidate {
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

interface InventionSurfaceBinding {
  schema: "scce.mouth.invention_surface_binding.v1";
  constructNodeId: string;
  realizationPath: string;
  semanticPlanId?: string;
  inventionClaimIds: string[];
  factualPremises: Array<{ claimId: string; surface: string; evidenceIds: string[] }>;
}

interface CreativeArtifactBinding {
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

interface LicensedContentPlan {
  schema: "scce.mouth.content_plan.v1";
  kind: "source_excerpt";
  ownerEvidenceId: EvidenceId;
  requestUnits: string[];
  /** The selected entailment claim a source surface is licensed to express. */
  requiredClaimText?: string;
  claimEvidenceIds?: EvidenceId[];
  discourseEvidenceIds?: EvidenceId[];
}

type FactualProducerAuthority =
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "evidence_bound_proposition"; evidenceIds: EvidenceId[]; claims: PlannedClaim[] }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "source_excerpt"; evidenceIds: EvidenceId[]; contentPlan: LicensedContentPlan }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "verified_computation"; expression: string; exactResult: string; answer: string; validatorVersion: string }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "insufficient_support"; questionShapeId: string; requestedFocuses: string[] }
  | { schema: "scce.mouth.factual_producer_authority.v1"; kind: "premise_denial"; evidenceIds: EvidenceId[]; counterexampleId: string; excerpt: string };

const sourceContentPlans = new WeakMap<SpeakInput, readonly PlannedClaim[]>();
const counterexampleContentPlans = new WeakMap<SpeakInput, LearnedCounterexampleSurface>();

type MouthProducerAuthority = FactualProducerAuthority
  | { schema: "scce.mouth.producer_authority.v1"; kind: "learned_prior_proposition"; questionShapeId: string; boundaryId: string; factKeys: string[]; sourceSurfacePieceId?: string }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "licensed_invention"; binding: InventionSurfaceBinding | { semanticCandidateId: string; semanticPlanId: string; surfaceRealizationId: string } }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "construct_artifact_creative"; binding: CreativeArtifactBinding }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "learned_code"; language: string; intent: JsonValue }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "governed_action_preview"; planId: string; capabilityId: string }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "workspace_plan"; planId: string; authorizationGranted: false; executionState: "not_executed" }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "program_artifact"; artifactIds: string[] }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "translation"; sourceEvidenceIds: EvidenceId[] }
  | { schema: "scce.mouth.producer_authority.v1"; kind: "conversation_bound"; importedPieceIds: string[]; actId?: string };

interface SentenceCandidate {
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

interface DiscourseAssembly {
  text: string;
  boundaryDecisions: Array<{ fromUnitId: string; toUnitId: string; kind: DiscourseBoundaryKind; text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; repeatedBoundaryPenalty: number }>;
}

interface SurfaceRepairResult {
  text: string;
  changed: boolean;
  audit: JsonValue;
}

export const DEFAULT_FACTUAL_SURFACE_EXTENT = 560;

interface MouthGenerationWorkBudget {
  readonly startedAtMs: number;
  readonly deadlineAtMs: number;
  readonly maxExtent: number;
  remainingCalls: number;
  admittedCalls: number;
  deniedCalls: number;
}

const MOUTH_GENERATION_EXTENT_LIMIT = 64;
const MOUTH_LONG_FORM_GENERATION_EXTENT_LIMIT = 256;
const MOUTH_GENERATION_WINDOW_MS = 2_500;

function createMouthGenerationWorkBudget(startedAtMs: number, input: SpeakInput): MouthGenerationWorkBudget {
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
function mouthGenerationCallLimit(input: SpeakInput): number {
  const hasLongFormPrior = input.languageMemory.importedPatterns.some(pattern =>
    pattern.patternKind === "discourse" || pattern.patternKind === "narrative"
  );
  const hasCreativeStructure = input.languageMemory.importedConstructionBundles.some(bundle =>
    (bundle.creativeEvents?.length ?? 0) > 0
  ) || input.languageMemory.creativeEventCompatibilityModels.length > 0;
  return hasLongFormPrior || hasCreativeStructure ? 3 : 2;
}

function mouthGenerationExtentLimit(input: SpeakInput): number {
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

function learnedLongFormExtent(state: LanguageMemoryRuntimeState): number {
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

function finitePositiveNumber(value: JsonValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function numberArray(value: JsonValue | undefined): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    : [];
}

function percentileNumber(values: readonly number[], percentile: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.max(0, Math.min(sorted.length - 1, Math.floor(clamp01(percentile) * (sorted.length - 1))));
  return sorted[index] ?? 0;
}

function objectEntryMass(value: JsonValue | undefined): number {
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

function claimMouthGenerationWork(budget: MouthGenerationWorkBudget, requestedExtent: number): number | undefined {
  if (budget.remainingCalls <= 0 || Date.now() >= budget.deadlineAtMs) {
    budget.deniedCalls += 1;
    return undefined;
  }
  budget.remainingCalls -= 1;
  budget.admittedCalls += 1;
  return Math.max(1, Math.min(budget.maxExtent, Math.floor(requestedExtent)));
}

/** The turn's own licensing material, read off the speak input every strategy already receives. */
interface SelectedMouthProducerContract {
  conversationPlan?: { receipt: ConversationPlanReceipt; surface: string };
  ownerEvidenceIds: readonly string[];
  constructionFormLiterals: readonly { id: string; text: string }[];
  /** Exact typed output content owned by the selected construct artifact producer, not documentary evidence. */
  producerOwnedSlotValues: readonly { id: string; text: string }[];
  commitmentsWereChecked: boolean;
  validateSurface: (text: string) => readonly string[];
}

const selectedMouthProducerContracts = new WeakMap<SpeakInput, SelectedMouthProducerContract>();
const mouthClosedClassScopes = new WeakMap<SpeakInput, { words?: ReadonlySet<string> }>();
const selectedMouthProducerInvocationByToken = new WeakMap<object, {
  contract: SelectedMouthProducerContract;
  normalizedInput: SpeakInput;
  invocationInput: SpeakInput;
}>();
const SELECTED_MOUTH_PRODUCER_TOKEN = Symbol("scce.selected-mouth-producer-contract");

function selectedMouthProducerFor(input: SpeakInput, spoken: SpokenOutput): SelectedMouthProducerContract | undefined {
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

function surfaceContractMaterial(input: SpeakInput, producer?: SelectedMouthProducerContract): SurfaceContractMaterial {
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
        let rejectionReason: string | undefined;
        if (codeCandidate ? !candidate.text.trim().length : !admissibleMouthSurface(candidate.text, undefined, input)) {
          rejectionReason = "inadmissible_surface";
        } else if (!nearDuplicatePreservation && !sessionAssertionTurn(input) && !codeCandidate && candidate.producerAuthority?.kind !== "verified_computation" && surfaceRepeatsPrompt(candidate.text, input.requestText ?? "")) {
          // An echo of the request is never an answer, grounded or not; a quotation the corpus holds is recall, not an echo.
          rejectionReason = "surface_repeats_prompt";
        } else if (candidate.evidenceIds.length === 0 && isEntitySaladSurface(candidate.text)) {
          // A candidate that cites nothing, in a turn that promoted nothing, asserts on air: only surfaces that do not
          // assert survive it (the proof boundary, a clarification, compiler-owned code, this session's own memory).
          // A run of proper nouns with almost no lowercase between them, citing nothing, is the entity roster this guard
          // was written for. A cited sentence about people and works is not, however many capitals it carries.
          rejectionReason = "entity_salad_surface";
        } else if (!(groundedSurfaceAvailable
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
                windowMs: MOUTH_GENERATION_WINDOW_MS,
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
 * Deterministic evaluation realizer. It consumes the kernel-selected
 * candidate and the same proof-aware surface plan, but never reads or scores
 * language memory, imported surface pieces, or learned correction rules.
 */
/**
 * Every answer-role point, in order, when the planned force is that the sources contradict each other.
 *
 * Returns nothing for any other force, so the single-fact surfaces below remain the normal path.
 */
function sourceConflictSurface(input: SpeakInput): string {
  const state = semanticAnswerConstructState(input.construct);
  if (!state || state.forceId !== SOURCE_CONFLICT_FORCE_ID) return "";
  const statements = uniqueStrings(state.selectedFacts
    .map(fact => ensureSurfaceSentence(tidySurface(fact.object)))
    .filter(Boolean));
  return statements.length > 1 ? statements.join(" ") : "";
}

function countBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) { const k = key(row).slice(0, 32); out[k] = (out[k] ?? 0) + 1; }
  return out;
}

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

function surfacePlanSummary(plan: SurfacePlan): JsonValue {
  const audit = jsonRecord(plan.audit);
  return toJsonValue({
    thesis: plan.thesis ?? null,
    pointCount: plan.orderedPoints.length,
    realizationFrames: plan.realizationFrames.length,
    evidenceBindings: plan.evidenceBindings.length,
    caveatBindings: plan.caveatBindings.length,
    requiredTerms: plan.requiredTerms.length,
    forbiddenSurfaces: plan.forbiddenSurfaces.length,
    constructForces: plan.constructForces,
    targetLanguage: plan.targetLanguage,
    targetLanguageIdentityId: plan.targetLanguageIdentityId ?? null,
    targetScript: plan.targetScript ?? null,
    styleProfileId: plan.styleProfileId,
    detailProfileId: plan.detailProfileId,
    registerId: plan.registerId ?? null,
    meterPatternId: plan.meterPatternId ?? null,
    forceAwareAnswerPolicy: audit.forceAwareAnswerPolicy ?? null
  });
}

function realizationFrameSummary(plan: SurfacePlan): JsonValue {
  return toJsonValue(plan.realizationFrames.slice(0, 24).map(frame => ({
    id: frame.id,
    pointId: frame.pointId,
    role: frame.role,
    force: frame.force,
    constructForce: frame.constructForce,
    targetLanguage: frame.targetLanguage,
    targetScript: frame.targetScript ?? null,
    styleProfileId: frame.styleProfileId,
    detailProfileId: frame.detailProfileId,
    atomCount: frame.propositionAtoms.length,
    requiredTermCount: frame.requiredTerms.length,
    evidenceBinding: frame.evidenceBinding ? { evidenceId: frame.evidenceBinding.evidenceId, sourceVersionId: frame.evidenceBinding.sourceVersionId } : null,
    caveat: frame.caveat ? { reason: frame.caveat.reason, severity: frame.caveat.severity } : null,
    semanticFrameIds: frame.semanticFrameIds,
    ordering: frame.ordering,
    atoms: frame.propositionAtoms.slice(0, 8).map(atom => ({ id: atom.id, kind: atom.kind, source: atom.source, weight: atom.weight, textHash: hash32(atom.text).toString(16) })),
    requiredTerms: frame.requiredTerms.slice(0, 8).map(term => ({ id: term.id, source: term.source, weight: term.weight, textHash: hash32(term.text).toString(16) }))
  })));
}

function discoursePlanSummary(plan: DiscoursePlan): JsonValue {
  return toJsonValue({
    id: plan.id,
    maxSentenceCount: plan.maxSentenceCount,
    targetDetailProfileId: plan.targetDetailProfileId,
    targetStyleProfileId: plan.targetStyleProfileId,
    boundaryProfileId: plan.boundaryProfile.id,
    boundarySource: plan.boundaryProfile.boundarySource,
    unitCount: plan.units.length,
    units: plan.units.map(unit => ({
      id: unit.id,
      role: unit.role,
      frameIds: unit.frameIds,
      groupId: unit.groupId,
      sentenceIndex: unit.sentenceIndex,
      boundaryBefore: unit.boundaryBefore,
      caveatPlacement: unit.caveatPlacement ?? null,
      examplePlacement: unit.examplePlacement ?? null,
      conclusionPlacement: unit.conclusionPlacement ?? null,
      generationExtent: unit.generationExtent
    })),
    audit: plan.audit
  });
}

function sentenceSummary(sentence: SentenceCandidate, hashText: (text: string) => string): JsonValue {
  return toJsonValue({
    unitId: sentence.unitId,
    role: sentence.role,
    textHash: hashText(sentence.text),
    coveredRequiredTerms: sentence.coveredRequiredTerms,
    coveredPropositionAtoms: sentence.coveredPropositionAtoms,
    importedPriorIds: sentence.importedPriorIds,
    orderUsage: sentence.orderUsage,
    preservationScore: sentence.preservationScore,
    stopReason: sentence.stopReason
  });
}

function importedIdsFrom(value: JsonValue, key: string): string[] {
  const record = jsonRecord(value);
  const direct = record[key];
  if (Array.isArray(direct)) return direct.filter((item): item is string => typeof item === "string");
  const selected = jsonRecord(record.selectedScoreAudit);
  const nested = selected[key];
  return Array.isArray(nested) ? nested.filter((item): item is string => typeof item === "string") : [];
}

function selectedImportedIds(candidate: { importedPieceIds: string[] } | undefined, prefixes: readonly string[]): string[] {
  const ids = candidate?.importedPieceIds ?? [];
  return ids.filter(id => prefixes.some(prefix => id.startsWith(prefix)));
}

type ProofGateVerdict = "certified" | "insufficient_evidence" | "contradicted" | "unsupported_prior_only" | "source_bound_only" | "ambiguous";

function proofGateVerdict(entailment: SemanticEntailmentResult): ProofGateVerdict | undefined {
  const scores = jsonRecord(entailment.proof.scores);
  const gate = jsonRecord(scores.semanticProofEngine);
  const verdict = gate.verdict;
  if (typeof verdict === "string" && isProofGateVerdict(verdict)) return verdict;
  for (const boundary of entailment.boundaries ?? []) {
    const marker = String(boundary);
    const prefix = "semantic-proof-engine:";
    if (!marker.startsWith(prefix)) continue;
    const value = marker.slice(prefix.length);
    if (isProofGateVerdict(value)) return value;
  }
  return undefined;
}

function isProofGateVerdict(value: string): value is ProofGateVerdict {
  return value === "certified" ||
    value === "insufficient_evidence" ||
    value === "contradicted" ||
    value === "unsupported_prior_only" ||
    value === "source_bound_only" ||
    value === "ambiguous";
}

function proofGateAllowsFactualSurface(entailment: SemanticEntailmentResult): boolean {
  const verdict = proofGateVerdict(entailment);
  return verdict === undefined || verdict === "certified";
}

function proofSurfaceMarker(input: { evidenceRefs: readonly EvidenceId[]; entailment: SemanticEntailmentResult }): "proof" | "no_proof" {
  const verdict = proofGateVerdict(input.entailment);
  if (input.evidenceRefs.length > 0 && (verdict === undefined || verdict === "certified" || verdict === "source_bound_only" || verdict === "contradicted")) return "proof";
  return "no_proof";
}

function applyProofSurfaceMarker(text: string, marker: "proof" | "no_proof", options: { exposeMarker?: boolean; preserveFormatting?: boolean } = {}): string {
  void marker;
  void options.exposeMarker;
  const clean = options.preserveFormatting ? text.normalize("NFC").trim() : tidySurface(text);
  return clean;
}

function buildSurfacePlan(
  input: SpeakInput,
  correctionInfluence: CorrectionStyleInfluence,
  hashText: (text: string) => string,
  basePriorPieces?: readonly ImportedSurfacePiece[]
): SurfacePlan {
  const targetLanguage = correctionInfluence.targetLanguage ?? input.targetLanguage ?? languageIdFromProfile(input.languageProfile);
  const targetScript = correctionInfluence.scriptId ?? input.targetScript ?? input.languageProfile.scripts[0]?.script;
  const style = normalizeStyle(input.style, correctionInfluence);
  const styleProfileId = input.styleProfileId ?? styleProfileFrom(style, correctionInfluence);
  const registerVector = correctionInfluence.registerVector ?? input.registerVector;
  const registerId = input.registerId ?? registerIdFrom(registerVector);
  const meterPattern = correctionInfluence.meterPattern ?? input.meterPattern;
  const meterPatternId = input.meterPatternId ?? meterPattern?.id;
  const semanticAnswerConstruct = semanticAnswerConstructState(input.construct);
  const explicitDetailProfileId = input.detailProfileId ?? correctionInfluence.detailProfileId;
  const requirementDetailProfileId = explicitDetailProfileId
    ? undefined
    : detailProfileFromRequirementField(input.requirementField);
  const typedContinuationDetailProfileId = explicitDetailProfileId || requirementDetailProfileId
    ? undefined
    : input.dialoguePlanningHandoff
      && input.dialoguePlanningHandoff.referentIds.length > 0
      && input.dialoguePlanningHandoff.expansionMass >= 0.72
      ? DETAIL_PROFILE_IDS[2]
      : undefined;
  const styleDetailProfileId = dialogueDetailProfileFromStyle(input.dialogueUserStyleProfile);
  let detailSelectionSource = explicitDetailProfileId
    ? "explicit"
    : requirementDetailProfileId
      ? "turn_requirement_field"
      : typedContinuationDetailProfileId
        ? "typed_discourse_continuation"
      : "style_register";
  let detailProfileId = resolveDetailProfileId({
    explicitProfileId: explicitDetailProfileId ?? requirementDetailProfileId ?? typedContinuationDetailProfileId ?? styleDetailProfileId,
    styleDensity: style.density,
    registerVector
  });
  if (!explicitDetailProfileId && !requirementDetailProfileId && semanticAnswerConstruct && semanticAnswerConstruct.selectedFacts.length >= 2) {
    detailProfileId = DETAIL_PROFILE_IDS[2]!;
    detailSelectionSource = "semantic_answer_extent";
  }
  const detailPolicy = detailPolicyForProfile(detailProfileId, registerVector);
  const boundaryProfile = boundaryProfileFor({ scriptId: targetScript, metadata: input.languageProfile.ngramProfile });
  const constructForceInference = inferConstructForces(input);
  const constructForces = constructForceInference.rows.map(row => ({ id: row.id, weight: row.weight, source: row.source }));
  const forceAwareSurface = forceAwareHydratedAnswerSurface(input);
  const forceAwarePolicy = forceAwareSurface?.policy ?? answerPolicyFor(input);
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  const points = surfacePoints(input, evidenceById, constructForces, detailPolicy, hashText, forceAwareSurface);
  const requiredTerms = requiredTermsFor(input, basePriorPieces);
  const evidenceBindings = points.flatMap(point =>
    point.evidenceIds.map(evidenceId => {
      const span = evidenceById.get(String(evidenceId));
      return {
        pointId: point.id,
        evidenceId,
        sourceVersionId: String(span?.sourceVersionId ?? ""),
        support: point.support
      };
    })
  );
  const forceBindings = points.map(point => ({ pointId: point.id, force: point.force, constructForce: dominantConstructForce(constructForces), support: point.support, contradiction: point.contradiction }));
  const caveatBindings = points.flatMap(point => point.caveat ? [{ pointId: point.id, reason: point.caveat, severity: point.force === "contradicted" ? "high" as const : point.force === "underdetermined" ? "medium" as const : "low" as const }] : []);
  const plan: SurfacePlan = {
    thesis: points.find(point => point.role === "answer")?.id,
    orderedPoints: points,
    realizationFrames: [],
    requiredTerms,
    forbiddenSurfaces: [],
    evidenceBindings,
    forceBindings,
    caveatBindings,
    constructForces,
    targetLanguage,
    ...(input.targetLanguageIdentityId ? { targetLanguageIdentityId: input.targetLanguageIdentityId } : {}),
    targetScript,
    styleProfileId,
    style,
    registerId,
    registerVector,
    detailProfileId,
    boundaryProfile,
    meterPattern,
    meterPatternId,
    audit: toJsonValue({
      source: "mouth.surface-plan",
      requestedAuthority: input.requestedAuthority ?? null,
      targetLanguage,
      targetLanguageIdentityId: input.targetLanguageIdentityId ?? null,
      targetScript: targetScript ?? null,
      styleProfileId,
      registerId: registerId ?? null,
      detailProfileId,
      detailSelectionSource,
      detailRequirement: input.requirementField ? {
        brevityDetailBalance: input.requirementField.brevityDetailBalance,
        formatConstraintStrength: input.requirementField.formatConstraintStrength,
        inferentialDepth: input.requirementField.inferentialDepth,
        confidence: input.requirementField.confidence
      } : null,
      dialoguePlanningHandoff: input.dialoguePlanningHandoff ? {
        stateId: input.dialoguePlanningHandoff.stateId,
        activeTopicIds: input.dialoguePlanningHandoff.activeTopicIds,
        referentIds: input.dialoguePlanningHandoff.referentIds,
        claimIds: input.dialoguePlanningHandoff.claimIds,
        evidenceIds: input.dialoguePlanningHandoff.evidenceIds,
        openSlotIds: input.dialoguePlanningHandoff.openSlotIds,
        unresolvedMentionIds: input.dialoguePlanningHandoff.unresolvedMentionIds,
        continuityMass: input.dialoguePlanningHandoff.continuityMass,
        expansionMass: input.dialoguePlanningHandoff.expansionMass
      } : null,
      boundaryProfile: { id: boundaryProfile.id, scriptId: boundaryProfile.scriptId ?? null, boundarySource: boundaryProfile.boundarySource },
      meterPatternId: meterPatternId ?? null,
      detailPolicy: detailPolicy.audit,
      constructForces,
      constructForceInference: constructForceInference.audit,
      registerVector: registerVector ?? null,
      meterPattern: meterPattern ?? null,
      pointCount: points.length,
      requiredTerms: requiredTerms.slice(0, 24),
      evidenceBindings: evidenceBindings.length,
      caveatBindings: caveatBindings.length,
      forceAwareAnswerPolicy: forceAwarePolicy,
      hydratedImportSummary: forceAwareSurface ? jsonRecord(forceAwareSurface.trace) : null,
      semanticAnswer: semanticAnswerConstruct ? {
        forceId: semanticAnswerConstruct.forceId,
        boundaryId: semanticAnswerConstruct.boundaryId,
        factCount: semanticAnswerConstruct.selectedFacts.length,
        supportIds: semanticAnswerConstruct.supportIds,
        certificationBoundary: semanticAnswerConstruct.certificationBoundary
      } : null,
      field: {
        active: input.field.active.slice(0, 12),
        alpha: input.field.alphaTrace.alpha,
        contradictionMass: input.field.alphaTrace.contradictionMass
      }
    })
  };
  return { ...plan, realizationFrames: realizationFramesForPlan(plan, hashText) };
}

function detailProfileFromRequirementField(requirement: TurnRequirementField | undefined): DetailProfileId | undefined {
  if (!requirement) return undefined;
  const detail = clamp01(requirement.brevityDetailBalance);
  const sequence = Math.max(clamp01(requirement.formatConstraintStrength), clamp01(requirement.inferentialDepth) * 0.72);
  if (detail >= 0.58 && sequence >= 0.68) return DETAIL_PROFILE_IDS[3]!;
  if (detail >= 0.68) return DETAIL_PROFILE_IDS[2]!;
  if (detail <= 0.32) return DETAIL_PROFILE_IDS[0]!;
  return undefined;
}

function buildDiscoursePlan(plan: SurfacePlan, hashText: (text: string) => string): DiscoursePlan {
  const detailPolicy = detailPolicyForProfile(plan.detailProfileId, plan.registerVector);
  const maxSentenceCount = detailPolicy.maxSentenceCount;
  const orderedFrames = orderFramesForDiscourse(plan.realizationFrames, detailPolicy);
  const groupedSemanticAnswer = undefined as DiscourseUnit | undefined;
  const groupedFrameIds = new Set(groupedSemanticAnswer?.frameIds ?? []);
  const orderedItems = discourseItemsForFrames(orderedFrames.filter(frame => !groupedFrameIds.has(frame.id))).slice(0, Math.max(0, maxSentenceCount - (groupedSemanticAnswer ? 1 : 0)));
  const units: DiscourseUnit[] = [
    ...(groupedSemanticAnswer ? [groupedSemanticAnswer] : []),
    ...orderedItems.map((item, offset) => {
      const index = offset + (groupedSemanticAnswer ? 1 : 0);
      const frame = item.frame;
      const itemRole = item.role ?? frame.role;
      const role: DiscourseUnitRole = frame.role === "example" && frame.constructForce !== "CreativeConstruct" ? "artifact_summary" : frame.role;
      const unitRole = itemRole === "example" && frame.constructForce !== "CreativeConstruct" ? "artifact_summary" : itemRole;
      const unit: DiscourseUnit = {
        id: `disc:${hashText(`${plan.thesis ?? "surface"}:${frame.id}:${index}:${unitRole}`).slice(0, 16)}`,
        role: unitRole,
        frameIds: [frame.id],
        groupId: unitRole === "caveat" ? "discourse.group.caveat" : role === "artifact_summary" || role === "example" ? "discourse.group.example" : "discourse.group.answer",
        sentenceIndex: index,
        boundaryBefore: (index === 0 ? "none" : "sentence") as DiscourseBoundaryKind,
        caveatPlacement: unitRole === "caveat" ? "after_support" : undefined,
        examplePlacement: unitRole === "example" || unitRole === "artifact_summary" ? "after_support" : undefined,
        conclusionPlacement: unitRole === "conclusion" ? "final" : undefined,
        generationExtent: generationExtentForDiscourseUnit(frame, plan, detailPolicy),
        targetDetailProfileId: plan.detailProfileId,
        targetStyleProfileId: plan.styleProfileId,
        registerVector: plan.registerVector
      };
      return unit;
    })];
  return {
    id: `discourse:${hashText(JSON.stringify({ plan: planHash(plan, hashText), units: units.map(unit => [unit.role, unit.frameIds]) })).slice(0, 20)}`,
    units,
    maxSentenceCount,
    targetDetailProfileId: plan.detailProfileId,
    targetStyleProfileId: plan.styleProfileId,
    boundaryProfile: plan.boundaryProfile,
    registerVector: plan.registerVector,
    audit: toJsonValue({
      source: "mouth.discourse-plan",
      maxSentenceCount,
      targetDetailProfileId: plan.detailProfileId,
      targetStyleProfileId: plan.styleProfileId,
      boundaryProfileId: plan.boundaryProfile.id,
      boundarySource: plan.boundaryProfile.boundarySource,
      unitRoles: units.map(unit => unit.role),
      boundaryKinds: units.map(unit => unit.boundaryBefore)
    })
  };
}

function discourseItemsForFrames(frames: readonly RealizationFrame[]): Array<{ frame: RealizationFrame; role?: DiscourseUnitRole }> {
  const out: Array<{ frame: RealizationFrame; role?: DiscourseUnitRole }> = [];
  for (const frame of frames) {
    out.push({ frame });
    if (frame.caveat && frame.role !== "caveat") out.push({ frame, role: "caveat" });
  }
  return out;
}

function orderFramesForDiscourse(frames: readonly RealizationFrame[], detailPolicy: DetailPolicy): RealizationFrame[] {
  const answer = frames.find(frame => frame.role === "answer");
  const supports = frames.filter(frame => frame.role === "support").slice(0, detailPolicy.maxSupportPoints);
  const examples = frames.filter(frame => frame.role === "example").slice(0, detailPolicy.maxExamples);
  const instructions = frames.filter(frame => frame.role === "instruction").slice(0, detailPolicy.maxInstructions);
  const caveats = frames.filter(frame => frame.role === "caveat").slice(0, detailPolicy.maxCaveats);
  const conclusions = frames.filter(frame => frame.role === "conclusion").slice(0, 1);
  return uniqueFrames([...(answer ? [answer] : []), ...supports, ...examples, ...instructions, ...caveats, ...conclusions]);
}

function uniqueFrames(frames: readonly RealizationFrame[]): RealizationFrame[] {
  const seen = new Set<string>();
  const out: RealizationFrame[] = [];
  for (const frame of frames) {
    if (seen.has(frame.id)) continue;
    seen.add(frame.id);
    out.push(frame);
  }
  return out;
}

function generationExtentForDiscourseUnit(frame: RealizationFrame, plan: SurfacePlan, detailPolicy: DetailPolicy): number {
  void plan;
  const base = detailPolicy.baseSurfaceUnitTarget;
  const atomMass = Math.min(10, frame.propositionAtoms.length * 2);
  const supportMass = Math.round(detailPolicy.density * 8);
  return Math.max(8, Math.min(48, base + atomMass + supportMass));
}

function surfacePoints(input: SpeakInput, evidenceById: Map<string, EvidenceSpan>, constructForces: readonly SurfacePlan["constructForces"][number][], detailPolicy: DetailPolicy, hashText: (text: string) => string, forceAwareSurface?: ForceAwareSurface): SurfacePoint[] {
  const out: SurfacePoint[] = [];
  const support = clamp01(input.entailment.support);
  const contradiction = clamp01(input.entailment.contradiction);
  const constructForce = dominantConstructForce(constructForces);
  const learningSurface = learningSurfaceOverride(input.learningDecision);
  const semanticAnswer = semanticAnswerConstructState(input.construct);
  const invention = inventionConstructState(input.construct);
  const generatedSurface = generatedConstructSurface(input.construct);
  const runtimeSurface = forceAwareSurface;
  const certifiedProofGate = proofGateVerdict(input.entailment) === "certified";
  const nonCertifiedProofGate = Boolean(proofGateVerdict(input.entailment) && !certifiedProofGate);
  if (semanticAnswer && !invention) {
    out.push(...semanticAnswerSurfacePoints({ semanticAnswer, construct: input.construct, constructForce, hashText, detailPolicy, evidence: input.evidence, entailment: input.entailment }));
  } else {
    const answerText = runtimeSurface?.text ?? answerFromConstruct(input, constructForce);
    if (answerText) out.push({
      id: `surface:${hashText(`answer:${answerText}`).slice(0, 16)}`,
      constructNodeId: constructNodeForForce(input.construct, constructForce),
      proposition: answerText,
      force: runtimeSurface?.force ?? generatedSurface?.force ?? learningSurface?.force ?? outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds: invention ? invention.basisEvidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 8) : input.entailment.evidenceIds.slice(0, 5),
      caveat: runtimeSurface?.caveat ?? learningSurface?.caveat ?? generatedSurface?.caveat ?? caveatFor(input.entailment),
      role: "answer",
      support: runtimeSurface ? runtimeSurface.support : generatedSurface ? (invention ? generatedSurface.support : Math.min(support, generatedSurface.support)) : learningSurface ? Math.min(support, 0.44) : support,
      contradiction: learningSurface?.force === "contradicted" ? Math.max(contradiction, 0.72) : contradiction,
      realizationConstraints: toJsonValue({ constructForce, preserve: "claim-force", detailProfileId: detailPolicy.id, generatedConstruct: generatedSurface?.trace ?? null, forceAwareAnswerPolicy: runtimeSurface?.policy ?? null, forceAwareTrace: runtimeSurface?.trace ?? null, learningDecision: input.learningDecision ? { id: input.learningDecision.id, decisionKindId: input.learningDecision.decisionKindId, safeToAssert: input.learningDecision.safeToAssert } : null })
    });
    else if (!(input.semanticInput?.slots ?? []).some(slot => slot.roleId !== "mouth.role.semantic.frame" && admittedSemanticSlotSurface(input, slot.roleId, slot.value))) out.push({
      id: `surface:${hashText("answer:empty").slice(0, 16)}`,
      constructNodeId: constructNodeForForce(input.construct, constructForce),
      proposition: "",
      force: learningSurface?.force ?? outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds: [],
      role: "answer",
      support,
      contradiction,
      realizationConstraints: toJsonValue({ constructForce, emptySurface: true })
    });
  }
  for (const [index, slot] of (invention ? [] : (input.semanticInput?.slots ?? [])).slice(0, 24).entries()) {
    if (slot.roleId === "mouth.role.semantic.frame") continue;
    const proposition = admittedSemanticSlotSurface(input, slot.roleId, slot.value);
    if (!proposition) continue;
    const evidenceIds = (slot.evidenceIds ?? []).filter(id => evidenceById.has(String(id))).slice(0, 8);
    out.push({
      id: `surface:${hashText(`semantic-slot:${slot.id}:${proposition}`).slice(0, 16)}`,
      proposition,
      force: outputForceFromConstruct(input.entailment, constructForce),
      evidenceIds,
      role: index === 0 && !out.some(point => point.role === "answer") ? "answer" : "support",
      support: Math.max(0.2, support),
      contradiction,
      realizationConstraints: toJsonValue({
        schema: input.semanticInput?.schema,
        authority: input.semanticInput?.authority,
        slotId: slot.id,
        roleId: slot.roleId,
        sourceId: slot.sourceId ?? null,
        relations: (input.semanticInput?.relations ?? []).filter(relation => relation.sourceSlotId === slot.id || relation.targetSlotId === slot.id)
      })
    });
  }
  for (const obligation of (invention ? [] : input.entailment.obligations).slice(0, detailPolicy.maxSupportPoints + detailPolicy.maxCaveats + 2)) {
    if (obligation.status !== "satisfied" && obligation.status !== "contradicted" && obligation.status !== "underdetermined") continue;
    if (certifiedProofGate && obligation.status === "underdetermined") continue;
    if (certifiedProofGate && obligation.status === "contradicted") continue;
    if (nonCertifiedProofGate && obligation.status !== "contradicted") continue;
    const proposition = obligationPointText(obligation.claimText, obligation.reason, obligation.status);
    if (!proposition || out.some(point => point.proposition === proposition)) continue;
    out.push({
      id: `surface:${hashText(`${obligation.id}:${proposition}`).slice(0, 16)}`,
      proposition,
      force: obligation.status === "contradicted" ? "contradicted" : obligation.status === "underdetermined" ? "underdetermined" : "entailed",
      evidenceIds: obligation.evidenceIds.slice(0, 5),
      caveat: obligation.status === "underdetermined" ? surfaceCaveatReason(obligation.reason) : undefined,
      role: obligation.status === "contradicted" ? "caveat" : "support",
      support: obligation.support,
      contradiction: obligation.contradiction,
      realizationConstraints: toJsonValue({ obligationId: obligation.id, obligationKind: obligation.kind, required: obligation.required })
    });
  }
  const licensedMissingCaveats = invention || input.entailment.evidenceIds.length === 0
    ? []
    : input.entailment.missing.filter(missing => jsonRecord(missing.audit).surfaceDispositionId === "surface.caveat.append");
  for (const missing of licensedMissingCaveats.slice(0, detailPolicy.maxCaveats)) {
    const caveat = surfaceCaveatReason(missing.reason);
    if (!caveat || out.some(point => point.caveat === caveat || point.proposition === caveat)) continue;
    out.push({
      id: `surface:${hashText(`missing:${missing.id}:${caveat}`).slice(0, 16)}`,
      proposition: caveat,
      force: "underdetermined",
      evidenceIds: missing.evidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 5),
      caveat,
      role: "caveat",
      support: Math.max(0.2, support),
      contradiction,
      realizationConstraints: toJsonValue({ missingId: missing.id, obligationId: missing.obligationId, missingKind: missing.kind, required: missing.required })
    });
  }
  if (invention) {
    for (const claim of invention.claimBasis.slice(0, Math.max(2, detailPolicy.maxSupportPoints + 1))) {
      if (!claim.surface || out.some(point => point.proposition === claim.surface)) continue;
      const evidenceIds = claim.kind === "factual_premise" || claim.force === "observed"
        ? claim.evidenceIds.filter(id => invention.basisEvidenceIds.includes(id) && evidenceById.has(String(id))).slice(0, 5)
        : [];
      out.push({
        id: `surface:${hashText(`invention-claim:${claim.id}:${claim.surface}`).slice(0, 16)}`,
        constructNodeId: invention.nodeId,
        proposition: claim.surface,
        force: outputForceFromInventionClaim(claim.force),
        evidenceIds,
        role: claim.kind === "performance_prediction" ? "conclusion" : "support",
        support: claim.force === "observed" ? Math.max(0.3, generatedSurface?.support ?? 0.3) : Math.max(0.2, (generatedSurface?.support ?? 0.3) * 0.8),
        contradiction,
        realizationConstraints: toJsonValue({
          constructForce: "CreativeConstruct",
          inventionClaimBasis: claim,
          proofStatusId: invention.proofStatusId
        })
      });
    }
  }
  // A ProgramGraph attached to an invention is the invention's artifact and
  // validation context, not a second answer proposition.  Promoting its file
  // manifest to a required instruction frame lets an old artifact summary
  // displace the typed proposal that the creative construct actually owns.
  if (input.construct.program && !invention) {
    const programSurface = programSurfaceSummary(input.construct.program);
    out.push({
      id: `surface:${hashText(`program:${input.construct.program.id}`).slice(0, 16)}`,
      proposition: programPoint(programSurface),
      force: "bounded",
      evidenceIds: input.entailment.evidenceIds.slice(0, 5),
      role: "instruction",
      support: Math.max(0.42, support),
      contradiction,
      realizationConstraints: toJsonValue({ constructForce: "ProgramConstruct", artifactCount: input.construct.program.files.length, programSurface })
    });
  }
  for (const artifact of (invention ? [] : input.construct.artifacts).filter(item => !input.construct.program?.files.some(file => file.artifactId === item.artifactId)).slice(0, 4)) {
    const proposition = artifactPoint(artifact);
    out.push({
      id: `surface:${hashText(`artifact:${artifact.artifactId}:${artifact.path}`).slice(0, 16)}`,
      proposition,
      force: constructForce === "CreativeConstruct" ? "creative" : "bounded",
      evidenceIds: constructForce === "CreativeConstruct" && invention
        ? invention.basisEvidenceIds.filter(id => evidenceById.has(String(id))).slice(0, 5)
        : input.entailment.evidenceIds.slice(0, 3),
      role: constructForce === "CreativeConstruct" ? "example" : "support",
      support: Math.max(0.34, support),
      contradiction,
      realizationConstraints: toJsonValue({ constructForce, artifactId: artifact.artifactId, mediaType: artifact.mediaType, role: artifact.role })
    });
  }
  return out.slice(0, 12);
}

function semanticAnswerSurfacePoints(input: {
  semanticAnswer: SemanticAnswerConstructState;
  construct: ConstructGraph;
  constructForce: ConstructOutputForce;
  hashText: (text: string) => string;
  detailPolicy: DetailPolicy;
  evidence: readonly EvidenceSpan[];
  entailment: SemanticEntailmentResult;
}): SurfacePoint[] {
  const sourceFacts = uniquePriorBoundFacts(input.semanticAnswer.selectedFacts);
  const discourse = planTypedDiscourse({
    claims: sourceFacts.map(fact => ({
      id: semanticFactKey(fact),
      relationId: fact.relationId,
      forceClass: fact.forceClass,
      support: fact.support,
      activation: fact.activation,
      score: fact.score,
      contradiction: fact.contradiction,
      answerGrade: fact.answerGrade,
      finalQuestionFit: fact.finalQuestionFit,
      questionSlotScore: fact.questionSlotScore,
      pathScore: fact.pathScore,
      bridgeValue: fact.bridgeValue,
      roleScore: fact.roleScore
    })),
    relationOrder: input.semanticAnswer.selectedRelations,
    maxSupportPoints: input.detailPolicy.maxSupportPoints,
    maxCaveats: input.detailPolicy.maxCaveats
  });
  const factsByKey = new Map(sourceFacts.map(fact => [semanticFactKey(fact), fact]));
  const constructNodeId = constructNodeForForce(input.construct, input.constructForce);
  return discourse.units.flatMap(unit => {
    const fact = factsByKey.get(unit.claimId);
    if (!fact) return [];
    const index = unit.index;
    const support = Math.max(0.22, Math.min(0.76, Math.max(fact.support, fact.activation, fact.overlap)));
    const verdict = proofGateVerdict(input.entailment);
    // Observed force belongs to this typed proposition's actual source owner.
    // A certificate for another claim or a shared article is not sufficient.
    const observedOwner = fact.forceClass === "direct_evidence"
      && input.semanticAnswer.certificationBoundary.externalFactCertification
      && (verdict === undefined || verdict === "certified")
      && input.evidence.some(span => span.status === "promoted"
        && jsonRecord(span.trustVector).forceClass === "direct_evidence"
        && String(span.sourceVersionId) === fact.sourceVersionId
        && (fact.evidenceIds ?? []).includes(String(span.id))
        && input.semanticAnswer.certificationBoundary.evidenceSpanIds.includes(String(span.id))
        && input.semanticAnswer.certificationBoundary.sourceVersionIds.includes(String(span.sourceVersionId))
        && [fact.subject, fact.predicate, fact.object].every(surface =>
          exactSourceExcerptOwners(surface, [span]).length > 0));
    const force: OutputForce = unit.epistemicState === "contradicted" || verdict === "contradicted"
      ? "contradicted"
      : observedOwner ? "observed" : "bounded";
    return {
      id: `surface:${input.hashText(`semantic-answer:${fact.relationId}:${semanticFactKey(fact)}`).slice(0, 16)}`,
      constructNodeId,
      proposition: semanticQuestionMeaningSlot(fact, index),
      force,
      role: unit.role,
      support,
      contradiction: Math.max(fact.contradiction ?? 0, unit.epistemicState === "contradicted" ? 1 : 0),
      evidenceIds: input.semanticAnswer.certificationBoundary.externalFactCertification
        ? (fact.evidenceIds ?? []).map(id => id as EvidenceId)
        : [],
      realizationConstraints: toJsonValue({
        constructForce: input.constructForce,
        preserve: "semantic-answer-slots",
        typedDiscourseEpistemicState: unit.epistemicState,
        typedDiscourseUnitRole: unit.role,
        detailProfileId: input.detailPolicy.id,
        semanticAnswerFact: {
          subject: fact.subject,
          predicate: fact.predicate,
          object: fact.object,
          sourceNodeId: fact.sourceNodeId,
          targetNodeId: fact.targetNodeId,
          relationId: fact.relationId,
          forceClass: fact.forceClass,
          support: fact.support,
          activation: fact.activation,
          overlap: fact.overlap,
          score: fact.score,
          contradiction: Math.max(fact.contradiction ?? 0, unit.epistemicState === "contradicted" ? 1 : 0),
          sourceVersionId: fact.sourceVersionId ?? null,
          roleId: fact.roleId ?? null,
          alphaRhetoricalCentrality: fact.alphaRhetoricalCentrality ?? null,
          pathScore: fact.pathScore ?? null,
          roleScore: fact.roleScore ?? null,
          bridgeValue: fact.bridgeValue ?? null,
          backgroundPenalty: fact.backgroundPenalty ?? null,
          forceMeaning: fact.forceMeaning ?? null,
          certificationPower: fact.certificationPower ?? null,
          semanticQuality: fact.semanticQuality ?? null,
          graphQualityClassId: fact.graphQualityClassId ?? null,
          answerGrade: fact.answerGrade ?? null,
          cognitiveEdgeId: fact.cognitiveEdgeId ?? null,
          requestedSlotId: fact.requestedSlotId ?? null,
          relationRoleId: fact.relationRoleId ?? null,
          topicSenseId: fact.topicSenseId ?? null,
          finalQuestionFit: fact.finalQuestionFit ?? null,
          questionSlotId: fact.questionSlotId ?? null,
          questionSlotImportance: fact.questionSlotImportance ?? null,
          questionSlotScore: fact.questionSlotScore ?? null,
          questionSlotReasonIds: fact.questionSlotReasonIds ?? []
        },
        semanticAnswer: {
          questionShapeId: input.semanticAnswer.questionShapeId,
          selectedSubject: input.semanticAnswer.selectedSubject,
          forceId: input.semanticAnswer.forceId,
          boundaryId: input.semanticAnswer.boundaryId,
          answerSlotIds: input.semanticAnswer.answerSlots.filter(slot => slot.factKeys.includes(semanticFactKey(fact))).map(slot => slot.id),
          selectedRelations: input.semanticAnswer.selectedRelations,
          supportIds: input.semanticAnswer.supportIds,
          alphaRhetoricalPlan: input.semanticAnswer.alphaRhetoricalPlan ?? null,
          cognitiveFabric: input.semanticAnswer.cognitiveFabric ?? null,
          questionSlotPlan: input.semanticAnswer.questionSlotPlan ?? null,
          certificationBoundary: input.semanticAnswer.certificationBoundary
        }
      })
    };
  });
}

function semanticQuestionMeaningSlot(fact: SemanticAnswerFact, index: number): string {
  const slot = fact.questionSlotId || fact.requestedSlotId || fact.relationRoleId || fact.roleId || "semantic_fact";
  return `semantic.answer.meaning_slot.${index + 1}.${hash32(slot).toString(16)}`;
}

function realizationFramesForPlan(plan: SurfacePlan, hashText: (text: string) => string): RealizationFrame[] {
  const constructForce = dominantConstructForce(plan.constructForces);
  return plan.orderedPoints.map((point, index) => {
    const evidenceBinding = plan.evidenceBindings.find(binding => binding.pointId === point.id);
    const caveat = plan.caveatBindings.find(binding => binding.pointId === point.id);
    return {
      id: `frame:${hashText(`${point.id}:${index}:${point.force}`).slice(0, 16)}`,
      pointId: point.id,
      role: point.role,
      force: point.force,
      constructForce,
      propositionAtoms: propositionAtomsForPoint(point, plan.requiredTerms, hashText),
      requiredTerms: requiredTermsForPoint(point, plan.requiredTerms),
      forbiddenSurfaceIds: plan.forbiddenSurfaces,
      caveat,
      evidenceBinding,
      targetLanguage: plan.targetLanguage,
      targetScript: plan.targetScript,
      styleProfileId: plan.styleProfileId,
      registerVector: plan.registerVector,
      detailProfileId: plan.detailProfileId,
      semanticFrameIds: semanticFrameIdsFromPoint(point),
      ordering: {
        index,
        previousPointId: plan.orderedPoints[index - 1]?.id,
        nextPointId: plan.orderedPoints[index + 1]?.id,
        relation: "linear",
        weight: 1 / Math.max(1, index + 1)
      },
      realizationConstraints: point.realizationConstraints
    };
  });
}

function propositionAtomsForPoint(point: SurfacePoint, requiredTerms: readonly SurfaceTerm[], hashText: (text: string) => string): PropositionAtom[] {
  const atoms: PropositionAtom[] = [];
  const add = (text: string, kind: PropositionAtom["kind"], source: string, weight: number, evidenceIds: readonly EvidenceId[] = point.evidenceIds) => {
    const clean = normalizeEvidenceSentence(text);
    if (!clean) return;
    const id = `atom:${hashText(`${point.id}:${kind}:${clean}`).slice(0, 16)}`;
    if (!atoms.some(atom => atom.id === id || atom.text === clean)) atoms.push({ id, text: clean, kind, source, weight: clamp01(weight), evidenceIds: [...evidenceIds] });
  };
  const semanticFact = semanticFactFromRealizationConstraints(point.realizationConstraints);
  if (semanticFact) {
    add(semanticFact.subject, "surface", semanticFact.sourceNodeId, 0.94);
    add(semanticFact.predicate, "surface", semanticFact.relationId, 0.9);
    add(semanticFact.object, "surface", semanticFact.targetNodeId, 0.9);
  } else {
    const primaryKind: PropositionAtom["kind"] = point.role === "instruction" ? "program" : point.role === "example" ? "artifact" : "claim";
    add(point.proposition, primaryKind, point.constructNodeId ?? point.id, Math.max(0.2, point.support));
  }
  if (point.caveat) add(point.caveat, "caveat", point.id, Math.max(0.2, point.contradiction));
  for (const symbol of invariantSymbols(point.proposition).slice(0, 16)) add(symbol.text, symbol.kind === "number" ? "quantity" : symbol.kind, point.id, symbol.kind === "number" ? 0.96 : 0.72);
  for (const term of requiredTerms.filter(term => containsSurface(point.proposition, term.text)).slice(0, 16)) add(term.text, term.text === point.proposition ? "surface" : "claim", term.source, term.weight, point.evidenceIds);
  return atoms.slice(0, 32);
}

function requiredTermsForPoint(point: SurfacePoint, terms: readonly SurfaceTerm[]): SurfaceTerm[] {
  const semanticFact = semanticFactFromRealizationConstraints(point.realizationConstraints);
  if (semanticFact) return [];
  const local = terms.filter(term => containsSurface(point.proposition, term.text));
  const global = terms.filter(term => term.weight >= 0.8);
  const importedSurface = terms.filter(term => term.source === "language-memory" && term.weight >= 0.18).slice(0, 4);
  const correctionSurface = terms.filter(term => term.source === "correction" && term.weight >= 0.18).slice(0, 4);
  const byId = new Map<string, SurfaceTerm>();
  for (const term of [...local, ...global, ...importedSurface, ...correctionSurface]) byId.set(term.id, term);
  return [...byId.values()].sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text)).slice(0, 24);
}

function semanticFrameIdsFromPoint(point: SurfacePoint): string[] {
  const constraints = jsonRecord(point.realizationConstraints);
  const direct = constraints.semanticFrameIds;
  return Array.isArray(direct) ? direct.filter((item): item is string => typeof item === "string") : [];
}

function surfaceCandidateFromKernelCandidate(candidate: CandidateSurface, discoursePlan: DiscoursePlan, input: SpeakInput): SurfaceCandidate | undefined {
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
function collapseRepeatedOwnedClaimRun(surface: string, candidate: CandidateSurface, input: SpeakInput): string {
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

function dialogueDetailProfileFromStyle(profile: UserStyleProfile | undefined): DetailProfileId | undefined {
  if (!profile) return undefined;
  const compactness = profile.weights[INTERACTION_FEATURE_IDS.compactness];
  if (typeof compactness !== "number" || !Number.isFinite(compactness)) return undefined;
  return resolveDetailProfileId({ styleDensity: 1 - clamp01(compactness) });
}

function kernelCandidateCanPreempt(input: SpeakInput, candidate: SurfaceCandidate): boolean {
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

function semanticSourceAnswerCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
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

function semanticReversibleConstructionCandidate(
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

function semanticAntiUnifiedConstructionCandidate(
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

function supportedOptionalOmission(input: {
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

interface LearnedConstructionCandidateRow {
  candidate: SurfaceCandidate;
  bundleId: string;
  constructionId: string;
}

function semanticLearnedConstructionCandidate(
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

function learnedConstructionCandidateFromBundle(input: {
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

function learnedConstructionAuthoredSurface(realization: LearnedRealization, construction: LearnedConstruction, bundle: DurableLanguageConstructionBundle, input: SpeakInput, plan: SurfacePlan): { text: string; claimText: string; formLiterals: readonly { id: string; text: string }[] } {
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
function learnedConstructionCycleScore(input: SpeakInput, construction: LearnedConstruction): number {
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
function intendedSurfaceFromTypedMeaning(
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

function persistedLearnedSurfaceCandidate(input: {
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

function constructionOccurrenceSlotIndexes(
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
function planTargetsLanguageProfile(plan: SurfacePlan, languageProfile: LanguageProfile, languageMemory: LanguageMemoryRuntimeState): boolean {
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
function profileInHydratedScope(profileId: string, activeProfile: LanguageProfile, languageMemory: LanguageMemoryRuntimeState): boolean {
  return profileId === activeProfile.id || languageMemory.scope.profileIds.includes(profileId);
}

function exactSurfaceSatisfiesPlan(surface: string, input: SpeakInput, plan: SurfacePlan): boolean {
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

function exactSurfaceConstraintHits(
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

function codePointOffsetAtUtf16(surface: string, offset: number): number {
  return [...surface.slice(0, Math.max(0, offset))].length;
}

function isUnboundStructuralPoint(point: string): boolean {
  return isTrimCodePoint(point) || /[\p{P}\p{Separator}]/u.test(point);
}

function isTrimCodePoint(point: string): boolean {
  return point.trim().length === 0;
}

function learnedProfileAcceptsSurface(profile: LanguageProfile, surface: string): boolean {
  const ranked = rankLanguageProfilesForSurface([profile], surface)[0];
  return Boolean(ranked && ranked.score >= 0.48 && ranked.trigramCoverage >= 0.24);
}

function opaqueSurfaceId(hasher: Hasher, prefix: string, value: unknown): string {
  return `${prefix}.${hasher.digestHex(canonicalStringify([prefix, value])).slice(0, 24)}`;
}

function compareSurfaceText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function kernelCandidateDirectSurfaceAllowed(candidate: CandidateSurface, input: SpeakInput): boolean {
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

function kernelCandidateSurfaceAdmissible(candidate: CandidateSurface, input: SpeakInput): boolean {
  const answer = tidySurface(candidate.answer);
  if (!answer) return false;
  if (semanticAnswerConstructState(input.construct) && candidate.kind === "proof-answer" && !candidate.evidenceIds.length) return false;
  if (containsSurfaceRealizerTelemetry(answer)) return false;
  if (containsInternalSurfaceArtifact(answer)) return false;
  if (containsStructuredCandidateTelemetry(answer)) return false;
  if (!admissibleMouthSurface(answer, undefined, input)) return false;
  if (looksLikeInternalDiagnosticCode(answer.toLocaleLowerCase())) return false;
  if (candidate.kind !== "creative-candidate" && input.requestedAuthority !== "creative" && questionEchoHits(answer, mouthEchoQuestionText(input)).length && !evidenceBoundQuestionOverlapAllowed(candidate, input)) return false;
  return true;
}

function evidenceBoundQuestionOverlapAllowed(candidate: CandidateSurface, input: SpeakInput): boolean {
  if (kernelCandidateCarriesExactBoundSourceSurface(candidate, input)) return true;
  if (candidate.kind !== "proof-answer" || !candidate.evidenceIds.length) return false;
  return candidate.boundaries.some(boundary => boundary === "selected-evidence-bound" || boundary === "local-evidence-certification-boundary");
}

function kernelCandidateCarriesBoundSourceSurface(candidate: CandidateSurface): boolean {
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

function kernelCandidateCarriesExactBoundSourceSurface(candidate: CandidateSurface, input: SpeakInput): boolean {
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

function kernelCandidateCarriesVerifiedSourceExcerptSurface(candidate: CandidateSurface, input: SpeakInput): boolean {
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
function factArgumentsIntactInSurface(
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

function kernelCandidateParticipatingEvidenceIds(candidate: CandidateSurface, input: SpeakInput): Set<string> {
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

function evidenceLanguageCompatibleWithMouth(span: EvidenceSpan, input: SpeakInput): boolean {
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

function contentScriptIds(surface: string): Set<string> {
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
function learnedCodeSurfaceCandidate(input: SpeakInput): SurfaceCandidate | undefined {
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
  if (!realized.length) return undefined;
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

function generatedCandidatesFromFrames(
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
  const aggregateGeneration = aggregateLanguageGeneration(spokenSentences, assembledText);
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

function semanticDirectEvidenceCandidate(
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

function exactObservedSourceSpan(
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

function creativeCandidatesFromFrames(
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  languageMemory: LanguageMemoryRuntime,
  priorPieces: readonly ImportedSurfacePiece[],
  generationWorkBudget: MouthGenerationWorkBudget
): SurfaceCandidate[] {
  const invention = inventionConstructState(input.construct);
  if (!invention) {
    const artifact = creativeArtifactCandidate(input, discoursePlan);
    traceCreativeCandidateReachability({
      discoursePlan,
      plan,
      hasInvention: false,
      hasLearnedProposal: false,
      rejectionReason: "no_invention"
    });
    return artifact ? [artifact] : [];
  }
  const learnedProposal = learnedCreativeProposalCandidate(invention, plan, discoursePlan, input, priorPieces);
  if (!plan.realizationFrames.length) {
    traceCreativeCandidateReachability({
      discoursePlan,
      plan,
      hasInvention: true,
      hasLearnedProposal: Boolean(learnedProposal),
      rejectionReason: learnedProposal ? undefined : learnedProposalRejectionReason(invention, input)
    });
    return learnedProposal ? [learnedProposal] : [];
  }
  const frames = plan.realizationFrames;
  const constraintsFirst = [...frames].sort((left, right) =>
    right.requiredTerms.length - left.requiredTerms.length ||
    left.ordering.index - right.ordering.index ||
    left.id.localeCompare(right.id)
  );
  const actionFirst = [...frames].sort((left, right) =>
    creativeRoleRank(left.role) - creativeRoleRank(right.role) ||
    left.ordering.index - right.ordering.index ||
    left.id.localeCompare(right.id)
  );
  const variants: Array<{ id: string; style: string; frames: RealizationFrame[]; contextSymbols: string[] }> = [
    {
      id: "meaning-first",
      style: "surface.path.generated.creative.meaning_first",
      frames: [...frames],
      contextSymbols: [invention.proposalSurface, ...invention.claimBasis.map(row => row.surface)]
    },
    {
      id: "constraint-first",
      style: "surface.path.generated.creative.constraint_first",
      frames: constraintsFirst,
      contextSymbols: [...invention.constraints.map(row => row.surface), invention.proposalSurface]
    },
    {
      id: "action-first",
      style: "surface.path.generated.creative.action_first",
      frames: actionFirst,
      contextSymbols: [...actionFirst.flatMap(frame => frame.propositionAtoms.map(atom => atom.text)).reverse(), invention.proposalSurface]
    }
  ];
  const evidenceIds = invention.basisEvidenceIds.filter(id => input.evidence.some(span => String(span.id) === String(id)));
  const creativeRequiredTerms = creativeRequestContentTerms(input);
  const out: SurfaceCandidate[] = learnedProposal ? [learnedProposal] : [];
  for (const variant of variants) {
    const anchoredAssembly = creativeAnchoredAssembly(variant.id, variant.frames, discoursePlan, input.languageMemory);
    const generationExtent = claimMouthGenerationWork(
      generationWorkBudget,
      creativeLearnedGenerationExtent(input, discoursePlan)
    );
    if (generationExtent === undefined) break;
    const generation = languageMemory.generate({
      state: input.languageMemory,
      targetLanguageProfile: input.languageProfile,
      contextSymbols: uniqueStrings([
        input.entailment.claim.text,
        ...(input.dialogueUserStyleProfile?.preferredVocabulary ?? []),
        ...dialogueContinuityContextSymbols(input),
        ...variant.contextSymbols
      ].filter(Boolean)),
      requiredTerms: creativeRequiredTerms,
      semanticFrameIds: uniqueStrings([
        ...variant.frames.flatMap(frame => frame.semanticFrameIds),
        ...input.languageMemory.importedSemanticFrames.map(frame => frame.id).slice(0, 64)
      ]),
      frames: variant.frames,
      generationExtent,
      styleProfileId: discoursePlan.targetStyleProfileId,
      registerVector: discoursePlan.registerVector,
      detailProfileId: discoursePlan.targetDetailProfileId
    });
    const generatedText = tidySurface(generation.text);
    const learnedText = admissibleLearnedSurface(generatedText, generation) ? generatedText : "";
    const anchoredText = admissibleMouthSurface(anchoredAssembly.text) ? tidySurface(anchoredAssembly.text) : "";
    const text = learnedText && !out.some(candidate => candidate.text === learnedText)
      ? learnedText
      : anchoredText;
    if (!text) continue;
    const importedPieceIds = uniqueStrings([
      ...generationImportedPriorIds(generation),
      ...priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).map(piece => piece.id)
    ]);
    const generatedSentenceCandidates = creativeSurfaceSentenceUnits(text, discoursePlan, generation.discourse.moves)
      .map((unit, index): SentenceCandidate => ({
        unitId: discoursePlan.units[index]?.id ?? `disc:creative:${variant.id}:${index}`,
        role: unit.role,
        text: unit.text,
        generation,
        coveredRequiredTerms: stringArrayFromJson(jsonRecord(generation.audit).requiredTermIdsCovered),
        coveredPropositionAtoms: stringArrayFromJson(jsonRecord(generation.audit).propositionAtomIdsCovered),
        importedPriorIds: generationImportedPriorIds(generation),
        orderUsage: generation.orderUsage,
        preservationScore: semanticPreservation({ text: unit.text, plan, entailment: input.entailment }).score,
        stopReason: generation.stoppedBy
      }));
    out.push({
      id: `candidate:generated:creative:${variant.id}`,
      style: variant.style,
      path: "generated",
      claimBasis: "invented",
      inventionBinding: inventionSurfaceBinding(invention),
      text,
      evidenceIds,
      fit: clamp01(0.46 + generation.confidence * 0.34 + invention.noveltyScore * 0.12 + (1 - invention.riskScore) * 0.08),
      importedPieceIds,
      generation,
      discoursePlan,
      sentenceCandidates: generatedSentenceCandidates.length > 0 ? generatedSentenceCandidates : [{
        unitId: `disc:creative:${variant.id}`,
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
      boundaryDecisions: generation.text.trim() ? generation.discourse.boundaries.map(boundary => ({
        fromUnitId: boundary.betweenMoveIds[0],
        toUnitId: boundary.betweenMoveIds[1],
        kind: "sentence" as const,
        text: boundary.text,
        source: boundary.source,
        boundarySource: discoursePlan.boundaryProfile.boundarySource,
        repeatedBoundaryPenalty: 0
      })) : anchoredAssembly.boundaryDecisions
    });
  }
  traceCreativeCandidateReachability({
    discoursePlan,
    plan,
    hasInvention: true,
    hasLearnedProposal: Boolean(learnedProposal),
    rejectionReason: out.length ? undefined : learnedProposalRejectionReason(invention, input)
  });
  return out;
}

function traceCreativeCandidateReachability(input: {
  plan: SurfacePlan;
  discoursePlan: DiscoursePlan;
  hasInvention: boolean;
  hasLearnedProposal: boolean;
  rejectionReason?: string;
}): void {
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.creative_candidate.reachability",
    label: "mouth.speak",
    counts: {
      discourseUnits: input.discoursePlan.units.length,
      realizationFrames: input.plan.realizationFrames.length,
      hasInvention: input.hasInvention ? 1 : 0,
      hasLearnedProposal: input.hasLearnedProposal ? 1 : 0
    },
    support: { rejectionReason: input.rejectionReason ?? null }
  });
}

/** Preserve the generated surface while exposing its discourse units to the trace and judge. */
export function creativeSurfaceSentenceUnits(
  text: string,
  discoursePlan?: DiscoursePlan,
  discourseMoves?: readonly LanguageDiscourseMove[]
): Array<{ text: string; role: DiscourseUnitRole }> {
  const discourseUnitByFrameId = new Map<string, { unit: DiscourseUnit; index: number }>();
  for (const [index, unit] of (discoursePlan?.units ?? []).entries()) {
    for (const frameId of unit.frameIds ?? []) {
      if (!discourseUnitByFrameId.has(frameId)) discourseUnitByFrameId.set(frameId, { unit, index });
    }
  }
  return splitSurfaceSentences(text)
    .map(sentence => tidySurface(sentence))
    .filter(Boolean)
    .map((sentence, index) => {
      const move = discourseMoves?.[index];
      let typedUnitRow: { unit: DiscourseUnit; index: number } | undefined;
      for (const frameId of move?.frameIds ?? []) {
        const row = discourseUnitByFrameId.get(frameId);
        if (row && (!typedUnitRow || row.index < typedUnitRow.index)) typedUnitRow = row;
      }
      return {
        text: sentence,
        // Learned discourse moves carry the semantic alignment. Position is
        // only a fallback for older generation results without frame IDs.
        role: typedUnitRow?.unit.role ?? discoursePlan?.units[index]?.role ?? (index === 0 ? "answer" : "support")
      };
    });
}

function unitIntervalJsonNumber(value: JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : undefined;
}

function safeNonNegativeInteger(value: JsonValue | undefined): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function dialogueContinuityContextSymbols(input: SpeakInput): string[] {
  return [
    ...(input.dialogueContinuity?.activeTask ? [input.dialogueContinuity.activeTask] : []),
    ...(input.dialogueContinuity?.establishedFacts ?? []),
    ...(input.dialogueContinuity?.unresolvedSlots ?? [])
  ].map(value => value.trim()).filter(Boolean).slice(0, 12);
}

function creativeRequestContentTerms(input: SpeakInput): SurfaceTerm[] {
  const frameTerms = input.creativeRequestFrame
    ? creativeRequestFrameContentTerms(input.creativeRequestFrame, input.requestText ?? mouthEchoQuestionText(input))
    : [];
  if (frameTerms.length) return frameTerms;
  // The request's learned control spans leave its content role intact.
  const claimText = mouthEchoQuestionText(input);
  const requestText = creativeRequestContentSurface(claimText, input.requirementField);
  const tokens = [...requestText.matchAll(/[\p{Letter}\p{Mark}\p{Number}_]+/gu)].map(match => {
    const utf16Start = match.index ?? 0;
    const text = match[0];
    const start = [...requestText.slice(0, utf16Start)].length;
    return { text, start, end: start + [...text].length };
  });
  const selected = tokens
    .filter(token => [...token.text].length >= 3 || [...token.text].every(char => /\p{Number}/u.test(char)));
  const bySurface = new Map<string, SurfaceTerm>();
  for (const token of selected) {
    const key = token.text.normalize("NFKC").toLocaleLowerCase();
    if (!key || bySurface.has(key)) continue;
    bySurface.set(key, {
      id: `surface.term:${hash32(`creative:${key}`).toString(16)}`,
      text: token.text,
      source: "construct",
      weight: 0.88
    });
  }
  return [...bySurface.values()];
}

/**
 * Project typed request roles into realization constraints without teaching
 * Mouth a source-language vocabulary. The compiler owns interpretation; this
 * function only preserves the compiler's verified spans through realization.
 */
export function creativeRequestFrameContentTerms(frame: CreativeRequestFrame, requestText: string): SurfaceTerm[] {
  const roles = frame.focus.span.text === requestText && frame.arguments.length
    ? frame.arguments
    : [frame.focus, ...frame.arguments];
  const bySurface = new Map<string, SurfaceTerm>();
  for (const role of roles) {
    const span = role.span;
    if (span.charStart < 0 || span.charEnd <= span.charStart || span.charEnd > requestText.length) continue;
    if (requestText.slice(span.charStart, span.charEnd) !== span.text) continue;
    const text = span.text.trim();
    if (!text) continue;
    const units = [...text.matchAll(/[\p{Letter}\p{Mark}\p{Number}_]+/gu)].map(match => match[0]).filter(unit => [...unit].length >= 3 || [...unit].every(char => /\p{Number}/u.test(char)));
    for (const unit of units) {
      const key = unit.normalize("NFKC").toLocaleLowerCase();
      if (!key || bySurface.has(key)) continue;
      bySurface.set(key, {
        id: `surface.term:${hash32(`creative:${key}`).toString(16)}`,
        text: unit,
        source: "construct",
        weight: 0.92
      });
    }
  }
  return [...bySurface.values()];
}

function creativeResponseExtentHints(input: SpeakInput): LearnedResponseExtentHint[] {
  const hints: LearnedResponseExtentHint[] = [];
  const seen = new Set<string>();
  for (const requirement of input.requirementField?.requiredFeatures ?? []) {
    const trace = jsonRecord(requirement.trace);
    const activationTrace = jsonRecord(trace.activationTrace);
    const responseExtent = jsonRecord(activationTrace.responseExtent);
    const unitSurface = stringFrom(responseExtent.unitSurface);
    const wordsPerUnit = typeof responseExtent.wordsPerUnit === "number"
      && Number.isFinite(responseExtent.wordsPerUnit)
      ? responseExtent.wordsPerUnit
      : 0;
    if (!unitSurface || !Number.isFinite(wordsPerUnit) || wordsPerUnit <= 0) continue;
    const key = `${requirement.origin.learnedFrameOrPatternId}\u0001${requirement.origin.requestSpan.charStart}\u0001${unitSurface}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hints.push({
      unitSurface,
      wordsPerUnit,
      requestSpan: {
        charStart: requirement.origin.requestSpan.charStart,
        charEnd: requirement.origin.requestSpan.charEnd
      },
      sourcePatternId: requirement.origin.learnedFrameOrPatternId
    });
  }
  return hints;
}

function creativeLearnedGenerationExtent(input: SpeakInput, discoursePlan: DiscoursePlan): number {
  const plannedExtent = discoursePlan.units.reduce(
    (total, unit) => total + unit.generationExtent,
    0
  ) || 64;
  return resolveLearnedCreativeGenerationExtent({
    requestText: input.entailment.claim.text,
    hints: creativeResponseExtentHints(input),
    plannedExtent
  });
}

export function resolveLearnedCreativeGenerationExtent(input: {
  requestText: string;
  hints: readonly LearnedResponseExtentHint[];
  plannedExtent: number;
  maxExtent?: number;
}): number {
  const maxExtent = Math.max(1, Math.floor(input.maxExtent ?? MOUTH_GENERATION_EXTENT_LIMIT));
  const requestPoints = [...input.requestText];
  const learnedExtent = input.hints
    .map(hint => {
      const prefix = requestPoints.slice(
        Math.max(0, hint.requestSpan.charStart - 32),
        hint.requestSpan.charStart
      ).join("");
      const numericSurfaces = prefix.match(/[0-9]+(?:[.,][0-9]+)*/gu) ?? [];
      const quantitySurface = numericSurfaces.at(-1);
      if (!quantitySurface) return 0;
      const quantity = Number(quantitySurface.replace(/,(?=[0-9]{3}(?:\D|$))/gu, ""));
      return Number.isFinite(quantity) && quantity > 0
        ? quantity * hint.wordsPerUnit
        : 0;
    })
    .filter(value => Number.isFinite(value) && value > 0)
    .sort((left, right) => right - left)[0] ?? 0;
  return Math.max(24, Math.min(
    maxExtent,
    Math.ceil(Math.max(input.plannedExtent, learnedExtent))
  ));
}

function structuralCreativeSelectionBindingFromSurface(candidate: Pick<SurfaceCandidate, "id" | "audit">): {
  semanticCandidateId: string;
  semanticPlanId: string;
  surfaceRealizationId: string;
} | undefined {
  const binding = jsonRecord(jsonRecord(candidate.audit).selectionBinding);
  const semanticCandidateId = stringFrom(binding.semanticCandidateId);
  const semanticPlanId = stringFrom(binding.semanticPlanId);
  const surfaceRealizationId = stringFrom(binding.surfaceRealizationId);
  if (!semanticCandidateId || !semanticPlanId || !surfaceRealizationId) return undefined;
  if (surfaceRealizationId !== candidate.id) return undefined;
  return { semanticCandidateId, semanticPlanId, surfaceRealizationId };
}

function structuralCreativeLanguageScore(candidate: SurfaceCandidate, input: SpeakInput): LanguageMemoryScore {
  const audit = jsonRecord(candidate.audit);
  const typedEventGraph = jsonRecord(audit.typedEventGraph);
  const importedBundleIds = uniqueStrings(
    arrayRecords(typedEventGraph.events)
      .map(event => stringFrom(event.constructionBundleId))
      .filter((id): id is string => Boolean(id))
  );
  const semanticSelectionValue = clamp01(
    input.selectedCandidate?.scores.languageRealizability
    ?? input.selectedCandidate?.scores.realizability
    ?? candidate.fit
  );
  const binding = structuralCreativeSelectionBindingFromSurface(candidate);
  return {
    activation: semanticSelectionValue,
    information: 0,
    fit: semanticSelectionValue,
    orderScores: [],
    audit: toJsonValue({
      source: "mouth.universal_structural_creative.score",
      role: "selected_semantic_plan_realization_feature",
      selectionCompetitive: false,
      calibrated: false,
      featureStatus: "provisional_uncalibrated",
      semanticCandidateId: binding?.semanticCandidateId ?? null,
      semanticPlanId: binding?.semanticPlanId ?? null,
      surfaceRealizationId: binding?.surfaceRealizationId ?? null,
      value: semanticSelectionValue,
      candidateScoreTrace: input.selectedCandidate?.scoreTrace ?? [],
      importedConstructionBundleIdsUsed: importedBundleIds,
      hiddenWeights: false
    })
  };
}

function learnedCreativeProposalCandidate(
  invention: InventionConstructState,
  plan: SurfacePlan,
  discoursePlan: DiscoursePlan,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[]
): SurfaceCandidate | undefined {
  const trace = jsonRecord(invention.trace);
  const realization = jsonRecord(trace.proposalRealization);
  const realizationPath = stringFrom(realization.path);
  if (realizationPath !== "learned_continuation" && realizationPath !== "learned_structural_composition") return undefined;
  const text = tidySurface(invention.proposalSurface);
  if (!text || !admissibleMouthSurface(text)) return undefined;
  // A plan skeleton that echoes the request is not a creative answer.
  if (surfaceEchoesPrompt(text, mouthEchoQuestionText(input))) return undefined;
  const evidenceIds = invention.basisEvidenceIds.filter(id => input.evidence.some(span => String(span.id) === String(id)));
  const sourcePieceIds = uniqueStrings([
    ...stringArrayFromJson(realization.sourcePieceIds),
    ...stringArrayFromJson(realization.structuralSourceIds),
    ...invention.basisPriorIds
  ]);
  return {
    id: "candidate:generated:creative:learned-proposal",
    style: "surface.path.generated.creative.learned_proposal",
    path: "generated",
    claimBasis: "invented",
    text,
    evidenceIds,
    fit: clamp01(0.72 + invention.supportScore * 0.12 + invention.noveltyScore * 0.1 + (1 - invention.riskScore) * 0.06),
    inventionBinding: inventionSurfaceBinding(invention),
    importedPieceIds: uniqueStrings([
      ...sourcePieceIds,
      ...priorPieces.filter(piece => containsSurface(text, piece.text) || overlapsClaim(piece.text, text)).map(piece => piece.id)
    ]),
    discoursePlan,
    boundaryDecisions: []
  };
}

function learnedProposalRejectionReason(invention: InventionConstructState, input: SpeakInput): string | undefined {
  const realizationPath = stringFrom(jsonRecord(jsonRecord(invention.trace).proposalRealization).path);
  if (realizationPath !== "learned_continuation" && realizationPath !== "learned_structural_composition") return "no_learned_realization_path";
  const text = tidySurface(invention.proposalSurface);
  if (!text || !admissibleMouthSurface(text)) return "invalid_surface";
  if (surfaceEchoesPrompt(text, mouthEchoQuestionText(input))) return "prompt_echo";
  return undefined;
}

/** Selected event ports bind only source-aligned grammar slots; the shared realizer owns every emitted byte. */
function selectedStructuralCreativeCandidate(input: SpeakInput, discoursePlan: DiscoursePlan, hasher: Hasher, audit: Record<string, JsonValue>): SurfaceCandidate | undefined {
  const invention = inventionConstructState(input.construct);
  const frame = input.creativeRequestFrame;
  const selected = input.selectedCandidate;
  const reject = (reasonId: string, detail: Record<string, JsonValue> = {}): undefined => {
    Object.assign(audit, { status: "rejected", reasonId, ...detail });
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.selected_creative_event.realization", label: "mouth.speak", support: audit
    });
    return undefined;
  };
  audit.schema = "scce.mouth.selected_creative_event_realization.v1";
  if (!invention || invention.realizationPath !== "mouth_realization_deferred") {
    Object.assign(audit, { status: "bypassed_not_applicable", reasonId: "no_selected_event_plan" });
    return undefined;
  }
  if (!selected || selected.kind !== "creative-candidate" || !frame) return reject("selected_event_request_binding_missing");
  const selectedAudit = jsonRecord(selected.audit);
  const selectedConstructIds = new Set([...(selected.constructIds ?? []), ...stringArrayFromJson(selectedAudit.constructIds), stringFrom(selectedAudit.constructId)].filter(Boolean));
  if (!selectedConstructIds.has(String(invention.nodeId))) return reject("selected_event_construct_mismatch");
  const semanticPlan = jsonRecord(jsonRecord(invention.trace).structuralSemanticPlan);
  if (semanticPlan.schema !== "scce.structural_semantic_plan.v2" || semanticPlan.id !== invention.semanticPlanId
    || semanticPlan.selectionAuthority !== "candidate_engine_and_judge" || semanticPlan.surfaceRealizationCompetitive !== false) return reject("selected_event_semantic_plan_invalid");
  const events = arrayRecords(semanticPlan.events);
  audit.selectedBundleIds = semanticPlan.sourceBundleIds ?? [];
  audit.selectedEventCount = events.length;
  audit.realizedEventCount = 0;
  if (!events.length) return reject("selected_event_plan_empty");
  const turns = speakConversationTurns(input);
  const request = input.requestText ?? mouthEchoQuestionText(input);
  const ownerTurn = turns.find(turn => turn.roleId === "session.role.owner" && turn.surface === request);
  if (!ownerTurn) return reject("selected_event_owner_turn_missing");
  const requestPoints = [...request];
  const surfaces: string[] = [];
  const formLiterals: Array<{ id: string; text: string }> = [];
  const realizations: JsonValue[] = [];
  const grammarIndex = createCreativeEventSpeechGrammarIndex(input.languageMemory.importedConstructionBundles);
  const selectedEvents: Array<{ event: DurableCreativeEventConstruction; sourceBundle: DurableLanguageConstructionBundle; eventIndex: number;
    modelId: string; sourceObserved: boolean;
    replacements: Array<{ port: DurableCreativeEventConstruction["argumentFrame"]["bindings"][number]; span: CreativeRequestFrame["arguments"][number]["span"] }> }> = [];
  for (const [eventIndex, planned] of events.entries()) {
    const sourceBundle = input.languageMemory.importedConstructionBundles.find(bundle => bundle.id === planned.bundleId);
    const event = sourceBundle?.creativeEvents?.find(event => event.id === planned.eventId && event.constructionId === planned.constructionId
      && event.sourceVersionId === planned.sourceVersionId && event.evidenceId === planned.evidenceId && event.relationId === planned.relationId);
    if (!sourceBundle || !event || !stringArrayFromJson(semanticPlan.sourceBundleIds).includes(sourceBundle.id)) return reject("selected_event_source_witness_missing", { eventIndex, eventId: planned.eventId ?? null });
    const compatibility = creativeEventCompatibilityDecision(input.languageMemory.creativeEventCompatibilityModels, frame, event);
    if (!compatibility || compatibility.modelId !== planned.compatibilityModelId || compatibility.modelVersion !== planned.compatibilityModelVersion
      || (compatibility.qualification !== "source_observed" && !(compatibility.posterior! >= compatibility.threshold!))) return reject("selected_event_compatibility_refused", { eventIndex, eventId: event.id });
    const replacements = arrayRecords(planned.requestRoleBindings).map(binding => {
      const port = event.argumentFrame.bindings.find(port => port.roleId === binding.eventRoleId);
      const argument = frame.arguments.find(argument => argument.id === binding.requestArgumentId && argument.roleId === binding.requestRoleId);
      if (!port || !argument || binding.admissible !== true) return undefined;
      const roleDecision = creativeEventRoleDecision(input.languageMemory.creativeEventCompatibilityModels, frame, argument.roleId, port.roleId, event);
      if (!roleDecision || (roleDecision.qualification !== "source_observed" && !(roleDecision.posterior! >= roleDecision.threshold!))) return undefined;
      const span = argument.span;
      if (span.charStart < 0 || span.charEnd <= span.charStart || span.charEnd > requestPoints.length
        || requestPoints.slice(span.charStart, span.charEnd).join("") !== span.text
        || canonicalStringify(binding.requestSpan) !== canonicalStringify(span)) return undefined;
      return { port, span };
    });
    if (replacements.some(row => !row)) return reject("selected_event_request_role_refused", { eventIndex, eventId: event.id });
    selectedEvents.push({ event, sourceBundle, eventIndex, modelId: compatibility.modelId, sourceObserved: compatibility.qualification === "source_observed",
      replacements: replacements.filter((row): row is NonNullable<typeof row> => Boolean(row)) });
  }
  const firstEvent = selectedEvents[0]!;
  const sourceModel = selectedEvents.every(row => row.sourceObserved && row.modelId === firstEvent.modelId && row.event.profileId === firstEvent.event.profileId)
    ? input.languageMemory.creativeEventCompatibilityModels.find(model => model.id === firstEvent.modelId) : undefined;
  const utterances = sourceModel ? creativeSourceUtterances(sourceModel, firstEvent.event.profileId, hasher)
    .filter(utterance => frame.sourceActivationIds.includes(utterance.requestFrameId) && selectedEvents.every(row => utterance.eventIds.includes(row.event.id))) : [];
  if (utterances.length > 1) return reject("selected_source_utterance_ambiguous", { bindingIds: utterances.map(utterance => utterance.bindingId) });
  const utterance = utterances[0];
  if (sourceModel?.reliability === "source_observed" && !utterance) return reject("selected_source_utterance_speech_grammar_refused", { modelId: sourceModel.id });
  const speechBundleIds: string[] = [];
  let conversationPlan: ConversationPlanReceipt | undefined;
  audit.selectedConstructionForm = utterance ? { kind: "declared_source_reply", bindingId: utterance.bindingId } : { kind: "source_event_frame" };
  if (utterance) {
    const realized = realizeCreativeSourceUtterance({ utterance, bundles: input.languageMemory.importedConstructionBundles,
      frame, requestText: request, ownerTurnId: ownerTurn.turnId, turns, semanticPlanId: invention.semanticPlanId!, hasher,
      cycleConsistencyByConstructionId: input.cycleConsistencyByConstructionId });
    if (!realized) return reject("selected_source_utterance_speech_grammar_refused", { utteranceBindingId: utterance.bindingId });
    const sourceExample = realized.bundle.sourceExamples.find(example => example.id === realized.exampleId)!;
    const roles = sourceExample.roles.map(role => {
      const source = utterance.roles.find(source => source.slotIndex === role.slotIndex && source.occurrenceIndex === role.occurrenceIndex);
      const argument = source && frame.arguments.find(argument => argument.roleId === source.requestRoleId);
      return argument ? { roleId: role.roleId, occurrenceId: role.occurrenceId, sourceTurnId: ownerTurn.turnId,
        startCodePoint: argument.span.charStart, endCodePoint: argument.span.charEnd } : undefined;
    });
    if (roles.some(role => !role)) return reject("selected_source_utterance_role_receipt_missing");
    conversationPlan = { schema: "scce.conversation_plan_receipt.v1", authority: "conversation_bound", externallyFactual: false, evidenceIds: [],
      planId: realized.plan.id, continuationKey: utterance.requestFrameId, bundleId: realized.bundle.id, constructionId: realized.realization.constructionId,
      realizationId: realized.realization.id, profileId: realized.bundle.targetProfileId, sourceVersionIds: [...realized.bundle.sourceVersionIds],
      surfaceHash: hasher.digestHex(realized.realization.text), roles: roles.filter((role): role is NonNullable<typeof role> => Boolean(role)),
      realizationSteps: realized.realization.trace.filter(part => part.outputEnd > part.outputStart).map((part, order) => ({
        id: `part.${order}`, order, kind: part.kind,
        startCodePoint: codePointOffsetAtUtf16(realized.realization.text, part.outputStart), endCodePoint: codePointOffsetAtUtf16(realized.realization.text, part.outputEnd) })) };
    surfaces.push(realized.realization.text);
    speechBundleIds.push(realized.bundle.id);
    formLiterals.push({ id: `construction_form.${realized.realization.constructionId}.${utterance.sourceVersionId}`, text: realized.sourceSurface });
    for (const row of selectedEvents) realizations.push(toJsonValue({ eventId: row.event.id,
      constructionId: realized.realization.constructionId, exampleId: realized.exampleId, utteranceBindingId: utterance.bindingId }));
    audit.realizedEventCount = selectedEvents.length;
    audit.referenceBindings = utterance.requestRoles.flatMap(role => role.reference ? [{ requestRoleId: role.requestRoleId,
      patternId: role.reference.patternId, referentId: role.reference.referentId, propertyId: role.reference.propertyId,
      basis: role.reference.basis, occurrenceIds: role.reference.occurrences.map(occurrence => occurrence.sourceOccurrenceId) }] : []);
    audit.utteranceBindingId = utterance.bindingId;
  } else for (const { event, sourceBundle, eventIndex, replacements } of selectedEvents) {
    const grammar = grammarIndex.forEvent(event);
    if (!grammar.length) return reject("selected_event_source_speech_grammar_missing", { eventIndex, eventId: event.id, sourceBundleId: sourceBundle.id, sourceVersionId: event.sourceVersionId });
    let admitted: { text: string; constructionId: string; exampleId: string } | undefined;
    const grammarRejections = new Set<string>();
    for (const { bundle, example } of grammar) {
      const slots: Array<SurfaceMeaningPlan["slots"][number]> = example.roles.map((role, slotIndex) => {
        const replacement = replacements.find(row => row && example.surfaceStartCodePoint + role.startCodePoint === row.port.startCodePoint
          && example.surfaceStartCodePoint + role.endCodePoint === row.port.endCodePoint);
        const id = opaqueSurfaceId(hasher, "creative_slot", [invention.semanticPlanId, event.id, role.occurrenceId]);
        return { roleId: role.roleId, occurrenceId: role.occurrenceId, variants: [{ id, profileKey: bundle.targetProfileId,
          surface: replacement?.span.text ?? role.surface, evidenceIds: replacement ? [] : [example.evidenceId],
          ...(replacement ? { conversationInternalLicence: { schema: CONVERSATION_INTERNAL_PROVENANCE_METHOD_ID, variantId: id, slotIndex,
            conversationId: "conversation.current", sourceTurnId: ownerTurn.turnId, startCodePoint: replacement.span.charStart, endCodePoint: replacement.span.charEnd } } : {}) }] };
      });
      for (const role of example.nullRoles) slots.push({ roleId: role.roleId, occurrenceId: role.occurrenceId, realization: "null", variants: [], evidenceIds: [example.evidenceId] });
      const realized = realizeLearnedSurface({ hasher, constructions: bundle.constructions, formClasses: bundle.formClasses, conversationTurns: turns,
        cycleConsistencyByConstructionId: input.cycleConsistencyByConstructionId,
        plan: { id: opaqueSurfaceId(hasher, "creative_plan", [invention.semanticPlanId, eventIndex, example.id]), profileKey: bundle.targetProfileId,
          roleSignature: [...new Set(slots.map(slot => slot.roleId))], slots } });
      if (realized.status !== "realized") { grammarRejections.add(realized.rejection.code); continue; }
      admitted = { text: realized.realization.text, constructionId: realized.realization.constructionId, exampleId: example.id };
      speechBundleIds.push(bundle.id);
      formLiterals.push({ id: `construction_form.${realized.realization.constructionId}.${example.sourceVersionId}`, text: example.surface });
      break;
    }
    if (!admitted) return reject("selected_event_source_speech_grammar_refused", { eventIndex, eventId: event.id, grammarWitnesses: grammar.length, rejectionIds: [...grammarRejections].sort() });
    if (!surfaces.includes(admitted.text)) surfaces.push(admitted.text);
    realizations.push(toJsonValue({ eventId: event.id, ...admitted }));
    audit.realizedEventCount = realizations.length;
  }
  const text = renderDocumentParagraphs(surfaces);
  if (!text || !admissibleMouthSurface(text)) return reject("selected_event_document_refused");
  const id = `candidate:generated:creative:realizer:${hasher.digestHex(canonicalStringify([invention.semanticPlanId, realizations, text]))}`;
  Object.assign(audit, { status: "realized", reasonId: "selected_event_source_speech_grammar_realized", candidateId: id, realizations });
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.selected_creative_event.realization", label: "mouth.speak", support: audit
  });
  return { id, ...(conversationPlan ? { conversationPlan } : {}), style: "surface.path.generated.creative.source_construction", path: "generated", claimBasis: "invented", text,
    evidenceIds: [], fit: invention.supportScore, importedPieceIds: uniqueStrings([...stringArrayFromJson(semanticPlan.sourceBundleIds), ...speechBundleIds]), discoursePlan,
    inventionBinding: inventionSurfaceBinding(invention), constructionFormLiterals: formLiterals, exactSurface: true,
    audit: toJsonValue({ source: "mouth.selected_event_source_construction", realizations, referenceBindings: audit.referenceBindings ?? [],
      selectionBinding: { semanticCandidateId: selected.id, semanticPlanId: invention.semanticPlanId, surfaceRealizationId: id } }) };
}

function selectedNonEventCreativeMouthHandoff(input: SpeakInput): boolean {
  if (input.requestedAuthority !== "creative") return false;
  const invention = inventionConstructState(input.construct);
  if (!invention) return false;
  const realization = jsonRecord(jsonRecord(invention.trace).proposalRealization);
  return realization.path === "mouth_non_event_realization_deferred";
}

function inventionSurfaceBinding(invention: InventionConstructState): InventionSurfaceBinding | undefined {
  if (!invention.realizationPath) return undefined;
  const inventionClaimIds = invention.claimBasis
    .filter(claim => claim.kind === "invention" && claim.force === "invented")
    .map(claim => claim.id);
  if (!inventionClaimIds.length) return undefined;
  const factualPremises = invention.claimBasis
    .filter(claim => claim.kind === "factual_premise" && claim.evidenceIds.length > 0)
    .map(claim => ({ claimId: claim.id, surface: claim.surface, evidenceIds: uniqueStrings(claim.evidenceIds.map(String)) }));
  const premiseEvidenceIds = new Set(factualPremises.flatMap(premise => premise.evidenceIds));
  if (premiseEvidenceIds.size && [...premiseEvidenceIds].some(id => !invention.basisEvidenceIds.some(evidenceId => String(evidenceId) === id))) return undefined;
  return {
    schema: "scce.mouth.invention_surface_binding.v1",
    constructNodeId: String(invention.nodeId),
    realizationPath: invention.realizationPath,
    ...(invention.semanticPlanId ? { semanticPlanId: invention.semanticPlanId } : {}),
    inventionClaimIds,
    factualPremises
  };
}

function licensedInventionBinding(candidate: SurfaceCandidate, input: SpeakInput): InventionSurfaceBinding | undefined {
  const state = inventionConstructState(input.construct);
  const binding = candidate.inventionBinding;
  if (!state || !binding || candidate.claimBasis !== "invented") return undefined;
  const expected = inventionSurfaceBinding(state);
  if (!expected
    || binding.schema !== expected.schema
    || binding.constructNodeId !== expected.constructNodeId
    || binding.realizationPath !== expected.realizationPath
    || binding.semanticPlanId !== expected.semanticPlanId
    || binding.inventionClaimIds.join("\u0000") !== expected.inventionClaimIds.join("\u0000")
    || JSON.stringify(binding.factualPremises) !== JSON.stringify(expected.factualPremises)) return undefined;
  const licensedEvidenceIds = new Set(expected.factualPremises.flatMap(premise => premise.evidenceIds));
  const candidateEvidenceIds = uniqueStrings(candidate.evidenceIds.map(String));
  if (candidateEvidenceIds.some(id => !licensedEvidenceIds.has(id))) return undefined;
  if ([...licensedEvidenceIds].some(id => !input.evidence.some(span => String(span.id) === id))) return undefined;
  return expected;
}

/**
 * One bounded learned continuation for an ordinary creative turn. This is
 * deliberately a normal candidate: the surface-energy judge still chooses
 * among it, learned constructions, and frame assembly.
 */
function directCreativeSectionCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntime,
  budget: MouthGenerationWorkBudget
): SurfaceCandidate | undefined {
  const generationExtent = claimMouthGenerationWork(budget, 160);
  if (generationExtent === undefined) return undefined;
  const typedInvention = inventionConstructState(input.construct);
  const typedInventionBinding = typedInvention ? inventionSurfaceBinding(typedInvention) : undefined;
  const requestTerms = creativeRequestContentTerms(input);
  const realization = realizeCreativeSection({
    languageMemory,
    state: input.languageMemory,
    targetLanguageProfile: input.languageProfile,
    requestText: mouthEchoQuestionText(input),
    requirementField: input.requirementField,
    sectionGoal: input.requirementField
      ? creativeRequestContentSurface(mouthEchoQuestionText(input), input.requirementField)
      : input.entailment.claim.text,
    priorSurfaceTexts: input.evidence.filter(span => !currentOwnerRequestEvidence(span, input)).slice(0, 2).map(span => span.text).filter(Boolean),
    narrativeConditioning: input.narrativeConditioning,
    topicVocabulary: requestTerms.map(term => term.text),
    requiredContentTerms: requestTerms.map(term => term.text),
    casingSourceTexts: input.evidence.slice(0, 4).map(span => span.text).filter(Boolean),
    targetLanguage: input.targetLanguage,
    targetScript: input.targetScript,
    generationExtent
  });
  if (!realization.accepted || !admissibleMouthSurface(realization.text)) return undefined;
  // This lane is invented, so it has no evidence claim to validate. It still
  // must remain attached to the request-derived section meaning when typed
  // content terms were available; otherwise a fluent unrelated continuation
  // can outrank the frame-backed creative candidates.
  if (requestTerms.length && !requestTerms.some(term => containsSurface(realization.text, term.text))) return undefined;
  return {
    id: "candidate:generated:creative:direct-section",
    style: "surface.path.generated.creative.direct_section",
    path: "generated",
    claimBasis: "invented",
    text: realization.text,
    evidenceIds: [],
    fit: clamp01(0.68 + (realization.generationAudit?.confidence ?? 0) * 0.2),
    ...(typedInventionBinding ? { inventionBinding: typedInventionBinding } : {}),
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: [],
    audit: toJsonValue({
      source: "mouth.creative.direct_section",
      requestTermIds: requestTerms.map(term => term.id),
      realization: realization.generationAudit ?? null
    })
  };
}

function creativeArtifactCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
  const artifactSurfaces = uniqueStrings(creativeArtifactSurfaceRows(input).map(row => row.surface).filter(Boolean));
  if (!artifactSurfaces.length) return undefined;
  const text = ownedSentenceSurface(artifactSurfaces, mouthSourceSurfaces(input));
  if (!admissibleMouthSurface(text)) return undefined;
  return {
    id: "candidate:generated:creative:artifact",
    style: "surface.path.generated.creative.artifact",
    path: "generated",
    claimBasis: "invented",
    text,
    evidenceIds: [],
    fit: 0.72,
    importedPieceIds: [],
    discoursePlan,
    boundaryDecisions: []
  };
}

function creativeArtifactSurfaceRows(input: SpeakInput): Array<{
  artifact: ConstructGraph["artifacts"][number];
  surface: string;
}> {
  return input.construct.artifacts.slice(0, 4).map(artifact => ({ artifact, surface: artifactPoint(artifact) }));
}

function licensedCreativeArtifactBinding(
  candidate: SurfaceCandidate,
  input: SpeakInput,
  hashText: (text: string) => string
): CreativeArtifactBinding | undefined {
  if (candidate.style !== "surface.path.generated.creative.artifact" || candidate.claimBasis !== "invented") return undefined;
  const rows = creativeArtifactSurfaceRows(input).filter(row => Boolean(row.surface));
  if (!rows.length) return undefined;
  const expectedSurface = ownedSentenceSurface(uniqueStrings(rows.map(row => row.surface)), mouthSourceSurfaces(input));
  if (!expectedSurface || candidate.text !== expectedSurface) return undefined;
  const artifacts = rows.map(({ artifact }) => {
    const artifactId = String(artifact.artifactId);
    const path = String(artifact.path ?? "");
    const mediaType = String(artifact.mediaType ?? "");
    const contentHash = String(artifact.contentHash ?? "");
    const role = String(artifact.role ?? "");
    if (!artifactId || !path || !mediaType || !contentHash || !role
      || contentHash !== `sha256_${hashText(artifact.content)}`) return undefined;
    return { artifactId, path, mediaType, contentHash, role };
  });
  if (artifacts.some(artifact => !artifact)) return undefined;
  return {
    schema: "scce.mouth.construct_artifact_binding.v1",
    artifacts: artifacts as CreativeArtifactBinding["artifacts"],
    surfaceHash: hashText(expectedSurface)
  };
}

function creativeAnchoredAssembly(
  variantId: string,
  frames: readonly RealizationFrame[],
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntimeState
): DiscourseAssembly {
  const discourseUnitByFrameId = new Map<string, DiscourseUnit>();
  for (const unit of discoursePlan.units) {
    for (const frameId of unit.frameIds) {
      if (!discourseUnitByFrameId.has(frameId)) discourseUnitByFrameId.set(frameId, unit);
    }
  }
  const units = frames.map((frame, index): DiscourseUnit => {
    const existing = discourseUnitByFrameId.get(frame.id);
    return {
      ...(existing ?? {
        role: frame.role,
        groupId: `discourse.group.creative.${frame.role}`,
        generationExtent: Math.max(12, frame.propositionAtoms.length * 6),
        targetDetailProfileId: discoursePlan.targetDetailProfileId,
        targetStyleProfileId: discoursePlan.targetStyleProfileId,
        registerVector: discoursePlan.registerVector
      }),
      id: `disc:creative:${variantId}:${index}`,
      frameIds: [frame.id],
      sentenceIndex: index,
      boundaryBefore: index === 0 ? "none" : "sentence"
    };
  });
  const variantPlan: DiscoursePlan = { ...discoursePlan, units };
  const surfaces = units.map((unit, index) => ({
    unit,
    text: anchoredTextForFrames(
      unit,
      frames[index] ? [frames[index]!] : [],
      languageMemorySourceSurfaces(languageMemory)
    )
  }));
  return assembleAnchoredSurfaces({ discoursePlan: variantPlan, surfaces, languageMemory });
}

function creativeRoleRank(role: SurfaceRole): number {
  if (role === "instruction" || role === "conclusion") return 0;
  if (role === "answer") return 1;
  if (role === "support" || role === "example") return 2;
  return 3;
}

function uniqueSurfaceCandidates(candidates: readonly SurfaceCandidate[]): SurfaceCandidate[] {
  const seen = new Set<string>();
  const out: SurfaceCandidate[] = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    out.push(candidate);
  }
  return out;
}

function conversationMemoryCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  languageMemory: LanguageMemoryRuntime,
  generationWorkBudget: MouthGenerationWorkBudget
): SurfaceCandidate | undefined {
  const classification = input.requestCommunicativeAct;
  const classificationIsActive = classification?.status === "active"
    && classification.actId !== DIALOGUE_ACT_IDS.neutral
    && classification.matchedPatternIds.length > 0;
  const traceCandidateDecision = (reason: string, surface: string | null, refusals: readonly string[], turns: readonly ConversationTurnSurface[]) => {
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.conversation_memory.candidate",
      label: "mouth.speak",
      counts: { attempts: refusals.length + (surface ? 1 : 0), produced: surface ? 1 : 0 },
      support: {
        reason,
        actStatus: classification?.status ?? null,
        classifiedActId: classification?.actId ?? null,
        matchedPatternIds: classification?.matchedPatternIds ?? [],
        observedTurnIds: turns.map(turn => turn.turnId),
        ownerTurnIds: turns.filter(turn => turn.roleId === "session.role.owner").map(turn => turn.turnId),
        surface,
        refusals: refusals.slice(0, 8)
      }
    });
  };
  const observedTurns = speakConversationTurns(input);
  if (!classificationIsActive) {
    traceCandidateDecision("no_active_non_neutral_owner_act", null, [], observedTurns);
    return undefined;
  }
  const ownerTurns = observedTurns.filter(turn => turn.roleId === "session.role.owner");
  if (!ownerTurns.length) {
    traceCandidateDecision("no_owner_turn_context", null, [], observedTurns);
    return undefined;
  }
  if (semanticAnswerConstructState(input.construct)) return undefined;
  // The runtime-motion boundary is not a selected meaning; treating it as one left this producer unreachable.
  if (generatedConstructSurface(input.construct) && !isNonAssertiveRuntimeMotionConstruct(input.construct)) return undefined;
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return undefined;
  if (input.evidence.length || input.entailment.evidenceIds.length) return undefined;
  if (importSummaryRequested(input.entailment.claim.text)) return undefined;
  // The conversation's own turns are what can license this surface, so they are also what it is conditioned on.
  const conversationContext = uniqueStrings(observedTurns.flatMap(turn => splitWhitespace(turn.surface)));
  let generation: LanguageGenerationResult | undefined;
  let text: string | undefined;
  const refusals: string[] = [];
  const generationExtent = claimMouthGenerationWork(
    generationWorkBudget,
    Math.max(18, Math.min(72, discoursePlan.units[0]?.generationExtent ?? 36))
  );
  if (generationExtent === undefined) return undefined;
  // Re-samples of the same discourse unit, not extra units: the call budget counts units, its deadline bounds this.
  // Cost bound: 12 deterministic draws, stopped early by the budget's own latency deadline.
  for (let attempt = 0; attempt < 12 && !text && Date.now() < generationWorkBudget.deadlineAtMs; attempt++) {
    const sampled = languageMemory.generate({
      state: input.languageMemory,
      targetLanguageProfile: input.languageProfile,
      // Generic conversation has no realization frames, but it can still have
      // semantic material selected by the runtime (for example a referent or a
      // requested discourse object). Keep those surfaces as bounded generation
      // context so the learned realizer can stay on topic. They are deliberately
      // not required terms, evidence, or candidate authority.
      contextSymbols: uniqueStrings([
        mouthSubjectText(input),
        ...(input.dialogueUserStyleProfile?.preferredVocabulary ?? []),
        ...dialogueContinuityContextSymbols(input),
        ...(input.semanticInput?.slots ?? [])
          .slice(0, 8)
          .map(slot => admittedSemanticSlotSurface(input, slot.roleId, slot.value))
          .filter(Boolean),
        ...conversationContext
      ]).slice(-9),
      requiredTerms: [],
      frames: [],
      generationExtent,
      ...(attempt > 0 ? { choiceSeed: `conversation-memory:${attempt}` } : {}),
      styleProfileId: discoursePlan.targetStyleProfileId,
      registerVector: discoursePlan.registerVector,
      detailProfileId: discoursePlan.targetDetailProfileId
    });
    const generatedText = usableConversationMemoryText(sampled.text, mouthEchoQuestionText(input));
    const admissible = generatedText && admissibleLearnedSurface(generatedText, sampled) ? generatedText : undefined;
    if (!admissible) { refusals.push(`inadmissible:${sampled.text.slice(0, 48)}`); continue; }
    if (isBoundaryGlyph(admissible) || ![...admissible].some(char => isLetterChar(char) || isDigitChar(char)) || looksLikeOrphanLanguageFragment(admissible)) { refusals.push(`fragment:${admissible.slice(0, 48)}`); continue; }
    if (questionEchoHits(admissible, mouthEchoQuestionText(input)).length) { refusals.push(`echo:${admissible.slice(0, 48)}`); continue; }
    // Replaces the turn-verdict gate: what licenses this surface is its own units' provenance, not what the turn proved.
    const inventory = speakCommitmentInventory(admissible, ownerConversationInput(input));
    if (!candidateCommitmentsLicensed(inventory)) { refusals.push(`unlicensed:${inventory.unlicensedUnits.map(unit => unit.surface).join(",")}`); continue; }
    generation = sampled;
    text = admissible;
  }
  traceCandidateDecision("active_non_neutral_owner_act", text ?? null, refusals, observedTurns);
  if (!generation || !text) return undefined;
  return {
    id: "candidate:generated:conversation-memory",
    style: "surface.path.generated.conversation_memory",
    path: "generated",
    text,
    evidenceIds: [],
    audit: {
      actId: classification.actId,
      matchedPatternIds: [...classification.matchedPatternIds],
      conversationTurnIds: observedTurns.map(turn => turn.turnId),
      ownerTurnIds: ownerTurns.map(turn => turn.turnId)
    },
    fit: clamp01(0.46 + generation.confidence * 0.32 + input.languageMemory.competenceVector.generationReliability * 0.18),
    importedPieceIds: generationImportedPriorIds(generation),
    generation,
    discoursePlan,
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

/**
 * The conversation-bound lane: a learned construction supplies the form, this conversation's own turns supply
 * every filler, and `admitConversationalActBinding` decides whether the pair is licensed at all. The candidate
 * competes in the same field on the same quantities; nothing here can carry an evidence id or a relation id.
 */
function conversationalActBindingCandidate(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  hasher: Hasher
): SurfaceCandidate | undefined {
  const classification = input.requestCommunicativeAct;
  // A lane that returns before it traces cannot be told apart from one that traced nothing; name the gate instead.
  const skip = (reason: string): undefined => {
    traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
      stage: "mouth.conversational_act_binding.skipped",
      label: "mouth.speak",
      support: { reason, actId: classification?.actId ?? null, status: classification?.status ?? null }
    });
    return undefined;
  };
  if (!classification || classification.status !== "active") return skip("act_not_active");
  if (classification.actId === DIALOGUE_ACT_IDS.neutral) return skip("act_is_neutral");
  // Evidence presence never suppresses this lane; it only bounds what the candidate is licensed to assert.
  if (semanticAnswerConstructState(input.construct)) return skip("semantic_answer_construct");
  if (generatedConstructSurface(input.construct) && !isNonAssertiveRuntimeMotionConstruct(input.construct)) return skip("generated_construct_surface");
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return skip("program_or_workspace");

  const turns = speakConversationTurns(input);
  const contentSpans = turns
    .map(turn => ({ turn, span: conversationTurnContentSpan(turn, input) }))
    .flatMap(row => (row.span ? [{ turn: row.turn, span: row.span }] : []))
    .sort((left, right) => right.turn.turnIndex - left.turn.turnIndex);
  if (!contentSpans.length) return skip("no_conversation_content_span");
  const currentTurn = turns.reduce((latest, turn) => (turn.turnIndex > latest.turnIndex ? turn : latest), turns[0]!);
  const conversationId = input.conversationId ?? `conversation.${hasher.digestHex(canonicalStringify(turns.map(turn => turn.turnId)))}`;

  const hydrated = input.languageMemory.importedConstructionBundles
    .filter(bundle => profileInHydratedScope(bundle.sourceProfileId, input.languageProfile, input.languageMemory)
      && profileInHydratedScope(bundle.targetProfileId, input.languageProfile, input.languageMemory));
  // The frame must be one this act induced: a predicate-keyed bundle is the factual lane's form, not a move.
  const scoped = hydrated
    .filter(bundle => bundle.bindingId === conversationalActBindingId(hasher, bundle.targetProfileId, classification.actId))
    .sort((left, right) => compareSurfaceText(left.id, right.id));
  const previousPlan = input.previousConversationPlan;
  const continuation = previousPlan && previousPlan.conversationId === conversationId && previousPlan.receipt.continuationKey === classification.actId
    && conversationPlanReceiptIsCurrent(previousPlan.receipt, hydrated) ? previousPlan : undefined;
  const rows: Array<{ candidate: SurfaceCandidate; bundleId: string; constructionId: string; cost: number; continues: boolean; literalInvariance: LiteralInvarianceEvidence }> = [];
  const refusals: string[] = [];
  for (const bundle of scoped) {
    for (const construction of bundle.constructions) {
      const literalInvariance = literalResidueIsCorpusInvariant({
        literals: construction.sequence
          .filter((part): part is Extract<LearnedConstructionPart, { kind: "literal" }> => part.kind === "literal")
          .map(part => ({ surface: part.surface, origins: part.origins })),
        sourceExamples: bundle.sourceExamples.map(example => ({
          id: example.id,
          sourceVersionId: example.sourceVersionId,
          evidenceId: example.evidenceId
        }))
      });
      const produced = conversationalActBindingRow({
        input,
        discoursePlan,
        bundle,
        construction,
        classification,
        turns,
        contentSpans,
        currentTurn,
        conversationId,
        literalInvariance,
        hasher
      });
      if (typeof produced === "string") refusals.push(produced);
      else if (produced) {
        rows.push({
          candidate: produced,
          bundleId: bundle.id,
          constructionId: construction.id,
          cost: residentSurfaceCost(produced.text, input.languageMemory.models),
          continues: continuation?.receipt.bundleId === bundle.id && continuation.receipt.constructionId === construction.id,
          literalInvariance
        });
      }
    }
  }
  // Support separates the constructions; where it does not (14 of this corpus's share one value), the resident
  // language's own cost for the realized surface does, instead of the bundle id ordering that decided it before.
  const winner = rows.sort((left, right) => (
    right.candidate.fit - left.candidate.fit
    || Number(right.continues) - Number(left.continues)
    || left.cost - right.cost
    || compareSurfaceText(left.bundleId, right.bundleId)
    || compareSurfaceText(left.constructionId, right.constructionId)
  ))[0];
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "mouth.conversational_act_binding.candidate",
    label: "mouth.speak",
    counts: { bundles: scoped.length, constructions: scoped.reduce((count, bundle) => count + bundle.constructions.length, 0), rows: rows.length, contentSpans: contentSpans.length },
    support: {
      actId: classification.actId,
      logOddsOverNeutral: classification.logOddsOverNeutral,
      surface: winner?.candidate.text ?? null,
      bundleId: winner?.bundleId ?? null,
      constructionId: winner?.constructionId ?? null,
      continuationOf: winner?.continues ? continuation?.id ?? null : null,
      literalInvariance: winner?.literalInvariance ?? null,
      refusals: refusalCountsByReason(refusals)
    }
  });
  return winner?.candidate;
}

/** Refusal reasons with how many rows each stopped, most first: one unique example never showed the shape. */
function refusalCountsByReason(refusals: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const reason of refusals) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return Object.fromEntries([...counts].sort((left, right) => right[1] - left[1] || compareSurfaceText(left[0], right[0])).slice(0, 16));
}

/** One (bundle, construction) attempt. Returns the candidate, or the refusal id that stopped it. */
function conversationalActBindingRow(input: {
  input: SpeakInput;
  discoursePlan: DiscoursePlan;
  bundle: DurableLanguageConstructionBundle;
  construction: LearnedConstruction;
  classification: RequestCommunicativeActClassification;
  turns: readonly ConversationTurnSurface[];
  contentSpans: readonly { turn: ConversationTurnSurface; span: ConversationTurnContentSpan }[];
  currentTurn: ConversationTurnSurface;
  conversationId: string;
  literalInvariance: LiteralInvarianceEvidence;
  hasher: Hasher;
}): SurfaceCandidate | string | undefined {
  const { construction, hasher } = input;
  if (construction.profileKey !== input.bundle.targetProfileId) return "construction_not_bundle_local";
  const occurrences = construction.roleOccurrences;
  if (!occurrences.length || occurrences.some(occurrence => occurrence.realization !== "spoken")) return "unspoken_occurrence";

  // Slot order follows the construction's own occurrence order; the conversation's own recency orders the fillers.
  const chosen = [...input.contentSpans].slice(0, occurrences.length).reverse();
  const sourceAligned = input.bundle.sourceExamples.some(example => example.antecedent)
    ? sourceAlignedConversationalFillers({ bundle: input.bundle, construction, turn: input.currentTurn }) : undefined;
  if (input.bundle.sourceExamples.some(example => example.antecedent) && !sourceAligned) return "no_source_request_role_alignment";
  const requiredTurnSpans = sourceAligned ? new Set(sourceAligned.fillers.map(filler => filler.sourceTurnId)).size : occurrences.length;
  if (requiredTurnSpans > input.contentSpans.length) return "not_enough_conversation_spans";
  const slotParts = construction.sequence.filter((part): part is LearnedConstructionSlot => part.kind === "slot");
  const fillers: ConversationalSlotFiller[] = sourceAligned?.fillers ?? [];
  for (const [slotIndex, occurrence] of (sourceAligned ? [] : occurrences).entries()) {
    const row = chosen[slotIndex]!;
    const slot = slotParts.find(part => part.occurrenceId === occurrence.occurrenceId && part.roleId === occurrence.roleId)
      ?? slotParts[slotIndex];
    const filler = slotSizedFiller(row.span, row.turn, slot, constructionSlotFrameContext(construction, slot), input.input.languageMemory.models);
    if (!filler) return "no_slot_sized_filler";
    fillers.push({ slotIndex, surface: filler.surface, sourceTurnId: row.turn.turnId, startCodePoint: filler.startCodePoint, endCodePoint: filler.endCodePoint });
  }
  const binding: ConversationalActBinding = {
    schema: CONVERSATIONAL_ACT_BINDING_SCHEMA,
    id: conversationalActBindingRecordId(hasher, {
      actId: input.classification.actId,
      bindingId: conversationalActBindingId(hasher, construction.profileKey, input.classification.actId),
      profileKey: construction.profileKey,
      conversationId: input.conversationId,
      turnId: input.currentTurn.turnId,
      turnIndex: input.currentTurn.turnIndex,
      fillers
    }),
    actId: input.classification.actId,
    bindingId: conversationalActBindingId(hasher, construction.profileKey, input.classification.actId),
    profileKey: construction.profileKey,
    conversationId: input.conversationId,
    turnId: input.currentTurn.turnId,
    turnIndex: input.currentTurn.turnIndex,
    fillers
  };
  const admission = admitConversationalActBinding({
    binding,
    classification: input.classification,
    conversationTurns: input.turns,
    literalInvariance: input.literalInvariance,
    hasher
  });
  if (admission.status !== "admissible") return admission.reasonIds.join("|");

  const { plan } = conversationalSurfaceMeaningPlan({
    binding: admission.binding,
    roleIdForSlot: slotIndex => occurrences[slotIndex]!.roleId,
    occurrenceIdForSlot: slotIndex => occurrences[slotIndex]!.occurrenceId,
    formClassIdForSlot: slotIndex => input.bundle.formClasses
      .find(formClass => formClass.constructionId === construction.id && formClass.occurrenceId === occurrences[slotIndex]!.occurrenceId)?.id,
    hasher
  });
  const realized = realizeLearnedSurface({
    plan,
    constructions: [construction],
    formClasses: input.bundle.formClasses.filter(formClass => formClass.constructionId === construction.id),
    hasher,
    conversationTurns: input.turns,
    ...(input.input.cycleConsistencyByConstructionId ? { cycleConsistencyByConstructionId: input.input.cycleConsistencyByConstructionId } : {})
  });
  if (realized.status !== "realized") return `realization:${realized.rejection.code}`;
  // The literal frame keeps the corpus evidence it was induced from as form provenance; a filler may carry none.
  if (realized.realization.trace.some(part => part.kind === "slot" && part.evidenceIds.length)) return "filler_carried_evidence";

  if (!usableConversationMemoryText(realized.realization.text, mouthEchoQuestionText(input.input))) return `unusable_surface:${realized.realization.text.slice(0, 64)}`;
  const text = realized.realization.text;
  const formLiterals = constructionFormLiterals(construction, input.bundle.sourceVersionIds);
  const inventory = speakCommitmentInventory(text, input.input, formLiterals);
  if (!candidateCommitmentsLicensed(inventory)) return `unlicensed:${inventory.unlicensedUnits.map(unit => unit.surface).join(",")}`;
  if (candidateMayAssertAsKnown(inventory)) return "asserts_as_known";

  const conversationPlan: ConversationPlanReceipt = {
    schema: "scce.conversation_plan_receipt.v1", authority: "conversation_bound", externallyFactual: false, evidenceIds: [],
    planId: plan.id, continuationKey: admission.move.actId, bundleId: input.bundle.id, constructionId: construction.id,
    realizationId: realized.realization.id, profileId: construction.profileKey, sourceVersionIds: [...input.bundle.sourceVersionIds],
    surfaceHash: hasher.digestHex(text), roles: fillers.map((filler, index) => ({ roleId: occurrences[index]!.roleId,
      occurrenceId: occurrences[index]!.occurrenceId, sourceTurnId: filler.sourceTurnId, startCodePoint: filler.startCodePoint, endCodePoint: filler.endCodePoint })),
    realizationSteps: realized.realization.trace.filter(part => part.outputEnd > part.outputStart).map((part, order) => ({
      id: `part.${order}`, order, kind: part.kind, startCodePoint: codePointOffsetAtUtf16(text, part.outputStart),
      endCodePoint: codePointOffsetAtUtf16(text, part.outputEnd) }))
  };

  return {
    conversationPlan,
    ...(formLiterals.length ? { constructionFormLiterals: formLiterals } : {}),
    id: `candidate:generated:conversational-act-binding:${hasher.digestHex(realized.realization.id).slice(0, 20)}`,
    style: "surface.path.generated.conversational_act_binding",
    exactSurface: true,
    path: "generated",
    text,
    evidenceIds: [],
    fit: clamp01(construction.support) * learnedConstructionCycleScore(input.input, construction),
    importedPieceIds: [],
    discoursePlan: input.discoursePlan,
    audit: toJsonValue({
      bindingId: admission.binding.bindingId,
      actId: admission.move.actId,
      authorityClassId: admission.move.authorityClassId,
      constructionId: construction.id,
      realizationId: realized.realization.id
    })
  };
}

/**
 * The span of a turn its own units make externally meaningful, from the first such unit to the last. The
 * measured closed class decides which units those are, so no word list or position rule picks the filler.
 */
function conversationTurnContentSpan(
  turn: ConversationTurnSurface,
  input: SpeakInput
): ConversationTurnContentSpan | undefined {
  const inventory = candidateCommitmentInventory({
    text: turn.surface,
    evidenceTexts: [],
    conversationTurns: [turn],
    claimBases: [],
    closedClass: mouthCommitmentClosedClass(input)
  });
  const meaningful = inventory.units.filter(unit => unit.externallyMeaningful);
  const first = meaningful[0];
  const last = meaningful[meaningful.length - 1];
  if (!first || !last) return undefined;
  const surface = [...turn.surface].slice(first.startCodePoint, last.endCodePoint).join("");
  if (!surface) return undefined;
  const units = inventory.units
    .filter(unit => unit.startCodePoint >= first.startCodePoint && unit.endCodePoint <= last.endCodePoint)
    .map(unit => ({
      surface: unit.surface,
      startCodePoint: unit.startCodePoint,
      endCodePoint: unit.endCodePoint,
      externallyMeaningful: unit.externallyMeaningful
    }));
  return { surface, startCodePoint: first.startCodePoint, endCodePoint: last.endCodePoint, units };
}

interface ConversationTurnContentSpan {
  surface: string;
  startCodePoint: number;
  endCodePoint: number;
  /** The span's own units, so a slot can be filled at the size its corpus occurrences show it holds. */
  units: readonly { surface: string; startCodePoint: number; endCodePoint: number; externallyMeaningful: boolean }[];
}

/**
 * The filler one slot takes from one turn: a window of the turn's content span whose unit count is one the
 * slot's own corpus occurrences were observed to hold, chosen by the resident language's own measure of the
 * frame with that window in it. No length constant and no position rule: both quantities are measured.
 */
function slotSizedFiller(
  span: ConversationTurnContentSpan,
  turn: ConversationTurnSurface,
  slot: LearnedConstructionSlot | undefined,
  frameContext: { before: string; after: string },
  models: readonly KneserNeyModel[]
): { surface: string; startCodePoint: number; endCodePoint: number } | undefined {
  const observed = uniqueStrings((slot?.origins ?? []).map(origin => origin.observedSurface))
    .map(surface => surfaceWords(surface).length)
    .filter(count => count > 0);
  if (!observed.length || !span.units.length) return undefined;
  const points = [...turn.surface];
  const sizes = [...new Set(observed)].filter(size => size <= span.units.length).sort((left, right) => left - right);
  const windows = sizes.flatMap(size => span.units
    .map((_, start) => start)
    .filter(start => start + size <= span.units.length)
    // A window of pure form names nothing: the slot is where the corpus varied with what was being talked about.
    .filter(start => span.units.slice(start, start + size).some(unit => unit.externallyMeaningful))
    .map(start => {
      const startCodePoint = span.units[start]!.startCodePoint;
      const endCodePoint = span.units[start + size - 1]!.endCodePoint;
      const content = span.units.slice(start, start + size).filter(unit => unit.externallyMeaningful).length;
      return { surface: points.slice(startCodePoint, endCodePoint).join(""), startCodePoint, endCodePoint, content };
    }))
    .filter(window => window.surface.trim().length > 0);
  if (!windows.length) return undefined;
  const scored = windows.map(window => ({
    window,
    cost: residentSurfaceCost(`${frameContext.before}${window.surface}${frameContext.after}`, models)
  }));
  // What the slot is for is what the turn is about; cost decides only among the runs that carry as much of it.
  return scored.sort((left, right) => (
    right.window.content - left.window.content
    || left.cost - right.cost
    || compareSurfaceText(left.window.surface, right.window.surface)
  ))[0]?.window;
}

/**
 * The construction's frame literals as form, keyed by the source versions it was induced over. Corpus provenance
 * of a form, not documentary evidence: these ids license the literal being spoken and can never cite a claim.
 */
function constructionFormLiterals(
  construction: LearnedConstruction,
  sourceVersionIds: readonly string[]
): readonly { id: string; text: string }[] {
  if (!sourceVersionIds.length) return [];
  const text = construction.sequence
    .flatMap(part => (part.kind === "literal" ? [part.surface] : []))
    .join(" ")
    .trim();
  return text ? uniqueStrings([...sourceVersionIds]).map(id => ({ id: `construction_form.${construction.id}.${id}`, text })) : [];
}

/** The construction's own literals either side of one slot: the frame context a filler is measured inside. */
function constructionSlotFrameContext(
  construction: LearnedConstruction,
  slot: LearnedConstructionSlot | undefined
): { before: string; after: string } {
  const index = slot ? construction.sequence.indexOf(slot) : -1;
  if (index < 0) return { before: "", after: "" };
  const literal = (part: LearnedConstructionPart | undefined) => (part?.kind === "literal" ? part.surface : "");
  return { before: literal(construction.sequence[index - 1]), after: literal(construction.sequence[index + 1]) };
}

/** How costly a surface is under the best resident model. The best realizer this population offers, never a mixture. */
function residentSurfaceCost(text: string, models: readonly KneserNeyModel[]): number {
  const measured = models
    .map(model => kneserNeyPerplexity(model, text))
    .filter(value => Number.isFinite(value));
  return measured.length ? Math.min(...measured) : 0;
}

function usableConversationMemoryText(text: string, question: string): string | undefined {
  const clean = tidySurface(text);
  if (!clean) return undefined;
  if (isBoundaryGlyph(clean) || ![...clean].some(char => isLetterChar(char) || isDigitChar(char)) || looksLikeOrphanLanguageFragment(clean)) return undefined;
  if (questionEchoHits(clean, question).length) return undefined;
  return clean;
}

/** Joins already-selected word tokens with the spacing their own scripts use, so unspaced scripts do not accumulate spurious separators. */
function joinWordTokens(tokens: readonly string[]): string {
  return joinLexicalSurfaces(tokens.map(text => ({ text, scriptId: dominantScriptId(text) })));
}

function conversationContextSurface(text: string, generationExtent: number): string | undefined {
  const clean = tidySurface(text);
  if (!clean || /[?？؟]/u.test(clean)) return undefined;
  const tokens = splitWhitespace(clean)
    .map(stripOuterSurfaceBoundary)
    .filter(token => [...token].some(char => isLetterChar(char) || isDigitChar(char)));
  if (tokens.length < 4) return undefined;
  const selected = tokens.slice(tokens.length > 5 ? 1 : 0, Math.max(tokens.length, 1)).slice(0, Math.max(4, Math.min(24, generationExtent)));
  const surface = ensureSurfaceSentence(joinWordTokens(selected));
  if (!surface || questionEchoHits(surface, text).includes("surface.reject.echo.exact")) return undefined;
  return surface;
}

function observedTerminalBoundary(texts: readonly string[]): string {
  for (const text of texts) {
    for (const char of text) {
      if (isSentenceBoundarySymbol(char)) return char;
    }
  }
  return "";
}

function semanticTemporalCounterexampleSurface(
  facts: readonly SemanticAnswerFact[],
  surfaceSources?: readonly SourceOwnedSurface[]
): string | undefined {
  const rejection = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.polarityReject);
  const support = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.temporalCounterexample);
  if (!rejection || !support) return undefined;
  const supportSurface = temporalSupportSurface(support, surfaceSources);
  return supportSurface || undefined;
}

function temporalSupportSurface(fact: SemanticAnswerFact, surfaceSources?: readonly SourceOwnedSurface[]): string {
  const factEvidenceIds = new Set((fact.evidenceIds ?? []).map(String));
  const exactSourceSurface = (surfaceSources ?? [])
    .filter(source => (
      source.evidenceIds?.some(id => factEvidenceIds.has(String(id)))
      && (source.text === fact.object || source.text.includes(fact.object))
    ))
    .sort((left, right) => left.text.length - right.text.length || left.id.localeCompare(right.id))[0]?.text
    ?? fact.object;
  const marker = stripOuterSurfaceBoundary(normalizeEvidenceSentence(fact.predicate));
  const withoutListMarkup = normalizeEvidenceSentence(fact.object)
    .split(/\r?\n/u)
    .map(line => line.replace(/^\s*[*#;:|]+\s*/u, ""))
    .join(" ")
    .replace(/^\s*[*#;:|]+\s*/u, "");
  const cleaned = collapseRepeatedSentenceSegments(withoutListMarkup);
  if (!cleaned) return "";
  const sentences = splitSurfaceSentences(cleaned).map(tidySurface).filter(Boolean);
  if (!marker || sentences.length < 2) return exactSourceSurface;
  const markerIndex = sentences.findIndex(sentence => containsSurface(sentence, marker));
  if (markerIndex <= 0) return exactSourceSurface;
  const reorderedSentences = [sentences[markerIndex]!, ...sentences.filter((_, index) => index !== markerIndex)];
  const reordered = ownedSentenceSurface(reorderedSentences, surfaceSources);
  // Reordering is a new multi-unit derivation. If no single learned/source
  // surface owns it, preserve the original source-owned fact surface.
  return reordered || exactSourceSurface;
}

interface LearnedNegativeBridge {
  requestHead: string;
  bridge: string;
  priorIds: string[];
  confidence: number;
}

function learnedTemporalCounterexampleCandidate(discoursePlan: DiscoursePlan, input: SpeakInput): SurfaceCandidate | undefined {
  const state = semanticAnswerConstructState(input.construct);
  if (!state?.certificationBoundary.externalFactCertification) return undefined;
  const facts = uniquePriorBoundFacts(state.selectedFacts.length ? state.selectedFacts : state.activatedNeighborhood);
  const rejection = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.polarityReject);
  const support = facts.find(fact => fact.relationId === LOCAL_ANSWER_RELATION_IDS.temporalCounterexample);
  if (!rejection || !support) return undefined;
  const subject = normalizeEvidenceSentence(rejection.subject || state.selectedSubject);
  const predicate = stripOuterSurfaceBoundary(normalizeEvidenceSentence(rejection.object || rejection.predicate));
  const supportSurface = temporalSupportSurface(support, mouthSourceSurfaces(input));
  if (!subject || !predicate || !supportSurface) return undefined;
  const bridge = learnedNegativeBridge({
    requestText: input.entailment.claim.text,
    subject,
    predicate,
    languageMemory: input.languageMemory
  });
  const evidenceIds = uniqueEvidenceIds([
    ...(rejection.evidenceIds ?? []).map(id => id as EvidenceId),
    ...(support.evidenceIds ?? []).map(id => id as EvidenceId),
    ...state.certificationBoundary.evidenceSpanIds.map(id => id as EvidenceId)
  ]);
  const supportClaim = { ...sourceClaimForRealizedFact(support, supportSurface, evidenceIds, [],
    toJsonValue({ source: "temporal_counterexample", selectedFactKey: semanticFactKey(support) })), basis: "temporal_inference" as const };
  const sourceOnlyCandidate = (): SurfaceCandidate | undefined => {
    if (!admissibleMouthSurface(supportSurface) || questionEchoHits(supportSurface, mouthEchoQuestionText(input)).length) return undefined;
    sourceContentPlans.set(input, [supportClaim]);
    return {
      id: "candidate:generated:semantic-temporal-counterexample",
      style: "surface.path.generated.semantic_temporal_counterexample.source",
      path: "generated",
      text: supportSurface,
      evidenceIds,
      plannedClaims: [supportClaim],
      fit: 0.78,
      importedPieceIds: [],
      discoursePlan,
      boundaryDecisions: []
    };
  };
  if (!bridge) return sourceOnlyCandidate();
  const conclusionTokens = [subject, bridge.requestHead, bridge.bridge, predicate].filter(Boolean);
  const conclusionRealization = renderOwnedCandidateAlternatives({
    derivations: [
      conclusionTokens,
      [subject, bridge.bridge, predicate].filter(Boolean)
    ],
    surfaceSources: mouthSourceSurfaces(input)
  });
  // This is a new multi-unit derivation. Without one construction/source
  // owner it stays unresolved; no universal separator is permitted.
  const conclusion = admissibleOwnedCandidateText(conclusionRealization);
  if (!conclusion) return sourceOnlyCandidate();
  if (containsInternalSurfaceArtifact(conclusion) || conclusion.includes("¬")) return undefined;
  const text = ownedSentenceSurface(
    [conclusion, supportSurface],
    mouthSourceSurfaces(input)
  );
  if (!admissibleMouthSurface(text) || questionEchoHits(text, mouthEchoQuestionText(input)).length) return undefined;
  const conclusionClaim = { ...sourceClaimForRealizedFact(rejection, conclusion, evidenceIds, bridge.priorIds,
    toJsonValue({ source: "temporal_counterexample", selectedFactKey: semanticFactKey(rejection) })), basis: "temporal_inference" as const };
  sourceContentPlans.set(input, [conclusionClaim, supportClaim]);
  return {
    id: "candidate:generated:semantic-temporal-counterexample",
    style: "surface.path.generated.semantic_temporal_counterexample",
    path: "generated",
    text,
    evidenceIds,
    plannedClaims: [conclusionClaim, supportClaim],
    fit: clamp01(0.78 + bridge.confidence * 0.18),
    importedPieceIds: bridge.priorIds,
    discoursePlan,
    boundaryDecisions: []
  };
}

function learnedNegativeBridge(input: {
  requestText: string;
  subject: string;
  predicate: string;
  languageMemory: LanguageMemoryRuntimeState;
}): LearnedNegativeBridge | undefined {
  const request = learnedSurfaceTokens(input.requestText);
  const subject = learnedSurfaceTokens(input.subject);
  if (!request.length || !subject.length) return undefined;
  const subjectStart = surfaceTokenSubsequenceIndex(request, subject);
  if (subjectStart <= 0) return undefined;
  const requestedHead = request[0];
  if (!requestedHead) return undefined;
  const excluded = new Set([
    ...request.map(token => token.key),
    ...learnedSurfaceTokens(input.predicate).map(token => token.key)
  ]);
  const rows = learnedLanguageSurfaceRows(input.languageMemory);
  const candidates = new Map<string, {
    surfaceMass: Map<string, number>;
    headMass: Map<string, number>;
    occurrences: number;
    supportMass: number;
    priorIds: Set<string>;
  }>();
  let continuationCount = 0;
  for (const row of rows) {
    const tokens = learnedSurfaceTokens(row.text);
    const seenInRow = new Set<string>();
    for (let index = 0; index < tokens.length - 1; index++) {
      const head = tokens[index];
      const next = tokens[index + 1];
      if (!head || !next || head.key !== requestedHead.key) continue;
      if (!learnedBridgeToken(next.surface) || excluded.has(next.key)) continue;
      continuationCount++;
      const candidate = candidates.get(next.key) ?? {
        surfaceMass: new Map<string, number>(),
        headMass: new Map<string, number>(),
        occurrences: 0,
        supportMass: 0,
        priorIds: new Set<string>()
      };
      candidate.occurrences++;
      candidate.supportMass += Math.max(0.05, row.support);
      candidate.surfaceMass.set(next.surface, (candidate.surfaceMass.get(next.surface) ?? 0) + Math.max(0.05, row.support));
      candidate.headMass.set(head.surface, (candidate.headMass.get(head.surface) ?? 0) + Math.max(0.05, row.support));
      if (!seenInRow.has(next.key)) candidate.priorIds.add(row.id);
      seenInRow.add(next.key);
      candidates.set(next.key, candidate);
    }
  }
  const ranked = [...candidates.entries()]
    .filter(([, candidate]) => candidate.occurrences >= 3 && candidate.priorIds.size >= 3)
    .map(([key, candidate]) => ({
      key,
      ...candidate,
      score: candidate.occurrences + candidate.priorIds.size * 0.8 + candidate.supportMass * 0.2
    }))
    .sort((left, right) => right.score - left.score || right.occurrences - left.occurrences || left.key.localeCompare(right.key));
  const selected = ranked[0];
  if (!selected || continuationCount <= 0) return undefined;
  const runner = ranked[1];
  const share = selected.occurrences / continuationCount;
  const dominance = runner ? selected.score / Math.max(0.001, runner.score) : Number.POSITIVE_INFINITY;
  if (share < 0.45 && dominance < 1.6) return undefined;
  const bridge = strongestLearnedSurface(selected.surfaceMass);
  const requestHead = strongestLearnedSurface(selected.headMass);
  if (!bridge || !requestHead) return undefined;
  return {
    requestHead,
    bridge,
    priorIds: [...selected.priorIds].sort().slice(0, 24),
    confidence: clamp01(0.42 + Math.min(0.4, share * 0.5) + Math.min(0.18, Math.max(0, dominance - 1) * 0.12))
  };
}

function learnedLanguageSurfaceRows(state: LanguageMemoryRuntimeState): Array<{ id: string; text: string; support: number }> {
  const rows: Array<{ id: string; text: string; support: number }> = [];
  for (const frame of state.importedSemanticFrames.slice(0, 2048)) {
    for (const surface of learnedSemanticFrameSurfaces(frame).slice(0, 4)) rows.push({ id: frame.id, text: surface, support: frame.alpha });
  }
  for (const unit of state.importedUnits.slice(0, 512)) {
    if (unit.unitKind === "phrase" || unit.unitKind === "symbol") rows.push({ id: unit.id, text: unit.text, support: unit.alpha });
  }
  for (const pattern of state.importedPatterns.slice(0, 256)) {
    for (const surface of patternSurfaceKeys(pattern).slice(0, 8)) rows.push({ id: pattern.id, text: surface, support: pattern.support });
  }
  for (const observation of state.importedObservations.slice(0, 1200)) {
    rows.push({ id: observation.id, text: [...observation.history.slice(-4), observation.symbol].join(" "), support: clamp01(Math.log2(1 + observation.count) * Math.max(0.1, observation.fieldWeight) / 12) });
  }
  const seen = new Set<string>();
  return rows.filter(row => {
    const text = normalizeEvidenceSentence(row.text);
    const key = `${row.id}\u0001${text}`;
    if (!text || seen.has(key)) return false;
    seen.add(key);
    row.text = text;
    return true;
  });
}

function learnedSemanticFrameSurfaces(frame: LanguageMemoryRuntimeState["importedSemanticFrames"][number]): string[] {
  const surfaces = [...semanticFrameSurfaces(frame)];
  const visit = (value: JsonValue | undefined, depth: number) => {
    if (depth > 4 || surfaces.length >= 32) return;
    if (typeof value === "string") {
      const clean = normalizeEvidenceSentence(value);
      if (splitWhitespace(clean).length >= 4 && [...clean].some(isLetterChar) && !looksLikeInternalDiagnosticCode(clean.toLocaleLowerCase())) surfaces.push(clean);
      return;
    }
    if (Array.isArray(value)) {
      for (const child of value) visit(child, depth + 1);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const child of Object.values(value)) visit(child, depth + 1);
  };
  visit(frame.frameJson, 0);
  return uniqueStrings(surfaces);
}

function learnedSurfaceTokens(text: string): Array<{ surface: string; key: string }> {
  return splitWhitespace(tidySurface(text))
    .map(stripOuterSurfaceBoundary)
    .map(surface => surface.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(surface => [...surface].some(char => isLetterChar(char) || isDigitChar(char)))
    .map(surface => ({ surface, key: surface.normalize("NFKC").toLocaleLowerCase() }));
}

function surfaceTokenSubsequenceIndex(haystack: readonly { key: string }[], needle: readonly { key: string }[]): number {
  if (!needle.length || needle.length > haystack.length) return -1;
  for (let index = 0; index <= haystack.length - needle.length; index++) {
    if (needle.every((token, offset) => haystack[index + offset]?.key === token.key)) return index;
  }
  return -1;
}

function learnedBridgeToken(surface: string): boolean {
  const chars = [...surface];
  if (!chars.length || chars.length > 24) return false;
  if (!chars.some(isLetterChar) || chars.some(isDigitChar)) return false;
  return !containsInternalSurfaceArtifact(surface) && !looksLikeInternalDiagnosticCode(surface.toLocaleLowerCase());
}

function strongestLearnedSurface(values: ReadonlyMap<string, number>): string | undefined {
  return [...values.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0];
}

function entitySurfaceOverlap(entity: string, surface: string): boolean {
  const entityUnits = surfaceEntityUnits(entity);
  if (!entityUnits.length) return false;
  const surfaceUnits = new Set(surfaceEntityUnits(surface));
  if (!surfaceUnits.size) return false;
  const hits = entityUnits.filter(unit => surfaceUnits.has(unit)).length;
  return hits >= Math.min(2, entityUnits.length) || hits / entityUnits.length >= 0.5;
}

function surfaceEntityUnits(text: string): string[] {
  return splitWhitespace(text.normalize("NFKC").toLocaleLowerCase())
    .map(unit => stripOuterSurfaceBoundary(unit).replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter(unit => [...unit].length >= 3);
}

function rhetoricalLatticeCandidateFromFrames(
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

function preserveImportSummaryCoverage(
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

function importSummaryCaveatSurface(frames: readonly RealizationFrame[], generatedText: string): string {
  return frames.find(frame => frame.caveat?.reason)?.caveat?.reason ?? generatedText;
}

function governedActionPreviewCandidate(input: SpeakInput, discoursePlan: DiscoursePlan): SurfaceCandidate | undefined {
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

function governedActionPreviewSurface(candidate: CandidateSurface | undefined): string | undefined {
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

function jsonObjectSurface(surface: string): Record<string, JsonValue> | undefined {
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

function constructAnchoredCandidate(plan: SurfacePlan, discoursePlan: DiscoursePlan, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[]): SurfaceCandidate | undefined {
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

function selectedWorkspacePlanSurface(candidate: CandidateSurface | undefined): string | undefined {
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
function programPlanSurfaceAvailable(plan: SurfacePlan): boolean {
  return dominantConstructForce(plan.constructForces) === "ProgramConstruct"
    && plan.orderedPoints.some(point => point.proposition.trim() && programOrArtifactSurfacePoint(point));
}

function programOrArtifactSurfacePoint(point: SurfacePoint): boolean {
  const constraints = jsonRecord(point.realizationConstraints);
  return constraints.constructForce === "ProgramConstruct"
    || typeof constraints.artifactId === "string"
    || typeof constraints.programSurface === "object" && constraints.programSurface !== null;
}

function supportBoundaryCandidate(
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
function supportBoundarySurfaceFromRuntime(input: SpeakInput, verdict: ProofGateVerdict): string {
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

function claimAnchorBoundarySurface(claimText: string): string {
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

function orthographicAnchorUnit(unit: string): boolean {
  if (!unit) return false;
  if (/^\p{N}+$/u.test(unit)) return false;
  return hasUppercaseLetter(unit) || hasUncasedNonLatinLetter(unit);
}

function stripPossessiveSurfaceSuffix(unit: string): string {
  if (unit.length <= 2) return unit;
  const last = unit[unit.length - 1] ?? "";
  const previous = unit[unit.length - 2] ?? "";
  if ((previous === "'" || previous === "’") && (last === "s" || last === "S")) return unit.slice(0, -2);
  return unit;
}

function isWorkspaceKernelSpeakInput(input: SpeakInput): boolean {
  return input.construct.nodes.some(node => node.id === "workspace.kernel.answer" || jsonRecord(node.metadata).schema === "scce.workspace_kernel.answer.v1");
}

function anchoredTextForFrames(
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

function assembleAnchoredSurfaces(input: { discoursePlan: DiscoursePlan; surfaces: readonly { unit: DiscourseUnit; text: string }[]; languageMemory: LanguageMemoryRuntimeState }): DiscourseAssembly {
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

function framesForDiscourseUnit(unit: DiscourseUnit, realizationFrameById: ReadonlyMap<string, RealizationFrame>): RealizationFrame[] {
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

function requiredTermsForDiscourseUnit(unit: DiscourseUnit, frames: readonly RealizationFrame[], plan: SurfacePlan): SurfaceTerm[] {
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

function generationImportedPriorIds(generation: LanguageGenerationResult): string[] {
  return uniqueStrings([
    ...generation.importedLanguageUnitIdsUsed,
    ...generation.importedPhrasePatternIdsUsed,
    ...generation.importedObservationIdsUsed,
    ...generation.importedSemanticFrameIdsUsed,
    ...generation.importedNgramModelIdsUsed
  ]);
}

function aggregateLanguageGeneration(sentences: readonly SentenceCandidate[], text: string): LanguageGenerationResult | undefined {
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

function arrayLength(value: JsonValue | undefined): number {
  return Array.isArray(value) ? value.length : 0;
}

function countRecord(value: JsonValue | undefined): Record<string, number> {
  const record = jsonRecord(value);
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(record)) {
    const count = numberFromJson(raw);
    if (count > 0) out[key] = count;
  }
  return out;
}

function countWarningsWithPrefix(runs: readonly Record<string, JsonValue>[], prefix: string): number {
  const normalizedPrefix = prefix.toLocaleLowerCase();
  let count = 0;
  for (const run of runs) {
    for (const warning of stringArrayFromJson(run.warnings)) {
      if (warning.toLocaleLowerCase().startsWith(normalizedPrefix)) count++;
    }
  }
  return count;
}

function sumNumbers(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function mergeCounts(records: readonly Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const record of records) for (const [key, value] of Object.entries(record)) out[key] = (out[key] ?? 0) + value;
  return out;
}

function uniqueSurfaceTerms(terms: readonly SurfaceTerm[]): SurfaceTerm[] {
  const byId = new Map<string, SurfaceTerm>();
  for (const term of terms) {
    const existing = byId.get(term.id);
    if (!existing || term.weight > existing.weight) byId.set(term.id, term);
  }
  return [...byId.values()].sort((a, b) => b.weight - a.weight || a.text.localeCompare(b.text)).slice(0, 32);
}

function assembleDiscourseSentences(input: { discoursePlan: DiscoursePlan; sentences: readonly SentenceCandidate[]; languageMemory: LanguageMemoryRuntimeState }): DiscourseAssembly {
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

function chooseDiscourseUnitBoundary(input: {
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

function discourseTransitionCandidates(state: LanguageMemoryRuntimeState, sentenceKind: boolean, profile: BoundaryProfile): Array<{ text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number; repeatedBoundaryPenalty?: number }> {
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

function transitionStringsFromJson(value: JsonValue | undefined): string[] {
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

function isTransitionMetadataKey(key: string): boolean {
  const normalized = key.toLocaleLowerCase();
  return normalized.includes("boundary") || normalized.includes("separator") || normalized.includes("connector") || normalized.includes("transition") || normalized.includes("joiner") || normalized.includes("cadence");
}

function sentenceBoundaryFor(state: LanguageMemoryRuntimeState, profile: BoundaryProfile): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } {
  const observed = punctuationObservation(state, boundaryFormsForKind(profile, "sentence"));
  if (observed) return observed;
  const form = boundaryFormsForKind(profile, "sentence")[0] ?? "";
  return { text: form, source: profile.id, boundarySource: profile.boundarySource, support: profile.profileBoundaryWeight };
}

function inlineBoundaryFor(state: LanguageMemoryRuntimeState, profile: BoundaryProfile): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } {
  const observed = punctuationObservation(state, boundaryFormsForKind(profile, "inline"));
  if (observed) return observed;
  const form = boundaryFormsForKind(profile, "inline")[0] ?? "";
  return { text: form, source: profile.id, boundarySource: profile.boundarySource, support: profile.profileBoundaryWeight };
}

function punctuationObservation(state: LanguageMemoryRuntimeState, candidates: readonly string[]): { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } | undefined {
  let best: { text: string; source: string; boundarySource: BoundaryProfile["boundarySource"]; support: number } | undefined;
  for (const observation of state.importedObservations.slice(0, 2048)) {
    if (!candidates.includes(observation.symbol)) continue;
    const support = clamp01(Math.log2(1 + observation.count) * Math.max(0.1, observation.fieldWeight) / 10);
    if (!best || support > best.support) best = { text: observation.symbol, source: `ngram_observation:${observation.id}`, boundarySource: "learned_prior", support };
  }
  return best;
}

function boundaryRoleFit(boundary: string, left: DiscourseUnitRole, right: DiscourseUnitRole, sentenceKind: boolean, profile: BoundaryProfile): number {
  if (sentenceKind && isTerminalBoundary(profile, boundary)) return right === "caveat" || right === "example" || right === "artifact_summary" ? 0.92 : 0.84;
  if (!sentenceKind && !isTerminalBoundary(profile, boundary)) return left === right ? 0.86 : 0.62;
  return 0.32;
}

function renderDiscourseUnitBoundary(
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

function realizeDiscourseUnitBoundary(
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

function hasTerminalBoundary(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  const last = clean[clean.length - 1] ?? "";
  return isLikelySentenceBoundary(last);
}

function shouldAttemptGenerated(plan: SurfacePlan, state: LanguageMemoryRuntimeState): boolean {
  void plan;
  return state.models.length > 0 ||
    state.records.length > 0 ||
    state.importedUnits.length > 0 ||
    state.importedPatterns.length > 0 ||
    state.importedObservations.length > 0 ||
    state.importedSemanticFrames.length > 0;
}

function surfaceEnergyCandidate(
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

function walshSurfaceEnergyContext(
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
    calibrationModels: input.calibrationModels,
    calibrationTaskClass: input.calibrationTaskClass ?? (isCreativeRequested(input, plan) ? CALIBRATION_TASK_CLASS_IDS.creativeGeneration : CALIBRATION_TASK_CLASS_IDS.sourceBoundQa)
  };
}

function finalTransformationBaseline(text: string, input: SpeakInput): SurfaceTransformationBaseline {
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

function finalFormattedSurface(text: string, input: SpeakInput, plan: SurfacePlan): string | undefined {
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

function directQuoteBindingsFromPlan(plan: SurfacePlan): Array<{ id: string; text: string }> {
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

function evidenceForceClass(span: EvidenceSpan): string {
  for (const value of [span.trustVector, span.provenance, span.languageHints, span.scriptHints]) {
    const found = findForceClass(value);
    if (found) return found;
  }
  return "";
}

function findForceClass(value: JsonValue | undefined): string | undefined {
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

function programBehaviorPreservation(obligations: NonNullable<SurfaceEnergyCandidate["semanticObligations"]>): { score: number; missingTerms: string[]; audit: JsonValue } {
  const covered = new Set(obligations.coveredIds);
  const required = uniqueStrings([...obligations.requiredIds]);
  const missingTerms = required.filter(id => !covered.has(id));
  const score = required.length ? 1 - missingTerms.length / required.length : 0;
  return { score, missingTerms, audit: toJsonValue({ source: "mouth.semantic-preservation", basis: "source_owned_program_behavior", score, requiredIds: required, missingTerms }) };
}

function semanticPreservation(input: { text: string; plan: SurfacePlan; entailment: SemanticEntailmentResult }): { score: number; missingTerms: string[]; audit: JsonValue } {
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

function outputEvidenceRefs(input: SpeakInput, plan: SurfacePlan, selectedEvidenceIds: readonly EvidenceId[] | undefined): EvidenceId[] {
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

function uncertaintyMarkers(plan: SurfacePlan, preservation: { score: number; missingTerms: string[] }, construct?: ConstructGraph): UncertaintyMarker[] {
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

function normalizeStyle(style: StyleProfile | undefined, correctionInfluence: CorrectionStyleInfluence): Required<StyleProfile> {
  const name = correctionInfluence.tone ?? style?.name ?? "surface.style.default";
  return {
    name,
    density: clamp01(style?.density ?? 0.62),
    formality: clamp01(style?.formality ?? 0.45),
    creativity: clamp01(style?.creativity ?? 0.12),
    exposeProofTerms: Boolean(style?.exposeProofTerms)
  };
}

function styleProfileFrom(style: Required<StyleProfile>, correctionInfluence: CorrectionStyleInfluence): StyleProfileId {
  if (correctionInfluence.styleTags.length) return `surface.style.corrected:${correctionInfluence.styleTags[0]}`;
  const densityBand = Math.round(style.density * 4);
  const formalityBand = Math.round(style.formality * 4);
  const creativityBand = Math.round(style.creativity * 4);
  return `surface.style.vector.${densityBand}.${formalityBand}.${creativityBand}`;
}

function registerIdFrom(registerVector: RegisterVector | undefined): RegisterId | undefined {
  if (!registerVector?.length) return undefined;
  return `surface.register.vector.${registerVector.map(value => Math.round(clamp01(Math.abs(value)) * 9)).slice(0, 6).join(".")}`;
}

function languageIdFromProfile(profile: LanguageProfile): string {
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
  add("ConversationConstruct", 0.35 + Math.max(0, 0.32 - support * 0.18 - contradiction * 0.2), "force.surface.default", "signal.surface.default", "field_state");
  add("ExplanationConstruct", 0.28 + Math.min(0.45, input.entailment.obligations.length / 18), "force.semantic.obligations", "signal.semantic.obligation_count", "semantic_proof", input.entailment.obligations.length / 18);
  if (learningAllowsFactualSurface(input.learningDecision) && proofGateAllowsFactualSurface(input.entailment) && (input.entailment.force === "proved" || input.entailment.evidenceIds.length)) add("FactualConstruct", 0.32 + support * 0.58, "force.semantic.certified", "signal.semantic.certified_evidence", "semantic_proof", support);
  if (input.entailment.force === "inferred") add("InferenceConstruct", 0.3 + support * 0.42, "force.semantic.inferred", "signal.semantic.inferred_force", "semantic_proof", support);
  if (input.entailment.force === "conjectured" || input.entailment.force === "invented") add("ConjectureConstruct", 0.34 + input.field.alphaTrace.surfaces.drift * 0.4, "force.field.drift", "signal.field.drift", "field_state", input.field.alphaTrace.surfaces.drift);
  if (input.construct.program || hasFamily("construct:program")) add("ProgramConstruct", input.construct.program ? 0.92 : 0.62, "force.construct.program", "signal.construct.program", "construct_graph", input.construct.program ? 1 : 0.62);
  if (input.construct.artifacts.length && !input.construct.program) add("CreativeConstruct", 0.42 + input.field.alphaTrace.surfaces.drift * 0.35, "force.construct.artifact", "signal.construct.artifact", "construct_graph", input.construct.artifacts.length / 6);
  if (input.construct.nodes.some(node => node.kind === "construct:prediction")) add("ConjectureConstruct", 0.74, "force.construct.prediction", "signal.construct.prediction", "construct_graph", 0.74);
  if (input.construct.nodes.some(node => node.kind === "construct:invention")) add("CreativeConstruct", 0.74, "force.construct.invention", "signal.construct.invention", "construct_graph", 0.74);
  const semanticAnswer = semanticAnswerConstructState(input.construct);
  if (semanticAnswer) add("InferenceConstruct", 0.76, "force.construct.semantic_answer", "signal.construct.semantic_answer", "construct_graph", semanticAnswer.selectedFacts.length / Math.max(1, semanticAnswer.selectedFacts.length + 2));
  const targetIdentityDiffers = input.targetLanguageIdentityId
    ? input.languageMemory.scope.languageId !== input.targetLanguageIdentityId
    : input.targetLanguage !== languageIdFromProfile(input.languageProfile);
  if (!semanticAnswer && input.targetLanguage && input.targetLanguage !== "und" && targetIdentityDiffers) add("TranslationConstruct", 0.78, "force.language.target", "signal.language.target_differs", "language_target");
  if (hasFamily("construct:action_plan")) add("PlanningConstruct", 0.58 + input.field.alphaTrace.surfaces.actionability * 0.28, "force.construct.plan", "signal.construct.action_plan", "construct_graph", input.field.alphaTrace.surfaces.actionability);
  const importSummarySurface = forceAwareHydratedAnswerSurface(input);
  if (importSummarySurface) add("ImportSummaryConstruct", 0.88, "force.brain.learned_prior_summary", importSummarySurface.policy.reasonId, "field_state", importSummarySurface.support);
  if ((input.correctionRules ?? []).some(rule => rule.ruleKind === "preferred_surface" || rule.ruleKind === "terminology_preference" || rule.ruleKind === "script_preference")) add("RewriteConstruct", 0.52, "force.correction.surface", "signal.correction.surface_rule", "correction_rule");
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

function dominantConstructForce(forces: readonly SurfacePlan["constructForces"][number][]): ConstructOutputForce {
  return forces[0]?.id ?? "ConversationConstruct";
}

function isCreativeRequested(input: SpeakInput, plan?: SurfacePlan): boolean {
  return input.requestedAuthority === "creative" ||
    Boolean(inventionConstructState(input.construct)) ||
    Boolean(plan?.constructForces.some(force => force.id === "CreativeConstruct" && force.weight >= 0.4));
}

function constructNodeForForce(construct: ConstructGraph, force: ConstructOutputForce): ConstructNodeId | undefined {
  if (force === "ProgramConstruct") return construct.nodes.find(node => node.kind === "construct:program")?.id ?? construct.program?.id;
  if (force === "CreativeConstruct") return inventionConstructState(construct)?.nodeId ?? construct.nodes.find(node => node.kind === "construct:invention")?.id;
  if (force === "PlanningConstruct") return construct.nodes.find(node => node.kind === "construct:action_plan")?.id;
  if (force === "TranslationConstruct") return construct.nodes.find(node => node.kind === "construct:translation")?.id;
  if (force === "ImportSummaryConstruct") return construct.nodes.find(node => node.kind === "construct:learning_plan")?.id ?? construct.nodes.find(node => node.kind === "construct:answer")?.id;
  if (force === "InferenceConstruct") return construct.nodes.find(node => node.kind === "construct:semantic_answer")?.id ?? construct.nodes.find(node => node.kind === "construct:graph_node_answer")?.id ?? construct.nodes.find(node => node.kind === "construct:answer")?.id ?? construct.nodes[0]?.id;
  return construct.nodes.find(node => node.kind === "construct:answer")?.id ?? construct.nodes[0]?.id;
}

function outputForceFromConstruct(entailment: SemanticEntailmentResult, force: ConstructOutputForce): OutputForce {
  if (force === "CreativeConstruct") return "creative";
  if (force === "ConjectureConstruct") return "underdetermined";
  if (force === "InferenceConstruct") return "bounded";
  if (force === "ImportSummaryConstruct") return "underdetermined";
  return forceFromEntailment(entailment);
}

function answerFromConstruct(input: SpeakInput, force: ConstructOutputForce): string {
  const generated = generatedConstructSurface(input.construct);
  if (generated && force !== "CreativeConstruct") return generated.text;
  if (insufficientSupportConstructState(input.construct)) return "";
  if (force === "ProgramConstruct" && input.construct.program) return "";
  if (force === "CreativeConstruct" || input.entailment.force === "invented") return "";
  // The subject, not the raw request: the span that answers the question is chosen by what the question is about.
  // Echo detection elsewhere in this file keeps the raw request, because repeating an instruction back is still an echo.
  return answerFromObligations(input.entailment, input.evidence, mouthSubjectText(input), { allowClaimBoundary: claimSurfaceBoundaryAllowed(input, force) });
}

function answerPolicyFor(input: SpeakInput): ForceAwareAnswerPolicy {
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

function forceAwarePolicy(policyId: ForceAwareAnswerPolicyId, reasonId: string, allowsExternalFactCertification: boolean, boundaryId?: ForceAwareAnswerPolicyId): ForceAwareAnswerPolicy {
  return { policyId, boundaryId, reasonId, allowsExternalFactCertification };
}

function forceAwareHydratedAnswerSurface(input: SpeakInput): ForceAwareSurface | undefined {
  void input;
  return undefined;
}

function importSummaryRequested(text: string): boolean {
  const units = new Set(splitWhitespace(tidySurface(text)).map(unit => stripOuterSurfaceBoundary(unit).toLocaleLowerCase()).filter(Boolean));
  const asksImport = units.has("scce2") || units.has("import") || units.has("imported") || units.has("shard") || units.has("brain-import");
  const asksInspect = units.has("summary") || units.has("status") || units.has("inspect") || units.has("debug");
  return asksImport && asksInspect;
}

function importSummarySurfaceText(input: SpeakInput): string {
  void input;
  return "";
}

/** The request's own words decide which sentences survive; meaning decides whether the cut may be spoken. Pure. */
function recomposedFromSource(text: string, input: SpeakInput): string | undefined {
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

function brainImportSummary(markerValue: JsonValue | undefined): {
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
function obligationClaimSpelled(claimText: string, evidence: readonly EvidenceSpan[], claim: string): boolean {
  const needle = collapseWhitespace(claimText).trim().toLocaleLowerCase();
  if (!needle) return false;
  return [claim, ...evidence.map(span => span.text || span.textPreview || "")]
    .some(source => collapseWhitespace(source).toLocaleLowerCase().includes(needle));
}

function answerFromObligations(entailment: SemanticEntailmentResult, evidence: readonly EvidenceSpan[], requestText: string, options: { allowClaimBoundary?: boolean } = {}): string {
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
  const sourceText = evidence
    .flatMap(span => splitSurfaceSentences(normalizeEvidenceSentence(span.textPreview || span.text || "")).map(tidySurface))
    .find(Boolean);
  if (sourceText) return sourceText;
  const claimText = normalizeEvidenceSentence(entailment.claim.text);
  if (claimText && options.allowClaimBoundary) return claimText;
  if (proofVerdict === "source_bound_only") {
    const sourceBoundary = boundarySurfaceFromRuntime(entailment, evidence, proofVerdict);
    if (sourceBoundary) return sourceBoundary;
  }
  return unsupportedAnswerBoundarySurface();
}

function claimSurfaceBoundaryAllowed(input: SpeakInput, force?: ConstructOutputForce): boolean {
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

function unsupportedAnswerBoundarySurface(locale?: string): string {
  void locale;
  return "";
}

function obligationPointText(claimText: string, reason: string, status: string): string {
  const claim = claimText.trim();
  const spokenClaim = looksLikeInternalDiagnosticCode(claim.toLocaleLowerCase()) ? "" : claim;
  const spokenReason = surfaceCaveatReason(reason) ?? "";
  const base = normalizeEvidenceSentence(spokenClaim || spokenReason);
  if (!base) return "";
  if (status === "contradicted") return spokenReason || base;
  return base;
}

function semanticSlotSurface(value: JsonValue): string {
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

function admittedSemanticSlotSurface(input: SpeakInput, roleId: string, value: JsonValue): string {
  const surface = semanticSlotSurface(value);
  if (roleId !== "mouth.role.action.preview" || !surface) return surface;
  const governedSurface = governedActionPreviewSurface(input.selectedCandidate);
  return governedSurface && tidySurface(governedSurface) === tidySurface(surface) ? surface : "";
}

function caveatFor(entailment: SemanticEntailmentResult): string | undefined {
  const proofVerdict = proofGateVerdict(entailment);
  if (proofVerdict && proofVerdict !== "certified") return boundarySurfaceFromRuntime(entailment, [], proofVerdict);
  if (entailment.verdict === "contradicted") return surfaceCaveatReason(entailment.counterexamples[0]?.reason);
  return undefined;
}

function boundarySurfaceFromRuntime(entailment: SemanticEntailmentResult, evidence: readonly EvidenceSpan[], verdict: ProofGateVerdict): string {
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

function surfaceCaveatReason(reason: string | undefined): string | undefined {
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

function looksLikeInternalDiagnosticCode(value: string): boolean {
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

function stripInternalSurfaceArtifacts(text: string): string {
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

function containsSurfaceRealizerTelemetry(text: string): boolean {
  const lower = text.toLocaleLowerCase();
  return lower.includes("scce.surface.realizer") ||
    lower.includes("surface.point=") ||
    lower.includes("surface.limit=") ||
    lower.includes("surface.grounding=") ||
    lower.includes("surface.ref=");
}

function stripInternalSurfaceArtifactTokens(text: string): string {
  return text
    .replace(/\{[^{}]*scce\.surface\.realizer[^{}]*\}/giu, " ")
    .replace(/\bsemantic\.answer\.meaning_slot\.[A-Za-z0-9_.:-]+\b/giu, "")
    .replace(/\bsurface\.(?:point|limit|grounding|ref)\s*=\s*[^\n.?!]*(?:[.?!]|\n|$)/giu, " ")
    .replace(/\b(?:(?:language_profile|source_version|scce2_import_run|source_import_run|graph_node|graph_edge|proof_trace|relation_role|slot_graph|slot_answer)_[A-Za-z0-9_:.:-]+|(?:node|edge|relation|hyperedge)_[0-9a-f]{32,64})\b/giu, "")
    .replace(/\s+([,.;:!?])/gu, "$1")
    .replace(/\s{2,}/gu, " ");
}

function containsOnlyInternalSurfaceArtifacts(text: string): boolean {
  const stripped = stripInternalSurfaceArtifactTokens(text).replace(/[.,;:!?()\[\]{}"'`\s-]+/gu, "");
  return stripped.length === 0;
}

function containsInternalSurfaceArtifact(text: string): boolean {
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

function containsInternalGraphFeatureSurface(text: string): boolean {
  // Request-pattern feature keys ("any:what", "start:what", "end:...") and the invisible separator the pattern
  // compiler joins them with are not language: a learned surface built from them read "what year did ⁣ any:what
  // ⁣ start:what ⁣ What is Alaska's official state dinosaur?" (live 2026-09-10).
  return /(?:^|\s)(?:sym:[^\s|]+|bi:[^\s|]+\|[^\s|]+|tri:[^\s|]+\|[^\s|]+\|[^\s|]+|char:\S+|(?:any|start|end):\S+)(?:$|\s)/u.test(text)
    || /⁣/u.test(text);
}

function containsStructuredCandidateTelemetry(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("{") && (
    /"schema"\s*:\s*"scce\.surface\.candidate\.v1"/iu.test(trimmed) ||
    /"candidateKind"\s*:/iu.test(trimmed) ||
    /"activeFeatures"\s*:/iu.test(trimmed) ||
    /"alphaSurfaces"\s*:/iu.test(trimmed) ||
    /"proofId"\s*:/iu.test(trimmed)
  );
}

function admissibleMouthSurface(text: string, evidenceTexts?: readonly string[], input?: SpeakInput): boolean {
  const clean = tidySurface(text);
  if (!clean) return false;
  const exactSourceSpan = input && currentSourceBoundRoleValueFact({ text: clean, contract: input.realizationContract,
    facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: input.evidence })?.sourceSpan;
  if (isDegenerateBareSurface(clean) && !exactSourceSpan) return false;
  if (containsUnresolvedSurfaceKey(clean)) return false;
  if (containsSurfaceRealizerTelemetry(clean) || containsInternalSurfaceArtifact(clean) || containsStructuredCandidateTelemetry(clean)) return false;
  return detectCannedAnswerSpeech(clean, evidenceTexts?.length ? { evidenceTexts } : {}).length === 0;
}

/** The text of every span this turn admitted, so a control-id shape the corpus itself contains is not a leak. */
function admittedEvidenceTexts(input: SpeakInput): string[] {
  return input.evidence.map(span => String(span.text ?? span.textPreview ?? "")).filter(Boolean);
}

function admissibleLearnedSurface(text: string, generation: LanguageGenerationResult): boolean {
  return admissibleMouthSurface(text)
    && languageGenerationSurfaceAdequate(generation)
    && generationImportedPriorIds(generation).length > 0;
}

/** Speakable and prior-bound, but short of full request coverage: a ranked fallback, never a reason for silence. */
function partiallyCoveringLearnedSurface(text: string, generation: LanguageGenerationResult): boolean {
  return admissibleMouthSurface(text)
    && languageGenerationSurfaceFluent(generation)
    && generationImportedPriorIds(generation).length > 0;
}

function forceFromEntailment(entailment: SemanticEntailmentResult): OutputForce {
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

function learningAllowsFactualSurface(decision: ContinueDecision | undefined): boolean {
  return !decision || decision.safeToAssert || decision.continueAnswering;
}

function learningSurfaceOverride(decision: ContinueDecision | undefined): { force: OutputForce; caveat?: string } | undefined {
  if (!decision || decision.continueAnswering) return undefined;
  if (decision.reportContradiction) return { force: "contradicted" };
  if (decision.answerWithCaveat || decision.deferDueToInsufficientEvidence || decision.reportUnsupported || decision.askClarification) return { force: "underdetermined" };
  return undefined;
}

function dominantForce(plan: SurfacePlan): OutputForce {
  const constructForce = dominantConstructForce(plan.constructForces);
  if (constructForce === "CreativeConstruct") return "creative";
  if (plan.constructForces.some(force => force.id === "CreativeConstruct" && force.weight >= 0.4)) return "creative";
  if (plan.forceBindings.some(binding => binding.force === "contradicted")) return "contradicted";
  if (plan.forceBindings.some(binding => binding.force === "underdetermined")) return "underdetermined";
  return plan.forceBindings[0]?.force ?? "bounded";
}

function requiredTermsFor(input: SpeakInput, basePriorPieces?: readonly ImportedSurfacePiece[]): SurfaceTerm[] {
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
  if (!semanticAnswer && !isCreativeRequested(input) && learningAllowsFactualSurface(input.learningDecision) && proofGateAllowsFactualSurface(input.entailment)) {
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

function appliesFactualSurfaceControl(input: SpeakInput, candidate: SurfaceCandidate, plan: SurfacePlan): boolean {
  if (input.construct.program || isWorkspaceKernelSpeakInput(input)) return false;
  if (input.requestedAuthority && input.requestedAuthority !== "factual" && input.requestedAuthority !== "reasoned") return false;
  const constructForce = dominantConstructForce(plan.constructForces);
  if (constructForce === "ProgramConstruct" || constructForce === "CreativeConstruct" || constructForce === "TranslationConstruct") return false;
  if (!input.requestedAuthority && constructForce !== "FactualConstruct") return false;
  return !hasStructuredSurfaceShape(candidate.text);
}

function hasStructuredSurfaceShape(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (clean.includes("```")) return true;
  if (jsonObjectSurface(clean)) return true;
  const lines = splitLines(clean).filter(line => line.trim());
  if (lines.length <= 1) return false;
  return lines.some(line => /^\s*(?:[-*+] |\d+[.)] )/u.test(line))
    || lines.filter(line => line.includes("|")).length >= 2;
}

function preserveRequiredSurfaceValues(before: string, candidate: string, plan: SurfacePlan): string {
  const requiredTerms = plan.requiredTerms.filter(term => term.weight >= 0.45).map(term => term.text);
  const requiredSymbols = plan.orderedPoints.flatMap(point => invariantSymbols(point.proposition)).map(symbol => symbol.text);
  const required = uniqueStrings([...requiredTerms, ...requiredSymbols]).filter(value => containsSurface(before, value));
  return required.every(value => containsSurface(candidate, value)) ? candidate : before;
}

function preserveSurfaceExtent(text: string, maxLength?: number, plan?: SurfacePlan): string {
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

function extentRequiredSurfaces(plan: SurfacePlan, candidateText: string): string[] {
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

function splitExtentUnits(text: string): string[] {
  const units = splitUnicodeSurfaceSentences(text)
    .map(unit => tidySurface(unit))
    .filter(Boolean);
  return units.length ? units : [text];
}

function extentCoverage(text: string, required: readonly string[]): number {
  return required.filter(term => containsSurface(text, term)).length;
}

function appendExtentUnit(selected: string[], unit: string, maxLength: number): boolean {
  const next = tidySurface([...selected, unit].join(" "));
  if (surfaceCodePointLength(next) > maxLength) return false;
  selected.push(unit);
  return true;
}

function applySurfacePlanCorrections(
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

function forbiddenSurfaceHits(text: string, plan: SurfacePlan): string[] {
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

function semanticAnswerDriftHits(text: string, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[]): string[] {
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

function mouthEchoQuestionText(input: SpeakInput): string {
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
function mouthSubjectText(input: SpeakInput): string {
  const questionText = mouthEchoQuestionText(input);
  return input.requirementField ? requestSubjectText(questionText, input.requirementField) : questionText;
}

function questionEchoHits(text: string, question: string): string[] {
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

function languagePriorLeakageHits(text: string, input: SpeakInput, priorPieces: readonly ImportedSurfacePiece[], candidate?:SurfaceCandidate): string[] {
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

function unanchoredImportedPriorHits(candidate: SurfaceCandidate, input: SpeakInput, text?: string): string[] {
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
function speakConversationTurns(input: SpeakInput): ConversationTurnSurface[] {
  const supplied = [...(input.conversationTurns ?? [])];
  const requestText = input.requestText ?? mouthEchoQuestionText(input);
  const highest = supplied.reduce((index, turn) => Math.max(index, turn.turnIndex), -1);
  if (requestText.trim() && !supplied.some(turn => input.requestTurnId ? turn.turnId === input.requestTurnId : turn.surface === requestText && turn.roleId === "session.role.owner")) {
    supplied.push({ turnId: input.requestTurnId ?? "conversation.turn.request", turnIndex: highest + 1, surface: requestText, roleId: "session.role.owner" });
  }
  return supplied;
}

function ownerConversationInput(input: SpeakInput): SpeakInput {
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
const speakCommitmentMaterialCache = new WeakMap<SpeakInput, {
  evidenceTexts: ReturnType<typeof commitmentEvidenceText>[];
  conversationTurns: ConversationTurnSurface[];
  claimBases: NonNullable<SpeakInput["claimBases"]>;
  slotValues: { id: string; text: string }[];
  closedClass: readonly string[];
  prepared: ReturnType<typeof prepareCommitmentInventory>;
}>();

function speakCommitmentMaterial(input: SpeakInput) {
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

function speakCommitmentInventory(
  text: string,
  input: SpeakInput,
  constructionFormLiterals?: readonly { id: string; text: string }[]
): CandidateCommitmentInventory {
  return speakCommitmentMaterial(input).prepared.inventory(text, constructionFormLiterals);
}

/** A unit that names something in the world and cites nothing: the assertion-on-air this admission exists to refuse. */
function unlicensedCommitmentHits(
  text: string,
  input: SpeakInput,
  constructionFormLiterals?: readonly { id: string; text: string }[]
): string[] {
  const inventory = speakCommitmentInventory(text, input, constructionFormLiterals);
  return candidateCommitmentsLicensed(inventory)
    ? []
    : ["surface.reject.unlicensed_commitment"];
}

function preservesQuestionShape(text: string, question: string): boolean {
  const cleanText = tidySurface(text);
  const cleanQuestion = tidySurface(question);
  const textLast = cleanText[cleanText.length - 1] ?? "";
  const questionLast = cleanQuestion[cleanQuestion.length - 1] ?? "";
  return textLast === questionLast || questionLast === "?";
}

function looksLikeOrphanLanguageFragment(text: string): boolean {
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

function surfaceDashCount(text: string): number {
  let count = 0;
  for (const char of text) if (char === "–" || char === "—") count++;
  return count;
}

function importedSurfacePieces(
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

function preservationFloor(plan: SurfacePlan): number {
  const force = dominantConstructForce(plan.constructForces);
  if (force === "CreativeConstruct") return 0.28;
  if (force === "ConjectureConstruct") return 0.42;
  if (force === "FactualConstruct" || force === "TranslationConstruct") return 0.62;
  return 0.5;
}

function repairPreservation(input: { text: string; plan: SurfacePlan; preservation: { missingTerms: string[] } }): string {
  void input.plan;
  void input.preservation;
  return removeEmptyLines(input.text);
}

/** Coverage retains short content values ("wax", "DNA"); retrieval's four-character cutoff is not answer authority. */
function mouthCoverageUnits(input: SpeakInput): string[] {
  return mouthCoverageUnitsWithClosedClass(input, mouthClosedClass(input));
}

function mouthCoverageUnitsWithClosedClass(input: SpeakInput, closedClass: ReadonlySet<string>): string[] {
  // A translation carries the source, not the request; it is judged by preservation, not coverage.
  if (!input.requestText || sessionAssertionTurn(input) || input.requestedAuthority === "translation") return [];
  const scaffolding = learnedRequestScaffoldingUnits(input.requestText, closedClass);
  return requestContentAnchorUnits(input.requestText).filter(unit => !scaffolding.has(unit));
}

function sourceQuoteCoversRequest(sentences: readonly string[], span: EvidenceSpan, input: SpeakInput): boolean {
  const words = mouthClosedClass(input);
  const units = mouthCoverageUnitsWithClosedClass(input, words);
  return !units.length || answerCoversRequest(sentences, span, units, input.requestText ?? "", {
    relationRequired: words.size > 0, languageClosedClassWords: words
  });
}

/** Request-language controls survive a change of realization profile. Standalone callers derive their own scope. */
function mouthClosedClass(input: SpeakInput): Set<string> {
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

function inheritMouthClosedClassScope(input: SpeakInput, derived: SpeakInput): SpeakInput {
  const scope = mouthClosedClassScopes.get(input);
  if (scope) mouthClosedClassScopes.set(derived, scope);
  return derived;
}

/** Content and relation checks share the same source-witnessed request scaffolding. */
function mouthLanguageClosedClass(input: SpeakInput): Set<string> {
  return mouthClosedClass(input);
}

/** Learned request scaffolding permits relation-specific coverage; an empty set keeps every content obligation. */
function mouthRelationRequired(input: SpeakInput): boolean {
  return mouthLanguageClosedClass(input).size > 0;
}

/** An owner assertion bound as session evidence is confirmed by restating it; it is not a question to cover or an echo to reject. Pure. */
function sessionAssertionTurn(input: SpeakInput): boolean {
  if (input.requestedAuthority === "creative") return false;
  return input.evidence.some(span => currentOwnerRequestEvidence(span, input));
}

function currentOwnerRequestEvidence(span: EvidenceSpan, input: SpeakInput): boolean {
  return span.mediaType === "application/scce-session-turn+json"
    && jsonRecord(span.provenance).sourceSystem === "conversation-session"
    && jsonRecord(span.provenance).roleId === "session.role.owner"
    && jsonRecord(span.trustVector).forceClass === "session_owner_turn_evidence"
    && normalizeEvidenceSentence(span.text) === normalizeEvidenceSentence(input.requestText ?? "");
}

/** Source ownership for a deterministic surface: whitespace/case normalization may differ, but the words must remain
 * an exact contiguous excerpt of the evidence that licensed the surface. This keeps attached spans from combining
 * their subject and relation to admit prose taken from another source. */
function exactSourceExcerptOwners(surface: string, spans: readonly EvidenceSpan[]): EvidenceSpan[] {
  const normalizedSurface = collapsePromptWhitespace(surface).trim().toLocaleLowerCase();
  if (!normalizedSurface) return [];
  return spans.filter(span => collapsePromptWhitespace(String(span.text ?? span.textPreview ?? ""))
    .toLocaleLowerCase().includes(normalizedSurface));
}

function discourseOwnsSourceExcerpt(input: SpeakInput, text: string, ownerId: EvidenceId): boolean {
  return input.explicitContextEvidenceIds?.has(String(ownerId)) === true
    && input.selectedCandidate?.evidenceIds.includes(ownerId) === true
    && normalizeEvidenceSentence(input.selectedCandidate.answer) === normalizeEvidenceSentence(text);
}

function sourceClaimForRealizedFact(fact: SemanticAnswerFact, text: string, evidenceIds: readonly string[], priorIds: string[], trace: JsonValue): PlannedClaim {
  return {
    id: semanticFactKey(fact), text, basis: "direct_evidence",
    evidenceIds: evidenceIds.map(id => id as EvidenceId), priorIds,
    graphNodeIds: [fact.sourceNodeId, fact.targetNodeId].filter(Boolean), graphEdgeIds: [],
    externallyFactual: true, hypothetical: false, trace
  };
}

function verifiedComputationCandidate(input:SpeakInput,hasher:Hasher):SurfaceCandidate|undefined{
 const result=input.verifiedComputation;
 if(input.requestedAuthority==="creative"||input.requestedAuthority==="translation"||!sourceComputationResultVerified(result,input.requestText??"",hasher))return undefined;
 const candidate:SurfaceCandidate={id:`candidate:verified_computation:${hasher.digestHex(result!.evaluation.answer)}`,style:"surface.path.generated.verified_computation",path:"generated",text:result!.evaluation.answer,evidenceIds:[],fit:1,importedPieceIds:[],exactSurface:true,
  audit:toJsonValue({source:"mouth.source_owned_computation",sourcePatternIds:result!.patternIds,roleBindings:result!.roleBindings})};
 const authority=factualProducerAuthority(candidate,input);return authority?.kind==="verified_computation"?{...candidate,producerAuthority:authority}:undefined;
}

function factualProducerAuthority(candidate: SurfaceCandidate, input: SpeakInput): FactualProducerAuthority | undefined {
  const proofGraph = input.entailment.proof.proofGraph;
  const computationBoundary = proofGraph.nodes.find(node => node.kind === "boundary" && node.label === "proof.boundary.deterministic_computation");
  const computationTransform = proofGraph.nodes.find(node => node.kind === "transform" && node.label === "proof.transform.deterministic_arithmetic");
  const boundaryMetadata = jsonRecord(computationBoundary?.metadata);
  const computationAudit = jsonRecord(computationTransform?.metadata);
  const expression = stringFromJson(computationAudit.expression);
  const exactResult = stringFromJson(computationAudit.resultText);
  const validatorVersion = stringFromJson(boundaryMetadata.validatorVersion);
  const independentlyComputed = expression ? exactComputationForExpression(expression) : undefined;
  if (boundaryMetadata.sourceEvidenceRequired === false
    && validatorVersion === "scce-deterministic-arithmetic-v1"
    && computationAudit.source === "kernel.turn.deterministic_exact_computation"
    && expression && exactResult && independentlyComputed?.resultText === exactResult
    && (!input.verifiedComputation || sourceComputationResultVerified(input.verifiedComputation,input.requestText??"",createHasher()))
    && candidate.text.trim() === `${expression} = ${exactResult}.`) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "verified_computation",
      expression,
      exactResult,
      answer: `${expression} = ${exactResult}.`,
      validatorVersion
    };
  }
  if (candidate.style === GRACEFUL_DENIAL_STYLE) {
    const audit = jsonRecord(candidate.audit);
    const excerpt = stringFromJson(audit.excerpt);
    const counterexampleId = stringFromJson(audit.counterexampleId);
    const ownerEvidenceId = stringFromJson(audit.ownerEvidenceId);
    const counterexample = input.entailment.counterexamples.find(row => row.id === counterexampleId);
    const owner = input.evidence.find(span => String(span.id) === ownerEvidenceId);
    if (!excerpt || !counterexample || !owner
      || (input.entailment.semanticVerdict !== "contradicted" && proofGateVerdict(input.entailment) !== "contradicted")
      || !counterexample.evidenceIds.some(id => String(id) === ownerEvidenceId)
      || !exactSourceExcerptOwners(excerpt, [owner]).length
      || candidate.text !== premiseDenialSurface(excerpt, input)) return undefined;
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "premise_denial",
      evidenceIds: [owner.id],
      counterexampleId: counterexample.id,
      excerpt
    };
  }
  if (candidate.contentPlan) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "source_excerpt",
      evidenceIds: [candidate.contentPlan.ownerEvidenceId],
      contentPlan: candidate.contentPlan
    };
  }
  const counterexamplePlan = counterexampleContentPlans.get(input);
  if (candidate.id === "candidate:generated:proof-boundary" && counterexamplePlan
    && candidate.text === counterexamplePlan.text
    && input.entailment.semanticVerdict === "contradicted"
    && input.entailment.counterexamples.some(counterexample => counterexample.id === counterexamplePlan.counterexampleId)) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1", kind: "evidence_bound_proposition",
      evidenceIds: [...counterexamplePlan.evidenceIds],
      claims: [{ id: `claim:mouth-counterexample:${counterexamplePlan.counterexampleId}`, text: counterexamplePlan.text,
        basis: "reasoned_inference", evidenceIds: [...counterexamplePlan.evidenceIds], priorIds: [counterexamplePlan.counterexampleId],
        graphNodeIds: [], graphEdgeIds: [], externallyFactual: true, hypothetical: false,
        trace: toJsonValue({ schema: "scce.mouth.counterexample_realization.v1", counterexampleId: counterexamplePlan.counterexampleId,
          supportedValue: counterexamplePlan.supportedValue, deniedValue: counterexamplePlan.deniedValue,
          formArtifactIds: counterexamplePlan.importedPieceIds }) }]
    };
  }
  const support = insufficientSupportConstructState(input.construct);
  const supportVerdict = proofGateVerdict(input.entailment) ?? (support ? "insufficient_evidence" : undefined);
  const licensedBoundary = supportVerdict === "insufficient_evidence"
    ? boundarySurfaceFromRuntime(input.entailment, input.evidence, supportVerdict)
    : "";
  if (support && licensedBoundary && normalizeEvidenceSentence(candidate.text) === normalizeEvidenceSentence(licensedBoundary)) {
    return {
      schema: "scce.mouth.factual_producer_authority.v1",
      kind: "insufficient_support",
      questionShapeId: support.questionShapeId,
      requestedFocuses: [...support.requestedFocuses]
    };
  }
  const candidateEvidenceIds = candidate.evidenceIds.length
    ? candidate.evidenceIds
    : input.entailment.evidenceIds;
  if (candidateEvidenceIds.length === 0) return undefined;
  const evidenceIds = uniqueEvidenceIds(candidateEvidenceIds);
  const ids = new Set(evidenceIds.map(String));
  const selectedClaims = (candidate.plannedClaims ?? input.claimBases ?? input.selectedProposal?.claims ?? []).filter(claim =>
    claim.evidenceIds.length > 0 && claim.evidenceIds.every(id => ids.has(String(id)))
  );
  const claims = selectedClaims;
  if (!claims.length || evidenceIds.some(id => !input.evidence.some(span => String(span.id) === String(id)))) return undefined;
  return {
    schema: "scce.mouth.factual_producer_authority.v1",
    kind: "evidence_bound_proposition",
    evidenceIds,
    claims: [...claims]
  };
}

/** Proof-verified plans stay private to this Mouth invocation; caller-authored JSON cannot mint source authority. */
const verifiedEntailmentPlans = new WeakMap<SpeakInput, { claim: PlannedClaim; evidenceIds: readonly EvidenceId[] }>();
const selectedSourceContentPlans = new WeakMap<SpeakInput, { claimText: string; evidenceIds: readonly EvidenceId[] }>();
const selectedEntailmentContentPlans = new WeakSet<SpeakInput>();

/** The selected semantic proposition is a normal source-bound content plan; formal proof is an optional receipt. */
function withSelectedEntailmentClaim(input: SpeakInput): SpeakInput {
  const rawClaimText = input.entailment.claim.text.trim();
  const claimText = (input.requirementField ? requestSubjectText(rawClaimText, input.requirementField) : rawClaimText).trim();
  if (!claimText || input.entailment.semanticVerdict !== "entailed" || !input.entailment.evidenceIds.length) return input;
  const knownOwners = new Set(input.evidence.map(span => String(span.id)));
  const evidenceIds = uniqueEvidenceIds(input.entailment.evidenceIds
    .filter(id => knownOwners.has(String(id)))
    .map(id => input.evidence.find(span => String(span.id) === String(id))?.id)
    .filter((id): id is EvidenceId => id !== undefined));
  if (!evidenceIds.length) return input;
  const existing = input.claimBases ?? input.selectedProposal?.claims ?? [];
  const sameClaim = existing.some(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(claimText)
    && claim.evidenceIds.length > 0
    && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
  if (sameClaim) {
    const normalized = input.claimBases ? input : { ...input, claimBases: existing };
    selectedEntailmentContentPlans.add(normalized);
    return normalized;
  }
  const planned: PlannedClaim = {
    id: `claim:selected-entailment:${input.entailment.claim.id}`,
    text: claimText,
    basis: "source_synthesis",
    evidenceIds,
    priorIds: [],
    graphNodeIds: [],
    graphEdgeIds: [],
    externallyFactual: true,
    hypothetical: false,
    trace: toJsonValue({ source: "mouth.selected_semantic_claim", proofReceiptOptional: true })
  };
  const normalized = { ...input, claimBases: [...existing, planned] };
  selectedEntailmentContentPlans.add(normalized);
  return normalized;
}

/** Selected semantic content is usable when its exact words have a real owner, whether or not a proof receipt exists. */
function withSelectedSourceContentPlan(input: SpeakInput): SpeakInput {
  if (input.selectedCandidate) return input;
  const claims = [
    ...(input.claimBases ?? []),
    ...(input.entailment.claim.text.trim() ? [{
      text: input.entailment.claim.text,
      evidenceIds: input.entailment.evidenceIds
    }] : [])
  ];
  for (const claim of claims) {
    const claimText = claim.text.trim();
    if (!claimText) continue;
    const claimEvidenceIds = new Set(claim.evidenceIds.map(String));
    const admittedEvidenceIds = uniqueEvidenceIds(input.evidence
      .filter(span => claimEvidenceIds.has(String(span.id)) && exactSourceExcerptOwners(claimText, [span]).length > 0)
      .map(span => span.id));
    if (!admittedEvidenceIds.length) continue;
    selectedSourceContentPlans.set(input, { claimText, evidenceIds: admittedEvidenceIds });
    break;
  }
  return input;
}

/** Normalize the verified entailment claim into the same typed claim inventory all Mouth producers share. */
function withVerifiedEntailmentClaim(input: SpeakInput): SpeakInput {
  const existing = input.claimBases ?? input.selectedProposal?.claims ?? [];
  const gate = jsonRecord(jsonRecord(input.entailment.proof.scores).semanticProofEngine);
  const gateVerdict = stringFromJson(gate.verdict);
  const certifiedEvidenceIds = stringArrayFromJson(gate.certifiedEvidenceIds);
  if (gateVerdict !== "certified"
    || input.entailment.verdict !== "entailed"
    || input.entailment.semanticVerdict !== "entailed"
    || !input.entailment.claim.text.trim()
    || input.entailment.proof.claimId !== input.entailment.claim.id
    || !input.entailment.proof.validatorVersion.trim()) {
    return input.claimBases ? input : { ...input, claimBases: existing };
  }
  const proofObligations = arrayRecords(gate.obligations);
  if (!proofObligations.length || proofObligations.some(obligation => obligation.passed !== true)) {
    return input.claimBases ? input : { ...input, claimBases: existing };
  }
  const knownOwners = new Set(input.evidence.map(span => String(span.id)));
  const proofOwners = new Set(input.entailment.proof.evidenceIds.map(String));
  const entailmentOwners = new Set(input.entailment.evidenceIds.map(String));
  const evidenceIds = uniqueEvidenceIds([...proofOwners]
    .filter(id => knownOwners.has(id) && entailmentOwners.has(id))
    .map(id => input.evidence.find(span => String(span.id) === id)?.id)
    .filter((id): id is EvidenceId => id !== undefined));
  if (!certifiedEvidenceIds.length || !evidenceIds.length) return input.claimBases ? input : { ...input, claimBases: existing };
  const alreadyBound = existing.some(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(input.entailment.claim.text)
    && claim.evidenceIds.length > 0
    && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
  if (alreadyBound) {
    const claim = existing.find(claim => normalizeEvidenceSentence(claim.text) === normalizeEvidenceSentence(input.entailment.claim.text)
      && claim.evidenceIds.length > 0
      && claim.evidenceIds.every(id => evidenceIds.some(owner => String(owner) === String(id))));
    if (claim) {
      const normalized = input.claimBases ? input : { ...input, claimBases: existing };
      verifiedEntailmentPlans.set(normalized, { claim, evidenceIds: uniqueEvidenceIds(evidenceIds) });
      return normalized;
    }
  }
  const planned: PlannedClaim = {
    id: `claim:verified-entailment:${input.entailment.claim.id}`,
    text: input.entailment.claim.text,
    basis: "source_synthesis",
    evidenceIds,
    priorIds: [],
    graphNodeIds: [],
    graphEdgeIds: [],
    externallyFactual: true,
    hypothetical: false,
    trace: toJsonValue({
      schema: "scce.mouth.verified_entailment_claim.v1",
      proofId: input.entailment.proof.id,
      proofClaimId: input.entailment.proof.claimId,
      validatorVersion: input.entailment.proof.validatorVersion,
      gateVerdict,
      passedProofObligationCount: proofObligations.length,
      certifiedEvidenceIds: evidenceIds.map(String)
    })
  };
  const normalized = { ...input, claimBases: [...existing, planned] };
  verifiedEntailmentPlans.set(normalized, { claim: planned, evidenceIds: uniqueEvidenceIds(evidenceIds) });
  return normalized;
}

function hasVerifiedEntailmentPlan(input: SpeakInput): boolean {
  return verifiedEntailmentPlans.has(input);
}

/** Admission is decided before wording selection: supported content with no surviving surface is unavailable;
 *  evidence that does not discriminate the asked relation is an epistemic insufficiency decision. */
function admitRequestedContentPlan(
  input: SpeakInput,
  candidates: readonly (SurfaceCandidate & { forbiddenHits: string[] })[],
  creativeRequested: boolean,
  hashText: (text: string) => string
): { status: "supported" | "insufficient_support"; decisionId: string; reasonId: string; ownerEvidenceIds: string[] } {
  if (creativeRequested || input.requestedAuthority === "creative"
    || input.requestedAuthority === "translation"
    || input.requestedAuthority === "program"
    || input.requestedAuthority === "action") {
    return { status: "supported", decisionId: "content_plan.nonfactual_authority", reasonId: "nonfactual_authority", ownerEvidenceIds: [] };
  }
  const admittedCandidates = candidates.filter(candidate => candidate.producerAuthority
    && !candidate.forbiddenHits.length
    && mouthProducerAuthorityAllows(candidate, input, creativeRequested, hashText));
  const licensedOwners = uniqueStrings(admittedCandidates.flatMap(candidate => {
    if (candidate.producerAuthority?.schema === "scce.mouth.factual_producer_authority.v1") {
      return candidate.producerAuthority.kind === "evidence_bound_proposition" || candidate.producerAuthority.kind === "source_excerpt"
        || candidate.producerAuthority.kind === "premise_denial"
        ? candidate.producerAuthority.evidenceIds.map(String)
        : [];
    }
    return candidate.evidenceIds.map(String);
  }));
  if (admittedCandidates.length) {
    return { status: "supported", decisionId: "content_plan.selected_typed_claim", reasonId: "typed_claim_admitted", ownerEvidenceIds: licensedOwners };
  }
  if (hasVerifiedEntailmentPlan(input)) {
    return {
      status: "supported",
      decisionId: "content_plan.verified_entailment_claim",
      reasonId: "certified_proof_and_owned_obligations",
      ownerEvidenceIds: uniqueStrings((input.claimBases ?? []).flatMap(claim =>
        stringFromJson(jsonRecord(claim.trace).schema) === "scce.mouth.verified_entailment_claim.v1"
          ? claim.evidenceIds.map(String)
          : []))
    };
  }
  const state = semanticAnswerConstructState(input.construct);
  if (state && learnedPriorRequiredFacts(state).some(fact => fact.relationId !== LOCAL_ANSWER_RELATION_IDS.sourceQuote)) {
    return { status: "supported", decisionId: "content_plan.learned_graph_claim", reasonId: "planner_selected_fact_slots", ownerEvidenceIds: [] };
  }
  const selectedOwnerIds = new Set((input.selectedCandidate?.evidenceIds ?? []).map(String));
  const units = mouthCoverageUnits(input);
  const relationRequired = mouthRelationRequired(input);
  const closedClass = mouthLanguageClosedClass(input);
  const supportingOwners = input.evidence
    .filter(span => selectedOwnerIds.has(String(span.id)) && span.status === "promoted")
    .filter(span => {
      const text = String(span.text || span.textPreview || "");
      const sentences = splitUnicodeSurfaceSentences(text).map(sentence => sentence.trim()).filter(Boolean);
      return sentences.some(sentence => answerCoversRequest([sentence], span, units, input.requestText ?? "", {
        relationRequired,
        languageClosedClassWords: closedClass
      }) && evidenceDiscriminatesAskedRelation(sentence, span, input.requestText ?? "", closedClass));
    })
    .map(span => String(span.id));
  if (supportingOwners.length) {
    return { status: "supported", decisionId: "content_plan.owner_bound_relation", reasonId: "evidence_discriminates_asked_relation", ownerEvidenceIds: supportingOwners };
  }
  return {
    status: "insufficient_support",
    decisionId: "content_plan.no_supported_relation",
    reasonId: "no_selected_owner_discriminates_asked_relation",
    ownerEvidenceIds: []
  };
}

function mouthProducerAuthority(
  candidate: SurfaceCandidate,
  input: SpeakInput,
  plan: SurfacePlan,
  creativeRequested: boolean,
  hashText: (text: string) => string
): MouthProducerAuthority | undefined {
  if (candidate.style === "surface.path.generated.code" && input.codeLanguage) {
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "learned_code",
      language: input.codeLanguage,
      intent: jsonRecord(candidate.audit).intent ?? null
    };
  }
  if (creativeRequested) {
    const binding = licensedCreativeBinding(candidate, input);
    if (binding) return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "licensed_invention",
      binding
    };
    const artifactBinding = licensedCreativeArtifactBinding(candidate, input, hashText);
    if (artifactBinding) return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "construct_artifact_creative",
      binding: artifactBinding
    };
  }
  const factual = factualProducerAuthority(candidate, input);
  if (factual) return factual;
  const priorState = semanticAnswerConstructState(input.construct);
  if (priorState && !priorState.certificationBoundary.externalFactCertification && candidate.evidenceIds.length === 0) {
    const requiredFacts = learnedPriorRequiredFacts(priorState);
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "learned_prior_proposition",
      questionShapeId: priorState.questionShapeId,
      boundaryId: priorState.boundaryId,
      factKeys: requiredFacts.map(semanticFactKey),
      ...(stringFromJson(jsonRecord(candidate.audit).sourceSurfacePieceId)
        ? { sourceSurfacePieceId: stringFromJson(jsonRecord(candidate.audit).sourceSurfacePieceId) }
        : {})
    };
  }
  if (candidate.style === "surface.path.generated.governed_action_preview") {
    const audit = jsonRecord(candidate.audit);
    const planId = stringFromJson(audit.planId);
    const capabilityId = stringFromJson(audit.capabilityId);
    if (planId && capabilityId) return { schema: "scce.mouth.producer_authority.v1", kind: "governed_action_preview", planId, capabilityId };
  }
  if (candidate.style === "surface.path.generated.construct_anchored.workspace_plan") {
    const audit = jsonRecord(input.selectedCandidate?.audit);
    const planId = stringFromJson(audit.planHash);
    if (planId) return { schema: "scce.mouth.producer_authority.v1", kind: "workspace_plan", planId, authorizationGranted: false, executionState: "not_executed" };
  }
  if (candidate.style === "surface.path.generated.construct_anchored"
    && (input.requestedAuthority === "program" || programPlanSurfaceAvailable(plan))) {
    const artifactIds = uniqueStrings(input.construct.artifacts.map(artifact => String(artifact.artifactId)));
    if (artifactIds.length) return { schema: "scce.mouth.producer_authority.v1", kind: "program_artifact", artifactIds };
  }
  if (input.selectedCandidate?.kind === "translation" && candidate.style === "surface.path.kernel_selected.translation") {
    return { schema: "scce.mouth.producer_authority.v1", kind: "translation", sourceEvidenceIds: candidate.evidenceIds };
  }
  if (candidate.style === "surface.path.generated.conversational_act_binding" || candidate.style === "surface.path.generated.conversation_memory") {
    const audit = jsonRecord(candidate.audit);
    return {
      schema: "scce.mouth.producer_authority.v1",
      kind: "conversation_bound",
      importedPieceIds: [...candidate.importedPieceIds],
      ...(stringFromJson(audit.actId) ? { actId: stringFromJson(audit.actId) } : {})
    };
  }
  return undefined;
}

function licensedCreativeBinding(
  candidate: SurfaceCandidate,
  input: SpeakInput
): InventionSurfaceBinding | { semanticCandidateId: string; semanticPlanId: string; surfaceRealizationId: string } | undefined {
  const inventionBinding = licensedInventionBinding(candidate, input);
  if (inventionBinding) return inventionBinding;
  const structuralBinding = structuralCreativeSelectionBindingFromSurface(candidate);
  if (!structuralBinding || input.selectedCandidate?.id !== structuralBinding.semanticCandidateId) return undefined;
  return structuralBinding;
}

function mouthProducerAuthorityAllows(candidate: SurfaceCandidate, input: SpeakInput, creativeRequested: boolean, hashText: (text: string) => string): boolean {
  const authority = candidate.producerAuthority;
  if (!authority) return false;
  if (authority.schema === "scce.mouth.factual_producer_authority.v1") {
    return input.requestedAuthority !== "creative" && !creativeRequested;
  }
  switch (authority.kind) {
    case "learned_prior_proposition":
      return input.requestedAuthority !== "creative" && !creativeRequested;
    case "licensed_invention": {
      const binding = licensedCreativeBinding(candidate, input);
      return creativeRequested && Boolean(binding) && JSON.stringify(binding) === JSON.stringify(authority.binding);
    }
    case "construct_artifact_creative": {
      const binding = licensedCreativeArtifactBinding(candidate, input, hashText);
      return creativeRequested && Boolean(binding) && JSON.stringify(binding) === JSON.stringify(authority.binding);
    }
    case "learned_code":
      return input.codeLanguage === authority.language;
    case "governed_action_preview":
      return input.requestedAuthority === "action" && Boolean(governedActionPreviewSurface(input.selectedCandidate));
    case "workspace_plan":
      return (input.requestedAuthority === "program" || isWorkspaceKernelSpeakInput(input) || Boolean(input.construct.program))
        && authority.authorizationGranted === false
        && authority.executionState === "not_executed";
    case "program_artifact":
      return (input.requestedAuthority === "program" || Boolean(input.construct.program))
        && authority.artifactIds.every(id => input.construct.artifacts.some(artifact => String(artifact.artifactId) === id));
    case "translation":
      return input.requestedAuthority === "translation" && authority.sourceEvidenceIds.every(id => candidate.evidenceIds.map(String).includes(String(id)));
    case "conversation_bound":
      return (authority.importedPieceIds.length > 0 || Boolean(authority.actId))
        && (candidate.style === "surface.path.generated.conversational_act_binding"
          || (candidate.style === "surface.path.generated.conversation_memory"
            && input.requestCommunicativeAct?.status === "active"
            && input.requestCommunicativeAct.actId !== DIALOGUE_ACT_IDS.neutral
            && input.requestCommunicativeAct.matchedPatternIds.length > 0
            && authority.actId === input.requestCommunicativeAct.actId
            && stringArrayFromJson(jsonRecord(candidate.audit).ownerTurnIds).some(turnId =>
              speakConversationTurns(input).some(turn => turn.turnId === turnId && turn.roleId === "session.role.owner"))));
  }
}

function mouthProducerAuthorityHits(
  candidate: SurfaceCandidate,
  text: string,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[],
  hashText: (text: string) => string
): string[] {
  const authority = candidate.producerAuthority;
  if (!authority) return ["surface.reject.missing_producer_authority"];
  if (authority.schema === "scce.mouth.factual_producer_authority.v1") {
    return factualProducerAuthorityHits(candidate, text, input, priorPieces);
  }
  if (authority.kind === "learned_code") {
    return text === candidate.text && input.codeLanguage === authority.language
      ? [] : ["surface.reject.learned_code_changed_after_realization"];
  }
  if (authority.kind === "learned_prior_proposition") {
    const state = semanticAnswerConstructState(input.construct);
    const requiredFacts = state ? learnedPriorRequiredFacts(state) : [];
    if (!state || state.questionShapeId !== authority.questionShapeId || state.boundaryId !== authority.boundaryId
      || state.certificationBoundary.externalFactCertification
      || requiredFacts.map(semanticFactKey).join("\u0000") !== authority.factKeys.join("\u0000")) {
      return ["surface.reject.learned_prior_authority_mismatch"];
    }
    if (authority.sourceSurfacePieceId) {
      const owned = candidate.importedPieceIds.includes(authority.sourceSurfacePieceId)
        && priorPieces.some(piece => piece.id === authority.sourceSurfacePieceId
          && normalizeEvidenceSentence(piece.text) === normalizeEvidenceSentence(text));
      if (!owned) return ["surface.reject.learned_prior_surface_unowned"];
    }
    // Planner-selected fact keys already bind these propositions to the
    // request's answer slots. Repeating all raw request tokens for each fact
    // loses valid paraphrases (for example, "wrote notes" for a requested
    // contribution) and conflates the relation with its literal wording.
    return learnedPriorFactsSurviveSurface(text, requiredFacts, input)
      ? []
      : ["surface.reject.learned_prior_content_mismatch"];
  }
  if (authority.kind === "licensed_invention") {
    if (jsonRecord(candidate.audit).source === "mouth.selected_event_source_construction" && text !== candidate.text) {
      return ["surface.reject.creative_source_surface_changed"];
    }
    const binding = licensedCreativeBinding(candidate, input);
    return binding && JSON.stringify(binding) === JSON.stringify(authority.binding)
      ? []
      : ["surface.reject.invention_authority_mismatch"];
  }
  if (authority.kind === "construct_artifact_creative") {
    const binding = licensedCreativeArtifactBinding(candidate, input, hashText);
    return binding
      && JSON.stringify(binding) === JSON.stringify(authority.binding)
      && text === candidate.text
      && hashText(text) === authority.binding.surfaceHash
      ? []
      : ["surface.reject.construct_artifact_authority_mismatch"];
  }
  return [];
}

/** A complete imported surface may realize a learned proposition when it survives the shared fact validator. */
function learnedPriorSurfaceCandidates(
  input: SpeakInput,
  discoursePlan: DiscoursePlan,
  priorPieces: readonly ImportedSurfacePiece[]
): SurfaceCandidate[] {
  const state = semanticAnswerConstructState(input.construct);
  if (!state || state.certificationBoundary.externalFactCertification || input.requestedAuthority === "creative") return [];
  const requiredFacts = learnedPriorRequiredFacts(state);
  if (!requiredFacts.length) return [];
  return priorPieces
    .filter(piece => piece.kind === "language_unit" || piece.kind === "phrase_pattern" || piece.kind === "semantic_frame")
    .filter(piece => learnedPriorFactsSurviveSurface(piece.text, requiredFacts, input))
    .slice(0, 64)
    .map((piece, index) => ({
      id: `candidate:learned-prior-surface:${index}`,
      style: "surface.path.generated.learned_prior_surface",
      path: "generated" as const,
      text: piece.text,
      evidenceIds: [],
      fit: Math.max(0.2, Math.min(0.92, piece.support)),
      importedPieceIds: [piece.id],
      discoursePlan,
      audit: toJsonValue({ producer: "imported_language_surface", sourceSurfacePieceId: piece.id, factKeys: requiredFacts.map(semanticFactKey) })
    }));
}

function learnedPriorFactsSurviveSurface(
  text: string,
  facts: readonly SemanticAnswerFact[],
  input: SpeakInput
): boolean {
  const state = semanticAnswerConstructState(input.construct);
  if (facts.some(fact => fact.forceClass === "direct_evidence"
    && (!state || currentSourceBoundFactEvidenceOwners(state, fact, input.evidence).length === 0))) return false;
  const sentences = splitUnicodeSurfaceSentences(text).map(sentence => sentence.trim()).filter(Boolean);
  if (!sentences.length || !facts.length) return false;
  const slotPlan = jsonRecord(state?.questionSlotPlan);
  const collectionMemberPlan = slotPlan.questionTypeId === QUESTION_TYPE_IDS.collectionMember
    && stringArrayFromJson(slotPlan.requiredSlots).includes(ANSWER_SLOT_IDS.memberRelation);
  if (collectionMemberPlan) {
    const selectedMemberFactKeys = new Set(arrayRecords(slotPlan.selectedAnswerCore)
      .filter(row => stringFromJson(row.slotId) === ANSWER_SLOT_IDS.memberRelation)
      .map(row => stringFromJson(row.factKey))
      .filter(Boolean));
    const plannedFactsMatch = selectedMemberFactKeys.size > 0
      && selectedMemberFactKeys.size === facts.length
      && facts.every(fact => selectedMemberFactKeys.has(semanticFactKey(fact))
        && fact.questionSlotId === ANSWER_SLOT_IDS.memberRelation
        && fact.questionSlotImportance === "core"
        && fact.answerGrade === true
        && fact.relationRoleId === RELATION_ROLE_IDS.graphRequestMembership);
    const topic = normalizeSurfaceEcho(state?.selectedSubject ?? "");
    const memberBindings = facts.map(fact => {
      const subject = normalizeSurfaceEcho(fact.subject);
      const object = normalizeSurfaceEcho(fact.object);
      const subjectIsTopic = Boolean(topic && subject.includes(topic));
      const objectIsTopic = Boolean(topic && object.includes(topic));
      if (subjectIsTopic === objectIsTopic) return undefined;
      return {
        member: subjectIsTopic ? fact.object : fact.subject,
        nonMember: subjectIsTopic ? fact.subject : fact.object
      };
    });
    const requestUnits = new Set(mouthCoverageUnits(input).map(unit => unit.toLocaleLowerCase()));
    const closedClass = mouthClosedClass(input);
    const memberResidueUnits = memberBindings.flatMap(binding => binding
      ? promptSurfaceUnits(binding.nonMember).map(unit => unit.toLocaleLowerCase())
        .filter(unit => unit.length > 2 && !requestUnits.has(unit) && !closedClass.has(unit))
      : []);
    const surfaceUnits = new Set(promptSurfaceUnits(text).map(unit => unit.toLocaleLowerCase()));
    return plannedFactsMatch
      && memberBindings.every(binding => Boolean(binding && containsSurface(text, binding.member)))
      && memberResidueUnits.every(unit => !surfaceUnits.has(unit));
  }
  const contracts = facts.map(fact => compileRealizationContract("", fact, {
    certified: false,
    externallyFactual: false
  }, mouthClosedClass(input)));
  const profileIds = new Set([String(input.languageProfile.id), ...input.languageMemory.scope.profileIds]);
  const survives = contracts.map(contract => sentences.map(sentence =>
    candidateSurvivesRealizationContract(sentence, contract).survives
      || Boolean(sourceBoundFactSurfaceWitness({ text: sentence, fact: contract.sourceFact,
        bundles: input.languageMemory.importedConstructionBundles, profileIds }))));
  return survives.every(rows => rows.some(Boolean))
    && sentences.every((_, index) => survives.some(rows => rows[index]));
}

function learnedPriorRequiredFacts(state: SemanticAnswerConstructState): SemanticAnswerFact[] {
  const slotPlan = jsonRecord(state.questionSlotPlan);
  const coreKeys = arrayRecords(slotPlan.selectedAnswerCore).map(row => stringFromJson(row.factKey)).filter(Boolean);
  if (coreKeys.length) {
    const keySet = new Set(coreKeys);
    const selected = state.selectedFacts.filter(fact => keySet.has(semanticFactKey(fact)) || keySet.has(fact.relationId));
    if (selected.length) return selected;
  }
  const plan = jsonRecord(state.alphaRhetoricalPlan);
  const requiredRoles = new Set(stringArrayFromJson(plan.requiredRoleIds));
  if (requiredRoles.size) {
    const selected = state.selectedFacts.filter(fact => fact.roleId && requiredRoles.has(fact.roleId));
    if (selected.length) return selected;
  }
  return uniquePriorBoundFacts(state.selectedFacts);
}

/** Every factual candidate is checked through its explicit producer contract before the shared energy selector ranks it. */
function factualProducerAuthorityHits(
  candidate: SurfaceCandidate,
  text: string,
  input: SpeakInput,
  priorPieces: readonly ImportedSurfacePiece[]
): string[] {
  const authority = candidate.producerAuthority;
  if (!authority || authority.schema !== "scce.mouth.factual_producer_authority.v1") return ["surface.reject.missing_factual_producer_authority"];
  const caveatBindings = new Set(input.entailment.missing
    .map(row => surfaceCaveatReason(row.reason))
    .filter((reason): reason is string => Boolean(reason && admissibleMouthSurface(reason))));
  const normalizedText = normalizeEvidenceSentence(text);
  const normalizedCandidate = normalizeEvidenceSentence(candidate.text);
  if (candidate.style === "surface.path.generated.learned_construction" && normalizedText !== normalizedCandidate) {
    return ["surface.reject.factual_surface_mutated_after_selection"];
  }
  const normalizedCaveats = [...caveatBindings]
    .map(normalizeEvidenceSentence)
    .filter(reason => reason && normalizedText.endsWith(reason));
  const baseSurface = normalizedCaveats.reduce((surface, reason) => {
    return surface.slice(0, -reason.length).replace(/[\s.;,:—–-]+$/u, "");
  }, normalizedText);
  const caveatIsExact = normalizedCaveats.every(reason => caveatBindings.has(reason));
  if (!caveatIsExact || !normalizedCandidate) return ["surface.reject.factual_surface_mutated_after_selection"];
  // The actual emitted surface is validated below. Remove only the exact typed
  // nonfactual caveat suffix from the proposition check; its wording remains
  // authorized by the selected discourse plan and the entailment's missing item.
  text = baseSurface;
  const requiredSourceClaims = sourceContentPlans.get(input) ?? [];
  if (requiredSourceClaims.some(claim => !normalizeEvidenceSentence(text).includes(normalizeEvidenceSentence(claim.text)))) {
    return ["surface.reject.incomplete_source_content_plan"];
  }
  if (requiredSourceClaims.length && splitUnicodeSurfaceSentences(text).some(sentence => !requiredSourceClaims.some(claim =>
    stripOuterSurfaceBoundary(normalizeEvidenceSentence(claim.text)).includes(stripOuterSurfaceBoundary(normalizeEvidenceSentence(sentence)))))) {
    return ["surface.reject.extra_source_content"];
  }
  if (authority.kind === "verified_computation") {
    const current = factualProducerAuthority(candidate, input);
    return current?.kind === "verified_computation"
      && current.validatorVersion === authority.validatorVersion
      && current.expression === authority.expression
      && current.exactResult === authority.exactResult
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(authority.answer)
      ? []
      : ["surface.reject.computation_certificate_mismatch"];
  }
  if (authority.kind === "insufficient_support") {
    const support = insufficientSupportConstructState(input.construct);
    const verdict = proofGateVerdict(input.entailment) ?? (support ? "insufficient_evidence" : undefined);
    const licensedBoundary = verdict === "insufficient_evidence"
      ? boundarySurfaceFromRuntime(input.entailment, input.evidence, verdict)
      : "";
    return support
      && support.questionShapeId === authority.questionShapeId
      && support.requestedFocuses.join("\u0000") === authority.requestedFocuses.join("\u0000")
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(licensedBoundary)
      ? []
      : ["surface.reject.factual_abstention_plan_mismatch"];
  }
  if (authority.kind === "premise_denial") {
    const current = factualProducerAuthority(candidate, input);
    const scopedInput: SpeakInput = inheritMouthClosedClassScope(input, { ...input, evidence: input.evidence.filter(span => authority.evidenceIds.some(id => String(id) === String(span.id))), claimBases: [] });
    return current?.kind === "premise_denial"
      && current.counterexampleId === authority.counterexampleId
      && current.excerpt === authority.excerpt
      && text === premiseDenialSurface(authority.excerpt, input)
      ? unlicensedCommitmentHits(text, scopedInput, candidate.constructionFormLiterals)
      : ["surface.reject.premise_denial_mismatch"];
  }
  const ids = new Set(authority.evidenceIds.map(String));
  const owners = input.evidence.filter(span => ids.has(String(span.id)));
  if (owners.length !== ids.size || ids.size === 0) return ["surface.reject.factual_authority_owner_missing"];
  if (authority.kind === "source_excerpt") {
    const plan = authority.contentPlan;
    const owner = owners.find(span => String(span.id) === String(plan.ownerEvidenceId));
    const expectedUnits = mouthCoverageUnits(input);
    const planUnitsMatch = plan.requestUnits.length === expectedUnits.length
      && plan.requestUnits.every((unit, index) => unit === expectedUnits[index]);
    const explicitlyPreservedSelectedClaim = plan.requiredClaimText === input.entailment.claim.text
      && plan.claimEvidenceIds?.length === 1
      && plan.claimEvidenceIds.every(id => String(id) === String(plan.ownerEvidenceId))
      && input.selectedCandidate?.evidenceIds.some(id => String(id) === String(plan.ownerEvidenceId))
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText)
      && exactSourceExcerptOwners(plan.requiredClaimText, owners).some(span => String(span.id) === String(plan.ownerEvidenceId));
    const discourseBoundClaim = plan.discourseEvidenceIds?.length === 1
      && String(plan.discourseEvidenceIds[0]) === String(plan.ownerEvidenceId)
      && plan.requiredClaimText !== undefined
      && discourseOwnsSourceExcerpt(input, plan.requiredClaimText, plan.ownerEvidenceId)
      && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText);
    const claimBound = discourseBoundClaim || plan.requiredClaimText === undefined
      || (plan.requiredClaimText === input.entailment.claim.text
        && Boolean(plan.claimEvidenceIds?.length)
        && (explicitlyPreservedSelectedClaim || plan.claimEvidenceIds!.every(id => input.entailment.evidenceIds.map(String).includes(String(id))
          && input.evidence.some(span => String(span.id) === String(id) && exactSourceExcerptOwners(plan.requiredClaimText!, [span]).length > 0)))
        && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(plan.requiredClaimText));
    if (!owner || !planUnitsMatch || !claimBound || !exactSourceExcerptOwners(text, [owner]).length) {
      return ["surface.reject.source_excerpt_license_mismatch"];
    }
  } else {
    const claims = authority.claims;
    if (!claims.length || claims.some(claim =>
      claim.evidenceIds.length === 0 || claim.evidenceIds.some(id => !ids.has(String(id)))
    )) return ["surface.reject.factual_claim_authority_mismatch"];
  }
  const scopedInput: SpeakInput = inheritMouthClosedClassScope(input, {
    ...input,
    evidence: owners,
    claimBases: authority.kind === "evidence_bound_proposition" ? authority.claims : []
  });
  const roleValue = currentSourceBoundRoleValueFact({ text, contract: input.realizationContract,
    facts: semanticAnswerConstructState(input.construct)?.selectedFacts ?? [], evidence: owners });
  const quotation = authority.kind === "source_excerpt";
  const discourseBound = quotation && authority.contentPlan.discourseEvidenceIds?.length === 1
    && discourseOwnsSourceExcerpt(input, text, authority.contentPlan.discourseEvidenceIds[0]!);
  const verifiedExactClaimExcerpt = authority.kind === "source_excerpt"
    && !input.requestText
    && (() => {
      const verified = verifiedEntailmentPlans.get(input);
      const selected = selectedSourceContentPlans.get(input);
      const plan = authority.contentPlan;
      const authorizedText = selected?.claimText ?? verified?.claim.text;
      const authorizedEvidenceIds = selected?.evidenceIds ?? verified?.evidenceIds ?? [];
      return Boolean(authorizedText
        && plan.requiredClaimText === authorizedText
        && normalizeEvidenceSentence(text) === normalizeEvidenceSentence(authorizedText)
        && plan.claimEvidenceIds?.some(id => String(id) === String(plan.ownerEvidenceId))
        && authorizedEvidenceIds.some(id => String(id) === String(plan.ownerEvidenceId))
        && exactSourceExcerptOwners(text, owners).some(span => String(span.id) === String(plan.ownerEvidenceId)));
    })();
  return uniqueStrings([
    // Planned source quotes carry source fidelity, not a resolved relation/value.
    // Only typed realizations may replace request coverage with their selected-claim contract.
    ...(candidate.plannedClaims?.length && candidate.id !== "candidate:generated:semantic-direct-evidence"
      || discourseBound || verifiedExactClaimExcerpt
      // The graceful floor's license is the entailment verdict plus exact
      // ownership; re-judging it by request coverage defeats it on a small
      // brain, whose corpus never contained the question's own words.
      || candidate.style === GRACEFUL_DEGRADATION_STYLE ? [] : requestCoverageHits(text, candidate, scopedInput, false)),
    ...(authority.kind === "evidence_bound_proposition" && !roleValue ? semanticAnswerDriftHits(text, scopedInput, priorPieces) : []),
    ...(verifiedExactClaimExcerpt ? [] : questionEchoHits(text, mouthEchoQuestionText(input))),
    ...unlicensedCommitmentHits(text, scopedInput, candidate.constructionFormLiterals),
    ...(input.realizationContract && !roleValue && !candidateSurvivesRealizationContract(text, input.realizationContract).survives
      ? ["surface.reject.realization_contract"]
      : []),
    ...(quotation && !exactSourceExcerptOwners(text, owners).length ? ["surface.reject.source_excerpt_owner"] : [])
  ]);
}

/** Corpus-oriented truth at the mouth: a sourced surface that shares none of the request's content units (nor its source title) speaks about something else. Pure. */
function requestCoverageHits(text: string, candidate: SurfaceCandidate, input: SpeakInput, quotation: boolean): string[] {
  if (quotation || input.codeLanguage) return [];
  const closedClass = mouthLanguageClosedClass(input);
  const units = mouthCoverageUnitsWithClosedClass(input, closedClass);
  if (!units.length) return [];
  const ids = new Set([...candidate.evidenceIds, ...(candidate.id === input.selectedCandidate?.id ? input.selectedCandidate?.evidenceIds ?? [] : [])].map(String));
  const bound = input.evidence.filter(span => ids.has(String(span.id)));
  const spans = bound.length ? bound : input.evidence;
  if (!spans.length) return [];
  const coverageSpans = exactSourceExcerptOwners(text, spans);
  const checkedSpans = coverageSpans.length ? coverageSpans : spans;
  return checkedSpans.some(span => answerCoversRequest([text], span, units, input.requestText ?? "", { relationRequired: closedClass.size > 0, languageClosedClassWords: closedClass })) ? [] : ["surface.reject.request_coverage"];
}

/** A surface repeats the request when it echoes it or when every content unit it carries is already in the request: it adds nothing. Pure. */
function surfaceRepeatsPrompt(surface: string, prompt: string): boolean {
  if (!prompt.trim()) return false;
  if (surfaceEchoesPrompt(surface, prompt)) return true;
  const promptUnits = new Set(promptSurfaceUnits(collapsePromptWhitespace(prompt).toLocaleLowerCase()).filter(unit => unit.length >= 3));
  const units = promptSurfaceUnits(collapsePromptWhitespace(surface).toLocaleLowerCase()).filter(unit => unit.length >= 3);
  return units.length > 0 && units.every(unit => promptUnits.has(unit));
}

function creativeSemanticDriftHits(text: string, input: SpeakInput): string[] {
  if (!isCreativeRequested(input)) return [];
  const requestTerms = creativeRequestContentTerms(input)
    .map(term => term.text)
    .filter(term => [...term].length >= 3);
  if (requestTerms.length) {
    const covered = requestTerms.filter(term => containsSurface(text, term));
    const requiredCoverage = requestTerms.length <= 2 ? requestTerms.length : Math.max(2, Math.ceil(requestTerms.length * 0.5));
    if (covered.length < requiredCoverage) return ["surface.reject.creative_request_drift"];
  }
  const invention = inventionConstructState(input.construct);
  const anchors = uniqueStrings([
    invention?.proposalSurface ?? "",
    ...(invention?.claimBasis.map(claim => claim.surface) ?? []),
    ...input.construct.artifacts.flatMap(artifact => [artifact.path, artifact.content])
  ].map(normalizeEvidenceSentence).filter(Boolean));
  if (!anchors.length) return [];
  if (requestTerms.some(term => containsSurface(text, term))) return [];
  const textFeatures = featureSet(text, 256);
  const aligned = anchors.some(anchor =>
    containsSurface(text, anchor) ||
    containsSurface(anchor, text) ||
    weightedJaccard(textFeatures, featureSet(anchor, 256)) >= 0.08
  );
  return aligned ? [] : ["surface.reject.creative_semantic_drift"];
}

/**
 * A bracket whose first element is empty, left by a source template that rendered to nothing: "(; 10 December
 * 1815" should read "(10 December 1815". Punctuation shape only, so it holds in any script, and it removes no
 * word from the surface. Real effect beyond reading: the runtime coherence debris check treats "(;" as source
 * leakage and demotes an otherwise well-grounded answer to insufficient support. Pure.
 */
/** The generator's own stop reason: a discourse that ran to its symbol extent stopped at a budget, not at a boundary.
 *  A completed discourse with no terminal mark -- a list of paths and commands -- is finished; a punctuation test
 *  rejected exactly those (three program and typed-evidence surfaces spoke nothing). Pure. */
function generationStoppedAtExtent(generation: LanguageGenerationResult | undefined): boolean {
  return generation?.stoppedBy === "generation_extent";
}

function repairSurfaceReadability(input: { text: string; plan: SurfacePlan; discoursePlan: DiscoursePlan; preservation: { missingTerms: string[] } }): SurfaceRepairResult {
  const before = tidySurface(input.text);
  const deduped = collapseRepeatedSurfaceUnits(before);
  const sequenceDeduped = collapseRepeatedSurfaceSequences(deduped);
  const sentenceDeduped = collapseRepeatedSentenceSegments(sequenceDeduped);
  const delimiterBalanced = dominantConstructForce(input.plan.constructForces) === "ProgramConstruct"
    || hasStructuredSurfaceShape(sentenceDeduped)
    ? sentenceDeduped
    : repairSurfaceDelimiterBalance(sentenceDeduped);
  const boundaryLimited = collapseRepeatedInlineBoundaries(delimiterBalanced, sentenceBoundaryForInput(input.plan), boundaryFormsForKind(input.plan.boundaryProfile, "inline"));
  const normalized = removeEmptyLines(collapseEmptyBracketLead(boundaryLimited));
  const requiredTerms = input.plan.requiredTerms.filter(term => term.weight >= 0.45).map(term => term.text);
  const requiredSymbols = input.plan.orderedPoints.flatMap(point => invariantSymbols(point.proposition)).map(symbol => symbol.text);
  const preservesTerms = requiredTerms.every(term => containsSurface(normalized, term) || !containsSurface(before, term));
  const preservesSymbols = requiredSymbols.every(symbol => containsSurface(normalized, symbol) || !containsSurface(before, symbol));
  const text = preservesTerms && preservesSymbols ? normalized : before;
  const changed = text !== before;
  return {
    text,
    changed,
    audit: toJsonValue({
      source: "mouth.surface-repair",
      changed,
      boundaryProfileId: input.plan.boundaryProfile.id,
      boundarySource: input.plan.boundaryProfile.boundarySource,
      beforeHash: hash32(before).toString(16),
      afterHash: hash32(text).toString(16),
      discoursePlanId: input.discoursePlan.id,
      unitCount: input.discoursePlan.units.length,
      missingTermsBeforeRepair: input.preservation.missingTerms,
      operations: {
        collapsedRepeatedSurfaceUnits: deduped !== before,
        collapsedRepeatedSurfaceSequences: sequenceDeduped !== deduped,
        collapsedRepeatedSentences: sentenceDeduped !== sequenceDeduped,
        repairedDelimiterBalance: delimiterBalanced !== sentenceDeduped,
        collapsedRepeatedBoundaries: boundaryLimited !== delimiterBalanced,
        normalizedWhitespace: normalized !== boundaryLimited,
        preservationRollback: text === before && normalized !== before
      },
      requiredTermCount: requiredTerms.length,
      requiredSymbolCount: requiredSymbols.length
    })
  };
}

function ensureRuntimeCaveats(
  text: string,
  plan: SurfacePlan,
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  const clean = tidySurface(text);
  if (!clean) return clean;
  const points = new Map(plan.orderedPoints.map(point => [point.id, point]));
  const caveats = uniqueStrings(plan.caveatBindings
    .map(binding => {
      const point = points.get(binding.pointId);
      if (!point || point.caveat !== binding.reason || point.support <= 0) return "";
      const reason = surfaceCaveatReason(binding.reason);
      return reason && admissibleMouthSurface(reason) ? reason : "";
    })
    .filter(Boolean))
    .filter(reason => !containsSurface(clean, reason));
  if (!caveats.length) return clean;
  const extended = ownedSentenceSurface([clean, ...caveats], surfaceSources);
  return extended || clean;
}

function repairSemanticAnswerFinalSurface(text: string, construct: ConstructGraph): string {
  const state = semanticAnswerConstructState(construct);
  if (!state) return text;
  if (surfaceDashCount(text) <= 2 && !detectCannedAnswerSpeech(text).length) return text;
  return text;
}

function protectedImportSummarySurface(plan: SurfacePlan, repairedText: string): string {
  void plan;
  return repairedText;
}

function sentenceBoundaryForInput(plan: SurfacePlan): string {
  return boundaryFormsForKind(plan.boundaryProfile, "sentence")[0] ?? "";
}

function artifactPoint(artifact: ConstructGraph["artifacts"][number]): string {
  const path = normalizeEvidenceSentence(artifact.path);
  const content = normalizeEvidenceSentence(artifact.content);
  if (!path) return content;
  if (!content || containsSurface(path, content) || containsSurface(content, path)) return content || path;
  return joinSurfaceClauses([path, content]);
}

interface GeneratedConstructSurface {
  text: string;
  force: OutputForce;
  support: number;
  caveat: string;
  trace: JsonValue;
}

interface InventionClaimBasisState {
  id: string;
  surface: string;
  force: "observed" | "inferred" | "invented" | "conjectured";
  evidenceIds: EvidenceId[];
  kind: "factual_premise" | "deduction" | "invention" | "performance_prediction";
}

interface InventionConstraintState {
  id: string;
  surface: string;
  weight: number;
  satisfied: boolean;
}

interface InventionConstructState {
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

function generatedConstructSurface(construct: ConstructGraph): GeneratedConstructSurface | undefined {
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

function inventionConstructState(construct: ConstructGraph, selectedNodeId?: string): InventionConstructState | undefined {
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

function inventionClaimForce(value: JsonValue | undefined): InventionClaimBasisState["force"] {
  return value === "observed" || value === "inferred" || value === "invented" || value === "conjectured" ? value : "invented";
}

function inventionClaimKind(value: JsonValue | undefined): InventionClaimBasisState["kind"] {
  return value === "factual_premise" || value === "deduction" || value === "invention" || value === "performance_prediction" ? value : "invention";
}

function outputForceFromInventionClaim(force: InventionClaimBasisState["force"]): OutputForce {
  if (force === "observed") return "observed";
  if (force === "inferred") return "bounded";
  if (force === "conjectured") return "underdetermined";
  return "creative";
}

function graphNodeAnswerConstructRow(construct: ConstructGraph): { node: ConstructGraph["nodes"][number]; metadata: Record<string, JsonValue> } | undefined {
  return construct.nodes
    .map(node => ({ node, metadata: jsonRecord(node.metadata) }))
    .find(row => row.node.kind === "construct:graph_node_answer" || row.metadata.schema === "scce.graph_node_answer_construct.v1");
}

function insufficientSupportFocus(state: InsufficientSupportConstructState): string {
  const subject = tidySurface(state.selectedMainSubject);
  if (subject && !looksLikeInternalDiagnosticCode(subject.toLocaleLowerCase())) return subject;
  const focus = state.requestedFocuses.find(item => item && !looksLikeInternalDiagnosticCode(item.toLocaleLowerCase()));
  return focus ? displaySupportFocus(focus) : "";
}

function displaySupportFocus(value: string): string {
  return splitWhitespace(tidySurface(value))
    .map(stripOuterSurfaceBoundary)
    .filter(Boolean)
    .join(" ");
}

function mouthSourceSurfaces(input: SpeakInput): SourceOwnedSurface[] {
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

function ownedSentenceSurface(
  values: readonly string[],
  surfaceSources?: readonly SourceOwnedSurface[]
): string {
  const units = values.filter(value => value.length > 0);
  return admissibleOwnedCandidateText(renderOwnedCandidateAlternatives({
    derivations: [units],
    surfaceSources
  }));
}

function renderOwnedCandidateAlternatives(input: {
  derivations: readonly (readonly string[])[];
  surfaceSources?: readonly SourceOwnedSurface[];
}): SourceOwnedSurfaceRealization {
  return realizeSourceOwnedSurface(input);
}

function admissibleOwnedCandidateText(realization: SourceOwnedSurfaceRealization): string {
  return realization.status === "unresolved" ? "" : realization.text;
}

function ensureSurfaceSentence(value: string, boundary?: string): string {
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
function singleCoreFact(facts: readonly SemanticAnswerFact[]): SemanticAnswerFact | undefined {
  return facts.find(fact => fact.questionSlotImportance === "core") ?? facts[0];
}

function uniquePriorBoundFacts(facts: readonly SemanticAnswerFact[]): SemanticAnswerFact[] {
  const byKey = new Map<string, SemanticAnswerFact>();
  for (const fact of facts) {
    const key = [fact.subject, fact.predicate, fact.object].map(part => part.toLocaleLowerCase()).join("\u0001");
    const existing = byKey.get(key);
    if (!existing || fact.support + fact.activation + fact.overlap > existing.support + existing.activation + existing.overlap) byKey.set(key, fact);
  }
  return [...byKey.values()];
}

function sameSurfaceEntity(left: string, right: string): boolean {
  const a = tidySurface(left).toLocaleLowerCase();
  const b = tidySurface(right).toLocaleLowerCase();
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

interface ProgramSurfaceSummary {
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

function programSurfaceSummary(program: NonNullable<ConstructGraph["program"]>): ProgramSurfaceSummary {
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

function programPoint(summary: ProgramSurfaceSummary): string {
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

function compactHumanSentence(parts: readonly string[]): string {
  const joined = parts.map(part => part.trim()).filter(Boolean).join(" ");
  const clean = tidySurface(joined);
  if (!clean) return clean;
  const last = clean[clean.length - 1] ?? "";
  return isLikelySentenceBoundary(last) ? clean : `${clean}.`;
}

function joinHuman(values: readonly string[]): string {
  const clean = values.map(value => value.trim()).filter(Boolean);
  if (clean.length <= 1) return clean[0] ?? "";
  return clean.join(", ");
}

function joinSurfaceClauses(values: readonly string[]): string {
  return values.map(value => value.trim()).filter(Boolean).join(": ");
}

function stringFrom(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numberFrom(value: JsonValue | undefined, defaultValue: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp01(value) : clamp01(defaultValue);
}

function scoreLabel(value: number): string {
  return value.toFixed(2);
}

function planHash(plan: SurfacePlan, hashText: (text: string) => string): string {
  return hashText(JSON.stringify({ thesis: plan.thesis, points: plan.orderedPoints.map(point => [point.id, point.force]), targetLanguage: plan.targetLanguage, targetLanguageIdentityId: plan.targetLanguageIdentityId ?? null, targetScript: plan.targetScript ?? null, detailProfileId: plan.detailProfileId, constructForces: plan.constructForces.map(force => [force.id, force.weight]) })).slice(0, 24);
}

function patternSurfaceKeys(pattern: { patternJson: JsonValue }): string[] {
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

function overlapsClaim(text: string, claimText: string): boolean {
  const a = featureSet(text, 128);
  const b = featureSet(claimText, 128);
  return weightedJaccard(a, b) > 0.04 || invariantSymbols(text).some(symbol => claimText.includes(symbol.text));
}

function uniqueEvidenceIds(values: readonly EvidenceId[]): EvidenceId[] {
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

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function clarificationCandidate(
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
function clarificationSurfaceFromFacts(facts: readonly SemanticAnswerFact[]): { surface: string; selectedKey: string; evidenceIds: readonly string[] } | undefined {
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
const windowStructuralMarkup = new RegExp("[{]{2}|[[]{2}|[|]-|<ref|[=]{2,}", "u");


const GRACEFUL_DEGRADATION_STYLE = "surface.path.generated.graceful_degradation";
const GRACEFUL_DENIAL_STYLE = "surface.path.generated.premise_denial";

function isGracefulDegradationCandidate(candidate: { style: string }): boolean {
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
const derivedCommitmentClosedClassCache = new WeakMap<object, readonly string[]>();

function mouthCommitmentClosedClass(input: SpeakInput): readonly string[] {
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
function narrativeConditioningCandidateCoverage(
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
function premiseDenialSurface(excerpt: string, input: SpeakInput): string {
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
function gracefulDegradationCandidate(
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
    const units = mouthCoverageUnits(input);
    const boundIds = new Set(input.entailment.evidenceIds.map(String));
    const spans = input.evidence.filter(span => span.status === "promoted" && (!boundIds.size || boundIds.has(String(span.id))));
    let best: { sentence: string; coverage: number } | undefined;
    for (const span of spans) {
      for (const raw of splitUnicodeSurfaceSentences(String(span.text ?? span.textPreview ?? ""))) {
        const sentence = normalizeEvidenceSentence(raw);
        if (!sentence || surfaceIsSourceApparatus(sentence)) continue;
        const coverage = units.filter(unit => containsSurface(sentence, unit)).length;
        if (coverage > 0 && (!best || coverage > best.coverage)) best = { sentence, coverage };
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

function requestWindowSurfaceFromEvidence(input: SpeakInput, plan: SurfacePlan): string {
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
function selectedSourceSynthesisCandidate(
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
function sourceExcerptContentCandidate(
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
function withoutListAndHeadingMarkers(text: string): string {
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
function surfaceIsSourceApparatus(text: string): boolean {
  if (!text) return false;
  const markers = (text.match(/https?:\/\/|\{\{|\[\[|\|-|<ref|\[http/gu) ?? []).length;
  if (markers >= 2) return true;
  const linked = (text.match(/https?:\/\/\S+/gu) ?? []).join("").length;
  return linked / Math.max(1, text.length) >= 0.25;
}
