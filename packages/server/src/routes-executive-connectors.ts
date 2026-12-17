// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { JsonValue } from "@scce/kernel";
import { canonicalStringify, createCapabilityExecutorRegistry, createHasher, dispatchCapabilityTask, dispatchRollbackAttempt, type CapabilityExecutor, type DurableExecutiveEpisode } from "@scce/kernel";

/** Split from routes.ts (item 74): routes-executive-connectors. routes.ts is the facade; branch order and behavior unchanged. */

import { approved, send } from "./routes-http.js";


export function outlookMessageIdField(value: JsonValue, key: string): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const field = (value as Record<string, JsonValue>)[key];
  return typeof field === "string" ? field : "";
}

export function outlookPartialFailureMessageId(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const messageId = (error as Record<string, unknown>).messageId;
  return typeof messageId === "string" ? messageId : undefined;
}

export const OUTLOOK_DRAFT_CREATE_CAPABILITY_ID = "outlook.mail.draft.create";
export const OUTLOOK_DRAFT_DELETE_CAPABILITY_ID = "outlook.mail.draft.delete";
/**
 * A confirmed (non-indeterminate) failure is terminal in the executive
 * state machine: a rollback attempt concludes at "rolled_back" or
 * "rollback_failed", neither of which is "ready", so dispatchCapabilityTask
 * permanently returns "not_ready" for that exact task id afterward (see
 * capability-dispatcher.ts's early-return checks). A pure content-hash
 * task identity would therefore permanently block recreating the exact
 * same draft content again after one genuine failure+rollback. Bucketing
 * the identity by a bounded time window still catches the real target
 * scenario this dispatch exists for (a client retries the exact same
 * request seconds later after a network timeout) while letting a later,
 * deliberate re-attempt of the identical content get a fresh identity.
 * Shared with outlook.mail.send's identity derivation for the same reason.
 */
export const OUTLOOK_IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000;

/**
 * Plan items 197-206: routes the outlook draft-create connector call
 * (Phase 3's already-approved mutating capability) through the same real,
 * already-tested durable executive dispatcher executeWorkspacePatchTransactionThroughExecutive
 * uses -- a real idempotency key (hash of the exact message content) so a
 * retried identical request cannot create a duplicate draft, and a real
 * declared rollback (mode: "capability", outlook.mail.draft.delete) wired
 * to ConfiguredConnectorAdapter's real outlookDeleteDraft, not a fabricated
 * "supported" claim. The approval decision itself already happened in the
 * HTTP handler (approved(context, "outlook.create_draft", ...)) before
 * this is reached, matching the workspace-patch wrapper's own reasoning.
 */
export type OutlookDraftConnectors = {
  outlookCreateDraft(input: { to: string[]; subject: string; body: string; cc?: string[]; approved?: boolean }): Promise<JsonValue>;
  outlookDeleteDraft?(messageId: string, approved?: boolean): Promise<JsonValue>;
};

export function outlookDraftContentHash(draft: { to: string[]; subject: string; body: string; cc?: string[] }): string {
  return createHasher().digestHex(canonicalStringify({ to: draft.to, subject: draft.subject, body: draft.body, cc: draft.cc ?? [] })).slice(0, 32);
}

