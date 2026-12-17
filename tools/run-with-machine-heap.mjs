#!/usr/bin/env node
// Launch a built SCCE entrypoint with a heap sized to this machine instead of a
// hardcoded 7168 MiB (which OOMs an 8 GiB box). SCCE_HEAP_MB overrides.
import { spawn } from "node:child_process";
import { machineHeapMb } from "./lib/machine-profile.mjs";

const [entry, ...args] = process.argv.slice(2);
if (!entry) { console.error("usage: run-with-machine-heap.mjs <entry.js> [args...]"); process.exit(2); }
const heapMb = Number(process.env.SCCE_HEAP_MB) || machineHeapMb({ role: "serve" });
const child = spawn(process.execPath, [`--max-old-space-size=${heapMb}`, entry, ...args], { stdio: "inherit", env: process.env });
child.on("exit", (code, signal) => { if (signal) process.kill(process.pid, signal); else process.exit(code ?? 1); });
