// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { contentRuns, corpusIdentityGeneration, corpusIdentityMatchSurface, corpusIdentitySignals, corpusIdentitySurface, corpusIdentityUnits, corpusNamedIdentities } from "./corpus-identity.js";
import { learnedAnswerUnitFormVerdict, learnedAnswerUnitFormsGeneration, learnedAnswerUnitSharedBaseWitnesses } from "./learned-answer-unit-forms.js";
import { sourceLexicalGrammarGeneration, sourceLexicalLemmaWitnesses } from "./source-lexical-grammar.js";
import { sourceCollectionForRequest } from "./source-collection-answer.js";
import { evidenceSourceIdentity, isCodeEvidenceSpan } from "./evidence-source-identity.js";
import { sourceProjectionDocumentation } from "./source-projection-evidence.js";
import { SEMANTIC_CONSTRAINT, SEMANTIC_VERDICT, SEMANTIC_SOURCE } from "./semantic-codes.js";
import { atomizeText } from "./semantic-proof-system.js";
import { subjectTemporalComparison } from "./temporal-subject-comparison.js";
import { type IdFactory } from "./ids.js";
import { collapsePriorWhitespace, genericQuestionSignal, jsonRecord, kernelClamp01, kernelNumber, kernelString, kernelStringArray, namedSubjectAnchors, normalizePriorKey, requestContentPriorUnits, splitPriorUnits, stripOuterPriorSeparators, surfaceEntityRuns, uniqueKernelStrings } from "./kernel-answer-primitives.js";
import { isProseSentence } from "./evidence-gist.js";
import { isStructuralResidueSurface } from "./structural-residue.js";
import { traceEvent } from "./debug/trace-event.js";
import { calibrated } from "./calibrations/prod-calibrations.js";
import { createStringMemo } from "./pure-memo.js";
import { anchorSymbolUnits, codeBearingLines, featureSet, mean, sourceTextSurface, toJsonValue, weightedJaccard } from "./primitives.js";
import { evidenceRetrievalSurface, evidenceWindowText } from "./evidence-retrieval-surface.js";
import { hasSourceBoundSemanticRelation } from "./source-bound-semantic-fact.js";
import { currentSourcePropositionSurfaces, type SourceBoundRequestProposition } from "./source-construction-request-binding.js";
import type { SemanticAnswerConstructFact } from "./semantic-answer-construct.js";
import { collapseSurfaceWhitespace, ensureSurfaceSentence as ensureUnicodeSurfaceSentence, hasUncasedNonLatinLetter, hasUppercaseLetter, isHeadingSurface, splitSurfaceClauses, splitSurfaceSentences, splitTidySurfaceSentences, surfaceContainsBoundValue, surfaceUnits, surfaceWords, tidySurfaceText } from "./surface-linguistics.js";
import type {
  ConstructGraph,
  EpistemicForce,
  EvidenceSpan,
  GraphNode,
  GraphSlice,
  JsonValue,
  TurnResult
} from "./types.js";



 const SESSION_QUESTION_TERMINAL_CODE_POINTS = new Set([
  0x003f,
  0x037e,
  0x055e,
  0x061f,
  0x1367,
  0x1945,
  0x2047,
  0x2048,
  0x2049,
  0x2cfa,
  0x2cfb,
  0x2e2e,
  0xa60f,
  0xa6f7,
  0xfe56,
  0xff1f,
  0x11143,
  0x1144b,
  0x115f0
]);


 const SESSION_EXCLAMATION_TERMINAL_CODE_POINTS = new Set([
  0x0021,
  0x055c,
  0x203c,
  0xfe57,
  0xff01
]);


 const LOCAL_ANSWER_KIND_IDS = {
  evidenceBoundary: "ans.kind.6f2a4b81",
  collection: "ans.kind.3be50f92",
  temporalCounterexample: "ans.kind.7f1c2a90",
  sourceConflict: "ans.kind.5c83b1d7"
} as const;


 const LOCAL_ANSWER_SLOT_IDS = {
  sentence: "ans.slot.0f3a7c61",
  memberList: "ans.slot.91db4a63",
  subject: "ans.slot.4c2d07a9",
  requestHead: "ans.slot.1a678d0b",
  requestPredicate: "ans.slot.42f8e39c",
  conceptEvidence: "ans.slot.b5d1c337",
  counterexampleEvidence: "ans.slot.f9a41e0d",
  conflictingStatement: "ans.slot.2e6b90fa"
} as const;


 const LOCAL_ANSWER_RELATION_IDS = {
  sourceQuote: "rel.1f7c4a92",
  polarityReject: "rel.8d64be21",
  member: "rel.91db4a63",
  temporalCounterexample: "rel.7f1c2a90"
} as const;


 interface LocalEvidenceAnswerPlan {
  planId: string;
  kindId: string;
  evidence: EvidenceSpan[];
  slotSurfaces: Record<string, string | string[]>;
  maxSentences: number;
  proofExcerpts?: Array<{ text: string; evidenceId: EvidenceSpan["id"] }>;
  audit: JsonValue;
}


 interface LocalEvidenceAnswerCandidate {
  answer: string;
  evidence: EvidenceSpan[];
  audit: JsonValue;
  plan: LocalEvidenceAnswerPlan;
}


export function evidenceBatchFromSlice(evidence: readonly EvidenceSpan[], evidenceIds: readonly EvidenceSpan["id"][]): EvidenceSpan[] | undefined {
  const byId = new Map(evidence.map(span => [String(span.id), span]));
  const selected = evidenceIds.map(id => byId.get(String(id)));
  if (selected.some(span => !span)) return undefined;
  return selected.filter((span): span is EvidenceSpan => Boolean(span));
}


/**
 * At least two non-scaffolding units from one request anchor inside a bounded adjacent-sentence window: a grouped
 * binding mention, not a passing word. Units come from the same Unicode surface rule in every script; which units
 * are scaffolding comes from the active learned language population.
 * Anchors remain alternatives. Flattening them made every sentence carry the union of subject and relation
 * candidates (for example both `alice cat` and `name alice`), a condition no ordinary answer sentence meets.
 */
function anchorBindingUnits(anchor: string, closedClassWords?: ReadonlySet<string>): string[] {
  const scaffolding = closedClassWords ?? corpusIdentitySignals()?.closedClass;
  return uniqueKernelStrings(surfaceUnits(anchor))
    .filter(unit => !scaffolding?.has(unit));
}


interface AnchorBindingSentenceMatch {
  hits: number;
  complete: boolean;
}

function anchorBindingSentenceMatch(span: EvidenceSpan, anchors: readonly string[], closedClassWords?: ReadonlySet<string>): AnchorBindingSentenceMatch {
  const candidateGroups = anchors
    .map(anchor => anchorBindingUnits(anchor, closedClassWords))
    .filter(group => group.length >= 2);
  // A shorter group that is wholly contained in another request group is only a partial mention. Letting it stand
  // alone admitted "Armand Vega" from a differently titled apparatus article while the requested binding
  // `armand vega known` was absent, and admitted a sentence saying it held *no* Star Trek source on `star trek`.
  // Incomparable alternatives stay alternatives: `alice cat` remains independent of `name alice`, so the source
  // can express the requested relation without echoing the request's relation word.
  const groups = candidateGroups.filter((group, index) => !candidateGroups.some((other, otherIndex) =>
    otherIndex !== index && other.length > group.length && group.every(unit => other.includes(unit))));
  if (!groups.length) return { hits: 0, complete: false };
  const sentences = splitSurfaceSentences(String(span.text ?? span.textPreview ?? ""));
  const hits = groups.reduce((best, group) => {
    // A dialogue attribution can put the named owner in the sentence immediately before the utterance that states
    // its relation ("said Alice ..." / "our cat Dinah"). The window is derived from group arity: at most one
    // adjacent sentence per required constituent, never an unbounded whole-span co-occurrence.
    const width = group.length;
    for (let start = 0; start < sentences.length; start += 1) {
      const surface = new Set(surfaceUnits(sentences.slice(start, start + width).join(" ")));
      const hits = group.filter(unit => surface.has(unit)).length;
      if (hits >= 2) best = Math.max(best, hits);
    }
    return best;
  }, 0);
  // Without a unique title owner, retain the predecessor's stronger contract: the bounded window must carry the
  // union of every maximal request group. This admits `Captain Kirk ... known` while refusing a wrong-title body
  // that merely places `Alice` beside `cat` and never states the requested `name` relation.
  const completeUnits = uniqueKernelStrings(groups.flat());
  const complete = sentences.some((_, start) => {
    const surface = new Set(surfaceUnits(sentences.slice(start, start + completeUnits.length).join(" ")));
    return completeUnits.every(unit => surface.has(unit));
  });
  return { hits, complete };
}

function anchorBindingSentenceAligned(span: EvidenceSpan, anchors: readonly string[], closedClassWords?: ReadonlySet<string>): boolean {
  return anchorBindingSentenceMatch(span, anchors, closedClassWords).hits > 0;
}


function anchorBindingTitleScore(span: EvidenceSpan, anchors: readonly string[], closedClassWords?: ReadonlySet<string>): number {
  const titleUnits = new Set(anchorBindingUnits(evidenceTitle(span), closedClassWords));
  if (!titleUnits.size) return 0;
  return anchors.reduce((best, anchor) => Math.max(best,
    anchorBindingUnits(anchor, closedClassWords).filter(unit => titleUnits.has(unit)).length), 0);
}

/**
 * Whether one of the span's own sentences answers the request: it names the subject and carries every relation
 * unit asked about. This is the predicate the mouth already requires before it will speak, applied where the
 * candidates are still all present.
 *
 * A source whose identity is its title holds one subject per document, so ranking by how much of the request a
 * chunk repeats finds the answer. A book holds the subject on a thousand chunks and the relation on ten of them,
 * and lexical relevance has no way to tell those ten apart: 24 admitted Moby-Dick chunks were ranked to two
 * interior passages of dialogue, the mouth found no sentence in them that answered, and the turn spoke nothing
 * over a corpus holding "Captain Ahab ... of the Pequod" (live 2026-09-13). Structural residue loses here for the
 * same reason -- a Gutenberg licence header and a chapter table of contents name no subject and carry no relation.
 *
 * The whole-span test is a necessary condition for any sentence of it to pass (both the subject match and the
 * missing-relation set are monotone in the text), so it runs first and the per-sentence scan only follows it.
 * That, and not a character cap, is what bounds the work: the span is read whole. A 60,000-character slice stood
 * here and was removed -- measured, 227 of 73,480 promoted spans exceed it and the longest is 65,536 characters,
 * so it hid at most 5,536 characters from 0.3% of the corpus while the spans it truncated are the long book
 * chunks this test exists to search. Pure.
 */
/**
 * The use the source was admitted for, read from the admission context the
 * span carries. Material admitted as a learned prior (the interaction
 * corpus: dialogue transcripts ingested to teach request forms and
 * language) or language-only is not direct evidence for a factual claim,
 * whatever its sentences happen to mention. Measured live on the
 * activated SimpleWiki brain (2026-12-17): dialogue spans answered
 * "Who wrote Pride and Prejudice?" with another dialogue question,
 * the hexagon question with a wine-cork question, and minutes-in-a-week
 * with running advice, because their sentences carried coverage units
 * and outranked (or replaced) encyclopedic evidence. A learned-prior
 * span may still be quoted when the request near-duplicates it or the
 * owner explicitly bound it as context; it never certifies a factual
 * answer on its own. Pure.
 */
export function evidenceIntendedUse(span: EvidenceSpan): string {
  const trust = jsonRecord(span.trustVector);
  const admission = jsonRecord(trust.admission);
  const context = jsonRecord(admission.context);
  if (typeof context.intendedUse === "string") return context.intendedUse;
  const provenance = jsonRecord(span.provenance);
  const provenanceContext = jsonRecord(jsonRecord(provenance.admission).context);
  return typeof provenanceContext.intendedUse === "string" ? provenanceContext.intendedUse : "";
}

export function isLearnedPriorEvidence(span: EvidenceSpan): boolean {
  const intendedUse = evidenceIntendedUse(span);
  return intendedUse === "learned_prior" || intendedUse === "language_only";
}

function spanCarriesAnsweringSentence(span: EvidenceSpan, requestText: string, coverageUnits: readonly string[], closedClassWords?: ReadonlySet<string>): boolean {
  if (!coverageUnits.length || isLearnedPriorEvidence(span)) return false;
  // Titled articles are scanned too. The earlier exemption assumed the title
  // and opening-block priors already carry which chunk answers, but measured
  // on the activated SimpleWiki brain (2026-12-17) they do not: the Paris
  // article's lead states the capital of France while admission kept only
  // France/Capital-titled spans, and the Gold article's lead states its
  // chemical symbol while admission kept only the Symbol article. A span
  // whose own sentence passes the mouth's answerhood gate is the floor every
  // other prior must not bury; the gate itself (subject + relation carriage)
  // is what keeps a chunk that merely repeats a relation word from counting.
  // Sentence granularity, never span. A whole-span front-matter guard stood here and it cost a real answer: a
  // Gutenberg book's opening block holds the licence, the chapter index AND the first page of the work, so
  // refusing the block refused "Dorothy lived in the midst of the great Kansas prairies, with Uncle Henry" --
  // the sentence that answers where Dorothy lives (live 2026-09-13, the row stayed declined). Measured on the
  // real opening blocks with the request's real units, the sentence test needs no such guard: of Oz's opening
  // block exactly one sentence passes and it is the answering one, and of Treasure Island's and Dracula's none
  // does, because a chapter index carries the title and not what the request asks past it.
  const text = String(span.text ?? span.textPreview ?? "");
  if (!text) return false;
  const coverageOptions = { relationRequired: true, languageClosedClassWords: closedClassWords };
  // The whole-span test is a monotone precheck, not a surface: it is exempt
  // from answerhood's sentence-scale length cap by construction here, since
  // a span longer than the cap would fail it for size alone.
  if (text.length <= 800 && !answerCoversRequest([text], span, coverageUnits, requestText, coverageOptions)) return false;
  return splitSurfaceSentences(text)
    .some(sentence => answerCoversRequest([sentence], span, coverageUnits, requestText, coverageOptions));
}

/**
 * The coverage shape of a span's best sentence: coverage units carried,
 * request units carried, adjacent pairs, unqualified carriage. Request
 * carriage counts units the learned closed class discounted as
 * scaffolding -- "largest" ranks into this corpus's closed class, so
 * coverage alone cannot tell Jupiter's lead from Planet's name list,
 * but the sentence carrying the discounted unit is the one predicating
 * the asked relation. Pure.
 */
