// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * A decline is an answer, not a transport failure. The kernel records *why* it
 * withheld speech as typed data (`reasonId` plus its basis); this module is the
 * server surface's rendering of that record into words a person can act on.
 * The typed record itself is never rewritten: clients still receive `detail`
 * exactly as the kernel produced it, with this view alongside it as `decline`.
 */
export const DECLINE_SCHEMA = "scce.decline.v1" as const;

export interface DeclineView {
  schema: typeof DECLINE_SCHEMA;
  /** Typed reason, preserved verbatim for programmatic handling. */
  reasonId: string;
  /** Human rendering of the decline, suitable as the assistant's reply. */
  message: string;
  /** What the person can do next, when there is a concrete next step. */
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
  },
  "withheld.program_candidate_unverified": {
    message: "I built a candidate program, but it has no behavior contract to verify against, so I won't present it as ready.",
    hint: "Give me example inputs with their expected outputs and I can verify the program against them."
  },
  "program.readiness.unsupported_language": {
    message: "I can't produce a verified program in that language yet.",
    hint: "Ask for a language with a registered emission and validation lane, or drop the program requirement."
  },
  "program.readiness.no_program": {
    message: "I couldn't construct a program that satisfies that request.",
    hint: "Stating the exact function signature and an example input/output pair usually unblocks construction."
  },
  "program.readiness.behavior_contract_missing": {
    message: "I built a candidate program, but it has no behavior contract to verify against, so I won't present it as ready.",
    hint: "Give me example inputs with their expected outputs and I can verify the program against them."
  },
  "program.readiness.behavior_contract_not_bound_to_test": {
    message: "I built a candidate program, but its behavior contract isn't bound to the test that ran, so I can't claim it is verified."
  },
  "program.readiness.build_test_not_run": {
    message: "I built a candidate program, but its build/test validation hasn't run, so I can't claim it is verified."
  },
  "program.readiness.build_test_not_passed": {
    message: "I built a candidate program, but it didn't pass its build/test validation, so I won't present it as ready."
  },
  "program.readiness.artifact_set_mismatch": {
    message: "The program artifacts don't match the verified set, so I won't present them as ready."
  },
  "program.readiness.task_effects_failed": {
    message: "The actions behind that program request failed, so there is no verified result to show."
  },
  "program.readiness.task_effects_incomplete": {
    message: "The actions behind that program request didn't all complete, so there is no verified result to show yet."
  },
  "program.readiness.task_artifacts_unbound": {
    message: "The program artifacts aren't bound to the completed actions, so I can't claim they are the verified result."
  }
};

/** Human rendering for any typed reason id, including ones this build does not know by name. */
export function declineViewForReason(reasonId: string, detail?: Record<string, unknown>): DeclineView {
  const known = MESSAGES[reasonId];
  const languageId = typeof detail?.languageId === "string" ? detail.languageId : undefined;
  const message = known
    ? (reasonId === "program.readiness.unsupported_language" && languageId
      ? `I can't produce a verified ${languageId} program yet.`
      : known.message)
    : `I can't answer that yet (${humanizeReasonId(reasonId)}).`;
  return {
    schema: DECLINE_SCHEMA,
    reasonId,
    message,
    ...(known?.hint ? { hint: known.hint } : {}),
    ...(typeof detail?.evidenceCount === "number" ? { evidenceCount: detail.evidenceCount } : {})
  };
}

/**
 * The decline view for a typed detail record (withheld surface or program
 * readiness), or undefined when the detail is not a decline at all. A detail
 * that already carries a server-rendered `decline` is returned as-is.
 */
export function declineViewFromDetail(detail: unknown): DeclineView | undefined {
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
  return declineViewForReason(reasonId, record);
}

function humanizeReasonId(reasonId: string): string {
  const tail = reasonId.split(".").filter(Boolean).at(-1) ?? reasonId;
  return tail.replaceAll("_", " ").trim() || "no admissible answer surface";
}
