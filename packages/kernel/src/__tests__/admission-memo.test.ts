// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { evidenceAnchorFitForRequest, evidenceMatchesSourceAnchor, sourceAnchorPhraseContains } from "../local-evidence-runtime.js";
import type { EvidenceId, EvidenceSpan, SourceVersionId } from "../types.js";

/**
 * Admission predicates are memoized on span identity (the tiered admission
 * asked the same predicate of the same span many times per turn; on the
 * 4-document sample brain proposeSourceExactEvidenceAnswer measured
 * 8.5ms/op before, 2.6ms/op warm and 5.5ms/op with fresh span objects
 * after). These tests pin that the memo never confuses requests, anchors
 * or spans, and that the exact-containment fast path in
 * sourceAnchorPhraseContains keeps the fuzzy verdicts.
 */
function span(id: string, title: string, text: string): EvidenceSpan {
  return {
    id: id as EvidenceId,
    sourceVersionId: `${id}:v1` as SourceVersionId,
    text,
    textPreview: text,
    status: "promoted",
    alpha: 1,
    charStart: 0,
    features: [],
    provenance: { uri: `fixture://${id}`, title, sourceVersionId: `${id}:v1`, metadata: { title } }
  } as unknown as EvidenceSpan;
}

const lighthouse = span("lighthouse", "lighthouse", "Maren the lighthouse keeper climbs the ninety-four steps at dawn.");
const orchard = span("orchard", "orchard", "Bramley apples are picked in late September.");

describe("admission predicate memo", () => {
  it("returns the same anchor fit on repeat and does not confuse requests or spans", () => {
    const question = "What does the lighthouse keeper do at dawn?";
    const first = evidenceAnchorFitForRequest(lighthouse, question);
    expect(evidenceAnchorFitForRequest(lighthouse, question)).toBe(first);
    expect(evidenceAnchorFitForRequest(lighthouse, question)).toBe(first);
    // A different request and a different span are different memo entries,
    // decided on their own merits rather than replaying the first verdict.
    const other = evidenceAnchorFitForRequest(orchard, "When are Bramley apples picked?");
    expect(evidenceAnchorFitForRequest(orchard, "When are Bramley apples picked?")).toBe(other);
    expect(evidenceAnchorFitForRequest(lighthouse, question)).toBe(first);
  });

  it("does not confuse anchors in source-anchor matching", () => {
    expect(evidenceMatchesSourceAnchor(lighthouse, "lighthouse")).toBe(true);
    expect(evidenceMatchesSourceAnchor(lighthouse, "lighthouse")).toBe(true);
    expect(evidenceMatchesSourceAnchor(lighthouse, "orchard")).toBe(false);
    expect(evidenceMatchesSourceAnchor(orchard, "orchard")).toBe(true);
    expect(evidenceMatchesSourceAnchor(lighthouse, "lighthouse")).toBe(true);
  });

  it("keeps exact and fuzzy phrase containment verdicts", () => {
    expect(sourceAnchorPhraseContains(["maren", "the", "lighthouse", "keeper"], ["lighthouse", "keeper"])).toBe(true);
    expect(sourceAnchorPhraseContains(["maren", "the", "lighthouse", "keeper"], ["keeper", "lighthouse"])).toBe(false);
    expect(sourceAnchorPhraseContains(["lighthouse"], ["lighthouse", "keeper"])).toBe(false);
    expect(sourceAnchorPhraseContains([], ["lighthouse"])).toBe(false);
  });
});
