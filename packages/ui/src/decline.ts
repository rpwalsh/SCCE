// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Legacy-surface rendering of a decline. Kept out of workbench-model.ts and
 * index.ts, which the authored-surface test holds to typed ids only: words a
 * person reads live in a decline module per surface, never in the kernel.
 */
export interface DeclineView {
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

export function declineViewFor(reasonId: string, carried?: unknown, detail?: Record<string, unknown>): DeclineView {
  const view = carried && typeof carried === "object" && !Array.isArray(carried)
    ? carried as Record<string, unknown> : undefined;
  if (view && typeof view.message === "string" && view.message) {
    return {
      reasonId,
      message: view.message,
      ...(typeof view.hint === "string" ? { hint: view.hint } : {}),
      ...(typeof view.evidenceCount === "number" ? { evidenceCount: view.evidenceCount } : {})
    };
  }
  const known = MESSAGES[reasonId];
  const tail = reasonId.split(".").filter(Boolean).at(-1) ?? reasonId;
  return {
    reasonId,
    message: known?.message ?? `I can't answer that yet (${tail.replaceAll("_", " ")}).`,
    ...(known?.hint ? { hint: known.hint } : {}),
    ...(typeof detail?.evidenceCount === "number" ? { evidenceCount: detail.evidenceCount } : {})
  };
}
