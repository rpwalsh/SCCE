// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createLanguageInductionEngine, type LanguageInductionDocument, type InducedLanguageModel } from "./language-induction.js";
import { INDUCED_LANGUAGE_MEMORY_COMPONENT_RECIPE_ID, type InducedLanguageMemoryModel } from "./language-induction-memory.js";
import { canonicalDigestHex } from "./canonical-json-digest.js";
import { canonicalStringify } from "./primitives.js";
import { inductionCharBudget, inductionDocumentCharCap } from "./training-orchestrator.js";
import { surfaceSentenceRanges } from "./surface-linguistics.js";
import { canonicalGraphemeSegmenter } from "./normalization-contract.js";
import type { Hasher } from "./types.js";
import type { CorpusSegmentationBatchLoader, VerifiedCorpusSegmentation } from "./corpus-segmentation-cursor.js";
import { prepareCorpusSegmentationMeasurement } from "./surface-lattice.js";
import { corpusSegmentationInputDigest, validateCorpusSegmentationForDocuments } from "./corpus-segmentation-input.js";
import {
  attachSourceSegmentationReplayRecipe,
  exportSourceSegmentationReplayRecipe,
  type SourceSegmentationWitness
} from "./source-segmentation-witness.js";
import { validateSurfaceSegmentationReplayRecipe } from "./surface-lattice.js";

import type { SourceInductionBatch, SourceInductionBatchExecution, SourceInductionBatchIdentity, SourceInductionBatchJob, SourceInductionBatchProduct,
  SourceInductionSegmentationReplay } from "./source-induction-execution.js";
export type { SourceInductionBatch } from "./source-induction-execution.js";

export const SOURCE_WINDOW_INDUCTION_RECIPE_ID = "kernel.source_window_induction.v3" as const;

function freezeProducts<T>(value: T, seen = new WeakSet<object>()): T {
  if (value && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    for (const child of Object.values(value)) freezeProducts(child, seen);
    Object.freeze(value);
  }
  return value;
}

export interface SourceInductionWindow {
  documentId: string;
  ownerDocumentId: string;
  sourceVersionId: string | null;
  evidenceIds: readonly string[];
  startUtf16: number;
  endUtf16: number;
  contentDigest: string;
}

export interface SourceInductionCoverage {
  schema: "scce.source_induction_coverage.v1";
  recipe: typeof SOURCE_WINDOW_INDUCTION_RECIPE_ID;
  inputDigest: string;
  /** Window coverage: every input span is owned by a window. Says nothing about learning. */
  complete: true;
  inputUtf16Length: number;
  coveredUtf16Length: number;
  /** Learned coverage: batches actually inducted, and their UTF-16 length.
   *  In fit-once mode the frozen remainder is NOT inducted and appears only
   *  in frozenUtf16Length -- window coverage must never be read as learned. */
  inductedBatches: number;
  inductedUtf16Length: number;
  frozenUtf16Length: number;
  batches: number;
  batchBudgetUtf16: number;
  windowCapUtf16: number;
  windows: readonly SourceInductionWindow[];
  /** Present only in fit-once mode: windows carried under the frozen first model. */
  fitOnce?: { fittedBatches: number; frozenWindows: number; frozenUtf16Length: number };
}

export function sourceInductionInputDigest(documents: readonly LanguageInductionDocument[], hasher: Hasher,
  corpusIdentity?: CorpusSegmentationBatchLoader["identity"]): string {
  return hasher.digestHex(canonicalStringify({ recipe: SOURCE_WINDOW_INDUCTION_RECIPE_ID,
    batchBudgetUtf16: inductionCharBudget(), windowCapUtf16: inductionDocumentCharCap(), documents,
    ...(corpusIdentity ? { corpusSegmentation: corpusIdentity } : {}) }));
}