function bestSentenceCoverageShape(
  span: EvidenceSpan,
  coverageUnits: readonly string[],
  requestUnits: ReadonlySet<string>,
  closedClassWords?: ReadonlySet<string>
): { carried: number; requestCarried: number; adjacency: number; proximity: number; unqualified: number } {
  let best = { carried: 0, requestCarried: 0, adjacency: 0, proximity: 0, unqualified: 0 };
  const shapeUnits = [...requestUnits].filter(unit => [...unit].length >= 4);
  for (const sentence of splitSurfaceSentences(String(span.text ?? span.textPreview ?? ""))) {
    const units = sentenceComparisonUnits(sentence);
    if (!units.length) continue;
    const carried = coverageUnits.filter(unit =>
      units.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length;
    if (!carried) continue;
    const shape = {
      carried,
      requestCarried: shapeUnits.filter(unit =>
        units.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length,
      adjacency: coverageAdjacencyPairs(units, coverageUnits),
      // Clause-distance carriage: "the capital city of France" predicates
      // capital of France three units apart; "king of France in 987, he
      // again made Paris his capital" merely co-occurs them eight apart
      // in a history clause. Adjacency alone ties both at zero, and the
      // predication-about-anchor preference then demoted the Paris lead
      // for the Hugh Capet sentence (live phase J, 2026-12-17).
      proximity: coverageProximityPairs(units, coverageUnits, 3),
      // Unqualified carriage over request units, not only coverage units:
      // "second largest planet" and "third largest planet" tie Jupiter's
      // lead on coverage shape because the closed class discounted
      // "largest" -- the qualifier on the discounted unit is the
      // discriminator (live 2026-12-17, Saturn then Uranus answered).
      unqualified: unqualifiedCoverageUnits(units, shapeUnits, requestUnits, closedClassWords)
    };
    if (shape.carried > best.carried
      || (shape.carried === best.carried && shape.requestCarried > best.requestCarried)
      || (shape.carried === best.carried && shape.requestCarried === best.requestCarried && shape.adjacency > best.adjacency)
      || (shape.carried === best.carried && shape.requestCarried === best.requestCarried
        && shape.adjacency === best.adjacency && shape.proximity > best.proximity)
      || (shape.carried === best.carried && shape.requestCarried === best.requestCarried
        && shape.adjacency === best.adjacency && shape.proximity === best.proximity
        && shape.unqualified > best.unqualified)) {
      best = shape;
    }
  }
  return best;
}

/** The same sentence-level answerhood used to rank source evidence, before choosing a retrieval slice. */
export function sourceBodyAnswersRequest(span: EvidenceSpan, requestText: string, closedClassWords: ReadonlySet<string>): boolean {
  const coverageUnits = requestAnswerhoodCoverageUnits(requestText, closedClassWords);
  // One shared unit is a mention, not an answer: a conversational request
  // whose only content unit is "going" admitted a chapter sentence carrying
  // "going" (wrong-topic admission, measured live 2026-09-16). The floor
  // exists for requests that name a subject and a relation.
  if (coverageUnits.length < 2) return false;
  return spanCarriesAnsweringSentence(span, requestText, coverageUnits, closedClassWords);
}

export interface EvidenceCoverageShape {
  carried: number;
  requestCarried: number;
  adjacency: number;
  proximity: number;
  unqualified: number;
}

/**
 * The carriage shape evidence ranking assigns one span for a request, so
 * callers that pin a span ahead of the ranking (the titled-opening rescue)
 * can tell whether the pin would displace a strictly better-shaped span
 * from the two-span proof window. Zero shape when the span carries no
 * answering sentence. Pure.
 */
export function evidenceCoverageShape(
  text: string,
  span: EvidenceSpan,
  closedClassWords: ReadonlySet<string>
): EvidenceCoverageShape {
  const coverageUnits = requestAnswerhoodCoverageUnits(text, closedClassWords);
  if (coverageUnits.length < 2 || !spanCarriesAnsweringSentence(span, text, coverageUnits, closedClassWords)) {
    return { carried: 0, requestCarried: 0, adjacency: 0, proximity: 0, unqualified: 0 };
  }
  return bestSentenceCoverageShape(span, coverageUnits, new Set(requestUnitsFromText(text)), closedClassWords);
}

/** Lexicographic shape order, matching evidence ranking. Pure. */
export function compareEvidenceCoverageShape(a: EvidenceCoverageShape, b: EvidenceCoverageShape): number {
  return a.carried - b.carried || a.requestCarried - b.requestCarried
    || a.adjacency - b.adjacency || a.proximity - b.proximity || a.unqualified - b.unqualified;
}

function requestAnswerhoodCoverageUnits(text: string, closedClassWords: ReadonlySet<string>): string[] {
  const scaffolding = learnedRequestScaffoldingUnits(text, closedClassWords);
  return closedClassWords.size ? requestContentEvidenceUnits(text).filter(unit => !scaffolding.has(unit)) : [];
}

export function evidenceForRequest(
  text: string,
  evidence: readonly EvidenceSpan[],
  priorityIds: ReadonlySet<string> = new Set(),
  explicitContextEvidenceIds: ReadonlySet<string> = new Set(),
  semanticFrameBoundEvidenceIds: ReadonlySet<string> = new Set(),
  closedClassWords: ReadonlySet<string> = new Set()
): EvidenceSpan[] {
  const requestFeatures = featureSet(text, 256);
  const anchors = sourceEvidenceAnchorsForRequest(text);
  const initialismTokens = requestInitialismCandidates(text, anchors);
  const orderedRequestUnits = requestUnitsFromText(text);
  const contentUnits = requestContentEvidenceUnits(text);
  // The same units the mouth judges coverage with, so ranking and speaking ask one question. Only a learned closed
  // class can tell the relation from the request's scaffolding; without one there is nothing to rank on and the
  // order below is exactly what it was.
  const coverageUnits = requestAnswerhoodCoverageUnits(text, closedClassWords);
  const promoted = evidence.filter(span => span.status === "promoted");
  const pool = promoted.length ? promoted : evidence.filter(span => span.status !== "quarantined");
  const scoredRows = pool
    .map(span => {
      const surfaceFeatures = featureSet(evidenceRetrievalSurface(span), 256);
      const lexical = Math.max(weightedJaccard(requestFeatures, span.features), weightedJaccard(requestFeatures, surfaceFeatures));
      const sessionSpan = String(span.id).startsWith("evidence_session_");
      const contentOverlap = evidenceRequestContentOverlap(span, contentUnits);
      const contentAnchorAligned = anchors.some(anchor => evidenceContentAnchorFitsRequest(span, anchor, text));
      // The same grouped binding-window rule admission uses. Admission separately requires a unique title owner,
      // so this score can rank that owner's chunks without turning an unrelated titled mention into evidence.
      // Without it the article was admitted and then dropped here on a 0.007 lexical overlap.
      const bindingSentenceAligned = anchorBindingSentenceAligned(span, anchors, closedClassWords);
      // Identity is alignment: a book, a paper or a source file is named by what it calls itself, not by a title
      // that repeats the request. Without this the 24 admitted Moby-Dick spans scored 0 here and the turn, having
      // admitted the book, proved nothing (live 2026-09-12).
      const anchorAligned = anchors.length > 0 && (
        evidenceExactSourceAnchorMatches(span, anchors) ||
        evidenceTitleDistinctAnchorMatches(span, anchors) ||
        evidenceSourceMatchesAnchors(span, anchors) ||
        evidenceIdentityBoundAnchor(span, anchors) !== undefined ||
        contentAnchorAligned ||
        bindingSentenceAligned
      );
      const initialismAligned = evidenceTitleInitialismMatches(span, initialismTokens);
      // A whole-article span must not lose to a dense passage on size alone: an anchor-aligned oversized span is also scored by its best sentence window.
      const windowLexical = anchorAligned && [...String(span.text ?? "")].length > 4096 ? bestSentenceWindowLexical(span, requestFeatures) : 0;
      const rankedLexical = Math.max(lexical, windowLexical);
      const explicitContextAligned = explicitContextEvidenceIds.has(String(span.id));
      const semanticFrameBoundAligned = semanticFrameBoundEvidenceIds.has(String(span.id));
      const priorityAligned = priorityIds.has(String(span.id)) && (
        explicitContextAligned ||
        !anchors.length ||
        evidenceExactSourceAnchorMatches(span, anchors) ||
        evidenceTitleDistinctAnchorMatches(span, anchors) ||
        evidenceRequestAdjacentUnitPairOverlap(span, orderedRequestUnits) >= 2
      );
      const priorityBoost = explicitContextAligned ? 0.48 : (semanticFrameBoundAligned || priorityAligned) ? 0.36 : anchorAligned ? 0.22 : 0;
      const initialismBoost = initialismAligned ? 0.6 : 0;
      const alphaBoost = lexical >= 0.025 || semanticFrameBoundAligned || priorityAligned || anchorAligned || initialismAligned ? span.alpha * 0.18 : 0;
      const sessionBoost = sessionSpan && (lexical >= 0.045 || priorityAligned) ? 0.08 : 0;
      // A request that names only the subject ("Who was Ada Lovelace?") leaves every chunk of the article tied on
      // lexical overlap, and the tie fell to alpha and id: chunk 16370 beat the opening sentence. The article's
      // opening is the definitional sentence; among anchor-aligned chunks it leads unless content outscores it.
      // The opening chunk is the definition of the article's own subject; when the request names a subject the
      // title does not ("Who played Sisko?" against Star Trek: Deep Space Nine), the chunk whose sentence binds
      // that subject is the one that answers, and the opening must not outrank it.
      const titleAligned = anchors.length > 0 && (evidenceExactSourceAnchorMatches(span, anchors) || evidenceTitleDistinctAnchorMatches(span, anchors) || evidenceSourceMatchesAnchors(span, anchors));
      // Only where the opening block is the definitional lead: a source with its own identity opens with front
      // matter, and boosting it put a title page ahead of every sentence of the book (live 2026-09-12).
      const openingBoost = titleAligned && span.charStart === 0 && !evidenceIdentityBeyondTitle(span) ? 0.03 : 0;
      const bindingBoost = bindingSentenceAligned ? 0.06 : 0;
      return { span, score: rankedLexical + alphaBoost + sessionBoost + priorityBoost + initialismBoost + openingBoost + bindingBoost + Math.min(0.16, contentOverlap * 0.04), lexical, priorityAligned, explicitContextAligned, semanticFrameBoundAligned, anchorAligned, initialismAligned, sessionSpan, contentOverlap };
    })
    .filter(row => {
      if (row.explicitContextAligned || row.semanticFrameBoundAligned || row.priorityAligned || row.anchorAligned || row.initialismAligned) return true;
      if (!contentUnits.length || row.contentOverlap <= 0) return false;
      return row.lexical >= (row.sessionSpan ? 0.045 : 0.025);
    });
  // Answerhood orders the pool before relevance does, and it is silent unless it discriminates: when no span
  // carries an answering sentence, or every one does, the term is equal for every pair and the order below is
  // exactly the order that was there before. No weight is added to the score for the same reason -- a chunk that
  // answers is not "more relevant", it is the only kind of chunk the mouth can speak from at all.
  //
  // Among answering spans, binary answerhood does not discriminate enough:
  // measured live (2026-12-17), eight spans "answered" the largest-planet
  // question and relevance kept Planet + Mercury in the two-span proof
  // pool while Jupiter's lead ranked below them; Indian Ocean + Mauna Loa
  // likewise displaced the Pacific lead. The proof pool is two spans, so
  // ranking IS selection. Answering spans therefore order by the shape
  // of their best sentence first -- coverage units carried, adjacent
  // coverage pairs ("largest planet", "largest ocean"), unqualified
  // carriage (not "third largest", not "eight planets") -- and only then
  // by relevance score. Preferences, never exclusions.
  const requestUnitSetForShape = new Set(orderedRequestUnits);
  const rows = scoredRows
    .map(row => {
      const answering = spanCarriesAnsweringSentence(row.span, text, coverageUnits, closedClassWords);
      const shape = answering ? bestSentenceCoverageShape(row.span, coverageUnits, requestUnitSetForShape, closedClassWords)
        : { carried: 0, requestCarried: 0, adjacency: 0, proximity: 0, unqualified: 0 };
      return { ...row, answering, ...shape };
    })
    .sort((a, b) => Number(b.answering) - Number(a.answering)
      || b.carried - a.carried || b.requestCarried - a.requestCarried
      || b.adjacency - a.adjacency || b.proximity - a.proximity || b.unqualified - a.unqualified
      || b.score - a.score || b.span.alpha - a.span.alpha || String(a.span.id).localeCompare(String(b.span.id)));
  // Reported, never inferred: whether the test ran at all, how many spans it admitted, and whether it actually
  // moved the lead. A pass that silently degrades to the old order must not look like one that decided something.
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "local_evidence.answerhood_order",
    label: "kernel.turn",
    counts: { pool: scoredRows.length, answering: rows.filter(row => row.answering).length },
    support: {
      status: !coverageUnits.length
        ? "bypassed_not_applicable"
        : rows.some(row => row.answering) && rows.some(row => !row.answering) ? "active" : "bypassed_not_applicable",
      coverageUnits: coverageUnits.slice(0, 8),
      leadChanged: Boolean(rows.length) && String(rows[0]!.span.id) !== String([...scoredRows].sort((a, b) =>
        b.score - a.score || b.span.alpha - a.span.alpha || String(a.span.id).localeCompare(String(b.span.id)))[0]?.span.id)
    }
  });
  const pinned = rows.filter(row => row.explicitContextAligned || row.semanticFrameBoundAligned || (
    priorityIds.has(String(row.span.id)) &&
    (evidenceExactSourceAnchorMatches(row.span, anchors) || evidenceTitleDistinctAnchorMatches(row.span, anchors))
  ));
  return uniqueEvidenceById([...pinned.map(row => row.span), ...rows.map(row => row.span)]).slice(0, 16);
}


 function requestOrderedUnits(text: string): string[] {
  return splitPriorUnits(normalizePriorKey(text.replace(/[?!.]+$/u, "")))
    .map(unit => unit.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}


export function trailingInitialismTokensForAnchor(text: string, anchor: string): string[] {
  // Language-neutral by construction: a candidate is any short token
  // trailing a full, already-recognized multi-word subject anchor -- e.g.
  // "star trek tos" or "スタートレック tos" -- rather than a fixed
  // English stopword list, which would silently fail for every other
  // language this kernel is required to support. Requiring the anchor's
  // complete unit sequence (not just its last word) and trailing-only
  // (not leading) keeps ordinary surrounding words ("...known for?") from
  // being mistaken for a disambiguator: real initialisms are short and
  // follow the full subject phrase, they don't precede or partially
  // overlap it.
  //
  // A digit run trailing a single-word name is the same disambiguator, and the multi-word requirement above
  // was hiding it: "Apollo 11" reduces to the one unit "apollo", so nothing carried the 11 and the request
  // searched the Greek god. The corpus indexes anchor:bi:apollo|11 with 99 postings, 32 of them the Apollo 11
  // article, so the discriminating feature existed the whole time and was never asked for. Digits are the one
  // trailing shape that cannot be an ordinary word of any language, which is why the single-word case is
  // narrowed to them: a word trailing a one-word anchor is usually just the rest of the sentence.
  const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
  const namedSingleAnchor = anchorUnits.length === 1 && [...(anchorUnits[0] ?? "")].length >= 5;
  if (anchorUnits.length < 2 && !namedSingleAnchor) return [];
  const units = requestOrderedUnits(text);
  const out: string[] = [];
  for (let index = 0; index + anchorUnits.length < units.length; index++) {
    const matches = anchorUnits.every((anchorUnit, offset) => units[index + offset] === anchorUnit);
    if (!matches) continue;
    const next = units[index + anchorUnits.length] ?? "";
    const digitQualifier = /^\p{Number}+$/u.test(next);
    if (next.length >= 2 && next.length <= 4 && (anchorUnits.length >= 2 || digitQualifier)) out.push(next);
  }
  return uniqueKernelStrings(out);
}


export function requestInitialismCandidates(text: string, anchors: readonly string[]): string[] {
  return uniqueKernelStrings(anchors.flatMap(anchor => trailingInitialismTokensForAnchor(text, anchor)));
}


export function evidenceTitleInitialismMatches(span: EvidenceSpan, initialismTokens: readonly string[]): boolean {
  if (!initialismTokens.length) return false;
  const title = evidenceTitle(span);
  if (!title) return false;
  const words = title.match(/\p{L}[\p{L}\p{N}]*/gu) ?? [];
  if (words.length < 2) return false;
  const initials = words.map(word => (word[0] ?? "").toLocaleLowerCase());
  for (const token of initialismTokens) {
    if (token.length < 2 || token.length > initials.length) continue;
    const suffix = initials.slice(initials.length - token.length).join("");
    if (suffix === token) return true;
  }
  return false;
}


export function evidenceWithGraphPreviewWindows(text: string, evidence: readonly EvidenceSpan[], nodes: readonly GraphNode[], preserveIds: ReadonlySet<string> = new Set()): EvidenceSpan[] {
  const requestFeatures = featureSet(text, 256);
  const previewsByEvidenceId = new Map<string, string[]>();
  for (const node of nodes) {
    const representation = jsonRecord(node.representation);
    const preview = sourceTextSurface(kernelString(representation.preview) ?? kernelString(representation.textPreview) ?? "", 2400);
    if (!preview) continue;
    const ids = uniqueKernelStrings([
      ...node.evidenceIds.map(String),
      ...kernelStringArray(representation.evidenceIds)
    ]);
    for (const id of ids) {
      const rows = previewsByEvidenceId.get(id) ?? [];
      rows.push(preview);
      previewsByEvidenceId.set(id, rows);
    }
  }
  return evidence.map(span => {
    if (preserveIds.has(String(span.id)) || sourceProjectionDocumentation(span)) return span;
    const previews = previewsByEvidenceId.get(String(span.id)) ?? [];
    if (!previews.length) return span;
    const currentFull = sourceTextSurface(evidenceWindowText(span), 0);
    const current = sourceTextSurface(currentFull, 2400);
    const currentScore = weightedJaccard(requestFeatures, featureSet(current, 128));
    const selected = previews
      .map(preview => ({ preview, score: weightedJaccard(requestFeatures, featureSet(preview, 128)) + Math.min(0.12, preview.length / 6000) }))
      .sort((a, b) => b.score - a.score || a.preview.length - b.preview.length)[0];
    if (selected && currentFull.length > Math.max(2400, selected.preview.length * 2)) return span;
    if (!selected || selected.score < Math.max(0.015, currentScore * 0.7)) return span;
    // Identity invariant: narrow into retrievalWindow only. Overwriting
    // text/textPreview here left byteStart/byteEnd/contentHash describing
    // the original span while text described a different, re-joined
    // string -- which made every span uncitable downstream.
    return { ...span, retrievalWindow: selected.preview };
  });
}


/** Rank every source sentence without discarding short or late facts. */
function bestSentenceWindowLexical(span: EvidenceSpan, requestFeatures: ReturnType<typeof featureSet>): number {
  let best = 0;
  for (const sentence of fastAnswerSentences(sourceTextSurface(evidenceWindowText(span), 0))) {
    if (!sentence.trim()) continue;
    const score = weightedJaccard(requestFeatures, featureSet(sentence, 128));
    if (score > best) best = score;
  }
  return best;
}

export function runtimeEvidenceWindowsForRequest(text: string, evidence: readonly EvidenceSpan[]): EvidenceSpan[] {
  const closedClass = corpusIdentitySignals()?.closedClass;
  if (!closedClass?.size) return [...evidence];
  return evidence.map(span => {
    const proposal = proposeSourceExactEvidenceAnswer({ requestText: text, selectedEvidence: [span],
      closedClassWords: closedClass, functionSymbols: closedClass });
    if (!proposal) return span;
    const selected = localEvidenceAnswerClaimSurface(proposal);
    return selected ? { ...span, retrievalWindow: selected } : span;
  });
}

/** @internal Focused session-evidence invariant; not re-exported by the package entrypoint. */
export function sessionOwnerObservationSurface(text: string, typedState?: JsonValue): boolean {
  const typed = typedSessionOwnerObservation(typedState);
  if (typed !== undefined) return typed;
  const clean = text.trim();
  if (!clean || endsWithUnicodeQuestionMark(clean)) return false;
  return /\p{Terminal_Punctuation}$/u.test(clean);
}


 function typedSessionOwnerObservation(value: JsonValue | undefined): boolean | undefined {
  const record = jsonRecord(value);
  const metadata = jsonRecord(record.metadata);
  const ownerMetadata = jsonRecord(metadata.metadata);
  const dialogueRows = [
    jsonRecord(record.dialogue),
    jsonRecord(metadata.dialogue),
    jsonRecord(ownerMetadata.dialogue)
  ];
  const turnActs = [
    jsonRecord(record.dialogueAct),
    jsonRecord(record.turnAct),
    ...dialogueRows.map(row => jsonRecord(row.turnAct))
  ];
  for (const act of turnActs) {
    if (act.schema !== "scce.dialogue.turn_act.v1") continue;
    const questionMass = kernelNumber(act.questionMass) ?? 0;
    const assertionMass = kernelNumber(act.assertionMass) ?? 0;
    if (questionMass >= 0.5 && questionMass > assertionMass) return false;
    if (assertionMass >= 0.5 && assertionMass > questionMass) return true;
  }
  const questionActs = [
    jsonRecord(record.questionAct),
    jsonRecord(metadata.questionAct),
    jsonRecord(ownerMetadata.questionAct),
    ...dialogueRows.map(row => jsonRecord(row.questionAct))
  ];
  for (const act of questionActs) {
    if (act.schema !== "scce.dialogue.question_act.v1") continue;
    if (act.active === true || kernelStringArray(act.requestedSlotIds).length > 0) return false;
  }
  return undefined;
}


export function endsWithUnicodeQuestionMark(text: string): boolean {
  const symbols = [...text.trim()];
  for (let index = symbols.length - 1; index >= 0; index--) {
    const symbol = symbols[index] ?? "";
    if (!symbol) continue;
    const codePoint = symbol.codePointAt(0);
    if (codePoint !== undefined && SESSION_QUESTION_TERMINAL_CODE_POINTS.has(codePoint)) return true;
    if (codePoint !== undefined && SESSION_EXCLAMATION_TERMINAL_CODE_POINTS.has(codePoint)) continue;
    if (/^[\p{Pe}\p{Pf}\p{Cf}"']$/u.test(symbol)) continue;
    return false;
  }
  return false;
}


export function sessionContextEvidenceEnabled(metadata: JsonValue | undefined): boolean {
  const record = jsonRecord(metadata);
  const runtime = jsonRecord(record.runtime);
  return record.sessionContextEvidence === true || runtime.sessionContextEvidence === true;
}


/** The span a source opens with: a chunk in the middle of a document has no lead sentence to boost. Pure. */
function documentOpeningSpan(span: EvidenceSpan): boolean {
  return span.charStart === 0;
}

const sourceLeadSpans = new WeakMap<EvidenceSpan, boolean>();
/** Per source, the admitted span carrying the largest share of the source's own identity units (title and derived
 *  identity), the opening block on ties. A source with no identity beyond its title keeps its opening block as lead;
 *  a book's licence header names the book and carries none of it, so a chapter is its lead. Relative, no threshold. */
function markSourceLeadSpans(spans: readonly EvidenceSpan[]): void {
  const best = new Map<string, { span: EvidenceSpan; coverage: number }>();
  for (const span of spans) {
    sourceLeadSpans.set(span, false);
    const identity = evidenceIdentity(span);
    if (!identity) { if (documentOpeningSpan(span)) sourceLeadSpans.set(span, true); continue; }
    const units = [...new Set(anchorSymbolUnits(`${evidenceTitle(span)} ${identity}`))];
    const text = new Set(anchorSymbolUnits(span.text));
    const coverage = units.length ? units.filter(unit => text.has(unit)).length / units.length : 0;
    const key = String(span.sourceVersionId ?? span.sourceId);
    const current = best.get(key);
    if (!current || coverage > current.coverage || (coverage === current.coverage && documentOpeningSpan(span) && !documentOpeningSpan(current.span))) best.set(key, { span, coverage });
  }
  for (const { span } of best.values()) sourceLeadSpans.set(span, true);
}

/** The span whose lead sentence may carry a source's title boost: its marked lead when identity was measured, else its opening block. */
function documentLeadSpan(span: EvidenceSpan): boolean {
  return sourceLeadSpans.get(span) ?? documentOpeningSpan(span);
}

/** Subject units licensed by the selected source's own identity, rather than by a whole-request fallback anchor. */
function sourceOwnedSubjectUnitSet(
  requestText: string,
  evidence: readonly EvidenceSpan[],
  functionSymbols?: ReadonlySet<string>
): Set<string> {
  // Title only, not the identity bag: the identity is the document's leading
  // content words, so on the Zorblax sample document it contains "founded"
  // itself, which made the founder question read as definitional and emptied
  // the relation ranking -- the director sentence then won on score (live
  // 2026-12-17). A subject is what the source calls itself, not every word
  // its opening happens to contain.
  const sourceIdentityUnits = uniqueKernelStrings(evidence.flatMap(span =>
    requestUnitsFromText(evidenceTitle(span))));
  return new Set(namedSubjectAnchors(requestText)
    .flatMap(anchor => splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean))
    .filter(unit => sourceIdentityUnits.some(sourceUnit => requestUnitMatchesSurface(unit, sourceUnit, functionSymbols))));
}

export function localEvidenceAnswerSurface(input: {
  requestText: string;
  selectedEvidence: readonly EvidenceSpan[];
  boundProposition?: SourceBoundRequestProposition;
  /** Values the turn's realization contract already bound to the request's relation; a sentence supplying one leads. */
  boundValues?: readonly string[];
  /** The spans that binding was verified to occur in: the answerhood gate reads a resolution, never a coincidence. */
  boundValueEvidenceIds?: ReadonlySet<string>;
  temporalEvidence?: readonly EvidenceSpan[];
  entailment?: Pick<TurnResult["entailment"], "contradiction" | "evidenceIds" | "force">;
  semanticProof?: { verdict: string; contradiction: number; conflictingEvidenceIds?: readonly string[] };
  translationTarget?: string;
  sessionContextEvidence?: boolean;
  explicitContextEvidenceIds?: ReadonlySet<string>;
  semanticFrameBoundEvidenceIds?: ReadonlySet<string>;
  closedClassWords?: ReadonlySet<string>;
  /** Symbols the corpus itself treats as function material, ranked by Kneser-Ney continuation counts. */
  functionSymbols?: ReadonlySet<string>;
  responseSentenceBudget?: number;
}): LocalEvidenceAnswerCandidate | undefined {
  if (input.translationTarget) return undefined;
  const plan = localEvidenceAnswerPlan(input);
  if (!plan) return undefined;
  return evidenceAnswerCandidateForPlan(plan);
}

function evidenceAnswerCandidateForPlan(plan: LocalEvidenceAnswerPlan): LocalEvidenceAnswerCandidate {
  return {
    answer: "",
    evidence: plan.evidence,
    audit: toJsonValue({
      ...jsonRecord(plan.audit),
      answerPlanId: plan.planId,
      answerKindId: plan.kindId,
      slotIds: Object.keys(plan.slotSurfaces),
      mouthRealizationRequired: true,
      fakeEvidenceForbidden: true
    }),
    plan
  };
}

export function proposeSourceExactEvidenceAnswer(input: {
  requestText: string;
  selectedEvidence: readonly EvidenceSpan[];
  boundProposition?: SourceBoundRequestProposition;
  semanticFrameBoundEvidenceIds?: ReadonlySet<string>;
  explicitContextEvidenceIds?: ReadonlySet<string>;
  boundValues?: readonly string[];
  boundValueEvidenceIds?: ReadonlySet<string>;
  /**
   * Sentence budget from the request's LEARNED response form
   * (`requirementField.responseForm.surfaceLayout.sentencesPerBlock`) --
   * enumeration-shaped requests get the selected span's contiguous lead
   * block instead of a single sentence. 1 (the default) preserves the
   * classic single-sentence behavior exactly.
   */
  responseSentenceBudget?: number;
  /** The learned closed class (role language plus request scaffolding); when present, the relation asked about is required. */
  closedClassWords?: ReadonlySet<string>;
  /** Symbols the corpus itself treats as function material, ranked by Kneser-Ney continuation counts. */
  functionSymbols?: ReadonlySet<string>;
}): LocalEvidenceAnswerCandidate | undefined {
  markSourceLeadSpans(input.selectedEvidence);
  const promoted = input.selectedEvidence.filter(span => span.status === "promoted" || promotedSessionEvidence(span));
  if (!promoted.length) return undefined;
  if (input.boundProposition) {
    const plan = boundPropositionAnswerPlan(input.boundProposition, input.requestText, promoted);
    return plan ? evidenceAnswerCandidateForPlan(plan) : undefined;
  }
  // A request implying a temporal counterexample (e.g. "did X invent Y?"
  // when Y's evidence-attested history predates X's lifespan) needs the
  // richer, multi-sentence temporalCounterexampleAnswerPlan in
  // localEvidenceAnswerPlan -- pairing the counterexample marker sentence
  // with its development context, not this function's single
  // highest-scoring sentence. Defer to that path instead of returning a
  // single generic sentence that happens to score well here.
  // A near-duplicate request is a quotation with a hole, not a temporal
  // question: the anachronism check hijacked every year-hole cloze.
  const proposeSequences = requestSentenceSequences(input.requestText);
  const proposeNearDuplicate = proposeSequences.length > 0
    && promoted.some(span => spanContainsRequestNearDuplicateSentence(span, proposeSequences));
  // Single admission authority; a private copy of this filter silently
  // dropped content-admitted (near-duplicate) spans at the answer stage.
  const anchored = sourceIdentityAdmissibleEvidenceForRequest(
    input.requestText,
    promoted,
    input.semanticFrameBoundEvidenceIds ?? new Set(),
    input.closedClassWords
  );
  const evidence = anchored.required ? anchored.evidence : promoted;
  if (!evidence.length) return undefined;
  const requestFeatures = featureSet(input.requestText, 256);
  const requestUnits = requestUnitSet(input.requestText);
  // The lead boost below exists so a deep-article sentence that merely
  // repeats the topic name several times can't outrank the article's own
  // opening definition -- but as an unconditional flat boost it also made
  // the opener unbeatable when a deeper sentence covered strictly more of
  // the request's actual content terms (verified live in the sealed eval:
  // "Who played Benjamin Sisko" always got DS9's opening definition, never
  // the sentence naming Avery Brooks; three sentence-ranking-side fix
  // attempts each broke definitional questions and were reverted, because
  // they attacked overlap scoring instead of the boost's blindness). The
  // discriminating signal is the request's units NET OF the span's own
  // title units: choosing this titled source already satisfied the title
  // terms, so only the remaining content terms ("played", "created",
  // "sisko", ...) say which sentence actually answers. (Request ANCHORS are
  // deliberately not the exclusion set -- anchor extraction emits request
  // n-grams that can swallow real content terms like "played".) The boost
  // stays with the lead when the lead covers those content terms at least
  // as well as any other sentence (definitional questions: the opener
  // contains "created", ties keep the lead); it transfers -- once, to the
  // best-covering sentence -- only when a deeper sentence strictly beats
  // every lead sentence on them.
  const rows = evidence.flatMap(span => {
    // Rank REAL sentences in the exact normalization space the mouth's
    // source-excerpt verifier compares in. fastAnswerSentences' cleaning
    // could fail to split a quote-heavy region, producing one giant
    // "sentence" block that hoovers up unit overlap from everything it
    // swallowed and wins the ranking on content it never surfaces
    // (verified live: "Who played Captain James T. Kirk..." selected a
    // block whose visible head was the retronym sentence). Sentences
    // split from tidySurfaceText are verbatim substrings of the span by
    // construction, so whatever wins here survives excerpt verification
    // unchanged. The owner span already bounds the source scan.
    const tidySpanText = tidySurfaceText(span.text);
    let sentences = splitTidySurfaceSentences(span.text);
    // Splitter mismatch guard: inject the
    // near-duplicate gate's matching sentences when verbatim-preserving.
    if (proposeSequences.length) {
      const gateMatches = fastAnswerSentences(sourceTextSurface(evidenceWindowText(span), 6000))
        .filter(candidate => proposeSequences.some(sequence =>
          surfaceRequestOrderedAdjacentPairFraction(candidate, sequence) >= 0.5))
        .filter(candidate => tidySpanText.includes(candidate) && !sentences.includes(candidate));
      if (gateMatches.length) sentences = [...gateMatches, ...sentences].slice(0, 80);
    }
    const titleMatches = anchored.anchors.length > 0
      && evidenceTitleDistinctAnchorMatches(span, anchored.anchors);
    const titleUnits = new Set(requestUnitsFromText(evidenceTitle(span)));
    // Net of the title, the learned closed class, and the short word the request opens with: "What is
    // acupuncture?" transferred the lead boost to whichever deep sentence happened to contain "what".
    const scaffolding = learnedRequestScaffoldingUnits(input.requestText, input.closedClassWords);
    const contentRequestUnits = new Set([...requestUnits].filter(unit =>
      ![...titleUnits].some(titleUnit => requestUnitMatchesSurface(unit, titleUnit))
      && !input.closedClassWords?.has(unit)
      && !scaffolding.has(unit)));
    // Cross-span source affinity: content-net overlap is asymmetric across
    // sources (request words inside THIS span's title are excluded here
    // but count as "content" for a sibling source whose title lacks them
    // -- verified live: sealed TOS questions drew their answers from the
    // DS9 article because "original"/"series" scored as content there).
    // Weighting each span by how completely the request covers its title
    // restores symmetry: the source the request names most completely
    // wins, in either direction, with no language assumptions.
    const titleUnitList = [...titleUnits];
    const titleRequestCoverage = titleUnitList.length
      ? titleUnitList.filter(titleUnit =>
        [...requestUnits].some(unit => requestUnitMatchesSurface(unit, titleUnit))).length / titleUnitList.length
      : 0;
    // The primary anchor's own article carries the topic; another titled source that also fits gets most, not all, of the affinity.
    const primaryAnchor = anchored.anchors[0];
    const primaryTitle = Boolean(primaryAnchor) && (evidenceTitleDistinctAnchorMatches(span, [primaryAnchor!]) || evidenceExactSourceAnchorMatches(span, [primaryAnchor!]));
    const sourceAffinityBoost = titleMatches ? calibrated("ranking.source_affinity_weight") * titleRequestCoverage * (primaryTitle ? 1 : calibrated("ranking.exact.source_affinity_secondary_title_factor")) : 0;
    let contentBoostIndex = -1;
    // Only the document's opening block has a lead to transfer from: in a mid-article chunk the first two
    // "sentences" are whatever the cut left, their coverage is zero, and the boost went to any sentence with a
    // content word -- "The Athens area encompasses a variety of terrain ... the capital is the only major city in
    // Europe" beat "'Athens' is the capital and largest city of Greece" by exactly that (live 2026-09-10).
    if (titleMatches && contentRequestUnits.size && documentLeadSpan(span)) {
      // Coverage is independent of the source's capitalization.
      const coverage = sentences
        .map((sentence, index) => ({
          index,
          contentOverlap: requestUnitOverlapForSurface(sentence, contentRequestUnits),
          fullOverlap: requestUnitOverlapForSurface(sentence, requestUnits)
        }));
      const leadContent = Math.max(0, ...coverage.filter(row => row.index <= 1).map(row => row.contentOverlap));
      const best = [...coverage].sort((left, right) =>
        right.contentOverlap - left.contentOverlap
        || right.fullOverlap - left.fullOverlap
        || left.index - right.index)[0];
      if (best && best.contentOverlap > leadContent) contentBoostIndex = best.index;
    }
    return sentences.map((sentence, index) => {
      // Same doctrine as the transfer logic above, applied to the overlap
      // term itself: once this span's title matches the request anchors,
      // repeating title words earns a sentence nothing -- otherwise a
      // lexically-empty sentence that restates the full title outscores
      // the sentence carrying the actual content terms (verified live:
      // "Who created Star Trek: The Original Series?" selected the
      // retronym sentence, which answers nothing, over the lead that
      // names Roddenberry, purely on five title-unit hits).
      const unitOverlap = titleMatches && contentRequestUnits.size
        ? requestUnitOverlapForSurface(sentence, contentRequestUnits)
        : requestUnitOverlapForSurface(sentence, requestUnits);
      const anchorBoost = sourceSurfaceMatchesAnyAnchor(sentence, anchored.anchors) ? calibrated("ranking.anchor_boost") : 0;
      // Must outweigh unitOverlap*0.92's realistic ceiling (~3 units); see
      // the coverage-transfer note above for when it moves off the lead.
      // A book's opening block is a licence header, not a lead: the boost needs the opening to name the source.
      const titleLeadBoost = titleMatches
        && (contentBoostIndex >= 0 ? index === contentBoostIndex : (documentLeadSpan(span) && index <= 1))
        && (contentBoostIndex >= 0 || evidenceTitleAppearsInSurface(span, sentence))
        ? calibrated("ranking.title_lead_boost")
        : 0;
      // Sentence-completeness prior: in cased scripts a well-formed
      // sentence opens with an uppercase letter, digit, or opening
      // punctuation. A lowercase-initial "sentence" is a fragment left by
      // markup or splitting noise (verified live: an image-caption tail
      // "as Captain James T. Kirk in action, ..." outranked the article's
      // real cast sentence). Uncased scripts are exempt by construction.
      const fragmentPenalty = danglingTailFragment(sentence) ? calibrated("ranking.fragment_penalty") : 0;
      // Quoted source material precedes approximate overlap.
      const nearDuplicateFraction = proposeSequences.reduce((best, sequence) =>
        Math.max(best, surfaceRequestOrderedAdjacentPairFraction(sentence, sequence, titleUnits)), 0);
      const nearDuplicateBoost = nearDuplicateFraction >= calibrated("ranking.near_duplicate_fraction_floor") && !promotedSessionEvidence(span)
        ? calibrated("ranking.near_duplicate_weight") * nearDuplicateFraction
        : 0;
      return {
        span,
        sentence,
        index,
        suppliesBoundValue: input.boundValueEvidenceIds?.has(String(span.id)) === true
          && (input.boundValues ?? []).some(value => surfaceContainsBoundValue(sentence, value)),
        nearDuplicate: nearDuplicateBoost > 0,
        score: unitOverlap * calibrated("ranking.unit_overlap_weight")
          + weightedJaccard(requestFeatures, featureSet(sentence, 256)) * calibrated("ranking.lexical_similarity_weight")
          + anchorBoost
          + titleLeadBoost
          + sourceAffinityBoost
          + nearDuplicateBoost
          + Math.max(0, calibrated("ranking.exact.source_order_bonus") - index * calibrated("ranking.exact.source_order_decay"))
          - fastAnswerLongSentencePenalty(sentence)
          - fragmentPenalty
      };
    });
  })
    // Heading/list clozes duplicate real but short surfaces ("== Cultural impact ==").
    // Serialized apparatus is never a candidate answer. Measured at sentence granularity, never at span
    // granularity: an article whose span also holds a results table keeps its prose lead.
    .filter(row => !isHeadingSurface(row.sentence)
      && (row.nearDuplicate || row.suppliesBoundValue || !endsWithUnicodeQuestionMark(row.sentence))
      && !cliticOpeningFragment(row.sentence) && !isStructuralResidueSurface(row.sentence))
    // The duplicated sentence outranks everything: a unit-rich table blob
    // can beat the boost on raw overlap count.
    .sort((left, right) => Number(right.nearDuplicate) - Number(left.nearDuplicate)
      || Number(right.suppliesBoundValue) - Number(left.suppliesBoundValue)
      || right.score - left.score || left.index - right.index || String(left.span.id).localeCompare(String(right.span.id)));
  const scaffolding = learnedRequestScaffoldingUnits(input.requestText, input.closedClassWords);
  const coverageUnits = requestContentEvidenceUnits(input.requestText)
    .filter(unit => !scaffolding.has(unit));
  // Presence is the contract: the caller selected a language scope and asks
  // for relation-qualified answerhood. An explicitly empty learned set does
  // not license the older one-third overlap rule; it means the scope cannot
  // yet distinguish scaffolding from relation material, so the strict check
  // must abstain unless a source-bound value already resolves the demand.
  const relationRequired = input.closedClassWords !== undefined;
  const covers = (row: { sentence: string; span: EvidenceSpan; nearDuplicate: boolean }) =>
    row.nearDuplicate || input.explicitContextEvidenceIds?.has(String(row.span.id)) === true
      || (!isLearnedPriorEvidence(row.span) && (!relationRequired ? evidenceTopicMatchesRequest([row.sentence], row.span, coverageUnits, input.requestText)
      : answerCoversRequest([row.sentence], row.span, coverageUnits, input.requestText, {
        relationRequired, languageClosedClassWords: input.functionSymbols,
        boundValues: input.boundValueEvidenceIds?.has(String(row.span.id)) ? input.boundValues : []
      })));
  // A request that names its subject and asks nothing else is answered by the subject's own opening sentence when
  // a titled source has one: an encyclopedic lead predicates about its subject by construction, even when it names
  // the subject in a longer form the anchor test cannot see ("Augusta Ada King, Countess of Lovelace ... also known
  // as Ada Lovelace" lost the predication check to a Starfield trivia bullet, live 2026-09-10).
  // The named subject's own units, not every derived anchor phrase: derived anchors carry neighbouring request words
  // ("played benjamin sisko"), which would make a relation look like part of the name.
  const subjectUnitSet = sourceOwnedSubjectUnitSet(input.requestText, evidence, input.functionSymbols);
  const definitional = subjectUnitSet.size > 0 && coverageUnits.every(unit => subjectUnitSet.has(unit));
  const openingRow = definitional
    ? rows.find(row => covers(row) && row.index <= 1 && documentLeadSpan(row.span) && anchored.anchors.length > 0
      && evidenceTitleDistinctAnchorMatches(row.span, anchored.anchors) && isProseSentence(row.sentence))
    : undefined;
  // Two sentences can both name the subject while only one says anything about it. Nothing above separates them:
  // "The character was portrayed by Sylvie Briggs, alongside characterisations of Charles Babbage and Noor Inayat
  // Khan." beat "Charles Babbage and Ada Lovelace conceived the first programmable computer" by 0.056 for "Who was
  // Charles Babbage?", entirely on the document-position prior -- a where-it-sits artefact deciding a what-it-says
  // question. The turn's own proposition compiler already draws the distinction: the subject of a predication lands
  // in the atom's leading role, a passing mention lands in a trailing one. Preference, not a weight -- when no
  // candidate predicates about the anchor the original ordering stands, so this can only reorder, never exclude.
  // Bounded: compiling propositions is turn-time work, and only sentences already near the top can win anyway.
  // Among the top covering sentences, what a sentence says of the request comes first: the one carrying the most
  // of the request's relation units wins outright ("Her contributions included publishing an algorithm" over the
  // lead, for "what did she contribute?"). Predication about the subject and then the document's opening block
  // only break ties among sentences that cover equally -- the opening block states the standing fact, the body
  // its history ("From 1826 to 1846, Tuscaloosa served as Alabama's capital" outranked the lead's Montgomery, and
  // "The Athens area encompasses ..." outranked "'Athens' is the capital and largest city of Greece", live
  // 2026-09-10). Preferences, never exclusions: the original order stands where nothing separates candidates.
  const relationRankUnits = coverageUnits.filter(unit => !subjectUnitSet.has(unit));
  const relationCoverage = (row: { sentence: string }) => {
    const units = memoizedSurfaceUnits(row.sentence).map(stripOuterPriorSeparators);
    return relationRankUnits.filter(unit => units.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length;
  };
  // The rerank window must reach past the relevance head: the answering
  // sentence of a category question ("Jupiter is ... the largest planet
  // in the Solar System") can sit below eight lexically denser sentences
  // that merely repeat the category, and a window that never sees it
  // cannot prefer it (measured live, 2026-12-17). Covers() is memoized
  // unit work; 64 rows bounds it.
  const covering = !openingRow ? rows.slice(0, Math.max(ANCHOR_PREDICATION_RERANK_LIMIT, 64)).filter(covers) : [];
  // A unitless sentence cannot certify a request's typed quantity at proof time, so it is not generated ahead of one that can.
  const requestQuantityUnits = compiledQuantityUnits(input.requestText).filter(unit => coverageUnits.some(content => requestUnitMatchesSurface(content, unit)));
  const valueTyped = requestQuantityUnits.length
    ? covering.filter(row => compiledQuantityUnits(row.sentence).some(unit => requestQuantityUnits.some(requestUnit => requestUnitMatchesSurface(requestUnit, unit))))
    : [];
  const valueBound = covering.filter(row => row.suppliesBoundValue);
  const typedCovering = valueBound.length ? valueBound : valueTyped.length ? valueTyped : covering;
  const fullestCoverage = Math.max(0, ...typedCovering.map(relationCoverage));
  const fullestAll = typedCovering.filter(row => relationCoverage(row) === fullestCoverage);
  // Equal relation carriage still separates by predication shape: adjacent
  // coverage pairs and unqualified carriage. "Jupiter is ... the largest
  // planet in the Solar System" and "There are eight planets in the Solar
  // System" carry the same relation units; only the first predicates the
  // superlative of the category, and "eight" qualifies the second. The
  // Pacific lead likewise beats "third largest ocean". Preferences only:
  // a strictly better shape wins, ties keep the order below.
  const shapeOf = (row: { sentence: string }) => {
    const units = sentenceComparisonUnits(row.sentence);
    return {
      requestCarried: [...requestUnits].filter(unit => [...unit].length >= 4
        && units.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length,
      adjacency: coverageAdjacencyPairs(units, coverageUnits),
      proximity: coverageProximityPairs(units, coverageUnits, 3),
      unqualified: unqualifiedCoverageUnits(units,
        [...requestUnits].filter(unit => [...unit].length >= 4), requestUnits, input.functionSymbols)
    };
  };
  const bestRequestCarried = Math.max(0, ...fullestAll.map(row => shapeOf(row).requestCarried));
  const requestFullest = fullestAll.filter(row => shapeOf(row).requestCarried === bestRequestCarried);
  const bestAdjacency = Math.max(0, ...requestFullest.map(row => shapeOf(row).adjacency));
  const adjacentFullest = requestFullest.filter(row => shapeOf(row).adjacency === bestAdjacency);
  // Clause-distance carriage next: the Paris lead's "capital city of
  // France" (three units) over the Hugh Capet history sentence's distant
  // co-occurrence (eight), which the widened rerank window admitted and
  // predication-about-anchor then preferred (live phase J, 2026-12-17).
  const bestProximity = Math.max(0, ...adjacentFullest.map(row => shapeOf(row).proximity));
  const proximateFullest = adjacentFullest.filter(row => shapeOf(row).proximity === bestProximity);
  const bestUnqualified = Math.max(0, ...proximateFullest.map(row => shapeOf(row).unqualified));
  const fullest = proximateFullest.filter(row => shapeOf(row).unqualified === bestUnqualified);
  traceEvent((globalThis as { __sccTrace?: Parameters<typeof traceEvent>[0] }).__sccTrace, {
    stage: "local_evidence.proposal_shape",
    label: "kernel.turn",
    counts: { covering: covering.length, fullest: fullest.length },
    support: {
      coverageUnits: coverageUnits.slice(0, 8),
      rows: fullestAll.slice(0, 8).map(row => ({
        index: row.index,
        title: evidenceTitle(row.span),
        ...shapeOf(row),
        head: row.sentence.slice(0, 80)
      }))
    }
  });
  const predicating = anchored.anchors.length
    ? fullest.filter(row => sentencePredicatesAboutAnchors(row.sentence, anchored.anchors))
    : [];
  const openingFirst = (list: typeof rows) => [...list.filter(row => documentLeadSpan(row.span)), ...list.filter(row => !documentLeadSpan(row.span))];
  let selected = openingRow ?? openingFirst(predicating)[0] ?? openingFirst(fullest)[0] ?? rows.find(covers);
  // A fact and its qualifier often sit in adjacent sentences: the speed of
  // light's value ("It is exactly 299792458 m/s by definition") carries
  // neither "vacuum" nor "approximately", and the vacuum sentence carries no
  // value, so single-sentence answerhood either declines or speaks the
  // qualifier without the fact (measured live, SimpleWiki brain,
  // 2026-12-17). A contiguous pair from one span is the smallest surface
  // that can carry both; contiguity is the coherence guarantee, as with the
  // enumeration window below. The pair only stands in when no single
  // sentence covers.
  let pairSentences: string[] | undefined;
  const pairCovers = (span: EvidenceSpan, pair: string[]) => isLearnedPriorEvidence(span)
    && input.explicitContextEvidenceIds?.has(String(span.id)) !== true
    ? false
    : relationRequired
    ? answerCoversRequest(pair, span, coverageUnits, input.requestText, {
      relationRequired, languageClosedClassWords: input.functionSymbols, valueBearingPair: true,
      boundValues: input.boundValueEvidenceIds?.has(String(span.id)) ? input.boundValues : []
    })
    : evidenceTopicMatchesRequest(pair, span, coverageUnits, input.requestText);
  const coveringPair = (span: EvidenceSpan): string[] | undefined => {
    const sentences = splitTidySurfaceSentences(span.text)
      .filter(sentence => Boolean(sentence.trim()) && !isHeadingSurface(sentence)
        && !endsWithUnicodeQuestionMark(sentence) && !cliticOpeningFragment(sentence));
    const coveringPairs: Array<{ pair: string[]; index: number; quantity: boolean }> = [];
    for (let index = 0; index + 1 < sentences.length; index += 1) {
      const pair = [sentences[index]!, sentences[index + 1]!];
      if (pairCovers(span, pair)) {
        coveringPairs.push({ pair, index, quantity: /\p{Number}{2,}|\p{Number}[.,]\p{Number}/u.test(pair.join(" ")) });
      }
    }
    // The pair carrying the measured value outranks an earlier pair that
    // merely names the qualifier ("denoted by c 0 especially in vacuum"
    // before "exactly 299792458 m/s ... travels at this speed in a vacuum").
    coveringPairs.sort((left, right) => Number(right.quantity) - Number(left.quantity) || left.index - right.index);
    return coveringPairs[0]?.pair;
  };
  if (!selected) {
    for (const span of evidence) {
      const pair = coveringPair(span);
      if (!pair) continue;
      pairSentences = pair;
      selected = {
        span, sentence: pair.join(" "), index: 0, suppliesBoundValue: false,
        nearDuplicate: false, score: 0
      } as typeof rows[number];
      break;
    }
    if (!selected) {
      // Two-subject synthesis: no single sentence (or contiguous pair)
      // covers a request naming two subjects, so this used to decline
      // even when the admitted evidence states each subject's period.
      // The Allen-interval comparison over those periods was computed
      // in the turn and event-logged, never answered with. Compose the
      // two binding source sentences -- each verbatim in its own span,
      // each cited separately -- and carry the computed relation in
      // the audit. Only reached when nothing else covers, so it can
      // rescue a decline, never displace an answer; one period alone
      // still declines.
      const synthesis = twoSubjectTemporalSynthesisPlan(input.requestText, anchored.anchors, evidence);
      return synthesis ? evidenceAnswerCandidateForPlan(synthesis) : undefined;
    }
  }
  // Learned response-form sentence budget (lexical-gap fix for
  // enumeration-shaped requests): a request like "list the main characters
  // of X" names things the source expresses only as instances (names and
  // ranks in the article lead), so no single sentence can win on unit
  // overlap -- the highest-overlap sentence is whichever lead sentence
  // repeats the title, and the actual enumeration a few sentences later is
  // lexically unreachable. When the request's LEARNED response form (from
  // the hand-authored request-requirement corpus -- no keyword lists, works
  // for any language the corpus covers) declares a multi-sentence surface
  // layout, the plan returns a contiguous, document-order window of the
  // selected span's sentences instead of one: anchored at the span start
  // when the winner is a lead sentence (the lead block IS the enumeration
  // context), else at the winner. Contiguity is the coherence guarantee --
  // never stitched fragments from disjoint places.
  // A quotation with a hole is answered by the quoted sentence alone; the enumeration window is for enumeration requests.
  const sentenceBudget = selected.nearDuplicate ? 1 : Math.max(1, Math.min(8, Math.floor(input.responseSentenceBudget ?? 1)));
  // Ranked sentences are already tidy-space verbatim substrings of the
  // span (see the ranking block above), so the single-sentence answer
  // needs no remapping and the multi-sentence window below verifies by
  // construction.
  // A subject the span's title does not name is answered by the clause that binds it: "Who played Sisko?" was
  // answered with the whole 346-character sentence whose last clause is "Benjamin Sisko (played by Avery
  // Brooks)". The focused clause is a slice of the sentence, so every verbatim-substring guarantee still holds.
  const titleAnswersRequest = anchored.anchors.length > 0 && evidenceTitleDistinctAnchorMatches(selected.span, anchored.anchors);
  const focusedSentence = !selected.nearDuplicate && anchored.anchors.length > 0 && !titleAnswersRequest
    ? anchorFocusedAnswerSurface(selected.sentence, anchored.anchors, evidenceTitle(selected.span))
    : selected.sentence;
  let answerSentences = pairSentences ?? [focusedSentence && selected.sentence.includes(focusedSentence)
    && covers({ ...selected, sentence: focusedSentence }) ? focusedSentence : selected.sentence];
  if (!pairSentences && sentenceBudget > 1) {
    // The window is built in tidySurfaceText space -- the exact space
    // mouth.ts's source-excerpt verification compares answers to evidence
    // text in -- and self-verified as a substring before use, so the
    // multi-sentence answer keeps every downstream exactness guarantee
    // (excerpt preemption, certification, byte-verified citations). A
    // window that fails reconstruction falls back to the classic
    // single-sentence behavior rather than shipping an unverifiable
    // surface.
    const tidySpan = tidySurfaceText(selected.span.text);
    const tidySentences = splitTidySurfaceSentences(selected.span.text).filter(sentence => Boolean(sentence.trim()) && !isHeadingSurface(sentence));
    const matchIndex = tidySentences.findIndex(sentence =>
      sentence.includes(selected.sentence) || selected.sentence.includes(sentence));
    const start = selected.index <= 1 || matchIndex <= 1
      ? 0
      : Math.min(Math.max(0, matchIndex), Math.max(0, tidySentences.length - sentenceBudget));
    const window = tidySentences.slice(start, start + sentenceBudget);
    if (window.length > 1 && tidySpan.includes(window.join(" "))) {
      answerSentences = window;
    }
  }
  // A sentence that carries the request's relation but names its subject only by anaphora ("Her contributions
  // included publishing an algorithm...") is read with the sentence that names her: the two are spoken together,
  // contiguous and verified as a substring the same way the window above is. The subject test is the one
  // answerCoversRequest resolves through the preceding sentence; here that sentence becomes part of the answer.
  const sourceNamesSubject = (surface: string): boolean => titleAnswersRequest
    ? evidenceTitleAppearsInSurface(selected.span, surface)
    : sentenceNamesRequestSubject(surface, input.requestText);
  if (answerSentences.length === 1 && !sourceNamesSubject(answerSentences[0]!)) {
    const tidySpan = tidySurfaceText(selected.span.text);
    const tidySentences = splitTidySurfaceSentences(selected.span.text);
    const matchIndex = tidySentences.findIndex(sentence => sentence.includes(selected.sentence) || selected.sentence.includes(sentence));
    const preceding = matchIndex > 0 ? tidySentences[matchIndex - 1] : undefined;
    if (preceding && sourceNamesSubject(preceding) && isProseSentence(preceding)) {
      const pair = [preceding, tidySentences[matchIndex]!];
      if (tidySpan.includes(pair.join(" "))) answerSentences = pair;
    }
  }
  const plan: LocalEvidenceAnswerPlan = {
    planId: "ans.plan.source_exact.31a6c2f8",
    kindId: LOCAL_ANSWER_KIND_IDS.evidenceBoundary,
    evidence: [selected.span],
    slotSurfaces: {
      [LOCAL_ANSWER_SLOT_IDS.sentence]: answerSentences
    },
    maxSentences: answerSentences.length,
    proofExcerpts: answerSentences.map(sentence => ({ text: sentence, evidenceId: selected.span.id })),
    audit: toJsonValue({
      source: "kernel.turn.source_exact_proposal",
      basisClassId: "basis.source_exact.54d2a9be",
      evidenceIds: [String(selected.span.id)],
      sourceAnchorRequired: anchored.required,
      sourceAnchors: anchored.anchors,
      proposalScore: selected.score,
      proposalSentenceIndex: selected.index,
      nearDuplicate: selected.nearDuplicate,
      responseSentenceBudget: sentenceBudget,
      proofEnrichmentOptional: true,
      fakeEvidenceForbidden: true
    })
  };
  return {
    answer: "",
    evidence: [selected.span],
    audit: plan.audit,
    plan
  };
}



/**
 * The two period-binding sentences for a two-subject request, with the
 * Allen relation between their periods, or undefined when either
 * subject has no period in the admitted evidence or a binding sentence
 * is not verbatim in its span. Pure.
 */
function twoSubjectTemporalSynthesisPlan(
  requestText: string,
  anchors: readonly string[],
  evidence: readonly EvidenceSpan[]
): LocalEvidenceAnswerPlan | undefined {
  if (anchors.length < 2) return undefined;
  const { comparison } = subjectTemporalComparison(anchors, evidence, 0);
  if (!comparison) return undefined;
  const sides = [comparison.left, comparison.right].map(period => {
    const span = evidence.find(candidate => String(candidate.id) === period.evidenceId);
    if (!span || span.status !== "promoted" && !promotedSessionEvidence(span)) return undefined;
    const sentence = period.sentence.trim();
    // Verbatim in the tidy space the mouth verifies excerpts in, or it
    // does not ship: a re-joined sentence would fail certification.
    if (!sentence || !tidySurfaceText(span.text).includes(sentence)) return undefined;
    return { period, span, sentence };
  });
  if (sides.some(side => !side)) return undefined;
  const left = sides[0]!;
  const right = sides[1]!;
  if (left.sentence === right.sentence) return undefined;
  return {
    planId: "ans.plan.two_subject_temporal.v1",
    kindId: LOCAL_ANSWER_KIND_IDS.evidenceBoundary,
    evidence: uniqueEvidenceById([left.span, right.span]),
    slotSurfaces: {
      [LOCAL_ANSWER_SLOT_IDS.sentence]: [left.sentence, right.sentence]
    },
    maxSentences: 2,
    proofExcerpts: [
      { text: left.sentence, evidenceId: left.span.id },
      { text: right.sentence, evidenceId: right.span.id }
    ],
    audit: toJsonValue({
      source: "kernel.turn.two_subject_temporal_synthesis",
      requestText,
      relation: comparison.relation,
      inverseRelation: comparison.inverseRelation,
      disjoint: comparison.disjoint,
      sharedYearCount: comparison.sharedYears.length,
      left: { subject: comparison.left.subject, start: comparison.left.interval.start, end: comparison.left.interval.end, evidenceId: comparison.left.evidenceId },
      right: { subject: comparison.right.subject, start: comparison.right.interval.start, end: comparison.right.interval.end, evidenceId: comparison.right.evidenceId },
      fakeEvidenceForbidden: true
    })
  };
}

 function localEvidenceAnswerPlan(input: {
  requestText: string;
  selectedEvidence: readonly EvidenceSpan[];
  boundProposition?: SourceBoundRequestProposition;
  /** Values the turn's realization contract already bound to the request's relation; a sentence supplying one leads. */
  boundValues?: readonly string[];
  /** The spans that binding was verified to occur in: the answerhood gate reads a resolution, never a coincidence. */
  boundValueEvidenceIds?: ReadonlySet<string>;
  temporalEvidence?: readonly EvidenceSpan[];
  entailment?: Pick<TurnResult["entailment"], "contradiction" | "evidenceIds" | "force">;
  semanticProof?: { verdict: string; contradiction: number; conflictingEvidenceIds?: readonly string[] };
  sessionContextEvidence?: boolean;
  explicitContextEvidenceIds?: ReadonlySet<string>;
  semanticFrameBoundEvidenceIds?: ReadonlySet<string>;
  closedClassWords?: ReadonlySet<string>;
  functionSymbols?: ReadonlySet<string>;
  responseSentenceBudget?: number;
}): LocalEvidenceAnswerPlan | undefined {
  const evidence = input.selectedEvidence.filter(span => span.status === "promoted" || promotedSessionEvidence(span));
  if (!evidence.length) return undefined;
  if (input.boundProposition && input.semanticProof?.verdict !== SEMANTIC_VERDICT.CONTRADICTED) {
    return boundPropositionAnswerPlan(input.boundProposition, input.requestText, evidence);
  }
  const temporalEvidence = (input.temporalEvidence ?? evidence)
    .filter(span => span.status === "promoted" || promotedSessionEvidence(span));
  // Same near-duplicate exemption as proposeSourceExactEvidenceAnswer.
  const planSequences = requestSentenceSequences(input.requestText);
  const planNearDuplicate = planSequences.length > 0
    && evidence.some(span => spanContainsRequestNearDuplicateSentence(span, planSequences));
  if (!planNearDuplicate) {
    // A found counterexample answers; merely expecting one must not veto the evidence-boundary answer below.
    const counterexample = temporalCounterexampleAnswerPlan(input.requestText, temporalEvidence);
    if (counterexample) return counterexample;
  }
  // Single admission authority (same fix as proposeSourceExactEvidenceAnswer).
  const anchored = sourceIdentityAdmissibleEvidenceForRequest(input.requestText, evidence, input.semanticFrameBoundEvidenceIds ?? new Set(), input.closedClassWords);
  const answerAnchoredEvidence = anchored.evidence;
  const explicitContextEvidence = input.explicitContextEvidenceIds?.size
    ? evidence.filter(span => input.explicitContextEvidenceIds?.has(String(span.id)))
    : [];
  if (anchored.required && !answerAnchoredEvidence.length && !explicitContextEvidence.length) return undefined;
  const answerEvidence = answerAnchoredEvidence.length
    ? answerAnchoredEvidence
    : explicitContextEvidence.length
      ? explicitContextEvidence
      : sourceCoherentUnanchoredEvidence(input.requestText, evidence);
  if (!answerEvidence.length) return undefined;
  const contradiction = Math.max(input.entailment?.contradiction ?? 0, input.semanticProof?.contradiction ?? 0);
  if (input.semanticProof?.verdict === SEMANTIC_VERDICT.CONTRADICTED && input.semanticProof.conflictingEvidenceIds?.length) {
    return sourceConflictAnswerPlan({ ...input, selectedEvidence: answerEvidence, conflictingEvidenceIds: input.semanticProof.conflictingEvidenceIds });
  }
  const collection = sourceCollectionForRequest({ requestText: input.requestText,
    evidence: answerAnchoredEvidence.filter(span => evidenceTitledForRequestSubject(input.requestText, [span])),
    closedClassWords: input.closedClassWords ?? new Set(), titleForEvidence: evidenceTitle });
  if (collection) return { planId: "ans.plan.source_structured_collection.v1", kindId: LOCAL_ANSWER_KIND_IDS.collection,
    evidence: collection.evidence, slotSurfaces: { [LOCAL_ANSWER_SLOT_IDS.memberList]: collection.members },
    maxSentences: collection.members.length, proofExcerpts: collection.excerpts,
    audit: toJsonValue({ source: "kernel.turn.source_structured_collection", evidenceBound: true, sourceAnchorMatched: true,
      evidenceIds: collection.evidence.map(span => String(span.id)), members: collection.members.length }) };
  const selected = proposeSourceExactEvidenceAnswer({
    requestText: input.requestText,
    selectedEvidence: answerEvidence,
    semanticFrameBoundEvidenceIds: input.semanticFrameBoundEvidenceIds,
    explicitContextEvidenceIds: input.explicitContextEvidenceIds,
    closedClassWords: input.closedClassWords,
    functionSymbols: input.functionSymbols,
    boundValues: input.boundValues,
    boundValueEvidenceIds: input.boundValueEvidenceIds,
    boundProposition: input.boundProposition,
    responseSentenceBudget: input.responseSentenceBudget
  });
  if (!selected) return undefined;
  return {
    ...selected.plan,
    audit: toJsonValue({ ...jsonRecord(selected.plan.audit),
      source: "kernel.turn.source_content_plan",
      evidenceBound: selected.evidence.length > 0,
      evidenceCount: selected.evidence.length,
      sourceAnchorMatched: !anchored.required || selected.evidence.some(span => answerAnchoredEvidence.includes(span)
        || input.explicitContextEvidenceIds?.has(String(span.id)) === true),
      sessionBound: selected.evidence.some(promotedSessionEvidence),
      explicitContextBound: selected.evidence.some(span => input.explicitContextEvidenceIds?.has(String(span.id)) === true),
      proofAnnotation: { verdict: input.semanticProof?.verdict ?? null, contradiction }
    })
  };
}

function boundPropositionAnswerPlan(binding: SourceBoundRequestProposition, requestText: string,
  evidence: readonly EvidenceSpan[]): LocalEvidenceAnswerPlan | undefined {
  const surface = currentSourcePropositionSurfaces(binding, requestText, evidence)[0];
  const owner = surface && evidence.find(span => String(span.id) === surface.evidenceId);
  if (!surface || !owner) return undefined;
  return { planId: "ans.plan.source_bound_proposition.v1", kindId: LOCAL_ANSWER_KIND_IDS.evidenceBoundary,
    evidence: [owner], slotSurfaces: { [LOCAL_ANSWER_SLOT_IDS.sentence]: surface.text }, maxSentences: 1,
    proofExcerpts: [{ text: surface.text, evidenceId: owner.id }], audit: toJsonValue({ source: "source_owned_proposition.graph_binding",
      relationId: binding.relationId, hyperedgeIds: binding.hyperedgeIds, evidenceId: owner.id }) };
}


/** A chunk cut inside a word leaves its clitic as the opening: "'s well-developed ferry system". Never a sentence. */
export function cliticOpeningFragment(sentence: string): boolean {
  // One or two letters after the apostrophe and then a boundary: 's, 't, 'll, 're. A quoted title ("'Star Trek...") is not one.
  return /^['’]\p{L}{1,2}(?!\p{L})/u.test(sentence.trimStart());
}

export function learnedRequestScaffoldingUnits(requestText: string, closedClassWords: ReadonlySet<string> = corpusIdentitySignals()?.closedClass ?? new Set()): ReadonlySet<string> {
  const learned = new Set([...closedClassWords].flatMap(corpusIdentityUnits));
  return new Set(corpusIdentityUnits(requestText).filter(unit => learned.has(unit)));
}

/** Compatibility for callers needing a single, unambiguous learned scaffolding unit. */
export function requestLeadingScaffoldingUnit(requestText: string, closedClassWords?: ReadonlySet<string>): string | undefined {
  const units = learnedRequestScaffoldingUnits(requestText, closedClassWords);
  return units.size === 1 ? units.values().next().value : undefined;
}

/** A sentence that ends on a comma, a bare conjunction-length word after a comma, or no terminal mark at all:
 *  the splitter stopped at a line break or a stripped citation, not at the end of a claim. Structural only. */
 function danglingTailFragment(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return true;
  const last = [...trimmed].pop() ?? "";
  if (/[.!?…;:"”'’)\]»]/u.test(last)) return false;
  if (/[,\-–—(\[«]$/u.test(trimmed)) return true;
  const words = trimmed.split(/\s+/u);
  const lastWord = words[words.length - 1] ?? "";
  // The final word is short and lowercase after a comma-bearing clause: "... , Andrew Jackson and".
  return trimmed.includes(",") && [...lastWord].length <= 3 && lastWord === lastWord.toLocaleLowerCase();
}


 function sourceCoherentUnanchoredEvidence(requestText: string, evidence: readonly EvidenceSpan[]): EvidenceSpan[] {
  const contentUnits = requestContentEvidenceUnits(requestText);
  if (!contentUnits.length) return [];
  const compatible = evidence.filter(span => evidenceRequestContentOverlap(span, contentUnits) > 0);
  if (!compatible.length) return [];
  const groups = new Map<string, EvidenceSpan[]>();
  for (const span of compatible) {
    const sourceVersionId = String(span.sourceVersionId);
    groups.set(sourceVersionId, [...(groups.get(sourceVersionId) ?? []), span]);
  }
  if (groups.size <= 1) return compatible;
  const ranked = [...groups.entries()]
    .map(([sourceVersionId, spans]) => ({
      sourceVersionId,
      spans,
      score: localEvidenceAnswerScore(requestText, spans)
        + Math.max(...spans.map(span => evidenceRequestContentOverlap(span, contentUnits))) * 0.08
        + Math.min(0.12, spans.length * 0.02)
    }))
    .sort((left, right) => right.score - left.score || right.spans.length - left.spans.length || left.sourceVersionId.localeCompare(right.sourceVersionId));
  return ranked[0]?.spans ?? [];
}


/**
 * The one sentence immediately before the answering material within its own span: enough to resolve what an
 * anaphoric answering sentence ("the mission", "he", a bare continuation) refers to, without reaching past the local
 * context into a sentence about something else the article also discusses. Matching is by prefix/substring, since
 * the answering text can be a whole sentence or a focused clause cut from one. Pure.
 */
function precedingSentenceContext(span: EvidenceSpan, answeringText: string): string {
  const tidyAnswer = tidySurfaceText(answeringText).trim();
  if (!tidyAnswer) return "";
  const spanSentences = splitTidySurfaceSentences(String(span.text ?? span.textPreview ?? ""));
  const index = spanSentences.findIndex(sentence => {
    if (!sentence) return false;
    const probeLength = Math.min(sentence.length, tidyAnswer.length, 40);
    if (probeLength < 12) return sentence === tidyAnswer;
    return sentence.slice(0, probeLength) === tidyAnswer.slice(0, probeLength)
      || tidyAnswer.includes(sentence)
      || sentence.includes(tidyAnswer);
  });
  return index > 0 ? spanSentences[index - 1]! : "";
}

/** Topic overlap proposes evidence for inspection; only answerhood can authorize a factual surface. */
export function evidenceTopicMatchesRequest(sentences: readonly string[], span: EvidenceSpan,
  contentUnits: readonly string[], requestText = ""): boolean {
  const { answerContentUnits, subjectUnits } = answerhoodRequestUnits(requestText, contentUnits);
  if (!subjectUnits.length) return true;
  const units = answerhoodComparisonUnits(sentences.join(" ") + " " + evidenceTitle(span)).map(stripOuterPriorSeparators);
  const matches = (unit: string) => units.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
  return subjectUnits.some(matches) && answerContentUnits.filter(matches).length >= Math.max(1, Math.ceil(answerContentUnits.length / 3));
}

/** Factual coverage preserves every unresolved content obligation. */
export function answerCoversRequest(
  sentences: readonly string[],
  span: EvidenceSpan,
  contentUnits: readonly string[],
  requestText = "",
  options: {
    relationRequired?: boolean;
    languageClosedClassWords?: ReadonlySet<string>;
    /** Values this turn RESOLVED for the request's relation, passed only for the spans the binding was verified in. */
    boundValues?: readonly string[];
    /** A contiguous pair carrying a numeric value may miss the framing unit on one carried relation unit. */
    valueBearingPair?: boolean;
  } = {}
): boolean {
  if (requestText && options.relationRequired && sentences.length > 0 && sentences.every(endsWithUnicodeQuestionMark)
    && !(options.boundValues ?? []).some(value => sentences.some(sentence => surfaceContainsBoundValue(sentence, value)))) return false;
  // A list/table blob the sentence splitter could not break hoovers up unit
  // overlap from everything it swallowed: the Canton disambiguation list
  // (1,123 chars, "Cantons of France" ... "Welsh capital") covered the
  // capital of France and outranked the Paris lead (measured live,
  // 2026-12-17). Coverage is a sentence-scale relation; a surface longer
  // than any prose sentence that answers a question is apparatus, not an
  // answer, unless it carries a value this turn resolved.
  if (sentences.join(" ").length > 800
    && !(options.boundValues ?? []).some(value => sentences.some(sentence => surfaceContainsBoundValue(sentence, value)))) return false;
  // Answerhood compares request material with source/title material using the same unitization as corpus identity
  // and anchor indexing. In particular, `Moby-Dick` is two identity units (`moby`, `dick`), not one relation token.
  const { answerContentUnits, namedGroups, subjectUnits } = answerhoodRequestUnits(requestText, contentUnits);
  // Unrecognized request material cannot supply a guessed subject.
  if (!subjectUnits.length && !options.relationRequired) return true;
  // Short units match exactly (the fuzzy matcher confuses "what" with "that"); longer ones tolerate inflection.
  const surfaceUnits = answerhoodComparisonUnits(sentences.join(" ") + " " + evidenceTitle(span)).map(stripOuterPriorSeparators);
  const matches = (unit: string) => surfaceUnits.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
  // A subject matches by identity or inflection only: similarity let "Majorian" stand in for "Bajoran".
  const subjectMatches = (unit: string) => surfaceUnits.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
  // Aboutness and answerhood are two different questions. The subject may be bound by the title (that is what an
  // article about the subject is); the relation asked about must be carried by the sentence itself. With the learned
  // request scaffolding stripped from the units, what remains after the subject is exactly that relation: "commanded"
  // in "Who commanded Apollo 11?", "born" in "When was Albert Einstein born?", "dentist" in a question the corpus
  // cannot answer. A quota of one third let the relation drop and admitted any sentence naming the subject: the songs
  // that reference the Apollo 11 landing answered who commanded it, and the article's opening sentence answered who
  // Einstein's dentist was. Every relation unit is required, tolerating inflection (commanded/commander, land/landed).
  //
  // The relation can only be required when the caller could tell scaffolding from relation, which takes a learned
  // language (a hydrated model or the interaction corpus's request patterns). Without one, "what" and "known" are
  // indistinguishable from "commanded", and the one-third quota is the honest gate.
  if (!options.relationRequired) {
    return subjectUnits.some(subjectMatches) && answerContentUnits.length > 0 && answerContentUnits.every(matches);
  }
  // The sentence itself must name the subject it predicates about: with the title standing in, "Their son Eduard was
  // born in Zurich in July 1910" answered when Einstein was born, because the article is about Einstein and the
  // sentence carries "born".
  // Corpus spread does NOT decide which of these is scaffolding. Tried and measured: dropping units the corpus
  // spreads widely removed "capital" -- the relation itself -- and "What is the capital of Peru?" was answered with
  // the country's landscape. A relation can be a common word; what separates "capital" from "plot" is that the
  // corpus predicates with one and not the other, which is a question for relation observations, not frequency.
  // An empty relation obligation is not a satisfied obligation.
  //
  // The subject here is the request's named anchors, and those anchors are its maximal content runs whenever the
  // corpus attests no identity for them: "Albert Einstein's dentist" is one run, so the attribute asked about
  // landed inside the subject and this subtraction returned nothing to require. Every sentence naming Einstein
  // then passed -- the article's own lead answered who his dentist was. The same vacuum opens from the other
  // side when the caller's coverage units are already a subset of the subject ("Who won the 1998 FIFA World
  // Cup?" reached here as {fifa, world}), and the definition of the tournament answered who won one of them.
  // A sentence carrying nothing of the asked relation supports every candidate value for it equally, so it
  // discriminates nothing and settles nothing.
  //
  // When the source names the subject, it takes precedence over the request's inferred anchors: the corpus's
  // own title and derived identity for this document are what it says the document is about, and the request's
  // content past that is the relation. That holds with no runtime corpus signal primed at all, which is the
  // condition the whole-content-run anchor comes from in the first place. Partial identity priming can also move
  // an attribute into the subject while leaving part of the name in the relation; a nonempty subtraction is not
  // evidence that those boundaries are correct. Identity priming has already been
  // observed absent or a turn stale in production, so the gate must not depend on it. Only where the corpus is
  // silent about the source too (no title, no identity) is the request re-read, and then only for a caller
  // holding the language's own closed class: without one, "what" is indistinguishable from "commanded".
  //
  // The subtraction reads the subject the way every other comparison in this function reads a unit -- by shared
  // stem, not by string identity. An exact match left an inflected form of the subject sitting in the relation:
  // "Who was Albert Einstein's dentist?" against the article titled "Albert Einstein" kept "einstein's" as an
  // obligation, the lead sentence satisfied it by saying "Einstein", and a two-unit obligation with one unit
  // missing is exactly the shape the category-member escape below lets through. The subject cannot be the thing
  // that proves the relation was answered.
  // The language's closed class comes off this branch too: "which" mid-request is scaffolding, not a relation the answer restates.
  const subtractedRelationUnits = answerContentUnits.filter(unit => !subjectUnits.some(subjectUnit => requestUnitSharesStem(unit, subjectUnit))
    && !options.languageClosedClassWords?.has(unit));
  const sourceIdentityUnits = answerhoodComparisonUnits(`${evidenceIdentity(span)} ${evidenceTitle(span)}`).map(stripOuterPriorSeparators).filter(Boolean);
  // The identity is an ordered bag of the document's leading content words,
  // not a subject name: the Zorblax identity contains "founded" itself, and
  // counting every identity word as subject erased the relation obligation,
  // so the director sentence covered the founder question (live 2026-12-17).
  // The subject is the identity's leading run that the request names (plus
  // the title, which is a name by construction); identity words past that
  // run are document content, and a request unit matching one of them is
  // relation material the answer must carry.
  const titleIdentityUnits = answerhoodComparisonUnits(evidenceTitle(span)).map(stripOuterPriorSeparators).filter(Boolean);
  const leadingIdentityUnits: string[] = [];
  for (const identityUnit of answerhoodComparisonUnits(evidenceIdentity(span)).map(stripOuterPriorSeparators).filter(Boolean)) {
    if (options.languageClosedClassWords?.has(identityUnit) && !leadingIdentityUnits.length) continue;
    if (!answerContentUnits.some(unit => requestUnitSharesStem(unit, identityUnit))) break;
    leadingIdentityUnits.push(identityUnit);
  }
  const sourceSubjectIdentityUnits = [...leadingIdentityUnits, ...titleIdentityUnits];
  const sourceSubjectUnits = answerContentUnits.filter(unit => sourceSubjectIdentityUnits.some(identityUnit => requestUnitSharesStem(unit, identityUnit)));
  const scaffolding = learnedRequestScaffoldingUnits(requestText, options.languageClosedClassWords);
  // An obligation names what the ANSWER must carry, so the request's own opening scaffolding and the language's
  // closed class come off it here too: "When did the American Revolutionary War end?" reached the gate as
  // {what, year, american, revolutionary} and would otherwise have demanded that the answer restate "what".
  const beyondSourceSubject = answerContentUnits.filter(unit => !sourceSubjectUnits.includes(unit)
    && !scaffolding.has(unit)
    && !options.languageClosedClassWords?.has(unit));
  // The identity bag can swallow the relation itself: it is the document's
  // leading content words, so "founded" sits inside the Zorblax identity and
  // beyondSourceSubject came back empty, letting every sentence in the span
  // cover the founder question (live 2026-12-17, director sentence won).
  // When the source-identity subtraction empties the obligation but the
  // request still says something past its named subject, that remainder is
  // the relation. A definitional request has no such remainder.
  const relationUnits = !sourceSubjectUnits.length && subtractedRelationUnits.length
    ? subtractedRelationUnits
    : beyondSourceSubject.length
      ? beyondSourceSubject
      : subtractedRelationUnits.length
        ? subtractedRelationUnits
        : options.languageClosedClassWords?.size
          ? requestRelationBeyondSourceIdentity(requestText, span, options.languageClosedClassWords)
          : [];
  const answeringText = sentences.join(" ");
  const sentenceUnits = answerhoodComparisonUnits(answeringText).map(stripOuterPriorSeparators);
  const relationSentenceUnits = answerhoodRelationComparisonUnits(answeringText);
  const missingRelationUnits = relationUnits.filter(unit => !relationSentenceUnits.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit)));
  // A sentence carrying a value this turn RESOLVED for the request's own relation answers it whether or not it
  // repeats the relation word: "10 December 1815" structurally cannot restate "born" and does not need to, which
  // is the reasoning candidateIsVerifiedBoundValue (semantic-answer-construct.ts) already applies one module away
  // to a bare bound value. Two conditions, and the first is the one that makes this a resolution rather than a
  // coincidence: the caller passes values ONLY for the spans resolveRequestValueBinding verified the value occurs
  // in, and the value was resolved against the admitted evidence for this request before any sentence was chosen.
  // The subject and numeric-qualifier obligations below are untouched, so the fabrications this gate was written
  // for -- the Einstein lead answering who his dentist was -- resolve no value and are refused exactly as before.
  const resolvedValueCarried = (options.boundValues ?? []).some(value =>
    surfaceContainsBoundValue(answeringText, value));
  // One uncarried relation unit is request framing the source need not echo
  // when the sentence already discriminates: it carries at least two other
  // relation units (or, for a value-bearing contiguous pair, one relation
  // unit beside the value) and at least two content units in all.
  // Measured on the activated SimpleWiki brain (2026-12-17): "Its chemical
  // symbol is Au" declined for want of "represents", and every speed-of-light
  // sentence declined for want of "approximately" beside "vacuum" -- the
  // all-units rule vetoed the exact sentence that answers, at corpus scale,
  // for a framing word no source sentence restates. The fabrications this
  // gate exists for carry none of the relation (the Einstein lead carries no
  // "dentist") or miss more than the framing unit, so they stay refused; a
  // numeric qualifier is never framing and is never the tolerated miss.
  const carriedRelationUnits = relationUnits.length - missingRelationUnits.length;
  const carriedContentUnits = answerContentUnits.filter(unit =>
    relationSentenceUnits.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length;
  // Framing tolerance needs a bound subject: with no named or source
  // subject, the missing unit may be the relation head itself -- measured
  // live (2026-12-17), "The highest point, Lua Makika, is 1477 ft above
  // sea level" answered the boiling-point-of-water question by carrying
  // point/sea/level and missing only "boiling". A category question must
  // carry its whole relation; a subject-bound answer may drop framing
  // ("represents" beside gold, "year/built" beside the castle clock).
  const framingUnitTolerated = missingRelationUnits.length === 1
    && (sourceSubjectUnits.length > 0 || namedGroups.length > 0 || options.valueBearingPair === true)
    && !/^\p{Number}+$/u.test(missingRelationUnits[0]!)
    && !missingUnitHidesInFormalIdentifier(answeringText, missingRelationUnits[0]!)
    && carriedContentUnits >= 2
    && (carriedRelationUnits >= 2
      || (options.valueBearingPair === true && carriedRelationUnits >= 1 && /\p{Number}/u.test(answeringText)));
  const relationCarried = missingRelationUnits.length === 0 || resolvedValueCarried || framingUnitTolerated;
  if (!relationCarried) return false;
  // A category question names no subject for the source to bind ("Which
  // ocean is the largest?", "How many minutes are in a full week?"): the
  // only thing tying the relation to the category is their local
  // predication. Loose co-occurrence anywhere in one long sentence is a
  // mention, not a predication -- measured live (2026-12-17), Mauna Loa's
  // "largest subaerial (from the bottom of the Pacific Ocean) volcano"
  // answered the largest-ocean question and running advice ("times a
  // week for at least 30 minutes") answered minutes-in-a-week, while the
  // Pacific lead's "largest ocean" sat unselected. Where the request
  // names no subject the corpus recognizes, at least one consecutive
  // pair of coverage units must stand within clause distance (three
  // units, either order) in the sentence, as it does in every true
  // category answer ("largest ocean", "largest planet", "sea level",
  // "capital city of France"). Named-subject requests are untouched:
  // they bind by name, not locality.
  if (!sourceSubjectUnits.length && !namedGroups.length && !resolvedValueCarried
    && !(options.valueBearingPair === true && /\p{Number}/u.test(answeringText))
    && answerContentUnits.length >= 2
    && coverageProximityPairs(sentenceUnits, answerContentUnits, 3) === 0) return false;
  const unitPresentIn = (units: readonly string[]) => (unit: string) => units.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
  // Real prose names its subject once and continues by anaphora ("the mission", omission, a bare pronoun): requiring
  // the literal name in every answering sentence rejected most of an article after its lead. Measured live: "Commander
  // Neil Armstrong and Lunar Module Pilot ... landed the Lunar Module 'Eagle'" carries the relation and never repeats
  // "Apollo 11" -- the sentence before it does, and that is where a reader resolves the subject too.
  //
  // The answering sentence's own subject match stays the original rule exactly -- a surname alone still answers for
  // its subject, as it always could. Widening to the one preceding sentence applies only when the answering text
  // names nothing of the subject at all, and there the WHOLE named anchor must be present together, not just one of
  // its units: "In May 1904, their son Hans Albert was born in Bern, Switzerland" sits one sentence before Eduard's
  // birth and carries the bare token "Albert", which is not the same evidence a full "Albert Einstein" repeated
  // nearby would be. A single shared given name between two different people must not pass this gate.
  // Where the source named the subject, it names it here too: an anchor that swallowed the whole request would
  // otherwise be satisfied by the relation word itself -- "Their son Eduard was born in Zurich" carries "born",
  // and "born" was inside the anchor, so the sentence counted as naming Einstein.
  const answerSubjectUnits = sourceSubjectUnits.length ? sourceSubjectUnits : subjectUnits;
  // With no named or source subject, the content units ARE the relation
  // plus category, and requiring every one in the sentence double-counts
  // the framing unit the relation gate already tolerated ("point" in
  // "At sea level, water boils at 100 °C"). Two carried content units --
  // the same discrimination floor framing tolerance uses -- is the
  // subject evidence a category question can offer; adjacency above is
  // what binds them.
  const subjectInAnsweringText = sourceSubjectUnits.length || namedGroups.length
    ? answerSubjectUnits.some(unitPresentIn(sentenceUnits))
    : carriedContentUnits >= Math.min(2, answerContentUnits.length) && answerContentUnits.length > 0;
  // A self-identifying source can bind an anaphoric relation through one of its learned identity units beyond the
  // title (for example, Ahab in a Moby-Dick passage). The title itself is not appended to context: doing so makes a
  // generic sentence such as "The captain was below" look subject-bound merely because the source is titled Pequod.
  const titleUnits = new Set(answerhoodComparisonUnits(evidenceTitle(span)));
  const sourceIdentitySupportUnits = evidenceIdentityBeyondTitle(span)
    ? answerhoodComparisonUnits(evidenceIdentity(span)).filter(unit => !titleUnits.has(unit))
    : [];
  const sourceIdentityBound = sourceSubjectUnits.length > 0 && sourceIdentitySupportUnits.some(unitPresentIn(sentenceUnits));
  let contextUnits: string[] | undefined;
  const precedingContextUnits = () => contextUnits ??= answerhoodComparisonUnits(`${precedingSentenceContext(span, answeringText)} ${answeringText}`).map(stripOuterPriorSeparators);
  const subjectGroups = (sourceSubjectUnits.length ? [sourceSubjectUnits] : namedGroups)
    .filter(group => group.length > 0);
  // A titled source's opening block is about its title by construction, and states the standing fact anaphorically:
  // "Baku is the capital and largest city", "Tirana is the capital ... in the country", "Alabama's capital is
  // Montgomery". Requiring the name inside those sentences declined the article's own definition of its subject.
  // Only the opening block: "Their son Eduard was born in Zurich" sits at charStart 8182 of the Einstein article and
  // is still rejected, which is the fabrication this gate exists to stop.
  const titledOpeningBlock = documentOpeningSpan(span) && evidenceTitledForRequestSubject(requestText, [span]);
  const subjectSatisfied = subjectInAnsweringText
    || titledOpeningBlock
    || sourceIdentityBound
    || subjectGroups.some(group => group.every(unitPresentIn(precedingContextUnits())));
  // A name's parts are redundant (Einstein names Albert Einstein); a numeric qualifier is not (Apollo does not name
  // Apollo 11), so every numeric unit of the subject must be in the answering text or the one sentence before it --
  // checked in the widened context regardless of whether a bare name already matched there, since that is exactly
  // what tells "Apollo" alone apart from "Apollo 11".
  const numericQualifiersPresent = answerhoodComparisonUnits(requestText).filter(unit => /^\p{Number}+$/u.test(unit))
    .every(unit => precedingContextUnits().includes(unit));
  return subjectSatisfied && numericQualifiersPresent && relationCarried;
}

/**
 * How many consecutive coverage-unit pairs stand adjacent (either order,
 * stem-matched) in a sentence's units. The local-predication shape that
 * separates "the largest ocean" from "the largest volcano ... Pacific
 * Ocean". Pure.
 */
export function coverageAdjacencyPairs(sentenceUnits: readonly string[], coverageUnits: readonly string[]): number {
  return coverageProximityPairs(sentenceUnits, coverageUnits, 1);
}

/** Consecutive coverage pairs standing within `maxDistance` units of each other in the sentence. Pure. */
export function coverageProximityPairs(
  sentenceUnits: readonly string[],
  coverageUnits: readonly string[],
  maxDistance: number
): number {
  let pairs = 0;
  for (let index = 0; index + 1 < coverageUnits.length; index += 1) {
    const left = coverageUnits[index]!;
    const right = coverageUnits[index + 1]!;
    const positions = (unit: string) => sentenceUnits
      .map((surfaceUnit, position) => requestUnitSharesStem(unit, surfaceUnit) ? position : -1)
      .filter(position => position >= 0);
    const leftPositions = positions(left);
    const rightPositions = positions(right);
    if (leftPositions.some(leftPosition =>
      rightPositions.some(rightPosition => Math.abs(leftPosition - rightPosition) <= maxDistance))) pairs += 1;
  }
  return pairs;
}

/**
 * Coverage units the sentence carries unqualified: an occurrence whose
 * preceding unit is sentence-initial, closed-class, or itself request
 * material. A coverage unit introduced by foreign content is qualified
 * by it -- "third largest ocean", "smallest planet", "eight planets" --
 * and does not state the unqualified relation the request asked about.
 * Pure.
 */
export function unqualifiedCoverageUnits(
  sentenceUnits: readonly string[],
  coverageUnits: readonly string[],
  requestUnits: ReadonlySet<string>,
  closedClassWords?: ReadonlySet<string>
): number {
  let count = 0;
  for (const coverageUnit of coverageUnits) {
    const unqualified = sentenceUnits.some((unit, position) => {
      if (!requestUnitSharesStem(coverageUnit, unit)) return false;
      const previous = sentenceUnits[position - 1];
      if (!previous) return true;
      if (closedClassWords?.has(previous) || requestUnits.has(previous)) return true;
      return !/^[\p{L}]{3,}$/u.test(previous);
    });
    if (unqualified) count += 1;
  }
  return count;
}

/** Sentence units in the comparison space answerhood reads. Pure. */
export function sentenceComparisonUnits(sentence: string): string[] {
  return answerhoodComparisonUnits(sentence).map(stripOuterPriorSeparators);
}

/** Reuse the corpus's dash/space comparison while preserving numeric designations and signs. */
function answerhoodComparisonUnits(text: string): string[] {
  return answerhoodComparisonMemo(text);
}

/** Formal identifiers do not discharge natural-language predicate obligations. */
function answerhoodRelationComparisonUnits(text: string): string[] {
  return splitPriorUnits(normalizePriorKey(text)).flatMap(raw => {
    const unit = stripOuterPriorSeparators(raw);
    return /[/\\_:`]/u.test(unit) || /[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(unit)
      ? [] : answerhoodComparisonUnits(unit).map(stripOuterPriorSeparators);
  });
}

/**
 * What a request asks beyond naming its subject, measured against what the corpus says the source is about.
 *
 * The source's own title and derived identity are the corpus's statement of the document's subject, so whatever
 * the request still says past them is the relation asked about: "dentist" past "Albert Einstein", "1998" past
 * "FIFA World Cup", "capital city" past "2020 Inner Mongolia protests". Empty exactly when the request asks about
 * the subject itself, which the source's own definition answers ("What is alchemy?", "Who was Andrew Jackson?").
 *
 * The closed class must be the language's, not the request-scoped one: the request-scoped set folds in the
 * interaction corpus's own construction literals, and that is what erased "1998" before the gate ever saw it.
 * Pure.
 */
/**
 * The leading sentences of an answer, where "leading" is decided by the relation asked past the source's own
 * identity rather than by how much of the article they represent.
 *
 * Returns the input unchanged unless exactly one carriage level strictly leads and the shortened answer still
 * satisfies answerhood, so it can only ever drop trailing sentences from an answer that already passed. Pure.
 */
export function directAnswerSentences(input: {
  sentences: readonly string[];
  evidence: readonly EvidenceSpan[];
  requestText: string;
  planCoverageUnits: readonly string[];
  closedClassWords?: ReadonlySet<string>;
  functionSymbols?: ReadonlySet<string>;
  nearDuplicate: boolean;
}): string[] {
  const sentences = [...input.sentences];
  // A near-duplicate request is answered by restating the sentence it quoted; there is no passage to narrow.
  if (input.nearDuplicate || sentences.length < 2 || !input.evidence.length) return sentences;
  const relationUnits = new Set(requestRelationBeyondSourceIdentity(input.requestText, input.evidence[0]!, input.functionSymbols));
  if (!relationUnits.size) return sentences;
  const carriage = sentences.map(sentence => requestUnitOverlapForSurface(sentence, relationUnits, input.functionSymbols));
  const leading = Math.max(...carriage);
  if (leading <= Math.min(...carriage)) return sentences;
  const narrowed = sentences.filter((_, index) => carriage[index] === leading);
  const covers = input.evidence.some(span => answerCoversRequest(narrowed, span, input.planCoverageUnits, input.requestText, {
    relationRequired: Boolean(input.closedClassWords?.size),
    languageClosedClassWords: input.functionSymbols
  }));
  return covers ? narrowed : sentences;
}

export function requestRelationBeyondSourceIdentity(
  requestText: string,
  span: EvidenceSpan,
  closedClassWords?: ReadonlySet<string>
): string[] {
  const identityUnits = memoizedSurfaceUnits(`${evidenceIdentity(span)} ${evidenceTitle(span)}`)
    .map(stripOuterPriorSeparators)
    .filter(Boolean);
  const scaffolding = learnedRequestScaffoldingUnits(requestText, closedClassWords);
  return requestContentEvidenceUnits(requestText).filter(unit =>
    !scaffolding.has(unit)
    && !closedClassWords?.has(unit)
    && !identityUnits.some(identityUnit => requestUnitSharesStem(unit, identityUnit)));
}


/** A missing unit that occurs only inside a formal identifier token (path, URN, dotted name) is the asked
 *  predicate hiding in apparatus, not request framing: "pump alpha log lists route /api/pumps/alpha/control"
 *  does not state that the route controls the pump. */
function missingUnitHidesInFormalIdentifier(surface: string, unit: string): boolean {
  return surface.split(/\s+/u).some(token =>
    (/[/\\_:`]/u.test(token) || /[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(token))
    && normalizePriorKey(token).split(/[^\p{L}\p{N}]+/u).filter(Boolean).some(tokenUnit =>
      requestUnitSharesStem(unit, tokenUnit)
      || (tokenUnit.length >= 4 && (unit.startsWith(tokenUnit) || tokenUnit.startsWith(unit)))));
}

/** Whether the evidence bears on the relation the request asks about, rather than only on the subject it names: the
 *  D = 0 test, one span at a time. A surface carrying none of the asked relation supports every candidate value for
 *  it equally, so it distinguishes nothing and is not an answer. Pure. */
export function evidenceDiscriminatesAskedRelation(
  surface: string,
  span: EvidenceSpan,
  requestText: string,
  closedClassWords?: ReadonlySet<string>
): boolean {
  const relationUnits = requestRelationBeyondSourceIdentity(requestText, span, closedClassWords);
  if (!relationUnits.length) return true;
  const surfaceUnits = answerhoodRelationComparisonUnits(surface);
  const carried = relationUnits.filter(unit => surfaceUnits.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit)));
  if (carried.length === relationUnits.length) return true;
  // Same framing tolerance as answerCoversRequest, so the mouth's
  // discrimination gate does not re-veto what answerhood admitted: one
  // uncarried framing unit beside at least two carried content units still
  // discriminates ("chemical symbol is Au" beside "represents"; the
  // value+vacuum pair beside "approximately").
  const missing = relationUnits.filter(unit => !carried.includes(unit));
  const carriedContent = requestContentEvidenceUnits(requestText)
    .filter(unit => surfaceUnits.some(surfaceUnit => requestUnitSharesStem(unit, surfaceUnit))).length;
  return missing.length === 1 && !/^\p{Number}+$/u.test(missing[0]!)
    && !missingUnitHidesInFormalIdentifier(surface, missing[0]!)
    && carried.length >= 1 && carriedContent >= 2;
}

/** Whether a sentence names the request's subject itself: every unit of one named anchor is present (by identity or
 *  inflection), the same test answerCoversRequest applies before it widens to the preceding sentence. Pure. */
function sentenceNamesRequestSubject(sentence: string, requestText: string): boolean {
  const groups = namedSubjectAnchors(requestText)
    .map(anchor => splitPriorUnits(normalizePriorKey(anchor)).filter(unit => [...unit].length >= 3 || /^\p{Number}+$/u.test(unit)))
    .filter(units => units.length > 0);
  if (!groups.length) return true;
  const units = memoizedSurfaceUnits(sentence).map(stripOuterPriorSeparators);
  const present = (unit: string) => units.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
  return groups.some(group => group.every(present));
}

/** A cased word inside the sentence (not its first) whose normalized form the request does not contain: the member a
 *  category question is answered with ("Greece", "Japan", "Maurya"). Cased scripts only; uncased scripts never pass. */
/** Identity or a source-owned morphology observation, never resemblance. */
export function requestUnitSharesStem(unit: string, surfaceUnit: string): boolean {
  if (!unit || !surfaceUnit) return false;
  if (unit === surfaceUnit) return true;
  const entry = requestUnitPair(unit, surfaceUnit);
  if (entry?.stem !== undefined) return entry.stem;
  const value = computeRequestUnitSharesStem(unit, surfaceUnit);
  if (entry) entry.stem = value;
  return value;
}

function computeRequestUnitSharesStem(unit: string, surfaceUnit: string): boolean {
  stemEvaluations++;
  return requestUnitMatchesSurface(unit, surfaceUnit) || learnedAnswerUnitSharedBaseWitnesses(unit, surfaceUnit).length > 0;
}

export function requestContentEvidenceUnits(requestText: string): string[] {
  return uniqueKernelStrings(requestContentAnchorUnits(requestText));
}


 function evidenceRequestContentOverlap(span: EvidenceSpan, contentUnits: readonly string[]): number {
  if (!contentUnits.length) return 0;
  const units = new Set(contentUnits);
  return Math.max(
    requestUnitOverlapForSurface(evidenceRetrievalSurface(span), units),
    requestUnitOverlapForSurface(evidenceSourceAnchorSurface(span), units),
    requestUnitOverlapForSurface(evidenceTitle(span), units)
  );
}


export function preferredLocalEvidenceAnswer(
  primary: LocalEvidenceAnswerCandidate | undefined,
  alternate: LocalEvidenceAnswerCandidate | undefined
): LocalEvidenceAnswerCandidate | undefined {
  if (!primary) return alternate;
  if (!alternate) return primary;
  return localEvidenceAnswerPriority(alternate.plan) > localEvidenceAnswerPriority(primary.plan) ? alternate : primary;
}

/** A request that quotes a remembered sentence is recall, whatever its surface suggested before memory was consulted. */
export function localEvidenceAnswerIsQuotationRecall(candidate: LocalEvidenceAnswerCandidate | undefined): boolean {
  return candidate !== undefined && jsonRecord(candidate.plan.audit).nearDuplicate === true;
}

export function localEvidenceAnswerClaimSurface(candidate: LocalEvidenceAnswerCandidate): string {
  // Members of a collection are separated as a list; a run of sentences reads on.
  const separator = candidate.plan.kindId === LOCAL_ANSWER_KIND_IDS.collection ? ", " : " ";
  return sourceTextSurface(
    localEvidenceAnswerProofExcerpts(candidate).map(excerpt => excerpt.text).join(separator),
    12000
  );
}

export function localEvidenceAnswerProofExcerpts(
  candidate: LocalEvidenceAnswerCandidate
): Array<{ text: string; evidenceId: EvidenceSpan["id"] }> {
  if (candidate.plan.proofExcerpts?.length) {
    return candidate.plan.proofExcerpts.map(excerpt => ({ ...excerpt }));
  }
  const surfaces = Object.values(candidate.plan.slotSurfaces)
    .flatMap(value => Array.isArray(value) ? value : [value])
    .map(value => sourceTextSurface(String(value), 12000))
    .filter(Boolean);
  const evidenceSurfaces = candidate.evidence.map(span => ({
    span,
    normalized: normalizePriorKey(evidenceRetrievalSurface(span, 12000))
  }));
  const excerpts: Array<{ text: string; evidenceId: EvidenceSpan["id"] }> = [];
  for (const text of surfaces) {
    const normalized = normalizePriorKey(text);
    const source = evidenceSurfaces.find(row => normalized && row.normalized.includes(normalized));
    if (!source) continue;
    excerpts.push({ text, evidenceId: source.span.id });
  }
  return excerpts;
}


 function localEvidenceAnswerPriority(plan: LocalEvidenceAnswerPlan): number {
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.sourceConflict) return 4;
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.temporalCounterexample) return 3;
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.collection) return 2;
  return 1;
}


 function stringArrayFromSlot(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.map(item => sourceTextSurface(String(item), 1200)).filter(Boolean);
  return typeof value === "string" && value ? [value] : [];
}


 function sourceSections(source: string): Array<{ heading: string; body: string; index: number }> {
  const matches = [...source.matchAll(/==([^=\r\n]{1,120})==/gu)];
  const sections: Array<{ heading: string; body: string; index: number }> = [];
  for (let index = 0; index < matches.length; index++) {
    const match = matches[index];
    if (!match || match.index === undefined) continue;
    const next = matches[index + 1];
    const start = match.index + match[0].length;
    const end = next?.index ?? source.length;
    const heading = sourceTextSurface(match[1] ?? "", 160);
    const body = sourceTextSurface(source.slice(start, end), 6000);
    if (heading && body) sections.push({ heading, body, index: match.index });
  }
  return sections;
}


 function sourceHeadingOverlap(heading: string, requestUnits: ReadonlySet<string>, excludedUnits: ReadonlySet<string> = new Set()): number {
  if (!requestUnits.size) return 0;
  const units = splitPriorUnits(normalizePriorKey(heading))
    .filter(unit => unit.length >= 4 && ![...excludedUnits].some(excluded => requestUnitMatchesSurface(excluded, unit)));
  let overlap = 0;
  for (const unit of units) {
    if ([...requestUnits].some(requestUnit => requestUnitMatchesSurface(requestUnit, unit))) overlap++;
  }
  return Math.min(1, overlap / Math.max(1, units.length));
}


 function sourceTitleUnitSet(span: EvidenceSpan): Set<string> {
  return new Set(splitPriorUnits(normalizePriorKey(evidenceTitle(span))).filter(unit => unit.length >= 4));
}


export function assistantForceFromLocalEvidenceAudit(audit: JsonValue, defaultForce: NonNullable<TurnResult["assistantForce"]>): NonNullable<TurnResult["assistantForce"]> {
  const record = jsonRecord(audit);
  const basisClassId = kernelString(record.basisClassId);
  const evidenceCount = kernelNumber(record.evidenceCount);
  const evidenceBound = record.evidenceBound === true;
  const sourceAnchorMatched = record.sourceAnchorMatched !== false;
  if (basisClassId === "basis.9f1b2c7a") return "reasoned_answer";
  if (evidenceBound && evidenceCount > 0 && sourceAnchorMatched) return "source_grounded_answer";
  return defaultForce;
}


 function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}


/**
 * What the sources actually say, when they do not say the same thing.
 *
 * The proof reports which spans refute each other. Answering from one of them is the failure this exists to
 * prevent, and answering with nothing tells the reader less than the corpus knows. Both statements are carried,
 * each with the source that made it, and the disagreement is expressed by the relation rather than by any word:
 * the mouth realizes it from learned constructions, so no phrasing is written here.
 */
function sourceConflictAnswerPlan(input: Parameters<typeof proposeSourceExactEvidenceAnswer>[0] & {
  conflictingEvidenceIds: readonly string[];
}): LocalEvidenceAnswerPlan | undefined {
  if (input.conflictingEvidenceIds.length < 2) return undefined;
  const wanted = new Set(input.conflictingEvidenceIds.map(String));
  const spans = input.selectedEvidence.filter(span => wanted.has(String(span.id)));
  if (spans.length < 2) return undefined;
  const statements: string[] = [];
  const kept: EvidenceSpan[] = [];
  for (const span of spans) {
    const proposal = proposeSourceExactEvidenceAnswer({ ...input, selectedEvidence: [span] });
    const sentence = proposal ? localEvidenceAnswerClaimSurface(proposal) : "";
    if (!sentence || statements.includes(sentence)) continue;
    statements.push(sentence);
    kept.push(span);
  }
  if (statements.length < 2) return undefined;
  return {
    planId: "ans.plan.5c83b1d7",
    kindId: LOCAL_ANSWER_KIND_IDS.sourceConflict,
    evidence: uniqueEvidenceById(kept),
    slotSurfaces: {
      [LOCAL_ANSWER_SLOT_IDS.subject]: cleanSourceAnswerSurface(evidenceTitle(kept[0]!) || input.requestText),
      [LOCAL_ANSWER_SLOT_IDS.conflictingStatement]: statements
    },
    maxSentences: Math.max(2, statements.length),
    proofExcerpts: statements.map((text, index) => ({ text, evidenceId: kept[index]!.id })),
    audit: toJsonValue({ source: "local-evidence.source-conflict", statements: statements.length })
  };
}

 function temporalCounterexampleAnswerPlan(requestText: string, evidence: readonly EvidenceSpan[]): LocalEvidenceAnswerPlan | undefined {
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  if (!anchors.length) return undefined;
  const requestUnits = requestUnitSet(requestText);
  const orderedRequestUnits = requestUnitsFromText(requestText);
  const subject = evidence
    .map(span => ({ span, title: evidenceTitle(span), key: normalizePriorKey(evidenceTitle(span)) }))
    .map(row => ({ ...row, lifespan: documentOpeningSpan(row.span) ? lifespanYears(row.span) : undefined }))
    .map(row => ({
      ...row,
      anchorFit: row.title && row.lifespan && anchors.some(anchor => temporalSubjectAnchorMatches(row.key, anchor)) ? 1 : 0,
      requestOverlap: evidenceRequestUnitOverlap(row.span, requestUnits)
    }))
    // A request that names its subject takes only a source titled with it: word overlap put a 1935-1976
    // biography in for "Who was Albert Einstein and what did he invent?" and dated a "counterexample" against it.
    .filter(row => row.title && row.lifespan && (row.anchorFit > 0 || (!namedSubjectAnchors(requestText).length && row.requestOverlap >= 2)))
    .sort((left, right) => right.anchorFit - left.anchorFit || right.requestOverlap - left.requestOverlap || left.title.localeCompare(right.title))[0];
  if (!subject) return undefined;
  const lifespan = subject.lifespan;
  if (!lifespan) return undefined;
  const conceptUnits = temporalCounterexampleConceptUnits(requestText, subject.title);
  if (!conceptUnits.size) return undefined;
  const orderedConceptUnits = requestUnitsFromText(firstStringSlot(requestDerivedPolaritySlots(requestText, subject.title)?.[LOCAL_ANSWER_SLOT_IDS.requestPredicate])).filter(unit => conceptUnits.has(unit));
  const counter = evidence
    .filter(span => String(span.id) !== String(subject.span.id))
    .map(span => {
      const sourceSurface = sourceTextSurface(evidenceWindowText(span), 0);
      const markerCandidate = bestTemporalMarkerSentence(span, conceptUnits, orderedConceptUnits, lifespan.birthYear);
      const marker = markerCandidate?.marker;
      const markerSentence = markerCandidate?.sentence ?? "";
      const overlap = Math.max(
        evidenceRequestUnitOverlap(span, requestUnits),
        requestUnitOverlapForSurface(sourceSurface, requestUnits)
      );
      const conceptOverlap = Math.max(
        requestUnitOverlapForSurface(evidenceTitle(span), conceptUnits),
        requestUnitOverlapForSurface(sourceSurface, conceptUnits)
      );
      const pairOverlap = evidenceRequestAdjacentUnitPairOverlap(span, orderedRequestUnits);
      const conceptPairOverlap = surfaceRequestAdjacentUnitPairOverlap(`${evidenceTitle(span)} ${sourceSurface}`, orderedConceptUnits);
      const markerConceptOverlap = markerCandidate?.conceptOverlap ?? 0;
      const titlePosition = evidenceTitleRequestPosition(span, orderedRequestUnits);
      return marker && markerSentence && overlap > 0 ? {
        span,
        marker,
        markerSentence,
        markerQuality: markerCandidate?.quality ?? 0,
        overlap,
        conceptOverlap,
        markerConceptOverlap,
        pairOverlap,
        conceptPairOverlap,
        titlePosition
      } : undefined;
    })
    .filter((row): row is { span: EvidenceSpan; marker: HistoricalMarker; markerSentence: string; markerQuality: number; overlap: number; conceptOverlap: number; markerConceptOverlap: number; pairOverlap: number; conceptPairOverlap: number; titlePosition: number } => Boolean(row))
    .filter(row => row.conceptOverlap >= 2 || row.conceptPairOverlap >= 1)
    .filter(row => row.markerConceptOverlap >= 1 || row.conceptPairOverlap >= 2)
    .filter(row => (row.overlap >= 2 || row.titlePosition < Number.POSITIVE_INFINITY || row.conceptOverlap >= 2) && (row.pairOverlap >= 1 || row.conceptPairOverlap >= 1 || row.marker.absoluteYear < lifespan.birthYear) && !containedTitlePair(subject.title, evidenceTitle(row.span)))
    .filter(row => row.marker.absoluteYear < lifespan.birthYear)
    .sort((left, right) => {
      const leftPosition = Number.isFinite(left.titlePosition) ? left.titlePosition : 9999;
      const rightPosition = Number.isFinite(right.titlePosition) ? right.titlePosition : 9999;
      return right.markerQuality - left.markerQuality || right.conceptPairOverlap - left.conceptPairOverlap || right.conceptOverlap - left.conceptOverlap || leftPosition - rightPosition || right.overlap - left.overlap || right.pairOverlap - left.pairOverlap || left.marker.absoluteYear - right.marker.absoluteYear;
    })[0];
  if (!counter) return undefined;
  const counterSentence = cleanSourceAnswerSurface(counter.markerSentence);
  const conceptSentence = cleanSourceAnswerSurface(temporalDevelopmentContextSentence(counter.span, conceptUnits, counterSentence));
  const polaritySlots = requestDerivedPolaritySlots(requestText, subject.title);
  if (!polaritySlots) return undefined;
  const answerEvidence = uniqueEvidenceById([counter.span, subject.span]);
  return {
    planId: "ans.plan.7f1c2a90",
    kindId: LOCAL_ANSWER_KIND_IDS.temporalCounterexample,
    evidence: answerEvidence,
    slotSurfaces: {
      ...polaritySlots,
      [LOCAL_ANSWER_SLOT_IDS.conceptEvidence]: conceptSentence,
      [LOCAL_ANSWER_SLOT_IDS.counterexampleEvidence]: counterSentence
    },
    // Without this, localEvidenceAnswerProofExcerpts falls back to
    // Object.values(slotSurfaces), whose order is incidental to object key
    // insertion order rather than a deliberate answer order. State the
    // order explicitly: the counterexample itself (e.g. "attested in
    // 1478") leads, the broader development context it's drawn from
    // follows -- readers need the specific fact that contradicts the
    // premise before the surrounding history that explains it.
    proofExcerpts: uniqueKernelStrings([counterSentence, conceptSentence])
      .map(text => ({ text, evidenceId: counter.span.id })),
    maxSentences: 3,
    audit: toJsonValue({
      source: "turn.basis.7f1c2a90",
      basisClassId: "basis.9f1b2c7a",
      certificationId: "cert.4e8b2d11",
      polarityId: "pol.2a4e8c19",
      subject: subject.title,
      subjectEvidenceId: String(subject.span.id),
      counterexampleEvidenceId: String(counter.span.id),
      counterexampleDate: counter.marker.surface,
      counterexampleYear: counter.marker.absoluteYear,
      conceptOverlap: counter.conceptOverlap,
      conceptPairOverlap: counter.conceptPairOverlap,
      birthYear: lifespan.birthYear,
      deathYear: lifespan.deathYear,
      answerObjectId: "ans.obj.7f1c2a90",
      actionId: "act.7f1c2a90",
      supportStatusId: "support.0d7419ce"
    })
  };
}


export function temporalCounterexampleExpected(requestText: string, evidence: readonly EvidenceSpan[]): boolean {
  const subject = temporalCounterexampleSubject(requestText, evidence);
  if (!subject || !requestDerivedPolaritySlots(requestText, subject.title)) return false;
  return temporalCounterexampleConceptUnits(requestText, subject.title).size > 0;
}

/** Sources titled with the concept a premise attributes to its subject, taken from the retrieval pool that title
 *  admission kept out: "did martha washington invent ... flags" needs the Flag article to date the practice against
 *  her lifespan, and cross-title admission refuses it by design. Only for a request expecting a counterexample. */
export function temporalConceptTitledEvidence(requestText: string, admitted: readonly EvidenceSpan[], pool: readonly EvidenceSpan[]): EvidenceSpan[] {
  const subject = temporalCounterexampleSubject(requestText, admitted);
  if (!subject) return [];
  const conceptUnits = [...temporalCounterexampleConceptUnits(requestText, subject.title)].filter(unit => [...unit].length >= 4);
  if (!conceptUnits.length) return [];
  const admittedIds = new Set(admitted.map(span => String(span.id)));
  return pool
    .filter(span => !admittedIds.has(String(span.id)))
    .filter(span => {
      const title = evidenceTitle(span);
      return title && normalizePriorKey(title) !== subject.key && !containedTitlePair(subject.title, title)
        && titleAnchorUnits(title).some(titleUnit => conceptUnits.some(unit => titleAnchorUnitMatches(unit, titleUnit)));
    })
    .slice(0, 8);
}

 function temporalCounterexampleSubject(requestText: string, evidence: readonly EvidenceSpan[]): { span: EvidenceSpan; title: string; key: string; lifespan: { birthYear: number; deathYear: number } } | undefined {
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  if (!anchors.length) return undefined;
  const requestUnits = requestUnitSet(requestText);
  const subject = evidence
    // A lifespan is read from the document's opening block only: a mid-article chunk carries other people's years
    // ("(1935–1976)" inside the Albert Einstein article dated an anachronism against him).
    .map(span => ({ span, title: evidenceTitle(span), key: normalizePriorKey(evidenceTitle(span)), lifespan: documentOpeningSpan(span) ? lifespanYears(span) : undefined }))
    .map(row => ({
      ...row,
      anchorFit: row.title && row.lifespan && anchors.some(anchor => temporalSubjectAnchorMatches(row.key, anchor)) ? 1 : 0,
      requestOverlap: evidenceRequestUnitOverlap(row.span, requestUnits)
    }))
    // A request that names its subject takes only a source titled with it: word overlap put a 1935-1976
    // biography in for "Who was Albert Einstein and what did he invent?" and dated a "counterexample" against it.
    .filter(row => row.title && row.lifespan && (row.anchorFit > 0 || (!namedSubjectAnchors(requestText).length && row.requestOverlap >= 2)))
    .sort((left, right) => right.anchorFit - left.anchorFit || right.requestOverlap - left.requestOverlap || left.title.localeCompare(right.title))[0];
  return subject?.lifespan ? { span: subject.span, title: subject.title, key: subject.key, lifespan: subject.lifespan } : undefined;
}


 function temporalCounterexampleConceptUnits(requestText: string, subjectTitle: string): Set<string> {
  const subjectUnits = new Set(requestUnitsFromText(subjectTitle));
  const polaritySlots = requestDerivedPolaritySlots(requestText, subjectTitle);
  const predicateSurface = firstStringSlot(polaritySlots?.[LOCAL_ANSWER_SLOT_IDS.requestPredicate]);
  const units = requestUnitsFromText(predicateSurface || requestText)
    .filter(unit => !subjectUnits.has(unit))
    .filter(unit => ![...subjectUnits].some(subjectUnit => requestUnitMatchesSurface(unit, subjectUnit)));
  return new Set(units);
}


 function temporalSubjectAnchorMatches(titleKey: string, anchor: string): boolean {
  if (!titleKey || !anchor) return false;
  const titleUnits = splitPriorUnits(titleKey).filter(unit => unit.length >= 4);
  if (titleUnits.length >= 2) return titleKey === anchor || titleKey.includes(anchor) || anchor.includes(titleKey);
  return titleKey === anchor;
}


 function anchoredBiographicalSubject(span: EvidenceSpan, anchors: readonly string[]): boolean {
  const lifespan = lifespanYears(span);
  if (!lifespan) return false;
  const duration = lifespan.deathYear - lifespan.birthYear;
  if (duration < 10 || duration > 130) return false;
  const titleKey = normalizePriorKey(evidenceTitle(span));
  return anchors.some(anchor => temporalSubjectAnchorMatches(titleKey, anchor));
}


 function requestDerivedPolaritySlots(requestText: string, subjectTitle: string): Record<string, string> | undefined {
  const cleanRequest = cleanSourceAnswerSurface(requestText).replace(/[?!.]+$/u, "").trim();
  const cleanSubject = cleanSourceAnswerSurface(subjectTitle).replace(/[?!.]+$/u, "").trim();
  if (!cleanRequest || !cleanSubject) return undefined;
  const subjectIndex = surfaceIndexOf(cleanRequest, cleanSubject);
  if (subjectIndex < 0) return undefined;
  const beforeSubject = cleanRequest.slice(0, subjectIndex).trim();
  const afterSubject = stripLeadingShortBridgeUnits(cleanRequest.slice(subjectIndex + cleanSubject.length).replace(/^[\s,;:]+/u, "").trim());
  const requestHead = surfaceWords(beforeSubject)[0] ?? "";
  if (!requestHead || !afterSubject) return undefined;
  return {
    [LOCAL_ANSWER_SLOT_IDS.subject]: cleanSubject,
    [LOCAL_ANSWER_SLOT_IDS.requestHead]: requestHead,
    [LOCAL_ANSWER_SLOT_IDS.requestPredicate]: afterSubject
  };
}


 function stripLeadingShortBridgeUnits(surface: string): string {
  const clean = cleanSourceAnswerSurface(surface);
  if (!clean) return "";
  const words = localSurfaceWordSpans(clean);
  const contentIndex = words.findIndex(word => [...word.key].length >= 4 || hasUncasedNonLatinLetter(word.key));
  if (contentIndex <= 0 || contentIndex > 4) return clean;
  return clean.slice(words[contentIndex]?.start ?? 0).trim();
}


 function firstStringSlot(value: string | string[] | undefined): string {
  return stringArrayFromSlot(value)[0] ?? "";
}


 function surfaceIndexOf(surface: string, needle: string): number {
  const lowerSurface = surface.toLocaleLowerCase();
  const lowerNeedle = needle.toLocaleLowerCase();
  return lowerSurface.indexOf(lowerNeedle);
}


 interface HistoricalMarker {
  surface: string;
  absoluteYear: number;
}


 interface TemporalMarkerSentence {
  marker: HistoricalMarker;
  sentence: string;
  conceptOverlap: number;
  conceptPairOverlap: number;
  quality: number;
}


 function lifespanYears(span: EvidenceSpan): { birthYear: number; deathYear: number } | undefined {
  const years = [...sourceTextSurface(evidenceWindowText(span), 900).matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/gu)]
    .map(match => Number(match[1]))
    .filter(year => Number.isSafeInteger(year));
  if (years.length < 2) return undefined;
  const birthYear = years[0] ?? 0;
  const deathYear = years[1] ?? 0;
  if (birthYear <= 0 || deathYear <= 0 || birthYear >= deathYear) return undefined;
  return { birthYear, deathYear };
}


 function historicalMarkersInText(text: string): HistoricalMarker[] {
  const markers: HistoricalMarker[] = [];
  for (const match of text.matchAll(/\b([1-9][0-9]?)(?:st|nd|rd|th)\s+century\s+(?:BC|BCE)\b/giu)) {
    const century = Number(match[1]);
    if (Number.isSafeInteger(century)) markers.push({ surface: match[0], absoluteYear: -((century - 1) * 100 + 1) });
  }
  for (const match of text.matchAll(/\b([1-9][0-9]?)(?:st|nd|rd|th)\s+century(?:\s+(?:AD|CE))?\b(?!\s+(?:BC|BCE)\b)/giu)) {
    const century = Number(match[1]);
    if (Number.isSafeInteger(century)) markers.push({ surface: match[0], absoluteYear: (century - 1) * 100 + 1 });
  }
  for (const match of text.matchAll(/\b(1[0-9]{3}|[7-9][0-9]{2}|20[0-9]{2})\b/gu)) {
    const year = Number(match[1]);
    if (Number.isSafeInteger(year) && historicalYearContextAllowed(text, match.index ?? 0, match[0].length)) markers.push({ surface: match[0], absoluteYear: year });
  }
  const unique = new Map<string, HistoricalMarker>();
  for (const marker of markers) {
    const key = `${marker.absoluteYear}\u0001${normalizePriorKey(marker.surface)}`;
    if (!unique.has(key)) unique.set(key, marker);
  }
  return [...unique.values()].sort((left, right) => left.absoluteYear - right.absoluteYear || left.surface.localeCompare(right.surface));
}


 function bestTemporalMarkerSentence(
  span: EvidenceSpan,
  conceptUnits: ReadonlySet<string>,
  orderedConceptUnits: readonly string[],
  subjectBirthYear: number
): TemporalMarkerSentence | undefined {
  const sentences = fastAnswerSentences(sourceTextSurface(evidenceWindowText(span), 0));
  const candidates: TemporalMarkerSentence[] = [];
  for (const sentence of sentences) {
    const complete = completeTemporalEvidenceSentence(sentence, 560);
    if (!complete) continue;
    const units = uniqueKernelStrings(splitPriorUnits(normalizePriorKey(complete)).filter(unit => unit.length >= 4));
    const conceptOverlap = requestUnitOverlapForSurface(complete, conceptUnits);
    const conceptPairOverlap = surfaceRequestAdjacentUnitPairOverlap(complete, orderedConceptUnits);
    if (conceptOverlap <= 0 && conceptPairOverlap <= 0) continue;
    const conceptCoverage = kernelClamp01(conceptOverlap / Math.max(1, Math.min(3, conceptUnits.size)));
    const pairCoverage = kernelClamp01(conceptPairOverlap / Math.max(1, Math.min(2, orderedConceptUnits.length - 1)));
    const lengthFitness = complete.length < 48
      ? kernelClamp01(complete.length / 48)
      : complete.length <= 240
        ? 1
        : kernelClamp01(1 - (complete.length - 240) / 320);
    const breadth = kernelClamp01(Math.log1p(units.length) / Math.log(22));
    for (const marker of historicalMarkersInText(complete)) {
      if (marker.absoluteYear >= subjectBirthYear) continue;
      const precedence = kernelClamp01((subjectBirthYear - marker.absoluteYear) / Math.max(1, subjectBirthYear + 2000));
      const quality = 0.32 * conceptCoverage
        + 0.18 * pairCoverage
        + 0.22 * lengthFitness
        + 0.10 * breadth
        + 0.08 * precedence
        + 0.10;
      candidates.push({ marker, sentence: complete, conceptOverlap, conceptPairOverlap, quality });
    }
  }
  const structurallyAdmissible = candidates.filter(candidate => candidate.quality >= 0.56);
  return (structurallyAdmissible.length ? structurallyAdmissible : candidates).sort((left, right) =>
    left.marker.absoluteYear - right.marker.absoluteYear
    || right.quality - left.quality
    || right.conceptPairOverlap - left.conceptPairOverlap
    || right.conceptOverlap - left.conceptOverlap
    || left.sentence.length - right.sentence.length
  )[0];
}


 function completeTemporalEvidenceSentence(surface: string, maxChars: number): string {
  const clean = cleanSourceAnswerSurface(surface);
  if (!clean || clean.length > maxChars) return "";
  if (/\[\[|\]\]|\{\{|\}\}/u.test(clean)) return "";
  if (delimiterBalance(clean, "(", ")") !== 0 || delimiterBalance(clean, "[", "]") !== 0 || delimiterBalance(clean, "{", "}") !== 0) return "";
  return clean;
}


 function historicalYearContextAllowed(text: string, index: number, length: number): boolean {
  const before = text.slice(Math.max(0, index - 12), index);
  const after = text.slice(index + length, Math.min(text.length, index + length + 12));
  if (/[-‐‑‒–—]\s*(?:[IVXLCDM]+|\d+(?:\.\d+)?)/iu.test(after)) return false;
  if (/[$€£¥₩₹₽¢]/u.test(before) || /[$€£¥₩₹₽¢]/u.test(after)) return false;
  if (/^\s+\p{Ll}{1,4}\b/u.test(after)) return false;
  if (/^\s*(?:kb|mb|gb|kg|cm|mm|m|km|ha|iv|v|vi|vii|viii|ix|x)\b/iu.test(after)) return false;
  return true;
}


 function evidenceRequestUnitOverlap(span: EvidenceSpan, requestUnits: ReadonlySet<string>): number {
  if (!requestUnits.size) return 0;
  const surfaceUnits = splitPriorUnits(normalizePriorKey(`${evidenceTitle(span)} ${sourceTextSurface(span.textPreview || span.text || "", 1400)}`)).filter(unit => unit.length >= 4);
  let overlap = 0;
  for (const unit of requestUnits) {
    if (surfaceUnits.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit))) overlap++;
  }
  return overlap;
}


 function requestUnitSet(text: string): Set<string> {
  return new Set(requestUnitsFromText(text));
}


 function requestUnitsFromText(text: string): string[] {
  const out = new Set<string>();
  for (const raw of splitPriorUnits(normalizePriorKey(text.replace(/[?!.]+$/u, "")))) {
    const unit = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (unit.length < 4) continue;
    out.add(unit);
  }
  return [...out];
}


 function evidenceRequestAdjacentUnitPairOverlap(span: EvidenceSpan, requestUnits: readonly string[]): number {
  if (requestUnits.length < 2) return 0;
  const surfaceUnits = splitPriorUnits(normalizePriorKey(`${evidenceTitle(span)} ${sourceTextSurface(span.textPreview || span.text || "", 1800)}`)).filter(unit => unit.length >= 4);
  let overlap = 0;
  for (let index = 0; index < requestUnits.length - 1; index++) {
    const left = requestUnits[index] ?? "";
    const right = requestUnits[index + 1] ?? "";
    if (!left || !right || left === right) continue;
    if (requestUnitAppearsInSurface(left, surfaceUnits) && requestUnitAppearsInSurface(right, surfaceUnits)) overlap++;
  }
  return overlap;
}


 function evidenceTitleRequestPosition(span: EvidenceSpan, requestUnits: readonly string[]): number {
  const titleUnits = splitPriorUnits(normalizePriorKey(evidenceTitle(span))).filter(unit => unit.length >= 4);
  if (!titleUnits.length) return Number.POSITIVE_INFINITY;
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < requestUnits.length; index++) {
    const requestUnit = requestUnits[index] ?? "";
    if (titleUnits.some(titleUnit => requestUnitMatchesSurface(requestUnit, titleUnit))) best = Math.min(best, index);
  }
  return best;
}


 function requestUnitAppearsInSurface(unit: string, surfaceUnits: readonly string[]): boolean {
  return surfaceUnits.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit));
}


