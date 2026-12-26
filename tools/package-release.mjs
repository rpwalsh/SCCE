#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Installable artifact path (item 85):
 *
 *   pnpm build && node tools/package-release.mjs           assemble + tarball + sha256
 *   node tools/package-release.mjs --verify                re-check manifest hashes
 *
 * Produces artifacts/scce-<version>/ (runnable tree: built packages, config
 * templates, Dockerfile/compose, CLI bin made executable) and
 * artifacts/scce-<version>.tar.gz with a .sha256 sidecar. It packages what
 * is already built; it does not build, ingest, or train.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = manifest.version ?? "0.0.0";
const outDir = path.join(root, "artifacts", `scce-${version}`);
const tarball = path.join(root, "artifacts", `scce-${version}.tar.gz`);

const PACKAGES = ["kernel", "adapters-node", "server", "cli", "workbench", "vscode"];
// The repo-root Dockerfile is the from-source developer image (its build stage
// runs `pnpm build` over sources the artifact does not ship). The artifact
// ships deploy/Dockerfile.runtime instead -- a prebuilt runtime image --
// written over the `Dockerfile` name compose.yaml expects.
const ROOT_FILES = ["package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml", "compose.yaml", "LICENSE", "NOTICE", "README.md", "QUICKSTART.md"];
const EXTRA = [
  // The lockfile pins xlsx from this local archive (file:vendor/xlsx-0.20.3.tgz);
  // without it `pnpm install --prod --frozen-lockfile` cannot run in the artifact.
  ["vendor", "vendor"],
  ["packages/server/schema.graphql", "packages/server/schema.graphql"],
  ["packages/server/operations.json", "packages/server/operations.json"],
  ["deploy/scce.config.json", "deploy/scce.config.json"],
  ["deploy/container-entrypoint.mjs", "deploy/container-entrypoint.mjs"],
  ["tools/init.mjs", "tools/init.mjs"],
  ["tools/docker-smoke.mjs", "tools/docker-smoke.mjs"],
  ["tools/seed-sample-brain.mjs", "tools/seed-sample-brain.mjs"],
  ["tools/sample-brain", "tools/sample-brain"]
];

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function walk(dir, prefix = "") {
  const entries = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const relative = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) entries.push(...walk(full, relative));
    else entries.push(relative);
  }
  return entries;
}

if (process.argv.includes("--verify")) {
  const manifestPath = path.join(outDir, "release-manifest.json");
  if (!existsSync(manifestPath)) {
    console.error(`missing ${manifestPath}; run: pnpm build && node tools/package-release.mjs`);
    process.exit(1);
  }
  const recorded = JSON.parse(readFileSync(manifestPath, "utf8"));
  const mismatches = [];
  for (const [relative, digest] of Object.entries(recorded.files)) {
    const file = path.join(outDir, relative);
    if (!existsSync(file) || sha256(file) !== digest) mismatches.push(relative);
  }
  const tarballOk = existsSync(tarball)
    && existsSync(`${tarball}.sha256`)
    && readFileSync(`${tarball}.sha256`, "utf8").trim().split(/\s+/u)[0] === sha256(tarball);
  console.log(JSON.stringify({ ok: mismatches.length === 0 && tarballOk, version, files: Object.keys(recorded.files).length, mismatches, tarballOk }, null, 2));
  if (mismatches.length || !tarballOk) process.exitCode = 1;
  process.exit();
}

