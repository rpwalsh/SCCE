// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  backupBrain, doctorBrain, portabilityTest, restoreBrain, verifyBrainBackup,
  type BrainOpsTarget, type CommandRunner
} from "../brain-ops.js";

/** Fake pg tooling: records argv/env, simulates dump/restore/schema-version. */
function fakeRunner(state: { schemaVersion: number; tables: number }) {
  const calls: Array<{ command: string; args: readonly string[]; env: Record<string, string> }> = [];
  const runner: CommandRunner = async (command, args, env) => {
    calls.push({ command, args, env });
    if (command === "psql") {
      const sql = args[args.length - 1] ?? "";
      if (sql.includes("schema_version")) return { code: 0, stdout: `${state.schemaVersion}\n`, stderr: "" };
      if (sql.includes("information_schema.tables")) return { code: 0, stdout: `${state.tables}\n`, stderr: "" };
      if (sql.includes("pg_stat_user_tables")) {
        return { code: 0, stdout: JSON.stringify({ sources: 3, language_patterns: 10 }), stderr: "" };
      }
      return { code: 0, stdout: "", stderr: "" };
    }
    if (command === "pg_dump") {
      const out = args[args.indexOf("-f") + 1]!;
      await writeFile(out, "fake-dump-bytes");
      return { code: 0, stdout: "", stderr: "" };
    }
    if (command === "pg_restore" && args.includes("--list")) {
      return { code: 0, stdout: "; header\n123; TABLE public sources\n", stderr: "" };
    }
    if (command.endsWith("--version")) return { code: 0, stdout: `${command} (PostgreSQL) 16.4\n`, stderr: "" };
    return { code: 0, stdout: "", stderr: "" };
  };
  return { runner, calls };
}

const target: BrainOpsTarget = {
  databaseUrl: "postgresql://scce:secretpw@127.0.0.1:5433/brain_a",
  schema: "scce_runtime"
};

describe("brain backup / verify / restore", () => {
  it("backs up with manifest, verifies hash, restores with confirmation; password never in argv", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "scce-brain-ops-"));
    const dumpPath = path.join(dir, "brain.dump");
    const { runner, calls } = fakeRunner({ schemaVersion: 42, tables: 0 });
    const manifest = await backupBrain({ target, outputPath: dumpPath, runner });
    expect(manifest.schemaVersion).toBe(42);
    expect(manifest.dumpSha256).toMatch(/^[a-f0-9]{64}$/u);
    expect(JSON.stringify(manifest)).not.toContain("secretpw");
    const verified = await verifyBrainBackup({ dumpPath, runner });
    expect(verified.archiveEntries).toBeGreaterThan(0);
    await expect(restoreBrain({ dumpPath, target, confirmDatabase: "wrong_db", runner }))
      .rejects.toThrow(/--confirm-database brain_a/u);
    const restored = await restoreBrain({ dumpPath, target, confirmDatabase: "brain_a", runner });
    expect(restored.restoredSchemaVersion).toBe(42);
    for (const call of calls) expect(call.args.join(" ")).not.toContain("secretpw");
    expect(calls.some(call => call.env.PGPASSWORD === "secretpw")).toBe(true);
  });

  it("refuses overwrite, non-empty target without replace, and newer-schema backups", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "scce-brain-ops-"));
    const dumpPath = path.join(dir, "brain.dump");
    const fresh = fakeRunner({ schemaVersion: 42, tables: 0 });
    await backupBrain({ target, outputPath: dumpPath, runner: fresh.runner });
    await expect(backupBrain({ target, outputPath: dumpPath, runner: fresh.runner }))
      .rejects.toThrow(/refusing to overwrite/u);
    const occupied = fakeRunner({ schemaVersion: 42, tables: 12 });
    await expect(restoreBrain({ dumpPath, target, confirmDatabase: "brain_a", runner: occupied.runner }))
      .rejects.toThrow(/--replace-schema/u);
    const newer = fakeRunner({ schemaVersion: 99, tables: 0 });
    await expect(backupBrain({ target, outputPath: path.join(dir, "newer.dump"), runner: newer.runner }))
      .rejects.toThrow(/schema downgrade refused/u);
  });

  it("A->B portability compares table shape", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "scce-brain-ops-"));
    const { runner } = fakeRunner({ schemaVersion: 42, tables: 0 });
    const result = await portabilityTest({
      from: target,
      to: { databaseUrl: "postgresql://scce:secretpw@127.0.0.1:5433/brain_b", schema: "scce_runtime" },
      workDir: dir, runner
    });
    expect(result.ok).toBe(true);
    expect(result.missingTables).toEqual([]);
    expect(result.sourceTables).toContain("language_patterns");
  });
});

describe("doctor", () => {
  it("reports machine-sized heap and schema verdict without writing", async () => {
    const { runner } = fakeRunner({ schemaVersion: 42, tables: 5 });
    const report = await doctorBrain({
      target, runner, availableBytes: 3 * 1024 * 1024 * 1024, totalBytes: 8 * 1024 ** 3
    });
    expect(report.ok).toBe(true);
    const memory = report.checks.find(check => check.id === "memory")!;
    expect(memory.detail).toContain("--max-old-space-size=3072");
    expect(report.checks.find(check => check.id === "schema")!.status).toBe("ok");
    expect(JSON.stringify(report)).not.toContain("secretpw");
  });

  it("fails clearly when the database is unreachable", async () => {
    const runner: CommandRunner = async (_command, args) => args.includes("--version")
      ? { code: 0, stdout: "psql (PostgreSQL) 16.4\n", stderr: "" }
      : { code: 2, stdout: "", stderr: "connection refused" };
    const report = await doctorBrain({ target, runner });
    expect(report.ok).toBe(false);
    expect(report.checks.some(check => check.id === "database" && check.status === "fail")).toBe(true);
  });
});