export function* sourceInductionBatches(documents: readonly LanguageInductionDocument[], hasher: Hasher): Generator<SourceInductionBatch> {
  const budget = inductionCharBudget();
  const cap = Math.min(budget, inductionDocumentCharCap());
  let batch: LanguageInductionDocument[] = [];
  let windows: SourceInductionWindow[] = [];
  let used = 0;
  for (const document of documents) {
    const text = document.text;
    const ownerDocumentId = document.sourceWindow?.ownerDocumentId ?? document.id;
    const ownerBase = document.sourceWindow?.startUtf16 ?? 0;
    if (document.sourceWindow && (!ownerDocumentId || !Number.isSafeInteger(ownerBase) || ownerBase < 0
      || document.sourceWindow.endUtf16 - ownerBase !== text.length)) throw new Error("source induction window has inconsistent owner ranges");
    const graphemeOffsets = [...canonicalGraphemeSegmenter().segment(text)].map(segment => segment.index);
    graphemeOffsets.push(text.length);
    let startGrapheme = 0;
    const boundaries = surfaceSentenceRanges(text).map(range => range.endUtf16);
    let boundaryIndex = 0;
    for (let start = 0; start < text.length;) {
      let end = Math.min(text.length, start + cap);
      while (boundaryIndex < boundaries.length && boundaries[boundaryIndex]! <= start) boundaryIndex++;
      let lastBoundary: number | undefined;
      while (boundaryIndex < boundaries.length && boundaries[boundaryIndex]! <= end) lastBoundary = boundaries[boundaryIndex++];
      if (end < text.length && lastBoundary !== undefined) end = lastBoundary;
      let endGrapheme = startGrapheme;
      while (endGrapheme + 1 < graphemeOffsets.length && graphemeOffsets[endGrapheme + 1]! <= end) endGrapheme++;
      end = graphemeOffsets[endGrapheme]!;
      if (end <= start) throw new Error("source induction window cannot fit one Unicode scalar within its budget");
      if (used && used + end - start > budget) {
        yield { documents: batch, windows };
        batch = []; windows = []; used = 0;
      }
      const content = text.slice(start, end);
      const contentDigest = hasher.digestHex(content);
      const id = start === 0 && end === text.length ? document.id : `source_window.${hasher.digestHex(canonicalStringify([
        SOURCE_WINDOW_INDUCTION_RECIPE_ID, ownerDocumentId, document.sourceVersionId ?? null, ownerBase + start, ownerBase + end, contentDigest
      ]))}`;
      batch.push({ ...document, id, text: content, sourceFamilyId: document.sourceFamilyId ?? String(document.sourceVersionId ?? document.id),
        sourceWindow: { ownerDocumentId, startUtf16: ownerBase + start, endUtf16: ownerBase + end },
        ...(document.boundaryAnchors ? { boundaryAnchors: document.boundaryAnchors.filter(anchor => anchor.positionGrapheme >= startGrapheme && anchor.positionGrapheme < endGrapheme)
          .map(anchor => ({ ...anchor, positionGrapheme: anchor.positionGrapheme - startGrapheme })) } : {}) });
      windows.push({ documentId: id, ownerDocumentId, sourceVersionId: document.sourceVersionId ? String(document.sourceVersionId) : null,
        evidenceIds: (document.evidenceIds ?? []).map(String), startUtf16: ownerBase + start, endUtf16: ownerBase + end, contentDigest });
      used += end - start;
      start = end;
      startGrapheme = endGrapheme;
    }
  }
  if (batch.length) yield { documents: batch, windows };
}

export interface SourceInductionProducts {
  models: readonly InducedLanguageMemoryModel[];
  fullModel?: InducedLanguageModel;
  coverage: SourceInductionCoverage;
}
interface SourceInductionCompileInput { documents: readonly LanguageInductionDocument[]; hasher: Hasher;
  relationContextDocuments?: readonly LanguageInductionDocument[]; modelCache?: Map<string, InducedLanguageMemoryModel>;
  /**
   * Fit-once/apply-frozen (item 1, opt-in):
   * induce the first window batch, then carry every later window under
   * that frozen model instead of refitting induction per ~16k chars.
   * OFF by default: the default path inducts every batch. Frozen windows
   * are window-covered only -- coverage reports them separately as
   * frozenUtf16Length and never counts them as inducted/learned.
   */
  fitOnce?: boolean;
  /** Window checkpoint/commit hook (item 2): called after each batch is accepted, in order. */
  onBatchCommitted?: (commit: { batchIndex: number; windows: readonly SourceInductionWindow[];
    modelId: string; frozen: boolean }) => void;
}

