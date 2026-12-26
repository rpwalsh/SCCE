// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Proof posture at the entailment engine (Sarah, 2026-12-19: "i didnt
// want a proof bound qa engine. i wanted artificial intelligence").
// The proof gate used to compose INTO the entailment: a certification
// failure demoted the obligations verdict to "underdetermined" and
// capped its support, so every downstream layer saw an unproven claim
// and the turn declined. In the default generative posture the gate's
// certification-failure verdicts are provenance only (recorded in the
// proof scores); the obligations verdict and support stand on their
// merits. A contradicted gate finding is a content result, not a
// certification failure, and composes in both postures. The grounded
// posture restores the exact pre-posture composition.
import { describe, expect, it } from "vitest";
import { createSemanticEntailmentEngine } from "../entailment.js";
import { createClock, createHasher, featureSet } from "../primitives.js";
import { createIdFactory } from "../ids.js";
import { jsonRecord } from "../kernel-answer-primitives.js";
import type { EvidenceSpan, FieldState, JsonValue, SemanticEntailmentResult } from "../types.js";
import type { ProofClaim } from "../semantic-proof-engine.js";

const hasher = createHasher();
function ids() { return createIdFactory({ hasher, clock: createClock({ fixedTime: 1 }), deterministicReplay: true }); }
function field(): FieldState {
  const matrix = { nodes: [], values: [] };
  return { requestFeatures: [], seeds: [], active: [], ppf: [], causalMass: [], alphaTrace: { alpha: 0.5,
    thresholds: { virtual: 0.2, visible: 0.4, bonded: 0.6, structural: 0.8 }, relations: [], adjacency: matrix,
    laplacian: matrix, normalizedLaplacian: matrix, surfaces: { pressure: 0, drift: 0, contradiction: 0, bond: 0, risk: 0, actionability: 0 },
    contradictionMass: 0, bondedLeakage: 0 } };
}
function span(id: string, text: string): EvidenceSpan {
  const sourceVersionId = `version.${id}`, size = [...text].length;
  return { id: `evidence.${id}`, sourceId: `source.${id}`, sourceVersionId, chunkId: `chunk.${id}`, contentHash: hasher.digestHex(text),
    mediaType: "text/plain", byteStart: 0, byteEnd: Buffer.byteLength(text), charStart: 0, charEnd: size, text, textPreview: text,
    status: "promoted", alpha: 1, observedAt: 1, features: featureSet(text, 512), languageHints: {}, scriptHints: {},
    trustVector: { forceClass: "direct_evidence" }, provenance: { uri: `fixture://posture/${id}`, sourceVersionId,
      byteRange: [0, Buffer.byteLength(text)], charRange: [0, size] } } as unknown as EvidenceSpan;
}
const carrier = (subject: string, negative: boolean) => ({ id: `record.${subject}`, subjectId: subject, subjectSurface: subject,
  relationId: "relation.formal.assertion", objectId: "formal.truth", objectSurface: "true",
  polarityId: negative ? "polarity.negative" : "polarity.positive", modalityId: "modality.asserted" });
const proofClaimP: ProofClaim = { id: "claim.P", subject: { id: "P", surface: "P" }, relationId: "relation.formal.assertion",
  object: { id: "formal.truth", surface: "true" }, polarityId: "polarity.positive",
  modalityId: "modality.asserted", requiredSourceBinding: true };
function formal(text: string, evidenceSubject: string, evidenceNegative: boolean, proofPosture?: "grounded" | "generative") {
  const row = span("formal", `${evidenceNegative ? "!" : ""}${evidenceSubject}`);
  row.provenance = { ...(row.provenance as Record<string, JsonValue>), proofEvidence: carrier(evidenceSubject, evidenceNegative) };
  const engine = createSemanticEntailmentEngine({ idFactory: ids(), hasher });
  const result = engine.check({ text, evidence: [row], nodes: [], field: field(), createdAt: 1, proofClaims: [proofClaimP], proofPosture });
  const gate = jsonRecord(result.proof.scores).semanticProofEngine as unknown as { verdict: string } | null;
  return { result, gate };
}
/** A claim the obligations engine fully covers from a plain evidence
 *  span, checked alongside a proof claim the gate cannot bind: the
 *  obligations verdict is entailed, the gate verdict is a certification
 *  failure. This is the "supported but uncertified" state. */