interface RequestUnitPair {
  match?: { value: boolean };
  stem?: boolean;
}
const requestUnitPairs = new Map<string, Map<string, RequestUnitPair>>();
const requestUnitPairOrder: Array<readonly [string, string]> = [];
let requestUnitPairHead = 0;
let requestUnitPairGenerationA = -1;
let requestUnitPairGenerationB = -1;
let matchEvaluations = 0;
let stemEvaluations = 0;
let subjectEvaluations = 0;
const REQUEST_UNIT_MATCH_MEMO_MAX = 200_000;

function requestUnitPair(unit: string, surfaceUnit: string): RequestUnitPair | undefined {
  if (unit.length > 64 || surfaceUnit.length > 64) return undefined;
  // This runs per unit pair in the admission hot path (millions of calls on
  // a real turn); compare the two generation counters numerically instead
  // of allocating a template string to learn nothing changed.
  const generationA = learnedAnswerUnitFormsGeneration();
  const generationB = sourceLexicalGrammarGeneration();
  if (generationA !== requestUnitPairGenerationA || generationB !== requestUnitPairGenerationB) {
    requestUnitPairs.clear();
    requestUnitPairOrder.length = 0;
    requestUnitPairHead = 0;
    requestUnitPairGenerationA = generationA;
    requestUnitPairGenerationB = generationB;
  }
  let surfaces = requestUnitPairs.get(unit);
  if (!surfaces) { surfaces = new Map(); requestUnitPairs.set(unit, surfaces); }
  const cached = surfaces.get(surfaceUnit);
  if (cached) return cached;
  const entry: RequestUnitPair = {};
  surfaces.set(surfaceUnit, entry);
  requestUnitPairOrder.push([unit, surfaceUnit]);
  if (requestUnitPairOrder.length - requestUnitPairHead > REQUEST_UNIT_MATCH_MEMO_MAX) {
    const [oldUnit, oldSurface] = requestUnitPairOrder[requestUnitPairHead++]!;
    const oldSurfaces = requestUnitPairs.get(oldUnit)!;
    oldSurfaces.delete(oldSurface);
    if (!oldSurfaces.size) requestUnitPairs.delete(oldUnit);
    if (requestUnitPairHead >= REQUEST_UNIT_MATCH_MEMO_MAX) {
      requestUnitPairOrder.splice(0, requestUnitPairHead);
      requestUnitPairHead = 0;
    }
  }
  return entry;
}