export function sourceInductionBatchJobDigest(job: Omit<SourceInductionBatchJob, "jobDigest">, hasher: Hasher): string {
  return hasher.digestHex(canonicalStringify({ job, streamingDigest: canonicalDigestHex(job, hasher) }));
}

function sourceInductionBatchKey(sourceDigest: string, corpusBinding: string | undefined,
  relationContextDigest: string, hasher: Hasher): string {
  return hasher.digestHex(canonicalStringify([
    sourceDigest,
    INDUCED_LANGUAGE_MEMORY_COMPONENT_RECIPE_ID,
    corpusBinding ?? null,
    relationContextDigest
  ]));
}

function compactSourceInductionModel(model: InducedLanguageModel): InducedLanguageMemoryModel {
    const { id, audit, morphology, morphologyClassBindings, syntaxTemplates, boundarySignals, segmentationWitness,
      semanticFrames, graphBoundConstructions, lexicalClasses, relationHypothesisModel, translationSeeds, semanticInductionFactors } = model;
    return freezeProducts({ id, audit, morphology, morphologyClassBindings, syntaxTemplates, boundarySignals,
      segmentationWitness,
      semanticFrames, graphBoundConstructions, lexicalClasses, relationHypothesisModel, translationSeeds,
      ...(semanticInductionFactors ? { semanticInductionFactors } : {}) });
}

function segmentationWitnessDocuments(model: InducedLanguageMemoryModel | InducedLanguageModel): SourceSegmentationWitness[] {
  return model.segmentationWitness.populations.flatMap(population => population.documents);
}

function sourceInductionSegmentationReplay(model: InducedLanguageMemoryModel): SourceInductionSegmentationReplay[] {
  const seen = new Set<string>();
  return segmentationWitnessDocuments(model).map(witness => {
    if (seen.has(witness.id)) throw new Error("source induction product repeats a segmentation replay witness");
    seen.add(witness.id);
    const recipe = exportSourceSegmentationReplayRecipe(witness);
    if (!recipe) throw new Error("source induction omitted exact segmentation replay state");
    return { witnessId: witness.id, recipe: validateSurfaceSegmentationReplayRecipe(recipe) };
  });
}

function attachSourceInductionSegmentationReplay(product: SourceInductionBatchProduct): SourceInductionBatchProduct {
  if (!Array.isArray(product.segmentationReplay)) throw new Error("source induction product omitted segmentation replay transport");
  const byWitness = new Map<string, SourceInductionSegmentationReplay>();
  for (const binding of product.segmentationReplay) {
    if (!binding || typeof binding.witnessId !== "string" || !binding.witnessId || byWitness.has(binding.witnessId)) {
      throw new Error("source induction product has invalid segmentation replay transport");
    }
    byWitness.set(binding.witnessId, { witnessId: binding.witnessId, recipe: validateSurfaceSegmentationReplayRecipe(binding.recipe) });
  }
  const attachModel = (model: InducedLanguageMemoryModel | InducedLanguageModel): void => {
    const witnesses = segmentationWitnessDocuments(model);
    if (witnesses.length !== byWitness.size || witnesses.some(witness => !byWitness.has(witness.id))) {
      throw new Error("source induction segmentation replay transport differs from its witnesses");
    }
    for (const witness of witnesses) {
      const recipe = byWitness.get(witness.id)!.recipe;
      const existing = exportSourceSegmentationReplayRecipe(witness);
      if (existing) {
        if (canonicalStringify(validateSurfaceSegmentationReplayRecipe(existing)) !== canonicalStringify(recipe)) {
          throw new Error("source induction segmentation replay transport changed producer state");
        }
      } else {
        attachSourceSegmentationReplayRecipe(witness, recipe);
      }
    }
  };
  attachModel(product.compact);
  if (product.fullModel) attachModel(product.fullModel);
  return product;
}

