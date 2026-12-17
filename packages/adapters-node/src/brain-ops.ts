// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Brain operations (items 27/28/30): doctor, backup, restore, verify, and
 * A->B portability, over pg_dump/pg_restore/psql.
 *
 * A brain is one PostgreSQL schema. Backup is a custom-format dump of that
 * schema plus a manifest (sha256, schema version, source identity) written
 * beside it; restore refuses a manifest whose schema version is newer than
 * this build supports, refuses to overwrite a non-empty target schema
 * without an explicit replace flag, and never puts the password in argv
 * (PGPASSWORD via environment) or in any report.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { statfsSync } from "node:fs";
import path from "node:path";
import { availableMemoryBytes, machineHeapMb, MIB } from "./memory-admission.js";
import { assertSchemaMigrationAllowed, schemaCompatVerdict, SUPPORTED_SCHEMA_VERSION } from "./schema-compat.js";

export const BRAIN_BACKUP_MANIFEST_SCHEMA = "scce.brain_backup_manifest.v1" as const;

export interface BrainOpsTarget {
  /** postgresql:// URL; password is used only via PGPASSWORD, never reported. */
  databaseUrl: string;
  schema: string;
}

export interface BrainBackupManifest {
  schema: typeof BRAIN_BACKUP_MANIFEST_SCHEMA;
  createdAt: string;
  source: { database: string; schema: string; host: string };
  schemaVersion: number;
  supportedSchemaVersion: number;
  dumpFile: string;
  dumpBytes: number;
  dumpSha256: string;
  tool: string;
}

export interface CommandResult { code: number; stdout: string; stderr: string }
export type CommandRunner = (command: string, args: readonly string[], env: Record<string, string>) => Promise<CommandResult>;

export const defaultCommandRunner: CommandRunner = (command, args, env) => new Promise((resolve, reject) => {
  const child = spawn(command, [...args], { env: { ...process.env, ...env }, windowsHide: true });
  const out: Buffer[] = [], err: Buffer[] = [];
  child.stdout.on("data", chunk => out.push(Buffer.from(chunk)));
  child.stderr.on("data", chunk => err.push(Buffer.from(chunk)));
  child.once("error", reject);
  child.once("close", code => resolve({
    code: code ?? 1,
    stdout: Buffer.concat(out).toString("utf8"),
    stderr: Buffer.concat(err).toString("utf8")
  }));
});

function parseTarget(target: BrainOpsTarget): { url: URL; database: string; env: Record<string, string> } {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(target.schema)) throw new Error(`unsafe schema identifier: ${target.schema}`);
  const url = new URL(target.databaseUrl);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("brain ops requires a postgresql:// database URL");
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!database) throw new Error("brain ops database URL has no database name");
  const env: Record<string, string> = {
    PGHOST: url.hostname || "localhost",
    PGPORT: url.port || "5432",
    PGDATABASE: database,
    ...(url.username ? { PGUSER: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { PGPASSWORD: decodeURIComponent(url.password) } : {})
  };
  return { url, database, env };
}

async function psqlScalar(runner: CommandRunner, target: BrainOpsTarget, sql: string): Promise<string> {
  const { env } = parseTarget(target);
  const result = await runner("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-At", "-c", sql], env);
  if (result.code !== 0) throw new Error(`psql failed (${result.code}): ${result.stderr.trim().slice(0, 400)}`);
  return result.stdout.trim();
}

export async function readBrainSchemaVersion(runner: CommandRunner, target: BrainOpsTarget): Promise<number | undefined> {
  const raw = await psqlScalar(runner, target,
    `SELECT COALESCE((SELECT value_json->>'version' FROM "${target.schema}".storage_meta WHERE key='schema_version'), '')`);
  if (!raw) return undefined;
  const version = Number(raw);
  return Number.isSafeInteger(version) ? version : undefined;
}

