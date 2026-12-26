// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { ChildProcess } from "node:child_process";

/**
 * Spawn options that put the child in its own process group (POSIX), so a
 * timeout/output-limit kill reaches the whole tree the child spawned --
 * compilers and test runners fork, and killing only the direct child left
 * grandchildren running (holding ports, writing files) after the host
 * believed the command was dead. Windows has no process groups in this
 * sense; there the direct-child kill remains the fallback.
 */
export function processGroupSpawnOptions(): { detached: boolean } {
  return { detached: process.platform !== "win32" };
}

/** Kill the child's whole process group when it has one; fall back to the child alone. */
export function killProcessGroup(child: ChildProcess, signal: NodeJS.Signals = "SIGKILL"): void {
  if (child.killed || child.pid === undefined) return;
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // Group already gone (or never formed); fall through to the child.
    }
  }
  try {
    child.kill(signal);
  } catch {
    // Already exited.
  }
}
