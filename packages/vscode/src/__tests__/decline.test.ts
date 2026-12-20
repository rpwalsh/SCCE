// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { declineViewFor } from "../decline.js";

describe("declineViewFor", () => {
  it("authors no words for a known decline when nothing is carried", () => {
    const view = declineViewFor("withheld.no_admitted_evidence");
    expect(view.reasonId).toBe("withheld.no_admitted_evidence");
    expect(view.message).toBeUndefined();
    expect(view.hint).toBeUndefined();
    expect(view.evidenceCount).toBeUndefined();
  });

  it("authors no words for the surface-refused decline either", () => {
    const view = declineViewFor("withheld.surface_refused");
    expect(view.message).toBeUndefined();
    expect(view.hint).toBeUndefined();
  });

  it("passes a brain-carried rendered view through verbatim", () => {
    const view = declineViewFor("withheld.no_admitted_evidence", {
      message: "Words the brain realized.",
      hint: "Carried hint.",
      evidenceCount: 3
    });
    expect(view.message).toBe("Words the brain realized.");
    expect(view.hint).toBe("Carried hint.");
    expect(view.evidenceCount).toBe(3);
    expect(view.reasonId).toBe("withheld.no_admitted_evidence");
  });

  it("drops a carried hint or evidence count of the wrong type instead of leaking it into the view", () => {
    const view = declineViewFor("withheld.surface_refused", { message: "Kept.", hint: 42, evidenceCount: "many" });
    expect(view.message).toBe("Kept.");
    expect(view.hint).toBeUndefined();
    expect(view.evidenceCount).toBeUndefined();
  });

  it("an unusable carried view yields the structured view, not a fabricated message", () => {
    for (const carried of [{ message: "" }, { message: 7 }, {}, null, undefined, "text", ["array"], 42]) {
      const view = declineViewFor("withheld.no_admitted_evidence", carried);
      expect(view.message).toBeUndefined();
      expect(view.reasonId).toBe("withheld.no_admitted_evidence");
    }
  });

  it("unknown reason ids stay structured: no humanized sentence is invented", () => {
    const view = declineViewFor("withheld.some_new_reason");
    expect(view.message).toBeUndefined();
    expect(view.hint).toBeUndefined();
    expect(declineViewFor("plain_reason").message).toBeUndefined();
    expect(declineViewFor("withheld.").message).toBeUndefined();
  });

  it("takes the evidence count from detail when nothing is carried", () => {
    const view = declineViewFor("withheld.surface_refused", undefined, { evidenceCount: 5 });
    expect(view.evidenceCount).toBe(5);
    expect(view.message).toBeUndefined();
  });

  it("ignores a non-numeric detail evidence count and a missing detail record", () => {
    expect(declineViewFor("withheld.surface_refused", undefined, { evidenceCount: "5" }).evidenceCount).toBeUndefined();
    expect(declineViewFor("withheld.surface_refused", undefined, undefined).evidenceCount).toBeUndefined();
    expect(declineViewFor("withheld.surface_refused").evidenceCount).toBeUndefined();
  });

  it("detail evidence count does not override a carried view's own count", () => {
    const view = declineViewFor("withheld.no_admitted_evidence", { message: "M.", evidenceCount: 2 }, { evidenceCount: 9 });
    expect(view.evidenceCount).toBe(2);
  });
});
