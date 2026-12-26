// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Release-artifact Docker contract (PR #6 Codex P1, tools/package-release.mjs):
// the artifact's INSTALL.md tells users to run `docker compose up --build`,
// so every build target named in the shipped compose.yaml must exist as a
// stage in the shipped Dockerfile, and that Dockerfile must never invoke the
// TypeScript build (the artifact ships prebuilt dist only, no sources).
//
// Run: pnpm build && node --test tools/package-release.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version ?? "0.0.0";
const outDir = join(root, "artifacts", `scce-${version}`);

test("shipped compose build targets all exist in the shipped Dockerfile", () => {
  execFileSync(process.execPath, [join(root, "tools/package-release.mjs")], { cwd: root, stdio: "pipe" });
  const dockerfile = readFileSync(join(outDir, "Dockerfile"), "utf8");
  const compose = readFileSync(join(outDir, "compose.yaml"), "utf8");

  const stages = new Set([...dockerfile.matchAll(/^FROM\s+\S+(?:\s+AS\s+(\S+))?/gimu)].map(m => m[1]).filter(Boolean));
  const targets = [...compose.matchAll(/build:\s*\{[^}]*target:\s*([A-Za-z0-9_-]+)/gu)].map(m => m[1]);
  assert.ok(targets.length > 0, "shipped compose names no build targets");
  for (const target of targets) {
    assert.ok(stages.has(target), `compose target "${target}" has no stage in the shipped Dockerfile (stages: ${[...stages].join(", ")})`);
  }
  assert.ok(!compose.includes("target: evaluation"), "evaluation service must not ship: its stage and kit are not in the prebuilt artifact");
  assert.ok(!/\b(?:pnpm|npm|yarn)\s+(?:run\s+)?build\b/u.test(dockerfile), "shipped Dockerfile must not run a build");
  assert.ok(!/\btsc\b/u.test(dockerfile), "shipped Dockerfile must not invoke tsc");
  assert.ok(existsSync(join(outDir, "INSTALL.md")), "INSTALL.md missing from artifact");
});
