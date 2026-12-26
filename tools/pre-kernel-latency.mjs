#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// How much of a turn is spent before the kernel starts, read off traces already on disk.
// Needs no server and no database. There is no turn deadline or budget to
// disagree with; every number here is a measurement the turn itself reported:
//
//   elapsed      turn.timing.observed support.elapsedMs (server-measured)
//   kernel       turn.output (kernel.turn) durationMs
//   preKernel    elapsed - kernel: everything the server spent around the turn
//   readiness    the turn.runtime.readiness block, which is nearly all of preKernel
//
//   node tools/pre-kernel-latency.mjs [--dir=.scce/traces] [--top=10]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const flag = (name, fallback) => (process.argv.find(a => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).split("=").slice(1).join("=");
const dir = flag("dir", ".scce/traces");
const top = Number(flag("top", 10));

const turns = [];
for (const file of readdirSync(dir).filter(name => name.endsWith(".jsonl")).sort()) {
  let current = null;
  for (const line of readFileSync(join(dir, file), "utf8").split("\n")) {
    if (!line) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (event.stage === "api.request" && String(event.label ?? "").includes("POST /api/turn")) current = { file };
    if (!current) continue;
    if (event.stage === "turn.runtime.readiness") current.readinessMs = event.durationMs;
    if (event.stage === "turn.output" && event.label === "kernel.turn") current.kernelMs = event.durationMs;
    if (event.stage === "turn.timing.observed") {
      current.elapsedMs = event.support?.elapsedMs ?? event.durationMs;
      if (current.elapsedMs !== undefined && current.kernelMs !== undefined) {
        current.preKernelMs = Math.max(0, current.elapsedMs - current.kernelMs);
        turns.push(current);
      }
      current = null;
    }
  }
}
if (!turns.length) throw new Error(`no /api/turn turns with turn.timing.observed under ${dir}`);

const quantile = (values, q) => values.length ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] : null;
const round = value => value === null || value === undefined ? "n/a" : String(Math.round(value));
const preKernel = turns.map(turn => turn.preKernelMs);
const readiness = turns.map(turn => turn.readinessMs).filter(value => value !== undefined);
const elapsed = turns.map(turn => turn.elapsedMs);

console.log(`${turns.length} turns across ${new Set(turns.map(turn => turn.file)).size} trace files in ${dir}`);
console.log(`elapsed ms    p50 ${round(quantile(elapsed, 0.5))}  p90 ${round(quantile(elapsed, 0.9))}  p99 ${round(quantile(elapsed, 0.99))}  max ${round(Math.max(...elapsed))}`);
console.log(`preKernel ms  p50 ${round(quantile(preKernel, 0.5))}  p90 ${round(quantile(preKernel, 0.9))}  p99 ${round(quantile(preKernel, 0.99))}  max ${round(Math.max(...preKernel))}`);
console.log(`readiness ms  p50 ${round(quantile(readiness, 0.5))}  p90 ${round(quantile(readiness, 0.9))}  p99 ${round(quantile(readiness, 0.99))}  max ${round(Math.max(...readiness))}`);

console.log(`\nslowest ${top} pre-kernel turns:`);
for (const turn of [...turns].sort((a, b) => b.preKernelMs - a.preKernelMs).slice(0, top)) {
  console.log(`  ${round(turn.preKernelMs)}ms  readiness ${round(turn.readinessMs)}ms  elapsed ${round(turn.elapsedMs)}ms  kernel ${round(turn.kernelMs)}ms  ${turn.file}`);
}
