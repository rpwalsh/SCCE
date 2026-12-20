// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Extension transport of a decline (the extension ships standalone without
 * the kernel package, so this mirrors packages/kernel/src/decline.ts). It
 * authors NO words: a decline's text is whatever the brain itself realized
 * and the turn carried. When the brain realized nothing, the view carries
 * no message and surfaces render the minimal structured signal -- the
 * typed reason id -- instead of a canned English paragraph (canned-text
 * ban, Sarah 2026-12-19).
 */
export interface DeclineView {
  reasonId: string;
  /** Words the brain itself realized for this decline, when it realized any. Never authored here. */
  message?: string;
  hint?: string;
  evidenceCount?: number;
}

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
  return {
    reasonId,
    ...(typeof detail?.evidenceCount === "number" ? { evidenceCount: detail.evidenceCount } : {})
  };
}
