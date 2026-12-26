// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * A decline is an answer, not a transport failure. The kernel records *why* it
 * withheld speech as typed data (`reasonId` plus its basis); this module
 * transports that record to surfaces. It authors NO words: a decline's text
 * is whatever the brain itself realized and the turn carried (`message` on
 * the carried view), in the conversation's own trained language. When the
 * brain realized nothing, the view carries no message at all and surfaces
 * render the minimal structured signal -- the typed reason id -- instead of
 * a canned English paragraph (canned-text ban, Sarah 2026-12-19: every
 * utterance is realized by the Mouth from the brain's trained language, or
 * it is not spoken). The typed record itself is never rewritten: clients
 * still receive `detail` exactly as the kernel produced it.
 */
export const DECLINE_SCHEMA = "scce.decline.v1" as const;

export interface DeclineView {
  schema: typeof DECLINE_SCHEMA;
  /** Typed reason, preserved verbatim for programmatic handling. */
  reasonId: string;
  /** Words the brain itself realized for this decline, when it realized any. Never authored here. */
  message?: string;
  /** A next step the CALLER supplied as data, when there is one. Never authored here. */
  hint?: string;
  evidenceCount?: number;
}

/** The structured view for any typed reason id: reason and basis only, no fabricated words. */
export function declineViewForReason(reasonId: string, detail?: Record<string, unknown>, hintOverrides?: Readonly<Record<string, string>>): DeclineView {
  return {
    schema: DECLINE_SCHEMA,
    reasonId,
    ...(hintOverrides?.[reasonId] ? { hint: hintOverrides[reasonId] } : {}),
    ...(typeof detail?.evidenceCount === "number" ? { evidenceCount: detail.evidenceCount } : {})
  };
}

/**
 * The decline view for a typed detail record (withheld surface or program
 * readiness), or undefined when the detail is not a decline at all. A detail
 * that already carries a server-rendered `decline` is returned as-is.
 */
export function declineViewFromDetail(detail: unknown, hintOverrides?: Readonly<Record<string, string>>): DeclineView | undefined {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return undefined;
  const record = detail as Record<string, unknown>;
  const carried = record.decline;
  if (carried && typeof carried === "object" && !Array.isArray(carried)) {
    const view = carried as Record<string, unknown>;
    if (view.schema === DECLINE_SCHEMA && typeof view.reasonId === "string" && typeof view.message === "string") {
      return view as unknown as DeclineView;
    }
  }
  const reasonId = typeof record.reasonId === "string" ? record.reasonId : "";
  if (!reasonId) return undefined;
  const isWithheld = record.schema === "scce.runtime.withheld_surface.v1";
  const isProgramReadiness = record.schema === "scce.program.response_readiness.v1" && record.status === "not_ready";
  if (!isWithheld && !isProgramReadiness) return undefined;
  return declineViewForReason(reasonId, record, hintOverrides);
}

/**
 * Resolve a decline from whatever a transport carried: a brain-realized
 * `decline` view when present, otherwise the typed detail record (CLI and
 * browser-brain turns never pass through the server renderer). This module
 * transports views; it never authors their words.
 */
export function declineView(
  carriedOrDetail: unknown,
  detail?: unknown,
  hintOverrides?: Readonly<Record<string, string>>
): DeclineView | undefined {
  const carried = record(carriedOrDetail);
  if (carried && typeof carried.reasonId === "string" && typeof carried.message === "string" && carried.message) {
    return {
      schema: DECLINE_SCHEMA,
      reasonId: carried.reasonId,
      message: carried.message,
      ...(typeof carried.hint === "string" ? { hint: carried.hint } : {}),
      ...(typeof carried.evidenceCount === "number" ? { evidenceCount: carried.evidenceCount } : {})
    };
  }
  const fromDetail = declineViewFromDetail(carriedOrDetail, hintOverrides)
    ?? declineViewFromDetail(detail, hintOverrides)
    ?? declineViewFromDetail(record(detail)?.detail, hintOverrides);
  if (fromDetail) return fromDetail;
  // A bare typed record with a reason id but no recognized schema still
  // resolves (the CLI's withheld record shape) -- to the structured view.
  const reasonId = typeof carried?.reasonId === "string" ? carried.reasonId : "";
  return reasonId ? declineViewForReason(reasonId, carried, hintOverrides) : undefined;
}

/** Decline view for a known reason id, preferring a carried rendered view. */
export function declineViewFor(
  reasonId: string,
  carried?: unknown,
  detail?: Record<string, unknown>,
  hintOverrides?: Readonly<Record<string, string>>
): DeclineView {
  const view = record(carried);
  if (view && typeof view.message === "string" && view.message) {
    return {
      schema: DECLINE_SCHEMA,
      reasonId,
      message: view.message,
      ...(typeof view.hint === "string" ? { hint: view.hint } : {}),
      ...(typeof view.evidenceCount === "number" ? { evidenceCount: view.evidenceCount } : {})
    };
  }
  return declineViewForReason(reasonId, detail, hintOverrides);
}

/** Terminal lines for a decline: the brain's realized words when it produced any, the typed reason always. */
export function renderDecline(view: DeclineView): string {
  return [...(view.message ? [view.message] : []), ...(view.hint ? [view.hint] : []), `(declined: ${view.reasonId})`].join("\n");
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}
