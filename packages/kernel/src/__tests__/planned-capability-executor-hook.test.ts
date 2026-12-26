// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { executeTurnPlannedCapabilities } from "../production-turn-runtime.js";
import { createRuntimeCapabilities } from "../capability-runtime.js";
import { createConnectorCapabilityOperations } from "../connector-capabilities.js";
import { createHasher } from "../primitives.js";
import { createCapabilityRegistry, DEFAULT_POLICY } from "../safety.js";
import type { CapabilityAuditStore, ConnectorPort, ScceKernelDeps } from "../storage.js";
import type { CapabilityPlan, PolicyProfile } from "../types.js";
import { capabilityRuntimeFixture } from "./fixtures/capability-runtime.js";

// The turn loop's executor sweep (production-turn-runtime.ts, invoked once
// after the learning-plans loop): the seam is the helper the turn calls, so
// these tests drive the helper with the same durable-executive fixture the
// executor's own suite uses. The invariant under test is the one the wiring
// exists for: a persisted "planned" row must not sit there, and a plan the
// turn already executed inline must never be dispatched a second time.

const EPISODE = "episode.plan-executor-hook" as CapabilityPlan["episodeId"];
const POLICY: PolicyProfile = { ...DEFAULT_POLICY, alphaRiskCeiling: 1, maxToolCalls: 10, maxNetworkRequests: 10 };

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

function harness() {
  const durable = capabilityRuntimeFixture();
  const effects: string[] = [];
  const connectors = {
    search: async (query: string) => { effects.push(`search:${query}`); return [{ uri: `https://observed.invalid/${query}`, title: query, snippet: "" }]; }
  } as unknown as ConnectorPort;
  const capabilities = createRuntimeCapabilities({ executive: durable.executive(), blobs: durable.blobs,
    operations: createConnectorCapabilityOperations({ connectors, blobs: durable.blobs,
      capabilities: createCapabilityRegistry({ network: true }).all() }) });
  const rows = new Map<string, CapabilityPlan>();
  let puts = 0;
  const audit: CapabilityAuditStore = {
    putPlan: async plan => { puts++; rows.set(String(plan.id), structuredClone(plan)); },
    listByEpisode: async episodeId => [...rows.values()].filter(row => row.episodeId === episodeId).map(row => structuredClone(row))
  };
  const deps = (overrides: Record<string, unknown> = {}): ScceKernelDeps => ({
    storage: { capabilities: audit },
    capabilities,
    informationAccess: { principalId: "owner.hook-test" },
    policy: {},
    ...overrides
  }) as unknown as ScceKernelDeps;
  const run = (overrides: Partial<Parameters<typeof executeTurnPlannedCapabilities>[0]> = {}) =>
    executeTurnPlannedCapabilities({ deps: deps(), episodeId: EPISODE, policy: POLICY,
      hasher: createHasher(), now: () => 4242, excludePlanIds: new Set<string>(), ...overrides });
  return { effects, rows, run, deps, putCount: () => puts,
    seed: (...plans: CapabilityPlan[]) => { for (const plan of plans) rows.set(String(plan.id), structuredClone(plan)); } };
}

