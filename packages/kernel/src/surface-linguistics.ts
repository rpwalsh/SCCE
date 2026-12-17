// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createStringMemo } from "./pure-memo.js";

/** Exact normalized surface-unit coverage, independent of script or word casing. */
export function surfaceContainsTerm(surface: string, term: string): boolean {
  const units = surfaceUnits(surface.normalize("NFKC").toLocaleLowerCase());
  const target = surfaceUnits(term.normalize("NFKC").toLocaleLowerCase());
  return target.length > 0 && units.some((_, start) => target.every((unit, offset) => units[start + offset] === unit));
}

/** A bound value must occur whole, preserving its punctuation and numeric sign. */
export function surfaceContainsBoundValue(surface: string, value: string): boolean {
  const normalized = collapseSurfaceWhitespace(surface.normalize("NFKC")).toLocaleLowerCase();
  const target = collapseSurfaceWhitespace(value.normalize("NFKC")).toLocaleLowerCase();
  if (!target) return false;
  const chars = [...normalized];
  const targetLength = [...target].length;
  const numericJoin = (left: string, mark: string, right: string) => /\p{Number}/u.test(left)
    && /[\p{Po}\p{Sm}]/u.test(mark) && /\p{Number}/u.test(right);
  let offset = 0;
  for (let index = 0; index < chars.length; index++) {
    if (normalized.startsWith(target, offset)) {
      const end = index + targetLength;
      const first = chars[index] ?? "";
      const last = chars[end - 1] ?? "";
      const leftConnected = isSurfaceUnitChar(first) && (isSurfaceUnitChar(chars[index - 1] ?? "")
        || isWordInternalJoiner(chars, index - 1)
        || numericJoin(chars[index - 2] ?? "", chars[index - 1] ?? "", first)
        || (/\p{Number}/u.test(first) && /[+\-\u2212]/u.test(chars[index - 1] ?? "")));
      const rightConnected = isSurfaceUnitChar(last) && (isSurfaceUnitChar(chars[end] ?? "")
        || isWordInternalJoiner(chars, end)
        || numericJoin(last, chars[end] ?? "", chars[end + 1] ?? ""));
      if (!leftConnected && !rightConnected) return true;
    }
    offset += chars[index]!.length;
  }
  return false;
}

export const SENTENCE_BOUNDARY_SYMBOLS = [
  ".",
  "!",
  "?",
  "\u3002",
  "\uff01",
  "\uff1f",
  "\u061f",
  "\u06d4",
  "\u0964",
  "\u0965",
  "\u1362",
  "\u104b"
] as const;

/**
 * Symbols that end a clause without ending a sentence: a colon and its equivalents in other writing systems.
 *
 * A sentence boundary closes a statement; these introduce what follows it, which is a different structural fact
 * and one no sentence splitter should act on. It matters only where a sequence is being compared against corpus
 * text, because everything before the colon belongs to the frame and everything after it to the material.
 */
export const CLAUSE_BOUNDARY_SYMBOLS = [
  "\u003a",
  "\uff1a",
  "\ufe55",
  "\u05c3",
  "\u2236",
  "\ua789"
] as const;

const SENTENCE_BOUNDARIES = new Set<string>(SENTENCE_BOUNDARY_SYMBOLS);
const CLAUSE_BOUNDARIES = new Set<string>(CLAUSE_BOUNDARY_SYMBOLS);

/** The parts a clause boundary divides a surface into, or nothing when it divides it into one. Pure. */
export function splitSurfaceClauses(text: string): string[] {
  const parts: string[] = [];
  let current = "";
  // collapseSurfaceWhitespace below already strips NUL, so this only has to normalize before comparing symbols.
  for (const char of text.normalize("NFC")) {
    if (!CLAUSE_BOUNDARIES.has(char)) { current += char; continue; }
    parts.push(current);
    current = "";
  }
  parts.push(current);
  const clean = parts.map(part => collapseSurfaceWhitespace(part)).filter(Boolean);
  return clean.length > 1 ? clean : [];
}