const answerhoodComparisonMemo = createStringMemo(text => corpusIdentityUnits(text).flatMap(unit => /\p{Number}/u.test(unit)
  ? [unit] : corpusIdentityUnits(corpusIdentityMatchSurface(unit))), {
  maxEntries: 4096, maxKeyChars: 262_144, maxTotalChars: 4_000_000
});
let answerhoodRequestGeneration = -1;
const answerhoodRequestMemo = createStringMemo(key => {
  subjectEvaluations++;
  const [requestText, contentUnits] = JSON.parse(key) as [string, string[]];
  const answerContentUnits = uniqueKernelStrings(contentUnits.flatMap(answerhoodComparisonUnits));
  const namedGroups = corpusNamedIdentities(requestText).map(answerhoodComparisonUnits).filter(units => units.length > 0);
  const subjectUnits = namedGroups.length ? namedGroups.flat() : answerContentUnits;
  return { answerContentUnits, namedGroups, subjectUnits };
}, { maxEntries: 4096, maxKeyChars: 262_144, maxTotalChars: 4_000_000 });

function answerhoodRequestUnits(requestText: string, contentUnits: readonly string[]) {
  const generation = corpusIdentityGeneration();
  if (generation !== answerhoodRequestGeneration) { answerhoodRequestMemo.clear(); answerhoodRequestGeneration = generation; }
  return answerhoodRequestMemo(JSON.stringify([requestText, contentUnits]));
}

