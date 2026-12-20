// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  CONVERSATIONS_STORAGE_KEY, ConversationRegistry, WORKBENCH_TOKEN_PLACEHOLDER,
  discoverBearerToken, fetchConversationHistory, historyIncludesExchange, newSessionId, titleFromText,
  type ChatMessage
} from "./chat.js";

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    raw: (key: string) => values.get(key)
  };
}

describe("discoverBearerToken", () => {
  const doc = (content: string | null) => ({
    querySelector: (selector: string) => selector === 'meta[name="scce-bearer-token"]' && content !== null
      ? { getAttribute: (name: string) => name === "content" ? content : null }
      : null
  });
  it("returns the daemon-injected token", () => {
    expect(discoverBearerToken(doc("tok-abc"))).toBe("tok-abc");
  });
  it("treats the unreplaced placeholder as no token (page not served by the daemon)", () => {
    expect(discoverBearerToken(doc(WORKBENCH_TOKEN_PLACEHOLDER))).toBeUndefined();
  });
  it("treats an empty or missing meta as no token", () => {
    expect(discoverBearerToken(doc(""))).toBeUndefined();
    expect(discoverBearerToken(doc("   "))).toBeUndefined();
    expect(discoverBearerToken(doc(null))).toBeUndefined();
  });
});

describe("newSessionId and titleFromText", () => {
  it("builds session ids from the injected random source", () => {
    expect(newSessionId(() => "fixed-id")).toBe("session_fixed-id");
    expect(newSessionId()).toMatch(/^session_[0-9a-f-]{36}$/u);
  });
  it("derives a one-line title, collapsing whitespace and capping length", () => {
    expect(titleFromText("  hello\n\t world  ")).toBe("hello world");
    expect(titleFromText("x".repeat(200))).toHaveLength(80);
    expect(titleFromText("   ")).toBe("Untitled conversation");
    expect(titleFromText("")).toBe("Untitled conversation");
  });
});

describe("ConversationRegistry", () => {
  it("starts empty and records a conversation on its first message", () => {
    const store = memoryStore();
    let tick = 100;
    const registry = new ConversationRegistry(store, () => tick);
    expect(registry.list()).toEqual([]);
    const summary = registry.record("session_1", "  What is a creator? ");
    expect(summary).toEqual({ sessionId: "session_1", title: "What is a creator?", createdAt: 100, updatedAt: 100 });
    expect(registry.list()).toEqual([summary]);
    expect(JSON.parse(store.raw(CONVERSATIONS_STORAGE_KEY)!)).toEqual([summary]);
  });

  it("orders by most recent activity and keeps the original title on later messages", () => {
    const store = memoryStore();
    let tick = 0;
    const registry = new ConversationRegistry(store, () => ++tick);
    registry.record("session_1", "first topic");
    registry.record("session_2", "second topic");
    expect(registry.list().map(row => row.sessionId)).toEqual(["session_2", "session_1"]);
    const again = registry.record("session_1", "a follow-up that must not rename the thread");
    expect(again.title).toBe("first topic");
    expect(registry.list().map(row => row.sessionId)).toEqual(["session_1", "session_2"]);
  });

  it("removes a conversation", () => {
    const registry = new ConversationRegistry(memoryStore(), () => 1);
    registry.record("session_1", "one");
    registry.record("session_2", "two");
    registry.remove("session_1");
    expect(registry.list().map(row => row.sessionId)).toEqual(["session_2"]);
    registry.remove("session_missing");
    expect(registry.list()).toHaveLength(1);
  });

  it("survives malformed stored state instead of throwing", () => {
    expect(new ConversationRegistry(memoryStore({ [CONVERSATIONS_STORAGE_KEY]: "{not json" })).list()).toEqual([]);
    expect(new ConversationRegistry(memoryStore({ [CONVERSATIONS_STORAGE_KEY]: "{\"nope\":true}" })).list()).toEqual([]);
    const mixed = new ConversationRegistry(memoryStore({ [CONVERSATIONS_STORAGE_KEY]: JSON.stringify([
      { sessionId: "session_ok", title: "kept", createdAt: 1, updatedAt: 2 },
      { sessionId: 42, title: "bad id", createdAt: 1, updatedAt: 9 },
      { sessionId: "session_bad", title: "bad times", createdAt: "x", updatedAt: 9 },
      null, "junk"
    ]) }));
    expect(mixed.list()).toEqual([{ sessionId: "session_ok", title: "kept", createdAt: 1, updatedAt: 2 }]);
  });

  it("dedupes stored entries by session, keeping the most recently updated", () => {
    const registry = new ConversationRegistry(memoryStore({ [CONVERSATIONS_STORAGE_KEY]: JSON.stringify([
      { sessionId: "session_1", title: "old", createdAt: 1, updatedAt: 2 },
      { sessionId: "session_1", title: "new", createdAt: 1, updatedAt: 5 }
    ]) }));
    expect(registry.list()).toEqual([{ sessionId: "session_1", title: "new", createdAt: 1, updatedAt: 5 }]);
  });

  it("caps the registry at 100 conversations, dropping the least recent", () => {
    let tick = 0;
    const registry = new ConversationRegistry(memoryStore(), () => ++tick);
    for (let index = 0; index < 105; index++) registry.record(`session_${index}`, `topic ${index}`);
    const list = registry.list();
    expect(list).toHaveLength(100);
    expect(list[0]?.sessionId).toBe("session_104");
    expect(list.at(-1)?.sessionId).toBe("session_5");
  });

  it("keeps working in memory when storage writes fail", () => {
    const failing = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    const registry = new ConversationRegistry(failing, () => 7);
    expect(() => registry.record("session_1", "still works")).not.toThrow();
    expect(registry.list().map(row => row.sessionId)).toEqual(["session_1"]);
  });
});