export function isSentenceBoundarySymbol(value: string): boolean {
  return SENTENCE_BOUNDARIES.has(value);
}

/** A markdown ATX heading line ("# The Lighthouse at Gull Rock"), up to three leading spaces per CommonMark. */
const ATX_HEADING_LINE = /^[ \t]{0,3}#{1,6}[ \t]+\S/u;

/**
 * A heading-only surface names a section and states nothing: a markdown ATX
 * heading or a wikitext heading run ("== Life and career =="). Never an
 * answer surface, wherever a single sentence is chosen.
 */
export function isHeadingSurface(sentence: string): boolean {
  const trimmed = sentence.trim();
  return ATX_HEADING_LINE.test(trimmed)
    || /^=+\s*[^=]+\s*=+\s*$/u.test(trimmed)
    || (/^=+\s*[^=]+$/u.test(trimmed) && trimmed.length < 80);
}

export function splitSurfaceSentences(text: string): string[] {
  const out: string[] = [];
  let current = "";
  // A heading run ("== Life and career ==") ends a segment: the source's own section boundary, so the sentence after
  // it is not answered with the heading glued to its front. The heading text itself stays verbatim as its own segment.
  // A markdown ATX heading line is the same boundary in the other markup the corpus actually carries.
  const chars = [...text.replace(/\u0000/g, " ")
    .replace(/(={2,}[^=\r\n]+={2,})[ \t]*/gu, "$1\n")
    .replace(/(^|\n)([ \t]{0,3}#{1,6}[ \t]+[^\r\n]*?)[ \t]*(?=\r|\n|$)/gu, "$1$2\n")
    .normalize("NFC")];
  const push = () => {
    const clean = collapseSurfaceWhitespace(current);
    if (clean) out.push(clean);
    current = "";
  };
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index] ?? "";
    if (char === "\n" || char === "\r") {
      push();
      continue;
    }
    current += char;
    if (!isSentenceBoundarySymbol(char)) continue;
    let after = index + 1;
    while (after < chars.length && /[\p{Pe}\p{Pf}\p{Cf}"']/u.test(chars[after]!)) after++;
    const next = chars[after] ?? "";
    if ((!next || isSurfaceWhitespace(next) || after > index + 1 || sentenceBoundaryMayOmitWhitespace(chars, index))
      && shouldCloseSentence(chars, index)) {
      while (index + 1 < after) current += chars[++index];
      push();
    }
  }
  push();
  return out;
}

/**
 * Sentences of a span in tidySurfaceText space, segmented BEFORE the tidy
 * collapse destroys the boundaries that carry structure. Tidying first
 * glued a markdown heading onto the sentence after it ("# The Lighthouse
 * at Gull Rock Maren the lighthouse keeper climbs...", live 2026-12-17):
 * the heading line has no terminal punctuation, so once its newline became
 * a space nothing separated it from the prose. Here a heading line and a
 * blank-line paragraph break are segment boundaries, wrapped single
 * newlines join as the space tidy would have made them, and every returned
 * sentence is tidy-normalized -- a verbatim substring of tidySurfaceText of
 * the whole span, so excerpt verification downstream is unchanged.
 */
export function splitTidySurfaceSentences(text: string): string[] {
  const out: string[] = [];
  let block: string[] = [];
  const flush = () => {
    if (!block.length) return;
    for (const sentence of splitSurfaceSentences(block.join(" "))) {
      const tidy = tidySurfaceText(sentence);
      if (tidy) out.push(tidy);
    }
    block = [];
  };
  for (const line of text.split(/\r\n|\r|\n/u)) {
    if (!line.trim()) { flush(); continue; }
    if (ATX_HEADING_LINE.test(line)) {
      flush();
      const heading = tidySurfaceText(line);
      if (heading) out.push(heading);
      continue;
    }
    block.push(line);
  }
  flush();
  return out;
}

/** Exact source-coordinate ranges from the same Unicode sentence segmentation used by splitSurfaceSentences. */
export function surfaceSentenceRanges(text: string): Array<{ startUtf16: number; endUtf16: number }> {
  const chars = [...text];
  const utf16Offsets = new Array<number>(chars.length + 1);
  utf16Offsets[0] = 0;
  for (let index = 0; index < chars.length; index++) utf16Offsets[index + 1] = utf16Offsets[index]! + chars[index]!.length;
  const out: Array<{ startUtf16: number; endUtf16: number }> = [];
  let startCodePoint = 0;
  const push = (endCodePoint: number) => {
    if (chars.slice(startCodePoint, endCodePoint).some(char => !isSurfaceWhitespace(char))) {
      out.push({ startUtf16: utf16Offsets[startCodePoint]!, endUtf16: utf16Offsets[endCodePoint]! });
    }
    startCodePoint = endCodePoint;
  };
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index] ?? "";
    if (char === "\n" || char === "\r") {
      const after = char === "\r" && chars[index + 1] === "\n" ? index + 2 : index + 1;
      push(index);
      startCodePoint = after;
      index = after - 1;
      continue;
    }
    if (!isSentenceBoundarySymbol(char)) continue;
    let after = index + 1;
    while (after < chars.length && /[\p{Pe}\p{Pf}\p{Cf}"']/u.test(chars[after]!)) after++;
    const next = chars[after] ?? "";
    if ((!next || isSurfaceWhitespace(next) || after > index + 1 || sentenceBoundaryMayOmitWhitespace(chars, index))
      && shouldCloseSentence(chars, index)) {
      push(after);
      index = after - 1;
    }
  }
  push(chars.length);
  return out;
}

function sentenceBoundaryMayOmitWhitespace(chars: readonly string[], index: number): boolean {
  const boundary = chars[index] ?? "";
  if (!boundary) return false;
  if (boundary !== ".") return true;
  const previous = chars[index - 1] ?? "";
  const next = chars[index + 1] ?? "";
  return /\p{Letter}/u.test(previous)
    && /\p{Letter}/u.test(next)
    && previous.toLocaleLowerCase() === previous.toLocaleUpperCase()
    && next.toLocaleLowerCase() === next.toLocaleUpperCase();
}

export function ensureSurfaceSentence(text: string, boundary = ""): string {
  const clean = collapseSurfaceWhitespace(text);
  if (!clean) return "";
  const last = [...clean].at(-1) ?? "";
  return isSentenceBoundarySymbol(last) || !isSentenceBoundarySymbol(boundary)
    ? clean
    : `${clean}${boundary}`;
}

export function stripTerminalSentenceBoundary(text: string): string {
  const clean = collapseSurfaceWhitespace(text);
  const chars = [...clean];
  const last = chars.at(-1) ?? "";
  return isSentenceBoundarySymbol(last) ? chars.slice(0, -1).join("").trimEnd() : clean;
}

/**
 * Canonical answer-surface normalization: NFC, ASCII-whitespace collapse,
 * then consecutive-boundary-glyph collapse. Extracted verbatim from
 * mouth.ts's `tidySurface` (which now delegates here) -- this is the exact
 * space in which mouth's source-excerpt verification compares answers to
 * evidence text, exported so answer plans can build multi-sentence windows
 * that are verifiable substrings BY CONSTRUCTION instead of re-joined
 * cleaned fragments that no longer match the source. Any change here
 * changes excerpt verification; keep the two in lockstep by keeping
 * exactly one implementation.
 */
export function tidySurfaceText(text: string): string {
  return tidySurfaceTextMemo(text);
}

/**
 * 13.9% of one profiled turn was spent re-deriving this for strings it had
 * already normalized. The transform is pure, so the repeat work is pure
 * waste; see pure-memo.ts for why the cache is bounded on two axes.
 */
const tidySurfaceTextMemo = createStringMemo(computeTidySurfaceText, {
  maxEntries: 4096,
  // Deliberately high. maxKeyChars exists to stop one pathological input
  // evicting the working set, and maxTotalChars already bounds the memory --
  // so a low value here only excludes the inputs most worth caching. Measured
  // on a real turn: 82.5% hit rate but 3 calls landed over an 8192 cap, and
  // those were whole evidence texts run through a per-codepoint loop every
  // time, which was the single largest CPU consumer in the profile (18.8%).
  maxKeyChars: 262_144,
  maxTotalChars: 4_000_000
});

/** Exposed for tests: the uncached transform, and the memo's counters. */
export const tidySurfaceTextMemoStats = (): ReturnType<typeof tidySurfaceTextMemo.stats> => tidySurfaceTextMemo.stats();

function computeTidySurfaceText(text: string): string {
  const collapsed: string[] = [];
  let pending = false;
  for (const char of text.normalize("NFC")) {
    if (char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v") {
      pending = collapsed.length > 0;
      continue;
    }
    if (pending) collapsed.push(" ");
    pending = false;
    collapsed.push(char);
  }
  const base = collapsed.join("").trim();
  const out: string[] = [];
  let previous = "";
  for (const char of base) {
    if (isSentenceBoundarySymbol(char) && previous === char) continue;
    if ((char === ":" || char === ";" || char === "," || char === "،" || char === "、") && previous === char) continue;
    out.push(char);
    previous = char[char.length - 1] ?? "";
  }
  return out.join("");
}

/**
 * A surface that is one cased-alphabetic word of two or fewer letters
 * ("It", "He") is never a complete answer -- it is what a truncated
 * subject extraction looks like (verified live: a sealed-eval question
 * answered exactly "It"). Structural, not a word list: digits ("42"),
 * uncased scripts (a single CJK character is a complete word), and any
 * surface with a second unit or a third letter are all non-degenerate.
 * Shared by mouth admissibility and kernel candidate selection so a
 * degenerate candidate loses at ranking time, letting a real
 * evidence-plan candidate win instead of leaving the turn empty.
 */
export function isDegenerateBareSurface(text: string): boolean {
  const clean = collapseSurfaceWhitespace(text);
  if (!clean) return true;
  const units = clean.split(" ");
  if (units.length !== 1) return false;
  const unit = units[0] ?? "";
  const cased = [...unit].filter(char => char.toLocaleLowerCase() !== char.toLocaleUpperCase());
  if (!cased.length) return false;
  return [...unit].filter(char => !isSentenceBoundarySymbol(char)).length <= 2;
}

/**
 * Structural completeness of a prose surface, with zero language-specific
 * word lists: every sentence opens with something a sentence can open
 * with in a cased script (uppercase, digit, opening punctuation; uncased
 * scripts are exempt by construction), quotes and parentheses balance,
 * and the surface ends at a sentence boundary. These are exactly the
 * shapes stitching failures take (verified live: `Leonard Nimoy as Mr.
 * "Where No Man."` fails on quote balance, an image-caption tail fails on
 * its lowercase opener) -- while a well-formed COMPOSED sentence passes,
 * which is the point: this gates surface quality, never wording freedom.
 */
export function structurallyCompleteSurface(text: string): boolean {
  const clean = collapseSurfaceWhitespace(text);
  if (!clean) return false;
  const chars = [...clean];
  const last = chars.at(-1) ?? "";
  if (!isSentenceBoundarySymbol(last) && last !== "\"" && last !== "'" && last !== "”" && last !== "’") return false;
  let parens = 0;
  let quotes = 0;
  for (const char of chars) {
    if (char === "(") parens++;
    else if (char === ")") parens = parens - 1;
    else if (char === "\"") quotes++;
    if (parens < 0) return false;
  }
  if (parens !== 0 || quotes % 2 === 1) return false;
  for (const sentence of splitSurfaceSentences(clean)) {
    const first = [...sentence][0] ?? "";
    const cased = first.toLocaleLowerCase() !== first.toLocaleUpperCase();
    if (cased && first !== first.toLocaleUpperCase()) return false;
  }
  return true;
}

export function collapseSurfaceWhitespace(text: string): string {
  let out = "";
  let pendingSpace = false;
  for (const char of text.replace(/\u0000/g, " ").normalize("NFC")) {
    if (isSurfaceWhitespace(char)) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) out += " ";
    pendingSpace = false;
    out += char;
  }
  return out.trim();
}

export function surfaceUnits(text: string): string[] {
  const units: string[] = [];
  let current = "";
  for (const char of text.replace(/\u0000/g, " ").normalize("NFKC").toLocaleLowerCase()) {
    if (isSurfaceUnitChar(char)) {
      current += char;
      continue;
    }
    if (current) units.push(current);
    current = "";
  }
  if (current) units.push(current);
  return units.filter(Boolean);
}

/** The characters that join a word when they sit between two word characters, and separate when they do not. */
const WORD_INTERNAL_JOINERS = new Set([".", "-"]);

/**
 * A joiner with a word character on both sides and no space is inside the word; the same character followed by a
 * space ends it.
 *
 * "letter. " is a boundary. "letter.letter" is a host name, a file name, an identifier or a decimal. "letter-letter"
 * is a compound or a designation. Splitting either invents a token the source never wrote, and both were measured:
 * the source reads "TrekMovie.com" and the system answered "TrekMovie", and the source reads "Xylor-7" and the system
 * answered "Xylor", because the name extractor drew words from a tokenizer that split on every one of these and then
 * stopped at the first fragment that did not look like a name. The rule needs no word list and no language, because
 * it is about what surrounds the character rather than what the word means.
 */
export function isWordInternalJoiner(chars: readonly string[], index: number): boolean {
  if (!WORD_INTERNAL_JOINERS.has(chars[index] ?? "")) return false;
  return isSurfaceUnitChar(chars[index - 1] ?? "") && isSurfaceUnitChar(chars[index + 1] ?? "");
}

export function surfaceWords(text: string): string[] {
  const words: string[] = [];
  const chars = [...text.replace(/\u0000/g, " ").normalize("NFKC")];
  let current = "";
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index] ?? "";
    if (isSurfaceUnitChar(char) || char === "'" || char === "\u2019" || isWordInternalJoiner(chars, index)) {
      current += char;
      continue;
    }
    if (current) words.push(current);
    current = "";
  }
  if (current) words.push(current);
  return words.filter(Boolean);
}

