// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import {
  deriveDialogueCognitiveStateId,
  isDiscourseProvenanceBindingForReferent,
  isDiscourseInterpretationAdjustment,
  type DiscourseProvenanceBinding,
  type DialogueCognitiveState,
  type DiscourseBindingComponents,
  type DiscourseBinding,
  type DiscourseReferent,
  type DiscourseSlotBinding,
  type DiscourseTemporalInterval,
  type DiscourseTopic
} from "./discourse-state.js";
import { canonicalStringify, toJsonValue } from "./primitives.js";
import type { DialogueMemoryStore, InteractionStateCompareAndSetResult, InteractionStateRecord } from "./storage.js";
import type { Hasher } from "./types.js";

export interface DialogueCognitiveMemory {
  persist(
    state: DialogueCognitiveState,
    createdAt: number,
    expectedPreviousState: DialogueCognitiveState | null
  ): Promise<{ record: InteractionStateRecord; result: InteractionStateCompareAndSetResult }>;
  latest(conversationId: string): Promise<DialogueCognitiveState | undefined>;
}

/** Select the strongest validated state available to a live turn. Request metadata is a transport snapshot and
 * can be stale or caller-authored; it is only a cold-start fallback when neither durable nor resident state exists. */
export function preferDialogueCognitiveState(input: {
  conversationId: string;
  metadataState?: DialogueCognitiveState;
  /** The state read from the durable interaction-state head for this turn. */
  durableState?: DialogueCognitiveState;
  residentState?: DialogueCognitiveState;
  hasher: Hasher;
}): DialogueCognitiveState | undefined {
  const valid = (state: DialogueCognitiveState | undefined): state is DialogueCognitiveState => state !== undefined
    && state.conversationId === input.conversationId
    && isDialogueCognitiveState(state, input.hasher);
  // Durable state is the authority for cognitive continuity. The resident
  // copy was itself admitted from that store or by a successful compare-and-
  // set in this process. A transport snapshot has no authority to outrank
  // either merely by claiming a larger turn index.
  if (valid(input.durableState)) return input.durableState;
  if (valid(input.residentState)) return input.residentState;
  return valid(input.metadataState) ? input.metadataState : undefined;
}

const DIALOGUE_STATE_SCHEMA = "scce.dialogue_cognitive_state.v2";

export function createDialogueCognitiveMemory(input: {
  store: Pick<DialogueMemoryStore, "compareAndPutInteractionState" | "listInteractionStates">;
  hasher: Hasher;
  readLimit?: number;
}): DialogueCognitiveMemory {
  const readLimit = Math.max(1, Math.min(256, Math.floor(input.readLimit ?? 256)));
  return {
    async persist(state, createdAt, expectedPreviousState) {
      if (expectedPreviousState && (
        expectedPreviousState.conversationId !== state.conversationId
        || expectedPreviousState.turnIndex >= state.turnIndex
      )) throw new Error("dialogue cognitive state predecessor is not monotonic");
      const record = dialogueCognitiveStateInteractionRecord({ state, createdAt, hasher: input.hasher });
      const result = await input.store.compareAndPutInteractionState(record, {
        stateSchema: DIALOGUE_STATE_SCHEMA,
        expectedStateId: expectedPreviousState?.id ?? null,
        expectedTurnIndex: expectedPreviousState?.turnIndex ?? null,
        nextStateId: state.id,
        nextTurnIndex: state.turnIndex
      });
      return { record, result };
    },
    async latest(conversationId) {
      if (!nonemptyId(conversationId)) return undefined;
      // The head the compare-and-set keeps, read alone first: validating the newest 256 states moved 294 MB per turn.
      return newestValidState(await input.store.listInteractionStates({ conversationId, headSchema: DIALOGUE_STATE_SCHEMA, limit: 1 }), conversationId, input.hasher)
        ?? newestValidState(await input.store.listInteractionStates({ conversationId, limit: readLimit }), conversationId, input.hasher);
    }
  };
}

/** The valid state with the highest turn index, then the newest, then the greatest id. Pure. */
function newestValidState(records: readonly InteractionStateRecord[], conversationId: string, hasher: Hasher): DialogueCognitiveState | undefined {
  return records
    .map(record => ({ record, state: dialogueCognitiveStateFromInteractionRecord(record, hasher) }))
    .filter((row): row is { record: InteractionStateRecord; state: DialogueCognitiveState } => (
      row.state?.conversationId === conversationId
    ))
    .sort((left, right) => (
      right.state.turnIndex - left.state.turnIndex
      || right.record.createdAt - left.record.createdAt
      || compareCodeUnits(right.record.id, left.record.id)
    ))[0]?.state;
}

