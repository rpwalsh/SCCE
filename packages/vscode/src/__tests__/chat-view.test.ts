// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatViewProvider, type ChatSessionRecord } from "../chat-view.js";
import { ScceHttpError, ScceWithheldTurnError, type ScceClient } from "../client.js";
import { Uri, __vscodeStub } from "./fixtures/vscode-stub.js";

class FakeMemento {
  private values = new Map<string, unknown>();
  get<T>(key: string, defaultValue?: T): T | undefined {
    return (this.values.has(key) ? this.values.get(key) : defaultValue) as T | undefined;
  }
  async update(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.values.delete(key);
    else this.values.set(key, structuredClone(value));
  }
  keys(): string[] { return [...this.values.keys()]; }
}

interface FakeWebviewView {
  view: never;
  posted: Array<Record<string, unknown>>;
  html: () => string;
  send: (message: unknown) => Promise<void>;
}

function fakeWebviewView(): FakeWebviewView {
  const posted: Array<Record<string, unknown>> = [];
  let messageHandler: ((message: unknown) => void) | undefined;
  let currentHtml = "";
  const webview = {
    cspSource: "https://csp.example",
    options: {} as Record<string, unknown>,
    get html() { return currentHtml; },
    set html(value: string) { currentHtml = value; },
    onDidReceiveMessage: (handler: (message: unknown) => void) => {
      messageHandler = handler;
      return { dispose: () => { messageHandler = undefined; } };
    },
    postMessage: async (message: Record<string, unknown>) => { posted.push(message); return true; },
    asWebviewUri: (uri: Uri) => uri
  };
  return {
    view: { webview, viewType: ChatViewProvider.viewId, visible: true } as never,
    posted,
    html: () => currentHtml,
    send: async message => { messageHandler?.(message); await new Promise(resolve => setTimeout(resolve, 0)); await new Promise(resolve => setTimeout(resolve, 0)); }
  };
}

function fakeOutput(): { output: never; lines: string[] } {
  const lines: string[] = [];
  return { output: { appendLine: (value: string) => { lines.push(value); } } as never, lines };
}

function providerWith(client: ScceClient, memento = new FakeMemento()): {
  provider: ChatViewProvider; memento: FakeMemento; output: { lines: string[] };
} {
  const output = fakeOutput();
  const provider = new ChatViewProvider(Uri.file("/ext") as never, memento as never, async () => client, output.output);
  return { provider, memento, output };
}

function clientWith(streamTurn: ScceClient["streamTurn"]): ScceClient {
  return { streamTurn } as unknown as ScceClient;
}

const ANSWER = { answer: "A creator is a person who creates something.", evidence: [], sources: [] };

