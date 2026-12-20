// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_PARTICIPANT_ID, registerChatParticipant } from "../chat-participant.js";
import { ScceWithheldTurnError, type ScceClient } from "../client.js";
import { __vscodeStub } from "./fixtures/vscode-stub.js";

interface RecordedStream { markdown: string[]; progress: string[] }

function fakeStream(): { stream: never; recorded: RecordedStream } {
  const recorded: RecordedStream = { markdown: [], progress: [] };
  const stream = {
    markdown: (value: string) => { recorded.markdown.push(value); },
    progress: (value: string) => { recorded.progress.push(value); }
  };
  return { stream: stream as never, recorded };
}

function fakeToken(): { token: never; cancel: () => void } {
  let listener: (() => void) | undefined;
  const token = {
    isCancellationRequested: false,
    onCancellationRequested: (callback: () => void) => {
      listener = callback;
      return { dispose: () => { listener = undefined; } };
    }
  };
  return { token: token as never, cancel: () => listener?.() };
}

function fakeOutput(): { output: never; lines: string[] } {
  const lines: string[] = [];
  return { output: { appendLine: (value: string) => { lines.push(value); } } as never, lines };
}

type Handler = (request: { prompt: string }, context: unknown, stream: never, token: never) => Promise<unknown>;

function registeredHandler(client: () => Promise<ScceClient>): { handler: Handler; output: { lines: string[] } } {
  const output = fakeOutput();
  registerChatParticipant(client, output.output);
  const handler = __vscodeStub.state.chatHandlers.get(CHAT_PARTICIPANT_ID) as unknown as Handler;
  expect(handler).toBeTypeOf("function");
  return { handler, output };
}

function clientWith(streamTurn: ScceClient["streamTurn"]): () => Promise<ScceClient> {
  return async () => ({ streamTurn } as unknown as ScceClient);
}

describe("registerChatParticipant", () => {
  beforeEach(() => __vscodeStub.reset());

  it("registers under the manifest chat participant id", () => {
    registeredHandler(clientWith(vi.fn()));
    expect(__vscodeStub.state.chatHandlers.has("scce.chat")).toBe(true);
  });

  it("answers an empty prompt with guidance and never calls the client", async () => {
    const streamTurn = vi.fn();
    const { handler } = registeredHandler(clientWith(streamTurn));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "   " }, {}, stream, fakeToken().token);
    expect(recorded.markdown).toEqual(["Ask me about the workspace or anything the local brain has learned."]);
    expect(streamTurn).not.toHaveBeenCalled();
  });

  it("streams the answer and appends a pluralized evidence count", async () => {
    const streamTurn = vi.fn(async (_input: unknown, onFrame: (frame: { phase?: string }) => void) => {
      onFrame({ phase: "retrieving" });
      return { answer: "A creator is a person who creates something.", evidence: [{ id: "a" }, { id: "b" }] };
    });
    const { handler } = registeredHandler(clientWith(streamTurn as never));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "What is a creator?" }, {}, stream, fakeToken().token);
    expect(recorded.progress).toContain("retrieving");
    expect(recorded.markdown[0]).toBe("A creator is a person who creates something.");
    expect(recorded.markdown[1]).toContain("Evidence admitted: 2 spans.");
    expect(streamTurn).toHaveBeenCalledWith(
      { text: "What is a creator?", sessionId: expect.stringMatching(/^vscode\.chat\./) },
      expect.any(Function),
      expect.any(AbortSignal)
    );
  });

  it("uses the singular for exactly one evidence span and no line for none", async () => {
    const one = registeredHandler(clientWith(vi.fn(async () => ({ answer: "Yes.", evidence: [{ id: "a" }] })) as never));
    const first = fakeStream();
    await one.handler({ prompt: "q" }, {}, first.stream, fakeToken().token);
    expect(first.recorded.markdown[1]).toContain("Evidence admitted: 1 span.");

    __vscodeStub.reset();
    const none = registeredHandler(clientWith(vi.fn(async () => ({ answer: "Yes.", evidence: [] })) as never));
    const second = fakeStream();
    await none.handler({ prompt: "q" }, {}, second.stream, fakeToken().token);
    expect(second.recorded.markdown).toEqual(["Yes."]);
  });

  it("renders an honest placeholder when the engine returns no answer text", async () => {
    const { handler } = registeredHandler(clientWith(vi.fn(async () => ({ answer: "  ", evidence: [] })) as never));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "q" }, {}, stream, fakeToken().token);
    expect(recorded.markdown).toEqual(["The engine returned no answer surface for that request."]);
  });

  it("renders a withheld turn as a decline with its typed reason, not as an error", async () => {
    const withheld = { schema: "scce.runtime.withheld_surface.v1", reasonId: "withheld.no_admitted_evidence" };
    const streamTurn = vi.fn(async () => { throw new ScceWithheldTurnError(422, "withheld", withheld); });
    const { handler, output } = registeredHandler(clientWith(streamTurn as never));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "q" }, {}, stream, fakeToken().token);
    const joined = recorded.markdown.join("\n");
    // No canned words (canned-text ban): the decline renders as the minimal
    // structured signal plus the typed reason line.
    expect(joined).toContain("(declined: withheld.no_admitted_evidence)");
    expect(joined).toContain("Declined: `withheld.no_admitted_evidence`");
    expect(joined).not.toContain("could not complete that request");
    expect(output.lines.some(line => line.includes("withheld withheld.no_admitted_evidence"))).toBe(true);
  });

  it("renders a generic failure with the server/token guidance and logs it", async () => {
    const streamTurn = vi.fn(async () => { throw new Error("connect ECONNREFUSED"); });
    const { handler, output } = registeredHandler(clientWith(streamTurn as never));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "q" }, {}, stream, fakeToken().token);
    const joined = recorded.markdown.join("\n");
    expect(joined).toContain("SCCE could not complete that request: connect ECONNREFUSED");
    expect(joined).toContain("Set Local Server Token");
    expect(output.lines).toEqual(["[chat-participant] connect ECONNREFUSED"]);
  });

  it("stays silent when the request is cancelled mid-flight", async () => {
    const { token, cancel } = fakeToken();
    const streamTurn = vi.fn(async (_input: unknown, _onFrame: unknown, signal: AbortSignal) => {
      cancel();
      expect(signal.aborted).toBe(true);
      throw new Error("aborted");
    });
    const { handler } = registeredHandler(clientWith(streamTurn as never));
    const { stream, recorded } = fakeStream();
    await handler({ prompt: "q" }, {}, stream, token);
    expect(recorded.markdown).toEqual([]);
  });
});
