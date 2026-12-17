// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { claimBasisIsAdmissible, type PlannedClaim } from "./cognitive-planner.js";
import {
  SURFACE_AUTHORITY_CLASS_IDS,
  authorityClassMayAssertAsKnown,
  surfaceAuthorityClass,
  type SurfaceAuthorityClassId
} from "./conversational-act-binding.js";
import type { ConversationTurnSurface } from "./language-construction.js";
import { resolveSpanAssertionalStance, type ExhibitedRange } from "./source-artifact-role.js";
import { surfaceWords } from "./surface-linguistics.js";
import type { EvidenceSpan } from "./types.js";

/**
 * Which authority licenses one unit of a candidate. Documentary and conversation provenance are separate
 * members on purpose: a conversation span never becomes an evidence id, and neither stands in for the other.
 */
export const COMMITMENT_AUTHORITY_IDS = {
  /** Admitted documentary evidence carries this unit. */
  documentary: "commitment.authority.documentary",
  /** A verified span of a turn of this conversation carries it. */
  conversationSpan: "commitment.authority.conversation_span",
  /** A typed slot value the turn itself holds carries it. Turn state, never documentary and never a conversation span. */
  typedSlot: "commitment.authority.typed_slot",
  /** A frame literal of the construction being spoken, licensed by that construction's corpus provenance. Form, never claim support. */
  constructionForm: "commitment.authority.construction_form",
  /** A planned claim derived from licensed premises carries it. */
  derivedPremise: "commitment.authority.derived_premise",
  /** An explicitly hypothetical, non-assertive construction carries it. */
  hypothetical: "commitment.authority.hypothetical",
  /** Form, not content: the measured closed class of the resident language. Commits to nothing external. */
  form: "commitment.authority.form",
  /** An externally meaningful unit nothing licenses. */
  none: "commitment.authority.none"
} as const;

export type CommitmentAuthorityId = typeof COMMITMENT_AUTHORITY_IDS[keyof typeof COMMITMENT_AUTHORITY_IDS];

/** One unit of a candidate surface, with the provenance that decides what it may commit the system to. */
export interface CandidateCommitmentUnit {
  surface: string;
  startCodePoint: number;
  endCodePoint: number;
  /** Open-class under the resident language's measured closed class, so it can name something in the world. */
  externallyMeaningful: boolean;
  authorityId: CommitmentAuthorityId;
  /** Ids of the licensing artifacts, in the authority's own namespace. Never re-labelled across namespaces. */
  licenceIds: readonly string[];
  /**
   * Evidence that carries this unit only inside content it exhibits rather than asserts, so it licenses nothing
   * here. Empty when no span exhibits it AND when no span was measured: unmeasured is not exhibited.
   */
  exhibitedByIds: readonly string[];
}

export interface CandidateCommitmentInventory {
  units: readonly CandidateCommitmentUnit[];
  /** Externally meaningful units no authority licenses. Non-empty means the candidate asserts on air. */
  unlicensedUnits: readonly CandidateCommitmentUnit[];
  /**
   * Windows of individually licensed units whose relation no single source licenses: every word
   * is documented somewhere, but no one evidence span, claim, or conversation turn holds them
   * together, so the surface splices a claim none of its sources made ("Paris is the capital of
   * Germany" from a Paris/France span and a Berlin/Germany span). Unit licensing alone cannot
   * see this; the relation is the commitment.
   */
  relationViolations: readonly { surfaces: readonly string[]; startCodePoint: number }[];
  authorityIds: readonly CommitmentAuthorityId[];
  authorityClassId: SurfaceAuthorityClassId;
  /** False when the resident language was too small to name a closed class, so form could not be told from content. */
  closedClassMeasured: boolean;
}

/**
 * One piece of admitted documentary evidence, with the intervals of its own text it exhibits rather than
 * asserts. `{ id, text }` alone was the lossy abstraction this replaces: it destroyed the stance residue, so a
 * fixture literal licensed the world fact it merely mentioned. Absent intervals mean unmeasured, never absent.
 */
export interface CommitmentEvidenceText {
  readonly id: string;
  readonly text: string;
  readonly exhibited?: readonly ExhibitedRange[];
}