/** Recover casing from attested sentence interiors, without a language vocabulary. */
export function sourceDerivedCasingHints(texts: readonly string[]): Record<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const text of texts) {
    for (const sentence of splitSurfaceSentences(text)) {
      // Sentence-initial capitalization does not establish lexical casing.
      for (const word of surfaceWords(sentence).slice(1)) {
        if (!hasCasedLetter(word)) continue;
        const key = word.toLocaleLowerCase();
        const variants = counts.get(key) ?? new Map<string, number>();
        variants.set(word, (variants.get(word) ?? 0) + 1);
        counts.set(key, variants);
      }
    }
  }
  const hints: Record<string, string> = Object.create(null);
  for (const [key, variants] of counts) {
    const ranked = [...variants].sort((a, b) => b[1] - a[1]);
    const top = ranked[0]!;
    if (top[0] !== key && (!ranked[1] || top[1] > ranked[1][1])) hints[key] = top[0];
  }
  return hints;
}

export function hasCasedLetter(value: string): boolean {
  for (const char of value) {
    if (!isSurfaceLetter(char)) continue;
    if (char.toLocaleLowerCase() !== char.toLocaleUpperCase()) return true;
  }
  return false;
}

export function hasUppercaseLetter(value: string): boolean {
  for (const char of value) {
    if (!isSurfaceLetter(char)) continue;
    if (char.toLocaleLowerCase() === char.toLocaleUpperCase()) continue;
    if (char === char.toLocaleUpperCase()) return true;
  }
  return false;
}

