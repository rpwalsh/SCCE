// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { featureSet, toJsonValue, type EvidenceSpan, type SourceVersionId } from "../index.js";
import { proposeSourceExactEvidenceAnswer } from "../local-evidence-runtime.js";

// The seam this pins: a request naming two subjects was answered by
// reading one subject's biography out, or declined, because no single
// sentence covers both subjects and the Allen-interval comparison the
// turn computed was only event-logged. The synthesis composes the two
// period-binding source sentences, each verbatim and separately cited,
// and only when nothing else covers -- one period alone still declines.
describe("two-subject temporal synthesis", () => {
  function span(id: string, title: string, text: string): EvidenceSpan {
    return {
      id: id as EvidenceSpan["id"],
      sourceId: `source:${id}` as EvidenceSpan["sourceId"],
      sourceVersionId: `version:${id}` as SourceVersionId,
      chunkId: `chunk:${id}` as EvidenceSpan["chunkId"],
      contentHash: `hash:${id}` as EvidenceSpan["contentHash"],
      mediaType: "text/plain",
      byteStart: 0,
      byteEnd: text.length,
      charStart: 0,
      charEnd: text.length,
      text,
      textPreview: text,
      languageHints: { language: "fixture" },
      scriptHints: { script: "Latn" },
      trustVector: { trust: 0.94, sourceTrust: 0.94, structuralConfidence: 0.94, forceClass: "direct_evidence" },
      provenance: toJsonValue({
        namespace: "local", source: "two-subject-temporal-synthesis-test", title,
        uri: `fixture://${id}`, canonicalUri: `fixture://${id}`,
        sourceVersionId: `version:${id}`, byteRange: [0, text.length], charRange: [0, text.length]
      }),
      features: featureSet(text, 256),
      status: "promoted",
      alpha: 0.94,
      observedAt: 1000
    };
  }

  const ada = span("ada", "Ada Lovelace",
    "Ada Lovelace (1815-1852) was an English mathematician and writer. She worked on the Analytical Engine.");
  const einstein = span("einstein", "Albert Einstein",
    "Albert Einstein (1879-1955) was a German-born theoretical physicist. He developed the theory of relativity.");
  const request = "Was Ada Lovelace alive at the same time as Albert Einstein?";

  it("composes both period sentences with the computed disjoint relation", () => {
    const proposal = proposeSourceExactEvidenceAnswer({
      requestText: request,
      selectedEvidence: [ada, einstein],
      closedClassWords: new Set(["was", "at", "the", "same", "as"])
    });
    expect(proposal).toBeDefined();
    expect(proposal!.plan.planId).toBe("ans.plan.two_subject_temporal.v1");
    const sentences = Object.values(proposal!.plan.slotSurfaces).flat();
    expect(sentences).toHaveLength(2);
    expect(sentences[0]).toContain("1815-1852");
    expect(sentences[1]).toContain("1879-1955");
    expect(proposal!.plan.proofExcerpts?.map(excerpt => String(excerpt.evidenceId)))
      .toEqual([String(ada.id), String(einstein.id)]);
    const audit = proposal!.plan.audit as Record<string, unknown>;
    expect(audit.disjoint).toBe(true);
    expect(audit.sharedYearCount).toBe(0);
  });

  it("still declines when only one subject has a period in evidence", () => {
    const einsteinNoYears = span("einstein", "Albert Einstein",
      "Albert Einstein was a German-born theoretical physicist. He developed the theory of relativity.");
    const proposal = proposeSourceExactEvidenceAnswer({
      requestText: request,
      selectedEvidence: [ada, einsteinNoYears],
      closedClassWords: new Set(["was", "at", "the", "same", "as"])
    });
    expect(proposal?.plan.planId).not.toBe("ans.plan.two_subject_temporal.v1");
  });

  it("does not displace a single-sentence answer", () => {
    const proposal = proposeSourceExactEvidenceAnswer({
      requestText: "Who was Ada Lovelace?",
      selectedEvidence: [ada, einstein],
      closedClassWords: new Set(["who", "was"])
    });
    expect(proposal).toBeDefined();
    expect(proposal!.plan.planId).not.toBe("ans.plan.two_subject_temporal.v1");
  });
});