export function outlookDraftExecutorRegistry(input: {
  connectors: OutlookDraftConnectors;
  contentHash: string;
  onCreateResult: (result: JsonValue) => void;
  onCreateError: (error: unknown) => void;
  /**
   * dispatchRollbackAttempt always invokes executor.rollback with an empty
   * payload (see capability-dispatcher.ts) -- the create's own receipt
   * (state.receipts, keyed via the "execution" attempt) is the only real
   * source for the message id a rollback needs to delete, so the caller
   * threads it in here rather than expecting it on the rollback request.
   */
  knownMessageId?: string;
}) {
  const createExecutor: CapabilityExecutor = {
    descriptor: { capabilityId: OUTLOOK_DRAFT_CREATE_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "compensating-action" },
    execute: async request => {
      try {
        const draft = request.payload as unknown as { to: string[]; subject: string; body: string; cc?: string[] };
        const result = await input.connectors.outlookCreateDraft({ ...draft, approved: true });
        input.onCreateResult(result);
        const messageId = outlookMessageIdField(result, "id");
        return { status: "succeeded", outputRefs: messageId ? [messageId] : [], evidenceRefs: [`outlook.draft.created.${input.contentHash}`], attestationRef: `outlook.draft.create.${input.contentHash}` };
      } catch (error) {
        input.onCreateError(error);
        // Some connector failures still know a real created id (e.g. the
        // response confirming success was lost after the draft actually
        // existed server-side) -- preserving it here is what lets a later
        // rollback delete the real thing instead of failing closed with
        // nothing to clean up.
        const partialMessageId = outlookPartialFailureMessageId(error);
        return { status: "failed", outputRefs: partialMessageId ? [partialMessageId] : [], evidenceRefs: [], attestationRef: `outlook.draft.create.failed.${input.contentHash}` };
      }
    }
  };
  const deleteExecutor: CapabilityExecutor = {
    descriptor: { capabilityId: OUTLOOK_DRAFT_DELETE_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "unavailable" },
    execute: async () => ({ status: "failed" as const, outputRefs: [], evidenceRefs: [], attestationRef: `outlook.draft.delete.not_a_forward_action.${input.contentHash}` }),
    rollback: async () => {
      const messageId = input.knownMessageId;
      if (!messageId || !input.connectors.outlookDeleteDraft) {
        return { status: "failed", outputRefs: [], evidenceRefs: [], attestationRef: `outlook.draft.delete.no_message_id.${input.contentHash}` };
      }
      await input.connectors.outlookDeleteDraft(messageId, true);
      return { status: "succeeded", outputRefs: [messageId], evidenceRefs: [`outlook.draft.deleted.${messageId}`], attestationRef: `outlook.draft.delete.${messageId}` };
    }
  };
  return createCapabilityExecutorRegistry([createExecutor, deleteExecutor]);
}

/** The real id a prior *successful* create attempt's receipt recorded for this task, if any. */
export function outlookDraftKnownMessageId(state: Awaited<ReturnType<DurableExecutiveEpisode["load"]>>, taskId: string): string | undefined {
  for (const attempt of Object.values(state.attempts)) {
    if (attempt.taskId !== taskId || attempt.kind !== "execution") continue;
    const receipt = attempt.receiptId ? state.receipts[attempt.receiptId] : undefined;
    const messageId = receipt?.outputRefs[0];
    if (messageId) return messageId;
  }
  return undefined;
}

/**
 * Deterministic, content-derived episode/goal/task ids (not a random
 * idFactory-issued one) -- the same real draft content within the same
 * idempotency window always maps to the same dispatch identity, which is
 * what lets a later, separate rollback call (dispatchOutlookDraftRollback
 * below) target the exact right task without the caller needing to have
 * kept the original dispatch's in-memory state around, as long as it runs
 * within the same window (a rollback is always a prompt reaction to a
 * failed create in the same logical operation, never a delayed one).
 */
export function outlookDraftDispatchIds(contentHash: string, now: number): { episodeId: string; goalId: string; taskId: string; policyVersionId: string } {
  const window = Math.floor(now / OUTLOOK_IDEMPOTENCY_WINDOW_MS);
  return {
    episodeId: `episode_outlook_draft_${contentHash}_${window}`,
    goalId: `goal_outlook_draft_${contentHash}_${window}`,
    taskId: `task_outlook_draft_${contentHash}_${window}`,
    policyVersionId: `policy_outlook_draft_${contentHash}`
  };
}

