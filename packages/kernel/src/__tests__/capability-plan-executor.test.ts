// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { executePlannedCapabilityCalls } from "../capability-plan-executor.js";
import { createRuntimeCapabilities } from "../capability-runtime.js";
import { createConnectorCapabilityOperations } from "../connector-capabilities.js";
import { canonicalStringify } from "../primitives.js";
import { createCapabilityRegistry, DEFAULT_POLICY } from "../safety.js";
import type { ApprovalPort, CapabilityAuditStore, ConnectorPort } from "../storage.js";
import type { CapabilityPlan, JsonValue } from "../types.js";
import { capabilityRuntimeFixture } from "./fixtures/capability-runtime.js";

const EPISODE = "episode.plan-executor" as CapabilityPlan["episodeId"];
const POLICY = { ...DEFAULT_POLICY, alphaRiskCeiling: 1, maxToolCalls: 10, maxNetworkRequests: 10 };

function makePlan(overrides: Partial<CapabilityPlan> = {}): CapabilityPlan {
  return {
    id: "capability_call_search_1" as CapabilityPlan["id"],
    episodeId: EPISODE,
    capabilityId: "network.search",
    phase: "read",
    status: "planned",
    input: { query: "topic", limit: 1 },
    riskVector: { risk: 0.32, mutates: false },
    permission: { allowed: true, dryRun: false },
    createdAt: 1,
    ...overrides
  };
}

function harness(failure?: "partial" | "unknown") {
  const durable = capabilityRuntimeFixture();
  const effects: string[] = [];
  const connectors = {
    search: async (query: string) => { effects.push(`search:${query}`); return [{ uri: `https://observed.invalid/${query}`, title: query, snippet: "" }]; },
    outlookCreateDraft: async (payload: { subject: string }) => {
      effects.push(`draft:${payload.subject}`);
      if (failure === "partial") throw Object.assign(new Error("provider acknowledgement missing"), { messageId: "partial.draft" });
      if (failure === "unknown") throw new Error("provider acknowledgement missing");
      return { id: "observed.draft" };
    }
  } as unknown as ConnectorPort;
  const restart = () => createRuntimeCapabilities({ executive: durable.executive(), blobs: durable.blobs,
    operations: createConnectorCapabilityOperations({ connectors, blobs: durable.blobs,
      capabilities: createCapabilityRegistry({ outlook: true, network: true }).all() }) });
  const rows = new Map<string, CapabilityPlan>();
  let puts = 0;
  const audit: CapabilityAuditStore = {
    putPlan: async plan => { puts++; rows.set(String(plan.id), structuredClone(plan)); },
    listByEpisode: async episodeId => [...rows.values()].filter(row => row.episodeId === episodeId).map(row => structuredClone(row))
  };
  const run = (overrides: Partial<Parameters<typeof executePlannedCapabilityCalls>[0]> = {}) =>
    executePlannedCapabilityCalls({ audit, episodeId: EPISODE, capabilities: restart(), policy: POLICY,
      ownerId: "owner.plan-executor", policyVersionId: "policy.plan-executor", now: () => 4242, ...overrides });
  return { effects, rows, audit, run, putCount: () => puts,
    seed: (...plans: CapabilityPlan[]) => { for (const plan of plans) rows.set(String(plan.id), structuredClone(plan)); } };
}

const draftPlan = (overrides: Partial<CapabilityPlan> = {}): CapabilityPlan => makePlan({
  id: "capability_call_draft_1" as CapabilityPlan["id"],
  capabilityId: "outlook.create_draft",
  phase: "commit",
  input: { to: ["owner@example.invalid"], subject: "topic", body: "source body" },
  riskVector: { risk: 0.54, mutates: true },
  permission: { allowed: true, dryRun: false, reason: "operator-approved" },
  ...overrides
});