/** Prepare/induce are the same pure producer in serial execution and worker sessions. */
export function prepareSourceInductionBatch(input: { batch: SourceInductionBatch; hasher: Hasher;
  relationContextDocuments?: readonly LanguageInductionDocument[]; verified?: VerifiedCorpusSegmentation }):
  SourceInductionBatchIdentity & { induce(retainFullModel?: boolean): SourceInductionBatchProduct } {
  const { batch, hasher, verified } = input;
  if (!batch.documents.some(document => document.text.trim())) throw new Error("source induction batch contains no language material");
  const sourceDigest = sourceInductionInputDigest(batch.documents, hasher), windowsDigest = hasher.digestHex(canonicalStringify(batch.windows));
  const corpusBinding = verified ? validateCorpusSegmentationForDocuments(batch.documents.filter(document => document.text.trim()), verified, hasher).inputDigest : undefined;
  // Product schema participates in the cache identity even though it does not
  // change the source-window ownership receipt. This prevents a pre-v4 compact
  // model carrying the retired boundary predictor from satisfying the new witness job.
  const relationContextDigest = sourceInductionInputDigest(input.relationContextDocuments ?? [], hasher);
  const batchKey = sourceInductionBatchKey(sourceDigest, corpusBinding, relationContextDigest, hasher);
  return Object.freeze({ batchKey, ...(corpusBinding ? { corpusBinding } : {}), induce(retainFullModel = true): SourceInductionBatchProduct {
    if (sourceInductionInputDigest(batch.documents, hasher) !== sourceDigest
      || sourceInductionInputDigest(input.relationContextDocuments ?? [], hasher) !== relationContextDigest
      || hasher.digestHex(canonicalStringify(batch.windows)) !== windowsDigest
      || verified && corpusSegmentationInputDigest(batch.documents.filter(document => document.text.trim()), verified, hasher) !== corpusBinding)
      throw new Error("source induction batch inputs changed");
    const model = createLanguageInductionEngine({ hasher }).induce({ documents: batch.documents,
      ...(input.relationContextDocuments?.length ? { relationContextDocuments: input.relationContextDocuments } : {}),
      captureSegmentationReplay: true,
      ...(verified ? { verifiedCorpusSegmentation: verified } : {}) });
    const compact = compactSourceInductionModel(model);
    return { compact, ...(retainFullModel ? { fullModel: model } : {}), segmentationReplay: sourceInductionSegmentationReplay(compact) };
  } });
}

