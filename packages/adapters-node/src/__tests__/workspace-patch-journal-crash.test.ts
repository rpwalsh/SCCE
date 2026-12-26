// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Crash recovery for the workspace patch journal: a child process runs a
// real transaction against the built dist and is KILLED (process.exit at
// the afterMutation failpoint -- after the mutation, before the journal
// update, no catch, no rollback). The parent then verifies the journal
// survived intact with the operation recorded as pending intent, and
// that recoverWorkspacePatchJournal restores the workspace byte-for-byte.
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createPatchTransactionPlan, hashPatchContent } from "@scce/kernel";
import { recoverWorkspacePatchJournal, workspacePatchJournalPath, type WorkspacePatchJournal } from "../workspace-patch-transaction.js";

const here = dirname(fileURLToPath(import.meta.url));
const distTransaction = join(here, "..", "..", "dist", "workspace-patch-transaction.js");
const kernelDist = join(here, "..", "..", "..", "kernel", "dist", "index.js");

function crashChildScript(): string {
  return `
import { createPatchTransactionPlan, hashPatchContent } from ${JSON.stringify(kernelDist)};
import { executeWorkspacePatchTransaction } from ${JSON.stringify(distTransaction)};
const root = process.env.CRASH_WS;
const plan = createPatchTransactionPlan({ operations: [
  { kind: "replace", path: "a.ts", baseContentHash: hashPatchContent("a0\\n"), content: "a1\\n" },
  { kind: "replace", path: "b.ts", baseContentHash: hashPatchContent("b0\\n"), content: "b1\\n" },
  { kind: "create", path: "c.ts", content: "c1\\n" }
]});
await executeWorkspacePatchTransaction({ workspaceRoot: root, plan, testFailpoint(event) {
  if (event.phase === "afterMutation" && event.operationIndex === 1) process.exit(137);
} });
console.log("NO-CRASH");
`;
}

describe("workspace patch journal crash recovery", () => {
  it("a kill between mutation and journal update is recovered from the pending intent", async () => {
    const root = await mkdtemp(join(tmpdir(), "scce-patch-crash-"));
    await writeFile(join(root, "a.ts"), "a0\n", "utf8");
    await writeFile(join(root, "b.ts"), "b0\n", "utf8");
    const plan = createPatchTransactionPlan({ operations: [
      { kind: "replace", path: "a.ts", baseContentHash: hashPatchContent("a0\n"), content: "a1\n" },
      { kind: "replace", path: "b.ts", baseContentHash: hashPatchContent("b0\n"), content: "b1\n" },
      { kind: "create", path: "c.ts", content: "c1\n" }
    ]});
    const scriptPath = join(root, "crash-child.mjs");
    await writeFile(scriptPath, crashChildScript(), "utf8");

    const child = spawnSync(process.execPath, [scriptPath], {
      env: { ...process.env, CRASH_WS: root }, encoding: "utf8", timeout: 120_000
    });
    expect(child.status).toBe(137);
    expect(child.stdout).not.toContain("NO-CRASH");

    // Crashed state: op 0 applied, op 1 MUTATED but not journaled as applied.
    expect(await readFile(join(root, "a.ts"), "utf8")).toBe("a1\n");
    expect(await readFile(join(root, "b.ts"), "utf8")).toBe("b1\n");

    // The journal survived whole (atomic writes) and names op 1 as pending.
    const journalPath = workspacePatchJournalPath(root, plan.planHash);
    const journal = JSON.parse(await readFile(journalPath, "utf8")) as WorkspacePatchJournal;
    expect(journal.schema).toBe("scce.workspace_patch_journal.v1");
    expect(journal.applied.map(row => row.path)).toEqual(["a.ts"]);
    expect(journal.pending?.path).toBe("b.ts");
    expect(journal.pending?.backupPath).toContain(".scce-");

    // Recovery restores the workspace byte-for-byte and removes the journal.
    const report = await recoverWorkspacePatchJournal({ workspaceRoot: root, planHash: plan.planHash });
    expect(report?.failures).toEqual([]);
    expect(report?.restoredPaths).toEqual(expect.arrayContaining(["a.ts", "b.ts"]));
    expect(await readFile(join(root, "a.ts"), "utf8")).toBe("a0\n");
    expect(await readFile(join(root, "b.ts"), "utf8")).toBe("b0\n");
    await expect(readFile(join(root, "c.ts"), "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    await expect(readFile(journalPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    const leftovers = (await readdir(root)).filter(name => name.includes(".scce-") && name !== "crash-child.mjs");
    expect(leftovers).toEqual([]);
  }, 180_000);

  it("recovery is a no-op when no journal exists", async () => {
    const root = await mkdtemp(join(tmpdir(), "scce-patch-crash-"));
    const plan = createPatchTransactionPlan({ operations: [{ kind: "create", path: "x.ts", content: "x\n" }] });
    await expect(recoverWorkspacePatchJournal({ workspaceRoot: root, planHash: plan.planHash })).resolves.toBeUndefined();
  });
});