function coveredButUncertified(proofPosture?: "grounded" | "generative") {
  const plain = span("plain", "Dinah was the cat.");
  const formalRow = span("formal", "Q");
  formalRow.provenance = { ...(formalRow.provenance as Record<string, JsonValue>), proofEvidence: carrier("Q", false) };
  const engine = createSemanticEntailmentEngine({ idFactory: ids(), hasher });
  const result = engine.check({ text: "Dinah was the cat.", evidence: [plain, formalRow], nodes: [], field: field(), createdAt: 1, proofClaims: [proofClaimP], proofPosture });
  const gate = jsonRecord(result.proof.scores).semanticProofEngine as unknown as { verdict: string } | null;
  return { result, gate };
}
function gateVerdict(result: SemanticEntailmentResult): string | null {
  const gate = jsonRecord(result.proof.scores).semanticProofEngine as unknown as { verdict: string } | null;
  return gate?.verdict ?? null;
}

describe("entailment proof posture composition", () => {
  it("supported-but-uncertified: generative keeps the entailed verdict and uncapped support, gate verdict recorded as provenance", () => {
    for (const posture of [undefined, "generative"] as const) {
      const { result, gate } = coveredButUncertified(posture);
      expect(gate?.verdict).toBe("insufficient_evidence");
      expect(result.semanticVerdict).toBe("entailed");
      expect(result.verdict).toBe("entailed");
      expect(result.support).toBeGreaterThan(0.7);
      expect(result.truthState).toBe("truth.source_bound_only");
      // The certification failure is still on the record, as a label.
      expect(result.boundaries).toContain("semantic-proof-engine:insufficient_evidence");
    }
  });

  it("supported-but-uncertified: grounded demotes the verdict and caps support, exactly as before", () => {
    const { result, gate } = coveredButUncertified("grounded");
    expect(gate?.verdict).toBe("insufficient_evidence");
    expect(result.semanticVerdict).toBe("underdetermined");
    expect(result.verdict).toBe("underdetermined");
    expect(result.support).toBeCloseTo(0.34, 2);
    expect(result.truthState).toBe("truth.insufficient_evidence");
  });

  it("the posture split is only about certification failure: generative support exceeds grounded support for the same check", () => {
    const generative = coveredButUncertified("generative").result;
    const grounded = coveredButUncertified("grounded").result;
    expect(generative.support).toBeGreaterThan(grounded.support);
    expect(gateVerdict(generative)).toBe(gateVerdict(grounded));
  });

  it("uncertified and unsupported: generative leaves obligations support uncapped, grounded caps it", () => {
    const generative = formal("P", "Q", false, "generative");
    const grounded = formal("P", "Q", false, "grounded");
    expect(generative.gate?.verdict).toBe("insufficient_evidence");
    expect(generative.result.semanticVerdict).toBe("underdetermined");
    expect(grounded.result.semanticVerdict).toBe("underdetermined");
    expect(generative.result.support).toBeGreaterThan(0.5);
    expect(grounded.result.support).toBeCloseTo(0.34, 2);
  });

  it("certified gate: both postures entail, with the certified verdict on the record", () => {
    for (const posture of [undefined, "generative", "grounded"] as const) {
      const { result, gate } = formal("P", "P", false, posture);
      expect(gate?.verdict).toBe("certified");
      expect(result.semanticVerdict).toBe("entailed");
      expect(result.support).toBeCloseTo(0.86, 2);
    }
  });

  it("contradicted gate: a content finding composes in both postures", () => {
    for (const posture of [undefined, "generative", "grounded"] as const) {
      const { result, gate } = formal("P", "P", true, posture);
      expect(gate?.verdict).toBe("contradicted");
      expect(result.semanticVerdict).toBe("contradicted");
      expect(result.truthState).toBe("truth.contradicted");
    }
  });

  it("posture-invariant outcome: when the gate certifies, both postures entail with equal support; only the truthState label's source differs", () => {
    const engine = createSemanticEntailmentEngine({ idFactory: ids(), hasher });
    const evidence = [span("plain", "Dinah was the cat.")];
    const generative = engine.check({ text: "Dinah was the cat.", evidence, nodes: [], field: field(), createdAt: 1, proofPosture: "generative" });
    const grounded = engine.check({ text: "Dinah was the cat.", evidence, nodes: [], field: field(), createdAt: 1, proofPosture: "grounded" });
    expect(gateVerdict(generative)).toBe("certified");
    expect(gateVerdict(grounded)).toBe("certified");
    expect(grounded.semanticVerdict).toBe(generative.semanticVerdict);
    expect(grounded.support).toBeCloseTo(generative.support, 8);
    // Grounded takes the gate's own truth label; generative derives the
    // label from the composed verdict. Same outcome, differently sourced
    // provenance -- neither one gates anything downstream.
    expect(generative.truthState).toBe("truth.source_bound_only");
    expect(grounded.truthState).toBe("truth.certified");
  });
});