function createSourceInductionCompiler(input: SourceInductionCompileInput & { corpusIdentity?: CorpusSegmentationBatchLoader["identity"] }) {
  const models: InducedLanguageMemoryModel[] = [];
  const windows: SourceInductionWindow[] = [];
  let first: InducedLanguageModel | undefined;
  const corpusBindings: string[] = [];
  // The declared option governs (default OFF: per-batch induction). This was
  // hardcoded `true`, which silently dropped every later batch's material:
  // counted as covered, never inducted, and the frozen model never applied.
  const fitOnce = input.fitOnce ?? false;
  let frozenWindows = 0;
  let frozenUtf16Length = 0;
  let inductedBatches = 0;
  let inductedUtf16Length = 0;
  let batchIndex = 0;
  const batchUtf16Length = (batch: SourceInductionBatch): number =>
    batch.windows.reduce((total, window) => total + window.endUtf16 - window.startUtf16, 0);
  const accept = (identity: SourceInductionBatchIdentity, product: SourceInductionBatchProduct): void => {
    attachSourceInductionSegmentationReplay(product);
    if (identity.corpusBinding) corpusBindings.push(identity.corpusBinding);
    const cached = input.modelCache?.get(identity.batchKey);
    if (cached) { first = undefined; models.push(cached); return; }
    first = models.length ? undefined : product.fullModel;
    const compact = freezeProducts(product.compact);
    models.push(compact); input.modelCache?.set(identity.batchKey, compact);
  };
  return { observe(batch: SourceInductionBatch): void { windows.push(...batch.windows); }, accept,
    add(batch: SourceInductionBatch, verified?: VerifiedCorpusSegmentation): void {
      windows.push(...batch.windows);
      if (!batch.documents.some(document => document.text.trim())) return;
      if (fitOnce && models.length) {
        // Frozen carry: no refit and no new model. These windows are
        // window-covered ONLY; they are accounted as frozen, never as
        // inducted, so coverage cannot claim they were learned.
        frozenWindows += batch.windows.length;
        frozenUtf16Length += batchUtf16Length(batch);
        input.onBatchCommitted?.({ batchIndex: batchIndex++, windows: batch.windows,
          modelId: models[0]!.id, frozen: true });
        return;
      }
      const prepared = prepareSourceInductionBatch({ batch, hasher: input.hasher,
        ...(input.relationContextDocuments?.length ? { relationContextDocuments: input.relationContextDocuments } : {}),
        ...(verified ? { verified } : {}) });
      const cached = input.modelCache?.get(prepared.batchKey);
      accept(prepared, cached ? { compact: cached, segmentationReplay: sourceInductionSegmentationReplay(cached) } : prepared.induce());
      inductedBatches += 1;
      inductedUtf16Length += batchUtf16Length(batch);
      input.onBatchCommitted?.({ batchIndex: batchIndex++, windows: batch.windows,
        modelId: models[models.length - 1]!.id, frozen: false });
    }, finish(): SourceInductionProducts {
  const inputUtf16Length = input.documents.reduce((total, document) => total + document.text.length, 0);
  const coveredUtf16Length = windows.reduce((total, window) => total + window.endUtf16 - window.startUtf16, 0);
  if (coveredUtf16Length !== inputUtf16Length) throw new Error("source induction windows do not cover the complete owned input");
  return Object.freeze({ models: freezeProducts(models), ...(first ? { fullModel: first } : {}), coverage: freezeProducts<SourceInductionCoverage>({
    schema: "scce.source_induction_coverage.v1", recipe: SOURCE_WINDOW_INDUCTION_RECIPE_ID,
    inputDigest: input.hasher.digestHex(canonicalStringify({
      source: sourceInductionInputDigest(input.documents, input.hasher, input.corpusIdentity),
      relationContext: sourceInductionInputDigest(input.relationContextDocuments ?? [], input.hasher),
      ...(input.corpusIdentity ? { corpusBindings } : {})
    })), complete: true,
    inputUtf16Length, coveredUtf16Length, batches: models.length,
    inductedBatches, inductedUtf16Length, frozenUtf16Length,
    batchBudgetUtf16: inductionCharBudget(), windowCapUtf16: inductionDocumentCharCap(), windows,
    ...(fitOnce ? { fitOnce: { fittedBatches: models.length, frozenWindows, frozenUtf16Length } } : {})
  }) });
  } };
}

export function compileSourceInductionWindows(input: SourceInductionCompileInput): SourceInductionProducts {
  const compiler = createSourceInductionCompiler(input);
  for (const batch of sourceInductionBatches(input.documents, input.hasher)) compiler.add(batch);
  return compiler.finish();
}

