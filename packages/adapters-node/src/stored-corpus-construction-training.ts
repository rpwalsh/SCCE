// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import {
  CORPUS_SOURCE_SYSTEM_IDS,
  LANGUAGE_TRAINING_BATCH_RECIPE_ID,
  canonicalCorpusSourceSystemId,
  corpusSourceAlias,
  createClock,
  createIdFactory,
  createLanguageAcquisitionEngine,
  createUniversalCreativeEventConstructionCompiler,
  evidenceSourceFamilyId,
  joinInformationLabels,
  preparePooledLanguageProfileBinding,
  type CreativeEventConstructionCompiler,
  type EvidenceSpan,
  type EvidenceBackedSourceVersionQuery,
  type EvidenceBackedSourceVersionInventory,
  type JsonValue,
  type LanguageProfile,
  type ScceStorage,
  type SourceVersion
} from "@scce/kernel";
import { LANGUAGE_CORPUS_TRAINING_RECIPE_ID, trainLanguageCorpusText, type LanguageCorpusTrainingReport, type LanguageCorpusTrainingInput, corpusCheckpointId } from "./language-corpus-trainer.js";
import { readSourceTranscriptArchive } from "./source-transcript-archive.js";
import { prepareLanguageTrainingSegmentationInput, type LanguageTrainingSegmentationDeclaration, type PreparedLanguageTrainingSegmentation } from "./language-training-segmentation.js";
import { persistDialogueContextualQaComponent, type DialogueContextualQaReport } from "./dialogue-contextual-qa-component.js";
import { persistDialogueRequestEditComponent } from "./dialogue-request-edit-component.js";
import { canonicalStringify, createHasher, type InformationLabel, type TranscriptTurn } from "@scce/kernel";

import { sourceBrainBuildReceipt, type SourceBrainBuildReceipt, type SourceBrainBuildResult } from "./source-brain-build.js";
import { DEFAULT_WIKIPEDIA_NGRAM_SHARD_CHARS } from "./config.js";
import { planWikipediaLanguageSubShards, WIKIPEDIA_LANGUAGE_SUB_SHARD_TARGET_CHARS } from "./wikipedia-ingestor.js";

export interface StoredCorpusConstructionTrainingOptions {
  onSourceBrainTrainingComplete?: (report: StoredCorpusConstructionTrainingReport) => Promise<SourceBrainBuildResult | SourceBrainBuildReceipt | void>;
  ngramMaxOrder?: number;
  ngramMaxCountersPerOrder?: number;
  ngramVocabularyLimit?: number;
  corpusSegmentation?: LanguageTrainingSegmentationDeclaration;
  sourceInductionExecution?: import("./source-induction-execution.js").SourceInductionWorkerExecution;
  sourceInductionExecutionOwner?: Pick<import("./source-induction-execution.js").SourceInductionExecutionOwner, "execution" | "receipt">;
  contextualQaExecution?: import("./contextual-qa-execution.js").ContextualQaWorkerExecution;
  storage: ScceStorage;
  sourceSystem?: string;
  maxTotalBytes?: number;
  /** IO bound; failed and zero-byte documents still consume one attempt. Default 1024. */
  maxSourceAttempts?: number;
  /** A batch schedules bounded existing documents; it never concatenates their provenance. */
  batchBytes?: number;
  startBatchIndex?: number;
  afterSourceVersionId?: string;
  sourcePageSize?: number;
  heapCheckpointMb?: number;
  excludeUriPrefixes?: readonly string[];
  sourceVersionIds?: readonly string[];
  minArticleBytes?: number;
  maxArticleBytes?: number;
  creativeEventCompiler?: CreativeEventConstructionCompiler;
  languageOnly?: boolean;
  /**
   * Pooled shard training for initial learning (wikipedia; the builder's wiki lane and any full
   * stored-corpus replay that opts in): acquired articles accumulate to this many characters (the
   * ingestor's shard budget, default DEFAULT_WIKIPEDIA_NGRAM_SHARD_CHARS) and train as durable
   * sub-shards instead of one profile/model/unit inventory per article. Per-article evidence and
   * graph rows are untouched; reports stay per article and share the sub-shard profile/model
   * artifacts. Pooling is the default for wikipedia initial learning in both language-only and
   * full mode (see pooledEnabled below); this option only sizes the shard accumulation budget.
   */
  pooledShardChars?: number;
  /** Durable commit unit inside a pooled shard (default the ingestor's sub-shard target). */
  pooledSubShardChars?: number;
  /** Publish contextual-QA constructions from retained dialogue archives without invoking corpus training. */
  contextualQaOnly?: boolean;
  contextualQaJointPool?: { rootUri: string; sourceVersionIds: readonly string[] };
  includeUriPrefixes?: readonly string[];
  signal?: AbortSignal;
}

export interface StoredCorpusConstructionTrainingReport {
  schema: "scce.storedCorpusConstructionTrainReport.v1";
  sourceSystem: string;
  recipeId: string;
  startBatchIndex: number;
  startSourceVersionId: string | null;
  nextSourceVersionId: string | null;
  exhausted: boolean;
  sourcePageSize: number;
  sourcesEnumerated: number;
  sourcesConsidered: number;
  sourcesAttempted: number;
  maxSourceAttempts: number;
  legacyBatchSourcesSkipped: number;
  bytesScheduled: number;
  inventory: EvidenceBackedSourceVersionInventory | null;
  inventoryScope: "after_start_cursor";
  eligibleSourcesRemaining: number | null;
  articleBounds: { minBytes: number; maxBytes: number };
  batchesTrained: number;
  articlesTrained: number;
  bytesTrained: number;
  nextBatchIndex: number;
  stoppedByHeapSafetyBound: boolean;
  stoppedByStorageFailure: boolean;
  stoppedByInterruption: boolean;
  storageFailure: { code: string; reason: string; sourceVersionId: string } | null;
  heapMiBAtExit: number;
  batchesFailed: Array<{ batchIndex: number; sourceVersionId?: string; reason: string }>;
  sourcesSkipped: Array<{ sourceVersionId: string; reason: string }>;
  reports: LanguageCorpusTrainingReport[];
  selection?: {
    schema: "scce.storedCorpusSourceSelection.v1";
    selectedSourceVersionIds: string[];
    completedSourceVersionIds: string[];
    languageTrainingComplete: boolean;
  };
  pooledShards?: { shardsTrained: number; subShardsTrained: number; articlesPooled: number; pooledChars: number };
  sourceBrainBuild?: SourceBrainBuildReceipt;
  contextualQa?: { reports: DialogueContextualQaReport[]; deferred: Array<{ sourceVersionId: string; reason: string }> };
}

