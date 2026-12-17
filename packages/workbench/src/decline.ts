// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/** Workbench rendering of a decline: human message first, typed reason kept. */
export interface DeclineView {
  reasonId: string;
  message: string;
  hint?: string;
  evidenceCount?: number;
}

const MESSAGES: Record<string, { message: string; hint?: string }> = {
  "withheld.no_admitted_evidence": {
    message: "I don't have admitted evidence to answer that yet.",
    hint: "Teach me a source on this topic in Sources / Learning, or rephrase using terms from material I have already learned."
  },
  "withheld.surface_refused": {
    message: "I found relevant evidence, but I couldn't build a supported answer from it.",
    hint: "Narrowing the question, or adding a source that states the answer directly, may let me answer."
  }
};

/**
 * Resolve a decline from whatever the transport carried: the server's
 * rendered `decline` view when present, otherwise the typed `detail` record
 * (browser-brain turns never pass through the server renderer).
 */
export function declineView(decline: unknown, detail?: unknown): DeclineView | undefined {
  const carried = record(decline);
  if (carried && typeof carried.reasonId === "string" && typeof carried.message === "string") {
    return {
      reasonId: carried.reasonId,
      message: carried.message,
      ...(typeof carried.hint === "string" ? { hint: carried.hint } : {}),
      ...(typeof carried.evidenceCount === "number" ? { evidenceCount: carried.evidenceCount } : {})
    };
  }
  const typed = record(detail) ?? record(record(detail)?.detail);
  const reasonId = typeof typed?.reasonId === "string" ? typed.reasonId : "";
  if (!reasonId) return undefined;
  if (typed?.schema !== "scce.runtime.withheld_surface.v1"
    && !(typed?.schema === "scce.program.response_readiness.v1" && typed?.status === "not_ready")) return undefined;
  const known = MESSAGES[reasonId];
  const tail = reasonId.split(".").filter(Boolean).at(-1) ?? reasonId;
  return {
    reasonId,
    message: known?.message ?? `I can't answer that yet (${tail.replaceAll("_", " ")}).`,
    ...(known?.hint ? { hint: known.hint } : {}),
    ...(typeof typed?.evidenceCount === "number" ? { evidenceCount: typed.evidenceCount } : {})
  };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