export async function dispatchOutlookDraftCreateThroughExecutive(input: {
  executive: DurableExecutiveEpisode;
  connectors: OutlookDraftConnectors;
  draft: { to: string[]; subject: string; body: string; cc?: string[] };
  ownerId: string;
  now?: number;
}): Promise<JsonValue> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  const contentHash = outlookDraftContentHash(input.draft);
  let capturedResult: JsonValue | undefined;
  let capturedError: unknown;
  const executors = outlookDraftExecutorRegistry({
    connectors: input.connectors,
    contentHash,
    onCreateResult: result => { capturedResult = result; },
    onCreateError: error => { capturedError = error; }
  });
  const ids = outlookDraftDispatchIds(contentHash, now);
  const dispatched = await dispatchCapabilityTask(
    { executive: input.executive, executors, hasher, now: () => now },
    {
      episodeId: ids.episodeId,
      ownerId: input.ownerId,
      policyVersionId: ids.policyVersionId,
      goal: { id: ids.goalId, goalClassId: "goal.class.outlook_draft", objectiveRef: contentHash, requirementIds: [], ownerId: input.ownerId },
      task: {
        id: ids.taskId,
        goalId: ids.goalId,
        taskClassId: "task.class.outlook_draft",
        requirementIds: [],
        dependencyTaskIds: [],
        capabilityId: OUTLOOK_DRAFT_CREATE_CAPABILITY_ID,
        inputRef: contentHash,
        policyVersionId: ids.policyVersionId,
        controls: {
          authority: { authorityClassId: "authority.class.outlook_draft", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: contentHash },
          approval: { policyId: "approval.policy.outlook_draft", state: "not_required", approverClassIds: [], justificationRef: contentHash }
        },
        rollback: {
          mode: "capability",
          planId: `plan.rollback.outlook_draft.${contentHash}`,
          capabilityId: OUTLOOK_DRAFT_DELETE_CAPABILITY_ID,
          inputRef: contentHash,
          justificationRef: contentHash,
          controls: {
            authority: { authorityClassId: "authority.class.outlook_draft_delete", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: contentHash },
            approval: { policyId: "approval.policy.outlook_draft_delete", state: "not_required", approverClassIds: [], justificationRef: contentHash }
          }
        }
      },
      payload: input.draft as unknown as JsonValue,
      outcomeEvidenceRefs: []
    }
  );
  if (capturedError) throw capturedError;
  if (capturedResult) return capturedResult;
  // A duplicate/replayed dispatch never re-invokes the executor (that is
  // the entire point of idempotency), so capturedResult is only ever set
  // on the call that actually ran it. Reconstruct the honest minimum from
  // the real, already-recorded receipt instead -- the message id it
  // actually created, not a fabricated full response body.
  const replayedMessageId = dispatched.receipt?.outputRefs[0];
  if (dispatched.disposition === "succeeded" && replayedMessageId) return { id: replayedMessageId };
  throw new Error(`outlook draft dispatch produced no result (disposition: ${dispatched.disposition})`);
}

/**
 * Plan items 205-206: the real compensating action for a previously
 * created draft, addressed by the exact same content the create dispatch
 * used (not a freshly-random id) so a caller only needs the original draft
 * fields to roll it back later. Fails closed (no_rollback_executor /
 * no_rollback_needed, both real dispatchRollbackAttempt dispositions) --
 * never fabricates a successful rollback when the create task never ran or
 * when no compensating executor is registered.
 */
