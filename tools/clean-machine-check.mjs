#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Clean-machine reproduction check (docs/CLEAN_MACHINE.md).
// Default: read-only environment audit — Node range, pnpm, git, psql,
// and (only if SCCE_CLEAN_MACHINE_DATABASE_URL is set) pgvector/pg_trgm
// availability. It installs nothing, creates no database, and trains
// nothing. --build additionally runs `pnpm install --frozen-lockfile`
// and `pnpm build` in this checkout; run that only in a fresh clone.
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const notes = [];
const run = (command, args) => spawnSync(command, args, { encoding: "utf8", cwd: ROOT });

const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
const [major, minor] = process.versions.node.split(".").map(Number);
const nodeOk = major === 24 && minor >= 18;
notes.push(`node ${process.versions.node} (required ${pkg.engines.node}): ${nodeOk ? "ok" : "MISMATCH"}`);
if (!nodeOk) problems.push(`Node ${process.versions.node} is outside ${pkg.engines.node}; use .nvmrc (24.18.0) or another 24.x >= 24.18.0`);

const pnpm = run("pnpm", ["--version"]);
const pnpmVersion = pnpm.status === 0 ? pnpm.stdout.trim() : null;
notes.push(`pnpm ${pnpmVersion ?? "not found"} (packageManager ${pkg.packageManager})`);
if (!pnpmVersion) problems.push("pnpm not found; run `corepack enable` or install pnpm 10.28.2");
else if (`pnpm@${pnpmVersion}` !== pkg.packageManager) notes.push(`  note: pnpm differs from pinned ${pkg.packageManager}; record this in the run report`);

const git = run("git", ["rev-parse", "--short", "HEAD"]);
notes.push(`revision ${git.status === 0 ? git.stdout.trim() : "unknown (not a git checkout?)"}`);
const dirty = run("git", ["status", "--porcelain"]);
if (dirty.status === 0 && dirty.stdout.trim()) notes.push("  note: working tree is dirty; a clean-machine run should start from a clean clone");

const psql = run("psql", ["--version"]);
notes.push(`psql ${psql.status === 0 ? psql.stdout.trim() : "not found (needed to verify extensions; the Docker route in QUICKSTART.md avoids a host install)"}`);

const databaseUrl = process.env.SCCE_CLEAN_MACHINE_DATABASE_URL;
if (databaseUrl && psql.status === 0) {
  const query = run("psql", [databaseUrl, "-tAc",
    "SELECT name FROM pg_available_extensions WHERE name IN ('vector','pg_trgm') ORDER BY name;"]);
  const found = query.status === 0 ? query.stdout.trim().split("\n").filter(Boolean) : [];
  notes.push(`extensions available: ${found.join(", ") || "none reported"}`);
  for (const ext of ["vector", "pg_trgm"]) {
    if (!found.includes(ext)) problems.push(`extension ${ext} is not available on that server; see QUICKSTART.md per-OS steps`);
  }
} else {
  notes.push("extensions: not checked (set SCCE_CLEAN_MACHINE_DATABASE_URL to a maintenance-database URL to check pgvector/pg_trgm)");
}

if (process.argv.includes("--build")) {
  for (const args of [["install", "--frozen-lockfile"], ["build"]]) {
    notes.push(`running: pnpm ${args.join(" ")}`);
    const result = spawnSync("pnpm", args, { stdio: "inherit", cwd: ROOT });
    if (result.status !== 0) { problems.push(`pnpm ${args.join(" ")} failed`); break; }
  }
} else {
  notes.push("build: not run (pass --build in a fresh clone to run pnpm install --frozen-lockfile && pnpm build)");
}

for (const note of notes) process.stdout.write(`${note}\n`);
if (problems.length > 0) {
  for (const problem of problems) process.stderr.write(`problem: ${problem}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("clean-machine environment check passed (this is not a non-author reproduction; see docs/CLEAN_MACHINE.md)\n");
}