export function answerhoodMemoWorkStats() {
  return { matchEvaluations, stemEvaluations, subjectEvaluations,
    pairs: requestUnitPairOrder.length - requestUnitPairHead, comparisons: answerhoodComparisonMemo.stats() };
}

export function clearAnswerhoodWorkMemos(): void {
  requestUnitPairs.clear(); requestUnitPairOrder.length = 0; requestUnitPairHead = 0;
  answerhoodComparisonMemo.clear(); answerhoodRequestMemo.clear();
  matchEvaluations = 0; stemEvaluations = 0; subjectEvaluations = 0;
}

// Corpus sentences are stable strings re-tokenized by several scorers per turn.
const surfaceUnitsMemo = new Map<string, string[]>();
const SURFACE_UNITS_MEMO_MAX = 100_000;

 function memoizedSurfaceUnits(surface: string): string[] {
  const cached = surfaceUnitsMemo.get(surface);
  if (cached) return cached;
  const units = splitPriorUnits(normalizePriorKey(surface));
  if (surfaceUnitsMemo.size >= SURFACE_UNITS_MEMO_MAX) surfaceUnitsMemo.clear();
  surfaceUnitsMemo.set(surface, units);
  return units;
}


/** Function words license scaffolding; they do not prove a morphological transformation. */
export function requestUnitMatchesSurface(unit: string, surfaceUnit: string, functionSymbols?: ReadonlySet<string>): boolean {
  void functionSymbols;
  if (!unit || !surfaceUnit) return false;
  if (unit === surfaceUnit) return true;
  const entry = requestUnitPair(unit, surfaceUnit);
  const match = entry?.match ?? computeRequestUnitMatch(unit, surfaceUnit);
  if (entry && !entry.match) entry.match = match;
  return match.value;
}

function computeRequestUnitMatch(unit: string, surfaceUnit: string): NonNullable<RequestUnitPair["match"]> {
  matchEvaluations++;
  return { value: learnedAnswerUnitFormVerdict(unit, surfaceUnit).status === "same" || sourceLexicalLemmaWitnesses(unit, surfaceUnit).length > 0 };
}


 function temporalDevelopmentContextSentence(span: EvidenceSpan, requestUnits: ReadonlySet<string>, counterSentence: string): string {
  if (!requestUnits.size) return "";
  const sentences = fastAnswerSentences(sourceTextSurface(evidenceWindowText(span), 0));
  const counterKey = normalizePriorKey(counterSentence);
  const counterIndex = sentences.findIndex(sentence => normalizePriorKey(sentence) === counterKey);
  const counterFeatures = featureSet(counterSentence, 256);
  const sentenceKeyCounts = new Map<string, number>();
  for (const sentence of sentences) {
    const key = normalizePriorKey(sentence);
    if (key) sentenceKeyCounts.set(key, (sentenceKeyCounts.get(key) ?? 0) + 1);
  }
  return sentences
    .map((sentence, index) => {
      const complete = completeTemporalEvidenceSentence(sentence, 360);
      const completeKey = normalizePriorKey(complete);
      const units = uniqueKernelStrings(splitPriorUnits(normalizePriorKey(complete)).filter(unit => unit.length >= 4));
      const overlap = requestUnitOverlapForSurface(complete, requestUnits);
      const conceptCoverage = kernelClamp01(overlap / Math.max(1, Math.min(3, requestUnits.size)));
      const breadth = kernelClamp01(Math.log1p(units.length) / Math.log(18));
      const distinctness = kernelClamp01(1 - weightedJaccard(featureSet(complete, 256), counterFeatures));
      const sourceOrder = sentences.length > 1 ? 1 - index / (sentences.length - 1) : 1;
      const precedingProximity = counterIndex > index
        ? kernelClamp01(1 - Math.max(0, counterIndex - index - 1) / Math.max(1, counterIndex))
        : 0;
      const temporalNeighborhood = kernelClamp01(sentences
        .slice(Math.max(0, index - 2), Math.min(sentences.length, index + 3))
        .filter((_, localIndex) => Math.max(0, index - 2) + localIndex !== index)
        .reduce((sum, row) => sum + Math.min(1, historicalMarkersInText(row).length), 0) / 2);
      const lengthFitness = complete.length < 40
        ? kernelClamp01(complete.length / 40)
        : complete.length <= 220
          ? 1
          : kernelClamp01(1 - (complete.length - 220) / 140);
      const numericSpecificity = kernelClamp01(units.filter(unit => /\p{Number}/u.test(unit)).length / Math.max(1, units.length) * 3);
      const namedSpecificity = fastAnswerNamedSurfaceMass(complete);
      const pointDateSpecificity = historicalMarkersInText(complete).some(marker => /^\p{Number}{3,4}$/u.test(marker.surface.trim())) ? 1 : 0;
      const repetitionPressure = kernelClamp01(((sentenceKeyCounts.get(completeKey) ?? 1) - 1) / 3);
      const score = calibrated("temporal_context.concept_coverage_weight") * conceptCoverage
        + calibrated("temporal_context.breadth_weight") * breadth
        + calibrated("temporal_context.distinctness_weight") * distinctness
        + calibrated("temporal_context.preceding_proximity_weight") * precedingProximity
        + calibrated("temporal_context.temporal_neighborhood_weight") * temporalNeighborhood
        + calibrated("temporal_context.source_order_weight") * sourceOrder
        + calibrated("temporal_context.length_fitness_weight") * lengthFitness
        - calibrated("temporal_context.numeric_specificity_penalty") * numericSpecificity
        - calibrated("temporal_context.named_specificity_penalty") * namedSpecificity
        - calibrated("temporal_context.point_date_specificity_penalty") * pointDateSpecificity
        - calibrated("temporal_context.repetition_pressure_penalty") * repetitionPressure;
      return { sentence: complete, index, overlap, score };
    })
    .filter(row => row.sentence && row.overlap > 0 && normalizePriorKey(row.sentence) !== counterKey)
    .sort((left, right) => right.score - left.score || left.index - right.index || right.sentence.length - left.sentence.length)[0]?.sentence ?? "";
}


 function requestUnitOverlapForSurface(surface: string, requestUnits: ReadonlySet<string>, functionSymbols?: ReadonlySet<string>): number {
  const surfaceUnits = memoizedSurfaceUnits(surface).filter(unit => unit.length >= 4);
  let overlap = 0;
  for (const unit of requestUnits) {
    if (surfaceUnits.some(surfaceUnit => requestUnitMatchesSurface(unit, surfaceUnit, functionSymbols))) overlap++;
  }
  return overlap;
}


export function evidenceSpanProvenanceTitle(span: EvidenceSpan): string {
  return evidenceTitle(span) || evidenceIdentity(span);
}

/** Wikitable rows and template calls that survived ingestion as "prose": never an answer surface, never admissible evidence. */
export function isUnparsedMarkupText(text: string): boolean {
  const pipeCount = (text.match(/\|/gu) ?? []).length;
  if (pipeCount >= 3) return true;
  if (/\|style=|background:#|\{\{|\}\}/u.test(text)) return true;
  // A section heading alone ("==== Einstein as an inventor ====") names a section; it states nothing.
  const trimmed = text.trim();
  return /^=+\s*[^=]+\s*=+$/u.test(trimmed) || /^\[\[[^\]]*\]\]$/u.test(trimmed);
}

export function spanIsUnparsedMarkup(span: EvidenceSpan): boolean {
  return isUnparsedMarkupText(String(span.text ?? span.textPreview ?? ""));
}

/** True when some span's source title names one of the request's own named subjects. A resident shortcut that
 *  cannot show this is a tangential mention, and must not preempt the corpus search that can find the subject's article. */
export function evidenceTitledForRequestSubject(text: string, spans: readonly EvidenceSpan[]): boolean {
  const anchors = corpusNamedIdentities(text).map(anchor => normalizePriorKey(anchor)).filter(Boolean);
  if (!anchors.length) {
    const request = ` ${answerhoodComparisonUnits(text).join(" ")} `;
    return spans.some(span => {
      const title = answerhoodComparisonUnits(evidenceTitle(span));
      return title.length > 0 && request.includes(` ${title.join(" ")} `);
    });
  }
  // Whole units, not substrings: "born" is inside "Borna Reichstag constituency", and that match kept a pronoun
  // follow-up on the wrong article.
  return spans.some(span => {
    const titleUnits = splitPriorUnits(normalizePriorKey(evidenceTitle(span))).filter(Boolean);
    if (!titleUnits.length) return false;
    const title = ` ${titleUnits.join(" ")} `;
    return anchors.some(anchor => {
      const phrase = ` ${splitPriorUnits(anchor).filter(Boolean).join(" ")} `;
      // An uncased request has no name to cut at, so its anchor is a phrase that carries the title whole:
      // "martha washington invent the concept" names Martha Washington. A one-unit title ("Flag") is not a subject.
      return title.includes(phrase) || (titleUnits.length >= 2 && phrase.includes(title));
    });
  });
}

 function evidenceTitle(span: EvidenceSpan): string {
  return evidenceSourceIdentity(span).title;
}

/** What the source is about, derived from its content at ingest (source-identity.ts); empty for sources that never got one. */
 function evidenceIdentity(span: EvidenceSpan): string {
  return evidenceSourceIdentity(span).identity;
}

/**
 * Whether the request's subject is what this source is about: every unit of some anchor, split the way the
 * index split it, is present in the source's identity or title. A book has no title that names Mr Darcy, and
 * an article that merely mentions him does; the identity is what tells the two apart. Units the request's
 * learned scaffolding supplies are not required, and an anchor with nothing left binds nothing.
 */
/** How a source's own identity binds a request, or that it does not. The two halves, stated once. */
export type EvidenceIdentityBinding = "none" | "title" | "declaration" | "projection";

/**
 * Admission predicates are pure functions of a span, the request/anchors
 * and the corpus/form generations, but the tiered admission asks the same
 * predicate of the same span under several tiers in one turn. Memoize on
 * span identity with the generations in the key, so an entry retires
 * exactly when the signals it was derived from change. Evidence spans are
 * immutable records; a replaced span is a different object and misses.
 */
const spanPredicateMemos = new WeakMap<EvidenceSpan, Map<string, unknown>>();
const closedClassIdentityIds = new WeakMap<ReadonlySet<string>, number>();
let closedClassIdentityCounter = 0;

function closedClassIdentityId(closedClassWords?: ReadonlySet<string>): number {
  if (!closedClassWords) return 0;
  let id = closedClassIdentityIds.get(closedClassWords) ?? 0;
  if (!id) {
    id = ++closedClassIdentityCounter;
    closedClassIdentityIds.set(closedClassWords, id);
  }
  return id;
}

function spanPredicateMemo<T>(span: EvidenceSpan, key: string, compute: () => T): T {
  const fullKey = `${corpusIdentityGeneration()}:${learnedAnswerUnitFormsGeneration()}:${sourceLexicalGrammarGeneration()}:${key}`;
  let memo = spanPredicateMemos.get(span);
  if (memo?.has(fullKey)) return memo.get(fullKey) as T;
  const value = compute();
  if (!memo) { memo = new Map(); spanPredicateMemos.set(span, memo); }
  if (memo.size >= 256) memo.clear();
  memo.set(fullKey, value);
  return value;
}

/**
 * The one place the identity rule lives: a source binds a request through its title/identity, or -- for a code
 * file, whose identity is its path while the question names a declaration ("Which file defines fooBar?") --
 * through an exact identifier of the request appearing in its body. Requiring the exact identifier keeps that
 * half source-bound rather than admitting a file for being in the same repository; prose never reaches it.
 *
 * Callers that need to tell the halves apart read the returned binding rather than re-deriving either one: the
 * retrieval filters and the admission tier each wrote this rule out longhand, and three of the four copies
 * carried only the title half (measured live 2026-09-16: the file that declares createProgramPlanner could not
 * be evidence for a question naming it).
 */
export function evidenceIdentityBinding(
  span: EvidenceSpan,
  requestText: string,
  closedClassWords?: ReadonlySet<string>,
  anchors?: readonly string[]
): EvidenceIdentityBinding {
  return spanPredicateMemo(span,
    `identityBinding:${closedClassIdentityId(closedClassWords)}:${anchors?.join("\u0001") ?? ""}:${requestText}`,
    () => evidenceIdentityBindingUncached(span, requestText, closedClassWords, anchors));
}

function evidenceIdentityBindingUncached(
  span: EvidenceSpan,
  requestText: string,
  closedClassWords?: ReadonlySet<string>,
  /** Anchors a caller has already narrowed; the request's own are derived when absent. */
  anchors?: readonly string[]
): EvidenceIdentityBinding {
  return evidenceIdentityBindingDetail(span, requestText, closedClassWords, anchors).binding;
}

/** Which constituents carried a binding, not only that one exists; the retrieval binding reports them. */
export interface EvidenceIdentityBindingDetail {
  readonly binding: EvidenceIdentityBinding;
  /** The anchors considered; empty means the request named nothing to bind against, which is not a refusal. */
  readonly requestConstituents: readonly string[];
  /** The request constituent that bound, empty when none did. */
  readonly boundRequestConstituents: readonly string[];
  /** The source's own units that carried it: identity/title units, or the declared identifier in its body. */
  readonly sourceConstituents: readonly string[];
}

/** The same rule as evidenceIdentityBinding, reporting what bound. One implementation, two views. */
export function evidenceIdentityBindingDetail(
  span: EvidenceSpan,
  requestText: string,
  closedClassWords?: ReadonlySet<string>,
  anchors?: readonly string[]
): EvidenceIdentityBindingDetail {
  const bindingAnchors = anchors ?? sourceEvidenceAnchorsForRequest(requestText);
  if (!bindingAnchors.length) {
    return { binding: "none", requestConstituents: [], boundRequestConstituents: [], sourceConstituents: [] };
  }
  const documentation = sourceProjectionDocumentation(span);
  if (documentation) {
    const inherited = evidenceIdentityBindingDetail(documentation, requestText, closedClassWords, bindingAnchors);
    if (inherited.binding !== "none") return { ...inherited, binding: "projection" };
  }
  const titleMatch = evidenceIdentityBoundAnchor(span, bindingAnchors, closedClassWords);
  if (titleMatch) {
    return {
      binding: "title",
      requestConstituents: bindingAnchors,
      boundRequestConstituents: [titleMatch.anchor],
      sourceConstituents: titleMatch.units
    };
  }
  const declared = codeSpanDeclaredRequestIdentifiers(span, requestText, closedClassWords);
  return {
    binding: declared.length ? "declaration" : "none",
    requestConstituents: bindingAnchors,
    boundRequestConstituents: declared,
    sourceConstituents: declared
  };
}

/** Whether the source is about the subject this request names; see evidenceIdentityBinding. Pure. */
export function evidenceIdentityBindsRequest(span: EvidenceSpan, requestText: string, closedClassWords?: ReadonlySet<string>): boolean {
  return evidenceIdentityBinding(span, requestText, closedClassWords) !== "none";
}

const CODE_SOURCE_EXTENSIONS = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rs|go|java|kt|swift|c|h|cc|cpp|hpp|cs|rb|php|sh|sql)$/iu;

function codeSpanDeclaredRequestIdentifiers(span: EvidenceSpan, requestText: string, closedClassWords?: ReadonlySet<string>): string[] {
  const provenance = jsonRecord(span.provenance);
  const metadata = jsonRecord(provenance.metadata);
  const uri = String(provenance.uri ?? provenance.canonicalUri ?? metadata.relativePath ?? "");
  // The binding's own predicate, plus this half's extra extensions: a repository span carrying a code media type
  // and no extension is source code that could never bind by declaration while only the URI was read.
  if (!isCodeEvidenceSpan(span) && !CODE_SOURCE_EXTENSIONS.test(uri)) return [];
  const source = String(span.text ?? span.textPreview ?? "");
  if (!source) return [];
  const requestUnits = splitPriorUnits(requestText)
    .map(unit => unit.replace(/^[^\p{L}\p{N}_$]+|[^\p{L}\p{N}_$]+$/gu, ""))
    .filter(unit => declarableRequestUnit(unit, closedClassWords));
  if (!requestUnits.length) return [];
  const declaredLines = codeBearingLines(source).map(line => ({ line, surface: normalizePriorKey(line) }));
  return requestUnits.filter(unit => {
    const run = anchorSymbolUnits(unit);
    // Substring presence is necessary, not sufficient, and cheap: the line is split the way the index splits only
    // where a match is possible at all. `rust` occurs inside `rustFact`, which is why a length bound was needed.
    return run.length > 0 && declaredLines.some(entry =>
      run.every(part => entry.surface.includes(part)) && declaredUnitRun(anchorSymbolUnits(entry.line), run));
  });
}

/** The request unit's own units, contiguous and exact, inside the source's declared units. */
function declaredUnitRun(declaredUnits: readonly string[], unitRun: readonly string[]): boolean {
  if (!unitRun.length || unitRun.length > declaredUnits.length) return false;
  for (let index = 0; index <= declaredUnits.length - unitRun.length; index += 1) {
    if (unitRun.every((unit, offset) => declaredUnits[index + offset] === unit)) return true;
  }
  return false;
}

/**
 * Whether a request unit is discriminative enough to be worth binding a source by its declaration.
 *
 * The predecessor asked `unit.length >= 6 && /[A-Z_$]/`, which is a hand-set character count and an ASCII casing
 * rule. It bound a comment in `mouth.ts` as a DECLARATION of Einstein, because the name is eight characters and
 * capitalised, and by construction it could never bind a lowercase identifier, a short one, or an identifier in
 * any writing system without case.
 *
 * Two corpus measurements replace it, both already primed on the turn and both properties of the whole store
 * rather than of this request's retrieved slice: the unit is not one the language uses as scaffolding, and its
 * spread -- distinct corpus sources carrying it -- is at or below the corpus's own Otsu concentration split. A
 * unit the corpus spreads across more sources than that is a word the corpus uses, and a file containing it
 * declares nothing about the request.
 *
 * Unmeasured is not refused. With no split measured, or none for this unit, the unit is carried and the binding's
 * `specificity` reports `concentrated: undefined` downstream, which is where that uncertainty belongs.
 */
function declarableRequestUnit(unit: string, closedClassWords?: ReadonlySet<string>): boolean {
  const key = corpusIdentitySurface(unit);
  if (!key) return false;
  const signals = corpusIdentitySignals();
  if ((closedClassWords ?? signals?.closedClass)?.has(key)) return false;
  if (!signals?.concentration) return true;
  const measured = signals.spread.get(key);
  return measured === undefined || measured <= signals.concentration;
}

 function evidenceIdentityBoundAnchor(
  span: EvidenceSpan,
  anchors: readonly string[],
  closedClassWords?: ReadonlySet<string>
): { anchor: string; units: string[] } | undefined {
  const identity = evidenceIdentity(span);
  const title = evidenceTitle(span);
  if (!identity && !title) return undefined;
  // A complete source identity binds in its own writing system. Index symbols may be individual graphemes;
  // their lengths cannot erase an exact identity the source itself declares.
  const wholeIdentities = new Set([identity, title].filter(Boolean).map(corpusIdentityMatchSurface));
  for (const anchor of anchors) {
    const units = corpusIdentityUnits(anchor).filter(unit => !closedClassWords?.has(unit));
    if (units.length && wholeIdentities.has(corpusIdentityMatchSurface(anchor))) return { anchor, units };
  }
  const carried = new Set(anchorSymbolUnits(`${identity} ${title}`));
  if (!carried.size) return undefined;
  for (const anchor of anchors) {
    const units = anchorSymbolUnits(anchor).filter(unit => [...unit].length >= 3 && !closedClassWords?.has(unit));
    if (units.length > 0 && units.every(unit => carried.has(unit))) return { anchor, units };
  }
  return undefined;
}


 function containedTitlePair(leftTitle: string, rightTitle: string): boolean {
  const left = normalizePriorKey(leftTitle);
  const right = normalizePriorKey(rightTitle);
  if (!left || !right || left === right) return false;
  return left.includes(right) || right.includes(left);
}


 function firstUsefulSentence(span: EvidenceSpan): string {
  return fastAnswerSentences(sourceTextSurface(evidenceWindowText(span), 0)).find(sentence => Boolean(sentence.trim()) && !isHeadingSurface(sentence)) ?? "";
}


 function sentenceContaining(text: string, needle: string): string {
  const lowerNeedle = needle.toLocaleLowerCase();
  return fastAnswerSentences(text).find(sentence => sentence.toLocaleLowerCase().includes(lowerNeedle)) ?? "";
}


/**
 * Whether the corpus documents what an anchor names, as opposed to merely using its words.
 *
 * Containment admission -- a title that CONTAINS a request unit, a span whose text mentions one -- has no notion of
 * what the request is about, so a single shared unit carried a whole turn: "the pump feed reads high" was answered
 * with the insulin pump article, and "hey, how is it going?" with whatever spans said "going". The corpus already
 * measures the difference and this file already states it: a run whose units appear together in few sources is a
 * subject it documents, and where "few" begins is the Otsu split of the corpus's own spread distribution, never a
 * declared number. A run above that split is a word the corpus uses, and it names nothing.
 *
 * Two measurements, both primed on the turn:
 *   - a run the corpus carries as a whole source identity documents itself, whatever its spread;
 *   - otherwise the run's spread must be measured, positive and at or below the concentration split, AND the run
 *     must not sit inside a longer run of the same request that the corpus measured at zero sources. No source
 *     carrying "pump feed reads high" together means the corpus has nothing about what the request names, and its
 *     parts are then the request's words rather than its subject -- the same reason `corpusNamedRuns` drops a run
 *     contained in a longer accepted one.
 *
 * Unmeasured is not zero: with no primed signal, or none for this run, admission is left exactly as it was.
 */
function corpusDocumentsAnchor(anchor: string, requestText: string): boolean {
  const state = corpusIdentitySignals();
  if (!state || !state.concentration) return true;
  const units = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
  if (!units.length) return true;
  const run = units.join(" ");
  if (state.identities.has(run)) return true;
  const insideMeasuredZeroRun = contentRuns(requestText, state.closedClass).some(longer => {
    if (longer === run) return false;
    const longerUnits = splitPriorUnits(normalizePriorKey(longer)).filter(Boolean);
    if (longerUnits.length <= units.length || !sourceAnchorPhraseContains(longerUnits, units)) return false;
    return state.spread.get(longer) === 0;
  });
  if (insideMeasuredZeroRun) return false;
  const measured = state.spread.get(run);
  if (measured === undefined) return true;
  return measured > 0 && measured <= state.concentration;
}


/** The tier that admitted on the last call, for tracing. Diagnostic only; nothing reads it to make a decision. */
export let admissionTierDiagnostics: Record<string, unknown> = {};

export function sourceAnchoredEvidenceForRequest(
  requestText: string,
  evidence: readonly EvidenceSpan[],
  semanticFrameBoundEvidenceIds?: ReadonlySet<string>,
  /** The request's learned scaffolding: never a unit a source has to contain. */
  closedClassWords?: ReadonlySet<string>
): { required: boolean; anchors: string[]; evidence: EvidenceSpan[] } {
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  const initialismTokens = requestInitialismCandidates(requestText, anchors);
  // The initialism must refine among anchor-matched titles, not admit any
  // title with matching initials ("...visit Babbage as often..." admitted
  // Arthur Schopenhauer and Antoun Saad via "as").
  const initialismEvidence = initialismTokens.length
    ? evidence.filter(span => evidenceTitleInitialismMatches(span, initialismTokens)
      && (evidenceTitleDistinctAnchorMatches(span, anchors) || evidenceExactSourceAnchorMatches(span, anchors)))
    : [];
  if (initialismEvidence.length) {
    return { required: true, anchors: uniqueKernelStrings(anchors), evidence: initialismEvidence };
  }
  // Near-duplicate (cloze/quotation) requests: the span containing the
  // duplicated sentence IS the source identity; anchor heuristics are
  // question-shaped machinery and pick wrong-topic spans here.
  const nearDuplicateSequences = requestSentenceSequences(requestText);
  if (nearDuplicateSequences.length) {
    const nearDuplicates = evidence.filter(span =>
      spanContainsRequestNearDuplicateSentence(span, nearDuplicateSequences));
    if (nearDuplicates.length) {
      return { required: true, anchors: uniqueKernelStrings(anchors), evidence: nearDuplicates };
    }
  }
  if (!anchors.length) return { required: false, anchors, evidence: [...evidence] };
  const durableEvidencePresent = evidence.some(span => !String(span.id).startsWith("evidence_session_"));
  if (!durableEvidencePresent) {
    const sessionEvidence = evidence.filter(promotedSessionEvidence);
    if (sessionEvidence.length) return { required: true, anchors, evidence: sessionEvidence };
  }
  // A prior turn is not a source. `spanContainsRequestNearDuplicateSentence` already says so, and the fallback
  // above already treats session spans as the no-durable-memory case, but admission still returned them alongside
  // durable spans and let ranking choose between them. It chose them: asked "Who was Ada Lovelace?" against a
  // corpus holding her article, the live system answered with the 27-character text of an earlier question in the
  // same session, because an echo of the request matches the request better than a real sentence does.
  evidence = evidence.filter(span => !String(span.id).startsWith("evidence_session_"));
  const primaryAnchor = primarySourceAnchorForRequest(requestText, evidence, closedClassWords);
  const primaryAnchorUnits = primaryAnchor ? splitPriorUnits(primaryAnchor).filter(Boolean) : [];
  const primaryEvidence = primaryAnchor
    ? primaryEvidenceForSourceAnchor(primaryAnchor, requestText, evidence, closedClassWords)
    : [];
  // A numeric qualifier is part of the subject identity, not a loose content
  // term.  When the request names a specific edition/mission/season (for
  // example Apollo 11), falling through to a sibling source titled only
  // Apollo or Apollo 8 turns a missing exact source into a confident answer
  // about the wrong subject.  Keep the source gate conservative: the caller
  // may still answer once an exact subject span is admitted, otherwise it
  // must decline instead of borrowing the sibling's relation.
  const primaryAnchorHasNumericQualifier = primaryAnchorUnits.some(unit => /\p{Number}/u.test(unit));
  if (primaryAnchorHasNumericQualifier && !primaryEvidence.length) {
    return { required: true, anchors: uniqueKernelStrings([primaryAnchor!, ...anchors]), evidence: [] };
  }
  const semanticFrameBoundEvidence = semanticFrameBoundEvidenceIds?.size
    ? evidence.filter(span => semanticFrameBoundEvidenceIds.has(String(span.id)))
    : [];
  // A named subject owns content admission: instruction phrases around it must not admit whatever article contains them.
  const contentAnchors = anchorsAboutNamedSubject(requestText);
  const contentBoundEvidence = evidence.filter(span =>
    contentAnchors.some(anchor => evidenceContentAnchorFitsRequest(span, anchor, requestText))
  );
  // A mention is admissible when the span is about the subject, not when it merely contains its name.
  //
  // Excluding the mention tier outright for name-only requests was wrong in the other direction: a subject that
  // appears only inside someone else's document -- a dictionary entry, a chapter, an email thread -- would become
  // permanently unanswerable, and the only reason Ada Lovelace survived it is that this corpus happens to carry an
  // article titled with her name. Aboutness cannot depend on that; a corpus of chapters has no such titles.
  //
  // Prominence is the test, and it needs no title and no grammar: a span about a subject returns to it, while a
  // span that lists it names it once among others. "Who was Charles Babbage?" bound to a Lovelace span naming him
  // once beside Noor Inayat Khan, in a paragraph that says "Lovelace" repeatedly -- the subject of that span is
  // plainly not Babbage, and counting says so.
  // The source's own identity: what a book, a paper or a file calls itself, for corpora that carry no title
  // naming their subject. Kept as a peer of the title tiers rather than a filter over them.
  // Containment tiers bind on a run the corpus documents; a word it merely uses names no subject.
  const documentedAnchors = anchors.filter(anchor => corpusDocumentsAnchor(anchor, requestText));
  const documentedContentAnchors = contentAnchors.filter(anchor => corpusDocumentsAnchor(anchor, requestText));
  // The tier named for source identity reads the one identity predicate, and keeps its two halves apart only
  // because an exactly titled source outranks a declaration below.
  const identityBindings = evidence.map(span => ({ span, binding: evidenceIdentityBinding(span, requestText, closedClassWords, documentedAnchors) }));
  const titleIdentityBoundEvidence = identityBindings.filter(row => row.binding === "title").map(row => row.span);
  const identityBoundEvidence = identityBindings.filter(row => row.binding !== "none").map(row => row.span);
  const subjectOnlyRequest = requestContentEvidenceUnits(requestText).length <= 3;
  const contentMentionEvidence = contentBoundEvidence.length
    ? []
    : evidence.filter(span => documentedContentAnchors.some(anchor =>
      evidenceContentMentionsAnchor(span, anchor)
      && (!subjectOnlyRequest || spanIsAboutAnchor(span, anchor))));
  if (primaryAnchor
    && !primaryEvidence.length
    && !contentBoundEvidence.length
    && !contentMentionEvidence.length
    && !identityBoundEvidence.length
    && !semanticFrameBoundEvidence.length) return { required: true, anchors: uniqueKernelStrings([primaryAnchor, ...anchors]), evidence: [] };
  const primaryExact = primaryAnchor
    ? evidence.filter(span => evidenceExactSourceAnchorMatches(span, [primaryAnchor]) && evidenceAnchorFitForRequest(span, requestText, closedClassWords))
    : [];
  if (primaryAnchor && primaryExact.length && requestContentEvidenceUnits(requestText).length <= 3) {
    return { required: true, anchors: uniqueKernelStrings([primaryAnchor, ...anchors]), evidence: uniqueEvidenceById([...primaryExact, ...semanticFrameBoundEvidence]) };
  }
  if (primaryAnchor && primaryAnchorUnits.length === 1 && primaryEvidence.length) {
    return { required: true, anchors: uniqueKernelStrings([primaryAnchor, ...anchors]), evidence: uniqueEvidenceById([...primaryEvidence, ...semanticFrameBoundEvidence]) };
  }
  const exact = evidence.filter(span => (
    (evidenceExactSourceAnchorMatches(span, contentAnchors) || evidenceTitleDistinctAnchorMatches(span, contentAnchors)) &&
    evidenceAnchorFitForRequest(span, requestText, closedClassWords)
  ));
  const selected = evidence.filter(span => (
    (evidenceSourceMatchesAnchors(span, documentedContentAnchors) || evidenceTitleDistinctAnchorMatches(span, documentedContentAnchors)) &&
    evidenceAnchorFitForRequest(span, requestText, closedClassWords)
  ));
  // Which tier admitted, not just how many: "the wrong span was admitted" and "the right span was never retrieved"
  // are indistinguishable from a count, and every admission bug this file has had was a question of which rule fired.
  admissionTierDiagnostics = {
    primaryAnchor: primaryAnchor ?? null,
    primaryEvidence: primaryEvidence.length,
    exact: exact.length,
    selected: selected.length,
    contentBound: contentBoundEvidence.length,
    contentMention: contentMentionEvidence.length,
    semanticFrameBound: semanticFrameBoundEvidence.length,
    identityBound: identityBoundEvidence.length,
    tierIds: {
      exact: exact.map(span => String(span.id).slice(-12)),
      selected: selected.map(span => String(span.id).slice(-12)),
      contentBound: contentBoundEvidence.map(span => String(span.id).slice(-12)),
      contentMention: contentMentionEvidence.map(span => String(span.id).slice(-12)),
      identityBound: identityBoundEvidence.map(span => String(span.id).slice(-12))
    },
    subjectOnlyRequest,
    contentAnchors: contentAnchors.slice(0, 6)
  };
  return {
    required: true,
    anchors: uniqueKernelStrings([...(primaryAnchor ? [primaryAnchor] : []), ...anchors]),
    evidence: preferExactTitleSources(
      exact.length
        ? uniqueEvidenceById([...primaryEvidence, ...exact, ...contentBoundEvidence, ...contentMentionEvidence, ...identityBoundEvidence, ...selected, ...semanticFrameBoundEvidence])
        : uniqueEvidenceById([...primaryEvidence, ...contentBoundEvidence, ...contentMentionEvidence, ...identityBoundEvidence, ...selected, ...semanticFrameBoundEvidence]),
      uniqueKernelStrings([...(primaryAnchor ? [primaryAnchor] : []), ...anchors]),
      semanticFrameBoundEvidenceIds,
      // Only title identity outranks an exact title; a declaration binds no source identity a title match must yield to.
      new Set(titleIdentityBoundEvidence.map(span => String(span.id)))
    )
  };
}


/**
 * Source-identity admission (sealed-eval finding, rehearsal-20260816): a
 * title that merely *contains* a request anchor satisfies the same
 * distinct-anchor match as the article the request actually names -- "List
 * of Star Trek: The Original Series episodes" competed on equal footing
 * with "Star Trek: The Original Series" and could win, after which no
 * amount of downstream sentence ranking could recover the right answer.
 *
 * A title that exactly names the requested subject is strictly stronger
 * source identity than one embedding it in a longer, different subject.
 * So when any admitted source matches a request anchor exactly, the
 * merely-containing ones stop competing. Applied only when a real exact
 * match exists, so requests with no exactly-titled source are unaffected;
 * explicitly semantic-frame-bound evidence is always retained, since that
 * binding is a stronger, deliberate signal than title shape.
 */
 function preferExactTitleSources(
  evidence: readonly EvidenceSpan[],
  anchors: readonly string[],
  semanticFrameBoundEvidenceIds?: ReadonlySet<string>,
  /** Spans the source's own identity binds: a title match elsewhere does not unseat the source that IS the subject. */
  identityBoundEvidenceIds?: ReadonlySet<string>
): EvidenceSpan[] {
  if (evidence.length < 2 || !anchors.length) return [...evidence];
  // Among the anchors some source is exactly titled with, only the maximal ones identify. A source titled with a
  // run CONTAINED in a longer titled anchor is a broader, different subject, and the request named the longer one
  // -- the same rule corpus-identity.ts applies to a request's own runs, where "moby dick" answers for "moby".
  // Without it "Star Trek" exactly titles an anchor of "Who created Star Trek: Deep Space Nine?" and the franchise
  // article competes with the series the request names.
  const titledAnchors = anchors.filter(anchor => evidence.some(span => evidenceTitleExactlyMatchesAnchor(span, anchor)));
  const identifyingAnchors = titledAnchors.filter(anchor => !titledAnchors.some(other =>
    other !== anchor
    && sourceAnchorPhraseContains(splitPriorUnits(normalizePriorKey(other)).filter(Boolean), splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean))
    && !sourceAnchorPhraseContains(splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean), splitPriorUnits(normalizePriorKey(other)).filter(Boolean))));
  const exactTitled = evidence.filter(span => (identifyingAnchors.length ? identifyingAnchors : anchors)
    .some(anchor => evidenceTitleExactlyMatchesAnchor(span, anchor)));
  if (!exactTitled.length || exactTitled.length === evidence.length) return [...evidence];
  const frameBound = semanticFrameBoundEvidenceIds?.size
    ? evidence.filter(span => semanticFrameBoundEvidenceIds.has(String(span.id)))
    : [];
  const identityBound = identityBoundEvidenceIds?.size
    ? evidence.filter(span => identityBoundEvidenceIds.has(String(span.id)))
    : [];
  return uniqueEvidenceById([...exactTitled, ...frameBound, ...identityBound]);
}