export async function dispatchOutlookDraftRollback(input: {
  executive: DurableExecutiveEpisode;
  connectors: OutlookDraftConnectors;
  draft: { to: string[]; subject: string; body: string; cc?: string[] };
  now?: number;
}): Promise<{ disposition: string }> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  const contentHash = outlookDraftContentHash(input.draft);
  const ids = outlookDraftDispatchIds(contentHash, now);
  // dispatchRollbackAttempt requires the task to already have been
  // declared (it throws, rather than returning a disposition, for a task
  // id it has never seen) -- checking real existence first lets a caller
  // that never created this exact draft get an honest "no_rollback_needed"
  // instead of an unhandled exception.
  const existing = await input.executive.load(ids.episodeId);
  if (!existing.tasks[ids.taskId]) return { disposition: "no_rollback_needed" };
  const executors = outlookDraftExecutorRegistry({
    connectors: input.connectors,
    contentHash,
    onCreateResult: () => {},
    onCreateError: () => {},
    knownMessageId: outlookDraftKnownMessageId(existing, ids.taskId)
  });
  const result = await dispatchRollbackAttempt(
    { executive: input.executive, executors, hasher, now: () => now },
    { episodeId: ids.episodeId, taskId: ids.taskId, outcomeEvidenceRefs: [] }
  );
  return { disposition: result.disposition };
}

export const OUTLOOK_SEND_CAPABILITY_ID = "outlook.mail.send";

export type OutlookSendConnectors = { outlookSendDraft(messageId: string, approved?: boolean): Promise<JsonValue> };

export function outlookSendExecutorRegistry(input: { connectors: OutlookSendConnectors; messageId: string; onResult: (result: JsonValue) => void; onError: (error: unknown) => void }) {
  const executor: CapabilityExecutor = {
    descriptor: { capabilityId: OUTLOOK_SEND_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "unavailable" },
    execute: async () => {
      try {
        const result = await input.connectors.outlookSendDraft(input.messageId, true);
        input.onResult(result);
        return { status: "succeeded", outputRefs: [input.messageId], evidenceRefs: [`outlook.mail.sent.${input.messageId}`], attestationRef: `outlook.mail.send.${input.messageId}` };
      } catch (error) {
        input.onError(error);
        return { status: "failed", outputRefs: [], evidenceRefs: [], attestationRef: `outlook.mail.send.failed.${input.messageId}` };
      }
    }
  };
  return createCapabilityExecutorRegistry([executor]);
}

export function outlookSendDispatchIds(messageId: string, now: number): { episodeId: string; goalId: string; taskId: string; policyVersionId: string } {
  const window = Math.floor(now / OUTLOOK_IDEMPOTENCY_WINDOW_MS);
  return {
    episodeId: `episode_outlook_send_${messageId}_${window}`,
    goalId: `goal_outlook_send_${messageId}_${window}`,
    taskId: `task_outlook_send_${messageId}_${window}`,
    policyVersionId: `policy_outlook_send_${messageId}`
  };
}

/**
 * Plan item 207: audited the remaining mutating connector routes for the
 * same executor-bypass pattern the draft-create dispatch fixed. Sending an
 * email is irreversible (rollback: "not_required", same as build/test --
 * there is no compensating action for a message a recipient has already
 * received), but a retried dispatch (e.g. a client timeout after the
 * server-side send actually succeeded) must never resend the same message
 * within the idempotency window above.
 */
export async function dispatchOutlookSendDraftThroughExecutive(input: {
  executive: DurableExecutiveEpisode;
  connectors: OutlookSendConnectors;
  messageId: string;
  ownerId: string;
  now?: number;
}): Promise<JsonValue> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  let capturedResult: JsonValue | undefined;
  let capturedError: unknown;
  const executors = outlookSendExecutorRegistry({
    connectors: input.connectors,
    messageId: input.messageId,
    onResult: result => { capturedResult = result; },
    onError: error => { capturedError = error; }
  });
  const { episodeId, goalId, taskId, policyVersionId } = outlookSendDispatchIds(input.messageId, now);
  const dispatched = await dispatchCapabilityTask(
    { executive: input.executive, executors, hasher, now: () => now },
    {
      episodeId,
      ownerId: input.ownerId,
      policyVersionId,
      goal: { id: goalId, goalClassId: "goal.class.outlook_send", objectiveRef: input.messageId, requirementIds: [], ownerId: input.ownerId },
      task: {
        id: taskId,
        goalId,
        taskClassId: "task.class.outlook_send",
        requirementIds: [],
        dependencyTaskIds: [],
        capabilityId: OUTLOOK_SEND_CAPABILITY_ID,
        inputRef: input.messageId,
        policyVersionId,
        controls: {
          authority: { authorityClassId: "authority.class.outlook_send", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: input.messageId },
          approval: { policyId: "approval.policy.outlook_send", state: "not_required", approverClassIds: [], justificationRef: input.messageId }
        },
        rollback: { mode: "not_required", justificationRef: "a sent message cannot be unsent -- there is no compensating action to declare" }
      },
      payload: { messageId: input.messageId },
      outcomeEvidenceRefs: []
    }
  );
  if (capturedError) throw capturedError;
  if (capturedResult) return capturedResult;
  if (dispatched.disposition === "succeeded") return { id: input.messageId, sent: true };
  throw new Error(`outlook send dispatch produced no result (disposition: ${dispatched.disposition})`);
}

