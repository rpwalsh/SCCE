// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * The conversational CLI surface as an API client (Sarah's surfaces directive, 2026-12-19):
 * `scce ask` (one-shot) and `scce chat` (REPL) talk to the same HTTP API as every other
 * surface instead of constructing an in-process runtime. Operator families (db / ingest /
 * corpus / doctor) stay in-process in index.ts; only conversation moves here.
 *
 * Wire contract, verified against the server sources (not invented):
 * - Readiness: GET {serverUrl}/api/ready is unauthenticated (http-auth PUBLIC_PATHS) and
 *   returns { ok, warmup: { phase, ... }, postgres, serverUrl, manifest } with HTTP 200 only
 *   when ready (routes-dispatch.ts). Ready here means ok === true.
 * - Turn streaming: POST {serverUrl}/api/turn?stream=1 with Accept: application/x-ndjson
 *   (routes-streaming.ts streamingTurnRequested) streams NDJSON frames of schema
 *   "scce.turn_stream.v1": accepted / progress / result / error / cancelled. A progress
 *   frame may carry the settled `answer` early; the terminal result frame's `value` is the
 *   turn response object (compactTurnResult: { answer, episodeId, dialogue, ... }).
 * - Decline: a withheld turn surfaces as a terminal error frame with status 422, the typed
 *   `detail` record, and a server-rendered `decline` view (scce.decline.v1) -- the same
 *   convention the JSON path and the VS Code client use.
 * - Auth: POST /api/turn is a mutating route, so it requires `Authorization: Bearer <token>`
 *   even from loopback (http-auth.ts assertAuthorizedRequest).
 *
 * Daemon lifecycle: surfaces auto-start and auto-discover the daemon. ensureDaemon()
 * health-checks the configured server URL, spawns the server detached when absent, polls
 * readiness until ready or a bounded deadline, and resolves the bearer token with the
 * precedence: config security.apiBearerToken > SCCE_API_BEARER_TOKEN env > token file
 * (SCCE_TOKEN_FILE env, else the canonical `~/.scce/scce.server-token`).
 *
 * Every external seam (fetch, spawn, file reads, sleep, clock, id generation) is injectable
 * so the unit tests need no live server, database, or child process.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { declineView, renderDecline, type DeclineView } from "@scce/kernel";

export const DEFAULT_API_SERVER_URL = "http://127.0.0.1:3873";
export const TURN_STREAM_SCHEMA = "scce.turn_stream.v1";
export const SERVER_TOKEN_FILE_NAME = "scce.server-token";

/** Injectable seams; the defaults are the real process/fetch/fs implementations. */
export interface ApiClientDeps {
  fetchFn?: typeof fetch;
  spawnFn?: (command: string, args: string[], options: Record<string, unknown>) => { unref?: () => void };
  readFileFn?: (filePath: string, encoding: "utf8") => Promise<string>;
  existsFn?: (filePath: string) => boolean;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  env?: NodeJS.ProcessEnv;
  newId?: () => string;
  /** Light config read (server.url + security.apiBearerToken); defaults to a plain JSON read of the config + local overlay. */
  loadConfig?: (configPath: string) => Promise<{ serverUrl?: string; apiBearerToken?: string } | undefined>;
}

function depsWithDefaults(deps: ApiClientDeps): Required<Omit<ApiClientDeps, "loadConfig">> & Pick<ApiClientDeps, "loadConfig"> {
  return {
    fetchFn: deps.fetchFn ?? fetch,
    spawnFn: deps.spawnFn ?? ((command, args, options) => spawn(command, args, options as never)),
    readFileFn: deps.readFileFn ?? ((filePath, encoding) => readFile(filePath, encoding)),
    existsFn: deps.existsFn ?? existsSync,
    sleep: deps.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms))),
    now: deps.now ?? Date.now,
    env: deps.env ?? process.env,
    newId: deps.newId ?? randomUUID,
    loadConfig: deps.loadConfig
  };
}

// ---------------------------------------------------------------------------
// Token resolution
// ---------------------------------------------------------------------------

/** The canonical token file is ~/.scce/scce.server-token for every surface, unless SCCE_TOKEN_FILE names it. */
export function serverTokenFilePath(configPath: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const override = env.SCCE_TOKEN_FILE?.trim();
  if (override) return path.resolve(override);
  void configPath; // The canonical location no longer depends on the config's directory.
  return path.join(home, ".scce", SERVER_TOKEN_FILE_NAME);
}

/**
 * Bearer token precedence: a token configured in the CLI's config path wins, then the
 * SCCE_API_BEARER_TOKEN environment variable (the server honors the same variable), then
 * the server-generated token file. A missing/unreadable token file is not an error: the
 * server may be running with the unauthenticated-loopback opt-out or a config token.
 */