const missingBuilds = PACKAGES.filter(name => !existsSync(path.join(root, "packages", name, "dist")));
if (missingBuilds.length) {
  console.error(`missing dist for: ${missingBuilds.join(", ")} -- run pnpm build first (this script never builds).`);
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
for (const file of ROOT_FILES) {
  if (existsSync(path.join(root, file))) cpSync(path.join(root, file), path.join(outDir, file));
}
cpSync(path.join(root, "deploy", "Dockerfile.runtime"), path.join(outDir, "Dockerfile"));
for (const name of PACKAGES) {
  mkdirSync(path.join(outDir, "packages", name), { recursive: true });
  cpSync(path.join(root, "packages", name, "package.json"), path.join(outDir, "packages", name, "package.json"));
  cpSync(path.join(root, "packages", name, "dist"), path.join(outDir, "packages", name, "dist"), {
    recursive: true,
    filter: source => !source.includes(`${path.sep}__tests__${path.sep}`) && !source.endsWith(".tsbuildinfo")
  });
}
for (const [from, to] of EXTRA) {
  const source = path.join(root, from);
  if (!existsSync(source)) continue;
  mkdirSync(path.dirname(path.join(outDir, to)), { recursive: true });
  cpSync(source, path.join(outDir, to), { recursive: statSync(source).isDirectory() });
}
// The shipped compose file must only reference build targets that exist in
// the shipped runtime Dockerfile. The repo compose's `evaluation` service
// targets the from-source Dockerfile's `evaluation` stage (full build tree +
// sealed-eval kit), neither of which the prebuilt artifact contains, so that
// service -- and its dedicated volumes -- are removed from the artifact copy.
// The repo's own compose.yaml is left untouched.
const shippedComposePath = path.join(outDir, "compose.yaml");
if (existsSync(shippedComposePath)) {
  const compose = readFileSync(shippedComposePath, "utf8");
  const withoutEvaluation = compose
    .replace(/\n {2}evaluation:\n(?: {4,}.*\n| *\n)+?(?=secrets:)/u, "\n")
    .replace(/^ {2}evaluation-(?:workspace|scratch):\n/gmu, "");
  if (withoutEvaluation === compose || withoutEvaluation.includes("target: evaluation")) {
    console.error("package-release: failed to strip the evaluation service from the shipped compose.yaml");
    process.exit(1);
  }
  writeFileSync(shippedComposePath, withoutEvaluation);
}
try { chmodSync(path.join(outDir, "packages/cli/dist/index.js"), 0o755); } catch { /* Windows */ }
writeFileSync(path.join(outDir, "INSTALL.md"), [
  `# SCCE ${version} -- installable artifact (prebuilt)`,
  "",
  "This artifact ships compiled `dist` output only -- no TypeScript sources,",
  "and nothing in it runs a build. The shipped `Dockerfile` is a runtime",
  "image: it installs production dependencies from the included lockfile",
  "and runs the prebuilt server.",
  "",
  "Docker path:",
  "1. `node tools/init.mjs` -- create local secrets and data directories.",
  "2. `docker compose up --build` -- postgres + server (prebuilt runtime image); workbench at http://127.0.0.1:3874/workbench/",
  "3. `node tools/docker-smoke.mjs --url http://127.0.0.1:3874` -- verify the running stack.",
  "",
  "Without Docker (Node 24 + pnpm 10):",
  "1. `pnpm install --prod --frozen-lockfile` -- production dependencies from the included lockfile.",
  "2. Point the config at your Postgres (`SCCE_DATABASE_URL` or `database.url` in the config), then:",
  "   `node packages/server/dist/index.js --config deploy/scce.config.json`",
  "3. CLI: `node packages/cli/dist/index.js help` (or link the `scce` bin from packages/cli).",
  "",
  "Mutating API routes require a bearer <redacted> Under compose it comes from",
  "`.scce/docker/api-token` (created by tools/init.mjs); a standalone server",
  "generates one on first run at `~/.scce/scce.server-token` unless a token is",
  "configured or SCCE_TOKEN_FILE names another location.",
  ""
].join("\n"));

const files = {};
for (const relative of walk(outDir)) files[relative] = sha256(path.join(outDir, relative));
writeFileSync(path.join(outDir, "release-manifest.json"),
  `${JSON.stringify({ name: "scce", version, createdAt: new Date().toISOString(), files }, null, 2)}\n`);

const tar = spawnSync("tar", ["-czf", tarball, "-C", path.join(root, "artifacts"), `scce-${version}`], { encoding: "utf8" });
let tarballInfo = null;
if (tar.status === 0 && existsSync(tarball)) {
  const digest = sha256(tarball);
  writeFileSync(`${tarball}.sha256`, `${digest}  ${path.basename(tarball)}\n`);
  tarballInfo = { path: tarball, bytes: statSync(tarball).size, sha256: digest };
} else {
  console.error(`tar failed (${tar.stderr || tar.error?.message || "unknown"}); directory artifact is still usable.`);
}
console.log(JSON.stringify({
  ok: true, version, directory: outDir, files: Object.keys(files).length, tarball: tarballInfo,
  verify: "node tools/package-release.mjs --verify"
}, null, 2));
