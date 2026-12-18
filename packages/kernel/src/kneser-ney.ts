// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { clamp01, symbolizeData, toJsonValue } from "./primitives.js";
import type { JsonValue } from "./types.js";
import {
  realizeSourceOwnedSurface,
  type SourceOwnedSurfaceTraceStep
} from "./source-owned-surface.js";

export const KNESER_NEY_SCHEMA = "scce.kneser_ney.v2" as const;
const MAX_SUCCESSORS_PER_CONTEXT = 256;
const MAX_BASE_CONTINUATIONS = 128;

export interface KneserNeyModel {
  schema: typeof KNESER_NEY_SCHEMA;
  /** True source identity (e.g. profileId) when known -- a long text trained in chunks yields several KneserNeyModel objects that must still count as one document for cross-source comparisons. Undefined for freshly-trained/reconstructed models with no persisted source to key on. */
  sourceKey?: string;
  order: number;
  discount: number;
  observedSymbolCount: number;
  vocabularySize: number;
  counts: Record<string, number>;
  contextCounts: Record<string, number>;
  continuationCounts: Record<string, number>;
  contextContinuationTypes: Record<string, number>;
  totalContinuationTypes: number;
  unigramCounts: Record<string, number>;
  totalUnigramCount: number;
  vocabulary: string[];
  successorIndex: Record<string, string[]>;
  successorOverflowCounts: Record<string, number>;
  backoffWeights: Record<string, number>;
  baseContinuations: string[];
}

export interface KneserNeyPrediction {
  symbol: string;
  probability: number;
  logProbability: number;
}

export interface KneserNeyDiagnostics {
  order: number;
  discount: number;
  observedSymbolCount: number;
  vocabularySize: number;
  orderSummary: Array<{ order: number; grams: number; contexts: number }>;
  perplexity: number;
  entropyRate: number;
  topContinuations: KneserNeyPrediction[];
}

export interface BoundedProseContinuation {
  symbols: string[];
  text: string;
  logProbability: number;
  averageLogProbability: number;
  stoppedBy: "eos" | "generationExtent" | "probabilityFloor";
  trace: KneserNeyPrediction[];
  realizationTrace: SourceOwnedSurfaceTraceStep[];
  unresolvedBoundaries: number;
  realizationStatus: "resolved" | "preserved_source_span" | "unresolved";
  requiredAction?: "try_alternate_derivation" | "request_additional_evidence";
}

export function trainKneserNey(text: string | readonly string[], options: { order?: number; discount?: number; vocabularyLimit?: number } = {}): KneserNeyModel {
  const order = Math.max(1, Math.min(6, Math.floor(options.order ?? 3)));
  const symbols = normalizeSymbols(text);
  const vocabulary = topVocabulary(symbols, options.vocabularyLimit ?? 20000);
  const vocabSet = new Set(vocabulary);
  const normalized = symbols.map(symbol => vocabSet.has(symbol) ? symbol : "<unk>");
  const padded = [...Array(order - 1).fill("<s>"), ...normalized, "</s>"];
  const counts = new Map<string, number>();
  const contextCounts = new Map<string, number>();
  const continuationContexts = new Map<string, Set<string>>();
  const contextContinuationTypes = new Map<string, Set<string>>();
  const successorCounts = new Map<string, Map<string, number>>();
  const unigramCounts = new Map<string, number>();
  for (const symbol of [...normalized, "</s>"]) unigramCounts.set(symbol, (unigramCounts.get(symbol) ?? 0) + 1);
  for (let n = 1; n <= order; n++) {
    for (let i = 0; i <= padded.length - n; i++) {
      const gram = padded.slice(i, i + n);
      const key = gramKey(gram);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (n > 1) {
        const context = gramKey(gram.slice(0, -1));
        const symbol = gram[gram.length - 1]!;
        contextCounts.set(context, (contextCounts.get(context) ?? 0) + 1);
        if (!continuationContexts.has(symbol)) continuationContexts.set(symbol, new Set());
        continuationContexts.get(symbol)!.add(context);
        if (!contextContinuationTypes.has(context)) contextContinuationTypes.set(context, new Set());
        contextContinuationTypes.get(context)!.add(symbol);
        const successors = successorCounts.get(context) ?? new Map<string, number>();
        successors.set(symbol, (successors.get(symbol) ?? 0) + 1);
        successorCounts.set(context, successors);
      }
    }
  }
  // Discount estimated from the training counts (Chen & Goodman modified
  // Kneser-Ney single-discount estimator D = n1 / (n1 + 2*n2), where n1/n2
  // count highest-order grams seen once/twice) unless the caller pins one.
  // The previous fixed 0.75 was a literature typical value applied to every
  // corpus regardless of its count-of-counts profile.
  const discount = options.discount === undefined
    ? estimateKneserNeyDiscount(counts, order)
    : clamp01(options.discount);
  const continuationCounts = new Map<string, number>();
  for (const [symbol, contexts] of continuationContexts) continuationCounts.set(symbol, contexts.size);
  const totalContinuationTypes = [...continuationContexts.values()].reduce((sum, contexts) => sum + contexts.size, 0);
  const compiledContextContinuationTypes = new Map<string, number>();
  for (const [key, set] of contextContinuationTypes) {
    compiledContextContinuationTypes.set(key, set.size);
  }
  const compiled = compileSuccessorIndexes({
    successorCounts,
    continuationCounts,
    unigramCounts,
    contextCounts,
    contextContinuationTypes: compiledContextContinuationTypes,
    discount
  });

  const contextContinuationTypeRecord = Object.fromEntries(compiledContextContinuationTypes);
  const observedSymbolCount = normalized.length;

  // The returned model owns plain records and arrays. Release the temporary
  // counting graph before materializing those records so a large shard does
  // not keep both representations live through the return expression.
  for (const successors of successorCounts.values()) successors.clear();
  successorCounts.clear();
  continuationContexts.clear();
  contextContinuationTypes.clear();
  compiledContextContinuationTypes.clear();
  vocabSet.clear();
  normalized.length = 0;
  padded.length = 0;

  const countRecord = Object.fromEntries(counts);
  counts.clear();
  const contextCountRecord = Object.fromEntries(contextCounts);
  contextCounts.clear();
  const continuationCountRecord = Object.fromEntries(continuationCounts);
  continuationCounts.clear();
  const unigramCountRecord = Object.fromEntries(unigramCounts);
  const totalUnigramCount = [...unigramCounts.values()].reduce((sum, count) => sum + count, 0);
  unigramCounts.clear();
  return {
    schema: KNESER_NEY_SCHEMA,
    order,
    discount,
    observedSymbolCount,
    vocabularySize: vocabulary.length,
    counts: countRecord,
    contextCounts: contextCountRecord,
    continuationCounts: continuationCountRecord,
    contextContinuationTypes: contextContinuationTypeRecord,
    totalContinuationTypes,
    unigramCounts: unigramCountRecord,
    totalUnigramCount,
    vocabulary,
    ...compiled
  };
}

