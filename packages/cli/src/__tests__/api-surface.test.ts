// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";
import { homedir } from "node:os";
import path from "node:path";
import {
  ScceApiError,
  checkReadiness,
  createApiTurnRunner,
  ensureDaemon,
  parseNdjsonChunks,
  resolveApiToken,
  runChatSession,
  serverTokenFilePath,
  streamTurnOverApi,
  type TurnStreamFrame
} from "../api-surface.js";

const READY_BODY = JSON.stringify({ ok: true, warmup: { phase: "ready" }, postgres: { ok: true }, serverUrl: "http://127.0.0.1:3873", manifest: 42 });
const NOT_READY_BODY = JSON.stringify({ ok: false, warmup: { phase: "running" }, serverUrl: "http://127.0.0.1:3873", manifest: 42 });

function httpResponse(body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => body
  } as unknown as Response;
}

async function* chunksOf(...parts: string[]): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder();
  for (const part of parts) yield encoder.encode(part);
}

function streamResponse(frames: string): Response {
  return {
    ok: true,
    status: 200,
    headers: { get: () => "application/x-ndjson" },
    text: async () => "",
    body: chunksOf(frames)
  } as unknown as Response;
}

const noSleepDeps = { sleep: async () => undefined, now: () => 0 };

describe("daemon discovery", () => {
  it("reuses an already-ready daemon without spawning", async () => {
    const spawnFn = vi.fn(() => ({ unref: vi.fn() }));
    const fetchFn = vi.fn(async (_url: string) => httpResponse(READY_BODY));
    const handle = await ensureDaemon({
      configPath: "scce.config.json",
      serverUrl: "http://127.0.0.1:3873",
      deps: { fetchFn: fetchFn as never, spawnFn, ...noSleepDeps }
    });
    expect(handle).toMatchObject({ started: false, serverUrl: "http://127.0.0.1:3873" });
    expect(handle.readiness).toMatchObject({ ready: true, phase: "ready", status: 200 });
    expect(spawnFn).not.toHaveBeenCalled();
    expect(String(fetchFn.mock.calls[0]?.[0])).toBe("http://127.0.0.1:3873/api/ready");
  });

  it("spawns the server detached when down, polls readiness, and reports started", async () => {
    const unref = vi.fn();
    const spawnFn = vi.fn(() => ({ unref }));
    let fetches = 0;
    const fetchFn = vi.fn(async () => {
      fetches++;
      if (fetches === 1) throw new Error("connect ECONNREFUSED 127.0.0.1:3873");
      if (fetches === 2) return httpResponse(NOT_READY_BODY, 503);
      return httpResponse(READY_BODY);
    });
    const handle = await ensureDaemon({
      configPath: "/tmp/scce-test/scce.config.json",
      serverUrl: "http://127.0.0.1:3873/",
      serverEntryPath: "/repo/packages/server/dist/index.js",
      deps: { fetchFn: fetchFn as never, spawnFn, existsFn: () => true, ...noSleepDeps }
    });
    expect(handle.started).toBe(true);
    expect(spawnFn).toHaveBeenCalledTimes(1);
    const [command, args, options] = spawnFn.mock.calls[0] as unknown as [string, string[], Record<string, unknown>];
    expect(command).toBe(process.execPath);
    expect(args).toEqual(["/repo/packages/server/dist/index.js", "--config", "/tmp/scce-test/scce.config.json"]);
    expect(options).toMatchObject({ detached: true, stdio: "ignore", cwd: "/repo" });
    expect(unref).toHaveBeenCalledTimes(1);
  });

  it("fails honestly when the deadline passes without readiness", async () => {
    let clock = 0;
    const fetchFn = vi.fn(async () => httpResponse(NOT_READY_BODY, 503));
    await expect(ensureDaemon({
      configPath: "scce.config.json",
      serverUrl: "http://127.0.0.1:3873",
      serverEntryPath: "/repo/packages/server/dist/index.js",
      deadlineMs: 500,
      deps: {
        fetchFn: fetchFn as never,
        spawnFn: vi.fn(() => ({ unref: vi.fn() })),
        existsFn: () => true,
        sleep: async () => { clock += 250; },
        now: () => clock
      }
    })).rejects.toThrow(/did not become ready.*within 500ms.*last warmup phase: running/);
  });

  it("refuses to spawn when the server entry does not exist", async () => {
    const fetchFn = vi.fn(async () => { throw new Error("connect ECONNREFUSED"); });
    await expect(ensureDaemon({
      configPath: "scce.config.json",
      serverUrl: "http://127.0.0.1:3873",
      serverEntryPath: "/repo/packages/server/dist/index.js",
      deps: { fetchFn: fetchFn as never, existsFn: () => false, ...noSleepDeps }
    })).rejects.toThrow(/does not exist/);
  });

  it("treats a 200 with ok:false and a non-JSON body as not ready", async () => {
    expect(await checkReadiness("http://127.0.0.1:3873", { fetchFn: (async () => httpResponse(NOT_READY_BODY)) as never })).toMatchObject({ ready: false, phase: "running" });
    expect(await checkReadiness("http://127.0.0.1:3873", { fetchFn: (async () => httpResponse("<html>nope</html>")) as never })).toMatchObject({ ready: false, status: 200 });
  });
});