export async function brainTableCounts(runner: CommandRunner, target: BrainOpsTarget): Promise<Record<string, number>> {
  const raw = await psqlScalar(runner, target,
    `SELECT COALESCE(json_object_agg(relname, n_live_tup), '{}'::json) FROM pg_stat_user_tables WHERE schemaname='${target.schema}'`);
  const parsed = JSON.parse(raw || "{}") as Record<string, unknown>;
  return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, Number(value) || 0]));
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

export async function backupBrain(input: {
  target: BrainOpsTarget; outputPath: string; runner?: CommandRunner; now?: () => Date;
}): Promise<BrainBackupManifest> {
  const runner = input.runner ?? defaultCommandRunner;
  const { url, database, env } = parseTarget(input.target);
  const schemaVersion = await readBrainSchemaVersion(runner, input.target);
  if (schemaVersion === undefined) throw new Error(`no schema_version in ${input.target.schema}.storage_meta; not a migrated SCCE brain`);
  assertSchemaMigrationAllowed(schemaVersion);
  const outputPath = path.resolve(input.outputPath);
  const existing = await stat(outputPath).catch(() => undefined);
  if (existing) throw new Error(`backup output already exists, refusing to overwrite: ${outputPath}`);
  const dump = await runner("pg_dump", ["-Fc", "-n", input.target.schema, "-f", outputPath], env);
  if (dump.code !== 0) throw new Error(`pg_dump failed (${dump.code}): ${dump.stderr.trim().slice(0, 400)}`);
  const info = await stat(outputPath);
  const manifest: BrainBackupManifest = {
    schema: BRAIN_BACKUP_MANIFEST_SCHEMA,
    createdAt: (input.now ?? (() => new Date()))().toISOString(),
    source: { database, schema: input.target.schema, host: url.hostname },
    schemaVersion,
    supportedSchemaVersion: SUPPORTED_SCHEMA_VERSION,
    dumpFile: path.basename(outputPath),
    dumpBytes: info.size,
    dumpSha256: await sha256File(outputPath),
    tool: "pg_dump -Fc"
  };
  await writeFile(`${outputPath}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
  return manifest;
}

export async function verifyBrainBackup(input: {
  dumpPath: string; runner?: CommandRunner;
}): Promise<{ manifest: BrainBackupManifest; archiveEntries: number }> {
  const runner = input.runner ?? defaultCommandRunner;
  const dumpPath = path.resolve(input.dumpPath);
  const manifest = JSON.parse(await readFile(`${dumpPath}.manifest.json`, "utf8")) as BrainBackupManifest;
  if (manifest?.schema !== BRAIN_BACKUP_MANIFEST_SCHEMA) throw new Error("backup manifest schema is not scce.brain_backup_manifest.v1");
  // A backup from newer code must not be restored by older code (item 29).
  assertSchemaMigrationAllowed(manifest.schemaVersion);
  const info = await stat(dumpPath);
  if (info.size !== manifest.dumpBytes) throw new Error(`backup size differs from manifest: ${info.size} != ${manifest.dumpBytes}`);
  const digest = await sha256File(dumpPath);
  if (digest !== manifest.dumpSha256) throw new Error("backup sha256 differs from manifest; dump is corrupt or replaced");
  const list = await runner("pg_restore", ["--list", dumpPath], {});
  if (list.code !== 0) throw new Error(`pg_restore --list failed (${list.code}): ${list.stderr.trim().slice(0, 400)}`);
  const archiveEntries = list.stdout.split("\n").filter(line => line && !line.startsWith(";")).length;
  if (!archiveEntries) throw new Error("backup archive contains no entries");
  return { manifest, archiveEntries };
}

export async function restoreBrain(input: {
  dumpPath: string; target: BrainOpsTarget; confirmDatabase: string;
  replaceSchema?: boolean; runner?: CommandRunner;
}): Promise<{ manifest: BrainBackupManifest; restoredSchemaVersion: number | undefined }> {
  const runner = input.runner ?? defaultCommandRunner;
  const { database, env } = parseTarget(input.target);
  if (input.confirmDatabase !== database) {
    throw new Error(`restore requires --confirm-database ${database} to match the target database`);
  }
  const { manifest } = await verifyBrainBackup({ dumpPath: input.dumpPath, runner });
  if (manifest.source.schema !== input.target.schema) {
    throw new Error(`backup holds schema ${manifest.source.schema}, target schema is ${input.target.schema}; `
      + "restore into the same schema name (rename afterwards in Postgres if needed)");
  }
  const existingTables = Number(await psqlScalar(runner, input.target,
    `SELECT count(*) FROM information_schema.tables WHERE table_schema='${input.target.schema}'`)) || 0;
  if (existingTables > 0 && !input.replaceSchema) {
    throw new Error(`target schema ${input.target.schema} already has ${existingTables} table(s); `
      + "pass --replace-schema to drop it first, or restore into a fresh database");
  }
  if (existingTables > 0 && input.replaceSchema) {
    await psqlScalar(runner, input.target, `DROP SCHEMA "${input.target.schema}" CASCADE`);
  }
  const restore = await runner("pg_restore",
    ["--exit-on-error", "--no-owner", "--no-acl", "-n", input.target.schema, "-d", database, path.resolve(input.dumpPath)], env);
  if (restore.code !== 0) throw new Error(`pg_restore failed (${restore.code}): ${restore.stderr.trim().slice(0, 400)}`);
  const restoredSchemaVersion = await readBrainSchemaVersion(runner, input.target);
  if (restoredSchemaVersion !== manifest.schemaVersion) {
    throw new Error(`restored schema version ${restoredSchemaVersion} differs from backup manifest ${manifest.schemaVersion}`);
  }
  return { manifest, restoredSchemaVersion };
}

/** A->B portability: backup A, restore into B, compare schema version and table population shape. */
export async function portabilityTest(input: {
  from: BrainOpsTarget; to: BrainOpsTarget; workDir: string; replaceSchema?: boolean; runner?: CommandRunner;
}): Promise<{
  schema: "scce.brain_portability.v1"; ok: boolean;
  manifest: BrainBackupManifest;
  sourceTables: string[]; targetTables: string[]; missingTables: string[];
}> {
  const runner = input.runner ?? defaultCommandRunner;
  const dumpPath = path.join(path.resolve(input.workDir), `portability-${Date.now()}.dump`);
  const manifest = await backupBrain({ target: input.from, outputPath: dumpPath, runner });
  const sourceCounts = await brainTableCounts(runner, input.from);
  const { database } = parseTarget(input.to);
  await restoreBrain({ dumpPath, target: input.to, confirmDatabase: database, replaceSchema: input.replaceSchema, runner });
  const targetCounts = await brainTableCounts(runner, input.to);
  const sourceTables = Object.keys(sourceCounts).sort();
  const targetTables = Object.keys(targetCounts).sort();
  const missingTables = sourceTables.filter(table => !targetTables.includes(table));
  return {
    schema: "scce.brain_portability.v1",
    ok: missingTables.length === 0,
    manifest, sourceTables, targetTables, missingTables
  };
}

export interface DoctorCheck { id: string; status: "ok" | "warn" | "fail"; detail: string }

/**
 * scce doctor (item 30): read-only environment + brain checks with the
 * exact remediation in each failing line. Never migrates, never writes.
 */
export async function doctorBrain(input: {
  target?: BrainOpsTarget; configPath?: string; runner?: CommandRunner;
  availableBytes?: number; totalBytes?: number; diskPath?: string;
} = {}): Promise<{ schema: "scce.doctor.v1"; ok: boolean; checks: DoctorCheck[] }> {
  const runner = input.runner ?? defaultCommandRunner;
  const checks: DoctorCheck[] = [];
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  checks.push(nodeMajor >= 24 && nodeMajor < 25
    ? { id: "node", status: "ok", detail: `node ${process.versions.node}` }
    : { id: "node", status: "fail", detail: `node ${process.versions.node}; SCCE requires >=24.18 <25` });
  const available = input.availableBytes ?? availableMemoryBytes();
  const buildHeapMb = machineHeapMb({ totalBytes: input.totalBytes, role: "build" });
  const serveHeapMb = machineHeapMb({ totalBytes: input.totalBytes, role: "serve" });
  checks.push({
    id: "memory", status: available >= 1024 * MIB ? "ok" : "warn",
    detail: `MemAvailable ${(available / MIB).toFixed(0)}MiB; machine-sized heap: build --max-old-space-size=${buildHeapMb}, serve ${serveHeapMb} (not a hardcoded 7168)`
  });
  try {
    const disk = statfsSync(input.diskPath ?? process.cwd());
    const freeBytes = Number(disk.bavail) * Number(disk.bsize);
    checks.push({
      id: "disk", status: freeBytes >= 10 * 1024 * MIB ? "ok" : "warn",
      detail: `${(freeBytes / (1024 * MIB)).toFixed(1)}GiB free on ${input.diskPath ?? process.cwd()}`
    });
  } catch (error) {
    checks.push({ id: "disk", status: "warn", detail: `disk free space unreadable: ${error instanceof Error ? error.message : String(error)}` });
  }
  // Wikipedia block decoding shells out to python; on POSIX the binary is
  // python3 and a config pinning "python" fails ingestion with ENOENT.
  {
    const candidates = process.platform === "win32" ? ["python", "python3"] : ["python3", "python"];
    let found: string | undefined;
    for (const candidate of candidates) {
      try {
        const result = await runner(candidate, ["--version"], {});
        if (result.code === 0) { found = `${candidate} (${result.stdout.trim() || result.stderr.trim()})`; break; }
      } catch { /* try next */ }
    }
    checks.push(found
      ? { id: "tool:python", status: "ok", detail: `${found}; set corpora.wikipedia.python to this binary` }
      : { id: "tool:python", status: "fail", detail: "no python/python3 on PATH; Wikipedia bzip2 block decoding requires it" });
  }
  for (const tool of ["psql", "pg_dump", "pg_restore"]) {
    try {
      const result = await runner(tool, ["--version"], {});
      checks.push(result.code === 0
        ? { id: `tool:${tool}`, status: "ok", detail: result.stdout.trim().split("\n")[0] ?? tool }
        : { id: `tool:${tool}`, status: "fail", detail: `${tool} exited ${result.code}; install PostgreSQL client tools` });
    } catch {
      checks.push({ id: `tool:${tool}`, status: "fail", detail: `${tool} not found on PATH; install PostgreSQL client tools for backup/restore/doctor DB checks` });
    }
  }
  if (input.target) {
    try {
      const version = await readBrainSchemaVersion(runner, input.target);
      const verdict = schemaCompatVerdict(version);
      checks.push(verdict.status === "current"
        ? { id: "schema", status: "ok", detail: `brain schema ${input.target.schema} version ${version} (supported ${SUPPORTED_SCHEMA_VERSION})` }
        : verdict.status === "upgrade"
          ? { id: "schema", status: "warn", detail: `brain schema version ${version} < supported ${SUPPORTED_SCHEMA_VERSION}; run scce db migrate` }
          : { id: "schema", status: "fail", detail: `brain schema verdict ${verdict.status} (stored ${String(version)}, supported ${SUPPORTED_SCHEMA_VERSION})` });
      const counts = await brainTableCounts(runner, input.target);
      const tables = Object.keys(counts).length;
      checks.push({
        id: "brain", status: tables > 0 ? "ok" : "warn",
        detail: tables > 0 ? `${tables} tables in schema ${input.target.schema}` : `schema ${input.target.schema} has no tables; run scce db migrate`
      });
    } catch (error) {
      checks.push({
        id: "database", status: "fail",
        detail: `cannot reach brain database/schema ${input.target.schema}: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`
      });
    }
  } else {
    checks.push({ id: "database", status: "warn", detail: "no --config supplied; database checks skipped" });
  }
  return { schema: "scce.doctor.v1", ok: checks.every(check => check.status !== "fail"), checks };
}
