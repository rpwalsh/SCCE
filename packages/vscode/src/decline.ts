// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Extension rendering of a decline. The server may already carry a rendered
 * `decline` view; when it does not (older server, browser brain), the typed
 * reason id is rendered here. Either way the person reads words, and the
 * typed `reasonId` stays available for the details disclosure.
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
    hint: "Ingest the workspace or teach me a source on this topic, then ask again."
  },
  "withheld.surface_refused": {
    message: "I found relevant evidence, but I couldn't build a supported answer from it.",
    hint: "Narrowing the question, or pointing me at the file that states the answer, may let me answer."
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