export function sourceIdentityAdmissibleEvidenceForRequest(
  requestText: string,
  evidence: readonly EvidenceSpan[],
  semanticFrameBoundEvidenceIds: ReadonlySet<string> = new Set(),
  /** The request's learned scaffolding: never a unit a source has to contain. */
  closedClassWords?: ReadonlySet<string>
): { required: boolean; anchors: string[]; evidence: EvidenceSpan[] } {
  // Reset first: the tiers are written at the final return, so an early return left the previous call's values in
  // place and a trace read them as this turn's.
  admissionTierDiagnostics = { earlyReturn: true };
  const anchored = sourceAnchoredEvidenceForRequest(
    requestText,
    evidence,
    semanticFrameBoundEvidenceIds,
    closedClassWords
  );
  if (!anchored.required) return anchored;
  // Generic single-unit anchors admitted unrelated articles by title; match
  // multi-unit anchors when any exist.
  const specificAnchors = anchored.anchors.filter(anchor =>
    splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean).length >= 2);
  // The same subject-unit rule the retrieval feature builder uses, for the same reason: the two-unit anchors are
  // often just the subject plus a neighbouring request word, and dropping the one-unit subject leaves only phrases
  // that occur nowhere. "What did Einstein discover?" admitted against `einstein discover` and `did einstein`,
  // matched no title, and admitted 0 of 36 spans that had matched `einstein` exactly.
  // The request's own named subject is a subject anchor whether or not every phrase carries it: "Athens is the
  // capital of which country?" forms "capital which country" and "which country", so the every-phrase test refused
  // "athens", the only anchor its article is titled with, and admitted nothing (live 2026-09-10).
  const measuredSubjectIdentities = new Set(corpusNamedIdentities(requestText));
  const namedSubjectSingles = namedSubjectAnchors(requestText)
    .map(anchor => normalizePriorKey(anchor))
    .filter(anchor => splitPriorUnits(anchor).filter(Boolean).length === 1
      && (measuredSubjectIdentities.has(anchor) || [...anchor].length >= 3 && !genericQuestionSignal(anchor)));
  const subjectAnchors = uniqueKernelStrings([
    ...namedSubjectSingles,
    ...anchored.anchors.filter(anchor => anchorIsRequestSubjectUnit(anchor, anchored.anchors))
  ]);
  const admissionAnchors = specificAnchors.length || subjectAnchors.length
    ? uniqueKernelStrings([...specificAnchors, ...subjectAnchors])
    : anchored.anchors;
  // Content admits only in the near-duplicate regime, so cross-title
  // mentions still stay out for question-shaped requests.
  const admissionSequences = requestSentenceSequences(requestText);
  const admitted = anchored.evidence.filter(span => (
    evidenceExactSourceAnchorMatches(span, admissionAnchors)
    || evidenceTitleDistinctAnchorMatches(span, admissionAnchors)
    || evidenceIdentityBinding(span, requestText, closedClassWords, admissionAnchors) !== "none"
    || semanticFrameBoundEvidenceIds.has(String(span.id))
    || spanContainsRequestNearDuplicateSentence(span, admissionSequences)
  ));
  // Titleless corpora (workspace files) can never satisfy title-identity
  // admission; content-anchor admission applies to titleless spans ONLY, so
  // titled corpora keep the strict cross-title abstention guarantees.
  if (!admitted.length && evidence.length) {
    const titleless = evidence.filter(span => !evidenceTitle(span));
    // Split the way the index split the source: a substring test on "moby-dick" never found "Moby Dick".
    const titlelessContentAnchors = uniqueKernelStrings(anchored.anchors.flatMap(anchor => anchorSymbolUnits(anchor)))
      .filter(unit => [...unit].length >= 3 && !closedClassWords?.has(unit))
      .filter(unit => corpusDocumentsAnchor(unit, requestText));
    const requiredHits = Math.min(2, titlelessContentAnchors.length);
    // No documented anchor leaves a zero floor, which every span clears: nothing to hit is not a hit.
    const scored = requiredHits < 1 ? [] : titleless
      .map(span => {
        const surface = new Set(anchorSymbolUnits(String(span.text ?? span.textPreview ?? "")));
        return { span, hits: titlelessContentAnchors.filter(anchor => surface.has(anchor)).length };
      })
      .filter(row => row.hits >= requiredHits)
      .sort((left, right) => right.hits - left.hits);
    admitted.push(...scored.slice(0, 12).map(row => row.span));
    // A titled source can still bind a request whose learned subject phrase differs from its title. The bounded
    // body match may stand alone only when one complete multi-unit anchor is present. A partial grouped match is
    // admitted only when exactly one source owner also has the strongest positive title overlap.
    // Keep the request's alternative anchor groups intact. The asked relation need not be repeated literally in
    // the answer sentence: "said Alice ... our cat Dinah" answers the name relation without the word "name".
    // Requiring at least two learned non-scaffolding units rejects a passing one-word mention.
    const bindingAnchors = admissionAnchors.filter(anchor => anchorBindingUnits(anchor, closedClassWords).length >= 2);
    if (!admitted.length && bindingAnchors.length && endsWithUnicodeQuestionMark(requestText.trim())) {
      const titled = evidence.filter(span => evidenceTitle(span));
      const bound = titled
        .map(span => {
          const binding = anchorBindingSentenceMatch(span, bindingAnchors, closedClassWords);
          return {
            span,
            hits: binding.hits,
            complete: binding.complete,
            titleHits: anchorBindingTitleScore(span, bindingAnchors, closedClassWords),
            ownerId: String(span.sourceVersionId || span.sourceId)
          };
        })
        .filter(row => row.hits > 0)
        .sort((left, right) => right.titleHits - left.titleHits || right.hits - left.hits);
      // When exactly one source owner has the strongest request/title binding, spans from other titled sources are
      // wrong-topic mentions even if their bodies happen to place the same units together. Multiple chunks of that
      // one source remain eligible. Without a unique owner, only a complete group survives. Units come from one
      // Unicode surface rule and learned scaffolding, independent of language, casing, and script.
      const bestTitleHits = Math.max(0, ...bound.map(row => row.titleHits));
      const strongestOwners = new Set(bound.filter(row => row.titleHits === bestTitleHits && row.titleHits > 0).map(row => row.ownerId));
      const ownerBound = strongestOwners.size === 1
        ? bound.filter(row => strongestOwners.has(row.ownerId))
        : bound.filter(row => row.complete);
      admitted.push(...ownerBound.slice(0, 12).map(row => row.span));
    }
  }
  // A source whose own sentence answers the request is admitted whatever its
  // title binds. Title identity admitted France/Capital articles for the
  // capital of France and the Symbol article for gold's chemical symbol,
  // while the Paris and Gold articles -- whose leads state the answers --
  // stayed out because their titles match no anchor or lost the primary
  // anchor to the relation word (measured live, SimpleWiki brain,
  // 2026-12-17). Suppressing this lane whenever some other span identity-
  // bound made the wrong article's presence veto the right one. Bounded:
  // retrieval order, at most eight answering spans join the admitted set;
  // the sentence gate, not the title, is the discrimination.
  if (closedClassWords?.size) {
    const admittedIds = new Set(admitted.map(span => String(span.id)));
    admitted.push(...evidence
      .filter(span => !admittedIds.has(String(span.id)) && sourceBodyAnswersRequest(span, requestText, closedClassWords))
      .slice(0, 8));
  }
  // Post-rechunk, 4KB children carry the same content; parents are graph linkage only.
  const passages = admitted.filter(span => [...String(span.text ?? "")].length <= 4096);
  const oversized = admitted.filter(span => [...String(span.text ?? "")].length > 4096);
  return {
    ...anchored,
    evidence: [...passages, ...oversized]
  };
}

// Gate per REQUEST sentence: a two-sentence cloze context halves the whole-
// request fraction, so no single corpus sentence could ever reach 0.5.
export function requestSentenceSequences(text: string): string[][] {
  // An interrogative request is never a near-duplicate: a question can
  // restate a short evidence sentence, a cloze never ends with "?".
  if (endsWithUnicodeQuestionMark(text.trim())) return [];
  const whole = orderedSequenceUnits(text);
  // A clause boundary offers its parts as sequences of their own, alongside the whole sentence.
  //
  // A request that frames a quotation puts the frame and the quotation in ONE sentence, because a colon does not
  // end a sentence. The coverage fraction is then measured against the frame's pairs as well, and the frame's
  // pairs are in no corpus sentence, so a short quotation can never reach the floor however exactly the corpus
  // carries it: measured on seven cloze rows whose quoted body is 5-9 units inside a 16-20 unit sentence, the
  // answering span is retrieved and ranked first and the near-duplicate test still refuses it. Sequences are only
  // ADDED here, and `spanContainsRequestNearDuplicateSentence` accepts on any one of them, so no span that
  // matched before stops matching; the three-matched-pair floor in the fraction is what keeps a short part from
  // matching on nothing.
  const sequences = splitSurfaceSentences(text)
    .flatMap(sentence => [sentence, ...splitSurfaceClauses(sentence)])
    .map(part => orderedSequenceUnits(part))
    .filter(sequence => sequence.length >= 4);
  if (whole.length >= 4 && !sequences.length) return [whole];
  return sequences;
}

export function spanContainsRequestNearDuplicateSentence(span: EvidenceSpan, requestSequences: readonly (readonly string[])[]): boolean {
  if (!requestSequences.length) return false;
  // Session spans echo the request itself; only durable memory counts as a source.
  if (String(span.id).startsWith("evidence_session_")) return false;
  const titleUnits = new Set(requestUnitsFromText(evidenceTitle(span)));
  // slice(0,4000) blinded the gate to the last ~90 chars of a 4096-byte
  // chunk, exactly where boundary-split sentences live.
  const window = evidenceWindowText(span);
  // A boundary-joined span carries its quoted sentence at the join, past the cheap head window.
  const bounded = window.length <= 6000 || boundaryJoinedSpan(span) ? window.slice(0, 12000) : window.slice(0, 4000);
  return fastAnswerSentences(bounded).some(sentence =>
    requestSequences.some(sequence =>
      surfaceRequestOrderedAdjacentPairFraction(sentence, sequence, titleUnits) >= 0.5));
}


function boundaryJoinedSpan(span: EvidenceSpan): boolean {
  const provenance = span.provenance;
  return Boolean(provenance && typeof provenance === "object" && !Array.isArray(provenance) && Array.isArray((provenance as Record<string, unknown>).boundaryJoin));
}

function evidenceContentAnchorFitsRequest(span: EvidenceSpan, anchor: string, requestText: string): boolean {
  return spanPredicateMemo(span, `contentAnchorFit:${anchor}:${requestText}`,
    () => evidenceContentAnchorFitsRequestUncached(span, anchor, requestText));
}

function evidenceContentAnchorFitsRequestUncached(span: EvidenceSpan, anchor: string, requestText: string): boolean {
  const anchorUnits = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
  if (anchorUnits.length < 2) return false;
  // What the request asks *about* its subject, not every word it used to ask.
  //
  // Drawing these from `requestAnchorFitUnits` admitted the request's own question words as though they were the
  // relation being asked for, and one of them landed: "Who was Charles Babbage?" bound to a sentence in the Ada
  // Lovelace article because the interrogative "who" matched the title "Doctor Who", and the live system answered
  // a biographical question with a list of television characters. Content units carry the same structural filter
  // used elsewhere -- four characters, or any uncased non-Latin script -- so short interrogatives drop out without
  // a word list and without assuming a language.
  //
  // A request that asks nothing beyond naming its subject therefore has no relation to bind, and content admission
  // declines rather than reaching for a sentence that merely contains the name. Title is never consulted here:
  // aboutness has to work for a dictionary entry, a chapter or an email, none of which are titled with their
  // subject the way an encyclopedia article is.
  const relationUnits = requestContentEvidenceUnits(requestText)
    .filter(unit => !anchorUnits.some(anchorUnit => requestUnitMatchesSurface(unit, anchorUnit)));
  if (!relationUnits.length) return false;
  return fastAnswerSentences(evidenceWindowText(span).slice(0, 4000)).some(sentence => {
    const sentenceUnits = memoizedSurfaceUnits(sentence).filter(Boolean);
    if (!sourceAnchorPhraseContains(sentenceUnits, anchorUnits)) return false;
    return relationUnits.some(unit => sentenceUnits.some(sentenceUnit => requestUnitMatchesSurface(unit, sentenceUnit)));
  });
}

/**
 * Whether a span is *about* an anchor rather than merely containing it, by how much of the span returns to it.
 *
 * Structural and source-shape neutral: no title, no grammar, no word list. A document about a subject keeps
 * referring to it; one that lists the subject names it once among other names. So the anchor's own occurrences are
 * compared against the most frequent competing capitalized-run in the same span, and the anchor has to hold its own.
 * This is what lets a dictionary entry, a book chapter or a mail thread answer a question about someone the corpus
 * has no article for, while keeping a passing mention from answering a question about its subject.
 */
function spanIsAboutAnchor(span: EvidenceSpan, anchor: string): boolean {
  const text = evidenceWindowText(span).slice(0, 4000);
  const anchorUnits = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
  if (!anchorUnits.length) return false;
  const units = splitPriorUnits(normalizePriorKey(text)).filter(Boolean);
  if (!units.length) return false;
  // The anchor's least-common unit bounds how often the whole phrase can occur, without matching the phrase itself
  // repeatedly across a large window.
  const anchorOccurrences = Math.min(...anchorUnits.map(unit => units.filter(candidate => candidate === unit).length));
  if (anchorOccurrences < 1) return false;
  const competing = new Map<string, number>();
  for (const run of surfaceEntityRuns(text)) {
    const runUnits = splitPriorUnits(normalizePriorKey(run)).filter(Boolean);
    if (!runUnits.length) continue;
    if (runUnits.some(unit => anchorUnits.includes(unit))) continue;
    const occurrences = Math.min(...runUnits.map(unit => units.filter(candidate => candidate === unit).length));
    const key = runUnits.join(" ");
    competing.set(key, Math.max(competing.get(key) ?? 0, occurrences));
  }
  const strongestCompetitor = competing.size ? Math.max(...competing.values()) : 0;
  return anchorOccurrences >= strongestCompetitor;
}

function evidenceContentMentionsAnchor(span: EvidenceSpan, anchor: string): boolean {
  const anchorUnits = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
  if (anchorUnits.length < 2) return false;
  const previewUnits = memoizedSurfaceUnits(evidenceWindowText(span).slice(0, 4000)).filter(Boolean);
  return sourceAnchorPhraseContains(previewUnits, anchorUnits);
}


 function primaryEvidenceForSourceAnchor(primaryAnchor: string, requestText: string, evidence: readonly EvidenceSpan[], closedClassWords?: ReadonlySet<string>): EvidenceSpan[] {
  const exact = evidence.filter(span =>
    evidenceExactSourceAnchorMatches(span, [primaryAnchor]) &&
    evidenceAnchorFitForRequest(span, requestText, closedClassWords)
  );
  const primaryAnchorUnits = splitPriorUnits(primaryAnchor).filter(Boolean);
  if (primaryAnchorUnits.length === 1 && exact.length) return exact;
  return evidence.filter(span => {
    const titleMatched = evidenceExactSourceAnchorMatches(span, [primaryAnchor]) || evidenceTitleDistinctAnchorMatches(span, [primaryAnchor]);
    if (titleMatched && evidenceAnchorFitForRequest(span, requestText, closedClassWords)) return true;
    return primaryAnchorUnits.length >= 2 && evidenceMatchesSourceAnchor(span, primaryAnchor);
  });
}


/** The values the last anchor-fit decision was made from, for tracing. Diagnostic only; nothing reads it to decide. */
let anchorFitDiagnostics: Record<string, unknown> = {};

export function lastAnchorFitDiagnostics(): Record<string, unknown> {
  return anchorFitDiagnostics;
}

/**
 * Anchor fit is a pure function of the span, the request, the closed class
 * and the corpus/form generations, but admission asks it per anchor tier
 * per span -- the same (span, request) pair many times in one turn, each
 * time re-deriving title units and re-scanning the span surface for
 * non-title overlap. Memoize on span identity; the generation counters in
 * the key retire entries exactly when the signals they were derived from
 * change. Diagnostics still record the deciding reason on a hit.
 */
export function evidenceAnchorFitForRequest(span: EvidenceSpan, requestText: string, closedClassWords?: ReadonlySet<string>): boolean {
  const result = spanPredicateMemo(span,
    `anchorFit:${closedClassIdentityId(closedClassWords)}:${requestText}`,
    () => {
      const fits = evidenceAnchorFitForRequestUncached(span, requestText, closedClassWords);
      return { fits, reason: String(anchorFitDiagnostics.reason ?? "") };
    });
  anchorFitDiagnostics = { fits: result.fits, reason: result.reason, span: String(span.id).slice(-12) };
  return result.fits;
}

function evidenceAnchorFitForRequestUncached(span: EvidenceSpan, requestText: string, closedClassWords?: ReadonlySet<string>): boolean {
  const titleUnits = sourceTitleAnchorFitUnitSet(span);
  const requestUnits = requestAnchorFitUnits(requestText, closedClassWords);
  const decided = (fits: boolean, reason: string, extra: Record<string, unknown> = {}): boolean => {
    anchorFitDiagnostics = { fits, reason, span: String(span.id).slice(-12), titleUnits: [...titleUnits], requestUnits, ...extra };
    return fits;
  };
  if (!titleUnits.size) return decided(true, "untitled_source");
  if (!requestUnits.length) return decided(true, "no_request_units");
  const matchedTitleUnits = [...titleUnits].filter(titleUnit => requestUnits.some(unit => requestUnitMatchesSurface(unit, titleUnit)));
  const firstTitlePosition = firstTitleUnitPosition(requestUnits, titleUnits);
  if (!matchedTitleUnits.length) return decided(false, "no_title_unit_matched", { firstTitlePosition });
  if (matchedTitleUnits.length >= 2 && firstTitlePosition <= 2) return decided(true, "title_units_lead_request", { matchedTitleUnits, firstTitlePosition });
  // What the request asks beyond naming the title: the same four-letter content rule evidenceContentAnchorFitsRequest
  // uses, so a short interrogative is not a unit the span has to contain. "Who is Aphrodite?" required the word "who"
  // inside the span, and the article's own opening block -- which does not say "who" -- was the one span it dropped.
  const nonTitleUnits = requestUnits
    .filter(unit => ![...titleUnits].some(titleUnit => requestUnitMatchesSurface(unit, titleUnit)));
  // A request that only names the title is answered by the titled source itself.
  if (!nonTitleUnits.length) return decided(matchedTitleUnits.length >= 1, "request_names_title_only", { matchedTitleUnits, firstTitlePosition });
  const sourceSurface = sourceTextSurface(evidenceWindowText(span), 0);
  const nonTitleOverlap = requestUnitOverlapForSurface(sourceSurface, new Set(nonTitleUnits));
  const singleLateTitleOverlapFloor = titleUnits.size === 1 && firstTitlePosition > 2 ? 2 : 1;
  if (matchedTitleUnits.length >= 1 && nonTitleOverlap >= singleLateTitleOverlapFloor) {
    return decided(true, "non_title_overlap_met", { matchedTitleUnits, firstTitlePosition, nonTitleUnits, nonTitleOverlap, floor: singleLateTitleOverlapFloor });
  }
  return decided(
    titleUnits.size > 1 && firstTitlePosition <= 2 && matchedTitleUnits.length / Math.max(1, titleUnits.size) >= 0.67,
    "title_majority_fallback",
    { matchedTitleUnits, firstTitlePosition, nonTitleUnits, nonTitleOverlap, floor: singleLateTitleOverlapFloor }
  );
}


 function sourceTitleAnchorFitUnitSet(span: EvidenceSpan): Set<string> {
  return new Set(requestContentAnchorUnits(evidenceTitle(span))
    .filter(unit => !corpusIdentitySignals()?.closedClass.has(unit)));
}


 function requestAnchorFitUnits(text: string, closedClassWords?: ReadonlySet<string>): string[] {
  // The request's learned scaffolding is not a unit a source must contain. "What is the capital of Albania?" made
  // "what" a content unit, and with the title late in the request the overlap floor is two: the article's own lead
  // block says "capital" and never says "what", so it was dropped while body chunks that happen to say both passed.
  return requestContentAnchorUnits(text).filter(unit => !closedClassWords?.has(unit));
}


 function firstTitleUnitPosition(requestUnits: readonly string[], titleUnits: ReadonlySet<string>): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < requestUnits.length; index++) {
    const unit = requestUnits[index] ?? "";
    if ([...titleUnits].some(titleUnit => requestUnitMatchesSurface(unit, titleUnit))) best = Math.min(best, index);
  }
  return best;
}


export function requestNeedsSourceAnchoredEvidence(requestText: string): boolean {
  return sourceEvidenceAnchorsForRequest(requestText).length > 0;
}


 function uniqueEvidenceById(evidence: readonly EvidenceSpan[]): EvidenceSpan[] {
  const byId = new Map<string, EvidenceSpan>();
  for (const span of evidence) if (!byId.has(String(span.id))) byId.set(String(span.id), span);
  return [...byId.values()];
}


export function graphFilteredToEvidence(graph: GraphSlice, evidence: readonly EvidenceSpan[]): GraphSlice {
  const ids = new Set(evidence.map(span => String(span.id)));
  if (!ids.size) return { ...graph, nodes: [], edges: [], hyperedges: [] };
  const nodeIds = new Set<string>();
  const nodes = graph.nodes.filter(node => {
    const matched = node.evidenceIds.some(id => ids.has(String(id)));
    if (matched) nodeIds.add(String(node.id));
    return matched;
  });
  const edges = graph.edges.filter(edge =>
    edge.evidenceIds.some(id => ids.has(String(id))) ||
    nodeIds.has(String(edge.source)) && nodeIds.has(String(edge.target))
  );
  const hyperedges = graph.hyperedges.filter(edge =>
    edge.provenanceRefs.some(id => ids.has(String(id))) ||
    edge.memberNodeIds.some(id => nodeIds.has(String(id)))
  );
  return { ...graph, nodes, edges, hyperedges };
}


const sourceEvidenceAnchorsByRequest = new Map<string, string[]>();
let sourceEvidenceAnchorsGeneration = -1;

export function sourceEvidenceAnchorsForRequest(requestText: string): string[] {
  // The anchors are derived from the corpus signal, so they survive only as long as it does. A turn's first caller
  // runs before the corpus has been primed for that request, and a process-lifetime memo froze the identity-free
  // answer for every later caller: "When did Apollo 11 land on the Moon?" anchored on "did apollo 11 land" while
  // the corpus was titled "apollo 11", and the Apollo 11 spans lost admission to the Greek god's article (live).
  if (sourceEvidenceAnchorsGeneration !== corpusIdentityGeneration()) {
    sourceEvidenceAnchorsByRequest.clear();
    sourceEvidenceAnchorsGeneration = corpusIdentityGeneration();
  }
  const memoized = sourceEvidenceAnchorsByRequest.get(requestText);
  if (memoized) return memoized;
  const derived = deriveSourceEvidenceAnchorsForRequest(requestText);
  // Bounded: one turn asks about one request, and a server answers many.
  if (sourceEvidenceAnchorsByRequest.size >= 512) sourceEvidenceAnchorsByRequest.clear();
  sourceEvidenceAnchorsByRequest.set(requestText, derived);
  return derived;
}

function deriveSourceEvidenceAnchorsForRequest(requestText: string): string[] {
  const named = namedSubjectAnchors(requestText)
    .sort((left, right) => splitPriorUnits(right).length - splitPriorUnits(left).length || right.length - left.length);
  const derived = derivedSourceAnchorPhrases(requestText);
  if (named.length) return uniqueKernelStrings([...named, ...derived]).slice(0, 24);
  const casedSingle = singleContentSourceAnchors(requestText);
  if (casedSingle.length) return uniqueKernelStrings([...casedSingle, ...derived]).slice(0, 24);
  const singleTopic = singleTopicSourceAnchors(requestText);
  if (singleTopic.length) return singleTopic;
  const anchors = [...derived]
    .filter(sourceAnchorSpecificEnough);
  const pairs = anchors
    .filter(anchor => splitPriorUnits(anchor).length === 2)
    .sort((left, right) => right.length - left.length);
  const wider = anchors
    .filter(anchor => splitPriorUnits(anchor).length > 2)
    .sort((left, right) => splitPriorUnits(right).length - splitPriorUnits(left).length || right.length - left.length);
  return uniqueKernelStrings([...pairs, ...wider]).slice(0, 32);
}


/** An anchor that titles only a few documents is a subject, not an instruction word that happens to sit in many titles. */
const SUBJECT_ANCHOR_TITLE_MATCH_BOUND = 4;

/** How far down the ranked sentences the predication check runs. Compiling propositions is turn-time work. */
const ANCHOR_PREDICATION_RERANK_LIMIT = calibrated("ranking.anchor_predication_rerank_limit");

/**
 * Whether the sentence says something ABOUT the anchor, rather than merely naming it.
 *
 * Decided by the turn's own proposition compiler, not by a new rule: atomizeText puts the material a sentence
 * predicates over in the atom's leading role and a passing mention in a trailing one. Measured on "Who was Charles
 * Babbage?" against the Ada Lovelace article -- "Charles Babbage and Ada Lovelace conceived the first programmable
 * computer" places the anchor in the leading role, while "The character was portrayed by Sylvie Briggs, alongside
 * characterisations of Charles Babbage and Noor Inayat Khan." places it in a trailing one.
 */