const CANONICAL_TOKEN_PATH = path.join(homedir(), ".scce", "scce.server-token");

describe("token resolution", () => {
  it("names the canonical ~/.scce token file and honors SCCE_TOKEN_FILE", () => {
    expect(serverTokenFilePath("/cfg/scce.config.json", {}, "/home/u")).toBe("/home/u/.scce/scce.server-token");
    expect(serverTokenFilePath("/elsewhere/scce.config.json", {}, "/home/u")).toBe("/home/u/.scce/scce.server-token");
    expect(serverTokenFilePath("/cfg/scce.config.json", { SCCE_TOKEN_FILE: "/elsewhere/tok" })).toBe("/elsewhere/tok");
    expect(serverTokenFilePath("/cfg/scce.config.json", { SCCE_TOKEN_FILE: "  " }, "/home/u")).toBe("/home/u/.scce/scce.server-token");
  });

  it("prefers the configured token over env and file", async () => {
    const readFileFn = vi.fn(async () => "file-token\n");
    const token = await resolveApiToken({
      configPath: "/cfg/scce.config.json",
      configToken: "config-token",
      deps: { readFileFn, env: { SCCE_API_BEARER_TOKEN: "env-token" } }
    });
    expect(token).toBe("config-token");
    expect(readFileFn).not.toHaveBeenCalled();
  });

  it("prefers the env token over the file, and reads the file last", async () => {
    const readFileFn = vi.fn(async () => "  file-token\n");
    await expect(resolveApiToken({
      configPath: "/cfg/scce.config.json",
      deps: { readFileFn, env: { SCCE_API_BEARER_TOKEN: "env-token" } }
    })).resolves.toBe("env-token");
    expect(readFileFn).not.toHaveBeenCalled();
    await expect(resolveApiToken({
      configPath: "/cfg/scce.config.json",
      deps: { readFileFn, env: {} }
    })).resolves.toBe("file-token");
    expect(readFileFn).toHaveBeenCalledWith(CANONICAL_TOKEN_PATH, "utf8");
  });

  it("returns undefined when no token source exists", async () => {
    await expect(resolveApiToken({
      configPath: "/cfg/scce.config.json",
      deps: { readFileFn: async () => { throw new Error("ENOENT"); }, env: {} }
    })).resolves.toBeUndefined();
  });
});

