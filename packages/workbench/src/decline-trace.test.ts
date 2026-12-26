// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { declineView } from "@scce/kernel/dist/decline.js";
import { filterEvidence, filterFrames, provenanceLines, summarizePhases } from "./trace-explorer";

describe("workbench decline rendering (item 61)", () => {
  it("prefers the carried decline view, falls back to the structured typed detail", () => {
    expect(declineView({ reasonId: "withheld.no_admitted_evidence", message: "Server words." })?.message)
      .toBe("Server words.");
    const fallback = declineView(undefined, {
      schema: "scce.runtime.withheld_surface.v1", reasonId: "withheld.surface_refused", evidenceCount: 3
    });
    expect(fallback?.message).toBeUndefined();
    expect(fallback?.reasonId).toBe("withheld.surface_refused");
    expect(fallback?.evidenceCount).toBe(3);
    expect(declineView(undefined, { reasonId: "other" })).toBeUndefined();
  });
});

describe("trace/evidence explorer model (item 65)", () => {
  const frames = [
    { sequence: 1, kind: "progress", phase: "runtime.request.received" },
    { sequence: 2, kind: "progress", phase: "turn.kernel" },
    { sequence: 3, kind: "error", phase: "turn.kernel", status: 422, error: "runtime.declined" }
  ];
  it("summarizes phases with error counts", () => {
    expect(summarizePhases(frames)).toEqual([
      { phase: "runtime.request.received", frames: 1, firstSequence: 1, lastSequence: 1, errors: 0 },
      { phase: "turn.kernel", frames: 2, firstSequence: 2, lastSequence: 3, errors: 1 }
    ]);
  });
  it("filters frames and evidence by text", () => {
    expect(filterFrames(frames, "422")).toHaveLength(1);
    expect(filterFrames(frames, "")).toHaveLength(3);
    const evidence = [
      { id: "e1", sourceId: "lighthouse.md", textPreview: "keeper climbs", provenance: { uri: "scce-sample://lighthouse.md" } },
      { id: "e2", sourceId: "orchard.md", textPreview: "Bramley apples", provenance: {} }
    ];
    expect(filterEvidence(evidence, "bramley")).toHaveLength(1);
    expect(filterEvidence(evidence, "scce-sample")).toHaveLength(1);
  });
  it("flattens provenance into bounded lines", () => {
    expect(provenanceLines({ uri: "x", span: { byteStart: 4 } })).toEqual(["uri: x", "span.byteStart: 4"]);
    expect(provenanceLines(undefined)).toEqual([]);
  });
});