export function kneserNeyProbability(model: KneserNeyModel, context: readonly string[], symbol: string): number {
  assertCompiledKneserNey(model);
  const normalizedSymbol = runtimeIndex(model).vocabulary.has(symbol) || symbol === "</s>" ? symbol : "<unk>";
  return recursiveProbability(model, context.slice(-(model.order - 1)), normalizedSymbol, model.order);
}

/** Exact corpus support, separate from probability assigned by smoothing to an unseen sequence. */
export function observedKneserNeySequenceCount(model: KneserNeyModel, symbols: readonly string[]): number {
  return symbols.length > 0 && symbols.length <= model.order ? ownCount(model.counts, gramKey(symbols)) ?? 0 : 0;
}

export function predictKneserNey(model: KneserNeyModel, context: readonly string[], limit = 16): KneserNeyPrediction[] {
  assertCompiledKneserNey(model);
  const boundedLimit = Math.max(1, Math.floor(limit));
  const index = runtimeIndex(model);
  const normalizedContext = context.slice(-(model.order - 1));
  const candidates = activeSuccessors(model, normalizedContext, Math.max(64, boundedLimit * 8));
  const prepared = prepareProbabilityContext(model, normalizedContext, model.order);
  const best: KneserNeyPrediction[] = [];
  for (const symbol of candidates) {
      // Candidate generation scores many symbols per context. Keep the public
      // probability wrapper for callers, but do its invariant validation and
      // context normalization once per prediction call instead of once per
      // candidate in this hot loop.
      const normalizedSymbol = index.vocabulary.has(symbol) || symbol === "</s>" ? symbol : "<unk>";
      const probability = preparedProbability(model, prepared, normalizedSymbol);
      insertPrediction(best, {
        symbol,
        probability,
        logProbability: Math.log(Math.max(1e-300, probability))
      }, boundedLimit);
  }
  return best;
}

export function kneserNeyPerplexity(model: KneserNeyModel, text: string | readonly string[]): number {
  const symbols = normalizeSymbols(text);
  const padded = [...Array(model.order - 1).fill("<s>"), ...symbols, "</s>"];
  let logProb = 0;
  let count = 0;
  for (let i = model.order - 1; i < padded.length; i++) {
    const context = padded.slice(Math.max(0, i - model.order + 1), i);
    const symbol = padded[i]!;
    logProb += Math.log2(Math.max(1e-300, kneserNeyProbability(model, context, symbol)));
    count++;
  }
  return Math.pow(2, -logProb / Math.max(1, count));
}