export async function resolveApiToken(input: {
  configPath: string;
  configToken?: string;
  deps?: ApiClientDeps;
}): Promise<string | undefined> {
  const deps = depsWithDefaults(input.deps ?? {});
  const configured = input.configToken?.trim();
  if (configured) return configured;
  const fromEnv = deps.env.SCCE_API_BEARER_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  const tokenPath = serverTokenFilePath(input.configPath, deps.env);
  const raw = await deps.readFileFn(tokenPath, "utf8").catch(() => undefined);
  const fromFile = raw?.trim();
  return fromFile ? fromFile : undefined;
}

// ---------------------------------------------------------------------------
// Light config read (no runtime construction, no database)
// ---------------------------------------------------------------------------

function mergeOverlay(base: unknown, overlay: unknown): unknown {
  if (overlay === null || typeof overlay !== "object" || Array.isArray(overlay)) return overlay ?? base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown> ?? {}) };
  for (const [key, value] of Object.entries(overlay as Record<string, unknown>)) out[key] = mergeOverlay(out[key], value);
  return out;
}

/** Same overlay rule as readScceRuntimeConfig: `<config>.local.json` beside the config wins over the tracked file. */
export function localOverlayPathFor(configPath: string): string {
  return path.resolve(configPath).replace(/(\.json)?$/iu, "") + ".local.json";
}

export async function loadLightConfig(configPath: string, deps: ApiClientDeps = {}): Promise<{ serverUrl?: string; apiBearerToken?: string } | undefined> {
  const d = depsWithDefaults(deps);
  const raw = await d.readFileFn(path.resolve(configPath), "utf8").catch(() => undefined);
  if (raw === undefined) return undefined;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return undefined; }
  const overlayRaw = await d.readFileFn(localOverlayPathFor(configPath), "utf8").catch(() => undefined);
  if (overlayRaw !== undefined) {
    try { parsed = mergeOverlay(parsed, JSON.parse(overlayRaw)); } catch { /* a broken overlay must not break daemon discovery */ }
  }
  const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  const server = record.server && typeof record.server === "object" ? record.server as Record<string, unknown> : {};
  const security = record.security && typeof record.security === "object" ? record.security as Record<string, unknown> : {};
  return {
    ...(typeof server.url === "string" && server.url.trim() ? { serverUrl: server.url.trim() } : {}),
    ...(typeof security.apiBearerToken === "string" && security.apiBearerToken.trim() ? { apiBearerToken: security.apiBearerToken.trim() } : {})
  };
}

export function normalizeServerUrl(value: string | undefined): string {
  const trimmed = (value ?? "").trim().replace(/\/+$/u, "");
  return trimmed || DEFAULT_API_SERVER_URL;
}

// ---------------------------------------------------------------------------
// Readiness + daemon lifecycle
// ---------------------------------------------------------------------------

export interface Readiness {
  ready: boolean;
  status?: number;
  phase?: string;
  error?: string;
}

