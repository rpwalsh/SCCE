// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { invokeRuntimeCapability, type RuntimeCapabilities } from "./capability-runtime.js";
import { canonicalStringify, createHasher, redactSecrets, toJsonValue } from "./primitives.js";
import { throwIfRuntimeAborted } from "./runtime-cancellation.js";
import type { ApprovalPort, CapabilityAuditStore } from "./storage.js";
import type { CapabilityPlan, EpisodeId, Hasher, JsonValue, PolicyProfile } from "./types.js";

/**
 * The executor the plan ledger was missing.
 *
 * Writers across the kernel record `CapabilityPlan` rows in
 * `capability_calls` with status "planned" (tool cognition, the learning
 * acquisition lane, the runtime-acquisition consent gate, the action
 * planner). The bound-capability lane (`bound-capability-runtime.ts`)
 * executes its own plans inline, but nothing ever came back for the
 * remaining rows: no reader listed pending plans, dispatched them, or
 * persisted an outcome, so every measured row sat in "planned" forever.
 *
 * This module is that reader. It lists one episode's stored plans and
 * drives each non-terminal one through the existing executive machinery
 * (`invokeRuntimeCapability` -> `dispatchCapabilityTask` over the durable
 * executive journal), then writes the real disposition back onto the same
 * `capability_calls` row via `CapabilityAuditStore.putPlan`:
 *
 * - succeeded/failed: terminal status, `completedAt`, and a result carrying
 *   the disposition plus the executive receipt id and observation
 *   attestation ref, in the same shape `executeBoundCapability` persists.
 * - indeterminate: status "invoked" (the plan type has no indeterminate
 *   status) with the disposition recorded; a later sweep resumes through
 *   the dispatcher's awaiting-outcome path, which never re-executes.
 * - approval-pending, dry-run, policy-blocked, budget-exhausted,
 *   unsupported, or non-executable-payload rows stay "planned" and say why
 *   in `result.disposition`/`result.reason` instead of silently running
 *   or silently sitting.
 *
 * Replay is safe at both layers: terminal rows are skipped without a
 * dispatch, and the executive task identity is derived deterministically
 * from the plan (its approval scope when present, else a hash of the plan
 * id), so even a re-dispatched row replays against the durable journal
 * instead of re-invoking the executor.
 */

export type PlannedCapabilityDisposition =
  | "succeeded"
  | "failed"
  | "indeterminate"
  | "not_ready"
  | "budget_exhausted"
  | "unsupported_capability"
  | "already_terminal";

export interface PlannedCapabilityExecution {
  planId: string;
  capabilityId: string;
  disposition: PlannedCapabilityDisposition;
  /** True only when this call actually dispatched to the executive machine. */
  executed: boolean;
  receiptId?: string;
  observationRef?: string;
  /** The plan as persisted (or as stored, when nothing changed). */
  plan: CapabilityPlan;
}

export interface PlannedCapabilitySkip {
  planId?: string;
  reason: string;
}

export interface ExecutePlannedCapabilityCallsInput {
  audit: CapabilityAuditStore;
  episodeId: EpisodeId;
  capabilities: RuntimeCapabilities;
  policy: PolicyProfile;
  ownerId: string;
  policyVersionId: string;
  approvals?: ApprovalPort;
  hasher?: Hasher;
  now?: () => number;
  signal?: AbortSignal;
  /**
   * Plan ids the caller already executed inline through another lane
   * (e.g. production-turn-runtime's build/test dispatch, whose executive
   * task identity differs from this executor's). Excluded rows are left
   * exactly as stored.
   */
  excludePlanIds?: ReadonlySet<string>;
}

interface BudgetState {
  toolCalls: number;
  networkCalls: number;
}

function record(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}

function isTerminal(plan: CapabilityPlan): boolean {
  return plan.status === "succeeded" || plan.status === "failed" || plan.status === "rolled_back";
}

const FIELD_TYPES = new Set(["string", "strings", "positive_integer", "object", "json"]);

/**
 * Connector operations declare their input schema as a field map
 * (`{ query: "string", limit: { optional: "positive_integer" } }`). When a
 * stored plan's input does not satisfy the registered operation's own
 * schema, the row does not carry an executable payload for that operation
 * (tool-cognition rows, for example, carry an objective descriptor, not a
 * connector payload). Such a row is reported, never force-dispatched.
 * Schemas that are not field maps are left to the operation's own
 * `validate`, which runs inside dispatch.
 */
