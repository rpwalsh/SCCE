// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { calibrated } from "./calibrations/prod-calibrations.js";
import { contextualQaForRequest, type VerifiedContextualQaConstructions } from "./contextual-qa-runtime.js";
import { corpusIdentitySignals } from "./corpus-identity.js";
import { currentEvaluationCacheOwner, type EvaluationTraceRecorder } from "./evaluation-trace.js";
import { createCandidateEngine } from "./candidate.js";
import { traceEvent } from "./debug/trace.js";
import { discourseObjectStateFromMetadata } from "./discourse-state.js";
import { deriveClosedClassWords } from "./closed-class-words.js";
import { isSourceContentEvidence } from "./proof-boundary.js";
import { surfaceUnits } from "./surface-linguistics.js";
import { lexicalAlternativesForSurface, lexicalRelationWitnesses } from "./lexical-semantic-memory.js";
import { sourceObservedDiscourseReference } from "./source-lexical-grammar.js";
import { genericQuestionSignal, jsonRecord, kernelNumber, kernelString, kernelStringArray, namedSubjectAnchors, normalizePriorKey, requestContentSurface, splitPriorUnits, uniqueKernelStrings } from "./kernel-answer-primitives.js";
import { relevanceRequestFocuses } from "./learned-graph-prior-runtime.js";
import { RETRIEVAL_DEPRIORITIZED_SOURCE_KINDS, retrievalBinding, retrievalBindingCarries, retrievalBindingRank } from "./retrieval-binding.js";
import { resolveCanonicalSourceProjectionEvidence } from "./source-projection-evidence.js";
import {
  admissionTierDiagnostics,
  evidenceForRequest,
  evidenceTitleInitialismMatches,
  orderedSequenceUnits,
  promotedSessionEvidence,
  requestInitialismCandidates,
  requestContentEvidenceUnits,
  requestUnitSharesStem,
  requestNeedsSourceAnchoredEvidence,
  requestSentenceSequences,
  sessionOwnerObservationSurface,
  sourceAnchorPhraseContains,
  sourceAnchoredEvidenceForRequest,
  sourceEvidenceAnchorsForRequest,
  sourceIdentityAdmissibleEvidenceForRequest,
  spanContainsRequestNearDuplicateSentence,
  temporalCounterexampleExpected,
  temporalConceptTitledEvidence,
  trailingInitialismTokensForAnchor,
  evidenceTitledForRequestSubject,
  evidenceSpanProvenanceTitle,
  spanIsUnparsedMarkup
} from "./local-evidence-runtime.js";
import type { KneserNeyModel } from "./kneser-ney.js";
import { anchorFeatureSet, clamp01, createClock, createHasher, featureSet, toJsonValue } from "./primitives.js";
import type { RuntimeGraphSliceValue } from "./runtime-graph-cache.js";
import {
  GraphSliceCache,
  estimateRuntimeGraphSliceBytes,
  estimateEvidenceSpanBytes,
  fitRuntimeGraphSliceToBudget,
  positiveRuntimeInt,
  runtimeFlag,
  uniqueById
} from "./runtime-graph-cache.js";
import {
  createBm25SparseIndex,
  restoreBm25SparseIndex,
  createSparseVector,
  createTypedSparseFeatureId,
  type Bm25SparseIndex,
  type SparseVector,
  type Bm25SparseIndexState
} from "./sparse-ranking.js";
import { computeFtrlShadowRanking, type FtrlShadowCandidate, type FtrlShadowRanking } from "./sparse-ranking-shadow.js";
import type { LanguageContinuationPopulation, ScceKernelDeps, SemanticFrameRecord } from "./storage.js";
import type {
  EvidenceSpan,
  GraphEdge,
  GraphNode,
  GraphSlice,
  JsonValue,
  OwnerInput,
  SourceTrust,
  SourceVersionId
} from "./types.js";



type SourceAnchoredEvidenceSelection = {
  evidence: EvidenceSpan[];
  semanticFrameBoundEvidenceIds: string[];
};

export function discourseEvidenceAdmissionForRequest(
  requestText: string,
  evidence: readonly EvidenceSpan[],
  closedClassWords: ReadonlySet<string>
): { requestUnits: string[]; carriesRequest: boolean } {
  const requestUnits = requestContentEvidenceUnits(requestText).filter(unit => !closedClassWords.has(unit));
  const carriesRequest = !requestUnits.length || evidence.length > 0 && sourceObservedDiscourseReference(requestText) || evidence.some(span => {
    const spanUnits = surfaceUnits(String(span.text ?? span.textPreview ?? "").toLocaleLowerCase());
    return requestUnits.some(unit => spanUnits.some(spanUnit => requestUnitSharesStem(unit, spanUnit)
      || lexicalRelationWitnesses(unit, spanUnit, String(span.text ?? span.textPreview ?? ""), closedClassWords).length > 0));
  });
  return { requestUnits, carriesRequest };
}


type GraphSliceCacheSource = "hot-neighborhood" | "postgres";


interface HotGraphNeighborhood {
  key: string;
  loadedAt: number;
  bytes: number;
  value: RuntimeGraphSliceValue;
  nodeById: Map<string, GraphNode>;
  edgeById: Map<string, GraphEdge>;
  hyperedgeById: Map<string, GraphSlice["hyperedges"][number]>;
  edgeByNodeId: Map<string, GraphEdge[]>;
  hyperedgeByNodeId: Map<string, GraphSlice["hyperedges"][number][]>;
  evidenceById: Map<string, EvidenceSpan>;
  evidenceNodeIds: Map<string, Set<string>>;
  evidenceEdgeIds: Map<string, Set<string>>;
  evidenceHyperedgeIds: Map<string, Set<string>>;
  sourceAnchorEvidenceIds: Map<string, Set<string>>;
  sparseNodeIndex: Bm25SparseIndex;
}

interface HotNeighborhoodClosureCandidate {
  anchorNodeId: string;
  nodeId: string;
  potential: number;
  routeId: string;
  kind: "edge" | "hyperedge";
}

// Hard resident-walk caps: environment sizing may enlarge the hydrated cache,
// but a turn cannot enlarge this query frontier.
/** Learned function material per hydrated model set: the derivation walks every unit the corpus knows. */
const functionUnitsByModels = new WeakMap<object, ReadonlySet<string>>();
const functionUnitsByPopulationAndModels = new WeakMap<object, WeakMap<object, ReadonlySet<string>>>();

/** One prefix index per hydrated model-set identity; morphology queries never rescan full vocabularies. */
export type LearnedMorphologyPrefixIndex = ReadonlyMap<string, readonly string[]>;
const learnedMorphologyPrefixIndexes = new WeakMap<object, LearnedMorphologyPrefixIndex>();

export function learnedMorphologyPrefixIndex(models: readonly KneserNeyModel[]): LearnedMorphologyPrefixIndex {
  const key = models as object;
  const cached = learnedMorphologyPrefixIndexes.get(key);
  if (cached) return cached;
  const prefixes = new Map<string, Set<string>>();
  for (const model of models) {
    for (const rawCandidate of model.vocabulary) {
      const candidate = rawCandidate.toLocaleLowerCase();
      if (candidate.length < 3) continue;
      for (let length = 3; length <= candidate.length; length += 1) {
        const prefix = candidate.slice(0, length);
        let values = prefixes.get(prefix);
        if (!values) {
          values = new Set<string>();
          prefixes.set(prefix, values);
        }
        values.add(candidate);
      }
    }
  }
  const frozen = new Map<string, readonly string[]>([...prefixes.entries()]
    .map(([prefix, values]) => [prefix, [...values].sort()] as const));
  learnedMorphologyPrefixIndexes.set(key, frozen);
  return frozen;
}
const HOT_QUERY_RADIUS = 2;
const HOT_QUERY_SEED_LIMIT = 24;
const HOT_QUERY_NODE_LIMIT = 96;
const HOT_QUERY_EDGE_LIMIT = 192;
const HOT_QUERY_HYPEREDGE_LIMIT = 48;
const HOT_QUERY_EDGE_BRANCH_LIMIT = 4;
const HOT_QUERY_HYPEREDGE_BRANCH_LIMIT = 4;

