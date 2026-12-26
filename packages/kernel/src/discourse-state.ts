// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { Hasher, JsonValue } from "./types.js";
import { clamp01, createHasher, toJsonValue } from "./primitives.js";
import { corpusIdentitySignals, corpusNamedIdentities } from "./corpus-identity.js";
import type { RequestCorpusSubject } from "./corpus-identity-runtime.js";

export const DISCOURSE_SIGNAL_IDS = {
  currentSurfaceSparse: "disc.signal.2b6c4a91",
  priorEvidenceCarrier: "disc.signal.73d9f0a8",
  currentSurfaceSpecific: "disc.signal.c05e411b",
  evidenceContinuity: "disc.signal.6af305e2"
} as const;

export const DISCOURSE_POLICY_IDS = {
  bindEvidenceCarrier: "disc.policy.9d1a2f6c",
  leaveUnbound: "disc.policy.b84f91e3"
} as const;

export interface DiscourseObjectState {
  schema: "scce.discourse_object_state.v1";
  objectId: string;
  stateId: string;
  sessionId?: string;
  selectedTurnId: string;
  mentionIds: string[];
  evidenceIds: string[];
  sourceVersionIds: string[];
  salienceMass: number;
  decayMass: number;
  bindingConfidence: number;
  signalIds: string[];
  policyId: string;
  surfaceHash: string;
  queryConcatenationUsed: false;
  audit: JsonValue;
}

export interface BuildDiscourseObjectStateInput {
  sessionId?: string;
  currentText: string;
  recentTurns: readonly JsonValue[];
  /** Request-local corpus measurement; prevents reading an ambient or previous turn's identity. */
  requestSubject?: RequestCorpusSubject;
  hasher?: Hasher;
  now?: number;
}

interface NormalizedTurn {
  id: string;
  roleId: string;
  text: string;
  evidenceIds: string[];
  sourceVersionIds: string[];
  turnIndex: number;
  createdAt: number;
}

export function buildDiscourseObjectState(input: BuildDiscourseObjectStateInput): DiscourseObjectState | undefined {
  const hasher = input.hasher ?? createHasher();
  const turns = input.recentTurns
    .map(normalizedTurn)
    .filter((turn): turn is NormalizedTurn => Boolean(turn))
    .sort((left, right) => left.turnIndex - right.turnIndex || left.createdAt - right.createdAt || left.id.localeCompare(right.id));
  if (!turns.length) return undefined;
  const carrierIndex = findEvidenceCarrierIndex(turns);
  if (carrierIndex < 0) return undefined;
  const carrier = turns[carrierIndex]!;
  const surface = surfaceSpecificity(input.currentText);
  if (surface.unitCount < 1) return undefined;
  // A dense surface is not enough to decide whether the user opened a new topic. Until the corpus has supplied
  // identity/continuation signals, keep the conservative boundary used by the cold-start path rather than
  // inheriting an evidence carrier on the basis of word shape alone.
  const corpusIdentityAvailable = input.requestSubject
    ? input.requestSubject.measured
    : Boolean(corpusIdentitySignals());
  if (!corpusIdentityAvailable && surface.specificityMass >= 0.72) return undefined;
  const newestIndex = turns.length - 1;
  const turnDistance = Math.max(0, newestIndex - carrierIndex);
  const recencyMass = clamp01(1 - turnDistance / 12);
  const evidenceMass = clamp01(Math.log1p(carrier.evidenceIds.length) / Math.log1p(8));
  const sparseMass = clamp01(1 - surface.specificityMass);
  // Whether the request names a subject of its own, which is the fact this binding turns on.
  //
  // Specificity mass counts content words, and a follow-up can be full of them while naming nobody: "What did he
  // discover?" scored specific enough to stand alone, so nothing was inherited and the turn searched the corpus
  // for the verb -- anchors ["discover", "did discover"], twelve admitted spans cut to one irrelevant one, then a
  // decline (live 2026-09-12, turn 2 of a four-turn conversation). A request naming no subject cannot stand alone
  // whatever its word count; one naming its own does not need to inherit another.
  // Only a run the corpus carries as a whole source identity counts here. Retrieval anchors on any content run,
  // which is right for widening a search and wrong for this: "Explain relativity." offers the content run
  // "explain relativity" and names no subject the corpus is titled with, so it stays on the conversation's
  // subject instead of starting a new one about the imperative verb.
  const namesOwnSubject = input.requestSubject
    ? input.requestSubject.identities.length > 0
    : corpusNamedIdentities(input.currentText).length > 0;
  const bindingConfidence = clamp01(
    (namesOwnSubject ? sparseMass : Math.max(sparseMass, 0.78)) * 0.58 + recencyMass * 0.18 + evidenceMass * 0.22
  );
  const signalIds = [
    ...(surface.specificityMass < 0.72 ? [DISCOURSE_SIGNAL_IDS.currentSurfaceSparse] : [DISCOURSE_SIGNAL_IDS.currentSurfaceSpecific]),
    DISCOURSE_SIGNAL_IDS.priorEvidenceCarrier,
    ...(carrier.evidenceIds.length ? [DISCOURSE_SIGNAL_IDS.evidenceContinuity] : [])
  ];
  // A request naming its own subject is not a follow-up, however sparse; one naming none is, however dense. The
  // word count had a veto over that and used it: "now tell me the plot of moby dick" names a subject the corpus is
  // titled with, scored sparse on its four scaffolding words, inherited Einstein and declined -- while the same
  // request in a fresh session answered (live, turn 4 of six). The fact decides alone.
  if (namesOwnSubject || bindingConfidence < 0.45) return undefined;
  const objectBasis = {
    sessionId: input.sessionId ?? null,
    selectedTurnId: carrier.id,
    evidenceIds: carrier.evidenceIds.slice(0, 32),
    sourceVersionIds: carrier.sourceVersionIds.slice(0, 16)
  };
  const objectId = `discourse_object_${hasher.digestHex(JSON.stringify(objectBasis)).slice(0, 32)}`;
  const stateId = `discourse_state_${hasher.digestHex(JSON.stringify({ objectBasis, current: input.currentText, now: input.now ?? 0 })).slice(0, 32)}`;
  const mentionIds = turns
    .slice(Math.max(0, carrierIndex - 3), newestIndex + 1)
    .map(turn => turn.id)
    .filter(Boolean);
  return {
    schema: "scce.discourse_object_state.v1",
    objectId,
    stateId,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    selectedTurnId: carrier.id,
    mentionIds,
    evidenceIds: uniqueStrings(carrier.evidenceIds).slice(0, 64),
    sourceVersionIds: uniqueStrings(carrier.sourceVersionIds).slice(0, 32),
    salienceMass: clamp01(evidenceMass * 0.46 + recencyMass * 0.34 + sparseMass * 0.2),
    decayMass: clamp01(turnDistance / 12),
    bindingConfidence,
    signalIds: uniqueStrings(signalIds),
    policyId: DISCOURSE_POLICY_IDS.bindEvidenceCarrier,
    surfaceHash: `sha256_${hasher.digestHex(input.currentText).slice(0, 48)}`,
    queryConcatenationUsed: false,
    audit: toJsonValue({
      surface,
      turnDistance,
      evidenceMass,
      recencyMass,
      sparseMass,
      selectedTurnId: carrier.id,
      selectedEvidenceCount: carrier.evidenceIds.length,
      policyId: DISCOURSE_POLICY_IDS.bindEvidenceCarrier
    })
  };
}

export function discourseObjectStateFromMetadata(metadata: JsonValue | undefined): DiscourseObjectState | undefined {
  const record = jsonRecord(metadata);
  const discourse = jsonRecord(record.discourse);
  const active = jsonRecord(discourse.activeObject);
  if (active.schema !== "scce.discourse_object_state.v1") return undefined;
  const objectId = jsonString(active.objectId);
  const stateId = jsonString(active.stateId);
  const selectedTurnId = jsonString(active.selectedTurnId);
  if (!objectId || !stateId || !selectedTurnId) return undefined;
  return {
    schema: "scce.discourse_object_state.v1",
    objectId,
    stateId,
    ...(jsonString(active.sessionId) ? { sessionId: jsonString(active.sessionId)! } : {}),
    selectedTurnId,
    mentionIds: jsonStringArray(active.mentionIds),
    evidenceIds: jsonStringArray(active.evidenceIds),
    sourceVersionIds: jsonStringArray(active.sourceVersionIds),
    salienceMass: jsonNumber(active.salienceMass),
    decayMass: jsonNumber(active.decayMass),
    bindingConfidence: jsonNumber(active.bindingConfidence),
    signalIds: jsonStringArray(active.signalIds),
    policyId: jsonString(active.policyId) ?? "",
    surfaceHash: jsonString(active.surfaceHash) ?? "",
    queryConcatenationUsed: false,
    audit: active.audit ?? null
  };
}

function findEvidenceCarrierIndex(turns: readonly NormalizedTurn[]): number {
  for (let index = turns.length - 1; index >= 0; index--) {
    if (turns[index]!.evidenceIds.length) return index;
  }
  return -1;
}

function normalizedTurn(value: JsonValue): NormalizedTurn | undefined {
  const record = jsonRecord(value);
  const id = jsonString(record.id);
  const text = jsonString(record.text) ?? "";
  if (!id || !text.trim()) return undefined;
  return {
    id,
    roleId: jsonString(record.roleId) ?? "",
    text,
    evidenceIds: uniqueStrings(jsonStringArray(record.evidenceIds)),
    sourceVersionIds: uniqueStrings(jsonStringArray(record.sourceVersionIds)),
    turnIndex: jsonNumber(record.turnIndex),
    createdAt: jsonNumber(record.createdAt)
  };
}

