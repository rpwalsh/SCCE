// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * The workbench chat model: everything the conversational surface needs
 * that is not Relay task machinery.
 *
 * - Conversations are server-side sessions. Turn pairs persist on the
 *   daemon keyed by sessionId (and the dialogue layer treats
 *   conversationId as the same id), so a conversation is exactly a
 *   sessionId plus the history the daemon returns for it.
 * - The conversation LIST is a local registry: the daemon's conversation
 *   store can read one session's turns but exposes no session index, so
 *   the sidebar's titles and ordering live in this browser's storage.
 *   The registry is a cache of what this browser started -- never a
 *   second brain: every message shown comes from the daemon's history
 *   surface or from the live task stream.
 * - History reads go through GET /api/conversation/history, the surface
 *   added for exactly this (cross-surface thread continuation).
 */

export const WORKBENCH_TOKEN_PLACEHOLDER = "__SCCE_BEARER_TOKEN__";
export const CONVERSATIONS_STORAGE_KEY = "scce.workbench.conversations.v1";
export const HISTORY_SCHEMA = "scce.conversation_history.v1";
const MAX_CONVERSATIONS = 100;
const MAX_TITLE_CHARS = 80;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  turnIndex: number;
  createdAt: number;
}

export interface ConversationSummary {
  sessionId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const isRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

/** The daemon-injected bearer token from the served page's meta tag. */
export function discoverBearerToken(doc: { querySelector(selector: string): { getAttribute(name: string): string | null } | null }): string | undefined {
  const content = doc.querySelector('meta[name="scce-bearer-token"]')?.getAttribute("content")?.trim();
  return content && content !== WORKBENCH_TOKEN_PLACEHOLDER ? content : undefined;
}

export function newSessionId(randomId: () => string = () => crypto.randomUUID()): string {
  return `session_${randomId()}`;
}

export function titleFromText(text: string): string {
  const collapsed = text.replace(/\s+/gu, " ").trim();
  if (!collapsed) return "Untitled conversation";
  return collapsed.length > MAX_TITLE_CHARS ? collapsed.slice(0, MAX_TITLE_CHARS) : collapsed;
}

function validSummary(value: unknown): ConversationSummary | undefined {
  const row = isRecord(value);
  if (!row || typeof row.sessionId !== "string" || !row.sessionId || row.sessionId.length > 256
    || typeof row.title !== "string" || !Number.isFinite(row.createdAt) || !Number.isFinite(row.updatedAt)) return undefined;
  return { sessionId: row.sessionId, title: row.title, createdAt: Number(row.createdAt), updatedAt: Number(row.updatedAt) };
}

export class ConversationRegistry {
  #cache: ConversationSummary[] | undefined;
  readonly #now: () => number;
  constructor(readonly store: StorageLike, now: () => number = () => Date.now()) { this.#now = now; }

  #load(): ConversationSummary[] {
    if (this.#cache) return this.#cache;
    let parsed: unknown;
    try { parsed = JSON.parse(this.store.getItem(CONVERSATIONS_STORAGE_KEY) ?? "[]"); } catch { parsed = undefined; }
    const byId = new Map<string, ConversationSummary>();
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        const summary = validSummary(entry);
        if (summary && (!byId.has(summary.sessionId) || byId.get(summary.sessionId)!.updatedAt < summary.updatedAt)) byId.set(summary.sessionId, summary);
      }
    }
    this.#cache = [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CONVERSATIONS);
    return this.#cache;
  }

  #save() {
    try { this.store.setItem(CONVERSATIONS_STORAGE_KEY, JSON.stringify(this.#cache ?? [])); } catch { /* storage is a cache; the in-memory list stays authoritative for this page */ }
  }

  list(): ConversationSummary[] { return [...this.#load()]; }

  /** Record a conversation on its first submitted message; later messages only refresh its position. */
  record(sessionId: string, firstUserText: string): ConversationSummary {
    const entries = this.#load();
    const existing = entries.find(entry => entry.sessionId === sessionId);
    if (existing) { existing.updatedAt = this.#now(); entries.sort((a, b) => b.updatedAt - a.updatedAt); this.#save(); return existing; }
    const at = this.#now();
    const summary: ConversationSummary = { sessionId, title: titleFromText(firstUserText), createdAt: at, updatedAt: at };
    this.#cache = [summary, ...entries].slice(0, MAX_CONVERSATIONS);
    this.#save();
    return summary;
  }

  remove(sessionId: string): void {
    this.#cache = this.#load().filter(entry => entry.sessionId !== sessionId);
    this.#save();
  }
}

/**
 * Read one conversation's stored turns from the daemon and map them to
 * chat messages. Throws on any response that is not the history surface's
 * own shape: rendering a misread thread is worse than showing the error.
 */
export async function fetchConversationHistory(input: {
  baseUrl: string;
  sessionId: string;
  token?: string;
  limit?: number;
  fetch?: typeof fetch;
}): Promise<ChatMessage[]> {
  const fetcher = input.fetch ?? fetch;
  const url = `${input.baseUrl.replace(/\/+$/u, "")}/api/conversation/history?sessionId=${encodeURIComponent(input.sessionId)}&limit=${input.limit ?? 200}`;
  const response = await fetcher(url, {
    method: "GET",
    headers: { accept: "application/json", ...(input.token ? { authorization: `Bearer ${input.token}` } : {}) },
    credentials: "omit",
    redirect: "error"
  });
  if (!response.ok) throw new Error(`Conversation history returned HTTP ${response.status}`);
  const payload = isRecord(await response.json());
  if (!payload || payload.schema !== HISTORY_SCHEMA || !Array.isArray(payload.turns)) {
    throw new Error("Conversation history response did not match the expected schema");
  }
  const messages: ChatMessage[] = [];
  for (const raw of payload.turns) {
    const turn = isRecord(raw);
    if (!turn || typeof turn.text !== "string") continue;
    const role = turn.roleId === "session.role.owner" ? "user" : turn.roleId === "session.role.assistant" ? "assistant" : undefined;
    if (!role) continue;
    const turnIndex = typeof turn.turnIndex === "number" && Number.isFinite(turn.turnIndex) ? turn.turnIndex : messages.length;
    messages.push({
      id: typeof turn.id === "string" && turn.id ? turn.id : `turn-${turnIndex}`,
      role,
      text: turn.text,
      turnIndex,
      createdAt: typeof turn.createdAt === "number" && Number.isFinite(turn.createdAt) ? turn.createdAt : 0
    });
  }
  return messages.sort((a, b) => a.turnIndex - b.turnIndex);
}

/**
 * Whether a fetched history already contains the exchange a live task is
 * showing (the user's text followed by an assistant turn). The turn pair
 * is persisted as the task settles; until it lands, the live task stays
 * as the thread tail, and once it lands the history takes over -- this is
 * the check that hands off without ever rendering the exchange twice.
 */
export function historyIncludesExchange(messages: readonly ChatMessage[], userText: string): boolean {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role !== "user") continue;
    if (message.text !== userText) return false;
    return messages.slice(index + 1).some(later => later.role === "assistant");
  }
  return false;
}
