// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Approval persistence: a plan proposed by a turn must be consentable
// from a LATER process (`scce learn consent <planId>` is its own
// process). These tests simulate process boundaries by constructing a
// fresh ApprovalSession over the same store file.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createHasher, learningConsentInput, type CapabilityPlan } from "@scce/kernel";
import { APPROVAL_TTL_MS, ApprovalSession, createApprovalSession, FileApprovalStore } from "../approval-session.js";

const QUERY = "Which river flows through the Amazon rainforest?";

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), "scce-approvals-")), "scce.approvals.json");
}

function sessionAt(filePath: string): ApprovalSession {
  return new ApprovalSession(false, undefined, new FileApprovalStore(filePath));
}

/** The exact plan shape runtime-acquisition proposes for a search consent. */
function consentPlan(episodeId = "episode.1"): CapabilityPlan {
  const hasher = createHasher();
  const queryHash = hasher.digestHex(QUERY);
  return {
    id: `capability_network.search_${hasher.digestHex(`${queryHash}consent`).slice(0, 32)}` as CapabilityPlan["id"],
    episodeId: episodeId as CapabilityPlan["episodeId"],
    capabilityId: "network.search",
    phase: "prepare",
    status: "planned",
    input: learningConsentInput(QUERY, hasher),
    riskVector: { risk: 0.32, mutates: false },
    permission: { allowed: false, dryRun: true, requiresExplicitApproval: true, reason: "owner-consent-required" },
    createdAt: 1000
  } as CapabilityPlan;
}

