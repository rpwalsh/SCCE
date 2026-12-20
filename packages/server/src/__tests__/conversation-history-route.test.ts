// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createServer, type IncomingMessage } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import type { ConversationTurnRecord } from "@scce/kernel";
import { handleRequest, type ApiContext } from "../routes.js";
import { assertAuthorizedRequest } from "../http-auth.js";
import { ROUTES } from "../route-manifest.js";
import { openApiFromRoutes } from "../openapi.js";

// GET /api/conversation/history: the read side of the conversation store.
// Turn pairs were write-only from outside the server until this route, so a
// thread started in one surface could not be reopened in another. The
// in-memory store below mirrors the Postgres listTurns contract exactly:
// filter by session, turn_index descending, limit, then reversed into
// ascending turn order.

const servers: ReturnType<typeof createServer>[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

function turn(sessionId: string, turnIndex: number, roleId: string, text: string): ConversationTurnRecord {
  return {
    id: `conversation_turn_${sessionId}_${turnIndex}`,
    sessionId,
    episodeId: `episode_${sessionId}_${turnIndex}` as ConversationTurnRecord["episodeId"],
    turnIndex,
    roleId,
    text,
    evidenceIds: [],
    metadata: { schema: "scce.conversation_turn.owner.v1", metadata: {} },
    createdAt: 1_700_000_000_000 + turnIndex
  };
}

function conversationStore(seed: ConversationTurnRecord[]) {
  const rows = [...seed];
  return {
    putTurn: async (record: ConversationTurnRecord) => { rows.push(record); },
    listTurns: async (query: { sessionId: string; beforeTurnIndex?: number; limit?: number }) => rows
      .filter(row => row.sessionId === query.sessionId && (query.beforeTurnIndex === undefined || row.turnIndex < query.beforeTurnIndex))
      .sort((a, b) => b.turnIndex - a.turnIndex || String(b.id).localeCompare(String(a.id)))
      .slice(0, query.limit ?? 24)
      .reverse()
      .map(row => structuredClone(row))
  };
}

async function startFixture(seed: ConversationTurnRecord[]): Promise<string> {
  const context = {
    runtime: { storage: { conversation: conversationStore(seed) } },
    config: { server: { url: "http://127.0.0.1:0" }, security: {} },
    startupReadiness: { snapshot: () => ({ phase: "ready" as const, complete: true }) }
  } as unknown as ApiContext;
  const server = createServer((request, response) => { void handleRequest(request, response, context); });
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fixture server has no TCP address");
  return `http://127.0.0.1:${address.port}`;
}

async function get(url: string, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${url}${path}`);
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

const pair = (sessionId: string, index: number): ConversationTurnRecord[] => [
  turn(sessionId, index * 2, "session.role.owner", `question ${index}`),
  turn(sessionId, index * 2 + 1, "session.role.assistant", `answer ${index}`)
];

describe("GET /api/conversation/history", () => {
  it("returns the session's turns in ascending turn order with the history schema", async () => {
    const url = await startFixture([...pair("session-a", 0), ...pair("session-a", 1), ...pair("session-b", 0)]);
    const { status, body } = await get(url, "/api/conversation/history?sessionId=session-a");
    expect(status).toBe(200);
    expect(body.schema).toBe("scce.conversation_history.v1");
    expect(body.sessionId).toBe("session-a");
    expect(body.count).toBe(4);
    const turns = body.turns as Array<Record<string, unknown>>;
    expect(turns.map(row => row.turnIndex)).toEqual([0, 1, 2, 3]);
    expect(turns.map(row => row.text)).toEqual(["question 0", "answer 0", "question 1", "answer 1"]);
    expect(turns.map(row => row.roleId)).toEqual(["session.role.owner", "session.role.assistant", "session.role.owner", "session.role.assistant"]);
    expect(turns.every(row => row.sessionId === "session-a")).toBe(true);
  });

  it("returns an empty history, not an error, for a session with no stored turns", async () => {
    const url = await startFixture([]);
    const { status, body } = await get(url, "/api/conversation/history?sessionId=session-new");
    expect(status).toBe(200);
    expect(body.count).toBe(0);
    expect(body.turns).toEqual([]);
  });

  it("rejects a request naming no session", async () => {
    const url = await startFixture([]);
    const { status, body } = await get(url, "/api/conversation/history");
    expect(status).toBe(400);
    expect(String(body.error)).toContain("sessionId is required");
  });

  it("rejects an over-long session id, matching the turn path's bound", async () => {
    const url = await startFixture([]);
    const { status } = await get(url, `/api/conversation/history?sessionId=${"s".repeat(257)}`);
    expect(status).toBe(400);
  });

  it("accepts conversationId as the alias the dialogue layer already uses, with sessionId taking precedence", async () => {
    const url = await startFixture([...pair("session-a", 0), ...pair("session-b", 0)]);
    const byConversation = await get(url, "/api/conversation/history?conversationId=session-b");
    expect(byConversation.status).toBe(200);
    expect(byConversation.body.sessionId).toBe("session-b");
    expect(byConversation.body.count).toBe(2);
    const both = await get(url, "/api/conversation/history?sessionId=session-a&conversationId=session-b");
    expect(both.body.sessionId).toBe("session-a");
    expect(both.body.count).toBe(2);
    expect((both.body.turns as Array<Record<string, unknown>>).every(row => row.sessionId === "session-a")).toBe(true);
  });

  it("limit returns the most recent turns in ascending order and clamps into range", async () => {
    const seed = [0, 1, 2, 3, 4, 5].map(index => turn("session-a", index, "session.role.owner", `turn ${index}`));
    const url = await startFixture(seed);
    const limited = await get(url, "/api/conversation/history?sessionId=session-a&limit=2");
    expect((limited.body.turns as Array<Record<string, unknown>>).map(row => row.turnIndex)).toEqual([4, 5]);
    const clampedLow = await get(url, "/api/conversation/history?sessionId=session-a&limit=0");
    expect((clampedLow.body.turns as Array<Record<string, unknown>>).map(row => row.turnIndex)).toEqual([5]);
    const lenient = await get(url, "/api/conversation/history?sessionId=session-a&limit=abc");
    expect(lenient.status).toBe(200);
    expect(lenient.body.count).toBe(6);
  });

  it("beforeTurnIndex pages backwards over the stored window", async () => {
    const seed = [0, 1, 2, 3, 4, 5].map(index => turn("session-a", index, "session.role.owner", `turn ${index}`));
    const url = await startFixture(seed);
    const page = await get(url, "/api/conversation/history?sessionId=session-a&beforeTurnIndex=4");
    expect((page.body.turns as Array<Record<string, unknown>>).map(row => row.turnIndex)).toEqual([0, 1, 2, 3]);
    const pageLimited = await get(url, "/api/conversation/history?sessionId=session-a&beforeTurnIndex=4&limit=2");
    expect((pageLimited.body.turns as Array<Record<string, unknown>>).map(row => row.turnIndex)).toEqual([2, 3]);
  });

  it("rejects a malformed beforeTurnIndex instead of silently returning the wrong window", async () => {
    const url = await startFixture([]);
    expect((await get(url, "/api/conversation/history?sessionId=session-a&beforeTurnIndex=-1")).status).toBe(400);
    expect((await get(url, "/api/conversation/history?sessionId=session-a&beforeTurnIndex=2.5")).status).toBe(400);
    expect((await get(url, "/api/conversation/history?sessionId=session-a&beforeTurnIndex=abc")).status).toBe(400);
  });

  it("is declared in the manifest as a non-mutating database read and reaches the OpenAPI document", () => {
    expect(ROUTES).toContainEqual({ method: "GET", path: "/api/conversation/history", label: "conversation history for a session", mutates: false, requiresDb: true });
    const doc = openApiFromRoutes(ROUTES, "http://127.0.0.1:3873") as { paths: Record<string, unknown> };
    expect(doc.paths["/api/conversation/history"]).toBeDefined();
  });

  it("keeps the sensitive-read auth posture: bearer required off-loopback, loopback admitted", () => {
    const context = { config: { server: { url: "http://127.0.0.1:3873" }, security: { apiBearerToken: "history-test-token" } } } as never;
    const url = new URL("http://127.0.0.1:3873/api/conversation/history?sessionId=session-a");
    const remote = { headers: {}, socket: { remoteAddress: "203.0.113.9" }, method: "GET" } as unknown as IncomingMessage;
    expect(() => assertAuthorizedRequest(remote, url, context)).toThrowError(/authentication required/);
    const remoteAuthed = { headers: { authorization: "Bearer history-test-token" }, socket: { remoteAddress: "203.0.113.9" }, method: "GET" } as unknown as IncomingMessage;
    expect(() => assertAuthorizedRequest(remoteAuthed, url, context)).not.toThrow();
    const local = { headers: {}, socket: { remoteAddress: "127.0.0.1" }, method: "GET" } as unknown as IncomingMessage;
    expect(() => assertAuthorizedRequest(local, url, context)).not.toThrow();
  });
});