describe("ChatViewProvider", () => {
  beforeEach(() => __vscodeStub.reset());

  it("renders the chat HTML with a CSP nonce and replays stored history on resolve", async () => {
    const memento = new FakeMemento();
    const prior: ChatSessionRecord[] = [{ id: "r1", role: "owner", text: "earlier", createdAt: 1 }];
    await memento.update("scce.chat.history.v1", prior);
    const { provider } = providerWith(clientWith(vi.fn()), memento);
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    expect(fake.html()).toContain("Content-Security-Policy");
    expect(fake.html()).toContain("script-src 'nonce-");
    expect(fake.html()).toContain("default-src 'none'");
    expect(fake.posted).toEqual([{ type: "history", records: prior }]);
  });

  it("ignores malformed, empty, and unknown messages without touching history", async () => {
    const { provider, memento } = providerWith(clientWith(vi.fn(async () => ANSWER)));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    for (const message of [null, "text", 42, {}, { type: "send" }, { type: "send", text: "   " }, { type: "mystery", text: "hi" }]) {
      await fake.send(message);
    }
    expect(memento.get("scce.chat.history.v1", [])).toEqual([]);
    expect(fake.posted.filter(row => row.type !== "history")).toEqual([]);
  });

  it("sends a question, posts the answer, and records both sides in history", async () => {
    const streamTurn = vi.fn(async () => ANSWER);
    const { provider, memento } = providerWith(clientWith(streamTurn));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "  What is a creator?  " });
    expect(streamTurn).toHaveBeenCalledWith(
      { text: "What is a creator?", sessionId: expect.stringMatching(/^session\./) },
      expect.any(Function),
      expect.any(AbortSignal)
    );
    const answerPost = fake.posted.find(row => row.type === "answer");
    expect(answerPost?.text).toBe("A creator is a person who creates something.");
    const history = memento.get<ChatSessionRecord[]>("scce.chat.history.v1", [])!;
    expect(history.map(row => row.role)).toEqual(["owner", "assistant"]);
    expect(history[0]?.text).toBe("What is a creator?");
    expect(history[1]?.text).toBe("A creator is a person who creates something.");
  });

  it("reuses one session id across sends within a view lifetime", async () => {
    const streamTurn = vi.fn<ScceClient["streamTurn"]>(async () => ANSWER);
    const { provider } = providerWith(clientWith(streamTurn));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "one" });
    await fake.send({ type: "send", text: "two" });
    const sessions = streamTurn.mock.calls.map(call => (call[0] as { sessionId: string }).sessionId);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toBe(sessions[1]);
  });

  it("posts progress phases and a settled answer preview from stream frames", async () => {
    const streamTurn = vi.fn(async (_input: unknown, onFrame: (frame: never) => void) => {
      onFrame({ type: "progress", phase: "retrieving" } as never);
      onFrame({ type: "progress", phase: "proving", answer: "A creator is…" } as never);
      return ANSWER;
    });
    const { provider } = providerWith(clientWith(streamTurn as never));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "q" });
    expect(fake.posted).toContainEqual({ type: "progress", phase: "retrieving" });
    expect(fake.posted).toContainEqual({ type: "answerPreview", text: "A creator is…", assistantForce: null });
  });

  it("surfaces a withheld turn as a notice, not an error", async () => {
    const withheld = { schema: "scce.runtime.withheld_surface.v1", reasonId: "withheld.surface_refused" };
    const streamTurn = vi.fn(async () => { throw new ScceWithheldTurnError(422, "withheld", withheld); });
    const { provider, memento } = providerWith(clientWith(streamTurn as never));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "q" });
    const post = fake.posted.find(row => row.type === "withheld");
    // No canned words (canned-text ban): the notice is the structured signal.
    expect(post?.text).toBe("(declined: withheld.surface_refused)");
    expect(fake.posted.some(row => row.type === "error")).toBe(false);
    const history = memento.get<ChatSessionRecord[]>("scce.chat.history.v1", [])!;
    expect(history.at(-1)?.role).toBe("notice");
  });

  it("surfaces an HTTP failure with its status and records an error entry", async () => {
    const streamTurn = vi.fn(async () => { throw new ScceHttpError(503, "server unavailable"); });
    const { provider, memento } = providerWith(clientWith(streamTurn as never));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "q" });
    expect(fake.posted).toContainEqual({ type: "error", text: "503 server unavailable" });
    const history = memento.get<ChatSessionRecord[]>("scce.chat.history.v1", [])!;
    expect(history.at(-1)).toMatchObject({ role: "error", text: "503 server unavailable" });
  });

  it("clear empties the stored history", async () => {
    const { provider, memento } = providerWith(clientWith(vi.fn(async () => ANSWER)));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "q" });
    expect(memento.get<ChatSessionRecord[]>("scce.chat.history.v1", [])).toHaveLength(2);
    await fake.send({ type: "clear" });
    expect(memento.get("scce.chat.history.v1", [])).toEqual([]);
  });

  it("caps stored history at 200 records, dropping the oldest", async () => {
    const memento = new FakeMemento();
    const seeded = Array.from({ length: 200 }, (_, index) => ({ id: `r${index}`, role: "owner" as const, text: `t${index}`, createdAt: index }));
    await memento.update("scce.chat.history.v1", seeded);
    const { provider } = providerWith(clientWith(vi.fn(async () => ANSWER)), memento);
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "send", text: "new question" });
    const history = memento.get<ChatSessionRecord[]>("scce.chat.history.v1", [])!;
    expect(history).toHaveLength(200);
    expect(history[0]?.text).toBe("t2");
    expect(history.at(-1)?.role).toBe("assistant");
  });

  it("routes codingRequest messages to the coding-request command with the text", async () => {
    const { provider } = providerWith(clientWith(vi.fn()));
    const fake = fakeWebviewView();
    provider.resolveWebviewView(fake.view);
    await fake.send({ type: "codingRequest", text: "fix the parser" });
    expect(__vscodeStub.state.executedCommands).toEqual([{ command: "scce.workspace.codingRequest", args: ["fix the parser"] }]);
  });
});