/** The row a span contributes, carrying its measured stance. The one producer every commitment caller uses. */
const commitmentEvidenceTextCache = new WeakMap<EvidenceSpan, CommitmentEvidenceText>();

export function commitmentEvidenceText(span: EvidenceSpan): CommitmentEvidenceText {
  // Stance resolution walks provenance; the same span object recurs across
  // every candidate of a turn, so memoize on identity.
  const cached = commitmentEvidenceTextCache.get(span);
  if (cached) return cached;
  const id = String(span.id);
  const text = String(span.text ?? "");
  const row: CommitmentEvidenceText = !text
    ? { id, text: String(span.textPreview ?? "") }
    : (() => {
      const measurement = resolveSpanAssertionalStance(span.provenance);
      return measurement.measured ? { id, text, exhibited: measurement.exhibited } : { id, text };
    })();
  commitmentEvidenceTextCache.set(span, row);
  return row;
}

export interface CandidateCommitmentInventoryInput {
  text: string;
  /** Admitted documentary evidence, as text the unit may be found in. */
  evidenceTexts: readonly CommitmentEvidenceText[];
  /** Turns of this conversation the caller observed, including the request now being answered. */
  conversationTurns: readonly ConversationTurnSurface[];
  /** The turn's planned commitments. Read for provenance only; a producer's own label is never consulted. */
  claimBases: readonly PlannedClaim[];
  /** Typed slot values the turn holds, in the slot's own id namespace. */
  slotValues?: readonly { id: string; text: string }[];
  /** Frame literals of the construction being spoken, keyed by its corpus source-version ids. Form, not evidence. */
  constructionFormLiterals?: readonly { id: string; text: string }[];
  /**
   * The learned closed class of the language and corpus role this turn speaks in, as words. Learned by document
   * frequency in `language-identity`; no word list and no rank cut. Absent means no unit of this surface is form.
   */
  closedClass?: readonly string[];
}

/**
 * The turn's licensing material, indexed once. Every candidate of a turn is
 * judged against the same evidence, turns and claims; rebuilding the
 * documentary index (evidence re-split into asserted/exhibited, every word
 * re-indexed) per candidate made the inventory quadratic in candidates.
 * Prepare once per turn, judge many surfaces against it.
 */
export interface PreparedCommitmentInventory {
  inventory(text: string, constructionFormLiterals?: readonly { id: string; text: string }[]): CandidateCommitmentInventory;
}

export function prepareCommitmentInventory(
  input: Omit<CandidateCommitmentInventoryInput, "text" | "constructionFormLiterals">
): PreparedCommitmentInventory {
  const closedClass = measuredClosedClass(input);
  const documentary = documentaryIndexCached(input.evidenceTexts);
  const conversation = wordIndex(input.conversationTurns.map(turn => [turn.turnId, turn.surface] as const));
  const slot = wordIndex((input.slotValues ?? []).map(row => [row.id, row.text] as const));
  const premise = wordIndex(input.claimBases
    .filter(claim => claimBasisIsAdmissible(claim) && claim.externallyFactual && !claim.hypothetical
      && (claim.graphEdgeIds.length > 0 || claim.priorIds.length > 0 || claim.evidenceIds.length > 0))
    .map(claim => [claim.id, claim.text] as const));
  const hypothetical = wordIndex(input.claimBases
    .filter(claim => claimBasisIsAdmissible(claim) && !claim.externallyFactual)
    .map(claim => [claim.id, claim.text] as const));
  const relationSources = relationSourcesByWord(input);
  return {
    inventory: (text, constructionFormLiterals) => inventoryFromPrepared(
      { ...input, text, ...(constructionFormLiterals?.length ? { constructionFormLiterals } : {}) },
      { closedClass, documentary, conversation, slot, premise, hypothetical, relationSources }
    )
  };
}

/**
 * The commitment inventory of a candidate: every unit that could become an externally meaningful assertion,
 * with the authority that licenses it. Units are judged one by one, so a candidate holding one licence does
 * not thereby license the rest of itself.
 */
export function candidateCommitmentInventory(
  input: CandidateCommitmentInventoryInput
): CandidateCommitmentInventory {
  return prepareCommitmentInventory(input).inventory(input.text, input.constructionFormLiterals);
}

