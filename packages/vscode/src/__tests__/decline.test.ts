// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { declineViewFor } from "../decline.js";

describe("declineViewFor", () => {
  it("renders the known no-evidence decline with its hint when nothing is carried", () => {
    const view = declineViewFor("withheld.no_admitted_evidence");
    expect(view.reasonId).toBe("withheld.no_admitted_evidence");
    expect(view.message).toBe("I don't have admitted evidence to answer that yet.");
    expect(view.hint).toContain("Ingest the workspace");
    expect(view.evidenceCount).toBeUndefined();
  });

  it("renders the known surface-refused decline with its hint", () => {
    const view = declineViewFor("withheld.surface_refused");
    expect(view.message).toContain("couldn't build a supported answer");
    expect(view.hint).toContain("Narrowing the question");
  });

  it("prefers a server-carried rendered view over the local table", () => {
    const view = declineViewFor("withheld.no_admitted_evidence", {
      message: "Server words for this decline.",
      hint: "Server hint.",
      evidenceCount: 3
    });
    expect(view.message).toBe("Server words for this decline.");
    expect(view.hint).toBe("Server hint.");
    expect(view.evidenceCount).toBe(3);
    expect(view.reasonId).toBe("withheld.no_admitted_evidence");
  });

  it("drops a carried hint or evidence count of the wrong type instead of leaking it into the view", () => {
    const view = declineViewFor("withheld.surface_refused", { message: "Kept.", hint: 42, evidenceCount: "many" });
    expect(view.message).toBe("Kept.");
    expect(view.hint).toBeUndefined();
    expect(view.evidenceCount).toBeUndefined();
  });

  it("falls back to the local table when the carried view has no usable message", () => {
    for (const carried of [{ message: "" }, { message: 7 }, {}, null, undefined, "text", ["array"], 42]) {
      const view = declineViewFor("withheld.no_admitted_evidence", carried);
      expect(view.message).toBe("I don't have admitted evidence to answer that yet.");
    }
  });

  it("humanizes an unknown reason id from its last segment", () => {
    const view = declineViewFor("withheld.some_new_reason");
    expect(view.message).toBe("I can't answer that yet (some new reason).");
    expect(view.hint).toBeUndefined();
  });

  it("humanizes a bare reason id without a namespace", () => {
    expect(declineViewFor("plain_reason").message).toBe("I can't answer that yet (plain reason).");
  });

  it("keeps a trailing-dot reason id readable instead of rendering an empty tail", () => {
    const view = declineViewFor("withheld.");
    expect(view.message).toContain("withheld");
    expect(view.message).not.toContain("()");
  });

  it("takes the evidence count from detail when the local table renders the message", () => {
    const view = declineViewFor("withheld.surface_refused", undefined, { evidenceCount: 5 });
    expect(view.evidenceCount).toBe(5);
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
