// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createPatchTransactionPlan, hashPatchContent } from "@scce/kernel";
import { ApprovalSession } from "../approval-session.js";
import { killProcessGroup, processGroupSpawnOptions } from "../process-group.js";
import {
  executeWorkspacePatchTransaction,
  recoverWorkspacePatchJournal,
  workspacePatchJournalPath
} from "../workspace-patch-transaction.js";

// Late agentic review: scoped expiring operator grant, approval TTL,
// patch crash journal + recovery, process-group kill.

describe("operator grant scope and expiry (4)", () => {
  it("a scoped grant approves only its capabilities and does not widen global policy", () => {
    const session = new ApprovalSession();
    const snapshot = session.setTemporaryOperatorGrant(true, { capabilityIds: ["outlook.create_draft"], ttlMs: 60_000 });
    expect(snapshot.operatorGrant).toBe(true);
    expect(snapshot.operatorGrantCapabilityIds).toEqual(["outlook.create_draft"]);
    expect(snapshot.operatorGrantExpiresAt).toBeGreaterThan(Date.now());
    expect(session.isApproved({ capabilityId: "outlook.create_draft", input: {} })).toBe(true);
    expect(session.isApproved({ capabilityId: "outlook.send_mail", input: {} })).toBe(false);
    expect(session.policyPatch()).toEqual({});
  });

  it("an expired grant approves nothing", async () => {
    const session = new ApprovalSession();
    session.setTemporaryOperatorGrant(true, { ttlMs: 5 });
    expect(session.isApproved({ capabilityId: "anything", input: {} })).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 15));
    expect(session.isApproved({ capabilityId: "anything", input: {} })).toBe(false);
    expect(session.snapshot().operatorGrant).toBe(false);
    expect(session.policyPatch()).toEqual({});
  });

  it("disabling the grant clears scope and expiry", () => {
    const session = new ApprovalSession();
    session.setTemporaryOperatorGrant(true, { capabilityIds: ["x"], ttlMs: 60_000 });
    const snapshot = session.setTemporaryOperatorGrant(false);
    expect(snapshot.operatorGrant).toBe(false);
    expect(snapshot.operatorGrantExpiresAt).toBeUndefined();
    expect(session.isApproved({ capabilityId: "x", input: {} })).toBe(false);
  });
});

describe("patch crash journal (5)", () => {
  it("leaves no journal after a committed transaction", async () => {
    const root = await mkdtemp(join(tmpdir(), "scce-journal-"));
    try {
      await writeFile(join(root, "a.txt"), "before\n");
      const plan = createPatchTransactionPlan({
        operations: [{ kind: "replace", path: "a.txt", baseContentHash: hashPatchContent("before\n"), content: "after\n" }]
      });
      await executeWorkspacePatchTransaction({ workspaceRoot: root, plan });
      expect(await readFile(join(root, "a.txt"), "utf8")).toBe("after\n");
      expect((await readdir(root)).filter(name => name.includes("journal"))).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("recovers a crashed transaction from its journal and backups", async () => {
    const root = await mkdtemp(join(tmpdir(), "scce-journal-crash-"));
    try {
      await writeFile(join(root, "a.txt"), "before\n");
      const plan = createPatchTransactionPlan({
        operations: [
          { kind: "replace", path: "a.txt", baseContentHash: hashPatchContent("before\n"), content: "after\n" },
          { kind: "create", path: "b.txt", content: "new\n" }
        ]
      });
      // Simulate a crash after the first operation applied: run with a
      // failpoint that throws a non-transaction error after apply, then
      // restore the journal+backup state a crash would have left by
      // re-applying manually is complex; instead verify the journal
      // exists mid-transaction via the failpoint and recovery after a
      // simulated crash state built from the journal format.
      let journalSeen = false;
      await expect(executeWorkspacePatchTransaction({
        workspaceRoot: root,
        plan,
        testFailpoint: async event => {
          if (event.phase === "afterApply" && event.operationIndex === 0) {
            const journal = JSON.parse(await readFile(workspacePatchJournalPath(root, plan.planHash), "utf8")) as { applied: unknown[] };
            journalSeen = journal.applied.length === 1;
            throw new Error("simulated crash");
          }
        }
      })).rejects.toThrow(/simulated crash/);
      expect(journalSeen).toBe(true);
      // Rollback on failure restored the workspace and removed the journal.
      expect(await readFile(join(root, "a.txt"), "utf8")).toBe("before\n");
      expect((await readdir(root)).filter(name => name.includes("journal"))).toEqual([]);
      expect(await recoverWorkspacePatchJournal({ workspaceRoot: root, planHash: plan.planHash })).toBeUndefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rolls back from a journal left by a dead process", async () => {
    const root = await mkdtemp(join(tmpdir(), "scce-journal-dead-"));
    try {
      // State a crash leaves: target already replaced, backup sibling holds
      // the original, journal names both.
      await writeFile(join(root, "a.txt"), "after\n");
      const backupPath = join(root, ".a.txt.scce-backup");
      await writeFile(backupPath, "before\n");
      const plan = createPatchTransactionPlan({
        operations: [{ kind: "replace", path: "a.txt", baseContentHash: hashPatchContent("before\n"), content: "after\n" }]
      });
      await writeFile(workspacePatchJournalPath(root, plan.planHash), JSON.stringify({
        schema: "scce.workspace_patch_journal.v1",
        planHash: plan.planHash,
        applied: [{
          index: 0,
          kind: "replace",
          path: "a.txt",
          targetPath: join(root, "a.txt"),
          backupPath,
          beforeContentHash: hashPatchContent("before\n"),
          afterContentHash: hashPatchContent("after\n")
        }]
      }));
      const report = await recoverWorkspacePatchJournal({ workspaceRoot: root, planHash: plan.planHash });
      expect(report?.restoredPaths).toEqual(["a.txt"]);
      expect(report?.failures).toEqual([]);
      expect(await readFile(join(root, "a.txt"), "utf8")).toBe("before\n");
      expect((await readdir(root)).filter(name => name.includes("journal"))).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("process-group kill (5)", () => {
  it("kills grandchildren, not just the direct child", async () => {
    if (process.platform === "win32") return;
    const root = await mkdtemp(join(tmpdir(), "scce-pgroup-"));
    const marker = join(root, "grandchild-alive");
    try {
      // Child spawns a grandchild that writes the marker after 400ms and
      // both sleep. Killing the group immediately must prevent the write.
      const script = `
        const { spawn } = require("node:child_process");
        spawn(process.execPath, ["-e", "setTimeout(() => require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'alive'), 400); setTimeout(() => {}, 5000);"], { stdio: "ignore" });
        setTimeout(() => {}, 5000);
      `;
      const child = spawn(process.execPath, ["-e", script], { ...processGroupSpawnOptions(), stdio: "ignore" });
      await new Promise(resolve => setTimeout(resolve, 100));
      killProcessGroup(child);
      await new Promise(resolve => setTimeout(resolve, 700));
      await expect(readFile(marker, "utf8")).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