function sentencePredicatesAboutAnchors(sentence: string, anchors: readonly string[]): boolean {
  const normalizedAnchors = anchors.map(anchor => normalizePriorKey(anchor)).filter(Boolean);
  if (!normalizedAnchors.length) return false;
  // A sentence that opens on the anchor predicates about it by construction ("'Athens' is the capital and largest
  // city of Greece"): the proposition compiler leaves a sentence-initial subject out of the leading role, so every
  // encyclopedic lead failed this test while "The Athens area encompasses..." passed it (live 2026-09-10).
  const sentenceUnits = splitPriorUnits(normalizePriorKey(sentence))
    .map(unit => unit.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
  if (normalizedAnchors.some(anchor => {
    const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
    return anchorUnits.length > 0 && anchorUnits.every((unit, index) => sentenceUnits[index] === unit);
  })) return true;
  for (const atom of atomizeText({ text: sentence, source: SEMANTIC_SOURCE.CLAIM, maxAtoms: 2 })) {
    const leading = atom.roles[0];
    if (!leading) continue;
    const leadingSurface = normalizePriorKey(leading.normalized || leading.value);
    if (normalizedAnchors.some(anchor => leadingSurface.includes(anchor))) return true;
  }
  return false;
}
/** Units of the quantity constraints the proposition compiler reads out of a surface, in request-unit space. */
const compiledQuantityUnitsMemo = createStringMemo(
  (surface: string) => compiledQuantityUnitsUncached(surface),
  { maxEntries: 4096, maxKeyChars: 8192, maxTotalChars: 1_000_000 }
);

function compiledQuantityUnits(surface: string): string[] {
  // Proposition compilation is turn-time work and the same sentence is
  // compiled by several ranking passes; the units are pure in the surface.
  return [...compiledQuantityUnitsMemo(surface)];
}

function compiledQuantityUnitsUncached(surface: string): string[] {
  const units: string[] = [];
  // Cost bound: one surface is one or two propositions; the same bound as the predication check above.
  for (const atom of atomizeText({ text: surface, source: SEMANTIC_SOURCE.CLAIM, maxAtoms: 2 })) {
    for (const constraint of atom.constraints) {
      if (constraint.kind !== SEMANTIC_CONSTRAINT.QUANTITY) continue;
      const unit = jsonRecord(constraint.value).unit;
      if (typeof unit === "string" && unit) units.push(normalizePriorKey(unit));
    }
  }
  return uniqueKernelStrings(units.filter(Boolean));
}

/**
 * Every request anchor built on a named subject, in the request's own anchor order; the full anchor list
 * when the request names none. This is what keeps an instruction phrase ("short story") from owning a
 * request while still allowing the anchor that actually titles the source ("Voynich manuscript"). Pure.
 */
function anchorsAboutNamedSubject(requestText: string): string[] {
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  const named = namedSubjectAnchors(requestText)
    .flatMap(anchor => splitPriorUnits(normalizePriorKey(anchor)))
    .filter(unit => unit.length >= 3);
  if (!named.length) return anchors;
  const about = anchors.filter(anchor => {
    const units = splitPriorUnits(normalizePriorKey(anchor));
    return units.some(unit => named.includes(unit));
  });
  return about.length ? about : anchors;
}

function subjectLikeAnchor(row: { exactTitleMatches: number }): boolean {
  return row.exactTitleMatches > 0 && row.exactTitleMatches <= SUBJECT_ANCHOR_TITLE_MATCH_BOUND;
}

 function primarySourceAnchorForRequest(requestText: string, evidence: readonly EvidenceSpan[], closedClassWords?: ReadonlySet<string>): string | undefined {
  // The subject owns the request, but the anchor that names it is often longer than the capitalised part
  // ("Voynich manuscript" for the name "Voynich"), so keep every anchor built on a named subject and drop
  // only the instruction phrases that name none.
  const ranked = anchorsAboutNamedSubject(requestText)
    .map(anchor => {
      const anchorUnits = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
      if (!anchorUnits.length) return undefined;
      let exactTitleMatches = 0;
      let completeSourceMatches = 0;
      let supportMass = 0;
      for (const span of evidence) {
        if (!evidenceAnchorFitForRequest(span, requestText, closedClassWords)) continue;
        const exactTitle = evidenceExactSourceAnchorMatches(span, [anchor]);
        const sourceUnits = memoizedSurfaceUnits(evidenceSourceAnchorSurface(span)).filter(Boolean);
        const completeSourceMatch = sourceAnchorPhraseContains(sourceUnits, anchorUnits);
        if (!exactTitle && !completeSourceMatch) continue;
        if (exactTitle) exactTitleMatches++;
        if (completeSourceMatch) completeSourceMatches++;
        supportMass += kernelClamp01(span.alpha);
      }
      if (!exactTitleMatches && !completeSourceMatches) return undefined;
      // Read the request the way the anchor was built, or an anchor spanning the source's own punctuation is
      // never found in it: "star trek deep space nine" scored as absent from "Who created Star Trek: Deep Space
      // Nine?" and lost the earlier-is-the-subject tie-break to "star trek", whose article then owned the turn.
      const requestOrder = corpusIdentitySurface(requestText).indexOf(corpusIdentitySurface(anchor));
      return { anchor, exactTitleMatches, completeSourceMatches, supportMass, requestOrder: requestOrder < 0 ? Number.MAX_SAFE_INTEGER : requestOrder };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((left, right) =>
      // Existence first, then SPECIFICITY, then RARITY -- never raw match
      // count descending. Counting title matches was a proxy for "this
      // anchor is a real document title at all", and it inverts the moment
      // a generic unit is part of many titles: on a live cloze request the
      // sentence-initial instruction word "complete" out-titled the actual
      // subjects ("ada byron building", "zaragoza university") because it
      // matched dozens of unrelated documents, so the primary anchor -- and
      // with it the admitted evidence -- locked onto prompt wording instead
      // of the subject. A subject anchor is precisely the one that matches
      // FEW documents.
      (right.exactTitleMatches > 0 ? 1 : 0) - (left.exactTitleMatches > 0 ? 1 : 0) ||
      // Two subject-like anchors (both rare titles): the request states its topic first, so the earlier one owns the answer.
      (subjectLikeAnchor(left) && subjectLikeAnchor(right) ? left.requestOrder - right.requestOrder : 0) ||
      sourceAnchorPhraseRank(right.anchor) - sourceAnchorPhraseRank(left.anchor) ||
      (left.exactTitleMatches || Number.MAX_SAFE_INTEGER) - (right.exactTitleMatches || Number.MAX_SAFE_INTEGER) ||
      right.completeSourceMatches - left.completeSourceMatches ||
      right.supportMass - left.supportMass ||
      left.anchor.localeCompare(right.anchor)
    );
  return ranked[0]?.anchor;
}


 function singleContentSourceAnchors(requestText: string): string[] {
  return requestContentAnchorUnits(requestText).filter(unit => !corpusIdentitySignals()?.closedClass.has(unit));
}



 function singleTopicSourceAnchors(requestText: string): string[] {
  const units = requestContentAnchorUnits(requestText);
  if (units.length !== 1) return [];
  const unit = units[0] ?? "";
  return unit && !corpusIdentitySignals()?.closedClass.has(unit) ? [unit] : [];
}


 function derivedSourceAnchorPhrases(requestText: string): string[] {
  const units = requestContentAnchorUnits(requestText);
  const phrases: string[] = [];
  for (let index = 0; index < units.length - 1; index++) {
    const pair = [units[index]!, units[index + 1]!];
    if (anchorPhraseUnitsSpecificEnough(pair)) phrases.push(pair.join(" "));
  }
  for (let index = 0; index < units.length - 2; index++) {
    const triple = [units[index]!, units[index + 1]!, units[index + 2]!];
    if (anchorPhraseUnitsSpecificEnough(triple)) phrases.push(triple.join(" "));
  }
  return uniqueKernelStrings(phrases)
    .sort((left, right) => sourceAnchorPhraseRank(right) - sourceAnchorPhraseRank(left) || splitPriorUnits(right).length - splitPriorUnits(left).length || right.length - left.length)
    .slice(0, 16);
}


const requestContentAnchorUnitsMemo = createStringMemo(
  (requestText: string) => uniqueKernelStrings(corpusIdentityUnits(requestText)),
  { maxEntries: 4096, maxKeyChars: 8192, maxTotalChars: 1_000_000 }
);

export function requestContentAnchorUnits(requestText: string): string[] {
  // Retrieval obligations and source ownership use the same Unicode word boundaries as answerhood. A Greek
  // name's graphemes cannot each become an independent obligation or bind a different name sharing its letters.
  // Pure in the request text, and admission asks it per span per anchor, so
  // it is memoized; callers get a copy they may sort or filter in place.
  return [...requestContentAnchorUnitsMemo(requestText)];
}


 function anchorPhraseUnitsSpecificEnough(units: readonly string[]): boolean {
  return units.some(unit => Boolean(unit) && !corpusIdentitySignals()?.closedClass.has(unit));
}


 function sourceAnchorPhraseRank(anchor: string): number {
  const signals = corpusIdentitySignals();
  return requestContentAnchorUnits(anchor).reduce((sum, unit) => sum + (signals?.closedClass.has(unit) ? 0 : 1 / Math.max(1, signals?.spread.get(unit) ?? 1)), 0);
}



 function sourceAnchorSpecificEnough(anchor: string): boolean {
  const units = splitPriorUnits(anchor);
  if (units.length >= 2) return true;
  return hasUncasedNonLatinLetter(anchor) && [...anchor].length >= 2;
}


 function evidenceSourceMatchesAnchors(span: EvidenceSpan, anchors: readonly string[]): boolean {
  return spanPredicateMemo(span, `sourceMatchesAnchors:${anchors.join("\u0001")}`,
    () => evidenceSourceMatchesAnchorsUncached(span, anchors));
}

 function evidenceSourceMatchesAnchorsUncached(span: EvidenceSpan, anchors: readonly string[]): boolean {
  const source = normalizePriorKey(evidenceSourceAnchorSurface(span));
  if (!source) return false;
  return anchors.some(anchor => evidenceMatchesSourceAnchor(span, anchor));
}


export function evidenceMatchesSourceAnchor(span: EvidenceSpan, anchor: string): boolean {
  return spanPredicateMemo(span, `matchesSourceAnchor:${anchor}`,
    () => evidenceMatchesSourceAnchorUncached(span, anchor));
}

function evidenceMatchesSourceAnchorUncached(span: EvidenceSpan, anchor: string): boolean {
  const source = normalizePriorKey(evidenceSourceAnchorSurface(span));
  if (!anchor) return false;
  const sourceUnits = memoizedSurfaceUnits(source).filter(Boolean);
  const anchorUnits = memoizedSurfaceUnits(anchor).filter(Boolean);
  if (!anchorUnits.length) return false;
  if (sourceUnits.length && sourceAnchorPhraseContains(sourceUnits, anchorUnits)) return true;
  if (anchorUnits.length === 1 && sourceUnits.some(unit => requestUnitMatchesSurface(anchorUnits[0]!, unit))) return true;
  const matched = anchorUnits.filter(anchorUnit => sourceUnits.some(sourceUnit => requestUnitMatchesSurface(anchorUnit, sourceUnit))).length;
  return matched >= Math.min(2, anchorUnits.length);
}


export function sourceAnchorPhraseContains(sourceUnits: readonly string[], anchorUnits: readonly string[]): boolean {
  if (!sourceUnits.length || !anchorUnits.length || anchorUnits.length > sourceUnits.length) return false;
  // Exact contiguous containment first, with plain equality: the admitted
  // case is usually the source carrying the anchor's own units, and the
  // fuzzy pair matcher below is the admission hot path. Exactness is a
  // subset of the fuzzy verdict, so this only skips work, never a match.
  for (let index = 0; index <= sourceUnits.length - anchorUnits.length; index++) {
    let exact = true;
    for (let offset = 0; offset < anchorUnits.length; offset++) {
      if (sourceUnits[index + offset] !== anchorUnits[offset]) { exact = false; break; }
    }
    if (exact) return true;
  }
  for (let index = 0; index <= sourceUnits.length - anchorUnits.length; index++) {
    if (!requestUnitMatchesSurface(anchorUnits[0]!, sourceUnits[index]!)) continue;
    let matched = true;
    for (let offset = 1; offset < anchorUnits.length; offset++) {
      if (!requestUnitMatchesSurface(anchorUnits[offset]!, sourceUnits[index + offset]!)) { matched = false; break; }
    }
    if (matched) return true;
  }
  return sourceAnchorOrderedNearMatch(sourceUnits, anchorUnits);
}


 function sourceAnchorOrderedNearMatch(sourceUnits: readonly string[], anchorUnits: readonly string[]): boolean {
  if (anchorUnits.length < 2) return false;
  const maxWindow = anchorUnits.length + 2;
  for (let start = 0; start < sourceUnits.length; start++) {
    if (!requestUnitMatchesSurface(anchorUnits[0]!, sourceUnits[start] ?? "")) continue;
    let anchorIndex = 1;
    const end = Math.min(sourceUnits.length - 1, start + maxWindow - 1);
    for (let surfaceIndex = start + 1; surfaceIndex <= end && anchorIndex < anchorUnits.length; surfaceIndex++) {
      if (requestUnitMatchesSurface(anchorUnits[anchorIndex]!, sourceUnits[surfaceIndex] ?? "")) anchorIndex++;
    }
    if (anchorIndex >= anchorUnits.length) return true;
  }
  return false;
}


 function evidenceExactSourceAnchorMatches(span: EvidenceSpan, anchors: readonly string[]): boolean {
  return spanPredicateMemo(span, `exactSourceAnchor:${anchors.join("\u0001")}`,
    () => evidenceExactSourceAnchorMatchesUncached(span, anchors));
}

 function evidenceExactSourceAnchorMatchesUncached(span: EvidenceSpan, anchors: readonly string[]): boolean {
  const title = evidenceTitle(span);
  const exactSurfaces = title ? [title] : [];
  return exactSurfaces.some(surface => {
    const normalized = normalizePriorKey(surface);
    if (!normalized) return false;
    // Compared as the corpus names it: an anchor arrives reduced to its units, so a title's own punctuation must
    // not decide whether the source that IS the subject is the exact one.
    const identity = corpusIdentitySurface(surface);
    return anchors.some(anchor => normalized === anchor || (Boolean(identity) && identity === corpusIdentitySurface(anchor)));
  });
}


 function evidenceTitleDistinctAnchorMatches(span: EvidenceSpan, anchors: readonly string[]): boolean {
  return spanPredicateMemo(span, `titleDistinctAnchor:${anchors.join("\u0001")}`,
    () => evidenceTitleDistinctAnchorMatchesUncached(span, anchors));
}

 function evidenceTitleDistinctAnchorMatchesUncached(span: EvidenceSpan, anchors: readonly string[]): boolean {
  const rawTitle = evidenceTitle(span);
  const title = normalizePriorKey(rawTitle);
  const coreTitle = normalizePriorKey(stripParentheticalTitleQualifiers(rawTitle));
  if (!title && !coreTitle) return false;
  const titleUnits = titleAnchorUnits(coreTitle || title);
  const rawCoreUnits = splitPriorUnits(coreTitle || title).filter(Boolean);
  if (!titleUnits.length) return false;
  for (const anchor of anchors) {
    const anchorUnits = titleAnchorUnits(anchor);
    if (!anchorUnits.length) continue;
    if (titleAnchorPhraseMatches(coreTitle || title, anchor)) {
      // Count the anchor's raw units here: a short unit ("ada") is still a unit of the phrase.
      // A one-unit anchor was refused against a multi-unit title unless the title matched it exactly, which made
      // every surname-only reference unanswerable: "What did Einstein discover?" retrieved 71 promoted spans of
      // the Albert Einstein article and admitted none of them. The refusal exists to stop a generic word admitting
      // an article by title, and the subject test below separates the two without a word list -- a unit the
      // request's own multi-unit anchors are all built around is that request's subject, and a stray word is not.
      if (splitPriorUnits(anchor).filter(Boolean).length === 1
        && rawCoreUnits.length > 1
        && !evidenceTitleExactlyMatchesAnchor(span, anchor)
        && !anchorIsRequestSubjectUnit(anchor, anchors)) continue;
      return true;
    }
    const matchedTitleUnits = titleUnits.filter(titleUnit => anchorUnits.some(unit => titleAnchorUnitMatches(unit, titleUnit)));
    const matchedAnchorUnits = anchorUnits.filter(unit => titleUnits.some(titleUnit => titleAnchorUnitMatches(unit, titleUnit)));
    if (hasUncasedNonLatinLetter(anchor) && titleUnits.length === 1 && rawCoreUnits.length >= 2 && anchorUnits[0] && titleAnchorUnitMatches(anchorUnits[0], titleUnits[0]!)) return true;
    if (titleUnits.length === 1 && rawCoreUnits.length === 1 && titleSingleUnitMatchesNonInitialAnchor(titleUnits[0]!, anchorUnits)) return true;
    if (titleUnits.length >= 2 && matchedTitleUnits.length >= Math.min(2, titleUnits.length) && matchedAnchorUnits.length >= Math.min(2, anchorUnits.length)) return true;
  }
  return false;
}


/**
 * Whether a one-unit anchor is the subject the request is built around, rather than a word that happens to be one.
 *
 * Structural and request-local: the anchors a request produces include both its subject and phrases formed from the
 * subject plus neighbouring words. A unit that appears in every multi-unit anchor is what those phrases are about;
 * one that appears in none of them is not. For "What did Einstein discover?" the anchors are einstein, what,
 * einstein discover and did einstein -- einstein passes and what does not, with no list of words anywhere.
 */
function anchorIsRequestSubjectUnit(anchor: string, anchors: readonly string[]): boolean {
  const unit = normalizePriorKey(anchor);
  if (!unit) return false;
  const multiUnitAnchors = anchors.filter(candidate => splitPriorUnits(normalizePriorKey(candidate)).filter(Boolean).length >= 2);
  if (!multiUnitAnchors.length) return false;
  return multiUnitAnchors.every(candidate =>
    splitPriorUnits(normalizePriorKey(candidate)).filter(Boolean).includes(unit));
}

 function evidenceTitleExactlyMatchesAnchor(span: EvidenceSpan, anchor: string): boolean {
  const rawTitle = evidenceTitle(span);
  const title = normalizePriorKey(rawTitle);
  const coreTitle = normalizePriorKey(stripParentheticalTitleQualifiers(rawTitle));
  const normalizedAnchor = normalizePriorKey(anchor);
  if (!normalizedAnchor) return false;
  if (title === normalizedAnchor || coreTitle === normalizedAnchor) return true;
  // Same comparison read as the corpus names it, so "Star Trek: Deep Space Nine" is the exact source for the
  // anchor the request supplied and stops competing on equal footing with "Star Trek".
  const identityAnchor = corpusIdentitySurface(anchor);
  if (!identityAnchor) return false;
  return corpusIdentitySurface(rawTitle) === identityAnchor
    || corpusIdentitySurface(stripParentheticalTitleQualifiers(rawTitle)) === identityAnchor;
}


 function titleAnchorUnits(surface: string): string[] {
  return splitPriorUnits(normalizePriorKey(surface))
    .map(unit => unit.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(unit => unit.length >= 4 && !genericQuestionSignal(unit));
}


 function stripParentheticalTitleQualifiers(value: string): string {
  return value.replace(/\s*\([^)]*\)\s*/gu, " ").trim();
}


 function titleAnchorPhraseMatches(title: string, anchor: string): boolean {
  if (!title || !anchor) return false;
  if (title === anchor) return true;
  const paddedTitle = ` ${title} `;
  const paddedAnchor = ` ${anchor} `;
  if (paddedTitle.includes(` ${anchor} `) || paddedAnchor.includes(` ${title} `)) return true;
  // Unit-wise with suffix tolerance: an inflected or possessive form of a title unit ("lovelace's") still names the title.
  const titleUnits = splitPriorUnits(title).filter(Boolean);
  const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
  return titleUnits.length >= 1 && titleUnits.length === anchorUnits.length && titleUnits.every((unit, index) => titleAnchorUnitMatches(anchorUnits[index]!, unit));
}


 function titleSingleUnitMatchesNonInitialAnchor(titleUnit: string, anchorUnits: readonly string[]): boolean {
  if (!titleUnit || anchorUnits.length < 2) return false;
  return anchorUnits.some((unit, index) => index > 0 && titleAnchorUnitMatches(unit, titleUnit));
}


 function titleAnchorUnitMatches(unit: string, titleUnit: string): boolean {
  return requestUnitMatchesSurface(unit, titleUnit);
}


export function evidenceSourceAnchorSurface(span: EvidenceSpan): string {
  const provenance = jsonRecord(span.provenance);
  const metadata = jsonRecord(provenance.metadata);
  return [
    evidenceTitle(span),
    kernelString(provenance.uri),
    kernelString(provenance.canonicalUri),
    kernelString(provenance.sourceUri),
    kernelString(metadata.uri),
    kernelString(metadata.canonicalUri),
    kernelString(metadata.sourceUri)
  ].filter(Boolean).join(" ");
}


 function localEvidenceAnswerScore(requestText: string, evidence: readonly EvidenceSpan[]): number {
  const requestFeatures = featureSet(requestText, 256);
  return evidence.reduce((best, span) => {
    const surface = sourceTextSurface(evidenceWindowText(span), 0);
    const score = Math.max(
      weightedJaccard(requestFeatures, span.features),
      weightedJaccard(requestFeatures, featureSet(surface, 256))
    ) + span.alpha * 0.12;
    return Math.max(best, score);
  }, 0);
}


 interface ArithmeticEvaluation {
  expression: string;
  normalizedExpression: string;
  value: number;
  valueText: string;
  answer: string;
  audit: JsonValue;
}


 interface ArithmeticToken {
  kind: "number" | "operator" | "left" | "right";
  value: string;
  numeric?: number;
}


/** The early calculator owns only a complete formal request, not an expression found inside prose. */
export function arithmeticAnswerForText(text: string): ArithmeticEvaluation | undefined {
  const candidate = text.trim().replace(/[?\uFF1F\u061F]$/u, "").trim();
  if (!plausibleArithmeticSegment(candidate)) return undefined;
  const parsed = parseArithmeticExpression(candidate);
  if (!parsed) return undefined;
  const valueText = formatArithmeticNumber(parsed.value);
  const expression = formatArithmeticExpression(parsed.normalizedExpression);
  return {
    expression,
    normalizedExpression: parsed.normalizedExpression,
    value: parsed.value,
    valueText,
    answer: `${expression} = ${valueText}.`,
    audit: toJsonValue({
      source: "kernel.turn.deterministic_arithmetic",
      expressionHash: hashTextForLocalProof(parsed.normalizedExpression),
      operatorCount: parsed.operatorCount,
      numberCount: parsed.numberCount,
      valueText
    })
  };
}



 function plausibleArithmeticSegment(segment: string): boolean {
  const compact = normalizeArithmeticOperators(segment).replace(/\s+/gu, "");
  if (compact.length < 3 || compact.length > 140) return false;
  if (/^\d{4}-\d{1,2}(?:-\d{1,2})?$/u.test(compact)) return false;
  if ((compact.match(/\d+(?:\.\d+)?/gu) ?? []).length < 2) return false;
  return /[+\-*/^]/u.test(compact);
}


 function parseArithmeticExpression(raw: string): { value: number; normalizedExpression: string; operatorCount: number; numberCount: number } | undefined {
  const normalizedExpression = normalizeArithmeticOperators(raw).replace(/\s+/gu, "");
  const tokens = tokenizeArithmeticExpression(normalizedExpression);
  if (!tokens?.length) return undefined;
  let position = 0;
  let operatorCount = 0;
  const numberCount = tokens.filter(token => token.kind === "number").length;
  const peek = (): ArithmeticToken | undefined => tokens[position];
  const fail = (): never => { throw new Error("invalid arithmetic expression"); };
  const consume = (): ArithmeticToken => {
    const token = tokens[position];
    if (!token) return fail();
    position++;
    return token;
  };
  const bounded = (value: number): number => {
    if (!Number.isFinite(value) || Math.abs(value) > 1e15) fail();
    return Object.is(value, -0) ? 0 : value;
  };
  const parseExpression = (): number => parseAdditive();
  const parseAdditive = (): number => {
    let left = parseMultiplicative();
    while (peek()?.kind === "operator" && (peek()?.value === "+" || peek()?.value === "-")) {
      const operator = consume().value;
      const right = parseMultiplicative();
      operatorCount++;
      left = bounded(operator === "+" ? left + right : left - right);
    }
    return left;
  };
  const parseMultiplicative = (): number => {
    let left = parsePower();
    while (peek()?.kind === "operator" && (peek()?.value === "*" || peek()?.value === "/")) {
      const operator = consume().value;
      const right = parsePower();
      if (operator === "/" && right === 0) fail();
      operatorCount++;
      left = bounded(operator === "*" ? left * right : left / right);
    }
    return left;
  };
  const parsePower = (): number => {
    let left = parseUnary();
    if (peek()?.kind === "operator" && peek()?.value === "^") {
      consume();
      const right = parsePower();
      operatorCount++;
      left = bounded(left ** right);
    }
    return left;
  };
  const parseUnary = (): number => {
    if (peek()?.kind === "operator" && (peek()?.value === "+" || peek()?.value === "-")) {
      const operator = consume().value;
      const value = parseUnary();
      return bounded(operator === "-" ? -value : value);
    }
    return parsePrimary();
  };
  const parsePrimary = (): number => {
    const token = consume();
    if (!token) fail();
    if (token.kind === "number" && token.numeric !== undefined) return bounded(token.numeric);
    if (token.kind === "left") {
      const value = parseExpression();
      const closing=token.value==="("?")":token.value==="["?"]":"}";
      if (peek()?.kind !== "right" || peek()?.value!==closing) fail();
      consume();
      return bounded(value);
    }
    return fail();
  };
  try {
    const value = bounded(parseExpression());
    if (position !== tokens.length || operatorCount < 1 || numberCount < 2) return undefined;
    return { value, normalizedExpression, operatorCount, numberCount };
  } catch {
    return undefined;
  }
}


 function tokenizeArithmeticExpression(expression: string): ArithmeticToken[] | undefined {
  const tokens: ArithmeticToken[] = [];
  for (let index = 0; index < expression.length;) {
    const char = expression[index];
    if (char === undefined) return undefined;
    if ((char >= "0" && char <= "9") || char === ".") {
      let end = index + 1;
      while (end < expression.length) {
        const next = expression[end];
        if (next === undefined || !((next >= "0" && next <= "9") || next === ".")) break;
        end++;
      }
      const raw = expression.slice(index, end);
      if (!/^\d+(?:\.\d+)?$|^\.\d+$/u.test(raw)) return undefined;
      const numeric = Number(raw);
      if (!Number.isFinite(numeric)) return undefined;
      tokens.push({ kind: "number", value: raw, numeric });
      index = end;
      continue;
    }
    if ("+-*/^".includes(char)) {
      tokens.push({ kind: "operator", value: char });
      index++;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") {
      tokens.push({ kind: "left", value: char });
      index++;
      continue;
    }
    if (char === ")" || char === "]" || char === "}") {
      tokens.push({ kind: "right", value: char });
      index++;
      continue;
    }
    return undefined;
  }
  return tokens;
}


 function normalizeArithmeticOperators(text: string): string {
  return [...text].map(char => {
    const code = char.codePointAt(0);
    if (code === 0xd7) return "*";
    if (code === 0xf7) return "/";
    if (code === 0x2212) return "-";
    return char;
  }).join("");
}


 function formatArithmeticExpression(expression: string): string {
  return expression
    .replace(/\*/gu, " * ")
    .replace(/\//gu, " / ")
    .replace(/\^/gu, " ^ ")
    .replace(/\+/gu, " + ")
    .replace(/-/gu, " - ")
    .replace(/\s+/gu, " ")
    .replace(/\(\s+/gu, "(")
    .replace(/\s+\)/gu, ")")
    .trim();
}


 function formatArithmeticNumber(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  if (Number.isSafeInteger(normalized)) return String(normalized);
  return String(Number(normalized.toPrecision(12)));
}


export function createArithmeticEntailment(input: {
  requestText: string;
  arithmetic: ArithmeticEvaluation;
  field: TurnResult["field"];
  idFactory: Pick<IdFactory, "claimId" | "proofId">;
  createdAt: number;
}): TurnResult["entailment"] {
  const normalized = `${input.arithmetic.normalizedExpression}=${input.arithmetic.valueText}`;
  const features = featureSet(normalized, 256);
  const claim = {
    id: input.idFactory.claimId({ normalized, polarity: 1, features: features.slice(0, 96) }),
    text: input.requestText,
    normalized,
    features,
    polarity: 1
  };
  const transformIds = ["deterministic-arithmetic"];
  const proofId = input.idFactory.proofId({ claimId: claim.id, evidenceIds: [], transforms: transformIds, validatorVersion: "scce-deterministic-arithmetic-v1" });
  const scores = {
    structuralCoverage: 1,
    roleCoverage: 1,
    relationCompatibility: 1,
    transformationSupport: 1,
    causalMass: Math.min(1, input.field.causalMass.reduce((sum, row) => sum + Math.max(0, row.mass), 0)),
    faithfulnessLCB: 1,
    contradiction: 0,
    stability: 1
  };
  const confidence = {
    verdict: "entailed" as const,
    support: 1,
    contradiction: 0,
    faithfulnessLcb: 1,
    supportingEvidence: 0,
    sourceVersions: [],
    structuralCoverage: scores.structuralCoverage,
    roleCoverage: scores.roleCoverage,
    relationCompatibility: scores.relationCompatibility,
    transformationSupport: scores.transformationSupport,
    causalMass: scores.causalMass,
    stability: scores.stability,
    satisfiedObligations: 1,
    requiredObligations: 1
  };
  const proofGraph = {
    nodes: [
      { id: String(claim.id), kind: "claim" as const, label: "proof.claim.deterministic_arithmetic", metadata: toJsonValue({ normalizedHash: hashTextForLocalProof(normalized) }) },
      { id: "transform:deterministic-arithmetic", kind: "transform" as const, label: "proof.transform.deterministic_arithmetic", metadata: input.arithmetic.audit },
      { id: "boundary:deterministic-computation", kind: "boundary" as const, label: "proof.boundary.deterministic_computation", metadata: toJsonValue({ validatorVersion: "scce-deterministic-arithmetic-v1", sourceEvidenceRequired: false }) }
    ],
    edges: [
      { source: "transform:deterministic-arithmetic", target: String(claim.id), relation: "transforms" as const, weight: 1, evidenceIds: [] },
      { source: "boundary:deterministic-computation", target: String(claim.id), relation: "bounds" as const, weight: 1, evidenceIds: [] }
    ]
  };
  return {
    claim,
    verdict: "entailed",
    semanticVerdict: "entailed",
    force: "proved",
    support: 1,
    contradiction: 0,
    faithfulnessLcb: 1,
    confidence,
    scores,
    obligations: [{
      id: "obligation:deterministic-quantity",
      kind: "quantity",
      status: "satisfied",
      claimText: input.arithmetic.normalizedExpression,
      evidenceIds: [],
      sourceVersionIds: [],
      support: 1,
      contradiction: 0,
      required: true,
      reason: "proof.obligation.deterministic_quantity",
      metadata: input.arithmetic.audit
    }],
    mappings: [],
    transforms: [{
      id: "transform:deterministic-arithmetic",
      transformKind: "constraint_preservation",
      source: input.arithmetic.normalizedExpression,
      target: input.arithmetic.valueText,
      registered: true,
      support: 1,
      evidenceIds: [],
      sourceVersionIds: [],
      audit: input.arithmetic.audit
    }],
    counterexamples: [],
    missing: [],
    proof: {
      id: proofId,
      claimId: claim.id,
      verdict: "proved",
      confidence: toJsonValue({ ...confidence, deterministicArithmetic: true, sourceEvidenceRequired: false }),
      proofGraph,
      evidenceIds: [],
      transformIds,
      scores: toJsonValue({ deterministicArithmetic: true, scores }),
      validatorVersion: "scce-deterministic-arithmetic-v1",
      createdAt: input.createdAt
    },
    evidenceIds: [],
    boundaries: ["deterministic-arithmetic", "source-evidence-not-required"]
  };
}


 function createLocalEvidenceEntailment(input: {
  requestText: string;
  evidence: readonly EvidenceSpan[];
  field: TurnResult["field"];
  idFactory: Pick<IdFactory, "claimId" | "proofId">;
  createdAt: number;
}): TurnResult["entailment"] {
  const normalized = normalizePriorKey(input.requestText);
  const features = featureSet(input.requestText, 512);
  const claim = {
    id: input.idFactory.claimId({ normalized, polarity: 1, features: features.slice(0, 96) }),
    text: input.requestText,
    normalized,
    features,
    polarity: 1
  };
  const evidenceIds = uniqueKernelStrings(input.evidence.map(span => String(span.id))).map(id => id as EvidenceSpan["id"]);
  const sourceVersions = uniqueKernelStrings(input.evidence.map(span => String(span.sourceVersionId)));
  const relevance = localEvidenceAnswerScore(input.requestText, input.evidence);
  const fieldMass = input.field.ppf.slice(0, 16).reduce((sum, row) => sum + Math.max(0, Math.min(1, row.mass)), 0);
  const support = Math.min(0.74, 0.24 + relevance * 0.72 + Math.min(0.18, input.evidence.length * 0.018) + Math.min(0.08, fieldMass * 0.08));
  const faithfulnessLcb = Math.min(0.64, Math.max(0.24, support * 0.82));
  const stability = Math.min(0.82, 0.42 + Math.min(0.24, input.evidence.length * 0.02) + Math.min(0.16, input.evidence.reduce((sum, span) => sum + span.alpha, 0) / Math.max(1, input.evidence.length) * 0.16));
  const force: EpistemicForce = support >= 0.34 ? "inferred" : "conjectured";
  const transformIds = ["local-evidence-fast-path", "source-bound-surface"];
  const proofId = input.idFactory.proofId({ claimId: claim.id, evidenceIds, transforms: transformIds, validatorVersion: "scce-local-evidence-bound-v1" });
  const scores = {
    structuralCoverage: Math.min(1, relevance + 0.12),
    roleCoverage: Math.min(1, relevance + 0.08),
    relationCompatibility: Math.min(1, relevance + 0.16),
    transformationSupport: 0,
    causalMass: Math.min(1, fieldMass),
    faithfulnessLCB: faithfulnessLcb,
    contradiction: 0,
    stability
  };
  const proofGraph = {
    nodes: [
      { id: String(claim.id), kind: "claim" as const, label: "proof.claim.local_evidence_bound", metadata: toJsonValue({ textHash: hashTextForLocalProof(input.requestText), normalizedHash: hashTextForLocalProof(normalized) }) },
      ...input.evidence.map(span => ({
        id: String(span.id),
        kind: "evidence" as const,
        label: "proof.evidence.selected_local",
        metadata: toJsonValue({
          sourceVersionId: String(span.sourceVersionId),
          contentHash: String(span.contentHash),
          status: span.status,
          alpha: span.alpha
        })
      })),
      { id: "boundary:local-evidence-fast-path", kind: "boundary" as const, label: "proof.boundary.local_evidence_fast_path", metadata: toJsonValue({ validatorVersion: "scce-local-evidence-bound-v1", certifiesFullProof: false }) }
    ],
    edges: [
      ...input.evidence.map(span => ({
        source: String(span.id),
        target: String(claim.id),
        relation: "supports" as const,
        weight: Math.max(0.01, Math.min(1, span.alpha)),
        evidenceIds: [span.id]
      })),
      { source: "boundary:local-evidence-fast-path", target: String(claim.id), relation: "bounds" as const, weight: 1, evidenceIds }
    ]
  };
  const confidence = {
    verdict: "underdetermined" as const,
    support,
    contradiction: 0,
    faithfulnessLcb,
    supportingEvidence: evidenceIds.length,
    sourceVersions,
    structuralCoverage: scores.structuralCoverage,
    roleCoverage: scores.roleCoverage,
    relationCompatibility: scores.relationCompatibility,
    transformationSupport: scores.transformationSupport,
    causalMass: scores.causalMass,
    stability,
    satisfiedObligations: evidenceIds.length ? 1 : 0,
    requiredObligations: 1
  };
  return {
    claim,
    verdict: "underdetermined",
    semanticVerdict: "underdetermined",
    force,
    support,
    contradiction: 0,
    faithfulnessLcb,
    confidence,
    scores,
    obligations: [{
      id: "obligation:source-bound-local-evidence",
      kind: "source_version",
      status: evidenceIds.length ? "satisfied" : "missing",
      claimText: input.requestText,
      evidenceIds,
      sourceVersionIds: sourceVersions.map(id => id as EvidenceSpan["sourceVersionId"]),
      support,
      contradiction: 0,
      required: true,
      reason: "proof.obligation.source_bound_local_evidence",
      metadata: toJsonValue({ validatorVersion: "scce-local-evidence-bound-v1" })
    }],
    mappings: [],
    transforms: [{
      id: "transform:source-bound-surface",
      transformKind: "supported_paraphrase",
      source: "selected-local-evidence",
      target: "answer-surface",
      registered: true,
      support,
      evidenceIds,
      sourceVersionIds: sourceVersions.map(id => id as EvidenceSpan["sourceVersionId"]),
      audit: toJsonValue({ validatorVersion: "scce-local-evidence-bound-v1", relevance })
    }],
    counterexamples: [],
    missing: [],
    proof: {
      id: proofId,
      claimId: claim.id,
      verdict: force,
      confidence: toJsonValue({ ...confidence, localEvidenceBound: true, certifiesFullProof: false, relevance }),
      proofGraph,
      evidenceIds,
      transformIds,
      scores: toJsonValue({ localEvidenceBound: true, relevance, scores }),
      validatorVersion: "scce-local-evidence-bound-v1",
      createdAt: input.createdAt
    },
    evidenceIds,
    boundaries: ["selected-evidence-bound", "fast-local-evidence-answer", "local-evidence-certification-boundary"]
  };
}


export function hashTextForLocalProof(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}


/**
 * Binds the selected answer into the entailment the mouth speaks from.
 *
 * The evidence was already bound here; the answer TEXT was not, and the mouth does not receive the candidate it is
 * realizing -- answerFromObligations re-derives a surface from the entailment and evidence on its own. So the turn
 * could select the right sentence and say a different one: measured on "Who was Charles Babbage?", the plan selected
 * "Charles Babbage and Ada Lovelace conceived the first programmable computer" and the mouth spoke three sentences of
 * unrelated trivia from the same article, because entailment.claim.text still held what the graph path seeded.
 * answerText is a verified verbatim substring of its evidence span (the plan guarantees it), so carrying it here
 * states what the turn decided rather than letting a second, differently-scored selection overrule the first.
 */
export function bindSelectedEvidenceToEntailment(entailment: TurnResult["entailment"], evidence: readonly EvidenceSpan[], audit: JsonValue, answerText?: string): TurnResult["entailment"] {
  const auditRecord = jsonRecord(audit);
  const sourceBoundTemporalInference = kernelString(auditRecord.basisClassId) === "basis.9f1b2c7a";
  const evidenceIds = uniqueKernelStrings([
    ...entailment.evidenceIds.map(String),
    ...evidence.map(span => String(span.id))
  ]).map(id => id as EvidenceSpan["id"]);
  const sourceVersions = uniqueKernelStrings([
    ...entailment.confidence.sourceVersions,
    ...evidence.map(span => String(span.sourceVersionId))
  ]);
  const existingNodeIds = new Set(entailment.proof.proofGraph.nodes.map(node => node.id));
  const evidenceNodes = evidence
    .filter(span => !existingNodeIds.has(String(span.id)))
    .map(span => ({
      id: String(span.id),
      kind: "evidence" as const,
      label: "proof.evidence.selected_local",
      metadata: toJsonValue({
        sourceVersionId: String(span.sourceVersionId),
        contentHash: String(span.contentHash),
        status: span.status,
        alpha: span.alpha
      })
    }));
  const evidenceEdges = evidence.map(span => ({
    source: String(span.id),
    target: String(entailment.claim.id),
    relation: "supports" as const,
    weight: Math.max(0.01, Math.min(1, span.alpha)),
    evidenceIds: [span.id]
  }));
  const confidence = {
    ...entailment.confidence,
    supportingEvidence: evidenceIds.length,
    sourceVersions
  };
  const boundClaimText = answerText?.trim();
  return {
    ...entailment,
    ...(boundClaimText ? { claim: { ...entailment.claim, text: boundClaimText } } : {}),
    force: sourceBoundTemporalInference ? "inferred" : entailment.force,
    truthState: sourceBoundTemporalInference ? "truth.source_bound_only" : entailment.truthState,
    evidenceIds,
    confidence,
    proof: {
      ...entailment.proof,
      verdict: sourceBoundTemporalInference ? "inferred" : entailment.proof.verdict,
      evidenceIds,
      confidence: toJsonValue({
        ...jsonRecord(entailment.proof.confidence),
        selectedEvidenceBound: audit,
        selectedAnswerForce: sourceBoundTemporalInference ? "inferred" : entailment.force,
        selectedAnswerTruthState: sourceBoundTemporalInference ? "truth.source_bound_only" : entailment.truthState ?? null,
        originalEntailmentForce: entailment.force,
        originalEntailmentTruthState: entailment.truthState ?? null,
        originalContradiction: entailment.contradiction,
        supportingEvidence: evidenceIds.length,
        sourceVersions
      }),
      proofGraph: {
        nodes: [...entailment.proof.proofGraph.nodes, ...evidenceNodes],
        edges: [...entailment.proof.proofGraph.edges, ...evidenceEdges]
      },
      scores: {
        ...jsonRecord(entailment.proof.scores),
        selectedEvidenceBound: audit
      }
    },
    boundaries: [...new Set([
      ...entailment.boundaries,
      "selected-evidence-bound",
      "fast-local-evidence-answer",
      ...(sourceBoundTemporalInference ? ["temporal-counterexample-source-bound-inference"] : [])
    ])]
  };
}


export function promotedSessionEvidence(span: EvidenceSpan): boolean {
  return span.status === "promoted" && String(span.id).startsWith("evidence_session_");
}


 function anchorFocusedAnswerSurface(surface: string, anchors: readonly string[], title = ""): string {
  if (!surface || !anchors.length) return surface;
  const parts = splitSourceSentenceBoundaries(surface);
  const selected = parts.find(part => sourceSurfaceMatchesAnyAnchor(part, anchors)) ?? surface;
  return anchorLocalSurface(stripLeadingSourceTitle(selected, title, anchors), anchors);
}


 function stripLeadingSourceTitle(surface: string, title: string, anchors: readonly string[]): string {
  const cleanTitle = cleanSourceAnswerSurface(title);
  if (!surface || !cleanTitle) return surface;
  // The title is only scaffolding when the request named it. When the source
  // is titled with the answer itself -- "Paris ... is the capital city of
  // France" for the capital of France -- stripping it deletes the value the
  // sentence exists to supply and leaves a fragment.
  const titleUnits = splitPriorUnits(normalizePriorKey(cleanTitle)).filter(Boolean);
  const titleNamedByRequest = anchors.some(anchor => {
    const anchorUnits = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
    return titleUnits.every(unit => anchorUnits.includes(unit))
      || anchorUnits.every(unit => titleUnits.includes(unit));
  });
  if (!titleNamedByRequest) return surface;
  const rawPrefixMatch = surface.toLocaleLowerCase().startsWith(cleanTitle.toLocaleLowerCase());
  const normalizedPrefixMatch = normalizePriorKey(surface).startsWith(normalizePriorKey(cleanTitle));
  if (!rawPrefixMatch && !normalizedPrefixMatch) return surface;
  const stripped = rawPrefixMatch
    ? surface.slice(cleanTitle.length).replace(/^[\s:;,\-.|]+/u, "").trim()
    : stripLeadingSurfaceUnits(surface, splitPriorUnits(normalizePriorKey(cleanTitle)).length);
  return stripped && sourceSurfaceMatchesAnyAnchor(stripped, anchors) ? stripped : surface;
}


 function stripLeadingSurfaceUnits(surface: string, unitCount: number): string {
  if (unitCount <= 0) return surface;
  let seen = 0;
  let index = 0;
  let inUnit = false;
  for (; index < surface.length; index++) {
    const char = surface[index] ?? "";
    if (/\p{L}|\p{N}/u.test(char)) {
      if (!inUnit) {
        seen++;
        inUnit = true;
      }
      continue;
    }
    if (inUnit && seen >= unitCount) {
      index++;
      break;
    }
    inUnit = false;
  }
  return surface.slice(index).replace(/^[\s:;,\-.|]+/u, "").trim();
}


 function anchorLocalSurface(surface: string, anchors: readonly string[]): string {
  if (!surface || !anchors.length) return surface;
  const words = localSurfaceWordSpans(surface);
  if (words.length < 12) return surface;
  const normalized = words.map(word => word.key);
  for (const anchor of anchors) {
    const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
    if (!anchorUnits.length) continue;
    const first = anchorUnits[0] ?? "";
    const index = normalized.findIndex(unit => requestUnitMatchesSurface(first, unit));
    if (index <= 8) continue;
    const anchorStart = words[index]?.start ?? 0;
    const clauseStart = sourceBoundaryAlignedClauseStart(surface, anchorStart);
    if (clauseStart <= 0) continue;
    const clipped = cleanSourceAnswerSurface(surface.slice(clauseStart));
    if (clipped && sourceSurfaceMatchesAnyAnchor(clipped, [anchor])) return clipped;
  }
  return surface;
}


 function sourceBoundaryAlignedClauseStart(surface: string, beforeIndex: number): number {
  const prefix = surface.slice(0, Math.max(0, beforeIndex));
  // A clause boundary, not only a sentence terminal: the clause that binds the subject may open at a colon,
  // semicolon or comma inside one long sentence ("...central character: Starfleet Commander, later Captain,
  // Benjamin Sisko (played by Avery Brooks)"). Punctuation only, so it reads the same in any script.
  const boundary = [...prefix.matchAll(/[\p{Sentence_Terminal}\u3002\uff01\uff1f:;,\u3001\uff0c\uff1b\uff1a\u2013\u2014]\s*/gu)].at(-1);
  if (!boundary || boundary.index === undefined) return 0;
  const start = boundary.index + boundary[0].length;
  const interveningWords = localSurfaceWordSpans(surface.slice(start, beforeIndex));
  return interveningWords.length <= 12 ? start : 0;
}


 interface LocalSurfaceWordSpan {
  start: number;
  end: number;
  key: string;
}


 function anchorMentionSurface(surface: string, anchors: readonly string[]): string {
  if (!surface || !anchors.length) return "";
  const words = localSurfaceWordSpans(surface);
  if (!words.length) return "";
  for (const anchor of anchors) {
    const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
    if (!anchorUnits.length) continue;
    for (let startIndex = 0; startIndex < words.length; startIndex++) {
      if (!requestUnitMatchesSurface(anchorUnits[0] ?? "", words[startIndex]?.key ?? "")) continue;
      let anchorIndex = 1;
      let endIndex = startIndex;
      const maxEnd = Math.min(words.length - 1, startIndex + anchorUnits.length + 4);
      for (let index = startIndex + 1; index <= maxEnd && anchorIndex < anchorUnits.length; index++) {
        if (requestUnitMatchesSurface(anchorUnits[anchorIndex] ?? "", words[index]?.key ?? "")) {
          anchorIndex++;
          endIndex = index;
        }
      }
      if (anchorIndex < anchorUnits.length) continue;
      let end = words[endIndex]?.end ?? 0;
      const parenthetical = surface.slice(end).match(/^\s*\([^)]{1,96}\)/u)?.[0] ?? "";
      if (parenthetical) end += parenthetical.length;
      const mention = cleanSourceAnswerSurface(surface.slice(words[startIndex]?.start ?? 0, end).replace(/[,;:\s]+$/u, ""));
      if (mention && sourceSurfaceMatchesAnyAnchor(mention, [anchor])) return mention;
    }
  }
  return "";
}


 function localSurfaceWordSpans(surface: string): LocalSurfaceWordSpan[] {
  const out: LocalSurfaceWordSpan[] = [];
  for (const match of surface.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)) {
    const raw = match[0] ?? "";
    const start = match.index ?? 0;
    const end = start + raw.length;
    const key = normalizePriorKey(stripOuterPriorSeparators(raw));
    if (key) out.push({ start, end, key });
  }
  return out;
}


 function splitSourceSentenceBoundaries(surface: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let index = 0; index < surface.length; index++) {
    const char = surface[index] ?? "";
    if (char !== "." && char !== "!" && char !== "?" && char !== "。" && char !== "！" && char !== "？") continue;
    const next = surface[index + 1] ?? "";
    if (next && !/\s/u.test(next)) continue;
    if (char === "." && previousSurfaceWord(surface, index).length === 1) continue;
    const part = surface.slice(start, index + 1).trim();
    if (part) out.push(part);
    start = index + 1;
  }
  const tail = surface.slice(start).trim();
  if (tail) out.push(tail);
  return out.length ? out : [surface];
}


 function previousSurfaceWord(surface: string, punctuationIndex: number): string {
  let index = punctuationIndex - 1;
  while (index >= 0 && /\s/u.test(surface[index] ?? "")) index--;
  let word = "";
  while (index >= 0) {
    const char = surface[index] ?? "";
    if (!/\p{L}|\p{N}/u.test(char)) break;
    word = `${char}${word}`;
    index--;
  }
  return word;
}


 function sourceSurfaceMatchesAnyAnchor(surface: string, anchors: readonly string[]): boolean {
  if (!surface || !anchors.length) return false;
  const units = memoizedSurfaceUnits(surface).filter(Boolean);
  return anchors.some(anchor => {
    const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
    return anchorUnits.length > 0 && sourceAnchorPhraseContains(units, anchorUnits);
  });
}


 function evidenceTitleAppearsInSurface(span: EvidenceSpan, surface: string): boolean {
  const title = normalizePriorKey(evidenceTitle(span));
  const text = normalizePriorKey(surface);
  return Boolean(title && text && (text.includes(title) || title.includes(text)));
}


// True word order with repetitions; requestUnitsFromText dedupes and so destroys adjacency.
export function orderedSequenceUnits(text: string): string[] {
  return memoizedSurfaceUnits(text)
    .map(unit => unit.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(unit => unit.length >= 4);
}


// Fraction of the request's ordered adjacent unit pairs appearing as ordered
// adjacent pairs in the sentence; only a near-duplicate (cloze/quotation)
// scores high, a natural question's word order never does.
export function surfaceRequestOrderedAdjacentPairFraction(surface: string, requestSequenceUnits: readonly string[], excludedUnits?: ReadonlySet<string>): number {
  if (requestSequenceUnits.length < 2) return 0;
  const surfaceUnits = orderedSequenceUnits(surface);
  if (surfaceUnits.length < 2) return 0;
  const surfacePairs = new Set<string>();
  for (let index = 0; index < surfaceUnits.length - 1; index++) {
    surfacePairs.add(`${surfaceUnits[index]} ${surfaceUnits[index + 1]}`);
  }
  let pairs = 0;
  let matched = 0;
  for (let index = 0; index < requestSequenceUnits.length - 1; index++) {
    const left = requestSequenceUnits[index] ?? "";
    const right = requestSequenceUnits[index + 1] ?? "";
    if (!left || !right || left === right) continue;
    // Title-internal pairs are naming, not content.
    if (excludedUnits?.has(left) && excludedUnits.has(right)) continue;
    pairs++;
    if (surfacePairs.has(`${left} ${right}`)) matched++;
  }
  // Symmetric denominator: a multi-sentence cloze context fully contains
  // its source sentence, so coverage is measured against the smaller pair
  // set; the absolute floor keeps trivial fragments and question-shaped
  // requests (whose non-title matches stay tiny) out.
  if (matched < 3) return 0;
  const denominator = Math.min(pairs, Math.max(1, surfacePairs.size));
  return denominator ? Math.min(1, matched / denominator) : 0;
}


 function surfaceRequestAdjacentUnitPairOverlap(surface: string, requestUnits: readonly string[]): number {
  if (requestUnits.length < 2) return 0;
  const surfaceUnits = memoizedSurfaceUnits(surface).filter(unit => unit.length >= 4);
  let overlap = 0;
  for (let index = 0; index < requestUnits.length - 1; index++) {
    const left = requestUnits[index] ?? "";
    const right = requestUnits[index + 1] ?? "";
    if (!left || !right || left === right) continue;
    if (requestUnitAppearsInSurface(left, surfaceUnits) && requestUnitAppearsInSurface(right, surfaceUnits)) overlap++;
  }
  return overlap;
}


// Pure of its input; span windows are stable corpus text re-split every
// turn — measured 2.2s of a 2.4s admission stage.
const fastAnswerSentencesMemo = new Map<string, string[]>();
const FAST_ANSWER_SENTENCES_MEMO_MAX = 4096;

 /** A citation says where something was published, not what was asked; a URL marks it in any script. Pure. */
function fastAnswerSentenceIsCitation(sentence: string): boolean {
  const folded = sentence.toLocaleLowerCase();
  if (folded.includes("http://") || folded.includes("https://") || folded.includes("www.")) return true;
  // A reference without a link still shows its shape: a short page range (both sides at most three digits, so a
  // life span like "1815 - 27 November 1852" is not one) together with a year. "Edinburgh Review: 263- 327.
  // Retrieved 11 October 2022." answered a birth question that way. Punctuation and digits only.
  const pageRange = /(?<![\p{Nd}])[\p{Nd}]{1,3}\s*[\u2013\u2014-]\s*[\p{Nd}]{1,3}(?![\p{Nd}])/u.test(sentence);
  const year = /(?<![\p{Nd}])[\p{Nd}]{4}(?![\p{Nd}])/u.test(sentence);
  return pageRange && year;
}

/** A reference often splits into two short sentences at its own period; each is judged with its neighbour. Pure. */
function citationSentenceFlags(sentences: readonly string[]): boolean[] {
  return sentences.map((sentence, index) => {
    if (fastAnswerSentenceIsCitation(sentence)) return true;
    if (sentence.length >= 80) return false;
    const next = sentences[index + 1];
    const previous = sentences[index - 1];
    return (next !== undefined && next.length < 80 && fastAnswerSentenceIsCitation(sentence + " " + next))
      || (previous !== undefined && previous.length < 80 && fastAnswerSentenceIsCitation(previous + " " + sentence));
  });
}

function fastAnswerSentences(text: string): string[] {
  const cached = fastAnswerSentencesMemo.get(text);
  if (cached) return cached;
  const all = fastAnswerSentencesUncached(text);
  // A reference line names the subject and carries years, so it beat real prose on both the lexical and the
  // date-seeking paths: "When was Ada Lovelace born?" answered with a cited article's 8 March 2018 publication
  // date. Citation lines stand aside while any prose remains, and still speak when they are all there is.
  const citation = citationSentenceFlags(all);
  const prose = all.filter((_, index) => !citation[index]);
  const value = prose.length ? prose : all;
  if (fastAnswerSentencesMemo.size >= FAST_ANSWER_SENTENCES_MEMO_MAX) fastAnswerSentencesMemo.clear();
  fastAnswerSentencesMemo.set(text, value);
  return value;
}

 function fastAnswerSentencesUncached(text: string): string[] {
  const merged: string[] = [];
  for (const rawSentence of splitSurfaceSentences(text)) {
    const sentence = cleanFastAnswerSentence(rawSentence);
    if (!sentence) continue;
    const previous = merged[merged.length - 1];
    if (previous && (previous.length <= 3 && previous.endsWith(".") || fastAnswerSentenceShouldMerge(previous))) {
      merged[merged.length - 1] = `${previous} ${sentence}`;
    } else {
      merged.push(sentence);
    }
  }
  return merged;
}


 function cleanFastAnswerSentence(sentence: string): string {
  const trimmed = cleanSourceAnswerSurface(sentence);
  const marker = trimmed.lastIndexOf("]]");
  if (marker >= 0 && marker < trimmed.length - 2) return cleanSourceAnswerSurface(trimmed.slice(marker + 2).replace(/^[\s\p{Punctuation}]+/u, "").trim());
  return trimmed;
}


 function cleanSourceAnswerSurface(text: string): string {
  let out = collapseSurfaceWhitespace(text.replace(/\u0000/g, " ").normalize("NFC"));
  if (!out) return "";
  out = out.replace(/\[\[\s*(?:File|Image):[^\]]{0,600}\]\]/giu, " ");
  out = out.replace(/\|(?:alt|thumb|thumbnail|frameless|upright|left|right|center)\s*=?[^|\]]{0,240}/giu, " ");
  out = out.replace(/\|[a-z][a-z0-9_-]{0,32}\s*=[^|\]]{0,240}/giu, " ");
  out = out.replace(/\[\[([^[\]|]+)\|([^\]]+)\]\]/gu, "$2");
  out = out.replace(/\[\[([^\]]+)\]\]/gu, "$1");
  out = out.replace(/\[(?:https?:)?\/\/[^\]\s]+(?:\s+([^\]]+))?\]/giu, "$1");
  out = out.replace(/={2,}\s*([^=]{1,120}?)\s*={2,}/gu, "$1");
  out = out.replace(/'{2,}/gu, "");
  out = out.replace(/(^|[\s([{])'([^']{2,160})'(?=$|[\s,.;:)\]}])/gu, "$1$2");
  out = out.replace(/\(\s*;\s*/gu, "(");
  out = out.replace(/\(\s*\)/gu, " ");
  out = out.replace(/\s+([,.;:!?])/gu, "$1");
  out = out.replace(/([([{])\s+/gu, "$1");
  out = out.replace(/\s+([)\]}])/gu, "$1");
  out = out.replace(/^\s*[,;:]\s*/u, "");
  out = out.replace(/\s+/gu, " ").trim();
  return out;
}


 function fastAnswerSentenceShouldMerge(sentence: string): boolean {
  return delimiterBalance(sentence, "(", ")") > 0 || delimiterBalance(sentence, "[", "]") > 0;
}


 function delimiterBalance(text: string, open: string, close: string): number {
  let balance = 0;
  for (const char of text) {
    if (char === open) balance++;
    else if (char === close) balance--;
  }
  return balance;
}


 function fastAnswerNamedSurfaceMass(text: string): number {
  const names = new Set(surfaceEntityRuns(text).map(item => item.toLocaleLowerCase()));
  const parentheticalNames = (text.match(/\([^)]{2,100}\)/gu) ?? []).filter(item => surfaceEntityRuns(item).length > 0).length;
  return Math.max(0, Math.min(1, Math.min(1, names.size / 16) * 0.38 + Math.min(1, parentheticalNames / 4) * 0.62));
}


 function fastAnswerLongSentencePenalty(text: string): number {
  return Math.max(0, Math.min(1, Math.max(0, text.length - 560) / 1600)) * 0.18;
}


 function sentenceBoundarySurface(text: string): string {
  const clean = collapseSurfaceWhitespace(text);
  if (clean.length < 180) return clean;
  const selected: string[] = [];
  let total = 0;
  for (const sentence of splitSurfaceSentences(clean)) {
    selected.push(sentence);
    total += sentence.length;
    if (total >= 180) break;
  }
  return selected.length ? selected.join(" ") : clean;
}


/** The force of an answer that reports disagreement between sources rather than answering from one of them. */
export const SOURCE_CONFLICT_FORCE_ID = "output.force.source_conflict_answer";

/** Whether this answer reports that the sources disagree, rather than answering from one of them. Pure. */
export function localEvidenceAnswerReportsSourceConflict(plan: { kindId: string }): boolean {
  return plan.kindId === LOCAL_ANSWER_KIND_IDS.sourceConflict;
}

export function attachLocalEvidenceAnswerConstruct(input: {
  construct: ConstructGraph;
  plan: LocalEvidenceAnswerPlan;
  requestText: string;
  brainMarker: JsonValue;
  hasher: { digestHex(input: string | Uint8Array): string };
  /** A higher-precision fact this turn already bound outside the local-evidence quote path (e.g. the temporal-
   *  value fast path's bare bound value) -- real bug, confirmed live: that fact never reached this
   *  ConstructGraph, so mouth.ts's construction-bundle lookup (semanticLearnedCandidate) never saw it and
   *  never had a chance to realize a real sentence around it; only the local-evidence quote's own facts were
   *  ever offered. REPLACES the quote-derived facts rather than merging with them: mouth.ts's
   *  completeLearnedFactCoverage requires exactly one relation/one answer slot, and this fact is strictly more
   *  precise than the quote it was extracted from, so there is nothing to gain from carrying both. */
  additionalFacts?: readonly SemanticAnswerConstructFact[];
  /** Exact promoted source spans that own additionalFacts. */
  additionalEvidence?: readonly EvidenceSpan[];
  /** The request's learned scaffolding; without it the request's interrogative survives into the fact predicate. */
  closedClassWords?: ReadonlySet<string>;
  selectedAnswer?: { text: string; claimText: string; evidenceIds: readonly string[] };
}): ConstructGraph {
  const { plan, sourceSurfaces } = finalizedLocalEvidenceAnswerPlan(input.plan, input.selectedAnswer);
  const facts = input.additionalFacts?.length
    ? [...input.additionalFacts]
    : localEvidenceAnswerFacts(plan, input.requestText, input.hasher, input.closedClassWords, sourceSurfaces);
  const ownedEvidence = input.additionalFacts?.length
    ? (input.additionalEvidence ?? plan.evidence).filter(span => facts.some(fact => fact.evidenceIds?.includes(String(span.id))))
    : plan.evidence;
  return attachSourceBoundAnswerConstruct({
    construct: input.construct,
    requestText: input.requestText,
    brainMarker: input.brainMarker,
    hasher: input.hasher,
    facts,
    evidence: ownedEvidence,
    identitySeed: input.plan.planId,
    selectedSubject: input.additionalFacts?.length ? facts[0]?.subject : localEvidenceSelectedSubject(plan, input.requestText),
    forceId: localEvidenceAnswerReportsSourceConflict(input.plan)
      ? SOURCE_CONFLICT_FORCE_ID
      : "output.force.source_bound_answer",
    externalFactCertification: !input.additionalFacts?.length,
    localEvidenceAnswer: { planId: input.plan.planId, kindId: input.plan.kindId, audit: input.plan.audit }
  });
}

/** Attach already-resolved facts using the canonical source-owned semantic-answer record. */
export function attachSourceBoundAnswerConstruct(input: {
  construct: ConstructGraph;
  requestText: string;
  brainMarker: JsonValue;
  hasher: { digestHex(input: string | Uint8Array): string };
  facts: readonly SemanticAnswerConstructFact[];
  evidence: readonly EvidenceSpan[];
  identitySeed?: string;
  selectedSubject?: string;
  forceId?: string;
  externalFactCertification?: boolean;
  localEvidenceAnswer?: { planId: string; kindId: string; audit: JsonValue };
}): ConstructGraph {
  const owners = new Map(input.evidence.filter(span => span.status === "promoted").map(span => [String(span.id), span] as const));
  const facts = input.facts.flatMap(fact => {
    const evidenceIds = uniqueKernelStrings(fact.evidenceIds ?? []);
    if (!fact.subject || !hasSourceBoundSemanticRelation(fact) || !fact.object || !evidenceIds.length || evidenceIds.some(id => !owners.has(id))) return [];
    const sourceVersionIds = uniqueKernelStrings(evidenceIds.map(id => String(owners.get(id)?.sourceVersionId ?? "")));
    if (fact.sourceVersionId && !sourceVersionIds.includes(fact.sourceVersionId)) return [];
    if (!fact.sourceVersionId && sourceVersionIds.length !== 1) return [];
    return [{ ...fact, evidenceIds, sourceVersionId: fact.sourceVersionId ?? sourceVersionIds[0] }];
  });
  if (!facts.length) return input.construct;
  const marker = jsonRecord(input.brainMarker);
  const evidenceIds = uniqueKernelStrings(facts.flatMap(fact => fact.evidenceIds ?? []));
  const sourceVersionIds = uniqueKernelStrings(evidenceIds.map(id => String(owners.get(id)?.sourceVersionId ?? "")).filter(Boolean));
  const nodeId = `construct:ans:${input.hasher.digestHex(JSON.stringify({ seed: input.identitySeed ?? input.requestText, factKeys: facts.map(localEvidenceSemanticFactKey), evidenceIds })).slice(0, 20)}`;
  const selectedSubject = input.selectedSubject ?? facts[0]!.subject;
  const metadata = {
    schema: "scce.semantic_answer_construct.v1",
    questionShapeId: `qshape.${input.hasher.digestHex(input.requestText).slice(0, 12)}`,
    selectedSubject,
    selectedFacts: facts,
    answerSlots: facts.map(fact => ({
      id: `slot.${input.hasher.digestHex(localEvidenceSemanticFactKey(fact)).slice(0, 16)}`,
      relationIds: [fact.relationId],
      factKeys: [localEvidenceSemanticFactKey(fact)],
      support: fact.support,
      activation: fact.activation
    })),
    selectedRelations: uniqueKernelStrings(facts.map(fact => fact.relationId)),
    activatedNeighborhood: facts,
    rejectedCandidates: [],
    supportIds: evidenceIds,
    forceId: input.forceId ?? "output.force.source_bound_answer",
    boundaryId: "output.force.source_bound",
    activeBrainVersion: kernelString(marker.activeBrainVersion) ?? "",
    activeImportRunIds: kernelStringArray(marker.activeImportRunIds),
    alphaRhetoricalPlan: null,
    cognitiveFabric: null,
    questionSlotPlan: null,
    certificationBoundary: {
      directEvidenceCount: evidenceIds.length,
      evidenceSpanIds: evidenceIds,
      sourceVersionIds,
      externalFactCertification: input.externalFactCertification ?? false
    },
    ...(input.localEvidenceAnswer ? { localEvidenceAnswer: input.localEvidenceAnswer } : {})
  };
  const factEdges = facts.flatMap(fact => [
    ...(fact.sourceNodeId ? [{ source: nodeId, target: fact.sourceNodeId, relation: "rel.b40c2e11", weight: fact.support }] : []),
    ...(fact.targetNodeId ? [{ source: nodeId, target: fact.targetNodeId, relation: "rel.f73a91d0", weight: fact.support }] : [])
  ]);
  return {
    ...input.construct,
    nodes: [
      ...input.construct.nodes.filter(node => node.kind !== "construct:semantic_answer"),
      { id: nodeId, kind: "construct:semantic_answer", label: selectedSubject || facts[0]?.subject || nodeId, metadata: toJsonValue(metadata) }
    ],
    edges: [...input.construct.edges, ...factEdges]
  };
}

function finalizedLocalEvidenceAnswerPlan(
  plan: LocalEvidenceAnswerPlan,
  selected?: { text: string; claimText: string; evidenceIds: readonly string[] }
): { plan: LocalEvidenceAnswerPlan; sourceSurfaces?: string[] } {
  if (!selected || plan.kindId !== LOCAL_ANSWER_KIND_IDS.evidenceBoundary) return { plan };
  const ownerIds = new Set(selected.evidenceIds);
  const owners = plan.evidence.filter(span => ownerIds.has(String(span.id)));
  const normalized = (text: string): string => cleanSourceAnswerSurface(text).normalize("NFKC").toLocaleLowerCase();
  const claimText = cleanSourceAnswerSurface(selected.claimText);
  if (!claimText || !owners.some(span => normalized(String(span.text ?? span.textPreview ?? "")).includes(normalized(claimText)))) return { plan };
  const selectedSentences = splitSurfaceSentences(cleanSourceAnswerSurface(selected.text));
  const completeSelectedAnswer = normalized(selected.text).includes(normalized(claimText))
    && selectedSentences.length > 0
    && selectedSentences.every(sentence => owners.some(span => normalized(String(span.text ?? span.textPreview ?? "")).includes(normalized(sentence))));
  const sentences = completeSelectedAnswer ? selectedSentences : splitSurfaceSentences(claimText);
  return { plan: { ...plan, evidence: owners, slotSurfaces: { ...plan.slotSurfaces, [LOCAL_ANSWER_SLOT_IDS.sentence]: sentences } }, sourceSurfaces: sentences };
}


// Request relation minus subject anchors, so predicate hashes to a relation word ("born"), not a whole sentence.
function localAnswerRelationUnits(requestText: string, closedClassWords?: ReadonlySet<string>): string[] {
  if (!requestText) return [];
  const subjectUnits = new Set(namedSubjectAnchors(requestText)
    .flatMap(anchor => splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean)));
  return requestContentEvidenceUnits(requestText).filter(unit => !subjectUnits.has(unit) && !closedClassWords?.has(unit));
}

function localAnswerRelationText(requestText: string, closedClassWords?: ReadonlySet<string>): string {
  return localAnswerRelationUnits(requestText, closedClassWords).join(" ");
}

function localEvidenceAnswerFacts(plan: LocalEvidenceAnswerPlan, requestText: string, hasher: { digestHex(input: string | Uint8Array): string }, closedClassWords?: ReadonlySet<string>, finalizedSourceSurfaces?: readonly string[]): SemanticAnswerConstructFact[] {
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.collection) {
    const subject = localEvidenceSelectedSubject(plan, requestText);
    return stringArrayFromSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.memberList]).map((member, index) => localEvidenceSemanticFact({
      subject: member,
      predicate: "\u2208",
      object: subject,
      relationId: LOCAL_ANSWER_RELATION_IDS.member,
      evidence: plan.evidence,
      index,
      hasher
    }));
  }
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.sourceConflict) {
    const statements = plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.conflictingStatement];
    const surfaces = Array.isArray(statements) ? statements : [statements].filter(Boolean) as string[];
    return surfaces.map((statement, index) => localEvidenceSemanticFact({
      // Same shape the ordinary source quote uses. semanticAnswerFactFromJson drops any fact with an empty
      // subject, predicate or object, so a fact carrying the statement only in its object was discarded, the
      // construct read as having no facts at all, and the turn fell back to answering from one side.
      subject: localEvidenceSelectedSubject(plan, requestText),
      predicate: ensureUnicodeSurfaceSentence(statement),
      object: ensureUnicodeSurfaceSentence(statement),
      relationId: LOCAL_ANSWER_RELATION_IDS.sourceQuote,
      evidence: plan.evidence[index] ? [plan.evidence[index]!] : plan.evidence,
      index,
      hasher
    }));
  }
  if (plan.kindId === LOCAL_ANSWER_KIND_IDS.temporalCounterexample) {
    const facts: SemanticAnswerConstructFact[] = [];
    const subject = firstStringSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.subject]);
    const predicate = firstStringSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.requestPredicate]);
    const concept = firstStringSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.conceptEvidence]);
    const counter = firstStringSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.counterexampleEvidence]);
    if (subject && predicate) facts.push(localEvidenceSemanticFact({
      subject,
      predicate: "\u00ac",
      object: predicate,
      relationId: LOCAL_ANSWER_RELATION_IDS.polarityReject,
      evidence: plan.evidence,
      index: 0,
      hasher
    }));
    if (concept || counter) facts.push(localEvidenceSemanticFact({
      subject: cleanSourceAnswerSurface(evidenceTitle(plan.evidence[0]!) || subject),
      predicate: kernelString(jsonRecord(plan.audit).counterexampleDate) ?? "",
      // The counterexample itself (e.g. "attested in 1478") leads; the
      // broader development context it's drawn from follows -- readers
      // need the specific fact that contradicts the premise before the
      // surrounding history that explains it.
      object: uniqueKernelStrings([counter, concept]).map(surface => ensureUnicodeSurfaceSentence(surface)).join(" "),
      relationId: LOCAL_ANSWER_RELATION_IDS.temporalCounterexample,
      evidence: plan.evidence,
      index: facts.length,
      hasher
    }));
    return facts;
  }
  const relationUnits = localAnswerRelationUnits(requestText, closedClassWords);
  const relationText = relationUnits.join(" ");
  const surfaces = finalizedSourceSurfaces ?? localEvidenceFactSurfaces(plan, requestText);
  // The fact the contract is compiled from is the one whose own surface carries the request's relation, not
  // whichever sentence the document opened with.
  const relationOverlaps = relationUnits.length
    ? surfaces.map(sentence => requestUnitOverlapForSurface(sentence, new Set(relationUnits)))
    : [];
  const bestRelationOverlap = relationOverlaps.length ? Math.max(...relationOverlaps) : 0;
  const coreIndex = bestRelationOverlap > 0 ? relationOverlaps.indexOf(bestRelationOverlap) : 0;
  return surfaces.map((sentence, index) => localEvidenceSemanticFact({
    subject: localEvidenceSelectedSubject(plan, requestText),
    predicate: relationText || sentence,
    object: sentence,
    relationId: LOCAL_ANSWER_RELATION_IDS.sourceQuote,
    evidence: plan.evidence,
    index,
    coreIndex,
    hasher
  }));
}


 function localEvidenceFactSurfaces(plan: LocalEvidenceAnswerPlan, requestText: string): string[] {
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  const exactTitle = anchors.length > 0 && plan.evidence.some(span => evidenceExactSourceAnchorMatches(span, anchors));
  const surfaces = uniqueKernelStrings(stringArrayFromSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.sentence])
    .map(sentence => boundedLocalQuoteSurface(localEvidenceRealizationSurface(plan, requestText, sentence), 320))
    .filter(Boolean));
  if (!anchors.length || exactTitle) return surfaces;
  const focused = surfaces
    .filter(surface => sourceSurfaceMatchesAnyAnchor(surface, anchors))
    .filter(surface => splitPriorUnits(normalizePriorKey(surface)).length <= 8);
  return focused.length ? focused.slice(0, 1) : surfaces.slice(0, 1);
}


 function localEvidenceSemanticFact(input: {
  subject: string;
  predicate: string;
  object: string;
  relationId: string;
  evidence: readonly EvidenceSpan[];
  index: number;
  /** Which fact answers the request; position 0 only when nothing carries the request's relation. */
  coreIndex?: number;
  hasher: { digestHex(input: string | Uint8Array): string };
}): SemanticAnswerConstructFact {
  const subject = cleanSourceAnswerSurface(input.subject);
  const predicate = cleanSourceAnswerSurface(input.predicate);
  const object = cleanSourceAnswerSurface(input.object);
  const evidenceIds = uniqueKernelStrings(input.evidence.map(span => String(span.id)));
  const sourceVersionId = String(input.evidence[0]?.sourceVersionId ?? "");
  const factKey = input.hasher.digestHex(JSON.stringify({ subject, predicate, object, relationId: input.relationId, index: input.index })).slice(0, 20);
  return {
    subject,
    predicate,
    object: object || predicate,
    sourceNodeId: `local:evidence:subject:${factKey}`,
    targetNodeId: `local:evidence:object:${factKey}`,
    relationId: input.relationId,
    forceClass: "direct_evidence",
    score: 0.86,
    activation: 0.86,
    overlap: 0.86,
    support: Math.max(0.42, mean(input.evidence.map(span => span.alpha))),
    sourceVersionId,
    evidenceIds,
    roleId: input.relationId,
    relationRoleId: input.relationId,
    questionSlotImportance: input.index === (input.coreIndex ?? 0) ? "core" : "secondary",
    questionSlotScore: Math.max(0.42, 0.9 - input.index * 0.08),
    questionSlotReasonIds: [input.relationId],
    // Real bug, confirmed live: mouth.ts's learnedFactRouteAdmissible (the gate construction-bundle
    // realization requires) checks answerGrade/finalQuestionFit/certificationPower/semanticQuality, and this
    // fact never set any of them -- undefined fails every check, so construction-grammar realization was
    // unreachable for every local-evidence answer, not just a ranking loss. This fact was already selected as
    // an answer candidate by the caller; answerGrade is honestly true regardless (learnedFactRouteAdmissible
    // still independently requires finalQuestionFit >= 0.44, so a genuinely weak-evidence fact is still
    // correctly rejected by that check). finalQuestionFit deliberately has NO floor, unlike support/
    // questionSlotScore above -- learned-graph-prior-runtime.ts derives its own answerGrade from this exact
    // signal crossing that same 0.44 threshold (factQuestionFitAllowsSurface), so flooring it here would let a
    // fact past a gate its own real evidence quality does not support. certificationPower/semanticQuality
    // reuse the same 0.86 already governing this fact's score/activation/overlap above, not a new literal.
    answerGrade: true,
    finalQuestionFit: mean(input.evidence.map(span => span.alpha)),
    certificationPower: 0.86,
    semanticQuality: 0.86
  };
}


 function localEvidenceSemanticFactKey(fact: Pick<SemanticAnswerConstructFact, "subject" | "predicate" | "object" | "relationId">): string {
  return [fact.subject, fact.predicate, fact.object, fact.relationId]
    .map(part => collapsePriorWhitespace(part.normalize("NFKC").toLocaleLowerCase()))
    .join("\u0001");
}


 function localEvidenceSelectedSubject(plan: LocalEvidenceAnswerPlan, requestText: string): string {
  const explicit = firstStringSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.subject]);
  if (explicit) return explicit;
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  const mention = stringArrayFromSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.sentence])
    .map(sentence => anchorMentionSurface(sentence, anchors))
    .find(Boolean);
  if (mention) return mention;
  const anchor = anchors.find(value => stringArrayFromSlot(plan.slotSurfaces[LOCAL_ANSWER_SLOT_IDS.sentence]).some(sentence => sourceSurfaceMatchesAnyAnchor(sentence, [value])));
  if (anchor) return anchor;
  const titled = plan.evidence.map(evidenceTitle).map(cleanSourceAnswerSurface).find(Boolean);
  if (titled) return titled;
  return cleanSourceAnswerSurface(requestText);
}


 function localEvidenceRealizationSurface(plan: LocalEvidenceAnswerPlan, requestText: string, sentence: string): string {
  const clean = cleanSourceAnswerSurface(sentence);
  const anchors = sourceEvidenceAnchorsForRequest(requestText);
  if (!clean || !anchors.length) return clean;
  // A near-duplicated sentence is emitted whole: anchor-mention trimming
  // cut the answer span out of the sentence head (Horsley Towers).
  const realizationSequences = requestSentenceSequences(requestText);
  if (realizationSequences.some(sequence => surfaceRequestOrderedAdjacentPairFraction(clean, sequence) >= 0.5)) return clean;
  const exactTitle = plan.evidence.some(span => evidenceExactSourceAnchorMatches(span, anchors));
  if (exactTitle) return clean;
  const mention = anchorMentionSurface(clean, anchors);
  if (!mention) return clean;
  const requestUnits = new Set(requestContentEvidenceUnits(requestText));
  if (
    requestUnitOverlapForSurface(clean, requestUnits)
    > requestUnitOverlapForSurface(mention, requestUnits)
  ) return clean;
  const mentionMass = splitPriorUnits(normalizePriorKey(mention)).length;
  const cleanMass = splitPriorUnits(normalizePriorKey(clean)).length;
  return mentionMass >= 2 && cleanMass > mentionMass + 4 ? mention : clean;
}


 function boundedLocalQuoteSurface(surface: string, maxChars: number): string {
  const clean = stripLocalTerminalBoundary(cleanSourceAnswerSurface(surface)).replace(/"/gu, "'");
  if ([...clean].length <= maxChars) return clean;
  return `${[...clean].slice(0, Math.max(0, maxChars - 3)).join("").replace(/\s+\S*$/u, "").trimEnd()}...`;
}


 function stripLocalTerminalBoundary(surface: string): string {
  const clean = cleanSourceAnswerSurface(surface);
  const chars = [...clean];
  const last = chars.at(-1) ?? "";
  return last === "." || last === "!" || last === "?" || last === "\u3002" || last === "\uff01" || last === "\uff1f"
    ? chars.slice(0, -1).join("").trimEnd()
    : clean;
}

/** Whether a source carries identity of its own beyond its title: an encyclopedia article's identity IS its title,
 *  while a book, a paper or a source file names itself in its content. Pure. */
export function evidenceIdentityBeyondTitle(span: EvidenceSpan): boolean {
  const identity = evidenceIdentity(span);
  return identity.trim().length > 0 && normalizePriorKey(identity) !== normalizePriorKey(evidenceTitle(span));
}

/**
 * A source's front matter: the opening block of a source that names itself, which is where its apparatus lives.
 *
 * An article's opening block is its definitional lead and answers about its subject; a book's is its title page,
 * licence and chapter index, which recur across every book of the same lane and state nothing about the story.
 * Both facts are already known here -- the opening-block pin refuses exactly this span and the relevance boost
 * excludes it -- and the two answer-of-last-resort lanes asked neither, so "Where does Jonathan Harker travel to
 * in Dracula?" was answered with the Project Gutenberg licence header and "What is the name of the ship in
 * Treasure Island?" with three lines of the chapter table of contents (live 2026-09-13).
 *
 * Structural and language-free by construction: it names no phrase, no lane and no markup dialect. The
 * complementary surface measure in `structural-residue.ts` does not reach this material -- measured on those two
 * answers it scores 0.005 and 0.063, well inside prose -- because a licence header IS fluent prose. What
 * disqualifies it is where it sits in a source that has an identity of its own, not how it reads. Pure.
 */
export function spanIsSourceFrontMatter(span: EvidenceSpan): boolean {
  return Number(span.charStart ?? -1) === 0 && evidenceIdentityBeyondTitle(span);
}