describe("approval session persistence", () => {
  it("a pending plan survives a process boundary and can be approved there", () => {
    const file = tempFile();
    const turn = sessionAt(file);
    const plan = consentPlan();
    turn.observePending(plan);
    expect(turn.snapshot().pending.map(row => row.planId)).toEqual([String(plan.id)]);

    const consentProcess = sessionAt(file);
    expect(consentProcess.snapshot().pending.map(row => row.planId)).toEqual([String(plan.id)]);
    const approved = consentProcess.approve(String(plan.id));
    expect(approved.planId).toBe(String(plan.id));
    expect(consentProcess.snapshot().pending).toEqual([]);
  });

  it("an approval granted in one process unlocks the acquisition consent check in the next", () => {
    const file = tempFile();
    sessionAt(file).observePending(consentPlan());
    sessionAt(file).approve(String(consentPlan().id));

    const nextTurn = sessionAt(file);
    const hasher = createHasher();
    expect(nextTurn.isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, hasher) })).toBe(true);
    // A different query was never consented to.
    expect(nextTurn.isApproved({ capabilityId: "network.search", input: learningConsentInput("a different question", hasher) })).toBe(false);
    // A different capability was never consented to.
    expect(nextTurn.isApproved({ capabilityId: "network.fetch", input: learningConsentInput(QUERY, hasher) })).toBe(false);
  });

  it("approving an unknown plan id still fails loudly in a fresh process", () => {
    const file = tempFile();
    sessionAt(file).observePending(consentPlan());
    expect(() => sessionAt(file).approve("capability_network.search_missing")).toThrow("approval plan not found");
  });

  it("a rejection persists and refuses the same consent in later processes", () => {
    const file = tempFile();
    sessionAt(file).observePending(consentPlan());
    sessionAt(file).reject(String(consentPlan().id));
    const hasher = createHasher();
    const later = sessionAt(file);
    expect(later.isRejected({ capabilityId: "network.search", input: learningConsentInput(QUERY, hasher) })).toBe(true);
    expect(later.isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, hasher) })).toBe(false);
  });

  it("an approval older than the approval TTL no longer unlocks anything", () => {
    const file = tempFile();
    const plan = consentPlan();
    const record = {
      planId: String(plan.id), capabilityId: "network.search", input: plan.input,
      fingerprint: "f".repeat(64), reason: "owner-consent-required", createdAt: 1000,
      approvedAt: Date.now() - APPROVAL_TTL_MS - 1000
    };
    // Fingerprint must be the real one for the lookup to reach the TTL check.
    const probe = sessionAt(file);
    probe.observePending(plan);
    const realFingerprint = probe.snapshot().pending[0]!.fingerprint;
    writeFileSync(file, JSON.stringify({
      schema: "scce.approvals.v1",
      pending: [], rejected: [], operatorGrantExpiresAt: 0,
      approved: [{ ...record, fingerprint: realFingerprint }]
    }));
    const hasher = createHasher();
    expect(sessionAt(file).isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, hasher) })).toBe(false);
  });

  it("requestApproval records persist as pending across processes", () => {
    const file = tempFile();
    const first = sessionAt(file);
    const record = first.requestApproval({ capabilityId: "network.search", input: learningConsentInput(QUERY, createHasher()), reason: "owner-consent-required" });
    const second = sessionAt(file);
    expect(second.snapshot().pending.map(row => row.planId)).toEqual([record.planId]);
    second.approve(record.planId);
    expect(sessionAt(file).isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, createHasher()) })).toBe(true);
  });

  it("a temporary operator grant persists with its expiry and scope", () => {
    const file = tempFile();
    sessionAt(file).setTemporaryOperatorGrant(true, { capabilityIds: ["network.search"], ttlMs: 60_000 });
    const later = sessionAt(file);
    expect(later.snapshot().operatorGrant).toBe(true);
    expect(later.snapshot().operatorGrantCapabilityIds).toEqual(["network.search"]);
    expect(later.isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, createHasher()) })).toBe(true);
    expect(later.isApproved({ capabilityId: "network.fetch", input: learningConsentInput(QUERY, createHasher()) })).toBe(false);
  });

  it("an expired operator grant in the store does not revive", () => {
    const file = tempFile();
    writeFileSync(file, JSON.stringify({
      schema: "scce.approvals.v1", pending: [], approved: [], rejected: [],
      operatorGrantExpiresAt: Date.now() - 1
    }));
    expect(sessionAt(file).snapshot().operatorGrant).toBe(false);
  });

  it("missing or corrupt store files start empty instead of throwing", () => {
    const file = tempFile();
    expect(sessionAt(file).snapshot().pending).toEqual([]);
    writeFileSync(file, "{not json");
    expect(sessionAt(file).snapshot().pending).toEqual([]);
    writeFileSync(file, JSON.stringify({ schema: "scce.other.v9", pending: [{ planId: "x" }] }));
    expect(sessionAt(file).snapshot().pending).toEqual([]);
    writeFileSync(file, JSON.stringify({ schema: "scce.approvals.v1", pending: [{ planId: 7 }, null, { planId: "ok", capabilityId: "network.search", fingerprint: "f", createdAt: 1 }], approved: "nope", rejected: [], operatorGrantExpiresAt: "soon" }));
    const recovered = sessionAt(file);
    expect(recovered.snapshot().pending.map(row => row.planId)).toEqual(["ok"]);
    expect(recovered.snapshot().operatorGrant).toBe(false);
  });

  it("the persisted file carries the versioned schema and the pending record", () => {
    const file = tempFile();
    sessionAt(file).observePending(consentPlan());
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { schema: string; pending: Array<{ planId: string }> };
    expect(parsed.schema).toBe("scce.approvals.v1");
    expect(parsed.pending.map(row => row.planId)).toEqual([String(consentPlan().id)]);
  });

  it("createApprovalSession with a filePath wires the file store; without one it stays in-memory", () => {
    const file = tempFile();
    createApprovalSession(undefined, { filePath: file }).observePending(consentPlan());
    expect(createApprovalSession(undefined, { filePath: file }).snapshot().pending).toHaveLength(1);
    const ephemeral = createApprovalSession();
    ephemeral.observePending(consentPlan());
    expect(createApprovalSession().snapshot().pending).toEqual([]);
  });

  it("a store whose save throws degrades to in-memory behavior instead of breaking the session", () => {
    const broken = { load: () => undefined, save: () => { throw new Error("disk full"); } };
    const session = new ApprovalSession(false, undefined, broken);
    session.observePending(consentPlan());
    expect(() => session.approve(String(consentPlan().id))).not.toThrow();
    expect(session.isApproved({ capabilityId: "network.search", input: learningConsentInput(QUERY, createHasher()) })).toBe(true);
  });
});