export function hasUncasedNonLatinLetter(value: string): boolean {
  for (const char of value) {
    if (!isSurfaceLetter(char)) continue;
    if (char.toLocaleLowerCase() !== char.toLocaleUpperCase()) continue;
    if (!/\p{Script=Latin}/u.test(char)) return true;
  }
  return false;
}

export function isSurfaceLetter(char: string): boolean {
  return char.toLocaleLowerCase() !== char.toLocaleUpperCase() || /\p{Letter}/u.test(char);
}

export function isSurfaceUnitChar(char: string): boolean {
  return /\p{Letter}|\p{Number}/u.test(char) || char === "_";
}

function isSurfaceWhitespace(char: string): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f" || char === "\v" || /\p{Separator}/u.test(char);
}

function shouldCloseSentence(chars: readonly string[], boundaryIndex: number): boolean {
  const boundary = chars[boundaryIndex] ?? "";
  if (boundary !== ".") return true;
  if (isSingleLetterInitial(chars, boundaryIndex)) return false;
  if (isTitleCaseAbbreviation(chars, boundaryIndex)) return false;
  return true;
}

/**
 * A two-letter title-case token before a period, followed by a capitalized
 * continuation, is an abbreviation ("Lt. Commander", "Dr. Mark", "Mr.
 * Spock"), not a sentence end -- splitting there produced excerpt windows
 * truncated mid-title (verified live: "Chief Engineer Lt." as a complete
 * "sentence"). Structural, not a word list: the shape (exactly two
 * letters, initial capital, lowercase second letter, capitalized next
 * word) is what Latin-script abbreviated titles look like in any
 * language, two-letter capitalized words that genuinely END a sentence
 * are vanishingly rare, and all-caps acronyms ("NBC.") keep closing
 * because their second letter is not lowercase.
 */
