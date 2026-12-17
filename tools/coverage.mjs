#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Coverage measurement (measure only; no thresholds are enforced and none
// should be invented before a baseline exists at a named revision).
//
//   node tools/coverage.mjs [pattern...]   coverage for matching test files
//   node tools/coverage.mjs --check        report whether the provider exists
//
// @vitest/coverage-v8 3.2.6 (matching vitest) is a root devDependency.
// This script still detects a missing provider (fresh clone before
// install) and says so instead of failing obscurely. Pattern-scoped
// baseline recorded 2026-12-17 (item 98): the two surface test files
// cover 66.44% of developer-surface.ts lines; the all-source total for
// that scoped run was 4.74% lines, which measures the scope, not the
// suite. No full-suite baseline exists yet; do not quote one.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const provider = path.join(ROOT, "node_modules/@vitest/coverage-v8");
const config = path.join(ROOT, "tools/vitest.coverage.config.mjs");

if (!existsSync(provider)) {
  process.stderr.write(
    "coverage provider @vitest/coverage-v8 is not installed; coverage is currently unmeasured.\n" +
    "Install dependencies first: pnpm install --frozen-lockfile\n" +
    "Config is ready at tools/vitest.coverage.config.mjs; no thresholds are set.\n"
  );
  process.exitCode = process.argv.includes("--check") ? 0 : 1;
} else if (process.argv.includes("--check")) {
  process.stdout.write("coverage provider present; run: node tools/coverage.mjs [pattern...]\n");
} else {
  const vitest = path.join(ROOT, "node_modules/vitest/vitest.mjs");
  const args = [vitest, "run", "--config", config, "--coverage", ...process.argv.slice(2)];
  const result = spawnSync(process.execPath, args, { stdio: "inherit", cwd: ROOT });
  process.exitCode = result.status ?? 1;
}
