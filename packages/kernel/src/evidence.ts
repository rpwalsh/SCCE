// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { ContentHash, EvidenceSpan, JsonValue, LanguageProfile, SourceId, SourceTrust, SourceVersionDerivation, SourceVersionId } from "./types.js";
import type { BlobStore } from "./storage.js";
import type { IdFactory } from "./ids.js";
import type { Hasher } from "./types.js";
import { anchorFeatureSet, clamp01, entropy, featureSet, symbolizeData, toJsonValue } from "./primitives.js";

export interface EvidenceExtractionInput {
  sourceId: SourceId;
  sourceVersionId: SourceVersionId;
  namespace: string;
  uri: string;
  mediaType: string;
  text: string;
  languageProfile: LanguageProfile;
  sourceTrust: SourceTrust;
  observedAt: number;
  maxChunkBytes: number;
  metadata?: JsonValue;
  /** Internal source-version lineage written by the ingestion lane. */
  sourceVersionDerivation?: SourceVersionDerivation;
  exactSourceText?: boolean;
}

export interface ExtractedEvidence {
  spans: EvidenceSpan[];
  sections: SectionBoundary[];
  diagnostics: EvidenceExtractionDiagnostics;
}

export interface SectionBoundary {
  index: number;
  title: string;
  charStart: number;
  charEnd: number;
  byteStart: number;
  byteEnd: number;
  depth: number;
}

export interface EvidenceExtractionDiagnostics {
  byteLength: number;
  charLength: number;
  symbolCount: number;
  spanCount: number;
  sectionCount: number;
  meanSpanBytes: number;
  lexicalEntropy: number;
  structuralConfidence: number;
  warnings: string[];
}

export function createEvidenceExtractor(deps: { idFactory: IdFactory; hasher: Hasher }) {
  return {
    extract(input: EvidenceExtractionInput): ExtractedEvidence {
      // Exact source derivatives are already canonical and must not be rewritten.
      // The legacy/default NFC path remains for callers that intentionally bind
      // their source version to normalized bytes.
      const normalized = input.exactSourceText
        ? input.text
        : input.text.replace(/\u0000/g, " ").normalize("NFC");
      const byteIndex = buildByteIndex(normalized);
      const sections = detectSections(normalized, byteIndex);
      const chunks = segmentByParagraphs(normalized, input.maxChunkBytes, byteIndex);
      const symbols = symbolizeData(normalized);
      const lexicalEntropy = entropy(symbols.map(symbol => Math.max(1, symbol.length)));
      const structuralConfidence = computeStructuralConfidence({ text: normalized, mediaType: input.mediaType, sections, chunks });
      const warnings = diagnosticsWarnings(input, normalized, chunks);
      const spans: EvidenceSpan[] = chunks.map((chunk, index) => {
        const chunkBytes = Buffer.from(chunk.text, "utf8");
        const contentHash = deps.idFactory.contentHash(chunkBytes);
        const chunkId = deps.idFactory.chunkId({ sourceVersionId: input.sourceVersionId, byteStart: chunk.byteStart, byteEnd: chunk.byteEnd, chunkHash: contentHash });
        const evidenceId = deps.idFactory.evidenceId({ sourceVersionId: input.sourceVersionId, byteStart: chunk.byteStart, byteEnd: chunk.byteEnd, spanHash: contentHash });
        const structural = sectionForChunk(sections, chunk);
        const features = evidenceFeatureSet(chunk.text);
        const alpha = evidenceAlpha({ features, structuralConfidence, chunk, lexicalEntropy, mediaType: input.mediaType });
        return {
          id: evidenceId,
          sourceId: input.sourceId,
          sourceVersionId: input.sourceVersionId,
          chunkId,
          contentHash,
          mediaType: input.mediaType,
          byteStart: chunk.byteStart,
          byteEnd: chunk.byteEnd,
          charStart: chunk.charStart,
          charEnd: chunk.charEnd,
          text: chunk.text,
          textPreview: compactEvidencePreview(chunk.text),
          languageHints: {
            profileId: input.languageProfile.id,
            scripts: input.languageProfile.scripts.slice(0, 6),
            direction: input.languageProfile.direction,
            symbolShapes: input.languageProfile.symbolShapes.slice(0, 12)
          },
          scriptHints: {
            direction: input.languageProfile.direction,
            dominantScripts: input.languageProfile.scripts.slice(0, 4),
            section: structural ? { title: structural.title, depth: structural.depth, index: structural.index } : null
          },
          trustVector: {
            namespace: input.namespace,
            sourceTrust: input.sourceTrust,
            structuralConfidence,
            lexicalEntropy,
            mediaType: input.mediaType,
            warnings: warnings.slice(0, 4)
          },
          provenance: {
            uri: input.uri,
            sourceVersionId: input.sourceVersionId,
            chunkHash: contentHash,
            extractor: extractorName(input.mediaType),
            charRange: [chunk.charStart, chunk.charEnd],
            byteRange: [chunk.byteStart, chunk.byteEnd],
            section: structural ? structural.title : null,
            sourceVersionDerivation: toJsonValue(input.sourceVersionDerivation ?? null),
            metadata: narrowExhibitedContentToChunk(input.metadata, chunk) ?? null
          },
          features,
          status: "quarantined",
          alpha,
          observedAt: input.observedAt
        };
      });
      return {
        spans,
        sections,
        diagnostics: {
          byteLength: Buffer.byteLength(normalized, "utf8"),
          charLength: [...normalized].length,
          symbolCount: symbols.length,
          spanCount: spans.length,
          sectionCount: sections.length,
          meanSpanBytes: spans.length ? spans.reduce((sum, span) => sum + (span.byteEnd - span.byteStart), 0) / spans.length : 0,
          lexicalEntropy,
          structuralConfidence,
          warnings
        }
      };
    }
  };
}