export const OUTLOOK_CALENDAR_CREATE_CAPABILITY_ID = "outlook.calendar.event.create";
export const OUTLOOK_CALENDAR_DELETE_CAPABILITY_ID = "outlook.calendar.event.delete";

export type OutlookCalendarConnectors = {
  outlookCreateCalendarEvent(input: { subject: string; start: string; end: string; attendees?: string[]; body?: string; approved?: boolean }): Promise<JsonValue>;
  outlookDeleteCalendarEvent?(eventId: string, approved?: boolean): Promise<JsonValue>;
};

export function outlookCalendarEventContentHash(event: { subject: string; start: string; end: string; attendees?: string[]; body?: string }): string {
  return createHasher().digestHex(canonicalStringify({ subject: event.subject, start: event.start, end: event.end, attendees: event.attendees ?? [], body: event.body ?? "" })).slice(0, 32);
}

export function outlookCalendarExecutorRegistry(input: { connectors: OutlookCalendarConnectors; contentHash: string; onCreateResult: (result: JsonValue) => void; onCreateError: (error: unknown) => void; knownEventId?: string }) {
  const createExecutor: CapabilityExecutor = {
    descriptor: { capabilityId: OUTLOOK_CALENDAR_CREATE_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "compensating-action" },
    execute: async request => {
      try {
        const event = request.payload as unknown as { subject: string; start: string; end: string; attendees?: string[]; body?: string };
        const result = await input.connectors.outlookCreateCalendarEvent({ ...event, approved: true });
        input.onCreateResult(result);
        const eventId = outlookMessageIdField(result, "id");
        return { status: "succeeded", outputRefs: eventId ? [eventId] : [], evidenceRefs: [`outlook.calendar.event.created.${input.contentHash}`], attestationRef: `outlook.calendar.event.create.${input.contentHash}` };
      } catch (error) {
        input.onCreateError(error);
        const partialEventId = outlookPartialFailureMessageId(error);
        return { status: "failed", outputRefs: partialEventId ? [partialEventId] : [], evidenceRefs: [], attestationRef: `outlook.calendar.event.create.failed.${input.contentHash}` };
      }
    }
  };
  const deleteExecutor: CapabilityExecutor = {
    descriptor: { capabilityId: OUTLOOK_CALENDAR_DELETE_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "unavailable" },
    execute: async () => ({ status: "failed" as const, outputRefs: [], evidenceRefs: [], attestationRef: `outlook.calendar.event.delete.not_a_forward_action.${input.contentHash}` }),
    rollback: async () => {
      const eventId = input.knownEventId;
      if (!eventId || !input.connectors.outlookDeleteCalendarEvent) {
        return { status: "failed", outputRefs: [], evidenceRefs: [], attestationRef: `outlook.calendar.event.delete.no_event_id.${input.contentHash}` };
      }
      await input.connectors.outlookDeleteCalendarEvent(eventId, true);
      return { status: "succeeded", outputRefs: [eventId], evidenceRefs: [`outlook.calendar.event.deleted.${eventId}`], attestationRef: `outlook.calendar.event.delete.${eventId}` };
    }
  };
  return createCapabilityExecutorRegistry([createExecutor, deleteExecutor]);
}

