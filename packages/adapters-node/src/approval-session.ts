// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { ApprovalPort, CapabilityPlan, JsonValue, PolicyProfile } from "@scce/kernel";
import { canonicalStringify, toJsonValue } from "@scce/kernel";
import {
  automaticWebAcquisitionEnabled,
  PUBLIC_NETWORK_ACQUISITION_DISABLED_REASON,
  PUBLIC_NETWORK_ACQUISITION_GATE,
  publicWebNetworkEnabled,
  type ScceRuntimeConfig
} from "./config.js";

export interface ApprovalSnapshot {
  operatorGrant: boolean;
  /** When the temporary operator grant expires (epoch ms); absent when no grant is active. */
  operatorGrantExpiresAt?: number;
  /** Capability ids the grant is scoped to; absent means unscoped. */
  operatorGrantCapabilityIds?: string[];
  runtimeSearchConsent?: boolean;
  runtimeSearchRefused?: boolean;
  /** Present when the refusal came from the deployment gate rather than the owner. */
  runtimeSearchDisabled?: { reason: string; gate: string };
  pending: Array<ApprovalRecord>;
  approved: Array<ApprovalRecord>;
  rejected?: Array<ApprovalRecord>;
}

export interface ApprovalRecord {
  planId: string;
  capabilityId: string;
  input: JsonValue;
  approvalScope?: CapabilityPlan["approvalScope"];
  fingerprint: string;
  reason: string;
  createdAt: number;
  approvedAt?: number;
  rejectedAt?: number;
}

/** Default lifetime of a temporary operator grant and of an individual approval. */
export const OPERATOR_GRANT_TTL_MS = 30 * 60_000;
export const APPROVAL_TTL_MS = 10 * 60_000;

/**
 * Durable approval state. Pending plans and the owner's decisions are
 * consent records, not process state: a plan proposed by a turn must be
 * consentable from a later process (`scce learn consent <planId>` runs
 * in its own process), so the session write-through persists every
 * mutation to a store when one is configured. Without a store the
 * session is purely in-memory, as before.
 */
export interface ApprovalPersistedState {
  schema: "scce.approvals.v1";
  pending: ApprovalRecord[];
  approved: ApprovalRecord[];
  rejected: ApprovalRecord[];
  operatorGrantExpiresAt: number;
  operatorGrantCapabilityIds?: string[];
}

export interface ApprovalStore {
  load(): ApprovalPersistedState | undefined;
  save(state: ApprovalPersistedState): void;
}

/** JSON file store: atomic replace (temp + rename), owner-only perms. */
export class FileApprovalStore implements ApprovalStore {
  constructor(private readonly filePath: string) {}

  load(): ApprovalPersistedState | undefined {
    let raw: string;
    try {
      raw = readFileSync(this.filePath, "utf8");
    } catch {
      return undefined;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<ApprovalPersistedState>;
      if (parsed.schema !== "scce.approvals.v1") return undefined;
      return {
        schema: "scce.approvals.v1",
        pending: approvalRecords(parsed.pending),
        approved: approvalRecords(parsed.approved),
        rejected: approvalRecords(parsed.rejected),
        operatorGrantExpiresAt: typeof parsed.operatorGrantExpiresAt === "number" ? parsed.operatorGrantExpiresAt : 0,
        ...(Array.isArray(parsed.operatorGrantCapabilityIds) && parsed.operatorGrantCapabilityIds.every(id => typeof id === "string")
          ? { operatorGrantCapabilityIds: [...parsed.operatorGrantCapabilityIds] }
          : {})
      };
    } catch {
      return undefined;
    }
  }

