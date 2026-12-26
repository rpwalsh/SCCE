// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import {
  answerCoversRequest,
  evidenceForRequest,
  isLearnedPriorEvidence,
  proposeSourceExactEvidenceAnswer
} from "../local-evidence-runtime.js";
import type { EvidenceId, EvidenceSpan, SourceVersionId } from "../types.js";

/**
 * Wrong-sentence answers at corpus scale (measured live 2026-12-17 on the
 * activated SimpleWiki brain, phase I subset): factual answered 9/15 with
 * only 3 correct. The wrong six shared three shapes:
 *
 * - Dialogue echo: "Who wrote Pride and Prejudice?" (article absent from
 *   the ingested prefix) was answered with a dialogue span's own question,
 *   "Who wrote the TV show Fleabag?"; the hexagon question got a wine-cork
 *   question; minutes-in-a-week got running advice. The dialogue corpus is
 *   admitted as a learned prior -- it teaches request forms, it is not
 *   direct evidence -- and the mouth's exact-span fallback spoke any
 *   sentence carrying a coverage unit.
 * - Loose category mention: "Which ocean is the largest?" was answered by
 *   Mauna Loa's "largest subaerial (from the bottom of the Pacific Ocean)
 *   volcano" while the Pacific lead's "largest ocean" ranked below the
 *   two-span proof pool; "largest planet" got "There are eight planets in
 *   the Solar System" while Jupiter's lead ranked below Planet + Mercury.
 * - Qualified carriage: "third largest ocean" and "eight planets" carry
 *   the relation units under a qualifier that negates the asked relation.
 *
 * The floor: learned-prior spans never certify a factual answer; a
 * category question (no named or source subject) requires local
 * predication -- an adjacent coverage pair; answering spans and covering
 * sentences order by carriage shape (carried, adjacent, unqualified)
 * before relevance. Absent-topic factual requests decline.
 */
const functionSymbols = new Set([
  "the", "and", "of", "in", "to", "a", "is", "for", "that", "are", "as", "on",
  "with", "it", "was", "or", "by", "from", "at", "an", "which", "be", "can",
  "this", "have", "they", "he", "has", "not", "his", "you", "also", "one",
  "what", "their", "were", "other", "when", "i", "but", "many", "there",
  "more", "all", "some", "who", "its", "most", "about", "like", "into", "how", "full"
]);