export function outlookCalendarDispatchIds(contentHash: string, now: number): { episodeId: string; goalId: string; taskId: string; policyVersionId: string } {
  const window = Math.floor(now / OUTLOOK_IDEMPOTENCY_WINDOW_MS);
  return {
    episodeId: `episode_outlook_calendar_${contentHash}_${window}`,
    goalId: `goal_outlook_calendar_${contentHash}_${window}`,
    taskId: `task_outlook_calendar_${contentHash}_${window}`,
    policyVersionId: `policy_outlook_calendar_${contentHash}`
  };
}

/**
 * Plan item 207: same real dispatch pattern as the draft-create/rollback
 * pair -- a content-hash idempotency key (window-bucketed, see
 * OUTLOOK_IDEMPOTENCY_WINDOW_MS) so a retried identical request cannot
 * create a duplicate calendar event, and a real declared rollback
 * (outlook.calendar.event.delete) for a create that reports failure but
 * may have partially gone through server-side.
 */
export async function dispatchOutlookCalendarEventCreateThroughExecutive(input: {
  executive: DurableExecutiveEpisode;
  connectors: OutlookCalendarConnectors;
  event: { subject: string; start: string; end: string; attendees?: string[]; body?: string };
  ownerId: string;
  now?: number;
}): Promise<JsonValue> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  const contentHash = outlookCalendarEventContentHash(input.event);
  let capturedResult: JsonValue | undefined;
  let capturedError: unknown;
  const executors = outlookCalendarExecutorRegistry({
    connectors: input.connectors,
    contentHash,
    onCreateResult: result => { capturedResult = result; },
    onCreateError: error => { capturedError = error; }
  });
  const ids = outlookCalendarDispatchIds(contentHash, now);
  const dispatched = await dispatchCapabilityTask(
    { executive: input.executive, executors, hasher, now: () => now },
    {
      episodeId: ids.episodeId,
      ownerId: input.ownerId,
      policyVersionId: ids.policyVersionId,
      goal: { id: ids.goalId, goalClassId: "goal.class.outlook_calendar", objectiveRef: contentHash, requirementIds: [], ownerId: input.ownerId },
      task: {
        id: ids.taskId,
        goalId: ids.goalId,
        taskClassId: "task.class.outlook_calendar",
        requirementIds: [],
        dependencyTaskIds: [],
        capabilityId: OUTLOOK_CALENDAR_CREATE_CAPABILITY_ID,
        inputRef: contentHash,
        policyVersionId: ids.policyVersionId,
        controls: {
          authority: { authorityClassId: "authority.class.outlook_calendar", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: contentHash },
          approval: { policyId: "approval.policy.outlook_calendar", state: "not_required", approverClassIds: [], justificationRef: contentHash }
        },
        rollback: {
          mode: "capability",
          planId: `plan.rollback.outlook_calendar.${contentHash}`,
          capabilityId: OUTLOOK_CALENDAR_DELETE_CAPABILITY_ID,
          inputRef: contentHash,
          justificationRef: contentHash,
          controls: {
            authority: { authorityClassId: "authority.class.outlook_calendar_delete", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: contentHash },
            approval: { policyId: "approval.policy.outlook_calendar_delete", state: "not_required", approverClassIds: [], justificationRef: contentHash }
          }
        }
      },
      payload: input.event as unknown as JsonValue,
      outcomeEvidenceRefs: []
    }
  );
  if (capturedError) throw capturedError;
  if (capturedResult) return capturedResult;
  const replayedEventId = dispatched.receipt?.outputRefs[0];
  if (dispatched.disposition === "succeeded" && replayedEventId) return { id: replayedEventId };
  throw new Error(`outlook calendar event dispatch produced no result (disposition: ${dispatched.disposition})`);
}