interface ByteIndexedChar {
  char: string;
  charStart: number;
  charEnd: number;
  byteStart: number;
  byteEnd: number;
  utf16Start: number;
  utf16End: number;
}

interface ChunkBoundary {
  text: string;
  charStart: number;
  charEnd: number;
  byteStart: number;
  byteEnd: number;
}

function buildByteIndex(text: string): ByteIndexedChar[] {
  const out: ByteIndexedChar[] = [];
  let charOffset = 0;
  let byteOffset = 0;
  let utf16Offset = 0;
  for (const char of text) {
    const size = Buffer.byteLength(char, "utf8");
    out.push({ char, charStart: charOffset, charEnd: charOffset + 1, byteStart: byteOffset, byteEnd: byteOffset + size,
      utf16Start: utf16Offset, utf16End: utf16Offset + char.length });
    charOffset++;
    byteOffset += size;
    utf16Offset += char.length;
  }
  return out;
}

/**
 * A span carries the exhibited intervals that fall inside it, not its whole file's.
 *
 * The file's metadata is stamped on every span, so mouth.ts's 1,647 literal intervals would have been replicated
 * across all 115 of its spans: 2.9MB of provenance for one file, against a corpus average of 58KB per span.
 * Coordinates stay file-absolute, because that is the space the span's own `charRange` is recorded in. Pure.
 */
function narrowExhibitedContentToChunk(metadata: JsonValue | undefined, chunk: ChunkBoundary): JsonValue | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return metadata;
  const record = metadata as Record<string, JsonValue>;
  const block = record.exhibitedContent;
  if (!block || typeof block !== "object" || Array.isArray(block)) return metadata;
  const ranges = (block as Record<string, JsonValue>).ranges;
  if (!Array.isArray(ranges)) return metadata;
  const overlapping = ranges.filter(range =>
    Array.isArray(range) && Number(range[0]) < chunk.charEnd && Number(range[1]) > chunk.charStart);
  if (overlapping.length === ranges.length) return metadata;
  return { ...record, exhibitedContent: { ...(block as Record<string, JsonValue>), ranges: overlapping as JsonValue } };
}