export function dialogueCognitiveStateInteractionRecord(input: {
  state: DialogueCognitiveState;
  createdAt: number;
  hasher: Hasher;
}): InteractionStateRecord {
  if (!isDialogueCognitiveState(input.state, input.hasher)) {
    throw new Error("invalid dialogue cognitive state");
  }
  if (!Number.isFinite(input.createdAt) || input.createdAt < 0) {
    throw new Error("invalid dialogue cognitive state timestamp");
  }
  const stateJson = toJsonValue(input.state);
  const featureRefs = dialogueStateFeatureRefs(input.state);
  const signalRefs = dialogueStateSignalRefs(input.state);
  return {
    id: interactionRecordId(input.state, input.hasher),
    conversationId: input.state.conversationId,
    turnId: input.state.turnId,
    stateJson,
    featureRefs,
    signalRefs,
    createdAt: input.createdAt
  };
}

export function dialogueCognitiveStateFromInteractionRecord(
  record: InteractionStateRecord,
  hasher: Hasher
): DialogueCognitiveState | undefined {
  if (!Number.isFinite(record.createdAt) || record.createdAt < 0) return undefined;
  if (!isDialogueCognitiveState(record.stateJson, hasher)) return undefined;
  const state = record.stateJson;
  if (record.conversationId !== state.conversationId || record.turnId !== state.turnId) return undefined;
  if (record.id !== interactionRecordId(state, hasher)) return undefined;
  if (!sameStrings(canonicalIds(record.featureRefs), dialogueStateFeatureRefs(state))) return undefined;
  if (!sameStrings(canonicalIds(record.signalRefs), dialogueStateSignalRefs(state))) return undefined;
  return state;
}

export function isDialogueCognitiveState(value: unknown, hasher?: Hasher): value is DialogueCognitiveState {
  const state = objectRecord(value);
  if (!state
    || state.schema !== "scce.dialogue_cognitive_state.v2"
    || !nonemptyId(state.id)
    || !nonemptyId(state.conversationId)
    || !nonemptyId(state.observationId)
    || !nonemptyId(state.turnId)
    || state.sessionId !== undefined && !nonemptyId(state.sessionId)
    || !nonnegativeInteger(state.turnIndex)
    || state.queryConcatenationUsed !== false
    || !stringIdArray(state.activeTopicIds)
    || !stringIdArray(state.unresolvedMentionIds)
    || !stringIdArray(state.openSlotIds)
    || !stringIdArray(state.preferenceSnapshotIds)
    || !stringIdArray(state.correctionIds)
    || !stringIdArray(state.historyDigestIds)
    || !Array.isArray(state.referents)
    || !state.referents.every(isDiscourseReferent)
    || !Array.isArray(state.topics)
    || !state.topics.every(isDiscourseTopic)
    || !Array.isArray(state.bindings)
    || !state.bindings.every(isDiscourseBinding)
    || state.interpretationAdjustments !== undefined
      && (!Array.isArray(state.interpretationAdjustments)
        || !state.interpretationAdjustments.every(adjustment => isDiscourseInterpretationAdjustment(adjustment)))) return false;

  const referents = state.referents as unknown as DiscourseReferent[];
  const topics = state.topics as unknown as DiscourseTopic[];
  const bindings = state.bindings as unknown as DiscourseBinding[];
  if (!uniqueIds(referents) || !uniqueIds(topics) || !uniqueIds(bindings)) return false;
  if (String(state.id) !== deriveDialogueCognitiveStateId(state as unknown as DialogueCognitiveState, hasher)) return false;
  const referentIds = new Set(referents.map(item => item.id));
  const topicIds = new Set(topics.map(item => item.id));
  const referentById = new Map(referents.map(item => [item.id, item]));
  const topicById = new Map(topics.map(item => [item.id, item]));
  if (referents.some(referent => {
    const topic = topicById.get(referent.topicId);
    return !topic
      || !topic.referentIds.includes(referent.id)
      || !contradictionCoherent(referent)
      || referent.introducedTurnIndex > referent.lastMentionTurnIndex
      || referent.lastMentionTurnIndex > Number(state.turnIndex);
  })) return false;
  if (topics.some(topic => topic.lastTurnIndex > Number(state.turnIndex)
    || topic.referentIds.some(id => !referentIds.has(id))
    || topic.referentIds.some(id => referentById.get(id)?.topicId !== topic.id)
    || topic.parentTopicId === topic.id
    || topic.parentTopicId !== undefined && !topicIds.has(topic.parentTopicId)
    || topic.supersedesTopicIds.includes(topic.id)
    || topic.supersedesTopicIds.some(id => !topicIds.has(id)))) return false;
  if (bindings.some(binding => {
    const referent = referentById.get(binding.referentId);
    return !referent
      || !topicIds.has(binding.topicId)
      || referent.topicId !== binding.topicId
      || binding.provenanceBindings.some(provenance => (
        provenance.observationId !== state.observationId
        || provenance.mentionId !== binding.mentionId
        || provenance.referentId !== binding.referentId
        || !isDiscourseProvenanceBindingForReferent(provenance, referent, hasher)
      ))
      || binding.admitted && (!binding.provenanceBindings.length
        || binding.components.graphRouteCoherence <= 0
        || !sameStrings(
          canonicalIds(binding.provenanceBindings.flatMap(provenance => provenance.contradictionIds)),
          canonicalIds(referent.contradictionIds)
        ))
      || binding.alternatives.some(alternative => !referentIds.has(alternative.referentId));
  })) return false;
  const admittedMentionIds = bindings.filter(binding => binding.admitted).map(binding => binding.mentionId);
  if (new Set(admittedMentionIds).size !== admittedMentionIds.length) return false;
  if ((state.unresolvedMentionIds as unknown as string[]).some(id => admittedMentionIds.includes(id))) return false;
  if ((state.activeTopicIds as unknown as string[]).some(id => !topicIds.has(id))) return false;
  const historyDigestIds = state.historyDigestIds as unknown as string[];
  if (!historyDigestIds.length || historyDigestIds[historyDigestIds.length - 1] !== state.observationId) return false;
  return true;
}