function surfaceSpecificity(text: string): { unitCount: number; longUnitCount: number; longUnitMax: number; adjacentSpecificPairMax: number; adjacentLongRunMax: number; casedRunMax: number; uncasedLetterMass: number; specificityMass: number } {
  const units = unicodeUnits(text);
  let casedRun = 0;
  let casedRunMax = 0;
  let adjacentLongRun = 0;
  let adjacentLongRunMax = 0;
  let previousUnitLength = 0;
  let adjacentSpecificPairMax = 0;
  let uncasedLetters = 0;
  let letters = 0;
  let longUnitCount = 0;
  let longUnitMax = 0;
  for (const unit of units) {
    const length = [...unit].length;
    longUnitMax = Math.max(longUnitMax, length);
    if (previousUnitLength >= 3 && length >= 3) adjacentSpecificPairMax = Math.max(adjacentSpecificPairMax, previousUnitLength + length);
    previousUnitLength = length;
    if (length >= 4) {
      longUnitCount++;
      adjacentLongRun++;
      adjacentLongRunMax = Math.max(adjacentLongRunMax, adjacentLongRun);
    } else {
      adjacentLongRun = 0;
    }
    if (unitHasCasedLetter(unit)) {
      casedRun++;
      casedRunMax = Math.max(casedRunMax, casedRun);
    } else {
      casedRun = 0;
    }
    for (const char of unit) {
      if (!/\p{L}/u.test(char)) continue;
      letters++;
      const lower = char.toLocaleLowerCase();
      const upper = char.toLocaleUpperCase();
      if (lower === upper) uncasedLetters++;
    }
  }
  const uncasedLetterMass = letters ? clamp01(uncasedLetters / letters) : 0;
  const casedMass = casedRunMax >= 2 ? 0.72 : casedRunMax > 0 ? 0.34 : 0;
  const adjacentMass = adjacentLongRunMax >= 2 || adjacentSpecificPairMax >= 11 ? 0.78 : 0;
  const longTopicMass = longUnitMax >= 8 ? 0.78 : 0;
  const lengthMass = clamp01(longUnitCount / 3) * 0.5 + clamp01(units.length / 10) * 0.2;
  const uncasedSpecificity = uncasedLetterMass > 0
    ? Math.max(clamp01([...text].length / 28) * 0.42, units.length >= 2 ? 0.78 : 0)
    : 0;
  return {
    unitCount: units.length,
    longUnitCount,
    longUnitMax,
    adjacentSpecificPairMax,
    adjacentLongRunMax,
    casedRunMax,
    uncasedLetterMass,
    specificityMass: clamp01(Math.max(casedMass, adjacentMass, longTopicMass, lengthMass + uncasedSpecificity))
  };
}

function unicodeUnits(text: string): string[] {
  const out: string[] = [];
  let current = "";
  for (const char of text.normalize("NFKC")) {
    if (/\p{L}|\p{N}/u.test(char)) {
      current += char;
      continue;
    }
    if (current) out.push(current);
    current = "";
  }
  if (current) out.push(current);
  return out;
}

function unitHasCasedLetter(text: string): boolean {
  for (const char of text) {
    const lower = char.toLocaleLowerCase();
    const upper = char.toLocaleUpperCase();
    if (lower !== upper && char === upper && char !== lower) return true;
  }
  return false;
}

function jsonRecord(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}