export function summarizeKneserNey(model: KneserNeyModel, sampleText?: string): KneserNeyDiagnostics {
  const sample = sampleText ? kneserNeyPerplexity(model, sampleText) : NaN;
  const topContinuations = predictKneserNey(model, ["<s>"], 24);
  const entropyRate = -topContinuations.reduce((sum, item) => sum + item.probability * Math.log2(Math.max(1e-300, item.probability)), 0);
  return {
    order: model.order,
    discount: model.discount,
    observedSymbolCount: model.observedSymbolCount,
    vocabularySize: model.vocabularySize,
    orderSummary: orderSummary(model),
    perplexity: Number.isFinite(sample) ? sample : 0,
    entropyRate,
    topContinuations
  };
}

export function continueBoundedProse(model: KneserNeyModel, prompt: string | readonly string[], options: {
  generationExtent?: number;
  probabilityFloor?: number;
  temperature?: number;
  blockedSymbols?: string[];
  deterministicChoiceSeed?: string;
  minSymbolsBeforeEos?: number;
  repetitionWindow?: number;
} = {}): BoundedProseContinuation {
  const context = normalizeSymbols(prompt);
  const generated: string[] = [];
  const trace: KneserNeyPrediction[] = [];
  let logProbability = 0;
  const blocked = new Set(options.blockedSymbols ?? []);
  const generationExtent = options.generationExtent ?? 80;
  const floor = options.probabilityFloor ?? 1e-7;
  const temperature = Math.max(0.05, options.temperature ?? 1);
  const minimumBeforeEos = Math.max(0, Math.floor(options.minSymbolsBeforeEos ?? 0));
  const repetitionWindow = Math.max(1, Math.floor(options.repetitionWindow ?? 10));
  let stoppedBy: BoundedProseContinuation["stoppedBy"] = "generationExtent";
  for (let i = 0; i < generationExtent; i++) {
    const predictions = predictKneserNey(model, [...context, ...generated].slice(-(model.order - 1)), 64)
      .filter(item => !blocked.has(item.symbol) && item.symbol !== "<s>")
      .filter(item => item.symbol !== "</s>" || generated.length >= minimumBeforeEos);
    const recent = generated.slice(-repetitionWindow);
    const adjusted = predictions.map(item => {
      const repetitionCount = recent.reduce((count, symbol) => count + Number(symbol === item.symbol), 0);
      const repetitionPenalty = repetitionCount ? Math.pow(0.18, repetitionCount) : 1;
      return { ...item, probability: Math.pow(item.probability, 1 / temperature) * repetitionPenalty };
    }).sort((left, right) => right.probability - left.probability || left.symbol.localeCompare(right.symbol));
    const total = adjusted.reduce((sum, item) => sum + item.probability, 0);
    const best = options.deterministicChoiceSeed
      ? deterministicWeightedChoice(
        adjusted.slice(0, 16),
        `${options.deterministicChoiceSeed}\u0001${i}\u0001${[...context, ...generated].slice(-(model.order - 1)).join("\u0001")}`
      )
      : adjusted.length
        ? { ...adjusted[0]!, probability: adjusted[0]!.probability / Math.max(1e-300, total) }
        : undefined;
    if (!best || best.probability < floor) {
      stoppedBy = "probabilityFloor";
      break;
    }
    if (best.symbol === "</s>") {
      stoppedBy = "eos";
      trace.push(best);
      logProbability += Math.log(Math.max(1e-300, best.probability));
      break;
    }
    generated.push(best.symbol);
    trace.push(best);
    logProbability += Math.log(Math.max(1e-300, best.probability));
  }
  // A probability model predicts symbols; it does not own a surface rule
  // that inserts separators between them. Keep multi-symbol continuations
  // diagnostic until a learned construction/source surface realizes the
  // complete sequence.
  const realization = realizeSourceOwnedSurface({ derivations: [generated] });
  return {
    symbols: generated,
    text: realization.text,
    logProbability,
    averageLogProbability: generated.length ? logProbability / generated.length : logProbability,
    stoppedBy,
    trace,
    realizationTrace: realization.trace,
    unresolvedBoundaries: realization.unresolvedBoundaries,
    realizationStatus: realization.status,
    ...(realization.requiredAction
      ? { requiredAction: realization.requiredAction }
      : {})
  };
}

export interface BeamSentenceContinuation {
  symbols: string[];
  averageLogProbability: number;
  endedAtBoundary: boolean;
}

/**
 * Beam-searched single-sentence continuation (Viterbi-style, pre-2000).
 * Greedy per-step sampling drifts; a width-K beam maximizing
 * length-normalized log probability holds a locally coherent path. The
 * beam stops a hypothesis at a sentence-terminal symbol once past
 * `minSymbols`, so callers can gate structural completeness per sentence.
 */