interface ReplaySource {
  source: SourceVersion;
  profile?: LanguageProfile;
  /** A pooled sub-shard profile whose parents already include this source (initial learning done). */
  pooledProfile?: LanguageProfile;
  evidence: EvidenceSpan[];
  text: string;
  bytes: number;
  transcriptTurns?: readonly TranscriptTurn[];
  transcriptRetainedBytes?: number;
}

interface QueuedPooledSource {
  item: ReplaySource;
  sourceId: string;
  byteLength: number;
  batchIndex: number;
  informationLabel: InformationLabel;
  groupKey: string;
}

/** Recompile existing promoted documents, keeping the graph, evidence, profile and labels under their original owners. */
export async function trainStoredCorpusConstructions(input: StoredCorpusConstructionTrainingOptions): Promise<StoredCorpusConstructionTrainingReport> {
  const list = input.storage.evidence.listEvidenceBackedSourceVersions;
  if (!list) throw new Error("storage adapter does not support listEvidenceBackedSourceVersions");
  const maxTotalBytes = Math.max(1024, Math.floor(input.maxTotalBytes ?? 64 * 1024 * 1024));
  const maxSourceAttempts = Math.max(1, Math.floor(input.maxSourceAttempts ?? 1024));
  const batchBytes = Math.max(1024, Math.floor(input.batchBytes ?? 1024 * 1024));
  const startBatchIndex = Math.max(0, Math.floor(input.startBatchIndex ?? 0));
  const heapCheckpointMb = input.heapCheckpointMb !== undefined && input.heapCheckpointMb > 0 ? Math.floor(input.heapCheckpointMb) : undefined;
  const sourceSystem = canonicalCorpusSourceSystemId(input.sourceSystem ?? CORPUS_SOURCE_SYSTEM_IDS.wikipedia);
  const contextualQaOnly = input.contextualQaOnly === true;
  if (contextualQaOnly && sourceSystem !== CORPUS_SOURCE_SYSTEM_IDS.dialogue) {
    throw new Error("contextual-QA-only publication requires the dialogue source system");
  }
  const jointPool = input.contextualQaJointPool;
  if (jointPool && (!contextualQaOnly || !jointPool.rootUri.trim() || !jointPool.sourceVersionIds.length
    || jointPool.sourceVersionIds.some(id => !id.trim()) || new Set(jointPool.sourceVersionIds).size !== jointPool.sourceVersionIds.length
    || input.afterSourceVersionId !== undefined || startBatchIndex > 0
    || input.sourceVersionIds && canonicalStringify([...input.sourceVersionIds].sort()) !== canonicalStringify([...jointPool.sourceVersionIds].sort()))) {
    throw new Error("joint contextual QA publication requires one complete declared source selection");
  }
  const selectedVersions = jointPool?.sourceVersionIds ?? input.sourceVersionIds;
  const compiler = input.creativeEventCompiler ?? createUniversalCreativeEventConstructionCompiler();
  if (input.afterSourceVersionId !== undefined && startBatchIndex > 0) throw new Error("choose a source cursor or a legacy batch cursor, not both");
  const sourcePageSize = Math.max(1, Math.min(1024, Math.floor(input.sourcePageSize ?? 128)));
  const minArticleBytes = Math.max(0, Math.floor(input.minArticleBytes ?? 2000));
  const maxArticleBytes = Math.max(1, Math.floor(input.maxArticleBytes ?? 400000));
  if (minArticleBytes > maxArticleBytes) throw new Error("minimum article bytes exceeds maximum article bytes");
  const query: EvidenceBackedSourceVersionQuery = {
    sourceSystems: [sourceSystem, corpusSourceAlias(sourceSystem)],
    excludeUriPrefixes: input.excludeUriPrefixes ?? [],
    ...(input.includeUriPrefixes?.length ? { includeUriPrefixes: input.includeUriPrefixes } : {}),
    ...(selectedVersions?.length ? { sourceVersionIds: selectedVersions } : {}),
    ...(input.afterSourceVersionId !== undefined ? { afterSourceVersionId: input.afterSourceVersionId } : {}),
    minByteLength: minArticleBytes, maxByteLength: maxArticleBytes,
    orderBySourceVersionId: true, excludeTrainingDerived: true, limit: sourcePageSize
  };
  const inventory = input.signal?.aborted ? null : await input.storage.evidence.countEvidenceBackedSourceVersions?.(query) ?? null;
  const reports: LanguageCorpusTrainingReport[] = [];
  const batchesFailed: StoredCorpusConstructionTrainingReport["batchesFailed"] = [];
  const sourcesSkipped: StoredCorpusConstructionTrainingReport["sourcesSkipped"] = [];
  let batchIndex = 0;
  let segmentationBatch: { index: number; selection: PreparedLanguageTrainingSegmentation } | undefined;
  let articlesTrained = 0;
  let bytesTrained = 0;
  let stoppedByHeapSafetyBound = false;
  let nextSourceVersionId = input.afterSourceVersionId ?? null;
  let exhausted = false;
  let stoppedByInterruption = Boolean(input.signal?.aborted);
  let sourcesEnumerated = 0;
  let sourcesConsidered = 0;
  let sourcesAttempted = 0;
  let storageFailure: StoredCorpusConstructionTrainingReport["storageFailure"] = null;
  let legacyBatchSourcesSkipped = 0;
  let bytesScheduled = 0;
  let currentBatchBytes = 0;
  const successfulBatches = new Set<number>();
  const qaEnabled = sourceSystem === CORPUS_SOURCE_SYSTEM_IDS.dialogue && !input.languageOnly;
  const qaPools = new Map<string, { rootUri: string; informationLabel: InformationLabel; authorship: string; sources: Array<{
    sourceUri: string; text: string; sourceVersionId: string; transcriptTurns: readonly TranscriptTurn[] }>; deferred: Array<{ sourceVersionId: string; reason: string }> }>();
  const contextualQa: NonNullable<StoredCorpusConstructionTrainingReport["contextualQa"]> = { reports: [], deferred: [] };
  let qaRetainedBytes = 0;
  // Pooled shard training (builder wiki lane): initial-learning wikipedia articles accumulate to the
  // ingestor's shard budget and commit as sub-shards, instead of publishing a profile, KN model,
  // pattern set and unit inventory per article. Evidence/graph acquisition stays per article.
  // Pooling is the production default for wikipedia initial learning in BOTH modes: a full compile
  // over a multi-source shard (source-family ranges keep per-source attribution) replaces the
  // per-article republication of the same profile/model/pattern state. Measured 2026-12-19 on one
  // 84-article / 550,241-byte block, full mode: per-article published 11,073 units, 1,920 patterns,
  // 84 profiles/KN models and grew the brain 85.8x for a 140.9x total; pooled published 562 units,
  // 123 patterns, 3 profiles/KN models, grew 13.2x for a 68.5x total, trained 5.8x faster, and
  // compiled the same construction/creative/discourse pattern families per shard. Per-article
  // training remains for lone sub-shard members, sources that already own a profile, and every
  // non-wikipedia lane.
  const pooledEnabled = sourceSystem === CORPUS_SOURCE_SYSTEM_IDS.wikipedia
    && !input.corpusSegmentation && !contextualQaOnly && !jointPool;
  const pooledShardChars = Math.max(1, Math.floor(input.pooledShardChars ?? DEFAULT_WIKIPEDIA_NGRAM_SHARD_CHARS));
  const pooledSubShardChars = Math.max(1, Math.floor(input.pooledSubShardChars ?? WIKIPEDIA_LANGUAGE_SUB_SHARD_TARGET_CHARS));
  let pooledQueue: QueuedPooledSource[] = [];
  let pooledQueueChars = 0;
  let pooledUnresolved = false;
  const pooledStats = { shardsTrained: 0, subShardsTrained: 0, articlesPooled: 0, pooledChars: 0 };
  let enumCursor = input.afterSourceVersionId ?? null;
  let enumerationExhausted = false;
  let scheduledBatchIndex = 0;
  let scheduledBatchBytes = 0;
  const resolveSource = (sourceId: string, byteLength: number): void => {
    nextSourceVersionId = sourceId;
    sourcesConsidered++;
    currentBatchBytes += byteLength;
    if (currentBatchBytes >= batchBytes) { batchIndex++; currentBatchBytes = 0; }
  };

  const trainSource = async (item: ReplaySource, sourceBatchIndex: number = batchIndex): Promise<void> => {
    if (!contextualQaOnly && segmentationBatch?.index !== sourceBatchIndex) segmentationBatch = {
      index: sourceBatchIndex, selection: await prepareLanguageTrainingSegmentationInput(input.storage, input.corpusSegmentation)
    };
    const initialLearning = item.profile === undefined;
    let trainingLabel: InformationLabel | undefined;
    try {
      const { transcriptArchive: _archive, ...metadata } = recordOf(item.source.metadata);
      const informationLabel = joinInformationLabels([
        ...(item.source.informationLabel ? [item.source.informationLabel] : []),
        ...(item.profile?.informationLabel ? [item.profile.informationLabel] : []),
        ...item.evidence.map(span => span.informationLabel!)
      ], { explicitMergeAuthority: false });
      trainingLabel = informationLabel;
      if (contextualQaOnly) {
        if (item.transcriptTurns) {
          qaRetainedBytes += item.transcriptRetainedBytes!;
          qaPool(item.source, informationLabel).sources.push({ sourceUri: item.source.canonicalUri,
            sourceVersionId: String(item.source.sourceVersionId), text: item.text, transcriptTurns: item.transcriptTurns });
        }
        return;
      }
      const prefix = input.includeUriPrefixes?.find(value => item.source.canonicalUri.startsWith(value)) ?? canonicalCorpusRoot(item.source.canonicalUri);
      let trainingInput: LanguageCorpusTrainingInput = {
        corpusSegmentation: input.corpusSegmentation,
        sourceInductionExecution: input.sourceInductionExecution,
        sourceInductionExecutionOwner: input.sourceInductionExecutionOwner,
        ...(segmentationBatch ? { preparedCorpusSegmentation: segmentationBatch.selection } : {}),
        storage: input.storage,
        sourceSystem,
        streamUri: typeof metadata.streamUri === "string" ? metadata.streamUri : item.source.canonicalUri,
        sourceUri: item.source.canonicalUri,
        sourceVersionId: item.source.sourceVersionId,
        evidence: item.evidence,
        profile: item.profile,
        text: item.text,
        ...(item.transcriptTurns ? { transcriptTurns: item.transcriptTurns } : {}),
        mediaType: item.source.mediaType,
        namespace: item.source.namespace,
        createdAt: item.source.observedAt,
        informationLabel,
        persistSource: false,
        persistProfile: initialLearning || Boolean(input.corpusSegmentation),
        skipNgramPersistence: !initialLearning && !input.languageOnly && !input.corpusSegmentation,
        skipNgramObservationPersistence: true,
        ...(input.languageOnly ? { languageOnly: true } : {}),
        ...(initialLearning || input.corpusSegmentation || input.languageOnly ? { ngramMaxOrder: input.ngramMaxOrder, ngramMaxCountersPerOrder: input.ngramMaxCountersPerOrder,
          ngramVocabularyLimit: input.ngramVocabularyLimit } : { ngramMaxOrder: 2, ngramMaxCountersPerOrder: 64, ngramVocabularyLimit: 4096 }),
        creativeEventCompiler: compiler,
        graphSnapshotSourceVersionIds: [String(item.source.sourceVersionId)],
        constructionPoolUriPrefix: prefix,
        corpusCheckpoint: {
          rootUri: `scce://stored-corpus-replay/${sourceSystem}/${LANGUAGE_CORPUS_TRAINING_RECIPE_ID}${initialLearning && !input.corpusSegmentation ? "/initial-language-learning" : ""}`,
          itemUri: item.source.canonicalUri,
          contentHash: String(item.source.contentHash),
          byteLength: item.source.byteLength
        },
        corpusMetadata: { ...metadata, lane: "stored-corpus-construction-replay", replayRecipeId: LANGUAGE_CORPUS_TRAINING_RECIPE_ID } as JsonValue
      };
      if (item.profile && !input.corpusSegmentation) {
        const initialInput: LanguageCorpusTrainingInput = { ...trainingInput, profile: undefined, persistProfile: true, skipNgramPersistence: false,
          ngramMaxOrder: input.ngramMaxOrder, ngramMaxCountersPerOrder: input.ngramMaxCountersPerOrder, ngramVocabularyLimit: input.ngramVocabularyLimit,
          corpusCheckpoint: { ...trainingInput.corpusCheckpoint!, rootUri: `${trainingInput.corpusCheckpoint!.rootUri}/initial-language-learning` } };
        const initialId = corpusCheckpointId(initialInput)!;
        // A completed initial learn keeps its exact declared phase and inputs on retry.
        // The canonical trainer below validates the entire checkpoint binding, including malformed/stale receipts.
        if (await input.storage.ingestion.get(initialId)) trainingInput = initialInput;
      }
      const report = await trainLanguageCorpusText(trainingInput);
      reports.push(report);
      articlesTrained++;
      bytesTrained += item.bytes;
      successfulBatches.add(sourceBatchIndex);
      if (qaEnabled && item.transcriptTurns) {
        qaRetainedBytes += item.transcriptRetainedBytes!;
        qaPool(item.source, informationLabel).sources.push({ sourceUri: item.source.canonicalUri,
          sourceVersionId: String(item.source.sourceVersionId), text: item.text, transcriptTurns: item.transcriptTurns });
      }
    } catch (error) {
      if (qaEnabled && item.transcriptTurns && trainingLabel) qaPool(item.source, trainingLabel).deferred.push({
        sourceVersionId: String(item.source.sourceVersionId), reason: "base_source_training_failed" });
      batchesFailed.push({ batchIndex: sourceBatchIndex, sourceVersionId: String(item.source.sourceVersionId), reason: errorText(error) });
      markStorageFailure(error, String(item.source.sourceVersionId));
    }
  };

  // Full-mode pooled checkpoints live under their own root: a language-only shard checkpoint must
  // never satisfy a full-mode replay (or the reverse) — the two compilations publish different
  // artifacts under the same shard identity, and replayPooledCovered validates recipe ids that do
  // not distinguish them. The shard URI/profile stay shared, so a full run upgrades the same shard.
  const pooledCheckpointRootUri = (): string =>
    `scce://stored-corpus-replay/${sourceSystem}/${LANGUAGE_CORPUS_TRAINING_RECIPE_ID}/initial-language-learning/pooled-shard.v1${input.languageOnly ? "" : "/full"}`;
  const pooledShardDigest = (members: readonly { sourceVersionId: string; contentHash: string; byteLength: number }[]): string =>
    createHasher().digestHex(canonicalStringify([...members]
      .sort((left, right) => left.sourceVersionId.localeCompare(right.sourceVersionId))));
  const pooledMemberReport = (shardReport: LanguageCorpusTrainingReport, member: QueuedPooledSource,
    shardUri: string, shardSourceVersionId: string, shardChars: number, memberIndex: number, memberCount: number,
    extraWarnings: readonly string[] = []): LanguageCorpusTrainingReport => {
    const metadata = recordOf(member.item.source.metadata);
    const first = memberIndex === 0;
    return {
      ...shardReport,
      streamUri: typeof metadata.streamUri === "string" ? metadata.streamUri : member.item.source.canonicalUri,
      originalSourceVersionId: member.sourceId,
      sourceVersionId: member.sourceId,
      artifacts: {
        languageProfileId: shardReport.artifacts.languageProfileId,
        evidenceIds: member.item.evidence.map(span => String(span.id)),
        ngramModelIds: [...shardReport.artifacts.ngramModelIds]
      },
      sourceContentHash: String(member.item.source.contentHash).replace(/^sha256_/u, ""),
      sourceByteLength: member.item.bytes,
      languageProfiles: 1,
      evidence: member.item.evidence.length,
      ngramObservations: 0,
      ngramModels: shardReport.ngramModels,
      languageUnits: first ? shardReport.languageUnits : 0,
      languagePatterns: first ? shardReport.languagePatterns : 0,
      semanticFrames: first ? shardReport.semanticFrames : 0,
      alignmentPromotionObservations: first ? shardReport.alignmentPromotionObservations : [],
      alignmentCalibrationObservations: first ? shardReport.alignmentCalibrationObservations : [],
      constructionCandidates: first ? shardReport.constructionCandidates : 0,
      languageConstructions: first ? shardReport.languageConstructions : 0,
      graphSurfaceAlignments: first ? shardReport.graphSurfaceAlignments : 0,
      rejectedLanguageConstructions: first ? shardReport.rejectedLanguageConstructions : 0,
      pooledShard: {
        schema: "scce.pooledStoredCorpusShard.v1",
        shardUri,
        shardSourceVersionId,
        memberCount,
        memberIndex,
        shardChars,
        shardLanguageUnits: shardReport.languageUnits,
        shardLanguagePatterns: shardReport.languagePatterns,
        shardSemanticFrames: shardReport.semanticFrames
      },
      warnings: [...new Set([...shardReport.warnings, ...extraWarnings])].sort()
    };
  };

  const trainPooledSubShard = async (group: readonly QueuedPooledSource[]): Promise<boolean> => {
    const firstBatch = group[0]!.batchIndex;
    if (segmentationBatch?.index !== firstBatch) segmentationBatch = {
      index: firstBatch, selection: await prepareLanguageTrainingSegmentationInput(input.storage, input.corpusSegmentation)
    };
    try {
      const parts: string[] = [];
      const ranges: Array<{ start: number; end: number; sourceVersionId: SourceVersion["sourceVersionId"]; sourceFamilyId: string }> = [];
      let offset = 0;
      for (const member of group) {
        if (parts.length) { parts.push("\n\n"); offset += 2; }
        ranges.push({ start: offset, end: offset + member.item.text.length,
          sourceVersionId: member.item.source.sourceVersionId,
          sourceFamilyId: evidenceSourceFamilyId(member.item.evidence[0]!) });
        parts.push(member.item.text);
        offset += member.item.text.length;
      }
      const text = parts.join("");
      const evidence = group.flatMap(member => member.item.evidence);
      const informationLabel = group[0]!.informationLabel;
      const shardDigest = pooledShardDigest(group.map(member => ({
        sourceVersionId: member.sourceId, contentHash: String(member.item.source.contentHash), byteLength: member.item.bytes
      })));
      const shardUri = `scce://stored-corpus-pooled-shard/wikipedia/${shardDigest}`;
      const hasher = createHasher();
      const ids = createIdFactory({ clock: createClock(), hasher, namespace: "stored-corpus-pooled-shard", deterministicReplay: true });
      const shardSourceVersionId = ids.sourceVersionId(`${shardUri}\u001f${text}`);
      const createdAt = group.reduce((max, member) => Math.max(max, member.item.source.observedAt), 0);
      const profile = {
        ...createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId: shardSourceVersionId, text, createdAt }),
        informationLabel
      };
      const profileBinding = preparePooledLanguageProfileBinding({ profile, text, sourceVersionId: shardSourceVersionId,
        parentSourceVersionIds: group.map(member => member.sourceId), evidence, sourceFamilyRanges: ranges, hasher });
      const languageAliases = [...new Set(group.flatMap(member => {
        const aliases = recordOf(member.item.source.metadata).languageAliases;
        return Array.isArray(aliases) ? aliases.filter((alias): alias is string => typeof alias === "string") : [];
      }))].sort();
      const shardReport = await trainLanguageCorpusText({
        sourceInductionExecution: input.sourceInductionExecution,
        sourceInductionExecutionOwner: input.sourceInductionExecutionOwner,
        ...(segmentationBatch ? { preparedCorpusSegmentation: segmentationBatch.selection } : {}),
        storage: input.storage,
        sourceSystem,
        streamUri: shardUri,
        sourceUri: shardUri,
        sourceVersionId: shardSourceVersionId,
        evidence,
        profile,
        profileBinding,
        sourceFamilyRanges: ranges,
        text,
        mediaType: group[0]!.item.source.mediaType,
        namespace: group[0]!.item.source.namespace,
        createdAt,
        informationLabel,
        ...(languageAliases.length ? { languageAliases } : {}),
        persistSource: false,
        persistProfile: true,
        skipNgramPersistence: false,
        skipNgramObservationPersistence: true,
        ...(input.languageOnly ? { languageOnly: true } : {}),
        ngramMaxOrder: input.ngramMaxOrder,
        ngramMaxCountersPerOrder: input.ngramMaxCountersPerOrder,
        ngramVocabularyLimit: input.ngramVocabularyLimit,
        creativeEventCompiler: compiler,
        graphSnapshotSourceVersionIds: group.map(member => member.sourceId),
        corpusCheckpoint: {
          rootUri: pooledCheckpointRootUri(),
          itemUri: shardUri,
          contentHash: shardDigest,
          byteLength: group.reduce((sum, member) => sum + member.item.bytes, 0)
        },
        // sourceVersionIds is stripped from per-row metadata by the trainer; it lives on the learned event.
        corpusMetadata: { lane: "stored-corpus-construction-replay", replayRecipeId: LANGUAGE_CORPUS_TRAINING_RECIPE_ID,
          pooledShard: { schema: "scce.pooledStoredCorpusShard.v1", shardUri, pages: group.length, chars: text.length },
          sourceVersionIds: group.map(member => member.sourceId) } as JsonValue
      });
      group.forEach((member, index) => {
        reports.push(pooledMemberReport(shardReport, member, shardUri, String(shardSourceVersionId), text.length, index, group.length));
        successfulBatches.add(member.batchIndex);
      });
      articlesTrained += group.length;
      bytesTrained += group.reduce((sum, member) => sum + member.item.bytes, 0);
      pooledStats.subShardsTrained++;
      pooledStats.articlesPooled += group.length;
      pooledStats.pooledChars += text.length;
      return true;
    } catch (error) {
      for (const member of group) batchesFailed.push({ batchIndex: member.batchIndex, sourceVersionId: member.sourceId, reason: errorText(error) });
      markStorageFailure(error, group[0]!.sourceId);
      return false;
    }
  };

  /**
   * An article already covered by a pooled profile (regrouped replay, crash after commit, changed
   * selection) must not retrain into a second shard: recover its per-article report from the durable
   * sub-shard checkpoint the profile's parents identify. Recipe or batch-recipe drift misses the
   * checkpoint and falls through to fresh pooled training, as a per-article replay would recompile.
   */
  const replayPooledCovered = async (item: ReplaySource, sourceBatchIndex: number, byteLength: number): Promise<boolean> => {
    const profile = item.pooledProfile;
    const ownership = profile?.pooledSourceBinding;
    if (!profile || !ownership || ownership.parents.length < 2) return false;
    try {
      if (segmentationBatch?.index !== sourceBatchIndex) segmentationBatch = {
        index: sourceBatchIndex, selection: await prepareLanguageTrainingSegmentationInput(input.storage, input.corpusSegmentation)
      };
      const parents = await input.storage.evidence.sourceVersionsForEvidence(ownership.evidence.map(row => row.id));
      const members = ownership.parents.map(parentId => parents.find(row => String(row.sourceVersionId) === parentId));
      if (members.some(member => !member)) return false;
      const shardDigest = pooledShardDigest(members.map(member => ({
        sourceVersionId: String(member!.sourceVersionId), contentHash: String(member!.contentHash), byteLength: member!.byteLength
      })));
      const shardUri = `scce://stored-corpus-pooled-shard/wikipedia/${shardDigest}`;
      const checkpointId = corpusCheckpointId({
        storage: input.storage, sourceSystem, streamUri: shardUri, text: "", evidence: item.evidence, persistSource: false,
        ...(segmentationBatch ? { preparedCorpusSegmentation: segmentationBatch.selection } : {}),
        corpusCheckpoint: { rootUri: pooledCheckpointRootUri(), itemUri: shardUri }
      })!;
      const checkpoint = await input.storage.ingestion.get(checkpointId);
      if (!checkpoint || checkpoint.status !== "complete") return false;
      const metadata = recordOf(checkpoint.metadata);
      const shardReport = metadata.report as unknown as LanguageCorpusTrainingReport | undefined;
      if (metadata.compilerRecipe !== LANGUAGE_CORPUS_TRAINING_RECIPE_ID
        || metadata.batchRecipe !== LANGUAGE_TRAINING_BATCH_RECIPE_ID
        || !shardReport || shardReport.schema !== "scce.languageCorpusTrainingReport.v1"
        || shardReport.artifacts?.languageProfileId !== profile.id
        || !(shardReport.ngramModels > 0)
        || !item.evidence.every(span => shardReport.artifacts.evidenceIds.includes(String(span.id)))) return false;
      const informationLabel = joinInformationLabels([
        ...(item.source.informationLabel ? [item.source.informationLabel] : []),
        ...item.evidence.map(span => span.informationLabel!)
      ], { explicitMergeAuthority: false });
      const member: QueuedPooledSource = { item, sourceId: String(item.source.sourceVersionId), byteLength,
        batchIndex: sourceBatchIndex, informationLabel, groupKey: "" };
      reports.push(pooledMemberReport(shardReport, member, shardUri, shardReport.sourceVersionId,
        shardReport.sourceByteLength, ownership.parents.indexOf(member.sourceId), ownership.parents.length,
        ["pooled_shard_replay"]));
      articlesTrained++;
      bytesTrained += item.bytes;
      successfulBatches.add(sourceBatchIndex);
      return true;
    } catch {
      return false;
    }
  };

  /**
   * Commit one accumulated shard as sequential sub-shards, each in its own trainer transaction with
   * its own checkpoint: a kill redoes at most one sub-shard, committed sub-shards replay from their
   * checkpoints, and the committed cursor only advances over resolved members. A lone member trains
   * through the ordinary per-article path, keeping its canonical compilation receipt.
   */
  const flushPooledQueue = async (): Promise<void> => {
    if (!pooledQueue.length) return;
    const members = pooledQueue;
    pooledQueue = [];
    pooledQueueChars = 0;
    const subShards = planWikipediaLanguageSubShards(members, member => member.item.text.length, pooledSubShardChars);
    let pooledSuccess = false;
    for (const group of subShards) {
      if (interrupted() || storageFailure) { pooledUnresolved = true; return; }
      if (group.length === 1) {
        await trainSource(group[0]!.item, group[0]!.batchIndex);
        if (storageFailure) { pooledUnresolved = true; return; }
        resolveSource(group[0]!.sourceId, group[0]!.byteLength);
        continue;
      }
      const trained = await trainPooledSubShard(group);
      if (storageFailure) { pooledUnresolved = true; return; }
      if (trained) pooledSuccess = true;
      for (const member of group) resolveSource(member.sourceId, member.byteLength);
    }
    if (pooledSuccess) pooledStats.shardsTrained++;
  };

  pages: while (true) {
    if (interrupted()) break;
    if (bytesScheduled >= maxTotalBytes || sourcesAttempted >= maxSourceAttempts) break;
    if (heapCheckpointMb !== undefined && heapMiB() >= heapCheckpointMb) { stoppedByHeapSafetyBound = true; break; }
    const versions = await list.call(input.storage.evidence, { ...query,
      ...(enumCursor !== null ? { afterSourceVersionId: enumCursor } : {}) });
    if (versions.length > sourcePageSize) throw new Error("storage replay page exceeded its requested bound");
    if (!versions.length) { enumerationExhausted = true; break; }
    sourcesEnumerated += versions.length;
    let previous = enumCursor;
    for (const version of versions) {
      if (interrupted()) break pages;
      const sourceId = String(version.sourceVersionId);
      if (previous !== null && Buffer.compare(Buffer.from(sourceId), Buffer.from(previous)) <= 0) throw new Error("storage replay page did not advance in source-version order");
      previous = sourceId;
      enumCursor = sourceId;
      if (bytesScheduled >= maxTotalBytes || sourcesAttempted >= maxSourceAttempts) break pages;
      if (heapCheckpointMb !== undefined && heapMiB() >= heapCheckpointMb) { stoppedByHeapSafetyBound = true; break pages; }
      const sourceBatchIndex = scheduledBatchIndex;
      scheduledBatchBytes += version.byteLength;
      if (scheduledBatchBytes >= batchBytes) { scheduledBatchIndex++; scheduledBatchBytes = 0; }
      if (sourceBatchIndex < startBatchIndex) {
        legacyBatchSourcesSkipped++;
        resolveSource(sourceId, version.byteLength);
        continue;
      }
      bytesScheduled += version.byteLength;
      sourcesAttempted++;
      const loaded = await loadSource(version, sourceBatchIndex);
      if (loaded === "interrupted") break pages;
      if (storageFailure) break pages;
      if (loaded === "resolved") { resolveSource(sourceId, version.byteLength); continue; }
      const item = loaded;
      if (pooledEnabled && !item.profile && !item.transcriptTurns) {
        if (item.pooledProfile && await replayPooledCovered(item, sourceBatchIndex, version.byteLength)) {
          resolveSource(sourceId, version.byteLength);
          continue;
        }
        let informationLabel: InformationLabel;
        try {
          informationLabel = joinInformationLabels([
            ...(item.source.informationLabel ? [item.source.informationLabel] : []),
            ...item.evidence.map(span => span.informationLabel!)
          ], { explicitMergeAuthority: false });
        } catch (error) {
          batchesFailed.push({ batchIndex: sourceBatchIndex, sourceVersionId: sourceId, reason: errorText(error) });
          if (markStorageFailure(error, sourceId)) break pages;
          resolveSource(sourceId, version.byteLength);
          continue;
        }
        const groupKey = canonicalStringify({ informationLabel, namespace: item.source.namespace, mediaType: item.source.mediaType });
        const addedChars = item.text.length + (pooledQueue.length ? 2 : 0);
        if (pooledQueue.length && (pooledQueue[0]!.groupKey !== groupKey || pooledQueueChars + addedChars > pooledShardChars)) {
          await flushPooledQueue();
          if (storageFailure || stoppedByInterruption) break pages;
        }
        pooledQueue.push({ item, sourceId, byteLength: version.byteLength, batchIndex: sourceBatchIndex, informationLabel, groupKey });
        pooledQueueChars += item.text.length + (pooledQueue.length > 1 ? 2 : 0);
        if (pooledQueueChars >= pooledShardChars) {
          await flushPooledQueue();
          if (storageFailure || stoppedByInterruption) break pages;
        }
        continue;
      }
      if (pooledQueue.length) {
        await flushPooledQueue();
        if (storageFailure || stoppedByInterruption) break pages;
      }
      await trainSource(item, sourceBatchIndex);
      if (storageFailure) break pages;
      resolveSource(sourceId, version.byteLength);
    }
    if (versions.length < sourcePageSize) { enumerationExhausted = true; break; }
  }
  // A bounded stop (budget, attempts, exhaustion) flushes the accumulated partial shard; a heap,
  // interruption or storage stop drops it untrained with the committed cursor retained before it,
  // so resume regroups the same pending articles deterministically.
  if (pooledQueue.length && !storageFailure && !stoppedByInterruption && !stoppedByHeapSafetyBound) {
    await flushPooledQueue();
  } else {
    if (pooledQueue.length) pooledUnresolved = true;
    pooledQueue = [];
    pooledQueueChars = 0;
  }
  exhausted = enumerationExhausted && !pooledUnresolved;
  if (inventory && sourcesConsidered >= inventory.eligibleSources && !pooledUnresolved) exhausted = true;
  const batchesTrained = successfulBatches.size;
  const nextBatchIndex = batchIndex + (exhausted && currentBatchBytes > 0 ? 1 : 0);
  // Publish compact, explicitly qualified cohorts before broad dialogue priors. This keeps one large
  // exploratory pool from monopolizing the bounded worker reservation and makes completion resumable.
  if (jointPool) {
    const retained = [...qaPools.values()].flatMap(pool => pool.sources.map(source => source.sourceVersionId)).sort();
    if (!exhausted || canonicalStringify(retained) !== canonicalStringify([...jointPool.sourceVersionIds].sort())
      || sourcesSkipped.length || batchesFailed.length || stoppedByHeapSafetyBound || stoppedByInterruption) {
      for (const pool of qaPools.values()) pool.deferred.push(...pool.sources.map(source => ({
        sourceVersionId: source.sourceVersionId, reason: "incomplete_declared_joint_pool"
      })));
    }
  }
  const orderedQaPools = [...qaPools.values()].sort((left, right) =>
    left.sources.reduce((sum, source) => sum + Buffer.byteLength(source.text, "utf8"), 0)
      - right.sources.reduce((sum, source) => sum + Buffer.byteLength(source.text, "utf8"), 0)
    || left.rootUri.localeCompare(right.rootUri));
  if (qaEnabled) for (const pool of orderedQaPools) {
    if (pool.deferred.length || storageFailure !== null || stoppedByInterruption) {
      contextualQa.deferred.push(...pool.deferred, ...pool.sources.map(source => ({ sourceVersionId: source.sourceVersionId, reason: "incomplete_owner_pool" })));
      continue;
    }
    if (pool.sources.length) {
      try { contextualQa.reports.push(await persistDialogueContextualQaComponent({ storage: input.storage, rootUri: pool.rootUri,
        informationLabel: pool.informationLabel, authorship: pool.authorship, sources: pool.sources,
        contextualQaExecution: input.contextualQaExecution, signal: input.signal, preserveExisting: Boolean(jointPool) }));
        await persistDialogueRequestEditComponent({ storage: input.storage, rootUri: pool.rootUri, informationLabel: pool.informationLabel,
          authorship: pool.authorship, sources: pool.sources }); }
      catch (error) {
        contextualQa.deferred.push(...pool.sources.map(source => ({ sourceVersionId: source.sourceVersionId, reason: errorText(error) })));
        if (markStorageFailure(error, pool.sources[0]!.sourceVersionId)) batchesFailed.push({ batchIndex,
          sourceVersionId: pool.sources[0]!.sourceVersionId, reason: errorText(error) });
      }
    }
  }
  const selectedSourceVersionIds = [...new Set(input.sourceVersionIds ?? [])].sort();
  const completedSourceVersionIds = reports.map(report => report.sourceVersionId).sort();
  const languageTrainingComplete = selectedSourceVersionIds.length > 0 && input.afterSourceVersionId === undefined
    && startBatchIndex === 0 && exhausted && !stoppedByHeapSafetyBound && !storageFailure && !stoppedByInterruption
    && batchesFailed.length === 0 && sourcesSkipped.length === 0
    && canonicalStringify(selectedSourceVersionIds) === canonicalStringify(completedSourceVersionIds)
    && reports.every(report => report.languageProfiles > 0 && report.ngramModels > 0 && report.evidence > 0
      && report.artifacts.languageProfileId && report.artifacts.ngramModelIds.length > 0 && report.artifacts.evidenceIds.length > 0);
  const result: StoredCorpusConstructionTrainingReport = { schema: "scce.storedCorpusConstructionTrainReport.v1", sourceSystem, recipeId: LANGUAGE_CORPUS_TRAINING_RECIPE_ID,
    startBatchIndex, startSourceVersionId: input.afterSourceVersionId ?? null, nextSourceVersionId, exhausted, sourcePageSize,
    sourcesEnumerated, sourcesConsidered, sourcesAttempted, maxSourceAttempts, legacyBatchSourcesSkipped, bytesScheduled, inventory, inventoryScope: "after_start_cursor",
    eligibleSourcesRemaining: inventory ? Math.max(0, inventory.eligibleSources - sourcesConsidered) : null,
    articleBounds: { minBytes: minArticleBytes, maxBytes: maxArticleBytes },
    batchesTrained, articlesTrained, bytesTrained, nextBatchIndex, stoppedByHeapSafetyBound,
    heapMiBAtExit: heapMiB(), stoppedByStorageFailure: storageFailure !== null, stoppedByInterruption, storageFailure, batchesFailed, sourcesSkipped, reports,
    selection: { schema: "scce.storedCorpusSourceSelection.v1", selectedSourceVersionIds, completedSourceVersionIds, languageTrainingComplete },
    ...(pooledEnabled ? { pooledShards: pooledStats } : {}),
    ...(qaEnabled ? { contextualQa } : {}) };
  const sourceBrainBuild = languageTrainingComplete ? await input.onSourceBrainTrainingComplete?.(result) : undefined;
  if (sourceBrainBuild) result.sourceBrainBuild = "lifecycle" in sourceBrainBuild ? sourceBrainBuildReceipt(sourceBrainBuild) : sourceBrainBuild;
  return result;

  function qaPool(source: SourceVersion, informationLabel: InformationLabel) {
    const prefix = jointPool?.rootUri ?? storedContextualQaPoolRoot(source, input.includeUriPrefixes);
    const authorship = recordOf(source.metadata).authorship;
    const key = canonicalStringify({ prefix, informationLabel, authorship });
    let pool = qaPools.get(key);
    if (!pool) { pool = { rootUri: `scce://stored-dialogue-qa/${createHasher().digestHex(key)}`, informationLabel,
      authorship: typeof authorship === "string" ? authorship : "unmeasured", sources: [], deferred: [] }; qaPools.set(key, pool); }
    return pool;
  }

  function interrupted(): boolean {
    if (input.signal?.aborted) stoppedByInterruption = true;
    return stoppedByInterruption;
  }

  async function loadSource(version: Awaited<ReturnType<NonNullable<typeof list>>>[number], sourceBatchIndex: number): Promise<ReplaySource | "resolved" | "interrupted"> {
    try {
      const found = await input.storage.evidence.searchEvidence({ sourceVersionId: version.sourceVersionId, status: "promoted", limit: 4096 });
      if (interrupted()) return "interrupted";
      const evidence = found.map(row => row.span).filter(span => String(span.sourceVersionId) === String(version.sourceVersionId) && span.status === "promoted")
        .sort((left, right) => left.charStart - right.charStart || String(left.id).localeCompare(String(right.id)));
      if (!evidence.length || evidence.some(span => !span.informationLabel)) throw new Error("promoted source evidence or information label is missing");
      if (version.promotedSpanCount > evidence.length) throw new Error("source evidence exceeds bounded replay read");
      const sources = await input.storage.evidence.sourceVersionsForEvidence(evidence.map(span => span.id));
      if (interrupted()) return "interrupted";
      const source = sources.find(row => String(row.sourceVersionId) === String(version.sourceVersionId));
      if (!source) throw new Error("original source version is missing");
      const metadata = recordOf(source.metadata);
      if (source.canonicalUri.startsWith("scce://construction-training/") || source.canonicalUri.startsWith("scce://construction-probe/")
        || metadata.derivation === "construction_training" || metadata.derivation === "construction_probe" || metadata.sourceKind === "construction_probe"
        || metadata.lane === "stored-corpus-construction-training" || metadata.sourceClass === "generated"
        || recordOf(metadata.sourceAdmission ?? null).sourceClass === "generated") {
        sourcesSkipped.push({ sourceVersionId: String(version.sourceVersionId), reason: "derived_training_source" });
        return "resolved";
      }
      const declaredSystem = metadata.sourceSystemId ?? metadata.sourceSystem;
      if (typeof declaredSystem !== "string" || canonicalCorpusSourceSystemId(declaredSystem) !== sourceSystem) {
        sourcesSkipped.push({ sourceVersionId: String(version.sourceVersionId), reason: "different_or_undeclared_source_system" });
        return "resolved";
      }
      const profiles = await input.storage.model.listLanguageProfiles({ sourceVersionIds: [source.sourceVersionId], limit: 4096 });
      if (interrupted()) return "interrupted";
      const profile = profiles.filter(row => String(row.sourceVersionId) === String(source.sourceVersionId))
        .sort((left, right) => (right.updatedAt ?? right.createdAt) - (left.updatedAt ?? left.createdAt) || left.id.localeCompare(right.id))[0];
      const pooledProfile = profile ? undefined : profiles
        .filter(row => row.pooledSourceBinding?.parents.includes(String(source.sourceVersionId)))
        .sort((left, right) => (right.updatedAt ?? right.createdAt) - (left.updatedAt ?? left.createdAt) || left.id.localeCompare(right.id))[0];
      if (String(source.contentHash) !== String(version.contentHash) || source.byteLength !== version.byteLength) throw new Error("source content ownership changed during replay");
      const bytes = await input.storage.blobs.get(source.contentHash);
      if (interrupted()) return "interrupted";
      const text = Buffer.from(bytes).toString("utf8");
      const points = [...text];
      if (bytes.byteLength !== source.byteLength || evidence.some(span => points.slice(span.charStart, span.charEnd).join("") !== span.text)) throw new Error("stored source/evidence coordinates do not match");
      if (!text.trim()) throw new Error("stored source is empty");
      let transcriptTurns: readonly TranscriptTurn[] | undefined;
      let transcriptRetainedBytes: number | undefined;
      if (qaEnabled) {
        const informationLabel = joinInformationLabels([...(source.informationLabel ? [source.informationLabel] : []),
          ...(profile?.informationLabel ? [profile.informationLabel] : []), ...evidence.map(span => span.informationLabel!)], { explicitMergeAuthority: false });
        try { transcriptTurns = await readSourceTranscriptArchive(input.storage, source, text,
          { maxExpandedSurfaceBytes: Math.max(0, maxTotalBytes - qaRetainedBytes - bytes.byteLength) }); }
        catch (error) { qaPool(source, informationLabel).deferred.push({ sourceVersionId: String(source.sourceVersionId), reason: errorText(error) }); throw error; }
        if (!transcriptTurns && metadata.transcriptSchema === "scce.dialogue_transcript.v1") {
          qaPool(source, informationLabel).deferred.push({ sourceVersionId: String(source.sourceVersionId), reason: "transcript_annotations_unavailable" });
          sourcesSkipped.push({ sourceVersionId: String(source.sourceVersionId), reason: "transcript_annotations_unavailable" });
          return "resolved";
        }
        if (transcriptTurns) transcriptRetainedBytes = bytes.byteLength + Number(recordOf(metadata.transcriptArchive ?? null).archiveByteLength)
          + transcriptTurns.reduce((total, turn) => total + Buffer.byteLength(turn.surface, "utf8")
            + (turn.supportingSourceRanges ?? []).reduce((total, range) => total + Buffer.byteLength(range.surface, "utf8"), 0), 0);
      }
      return { source, profile, ...(pooledProfile ? { pooledProfile } : {}), evidence, text, bytes: bytes.byteLength,
        ...(transcriptTurns ? { transcriptTurns, transcriptRetainedBytes } : {}) };
    } catch (error) {
      if (markStorageFailure(error, String(version.sourceVersionId))) batchesFailed.push({ batchIndex: sourceBatchIndex, sourceVersionId: String(version.sourceVersionId), reason: errorText(error) });
      else sourcesSkipped.push({ sourceVersionId: String(version.sourceVersionId), reason: errorText(error) });
      return "resolved";
    }
  }

  function markStorageFailure(error: unknown, sourceVersionId: string): boolean {
    const visited = new Set<unknown>();
    for (let cause = error; cause && typeof cause === "object" && !visited.has(cause); cause = (cause as { cause?: unknown }).cause) {
      visited.add(cause);
      const code = (cause as { code?: unknown }).code;
      if (typeof code === "string" && (/^(?:08|42|3F)/u.test(code) || ["57P01", "57P02", "57P03"].includes(code))) {
        storageFailure = { code, reason: errorText(error), sourceVersionId };
        return true;
      }
    }
    return false;
  }

}

function recordOf(value: JsonValue): Record<string, JsonValue> { return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {}; }
function canonicalCorpusRoot(uri: string): string { try { return new URL(".", uri).href; } catch { return uri; } }
/** Preserve an explicitly laid-out transcript cohort; broad dialogue shards without a cohort declaration still learn together. */
export function storedContextualQaPoolRoot(source: Pick<SourceVersion, "canonicalUri" | "metadata">,
  includeUriPrefixes?: readonly string[]): string {
  const metadata = recordOf(source.metadata), sourceMetadata = recordOf(metadata.sourceMetadata ?? null);
  if (metadata.transcriptSchema === "scce.dialogue_transcript.v1"
    && typeof sourceMetadata.layout === "string" && sourceMetadata.layout.length > 0) return source.canonicalUri;
  return includeUriPrefixes?.find(value => source.canonicalUri.startsWith(value)) ?? canonicalCorpusRoot(source.canonicalUri);
}
function errorText(error: unknown): string { return error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200); }
function heapMiB(): number { return Math.round(process.memoryUsage().heapUsed / (1024 * 1024)); }