export async function dispatchOutlookCalendarEventRollback(input: {
  executive: DurableExecutiveEpisode;
  connectors: OutlookCalendarConnectors;
  event: { subject: string; start: string; end: string; attendees?: string[]; body?: string };
  now?: number;
}): Promise<{ disposition: string }> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  const contentHash = outlookCalendarEventContentHash(input.event);
  const ids = outlookCalendarDispatchIds(contentHash, now);
  const existing = await input.executive.load(ids.episodeId);
  if (!existing.tasks[ids.taskId]) return { disposition: "no_rollback_needed" };
  const executors = outlookCalendarExecutorRegistry({
    connectors: input.connectors,
    contentHash,
    onCreateResult: () => {},
    onCreateError: () => {},
    knownEventId: outlookDraftKnownMessageId(existing, ids.taskId)
  });
  const result = await dispatchRollbackAttempt(
    { executive: input.executive, executors, hasher, now: () => now },
    { episodeId: ids.episodeId, taskId: ids.taskId, outcomeEvidenceRefs: [] }
  );
  return { disposition: result.disposition };
}

export const TELEPHONE_CALL_CAPABILITY_ID = "telephone.call";

export type TelephoneCallConnectors = { telephoneCall(to: string, twiml: string, approved?: boolean): Promise<JsonValue> };

export function telephoneCallContentHash(call: { to: string; twiml: string }): string {
  return createHasher().digestHex(canonicalStringify({ to: call.to, twiml: call.twiml })).slice(0, 32);
}

/** The durable executive episode only ever persists `ExecutiveCapabilityReceipt.outputRefs` (`string[]`) for a completed task -- there is no separate JSON-blob field. Serializing the connector's own real result (never `input.call.twiml`, which is never included) into a single ref string is what makes it recoverable on a later idempotent replay, matching `outlookDraftDispatchIds`'s own real receipt-based replay pattern instead of losing the provider identifier/status to a synthesized placeholder. */
export const MAX_TELEPHONE_RESULT_SERIALIZED_BYTES = 8192;

export function serializedTelephoneResultRef(result: JsonValue): string {
  const serialized = JSON.stringify(result);
  if (serialized.length > MAX_TELEPHONE_RESULT_SERIALIZED_BYTES) {
    throw new Error(`telephone connector result is too large to durably record (${serialized.length} bytes)`);
  }
  return serialized;
}

export function telephoneCallExecutorRegistry(input: {
  connectors: TelephoneCallConnectors;
  call: { to: string; twiml: string };
  contentHash: string;
  onResult: (result: JsonValue) => void;
  onError: (error: unknown) => void;
}) {
  const executor: CapabilityExecutor = {
    descriptor: { capabilityId: TELEPHONE_CALL_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "unavailable" },
    execute: async () => {
      try {
        const result = await input.connectors.telephoneCall(input.call.to, input.call.twiml, true);
        input.onResult(result);
        return { status: "succeeded", outputRefs: [serializedTelephoneResultRef(result)], evidenceRefs: [`telephone.call.placed.${input.contentHash}`], attestationRef: `telephone.call.${input.contentHash}` };
      } catch (error) {
        input.onError(error);
        return { status: "failed", outputRefs: [], evidenceRefs: [], attestationRef: `telephone.call.failed.${input.contentHash}` };
      }
    }
  };
  return createCapabilityExecutorRegistry([executor]);
}

export function telephoneCallDispatchIds(contentHash: string, now: number): { episodeId: string; goalId: string; taskId: string; policyVersionId: string } {
  const window = Math.floor(now / OUTLOOK_IDEMPOTENCY_WINDOW_MS);
  return {
    episodeId: `episode_telephone_call_${contentHash}_${window}`,
    goalId: `goal_telephone_call_${contentHash}_${window}`,
    taskId: `task_telephone_call_${contentHash}_${window}`,
    policyVersionId: `policy_telephone_call_${contentHash}`
  };
}