export function beamContinueSentence(model: KneserNeyModel, prompt: readonly string[], options: {
  beamWidth?: number;
  maxSymbols?: number;
  minSymbols?: number;
  blockedSymbols?: ReadonlySet<string>;
  boostSymbols?: ReadonlyMap<string, number>;
  repetitionWindow?: number;
  choiceSeed?: string;
  /** Explicit rank into the finished-beam pool; distinct ranks are distinct sentences. */
  choiceRank?: number;
} = {}): BeamSentenceContinuation | undefined {
  const beamWidth = Math.max(2, Math.min(12, Math.floor(options.beamWidth ?? 6)));
  const maxSymbols = Math.max(4, Math.min(64, Math.floor(options.maxSymbols ?? 28)));
  const minSymbols = Math.max(1, Math.min(maxSymbols - 1, Math.floor(options.minSymbols ?? 5)));
  const repetitionWindow = Math.max(1, Math.floor(options.repetitionWindow ?? 12));
  const blocked = options.blockedSymbols ?? new Set<string>();
  type Beam = { symbols: string[]; logProb: number; done: boolean };
  let beams: Beam[] = [{ symbols: [], logProb: 0, done: false }];
  const finished: Beam[] = [];
  for (let step = 0; step < maxSymbols && beams.length; step++) {
    const next: Beam[] = [];
    for (const beam of beams) {
      const context = [...prompt, ...beam.symbols].slice(-(model.order - 1));
      const predictions = predictKneserNey(model, context, 24)
        .filter(item => item.symbol !== "<s>" && item.symbol !== "<unk>" && !blocked.has(item.symbol));
      const recent = beam.symbols.slice(-repetitionWindow);
      // A strict top-8 expansion is deterministic ARGMAX search: every
      // call with a similar recent context converges on the identical
      // highest-probability path regardless of choiceSeed, which is
      // exactly why two different section goals produced byte-identical
      // prose (verified live). Seeded weighted sampling over the wider
      // candidate pool explores genuinely different, still
      // probability-weighted paths per seed while staying reproducible.
      const candidates = options.choiceSeed
        ? seededWeightedSample(predictions.slice(0, 16), item => item.probability, 8, `${options.choiceSeed}${step}${beam.symbols.join("")}`)
        : predictions.slice(0, 8);
      for (const item of candidates) {
        if (item.symbol === "</s>") {
          if (beam.symbols.length >= minSymbols) finished.push({ ...beam, done: true });
          continue;
        }
        const repetition = recent.reduce((count, symbol) => count + Number(symbol === item.symbol), 0);
        const boost = options.boostSymbols?.get(item.symbol) ?? 1;
        const adjusted = Math.log(Math.max(1e-300, item.probability * boost)) + repetition * Math.log(0.18);
        const grown = { symbols: [...beam.symbols, item.symbol], logProb: beam.logProb + adjusted, done: false };
        if (isSentenceTerminalSymbol(item.symbol)) {
          // A terminal glyph either ends a real sentence or the branch dies;
          // it never rides through mid-sentence.
          if (grown.symbols.length >= minSymbols) finished.push({ ...grown, done: true });
        } else {
          next.push(grown);
        }
      }
    }
    beams = next
      .sort((a, b) => b.logProb / Math.max(1, b.symbols.length) - a.logProb / Math.max(1, a.symbols.length) || a.symbols.join("").localeCompare(b.symbols.join("")))
      .slice(0, beamWidth);
    if (finished.length >= beamWidth * 2) break;
  }
  const pool = (finished.length ? finished : beams)
    .filter(beam => beam.symbols.length >= minSymbols)
    .sort((a, b) => b.logProb / Math.max(1, b.symbols.length) - a.logProb / Math.max(1, a.symbols.length) || a.symbols.join("").localeCompare(b.symbols.join("")));
  if (!pool.length) return undefined;
  const pick = options.choiceRank !== undefined
    ? pool[Math.min(Math.max(0, Math.floor(options.choiceRank)), pool.length - 1)]!
    : options.choiceSeed
      ? pool[Math.floor(stableUnitInterval(options.choiceSeed) * Math.min(5, pool.length))] ?? pool[0]!
      : pool[0]!;
  return {
    symbols: pick.symbols,
    averageLogProbability: pick.logProb / Math.max(1, pick.symbols.length),
    endedAtBoundary: pick.done || isSentenceTerminalSymbol(pick.symbols[pick.symbols.length - 1] ?? "")
  };
}

/** Seeded sampling without replacement, weighted by `weightOf`: reproducible for a fixed seed, genuinely different across seeds. Repeated draws from weightedThresholdPick, each removing its pick from the pool. */
function seededWeightedSample<T>(items: readonly T[], weightOf: (item: T) => number, count: number, seed: string): T[] {
  const pool = [...items];
  const chosen: T[] = [];
  for (let draw = 0; draw < count && pool.length; draw++) {
    const pick = weightedThresholdPick(pool, weightOf, `${seed}${draw}`);
    if (!pick) break;
    chosen.push(pick);
    pool.splice(pool.indexOf(pick), 1);
  }
  return chosen;
}