function isDiscourseReferent(value: unknown): value is DiscourseReferent {
  const item = objectRecord(value);
  return Boolean(item
    && item.schema === "scce.discourse_referent.v2"
    && nonemptyId(item.id)
    && nonemptyId(item.topicId)
    && nonemptyId(item.introducedTurnId)
    && nonnegativeInteger(item.introducedTurnIndex)
    && nonnegativeInteger(item.lastMentionTurnIndex)
    && stringIdArray(item.nodeIds)
    && stringIdArray(item.claimIds)
    && stringIdArray(item.relationIds)
    && stringIdArray(item.evidenceIds)
    && stringIdArray(item.sourceVersionIds)
    && stringIdArray(item.contradictionIds)
    && stringIdArray(item.semanticRoleIds)
    && stringIdArray(item.learnedFrameIds)
    && stringIdArray(item.scopeIds)
    && (item.temporalScope === undefined || isTemporalInterval(item.temporalScope))
    && Array.isArray(item.slotBindings)
    && item.slotBindings.every(isSlotBinding)
    && unitMass(item.salienceMass)
    && unitMass(item.evidenceSupportMass)
    && unitMass(item.contradictionMass)
    && nonemptyId(item.authorityClassId));
}

function isDiscourseTopic(value: unknown): value is DiscourseTopic {
  const item = objectRecord(value);
  return Boolean(item
    && item.schema === "scce.discourse_topic.v2"
    && nonemptyId(item.id)
    && nonemptyId(item.statusId)
    && stringIdArray(item.anchorNodeIds)
    && stringIdArray(item.referentIds)
    && stringIdArray(item.claimIds)
    && stringIdArray(item.evidenceIds)
    && (item.parentTopicId === undefined || nonemptyId(item.parentTopicId))
    && stringIdArray(item.supersedesTopicIds)
    && unitMass(item.salienceMass)
    && nonnegativeInteger(item.lastTurnIndex));
}

