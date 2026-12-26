// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash, randomUUID } from "node:crypto";

/**
 * Per-thread conversation identity for the native chat participant.
 *
 * The server keys dialogue state by session/conversation id, so every
 * thread must send its OWN id: the constant "vscode.chat-participant"
 * this replaces landed every VS Code chat thread in one shared server
 * conversation, leaking dialogue state across threads.
 *
 * The Chat API (1.96) gives a participant no thread id -- only the
 * thread's history. Identity is therefore chained from the history
 * itself: a session is keyed by the fingerprint of the prompt sequence
 * that precedes the current request, and each resolved turn extends
 * the chain by registering the fingerprint that includes its prompt.
 * Same thread -> same chain -> same id across turns; a new thread
 * (empty history) always mints a new id.
 *
 * Known limit, forced by the API: two threads whose prompt sequences
 * are identical from the first prompt onward are indistinguishable
 * from history contents alone; the first thread keeps the chain and a
 * twin thread's later turns can chain onto it. Distinct first prompts
 * never collide.
 */
export class ChatParticipantSessionRegistry {
  private readonly chains = new Map<string, string>();
  private readonly maxChains: number;

  constructor(maxChains = 128) {
    this.maxChains = Math.max(8, maxChains);
  }

  /**
   * Resolve the conversation id for one request.
   * @param historyPrompts prompts of the thread's prior request turns, in order
   * @param currentPrompt the prompt of the request being served
   */
  resolve(historyPrompts: readonly string[], currentPrompt: string): string {
    if (historyPrompts.length) {
      const existing = this.chains.get(fingerprint(historyPrompts));
      if (existing) {
        this.register(fingerprint([...historyPrompts, currentPrompt]), existing);
        return existing;
      }
      const minted = this.mint();
      this.register(fingerprint(historyPrompts), minted);
      this.register(fingerprint([...historyPrompts, currentPrompt]), minted);
      return minted;
    }
    const minted = this.mint();
    const firstKey = fingerprint([currentPrompt]);
    if (!this.chains.has(firstKey)) this.register(firstKey, minted);
    return minted;
  }

  private mint(): string {
    return `vscode.chat.${randomUUID()}`;
  }

  private register(key: string, id: string): void {
    this.chains.delete(key);
    this.chains.set(key, id);
    while (this.chains.size > this.maxChains) {
      const oldest = this.chains.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.chains.delete(oldest);
    }
  }
}

function fingerprint(prompts: readonly string[]): string {
  return createHash("sha256").update(JSON.stringify(prompts)).digest("hex");
}

/** The prompt sequence of a chat context history (request turns only). */
export function historyPromptsOf(history: readonly unknown[] | undefined): string[] {
  if (!Array.isArray(history)) return [];
  const prompts: string[] = [];
  for (const turn of history) {
    const prompt = (turn as { prompt?: unknown } | null)?.prompt;
    if (typeof prompt === "string") prompts.push(prompt);
  }
  return prompts;
}