/** A symbol that is (or ends with) sentence-terminal punctuation. */
export function isSentenceTerminalSymbol(symbol: string): boolean {
  return /[\p{Sentence_Terminal}]$/u.test(symbol) && !/[\p{L}\p{N}]/u.test(symbol.slice(-1));
}

function deterministicWeightedChoice(
  values: readonly KneserNeyPrediction[],
  seed: string
): KneserNeyPrediction | undefined {
  const picked = weightedThresholdPick(values, item => item.probability, seed);
  if (!picked) return undefined;
  const total = values.reduce((sum, item) => sum + item.probability, 0);
  return { ...picked, probability: picked.probability / total };
}

/** Single weighted draw at a seeded threshold into the cumulative-weight line -- the primitive both single-draw and multi-draw (without-replacement) seeded sampling in this file share. */
function weightedThresholdPick<T>(items: readonly T[], weightOf: (item: T) => number, seed: string): T | undefined {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  if (!items.length || total <= 0) return undefined;
  const threshold = stableUnitInterval(seed) * total;
  let cumulative = 0;
  for (const item of items) {
    cumulative += weightOf(item);
    if (cumulative >= threshold) return item;
  }
  return items[items.length - 1];
}

function stableUnitInterval(value: string): number {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0x1_0000_0000;
}

export function compactKneserNeyForProfile(model: KneserNeyModel, text: string): JsonValue {
  const summary = summarizeKneserNey(model, text);
  const topContinuation = Object.entries(model.continuationCounts).sort((a, b) => b[1] - a[1]).slice(0, 128);
  const topContexts = Object.entries(model.contextContinuationTypes).sort((a, b) => b[1] - a[1]).slice(0, 128);
  return toJsonValue({
    schema: KNESER_NEY_SCHEMA,
    summary,
    topContinuation,
    topContexts,
    compiledContexts: Object.keys(model.successorIndex).length,
    maximumSuccessorsPerContext: MAX_SUCCESSORS_PER_CONTEXT,
    baseContinuations: model.baseContinuations.length
  });
}

function orderSummary(model: KneserNeyModel): Array<{ order: number; grams: number; contexts: number }> {
  const out: Array<{ order: number; grams: number; contexts: number }> = [];
  for (let n = 1; n <= model.order; n++) {
    const grams = Object.keys(model.counts).filter(key => key.split("\u0001").length === n).length;
    const contexts = n === 1 ? 1 : Object.keys(model.contextCounts).filter(key => key.split("\u0001").length === n - 1).length;
    out.push({ order: n, grams, contexts });
  }
  return out;
}

/**
 * Own-property reads for the model's count tables.
 *
 * These tables are plain objects -- built with Object.fromEntries and restored from JSON -- so a bare-symbol key
 * reaches Object.prototype whenever the corpus contains one of its member names. `toString`, `constructor` and
 * `valueOf` are ordinary identifiers in every code corpus, and reading them returned a function where a count
 * belonged: arithmetic on it produced NaN probabilities, and iterating it threw. Measured on this repository's
 * own TypeScript, where `toString` alone poisoned every model that saw it.
 */
