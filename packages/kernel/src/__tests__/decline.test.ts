// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Canned-text ban (Sarah, 2026-12-19): every utterance is realized by the
// Mouth from the brain's trained language, or it is not spoken. The decline
// transport authors no words: a view carries a message only when the brain
// itself realized one and the turn carried it. These tests pin that
// contract, including that the same reason realized in two different
// trained languages passes through verbatim and differs -- the transport
// never substitutes its own English.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { declineView, declineViewForReason, declineViewFromDetail, renderDecline } from "../decline.js";

const REASON = "withheld.no_admitted_evidence";

describe("decline transport authors no words", () => {
  it("a withheld detail yields a structured view with no message and no hint", () => {
    const view = declineViewFromDetail({
      schema: "scce.runtime.withheld_surface.v1", reasonId: REASON, evidenceCount: 0
    });
    expect(view).toMatchObject({ schema: "scce.decline.v1", reasonId: REASON, evidenceCount: 0 });
    expect(view?.message).toBeUndefined();
    expect(view?.hint).toBeUndefined();
  });

  it("every formerly-canned reason id resolves wordless", () => {
    for (const reasonId of [
      "withheld.no_admitted_evidence", "withheld.surface_refused", "withheld.program_candidate_unverified",
      "program.readiness.unsupported_language", "program.readiness.no_program", "program.readiness.behavior_contract_missing",
      "program.readiness.behavior_contract_not_bound_to_test", "program.readiness.build_test_not_run",
      "program.readiness.build_test_not_passed", "program.readiness.artifact_set_mismatch",
      "program.readiness.task_effects_failed", "program.readiness.task_effects_incomplete",
      "program.readiness.task_artifacts_unbound", "withheld.some_future_reason"
    ]) {
      const view = declineViewForReason(reasonId, { languageId: "rust" });
      expect(view.message, reasonId).toBeUndefined();
      expect(view.hint, reasonId).toBeUndefined();
      expect(view.reasonId, reasonId).toBe(reasonId);
    }
  });

  it("renderDecline of a wordless view is exactly the minimal structured signal", () => {
    expect(renderDecline(declineViewForReason(REASON))).toBe(`(declined: ${REASON})`);
    expect(renderDecline(declineViewForReason("withheld.surface_refused", { evidenceCount: 2 })))
      .toBe("(declined: withheld.surface_refused)");
  });

  it("the same reason realized in two trained languages passes through verbatim and differs", () => {
    // Two brains, two corpora: the realized boundary words differ because
    // the constructions differ. The transport must carry each verbatim.
    const realizedA = "No tengo evidencia admitida para eso todavia.";
    const realizedB = "Je n'ai pas encore de preuves admises pour cela.";
    const a = declineView({ schema: "scce.runtime.withheld_surface.v1", reasonId: REASON, decline: { schema: "scce.decline.v1", reasonId: REASON, message: realizedA } });
    const b = declineView({ schema: "scce.runtime.withheld_surface.v1", reasonId: REASON, decline: { schema: "scce.decline.v1", reasonId: REASON, message: realizedB } });
    expect(a?.message).toBe(realizedA);
    expect(b?.message).toBe(realizedB);
    expect(a?.message).not.toBe(b?.message);
    expect(renderDecline(a!)).toBe(`${realizedA}\n(declined: ${REASON})`);
    expect(renderDecline(b!)).toBe(`${realizedB}\n(declined: ${REASON})`);
  });

  it("a caller-supplied hint override is data and still travels; nothing else is added", () => {
    const view = declineViewForReason(REASON, undefined, { [REASON]: "caller hint" });
    expect(view.hint).toBe("caller hint");
    expect(view.message).toBeUndefined();
    expect(renderDecline(view)).toBe(`caller hint\n(declined: ${REASON})`);
  });

  it("non-decline detail still yields no view", () => {
    expect(declineViewFromDetail(undefined)).toBeUndefined();
    expect(declineViewFromDetail({ schema: "scce.other.v1", reasonId: REASON })).toBeUndefined();
    expect(declineView(undefined, undefined)).toBeUndefined();
  });
});

describe("guard: the banned canned literals stay out of the turn path", () => {
  const BANNED = [
    "I don't have admitted evidence to answer that yet.",
    "I found relevant evidence, but I couldn't build a supported answer from it.",
    "I can't answer that yet",
    "No evidence on this yet. To let SCCE search the web",
    "I will stay offline.",
    "Found material but have not learned it yet"
  ];
  const FILES = [
    "../decline.ts",
    "../../../vscode/src/decline.ts",
    "../../../cli/src/learning-commands.ts"
  ];
  for (const rel of FILES) {
    it(`${rel} contains none of the banned literals`, () => {
      const source = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
      for (const literal of BANNED) expect(source.includes(literal), `${rel} :: ${literal}`).toBe(false);
    });
  }
});