const historyResponse = (turns: unknown[], init: { ok?: boolean; status?: number; schema?: string } = {}) => ({
  ok: init.ok ?? true,
  status: init.status ?? 200,
  json: async () => ({ schema: init.schema ?? "scce.conversation_history.v1", sessionId: "session_1", count: turns.length, turns })
}) as unknown as Response;

const storedTurn = (turnIndex: number, roleId: string, text: string) => ({
  id: `conversation_turn_${turnIndex}`, sessionId: "session_1", episodeId: "episode_1",
  turnIndex, roleId, text, evidenceIds: [], sourceVersionIds: [], createdAt: 1000 + turnIndex
});

describe("fetchConversationHistory", () => {
  it("requests the history surface for the session and sends the bearer token when present", async () => {
    const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fetcher = async (url: string, init?: RequestInit) => { calls.push({ url, init }); return historyResponse([]); };
    await fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873/", sessionId: "session_1", token: "tok", fetch: fetcher as typeof fetch });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("http://127.0.0.1:3873/api/conversation/history?sessionId=session_1&limit=200");
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("omits the authorization header when no token is known", async () => {
    const calls: Array<{ init: RequestInit | undefined }> = [];
    const fetcher = async (_url: string, init?: RequestInit) => { calls.push({ init }); return historyResponse([]); };
    await fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873", sessionId: "session_1", fetch: fetcher as typeof fetch });
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it("maps stored owner/assistant pairs to chat messages in turn order", async () => {
    const fetcher = async () => historyResponse([
      storedTurn(1, "session.role.assistant", "answer 0"),
      storedTurn(0, "session.role.owner", "question 0"),
      storedTurn(2, "session.role.owner", "question 1")
    ]);
    const messages = await fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873", sessionId: "session_1", fetch: fetcher as typeof fetch });
    expect(messages).toEqual([
      { id: "conversation_turn_0", role: "user", text: "question 0", turnIndex: 0, createdAt: 1000 },
      { id: "conversation_turn_1", role: "assistant", text: "answer 0", turnIndex: 1, createdAt: 1001 },
      { id: "conversation_turn_2", role: "user", text: "question 1", turnIndex: 2, createdAt: 1002 }
    ]);
  });

  it("skips turns with unknown roles or non-string text instead of rendering them wrong", async () => {
    const fetcher = async () => historyResponse([
      storedTurn(0, "session.role.system", "not a chat role"),
      { ...storedTurn(1, "session.role.owner", "x"), text: 42 },
      storedTurn(2, "session.role.assistant", "kept")
    ]);
    const messages = await fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873", sessionId: "session_1", fetch: fetcher as typeof fetch });
    expect(messages.map(row => row.text)).toEqual(["kept"]);
  });

  it("throws on a non-200 response and on a payload that is not the history schema", async () => {
    const failing = async () => historyResponse([], { ok: false, status: 503 });
    await expect(fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873", sessionId: "s", fetch: failing as typeof fetch }))
      .rejects.toThrow("Conversation history returned HTTP 503");
    const wrongSchema = async () => historyResponse([], { schema: "something.else" });
    await expect(fetchConversationHistory({ baseUrl: "http://127.0.0.1:3873", sessionId: "s", fetch: wrongSchema as typeof fetch }))
      .rejects.toThrow("did not match the expected schema");
  });
});

describe("historyIncludesExchange", () => {
  const message = (role: ChatMessage["role"], text: string, turnIndex: number): ChatMessage => ({ id: `m${turnIndex}`, role, text, turnIndex, createdAt: turnIndex });
  it("is true once the pair is persisted", () => {
    expect(historyIncludesExchange([message("user", "q", 0), message("assistant", "a", 1)], "q")).toBe(true);
  });
  it("is false while only the user turn is stored, and for a different latest question", () => {
    expect(historyIncludesExchange([message("user", "q", 0)], "q")).toBe(false);
    expect(historyIncludesExchange([message("user", "other", 0), message("assistant", "a", 1)], "q")).toBe(false);
    expect(historyIncludesExchange([], "q")).toBe(false);
  });
  it("matches the latest matching user turn, not an earlier identical one without its answer", () => {
    const thread = [message("user", "q", 0), message("assistant", "a", 1), message("user", "q", 2)];
    expect(historyIncludesExchange(thread, "q")).toBe(false);
    expect(historyIncludesExchange([...thread, message("assistant", "a2", 3)], "q")).toBe(true);
  });
});