/** GET /api/ready with a bounded timeout. Any failure (refused, timeout, non-200, ok!==true) is "not ready", never a throw. */
export async function checkReadiness(serverUrl: string, deps: ApiClientDeps = {}, timeoutMs = 1_500): Promise<Readiness> {
  const d = depsWithDefaults(deps);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await d.fetchFn(`${normalizeServerUrl(serverUrl)}/api/ready`, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: controller.signal
    });
    const text = await response.text().catch(() => "");
    let phase: string | undefined;
    let ok = false;
    try {
      const body = JSON.parse(text) as { ok?: unknown; warmup?: { phase?: unknown } };
      ok = body?.ok === true;
      phase = typeof body?.warmup?.phase === "string" ? body.warmup.phase : undefined;
    } catch { /* a non-JSON body is simply not ready */ }
    return { ready: response.ok && ok, status: response.status, ...(phase ? { phase } : {}) };
  } catch (error) {
    return { ready: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

/** The repo's server entry, resolved from this module: packages/server/dist/index.js (same relative shape from src/ and dist/). */
export function defaultServerEntryPath(moduleUrl: string = import.meta.url): string {
  return fileURLToPath(new URL("../../server/dist/index.js", moduleUrl));
}

export interface EnsureDaemonOptions {
  configPath: string;
  serverUrl: string;
  deps?: ApiClientDeps;
  serverEntryPath?: string;
  /** Poll cadence and bound for a spawned daemon: every 250ms, up to ~30s, then an honest timeout. */
  pollIntervalMs?: number;
  deadlineMs?: number;
  healthTimeoutMs?: number;
}

export interface DaemonHandle {
  serverUrl: string;
  /** True when this call spawned the daemon; false when an existing one was reused. */
  started: boolean;
  readiness: Readiness;
}

/**
 * Auto-discover / auto-start the daemon: reuse a ready server when one answers, otherwise
 * spawn the server detached (stdio ignored, unref'd so the CLI can exit without killing it)
 * and poll readiness until ready or the deadline passes.
 */
export async function ensureDaemon(options: EnsureDaemonOptions): Promise<DaemonHandle> {
  const deps = depsWithDefaults(options.deps ?? {});
  const serverUrl = normalizeServerUrl(options.serverUrl);
  const pollIntervalMs = options.pollIntervalMs ?? 250;
  const deadlineMs = options.deadlineMs ?? 30_000;
  const healthTimeoutMs = options.healthTimeoutMs ?? 1_500;

  const existing = await checkReadiness(serverUrl, deps, healthTimeoutMs);
  if (existing.ready) return { serverUrl, started: false, readiness: existing };

  const entry = options.serverEntryPath ?? defaultServerEntryPath();
  if (!deps.existsFn(entry)) {
    throw new Error(`scce server is not running at ${serverUrl} and its entry ${entry} does not exist (build @scce/server first)`);
  }
  const repoRoot = path.resolve(path.dirname(entry), "..", "..", "..");
  const child = deps.spawnFn(process.execPath, [entry, "--config", path.resolve(options.configPath)], {
    detached: true,
    stdio: "ignore",
    cwd: repoRoot,
    windowsHide: true
  });
  child.unref?.();

  const deadline = deps.now() + deadlineMs;
  let last = existing;
  for (;;) {
    await deps.sleep(pollIntervalMs);
    last = await checkReadiness(serverUrl, deps, healthTimeoutMs);
    if (last.ready) return { serverUrl, started: true, readiness: last };
    if (deps.now() >= deadline) {
      throw new Error(
        `scce server did not become ready at ${serverUrl} within ${deadlineMs}ms`
        + (last.phase ? ` (last warmup phase: ${last.phase})` : "")
        + (last.error ? ` (last readiness error: ${last.error})` : ` (last HTTP status: ${last.status ?? "none"})`)
      );
    }
  }
}

// ---------------------------------------------------------------------------
// NDJSON turn stream
// ---------------------------------------------------------------------------

export interface TurnStreamFrame {
  schema?: string;
  type: "accepted" | "progress" | "result" | "error" | "cancelled" | string;
  taskId?: string;
  requestId?: string;
  sequence?: number;
  phase?: string;
  elapsedMs?: number;
  status?: number;
  /** Settled answer, present on the "answer.ready" progress frame and inside the result frame's value. */
  answer?: string;
  assistantForce?: string;
  /** Terminal result frame: the turn response object. Terminal error frame: absent. */
  value?: Record<string, unknown>;
  error?: string;
  /** Typed withholding record on a decline error frame. */
  detail?: unknown;
  /** Server-rendered decline view (scce.decline.v1) on a decline error frame. */
  decline?: unknown;
  [key: string]: unknown;
}

export class ScceApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ScceApiError";
  }
}

/**
 * Incremental NDJSON parsing over arbitrarily chunked bytes: partial lines are buffered
 * across chunks, a trailing unterminated line is flushed at end-of-stream, and a malformed
 * line fails closed with a clear error instead of being silently dropped.
 */
export async function parseNdjsonChunks(
  chunks: AsyncIterable<Uint8Array | string>,
  onFrame: (frame: TurnStreamFrame) => void
): Promise<void> {
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  const emitLine = (line: string): void => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: unknown;
    try { parsed = JSON.parse(trimmed); }
    catch { throw new Error(`malformed turn stream frame: ${trimmed.slice(0, 120)}`); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof (parsed as TurnStreamFrame).type !== "string") {
      throw new Error(`malformed turn stream frame: ${trimmed.slice(0, 120)}`);
    }
    onFrame(parsed as TurnStreamFrame);
  };
  for await (const chunk of chunks) {
    buffer += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      emitLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
    }
  }
  buffer += decoder.decode();
  emitLine(buffer);
}

export interface StreamTurnInput {
  serverUrl: string;
  token?: string;
  text: string;
  conversationId: string;
  sessionId?: string;
}

export interface StreamTurnTerminal {
  frame: TurnStreamFrame;
  /** The turn response object from the terminal result frame, when the turn answered. */
  value?: Record<string, unknown>;
  /** The rendered decline view when the terminal frame is a decline (HTTP 422 error frame). */
  decline?: DeclineView;
}

