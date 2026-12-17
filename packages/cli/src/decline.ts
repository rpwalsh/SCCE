// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * CLI rendering of a decline. The kernel records why it withheld speech as
 * typed data; the terminal surface turns that record into words, keeping the
 * typed `reasonId` visible for scripting. Mirrors the server's decline view
 * (packages/server/src/decline.ts) -- the CLI does not depend on the server
 * package, so the small message table lives in both surfaces.
 */
export interface DeclineView {
  schema: "scce.decline.v1";
  reasonId: string;
  message: string;
  hint?: string;
  evidenceCount?: number;
}

const MESSAGES: Record<string, { message: string; hint?: string }> = {
  "withheld.no_admitted_evidence": {
    message: "I don't have admitted evidence to answer that yet.",
    hint: "Teach me a source on this topic, or rephrase using terms from material I have already learned."
  },
  "withheld.surface_refused": {
    message: "I found relevant evidence, but I couldn't build a supported answer from it.",
    hint: "Narrowing the question, or adding a source that states the answer directly, may let me answer."
  }
};

export function declineView(detail: unknown): DeclineView | undefined {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return undefined;
  const record = detail as Record<string, unknown>;
  const carried = record.decline;
  if (carried && typeof carried === "object" && !Array.isArray(carried)) {
    const view = carried as Record<string, unknown>;
    if (view.schema === "scce.decline.v1" && typeof view.reasonId === "string" && typeof view.message === "string") {
      return view as unknown as DeclineView;
    }
  }
  const reasonId = typeof record.reasonId === "string" ? record.reasonId : "";
  if (!reasonId) return undefined;
  const known = MESSAGES[reasonId];
  const tail = reasonId.split(".").filter(Boolean).at(-1) ?? reasonId;
  return {
    schema: "scce.decline.v1",
    reasonId,
    message: known?.message ?? `I can't answer that yet (${tail.replaceAll("_", " ")}).`,
    ...(known?.hint ? { hint: known.hint } : {}),
    ...(typeof record.evidenceCount === "number" ? { evidenceCount: record.evidenceCount } : {})
  };
}

/** Terminal lines for a decline: the answer first, the typed reason last. */
export function renderDecline(view: DeclineView): string {
  return [view.message, ...(view.hint ? [view.hint] : []), `(declined: ${view.reasonId})`].join("\n");
}