describe("NDJSON stream parsing", () => {
  it("reassembles frames split across chunks and flushes a trailing unterminated line", async () => {
    const frames: TurnStreamFrame[] = [];
    const wire = "{\"type\":\"accepted\",\"sequence\":1}\n{\"type\":\"progress\",\"phase\":\"runtime.working\"}\n{\"type\":\"result\",\"status\":200}";
    await parseNdjsonChunks(chunksOf(wire.slice(0, 17), wire.slice(17, 41), wire.slice(41)), frame => frames.push(frame));
    expect(frames.map(frame => frame.type)).toEqual(["accepted", "progress", "result"]);
    expect(frames[1]?.phase).toBe("runtime.working");
  });

  it("rejects a malformed frame instead of dropping it", async () => {
    await expect(parseNdjsonChunks(chunksOf("{\"type\":\"accepted\"}\nnot json\n"), () => undefined))
      .rejects.toThrow(/malformed turn stream frame: not json/);
    await expect(parseNdjsonChunks(chunksOf("{\"nope\":true}\n"), () => undefined))
      .rejects.toThrow(/malformed turn stream frame/);
  });
});

describe("streamTurnOverApi", () => {
  const accepted = JSON.stringify({ schema: "scce.turn_stream.v1", type: "accepted", taskId: "t1", sequence: 1 });
  const result = JSON.stringify({ schema: "scce.turn_stream.v1", type: "result", taskId: "t1", sequence: 3, status: 200, value: { answer: "the answer", episodeId: "ep1", dialogue: { conversationId: "c1" } } });

  it("posts the turn with the bearer token and resolves the terminal result value", async () => {
    const seen: TurnStreamFrame[] = [];
    const fetchFn = vi.fn(async () => streamResponse(`${accepted}\n${result}\n`));
    const terminal = await streamTurnOverApi(
      { serverUrl: "http://127.0.0.1:3873", token: "tok", text: "hello", conversationId: "conversation.cli.x" },
      { fetchFn: fetchFn as never },
      frame => seen.push(frame)
    );
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:3873/api/turn?stream=1");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect((init.headers as Record<string, string>).accept).toBe("application/x-ndjson");
    expect(JSON.parse(String(init.body))).toMatchObject({ text: "hello", conversationId: "conversation.cli.x" });
    expect(seen.map(frame => frame.type)).toEqual(["accepted", "result"]);
    expect(terminal.value).toMatchObject({ answer: "the answer", episodeId: "ep1" });
  });

  it("surfaces a decline error frame as a rendered decline, not a throw", async () => {
    const declineFrame = JSON.stringify({
      schema: "scce.turn_stream.v1", type: "error", taskId: "t1", sequence: 2, status: 422,
      error: "runtime.declined.no_admissible_surface",
      detail: { schema: "scce.runtime.withheld_surface.v1", reasonId: "runtime.declined.no_admissible_surface" },
      decline: { schema: "scce.decline.v1", reasonId: "runtime.declined.no_admissible_surface", message: "I don't have an admissible answer for that yet." }
    });
    const fetchFn = vi.fn(async () => streamResponse(`${accepted}\n${declineFrame}\n`));
    const terminal = await streamTurnOverApi(
      { serverUrl: "http://127.0.0.1:3873", text: "unanswerable", conversationId: "c1" },
      { fetchFn: fetchFn as never }
    );
    expect(terminal.decline?.reasonId).toBe("runtime.declined.no_admissible_surface");
    expect(terminal.frame.status).toBe(422);
  });

  it("throws ScceApiError for a non-decline error frame and for a stream with no terminal frame", async () => {
    const errorFrame = JSON.stringify({ schema: "scce.turn_stream.v1", type: "error", status: 500, error: "boom" });
    const fetchFn = vi.fn(async () => streamResponse(`${errorFrame}\n`));
    await expect(streamTurnOverApi({ serverUrl: "http://127.0.0.1:3873", text: "x", conversationId: "c" }, { fetchFn: fetchFn as never }))
      .rejects.toMatchObject({ name: "ScceApiError", status: 500, message: "boom" });
    const fetchFn2 = vi.fn(async () => streamResponse(`${accepted}\n`));
    await expect(streamTurnOverApi({ serverUrl: "http://127.0.0.1:3873", text: "x", conversationId: "c" }, { fetchFn: fetchFn2 as never }))
      .rejects.toThrow(/without a terminal frame/);
    expect(ScceApiError).toBeDefined();
  });

  it("throws with the HTTP status when the turn POST itself is refused", async () => {
    const fetchFn = vi.fn(async () => httpResponse(JSON.stringify({ ok: false, error: "a bearer token is required" }), 401));
    await expect(streamTurnOverApi({ serverUrl: "http://127.0.0.1:3873", text: "x", conversationId: "c" }, { fetchFn: fetchFn as never }))
      .rejects.toMatchObject({ name: "ScceApiError", status: 401 });
  });
});