interface PreparedIndexes {
  closedClass: ReadonlySet<string>;
  documentary: DocumentaryIndex;
  conversation: Map<string, string[]>;
  slot: Map<string, string[]>;
  premise: Map<string, string[]>;
  hypothetical: Map<string, string[]>;
  relationSources: Map<string, Set<string>>;
}

function inventoryFromPrepared(
  input: CandidateCommitmentInventoryInput,
  prepared: PreparedIndexes
): CandidateCommitmentInventory {
  const { closedClass, documentary, conversation, slot, premise, hypothetical } = prepared;
  const frameForm = wordIndex((input.constructionFormLiterals ?? []).map(row => [row.id, row.text] as const));

  const units = commitmentUnits(input.text).map((unit): CandidateCommitmentUnit => {
    const key = unit.surface.toLocaleLowerCase();
    // Carried on every unit whatever licenses it, so a consumer can tell a measured refusal from an unmeasured one.
    const base = { ...unit, exhibitedByIds: documentary.exhibitedOnly.get(key) ?? [] };
    if (closedClass.has(key)) {
      return { ...base, externallyMeaningful: false, authorityId: COMMITMENT_AUTHORITY_IDS.form, licenceIds: [] };
    }
    // Order is provenance strength, not preference: a documented unit stays documented even if the user also said it.
    const documented = documentary.asserted.get(key);
    if (documented) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.documentary, licenceIds: documented };
    const said = conversation.get(key);
    if (said) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.conversationSpan, licenceIds: said };
    // A corpus frame literal is form the construction's own provenance licenses; it names nothing and cites nothing.
    const framed = frameForm.get(key);
    if (framed) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.constructionForm, licenceIds: framed };
    const held = slot.get(key);
    if (held) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.typedSlot, licenceIds: held };
    const derived = premise.get(key);
    if (derived) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.derivedPremise, licenceIds: derived };
    const proposed = hypothetical.get(key);
    if (proposed) return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.hypothetical, licenceIds: proposed };
    return { ...base, externallyMeaningful: true, authorityId: COMMITMENT_AUTHORITY_IDS.none, licenceIds: [] };
  });

  const unlicensedUnits = units.filter(unit => unit.authorityId === COMMITMENT_AUTHORITY_IDS.none);
  const relationViolations = commitmentRelationViolations(input, units, prepared.relationSources);
  const authorityIds = [...new Set(units.map(unit => unit.authorityId))].sort();
  return {
    units,
    unlicensedUnits,
    relationViolations,
    authorityIds,
    authorityClassId: relationViolations.length
      ? SURFACE_AUTHORITY_CLASS_IDS.unsupportedFactual
      : inventoryAuthorityClass(units, unlicensedUnits),
    closedClassMeasured: closedClass.size > 0
  };
}

/**
 * The class the inventory as a whole holds, read off the units through the same discriminators `PlannedClaim`
 * carries. Nothing here is declared by a producer: `externallyFactual` is whether any unit names the world,
 * `hypothetical` is whether the only thing licensing those units is a proposed construction.
 */
function inventoryAuthorityClass(
  units: readonly CandidateCommitmentUnit[],
  unlicensedUnits: readonly CandidateCommitmentUnit[]
): SurfaceAuthorityClassId {
  const meaningful = units.filter(unit => unit.externallyMeaningful);
  if (meaningful.length === 0) return SURFACE_AUTHORITY_CLASS_IDS.conversationBound;
  if (unlicensedUnits.length > 0) return SURFACE_AUTHORITY_CLASS_IDS.unsupportedFactual;
  const authorities = new Set(meaningful.map(unit => unit.authorityId));
  if (authorities.has(COMMITMENT_AUTHORITY_IDS.documentary) || authorities.has(COMMITMENT_AUTHORITY_IDS.derivedPremise)) {
    return surfaceAuthorityClass({
      externallyFactual: true,
      hypothetical: false,
      evidenceIds: meaningful.flatMap(unit => (unit.authorityId === COMMITMENT_AUTHORITY_IDS.documentary ? unit.licenceIds : []))
    });
  }
  if (authorities.has(COMMITMENT_AUTHORITY_IDS.hypothetical)) return SURFACE_AUTHORITY_CLASS_IDS.hypotheticalProposed;
  return SURFACE_AUTHORITY_CLASS_IDS.conversationBound;
}