function span(id: string, title: string, text: string, intendedUse?: string): EvidenceSpan {
  return {
    id: id as EvidenceId,
    sourceVersionId: `${id}:v1` as SourceVersionId,
    text,
    textPreview: text,
    status: "promoted",
    alpha: 0.9,
    charStart: 0,
    features: [],
    trustVector: intendedUse
      ? { admission: { context: { intendedUse, sourceClass: "owner_local", promotionAuthority: "owner" } } }
      : {},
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

const jupiter = span("evidence:jupiter", "Jupiter",
  "Jupiter is the fifth planet from the sun and the largest planet in the Solar System. It is a gas giant with a mass more than two and a half times that of all the other planets combined.");
const planet = span("evidence:planet", "Planet",
  "A planet is a large object that orbits a star. There are eight planets in the Solar System. The planets in the Solar System have names of Greek or Roman gods, except for Earth.");
const mercury = span("evidence:mercury", "Mercury (planet)",
  "Mercury is the smallest planet in the Solar System. It is the closest planet to the Sun.");
const saturn = span("evidence:saturn", "Saturn",
  "Saturn is the sixth planet from the Sun in our solar system. Saturn is the second largest planet in the Solar System, after Jupiter.");
const uranus = span("evidence:uranus", "Uranus",
  "Uranus is the seventh planet from the Sun. It is the third largest planet in the solar system.");
const pacific = span("evidence:pacific", "Pacific Ocean",
  "The Pacific Ocean is the largest ocean and covers one third of the surface of the entire world. The body of water is between Asia and Australia in the west.");
const indian = span("evidence:indian", "Indian Ocean",
  "The Indian Ocean is the third largest ocean in the world. It is bounded by Asia in the north.");
const maunaLoa = span("evidence:mauna-loa", "Mauna Loa",
  "Mauna Loa is a volcano in Hawaii. It is considered to be the largest subaerial (from the bottom of the Pacific Ocean) volcano in the world and the tallest volcano in Hawaii.");
const dialogue = span("evidence:dialogue", "dialogue-00016",
  "Try to run at least 3 or 4 times a week for at least 30 minutes to begin building those adaptations. Who wrote the TV show Fleabag?",
  "learned_prior");
const parisLead = span("evidence:paris-lead", "Paris",
  "Paris (nicknamed the \"City of light\") is the capital city of France, and the largest city in France. It is on the River Seine.");
const parisHistory = span("evidence:paris-history", "Paris",
  "When Hugh Capet became king of France in 987, he again made Paris his capital. The city grew around the river crossing.");
const castleClock = span("evidence:computer", "Computer",
  "Many say the \"castle clock\", an astronomical clock invented by Al-Jazari in 1206, is the first known programmable analog computer.");

function propose(requestText: string, pool: EvidenceSpan[], closedClassWords: string[]) {
  const proposal = proposeSourceExactEvidenceAnswer({
    requestText,
    selectedEvidence: pool,
    closedClassWords: new Set(closedClassWords),
    functionSymbols
  });
  return proposal ? Object.values(proposal.plan.slotSurfaces).flat().join(" ") : undefined;
}

describe("wrong-sentence answerhood floor", () => {
  it("learned-prior dialogue never certifies a factual answer", () => {
    expect(isLearnedPriorEvidence(dialogue)).toBe(true);
    expect(isLearnedPriorEvidence(jupiter)).toBe(false);
    expect(propose("How many minutes are in a full week?", [dialogue],
      ["how", "many", "are", "in", "a", "full"])).toBeUndefined();
    expect(propose("Who wrote Pride and Prejudice?", [dialogue], ["who"])).toBeUndefined();
  });

  it("a category question requires local predication, not loose co-occurrence", () => {
    expect(answerCoversRequest(
      ["It is considered to be the largest subaerial (from the bottom of the Pacific Ocean) volcano in the world and the tallest volcano in Hawaii."],
      maunaLoa, ["ocean", "largest"], "Which ocean is the largest?",
      { relationRequired: true, languageClosedClassWords: functionSymbols }
    )).toBe(false);
    expect(answerCoversRequest(
      ["The Pacific Ocean is the largest ocean and covers one third of the surface of the entire world."],
      pacific, ["ocean", "largest"], "Which ocean is the largest?",
      { relationRequired: true, languageClosedClassWords: functionSymbols }
    )).toBe(true);
    // Running advice as direct evidence still fails locality: week and
    // minutes stand five units apart in separate clauses.
    const running = span("evidence:running", "Running",
      "Try to run at least 3 or 4 times a week for at least 30 minutes to begin building those adaptations.");
    expect(propose("How many minutes are in a full week?", [running],
      ["how", "many", "are", "in", "a", "full"])).toBeUndefined();
    // A category question may not drop its relation head as framing:
    // point/sea/level carried, boiling missing, no bound subject.
    const kahoolawe = span("evidence:kahoolawe", "Kahoʻolawe",
      "Kahoʻolawe is an island in Hawaii. The highest point, Lua Makika, is 1477 ft above sea level.");
    expect(propose("What is the boiling point of water at sea level?", [kahoolawe],
      ["what", "is", "the", "of", "water", "at"])).toBeUndefined();
    // The castle clock predicates first/programmable/computer within
    // clause distance and names a year and inventor; grounded, however
    // contestable the claim, so it still answers.
    expect(propose("What year was the first programmable computer built, and by whom?",
      [castleClock], ["what", "year", "was", "the", "built", "and", "by", "whom"]))
      .toContain("castle clock");
  });

  it("answering spans order by carriage shape into the proof pool", () => {
    const ranked = evidenceForRequest(
      "What is the largest planet in the solar system?",
      [planet, mercury, saturn, uranus, jupiter], new Set(), new Set(), new Set(),
      new Set(["what", "largest", "is", "the", "in"]));
    expect(String(ranked[0]!.id)).toBe("evidence:jupiter");
    const oceans = evidenceForRequest(
      "Which ocean is the largest?",
      [maunaLoa, indian, pacific], new Set(), new Set(), new Set(),
      new Set(["which", "is", "the"]));
    expect(String(oceans[0]!.id)).toBe("evidence:pacific");
  });

  it("the proposer prefers the predicating sentence over qualified carriage", () => {
    expect(propose("What is the largest planet in the solar system?",
      [planet, mercury, saturn, uranus, jupiter], ["what", "largest", "is", "the", "in"]))
      .toContain("largest planet in the Solar System");
    expect(propose("Which ocean is the largest?",
      [indian, maunaLoa, pacific], ["which", "is", "the"]))
      .toContain("Pacific Ocean is the largest ocean");
  });

  it("near carriage beats distant co-occurrence at equal shape", () => {
    // Live phase J (2026-12-17): "What is the capital of France?" answered
    // with the Hugh Capet history sentence over the Paris lead. Both carry
    // capital+France unqualified with no adjacent pair; only the lead
    // predicates them within clause distance ("capital city of France",
    // three units apart, vs eight in the history sentence).
    const ranked = evidenceForRequest(
      "What is the capital of France?",
      [parisHistory, parisLead], new Set(), new Set(), new Set(),
      new Set(["what", "is", "the", "of"]));
    expect(String(ranked[0]!.id)).toBe("evidence:paris-lead");
    expect(propose("What is the capital of France?",
      [parisHistory, parisLead], ["what", "is", "the", "of"]))
      .toContain("capital city of France");
    // Live shape: both sentences sit in the one Paris lead span
    // (chars 0-4088), lead first, history later in the same chunk.
    const parisChunk = span("evidence:paris-chunk", "Paris",
      "Paris (nicknamed the \"City of light\") is the capital city of France, and the largest city in France. The area is 105 km2, and around 2.15 million people live there. When Hugh Capet became king of France in 987, he again made Paris his capital. Paris was the Capital of the French Empire which, as well as France, covered Spain.");
    const france = span("evidence:france", "France",
      "France is a country in Western Europe. Its capital is Paris, and French is the official language.");
    expect(propose("What is the capital of France?",
      [france, parisChunk], ["what", "is", "the", "of"]))
      .toContain("capital city of France");
  });
});