describe("planned capability call execution", () => {
  it("executes a planned call and persists the real disposition, receipt, and completion time on its row", async () => {
    const h = harness();
    h.seed(makePlan());
    const result = await h.run();
    expect(h.effects).toEqual(["search:topic"]);
    expect(result.executions).toHaveLength(1);
    const execution = result.executions[0]!;
    expect(execution.disposition).toBe("succeeded");
    expect(execution.executed).toBe(true);
    expect(execution.receiptId).toMatch(/^receipt_/);
    expect(execution.observationRef).toBeTruthy();
    const stored = h.rows.get("capability_call_search_1")!;
    expect(stored.status).toBe("succeeded");
    expect(stored.completedAt).toBe(4242);
    expect(stored.result).toMatchObject({ disposition: "succeeded", receiptId: execution.receiptId, observationRef: execution.observationRef });
    expect(stored.input).toEqual({ query: "topic", limit: 1 });
    expect(result.plans[0]).toEqual(stored);
  });

  it("does not re-execute a completed call on replay", async () => {
    const h = harness();
    h.seed(makePlan());
    await h.run();
    const putsAfterFirst = h.putCount();
    const replay = await h.run();
    expect(replay.executions[0]).toMatchObject({ disposition: "already_terminal", executed: false });
    expect(h.effects).toEqual(["search:topic"]);
    expect(h.putCount()).toBe(putsAfterFirst);
    expect(h.rows.get("capability_call_search_1")!.status).toBe("succeeded");
  });

  it("keeps an approval-pending call un-executed and says so, then executes it once approval lands", async () => {
    const h = harness();
    let approved = false;
    const approvals: ApprovalPort = { isApproved: () => approved, observePending: () => {} };
    h.seed(draftPlan({ permission: { allowed: false, dryRun: true, requiresExplicitApproval: true, reason: "approval-required" } }));
    const pending = await h.run({ approvals });
    expect(h.effects).toEqual([]);
    expect(pending.executions[0]).toMatchObject({ disposition: "not_ready", executed: false });
    const held = h.rows.get("capability_call_draft_1")!;
    expect(held.status).toBe("planned");
    expect(held.completedAt).toBeUndefined();
    expect(held.result).toMatchObject({ disposition: "not_ready", reason: "approval-required" });
    approved = true;
    const done = await h.run({ approvals });
    expect(done.executions[0]!.disposition).toBe("succeeded");
    expect(h.effects).toEqual(["draft:topic"]);
    expect(h.rows.get("capability_call_draft_1")!.status).toBe("succeeded");
  });

  it("does not execute a gated call when the approval port approves a different payload", async () => {
    const h = harness();
    const approvals: ApprovalPort = {
      isApproved: input => canonicalStringify(input.input as JsonValue) === canonicalStringify({ to: ["other@example.invalid"], subject: "other", body: "other" }),
      observePending: () => {}
    };
    h.seed(draftPlan({ permission: { allowed: false, dryRun: true, requiresExplicitApproval: true, reason: "approval-required" } }));
    const result = await h.run({ approvals });
    expect(result.executions[0]).toMatchObject({ disposition: "not_ready", executed: false });
    expect(h.effects).toEqual([]);
    expect(h.rows.get("capability_call_draft_1")!.status).toBe("planned");
  });

  it("records a partial provider failure as failed with the observed error, and does not retry it", async () => {
    const h = harness("partial");
    h.seed(draftPlan());
    const result = await h.run();
    expect(result.executions[0]).toMatchObject({ disposition: "failed", executed: true });
    const stored = h.rows.get("capability_call_draft_1")!;
    expect(stored.status).toBe("failed");
    expect(stored.completedAt).toBe(4242);
    expect(stored.result).toMatchObject({ disposition: "failed", error: "provider acknowledgement missing" });
    const replay = await h.run();
    expect(replay.executions[0]!.disposition).toBe("already_terminal");
    expect(h.effects).toEqual(["draft:topic"]);
  });

  it("records an unknown provider outcome as invoked/indeterminate and never blindly re-executes it", async () => {
    const h = harness("unknown");
    h.seed(draftPlan());
    const result = await h.run();
    expect(result.executions[0]).toMatchObject({ disposition: "indeterminate", executed: true });
    const stored = h.rows.get("capability_call_draft_1")!;
    expect(stored.status).toBe("invoked");
    expect(stored.completedAt).toBeUndefined();
    expect(stored.result).toMatchObject({ disposition: "indeterminate" });
    const replay = await h.run();
    expect(replay.executions[0]!.disposition).toBe("indeterminate");
    expect(h.effects).toEqual(["draft:topic"]);
  });

  it("stops at the policy tool-call budget and annotates the remaining plan instead of running it", async () => {
    const h = harness();
    h.seed(makePlan(), makePlan({ id: "capability_call_search_2" as CapabilityPlan["id"], input: { query: "second", limit: 1 }, createdAt: 2 }));
    const result = await h.run({ policy: { ...POLICY, maxToolCalls: 1 } });
    expect(result.executions.map(row => row.disposition)).toEqual(["succeeded", "budget_exhausted"]);
    expect(h.effects).toEqual(["search:topic"]);
    const second = h.rows.get("capability_call_search_2")!;
    expect(second.status).toBe("planned");
    expect(second.result).toMatchObject({ disposition: "budget_exhausted", reason: "max-tool-calls" });
  });

  it("enforces the network budget separately from the tool-call budget", async () => {
    const h = harness();
    h.seed(makePlan());
    const result = await h.run({ policy: { ...POLICY, maxToolCalls: 10, maxNetworkRequests: 0 } });
    expect(result.executions[0]).toMatchObject({ disposition: "budget_exhausted", executed: false });
    expect(h.rows.get("capability_call_search_1")!.result).toMatchObject({ disposition: "budget_exhausted", reason: "max-network-requests" });
    expect(h.effects).toEqual([]);
  });

  it("returns an empty result for an episode with no plans and writes nothing", async () => {
    const h = harness();
    const result = await h.run();
    expect(result).toEqual({ plans: [], executions: [], skipped: [] });
    expect(h.putCount()).toBe(0);
  });

  it("skips malformed rows, fails a plan with no payload, and still executes the valid plan", async () => {
    const h = harness();
    const malformed = { id: "capability_call_broken", episodeId: EPISODE } as unknown as CapabilityPlan;
    const noPayload = makePlan({ id: "capability_call_no_input" as CapabilityPlan["id"], input: undefined as unknown as JsonValue, createdAt: 2 });
    h.seed(malformed, noPayload, makePlan({ id: "capability_call_search_ok" as CapabilityPlan["id"], createdAt: 3 }));
    const result = await h.run();
    expect(result.skipped).toEqual([{ planId: "capability_call_broken", reason: "malformed-plan-record" }]);
    const failed = h.rows.get("capability_call_no_input")!;
    expect(failed.status).toBe("failed");
    expect(failed.result).toMatchObject({ disposition: "failed", stage: "validate" });
    expect(h.rows.get("capability_call_search_ok")!.status).toBe("succeeded");
    expect(h.effects).toEqual(["search:topic"]);
  });

  it("leaves a descriptor-shaped plan planned with an explicit reason instead of force-dispatching it", async () => {
    const h = harness();
    // Tool-cognition rows carry an objective descriptor, not a connector payload.
    h.seed(makePlan({ input: { objective: { id: "objective.1" }, requestHash: "abc", phase: "read", allowedOperations: ["cap.op.read"] } }));
    const result = await h.run();
    expect(result.executions[0]).toMatchObject({ disposition: "not_ready", executed: false });
    const stored = h.rows.get("capability_call_search_1")!;
    expect(stored.status).toBe("planned");
    expect(stored.result).toMatchObject({ disposition: "not_ready", reason: "payload-does-not-match-capability-input-schema" });
    expect(h.effects).toEqual([]);
  });

  it("reports an unregistered capability as unsupported without executing or terminating the row", async () => {
    const h = harness();
    h.seed(makePlan({ id: "capability_call_phone" as CapabilityPlan["id"], capabilityId: "telephone.call",
      input: { to: "+1-555-0100", twiml: "<Response/>" }, permission: { allowed: true, dryRun: false } }));
    const result = await h.run();
    expect(result.executions[0]).toMatchObject({ disposition: "unsupported_capability", executed: false });
    const stored = h.rows.get("capability_call_phone")!;
    expect(stored.status).toBe("planned");
    expect(stored.result).toMatchObject({ disposition: "unsupported_capability", reason: "capability-not-registered" });
    expect(h.effects).toEqual([]);
  });

  it("leaves caller-excluded plans exactly as stored", async () => {
    const h = harness();
    const plan = makePlan();
    h.seed(plan);
    const result = await h.run({ excludePlanIds: new Set([String(plan.id)]) });
    expect(result.skipped).toEqual([{ planId: String(plan.id), reason: "excluded-by-caller" }]);
    expect(result.executions).toEqual([]);
    expect(h.rows.get(String(plan.id))).toEqual(plan);
    expect(h.effects).toEqual([]);
  });
});