/**
 * Plan items 49-50 (originally deferred pending a kernel-level dispatch
 * entry point) / Phase 16's remaining connector gap: telephone was the
 * last mutating connector route still calling the connector adapter
 * directly with no dispatcher involvement, after the Outlook routes were
 * wired (items 197-208). Same pattern as
 * dispatchOutlookSendDraftThroughExecutive -- placing a call is
 * irreversible (rollback: "not_required", there is no compensating action
 * for a call that has already been placed), but a retried dispatch (e.g.
 * a client timeout after the call actually connected) must never place the
 * same call twice within the idempotency window.
 */
export async function dispatchTelephoneCallThroughExecutive(input: {
  executive: DurableExecutiveEpisode;
  connectors: TelephoneCallConnectors;
  call: { to: string; twiml: string };
  ownerId: string;
  now?: number;
}): Promise<JsonValue> {
  const hasher = createHasher();
  const now = input.now ?? Date.now();
  const contentHash = telephoneCallContentHash(input.call);
  let capturedResult: JsonValue | undefined;
  let capturedError: unknown;
  const executors = telephoneCallExecutorRegistry({
    connectors: input.connectors,
    call: input.call,
    contentHash,
    onResult: result => { capturedResult = result; },
    onError: error => { capturedError = error; }
  });
  const { episodeId, goalId, taskId, policyVersionId } = telephoneCallDispatchIds(contentHash, now);
  const dispatched = await dispatchCapabilityTask(
    { executive: input.executive, executors, hasher, now: () => now },
    {
      episodeId,
      ownerId: input.ownerId,
      policyVersionId,
      goal: { id: goalId, goalClassId: "goal.class.telephone_call", objectiveRef: contentHash, requirementIds: [], ownerId: input.ownerId },
      task: {
        id: taskId,
        goalId,
        taskClassId: "task.class.telephone_call",
        requirementIds: [],
        dependencyTaskIds: [],
        capabilityId: TELEPHONE_CALL_CAPABILITY_ID,
        inputRef: contentHash,
        policyVersionId,
        controls: {
          authority: { authorityClassId: "authority.class.telephone_call", subjectId: input.ownerId, requiredScopeIds: [], state: "not_required", justificationRef: contentHash },
          approval: { policyId: "approval.policy.telephone_call", state: "not_required", approverClassIds: [], justificationRef: contentHash }
        },
        rollback: { mode: "not_required", justificationRef: "a placed call cannot be unplaced -- there is no compensating action to declare" }
      },
      payload: { to: input.call.to, twiml: input.call.twiml },
      outcomeEvidenceRefs: []
    }
  );
  if (capturedError) throw capturedError;
  if (capturedResult) return capturedResult;
  // A duplicate/replayed dispatch never re-invokes the executor, so
  // capturedResult is only ever set on the call that actually placed the
  // call. CRITICAL fix: recover the real, original connector result (e.g.
  // the provider's call SID/status) from the durable receipt instead of
  // returning a synthesized placeholder that loses it -- a client
  // retrying after a timeout can then still recover the call identifier
  // it needs, matching outlookDraftDispatchIds's own real receipt-replay
  // pattern.
  const replayedResultRef = dispatched.receipt?.outputRefs[0];
  if (dispatched.disposition === "succeeded" && replayedResultRef) {
    try {
      return JSON.parse(replayedResultRef) as JsonValue;
    } catch {
      // A receipt written before this fix (or by some other producer)
      // may not carry a JSON-serialized result -- fall through to the
      // honest, still-accurate minimum below rather than crashing.
    }
  }
  if (dispatched.disposition === "succeeded") return { to: input.call.to, dispatched: true };
  throw new Error(`telephone call dispatch produced no result (disposition: ${dispatched.disposition})`);
}

