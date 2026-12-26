#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Verifies the unit-suite shard/OOM configuration WITHOUT running the full
// suite: env parsing parity with tools/test-unit-sharded.mjs, the
// singleFork + heap ceiling in vitest.config.ts, and the resulting shard
// plan over the real test-file count.
//
// What this does not prove: that a full sharded run completes without OOM.
// The known risk (documented in test-unit-sharded.mjs) is a cluster of
// real-TypeScript-compiler test files stalling/OOMing one shard; more,
// smaller shards reduce co-location odds but the 20-shard full run has not
// been re-verified end to end. Only `pnpm test:unit` at a named revision,
// on a named machine, proves that. `--smoke <pattern>` runs one targeted
// file through the same runner as a cheap liveness check.
import { spawnSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Mirrors positiveInteger in tools/test-unit-sharded.mjs exactly; if that
// file's parsing changes, change this too (the check below greps for it).
function positiveInteger(name, fallback) {
  const value = process.env[name] ?? String(fallback);
  const number = Number(value);
  if (!/^[1-9][0-9]*$/u.test(value) || !Number.isSafeInteger(number)) throw new Error(`${name} must be a positive integer`);
  return number;
}

const problems = [];
const shardCount = positiveInteger("SCCE_TEST_SHARDS", 20);
const concurrency = Math.min(shardCount, positiveInteger("SCCE_TEST_CONCURRENCY", 1));
const heapMb = positiveInteger("SCCE_TEST_HEAP_MB", 7168);

const runner = await readFile(path.join(ROOT, "tools/test-unit-sharded.mjs"), "utf8");
for (const needle of ['positiveInteger("SCCE_TEST_SHARDS", 20)', 'positiveInteger("SCCE_TEST_CONCURRENCY", 1)', "--maxWorkers=1"]) {
  if (!runner.includes(needle)) problems.push(`tools/test-unit-sharded.mjs no longer contains ${needle}; update this verifier`);
}
const config = await readFile(path.join(ROOT, "vitest.config.ts"), "utf8");
if (!config.includes("singleFork: true")) problems.push("vitest.config.ts: singleFork is not true; parallel forks can each grow multi-GB heaps");
if (!config.includes("SCCE_TEST_HEAP_MB ?? 7168")) problems.push("vitest.config.ts: default test heap is not 7168 MiB; docs/CONTAINERS.md heap table is stale");
if (concurrency > 1) problems.push(`SCCE_TEST_CONCURRENCY=${concurrency}: concurrent shards multiply peak heap (${concurrency} x up to ${heapMb} MiB ceiling)`);

async function countTestFiles(dir) {
  let count = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && ["node_modules", "dist", "coverage"].includes(entry.name)) continue;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) count += await countTestFiles(absolute);
    else if (entry.name.endsWith(".test.ts")) count += 1;
  }
  return count;
}
const testFiles = await countTestFiles(path.join(ROOT, "packages"));
const perShard = Math.ceil(testFiles / shardCount);

process.stdout.write(
  `shard plan: ${testFiles} test files, ${shardCount} shards (~${perShard} files/shard), ` +
  `concurrency ${concurrency}, heap ceiling ${heapMb} MiB/shard process, singleFork\n` +
  `peak ceiling if all concurrent shards max out: ${concurrency * heapMb} MiB (ceiling, not allocation)\n` +
  `NOT verified by this script: full-suite completion / OOM-freedom. Run pnpm test:unit at a named revision to verify.\n`
);

const smokeIndex = process.argv.indexOf("--smoke");
if (smokeIndex !== -1) {
  const pattern = process.argv[smokeIndex + 1];
  if (!pattern) { process.stderr.write("--smoke needs a test-file pattern\n"); process.exit(2); }
  const result = spawnSync(process.execPath, [path.join(ROOT, "tools/test-unit-sharded.mjs"), pattern], { stdio: "inherit", cwd: ROOT });
  if (result.status !== 0) problems.push(`smoke run failed for pattern ${pattern}`);
}
if (problems.length > 0) {
  for (const problem of problems) process.stderr.write(`problem: ${problem}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write("shard configuration check passed\n");
}