  save(state: ApprovalPersistedState): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp-${process.pid}`;
    writeFileSync(tempPath, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    renameSync(tempPath, this.filePath);
  }
}

function approvalRecords(value: unknown): ApprovalRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is ApprovalRecord => Boolean(row)
    && typeof row === "object"
    && typeof (row as ApprovalRecord).planId === "string"
    && typeof (row as ApprovalRecord).capabilityId === "string"
    && typeof (row as ApprovalRecord).fingerprint === "string"
    && typeof (row as ApprovalRecord).createdAt === "number");
}

export class ApprovalSession implements ApprovalPort {
  private operatorGrantExpiresAt = 0;
  private operatorGrantCapabilityIds: string[] | undefined;
  private readonly pending = new Map<string, ApprovalRecord>();
  private readonly approved = new Map<string, ApprovalRecord>();
  private readonly rejected = new Map<string, ApprovalRecord>();

  constructor(private readonly runtimeSearchConsent = false, private readonly runtimeSearchDisabled?: { reason: string; gate: string }, private readonly store?: ApprovalStore) {
    const persisted = store?.load();
    if (persisted) {
      for (const record of persisted.pending) this.pending.set(record.planId, record);
      for (const record of persisted.approved) this.approved.set(record.fingerprint, record);
      for (const record of persisted.rejected) this.rejected.set(record.fingerprint, record);
      this.operatorGrantExpiresAt = persisted.operatorGrantExpiresAt;
      this.operatorGrantCapabilityIds = persisted.operatorGrantCapabilityIds;
    }
  }

  /** Write-through persistence: a failed write never breaks a turn; the
   *  in-memory state stays authoritative for this process. */
  private persist(): void {
    if (!this.store) return;
    try {
      this.store.save({
        schema: "scce.approvals.v1",
        pending: [...this.pending.values()],
        approved: [...this.approved.values()].slice(0, 100),
        rejected: [...this.rejected.values()].slice(0, 100),
        operatorGrantExpiresAt: this.operatorGrantExpiresAt,
        ...(this.operatorGrantCapabilityIds ? { operatorGrantCapabilityIds: [...this.operatorGrantCapabilityIds] } : {})
      });
    } catch {
      // Consent durability is best-effort at the storage layer; losing a
      // write degrades to the old in-memory behavior, never to a crash.
    }
  }

  private get runtimeSearchRefused(): boolean {
    return this.runtimeSearchDisabled !== undefined;
  }

  disabledReason(input: { capabilityId: string; input: JsonValue }): { reason: string; gate: string } | undefined {
    return input.capabilityId === "network.search" ? this.runtimeSearchDisabled : undefined;
  }

  private get operatorGrant(): boolean {
    return this.operatorGrantExpiresAt > Date.now();
  }

  private grantCovers(capabilityId: string): boolean {
    return this.operatorGrant
      && (!this.operatorGrantCapabilityIds?.length || this.operatorGrantCapabilityIds.includes(capabilityId));
  }

  isApproved(input: { capabilityId: string; input: JsonValue; approvalScope?: CapabilityPlan["approvalScope"] }): boolean {
    if (this.grantCovers(input.capabilityId)) return true;
    if (this.runtimeSearchConsent && input.capabilityId === "network.search") return true;
    const record = this.approved.get(fingerprint(input.capabilityId, input.input, input.approvalScope));
    // Approvals expire: an approval granted for one moment is not a
    // standing permission to repeat the action indefinitely.
    return Boolean(record && (record.approvedAt ?? 0) + APPROVAL_TTL_MS > Date.now());
  }

  isRejected(input: { capabilityId: string; input: JsonValue; approvalScope?: CapabilityPlan["approvalScope"] }): boolean {
    return (this.runtimeSearchRefused && input.capabilityId === "network.search") || this.rejected.has(fingerprint(input.capabilityId, input.input, input.approvalScope));
  }

  observePending(plan: CapabilityPlan): void {
    const permission = plan.permission as { dryRun?: boolean; allowed?: boolean; reason?: string };
    if (permission.allowed && !permission.dryRun) return;
    const record = recordFromPlan(plan, permission.reason ?? "approval-required");
    if (record.approvalScope && [...this.pending.values(), ...this.approved.values(), ...this.rejected.values()].some(row => row.planId === record.planId && row.fingerprint !== record.fingerprint)) throw new Error("scoped approval plan identity reused with different action");
    this.pending.set(record.planId, record);
    this.persist();
  }

  requestApproval(input: { capabilityId: string; input: JsonValue; reason?: string; approvalScope?: CapabilityPlan["approvalScope"] }): ApprovalRecord {
    const actionFingerprint = fingerprint(input.capabilityId, input.input, input.approvalScope);
    const record: ApprovalRecord = {
      planId: `approval_${actionFingerprint.slice(0, 24)}`,
      capabilityId: input.capabilityId,
      input: structuredClone(input.input),
      ...(input.approvalScope ? { approvalScope: { ...input.approvalScope } } : {}),
      fingerprint: actionFingerprint,
      reason: input.reason ?? "approval-required",
      createdAt: Date.now()
    };
    this.pending.set(record.planId, record);
    this.persist();
    return structuredClone(record);
  }

  approve(planId: string): ApprovalRecord {
    const record = this.pending.get(planId) ?? [...this.rejected.values()].find(item => item.planId === planId);
    if (!record) throw new Error(`approval plan not found: ${planId}`);
    const approved = { ...record, approvedAt: Date.now() };
    this.pending.delete(planId);
    this.rejected.delete(approved.fingerprint);
    this.approved.set(approved.fingerprint, approved);
    this.persist();
    return structuredClone(approved);
  }

  reject(planId: string): ApprovalRecord {
    const record = this.pending.get(planId) ?? [...this.rejected.values()].find(item => item.planId === planId);
    if (!record) throw new Error(`approval plan not found: ${planId}`);
    const rejected = { ...record, rejectedAt: Date.now() };
    this.pending.delete(planId);
    this.rejected.set(rejected.fingerprint, rejected);
    this.persist();
    return structuredClone(rejected);
  }

  /**
   * A temporary operator grant is scoped and expiring by construction:
   * it dies after `ttlMs` (default OPERATOR_GRANT_TTL_MS) and, when
   * `capabilityIds` is given, covers only those capabilities. It used to
   * be a boolean that approved everything forever.
   */
  setTemporaryOperatorGrant(enabled: boolean, options: { capabilityIds?: readonly string[]; ttlMs?: number } = {}): ApprovalSnapshot {
    this.operatorGrantExpiresAt = enabled ? Date.now() + Math.max(1, options.ttlMs ?? OPERATOR_GRANT_TTL_MS) : 0;
    this.operatorGrantCapabilityIds = enabled && options.capabilityIds?.length ? [...options.capabilityIds] : undefined;
    this.persist();
    return this.snapshot();
  }

  policyPatch(): Partial<PolicyProfile> {
    // A capability-scoped grant must not widen global policy; isApproved
    // carries its scope. Only an unscoped, unexpired grant patches policy.
    return this.operatorGrant && !this.operatorGrantCapabilityIds?.length
      ? { allowMutation: true, dryRunByDefault: false, requireTwoPhaseCommit: false, alphaRiskCeiling: 1 }
      : {};
  }

  snapshot(): ApprovalSnapshot {
    return structuredClone({
      operatorGrant: this.operatorGrant,
      ...(this.operatorGrant ? { operatorGrantExpiresAt: this.operatorGrantExpiresAt } : {}),
      ...(this.operatorGrant && this.operatorGrantCapabilityIds?.length
        ? { operatorGrantCapabilityIds: [...this.operatorGrantCapabilityIds] } : {}),
      runtimeSearchConsent: this.runtimeSearchConsent,
      runtimeSearchRefused: this.runtimeSearchRefused,
      ...(this.runtimeSearchDisabled ? { runtimeSearchDisabled: this.runtimeSearchDisabled } : {}),
      pending: [...this.pending.values()].sort((a, b) => b.createdAt - a.createdAt),
      approved: [...this.approved.values()].sort((a, b) => (b.approvedAt ?? 0) - (a.approvedAt ?? 0)).slice(0, 100),
      rejected: [...this.rejected.values()].sort((a, b) => (b.rejectedAt ?? 0) - (a.rejectedAt ?? 0)).slice(0, 100)
    });
  }
}

export function createApprovalSession(config?: Pick<ScceRuntimeConfig, "connectors">, options?: { store?: ApprovalStore; filePath?: string }): ApprovalSession {
  const runtimeConfig = config ?? { connectors: {} };
  const publicWebConfigured = runtimeConfig.connectors.web?.enabled === true
    && runtimeConfig.connectors.web.accessScope === "public-internet";
  const networkEnabled = publicWebNetworkEnabled(runtimeConfig);
  return new ApprovalSession(
    automaticWebAcquisitionEnabled(runtimeConfig),
    publicWebConfigured && !networkEnabled
      ? { reason: PUBLIC_NETWORK_ACQUISITION_DISABLED_REASON, gate: PUBLIC_NETWORK_ACQUISITION_GATE }
      : undefined,
    options?.store ?? (options?.filePath ? new FileApprovalStore(options.filePath) : undefined)
  );
}

function recordFromPlan(plan: CapabilityPlan, reason: string): ApprovalRecord {
  const input = structuredClone(toJsonValue(plan.input));
  return {
    planId: String(plan.id),
    capabilityId: plan.capabilityId,
    input,
    ...(plan.approvalScope ? { approvalScope: { ...plan.approvalScope } } : {}),
    fingerprint: fingerprint(plan.capabilityId, input, plan.approvalScope),
    reason,
    createdAt: plan.createdAt
  };
}

function fingerprint(capabilityId: string, input: JsonValue, approvalScope?: CapabilityPlan["approvalScope"]): string {
  if (approvalScope !== undefined) {
    if (!approvalScope || [approvalScope.episodeId, approvalScope.goalId, approvalScope.taskId, approvalScope.inputRef].some(value => typeof value !== "string" || !value)) throw new Error("approval scope requires exact episode, goal, task, and input identities");
    return createHash("sha256").update(canonicalStringify({ schema: "scce.scoped_capability_approval.v1", capabilityId, input, approvalScope })).digest("hex");
  }
  return createHash("sha256").update(`${capabilityId}\u001f${canonicalStringify(input)}`).digest("hex");
}