export async function compileSourceInductionWindowsFromCorpus(input: SourceInductionCompileInput & { corpusLoader: CorpusSegmentationBatchLoader }): Promise<SourceInductionProducts> {
  const source = input.corpusLoader.identity;
  const expected = { id: source.id, featureContextId: source.featureContextId, normalizationContractId: source.normalizationContractId, sourceInventory: { ...source.sourceInventory } };
  const compiler = createSourceInductionCompiler({ ...input, corpusIdentity: expected });
  for (const batch of sourceInductionBatches(input.documents, input.hasher)) {
    const documents = batch.documents.filter(document => document.text.trim());
    if (!documents.length) { compiler.add(batch); continue; }
    const preparations = documents.map(document => prepareCorpusSegmentationMeasurement({ documentId: document.id, text: document.text,
      sourceVersionId: document.sourceVersionId, evidenceIds: document.evidenceIds, hasher: input.hasher }));
    const verified = await input.corpusLoader.resolve(preparations);
    const actual = verified.populationInference;
    if (actual.id !== expected.id || actual.featureContextId !== expected.featureContextId || actual.sourceInventory.id !== expected.sourceInventory.id
      || actual.sourceInventory.count !== expected.sourceInventory.count || actual.normalizationContractId !== expected.normalizationContractId) throw new Error("corpus segmentation loader snapshot changed");
    compiler.add(batch, verified);
  }
  return compiler.finish();
}

/** Execute independent windows of ONE captured view; cache publication and model order remain serial. */
export async function compileSourceInductionWindowsAsync(input: SourceInductionCompileInput & {
  execution: SourceInductionBatchExecution; corpusLoader?: CorpusSegmentationBatchLoader; signal?: AbortSignal;
}): Promise<SourceInductionProducts> {
  // Serial by design: batch models publish to the shared cache and the
  // products array in batch order, and fit-once (when a caller opts in)
  // freezes on the FIRST batch. `execution` is accepted for call-site
  // compatibility; the compile itself stays serial.
  input.signal?.throwIfAborted();
  if (input.corpusLoader) return compileSourceInductionWindowsFromCorpus({ ...input, corpusLoader: input.corpusLoader });
  return compileSourceInductionWindows(input);
}

/**
 * Aggregate pattern dedupe (item 3): collapse patterns that are identical in
 * (profile, kind, canonical pattern body) keeping the highest support and
 * the union of evidence ids, instead of persisting one row per window that
 * rediscovered the same aggregate.
 */
export function dedupeAggregatePatterns<T extends {
  id: string; profileId: string; patternKind: string; support: number;
  patternJson: unknown; evidenceIds: readonly unknown[];
}>(patterns: readonly T[]): T[] {
  const byKey = new Map<string, T>();
  for (const pattern of patterns) {
    const key = `${pattern.profileId}\u001f${pattern.patternKind}\u001f${canonicalStringify(pattern.patternJson)}`;
    const existing = byKey.get(key);
    if (!existing) { byKey.set(key, pattern); continue; }
    const evidence = [...new Set([...existing.evidenceIds, ...pattern.evidenceIds].map(String))];
    byKey.set(key, {
      ...(pattern.support > existing.support ? pattern : existing),
      support: Math.max(existing.support, pattern.support),
      evidenceIds: evidence as T["evidenceIds"]
    });
  }
  return [...byKey.values()];
}

/**
 * Deterministic witness sampling (item 4): stable identity hash, so a
 * sampled witness set is reproducible across runs and resumes. Rate from
 * Fixed 10% rate.
 */
export function witnessSampleRate(): number {
  return 0.1; // witnesses are audit sampling, not evidence; no opt-out
}
export function sampleWitnesses<T extends { id: string }>(witnesses: readonly T[], rate: number = witnessSampleRate()): T[] {
  if (!(rate > 0)) return [];
  if (rate >= 1) return [...witnesses];
  return witnesses.filter(witness => {
    let hash = 2166136261;
    for (let i = 0; i < witness.id.length; i++) { hash ^= witness.id.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0) / 4294967296 < rate;
  });
}

// Item 5 (single KN) lives in language-training-batch/ngram-memory: chunk
// compiles defer the fit and exactly one model is trained per population
// over the full batch symbols. There is no post-hoc model selection guard.

/**
 * N-gram duplication drop (item 6, opt-in): observations, model replay, and
 * continuation projections triple-store the same counts. When
 * The observation rows (the largest copy)
 * are skipped at write time; the model + continuations remain authoritative
 * for serving, at the cost of observation-level rebuilds.
 */
export function ngramObservationsSkipped(): boolean {
  return true;
}