/**
 * One turn over POST /api/turn?stream=1. Frames are delivered to onFrame as they arrive.
 * Resolves with the terminal frame; a decline resolves (it is an answer, typed), while a
 * transport failure, a non-decline error frame, a cancellation, or a stream that ends
 * without a terminal frame throws.
 */
export async function streamTurnOverApi(
  input: StreamTurnInput,
  deps: ApiClientDeps = {},
  onFrame: (frame: TurnStreamFrame) => void = () => undefined
): Promise<StreamTurnTerminal> {
  const d = depsWithDefaults(deps);
  const serverUrl = normalizeServerUrl(input.serverUrl);
  const response = await d.fetchFn(`${serverUrl}/api/turn?stream=1`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/x-ndjson",
      ...(input.token ? { authorization: `Bearer ${input.token}` } : {})
    },
    body: JSON.stringify({
      text: input.text,
      conversationId: input.conversationId,
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      metadata: { conversationId: input.conversationId, ...(input.sessionId ? { sessionId: input.sessionId } : {}) }
    })
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new ScceApiError(response.status, `scce server turn request failed (${response.status})${text ? `: ${text.slice(0, 240)}` : ""}`);
  }
  const body = (response as { body?: unknown }).body;
  if (!body || typeof (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator] !== "function") {
    throw new Error("scce server turn response had no readable stream body");
  }
  let terminal: StreamTurnTerminal | undefined;
  await parseNdjsonChunks(body as AsyncIterable<Uint8Array>, frame => {
    onFrame(frame);
    if (frame.type === "result") {
      terminal = { frame, ...(frame.value && typeof frame.value === "object" ? { value: frame.value } : {}) };
    } else if (frame.type === "error") {
      const view = declineView(frame.decline, frame.detail);
      terminal = view ? { frame, decline: view } : { frame };
    } else if (frame.type === "cancelled") {
      terminal = { frame };
    }
  });
  if (!terminal) throw new Error("scce turn stream ended without a terminal frame");
  const done = terminal as StreamTurnTerminal;
  if (done.frame.type === "error" && !done.decline) {
    throw new ScceApiError(done.frame.status ?? 500, done.frame.error ?? "scce turn failed");
  }
  if (done.frame.type === "cancelled") throw new ScceApiError(done.frame.status ?? 499, done.frame.error ?? "scce turn was cancelled");
  return done;
}

// ---------------------------------------------------------------------------
// Conversational runners (ask + chat), shared by the CLI wiring
// ---------------------------------------------------------------------------

export interface TurnOutcome {
  outcome: "answered" | "declined";
  answer: string;
  episodeId?: string;
  decline?: DeclineView;
  status?: number;
}

export type ApiTurnRunner = (input: { text: string; conversationId: string; write: (text: string) => void }) => Promise<TurnOutcome>;

/**
 * Builds the per-turn runner bound to a live daemon + token. Answer text is written as it
 * arrives: the early settled-answer progress frame when the server sends one, otherwise
 * the terminal result frame's answer. A decline is written rendered, never as a blank line.
 */
export function createApiTurnRunner(context: { serverUrl: string; token?: string }, deps: ApiClientDeps = {}): ApiTurnRunner {
  return async ({ text, conversationId, write }) => {
    let wroteAnswer = false;
    const terminal = await streamTurnOverApi(
      { serverUrl: context.serverUrl, ...(context.token ? { token: context.token } : {}), text, conversationId, sessionId: conversationId },
      deps,
      frame => {
        if (!wroteAnswer && frame.type === "progress" && typeof frame.answer === "string" && frame.answer) {
          write(frame.answer);
          wroteAnswer = true;
        }
      }
    );
    if (terminal.decline) {
      write(renderDecline(terminal.decline));
      return { outcome: "declined", answer: "", decline: terminal.decline, ...(terminal.frame.status !== undefined ? { status: terminal.frame.status } : {}) };
    }
    const value = terminal.value ?? {};
    const answer = typeof value.answer === "string" ? value.answer : "";
    if (!wroteAnswer && answer) write(answer);
    const pending = value.pendingApproval && typeof value.pendingApproval === "object"
      ? value.pendingApproval as Record<string, unknown>
      : undefined;
    if (pending && typeof pending.planId === "string") write(`awaiting approval: ${pending.planId}`);
    return {
      outcome: "answered",
      answer,
      ...(typeof value.episodeId === "string" ? { episodeId: value.episodeId } : {}),
      ...(terminal.frame.status !== undefined ? { status: terminal.frame.status } : {})
    };
  };
}