/** A candidate may be realized when no unit and no relation between units commits it to an unlicensed external fact. */
export function candidateCommitmentsLicensed(inventory: CandidateCommitmentInventory): boolean {
  return inventory.unlicensedUnits.length === 0 && (inventory.relationViolations?.length ?? 0) === 0;
}

/**
 * Relation check over windows of three consecutive externally meaningful
 * units inside one sentence. Three, not two: a splice shares each adjacent
 * pair with some source ("Paris-capital" in one span, "capital-Germany" in
 * another) while no source holds the triple. Only documentary/derived units
 * are judged -- conversation, slot, frame and hypothetical units make no
 * documentary relation claim. A window is licensed when one source (an
 * asserted evidence span, an admissible factual claim, or a conversation
 * turn) contains all three surfaces.
 */
function commitmentRelationViolations(
  input: CandidateCommitmentInventoryInput,
  units: readonly CandidateCommitmentUnit[],
  preparedSources?: Map<string, Set<string>>
): Array<{ surfaces: string[]; startCodePoint: number }> {
  const judged = units.filter(unit => unit.externallyMeaningful
    && (unit.authorityId === COMMITMENT_AUTHORITY_IDS.documentary
      || unit.authorityId === COMMITMENT_AUTHORITY_IDS.derivedPremise));
  if (judged.length < 3) return [];
  const sourcesByWord = preparedSources ?? relationSourcesByWord(input);
  const violations: Array<{ surfaces: string[]; startCodePoint: number }> = [];
  const points = [...input.text];
  for (let index = 0; index + 2 < judged.length; index++) {
    const window = judged.slice(index, index + 3);
    const between = points.slice(window[0]!.endCodePoint, window[2]!.startCodePoint).join("");
    if (/[.!?\u3002\uff01\uff1f\n]/u.test(between)) continue;
    let common: Set<string> | undefined;
    for (const unit of window) {
      const sources = sourcesByWord.get(unit.surface.toLocaleLowerCase()) ?? new Set<string>();
      common = common === undefined ? new Set(sources) : new Set([...common].filter(source => sources.has(source)));
      if (!common.size) break;
    }
    if (!common?.size) {
      violations.push({ surfaces: window.map(unit => unit.surface), startCodePoint: window[0]!.startCodePoint });
    }
  }
  return violations;
}

function relationSourcesByWord(input: Omit<CandidateCommitmentInventoryInput, "text">): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (sourceKey: string, text: string) => {
    for (const word of surfaceWords(text)) {
      const key = word.toLocaleLowerCase();
      const sources = out.get(key);
      if (sources) sources.add(sourceKey);
      else out.set(key, new Set([sourceKey]));
    }
  };
  for (const row of input.evidenceTexts) add(`evidence:${row.id}`, assertionalSplit(row).asserted);
  for (const turn of input.conversationTurns) add(`turn:${turn.turnId}`, turn.surface);
  for (const claim of input.claimBases) {
    if (claimBasisIsAdmissible(claim) && claim.externallyFactual && !claim.hypothetical) {
      add(`claim:${claim.id}`, claim.text);
    }
  }
  return out;
}

/** Whether what this candidate would say may stand as known. Conversation-bound speech is admissible, not known. */
export function candidateMayAssertAsKnown(inventory: CandidateCommitmentInventory): boolean {
  return authorityClassMayAssertAsKnown(inventory.authorityClassId);
}

/**
 * The closed class this surface is judged against: the one the corpus learned for the language and role being
 * spoken. With no learned class the set is empty, which correctly says no unit is form -- the safe direction.
 */
function measuredClosedClass(input: { closedClass?: readonly string[] }): ReadonlySet<string> {
  const out = new Set<string>();
  for (const word of input.closedClass ?? []) {
    const key = word.trim().toLocaleLowerCase();
    if (key) out.add(key);
  }
  return out;
}

function commitmentUnits(text: string): Array<Omit<CandidateCommitmentUnit, "externallyMeaningful" | "authorityId" | "licenceIds" | "exhibitedByIds">> {
  const points = [...text];
  const out: Array<{ surface: string; startCodePoint: number; endCodePoint: number }> = [];
  let cursor = 0;
  for (const word of surfaceWords(text)) {
    const wordPoints = [...word];
    const found = indexOfPoints(points, wordPoints, cursor);
    if (found < 0) continue;
    out.push({ surface: word, startCodePoint: found, endCodePoint: found + wordPoints.length });
    cursor = found + wordPoints.length;
  }
  return out;
}

