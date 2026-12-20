// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_PARTICIPANT_ID, registerChatParticipant } from "../chat-participant.js";
import { ChatParticipantSessionRegistry, historyPromptsOf } from "../chat-session-registry.js";
import type { ScceClient } from "../client.js";
import { __vscodeStub } from "./fixtures/vscode-stub.js";

describe("ChatParticipantSessionRegistry", () => {
  it("keeps one id for a thread across its turns", () => {
    const registry = new ChatParticipantSessionRegistry();
    const id = registry.resolve([], "first question");
    expect(registry.resolve(["first question"], "second question")).toBe(id);
    expect(registry.resolve(["first question", "second question"], "third question")).toBe(id);
  });

  it("mints a different id for a new thread", () => {
    const registry = new ChatParticipantSessionRegistry();
    const a = registry.resolve([], "thread a opens");
    const b = registry.resolve([], "thread b opens");
    expect(b).not.toBe(a);
    expect(a).toMatch(/^vscode\.chat\./);
    expect(b).toMatch(/^vscode\.chat\./);
  });

  it("interleaved threads keep their own ids", () => {
    const registry = new ChatParticipantSessionRegistry();
    const a1 = registry.resolve([], "alpha one");
    const b1 = registry.resolve([], "beta one");
    expect(registry.resolve(["alpha one"], "alpha two")).toBe(a1);
    expect(registry.resolve(["beta one"], "beta two")).toBe(b1);
    expect(registry.resolve(["alpha one", "alpha two"], "alpha three")).toBe(a1);
    expect(registry.resolve(["beta one", "beta two"], "beta three")).toBe(b1);
  });

  it("an unknown history (extension reload mid-thread) mints once, then chains", () => {
    const registry = new ChatParticipantSessionRegistry();
    const id = registry.resolve(["earlier", "turns"], "next");
    expect(registry.resolve(["earlier", "turns", "next"], "after")).toBe(id);
  });

  it("never reissues the shared constant the old code sent", () => {
    const registry = new ChatParticipantSessionRegistry();
    for (const prompt of ["a", "b", "c"]) expect(registry.resolve([], prompt)).not.toBe("vscode.chat-participant");
  });

  it("historyPromptsOf extracts request prompts and tolerates junk", () => {
    expect(historyPromptsOf([{ prompt: "one" }, { response: [] }, { prompt: "two" }, null, 42])).toEqual(["one", "two"]);
    expect(historyPromptsOf(undefined)).toEqual([]);
    expect(historyPromptsOf("nope" as never)).toEqual([]);
  });
});

describe("two chat threads cannot see each other's dialogue state (integration)", () => {
  beforeEach(() => __vscodeStub.reset());

  it("threads land in separate server conversations, stable per thread", async () => {
    // A fake of the server contract: dialogue state keyed by conversation id
    // (the client sends conversationId = sessionId), each turn appended to
    // its own conversation only.
    const conversations = new Map<string, string[]>();
    const calls: Array<{ sessionId: string; text: string }> = [];
    const streamTurn = vi.fn(async (input: { text: string; sessionId: string }) => {
      calls.push({ sessionId: input.sessionId, text: input.text });
      const prior = conversations.get(input.sessionId) ?? [];
      const answer = prior.length ? `prior: ${prior.join(" | ")}` : "no prior turns";
      conversations.set(input.sessionId, [...prior, input.text]);
      return { answer, evidence: [] };
    });
    registerChatParticipant(async () => ({ streamTurn } as unknown as ScceClient), { appendLine: () => {} } as never);
    const handler = __vscodeStub.state.chatHandlers.get(CHAT_PARTICIPANT_ID) as unknown as (
      request: { prompt: string }, context: unknown, stream: never, token: never) => Promise<unknown>;
    const stream = { markdown: () => {}, progress: () => {} } as never;
    const token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose: () => {} }) } as never;
    const ask = (prompt: string, historyPrompts: string[]) =>
      handler({ prompt }, { history: historyPrompts.map(promptText => ({ prompt: promptText })) }, stream, token);

    await ask("alpha secret topic", []);
    await ask("beta unrelated topic", []);
    await ask("follow up on alpha", ["alpha secret topic"]);
    await ask("follow up on beta", ["beta unrelated topic"]);

    expect(calls).toHaveLength(4);
    const [a1, b1, a2, b2] = calls as unknown as [{ sessionId: string }, { sessionId: string }, { sessionId: string }, { sessionId: string }];
    expect(a1.sessionId).not.toBe(b1.sessionId);
    expect(a2.sessionId).toBe(a1.sessionId);
    expect(b2.sessionId).toBe(b1.sessionId);
    // The state itself: each conversation holds only its own thread's turns.
    expect(conversations.get(a1.sessionId)).toEqual(["alpha secret topic", "follow up on alpha"]);
    expect(conversations.get(b1.sessionId)).toEqual(["beta unrelated topic", "follow up on beta"]);
    expect([...conversations.values()].flat()).toHaveLength(4);
  });
});
