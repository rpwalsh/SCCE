// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { readScceRuntimeConfig } from "@scce/adapters-node";

type LoadedConfig = Awaited<ReturnType<typeof readScceRuntimeConfig>>;

/**
 * Daemon bearer-token provisioning (surfaces directive, 2026-12-19): surfaces
 * auto-start and auto-discover this server, so no operator ever pastes a
 * token. On startup the server resolves its bearer token by this precedence:
 *
 *   1. A token configured through the existing config path wins and no token
 *      file is read or written: `security.apiBearerToken` in the resolved
 *      config (scce.config.json merged with its scce.config.local.json
 *      overlay, including an `enc:v1:` sealed value), or the
 *      SCCE_API_BEARER_TOKEN environment variable.
 *   2. The token file: SCCE_TOKEN_FILE when set, otherwise the canonical
 *      per-user location `~/.scce/scce.server-token` — one location for
 *      every surface (server, CLI, VS Code, workbench), independent of
 *      which config the server was started with, so clients always know
 *      where to read. An existing file is read and reused, so restarts
 *      are idempotent.
 *   3. Otherwise a cryptographically random token is generated and written
 *      to the token file with 0600 permissions.
 *
 * The resolved file/generated token is installed into
 * `config.security.apiBearerToken`, so http-auth accepts it exactly like a
 * configured token (same timing-safe comparison, same `enc:v1:` handling is
 * unnecessary because the file holds the plaintext secret on this machine).
 * The token value is never logged and never returned to callers of this
 * module beyond the config object the server itself authenticates against.
 */
export const SERVER_TOKEN_FILE_ENV = "SCCE_TOKEN_FILE";
export const SERVER_TOKEN_FILENAME = "scce.server-token";

export type ServerBearerTokenSource = "configured" | "token-file" | "generated";

export interface ServerBearerTokenResolution {
  readonly source: ServerBearerTokenSource;
  /** Absolute token-file path, or null when a configured token won. */
  readonly tokenFile: string | null;
}

export function serverTokenFilePath(configPath: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const override = env[SERVER_TOKEN_FILE_ENV]?.trim();
  if (override) return path.resolve(override);
  void configPath; // The canonical location no longer depends on the config's directory.
  return path.join(home, ".scce", SERVER_TOKEN_FILENAME);
}

/** The token the existing config path already provides, if any (precedence 1 above). */
export function configuredBearerToken(config: LoadedConfig | undefined, env: NodeJS.ProcessEnv = process.env): string | undefined {
  return config?.security?.apiBearerToken || env.SCCE_API_BEARER_TOKEN || undefined;
}

export async function ensureServerBearerToken(input: {
  config: LoadedConfig;
  configPath: string;
  env?: NodeJS.ProcessEnv;
  /** Home directory for the canonical token location; injectable for tests. */
  home?: string;
}): Promise<ServerBearerTokenResolution> {
  const env = input.env ?? process.env;
  if (configuredBearerToken(input.config, env)) return { source: "configured", tokenFile: null };

  const tokenFile = serverTokenFilePath(input.configPath, env, input.home);
  const existing = await readTokenFile(tokenFile);
  if (existing) {
    installToken(input.config, existing);
    await enforceTokenFilePermissions(tokenFile);
    return { source: "token-file", tokenFile };
  }

  const generated = randomBytes(32).toString("base64url");
  await mkdir(path.dirname(tokenFile), { recursive: true });
  // "wx" when the file is absent (never clobber a token another boot just
  // wrote); plain "w" when it exists but held no usable secret (empty or
  // whitespace only, per readTokenFile), so that malformed file is repaired.
  const filePresent = await readFile(tokenFile, "utf8").then(() => true, () => false);
  try {
    await writeFile(tokenFile, `${generated}\n`, { encoding: "utf8", mode: 0o600, flag: filePresent ? "w" : "wx" });
  } catch (error) {
    // A concurrent first boot won the create race: reuse what it wrote
    // instead of failing or overwriting its token.
    if ((error as NodeJS.ErrnoException)?.code !== "EEXIST") throw error;
    const raced = await readTokenFile(tokenFile);
    if (!raced) throw error;
    installToken(input.config, raced);
    await enforceTokenFilePermissions(tokenFile);
    return { source: "token-file", tokenFile };
  }
  await enforceTokenFilePermissions(tokenFile);
  installToken(input.config, generated);
  return { source: "generated", tokenFile };
}

async function readTokenFile(tokenFile: string): Promise<string | undefined> {
  let raw: string;
  try {
    raw = await readFile(tokenFile, "utf8");
  } catch {
    return undefined;
  }
  // A file that is empty or only whitespace holds no usable secret; the
  // caller treats it as absent and provisions a fresh token over it.
  const token = raw.trim();
  return token ? token : undefined;
}

function installToken(config: LoadedConfig, token: string): void {
  const mutable = config as { security?: { apiBearerToken?: string } };
  mutable.security = { ...(mutable.security ?? {}), apiBearerToken: token };
}

async function enforceTokenFilePermissions(tokenFile: string): Promise<void> {
  // writeFile's mode only applies at creation and is still masked by umask;
  // chmod pins the invariant that only the owner can read the secret.
  try {
    await chmod(tokenFile, 0o600);
  } catch {
    // Best effort on filesystems without POSIX modes; the file content and
    // its location are unchanged, and boot must not fail over it.
  }
}