function indexOfPoints(haystack: readonly string[], needle: readonly string[], from: number): number {
  if (needle.length === 0) return -1;
  for (let start = from; start + needle.length <= haystack.length; start++) {
    let match = true;
    for (let offset = 0; offset < needle.length; offset++) {
      if (haystack[start + offset] !== needle[offset]) { match = false; break; }
    }
    if (match) return start;
  }
  return -1;
}

/**
 * The documentary licence, asked of the proposition rather than of the file.
 *
 * A span's exhibited intervals split its own text into what it states and what it holds up as an object, and only
 * the first grants authority. The split is applied before the words are taken so the two sides are read with the
 * same tokenizer and no offset is carried across NFKC. A span that also asserts a unit elsewhere in its text
 * licenses it; a span with no measurement licenses exactly as it did before, because unmeasured is not exhibited.
 */
interface DocumentaryIndex {
  readonly asserted: Map<string, string[]>;
  readonly exhibitedOnly: Map<string, string[]>;
}

const documentaryIndexCache = new WeakMap<readonly CommitmentEvidenceText[], DocumentaryIndex>();

function documentaryIndexCached(rows: readonly CommitmentEvidenceText[]): DocumentaryIndex {
  const cached = documentaryIndexCache.get(rows);
  if (cached) return cached;
  const built = documentaryIndex(rows);
  documentaryIndexCache.set(rows, built);
  return built;
}

function documentaryIndex(rows: readonly CommitmentEvidenceText[]): DocumentaryIndex {
  const asserted = new Map<string, string[]>();
  const exhibitedOnly = new Map<string, string[]>();
  for (const row of rows) {
    const split = assertionalSplit(row);
    for (const word of surfaceWords(split.asserted)) addId(asserted, word.toLocaleLowerCase(), row.id);
    for (const word of surfaceWords(split.exhibited)) addId(exhibitedOnly, word.toLocaleLowerCase(), row.id);
  }
  for (const [key, ids] of exhibitedOnly) {
    const remaining = ids.filter(id => !(asserted.get(key) ?? []).includes(id));
    if (remaining.length) exhibitedOnly.set(key, remaining);
    else exhibitedOnly.delete(key);
  }
  return { asserted, exhibitedOnly };
}

/** Non-word separator between the pieces, so no word is fused across a cut. */
const SEGMENT_BREAK = String.fromCharCode(10);

/** The row's text cut into the part it asserts and the part it exhibits, in its own code points. Pure. */
function assertionalSplit(row: CommitmentEvidenceText): { asserted: string; exhibited: string } {
  const ranges = row.exhibited ?? [];
  if (!ranges.length) return { asserted: row.text, exhibited: "" };
  const points = [...row.text];
  const assertedParts: string[] = [];
  const exhibitedParts: string[] = [];
  let cursor = 0;
  for (const range of [...ranges].sort((left, right) => left.charStart - right.charStart)) {
    const start = Math.max(cursor, Math.min(range.charStart, points.length));
    const end = Math.max(start, Math.min(range.charEnd, points.length));
    if (start > cursor) assertedParts.push(points.slice(cursor, start).join(""));
    if (end > start) exhibitedParts.push(points.slice(start, end).join(""));
    cursor = Math.max(cursor, end);
  }
  if (cursor < points.length) assertedParts.push(points.slice(cursor).join(""));
  return { asserted: assertedParts.join(SEGMENT_BREAK), exhibited: exhibitedParts.join(SEGMENT_BREAK) };
}

function addId(index: Map<string, string[]>, key: string, id: string): void {
  const ids = index.get(key);
  if (ids) { if (!ids.includes(id)) ids.push(id); } else index.set(key, [id]);
}

function wordIndex(sources: readonly (readonly [string, string])[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [id, text] of sources) {
    for (const word of surfaceWords(text)) {
      const key = word.toLocaleLowerCase();
      const ids = out.get(key);
      if (ids) { if (!ids.includes(id)) ids.push(id); } else out.set(key, [id]);
    }
  }
  return out;
}