describe("turn runner streaming", () => {
  it("writes the early settled answer once and does not repeat it at the terminal frame", async () => {
    const frames = [
      JSON.stringify({ schema: "scce.turn_stream.v1", type: "accepted", sequence: 1 }),
      JSON.stringify({ schema: "scce.turn_stream.v1", type: "progress", sequence: 2, phase: "answer.ready", answer: "early answer" }),
      JSON.stringify({ schema: "scce.turn_stream.v1", type: "result", sequence: 3, status: 200, value: { answer: "early answer", episodeId: "ep9" } })
    ].join("\n") + "\n";
    const written: string[] = [];
    const runner = createApiTurnRunner({ serverUrl: "http://127.0.0.1:3873" }, { fetchFn: (async () => streamResponse(frames)) as never });
    const outcome = await runner({ text: "q", conversationId: "c1", write: text => written.push(text) });
    expect(written).toEqual(["early answer"]);
    expect(outcome).toMatchObject({ outcome: "answered", answer: "early answer", episodeId: "ep9" });
  });

  it("renders a decline through the runner instead of printing a blank answer", async () => {
    const frames = [
      JSON.stringify({ schema: "scce.turn_stream.v1", type: "accepted", sequence: 1 }),
      JSON.stringify({
        schema: "scce.turn_stream.v1", type: "error", sequence: 2, status: 422, error: "runtime.declined.no_admissible_surface",
        decline: { schema: "scce.decline.v1", reasonId: "runtime.declined.no_admissible_surface", message: "No admissible answer." }
      })
    ].join("\n") + "\n";
    const written: string[] = [];
    const runner = createApiTurnRunner({ serverUrl: "http://127.0.0.1:3873" }, { fetchFn: (async () => streamResponse(frames)) as never });
    const outcome = await runner({ text: "q", conversationId: "c1", write: text => written.push(text) });
    expect(outcome.outcome).toBe("declined");
    expect(written.join("")).toContain("No admissible answer.");
    expect(written.join("")).toContain("(declined: runtime.declined.no_admissible_surface)");
  });
});

describe("chat REPL session", () => {
  async function* lineSource(lines: string[]): AsyncGenerator<string> {
    for (const line of lines) yield line;
  }

  it("keeps one conversationId across turns and stops at /exit", async () => {
    const calls: Array<{ text: string; conversationId: string }> = [];
    const written: string[] = [];
    const session = await runChatSession({
      runner: async ({ text, conversationId, write }) => {
        calls.push({ text, conversationId });
        write(`answer to ${text}`);
        return { outcome: "answered", answer: `answer to ${text}` };
      },
      conversationId: "conversation.cli.session-1",
      lines: lineSource(["first question", "", "second question", "/exit", "never asked"]),
      write: text => written.push(text)
    });
    expect(session).toEqual({ conversationId: "conversation.cli.session-1", turns: 2 });
    expect(calls).toEqual([
      { text: "first question", conversationId: "conversation.cli.session-1" },
      { text: "second question", conversationId: "conversation.cli.session-1" }
    ]);
    expect(written.join("")).toContain("answer to second question");
  });

  it("ends cleanly at EOF and continues past a failed turn", async () => {
    const errors: string[] = [];
    let count = 0;
    const session = await runChatSession({
      runner: async ({ write }) => {
        count++;
        if (count === 1) throw new ScceApiError(503, "daemon hiccup");
        write("recovered");
        return { outcome: "answered", answer: "recovered" };
      },
      conversationId: "conversation.cli.session-2",
      lines: lineSource(["will fail", "will recover"]),
      write: () => undefined,
      writeErr: text => errors.push(text)
    });
    expect(session.turns).toBe(2);
    expect(errors.join("")).toContain("error: daemon hiccup");
  });
});