function isTitleCaseAbbreviation(chars: readonly string[], boundaryIndex: number): boolean {
  const previous = previousSurfaceToken(chars, boundaryIndex);
  const letters = [...previous];
  if (letters.length !== 2) return false;
  const first = letters[0] ?? "";
  const second = letters[1] ?? "";
  if (first.toLocaleLowerCase() === first.toLocaleUpperCase() || first !== first.toLocaleUpperCase()) return false;
  if (second.toLocaleLowerCase() === second.toLocaleUpperCase() || second !== second.toLocaleLowerCase()) return false;
  const next = nextVisibleChar(chars, boundaryIndex + 1);
  if (!next || !isSurfaceLetter(next)) return false;
  return next.toLocaleLowerCase() !== next.toLocaleUpperCase() && next === next.toLocaleUpperCase();
}

function isSingleLetterInitial(chars: readonly string[], boundaryIndex: number): boolean {
  const previous = previousSurfaceToken(chars, boundaryIndex);
  if (!previous || [...previous].length !== 1) return false;
  if (!isSurfaceLetter(previous)) return false;
  const next = nextVisibleChar(chars, boundaryIndex + 1);
  return !next || isOpeningPunctuation(next) || isSurfaceLetter(next) || /\p{Number}/u.test(next);
}

function previousSurfaceToken(chars: readonly string[], boundaryIndex: number): string {
  let token = "";
  for (let index = boundaryIndex - 1; index >= 0; index--) {
    const char = chars[index] ?? "";
    if (isSurfaceUnitChar(char)) {
      token = `${char}${token}`;
      continue;
    }
    break;
  }
  return token;
}

function nextVisibleChar(chars: readonly string[], startIndex: number): string | undefined {
  for (let index = startIndex; index < chars.length; index++) {
    const char = chars[index] ?? "";
    if (isSurfaceWhitespace(char) || isOpeningPunctuation(char)) continue;
    return char;
  }
  return undefined;
}

function isOpeningPunctuation(char: string): boolean {
  return char === "\"" || char === "'" || char === "\u2018" || char === "\u201c" || char === "\u00ab" || char === "(" || char === "[" || char === "{";
}