function ownCount(record: Record<string, number>, key: string): number | undefined {
  if (!Object.hasOwn(record, key)) return undefined;
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function ownSuccessors(record: Record<string, string[]>, key: string): readonly string[] {
  if (!Object.hasOwn(record, key)) return [];
  const value = record[key];
  return Array.isArray(value) ? value : [];
}

function baseProbability(model: KneserNeyModel, symbol: string): number {
  const continuation = ownCount(model.continuationCounts, symbol) ?? (symbol === "<unk>" ? 1 : 0);
  if (model.totalContinuationTypes > 0 && continuation > 0) return Math.max(1e-12, continuation / model.totalContinuationTypes);
  const unigram = ownCount(model.unigramCounts, symbol) ?? (symbol === "<unk>" ? 1 : 0);
  return Math.max(1e-12, unigram / Math.max(1, model.totalUnigramCount + (symbol === "<unk>" ? 1 : 0)));
}

function recursiveProbability(model: KneserNeyModel, rawContext: readonly string[], symbol: string, order: number): number {
  if (order <= 1 || rawContext.length === 0) return baseProbability(model, symbol);
  const context = rawContext.slice(-(order - 1));
  const gram = gramKey([...context, symbol]);
  const contextKey = gramKey(context);
  const count = ownCount(model.counts, gram) ?? 0;
  const contextCount = ownCount(model.contextCounts, contextKey) ?? 0;
  const continuationTypes = ownCount(model.contextContinuationTypes, contextKey) ?? 0;
  if (contextCount <= 0) return recursiveProbability(model, context.slice(1), symbol, order - 1);
  const discounted = Math.max(count - model.discount, 0) / contextCount;
  const lambda = ownCount(model.backoffWeights, contextKey)
    ?? (model.discount * continuationTypes) / contextCount;
  return Math.max(1e-12, discounted + lambda * recursiveProbability(model, context.slice(1), symbol, order - 1));
}

interface ProbabilityContext {
  gramPrefix: string;
  count: number;
  lambda: number;
}

/** Prediction candidates share one backoff chain; only their joint n-gram counts vary. */
function prepareProbabilityContext(model: KneserNeyModel, rawContext: readonly string[], order: number): ProbabilityContext[] {
  const out: ProbabilityContext[] = [];
  while (!(order <= 1 || rawContext.length === 0)) {
    const context = rawContext.slice(-(order - 1));
    const key = gramKey(context);
    const count = ownCount(model.contextCounts, key) ?? 0;
    if (count > 0) {
      const continuationTypes = ownCount(model.contextContinuationTypes, key) ?? 0;
      out.push({ gramPrefix: `${key}\u0001`, count,
        lambda: ownCount(model.backoffWeights, key) ?? (model.discount * continuationTypes) / count });
    }
    rawContext = context.slice(1);
    order -= 1;
  }
  return out;
}

function preparedProbability(model: KneserNeyModel, context: readonly ProbabilityContext[], symbol: string): number {
  let probability = baseProbability(model, symbol);
  for (let index = context.length - 1; index >= 0; index--) {
    const step = context[index]!;
    const count = ownCount(model.counts, step.gramPrefix + symbol) ?? 0;
    const discounted = Math.max(count - model.discount, 0) / step.count;
    probability = Math.max(1e-12, discounted + step.lambda * probability);
  }
  return probability;
}

export function compileKneserNeyRuntimeIndexes(input: {
  discount: number;
  counts: Record<string, number>;
  contextCounts: Record<string, number>;
  continuationCounts: Record<string, number>;
  contextContinuationTypes: Record<string, number>;
  unigramCounts: Record<string, number>;
}): Pick<KneserNeyModel, "schema" | "successorIndex" | "successorOverflowCounts" | "backoffWeights" | "baseContinuations"> {
  const successorCounts = new Map<string, Map<string, number>>();
  for (const [key, count] of Object.entries(input.counts)) {
    const parts = key.split("\u0001");
    if (parts.length <= 1) continue;
    const symbol = parts[parts.length - 1]!;
    const context = gramKey(parts.slice(0, -1));
    const bucket = successorCounts.get(context) ?? new Map<string, number>();
    bucket.set(symbol, (bucket.get(symbol) ?? 0) + count);
    successorCounts.set(context, bucket);
  }
  return {
    schema: KNESER_NEY_SCHEMA,
    ...compileSuccessorIndexes({
      successorCounts,
      continuationCounts: new Map(Object.entries(input.continuationCounts)),
      unigramCounts: new Map(Object.entries(input.unigramCounts)),
      contextCounts: new Map(Object.entries(input.contextCounts)),
      contextContinuationTypes: new Map(Object.entries(input.contextContinuationTypes)),
      discount: input.discount
    })
  };
}

const DERIVED_KNESER_NEY_KEYS = ["contextCounts", "contextContinuationTypes", "successorIndex", "successorOverflowCounts", "backoffWeights", "baseContinuations"] as const;
export type PersistedKneserNeyModel = Omit<KneserNeyModel, typeof DERIVED_KNESER_NEY_KEYS[number]>;

/** Context tables are sums and type counts over the n-gram counts; readers derive them instead of storing them. */
export function deriveKneserNeyContextTables(counts: Record<string, number>): Pick<KneserNeyModel, "contextCounts" | "contextContinuationTypes"> {
  const contextCounts = new Map<string, number>();
  const continuationTypes = new Map<string, Set<string>>();
  for (const [key, count] of Object.entries(counts)) {
    const parts = key.split("");
    if (parts.length <= 1) continue;
    const context = gramKey(parts.slice(0, -1));
    contextCounts.set(context, (contextCounts.get(context) ?? 0) + count);
    const types = continuationTypes.get(context) ?? new Set<string>();
    types.add(parts[parts.length - 1]!);
    continuationTypes.set(context, types);
  }
  return {
    contextCounts: Object.fromEntries(contextCounts),
    contextContinuationTypes: Object.fromEntries([...continuationTypes.entries()].map(([context, types]) => [context, types.size]))
  };
}

/** The persisted form is the sufficient statistics; on a live brain the derived tables were 69% of every model row. */
export function persistedKneserNey(model: KneserNeyModel): PersistedKneserNeyModel {
  const persisted: Record<string, unknown> = {};
  for (const key of Object.keys(model)) if (!(DERIVED_KNESER_NEY_KEYS as readonly string[]).includes(key)) persisted[key] = model[key as keyof KneserNeyModel];
  return persisted as PersistedKneserNeyModel;
}

let materializedContextTables = 0;
let materializedRuntimeIndexes = 0;

/** Counts actual derived-table work, separately from admitting a canonical model's sufficient statistics. */
export function kneserNeyMaterializationCounts(): { contextTables: number; runtimeIndexes: number } {
  return { contextTables: materializedContextTables, runtimeIndexes: materializedRuntimeIndexes };
}

/** A stored model in either form (statistics only, or the older full record) becomes a compiled runtime model. */
export function materializeKneserNey(stored: JsonValue | undefined): KneserNeyModel | undefined {
  if (!jsonRecordOf(stored)) return undefined;
  const row = stored;
  if (typeof row.order !== "number" || typeof row.discount !== "number" || !jsonRecordOf(row.counts) || !Array.isArray(row.vocabulary)) return undefined;
  const counts = numberRecordOf(row.counts);
  let contextTables = jsonRecordOf(row.contextCounts) && jsonRecordOf(row.contextContinuationTypes)
    ? { contextCounts: numberRecordOf(row.contextCounts), contextContinuationTypes: numberRecordOf(row.contextContinuationTypes) }
    : undefined;
  const contexts = () => {
    if (!contextTables) { materializedContextTables++; contextTables = deriveKneserNeyContextTables(counts); }
    return contextTables;
  };
  const core = {
    discount: row.discount,
    counts,
    continuationCounts: numberRecordOf(row.continuationCounts),
    unigramCounts: numberRecordOf(row.unigramCounts)
  };
  const persistedIndexes = row.schema === KNESER_NEY_SCHEMA && jsonRecordOf(row.successorIndex) && jsonRecordOf(row.successorOverflowCounts)
    && jsonRecordOf(row.backoffWeights) && Array.isArray(row.baseContinuations);
  let indexes = persistedIndexes
    ? {
      successorIndex: Object.fromEntries(Object.entries(row.successorIndex as Record<string, JsonValue>)
        .flatMap(([context, symbols]) => Array.isArray(symbols) ? [[context, symbols.map(String)] as const] : [])),
      successorOverflowCounts: numberRecordOf(row.successorOverflowCounts),
      backoffWeights: numberRecordOf(row.backoffWeights),
      baseContinuations: (row.baseContinuations as JsonValue[]).map(String)
    }
    : undefined;
  const runtimeIndexes = () => {
    if (!indexes) { materializedRuntimeIndexes++; indexes = compileKneserNeyRuntimeIndexes({ ...core, ...contexts() }); }
    return indexes;
  };
  return {
    schema: KNESER_NEY_SCHEMA,
    order: row.order,
    observedSymbolCount: finiteNumberOf(row.observedSymbolCount),
    vocabularySize: finiteNumberOf(row.vocabularySize),
    ...core,
    get contextCounts() { return contexts().contextCounts; },
    get contextContinuationTypes() { return contexts().contextContinuationTypes; },
    totalContinuationTypes: finiteNumberOf(row.totalContinuationTypes),
    totalUnigramCount: finiteNumberOf(row.totalUnigramCount),
    vocabulary: row.vocabulary.map(String),
    get successorIndex() { return runtimeIndexes().successorIndex; },
    get successorOverflowCounts() { return runtimeIndexes().successorOverflowCounts; },
    get backoffWeights() { return runtimeIndexes().backoffWeights; },
    get baseContinuations() { return runtimeIndexes().baseContinuations; }
  };
}

function jsonRecordOf(value: JsonValue | undefined): value is Record<string, JsonValue> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function numberRecordOf(value: JsonValue | undefined): Record<string, number> {
  if (!jsonRecordOf(value)) return {};
  const counts: Record<string, number> = {};
  for (const key of Object.keys(value)) {
    const count = finiteNumberOf(value[key]);
    if (key === "__proto__") Object.defineProperty(counts, key, { value: count, enumerable: true, configurable: true, writable: true });
    else counts[key] = count;
  }
  return counts;
}

function finiteNumberOf(value: JsonValue | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function compileSuccessorIndexes(input: {
  successorCounts: ReadonlyMap<string, ReadonlyMap<string, number>>;
  continuationCounts: ReadonlyMap<string, number>;
  unigramCounts: ReadonlyMap<string, number>;
  contextCounts: ReadonlyMap<string, number>;
  contextContinuationTypes: ReadonlyMap<string, number>;
  discount: number;
}): Pick<KneserNeyModel, "successorIndex" | "successorOverflowCounts" | "backoffWeights" | "baseContinuations"> {
  const successorIndex: Record<string, string[]> = {};
  const successorOverflowCounts: Record<string, number> = {};
  for (const [context, counts] of [...input.successorCounts.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    const ordered = [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
    successorIndex[context] = ordered.slice(0, MAX_SUCCESSORS_PER_CONTEXT).map(([symbol]) => symbol);
    if (ordered.length > MAX_SUCCESSORS_PER_CONTEXT) {
      successorOverflowCounts[context] = ordered.length - MAX_SUCCESSORS_PER_CONTEXT;
    }
  }
  const baseCounts = input.continuationCounts.size > 0
    ? input.continuationCounts
    : input.unigramCounts;
  const baseContinuations = [...baseCounts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, MAX_BASE_CONTINUATIONS)
    .map(([symbol]) => symbol);
  if (!baseContinuations.includes("</s>")) baseContinuations.push("</s>");
  const backoffWeights: Record<string, number> = {};
  for (const [context, denominator] of input.contextCounts) {
    if (denominator <= 0) continue;
    backoffWeights[context] = (input.discount * (input.contextContinuationTypes.get(context) ?? 0)) / denominator;
  }
  return { successorIndex, successorOverflowCounts, backoffWeights, baseContinuations };
}

interface KneserNeyRuntimeIndex {
  vocabulary: Set<string>;
}

const runtimeIndexes = new WeakMap<KneserNeyModel, KneserNeyRuntimeIndex>();

function runtimeIndex(model: KneserNeyModel): KneserNeyRuntimeIndex {
  const cached = runtimeIndexes.get(model);
  if (cached) return cached;
  const compiled = { vocabulary: new Set(model.vocabulary) };
  runtimeIndexes.set(model, compiled);
  return compiled;
}

function assertCompiledKneserNey(model: KneserNeyModel): void {
  if (model.schema !== KNESER_NEY_SCHEMA
    || !model.successorIndex
    || !model.backoffWeights
    || !Array.isArray(model.baseContinuations)) {
    throw new Error("Kneser-Ney model is not compiled for bounded successor-index inference");
  }
}

/** A request-pattern feature key ("any:story", "start:what") or the invisible separator the pattern compiler joins
 *  them with: trained into a model beside real words, never a word to continue with. Pure. */
export function isInternalFeatureSymbol(symbol: string): boolean {
  return /^(?:any|start|end|sym|bi|tri|char):/u.test(symbol) || symbol.includes("⁣");
}

function activeSuccessors(model: KneserNeyModel, rawContext: readonly string[], maximum: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const context = rawContext.slice(-(model.order - 1));
  for (let start = 0; start < context.length && out.length < maximum; start += 1) {
    const key = gramKey(context.slice(start));
    for (const symbol of ownSuccessors(model.successorIndex, key)) {
      if (seen.has(symbol) || isInternalFeatureSymbol(symbol)) continue;
      seen.add(symbol);
      out.push(symbol);
      if (out.length >= maximum) break;
    }
  }
  for (const symbol of model.baseContinuations) {
    if (seen.has(symbol) || isInternalFeatureSymbol(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
    if (out.length >= maximum) break;
  }
  if (!seen.has("</s>") && out.length < maximum) out.push("</s>");
  return out;
}

function insertPrediction(
  predictions: KneserNeyPrediction[],
  candidate: KneserNeyPrediction,
  limit: number
): void {
  let low = 0;
  let high = predictions.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const current = predictions[middle]!;
    if (candidate.probability > current.probability
      || (candidate.probability === current.probability && candidate.symbol.localeCompare(current.symbol) < 0)) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  predictions.splice(low, 0, candidate);
  if (predictions.length > limit) predictions.pop();
}

function topVocabulary(symbols: readonly string[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const symbol of symbols) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
  return ["<unk>", ...[...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, Math.max(1, limit - 1)).map(([symbol]) => symbol)];
}

function gramKey(symbols: readonly string[]): string {
  return symbols.join("\u0001");
}

function normalizeSymbols(value: string | readonly string[]): string[] {
  return typeof value === "string" ? symbolizeData(value) : [...value];
}

/**
 * Chen & Goodman (1998) single-discount estimate for modified Kneser-Ney:
 * D = n1 / (n1 + 2*n2) over highest-order grams, shrunk toward the
 * literature-typical 0.75 by a Beta prior of strength 100 pseudo-grams.
 * The raw estimator degenerates on small corpora (n2 = 0 forces D = 1,
 * zeroing every singleton's direct probability); the prior dominates
 * there and is negligible once count-of-counts support is in the
 * thousands, as in any real training corpus.
 */
export function estimateKneserNeyDiscount(counts: ReadonlyMap<string, number>, order: number): number {
  let n1 = 0;
  let n2 = 0;
  for (const [key, count] of counts) {
    if (key.split("\u0001").length !== order) continue;
    if (count === 1) n1++;
    else if (count === 2) n2++;
  }
  return (n1 + 75) / (n1 + 2 * n2 + 100);
}
