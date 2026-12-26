// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { adoptAdmittedDurableGraphSlice } from "../production-turn-runtime.js";
import { insufficientSupportSpeechRefused } from "../runtime-motion.js";
import type { RuntimeGraphSliceValue } from "../runtime-graph-cache.js";
import type { CandidateSurface } from "../candidate.js";
import type { EvidenceSpan } from "../types.js";
import { conversationalSession } from "./conversational-session-fixture.js";

/**
 * Regression coverage for the 2026-12-19 executed trace ("What is a creator?" on a one-article brain):
 * retrieval admitted 11 spans, the turn's second admission pass admitted 0, proof/retrieval/powerwalk
 * starved, and the turn spoke the one-word fragment "What" back under insufficient_support.
 */

function span(id: string, title: string, text: string): EvidenceSpan {
  const sourceVersionId = `source_version.${id}`;
  return { id: `evidence_span.${id}`, sourceId: `source.${id}`, sourceVersionId, chunkId: `chunk.${id}`,
    contentHash: `sha256_${id}`, mediaType: "text/plain", byteStart: 0, byteEnd: Buffer.byteLength(text), charStart: 0, charEnd: [...text].length,
    text, textPreview: text, languageHints: {}, scriptHints: {}, status: "promoted", alpha: 1, observedAt: 1,
    features: [], trustVector: { forceClass: "direct_evidence" },
    provenance: { title, uri: `fixture://retained/${id}`, sourceVersionId, byteRange: [0, Buffer.byteLength(text)], charRange: [0, [...text].length] }
  } as unknown as EvidenceSpan;
}

function slice(evidence: EvidenceSpan[], semanticFrameBoundEvidenceIds: string[] = []): RuntimeGraphSliceValue {
  return { evidence, semanticFrameBoundEvidenceIds, graph: { nodes: [], edges: [], hyperedges: [], bounded: true,
    query: { evidenceIds: evidence.map(row => row.id), radius: 0, limitNodes: 0, limitEdges: 0 } } };
}

/** The exact shape isTerminalNonAssertiveRuntimeMotionCandidate accepts (mirrors the traced candidate). */
function terminalRuntimeMotionCandidate(answer: string): CandidateSurface {
  return {
    id: "runtime-motion:runtime-motion:4cfaace2784e",
    kind: "dialogue-continuation",
    answer,
    force: "unknown",
    evidenceIds: [],
    scores: { support: 0, contradiction: 0, faithfulness: 1, alphaPressure: 0, actionability: 0.48, evidenceCoverage: 0, novelty: 0, realizability: 1 },
    boundaries: ["runtime-motion-non-assertive", "runtime-motion-acquisition-exhausted", "runtime-motion-no-fabricated-evidence"],
    audit: {
      schema: "scce.runtime_motion_candidate.v1",
      source: "kernel.runtime_decision_boundary",
      externalFactCertification: false,
      fakeEvidenceForbidden: true,
      semanticFrame: { frameId: "semantic.runtime.motion.clarification.v1" }
    }
  } as unknown as CandidateSurface;
}

describe("one admission pass per turn", () => {
  it("durable adoption keeps the durable slice's full retrieval-admitted evidence", () => {
    const request = "When did Virgin Australia start operating?";
    const owned = span("owned", "dialogue-00001",
      "When did Virgin Australia start operating? Virgin Australia commenced services on 31 August 2000 as Virgin Blue.");
    // Retrieval-admitted into the durable slice but not bound by the source-identity authority: the adoption
    // decision may count it out of the subject-carriage measure, but must not erase it from the adopted slice.
    const loose = span("loose", "Australia",
      "Parliament House sits on Capital Hill in Canberra. The building was opened in 1988 after years of construction.");
    const resident = slice([span("resident", "City Centre", "Buildings provided improved housing conditions.")]);
    const durable = slice([owned, loose]);
    const result = adoptAdmittedDurableGraphSlice({
      resident, durable, requestText: request,
      closedClassWords: new Set(["when", "did", "the", "a"]),
      evidenceAccessPolicy: { sourceCodeEvidenceAllowed: false, sourceCodeEvidenceRequired: false }
    });
    expect(result.adopted).toBe(true);
    expect(result.durableAdmitted).toBe(1);
    expect(result.slice.evidence).toEqual([owned, loose]);
    expect(result.slice).toBe(durable);
  });

  it("durable adoption still refuses a durable slice that carries nothing about the subject", () => {
    const request = "When did Virgin Australia start operating?";
    const owned = span("valid", "Virgin Australia", "Virgin Australia commenced services in 2000.");
    const unrelated = span("unadmitted", "City Centre", "Gardens and balconies improved housing.");
    const result = adoptAdmittedDurableGraphSlice({
      resident: slice([owned], [String(owned.id)]), durable: slice([unrelated]), requestText: request,
      closedClassWords: new Set(["when", "did", "the", "a"]),
      evidenceAccessPolicy: { sourceCodeEvidenceAllowed: false, sourceCodeEvidenceRequired: false }
    });
    expect(result.adopted).toBe(false);
    expect(result.slice.evidence).toEqual([owned]);
  });
});

describe("insufficient_support speaks only the decline", () => {
  it("refuses the terminal runtime-motion fragment the traced turn spoke", () => {
    const candidate = terminalRuntimeMotionCandidate("What");
    expect(insufficientSupportSpeechRefused(candidate, "insufficient_support")).toBe(true);
  });

  it("refuses any evidence-free dialogue continuation under insufficient_support", () => {
    const candidate = { ...terminalRuntimeMotionCandidate("What is a creator?"),
      id: "dialogue:continuation:1", audit: {} } as unknown as CandidateSurface;
    expect(insufficientSupportSpeechRefused(candidate, "insufficient_support")).toBe(true);
  });

  it("does not refuse the same motion candidate under a force that carries support", () => {
    const candidate = terminalRuntimeMotionCandidate("What");
    expect(insufficientSupportSpeechRefused(candidate, "source_grounded_answer")).toBe(false);
    expect(insufficientSupportSpeechRefused(candidate, "unknown")).toBe(false);
  });

  it("does not refuse an evidence-carrying dialogue continuation", () => {
    const candidate = { ...terminalRuntimeMotionCandidate("What"),
      evidenceIds: ["evidence_span.x"] } as unknown as CandidateSurface;
    expect(insufficientSupportSpeechRefused(candidate, "insufficient_support")).toBe(false);
  });

  it("an unsupported question declines instead of echoing any part of itself", async () => {
    const session = conversationalSession();
    const turn = await session.turn("What is a creator?");
    // Kernel-side decline: no spoken answer; the withheld record is what transports render as the decline.
    expect(turn.result.answer).toBe("");
    const questionTokens = "what is a creator".split(" ");
    const answerTokens = turn.result.answer.toLowerCase().split(/\s+/u).filter(Boolean);
    for (let size = 2; size <= questionTokens.length; size++) {
      for (let start = 0; start + size <= questionTokens.length; start++) {
        const fragment = questionTokens.slice(start, start + size).join(" ");
        expect(answerTokens.join(" ")).not.toContain(fragment);
      }
    }
    const audit = turn.trace.find(row => row.stage === "turn.source_anchor_audit");
    expect(audit).toBeDefined();
    // The single-pass contract at trace level: what the pool held is what the audit carried forward.
    expect(audit!.counts?.admitted).toBe(audit!.counts?.evidence);
  }, 600_000);
});