function payloadMatchesInputSchema(schema: JsonValue, payload: JsonValue): boolean | undefined {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return undefined;
  const fields = schema as Record<string, JsonValue>;
  const entries = Object.entries(fields);
  if (!entries.length) return undefined;
  for (const [, declaration] of entries) {
    const type = typeof declaration === "string" ? declaration
      : declaration && typeof declaration === "object" && !Array.isArray(declaration) && typeof declaration.optional === "string" ? declaration.optional
      : undefined;
    if (!type || !FIELD_TYPES.has(type)) return undefined;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const row = payload as Record<string, JsonValue>;
  for (const [key, declaration] of entries) {
    const optional = typeof declaration === "object";
    const type = optional ? (declaration as { optional: string }).optional : declaration as string;
    const field = row[key];
    if (field === undefined && optional) continue;
    const valid = type === "string" ? typeof field === "string"
      : type === "strings" ? Array.isArray(field) && field.every(item => typeof item === "string")
      : type === "positive_integer" ? Number.isSafeInteger(field) && Number(field) > 0
      : type === "json" ? field !== undefined
      : Boolean(field && typeof field === "object" && !Array.isArray(field));
    if (!valid) return false;
  }
  return Object.keys(row).every(key => Object.hasOwn(fields, key));
}

export async function executePlannedCapabilityCalls(input: ExecutePlannedCapabilityCallsInput): Promise<{
  plans: CapabilityPlan[];
  executions: PlannedCapabilityExecution[];
  skipped: PlannedCapabilitySkip[];
}> {
  throwIfRuntimeAborted(input.signal, "capability.plan_executor.start");
  const hasher = input.hasher ?? createHasher();
  const now = input.now ?? (() => Date.now());
  const policy: PolicyProfile = { ...input.policy, ...(input.approvals?.policyPatch?.() ?? {}) };
  const stored = await input.audit.listByEpisode(input.episodeId);
  const currentById = new Map<string, CapabilityPlan>();
  for (const plan of stored) if (plan && typeof plan.id === "string" && plan.id) currentById.set(plan.id, plan);
  const ordered = [...stored].sort((a, b) => (a?.createdAt ?? 0) - (b?.createdAt ?? 0) || String(a?.id ?? "").localeCompare(String(b?.id ?? "")));
  const budget: BudgetState = { toolCalls: 0, networkCalls: 0 };
  const executions: PlannedCapabilityExecution[] = [];
  const skipped: PlannedCapabilitySkip[] = [];

  const persist = async (plan: CapabilityPlan, original: CapabilityPlan): Promise<CapabilityPlan> => {
    if (canonicalStringify(toJsonValue(plan)) !== canonicalStringify(toJsonValue(original))) {
      await input.audit.putPlan(structuredClone(plan));
    }
    currentById.set(String(plan.id), plan);
    return plan;
  };

  const annotate = async (plan: CapabilityPlan, disposition: "not_ready" | "budget_exhausted" | "unsupported_capability",
    reason: string): Promise<PlannedCapabilityExecution> => {
    const updated: CapabilityPlan = { ...plan, status: "planned",
      result: toJsonValue({ disposition, reason, executor: "capability-plan-executor" }) };
    const persisted = await persist(updated, plan);
    return { planId: String(plan.id), capabilityId: plan.capabilityId, disposition, executed: false, plan: persisted };
  };

  for (const row of ordered) {
    throwIfRuntimeAborted(input.signal, "capability.plan_executor.plan");
    if (!row || typeof row.id !== "string" || !row.id || typeof row.capabilityId !== "string" || !row.capabilityId
      || typeof row.status !== "string" || typeof row.episodeId !== "string") {
      skipped.push({ ...(row && typeof row.id === "string" && row.id ? { planId: row.id } : {}), reason: "malformed-plan-record" });
      continue;
    }
    const plan = currentById.get(row.id) ?? row;
    if (input.excludePlanIds?.has(String(plan.id))) {
      skipped.push({ planId: String(plan.id), reason: "excluded-by-caller" });
      continue;
    }
    if (isTerminal(plan)) {
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "already_terminal", executed: false, plan });
      continue;
    }

    const permission = record(plan.permission);
    const capability = input.capabilities.catalog().find(row => row.id === plan.capabilityId);
    const operation = input.capabilities.operations().find(row => row.capability.id === plan.capabilityId);
    if (!capability || !operation) {
      executions.push(await annotate(plan, "unsupported_capability", "capability-not-registered"));
      continue;
    }

    const approvalInput = { capabilityId: plan.capabilityId, input: structuredClone(plan.input) as JsonValue,
      ...(plan.approvalScope ? { approvalScope: structuredClone(plan.approvalScope) } : {}) };
    const isApproved = input.approvals?.isApproved(approvalInput) === true;
    const gatePending = permission.requiresExplicitApproval === true || permission.allowed === false || permission.dryRun === true;
    if (gatePending && !isApproved) {
      const disabled = input.approvals?.disabledReason?.({ capabilityId: plan.capabilityId, input: structuredClone(plan.input) as JsonValue });
      const rejected = !disabled && input.approvals?.isRejected?.(approvalInput) === true;
      const reason = disabled ? disabled.reason
        : rejected ? "approval-rejected"
        : typeof permission.reason === "string" && permission.reason ? permission.reason
        : permission.requiresExplicitApproval === true ? "approval-pending"
        : permission.allowed === false ? "permission-not-allowed"
        : "dry-run";
      executions.push(await annotate(plan, "not_ready", reason));
      continue;
    }
    if (input.approvals?.isRejected?.(approvalInput) === true) {
      executions.push(await annotate(plan, "not_ready", "approval-rejected"));
      continue;
    }

    if (plan.input === undefined) {
      const failed: CapabilityPlan = { ...plan, status: "failed", completedAt: now(),
        result: toJsonValue({ disposition: "failed", stage: "validate", error: "capability plan has no input payload", executor: "capability-plan-executor" }) };
      const persisted = await persist(failed, plan);
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "failed", executed: false, plan: persisted });
      continue;
    }
    if (payloadMatchesInputSchema(operation.inputSchema, plan.input) === false) {
      executions.push(await annotate(plan, "not_ready", "payload-does-not-match-capability-input-schema"));
      continue;
    }

    if (budget.toolCalls >= policy.maxToolCalls) {
      executions.push(await annotate(plan, "budget_exhausted", "max-tool-calls"));
      continue;
    }
    if (capability.kind === "network" && budget.networkCalls >= policy.maxNetworkRequests) {
      executions.push(await annotate(plan, "budget_exhausted", "max-network-requests"));
      continue;
    }

    // The plan's own permission is the planner's approval record: a plan the
    // planner left allowed and non-dry-run was approved (or needed no
    // approval) when it was written. The approval port can still add a
    // concrete approval for a gated plan, handled above.
    const approved = isApproved || (permission.allowed === true && permission.dryRun !== true);
    const executiveEpisodeId = plan.approvalScope?.episodeId
      ?? `episode_planned_capability_${hasher.digestHex(canonicalStringify({ episodeId: plan.episodeId })).slice(0, 40)}`;
    const taskId = plan.approvalScope?.taskId ?? `task_planned_${hasher.digestHex(String(plan.id)).slice(0, 40)}`;

    let dispatched: Awaited<ReturnType<typeof invokeRuntimeCapability>>;
    try {
      dispatched = await invokeRuntimeCapability({ capabilities: input.capabilities, episodeId: executiveEpisodeId, taskId,
        ownerId: input.ownerId, policyVersionId: input.policyVersionId, capabilityId: plan.capabilityId,
        payload: structuredClone(plan.input) as JsonValue, approved, ...(input.signal ? { signal: input.signal } : {}) });
    } catch (error) {
      const message = redactSecrets(error instanceof Error ? error.message : String(error));
      if (message.includes("capability unavailable")) {
        executions.push(await annotate(plan, "unsupported_capability", "capability-unavailable"));
        continue;
      }
      const failed: CapabilityPlan = { ...plan, status: "failed", completedAt: now(),
        result: toJsonValue({ disposition: "failed", stage: "dispatch", error: message, executor: "capability-plan-executor" }) };
      const persisted = await persist(failed, plan);
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "failed", executed: false, plan: persisted });
      continue;
    }

    if (dispatched.disposition === "succeeded" || dispatched.disposition === "failed" || dispatched.disposition === "indeterminate") {
      budget.toolCalls++;
      if (capability.kind === "network") budget.networkCalls++;
    }
    const receiptId = dispatched.receipt?.id;
    const observationRef = dispatched.receipt?.attestationRef;
    const base = { ...(receiptId ? { receiptId } : {}), ...(observationRef ? { observationRef } : {}) };
    if (dispatched.disposition === "succeeded") {
      const updated: CapabilityPlan = { ...plan, status: "succeeded", completedAt: now(),
        result: toJsonValue({ disposition: "succeeded", ...base,
          ...(dispatched.receipt?.outputRefs?.length ? { outputRefs: dispatched.receipt.outputRefs } : {}) }) };
      const persisted = await persist(updated, plan);
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "succeeded", executed: true, ...base, plan: persisted });
    } else if (dispatched.disposition === "failed") {
      const updated: CapabilityPlan = { ...plan, status: "failed", completedAt: now(),
        result: toJsonValue({ disposition: "failed", ...base,
          ...(dispatched.observation?.error ? { error: dispatched.observation.error } : {}) }) };
      const persisted = await persist(updated, plan);
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "failed", executed: true, ...base, plan: persisted });
    } else if (dispatched.disposition === "indeterminate") {
      const updated: CapabilityPlan = { ...plan, status: "invoked",
        result: toJsonValue({ disposition: "indeterminate", ...base,
          ...(dispatched.observation?.error ? { error: dispatched.observation.error } : {}) }) };
      const persisted = await persist(updated, plan);
      executions.push({ planId: String(plan.id), capabilityId: plan.capabilityId, disposition: "indeterminate", executed: true, ...base, plan: persisted });
    } else if (dispatched.disposition === "unsupported_capability") {
      executions.push(await annotate(plan, "unsupported_capability", "capability-unavailable"));
    } else {
      const reason = dispatched.disposition === "simulation_required"
        ? `simulation-required${dispatched.simulationReason ? `:${dispatched.simulationReason}` : ""}`
        : dispatched.blockedStatus ? `executive-not-ready:${dispatched.blockedStatus}` : "executive-not-ready";
      executions.push(await annotate(plan, "not_ready", reason));
    }
  }

  return { plans: ordered.flatMap(row => row && typeof row.id === "string" && currentById.has(row.id) ? [currentById.get(row.id)!] : []),
    executions, skipped };
}
