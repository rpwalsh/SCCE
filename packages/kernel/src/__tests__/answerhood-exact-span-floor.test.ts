// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  answerCoversRequest,
  proposeSourceExactEvidenceAnswer,
  sourceIdentityAdmissibleEvidenceForRequest
} from "../local-evidence-runtime.js";
import type { EvidenceId, EvidenceSpan, SourceVersionId } from "../types.js";

/**
 * The exact-span floor at corpus scale (measured live 2026-12-17 on the
 * activated SimpleWiki brain: 51/55 battery prompts declined, factual 0/15).
 * Three present-corpus facts each died at a different gate:
 *
 * - "What is the capital of France?" -- the Paris article's lead states the
 *   answer and passes answerhood strict, but admission kept only spans whose
 *   titles match an anchor (France, Capital, Capital city); Paris never
 *   entered the pool, and the body-answers lane was suppressed whenever any
 *   other span identity-bound.
 * - "What chemical symbol represents gold?" -- admission kept the Symbol
 *   article; the Gold article's "Its chemical symbol is Au" also failed
 *   answerhood for want of the framing unit "represents".
 * - "What is the speed of light in a vacuum, approximately?" -- the right
 *   lead was admitted, but the value sentence carries neither "vacuum" nor
 *   "approximately" and the vacuum sentence carries no value; no single
 *   sentence covered.
 *
 * The floor: a span whose own sentence answers is admitted whatever its
 * title binds; one uncarried framing unit does not veto a sentence carrying
 * the rest of the relation; a contiguous pair may carry value + qualifier.
 * Unsupported requests still decline: a sentence carrying none of the
 * relation, or missing more than the framing unit, is refused exactly as
 * before.
 */
const functionSymbols = new Set([
  "the", "and", "of", "in", "to", "a", "is", "for", "that", "are", "as", "on",
  "with", "it", "was", "or", "by", "from", "at", "an", "which", "be", "can",
  "this", "have", "they", "he", "has", "not", "his", "you", "also", "one",
  "what", "their", "were", "other", "when", "i", "but", "many", "there",
  "more", "all", "some", "who", "its", "most", "about", "like", "into"
]);

function span(id: string, title: string, text: string): EvidenceSpan {
  return {
    id: id as EvidenceId,
    sourceVersionId: `${id}:v1` as SourceVersionId,
    text,
    textPreview: text,
    status: "promoted",
    alpha: 0.9,
    charStart: 0,
    features: [],
    provenance: {
      uri: `fixture://${id}`,
      title,
      sourceVersionId: `${id}:v1`,
      byteRange: [0, text.length],
      charRange: [0, text.length],
      metadata: { title }
    }
  } as unknown as EvidenceSpan;
}

const france = span("evidence:france", "France",
  "France, officially the French Republic, is a country in Western Europe. Mainland France extends from the Mediterranean Sea to the English Channel.");
const capital = span("evidence:capital", "Capital",
  "Capital can mean a capital city, or a form of wealth used in business.");
const paris = span("evidence:paris", "Paris",
  "Paris (nicknamed the \"City of light\") is the capital city of France, and the largest city in France. The area is 105 km2, and around 2.15 million people live there.");
const symbol = span("evidence:symbol", "Symbol",
  "A symbol is a drawing, shape, or an object that represents an idea, object, or amount of something.");
const gold = span("evidence:gold", "Gold",
  "Gold is a soft, dense, bright yellow metal. It is a chemical element. Its chemical symbol is Au. Its atomic number is 79.");
const speedOfLight = span("evidence:speed-of-light", "Speed of light",
  "The speed of light, in any medium, which is usually denoted by c, is a physical constant important in many areas of physics. "
  + "It is denoted by \"c 0\" especially in vacuum medium, although the symbol 'c' can be used to refer to that in any medium. "
  + "It is exactly 299792458 m/s by definition. A photon (particle of light) travels at this speed in a vacuum.");

function propose(requestText: string, pool: EvidenceSpan[], closedClassWords: string[]) {
  const proposal = proposeSourceExactEvidenceAnswer({
    requestText,
    selectedEvidence: pool,
    closedClassWords: new Set(closedClassWords),
    functionSymbols
  });
  return proposal ? Object.values(proposal.plan.slotSurfaces).flat().join(" ") : undefined;
}

describe("exact-span answerhood floor", () => {
  it("admits the article whose lead answers, though its title matches no anchor", () => {
    const request = "What is the capital of France?";
    const admitted = sourceIdentityAdmissibleEvidenceForRequest(
      request, [france, capital, paris], new Set(), new Set(["what", "is", "the", "of"]));
    expect(admitted.evidence.map(row => String(row.id))).toContain("evidence:paris");
    const answer = propose(request, [france, capital, paris], ["what", "is", "the", "of"]);
    expect(answer).toContain("Paris");
    expect(answer).toContain("capital city of France");
  });

  it("does not let a framing unit veto the sentence carrying the relation", () => {
    const request = "What chemical symbol represents gold?";
    expect(answerCoversRequest(
      ["Its chemical symbol is Au."], gold,
      ["chemical", "symbol", "represents", "gold"], request,
      { relationRequired: true, languageClosedClassWords: functionSymbols }
    )).toBe(true);
    const admitted = sourceIdentityAdmissibleEvidenceForRequest(
      request, [symbol, gold], new Set(), new Set(["what"]));
    expect(admitted.evidence.map(row => String(row.id))).toContain("evidence:gold");
    expect(propose(request, [symbol, gold], ["what"])).toContain("Au");
  });

  it("answers from the contiguous value + qualifier pair when no sentence covers alone", () => {
    const answer = propose(
      "What is the speed of light in a vacuum, approximately?",
      [speedOfLight], ["what", "in", "is", "the", "of", "a"]);
    expect(answer).toContain("299792458");
    expect(answer).toContain("vacuum");
  });

  it("still refuses a sentence carrying none of the asked relation", () => {
    const einstein = span("evidence:einstein", "Albert Einstein",
      "Albert Einstein was a German-born theoretical physicist best known for developing the theory of relativity.");
    expect(answerCoversRequest(
      ["Albert Einstein was a German-born theoretical physicist best known for developing the theory of relativity."],
      einstein, ["albert", "einstein", "dentist"], "Who was Albert Einstein's dentist?",
      { relationRequired: true, languageClosedClassWords: functionSymbols }
    )).toBe(false);
    expect(propose("Who was Albert Einstein's dentist?", [einstein], ["who", "was"])).toBeUndefined();
  });

  it("still refuses when more than the framing unit is missing", () => {
    // The Symbol article carries "represents" but neither "chemical" nor
    // "gold": two relation units missing is not framing, it is another topic.
    expect(answerCoversRequest(
      ["A symbol is a drawing, shape, or an object that represents an idea, object, or amount of something."],
      symbol, ["chemical", "symbol", "represents", "gold"],
      "What chemical symbol represents gold?",
      { relationRequired: true, languageClosedClassWords: functionSymbols }
    )).toBe(false);
    expect(propose("What chemical symbol represents gold?", [symbol], ["what"])).toBeUndefined();
  });
});