function isDiscourseBinding(value: unknown): value is DiscourseBinding {
  const item = objectRecord(value);
  return Boolean(item
    && item.schema === "scce.discourse_binding.v2"
    && nonemptyId(item.id)
    && nonemptyId(item.mentionId)
    && nonemptyId(item.referentId)
    && nonemptyId(item.topicId)
    && Array.isArray(item.provenanceBindings)
    && item.provenanceBindings.every(isProvenanceBinding)
    && Array.isArray(item.inheritedSlotBindings)
    && item.inheritedSlotBindings.every(isSlotBinding)
    && isBindingComponents(item.components)
    && unitMass(item.rawScore)
    && unitMass(item.confidence)
    && unitMass(item.runnerUpMargin)
    && typeof item.admitted === "boolean"
    && stringIdArray(item.reasonIds)
    && Array.isArray(item.alternatives)
    && item.alternatives.every(alternative => {
      const row = objectRecord(alternative);
      return Boolean(row
        && nonemptyId(row.referentId)
        && unitMass(row.rawScore)
        && unitMass(row.confidence)
        && typeof row.hardAdmissible === "boolean"
        && stringIdArray(row.reasonIds));
    }));
}

function isProvenanceBinding(value: unknown): value is DiscourseProvenanceBinding {
  const item = objectRecord(value);
  return Boolean(item
    && item.schema === "scce.discourse_provenance_binding.v2"
    && nonemptyId(item.id)
    && nonemptyId(item.observationId)
    && nonemptyId(item.mentionId)
    && nonemptyId(item.referentId)
    && nonemptyId(item.routeId)
    && stringIdArray(item.nodeIds)
    && stringIdArray(item.claimIds)
    && stringIdArray(item.evidenceIds)
    && stringIdArray(item.sourceVersionIds)
    && stringIdArray(item.contradictionIds));
}

function isBindingComponents(value: unknown): value is DiscourseBindingComponents {
  const item = objectRecord(value);
  return Boolean(item && [
    "recency",
    "salience",
    "semanticRoleFit",
    "slotFit",
    "graphRouteCoherence",
    "learnedFrameFit",
    "topicContinuity",
    "evidenceFit",
    "temporalFit",
    "contradictionPenalty",
    "scopePenalty",
    "topicSwitchPenalty"
  ].every(key => unitMass(item[key])));
}

function isSlotBinding(value: unknown): value is DiscourseSlotBinding {
  const item = objectRecord(value);
  return Boolean(item
    && nonemptyId(item.slotId)
    && stringIdArray(item.nodeIds)
    && stringIdArray(item.claimIds)
    && stringIdArray(item.evidenceIds));
}

function isTemporalInterval(value: unknown): value is DiscourseTemporalInterval {
  const item = objectRecord(value);
  return Boolean(item
    && finiteNumber(item.validFrom)
    && (item.validTo === undefined || finiteNumber(item.validTo))
    && (item.validTo === undefined || Number(item.validTo) >= Number(item.validFrom)));
}

function interactionRecordId(state: DialogueCognitiveState, hasher: Hasher): string {
  return `interaction.discourse.v2.${hasher.digestHex(canonicalStringify(state)).slice(0, 40)}`;
}

function dialogueStateFeatureRefs(state: DialogueCognitiveState): string[] {
  return canonicalIds([
    ...state.activeTopicIds,
    ...state.openSlotIds,
    ...state.referents.flatMap(item => [...item.nodeIds, ...item.claimIds]),
    ...state.topics.flatMap(item => item.anchorNodeIds),
    ...state.bindings.flatMap(item => item.provenanceBindings.flatMap(binding => [
      ...binding.nodeIds,
      ...binding.claimIds,
      ...binding.sourceVersionIds
    ]))
  ]);
}

function dialogueStateSignalRefs(state: DialogueCognitiveState): string[] {
  return canonicalIds([
    ...state.bindings.map(item => item.id),
    ...state.bindings.flatMap(item => item.provenanceBindings.flatMap(binding => [
      binding.id,
      ...binding.evidenceIds,
      ...binding.contradictionIds
    ])),
    ...state.unresolvedMentionIds,
    ...state.referents.flatMap(item => [...item.evidenceIds, ...item.contradictionIds])
  ]);
}

function objectRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function stringIdArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(nonemptyId) && new Set(value).size === value.length;
}

function nonemptyId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value === value.trim() && value.normalize("NFC") === value;
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function unitMass(value: unknown): value is number {
  return finiteNumber(value) && value >= 0 && value <= 1;
}

function contradictionCoherent(referent: DiscourseReferent): boolean {
  return referent.contradictionIds.length === 0
    ? referent.contradictionMass === 0
    : referent.contradictionMass > 0;
}

function nonnegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function canonicalIds(values: readonly string[]): string[] {
  return [...new Set(values.filter(nonemptyId))].sort(compareCodeUnits);
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function uniqueIds(values: readonly { id: string }[]): boolean {
  return new Set(values.map(item => item.id)).size === values.length;
}
