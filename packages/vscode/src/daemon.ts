// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { normalizeToken } from "./config.js";

/**
 * One managed daemon (surfaces directive, 2026-12-19): surfaces never ask
 * the user to start a server or paste a token. The daemon is discovered by
 * probing the configured loopback server; if nothing answers, it is spawned
 * detached once and polled until it answers. The bearer token is read from
 * the token file the daemon writes on first run; a token the user stored
 * explicitly (secret storage) still wins over the file.
 *
 * Token file location, in order: $SCCE_TOKEN_FILE, then
 * ~/.scce/scce.server-token. The server side of this contract (generation,
 * permissions, precedence with configured tokens) lives in the server
 * package; this module is only the reader.
 */
export function defaultTokenFilePath(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const explicit = env.SCCE_TOKEN_FILE?.trim();
  if (explicit) return explicit;
  return path.join(home, ".scce", "scce.server-token");
}

export async function readTokenFile(
  filePath: string,
  read: (target: string) => Promise<string> = async target => readFile(target, "utf8")
): Promise<string | undefined> {
  try {
    return normalizeToken(await read(filePath));
  } catch {
    return undefined;
  }
}

/** Explicit secret first, token file second, undefined when neither exists. */
export async function resolveClientToken(input: {
  secretToken?: string;
  tokenFilePath: string;
  read?: (target: string) => Promise<string>;
}): Promise<string | undefined> {
  const secret = normalizeToken(input.secretToken);
  if (secret) return secret;
  return readTokenFile(input.tokenFilePath, input.read);
}

export interface DaemonProbe {
  /** True when the daemon answers its readiness surface. */
  ready(): Promise<boolean>;
}

export interface DaemonEnsurer {
  ensure(): Promise<"already-running" | "started">;
}

/**
 * Build an ensurer with injectable seams (probe/spawn/sleep) so the policy
 * is unit-testable without a live server or a real child process.
 * Polling: probe immediately, then every `pollIntervalMs` until
 * `maxWaitMs` has elapsed since the spawn; a daemon that never answers is
 * reported as an error naming the wait, never retried forever and never
 * spawned twice by one ensurer.
 */
export function createDaemonEnsurer(input: {
  probe: DaemonProbe;
  spawnDaemon: () => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  pollIntervalMs?: number;
  maxWaitMs?: number;
}): DaemonEnsurer {
  const sleep = input.sleep ?? (async (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const now = input.now ?? (() => Date.now());
  const pollIntervalMs = input.pollIntervalMs ?? 250;
  const maxWaitMs = input.maxWaitMs ?? 30_000;
  let inflight: Promise<"already-running" | "started"> | undefined;
  const run = async (): Promise<"already-running" | "started"> => {
    if (await input.probe.ready().catch(() => false)) return "already-running";
    input.spawnDaemon();
    const deadline = now() + maxWaitMs;
    for (;;) {
      await sleep(pollIntervalMs);
      if (await input.probe.ready().catch(() => false)) return "started";
      if (now() >= deadline) {
        throw new Error(`SCCE daemon did not become ready within ${maxWaitMs}ms after spawning`);
      }
    }
  };
  return {
    ensure() {
      inflight ??= run().catch(error => {
        // A failed ensure must not poison the activation: the next call may
        // retry (the daemon might simply be slow to install/start once).
        inflight = undefined;
        throw error;
      });
      return inflight;
    }
  };
}

/** Spawn the packaged daemon detached; the child must outlive the editor window that started it. */
export function spawnPackagedDaemon(command: string, args: readonly string[]): void {
  const child = spawn(command, [...args], { detached: true, stdio: "ignore", shell: false });
  child.on("error", () => {
    // Nowhere useful to report from here: the caller's readiness probe is
    // the surface that will show the daemon as unavailable.
  });
  child.unref();
}

/** The daemon command surfaces spawn: setting override, else the installed `scce` package's serve entry. */
export function daemonSpawnCommand(configured: string | undefined): { command: string; args: string[] } {
  const trimmed = configured?.trim();
  if (!trimmed) return { command: "scce", args: ["serve"] };
  const [command, ...args] = trimmed.split(/\s+/u);
  return { command: command!, args };
}