/** Resolves config, daemon, and token for a conversational command; returns the bound runner. */
export async function prepareApiSurface(input: {
  configPath: string;
  deps?: ApiClientDeps;
  serverEntryPath?: string;
}): Promise<{ serverUrl: string; token?: string; startedDaemon: boolean; runner: ApiTurnRunner }> {
  const deps = input.deps ?? {};
  const d = depsWithDefaults(deps);
  const config = await (d.loadConfig ? d.loadConfig(input.configPath) : loadLightConfig(input.configPath, deps));
  const serverUrl = normalizeServerUrl(config?.serverUrl ?? d.env.SCCE_SERVER_URL);
  const daemon = await ensureDaemon({
    configPath: input.configPath,
    serverUrl,
    deps,
    ...(input.serverEntryPath ? { serverEntryPath: input.serverEntryPath } : {})
  });
  // Token is read after the daemon is up: a freshly spawned server generates its token
  // file on first run, so reading it before startup could miss it.
  const token = await resolveApiToken({
    configPath: input.configPath,
    ...(config?.apiBearerToken ? { configToken: config.apiBearerToken } : {}),
    deps
  });
  return {
    serverUrl: daemon.serverUrl,
    ...(token ? { token } : {}),
    startedDaemon: daemon.started,
    runner: createApiTurnRunner({ serverUrl: daemon.serverUrl, ...(token ? { token } : {}) }, deps)
  };
}

/** `scce ask "<prompt>"`: one turn through the API, streamed. Exit 0 answered, 1 declined. */
export async function runAskViaApi(input: {
  configPath: string;
  prompt: string;
  json?: boolean;
  write: (text: string) => void;
  deps?: ApiClientDeps;
  serverEntryPath?: string;
}): Promise<number> {
  const surface = await prepareApiSurface(input);
  const deps = depsWithDefaults(input.deps ?? {});
  const conversationId = `conversation.cli.${deps.newId()}`;
  if (input.json) {
    const parts: string[] = [];
    const outcome = await surface.runner({ text: input.prompt, conversationId, write: text => parts.push(text) });
    input.write(JSON.stringify({
      ok: outcome.outcome === "answered",
      answer: outcome.answer,
      ...(outcome.decline ? { decline: outcome.decline } : {}),
      ...(outcome.episodeId ? { episodeId: outcome.episodeId } : {}),
      conversationId
    }) + "\n");
    return outcome.outcome === "answered" ? 0 : 1;
  }
  const outcome = await surface.runner({ text: input.prompt, conversationId, write: text => input.write(`${text}\n`) });
  return outcome.outcome === "answered" ? 0 : 1;
}

/**
 * `scce chat`: an interactive REPL over one server-side conversation. The only state held
 * locally is the conversationId, generated once at session start; history lives server-side.
 * `/exit` (or `/quit`) and EOF end the session; a declined or failed turn is reported and
 * the session continues.
 */
export async function runChatSession(input: {
  runner: ApiTurnRunner;
  conversationId: string;
  lines: AsyncIterable<string>;
  write: (text: string) => void;
  writeErr?: (text: string) => void;
  prompt?: () => void;
}): Promise<{ conversationId: string; turns: number }> {
  const writeErr = input.writeErr ?? input.write;
  const iterator = input.lines[Symbol.asyncIterator]();
  let turns = 0;
  for (;;) {
    input.prompt?.();
    const next = await iterator.next();
    if (next.done) break;
    const line = String(next.value).trim();
    if (!line) continue;
    if (line === "/exit" || line === "/quit") break;
    turns++;
    try {
      await input.runner({ text: line, conversationId: input.conversationId, write: text => input.write(`${text}\n`) });
    } catch (error) {
      writeErr(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  }
  return { conversationId: input.conversationId, turns };
}

/** `scce chat` wiring: prepare the surface, mint one conversationId for the session, run the REPL. Exit 0. */
export async function runChatViaApi(input: {
  configPath: string;
  lines: AsyncIterable<string>;
  write: (text: string) => void;
  writeErr?: (text: string) => void;
  prompt?: () => void;
  deps?: ApiClientDeps;
  serverEntryPath?: string;
}): Promise<number> {
  const surface = await prepareApiSurface(input);
  const deps = depsWithDefaults(input.deps ?? {});
  const conversationId = `conversation.cli.${deps.newId()}`;
  await runChatSession({
    runner: surface.runner,
    conversationId,
    lines: input.lines,
    write: input.write,
    ...(input.writeErr ? { writeErr: input.writeErr } : {}),
    ...(input.prompt ? { prompt: input.prompt } : {})
  });
  return 0;
}
