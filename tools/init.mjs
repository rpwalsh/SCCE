#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * One-command init (item 77): `node tools/init.mjs`
 *
 * Idempotent. Creates only local scaffolding -- Docker secret files, data
 * directories -- and reports what is missing. It never ingests, trains,
 * downloads, or overwrites an existing secret or config.
 *
 *   node tools/init.mjs              create what's missing, print next steps
 *   node tools/init.mjs --check      report only, create nothing (exit 1 if incomplete)
 *   node tools/init.mjs --print-token  also print the API token (for local dev shells)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const printToken = process.argv.includes("--print-token");
const actions = [];
const missing = [];

function ensureDir(relative) {
  const target = path.join(root, relative);
  if (existsSync(target)) return;
  if (checkOnly) { missing.push(relative); return; }
  mkdirSync(target, { recursive: true });
  actions.push(`created ${relative}/`);
}

function ensureSecret(relative, bytes = 32) {
  const target = path.join(root, relative);
  if (existsSync(target) && readFileSync(target, "utf8").trim()) return readFileSync(target, "utf8").trim();
  if (checkOnly) { missing.push(relative); return undefined; }
  mkdirSync(path.dirname(target), { recursive: true });
  const value = randomBytes(bytes).toString("hex");
  writeFileSync(target, `${value}\n`, { mode: 0o600 });
  try { chmodSync(target, 0o600); } catch { /* Windows */ }
  actions.push(`created ${relative} (random secret, mode 600)`);
  return value;
}

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor < 24) missing.push(`node >=24 (found ${process.versions.node})`);

ensureDir(".scce/docker");
ensureDir("data/corpora");
ensureDir("models");
ensureDir("artifacts");
const pgPassword = ensureSecret(".scce/docker/postgres-password");
const apiToken = ensureSecret(".scce/docker/api-token");

for (const required of ["scce.config.json", "deploy/scce.config.json", "compose.yaml", "Dockerfile"]) {
  if (!existsSync(path.join(root, required))) missing.push(required);
}

const report = {
  ok: missing.length === 0,
  mode: checkOnly ? "check" : "init",
  actions,
  missing,
  next: [
    "docker compose up --build        # postgres + server on http://127.0.0.1:3874 (workbench at /workbench/)",
    "node tools/docker-smoke.mjs --url http://127.0.0.1:3874",
    "Mutating API routes require the bearer token in .scce/docker/api-token;",
    "  export SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token)   # local dev only",
    "Sample brain (no training): node tools/seed-sample-brain.mjs"
  ],
  ...(printToken && apiToken ? { apiToken } : {}),
  ...(pgPassword ? {} : {})
};
console.log(JSON.stringify(report, null, 2));
if (missing.length) process.exitCode = 1;