export function createRuntimeGraphRetrieval(options: {
  deps: Pick<ScceKernelDeps, "storage" | "sparseRankingModels" | "visualQueryEmbedder" | "evaluationCondition" | "informationAccess">;
  clock: ReturnType<typeof createClock>;
  hasher: ReturnType<typeof createHasher>;
  candidates: ReturnType<typeof createCandidateEngine>;
  failures: string[];
  cacheMs: number;
  sourceAnchorEvidenceCacheMaxBytes?: number;
  /** Stable inputs that scope process-local graph/evidence caches. A caller that
   * changes corpus, brain, or serving configuration must supply the new identity
   * (or call invalidate) so an in-flight read cannot cross that boundary. */
  cacheIdentity?: { readonly corpusId?: string; readonly brainId?: string; readonly configHash?: string };
  kernelTrace(event: Parameters<typeof traceEvent>[1]): void;
  sourceAnchorSemanticFramesCached(options?: { residentOnly?: boolean }): Promise<Array<{ frame: SemanticFrameRecord; surface?: string; surfaceUnits: string[] }>>;
}) {
  const { deps, clock, hasher, candidates, failures, kernelTrace, sourceAnchorSemanticFramesCached } = options;
  const surfaceLanguageMemoryCacheMs = options.cacheMs;
  const cacheIdentity = {
    corpusId: options.cacheIdentity?.corpusId ?? "corpus:unspecified",
    brainId: options.cacheIdentity?.brainId ?? "brain:unspecified",
    configHash: options.cacheIdentity?.configHash ?? deps.evaluationCondition?.configHash ?? "config:unspecified"
  };

  const graphSliceCacheMaxEntries = positiveRuntimeInt("SCCE_GRAPH_SLICE_CACHE_ENTRIES", 128);

  const graphSliceCacheMaxBytes = positiveRuntimeInt("SCCE_GRAPH_SLICE_CACHE_MB", 256) * 1024 * 1024;
  const evidenceSearchInFlightMaxEntries = positiveRuntimeInt("SCCE_EVIDENCE_SEARCH_INFLIGHT", 128);
  const evidenceSearchCacheMaxEntries = positiveRuntimeInt("SCCE_EVIDENCE_SEARCH_CACHE_ENTRIES", 128);
  const evidenceSearchCacheMaxBytes = positiveRuntimeInt("SCCE_EVIDENCE_SEARCH_CACHE_MB", 64) * 1024 * 1024;
  const evidenceSearchNegativeCacheMs = positiveRuntimeInt("SCCE_GRAPH_SLICE_NEGATIVE_CACHE_MS", 30_000);

  /**
   * Real, measured fix: a single turn's hot-neighborhood retrieval was
   * budgeted against 80% of the *shared cache's* size limit
   * (SCCE_GRAPH_SLICE_CACHE_MB, default 256MB -> ~205MB) -- a limit sized
   * for how much the process-wide cache may hold across many turns, not
   * for one turn's own working set. Measured against the real database:
   * a single "bounded" slice (1,642 nodes) reached 164MB, comfortably
   * under that 205MB budget, so fitRuntimeGraphSliceToBudget's own
   * pruning loop never triggered at all. The real driver was
   * `estimateRuntimeGraphSliceBytes` correctly reporting each evidence
   * span's full, untruncated `text` field (real Wikipedia articles can
   * run to `maxArticleChars` in scce.config.json, currently 160,000
   * chars) with no per-span cap, unlike every other field in that
   * estimate. A genuinely separate, much smaller per-turn budget makes
   * the existing count-based pruning loop actually engage.
   */
  const hotNeighborhoodSliceBudgetBytes = positiveRuntimeInt("SCCE_GRAPH_SLICE_TURN_BUDGET_MB", 16) * 1024 * 1024;

  const hotNeighborhoodEnabled = runtimeFlag("SCCE_HOT_NEIGHBORHOOD", true);

  /**
   * Real, measured fix: these three limits bound what gets *fetched from
   * Postgres* before fitRuntimeGraphSliceToBudget ever runs -- the byte
   * budget above only prunes the in-memory result afterward, so a fetch
   * limit far larger than what the budget will ever keep just means
   * paying (in real getEvidenceBatch/node-load query time, transferring
   * up to `maxArticleChars`-sized full text per evidence span) for data
   * that gets discarded moments later. Measured live: with the old 3000/
   * 6000/3000 defaults, graph-slice retrieval alone cost ~19-21 real
   * seconds even after the byte-budget trim above was fixed, because the
   * trim runs *after* this fetch. fitRuntimeGraphSliceToBudget's own
   * floors are 256 nodes / 512 edges / 128 evidence, so these give the
   * trimmer real headroom (~2.5x) to pick the best candidates without
   * fetching an order of magnitude more than any turn will ever keep.
   */
  const hotNeighborhoodNodeLimit = positiveRuntimeInt("SCCE_HOT_NEIGHBORHOOD_NODES", 640);

  const hotNeighborhoodEdgeLimit = positiveRuntimeInt("SCCE_HOT_NEIGHBORHOOD_EDGES", 1280);
  const hotNeighborhoodMaxNodeBytes = positiveRuntimeInt("SCCE_HOT_NEIGHBORHOOD_MAX_NODE_BYTES", 32_768);

  const hotNeighborhoodEvidenceLimit = positiveRuntimeInt("SCCE_HOT_NEIGHBORHOOD_EVIDENCE", 320);

  const sourceAnchorHotNodeLimit = positiveRuntimeInt("SCCE_SOURCE_ANCHOR_HOT_NODES", 16);

  const sourceAnchorHotEdgeLimit = positiveRuntimeInt("SCCE_SOURCE_ANCHOR_HOT_EDGES", 32);

  const sourceAnchorEvidenceCacheMaxEntries = positiveRuntimeInt("SCCE_SOURCE_ANCHOR_EVIDENCE_CACHE_ENTRIES", 4096);
  const sourceAnchorEvidenceCacheMaxBytes = options.sourceAnchorEvidenceCacheMaxBytes
    ?? positiveRuntimeInt("SCCE_SOURCE_ANCHOR_EVIDENCE_CACHE_MB", graphSliceCacheMaxBytes / 1024 / 1024) * 1024 * 1024;

  const graphSliceCache = new GraphSliceCache({
    maxEntries: graphSliceCacheMaxEntries,
    maxBytes: graphSliceCacheMaxBytes,
    ttlMs: surfaceLanguageMemoryCacheMs,
    negativeTtlMs: positiveRuntimeInt("SCCE_GRAPH_SLICE_NEGATIVE_CACHE_MS", 30_000),
    now: () => clock.now()
  });
  const graphSliceInFlight = new Map<string, { epoch: number; promise: Promise<RuntimeGraphSliceValue> }>();
  const evidenceBatchInFlight = new Map<string, { epoch: number; promise: Promise<EvidenceSpan[]> }>();
  // Source anchored turns already deduplicate equivalent queries within one
  // invocation. Keep the same bounded single-flight boundary across concurrent
  // invocations too: the result is shared only while storage is in flight, so
  // admission and per-request filtering still run independently for every turn.
  const evidenceSearchInFlight = new Map<string, {
    epoch: number;
    promise: Promise<Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>>;
  }>();
  /**
   * Completed anchor searches, kept on the same terms as the graph-slice
   * cache above them: same TTL, same epoch invalidation on ingest, empty
   * results on the short negative TTL. The slice cache only hits when a
   * whole request repeats (features + topic terms + scaffolding all equal);
   * anchor groups repeat far more often than requests do -- a follow-up, a
   * second question about the same subject, or a creative prompt sharing a
   * group with an earlier one re-ran up to nine limit-64 searches, each
   * hydrating 64 spans through archive decode, for rows the process had
   * already paid for. Bounded by entries and estimated span bytes because
   * resident memory, not entry count, is this process's scarce resource.
   */
  const evidenceSearchCache = new Map<string, {
    loadedAt: number;
    epoch: number;
    bytes: number;
    value: Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>;
  }>();
  let evidenceSearchCacheBytes = 0;


  let runtimeCacheEpoch = 0;

  let requireDurableGraphLookup = false;

  let hotNeighborhood: HotGraphNeighborhood | undefined;

  let hotNeighborhoodLoad: Promise<HotGraphNeighborhood | undefined> | undefined;

  const sourceAnchorEvidenceCache = new Map<string, { loadedAt: number; value: EvidenceSpan; bytes: number }>();
  let sourceAnchorEvidenceCacheBytes = 0;

  function cacheSourceAnchorEvidence(span: EvidenceSpan, loadedAt: number): void {
    const id = String(span.id);
    sourceAnchorEvidenceCacheBytes -= sourceAnchorEvidenceCache.get(id)?.bytes ?? 0;
    sourceAnchorEvidenceCache.delete(id);
    const bytes = estimateEvidenceSpanBytes(span);
    if (bytes > sourceAnchorEvidenceCacheMaxBytes) return;
    sourceAnchorEvidenceCache.set(id, { loadedAt, value: span, bytes });
    sourceAnchorEvidenceCacheBytes += bytes;
    trimSourceAnchorEvidenceCache();
  }

  function trimSourceAnchorEvidenceCache(): void {
    if (sourceAnchorEvidenceCache.size <= sourceAnchorEvidenceCacheMaxEntries && sourceAnchorEvidenceCacheBytes <= sourceAnchorEvidenceCacheMaxBytes) return;
    const eviction = [...sourceAnchorEvidenceCache.entries()]
      .sort((left, right) => left[1].loadedAt - right[1].loadedAt || left[0].localeCompare(right[0]));
    for (const [key, entry] of eviction) {
      if (sourceAnchorEvidenceCache.size <= sourceAnchorEvidenceCacheMaxEntries && sourceAnchorEvidenceCacheBytes <= sourceAnchorEvidenceCacheMaxBytes) break;
      sourceAnchorEvidenceCache.delete(key);
      sourceAnchorEvidenceCacheBytes -= entry.bytes;
    }
  }

  async function evidenceBatchSingleFlight(ids: readonly EvidenceSpan["id"][]): Promise<EvidenceSpan[]> {
    const boundedIds = uniqueKernelStrings(ids.map(String)).slice(0, sourceAnchorEvidenceCacheMaxEntries);
    if (!boundedIds.length) return [];
    const epoch = runtimeCacheEpoch;
    const batchKey = hasher.digestHex(JSON.stringify({ ...cacheIdentity, epoch, ids: boundedIds }));
    let pending = evidenceBatchInFlight.get(batchKey);
    if (!pending || pending.epoch !== epoch) {
      const promise = deps.storage.evidence.getEvidenceBatch(boundedIds as EvidenceSpan["id"][]);
      pending = { epoch, promise };
      evidenceBatchInFlight.set(batchKey, pending);
      void promise.then(() => undefined, () => undefined).finally(() => {
        if (evidenceBatchInFlight.get(batchKey)?.promise === promise) evidenceBatchInFlight.delete(batchKey);
      });
    }
    const loaded = await pending.promise;
    if (epoch === runtimeCacheEpoch) {
      const now = clock.now();
      for (const span of loaded) cacheSourceAnchorEvidence(span, now);
      trimSourceAnchorEvidenceCache();
    }
    return loaded;
  }

  function evidenceSearchSingleFlight(
    query: Parameters<typeof deps.storage.evidence.searchEvidence>[0]
  ): Promise<Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>> {
    const epoch = runtimeCacheEpoch;
    const key = hasher.digestHex(JSON.stringify({ ...cacheIdentity, epoch, query }));
    const cached = evidenceSearchCache.get(key);
    if (cached && cached.epoch === epoch) {
      const ttlMs = cached.value.length ? surfaceLanguageMemoryCacheMs : evidenceSearchNegativeCacheMs;
      if (clock.now() - cached.loadedAt < ttlMs) {
        // Refresh recency: eviction below is oldest-first.
        evidenceSearchCache.delete(key);
        evidenceSearchCache.set(key, cached);
        return Promise.resolve(cached.value);
      }
      evidenceSearchCache.delete(key);
      evidenceSearchCacheBytes -= cached.bytes;
    }
    const resident = evidenceSearchInFlight.get(key);
    if (resident && resident.epoch === epoch) return resident.promise;
    const promise = deps.storage.evidence.searchEvidence(query).then(value => {
      if (epoch === runtimeCacheEpoch) {
        const bytes = value.reduce((sum, item) => sum + estimateEvidenceSpanBytes(item.span) + 64, 0);
        if (bytes <= evidenceSearchCacheMaxBytes) {
          evidenceSearchCacheBytes -= evidenceSearchCache.get(key)?.bytes ?? 0;
          evidenceSearchCache.delete(key);
          evidenceSearchCache.set(key, { loadedAt: clock.now(), epoch, bytes, value });
          evidenceSearchCacheBytes += bytes;
          for (const [oldestKey, oldest] of evidenceSearchCache) {
            if (evidenceSearchCache.size <= evidenceSearchCacheMaxEntries
              && evidenceSearchCacheBytes <= evidenceSearchCacheMaxBytes) break;
            evidenceSearchCache.delete(oldestKey);
            evidenceSearchCacheBytes -= oldest.bytes;
          }
        }
      }
      return value;
    });
    // Do not let a burst of unrelated turns turn single-flight into an
    // unbounded promise registry. Once full, this query still proceeds, it
    // simply does not become reusable by another concurrent turn.
    if (evidenceSearchInFlight.size >= evidenceSearchInFlightMaxEntries) return promise;
    evidenceSearchInFlight.set(key, { epoch, promise });
    void promise.then(() => undefined, () => undefined).finally(() => {
      if (evidenceSearchInFlight.get(key)?.promise === promise) evidenceSearchInFlight.delete(key);
    });
    return promise;
  }


  async function sourceAnchorEvidenceBatchCached(
    ids: readonly EvidenceSpan["id"][],
    residentOnly = false
  ): Promise<EvidenceSpan[]> {
    const boundedIds = uniqueKernelStrings(ids.map(String))
      .slice(0, sourceAnchorEvidenceCacheMaxEntries);
    if (!boundedIds.length) return [];
    const now = clock.now();
    const selected = new Map<string, EvidenceSpan>();
    const hot = await hotNeighborhoodIfResident();
    for (const id of boundedIds) {
      const cached = sourceAnchorEvidenceCache.get(id);
      if (cached && now - cached.loadedAt < surfaceLanguageMemoryCacheMs) {
        selected.set(id, cached.value);
        continue;
      }
      const resident = hot?.evidenceById.get(id);
      if (resident) {
        selected.set(id, resident);
        cacheSourceAnchorEvidence(resident, now);
      }
    }
    const missing = boundedIds
      .filter(id => !selected.has(id))
      .map(id => id as EvidenceSpan["id"]);
    if (missing.length && !residentOnly) {
      const loaded = await evidenceBatchSingleFlight(missing);
      for (const span of loaded) {
        const id = String(span.id);
        selected.set(id, span);
      }
    }
    trimSourceAnchorEvidenceCache();
    return boundedIds
      .map(id => selected.get(id))
      .filter((span): span is EvidenceSpan => Boolean(span));
  }


  function cachedGraphSlice(cacheKey: string): RuntimeGraphSliceValue | undefined {
    return graphSliceCache.get(cacheKey);
  }


  function cacheGraphSlice(cacheKey: string, value: RuntimeGraphSliceValue, source: GraphSliceCacheSource): RuntimeGraphSliceValue {
    return graphSliceCache.set(cacheKey, value, source);
  }


  async function graphForText(text: string, options: {
    allowSemanticFrameEvidence?: boolean;
    /** Select evidence spans first, then hydrate only their bounded graph slice. */
    evidenceFirst?: boolean;
    /** Shared operator-derived access control. When absent, legacy direct callers retain structural fallback behavior. */
    evidenceAccess?: { readonly sourceCodeEvidenceAllowed: boolean };
    sourceAnchoringRequired?: boolean;
    residentOnly?: boolean;
    /** The request's learned scaffolding (closed class); an anchor group made only of it is not a subject to search. */
    requestScaffolding?: ReadonlySet<string>;
    /** The role language's trained models, so anchor search can widen a relation word to its morphological
     *  siblings actually observed in the corpus's own vocabulary (see learnedMorphologicalSiblings). */
    languageModels?: readonly KneserNeyModel[];
    continuationPopulation?: LanguageContinuationPopulation;
    contextualQa?: { constructions: VerifiedContextualQaConstructions; generation: number; sourceVersionAllowlist?: readonly string[] };
    /** This turn's evaluation trace, so a slice served from cache records which condition owns the entry. */
    evaluation?: { trace: EvaluationTraceRecorder };
  } = {}) {
    const queryPreparationStarted = Date.now();
    const allowSemanticFrameEvidence = options.allowSemanticFrameEvidence !== false;
    const evidenceFirst = options.evidenceFirst === true;
    const sourceAnchoringRequired = options.sourceAnchoringRequired ?? requestNeedsSourceAnchoredEvidence(text);
    const sourceCodeEvidenceAllowed = options.evidenceAccess?.sourceCodeEvidenceAllowed ?? false;
    const residentOnly = options.residentOnly === true;
    const languageModels = options.languageModels ?? [];
    const continuationPopulation = options.continuationPopulation;
    const sourceAnchorFeatures = sourceAnchoringRequired ? sourceAnchorRetrievalFeatures(text, languageModels, continuationPopulation) : [];
    const features = sourceAnchoringRequired
      ? sourceAnchorFeatures.map(feature => feature.slice("anchor:".length))
      : graphRetrievalFeatures(text);
    const topicTerms = sourceAnchoringRequired
      ? sourceEvidenceAnchorsForRequest(text).slice(0, 8)
      : graphTopicTermsForText(text);
    kernelTrace({
      stage: "graph.resolve.query_features",
      label: "kernel.graphForText",
      durationMs: Date.now() - queryPreparationStarted,
      counts: { features: features.length, topicTerms: topicTerms.length },
      support: { sourceAnchoringRequired, residentOnly, evidenceFirst }
    });
    // Namespaced by evaluation condition, which it was not.
    //
    // A slice cached while answering under `full` was served to `no_graph`, `lexical_only` and every other
    // condition, because the key described the request and not the runtime that would answer it. Conditions that
    // are supposed to differ shared results in the same process, which is exactly what an ablation must not do.
    // `currentEvaluationCacheOwner` is the condition's own cache identity -- namespace, condition id and config
    // hash -- and had no caller. Without a condition configured the key is unchanged, so ordinary turns keep the
    // cache they had. Deliberately not `createEvaluationCacheKey`: that key also binds brain, corpus, source and
    // build hashes, none of which this layer holds, and supplying blanks would weaken a stronger contract.
    const logicalCacheKey = hasher.digestHex(JSON.stringify({
      cacheIdentity,
      features,
      topicTerms,
      allowSemanticFrameEvidence,
      sourceAnchoringRequired,
      sourceCodeEvidenceAllowed,
      residentOnly,
      evidenceFirst,
      quotedSequence: sourceAnchoringRequired && hasExplicitQuotationOrGapStructure(text) && requestSentenceSequences(text).length > 0,
      scaffolding: [...(options.requestScaffolding ?? [])].sort()
    })).slice(0, 32);
    const cacheOwner = deps.evaluationCondition ? currentEvaluationCacheOwner(deps.evaluationCondition) : undefined;
    const cacheKey = cacheOwner
      ? `${cacheOwner.cacheNamespace}:${cacheOwner.conditionId}:${cacheOwner.configHash}:${logicalCacheKey}`
      : logicalCacheKey;
    const exact = cachedGraphSlice(cacheKey);
    // The sealed trace verifier checks every cacheRead for CACHE_OWNER_CONDITION_MISMATCH -- a cache entry produced
    // by another condition -- and the runtime never emitted one, so the check could not fire and the slice cache
    // shared entries across conditions undetected for as long as it did. `cacheRead` and `currentEvaluationCacheOwner`
    // both existed with no caller; together they are the evidence that verifier was written to read.
    if (cacheOwner && options.evaluation) {
      options.evaluation.trace.cacheRead({
        component: "graph",
        boundary: "graph.slice-cache",
        cacheKey,
        owner: cacheOwner,
        hit: Boolean(exact)
      });
    }
    if (exact) return exact;
    if (sourceAnchoringRequired) {
      if (residentOnly) {
        const residentHot = await hotNeighborhoodIfResident();
        if (residentHot) {
          const hotAnchoredEvidence = await withOpeningBlocks(text, sourceAnchoredEvidenceFromHot(residentHot, text));
          const hotSlice = hotAnchoredEvidence.length
            ? graphSliceFromHotEvidence(residentHot, hotAnchoredEvidence, features, topicTerms)
            : undefined;
          if (hotSlice && !temporalCounterexampleExpected(text, hotAnchoredEvidence)) return cacheGraphSlice(cacheKey, hotSlice, "hot-neighborhood");
        }
        const semanticSelection = allowSemanticFrameEvidence
          ? await sourceAnchorSemanticFrameEvidence(text, true)
          : { evidence: [], semanticFrameBoundEvidenceIds: [] };
        const certifyingSemanticEvidence = semanticSelection.evidence
          .filter(span => isSourceContentEvidence(span));
        const semanticIds = new Set(semanticSelection.semanticFrameBoundEvidenceIds
          .filter(id => certifyingSemanticEvidence.some(span => String(span.id) === id)));
        const anchored = sourceIdentityAdmissibleEvidenceForRequest(text, certifyingSemanticEvidence, semanticIds);
        const semanticInitialismTokens = requestInitialismCandidates(text, sourceEvidenceAnchorsForRequest(text));
        const evidence = semanticInitialismTokens.length
          && !anchored.evidence.some(span => evidenceTitleInitialismMatches(span, semanticInitialismTokens))
          ? []
          : anchored.evidence.slice(0, 24);
        if (evidence.length) {
          const admittedIds = new Set(evidence.map(span => String(span.id)));
          return cacheGraphSlice(cacheKey, emptyRuntimeGraphSlice(
            {
              evidenceIds: evidence.map(span => span.id),
              features: [...features],
              topicTerms,
              radius: 0,
              limitNodes: 0,
              limitEdges: 0
            },
            evidence,
            semanticSelection.semanticFrameBoundEvidenceIds.filter(id => admittedIds.has(id))
          ), "hot-neighborhood");
        }
      }
      const anchoredEvidenceStarted = Date.now();
      // A resident-only turn already attempted the semantic-frame lookup
      // above (residentOnly: true) before falling through here; retrying
      // it non-resident would both double the lookup and break the bounded
      // turn's residency contract, so only attempt it once per turn.
      const anchoredSelection = await sourceAnchoredEvidenceForText(text, features, allowSemanticFrameEvidence && !residentOnly, options.requestScaffolding, languageModels, continuationPopulation, sourceCodeEvidenceAllowed, options.contextualQa);
      kernelTrace({
        stage: "graph.resolve.anchor_evidence",
        label: "kernel.graphForText",
        durationMs: Date.now() - anchoredEvidenceStarted,
        counts: {
          evidence: anchoredSelection.evidence.length,
          semanticFrameEvidence: anchoredSelection.semanticFrameBoundEvidenceIds.length
        }
      });
      const anchoredEvidence = anchoredSelection.evidence;
      // Near-duplicate fast path: the duplicated sentence's span IS the
      // answer source; the radius-1 graph fetch and hot-neighborhood load
      // buy nothing and cost most of the turn's 5s graphSlice budget breach.
      const fastPathSequences = requestSentenceSequences(text);
      const nearDuplicateEvidence = fastPathSequences.length
        ? anchoredEvidence.filter(span => spanContainsRequestNearDuplicateSentence(span, fastPathSequences))
        : [];
      if (nearDuplicateEvidence.length) {
        kernelTrace({
          stage: "graph.resolve.near_duplicate_fast_path",
          label: "kernel.graphForText",
          counts: { evidence: nearDuplicateEvidence.length }
        });
        const quotationEvidence = joinContiguousQuotationSpans(mergeEvidenceSpans(nearDuplicateEvidence), sourceContentHash);
        return cacheGraphSlice(cacheKey, emptyRuntimeGraphSlice(
          { evidenceIds: quotationEvidence.map(span => span.id), features: [...features], topicTerms, radius: 0, limitNodes: 0, limitEdges: 0 },
          quotationEvidence,
          anchoredSelection.semanticFrameBoundEvidenceIds
        ), "postgres");
      }
      if (!anchoredEvidence.length) {
        return cacheGraphSlice(cacheKey, { graph: { nodes: [], edges: [], hyperedges: [], bounded: true, query: { evidenceIds: [], features: [...features], topicTerms, radius: 0, limitNodes: 0, limitEdges: 0 } }, evidence: [], semanticFrameBoundEvidenceIds: [] }, "postgres");
      }
      const residentGraphHot = await hotNeighborhoodIfResident();
      const residentSlice = residentGraphHot
        ? graphSliceFromHotEvidence(residentGraphHot, anchoredEvidence, features, topicTerms)
        : undefined;
      if (residentSlice) {
        return cacheGraphSlice(cacheKey, {
          ...residentSlice,
          evidence: mergeEvidenceSpans(anchoredEvidence),
          semanticFrameBoundEvidenceIds: anchoredSelection.semanticFrameBoundEvidenceIds
        }, "hot-neighborhood");
      }
      const anchoredGraphStarted = Date.now();
      const boundedSlice = await graphForEvidenceIds(anchoredEvidence.map(span => span.id), {
        adaptiveWidening: evidenceFirst
      });
      const graph = boundedSlice.graph;
      kernelTrace({
        stage: "graph.resolve.anchor_slice",
        label: "kernel.graphForText",
        durationMs: Date.now() - anchoredGraphStarted,
        counts: { nodes: graph.nodes.length, edges: graph.edges.length, hyperedges: graph.hyperedges.length }
      });
      const value: RuntimeGraphSliceValue = {
        graph: {
          ...graph,
          query: { ...graph.query, evidenceIds: anchoredEvidence.map(span => span.id), evidenceBoundOnly: true }
        },
        evidence: mergeEvidenceSpans(anchoredEvidence),
        semanticFrameBoundEvidenceIds: anchoredSelection.semanticFrameBoundEvidenceIds
      };
      return cacheGraphSlice(cacheKey, value, "postgres");
    }
    // An unanchored (creative-projected) request that quotes a remembered sentence is recall; the quoted sentence's span is the answer source.
    if (!sourceAnchoringRequired && !residentOnly) {
      const quoted = await quotationGraphSlice(text, features, topicTerms, options.evidenceAccess?.sourceCodeEvidenceAllowed);
      if (quoted) return cacheGraphSlice(cacheKey, quoted, "postgres");
    }
    if (!requireDurableGraphLookup && !sourceAnchoringRequired) {
      const hot = await hotNeighborhoodCached();
      const hotSlice = hot ? graphSliceFromHotNeighborhood(hot, features, topicTerms) : undefined;
      if (hotSlice) return cacheGraphSlice(cacheKey, hotSlice, "hot-neighborhood");
    }
    if (residentOnly) {
      return cacheGraphSlice(
        cacheKey,
        emptyRuntimeGraphSlice({ evidenceIds: [], features: [...features], topicTerms, radius: 0, limitNodes: 0, limitEdges: 0 }, []),
        "hot-neighborhood"
      );
    }
    const value = await graphForTextUncached(text, features, topicTerms, evidenceFirst, sourceCodeEvidenceAllowed);
    requireDurableGraphLookup = false;
    return cacheGraphSlice(cacheKey, value, "postgres");
  }


  async function graphForEvidenceIds(
    evidenceIds: readonly string[],
    options: { radius?: number; adaptiveWidening?: boolean } = {}
  ): Promise<RuntimeGraphSliceValue> {
    const boundedEvidenceIds = uniqueKernelStrings(evidenceIds).slice(0, 80) as EvidenceSpan["id"][];
    if (!boundedEvidenceIds.length) return {
      graph: { nodes: [], edges: [], hyperedges: [], bounded: true, query: { evidenceIds: [] } },
      evidence: []
    };
    const radius = Math.max(0, Math.min(2, Math.floor(options.radius ?? 0)));
    // Start with the hot source-anchor budget. Each proof-driven widening may
    // double that bounded budget, but never crosses the graph slice caps.
    const limitNodes = Math.min(64, Math.max(1, Math.floor(sourceAnchorHotNodeLimit * (options.adaptiveWidening ? 2 ** radius : 1))));
    const limitEdges = Math.min(128, Math.max(1, Math.floor(sourceAnchorHotEdgeLimit * (options.adaptiveWidening ? 2 ** radius : 1))));
    const cacheKey = hasher.digestHex(JSON.stringify({
      cacheIdentity,
      evidenceIds: boundedEvidenceIds,
      radius,
      adaptiveWidening: options.adaptiveWidening === true
    })).slice(0, 32);
    const exact = cachedGraphSlice(cacheKey);
    if (exact) {
      if (!options.adaptiveWidening || radius >= 2 || !graphCoverageInsufficient(exact.graph, boundedEvidenceIds)) return exact;
      const widened = await graphForEvidenceIds(boundedEvidenceIds, { radius: radius + 1, adaptiveWidening: true });
      if (graphCoverageScore(widened.graph, boundedEvidenceIds) > graphCoverageScore(exact.graph, boundedEvidenceIds)) {
        return cacheGraphSlice(cacheKey, widened, "postgres");
      }
      return exact;
    }
    const resident = graphSliceInFlight.get(cacheKey);
    if (resident && resident.epoch === runtimeCacheEpoch) return resident.promise;
    const epoch = runtimeCacheEpoch;
    const promise = (async (): Promise<RuntimeGraphSliceValue> => {
      const graph = await deps.storage.graph.getSlice({
        evidenceIds: boundedEvidenceIds,
        // These IDs already name the prior turn's admitted proof basis. Do not
        // rediscover a neighbourhood before continuing that discourse.
        evidenceBoundOnly: true,
        radius,
        limitNodes,
        limitEdges,
        maxRepresentationBytes: hotNeighborhoodMaxNodeBytes
      });
      const boundedGraph: GraphSlice = {
        ...graph,
        query: {
          ...graph.query,
          evidenceIds: boundedEvidenceIds,
          evidenceBoundOnly: true,
          radius,
          limitNodes,
          limitEdges,
          maxRepresentationBytes: hotNeighborhoodMaxNodeBytes
        }
      };
      const graphEvidenceIds = uniqueKernelStrings([
        ...boundedEvidenceIds.map(String),
        ...boundedGraph.nodes.flatMap(node => node.evidenceIds.map(String)),
        ...boundedGraph.edges.flatMap(edge => edge.evidenceIds.map(String)),
        ...boundedGraph.hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
      ]).slice(0, 80);
      const graphEvidence = graphEvidenceIds.length ? await evidenceBatchSingleFlight(graphEvidenceIds as EvidenceSpan["id"][]) : [];
      const value = { graph: boundedGraph, evidence: graphEvidence };
      if (options.adaptiveWidening && radius < 2 && graphCoverageInsufficient(boundedGraph, boundedEvidenceIds)) {
        kernelTrace({
          stage: "graph.resolve.evidence_first_widen",
          label: "kernel.graphForEvidenceIds",
          counts: { evidence: boundedEvidenceIds.length, nodes: boundedGraph.nodes.length, edges: boundedGraph.edges.length, radius },
          support: { fromRadius: radius, toRadius: radius + 1 }
        });
        const widened = await graphForEvidenceIds(boundedEvidenceIds, { radius: radius + 1, adaptiveWidening: true });
        if (graphCoverageScore(widened.graph, boundedEvidenceIds) > graphCoverageScore(boundedGraph, boundedEvidenceIds)) {
          return epoch === runtimeCacheEpoch ? cacheGraphSlice(cacheKey, widened, "postgres") : widened;
        }
      }
      return epoch === runtimeCacheEpoch ? cacheGraphSlice(cacheKey, value, "postgres") : value;
    })();
    graphSliceInFlight.set(cacheKey, { epoch, promise });
    void promise.then(() => undefined, () => undefined).finally(() => {
      if (graphSliceInFlight.get(cacheKey)?.promise === promise) graphSliceInFlight.delete(cacheKey);
    });
    return promise;
  }

  function graphCoverageInsufficient(graph: GraphSlice, evidenceIds: readonly string[]): boolean {
    const coverage = graphCoverageScore(graph, evidenceIds);
    // A single proof bearing span can stand on its own node. Multiple spans
    // need either all IDs represented or relation topology to explain their
    // connection before the bounded slice is sufficient for proof work.
    return coverage < evidenceIds.length
      || evidenceIds.length > 1 && graph.edges.length === 0 && graph.hyperedges.length === 0;
  }

  function graphCoverageScore(graph: GraphSlice, evidenceIds: readonly string[]): number {
    const represented = new Set<string>([
      ...graph.nodes.flatMap(node => node.evidenceIds.map(String)),
      ...graph.edges.flatMap(edge => edge.evidenceIds.map(String)),
      ...graph.hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
    ]);
    return evidenceIds.filter(id => represented.has(String(id))).length;
  }


  async function graphForEvidenceIdsUnrouted(evidenceIds: readonly string[]): Promise<RuntimeGraphSliceValue> {
    // “Unrouted” means do not widen beyond the supplied proof basis. It does
    // not mean bypass the bounded resolver: this path is used by discourse
    // turns that already have evidence IDs, so repeating the graph/evidence
    // reads for concurrent turns was pure duplicate database work. The
    // bounded resolver preserves the exact evidence boundary while sharing
    // the same cache and in-flight reads as every other evidence-addressed
    // turn.
    return graphForEvidenceIds(evidenceIds);
  }


  async function evidenceOnlyForText(text: string, allowSemanticFrameEvidence = true, sourceCodeEvidenceAllowed = false): Promise<RuntimeGraphSliceValue> {
    const features = graphRetrievalFeatures(text);
    const topicTerms = graphTopicTermsForText(text);
    if (requestNeedsSourceAnchoredEvidence(text)) {
      const selection = await sourceAnchoredEvidenceForText(text, features, allowSemanticFrameEvidence, undefined, [], undefined, sourceCodeEvidenceAllowed);
      return emptyRuntimeGraphSlice(
        { evidenceIds: selection.evidence.map(span => span.id), features, topicTerms, radius: 0, limitNodes: 0, limitEdges: 0 },
        selection.evidence,
        selection.semanticFrameBoundEvidenceIds
      );
    }
    const evidence = candidatesByBinding(
      (await deps.storage.evidence.searchEvidence({ features, limit: 40 })).map(item => item.span),
      text,
      sourceCodeEvidenceAllowed
    );
    return emptyRuntimeGraphSlice({ evidenceIds: evidence.map(span => span.id), features, topicTerms, radius: 0, limitNodes: 0, limitEdges: 0 }, evidence);
  }


  async function evidenceOnlyForIds(evidenceIds: readonly string[]): Promise<RuntimeGraphSliceValue> {
    const bounded = uniqueKernelStrings(evidenceIds).slice(0, 80) as EvidenceSpan["id"][];
    const evidence = bounded.length ? await deps.storage.evidence.getEvidenceBatch(bounded) : [];
    return emptyRuntimeGraphSlice({ evidenceIds: bounded, radius: 0, limitNodes: 0, limitEdges: 0 }, evidence);
  }


  function emptyRuntimeGraphSlice(query: GraphSlice["query"], evidence: readonly EvidenceSpan[], semanticFrameBoundEvidenceIds: readonly string[] = []): RuntimeGraphSliceValue {
    return {
      graph: { nodes: [], edges: [], hyperedges: [], bounded: true, query },
      evidence: [...evidence],
      semanticFrameBoundEvidenceIds: [...semanticFrameBoundEvidenceIds]
    };
  }


  // "Resident" has to mean already here. Returning the in-flight warm-up made a turn wait for a cache it did
  // not ask for: measured 9.1s of a 11.4s turn spent awaiting a warm-up started by the previous turn, most of it
  // idle on the connection. The load still runs, and the turn that started it still benefits; a turn that only
  // wanted to peek takes the durable path instead of paying for someone else's cache.
  /** A request bigram is one word order; the source may use the other ("Who played Sisko?" against "Sisko,
   *  played by Avery Brooks"). When the bigram matches nothing, its own symbols are searched instead, so the
   *  order the asker chose never decides whether the article is found. */
  async function searchAnchorGroup(group: readonly string[], sourceKinds: { deprioritizeSourceKinds?: string[] }, proseOnly: boolean, text = "", subjectLed = true, allowSymbolFallback = true, searchCache?: Map<string, Promise<Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>>>): Promise<Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>> {
    // The subject this group is searching for, so a source *titled* with it outranks one that merely contains it.
    // A group carrying a quoted sentence opens on that sentence's first pair, not on a subject, so its leading
    // feature names no title to rank by and reading one out of it ranks whatever source happens to spell it.
    const titleUnits = subjectLed ? anchorGroupTitleUnits(group) : [];
    // A prose question's hits are the prose hits: four source comments carrying "Lovelace born" satisfied this
    // search, were dropped as code afterwards, and the symbol fallback that would have found the article never ran.
    // Control corpora (request-requirement, creative-event bootstraps) and the workspace's own titleless documents
    // repeat a subject's name far more densely than its article does, and took every result slot the moment the
    // request corpus was ingested: "Who is Ada Lovelace?" retrieved eleven spans and her article was not among them.
    // Over-fetch, drop control spans before ranking, and let titled sources precede titleless ones.
    const usable = (rows: Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>) => {
      // A source file that declares the identifier the request names is about that request, code lane or not.
      const bound = rows.map(item => ({ item, binding: retrievalBinding(item.span, { requestText: text, sourceCodeEvidenceAllowed: !proseOnly }) }));
      const kept = (proseOnly ? bound.filter(entry => retrievalBindingCarries(entry.binding)) : bound).filter(entry => !isControlCorpusSpan(entry.item.span));
      // The frontier ranked a deprioritized kind last; re-interleaving it here by title would undo that, so the
      // kind leads the sort and titled-before-titleless decides within it. Stable: every other row keeps its place.
      const tier = (entry: typeof kept[number]) => (entry.binding.sourceKind.deprioritized ? 2 : 0) + (evidenceSpanProvenanceTitle(entry.item.span) ? 0 : 1);
      return kept
        .map((entry, index) => ({ ...entry, index }))
        .sort((left, right) => tier(left) - tier(right) || left.index - right.index)
        .slice(0, 32)
        .map(entry => entry.item);
    };
    // A request that quotes one of the corpus's own sentences is answered where that sentence sits, so the
    // opening-block prior in the ranking has nothing to say about it and outranks the span that carries it.
    const openingBlockPrior = !hasExplicitQuotationOrGapStructure(text) || requestSentenceSequences(text).length === 0;
    const search = (query: Parameters<typeof deps.storage.evidence.searchEvidence>[0]) => {
      // Several generated groups can be equivalent after feature normalization (and a symbol fallback can
      // duplicate another group's primary query). Cache only within this source-anchored invocation: this removes
      // duplicate in-flight database work while keeping evidence fresh across turns and preserving every query's
      // exact options, limit, and ranking semantics.
      const key = JSON.stringify(query);
      const cached = searchCache?.get(key);
      if (cached) return cached;
      const pending = evidenceSearchSingleFlight(query);
      searchCache?.set(key, pending);
      return pending;
    };
    // A phrase query is already the selective path. Mixing its component symbol into the same SQL request makes
    // Postgres count and rank the symbol's entire posting frontier before it can return the phrase hit. On the
    // r004 brain, five overlapping Dolly groups took 83,320ms wall this way; the same groups with their bigrams
    // alone took 277ms and returned the identical evidence owner. The symbol lane still exists immediately below
    // as the order-insensitive retry when the phrase finds no usable evidence, so this removes redundant work
    // without removing the rare-identifier / reversed-word-order recovery contract.
    const phraseFeatures = group.filter(feature => feature.startsWith("anchor:bi:"));
    const primaryFeatures = phraseFeatures.length ? phraseFeatures : [...group];
    const rows = usable(await search({ features: primaryFeatures, limit: 64, openingBlockPrior, ...sourceKinds, ...(titleUnits.length ? { titleUnits } : {}) }));
    if (rows.length) return rows;
    const symbols = uniqueKernelStrings(group.flatMap(feature => feature.startsWith("anchor:bi:")
      ? feature.slice("anchor:bi:".length).split("|").filter(Boolean).map(unit => `anchor:sym:${unit}`)
      : []));
    return allowSymbolFallback && symbols.length
      ? usable(await search({ features: symbols, limit: 64, openingBlockPrior, ...sourceKinds, ...(titleUnits.length ? { titleUnits } : {}) }))
      : rows;
  }

  /** Every unit a group's features are made of. Pure. */
  function anchorGroupUnits(group: readonly string[]): string[] {
    return uniqueKernelStrings(group.flatMap(feature => feature.startsWith("anchor:bi:")
      ? feature.slice("anchor:bi:".length).split("|")
      : feature.startsWith("anchor:sym:")
        ? [feature.slice("anchor:sym:".length)]
        : []).map(unit => normalizePriorKey(unit)).filter(Boolean));
  }

  /** The units the group's subject is made of: its leading feature, since features arrive subject first. Pure. */
  function anchorGroupTitleUnits(group: readonly string[]): string[] {
    const lead = group[0] ?? "";
    const units = lead.startsWith("anchor:bi:")
      ? lead.slice("anchor:bi:".length).split("|")
      : lead.startsWith("anchor:sym:")
        ? [lead.slice("anchor:sym:".length)]
        : [];
    // A digit qualifier stays: it is short, and it is the whole difference between two titles.
    //
    // Dropping units under three characters removed the 11 from {apollo, 11}, so the title test matched both
    // "Apollo" and "Apollo 11" and the Greek god outranked the mission on its own article.
    const distinct = uniqueKernelStrings(units.map(unit => normalizePriorKey(unit))
      .filter(unit => [...unit].length >= 3 || /^\p{Number}+$/u.test(unit)));
    // Every unit must appear in the title, so a group of unrelated units matches nothing rather than everything.
    return distinct.length && distinct.length <= 4 ? distinct : [];
  }

  async function hotNeighborhoodIfResident(): Promise<HotGraphNeighborhood | undefined> {
    return hotNeighborhood;
  }


  async function quotationGraphSlice(text: string, features: readonly string[], topicTerms: readonly string[], sourceCodeEvidenceAllowed = false): Promise<RuntimeGraphSliceValue | undefined> {
    const sequences = requestSentenceSequences(text);
    if (!sequences.length || !sourceEvidenceAnchorsForRequest(text).length) return undefined;
    const anchorFeatures = sourceAnchorRetrievalFeatures(text).map(feature => feature.slice("anchor:".length));
    const selection = await sourceAnchoredEvidenceForText(text, anchorFeatures, false, undefined, [], undefined, sourceCodeEvidenceAllowed);
    const quoted = selection.evidence.filter(span => spanContainsRequestNearDuplicateSentence(span, sequences));
    if (!quoted.length) return undefined;
    kernelTrace({
      stage: "graph.resolve.near_duplicate_fast_path",
      label: "kernel.graphForText",
      counts: { evidence: quoted.length },
      support: { sourceAnchoringRequired: false }
    });
    const quotationEvidence = joinContiguousQuotationSpans(mergeEvidenceSpans(quoted), sourceContentHash);
    return emptyRuntimeGraphSlice(
      { evidenceIds: quotationEvidence.map(span => span.id), features: [...features], topicTerms: [...topicTerms], radius: 0, limitNodes: 0, limitEdges: 0 },
      quotationEvidence,
      selection.semanticFrameBoundEvidenceIds
    );
  }


function sourceContentHash(text: string): string {
    return `sha256_${hasher.digestHex(text)}`;
  }

  /**
   * The candidates a lane carries forward, ordered by the source-kind prior.
   *
   * One reading of the retrieval binding replaces the filter each lane used to write out for itself. A measured
   * refusal drops; an unmeasured binding is carried and ranked last, because absence of measurement is not
   * negative evidence and the turn's own admission is the first place the request can actually be measured.
   */
  function candidatesByBinding(
    spans: readonly EvidenceSpan[],
    requestText: string,
    sourceCodeEvidenceAllowed: boolean
  ): EvidenceSpan[] {
    const bound = spans
      .map(span => ({ span, binding: retrievalBinding(span, { requestText, sourceCodeEvidenceAllowed }) }))
      .filter(entry => retrievalBindingCarries(entry.binding));
    return bound
      .map((entry, index) => ({ ...entry, index }))
      .sort((left, right) => retrievalBindingRank(left.binding) - retrievalBindingRank(right.binding) || left.index - right.index)
      .map(entry => entry.span);
  }

async function sourceAnchoredEvidenceForText(text: string, features: readonly string[], allowSemanticFrameEvidence = true, requestScaffolding?: ReadonlySet<string>, languageModels: readonly KneserNeyModel[] = [], continuationPopulation?: LanguageContinuationPopulation, sourceCodeEvidenceAllowed = false,
    contextualQa?: { constructions: VerifiedContextualQaConstructions; generation: number; sourceVersionAllowlist?: readonly string[] }): Promise<SourceAnchoredEvidenceSelection> {
    // A group whose every unit is request scaffolding names no subject: "[which]" alone seeded the whole corpus's
    // postings of a question word (26s of one turn, measured) for nothing the article could answer with.
    const { groups: allGroups, quotedSentence } = sourceAnchorRetrievalFeatureGroups(text, languageModels, continuationPopulation);
    const scaffoldingOnly = (group: readonly string[]) => Boolean(requestScaffolding?.size) && anchorGroupUnits(group).every(unit => requestScaffolding!.has(unit));
    const contentGroups = allGroups.filter(group => !scaffoldingOnly(group));
    // A phrase made only from request scaffolding plus a subject already
    // searched as its own symbol contributes no new source identity. It can
    // still be extremely broad: live r004 `what|albedo` returned 32 rows and
    // made the anchor stage take 4.7s after `albedo` had already returned the
    // exact source. This boundary is learned/language-neutral: the caller
    // supplies its request-scaffolding population, and we only remove a group
    // when every non-scaffolding unit is present in a sibling singleton group.
    const singletonUnits = new Set(contentGroups.flatMap(group => group[0]?.startsWith("anchor:sym:")
      ? [normalizePriorKey(group[0].slice("anchor:sym:".length))]
      : []));
    const scaffoldingRepackagesSingleton = (group: readonly string[]) => Boolean(requestScaffolding?.size)
      && group !== quotedSentence
      && group.length > 0
      && group.every(feature => {
        const units = anchorGroupUnits([feature]).map(unit => normalizePriorKey(unit));
        const contentUnits = units.filter(unit => !requestScaffolding!.has(unit));
        return units.some(unit => requestScaffolding!.has(unit))
          && contentUnits.length > 0
          && contentUnits.every(unit => singletonUnits.has(unit));
      });
    const anchorFeatureGroups = contentGroups.filter(group => !scaffoldingRepackagesSingleton(group));
    const droppedScaffoldingGroups = allGroups.length - contentGroups.length;
    const droppedRedundantScaffoldingGroups = contentGroups.length - anchorFeatureGroups.length;
    const anchorFeatures = uniqueKernelStrings(anchorFeatureGroups.flat());
    // Source-bound retrieval should rank on the subject anchors themselves. Mixing
    // the full request feature field into this query makes common prompt fragments
    // match a large share of a hydrated corpus and turns overlap ranking into the
    // dominant turn cost. Fall back to the broader field only when no admissible
    // anchor feature could be derived.
    const evidenceSearchStarted = Date.now();
    // Each candidate anchor is searched as its own query rather than
    // blending every anchor's features into one overlap-ranked search: the
    // postgres anchor-posting search ranks by raw feature-overlap count, so
    // a document that only matches the real subject's anchor (one feature)
    // would lose to a document that happens to match several *other*
    // candidate anchors' generic bigrams (verified live: an all-lowercase
    // "who was ada lovelace..." query retrieved an unrelated "software
    // engineering"/"artificial intelligence" article instead of the Ada
    // Lovelace article once "computer science"-style anchors were blended
    // in alongside "ada lovelace"). Searching per-group and unioning
    // results lets sourceIdentityAdmissibleEvidenceForRequest's real
    // exact-title-match ranking see every candidate document at all.
    // A question that is not about code makes the repository kinds pay the frontier cost rather than deleting
    // them: they rank behind every other kind in the search itself, so the owner's repository can never crowd the
    // article out of the candidate set, and a request the operator misread can still see the source that names it.
    const proseSourceKinds = sourceCodeEvidenceAllowed
      ? {}
      : { deprioritizeSourceKinds: [...RETRIEVAL_DEPRIORITIZED_SOURCE_KINDS], excludeForceClasses: ["profile_excerpt_evidence"] };
    const perGroupCounts: Array<{ group: string[]; rows: number; heads: string[] }> = [];
    const searchCache = new Map<string, Promise<Awaited<ReturnType<typeof deps.storage.evidence.searchEvidence>>>>();
    // The five bounded ordinary groups may each issue one phrase query. Keep
    // at most four symbol-order fallbacks, in group priority order, for the
    // established nine-query ordinary-turn ceiling. An explicit quotation
    // or gap owns one additional precise sequence query and never falls back
    // to its generic symbols.
    const ordinaryGroups = anchorFeatureGroups.filter(group => group !== quotedSentence);
    const ordinaryFallbackBudget = Math.max(0, 9 - ordinaryGroups.length);
    const anchoredEvidenceResults = anchorFeatureGroups.length
      ? await Promise.all(anchorFeatureGroups.map(async (group, index) => {
        const ordinaryIndex = anchorFeatureGroups.slice(0, index).filter(candidate => candidate !== quotedSentence).length;
        const rows = await searchAnchorGroup(
          group,
          proseSourceKinds,
          !sourceCodeEvidenceAllowed,
          text,
          group !== quotedSentence,
          group !== quotedSentence && ordinaryIndex < ordinaryFallbackBudget,
          searchCache
        );
        // Only read under SCCE_TRACE_GROUPS below; building the heads for
        // every group on every turn was pure waste when tracing was off.
        if (process.env.SCCE_TRACE_GROUPS) perGroupCounts.push({ group: [...group], rows: rows.length, heads: rows.slice(0, 2).map(item => String(item.span.textPreview ?? "").replace(/\s+/gu, " ").slice(0, 50)) });
        return rows;
      })).then(groupResults => groupResults.flat())
      : await (async () => {
        const query = { features: uniqueKernelStrings(features).slice(0, 128), limit: 48, ...proseSourceKinds };
        const key = JSON.stringify(query);
        const cached = searchCache.get(key);
        if (cached) return cached;
        const pending = evidenceSearchSingleFlight(query);
        searchCache.set(key, pending);
        return pending;
      })();
    // Late-interaction visual prefilter (Phase 3): one more candidate group upstream of
    // admission and graph activation; it narrows, it never decides.
    const gatheredResults = [...anchoredEvidenceResults, ...(await visualEvidenceResults(text))];
    // 38,232 of the corpus's promoted spans are the owner's own source files, and four of them carry the
    // Lovelace birth date in a comment; for "When was Ada Lovelace born?" those outranked Wikipedia. A request
    // that is not about code is answered from prose while any prose remains; a code request keeps everything.
    const evidenceResults = sourceCodeEvidenceAllowed
      ? gatheredResults
      : gatheredResults.filter(item => retrievalBindingCarries(retrievalBinding(item.span, { requestText: text })));
    kernelTrace({
      stage: "graph.resolve.anchor_evidence_search",
      label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - evidenceSearchStarted,
      counts: { results: evidenceResults.length, features: anchorFeatures.length, groups: anchorFeatureGroups.length },
      // Which groups were actually searched, not just their flattened union: a request whose groups each return
      // nothing is a different failure from one whose results are filtered away afterwards, and the union hid that.
      support: {
        anchorFeatures,
        anchorFeatureGroups,
        droppedScaffoldingGroups,
        droppedRedundantScaffoldingGroups,
        // `gathered` is what the SEARCH produced; `afterProseFilter` is what the code-span filter below left. An
        // economics pass read the pair as the search's own before and after, found them equal in 2,248 of 2,252
        // invocations, and concluded a 3.7s search "changed nothing" while the numbers described a microsecond
        // filter. Named so the two can never be read as one operator again: 94.6% of these searches admit evidence
        // that reaches the final claim basis.
        searchProduced: gatheredResults.length,
        proseFilterRemoved: gatheredResults.length - evidenceResults.length,
        gathered: gatheredResults.length,
        afterProseFilter: evidenceResults.length,
        gatheredHeads: gatheredResults.slice(0, 6).map(item => String(item.span.id).slice(0, 34)),
        ...(process.env.SCCE_TRACE_GROUPS ? { perGroup: perGroupCounts } : {})
      }
    });
    const semanticFrameOwnersStarted = Date.now();
    const semanticFrameEvidence: SourceAnchoredEvidenceSelection = allowSemanticFrameEvidence
      ? await sourceAnchorSemanticFrameEvidence(text)
      : { evidence: [], semanticFrameBoundEvidenceIds: [] };
    kernelTrace({ stage: "graph.resolve.semantic_frame_owners", label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - semanticFrameOwnersStarted, counts: { evidence: semanticFrameEvidence.evidence.length } });
    const candidateAdmissionStarted = Date.now();
    // The frame lane fetches spans by id, so neither the SQL source-kind exclusion nor the prose filter above ever
    // saw them: a semantic frame built over the repository re-admitted the code those two guards had just removed.
    // The rule is the request's, not the lane's, so it is applied once to the merged pool.
    const mergedCandidates = mergeEvidenceSpans([...evidenceResults.map(item => item.span), ...semanticFrameEvidence.evidence]);
    // Same rule as the two filters above, not a stricter one: a source that declares the identifier the request names binds it.
    const proseCandidates = sourceCodeEvidenceAllowed
      ? mergedCandidates
      : mergedCandidates.filter(span => retrievalBindingCarries(retrievalBinding(span, { requestText: text })));
    const promoted = dropContainerSpans(proseCandidates
      .filter(span => (span.status === "promoted" || promotedSessionEvidence(span))
        && isSourceContentEvidence(span)
        && !isControlCorpusSpan(span)
        && !spanIsUnparsedMarkup(span)));
    const semanticFrameBoundEvidenceIds = new Set(semanticFrameEvidence.semanticFrameBoundEvidenceIds);
    kernelTrace({ stage: "graph.resolve.anchor_candidate_admission", label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - candidateAdmissionStarted, counts: { merged: mergedCandidates.length, promoted: promoted.length } });
    const contextualQaStarted = Date.now();
    const currentContextualQa = (allowSemanticFrameEvidence || contextualQa) && deps.evaluationCondition?.flags.disableLanguageMemory !== true
      ? await contextualQaForRequest({ storage: deps.storage, hasher, requestText: text, evidence: promoted, ...contextualQa }) : undefined;
    kernelTrace({ stage: "graph.resolve.contextual_qa", label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - contextualQaStarted, counts: { patterns: currentContextualQa?.patternIds.length ?? 0,
        evidence: currentContextualQa?.binding.evidenceIds.length ?? 0 }, support: { suppliedConstructions: Boolean(contextualQa?.constructions) } });
    for (const id of currentContextualQa?.binding.evidenceIds ?? []) semanticFrameBoundEvidenceIds.add(id);
    const identityAdmissionStarted = Date.now();
    const anchored = sourceIdentityAdmissibleEvidenceForRequest(
      text,
      promoted,
      semanticFrameBoundEvidenceIds,
      requestScaffolding
    );
    const admittedEvidence = await withOpeningBlocks(text, anchored.evidence.slice(0, 24));
    // A premise that attributes a concept to a person is answered by two sources: the person's, for the lifespan,
    // and the concept's, for the date the practice predates it. Cross-title admission keeps the second out by
    // design, so it is re-admitted only when the first says a counterexample is expected.
    const conceptEvidence = temporalCounterexampleExpected(text, admittedEvidence)
      ? temporalConceptTitledEvidence(text, admittedEvidence, promoted)
      : [];
    const evidence = conceptEvidence.length ? mergeEvidenceSpans([...admittedEvidence, ...conceptEvidence]).slice(0, 24) : admittedEvidence;
    kernelTrace({ stage: "graph.resolve.anchor_identity_admission", label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - identityAdmissionStarted, counts: { anchored: anchored.evidence.length, admitted: evidence.length } });
    kernelTrace({
      stage: "graph.resolve.anchor_admissibility",
      label: "kernel.sourceAnchoredEvidenceForText",
      counts: {
        candidates: evidenceResults.length,
        promoted: promoted.length,
        admitted: evidence.length,
        concept: conceptEvidence.length
      },
      support: {
        sourceAnchoringRequired: anchored.required,
        admissionTier: admissionTierDiagnostics,
        sourceIdentityBoundEvidenceAbsent: promoted.length > 0 && evidence.length === 0,
        // The pool admission saw, not only what it kept: "one wrong span reached admission" and "the right span was
        // never retrieved" look identical without this.
        pool: promoted.slice(0, 8).map(span => ({
          id: String(span.id).slice(0, 40),
          chars: [...String(span.text ?? "")].length,
          head: String(span.text ?? "").replace(/\s+/gu, " ").slice(0, 50)
        })),
        anchors: anchored.anchors,
        // Which spans actually survived, at a glance: diagnosing why a
        // wrong-topic span kept winning cloze retrieval required exactly
        // this and it was not in the trace.
        admitted: evidence.slice(0, 8).map(span => ({
          id: String(span.id).slice(0, 40),
          chars: [...String(span.text ?? "")].length,
          head: String(span.text ?? "").replace(/\s+/gu, " ").slice(0, 60)
        }))
      }
    });
    const admittedIds = new Set(evidence.map(span => String(span.id)));
    return {
      evidence,
      semanticFrameBoundEvidenceIds: [...semanticFrameBoundEvidenceIds].filter(id => admittedIds.has(id))
    };
  }


  async function sourceAnchorSemanticFrameEvidence(
    text: string,
    residentOnly = false
  ): Promise<SourceAnchoredEvidenceSelection> {
    const anchors = sourceEvidenceAnchorsForRequest(text);
    if (!anchors.length) return { evidence: [], semanticFrameBoundEvidenceIds: [] };
    const frames = await sourceAnchorSemanticFramesCached({ residentOnly }).catch(() => []);
    const semanticFrameBoundEvidenceIds = uniqueKernelStrings(frames
      .filter(row => frameSurfaceCouldCarryAnchor(row.surface, anchors))
      .filter(row => semanticFrameMatchesSourceAnchor(row.surfaceUnits, anchors))
      .flatMap(row => row.frame.evidenceIds.map(String)))
      .slice(0, 64);
    const evidenceIds = semanticFrameBoundEvidenceIds as EvidenceSpan["id"][];
    return {
      evidence: evidenceIds.length ? await sourceAnchorEvidenceBatchCached(evidenceIds, residentOnly) : [],
      semanticFrameBoundEvidenceIds
    };
  }


  /** A cheap containment test on the raw surface, so only real candidates pay for being split into units. */
  function frameSurfaceCouldCarryAnchor(surface: string | undefined, anchors: readonly string[]): boolean {
    if (surface === undefined) return true;
    if (!surface) return false;
    const folded = surface.toLocaleLowerCase();
    return anchors.some(anchor => {
      const units = splitPriorUnits(anchor).filter(Boolean);
      return units.length > 0 && folded.includes(String(units[0]).toLocaleLowerCase());
    });
  }

  function semanticFrameMatchesSourceAnchor(surfaceUnits: readonly string[], anchors: readonly string[]): boolean {
    if (!surfaceUnits.length) return false;
    return anchors.some(anchor => {
      const anchorUnits = splitPriorUnits(anchor).filter(Boolean);
      return anchorUnits.length > 0 && sourceAnchorPhraseContains(surfaceUnits, anchorUnits);
    });
  }


  // sourceEvidenceAnchorsForRequest's ranking is a length/specificity
  // heuristic, not a guaranteed identification of the request's true named
  // subject -- it is systematically biased against short proper nouns
  // (e.g. "Ada") whenever the request carries no capitalization signal to
  // mark them as named entities (an all-lowercase request never populates
  // surfaceEntityRuns/namedSubjectAnchors at all, since hasPriorAnchorSignal
  // only fires on case or non-Latin scripts). Each candidate anchor's
  // features are kept in their own group (rather than flattened into one
  // blended feature list) so a DB search can query them independently: the
  // postgres anchor-posting search ranks by raw overlap_count across all
  // features handed to a single query, so blending "ada lovelace" together
  // with "computer science"/"contribute computer" let dedicated-topic
  // articles that match multiple generic anchors outrank the one document
  // that specifically matches the real named subject. Searching per-anchor
  // and merging the unions means a document matching only its own
  // best-ranked anchor still gets a chance to be seen at all before the
  // real evidence-driven disambiguation (primarySourceAnchorForRequest/
  // sourceAnchoredEvidenceForRequest) picks the winner.
  /** Morphological siblings of a request word actually observed in the corpus's own learned vocabulary: a
   *  vocabulary entry where the shorter of the two forms is a genuine prefix of the longer, within a few
   *  characters -- exactly the relationship "die"/"died"/"dies"/"dying" share. Nothing invented and no English
   *  suffix rule: a form the corpus never trained on is never returned, so a script with different inflection
   *  entirely (or none) contributes nothing rather than a wrong guess. This is what a language model that
   *  learned English already knows, read off its own vocabulary instead of hand-coded back in. Measured live:
   *  "When did Albert Einstein die?" searched only the literal token "die", sharing no anchor symbol with the
   *  corpus's "died", so the relation never seeded or scored and ranking fell back to subject-only relevance --
   *  the EPR-paradox and Zionist-movement paragraphs won on other shared words while "He died in the Princeton
   *  Hospital ... on 18 April 1955" was never reachable on the relation at all. Pure. */
  /** The learned bare forms a unit inflects ("flags" -> "flag", "nations" -> "nation"): vocabulary entries the unit
   *  extends by at most two characters, shortest first. The inverse of learnedMorphologicalSiblings; same corpus. */
  function learnedStemForms(unit: string, models: readonly KneserNeyModel[]): string[] {
    if ([...unit].length < 5 || !models.length) return [];
    const stems = new Set<string>();
    const index = learnedMorphologyPrefixIndex(models);
    for (let length = Math.max(4, unit.length - 2); length < unit.length; length += 1) {
      for (const candidate of index.get(unit.slice(0, length).toLocaleLowerCase()) ?? []) {
        if (candidate.length < unit.length && unit.startsWith(candidate) && unit.length - candidate.length <= 2) stems.add(candidate);
      }
    }
    return [...stems].sort((left, right) => left.length - right.length).slice(0, 2);
  }

  function learnedMorphologicalSiblings(unit: string, models: readonly KneserNeyModel[]): string[] {
    if ([...unit].length < 3 || !models.length) return [];
    const siblings = new Set<string>();
    // Inflection only ever adds length onto the bare form ("die" -> "died"/"dies"/"dying").
    for (const candidate of learnedMorphologyPrefixIndex(models).get(unit.toLocaleLowerCase()) ?? []) {
      if (candidate.length > unit.length && candidate.length - unit.length <= 4) siblings.add(candidate);
    }
    return [...siblings].sort().slice(0, 3);
  }

  /** The corpus's own function material, by Kneser-Ney continuation count: the same derivation admission and
   *  ranking use. A unigram feature over it identifies no source; a bigram of two of them identifies no source
   *  either. A bigram with one content unit stays: "the|capital" has 1,156 postings against "the"'s 70,228. */
  function retrievalFunctionUnits(languageModels: readonly KneserNeyModel[], continuationPopulation?: LanguageContinuationPopulation): ReadonlySet<string> {
    if (!languageModels.length && !continuationPopulation) return new Set<string>();
    // Derived once per hydrated model set: the walk is over every unit the corpus knows (322,259 here).
    const populationCache = continuationPopulation
      ? functionUnitsByPopulationAndModels.get(continuationPopulation) ?? new WeakMap<object, ReadonlySet<string>>()
      : undefined;
    if (continuationPopulation && !functionUnitsByPopulationAndModels.has(continuationPopulation)) {
      functionUnitsByPopulationAndModels.set(continuationPopulation, populationCache!);
    }
    const cached = populationCache
      ? populationCache.get(languageModels)
      : functionUnitsByModels.get(languageModels);
    if (cached) return cached;
    const derived = deriveClosedClassWords({ models: languageModels, continuationPopulation, limit: 160 });
    if (populationCache) populationCache.set(languageModels, derived);
    else functionUnitsByModels.set(languageModels, derived);
    return derived;
  }

  /** Drops features that can only cost: every unit function material. Returns the input when nothing is left --
   *  a request made entirely of function words still searches, as it did before. Pure. */
  function contentBearingFeatures(features: readonly string[], functionUnits: ReadonlySet<string>): string[] {
    if (!functionUnits.size) return [...features];
    const kept = features.filter(feature => {
      const units = feature.startsWith("anchor:bi:")
        ? feature.slice("anchor:bi:".length).split("|")
        : feature.startsWith("anchor:sym:")
          ? [feature.slice("anchor:sym:".length)]
          : [];
      return !units.length || units.some(unit => !functionUnits.has(normalizePriorKey(unit)));
    });
    return kept.length ? kept : [...features];
  }

  /** The per-subject anchor groups, plus the one group that carries a quoted sentence rather than a subject. */
  function sourceAnchorRetrievalFeatureGroups(text: string, languageModels: readonly KneserNeyModel[] = [], continuationPopulation?: LanguageContinuationPopulation): { groups: string[][]; quotedSentence?: readonly string[] } {
    const functionUnits = retrievalFunctionUnits(languageModels, continuationPopulation);
    const anchors = sourceEvidenceAnchorsForRequest(text);
    if (!anchors.length) return { groups: [], quotedSentence: undefined };
    const specificAnchors = anchors.filter(anchor => splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean).length >= 2);
    // A one-unit subject is dropped whenever any two-unit anchor exists, and the two-unit anchors are often just
    // that subject plus a neighbouring request word. "What did Einstein discover?" searched `einstein|discover`
    // and `did|einstein` -- phrases that occur nowhere in the article -- while `einstein` itself, the only real
    // subject in the request, was never searched at all, and the turn abstained over a corpus holding the article.
    // Such a subject is restored as its own group: the search is per-group and unioned, so an extra group can only
    // add candidates, and the group budget still bounds the query count.
    // Ranked by how much of the request each unit carries, because "in every phrase" is not what a subject is.
    // "What license does SlopBlocker use?" generates the phrases "what license", "license does" and "what license
    // does", none of which contain the subject, so requiring the unit in every specific anchor dropped
    // `slopblocker` -- the one rare term in the request -- and searched function-word bigrams instead. Retrieval
    // returned 151 spans of MediaWiki boilerplate, admission refused all of them, and the turn abstained over a
    // corpus holding a span that opens "# License SlopBlocker is source-available under the PolyForm...".
    // Carrying count orders the subject above the question word without naming either: the unit inside more of the
    // request's own phrases is the one the request is about, and normalized length breaks ties toward the more
    // specific unit. A unit in every phrase still ranks first, so the case this rule was written for is unchanged.
    const subsumedSubjectAnchors = specificAnchors.length
      ? anchors
        .map(anchor => {
          const units = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean);
          if (units.length !== 1) return undefined;
          const unit = units[0]!;
          if (genericQuestionSignal(unit) || [...unit].length < 3) return undefined;
          const carrying = specificAnchors.filter(specific =>
            splitPriorUnits(normalizePriorKey(specific)).filter(Boolean).includes(unit)).length;
          return carrying ? { anchor, carrying, length: [...normalizePriorKey(unit)].length } : undefined;
        })
        .filter((entry): entry is { anchor: string; carrying: number; length: number } => entry !== undefined)
        .sort((left, right) => right.carrying - left.carrying || right.length - left.length)
        .slice(0, 2)
        .map(entry => entry.anchor)
      : [];
    // The restored subject leads. Appended after the phrases it exists to rescue, it was cut by this slice on
    // any request generating five or more phrase anchors -- which is most of them -- so the rule above had never
    // reached a query. The subject is the group most likely to find the source, so it goes first and the phrase
    // anchors fill the remaining budget.
    // The request's named subject is searched whether or not any phrase anchor carries it: "Athens is the capital
    // of which country?" forms the phrases "capital which country" and "which country", none containing Athens,
    // so the carrying rule above restored nothing and the only source that answers was never queried (live
    // 2026-09-10: six declines in the reference comparison, all questions that open on their subject).
    const namedSubjectSingles = namedSubjectAnchors(text)
      .map(anchor => normalizePriorKey(anchor))
      .filter(anchor => splitPriorUnits(anchor).filter(Boolean).length === 1 && [...anchor].length >= 3 && !genericQuestionSignal(anchor));
    const candidateAnchors = uniqueKernelStrings([...namedSubjectSingles, ...subsumedSubjectAnchors, ...specificAnchors].length
      ? [...namedSubjectSingles, ...subsumedSubjectAnchors, ...specificAnchors]
      : anchors).slice(0, 5);
    // The concept a premise attributes to its subject is a source of its own. "did martha washington invent the
    // concept of using flags to represent nations?" searched five phrase groups (using|flags, flags|to, ...) and
    // never the word "flags", so the Flag article that dates the practice before her birth was not in the pool and
    // the temporal counterexample could not form. One group of the request's content symbols outside its leading
    // anchor, widened by the corpus's own morphology (flags -> flag); a group can only add candidates.
    // Ranked by the corpus's own unigram counts, rarest first: the rare term is what the premise is about ("flags",
    // not "using"). Each of the two rarest gets its own group, led by its shortest learned stem ("flag") so the
    // title seeding finds the article titled with it rather than only the sentences that inflect it.
    const leadingAnchorUnits = new Set(splitPriorUnits(normalizePriorKey(anchors[0] ?? "")).filter(Boolean));
    const corpusCount = (unit: string) => languageModels.reduce((sum, model) => sum + (model.unigramCounts[unit] ?? 0), 0);
    const identitySignals = corpusIdentitySignals();
    const conceptUnits = uniqueKernelStrings(splitPriorUnits(normalizePriorKey(text))
      .map(unit => unit.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
      .filter(Boolean))
      .filter(unit => !leadingAnchorUnits.has(unit) && !genericQuestionSignal(unit) && [...unit].length >= 4)
      // The standalone concept lane exists for a focused concept the corpus documents ("flags"), not for a
      // relation/instruction unit used across the corpus ("name"). The current turn has already measured every
      // content unit's distinct-source spread. Respect that language- and script-neutral boundary here: on r004
      // `name` spans 383 sources against a learned concentration split of 125 and its irrelevant 64-row archive
      // frontier cost 32.1s, while the two subject groups already returned the Alice evidence. An unmeasured unit
      // is preserved; absence of a measurement is not evidence that the unit is broad.
      .filter(unit => {
        const spread = identitySignals?.spread.get(unit);
        return spread === undefined || spread === 0 || spread <= identitySignals!.concentration;
      })
      .sort((left, right) => corpusCount(left) - corpusCount(right) || [...right].length - [...left].length)
      .slice(0, 2);
    // A concentrated run swallows its own units by containment and the phrase branch below then searches only
    // pairs, so the request's rarest unit is restored to the group its phrases already form.
    const searchedAloneUnits = new Set([
      ...candidateAnchors
        .map(anchor => normalizePriorKey(anchor))
        .filter(anchor => splitPriorUnits(anchor).filter(Boolean).length === 1),
      ...conceptUnits
    ]);
    // Only the rarest, and only once: a commoner unit is already bounded by the pairs and its postings are the
    // corpus's opening blocks, which the ranking puts ahead of the score.
    const containedUnit = identitySignals
      ? uniqueKernelStrings(candidateAnchors.flatMap(anchor => splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean)))
        .filter(unit => !searchedAloneUnits.has(unit) && !genericQuestionSignal(unit))
        .map(unit => ({ unit, spread: identitySignals.spread.get(unit) ?? Number.POSITIVE_INFINITY }))
        .filter(entry => entry.spread > 0 && entry.spread <= identitySignals.concentration)
        .sort((left, right) => left.spread - right.spread)[0]?.unit
      : undefined;
    const groups: string[][] = [];
    for (const anchor of candidateAnchors) {
      // A short token trailing this exact anchor phrase (e.g. "tos" after
      // "star trek") disambiguates among same-topic sources the plain
      // anchor bigrams below can't tell apart -- searched alongside this
      // anchor's own features rather than as a separate group, so it
      // doesn't change how many independent anchor searches a request
      // produces.
      // Bound to the anchor, not searched alone. A qualifier's own symbol is worthless as a seed -- anchor:sym:11
      // carries thousands of postings and is capped out of seeding, so a group of {apollo, 11} seeded on neither
      // and the fallback took the plain subject, answering "When did Apollo 11 land on the Moon?" from the
      // article about the Greek god. The pair is what discriminates: anchor:bi:apollo|11 carries 99 postings,
      // 32 of them the Apollo 11 article, and seeds cleanly under the cap.
      const trailingTokens = trailingInitialismTokensForAnchor(text, anchor);
      const anchorTailUnit = splitPriorUnits(normalizePriorKey(anchor)).filter(Boolean).slice(-1)[0] ?? "";
      // A trailing token following a question's subject is often its verb, in whatever bare or auxiliary-bound
      // form the question grammar puts it ("did ... die"); the corpus states it inflected ("died"). Widened with
      // the corpus's own learned vocabulary (learnedMorphologicalSiblings), not invented: measured live, this is
      // the one place "die" actually reaches the query for "When did Albert Einstein die?" -- it trails the
      // subject anchor "albert einstein", not any bigram or plain symbol feature built elsewhere in this loop.
      const trailingFeatures = trailingTokens.flatMap(token => {
        const forms = uniqueKernelStrings([token, ...learnedMorphologicalSiblings(token, languageModels)]);
        return anchorTailUnit
          ? forms.flatMap(form => [`anchor:bi:${anchorTailUnit}|${form}`, `anchor:sym:${form}`])
          : forms.map(form => `anchor:sym:${form}`);
      });
      const ordered = anchorFeatureSet(anchor, 64);
      const phraseFeatures = ordered
        .filter(feature => feature.startsWith("anchor:bi:"))
        .filter(feature => {
          const units = retrievalFeatureUnits(feature.slice("anchor:".length)).filter(unit => !genericQuestionSignal(unit));
          return units.length >= 2 && units.reduce((sum, unit) => sum + [...normalizePriorKey(unit)].length, 0) >= 6;
        });
      if (phraseFeatures.length) {
        const containedUnitFeatures = containedUnit && splitPriorUnits(normalizePriorKey(anchor)).includes(containedUnit)
          ? [`anchor:sym:${containedUnit}`]
          : [];
        groups.push(contentBearingFeatures(uniqueKernelStrings([...phraseFeatures.slice(0, 4), ...trailingFeatures, ...containedUnitFeatures]), functionUnits));
        continue;
      }
      const symFeatures = ordered
        .filter(feature => feature.startsWith("anchor:sym:"))
        .filter(feature => {
          const unit = normalizePriorKey(feature.slice("anchor:sym:".length));
          return !genericQuestionSignal(unit) && [...unit].length >= 3;
        })
        .slice(0, 4);
      const learnedSymFeatures = symFeatures.flatMap(feature =>
        learnedMorphologicalSiblings(normalizePriorKey(feature.slice("anchor:sym:".length)), languageModels).map(variant => `anchor:sym:${variant}`));
      // An anchor whose every pair carries a qualifier reaches here seeding on a bare symbol: "apollo 11" seeded
      // anchor:sym:apollo, thousands of the Greek god's postings, and the qualifier that separates them was
      // searched nowhere. A pair is bounded by its rarer unit, so it is bound to the symbols, not put in place of
      // them -- the group still seeds as it did, with one feature that can only narrow it.
      const anchorSymbolUnitSet = new Set(symFeatures.map(feature => normalizePriorKey(feature.slice("anchor:sym:".length))));
      const boundPairFeatures = anchorSymbolUnitSet.size
        ? ordered.filter(feature => feature.startsWith("anchor:bi:")).filter(feature => {
          // Every unit must be a unit, not a fragment: below the generic-length ceiling a run names nothing, and
          // "aristotle's" splits to aristotle|s, whose "s" narrows no posting list.
          const units = retrievalFeatureUnits(feature.slice("anchor:".length)).map(unit => normalizePriorKey(unit));
          return units.length >= 2 && units.some(unit => anchorSymbolUnitSet.has(unit)) &&
            units.every(unit => [...unit].length >= calibrated("units.generic_length_ceiling")) &&
            units.reduce((sum, unit) => sum + [...unit].length, 0) >= 6;
        })
        : [];
      const mergedSymFeatures = contentBearingFeatures(uniqueKernelStrings([...symFeatures, ...boundPairFeatures, ...learnedSymFeatures, ...trailingFeatures]), functionUnits);
      if (mergedSymFeatures.length) groups.push(mergedSymFeatures);
    }
    for (const unit of conceptUnits) {
      const forms = uniqueKernelStrings([
        ...learnedStemForms(unit, languageModels),
        unit,
        ...learnedMorphologicalSiblings(unit, languageModels)
      ]);
      const conceptFeatures = uniqueKernelStrings(forms.flatMap(form => anchorFeatureSet(form, 64)));
      if (!groups.some(group => conceptFeatures.every(feature => group.includes(feature)))) groups.push(conceptFeatures);
    }
    // One extra group carrying the sentence the request quotes, whole. The sequence lane is activated by an
    // explicit structural quotation or gap marker; a plain declarative request still uses the bounded subject
    // groups above. This keeps ordinary source retrieval from paying for a near-duplicate probe while preserving
    // the cloze/quotation path whose request shape already carries that structure.
    //
    // A quoted sentence is not a subject to anchor on, it is a sequence: the span that holds it carries every one
    // of its adjacent bigrams and no other span carries more than a couple, so the conjunction identifies the
    // source outright. Taking the four longest-SPELLED of those pairs instead threw the conjunction away and let
    // string length stand in for rarity. Measured over the 40 cloze rows this suite declines: four pairs retrieve
    // the answering span for 31 of 39 and rank it first for 20, the sentence's pairs whole retrieve it for all 39
    // and rank it first for 35. Deliberately not deduplicated against the other groups -- a pair another group
    // already searched alone is still part of what makes this query identify one span.
    if (!hasExplicitQuotationOrGapStructure(text) || !requestSentenceSequences(text).length) return { groups, quotedSentence: undefined };
    const requestBigrams = anchorFeatureSet(text, 256)
      .filter(feature => feature.startsWith("anchor:bi:"))
      .filter(feature => {
        const units = feature.slice("anchor:bi:".length).split("|");
        return units.every(unit => unit.length >= 3 && !genericQuestionSignal(unit));
      });
    // Rarest pairs first, by the corpus's own unigram counts: a pair occurs only where both its units do, so the
    // rarer unit bounds how many postings it carries. Searching the whole sentence costs what its commonest pairs
    // cost -- measured p50 10.7s against 237ms for four pairs, because every selective feature seeds and a common
    // pair seeds thousands of candidates the score then has to rank. The rare pairs are what identifies the span;
    // the common ones only pay.
    const pairRarity = (feature: string) => {
      const units = feature.slice("anchor:bi:".length).split("|").map(unit => normalizePriorKey(unit));
      const counts = units.map(unit => corpusCount(unit)).filter(count => count > 0);
      return counts.length ? Math.min(...counts) : 0;
    };
    const quoted = contentBearingFeatures(uniqueKernelStrings(requestBigrams), functionUnits)
      .map(feature => ({ feature, rarity: pairRarity(feature) }))
      .sort((left, right) => left.rarity - right.rarity)
      .map(entry => entry.feature)
      // Cost bound, not a modelling choice: how many features one posting query seeds on.
      .slice(0, calibrated("retrieval.quoted_sentence_query_features"));
    if (quoted.length < 2) return { groups, quotedSentence: undefined };
    groups.push(quoted);
    return { groups, quotedSentence: quoted };
  }

  /** Structural quotation/gap markers, independent of language or word classes. Pure. */
  function hasExplicitQuotationOrGapStructure(text: string): boolean {
    const gap = /(?:^|[\s([{])_{2,}(?=$|[\s)\]},.!?;:])/u.test(text);
    const pairedDelimiters = [
      ['"', '"'],
      ['“', '”'],
      ['„', '”'],
      ['«', '»'],
      ['「', '」'],
      ['『', '』']
    ] as const;
    const quoted = pairedDelimiters.some(([open, close]) => {
      if (open === close) return (text.match(/"/gu) ?? []).length >= 2;
      return text.includes(open) && text.includes(close);
    });
    return gap || quoted;
  }

  async function visualEvidenceResults(text: string): Promise<Array<{ span: EvidenceSpan; score: number; reason: string }>> {
    const embed = deps.visualQueryEmbedder;
    const search = deps.storage.evidence.searchEvidenceByVisual;
    if (!embed || !search) return [];
    try {
      const query = await embed(text);
      if (!query?.length) return [];
      const rows = await search({ embedding: query, limit: 24 });
      return rows
        .map(row => ({ span: row.span, score: Math.max(row.score, maxSimScore(query, row.regions)), reason: "visual-late-interaction" }))
        .filter(row => row.score >= 0.2)
        .sort((left, right) => right.score - left.score)
        .slice(0, 12);
    } catch {
      return [];
    }
  }

  function sourceAnchorRetrievalFeatures(text: string, languageModels: readonly KneserNeyModel[] = [], continuationPopulation?: LanguageContinuationPopulation): string[] {
    return uniqueKernelStrings(sourceAnchorRetrievalFeatureGroups(text, languageModels, continuationPopulation).groups.flat()).slice(0, 16);
  }


  async function hotNeighborhoodCached(): Promise<HotGraphNeighborhood | undefined> {
    if (!hotNeighborhoodEnabled || hotNeighborhoodNodeLimit <= 0 || hotNeighborhoodEdgeLimit <= 0) return undefined;
    if (hotNeighborhood) return hotNeighborhood;
    if (hotNeighborhoodLoad) return hotNeighborhoodLoad;
    const epoch = runtimeCacheEpoch;
    const pending = loadHotNeighborhood(epoch);
    hotNeighborhoodLoad = pending;
    return pending.finally(() => {
      if (hotNeighborhoodLoad === pending) hotNeighborhoodLoad = undefined;
    });
  }


  async function loadHotNeighborhood(epoch: number): Promise<HotGraphNeighborhood | undefined> {
    try {
      const graph = await deps.storage.graph.getSlice({
        limitNodes: hotNeighborhoodNodeLimit,
        limitEdges: hotNeighborhoodEdgeLimit,
        allowLatestFallback: true,
        maxRepresentationBytes: hotNeighborhoodMaxNodeBytes
      });
      if (epoch !== runtimeCacheEpoch || !graph.nodes.length) return undefined;
      const closureCapacity = hotNeighborhoodNodeLimit <= 1
        ? 0
        : hotNeighborhoodNodeLimit - Math.max(1, Math.floor(hotNeighborhoodNodeLimit * 0.75));
      const closureCandidates = hotNeighborhoodClosureCandidates(graph, closureCapacity);
      const closureGraph = closureCandidates.length
        ? await deps.storage.graph.getSlice({
            seedNodeIds: closureCandidates.map(candidate => candidate.nodeId as GraphNode["id"]),
            limitNodes: closureCandidates.length,
            limitEdges: 0
          })
        : undefined;
      if (epoch !== runtimeCacheEpoch) return undefined;
      const requestedClosureNodeIds = new Set(
        closureCandidates.map(candidate => candidate.nodeId)
      );
      const loadedClosureNodeIds = new Set(
        (closureGraph?.nodes ?? [])
          .map(node => String(node.id))
          .filter(nodeId => requestedClosureNodeIds.has(nodeId))
      );
      const closedGraph = closeHotNeighborhoodTopology(
        graph,
        closureCandidates,
        closureGraph?.nodes ?? []
      );
      const graphEvidenceIds = uniqueKernelStrings([
        ...closedGraph.nodes.flatMap(node => node.evidenceIds.map(String)),
        ...closedGraph.edges.flatMap(edge => edge.evidenceIds.map(String)),
        ...closedGraph.hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
      ]).slice(0, hotNeighborhoodEvidenceLimit);
      const evidence = graphEvidenceIds.length ? await deps.storage.evidence.getEvidenceBatch(graphEvidenceIds as EvidenceSpan["id"][]) : [];
      if (epoch !== runtimeCacheEpoch) return undefined;
      const budgetBytes = hotNeighborhoodSliceBudgetBytes;
      const residentValue = { graph: closedGraph, evidence };
      const budgetInput = estimateRuntimeGraphSliceBytes(residentValue) > budgetBytes
        ? {
            ...residentValue,
            graph: {
              ...closedGraph,
              nodes: interleaveHotClosureNodes(
                closedGraph.nodes.filter(node => !loadedClosureNodeIds.has(String(node.id))),
                closureCandidates,
                closureGraph?.nodes ?? []
              )
            }
          }
        : residentValue;
      const value = retainClosedHotTopology(
        fitRuntimeGraphSliceToBudget(budgetInput, budgetBytes)
      );
      const hot = buildHotNeighborhood(value);
      hotNeighborhood = hot;
      kernelTrace({
        stage: "graph.resolve",
        label: "kernel.hot_neighborhood",
        counts: {
          nodes: hot.value.graph.nodes.length,
          edges: hot.value.graph.edges.length,
          evidence: hot.value.evidence.length,
          closureNodes: hot.value.graph.nodes
            .filter(node => loadedClosureNodeIds.has(String(node.id))).length,
          bytes: hot.bytes,
          cacheBytes: graphSliceCache.stats().bytes
        }
      });
      return hot;
    } catch (error) {
      failures.push(`hot neighborhood load failed: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  function hotNeighborhoodClosureCandidates(
    graph: GraphSlice,
    capacity: number
  ): HotNeighborhoodClosureCandidate[] {
    if (capacity <= 0) return [];
    const anchorOrder = new Map(
      graph.nodes.map((node, index) => [String(node.id), index])
    );
    const betterCandidate = (
      left: HotNeighborhoodClosureCandidate,
      right: HotNeighborhoodClosureCandidate | undefined
    ) => !right
      || left.potential > right.potential
      || (left.potential === right.potential
        && (left.routeId.localeCompare(right.routeId) < 0
          || (left.routeId === right.routeId && left.nodeId.localeCompare(right.nodeId) < 0)));
    const edgeByAnchor = new Map<string, HotNeighborhoodClosureCandidate>();
    for (const edge of graph.edges) {
      const source = String(edge.source);
      const target = String(edge.target);
      const sourceResident = anchorOrder.has(source);
      const targetResident = anchorOrder.has(target);
      if (sourceResident === targetResident) continue;
      const anchorNodeId = sourceResident ? source : target;
      const candidate: HotNeighborhoodClosureCandidate = {
        anchorNodeId,
        nodeId: sourceResident ? target : source,
        potential: hotEdgeTransitionPotential(edge),
        routeId: String(edge.id),
        kind: "edge"
      };
      if (betterCandidate(candidate, edgeByAnchor.get(anchorNodeId))) {
        edgeByAnchor.set(anchorNodeId, candidate);
      }
    }
    const hyperedgeByAnchor = new Map<string, HotNeighborhoodClosureCandidate>();
    for (const hyperedge of graph.hyperedges) {
      const memberNodeIds = uniqueKernelStrings(hyperedge.memberNodeIds.map(String));
      const anchorNodeId = memberNodeIds
        .filter(nodeId => anchorOrder.has(nodeId))
        .sort((left, right) =>
          (anchorOrder.get(left) ?? Number.MAX_SAFE_INTEGER)
          - (anchorOrder.get(right) ?? Number.MAX_SAFE_INTEGER)
          || left.localeCompare(right))[0];
      const nodeId = memberNodeIds
        .filter(memberNodeId => !anchorOrder.has(memberNodeId))
        .sort((left, right) => left.localeCompare(right))[0];
      if (!anchorNodeId || !nodeId) continue;
      const candidate: HotNeighborhoodClosureCandidate = {
        anchorNodeId,
        nodeId,
        potential: hotHyperedgeTransitionPotential(hyperedge),
        routeId: String(hyperedge.id),
        kind: "hyperedge"
      };
      if (betterCandidate(candidate, hyperedgeByAnchor.get(anchorNodeId))) {
        hyperedgeByAnchor.set(anchorNodeId, candidate);
      }
    }
    const compareCandidates = (
      left: HotNeighborhoodClosureCandidate,
      right: HotNeighborhoodClosureCandidate
    ) =>
      (anchorOrder.get(left.anchorNodeId) ?? Number.MAX_SAFE_INTEGER)
      - (anchorOrder.get(right.anchorNodeId) ?? Number.MAX_SAFE_INTEGER)
      || right.potential - left.potential
      || left.routeId.localeCompare(right.routeId)
      || left.nodeId.localeCompare(right.nodeId);
    const edgeCandidates = [...edgeByAnchor.values()].sort(compareCandidates);
    const hyperedgeCandidates = [...hyperedgeByAnchor.values()].sort(compareCandidates);
    const selected: HotNeighborhoodClosureCandidate[] = [];
    const selectedNodeIds = new Set<string>();
    const addCandidates = (
      candidates: readonly HotNeighborhoodClosureCandidate[],
      limit: number
    ) => {
      let added = 0;
      for (const candidate of candidates) {
        if (selected.length >= capacity || added >= limit) break;
        if (selectedNodeIds.has(candidate.nodeId)) continue;
        selectedNodeIds.add(candidate.nodeId);
        selected.push(candidate);
        added++;
      }
    };
    const edgeCapacity = Math.ceil(capacity / 2);
    addCandidates(edgeCandidates, edgeCapacity);
    addCandidates(hyperedgeCandidates, capacity - selected.length);
    addCandidates(
      [...edgeCandidates, ...hyperedgeCandidates].sort(compareCandidates),
      capacity - selected.length
    );
    return selected.sort(compareCandidates);
  }

  function closeHotNeighborhoodTopology(
    graph: GraphSlice,
    candidates: readonly HotNeighborhoodClosureCandidate[],
    loadedNodes: readonly GraphNode[]
  ): GraphSlice {
    const requestedNodeIds = new Set(candidates.map(candidate => candidate.nodeId));
    const graphNodeIds = new Set(graph.nodes.map(node => String(node.id)));
    const closureNodes = [...new Map(loadedNodes
      .filter(node =>
        requestedNodeIds.has(String(node.id))
        && !graphNodeIds.has(String(node.id)))
      .map(node => [String(node.id), node])).values()]
      .slice(0, hotNeighborhoodNodeLimit);
    const closureNodeIds = new Set(closureNodes.map(node => String(node.id)));
    const requiredAnchorNodeIds = new Set(candidates
      .filter(candidate => closureNodeIds.has(candidate.nodeId))
      .map(candidate => candidate.anchorNodeId));
    const anchorLimit = Math.max(0, hotNeighborhoodNodeLimit - closureNodes.length);
    const selectedAnchorNodeIds = new Set([
      ...graph.nodes.filter(node => requiredAnchorNodeIds.has(String(node.id))),
      ...graph.nodes.filter(node => !requiredAnchorNodeIds.has(String(node.id)))
    ].slice(0, anchorLimit).map(node => String(node.id)));
    const nodes = [
      ...graph.nodes.filter(node => selectedAnchorNodeIds.has(String(node.id))),
      ...closureNodes
    ];
    const nodeIds = new Set(nodes.map(node => String(node.id)));
    return {
      ...graph,
      nodes,
      edges: graph.edges
        .filter(edge =>
          nodeIds.has(String(edge.source))
          && nodeIds.has(String(edge.target)))
        .slice(0, hotNeighborhoodEdgeLimit),
      hyperedges: graph.hyperedges
        .filter(hyperedge => hyperedge.memberNodeIds
          .filter(nodeId => nodeIds.has(String(nodeId))).length >= 2),
      query: {
        ...graph.query,
        limitNodes: hotNeighborhoodNodeLimit,
        limitEdges: hotNeighborhoodEdgeLimit
      }
    };
  }

  function interleaveHotClosureNodes(
    anchorNodes: readonly GraphNode[],
    candidates: readonly HotNeighborhoodClosureCandidate[],
    loadedNodes: readonly GraphNode[]
  ): GraphNode[] {
    const loadedById = new Map(
      loadedNodes.map(node => [String(node.id), node])
    );
    const candidatesByAnchor = new Map<string, HotNeighborhoodClosureCandidate[]>();
    for (const candidate of candidates) {
      if (!loadedById.has(candidate.nodeId)) continue;
      const rows = candidatesByAnchor.get(candidate.anchorNodeId) ?? [];
      rows.push(candidate);
      candidatesByAnchor.set(candidate.anchorNodeId, rows);
    }
    const nodes: GraphNode[] = [];
    const selectedNodeIds = new Set<string>();
    const addNode = (node: GraphNode | undefined) => {
      if (!node || selectedNodeIds.has(String(node.id))) return;
      selectedNodeIds.add(String(node.id));
      nodes.push(node);
    };
    for (const anchor of anchorNodes) {
      addNode(anchor);
      for (const candidate of candidatesByAnchor.get(String(anchor.id)) ?? []) {
        addNode(loadedById.get(candidate.nodeId));
      }
    }
    return nodes.slice(0, hotNeighborhoodNodeLimit);
  }

  function retainClosedHotTopology(value: RuntimeGraphSliceValue): RuntimeGraphSliceValue {
    const nodeIds = new Set(value.graph.nodes.map(node => String(node.id)));
    const edges = value.graph.edges.filter(edge =>
      nodeIds.has(String(edge.source))
      && nodeIds.has(String(edge.target)));
    const hyperedges = value.graph.hyperedges.filter(hyperedge =>
      hyperedge.memberNodeIds
        .filter(nodeId => nodeIds.has(String(nodeId))).length >= 2);
    const evidenceIds = new Set(uniqueKernelStrings([
      ...value.graph.nodes.flatMap(node => node.evidenceIds.map(String)),
      ...edges.flatMap(edge => edge.evidenceIds.map(String)),
      ...hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
    ]));
    const evidence = value.evidence.filter(span => evidenceIds.has(String(span.id)));
    const retainedEvidenceIds = new Set(evidence.map(span => String(span.id)));
    return {
      ...value,
      graph: {
        ...value.graph,
        edges,
        hyperedges
      },
      evidence,
      semanticFrameBoundEvidenceIds: value.semanticFrameBoundEvidenceIds
        ?.filter(id => retainedEvidenceIds.has(id))
    };
  }


  /** Bounded snapshot memo for rebuilt hot neighborhoods. Snapshots are plain state, so they hold no live index. */
  const bm25IndexSnapshots = new Map<string, Bm25SparseIndexState>();

  function buildHotNeighborhood(value: RuntimeGraphSliceValue): HotGraphNeighborhood {
    const nodeById = new Map<string, GraphNode>();
    const edgeById = new Map<string, GraphEdge>();
    const hyperedgeById = new Map<string, GraphSlice["hyperedges"][number]>();
    const edgeByNodeId = new Map<string, GraphEdge[]>();
    const hyperedgeByNodeId = new Map<string, GraphSlice["hyperedges"][number][]>();
    const evidenceById = new Map<string, EvidenceSpan>();
    const evidenceNodeIds = new Map<string, Set<string>>();
    const evidenceEdgeIds = new Map<string, Set<string>>();
    const evidenceHyperedgeIds = new Map<string, Set<string>>();
    const sourceAnchorEvidenceIds = new Map<string, Set<string>>();
    const sparseDocuments: Array<{
      id: string;
      features: ReturnType<typeof createSparseVector>;
    }> = [];
    for (const span of value.evidence) {
      const evidenceId = String(span.id);
      evidenceById.set(evidenceId, span);
      const anchorFeatures = uniqueKernelStrings([
        ...span.features.filter(feature => feature.startsWith("anchor:")),
        ...anchorFeatureSet((span.textPreview || span.text).slice(0, 4000), 256)
      ]);
      for (const feature of anchorFeatures) {
        if (feature.startsWith("anchor:bi:") || feature.startsWith("anchor:sym:")) {
          addHotIndexValue(sourceAnchorEvidenceIds, feature, evidenceId, 256);
        }
      }
    }
    for (const node of value.graph.nodes) {
      const nodeId = String(node.id);
      nodeById.set(nodeId, node);
      for (const evidenceId of node.evidenceIds.map(String)) addHotIndexValue(evidenceNodeIds, evidenceId, nodeId, 1024);
      const retrievalFeatures = node.features
        .slice(0, 160)
        .filter(isHighInformationRetrievalFeature);
      sparseDocuments.push({
        id: nodeId,
        features: createSparseVector(retrievalFeatures.map(feature => ({
          id: createTypedSparseFeatureId({
            familyId: "scce.graph-feature.v1",
            value: feature,
            hasher
          }),
          value: 1
        })))
      });
    }
    for (const edge of value.graph.edges) {
      const edgeId = String(edge.id);
      edgeById.set(edgeId, edge);
      const source = String(edge.source);
      const target = String(edge.target);
      for (const evidenceId of edge.evidenceIds.map(String)) addHotIndexValue(evidenceEdgeIds, evidenceId, edgeId, 1024);
      const sourceEdges = edgeByNodeId.get(source) ?? [];
      sourceEdges.push(edge);
      edgeByNodeId.set(source, sourceEdges);
      const targetEdges = edgeByNodeId.get(target) ?? [];
      targetEdges.push(edge);
      edgeByNodeId.set(target, targetEdges);
    }
    for (const hyperedge of value.graph.hyperedges) {
      const hyperedgeId = String(hyperedge.id);
      hyperedgeById.set(hyperedgeId, hyperedge);
      for (const evidenceId of hyperedge.provenanceRefs.map(String)) addHotIndexValue(evidenceHyperedgeIds, evidenceId, hyperedgeId, 1024);
      for (const nodeId of hyperedge.memberNodeIds.map(String)) {
        const rows = hyperedgeByNodeId.get(nodeId) ?? [];
        rows.push(hyperedge);
        hyperedgeByNodeId.set(nodeId, rows);
      }
    }
    return {
      key: hasher.digestHex(JSON.stringify({
        nodes: value.graph.nodes.slice(0, 12).map(node => String(node.id)),
        edges: value.graph.edges.slice(0, 12).map(edge => String(edge.id)),
        evidence: value.evidence.slice(0, 12).map(span => String(span.id))
      })).slice(0, 32),
      loadedAt: clock.now(),
      bytes: estimateRuntimeGraphSliceBytes(value),
      value,
      nodeById,
      edgeById,
      hyperedgeById,
      edgeByNodeId,
      hyperedgeByNodeId,
      evidenceById,
      evidenceNodeIds,
      evidenceEdgeIds,
      evidenceHyperedgeIds,
      sourceAnchorEvidenceIds,
      sparseNodeIndex: bm25IndexForDocuments(sparseDocuments)
    };
  }


  /**
   * The BM25 index for a document set, restored from a snapshot when this process has indexed the same set before.
   *
   * The hot neighborhood is rebuilt whenever the slice cache turns over, and rebuilding re-indexes every node
   * feature from scratch even when the node set has not changed. `restoreBm25SparseIndex` exists to rehydrate an
   * index from its own snapshot and had no caller, because nothing ever kept a snapshot to rehydrate from. Keyed by
   * a hash of the document ids and their features, so a set that differs in any way indexes fresh rather than
   * silently reusing a stale index.
   */
  function bm25IndexForDocuments(documents: readonly { id: string; features: SparseVector }[]): Bm25SparseIndex {
    const key = hasher.digestHex(documents
      .map(document => `${document.id}:${document.features.entries.map(entry => String(entry.id)).join(",")}`)
      .join("|"));
    const cached = bm25IndexSnapshots.get(key);
    if (cached) {
      try {
        return restoreBm25SparseIndex(cached);
      } catch {
        bm25IndexSnapshots.delete(key);
      }
    }
    const index = createBm25SparseIndex(documents);
    if (bm25IndexSnapshots.size >= BM25_SNAPSHOT_CACHE_LIMIT) {
      const oldest = bm25IndexSnapshots.keys().next().value;
      if (oldest !== undefined) bm25IndexSnapshots.delete(oldest);
    }
    bm25IndexSnapshots.set(key, index.snapshot());
    return index;
  }

  function addHotIndexValue(map: Map<string, Set<string>>, key: string, value: string, cap: number): void {
    if (!key || !value) return;
    const postings = map.get(key) ?? new Set<string>();
    if (postings.size < cap) postings.add(value);
    map.set(key, postings);
  }


  function sourceAnchoredEvidenceFromHot(hot: HotGraphNeighborhood, text: string): EvidenceSpan[] {
    const anchorFeatures = sourceAnchorRetrievalFeatures(text);
    if (!anchorFeatures.length) return [];
    const evidenceIds = new Set<string>();
    for (const feature of anchorFeatures) {
      for (const evidenceId of hot.sourceAnchorEvidenceIds.get(feature) ?? []) evidenceIds.add(evidenceId);
    }
    const indexedEvidence = [...evidenceIds]
      .map(id => hot.evidenceById.get(id))
      .filter((span): span is EvidenceSpan => Boolean(span));
    const candidates = indexedEvidence
      .filter(span => isSourceContentEvidence(span) && !spanIsUnparsedMarkup(span) && !isControlCorpusSpan(span));
    // sourceAnchoredEvidenceForRequest's generic fallback ("selected") only
    // requires loose content/anchor overlap, not an exact or
    // title-distinct match -- the full DB-backed path already guards
    // against that via sourceIdentityAdmissibleEvidenceForRequest, but this
    // resident-only hot-neighborhood path did not, so it could confidently
    // return a topically-unrelated document (one that merely shares a
    // generic anchor bigram) for a request whose real subject wasn't in
    // the bounded hot set at all. Since this hot-path result short-circuits
    // the entire rest of retrieval when non-empty (see graphForText), an
    // unguarded weak match here was strictly worse than falling through to
    // the real search.
    const indexedAnchored = candidates.length
      ? sourceIdentityAdmissibleEvidenceForRequest(text, candidates)
      : { evidence: [] };
    if (!indexedAnchored.evidence.length) return [];
    // A real disambiguating token (e.g. "tos") may name a source outside
    // this bounded, memory-resident subset even though a same-franchise
    // sibling (e.g. "Deep Space Nine") is resident and would otherwise
    // satisfy the generic anchor match -- returning that sibling here
    // would short-circuit graphForText before the full DB-backed search
    // (which does see the real source) ever runs. Only trust this bounded
    // result for such a request if it actually contains the named source.
    const initialismTokens = requestInitialismCandidates(text, sourceEvidenceAnchorsForRequest(text));
    if (initialismTokens.length && !indexedAnchored.evidence.some(span => evidenceTitleInitialismMatches(span, initialismTokens))) return [];
    // Live 2026-09-10: "Who is Albert Einstein?" against a 350-node resident set returned one tangential mention,
    // which short-circuited the corpus search that holds his article, and the turn echoed the subject back.
    if (!evidenceTitledForRequestSubject(text, indexedAnchored.evidence)) return [];
    return evidenceForRequest(text, indexedAnchored.evidence).slice(0, 24);
  }


  /** Adds the opening block of each source titled with the request's subject, when admission kept only mid-article
   *  chunks of it. Live 2026-09-10: "Who is Aphrodite?" admitted spans at char 69499 and 36769 of her own article
   *  (feminist poets; Ovid) and echoed the subject back; the block that says who she is starts at char 0. One indexed
   *  point lookup per source, at most three sources, so the resident path can afford it too. */
  async function withOpeningBlocks(text: string, spans: readonly EvidenceSpan[]): Promise<EvidenceSpan[]> {
    const fetchOpening = deps.storage.evidence.openingEvidenceForSourceVersions;
    if (!fetchOpening || !spans.length) return [...spans];
    const titledSources = uniqueKernelStrings(spans
      .filter(span => evidenceTitledForRequestSubject(text, [span]))
      .map(span => String(span.sourceVersionId))).slice(0, 3);
    const missing = titledSources.filter(sourceVersionId =>
      !spans.some(span => String(span.sourceVersionId) === sourceVersionId && Number(span.charStart ?? -1) === 0));
    if (!missing.length) return [...spans];
    const openingStarted = Date.now();
    const opening = (await fetchOpening(missing.map(id => id as SourceVersionId)).catch(() => [] as EvidenceSpan[]))
      .filter(span => isSourceContentEvidence(span) && !spanIsUnparsedMarkup(span));
    kernelTrace({
      stage: "graph.resolve.opening_block",
      label: "kernel.sourceAnchoredEvidenceForText",
      durationMs: Date.now() - openingStarted,
      counts: { sources: missing.length, admitted: opening.length }
    });
    if (!opening.length) return [...spans];
    return mergeEvidenceSpans([...opening, ...spans]).slice(0, 24);
  }

  function graphSliceFromHotEvidence(hot: HotGraphNeighborhood, anchoredEvidence: readonly EvidenceSpan[], features: string[], topicTerms: string[]): RuntimeGraphSliceValue | undefined {
    const queryFeatures = uniqueKernelStrings([
      ...features,
      ...topicTerms.flatMap(term => orderedRetrievalFeatures(term))
    ]).slice(0, 512);
    const nodeLimit = sourceAnchorHotNodeLimit;
    const edgeLimit = sourceAnchorHotEdgeLimit;
    const evidenceSeedIds = new Set(anchoredEvidence.map(span => String(span.id)));
    const selectedNodeIds = new Set<string>();
    const edgeRows = new Map<string, { edge: GraphEdge; score: number }>();
    const hyperedgeRows = new Map<string, GraphSlice["hyperedges"][number]>();
    const addEdge = (edge: GraphEdge, score: number) => {
      const edgeId = String(edge.id);
      const previous = edgeRows.get(edgeId);
      if (!previous || score > previous.score) edgeRows.set(edgeId, { edge, score });
      if (selectedNodeIds.size < nodeLimit && hot.nodeById.has(String(edge.source))) selectedNodeIds.add(String(edge.source));
      if (selectedNodeIds.size < nodeLimit && hot.nodeById.has(String(edge.target))) selectedNodeIds.add(String(edge.target));
    };

    for (const evidenceId of evidenceSeedIds) {
      for (const nodeId of hot.evidenceNodeIds.get(evidenceId) ?? []) {
        if (selectedNodeIds.size < nodeLimit) selectedNodeIds.add(nodeId);
      }
      for (const edgeId of hot.evidenceEdgeIds.get(evidenceId) ?? []) {
        const edge = hot.edgeById.get(edgeId);
        if (edge) addEdge(edge, 1 + edge.alpha + edge.weight);
      }
      for (const hyperedgeId of hot.evidenceHyperedgeIds.get(evidenceId) ?? []) {
        const hyperedge = hot.hyperedgeById.get(hyperedgeId);
        if (!hyperedge) continue;
        hyperedgeRows.set(hyperedgeId, hyperedge);
        for (const nodeId of hyperedge.memberNodeIds.map(String)) {
          if (selectedNodeIds.size < nodeLimit && hot.nodeById.has(nodeId)) selectedNodeIds.add(nodeId);
        }
      }
    }

    for (const nodeId of [...selectedNodeIds]) {
      for (const edge of hot.edgeByNodeId.get(nodeId) ?? []) {
        const source = String(edge.source);
        const target = String(edge.target);
        const touchesSelected = selectedNodeIds.has(source) || selectedNodeIds.has(target);
        if (!touchesSelected) continue;
        addEdge(edge, edge.alpha * 0.58 + edge.weight * 0.32 + (selectedNodeIds.has(source) && selectedNodeIds.has(target) ? 0.1 : 0));
      }
      for (const hyperedge of hot.hyperedgeByNodeId.get(nodeId) ?? []) hyperedgeRows.set(String(hyperedge.id), hyperedge);
    }

    const nodes = [...selectedNodeIds]
      .map(nodeId => hot.nodeById.get(nodeId))
      .filter((node): node is GraphNode => Boolean(node))
      .sort((left, right) => right.alpha - left.alpha || String(left.id).localeCompare(String(right.id)))
      .slice(0, nodeLimit);
    if (!nodes.length) return undefined;
    const nodeIds = new Set(nodes.map(node => String(node.id)));
    const edges = [...edgeRows.values()]
      .filter(row => nodeIds.has(String(row.edge.source)) || nodeIds.has(String(row.edge.target)))
      .sort((left, right) => right.score - left.score || String(left.edge.id).localeCompare(String(right.edge.id)))
      .slice(0, edgeLimit)
      .map(row => row.edge);
    const hyperedges = [...hyperedgeRows.values()]
      .filter(edge => edge.memberNodeIds.some(nodeId => nodeIds.has(String(nodeId))))
      .slice(0, Math.max(64, Math.floor(edgeLimit / 4)));
    return {
      graph: {
        nodes,
        edges,
        hyperedges,
        bounded: true,
        query: { evidenceIds: anchoredEvidence.map(span => span.id), features: queryFeatures, topicTerms, radius: 2, limitNodes: nodeLimit, limitEdges: edgeLimit }
      },
      evidence: mergeEvidenceSpans([...anchoredEvidence])
    };
  }
  function graphSliceFromHotNeighborhood(hot: HotGraphNeighborhood, features: string[], topicTerms: string[]): RuntimeGraphSliceValue | undefined {
    const queryFeatures = uniqueKernelStrings([
      ...features,
      ...topicTerms.flatMap(term => orderedRetrievalFeatures(term))
    ]).slice(0, 512);
    const ranked = rankHotNeighborhoodNodes(hot, queryFeatures);
    if (!ranked.length || ranked[0]!.score < 0.04) return undefined;
    scheduleFtrlShadowRanking(hot, queryFeatures, ranked);
    const nodeLimit = Math.min(HOT_QUERY_NODE_LIMIT, hot.nodeById.size);
    const edgeLimit = Math.min(HOT_QUERY_EDGE_LIMIT, hot.edgeById.size);
    const selectedNodeIds = new Set<string>();
    const nodeScores = new Map<string, number>();
    const edgeRows = new Map<string, { edge: GraphEdge; score: number }>();
    const hyperedgeRows = new Map<string, {
      hyperedge: GraphSlice["hyperedges"][number];
      score: number;
    }>();
    const recordTransition = (
      transition: ReturnType<typeof hotNeighborhoodTransitions>[number],
      routeScore: number
    ) => {
      if (transition.edge) {
        const edgeId = String(transition.edge.id);
        const previous = edgeRows.get(edgeId);
        if ((!previous || routeScore > previous.score) && edgeRows.size < edgeLimit) {
          edgeRows.set(edgeId, { edge: transition.edge, score: routeScore });
        }
      }
      if (transition.hyperedge) {
        const hyperedgeId = String(transition.hyperedge.id);
        const previous = hyperedgeRows.get(hyperedgeId);
        if ((!previous || routeScore > previous.score)
          && hyperedgeRows.size < HOT_QUERY_HYPEREDGE_LIMIT) {
          hyperedgeRows.set(hyperedgeId, {
            hyperedge: transition.hyperedge,
            score: routeScore
          });
        }
      }
    };
    let frontier = ranked
      .slice(0, Math.min(HOT_QUERY_SEED_LIMIT, nodeLimit))
      .map(row => ({ nodeId: row.nodeId, score: row.score }));
    for (const row of frontier) {
      selectedNodeIds.add(row.nodeId);
      nodeScores.set(row.nodeId, row.score);
    }
    for (let depth = 1; depth <= HOT_QUERY_RADIUS && frontier.length; depth++) {
      const candidatesByNodeId = new Map<string, {
        nodeId: string;
        score: number;
        transition: ReturnType<typeof hotNeighborhoodTransitions>[number];
      }>();
      for (const row of frontier
        .sort((left, right) => right.score - left.score || left.nodeId.localeCompare(right.nodeId))) {
        for (const transition of hotNeighborhoodTransitions(hot, row.nodeId)) {
          const targetNode = hot.nodeById.get(transition.targetNodeId);
          if (!targetNode) continue;
          const routeScore = row.score * transition.potential / (depth + 1);
          if (selectedNodeIds.has(transition.targetNodeId)) {
            recordTransition(transition, routeScore);
            continue;
          }
          const previous = candidatesByNodeId.get(transition.targetNodeId);
          if (!previous || routeScore > previous.score) {
            candidatesByNodeId.set(transition.targetNodeId, {
              nodeId: transition.targetNodeId,
              score: routeScore,
              transition
            });
          }
        }
      }
      const remainingNodeCapacity = Math.max(0, nodeLimit - selectedNodeIds.size);
      const remainingDepths = HOT_QUERY_RADIUS - depth + 1;
      const depthNodeLimit = depth < HOT_QUERY_RADIUS
        ? Math.floor(remainingNodeCapacity / remainingDepths)
        : remainingNodeCapacity;
      const selectedAtDepth = [...candidatesByNodeId.values()]
        .sort((left, right) =>
          right.score - left.score
          || left.nodeId.localeCompare(right.nodeId))
        .slice(0, depthNodeLimit);
      for (const row of selectedAtDepth) {
        selectedNodeIds.add(row.nodeId);
        nodeScores.set(row.nodeId, row.score);
        recordTransition(row.transition, row.score);
      }
      frontier = selectedAtDepth.map(row => ({ nodeId: row.nodeId, score: row.score }));
    }
    const nodes = [...selectedNodeIds]
      .map(nodeId => hot.nodeById.get(nodeId))
      .filter((node): node is GraphNode => Boolean(node))
      .sort((left, right) =>
        (nodeScores.get(String(right.id)) ?? 0) - (nodeScores.get(String(left.id)) ?? 0)
        || right.alpha - left.alpha
        || String(left.id).localeCompare(String(right.id)))
      .slice(0, nodeLimit);
    if (!nodes.length) return undefined;
    const nodeIds = new Set(nodes.map(node => String(node.id)));
    const edges = [...edgeRows.values()]
      .filter(row => nodeIds.has(String(row.edge.source)) && nodeIds.has(String(row.edge.target)))
      .sort((left, right) => right.score - left.score || String(left.edge.id).localeCompare(String(right.edge.id)))
      .slice(0, edgeLimit)
      .map(row => row.edge);
    const hyperedges = [...hyperedgeRows.values()]
      .filter(row => row.hyperedge.memberNodeIds
        .filter(memberNodeId => nodeIds.has(String(memberNodeId))).length >= 2)
      .sort((left, right) =>
        right.score - left.score
        || String(left.hyperedge.id).localeCompare(String(right.hyperedge.id)))
      .slice(0, HOT_QUERY_HYPEREDGE_LIMIT)
      .map(row => row.hyperedge);
    // The walk only ever visits nodes/edges/hyperedges already resident in
    // `hot` (built once, with its own evidence already loaded into
    // `hot.evidenceById` -- see loadHotNeighborhood), so resolving the
    // selected nodes' referenced evidence here is a free in-memory lookup,
    // not a new fetch. Leaving this empty (the previous behavior) meant a
    // real, resident, rank-matched node's evidence was invisible to every
    // downstream consumer (source-anchor audit, invention planning, claim
    // grounding) purely because this walk happened to be the unanchored
    // one -- which then made sourceAnchoredEvidenceForRequest see zero
    // evidence for a real anchor and filter the very node this walk had
    // just found back out of the graph via graphFilteredToEvidence.
    const selectedEvidenceIds = uniqueKernelStrings([
      ...nodes.flatMap(node => node.evidenceIds.map(String)),
      ...edges.flatMap(edge => edge.evidenceIds.map(String)),
      ...hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
    ]);
    const evidence = selectedEvidenceIds
      .map(id => hot.evidenceById.get(id))
      .filter((span): span is EvidenceSpan => Boolean(span));
    return {
      graph: {
        nodes,
        edges,
        hyperedges,
        bounded: true,
        query: {
          features: queryFeatures,
          topicTerms,
          radius: HOT_QUERY_RADIUS,
          limitNodes: nodeLimit,
          limitEdges: edgeLimit
        }
      },
      evidence
    };
  }

  function hotNeighborhoodTransitions(
    hot: HotGraphNeighborhood,
    nodeId: string
  ): Array<{
    targetNodeId: string;
    potential: number;
    edge?: GraphEdge;
    hyperedge?: GraphSlice["hyperedges"][number];
  }> {
    const edgeTransitions = (hot.edgeByNodeId.get(nodeId) ?? [])
      .flatMap(edge => {
        const source = String(edge.source);
        const target = String(edge.target);
        const targetNodeId = source === nodeId ? target : target === nodeId ? source : "";
        const potential = hotEdgeTransitionPotential(edge);
        return targetNodeId && targetNodeId !== nodeId && hot.nodeById.has(targetNodeId) && potential > 0
          ? [{ targetNodeId, potential, edge }]
          : [];
      })
      .sort((left, right) =>
        right.potential - left.potential
        || String(left.edge.id).localeCompare(String(right.edge.id))
        || left.targetNodeId.localeCompare(right.targetNodeId))
      .slice(0, HOT_QUERY_EDGE_BRANCH_LIMIT);
    const hyperedgeTransitions = (hot.hyperedgeByNodeId.get(nodeId) ?? [])
      .flatMap(hyperedge => {
        const potential = hotHyperedgeTransitionPotential(hyperedge);
        if (potential <= 0) return [];
        return hyperedge.memberNodeIds
          .map(String)
          .filter(targetNodeId => targetNodeId !== nodeId && hot.nodeById.has(targetNodeId))
          .map(targetNodeId => ({ targetNodeId, potential, hyperedge }));
      })
      .sort((left, right) =>
        right.potential - left.potential
        || String(left.hyperedge.id).localeCompare(String(right.hyperedge.id))
        || left.targetNodeId.localeCompare(right.targetNodeId)
      )
      .slice(0, HOT_QUERY_HYPEREDGE_BRANCH_LIMIT);
    return [...edgeTransitions, ...hyperedgeTransitions]
      .sort((left, right) => {
        const leftId = "edge" in left
          ? String(left.edge.id)
          : String(left.hyperedge.id);
        const rightId = "edge" in right
          ? String(right.edge.id)
          : String(right.hyperedge.id);
        return right.potential - left.potential
          || leftId.localeCompare(rightId)
          || left.targetNodeId.localeCompare(right.targetNodeId);
      });
  }

  function hotEdgeTransitionPotential(edge: GraphEdge): number {
    const relationPotential = jsonRecord(jsonRecord(edge.metadata).relationPotential);
    const calibrated = relationPotential.calibrated;
    if (typeof calibrated === "number" && Number.isFinite(calibrated)) return clamp01(calibrated);
    return clamp01(Math.sqrt(clamp01(edge.alpha) * clamp01(edge.weight)));
  }

  function hotHyperedgeTransitionPotential(
    hyperedge: GraphSlice["hyperedges"][number]
  ): number {
    const weights = jsonRecord(hyperedge.weightVector);
    const calibrated = weights.calibrated;
    if (typeof calibrated === "number" && Number.isFinite(calibrated)) return clamp01(calibrated);
    const alpha = weights.alpha;
    return typeof alpha === "number" && Number.isFinite(alpha) ? clamp01(alpha) : 0;
  }


  function rankHotNeighborhoodNodes(hot: HotGraphNeighborhood, features: readonly string[]): Array<{ nodeId: string; score: number }> {
    if (hot.nodeById.size === 0) return [];
    const query = createSparseVector(features.slice(0, 256).map(feature => ({
      id: createTypedSparseFeatureId({
        familyId: "scce.graph-feature.v1",
        value: feature,
        hasher
      }),
      value: 1
    })));
    return hot.sparseNodeIndex
      .rank(query, Math.min(HOT_QUERY_NODE_LIMIT, hot.nodeById.size))
      .map(row => ({ nodeId: row.documentId, score: row.score }));
  }


  /**
   * Fire-and-forget FTRL shadow rerank of the BM25-ranked seed frontier
   * (Part A finding 9, stage 2). Never awaited by the caller and never
   * changes `ranked` or any downstream selection -- it only traces a
   * comparison for later held-out evaluation. A no-op when no
   * `sparseRankingModels` store is configured or no model is active yet.
   */
  function shadowCandidatesFromRanked(
    hot: HotGraphNeighborhood,
    ranked: Array<{ nodeId: string; score: number }>
  ): FtrlShadowCandidate[] {
    const candidates: FtrlShadowCandidate[] = [];
    for (const row of ranked) {
      const node = hot.nodeById.get(row.nodeId);
      if (!node) continue;
      const evidence = node.evidenceIds
        .map(id => hot.evidenceById.get(String(id)))
        .filter((span): span is EvidenceSpan => Boolean(span));
      candidates.push({ nodeId: row.nodeId, bm25Score: row.score, node, evidence });
    }
    return candidates;
  }

  function scheduleFtrlShadowRanking(
    hot: HotGraphNeighborhood,
    queryFeatures: readonly string[],
    ranked: Array<{ nodeId: string; score: number }>
  ): void {
    if (!deps.sparseRankingModels || !ranked.length) return;
    const candidates = shadowCandidatesFromRanked(hot, ranked);
    if (!candidates.length) return;
    computeFtrlShadowRanking({ store: deps.sparseRankingModels, hasher, queryFeatures, candidates })
      .then(shadow => {
        if (!shadow) return;
        kernelTrace({
          stage: "retrieval.ftrl_shadow",
          label: "kernel.graphSliceFromHotNeighborhood",
          counts: { candidates: shadow.candidates },
          support: { modelId: shadow.modelId, topAgreement: shadow.topAgreement }
        });
      })
      .catch(error => {
        failures.push(`ftrl shadow ranking failed: ${error instanceof Error ? error.message : String(error)}`);
      });
  }

  /**
   * Turn-scoped, awaited counterpart to scheduleFtrlShadowRanking (Part A
   * finding 9, stage 3). The fire-and-forget path above only traces
   * aggregate stats; outcome-based learning needs the actual ranked
   * candidates (with feature vectors) to still exist once this turn's
   * proof/certification result is known, which can be well after the
   * graph slice itself was resolved (or served from cache). Recomputing
   * against the resident hot neighborhood is cheap (no I/O beyond the
   * store's readActive) and keeps this fully decoupled from the graph
   * slice cache, which must never carry per-turn learning state.
   */
  async function ftrlShadowRankingForFeatures(
    queryFeatures: readonly string[]
  ): Promise<{ ranking: FtrlShadowRanking; nodesById: ReadonlyMap<string, GraphNode> } | undefined> {
    if (!deps.sparseRankingModels) return undefined;
    const hot = await hotNeighborhoodCached();
    if (!hot) return undefined;
    const ranked = rankHotNeighborhoodNodes(hot, queryFeatures);
    if (!ranked.length) return undefined;
    const candidates = shadowCandidatesFromRanked(hot, ranked);
    if (!candidates.length) return undefined;
    const ranking = await computeFtrlShadowRanking({ store: deps.sparseRankingModels, hasher, queryFeatures, candidates });
    return ranking ? { ranking, nodesById: hot.nodeById } : undefined;
  }


  async function graphForTextUncached(
    text: string,
    features = graphRetrievalFeatures(text),
    topicTerms = graphTopicTermsForText(text),
    evidenceFirst = false,
    sourceCodeEvidenceAllowed = false
  ): Promise<RuntimeGraphSliceValue> {
    const searched = candidatesByBinding(
      (await deps.storage.evidence.searchEvidence({ features, limit: 40 })).map(item => item.span),
      text,
      sourceCodeEvidenceAllowed
    );
    const evidenceIds = searched.map(span => span.id);
    if (evidenceFirst) {
      const boundedSlice = await graphForEvidenceIds(evidenceIds, { adaptiveWidening: true });
      return {
        ...boundedSlice,
        evidence: mergeEvidenceSpans([
          ...searched,
          ...candidatesByBinding(boundedSlice.evidence, text, sourceCodeEvidenceAllowed)
        ])
      };
    }
    const graph = await deps.storage.graph.getSlice({ evidenceIds, features, topicTerms, radius: 2, limitNodes: 420, limitEdges: 900 });
    const graphEvidenceIds = uniqueKernelStrings([
      ...evidenceIds.map(String),
      ...graph.nodes.flatMap(node => node.evidenceIds.map(String)),
      ...graph.edges.flatMap(edge => edge.evidenceIds.map(String)),
      ...graph.hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
    ]).slice(0, 80);
    const graphEvidence = graphEvidenceIds.length ? await deps.storage.evidence.getEvidenceBatch(graphEvidenceIds as EvidenceSpan["id"][]) : [];
    return {
      graph,
      evidence: mergeEvidenceSpans([
        ...searched,
        ...candidatesByBinding(graphEvidence, text, sourceCodeEvidenceAllowed)
      ])
    };
  }


  function retrievalTextForTurn(input: OwnerInput): string {
    return input.text;
  }


  async function evidenceFromTurnMetadata(metadata: JsonValue | undefined): Promise<EvidenceSpan[]> {
    const ids = runtimeEvidenceIdsFromMetadata(metadata);
    if (!ids.length) return [];
    const spans = await deps.storage.evidence.getEvidenceBatch(ids as EvidenceSpan["id"][]);
    return spans.filter(span => span.status === "promoted");
  }


  function runtimeEvidenceIdsFromMetadata(metadata: JsonValue | undefined): string[] {
    const record = jsonRecord(metadata);
    const webLearning = jsonRecord(record.webLearning);
    return uniqueKernelStrings([
      ...kernelStringArray(record.runtimeEvidenceIds),
      ...kernelStringArray(record.evidenceIds),
      ...kernelStringArray(webLearning.promotedEvidenceIds)
    ]).slice(0, 80);
  }


  function sessionEvidenceFromMetadata(metadata: JsonValue | undefined): EvidenceSpan[] {
    const session = jsonRecord(jsonRecord(metadata).session);
    const discourseObject = discourseObjectStateFromMetadata(metadata);
    const sessionId = kernelString(session.sessionId);
    const recentTurns = Array.isArray(session.recentTurns) ? session.recentTurns : [];
    if (!sessionId || !recentTurns.length) return [];
    const sessionHash = hasher.digestHex(sessionId).slice(0, 24);
    const sourceId = `source_session_${sessionHash}` as EvidenceSpan["sourceId"];
    const sourceVersionId = `source_version_session_${sessionHash}` as EvidenceSpan["sourceVersionId"];
    return recentTurns
      .map((value, index): EvidenceSpan | undefined => {
        const record = jsonRecord(value as JsonValue);
        const text = (kernelString(record.text) ?? "").trim();
        if (!text) return undefined;
        const roleId = kernelString(record.roleId) || "session.role.unknown";
        const ownerTurn = roleId === "session.role.owner";
        const ownerObservation = ownerTurn && sessionOwnerObservationSurface(text, record);
        const turnId = kernelString(record.id) || `${sessionId}:${index}`;
        const discourseBoundTurn = discourseObject?.mentionIds.includes(turnId) === true;
        const discourseFeature = discourseBoundTurn ? `disc:${discourseObject.objectId.replace(/^.*_([0-9a-f]+)$/u, "$1")}` : undefined;
        const episodeId = kernelString(record.episodeId);
        const createdAt = kernelNumber(record.createdAt) ?? clock.now();
        const spanHash = hasher.digestHex(`${sessionId}\n${turnId}\n${roleId}\n${text}`);
        return {
          id: `evidence_session_${spanHash.slice(0, 48)}` as EvidenceSpan["id"],
          sourceId,
          sourceVersionId,
          chunkId: `chunk_session_${spanHash.slice(0, 48)}` as EvidenceSpan["chunkId"],
          contentHash: `sha256_${spanHash}` as EvidenceSpan["contentHash"],
          mediaType: "application/scce-session-turn+json",
          byteStart: 0,
          byteEnd: text.length,
          charStart: 0,
          charEnd: [...text].length,
          text,
          textPreview: text.replace(/\s+/g, " ").slice(0, 700),
          languageHints: {},
          scriptHints: {},
          trustVector: toJsonValue({
            sourceTrust: sessionSourceTrust({ sessionId, ownerTurn, ownerObservation }),
            forceClass: ownerObservation
              ? "session_owner_turn_evidence"
              : ownerTurn
                ? "session_owner_query_context"
                : "session_assistant_turn_context"
          }),
          provenance: toJsonValue({ sourceSystem: "conversation-session", sessionId, turnId, roleId, episodeId, createdAt, discourseObjectId: discourseBoundTurn ? discourseObject?.objectId : null }),
          features: [...new Set([...featureSet(text, 512), `session:${sessionHash}`, `role:${roleId}`, ...(discourseFeature ? [discourseFeature] : [])])].slice(0, 560),
          status: ownerObservation ? "promoted" : "quarantined",
          alpha: ownerObservation ? 0.88 : ownerTurn ? 0.36 : 0.48,
          observedAt: createdAt
        };
      })
      .filter((span): span is EvidenceSpan => Boolean(span));
  }


  function currentOwnerSessionEvidence(input: OwnerInput): EvidenceSpan[] {
    const session = jsonRecord(jsonRecord(input.metadata).session);
    const sessionId = kernelString(session.sessionId);
    if (!sessionId || !sessionOwnerObservationSurface(input.text, input.metadata)) return [];
    return sessionEvidenceRecords({
      sessionId,
      turns: [{
        id: `current:${hasher.digestHex(input.text).slice(0, 24)}`,
        roleId: "session.role.owner",
        text: input.text,
        createdAt: clock.now()
      }]
    });
  }


  function sessionEvidenceRecords(input: { sessionId: string; turns: Array<{ id: string; roleId: string; text: string; episodeId?: string; createdAt: number }> }): EvidenceSpan[] {
    const sessionHash = hasher.digestHex(input.sessionId).slice(0, 24);
    const sourceId = `source_session_${sessionHash}` as EvidenceSpan["sourceId"];
    const sourceVersionId = `source_version_session_${sessionHash}` as EvidenceSpan["sourceVersionId"];
    return input.turns
      .map((turn): EvidenceSpan | undefined => {
        const text = turn.text.trim();
        if (!text) return undefined;
        const roleId = turn.roleId || "session.role.unknown";
        const ownerTurn = roleId === "session.role.owner";
        const spanHash = hasher.digestHex(`${input.sessionId}\n${turn.id}\n${roleId}\n${text}`);
        return {
          id: `evidence_session_${spanHash.slice(0, 48)}` as EvidenceSpan["id"],
          sourceId,
          sourceVersionId,
          chunkId: `chunk_session_${spanHash.slice(0, 48)}` as EvidenceSpan["chunkId"],
          contentHash: `sha256_${spanHash}` as EvidenceSpan["contentHash"],
          mediaType: "application/scce-session-turn+json",
          byteStart: 0,
          byteEnd: text.length,
          charStart: 0,
          charEnd: [...text].length,
          text,
          textPreview: text.replace(/\s+/g, " ").slice(0, 700),
          languageHints: toJsonValue({}),
          scriptHints: toJsonValue({}),
          trustVector: toJsonValue({
            sourceTrust: sessionSourceTrust({ sessionId: input.sessionId, ownerTurn, ownerObservation: ownerTurn }),
            forceClass: ownerTurn ? "session_owner_turn_evidence" : "session_assistant_turn_context"
          }),
          provenance: toJsonValue({ sourceSystem: "conversation-session", sessionId: input.sessionId, turnId: turn.id, roleId, episodeId: turn.episodeId ?? null, createdAt: turn.createdAt }),
          features: [...new Set([...featureSet(text, 512), `session:${sessionHash}`, `role:${roleId}`])].slice(0, 560),
          status: ownerTurn ? "promoted" as const : "quarantined" as const,
          alpha: ownerTurn ? 0.88 : 0.48,
          observedAt: turn.createdAt
        };
      })
      .filter((span): span is EvidenceSpan => Boolean(span));
  }

  function sessionSourceTrust(input: {
    sessionId: string;
    ownerTurn: boolean;
    ownerObservation: boolean;
  }): SourceTrust {
    if (input.ownerObservation) return {
      identity: 1,
      integrity: 1,
      parserReliability: 1,
      directness: 1,
      authority: 1,
      freshness: 1,
      independenceGroup: `session-owner:${input.sessionId}`,
      accessScope: "owner_private",
      licenseStatus: "owner_authorized"
    };
    if (input.ownerTurn) return {
      identity: 1,
      integrity: 1,
      parserReliability: 1,
      directness: 0.5,
      authority: 1,
      freshness: 1,
      independenceGroup: `session-query:${input.sessionId}`,
      accessScope: "owner_private",
      licenseStatus: "owner_authorized"
    };
    return {
      identity: 1,
      integrity: 1,
      parserReliability: 1,
      directness: 0.25,
      authority: 0.1,
      freshness: 1,
      independenceGroup: `session-generated:${input.sessionId}`,
      accessScope: "owner_private",
      licenseStatus: "generated"
    };
  }


  function mergeEvidenceSpans(spans: EvidenceSpan[]): EvidenceSpan[] {
    return uniqueById(spans);
  }
  function graphRetrievalFeatures(text: string): string[] {
    const features = new Map<string, true>();
    const add = (feature: string) => {
      if (isHighInformationRetrievalFeature(feature)) features.set(feature, true);
    };
    for (const term of graphTopicTermsForText(text)) {
      for (const feature of orderedRetrievalFeatures(term)) add(feature);
    }
    for (const anchor of namedSubjectAnchors(text).slice(0, 6)) {
      for (const feature of orderedRetrievalFeatures(anchor)) add(feature);
    }
    for (const anchor of sourceEvidenceAnchorsForRequest(text).slice(0, 16)) {
      for (const feature of orderedRetrievalFeatures(anchor)) features.set(feature, true);
    }
    for (const feature of featureSet(requestContentSurface(text), 256)) add(feature);
    for (const unit of requestContentEvidenceUnits(text)) {
      for (const alternative of lexicalAlternativesForSurface(unit)) {
        for (const feature of orderedRetrievalFeatures(alternative)) add(feature);
      }
    }
    return [...features.keys()].slice(0, 256);
  }


  function isHighInformationRetrievalFeature(feature: string): boolean {
    if (feature.startsWith("tri:")) return retrievalFeatureUnits(feature).filter(highInformationUnit).length >= 2;
    if (feature.startsWith("bi:")) return retrievalFeatureUnits(feature).every(highInformationUnit);
    if (feature.startsWith("sym:")) return highInformationUnit(feature.slice(4));
    return false;
  }


  function orderedRetrievalFeatures(surface: string): string[] {
    const units = splitPriorUnits(normalizePriorKey(surface)).filter(Boolean);
    const out: string[] = [];
    for (const unit of units) out.push(`sym:${unit}`);
    for (let index = 0; index < units.length - 1; index++) out.push(`bi:${units[index]}|${units[index + 1]}`);
    for (let index = 0; index < units.length - 2; index++) out.push(`tri:${units[index]}|${units[index + 1]}|${units[index + 2]}`);
    return out;
  }


  function retrievalFeatureUnits(feature: string): string[] {
    const index = feature.indexOf(":");
    const body = index >= 0 ? feature.slice(index + 1) : feature;
    return body.split("|").filter(Boolean);
  }


  function highInformationUnit(unit: string): boolean {
    const normalized = normalizePriorKey(unit);
    if (normalized.length < 4) return false;
    if (genericQuestionSignal(normalized)) return false;
    return true;
  }


  function graphTopicTermsForText(text: string): string[] {
    const focuses = relevanceRequestFocuses(text).slice(0, 10);
    const phrases: string[] = [];
    for (let index = 0; index < focuses.length - 1; index++) {
      const left = focuses[index] ?? "";
      const right = focuses[index + 1] ?? "";
      if (left.length >= 3 && right.length >= 3) phrases.push(`${left} ${right}`);
    }
    for (let index = 0; index < focuses.length - 2; index++) {
      const left = focuses[index] ?? "";
      const middle = focuses[index + 1] ?? "";
      const right = focuses[index + 2] ?? "";
      if (left.length >= 3 && middle.length >= 3 && right.length >= 3) phrases.push(`${left} ${middle} ${right}`);
    }
    return uniqueKernelStrings([...phrases, ...focuses]).slice(0, 16);
  }

  async function canonicalSourceFacts(value: RuntimeGraphSliceValue, includeGraph: boolean): Promise<RuntimeGraphSliceValue> {
    const resolved = await resolveCanonicalSourceProjectionEvidence({ store: deps.storage.evidence,
      evidence: value.evidence, informationAccess: deps.informationAccess });
    if (resolved.refusals.length || resolved.bindings.length) kernelTrace({
      stage: "graph.resolve.source_projection_binding", label: "kernel.canonical_source_facts",
      counts: { canonicalSources: resolved.bindings.length, refused: resolved.refusals.length },
      support: { bindings: resolved.bindings, refusals: resolved.refusals }
    });
    if (!resolved.bindings.length) return value;
    const graph = includeGraph && !deps.evaluationCondition?.flags.disableGraph
      ? (await graphForEvidenceIds(uniqueKernelStrings([...resolved.evidence.map(span => String(span.id)), ...resolved.contextEvidenceIds]), { adaptiveWidening: true })).graph
      : value.graph;
    return { ...value, graph, evidence: resolved.evidence,
      sourceProjectionBindings: [...(value.sourceProjectionBindings ?? []), ...resolved.bindings] };
  }

  return {
    sourceAnchorEvidenceCacheMaxEntries,
    cacheOccupancy() {
      return { sourceAnchorEvidenceEntries: sourceAnchorEvidenceCache.size, sourceAnchorEvidenceBytes: sourceAnchorEvidenceCacheBytes, sourceAnchorEvidenceMaxBytes: sourceAnchorEvidenceCacheMaxBytes, graphSliceCacheBytes: graphSliceCache.stats().bytes, graphSliceCache: graphSliceCache.stats() };
    },
    hotNeighborhoodCached,
    sourceAnchorEvidenceBatchCached,
    graphForText: async (...args: Parameters<typeof graphForText>) => canonicalSourceFacts(await graphForText(...args), true),
    graphForEvidenceIds,
    graphForEvidenceIdsUnrouted,
    graphForTextUncached: async (...args: Parameters<typeof graphForTextUncached>) => canonicalSourceFacts(await graphForTextUncached(...args), true),
    evidenceOnlyForText: async (...args: Parameters<typeof evidenceOnlyForText>) => canonicalSourceFacts(await evidenceOnlyForText(...args), false),
    evidenceOnlyForIds,
    retrievalTextForTurn,
    evidenceFromTurnMetadata,
    runtimeEvidenceIdsFromMetadata,
    sessionEvidenceFromMetadata,
    currentOwnerSessionEvidence,
    mergeEvidenceSpans,
    graphRetrievalFeatures,
    ftrlShadowRankingForFeatures,
    invalidate() {
      runtimeCacheEpoch++;
      requireDurableGraphLookup = true;
      graphSliceCache.clear();
      graphSliceInFlight.clear();
      evidenceBatchInFlight.clear();
      evidenceSearchInFlight.clear();
      evidenceSearchCache.clear();
      evidenceSearchCacheBytes = 0;
      hotNeighborhood = undefined;
      hotNeighborhoodLoad = undefined;
      sourceAnchorEvidenceCache.clear();
      sourceAnchorEvidenceCacheBytes = 0;
    }
  };
}

/** MaxSim: best cosine between the query vector and any region vector (late interaction). Pure. */
export function maxSimScore(query: readonly number[], regions: readonly (readonly number[])[]): number {
  let best = 0;
  for (const region of regions) {
    let dot = 0, qn = 0, rn = 0;
    const length = Math.min(query.length, region.length);
    for (let index = 0; index < length; index++) { dot += query[index]! * region[index]!; qn += query[index]! ** 2; rn += region[index]! ** 2; }
    const cosine = qn && rn ? dot / Math.sqrt(qn * rn) : 0;
    if (cosine > best) best = cosine;
  }
  return best;
}

/** Control corpora (request-requirement / creative-event bootstraps) are routing and language evidence, never answer evidence. Stamped at ingest; older spans are recognized by uri or record shape. */
/** A whole-article span whose sentence-aligned children are also in the pool is the same memory at the wrong granularity; the children speak for it. Pure. */
export type DropContainerSpansDiagnostics = {
  sourceGroups?: number;
  indexedSpans?: number;
  prefixQueries?: number;
};

/**
 * Drop a whole-source container only when at least two shorter spans from the
 * same source are inside it. The old implementation rebuilt a sibling list
 * and scanned it for every span (O(n²) per source). A valid contained span is
 * necessarily shorter unless it has the exact same boundaries, so a sweep by
 * start position plus a Fenwick prefix count over end positions gives the
 * same result in O(n log n), including duplicate-boundary spans.
 */
export function dropContainerSpans<T extends { id: unknown; sourceVersionId: unknown; charStart: number; charEnd: number }>(
  spans: readonly T[],
  diagnostics?: DropContainerSpansDiagnostics
): T[] {
  const bySource = new Map<string, T[]>();
  for (const span of spans) {
    const key = String(span.sourceVersionId);
    const group = bySource.get(key);
    if (group) group.push(span);
    else bySource.set(key, [span]);
  }
  if (diagnostics) diagnostics.sourceGroups = bySource.size;
  const keep = new Set<T>();
  for (const group of bySource.values()) {
    if (diagnostics) diagnostics.indexedSpans = (diagnostics.indexedSpans ?? 0) + group.length;
    const endCoordinates = [...new Set(group.map(span => span.charEnd))].sort((left, right) => left - right);
    const tree = new Int32Array(endCoordinates.length + 1);
    const boundaryCounts = new Map<string, number>();
    const sorted = [...group].sort((left, right) => right.charStart - left.charStart || right.charEnd - left.charEnd);
    const add = (end: number): void => {
      let index = lowerBoundNumber(endCoordinates, end) + 1;
      while (index < tree.length) {
        tree[index] = Math.min(2_147_483_647, (tree[index] ?? 0) + 1);
        index += index & -index;
      }
    };
    const prefix = (end: number): number => {
      let index = upperBoundNumber(endCoordinates, end);
      let total = 0;
      while (index > 0) {
        total += tree[index]!;
        index -= index & -index;
      }
      return total;
    };
    let index = 0;
    while (index < sorted.length) {
      const start = sorted[index]!.charStart;
      let end = index;
      while (end < sorted.length && sorted[end]!.charStart === start) end += 1;
      for (let cursor = index; cursor < end; cursor += 1) {
        const span = sorted[cursor]!;
        add(span.charEnd);
        const boundary = `${span.charStart}\u0000${span.charEnd}`;
        boundaryCounts.set(boundary, (boundaryCounts.get(boundary) ?? 0) + 1);
      }
      for (let cursor = index; cursor < end; cursor += 1) {
        const span = sorted[cursor]!;
        const boundary = `${span.charStart}\u0000${span.charEnd}`;
        const contained = prefix(span.charEnd) - (boundaryCounts.get(boundary) ?? 0);
        if (diagnostics) diagnostics.prefixQueries = (diagnostics.prefixQueries ?? 0) + 1;
        if (contained < 2) keep.add(span);
      }
      index = end;
    }
  }
  return spans.filter(span => keep.has(span));
}

function lowerBoundNumber(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (values[middle]! < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBoundNumber(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (values[middle]! <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** A quoted sentence cut by a chunk boundary lives in two contiguous spans of one source version; joined, the span is still that source's own bytes over one range, so every identity field is recomputed. Pure. */
export function joinContiguousQuotationSpans(spans: readonly EvidenceSpan[], contentHash: (text: string) => string): EvidenceSpan[] {
  const ordered = [...spans].sort((left, right) => String(left.sourceVersionId).localeCompare(String(right.sourceVersionId)) || left.byteStart - right.byteStart);
  const joined: EvidenceSpan[] = [];
  for (const span of ordered) {
    const previous = joined[joined.length - 1];
    if (previous && previous.sourceVersionId === span.sourceVersionId && previous.byteEnd === span.byteStart && previous.charEnd === span.charStart) {
      const text = previous.text + span.text;
      const provenance = previous.provenance && typeof previous.provenance === "object" && !Array.isArray(previous.provenance) ? previous.provenance : {};
      joined[joined.length - 1] = {
        ...previous,
        byteEnd: span.byteEnd,
        charEnd: span.charEnd,
        text,
        textPreview: previous.textPreview,
        contentHash: contentHash(text) as EvidenceSpan["contentHash"],
        features: [...new Set([...previous.features, ...span.features])],
        provenance: { ...provenance, byteRange: [previous.byteStart, span.byteEnd], charRange: [previous.charStart, span.charEnd], boundaryJoin: [String(previous.id), String(span.id)] },
        alpha: Math.max(previous.alpha, span.alpha)
      };
      delete joined[joined.length - 1]!.retrievalWindow;
      continue;
    }
    joined.push(span);
  }
  return joined;
}

export function isControlCorpusSpan(span: EvidenceSpan): boolean {
  const provenance = span.provenance && typeof span.provenance === "object" && !Array.isArray(span.provenance) ? span.provenance as Record<string, unknown> : {};
  if (typeof provenance.controlCorpus === "string" && provenance.controlCorpus) return true;
  const uri = String(provenance.uri ?? "").toLocaleLowerCase();
  if (/request-requirement|creative-event-compat/u.test(uri)) return true;
  const head = String(span.text ?? span.textPreview ?? "").slice(0, 4000);
  return /"authority"\s*:\s*"[a-z_]+"\s*,\s*"requirements"\s*:/u.test(head) || /"schema"\s*:\s*"scce\.(request_requirement|creative_event_compatibility)/u.test(head);
}

/** How many distinct hot-neighborhood document sets keep a restorable snapshot. */
const BM25_SNAPSHOT_CACHE_LIMIT = 8;