describe("turn executor sweep (executeTurnPlannedCapabilities)", () => {
  it("executes a persisted planned call and writes the real disposition back onto its row", async () => {
    const h = harness();
    h.seed(makePlan());
    const outcome = await h.run();
    expect(h.effects).toEqual(["search:topic"]);
    expect(outcome?.executions).toHaveLength(1);
    expect(outcome?.executions[0]?.disposition).toBe("succeeded");
    expect(outcome?.executions[0]?.executed).toBe(true);
    const stored = h.rows.get("capability_call_search_1");
    expect(stored?.status).toBe("succeeded");
    expect(stored?.completedAt).toBe(4242);
  });

  it("never re-dispatches an excluded plan id, while a sibling plan still executes", async () => {
    const h = harness();
    const inline = makePlan({ id: "capability_call_build_test_1" as CapabilityPlan["id"], input: { query: "inline", limit: 1 } });
    const sibling = makePlan({ id: "capability_call_search_2" as CapabilityPlan["id"], input: { query: "sibling", limit: 1 } });
    h.seed(inline, sibling);
    const before = structuredClone(inline);
    const outcome = await h.run({ excludePlanIds: new Set([String(inline.id)]) });
    expect(h.effects).toEqual(["search:sibling"]);
    expect(h.rows.get(String(inline.id))).toEqual(before);
    expect(outcome?.skipped).toContainEqual({ planId: String(inline.id), reason: "excluded-by-caller" });
    expect(outcome?.executions.map(row => row.planId)).toEqual([String(sibling.id)]);
    expect(h.rows.get(String(sibling.id))?.status).toBe("succeeded");
  });

  it("is a no-op returning undefined when the runtime has no capability service", async () => {
    const h = harness();
    h.seed(makePlan());
    const outcome = await h.run({ deps: h.deps({ capabilities: undefined }) });
    expect(outcome).toBeUndefined();
    expect(h.effects).toEqual([]);
    expect(h.putCount()).toBe(0);
    expect(h.rows.get("capability_call_search_1")?.status).toBe("planned");
  });

  it("holds an approval-pending plan in planned with the reason recorded, dispatching nothing", async () => {
    const h = harness();
    h.seed(makePlan({ permission: { allowed: false, dryRun: false, requiresExplicitApproval: true } }));
    const outcome = await h.run();
    expect(h.effects).toEqual([]);
    expect(outcome?.executions[0]?.disposition).toBe("not_ready");
    expect(outcome?.executions[0]?.executed).toBe(false);
    const stored = h.rows.get("capability_call_search_1");
    expect(stored?.status).toBe("planned");
    expect(stored?.result).toMatchObject({ disposition: "not_ready", reason: "approval-pending", executor: "capability-plan-executor" });
  });

  it("reports an already-terminal plan without re-executing or rewriting it", async () => {
    const h = harness();
    const terminal = makePlan({ status: "succeeded", completedAt: 99 });
    h.seed(terminal);
    const outcome = await h.run();
    expect(h.effects).toEqual([]);
    expect(h.putCount()).toBe(0);
    expect(outcome?.executions[0]?.disposition).toBe("already_terminal");
    expect(h.rows.get("capability_call_search_1")).toEqual(terminal);
  });

  it("a second sweep over the same episode does not re-execute what the first completed", async () => {
    const h = harness();
    h.seed(makePlan());
    await h.run();
    const outcome = await h.run();
    expect(h.effects).toEqual(["search:topic"]);
    expect(outcome?.executions[0]?.disposition).toBe("already_terminal");
  });

  it("returns an empty outcome for an episode with no stored plans", async () => {
    const h = harness();
    const outcome = await h.run();
    expect(outcome).toEqual({ plans: [], executions: [], skipped: [] });
    expect(h.putCount()).toBe(0);
  });

  it("carries the turn policy into the sweep: a zero tool-call budget annotates instead of dispatching", async () => {
    const h = harness();
    h.seed(makePlan());
    const outcome = await h.run({ policy: { ...POLICY, maxToolCalls: 0 } });
    expect(h.effects).toEqual([]);
    expect(outcome?.executions[0]?.disposition).toBe("budget_exhausted");
    const stored = h.rows.get("capability_call_search_1");
    expect(stored?.status).toBe("planned");
    expect(stored?.result).toMatchObject({ disposition: "budget_exhausted", reason: "max-tool-calls" });
  });

  it("skips a malformed stored row with a reason and still executes the valid plans", async () => {
    const h = harness();
    const malformed = { id: "capability_call_bad", episodeId: EPISODE, status: "planned", createdAt: 0 } as unknown as CapabilityPlan;
    h.seed(malformed, makePlan({ createdAt: 2 }));
    const outcome = await h.run();
    expect(outcome?.skipped).toContainEqual({ planId: "capability_call_bad", reason: "malformed-plan-record" });
    expect(h.effects).toEqual(["search:topic"]);
    expect(h.rows.get("capability_call_search_1")?.status).toBe("succeeded");
  });

  it("fails a plan with no input payload instead of dispatching it", async () => {
    const h = harness();
    const plan = makePlan();
    delete (plan as { input?: unknown }).input;
    h.seed(plan);
    const outcome = await h.run();
    expect(h.effects).toEqual([]);
    expect(outcome?.executions[0]?.disposition).toBe("failed");
    const stored = h.rows.get("capability_call_search_1");
    expect(stored?.status).toBe("failed");
    expect(stored?.result).toMatchObject({ disposition: "failed", stage: "validate" });
  });
});