function jsonString(value: JsonValue | undefined): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function jsonNumber(value: JsonValue | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function jsonStringArray(value: JsonValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

function uniqueStrings(values: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const clean = value.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export interface DiscourseTemporalInterval {
  validFrom: number;
  validTo?: number;
}

export interface DiscourseMentionSpan {
  start: number;
  end: number;
}

export interface DiscourseMention {
  schema: "scce.discourse_mention.v2";
  id: string;
  /** Present only when the producing lane owns a real offset in the observed surface. */
  span?: DiscourseMentionSpan;
  /** Opaque typed identities that caused a span-less graph/proof mention to exist. */
  sourceIdentityIds?: string[];
  kindId: string;
  surfaceHash: string;
  semanticRoleIds: string[];
  requestedSlotIds: string[];
  learnedFrameIds: string[];
  candidateNodeIds: string[];
  candidateReferentIds: string[];
  scopeIds: string[];
}

export interface DiscourseTurnObservation {
  schema: "scce.discourse_turn_observation.v2";
  id: string;
  conversationId: string;
  sessionId?: string;
  turnId: string;
  turnIndex: number;
  roleId: string;
  surfaceHash: string;
  languageProfileId?: string;
  scriptProfileId?: string;
  learnedFrameIds: string[];
  requestedSlotIds: string[];
  explicitAnchorNodeIds: string[];
  scopeIds: string[];
  temporalScope?: DiscourseTemporalInterval;
  mentions: DiscourseMention[];
}

export interface DiscourseProvenanceBinding {
  schema: "scce.discourse_provenance_binding.v2";
  id: string;
  observationId: string;
  mentionId: string;
  referentId: string;
  routeId: string;
  nodeIds: string[];
  claimIds: string[];
  evidenceIds: string[];
  sourceVersionIds: string[];
  contradictionIds: string[];
}

export interface DiscourseSlotBinding {
  slotId: string;
  nodeIds: string[];
  claimIds: string[];
  evidenceIds: string[];
}

export interface DiscourseReferent {
  schema: "scce.discourse_referent.v2";
  id: string;
  topicId: string;
  introducedTurnId: string;
  introducedTurnIndex: number;
  lastMentionTurnIndex: number;
  nodeIds: string[];
  claimIds: string[];
  relationIds: string[];
  evidenceIds: string[];
  sourceVersionIds: string[];
  contradictionIds: string[];
  semanticRoleIds: string[];
  learnedFrameIds: string[];
  scopeIds: string[];
  temporalScope?: DiscourseTemporalInterval;
  slotBindings: DiscourseSlotBinding[];
  salienceMass: number;
  evidenceSupportMass: number;
  contradictionMass: number;
  authorityClassId: string;
}

export interface DiscourseTopic {
  schema: "scce.discourse_topic.v2";
  id: string;
  statusId: string;
  anchorNodeIds: string[];
  referentIds: string[];
  claimIds: string[];
  evidenceIds: string[];
  parentTopicId?: string;
  supersedesTopicIds: string[];
  salienceMass: number;
  lastTurnIndex: number;
}

export interface DiscourseRouteSignal {
  mentionId: string;
  referentId: string;
  graphRouteCoherence: number;
  evidenceFit?: number;
  temporalFit?: number;
  topicContinuity?: number;
  contradictionPressure?: number;
  scopeFit?: number;
  topicSwitchPressure?: number;
}

export interface DiscourseBindingComponents {
  recency: number;
  salience: number;
  semanticRoleFit: number;
  slotFit: number;
  graphRouteCoherence: number;
  learnedFrameFit: number;
  topicContinuity: number;
  evidenceFit: number;
  temporalFit: number;
  contradictionPenalty: number;
  scopePenalty: number;
  topicSwitchPenalty: number;
}

export interface DiscourseBindingAlternative {
  referentId: string;
  rawScore: number;
  confidence: number;
  hardAdmissible: boolean;
  reasonIds: string[];
}

export interface DiscourseBinding {
  schema: "scce.discourse_binding.v2";
  id: string;
  mentionId: string;
  referentId: string;
  topicId: string;
  provenanceBindings: DiscourseProvenanceBinding[];
  inheritedSlotBindings: DiscourseSlotBinding[];
  components: DiscourseBindingComponents;
  rawScore: number;
  confidence: number;
  runnerUpMargin: number;
  admitted: boolean;
  reasonIds: string[];
  alternatives: DiscourseBindingAlternative[];
  /** Durable adjustment identities that changed this binding's score. */
  interpretationAdjustmentIds?: string[];
}

/**
 * A typed correction to an interpretation route.  The correction is keyed by
 * the graph-facing frame/role/slot ids that caused the original decision; it
 * never asks the resolver to parse or classify the correction surface.
 */
export interface DiscourseInterpretationAdjustment {
  schema: "scce.discourse_interpretation_adjustment.v2";
  id: string;
  semanticRoleIds: string[];
  requestedSlotIds: string[];
  learnedFrameIds: string[];
  scopeIds: string[];
  rejectedReferentIds: string[];
  preferredReferentIds: string[];
  supportMass: number;
  contradictionMass: number;
  correctionIds: string[];
}

/**
 * The typed identity available immediately before candidate selection.  It is
 * deliberately narrower than a full discourse referent: every row must still
 * point at proof-bearing evidence from the current turn.
 */
export interface DiscoursePreselectionCandidate {
  referentId: string;
  semanticRoleIds: string[];
  requestedSlotIds: string[];
  learnedFrameIds: string[];
  scopeIds: string[];
  proofEvidenceIds: string[];
}

/**
 * Proof-bearing continuity handed from the durable discourse state to the
 * surface planner.  This is a routing receipt, not a surface instruction:
 * ids remain opaque and the Mouth may only use the evidence already admitted
 * for the current turn.
 */
export interface DiscoursePlanningHandoff {
  schema: "scce.discourse_planning_handoff.v2";
  stateId: string;
  activeTopicIds: string[];
  referentIds: string[];
  claimIds: string[];
  evidenceIds: string[];
  openSlotIds: string[];
  unresolvedMentionIds: string[];
  continuityMass: number;
  expansionMass: number;
}

export interface DialogueCognitiveState {
  schema: "scce.dialogue_cognitive_state.v2";
  id: string;
  conversationId: string;
  sessionId?: string;
  observationId: string;
  turnId: string;
  turnIndex: number;
  activeTopicIds: string[];
  referents: DiscourseReferent[];
  topics: DiscourseTopic[];
  bindings: DiscourseBinding[];
  interpretationAdjustments?: DiscourseInterpretationAdjustment[];
  unresolvedMentionIds: string[];
  openSlotIds: string[];
  preferenceSnapshotIds: string[];
  correctionIds: string[];
  historyDigestIds: string[];
  queryConcatenationUsed: false;
  audit: JsonValue;
}

export interface DialogueContextEnvelope {
  schema: "scce.dialogue_context_envelope.v2";
  stateId: string;
  observationId: string;
  admittedBindings: DiscourseBinding[];
  provenanceBindingIds: string[];
  seedNodeIds: string[];
  claimIds: string[];
  evidenceIds: string[];
  sourceVersionIds: string[];
  contradictionIds: string[];
  activeTopicIds: string[];
  unresolvedMentionIds: string[];
  openSlotIds: string[];
  queryConcatenationUsed: false;
  audit: JsonValue;
}

export interface DiscourseResolverWeights {
  recency: number;
  salience: number;
  semanticRoleFit: number;
  slotFit: number;
  graphRouteCoherence: number;
  learnedFrameFit: number;
  topicContinuity: number;
  evidenceFit: number;
  temporalFit: number;
  contradictionPenalty: number;
  scopePenalty: number;
  topicSwitchPenalty: number;
}

export interface DiscourseResolverConfig {
  weights: DiscourseResolverWeights;
  recencyLambda: number;
  admissionThreshold: number;
  runnerUpMargin: number;
  minimumGraphRouteCoherence: number;
  maximumContradictionMass: number;
  minimumScopeFit: number;
  minimumTemporalFit: number;
  maximumTopicSwitchPressure: number;
  neutralCompatibilityMass: number;
  maxCandidatesPerMention: number;
  maxAlternativesPerBinding: number;
  maxActiveTopics: number;
  maxHistoryDigests: number;
}

export type DiscourseResolverConfigPatch = Partial<Omit<DiscourseResolverConfig, "weights">> & {
  weights?: Partial<DiscourseResolverWeights>;
};

export interface ResolveDiscourseStateInput {
  observation: DiscourseTurnObservation;
  previousState?: DialogueCognitiveState;
  referents?: readonly DiscourseReferent[];
  topics?: readonly DiscourseTopic[];
  routeSignals?: readonly DiscourseRouteSignal[];
  provenanceBindings?: readonly DiscourseProvenanceBinding[];
  interpretationAdjustments?: readonly DiscourseInterpretationAdjustment[];
  /** The request's typed context before selection; widens adjustment matching only, never the observation. */
  interpretationContext?: Pick<DiscoursePreselectionCandidate, "semanticRoleIds" | "requestedSlotIds" | "learnedFrameIds" | "scopeIds">;
  config?: DiscourseResolverConfigPatch;
  hasher?: Hasher;
}

export interface DiscourseResolution {
  schema: "scce.discourse_resolution.v2";
  state: DialogueCognitiveState;
  context: DialogueContextEnvelope;
  audit: JsonValue;
}

export const DEFAULT_DISCOURSE_RESOLVER_CONFIG: Readonly<DiscourseResolverConfig> = {
  weights: {
    recency: 0.68,
    salience: 0.72,
    semanticRoleFit: 0.9,
    slotFit: 0.82,
    graphRouteCoherence: 1,
    learnedFrameFit: 0.88,
    topicContinuity: 0.76,
    evidenceFit: 0.92,
    temporalFit: 0.8,
    contradictionPenalty: 1,
    scopePenalty: 1,
    topicSwitchPenalty: 0.96
  },
  recencyLambda: 0.16,
  admissionThreshold: 0.56,
  runnerUpMargin: 0.08,
  minimumGraphRouteCoherence: 0.25,
  maximumContradictionMass: 0.64,
  minimumScopeFit: 0.5,
  minimumTemporalFit: 0.25,
  maximumTopicSwitchPressure: 0.64,
  neutralCompatibilityMass: 0.5,
  maxCandidatesPerMention: 32,
  maxAlternativesPerBinding: 8,
  maxActiveTopics: 8,
  maxHistoryDigests: 64
};

/** Build the typed continuity receipt consumed by the production Mouth. */
export function createDiscoursePlanningHandoff(input: {
  state?: DialogueCognitiveState;
  dialogueDependence?: number;
  inferentialDepth?: number;
  detailDemand?: number;
}): DiscoursePlanningHandoff | undefined {
  const state = input.state;
  if (!state) return undefined;
  const activeTopicSet = new Set(state.activeTopicIds);
  const admittedBindings = state.bindings.filter(binding => binding.admitted);
  const admittedReferentIds = new Set(admittedBindings.map(binding => binding.referentId));
  const referents = state.referents.filter(referent => activeTopicSet.has(referent.topicId) || admittedReferentIds.has(referent.id));
  const referentIds = canonicalStringSet(referents.map(referent => referent.id));
  const claimIds = canonicalStringSet([
    ...referents.flatMap(referent => referent.claimIds),
    ...admittedBindings.flatMap(binding => binding.provenanceBindings.flatMap(provenance => provenance.claimIds))
  ]);
  const evidenceIds = canonicalStringSet([
    ...referents.flatMap(referent => referent.evidenceIds),
    ...admittedBindings.flatMap(binding => binding.provenanceBindings.flatMap(provenance => provenance.evidenceIds))
  ]);
  const continuityMass = clamp01(
    0.35 * Math.min(1, activeTopicSet.size / 2)
    + 0.35 * Math.min(1, referentIds.length / 2)
    + 0.3 * Math.min(1, evidenceIds.length / 2)
  );
  const typedDemand = Math.max(
    clamp01(finiteNumber(input.dialogueDependence, 0)),
    clamp01(finiteNumber(input.inferentialDepth, 0)),
    clamp01(finiteNumber(input.detailDemand, 0))
  );
  // An unresolved typed slot is a continuation obligation.  It supplies
  // expansion pressure without inspecting or classifying the request text.
  const expansionMass = clamp01(Math.max(
    typedDemand,
    state.openSlotIds.length > 0 ? 0.72 : 0,
    0.45 * continuityMass
  ));
  return {
    schema: "scce.discourse_planning_handoff.v2",
    stateId: state.id,
    activeTopicIds: canonicalStringSet(state.activeTopicIds),
    referentIds,
    claimIds,
    evidenceIds,
    openSlotIds: canonicalStringSet(state.openSlotIds),
    unresolvedMentionIds: canonicalStringSet(state.unresolvedMentionIds),
    continuityMass,
    expansionMass
  };
}

export function createDiscourseInterpretationAdjustment(
  input: Omit<DiscourseInterpretationAdjustment, "schema" | "id">
): DiscourseInterpretationAdjustment {
  const content = discourseInterpretationAdjustmentContent(input);
  return {
    schema: "scce.discourse_interpretation_adjustment.v2",
    id: `disc2.adjustment.${createHasher().digestHex(canonicalDiscourseJson(content)).slice(0, 32)}`,
    ...content
  };
}

/**
 * Adjustment identifiers belong to this schema's canonical identity domain.
 * They must remain stable when a dialogue state is validated with a caller's
 * state hasher.
 */
export function isDiscourseInterpretationAdjustment(value: unknown): value is DiscourseInterpretationAdjustment {
  const item = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  if (!item
    || item.schema !== "scce.discourse_interpretation_adjustment.v2"
    || typeof item.id !== "string"
    || !Array.isArray(item.semanticRoleIds)
    || !Array.isArray(item.requestedSlotIds)
    || !Array.isArray(item.learnedFrameIds)
    || !Array.isArray(item.scopeIds)
    || !Array.isArray(item.rejectedReferentIds)
    || !Array.isArray(item.preferredReferentIds)
    || !Array.isArray(item.correctionIds)
    || !item.semanticRoleIds.every(value => typeof value === "string")
    || !item.requestedSlotIds.every(value => typeof value === "string")
    || !item.learnedFrameIds.every(value => typeof value === "string")
    || !item.scopeIds.every(value => typeof value === "string")
    || !item.rejectedReferentIds.every(value => typeof value === "string")
    || !item.preferredReferentIds.every(value => typeof value === "string")
    || !item.correctionIds.every(value => typeof value === "string")
    || typeof item.supportMass !== "number"
    || typeof item.contradictionMass !== "number") return false;
  const canonical = createDiscourseInterpretationAdjustment({
    semanticRoleIds: item.semanticRoleIds as string[],
    requestedSlotIds: item.requestedSlotIds as string[],
    learnedFrameIds: item.learnedFrameIds as string[],
    scopeIds: item.scopeIds as string[],
    rejectedReferentIds: item.rejectedReferentIds as string[],
    preferredReferentIds: item.preferredReferentIds as string[],
    supportMass: item.supportMass,
    contradictionMass: item.contradictionMass,
    correctionIds: item.correctionIds as string[]
  });
  return canonical.id === item.id
    && canonicalStringSet(canonical.semanticRoleIds).length === canonical.semanticRoleIds.length
    && canonicalStringSet(canonical.preferredReferentIds).length > 0
    && canonicalStringSet(canonical.rejectedReferentIds).length > 0
    && canonicalStringSet(canonical.correctionIds).length > 0;
}

const DISCOURSE_REASON_IDS = {
  admitted: "disc2.r.3d09c8a1",
  confidence: "disc2.r.99f31a60",
  margin: "disc2.r.c7a55e28",
  graphRoute: "disc2.r.bf4cd60e",
  proof: "disc2.r.271a506d",
  contradictionCoherence: "disc2.r.f30b862c",
  contradiction: "disc2.r.60d1ca84",
  scope: "disc2.r.7474b8b3",
  temporal: "disc2.r.5a90e174",
  topicSwitch: "disc2.r.d92c3f06"
} as const;

const DISCOURSE_CONFIDENCE_ID = "disc2.conf.81c7342a";

interface ScoredDiscourseCandidate {
  mention: DiscourseMention;
  referent: DiscourseReferent;
  components: DiscourseBindingComponents;
  rawScore: number;
  confidence: number;
  hardReasonIds: string[];
  provenanceBindings: DiscourseProvenanceBinding[];
  inheritedSlotBindings: DiscourseSlotBinding[];
  interpretationAdjustmentIds: string[];
}

export function createDiscourseTurnObservation(
  input: Omit<DiscourseTurnObservation, "schema" | "id">,
  hasher: Hasher = createHasher()
): DiscourseTurnObservation {
  const content = discourseTurnObservationContent(input);
  return {
    schema: "scce.discourse_turn_observation.v2",
    // Derived by the function that exists for it rather than repeated here: two copies of an identity rule drift,
    // and an observation id that stops matching what derives it silently breaks every lookup keyed on it.
    id: deriveDiscourseTurnObservationId(content, hasher),
    ...content
  };
}

export function deriveDiscourseTurnObservationId(
  observation: Omit<DiscourseTurnObservation, "schema" | "id"> | DiscourseTurnObservation,
  hasher: Hasher = createHasher()
): string {
  return `disc2.observation.${hasher.digestHex(canonicalDiscourseJson(discourseTurnObservationContent(observation))).slice(0, 32)}`;
}

export function createDiscourseProvenanceBinding(
  input: Omit<DiscourseProvenanceBinding, "schema" | "id">,
  hasher: Hasher = createHasher()
): DiscourseProvenanceBinding {
  const content = discourseProvenanceBindingContent(input);
  return {
    schema: "scce.discourse_provenance_binding.v2",
    id: `disc2.provenance.${hasher.digestHex(canonicalDiscourseJson(content)).slice(0, 32)}`,
    ...content
  };
}

export function deriveDiscourseProvenanceBindingId(
  binding: Omit<DiscourseProvenanceBinding, "schema" | "id"> | DiscourseProvenanceBinding,
  hasher: Hasher = createHasher()
): string {
  return `disc2.provenance.${hasher.digestHex(canonicalDiscourseJson(discourseProvenanceBindingContent(binding))).slice(0, 32)}`;
}

export function deriveDialogueCognitiveStateId(
  state: Omit<DialogueCognitiveState, "schema" | "id" | "audit"> | DialogueCognitiveState,
  hasher: Hasher = createHasher()
): string {
  return `disc2.state.${hasher.digestHex(canonicalDiscourseJson(dialogueCognitiveStateContent(state))).slice(0, 32)}`;
}

export function resolveDiscourseState(input: ResolveDiscourseStateInput): DiscourseResolution {
  const hasher = input.hasher ?? createHasher();
  const config = normalizeDiscourseResolverConfig(input.config);
  const observation = createDiscourseTurnObservation(input.observation, hasher);
  const previousState = input.previousState?.conversationId === observation.conversationId
    && input.previousState.turnIndex < observation.turnIndex
    && input.previousState.id === deriveDialogueCognitiveStateId(input.previousState, hasher)
    ? input.previousState
    : undefined;
  const mergedReferents = mergeDiscourseRowsById(
    (previousState?.referents ?? []).map(canonicalizeDiscourseReferent),
    (input.referents ?? []).map(canonicalizeDiscourseReferent)
  );
  const mergedTopics = mergeDiscourseRowsById(
    (previousState?.topics ?? []).map(canonicalizeDiscourseTopic),
    (input.topics ?? []).map(canonicalizeDiscourseTopic)
  );
  const repairedTopology = repairDiscourseTopology(mergedReferents, mergedTopics);
  const referents = repairedTopology.referents;
  const topics = repairedTopology.topics;
  const routeSignals = discourseRouteSignalMap(input.routeSignals ?? []);
  const provenanceBindings = discourseProvenanceBindingMap(input.provenanceBindings ?? [], hasher);
  const interpretationAdjustments = mergeDiscourseInterpretationAdjustments(
    previousState?.interpretationAdjustments ?? [],
    input.interpretationAdjustments ?? []
  );
  const priorActiveTopicIds = canonicalStringSet(previousState?.activeTopicIds ?? []);
  const mentions = [...observation.mentions]
    .sort(compareDiscourseMentions);
  const requestedSlotIds = canonicalStringSet([
    ...(previousState?.openSlotIds ?? []),
    ...observation.requestedSlotIds,
    ...mentions.flatMap(mention => mention.requestedSlotIds)
  ]);
  const bindings: DiscourseBinding[] = [];
  const unresolvedMentionIds: string[] = [];

  for (const mention of mentions) {
    const scoredCandidates = candidateReferentsForMention(mention, referents)
      .map(referent => scoreDiscourseCandidate({
        mention,
        referent,
        observation,
        requestedSlotIds,
        priorActiveTopicIds,
        signal: routeSignals.get(discourseRouteSignalKey(mention.id, referent.id)),
        provenanceBindings: provenanceBindings.get(discourseRouteSignalKey(mention.id, referent.id)) ?? [],
        interpretationAdjustments,
        interpretationContext: input.interpretationContext,
        hasher,
        config
      }))
      .sort(compareScoredDiscourseCandidates);
    const hardAdmissibleCandidates = scoredCandidates.filter(candidate => candidate.hardReasonIds.length === 0);
    const selected = hardAdmissibleCandidates[0] ?? scoredCandidates[0];
    if (!selected) {
      unresolvedMentionIds.push(mention.id);
      continue;
    }
    const retainedCandidates = [
      selected,
      ...scoredCandidates.filter(candidate => candidate.referent.id !== selected.referent.id)
    ].slice(0, config.maxCandidatesPerMention);
    const runnerUpPool = selected.hardReasonIds.length === 0
      ? hardAdmissibleCandidates.filter(candidate => candidate.referent.id !== selected.referent.id)
      : scoredCandidates.filter(candidate => candidate.referent.id !== selected.referent.id);
    const runnerUp = runnerUpPool[0];
    const runnerUpMargin = clamp01(selected.confidence - (runnerUp?.confidence ?? 0));
    const reasonIds = [...selected.hardReasonIds];
    if (selected.confidence < config.admissionThreshold) reasonIds.push(DISCOURSE_REASON_IDS.confidence);
    if (runnerUpMargin < config.runnerUpMargin) reasonIds.push(DISCOURSE_REASON_IDS.margin);
    const admitted = reasonIds.length === 0;
    if (admitted) reasonIds.push(DISCOURSE_REASON_IDS.admitted);
    else unresolvedMentionIds.push(mention.id);
    const alternatives = retainedCandidates
      .filter(candidate => candidate.referent.id !== selected.referent.id)
      .slice(0, config.maxAlternativesPerBinding)
      .map(candidate => ({
        referentId: candidate.referent.id,
        rawScore: candidate.rawScore,
        confidence: candidate.confidence,
        hardAdmissible: candidate.hardReasonIds.length === 0,
        reasonIds: canonicalStringSet([
          ...candidate.hardReasonIds,
          ...(candidate.confidence < config.admissionThreshold ? [DISCOURSE_REASON_IDS.confidence] : [])
        ])
      }));
    const bindingContent: Omit<DiscourseBinding, "schema" | "id"> = {
      mentionId: mention.id,
      referentId: selected.referent.id,
      topicId: selected.referent.topicId,
      provenanceBindings: selected.provenanceBindings,
      inheritedSlotBindings: canonicalizeDiscourseSlotBindings(selected.inheritedSlotBindings),
      components: selected.components,
      rawScore: selected.rawScore,
      confidence: selected.confidence,
      runnerUpMargin,
      admitted,
      reasonIds: canonicalStringSet(reasonIds),
      alternatives,
      ...(selected.interpretationAdjustmentIds.length
        ? { interpretationAdjustmentIds: selected.interpretationAdjustmentIds }
        : {})
    };
    bindings.push({
      schema: "scce.discourse_binding.v2",
      id: `disc2.binding.${hasher.digestHex(canonicalDiscourseJson({ observationId: observation.id, ...bindingContent })).slice(0, 32)}`,
      ...bindingContent
    });
  }

  const admittedBindings = bindings.filter(binding => binding.admitted);
  const refreshedReferents = refreshAdmittedReferents(referents, admittedBindings, observation.turnIndex);
  const refreshedTopics = refreshAdmittedTopics(topics, refreshedReferents, admittedBindings, observation.turnIndex);
  const activeTopicIds = selectedActiveTopicIds({
    observation,
    admittedBindings,
    referents: refreshedReferents,
    topics: refreshedTopics,
    priorActiveTopicIds,
    maxActiveTopics: config.maxActiveTopics
  });
  const filledSlotIds = new Set(admittedBindings.flatMap(binding => (
    binding.inheritedSlotBindings.filter(proofBearingDiscourseSlotBinding).map(slot => slot.slotId)
  )));
  const openSlotIds = requestedSlotIds.filter(slotId => !filledSlotIds.has(slotId));
  const preferenceSnapshotIds = canonicalStringSet(previousState?.preferenceSnapshotIds ?? []);
  const correctionIds = canonicalStringSet([
    ...(previousState?.correctionIds ?? []),
    ...interpretationAdjustments.flatMap(adjustment => adjustment.correctionIds)
  ]);
  const historyDigestIds = uniqueStrings([...(previousState?.historyDigestIds ?? []), observation.id]).slice(-config.maxHistoryDigests);
  // What the state's history window no longer holds, it no longer carries: unretired referents grew one state to 3.6 MB.
  const windowStart = observation.turnIndex - config.maxHistoryDigests + 1;
  const activeTopicSet = new Set(activeTopicIds);
  const consideredReferentIds = new Set(bindings.flatMap(binding => [binding.referentId, ...binding.alternatives.map(alternative => alternative.referentId)]));
  const retainedReferents = refreshedReferents.filter(referent => referent.lastMentionTurnIndex >= windowStart
    || consideredReferentIds.has(referent.id)
    || activeTopicSet.has(referent.topicId));
  const retainedTopicIds = new Set(retainedReferents.map(referent => referent.topicId));
  const retained = repairDiscourseTopology(
    retainedReferents,
    refreshedTopics.filter(topic => retainedTopicIds.has(topic.id) || activeTopicSet.has(topic.id) || topic.lastTurnIndex >= windowStart)
  );
  const canonicalUnresolvedMentionIds = canonicalStringSet(unresolvedMentionIds);
  const sessionId = observation.sessionId ?? previousState?.sessionId;
  const stateContent = {
    conversationId: observation.conversationId,
    ...(sessionId ? { sessionId } : {}),
    observationId: observation.id,
    turnId: observation.turnId,
    turnIndex: observation.turnIndex,
    activeTopicIds,
    referents: retained.referents,
    topics: retained.topics,
    bindings,
    ...(interpretationAdjustments.length ? { interpretationAdjustments } : {}),
    unresolvedMentionIds: canonicalUnresolvedMentionIds,
    openSlotIds,
    preferenceSnapshotIds,
    correctionIds,
    historyDigestIds,
    queryConcatenationUsed: false as const
  };
  const stateId = deriveDialogueCognitiveStateId(stateContent, hasher);
  const state: DialogueCognitiveState = {
    schema: "scce.dialogue_cognitive_state.v2",
    id: stateId,
    ...stateContent,
    audit: toJsonValue({
      confidenceId: DISCOURSE_CONFIDENCE_ID,
      observationId: observation.id,
      mentionCount: mentions.length,
      bindingCount: bindings.length,
      admittedBindingCount: admittedBindings.length,
      interpretationAdjustmentCount: interpretationAdjustments.length,
      queryConcatenationUsed: false
    })
  };
  const admittedProvenanceBindings = admittedBindings.flatMap(binding => binding.provenanceBindings);
  const context: DialogueContextEnvelope = {
    schema: "scce.dialogue_context_envelope.v2",
    stateId,
    observationId: observation.id,
    admittedBindings,
    provenanceBindingIds: canonicalStringSet(admittedProvenanceBindings.map(binding => binding.id)),
    seedNodeIds: canonicalStringSet(admittedProvenanceBindings.flatMap(binding => binding.nodeIds)),
    claimIds: canonicalStringSet(admittedProvenanceBindings.flatMap(binding => binding.claimIds)),
    evidenceIds: canonicalStringSet(admittedProvenanceBindings.flatMap(binding => binding.evidenceIds)),
    sourceVersionIds: canonicalStringSet(admittedProvenanceBindings.flatMap(binding => binding.sourceVersionIds)),
    contradictionIds: canonicalStringSet(admittedProvenanceBindings.flatMap(binding => binding.contradictionIds)),
    activeTopicIds,
    unresolvedMentionIds: state.unresolvedMentionIds,
    openSlotIds,
    queryConcatenationUsed: false,
    audit: toJsonValue({
      confidenceId: DISCOURSE_CONFIDENCE_ID,
      bindingIds: admittedBindings.map(binding => binding.id),
      provenanceBindingIds: canonicalStringSet(admittedProvenanceBindings.map(binding => binding.id)),
      queryConcatenationUsed: false
    })
  };
  return {
    schema: "scce.discourse_resolution.v2",
    state,
    context,
    audit: toJsonValue({
      confidenceId: DISCOURSE_CONFIDENCE_ID,
      config,
      stateId,
      observationId: observation.id,
      queryConcatenationUsed: false
    })
  };
}

function normalizeDiscourseResolverConfig(patch: DiscourseResolverConfigPatch | undefined): DiscourseResolverConfig {
  const defaults = DEFAULT_DISCOURSE_RESOLVER_CONFIG;
  const boundedWeight = (value: number | undefined, fallback: number) => clamp01(finiteNumber(value, fallback));
  const boundedCount = (value: number | undefined, fallback: number, maximum: number) => Math.max(1, Math.min(maximum, Math.floor(finiteNumber(value, fallback))));
  return {
    weights: {
      recency: boundedWeight(patch?.weights?.recency, defaults.weights.recency),
      salience: boundedWeight(patch?.weights?.salience, defaults.weights.salience),
      semanticRoleFit: boundedWeight(patch?.weights?.semanticRoleFit, defaults.weights.semanticRoleFit),
      slotFit: boundedWeight(patch?.weights?.slotFit, defaults.weights.slotFit),
      graphRouteCoherence: boundedWeight(patch?.weights?.graphRouteCoherence, defaults.weights.graphRouteCoherence),
      learnedFrameFit: boundedWeight(patch?.weights?.learnedFrameFit, defaults.weights.learnedFrameFit),
      topicContinuity: boundedWeight(patch?.weights?.topicContinuity, defaults.weights.topicContinuity),
      evidenceFit: boundedWeight(patch?.weights?.evidenceFit, defaults.weights.evidenceFit),
      temporalFit: boundedWeight(patch?.weights?.temporalFit, defaults.weights.temporalFit),
      contradictionPenalty: boundedWeight(patch?.weights?.contradictionPenalty, defaults.weights.contradictionPenalty),
      scopePenalty: boundedWeight(patch?.weights?.scopePenalty, defaults.weights.scopePenalty),
      topicSwitchPenalty: boundedWeight(patch?.weights?.topicSwitchPenalty, defaults.weights.topicSwitchPenalty)
    },
    recencyLambda: clamp01(finiteNumber(patch?.recencyLambda, defaults.recencyLambda)),
    admissionThreshold: clamp01(finiteNumber(patch?.admissionThreshold, defaults.admissionThreshold)),
    runnerUpMargin: clamp01(finiteNumber(patch?.runnerUpMargin, defaults.runnerUpMargin)),
    minimumGraphRouteCoherence: clamp01(finiteNumber(patch?.minimumGraphRouteCoherence, defaults.minimumGraphRouteCoherence)),
    maximumContradictionMass: clamp01(finiteNumber(patch?.maximumContradictionMass, defaults.maximumContradictionMass)),
    minimumScopeFit: clamp01(finiteNumber(patch?.minimumScopeFit, defaults.minimumScopeFit)),
    minimumTemporalFit: clamp01(finiteNumber(patch?.minimumTemporalFit, defaults.minimumTemporalFit)),
    maximumTopicSwitchPressure: clamp01(finiteNumber(patch?.maximumTopicSwitchPressure, defaults.maximumTopicSwitchPressure)),
    neutralCompatibilityMass: clamp01(finiteNumber(patch?.neutralCompatibilityMass, defaults.neutralCompatibilityMass)),
    maxCandidatesPerMention: boundedCount(patch?.maxCandidatesPerMention, defaults.maxCandidatesPerMention, 256),
    maxAlternativesPerBinding: boundedCount(patch?.maxAlternativesPerBinding, defaults.maxAlternativesPerBinding, 64),
    maxActiveTopics: boundedCount(patch?.maxActiveTopics, defaults.maxActiveTopics, 64),
    maxHistoryDigests: boundedCount(patch?.maxHistoryDigests, defaults.maxHistoryDigests, 512)
  };
}

function scoreDiscourseCandidate(input: {
  mention: DiscourseMention;
  referent: DiscourseReferent;
  observation: DiscourseTurnObservation;
  requestedSlotIds: readonly string[];
  priorActiveTopicIds: readonly string[];
  signal?: DiscourseRouteSignal;
  provenanceBindings: readonly DiscourseProvenanceBinding[];
  interpretationAdjustments: readonly DiscourseInterpretationAdjustment[];
  interpretationContext?: ResolveDiscourseStateInput["interpretationContext"];
  hasher: Hasher;
  config: DiscourseResolverConfig;
}): ScoredDiscourseCandidate {
  const { mention, referent, observation, signal, config } = input;
  const validProvenanceBindings = canonicalizeCandidateProvenanceBindings({
    bindings: input.provenanceBindings,
    observationId: observation.id,
    mentionId: mention.id,
    referent,
    hasher: input.hasher
  });
  const contradictionCoherent = discourseContradictionCoherent(referent)
    && sameCanonicalStringSet(
      validProvenanceBindings.flatMap(binding => binding.contradictionIds),
      referent.contradictionIds
    );
  const candidateNodeFit = setCompatibilityMass(mention.candidateNodeIds, referent.nodeIds, config.neutralCompatibilityMass);
  const roleFit = setCompatibilityMass(mention.semanticRoleIds, referent.semanticRoleIds, config.neutralCompatibilityMass);
  const requestedSlotIds = new Set(input.requestedSlotIds);
  const provedNodeIds = new Set(validProvenanceBindings.flatMap(binding => binding.nodeIds));
  const provedClaimIds = new Set(validProvenanceBindings.flatMap(binding => binding.claimIds));
  const provedEvidenceIds = new Set(validProvenanceBindings.flatMap(binding => binding.evidenceIds));
  const inheritedSlotBindings = canonicalizeDiscourseSlotBindings(
    referent.slotBindings.filter(slot => requestedSlotIds.has(slot.slotId)
      && proofBearingDiscourseSlotBinding(slot)
      && slot.nodeIds.every(id => provedNodeIds.has(id))
      && slot.claimIds.every(id => provedClaimIds.has(id))
      && slot.evidenceIds.every(id => provedEvidenceIds.has(id)))
  );
  const filledSlotIds = new Set(inheritedSlotBindings.map(slot => slot.slotId));
  const slotFit = requestedSlotIds.size
    ? clamp01(filledSlotIds.size / requestedSlotIds.size)
    : config.neutralCompatibilityMass;
  const frameFit = setCompatibilityMass(
    canonicalStringSet([...observation.learnedFrameIds, ...mention.learnedFrameIds]),
    referent.learnedFrameIds,
    config.neutralCompatibilityMass
  );
  const explicitAnchorFit = setIntersectionMass(observation.explicitAnchorNodeIds, referent.nodeIds);
  const graphRouteCoherence = clamp01(signal?.graphRouteCoherence ?? 0);
  const temporalFitBase = temporalCompatibilityMass(observation.temporalScope, referent.temporalScope, config.neutralCompatibilityMass);
  const temporalFit = clamp01(signal?.temporalFit === undefined ? temporalFitBase : Math.min(temporalFitBase, clamp01(signal.temporalFit)));
  const scopeFitBase = setRequiredScopeFit(canonicalStringSet([...observation.scopeIds, ...mention.scopeIds]), referent.scopeIds);
  const scopeFit = clamp01(signal?.scopeFit === undefined ? scopeFitBase : Math.min(scopeFitBase, clamp01(signal.scopeFit)));
  const topicContinuityBase = observation.explicitAnchorNodeIds.length
    ? explicitAnchorFit
    : input.priorActiveTopicIds.length
      ? input.priorActiveTopicIds.includes(referent.topicId) ? 1 : 0
      : config.neutralCompatibilityMass;
  const topicContinuity = clamp01(signal?.topicContinuity === undefined ? topicContinuityBase : Math.min(topicContinuityBase, clamp01(signal.topicContinuity)));
  const evidenceFitBase = validProvenanceBindings.length ? clamp01(referent.evidenceSupportMass) : 0;
  const evidenceFit = clamp01(signal?.evidenceFit === undefined ? evidenceFitBase : Math.min(evidenceFitBase, clamp01(signal.evidenceFit)));
  const topicSwitchPenaltyBase = observation.explicitAnchorNodeIds.length && explicitAnchorFit === 0 ? 1 : 0;
  const topicSwitchPenalty = clamp01(Math.max(topicSwitchPenaltyBase, signal?.topicSwitchPressure ?? 0));
  const contradictionPenalty = clamp01(Math.max(referent.contradictionMass, signal?.contradictionPressure ?? 0));
  const interpretationSelection = interpretationAdjustmentSelectionForTypedCandidate({
    candidate: {
      referentId: referent.id,
      semanticRoleIds: canonicalStringSet([...mention.semanticRoleIds, ...input.interpretationContext?.semanticRoleIds ?? []]),
      requestedSlotIds: canonicalStringSet([...input.requestedSlotIds, ...mention.requestedSlotIds, ...input.interpretationContext?.requestedSlotIds ?? []]),
      learnedFrameIds: canonicalStringSet([...observation.learnedFrameIds, ...mention.learnedFrameIds, ...input.interpretationContext?.learnedFrameIds ?? []]),
      scopeIds: canonicalStringSet([...observation.scopeIds, ...mention.scopeIds, ...input.interpretationContext?.scopeIds ?? []]),
      proofEvidenceIds: canonicalStringSet(validProvenanceBindings.flatMap(binding => binding.evidenceIds))
    },
    adjustments: input.interpretationAdjustments
  });
  const interpretationDelta = interpretationSelection.delta;
  const components: DiscourseBindingComponents = {
    recency: clamp01(Math.exp(-config.recencyLambda * Math.max(0, observation.turnIndex - referent.lastMentionTurnIndex))),
    salience: clamp01(referent.salienceMass),
    semanticRoleFit: roleFit,
    slotFit,
    graphRouteCoherence,
    learnedFrameFit: frameFit,
    topicContinuity,
    evidenceFit,
    temporalFit,
    contradictionPenalty,
    scopePenalty: clamp01(1 - scopeFit),
    topicSwitchPenalty
  };
  const positiveRows: Array<[number, number]> = [
    [config.weights.recency, components.recency],
    [config.weights.salience, components.salience],
    [config.weights.semanticRoleFit, components.semanticRoleFit],
    [config.weights.slotFit, components.slotFit],
    [config.weights.graphRouteCoherence, components.graphRouteCoherence],
    [config.weights.learnedFrameFit, components.learnedFrameFit],
    [config.weights.topicContinuity, components.topicContinuity],
    [config.weights.evidenceFit, components.evidenceFit],
    [config.weights.temporalFit, components.temporalFit]
  ];
  const penaltyRows: Array<[number, number]> = [
    [config.weights.contradictionPenalty, components.contradictionPenalty],
    [config.weights.scopePenalty, components.scopePenalty],
    [config.weights.topicSwitchPenalty, components.topicSwitchPenalty]
  ];
  const positiveMass = boundedWeightedMean(positiveRows);
  const penaltyMass = boundedWeightedMean(penaltyRows);
  const rawScore = clamp01(positiveMass * (1 - penaltyMass) + interpretationDelta);
  const hardReasonIds: string[] = [];
  if (!signal || graphRouteCoherence < config.minimumGraphRouteCoherence) hardReasonIds.push(DISCOURSE_REASON_IDS.graphRoute);
  if (!validProvenanceBindings.length) hardReasonIds.push(DISCOURSE_REASON_IDS.proof);
  if (!contradictionCoherent) hardReasonIds.push(DISCOURSE_REASON_IDS.contradictionCoherence);
  if (contradictionPenalty > config.maximumContradictionMass) hardReasonIds.push(DISCOURSE_REASON_IDS.contradiction);
  if (scopeFit < config.minimumScopeFit) hardReasonIds.push(DISCOURSE_REASON_IDS.scope);
  if (temporalFit < config.minimumTemporalFit) hardReasonIds.push(DISCOURSE_REASON_IDS.temporal);
  if (topicSwitchPenalty > config.maximumTopicSwitchPressure) hardReasonIds.push(DISCOURSE_REASON_IDS.topicSwitch);
  return {
    mention,
    referent,
    components,
    rawScore,
    confidence: rawScore,
    hardReasonIds,
    provenanceBindings: validProvenanceBindings,
    inheritedSlotBindings,
    interpretationAdjustmentIds: interpretationSelection.adjustmentIds
  };
}

function candidateReferentsForMention(mention: DiscourseMention, referents: readonly DiscourseReferent[]): DiscourseReferent[] {
  const explicitReferentIds = new Set(canonicalStringSet(mention.candidateReferentIds));
  if (explicitReferentIds.size) return referents.filter(referent => explicitReferentIds.has(referent.id));
  const candidateNodeIds = new Set(canonicalStringSet(mention.candidateNodeIds));
  if (candidateNodeIds.size) {
    const nodeMatched = referents.filter(referent => referent.nodeIds.some(nodeId => candidateNodeIds.has(nodeId)));
    if (nodeMatched.length) return nodeMatched;
  }
  return [...referents];
}

function selectedActiveTopicIds(input: {
  observation: DiscourseTurnObservation;
  admittedBindings: readonly DiscourseBinding[];
  referents: readonly DiscourseReferent[];
  topics: readonly DiscourseTopic[];
  priorActiveTopicIds: readonly string[];
  maxActiveTopics: number;
}): string[] {
  const explicitAnchorIds = new Set(canonicalStringSet(input.observation.explicitAnchorNodeIds));
  const explicitTopicIds = explicitAnchorIds.size
    ? canonicalStringSet([
      ...input.referents.filter(referent => referent.nodeIds.some(id => explicitAnchorIds.has(id))).map(referent => referent.topicId),
      ...input.topics.filter(topic => topic.anchorNodeIds.some(id => explicitAnchorIds.has(id))).map(topic => topic.id)
    ])
    : [];
  const admittedTopicIds = canonicalStringSet(input.admittedBindings.map(binding => binding.topicId));
  if (explicitAnchorIds.size) return prioritizedStringSet(admittedTopicIds, explicitTopicIds, input.maxActiveTopics);
  return prioritizedStringSet(admittedTopicIds, input.priorActiveTopicIds, input.maxActiveTopics);
}

function discourseRouteSignalMap(signals: readonly DiscourseRouteSignal[]): Map<string, DiscourseRouteSignal> {
  const ordered = signals.map(canonicalizeDiscourseRouteSignal).sort((left, right) => {
    const keyOrder = compareCodePoints(
      discourseRouteSignalKey(left.mentionId, left.referentId),
      discourseRouteSignalKey(right.mentionId, right.referentId)
    );
    if (keyOrder !== 0) return keyOrder;
    return compareCodePoints(canonicalDiscourseJson(left), canonicalDiscourseJson(right));
  });
  const out = new Map<string, DiscourseRouteSignal>();
  for (const signal of ordered) {
    const key = discourseRouteSignalKey(signal.mentionId, signal.referentId);
    if (!out.has(key)) out.set(key, signal);
  }
  return out;
}

function discourseProvenanceBindingMap(
  bindings: readonly DiscourseProvenanceBinding[],
  hasher: Hasher
): Map<string, DiscourseProvenanceBinding[]> {
  const out = new Map<string, DiscourseProvenanceBinding[]>();
  for (const binding of bindings) {
    if (binding.schema !== "scce.discourse_provenance_binding.v2") continue;
    const canonical = createDiscourseProvenanceBinding(binding, hasher);
    if (canonical.id !== binding.id) continue;
    const key = discourseRouteSignalKey(canonical.mentionId, canonical.referentId);
    const rows = out.get(key) ?? [];
    if (!rows.some(row => row.id === canonical.id)) rows.push(canonical);
    out.set(key, rows.sort((left, right) => compareCodePoints(left.id, right.id)));
  }
  return out;
}

function canonicalizeCandidateProvenanceBindings(input: {
  bindings: readonly DiscourseProvenanceBinding[];
  observationId: string;
  mentionId: string;
  referent: DiscourseReferent;
  hasher: Hasher;
}): DiscourseProvenanceBinding[] {
  const byId = new Map<string, DiscourseProvenanceBinding>();
  for (const binding of input.bindings) {
    const canonical = createDiscourseProvenanceBinding(binding, input.hasher);
    if (canonical.id !== binding.id
      || canonical.observationId !== input.observationId
      || canonical.mentionId !== input.mentionId
      || canonical.referentId !== input.referent.id
      || !isDiscourseProvenanceBindingForReferent(canonical, input.referent, input.hasher)) continue;
    byId.set(canonical.id, canonical);
  }
  return [...byId.values()].sort((left, right) => compareCodePoints(left.id, right.id));
}

export function isDiscourseProvenanceBindingForReferent(
  binding: DiscourseProvenanceBinding,
  referent: DiscourseReferent,
  hasher: Hasher = createHasher()
): boolean {
  if (binding.schema !== "scce.discourse_provenance_binding.v2"
    || binding.id !== deriveDiscourseProvenanceBindingId(binding, hasher)
    || !binding.observationId.trim()
    || !binding.mentionId.trim()
    || !binding.referentId.trim()
    || !binding.routeId.trim()
    || binding.referentId !== referent.id) return false;
  const allowedNodeIds = canonicalStringSet([
    ...referent.nodeIds,
    ...referent.slotBindings.flatMap(slot => slot.nodeIds)
  ]);
  const allowedClaimIds = canonicalStringSet([
    ...referent.claimIds,
    ...referent.slotBindings.flatMap(slot => slot.claimIds)
  ]);
  const allowedEvidenceIds = canonicalStringSet([
    ...referent.evidenceIds,
    ...referent.slotBindings.flatMap(slot => slot.evidenceIds)
  ]);
  return binding.evidenceIds.length > 0
    && binding.sourceVersionIds.length > 0
    && binding.nodeIds.length + binding.claimIds.length > 0
    && isSubset(binding.nodeIds, allowedNodeIds)
    && isSubset(binding.claimIds, allowedClaimIds)
    && isSubset(binding.evidenceIds, allowedEvidenceIds)
    && isSubset(binding.sourceVersionIds, referent.sourceVersionIds)
    && isSubset(binding.contradictionIds, referent.contradictionIds);
}

function discourseRouteSignalKey(mentionId: string, referentId: string): string {
  return `${mentionId}\u001f${referentId}`;
}

function compareScoredDiscourseCandidates(left: ScoredDiscourseCandidate, right: ScoredDiscourseCandidate): number {
  return right.confidence - left.confidence || right.rawScore - left.rawScore || compareCodePoints(left.referent.id, right.referent.id);
}

function setCompatibilityMass(left: readonly string[], right: readonly string[], neutral: number): number {
  const leftSet = new Set(canonicalStringSet(left));
  const rightSet = new Set(canonicalStringSet(right));
  if (!leftSet.size && !rightSet.size) return neutral;
  if (!leftSet.size || !rightSet.size) return 0;
  let intersection = 0;
  for (const value of leftSet) if (rightSet.has(value)) intersection++;
  return clamp01(intersection / new Set([...leftSet, ...rightSet]).size);
}

function setIntersectionMass(left: readonly string[], right: readonly string[]): number {
  const leftSet = new Set(canonicalStringSet(left));
  const rightSet = new Set(canonicalStringSet(right));
  if (!leftSet.size || !rightSet.size) return 0;
  let intersection = 0;
  for (const value of leftSet) if (rightSet.has(value)) intersection++;
  return clamp01(intersection / Math.max(1, Math.min(leftSet.size, rightSet.size)));
}

function setRequiredScopeFit(required: readonly string[], available: readonly string[]): number {
  const requiredSet = new Set(canonicalStringSet(required));
  const availableSet = new Set(canonicalStringSet(available));
  if (!requiredSet.size) return 1;
  if (!availableSet.size) return 0;
  let intersection = 0;
  for (const value of requiredSet) if (availableSet.has(value)) intersection++;
  return clamp01(intersection / requiredSet.size);
}

function isSubset(values: readonly string[], allowed: readonly string[]): boolean {
  const allowedSet = new Set(canonicalStringSet(allowed));
  return canonicalStringSet(values).every(value => allowedSet.has(value));
}

function sameCanonicalStringSet(left: readonly string[], right: readonly string[]): boolean {
  const canonicalLeft = canonicalStringSet(left);
  const canonicalRight = canonicalStringSet(right);
  return canonicalLeft.length === canonicalRight.length
    && canonicalLeft.every((value, index) => value === canonicalRight[index]);
}

function discourseContradictionCoherent(referent: DiscourseReferent): boolean {
  const contradictionCount = canonicalStringSet(referent.contradictionIds).length;
  return contradictionCount === 0 ? referent.contradictionMass === 0 : referent.contradictionMass > 0;
}

function temporalCompatibilityMass(left: DiscourseTemporalInterval | undefined, right: DiscourseTemporalInterval | undefined, neutral: number): number {
  if (!left || !right) return neutral;
  const leftEnd = Number.isFinite(left.validTo) ? left.validTo! : Number.POSITIVE_INFINITY;
  const rightEnd = Number.isFinite(right.validTo) ? right.validTo! : Number.POSITIVE_INFINITY;
  return Math.max(left.validFrom, right.validFrom) <= Math.min(leftEnd, rightEnd) ? 1 : 0;
}

function boundedWeightedMean(rows: readonly (readonly [number, number])[]): number {
  let numerator = 0;
  let denominator = 0;
  for (const [rawWeight, rawValue] of rows) {
    const weight = clamp01(finiteNumber(rawWeight, 0));
    if (weight <= 0) continue;
    numerator += weight * clamp01(finiteNumber(rawValue, 0));
    denominator += weight;
  }
  return denominator > 0 ? clamp01(numerator / denominator) : 0;
}

function finiteNumber(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function proofBearingDiscourseSlotBinding(binding: DiscourseSlotBinding): boolean {
  return canonicalStringSet(binding.evidenceIds).length > 0
    && canonicalStringSet([...binding.nodeIds, ...binding.claimIds]).length > 0;
}

function canonicalizeDiscourseSlotBinding(binding: DiscourseSlotBinding): DiscourseSlotBinding {
  return {
    slotId: binding.slotId.trim(),
    nodeIds: canonicalStringSet(binding.nodeIds),
    claimIds: canonicalStringSet(binding.claimIds),
    evidenceIds: canonicalStringSet(binding.evidenceIds)
  };
}

function canonicalizeDiscourseSlotBindings(bindings: readonly DiscourseSlotBinding[]): DiscourseSlotBinding[] {
  const byContent = new Map<string, DiscourseSlotBinding>();
  for (const binding of bindings.map(canonicalizeDiscourseSlotBinding)) {
    const key = canonicalDiscourseJson(binding);
    if (!byContent.has(key)) byContent.set(key, binding);
  }
  return [...byContent.values()].sort((left, right) => (
    compareCodePoints(left.slotId, right.slotId)
    || compareCodePoints(canonicalDiscourseJson(left), canonicalDiscourseJson(right))
  ));
}

function discourseTurnObservationContent(
  observation: Omit<DiscourseTurnObservation, "schema" | "id"> | DiscourseTurnObservation
): Omit<DiscourseTurnObservation, "schema" | "id"> {
  const mentions = observation.mentions.map(canonicalizeDiscourseMention).sort((left, right) => (
    compareDiscourseMentions(left, right)
  ));
  const sessionId = observation.sessionId?.trim();
  const languageProfileId = observation.languageProfileId?.trim();
  const scriptProfileId = observation.scriptProfileId?.trim();
  return {
    conversationId: observation.conversationId.trim(),
    ...(sessionId ? { sessionId } : {}),
    turnId: observation.turnId.trim(),
    turnIndex: Math.max(0, Math.floor(finiteNumber(observation.turnIndex, 0))),
    roleId: observation.roleId.trim(),
    surfaceHash: observation.surfaceHash.trim(),
    ...(languageProfileId ? { languageProfileId } : {}),
    ...(scriptProfileId ? { scriptProfileId } : {}),
    learnedFrameIds: canonicalStringSet(observation.learnedFrameIds),
    requestedSlotIds: canonicalStringSet(observation.requestedSlotIds),
    explicitAnchorNodeIds: canonicalStringSet(observation.explicitAnchorNodeIds),
    scopeIds: canonicalStringSet(observation.scopeIds),
    ...(observation.temporalScope ? { temporalScope: canonicalizeDiscourseTemporalInterval(observation.temporalScope) } : {}),
    mentions
  };
}

function canonicalizeDiscourseMention(mention: DiscourseMention): DiscourseMention {
  const span = mention.span
    ? (() => {
      const start = Math.max(0, Math.floor(finiteNumber(mention.span?.start, 0)));
      const end = Math.max(start, Math.floor(finiteNumber(mention.span?.end, start)));
      return { start, end };
    })()
    : undefined;
  const sourceIdentityIds = canonicalStringSet(mention.sourceIdentityIds ?? []);
  if (!span && !sourceIdentityIds.length) throw new Error("discourse mention requires a real span or source identity");
  return {
    schema: "scce.discourse_mention.v2",
    id: mention.id.trim(),
    ...(span ? { span } : {}),
    ...(sourceIdentityIds.length ? { sourceIdentityIds } : {}),
    kindId: mention.kindId.trim(),
    surfaceHash: mention.surfaceHash.trim(),
    semanticRoleIds: canonicalStringSet(mention.semanticRoleIds),
    requestedSlotIds: canonicalStringSet(mention.requestedSlotIds),
    learnedFrameIds: canonicalStringSet(mention.learnedFrameIds),
    candidateNodeIds: canonicalStringSet(mention.candidateNodeIds),
    candidateReferentIds: canonicalStringSet(mention.candidateReferentIds),
    scopeIds: canonicalStringSet(mention.scopeIds)
  };
}

function compareDiscourseMentions(left: DiscourseMention, right: DiscourseMention): number {
  const leftStart = left.span?.start ?? Number.MAX_SAFE_INTEGER;
  const rightStart = right.span?.start ?? Number.MAX_SAFE_INTEGER;
  const leftEnd = left.span?.end ?? Number.MAX_SAFE_INTEGER;
  const rightEnd = right.span?.end ?? Number.MAX_SAFE_INTEGER;
  return leftStart - rightStart || leftEnd - rightEnd || compareCodePoints(left.id, right.id);
}

function discourseProvenanceBindingContent(
  binding: Omit<DiscourseProvenanceBinding, "schema" | "id"> | DiscourseProvenanceBinding
): Omit<DiscourseProvenanceBinding, "schema" | "id"> {
  return {
    observationId: binding.observationId.trim(),
    mentionId: binding.mentionId.trim(),
    referentId: binding.referentId.trim(),
    routeId: binding.routeId.trim(),
    nodeIds: canonicalStringSet(binding.nodeIds),
    claimIds: canonicalStringSet(binding.claimIds),
    evidenceIds: canonicalStringSet(binding.evidenceIds),
    sourceVersionIds: canonicalStringSet(binding.sourceVersionIds),
    contradictionIds: canonicalStringSet(binding.contradictionIds)
  };
}

function dialogueCognitiveStateContent(
  state: Omit<DialogueCognitiveState, "schema" | "id" | "audit"> | DialogueCognitiveState
): Omit<DialogueCognitiveState, "schema" | "id" | "audit"> {
  return {
    conversationId: state.conversationId,
    ...(state.sessionId ? { sessionId: state.sessionId } : {}),
    observationId: state.observationId,
    turnId: state.turnId,
    turnIndex: state.turnIndex,
    activeTopicIds: state.activeTopicIds,
    referents: state.referents,
    topics: state.topics,
    bindings: state.bindings,
    ...(state.interpretationAdjustments?.length ? { interpretationAdjustments: state.interpretationAdjustments } : {}),
    unresolvedMentionIds: state.unresolvedMentionIds,
    openSlotIds: state.openSlotIds,
    preferenceSnapshotIds: state.preferenceSnapshotIds,
    correctionIds: state.correctionIds,
    historyDigestIds: state.historyDigestIds,
    queryConcatenationUsed: false
  };
}

function canonicalizeDiscourseReferent(referent: DiscourseReferent): DiscourseReferent {
  return {
    schema: "scce.discourse_referent.v2",
    id: referent.id.trim(),
    topicId: referent.topicId.trim(),
    introducedTurnId: referent.introducedTurnId.trim(),
    introducedTurnIndex: Math.floor(finiteNumber(referent.introducedTurnIndex, 0)),
    lastMentionTurnIndex: Math.floor(finiteNumber(referent.lastMentionTurnIndex, 0)),
    nodeIds: canonicalStringSet(referent.nodeIds),
    claimIds: canonicalStringSet(referent.claimIds),
    relationIds: canonicalStringSet(referent.relationIds),
    evidenceIds: canonicalStringSet(referent.evidenceIds),
    sourceVersionIds: canonicalStringSet(referent.sourceVersionIds),
    contradictionIds: canonicalStringSet(referent.contradictionIds),
    semanticRoleIds: canonicalStringSet(referent.semanticRoleIds),
    learnedFrameIds: canonicalStringSet(referent.learnedFrameIds),
    scopeIds: canonicalStringSet(referent.scopeIds),
    ...(referent.temporalScope ? { temporalScope: canonicalizeDiscourseTemporalInterval(referent.temporalScope) } : {}),
    slotBindings: canonicalizeDiscourseSlotBindings(referent.slotBindings),
    salienceMass: clamp01(finiteNumber(referent.salienceMass, 0)),
    evidenceSupportMass: clamp01(finiteNumber(referent.evidenceSupportMass, 0)),
    contradictionMass: clamp01(finiteNumber(referent.contradictionMass, 0)),
    authorityClassId: referent.authorityClassId.trim()
  };
}

function canonicalizeDiscourseTopic(topic: DiscourseTopic): DiscourseTopic {
  return {
    schema: "scce.discourse_topic.v2",
    id: topic.id.trim(),
    statusId: topic.statusId.trim(),
    anchorNodeIds: canonicalStringSet(topic.anchorNodeIds),
    referentIds: canonicalStringSet(topic.referentIds),
    claimIds: canonicalStringSet(topic.claimIds),
    evidenceIds: canonicalStringSet(topic.evidenceIds),
    ...(topic.parentTopicId ? { parentTopicId: topic.parentTopicId.trim() } : {}),
    supersedesTopicIds: canonicalStringSet(topic.supersedesTopicIds),
    salienceMass: clamp01(finiteNumber(topic.salienceMass, 0)),
    lastTurnIndex: Math.floor(finiteNumber(topic.lastTurnIndex, 0))
  };
}

function canonicalizeDiscourseTemporalInterval(interval: DiscourseTemporalInterval): DiscourseTemporalInterval {
  return {
    validFrom: finiteNumber(interval.validFrom, 0),
    ...(interval.validTo !== undefined ? { validTo: finiteNumber(interval.validTo, interval.validFrom) } : {})
  };
}

function mergeDiscourseInterpretationAdjustments(
  previous: readonly DiscourseInterpretationAdjustment[],
  incoming: readonly DiscourseInterpretationAdjustment[]
): DiscourseInterpretationAdjustment[] {
  const byId = new Map<string, DiscourseInterpretationAdjustment>();
  for (const adjustment of previous) {
    if (!isDiscourseInterpretationAdjustment(adjustment)) continue;
    byId.set(adjustment.id, canonicalizeDiscourseInterpretationAdjustment(adjustment));
  }
  // Incoming observations are newer than the previous state.  Delete before
  // setting so a repeated adjustment is refreshed to the newest position.
  for (const adjustment of incoming) {
    if (!isDiscourseInterpretationAdjustment(adjustment)) continue;
    const canonical = canonicalizeDiscourseInterpretationAdjustment(adjustment);
    byId.delete(canonical.id);
    byId.set(canonical.id, canonical);
  }
  return [...byId.values()].slice(-128);
}

function canonicalizeDiscourseInterpretationAdjustment(
  adjustment: DiscourseInterpretationAdjustment
): DiscourseInterpretationAdjustment {
  return {
    schema: "scce.discourse_interpretation_adjustment.v2",
    id: adjustment.id.trim(),
    semanticRoleIds: canonicalStringSet(adjustment.semanticRoleIds),
    requestedSlotIds: canonicalStringSet(adjustment.requestedSlotIds),
    learnedFrameIds: canonicalStringSet(adjustment.learnedFrameIds),
    scopeIds: canonicalStringSet(adjustment.scopeIds),
    rejectedReferentIds: canonicalStringSet(adjustment.rejectedReferentIds),
    preferredReferentIds: canonicalStringSet(adjustment.preferredReferentIds),
    supportMass: clamp01(finiteNumber(adjustment.supportMass, 0)),
    contradictionMass: clamp01(finiteNumber(adjustment.contradictionMass, 0)),
    correctionIds: canonicalStringSet(adjustment.correctionIds)
  };
}

function discourseInterpretationAdjustmentContent(
  adjustment: Omit<DiscourseInterpretationAdjustment, "schema" | "id"> | DiscourseInterpretationAdjustment
): Omit<DiscourseInterpretationAdjustment, "schema" | "id"> {
  return {
    semanticRoleIds: canonicalStringSet(adjustment.semanticRoleIds),
    requestedSlotIds: canonicalStringSet(adjustment.requestedSlotIds),
    learnedFrameIds: canonicalStringSet(adjustment.learnedFrameIds),
    scopeIds: canonicalStringSet(adjustment.scopeIds),
    rejectedReferentIds: canonicalStringSet(adjustment.rejectedReferentIds),
    preferredReferentIds: canonicalStringSet(adjustment.preferredReferentIds),
    supportMass: clamp01(finiteNumber(adjustment.supportMass, 0)),
    contradictionMass: clamp01(finiteNumber(adjustment.contradictionMass, 0)),
    correctionIds: canonicalStringSet(adjustment.correctionIds)
  };
}

/**
 * Returns the learned route preference that is admissible for one current
 * typed candidate.  The candidate must retain proof-bearing evidence; the
 * adjustment can change ordering only after its typed context matches.
 */
export function interpretationAdjustmentDeltaForTypedCandidate(input: {
  candidate: DiscoursePreselectionCandidate;
  adjustments: readonly DiscourseInterpretationAdjustment[];
}): number {
  return interpretationAdjustmentSelectionForTypedCandidate(input).delta;
}

export function interpretationAdjustmentSelectionForTypedCandidate(input: {
  candidate: DiscoursePreselectionCandidate;
  adjustments: readonly DiscourseInterpretationAdjustment[];
}): { delta: number; adjustmentIds: string[] } {
  if (!canonicalStringSet(input.candidate.proofEvidenceIds).length) return { delta: 0, adjustmentIds: [] };
  let delta = 0;
  const adjustmentIds: string[] = [];
  for (const adjustment of input.adjustments) {
    if (!isDiscourseInterpretationAdjustment(adjustment)) continue;
    const contextRows = [
      [input.candidate.semanticRoleIds, adjustment.semanticRoleIds],
      [input.candidate.requestedSlotIds, adjustment.requestedSlotIds],
      [input.candidate.learnedFrameIds, adjustment.learnedFrameIds],
      [input.candidate.scopeIds, adjustment.scopeIds]
    ] as const;
    const constrainedRows = contextRows.filter(([, expected]) => expected.length);
    if (!constrainedRows.length) continue;
    const compatibility = constrainedRows.map(([actual, expected]) => setCompatibilityMass(actual, expected, 0));
    // A correction is scoped by every typed dimension it records.  One
    // coincidental role match cannot override a conflicting frame, slot, or
    // source scope.
    if (compatibility.some(value => value <= 0)) continue;
    const contextFit = boundedWeightedMean(compatibility.map(value => [1, value] as const));
    const preferred = adjustment.preferredReferentIds.includes(input.candidate.referentId);
    const rejected = adjustment.rejectedReferentIds.includes(input.candidate.referentId);
    const adjustmentDelta = (preferred ? 0.42 * contextFit * adjustment.supportMass : 0)
      - (rejected ? 0.42 * contextFit * adjustment.contradictionMass : 0);
    if (!adjustmentDelta) continue;
    delta += adjustmentDelta;
    adjustmentIds.push(adjustment.id);
  }
  return {
    delta: Math.max(-0.42, Math.min(0.42, delta)),
    adjustmentIds: canonicalStringSet(adjustmentIds)
  };
}

function canonicalizeDiscourseRouteSignal(signal: DiscourseRouteSignal): DiscourseRouteSignal {
  return {
    mentionId: signal.mentionId.trim(),
    referentId: signal.referentId.trim(),
    graphRouteCoherence: clamp01(finiteNumber(signal.graphRouteCoherence, 0)),
    ...(signal.evidenceFit !== undefined ? { evidenceFit: clamp01(finiteNumber(signal.evidenceFit, 0)) } : {}),
    ...(signal.temporalFit !== undefined ? { temporalFit: clamp01(finiteNumber(signal.temporalFit, 0)) } : {}),
    ...(signal.topicContinuity !== undefined ? { topicContinuity: clamp01(finiteNumber(signal.topicContinuity, 0)) } : {}),
    ...(signal.contradictionPressure !== undefined ? { contradictionPressure: clamp01(finiteNumber(signal.contradictionPressure, 1)) } : {}),
    ...(signal.scopeFit !== undefined ? { scopeFit: clamp01(finiteNumber(signal.scopeFit, 0)) } : {}),
    ...(signal.topicSwitchPressure !== undefined ? { topicSwitchPressure: clamp01(finiteNumber(signal.topicSwitchPressure, 1)) } : {})
  };
}

function refreshAdmittedReferents(
  referents: readonly DiscourseReferent[],
  admittedBindings: readonly DiscourseBinding[],
  turnIndex: number
): DiscourseReferent[] {
  const confidenceByReferent = new Map<string, number>();
  for (const binding of admittedBindings) {
    confidenceByReferent.set(
      binding.referentId,
      Math.max(confidenceByReferent.get(binding.referentId) ?? 0, clamp01(binding.confidence))
    );
  }
  return referents.map(referent => {
    const confidence = confidenceByReferent.get(referent.id);
    if (confidence === undefined) return canonicalizeDiscourseReferent(referent);
    return canonicalizeDiscourseReferent({
      ...referent,
      lastMentionTurnIndex: Math.max(referent.lastMentionTurnIndex, Math.floor(finiteNumber(turnIndex, referent.lastMentionTurnIndex))),
      salienceMass: clamp01(referent.salienceMass + (1 - referent.salienceMass) * confidence)
    });
  }).sort((left, right) => compareCodePoints(left.id, right.id));
}

function repairDiscourseTopology(
  referents: readonly DiscourseReferent[],
  topics: readonly DiscourseTopic[]
): { referents: DiscourseReferent[]; topics: DiscourseTopic[] } {
  const canonicalTopics = dedupeDiscourseRowsById(topics.map(canonicalizeDiscourseTopic));
  const topicIds = new Set(canonicalTopics.map(topic => topic.id));
  const canonicalReferents = dedupeDiscourseRowsById(referents.map(canonicalizeDiscourseReferent))
    .filter(referent => topicIds.has(referent.topicId));
  const referentIdsByTopic = new Map<string, string[]>();
  for (const referent of canonicalReferents) {
    const rows = referentIdsByTopic.get(referent.topicId) ?? [];
    rows.push(referent.id);
    referentIdsByTopic.set(referent.topicId, rows);
  }
  const repairedTopics = canonicalTopics.map(topic => canonicalizeDiscourseTopic({
    ...topic,
    referentIds: canonicalStringSet(referentIdsByTopic.get(topic.id) ?? []),
    ...(topic.parentTopicId && topicIds.has(topic.parentTopicId) && topic.parentTopicId !== topic.id
      ? { parentTopicId: topic.parentTopicId }
      : { parentTopicId: undefined }),
    supersedesTopicIds: topic.supersedesTopicIds.filter(id => topicIds.has(id) && id !== topic.id)
  }));
  return {
    referents: canonicalReferents.sort((left, right) => compareCodePoints(left.id, right.id)),
    topics: repairedTopics.sort((left, right) => compareCodePoints(left.id, right.id))
  };
}

function refreshAdmittedTopics(
  topics: readonly DiscourseTopic[],
  referents: readonly DiscourseReferent[],
  admittedBindings: readonly DiscourseBinding[],
  turnIndex: number
): DiscourseTopic[] {
  const repaired = repairDiscourseTopology(referents, topics);
  const bindingsByTopic = new Map<string, DiscourseBinding[]>();
  for (const binding of admittedBindings) {
    const rows = bindingsByTopic.get(binding.topicId) ?? [];
    rows.push(binding);
    bindingsByTopic.set(binding.topicId, rows);
  }
  return repaired.topics.map(topic => {
    const topicBindings = bindingsByTopic.get(topic.id) ?? [];
    if (!topicBindings.length) return topic;
    const confidence = Math.max(...topicBindings.map(binding => clamp01(binding.confidence)));
    const provenance = topicBindings.flatMap(binding => binding.provenanceBindings);
    return canonicalizeDiscourseTopic({
      ...topic,
      anchorNodeIds: [...topic.anchorNodeIds, ...provenance.flatMap(binding => binding.nodeIds)],
      claimIds: [...topic.claimIds, ...provenance.flatMap(binding => binding.claimIds)],
      evidenceIds: [...topic.evidenceIds, ...provenance.flatMap(binding => binding.evidenceIds)],
      salienceMass: clamp01(topic.salienceMass + (1 - topic.salienceMass) * confidence),
      lastTurnIndex: Math.max(topic.lastTurnIndex, Math.floor(finiteNumber(turnIndex, topic.lastTurnIndex)))
    });
  }).sort((left, right) => compareCodePoints(left.id, right.id));
}

function mergeDiscourseRowsById<T extends { id: string }>(
  previousRows: readonly T[],
  currentRows: readonly T[]
): T[] {
  const out = new Map<string, T>();
  for (const row of dedupeDiscourseRowsById(previousRows)) out.set(row.id, row);
  for (const row of dedupeDiscourseRowsById(currentRows)) out.set(row.id, row);
  return [...out.values()].sort((left, right) => compareCodePoints(left.id, right.id));
}

function dedupeDiscourseRowsById<T extends { id: string }>(rows: readonly T[]): T[] {
  const ordered = [...rows].sort((left, right) => (
    compareCodePoints(left.id, right.id)
    || compareCodePoints(canonicalDiscourseJson(left), canonicalDiscourseJson(right))
  ));
  const out = new Map<string, T>();
  for (const row of ordered) out.set(row.id, row);
  return [...out.values()].sort((left, right) => compareCodePoints(left.id, right.id));
}

function prioritizedStringSet(primary: readonly string[], secondary: readonly string[], limit: number): string[] {
  const first = canonicalStringSet(primary);
  const firstSet = new Set(first);
  return [...first, ...canonicalStringSet(secondary).filter(value => !firstSet.has(value))].slice(0, limit);
}

function canonicalStringSet(values: readonly string[]): string[] {
  return [...new Set(values.map(value => value.trim()).filter(Boolean))].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string): number {
  const leftPoints = [...left].map(symbol => symbol.codePointAt(0) ?? 0);
  const rightPoints = [...right].map(symbol => symbol.codePointAt(0) ?? 0);
  const length = Math.min(leftPoints.length, rightPoints.length);
  for (let index = 0; index < length; index++) {
    const difference = leftPoints[index]! - rightPoints[index]!;
    if (difference !== 0) return difference;
  }
  return leftPoints.length - rightPoints.length;
}

function canonicalDiscourseJson(value: unknown): string {
  return JSON.stringify(canonicalDiscourseJsonValue(value)) ?? "null";
}

function canonicalDiscourseJsonValue(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (Array.isArray(value)) return value.map(canonicalDiscourseJsonValue);
  if (typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort(compareCodePoints)) {
    if (record[key] !== undefined) out[key] = canonicalDiscourseJsonValue(record[key]);
  }
  return out;
}