function segmentByParagraphs(text: string, maxBytes: number, byteIndex: ByteIndexedChar[]): ChunkBoundary[] {
  const paragraphs = paragraphBoundaries(text, byteIndex);
  const chunks: ChunkBoundary[] = [];
  let current: ChunkBoundary | undefined;
  for (const paragraph of paragraphs) {
    if (!paragraph.text.trim()) continue;
    const nextBytes = (current ? current.byteEnd - current.byteStart : 0) + (paragraph.byteEnd - paragraph.byteStart);
    if (current && nextBytes > maxBytes) {
      chunks.push(current);
      current = undefined;
    }
    if (paragraph.byteEnd - paragraph.byteStart > maxBytes) {
      chunks.push(...splitOversized(paragraph, maxBytes, byteIndex));
      continue;
    }
    current = current ? mergeChunks(current, paragraph, text, byteIndex) : paragraph;
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : text ? [{ text, charStart: 0, charEnd: [...text].length, byteStart: 0, byteEnd: Buffer.byteLength(text, "utf8") }] : [];
}

function paragraphBoundaries(text: string, byteIndex: ByteIndexedChar[]): ChunkBoundary[] {
  const out: ChunkBoundary[] = [];
  const re = /\S[\s\S]*?(?=\n\s*\n|$)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const raw = match[0];
    const charStart = codePointOffsetAtUtf16(byteIndex, match.index);
    const charEnd = charStart + [...raw].length;
    out.push({ text: raw, charStart, charEnd, byteStart: byteAt(byteIndex, charStart), byteEnd: byteAt(byteIndex, charEnd) });
    if (match.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

function splitOversized(chunk: ChunkBoundary, maxBytes: number, byteIndex: ByteIndexedChar[]): ChunkBoundary[] {
  const out: ChunkBoundary[] = [];
  let start = chunk.charStart;
  let cursor = chunk.charStart;
  let bytes = 0;
  const chars = [...chunk.text];
  for (const char of chars) {
    const size = Buffer.byteLength(char, "utf8");
    if (bytes > 0 && bytes + size > maxBytes) {
      const relativeStart = start - chunk.charStart;
      const relativeEnd = cursor - chunk.charStart;
      out.push(boundary(chars.slice(relativeStart, relativeEnd).join(""), start, cursor, byteIndex));
      start = cursor;
      bytes = 0;
    }
    bytes += size;
    cursor++;
  }
  if (cursor > start) {
    const relativeStart = start - chunk.charStart;
    out.push(boundary(chars.slice(relativeStart).join(""), start, cursor, byteIndex));
  }
  return out;
}

function boundary(text: string, charStart: number, charEnd: number, byteIndex: ByteIndexedChar[]): ChunkBoundary {
  return { text, charStart, charEnd, byteStart: byteAt(byteIndex, charStart), byteEnd: byteAt(byteIndex, charEnd) };
}

function mergeChunks(left: ChunkBoundary, right: ChunkBoundary, fullText: string, byteIndex: ByteIndexedChar[]): ChunkBoundary {
  return {
    text: fullText.slice(utf16AtCodePoint(byteIndex, left.charStart), utf16AtCodePoint(byteIndex, right.charEnd)),
    charStart: left.charStart,
    charEnd: right.charEnd,
    byteStart: left.byteStart,
    byteEnd: right.byteEnd
  };
}

function byteAt(byteIndex: ByteIndexedChar[], charOffset: number): number {
  if (charOffset <= 0) return 0;
  if (charOffset >= byteIndex.length) return byteIndex[byteIndex.length - 1]?.byteEnd ?? 0;
  return byteIndex[charOffset]?.byteStart ?? byteIndex[byteIndex.length - 1]?.byteEnd ?? 0;
}

function codePointOffsetAtUtf16(byteIndex: ByteIndexedChar[], utf16Offset: number): number {
  let low = 0;
  let high = byteIndex.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (byteIndex[middle]!.utf16Start < utf16Offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

function utf16AtCodePoint(byteIndex: ByteIndexedChar[], offset: number): number {
  return byteIndex[offset]?.utf16Start ?? byteIndex.at(-1)?.utf16End ?? 0;
}

function detectSections(text: string, byteIndex: ByteIndexedChar[]): SectionBoundary[] {
  const sections: SectionBoundary[] = [];
  const linePattern = /[^\n]*(?:\n|$)/g;
  let match: RegExpExecArray | null;
  while ((match = linePattern.exec(text))) {
    const lineWithEnding = match[0];
    if (!lineWithEnding) break;
    const line = lineWithEnding.endsWith("\n") ? lineWithEnding.slice(0, -1) : lineWithEnding;
    const trimmed = line.trim();
    const markdown = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    const numbered = /^(\d+(?:\.\d+)*)\s+(.{3,160})$/.exec(trimmed);
    const allCaps = trimmed.length >= 4 && trimmed.length <= 96 && trimmed === trimmed.toUpperCase() && /\p{Letter}/u.test(trimmed);
    if (markdown || numbered || allCaps) {
      const title = markdown ? markdown[2] ?? trimmed : numbered ? numbered[2] ?? trimmed : trimmed;
      const depth = markdown ? (markdown[1]?.length ?? 1) : numbered ? (numbered[1]?.split(".").length ?? 1) : 1;
      const utf16Start = match.index + line.indexOf(trimmed);
      const utf16End = utf16Start + trimmed.length;
      const charStart = codePointOffsetAtUtf16(byteIndex, utf16Start);
      const charEnd = codePointOffsetAtUtf16(byteIndex, utf16End);
      sections.push({
        index: sections.length,
        title: title.trim(),
        depth,
        charStart,
        charEnd,
        byteStart: byteAt(byteIndex, charStart),
        byteEnd: byteAt(byteIndex, charEnd)
      });
    }
  }
  return sections;
}

function sectionForChunk(sections: SectionBoundary[], chunk: ChunkBoundary): SectionBoundary | undefined {
  let selectedBoundary: SectionBoundary | undefined;
  for (const section of sections) {
    if (section.charStart <= chunk.charStart) selectedBoundary = section;
    else break;
  }
  return selectedBoundary;
}

/**
 * Anchor features ARE the retrieval index, so this budget decides what is
 * findable at all. They are also the ONLY features stored on
 * evidence_spans (schema 47): the base sym/bi/tri/char set is a pure
 * function of the span text, which hydration already reconstructs exactly
 * from the canonical source body, so storing it paid heap + GIN postings
 * (42,012 of 221,605 postings, ~2.3MB of the 10.5MB features GIN on the
 * 166-article slice) for data every reader can recompute. The former
 * structural features (span-index/span-mod/section/section-depth/density)
 * had no reader at all -- section identity lives in scriptHints and
 * provenance -- and are deleted, not stored or recomputed.
 */
export const EVIDENCE_ANCHOR_FEATURE_LIMIT = 3072;
const EVIDENCE_FEATURE_LIMIT = 4096;
const EVIDENCE_BASE_FEATURE_LIMIT = 900;

/** The in-memory feature set: anchors first (retrieval value), then the recomputable base set. */
export function evidenceFeatureSet(text: string): string[] {
  const anchors = anchorFeatureSet(text, EVIDENCE_ANCHOR_FEATURE_LIMIT);
  const base = featureSet(text, EVIDENCE_BASE_FEATURE_LIMIT);
  // Ordered by retrieval value, then truncated -- never sorted first.
  //
  // The previous `.sort().slice(0, 1100)` truncated ALPHABETICALLY, which
  // is a systematically biased cut rather than a neutral one: every term
  // late in the alphabet was dropped first. Live proof from this corpus --
  // the Ada Lovelace article's alphabetically-last surviving feature was
  // `sym:lovelace`, so `sym:zaragoza` (and everything after "l") was never
  // indexed, and "which building at Zaragoza University..." could not
  // retrieve the one document that answers it. Sorting also placed the
  // whole `anchor:*` namespace first purely because "a" sorts early, and
  // the cap then decided how many of them survived by accident.
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const group of [anchors, base]) {
    for (const feature of group) {
      if (seen.has(feature)) continue;
      seen.add(feature);
      ordered.push(feature);
    }
  }
  return ordered.slice(0, EVIDENCE_FEATURE_LIMIT);
}

/** The base (non-anchor) features, recomputed from exact span text on hydration and in graphbuild. */
export function evidenceBaseFeatures(text: string): string[] {
  return featureSet(text, EVIDENCE_BASE_FEATURE_LIMIT);
}

export function isStoredEvidenceFeature(feature: string): boolean {
  return feature.startsWith("anchor:bi:") || feature.startsWith("anchor:sym:");
}

/**
 * The stored projection of a span's features: anchor:* only, order and
 * duplicates collapsed. Carried sym:/bi: features convert to their anchor
 * spelling instead of being dropped: most duplicate an anchor already
 * present and collapse, but title/identity features stamped by ingestion
 * lanes exist only in that spelling, and converting them keeps the span
 * findable by its source title. (Measured alternative -- stamping title
 * features directly as anchors and recomputing graphbuild chunk features
 * from text -- grew graph_nodes by ~4MB on the slice, more than the
 * ~0.5MB of evidence GIN the conversion costs.) A span whose producer
 * supplied features but no anchors or convertible features derives its
 * anchors from its text rather than becoming unsearchable; a span with
 * no features at all stays featureless on purpose (annotation and
 * engineering spans).
 */
export function storedEvidenceFeatures(features: readonly string[], text: string): string[] {
  const anchors: string[] = [];
  const seen = new Set<string>();
  for (const feature of features) {
    const stored = isStoredEvidenceFeature(feature) ? feature
      : feature.startsWith("sym:") || feature.startsWith("bi:") ? `anchor:${feature}`
      : undefined;
    if (!stored || seen.has(stored)) continue;
    seen.add(stored);
    anchors.push(stored);
  }
  if (anchors.length || !features.length) return anchors;
  const derived = anchorFeatureSet(text, EVIDENCE_ANCHOR_FEATURE_LIMIT);
  return derived.length ? derived : [...new Set(features)];
}

/**
 * Rebuild the in-memory set from the stored anchors plus the base set
 * recomputed from the exact text. Legacy rows that still carry base or
 * structural features keep them (deduplicated); the schema-47 migration
 * strips them from storage. A featureless stored span stays featureless.
 */
export function hydratedEvidenceFeatures(stored: readonly string[], text: string): string[] {
  if (!stored.length) return [];
  // Storage converts carried sym:/bi: to anchor spelling; the conversions
  // whose units are not clean anchor units (punctuation-bearing tokens)
  // match no query translation and duplicate the base set recomputed
  // below, so they do not re-enter the in-memory set. Clean conversions
  // are title/identity anchors and stay.
  const cleanAnchor = (feature: string): boolean => {
    const body = feature.startsWith("anchor:sym:") ? feature.slice("anchor:sym:".length)
      : feature.startsWith("anchor:bi:") ? feature.slice("anchor:bi:".length) : undefined;
    return body === undefined || body.split("|").every(unit => /^[\p{Letter}\p{Number}\p{Mark}]+$/u.test(unit));
  };
  const ordered = [...new Set(stored.filter(cleanAnchor))];
  const seen = new Set(ordered);
  for (const feature of evidenceBaseFeatures(text)) {
    if (seen.has(feature)) continue;
    seen.add(feature);
    ordered.push(feature);
  }
  return ordered;
}

function evidenceAlpha(input: { features: string[]; structuralConfidence: number; chunk: ChunkBoundary; lexicalEntropy: number; mediaType: string }): number {
  const byteMass = Math.log2(2 + Math.max(0, input.chunk.byteEnd - input.chunk.byteStart)) / 18;
  const featureMass = Math.log2(2 + input.features.length) / 14;
  const entropyMass = clamp01(input.lexicalEntropy / 12);
  const mediaPrior = input.mediaType.includes("pdf") || input.mediaType.includes("word") ? 0.72 : input.mediaType.startsWith("text/") ? 0.78 : 0.62;
  return clamp01(0.12 + 0.25 * byteMass + 0.25 * featureMass + 0.18 * input.structuralConfidence + 0.12 * entropyMass + 0.08 * mediaPrior);
}

function computeStructuralConfidence(input: { text: string; mediaType: string; sections: SectionBoundary[]; chunks: ChunkBoundary[] }): number {
  const lineCount = input.text.split(/\n/).length;
  const sectionMass = clamp01(Math.log2(1 + input.sections.length) / 5);
  const chunkMass = input.chunks.length > 0 ? 0.45 : 0;
  const lineMass = clamp01(Math.log2(1 + lineCount) / 8);
  const mediaMass = input.mediaType.startsWith("text/") || input.mediaType.includes("pdf") || input.mediaType.includes("word") ? 0.8 : 0.55;
  return clamp01(0.2 * sectionMass + 0.35 * chunkMass + 0.25 * lineMass + 0.2 * mediaMass);
}

function diagnosticsWarnings(input: EvidenceExtractionInput, text: string, chunks: ChunkBoundary[]): string[] {
  const warnings: string[] = [];
  if (!text.trim()) warnings.push("empty-text");
  if (Buffer.byteLength(text, "utf8") > input.maxChunkBytes && chunks.length <= 1) warnings.push("chunking-did-not-split-large-source");
  if (!input.mediaType) warnings.push("missing-media-type");
  if (input.languageProfile.entropy < 0.25) warnings.push("low-language-entropy");
  return warnings;
}

function extractorName(mediaType: string): string {
  if (mediaType.includes("pdf")) return "pdf-text-layout";
  if (mediaType.includes("word") || mediaType.includes("officedocument")) return "docx-xml-text";
  if (mediaType.startsWith("image/")) return "ocr-text";
  if (mediaType.includes("spreadsheet") || mediaType.includes("excel")) return "spreadsheet-cells";
  return "unicode-text";
}

/**
 * The canonical preview: a pure function of the span text. Storage keeps
 * it only when a producer supplied a different preview; the canonical
 * value is stored blank and recomputed on hydration (208KB on the slice).
 */
export function compactEvidencePreview(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 700);
}

export function evidenceAuditRecord(span: EvidenceSpan): JsonValue {
  return toJsonValue({
    id: span.id,
    sourceVersionId: span.sourceVersionId,
    byteRange: [span.byteStart, span.byteEnd],
    charRange: [span.charStart, span.charEnd],
    contentHash: span.contentHash,
    featureCount: span.features.length,
    alpha: span.alpha,
    status: span.status,
    provenance: span.provenance
  });
}

/** Publish evidence only as verified byte ranges of its one canonical source body. */
export async function putSpanBlobs(
  blobs: Pick<BlobStore, "putRanges">,
  spans: readonly { text: string; contentHash?: ContentHash; byteStart?: number; byteEnd?: number }[],
  mediaType: string,
  canonical: { contentHash: ContentHash; bytes: Uint8Array }
): Promise<void> {
  if (!spans.length) return;
  const bytes = Buffer.from(canonical.bytes.buffer, canonical.bytes.byteOffset, canonical.bytes.byteLength);
  const ranges: Parameters<BlobStore["putRanges"]>[0][number][] = [];
  for (const span of spans) {
    const start = span.byteStart, end = span.byteEnd;
    if (!span.contentHash || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)
      || start! < 0 || end! < start! || end! > bytes.length
      || !bytes.subarray(start!, end!).equals(Buffer.from(span.text, "utf8"))) {
      throw new Error("evidence chunk is not an exact range of its canonical source");
    }
    ranges.push({ contentHash: span.contentHash, parentHash: canonical.contentHash,
      byteStart: start!, byteEnd: end!, mediaType });
  }
  await blobs.putRanges(ranges, canonical);
}
