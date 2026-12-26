// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { getFixtureLanguagePatternProjection, replaceFixtureLanguagePatternProjection } from "../../../kernel/src/__tests__/language-pattern-projection-fixture.js";
import { describe, expect, it } from "vitest";
import { trainStoredCorpusConstructions } from "../stored-corpus-construction-training.js";
import { blobContentHash } from "../postgres.js";
import type {
  EvidenceSpan, IngestionCheckpoint, JsonValue, LanguagePatternRecord, LanguageProfile,
  LanguageUnitRecord, NgramModelRecord, ScceEvent, ScceStorage, SemanticFrameRecord, SourceVersion
} from "@scce/kernel";

const LABEL = {
  tenantId: "scce.public.corpus", principals: [], compartments: [],
  exportClass: "public" as const, mergePolicy: "same_owner" as const
};

function articleText(subject: string): string {
  const sentence = `The ${subject} is a subject with real prose about rivers, harbours and the people who study them carefully. `;
  return sentence.repeat(48);
}

interface State {
  events: ScceEvent[]; sourceVersions: SourceVersion[]; evidence: EvidenceSpan[];
  blobs: Map<string, Uint8Array>; profiles: LanguageProfile[]; patterns: LanguagePatternRecord[];
  models: NgramModelRecord[]; units: LanguageUnitRecord[]; frames: SemanticFrameRecord[];
  checkpoints: Map<string, IngestionCheckpoint>;
  graphNodes: unknown[]; graphEdges: unknown[]; graphHyperedges: unknown[];
}

function fixture(subjects: string[]): { storage: ScceStorage; state: State; ids: string[] } {
  const state: State = { events: [], sourceVersions: [], evidence: [], blobs: new Map(), profiles: [],
    patterns: [], models: [], units: [], frames: [], checkpoints: new Map(),
    graphNodes: [], graphEdges: [], graphHyperedges: [] };
  const ids: string[] = [];
  subjects.forEach((subject, index) => {
    const text = articleText(subject);
    const bytes = Buffer.from(text, "utf8");
    const sourceId = `source.wiki-${index + 1}` as SourceVersion["sourceId"];
    const sourceVersionId = `sv-${String(index + 1).padStart(2, "0")}` as SourceVersion["sourceVersionId"];
    ids.push(String(sourceVersionId));
    const uri = `https://simple.wikipedia.org/wiki/${subject}`;
    state.sourceVersions.push({
      sourceId, sourceVersionId, namespace: "wikipedia-simplewiki", canonicalUri: uri,
      contentHash: blobContentHash(bytes) as SourceVersion["contentHash"], byteLength: bytes.byteLength,
      mediaType: "text/plain", observedAt: 1700000000000 + index, sourceTrust: {} as never,
      informationLabel: LABEL, metadata: { sourceSystem: "wikipedia", title: subject, streamUri: uri }
    });
    state.evidence.push({
      id: `evidence.wiki-${index + 1}` as EvidenceSpan["id"], sourceId, sourceVersionId,
      chunkId: `chunk.wiki-${index + 1}` as EvidenceSpan["chunkId"],
      contentHash: blobContentHash(bytes) as EvidenceSpan["contentHash"], mediaType: "text/plain",
      byteStart: 0, byteEnd: bytes.byteLength, charStart: 0, charEnd: [...text].length,
      text, textPreview: text.slice(0, 120), languageHints: {}, scriptHints: {},
      trustVector: { sourceSystem: "wikipedia", forceClass: "direct_evidence" },
      provenance: { sourceSystem: "wikipedia", sourceKind: "wikimedia_dump", forceClass: "direct_evidence", title: subject },
      features: [`sym:${subject.toLowerCase()}`], status: "promoted", alpha: 0.9,
      observedAt: 1700000000000 + index, informationLabel: LABEL
    });
    state.blobs.set(blobContentHash(bytes), new Uint8Array(bytes));
  });
  const put = <T extends { id: string }>(rows: T[], row: T) => {
    const index = rows.findIndex(existing => existing.id === row.id);
    if (index < 0) rows.push(row); else rows[index] = row;
  };
  const storage = {
    events: {
      append: async (event: ScceEvent) => { state.events.push(event); },
      appendBatch: async (events: ScceEvent[]) => { state.events.push(...events); },
      readEpisode: async () => state.events, readRange: async () => state.events,
      latestLedgerHash: async () => state.events.at(-1)?.hash ?? ""
    },
    evidence: {
      putSourceVersion: async (source: SourceVersion) => { state.sourceVersions.push(source); },
      putEvidenceSpan: async (span: EvidenceSpan) => { state.evidence.push(span); },
      putEvidenceSpans: async (spans: readonly EvidenceSpan[]) => { state.evidence.push(...spans); },
      getEvidenceBatch: async (evidenceIds: EvidenceSpan["id"][]) => state.evidence.filter(span => evidenceIds.includes(span.id)),
      searchEvidence: async (query: { sourceVersionId?: string; status?: string; limit?: number }) => state.evidence
        .filter(span => (!query.sourceVersionId || String(span.sourceVersionId) === query.sourceVersionId)
          && (!query.status || span.status === query.status))
        .slice(0, query.limit).map(span => ({ span, score: span.alpha, reason: "exact source owner" })),
      sourceVersionsForEvidence: async (evidenceIds: EvidenceSpan["id"][]) => {
        const versions = new Set(state.evidence.filter(span => evidenceIds.includes(span.id)).map(span => span.sourceVersionId));
        return state.sourceVersions.filter(source => versions.has(source.sourceVersionId));
      },
      countEvidenceBackedSourceVersions: async (query: Record<string, unknown> = {}) => ({
        eligibleSources: state.sourceVersions.filter(source => {
          const id = String(source.sourceVersionId);
          return (!query.afterSourceVersionId || Buffer.compare(Buffer.from(id), Buffer.from(String(query.afterSourceVersionId))) > 0)
            && (!(query.sourceVersionIds as string[] | undefined)?.length || (query.sourceVersionIds as string[]).includes(id));
        }).length,
        eligibleBytes: 0
      }),
      listEvidenceBackedSourceVersions: async (query: Record<string, unknown> = {}) => state.sourceVersions
        .filter(source => {
          const id = String(source.sourceVersionId);
          return (!query.afterSourceVersionId || Buffer.compare(Buffer.from(id), Buffer.from(String(query.afterSourceVersionId))) > 0)
            && (!(query.sourceVersionIds as string[] | undefined)?.length || (query.sourceVersionIds as string[]).includes(id))
            && (query.minByteLength === undefined || source.byteLength >= Number(query.minByteLength))
            && (query.maxByteLength === undefined || source.byteLength <= Number(query.maxByteLength));
        })
        .sort((left, right) => Buffer.compare(Buffer.from(String(left.sourceVersionId)), Buffer.from(String(right.sourceVersionId))))
        .slice(0, Number(query.limit ?? 128))
        .map(source => ({ sourceVersionId: source.sourceVersionId, contentHash: source.contentHash,
          byteLength: source.byteLength, canonicalUri: source.canonicalUri,
          promotedSpanCount: state.evidence.filter(span => span.sourceVersionId === source.sourceVersionId && span.status === "promoted").length }))
    },
    blobs: {
      put: async (bytes: Uint8Array) => { const hash = blobContentHash(bytes); state.blobs.set(hash, new Uint8Array(bytes)); return hash; },
      get: async (hash: string) => {
        const found = state.blobs.get(hash);
        if (!found) throw new Error(`no blob ${hash}`);
        return new Uint8Array(found);
      },
      exists: async (hash: string) => state.blobs.has(hash)
    },
    quarantine: { put: async () => undefined, get: async () => null, list: async () => [], decide: async () => undefined },
    model: {
      readModel: async () => ({ languageProfiles: state.profiles, latentConcepts: [], learnedProgramPatterns: [], learningGoals: [], trainingSteps: 0 }),
      writeModel: async () => undefined,
      putLanguageProfile: async (profile: LanguageProfile) => { put(state.profiles, profile); },
      // Mirrors the Postgres query: a pooled profile is returned for every parent article.
      listLanguageProfiles: async (query?: number | { sourceVersionIds?: readonly string[]; limit: number }) => state.profiles
        .filter(profile => typeof query === "number" || !query?.sourceVersionIds?.length
          || query.sourceVersionIds.includes(String(profile.sourceVersionId))
          || profile.pooledSourceBinding?.parents.some(parent => query.sourceVersionIds!.includes(parent)))
        .slice(0, typeof query === "number" ? query : query?.limit)
    },
    languageMemory: {
      putNgramObservation: async () => undefined,
      putNgramObservationsBatch: async () => undefined,
      putNgramModel: async (row: NgramModelRecord) => { put(state.models, row); },
      putNgramModels: async (rows: readonly NgramModelRecord[]) => { for (const row of rows) put(state.models, row); },
      putLanguageUnit: async (row: LanguageUnitRecord) => { put(state.units, row); },
      putLanguageUnits: async (rows: readonly LanguageUnitRecord[]) => { for (const row of rows) put(state.units, row); },
      getLanguagePatternProjection: getFixtureLanguagePatternProjection,
      replaceLanguagePatternProjection: replaceFixtureLanguagePatternProjection,
      putLanguagePattern: async (row: LanguagePatternRecord) => { put(state.patterns, row); },
      putLanguagePatterns: async (rows: readonly LanguagePatternRecord[]) => { for (const row of rows) put(state.patterns, row); },
      putSemanticFrame: async (row: SemanticFrameRecord) => { put(state.frames, row); },
      putSemanticFrames: async (rows: readonly SemanticFrameRecord[]) => { for (const row of rows) put(state.frames, row); },
      putTranslationAlignment: async () => undefined,
      listNgramModels: async () => state.models,
      listNgramObservations: async () => [],
      listLanguageUnits: async () => state.units,
      listLanguagePatterns: async () => state.patterns,
      listSemanticFrames: async () => state.frames,
      listTranslationAlignments: async () => []
    },
    ingestion: {
      put: async (checkpoint: IngestionCheckpoint) => { state.checkpoints.set(checkpoint.id, structuredClone(checkpoint)); },
      get: async (id: string) => state.checkpoints.get(id) ?? null,
      list: async () => [...state.checkpoints.values()]
    },
    graph: {
      getSlice: async (query: unknown) => ({ nodes: [], edges: [], hyperedges: [], bounded: true, query }),
      // Full-mode training persists its source projection through the graph store; the language-only
      // lane never calls these, which is why the stub originally omitted them.
      upsertNode: async (node: unknown) => { state.graphNodes.push(node); },
      upsertNodes: async (nodes: readonly unknown[]) => { state.graphNodes.push(...nodes); },
      upsertEdge: async (edge: unknown) => { state.graphEdges.push(edge); },
      upsertEdges: async (edges: readonly unknown[]) => { state.graphEdges.push(...edges); },
      upsertHyperedge: async (hyperedge: unknown) => { state.graphHyperedges.push(hyperedge); },
      upsertHyperedges: async (hyperedges: readonly unknown[]) => { state.graphHyperedges.push(...hyperedges); }
    },
    init: async () => undefined,
    transaction: async <T>(fn: () => Promise<T>) => fn(),
    migrate: async () => undefined,
    verify: async () => ({ ok: true, tables: [], errors: [] }),
    stats: async () => ({}),
    close: async () => undefined
  } as unknown as ScceStorage;
  return { storage, state, ids };
}

const SUBJECTS = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"];
const options = (storage: ScceStorage, ids: string[]) => ({
  storage, sourceSystem: "wikipedia", languageOnly: true, sourceVersionIds: ids,
  minArticleBytes: 0, maxArticleBytes: 2_000_000, maxTotalBytes: 16 * 1024 * 1024,
  maxSourceAttempts: ids.length, sourcePageSize: ids.length, batchBytes: 1024 * 1024,
  ngramMaxOrder: 4, ngramMaxCountersPerOrder: 12000, ngramVocabularyLimit: 24000,
  // Two articles per durable sub-shard commit on this fixture.
  pooledSubShardChars: 12_000
});
// Full stored-corpus replay: no languageOnly flag and no explicit shard budget. Pooling must
// engage anyway — it is the production default for wikipedia initial learning in both modes.
const fullOptions = (storage: ScceStorage, ids: string[]) => {
  const { languageOnly: _languageOnly, ...rest } = options(storage, ids);
  return rest;
};

describe("stored-corpus pooled shard training", () => {
  it("trains acquired articles as pooled sub-shards with per-article reports", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    const evidenceBefore = structuredClone(state.evidence);
    const sourcesBefore = structuredClone(state.sourceVersions);
    const report = await trainStoredCorpusConstructions(options(storage, ids));

    expect(report.batchesFailed).toEqual([]);
    expect(report.sourcesSkipped).toEqual([]);
    expect(report.articlesTrained).toBe(6);
    expect(report.exhausted).toBe(true);
    expect(report.selection?.languageTrainingComplete).toBe(true);
    expect(report.pooledShards).toMatchObject({ shardsTrained: 1, subShardsTrained: 3, articlesPooled: 6 });
    // One profile and one KN model per sub-shard, not per article.
    expect(state.profiles).toHaveLength(3);
    expect(state.models).toHaveLength(3);
    const parents = state.profiles.flatMap(profile => profile.pooledSourceBinding?.parents ?? []);
    expect([...parents].sort()).toEqual([...ids].sort());
    // Reports stay per article: own identity, own evidence, shared sub-shard artifacts.
    expect(report.reports.map(row => row.sourceVersionId)).toEqual(ids);
    for (const row of report.reports) {
      expect(row.pooledShard?.memberCount).toBe(2);
      expect(row.artifacts.evidenceIds).toHaveLength(1);
      expect(row.evidence).toBe(1);
      expect(row.languageProfiles).toBe(1);
      expect(row.ngramModels).toBe(row.artifacts.ngramModelIds.length);
      expect(row.ngramModels).toBeGreaterThan(0);
      expect(row.streamUri).toContain("simple.wikipedia.org/wiki/");
      const profile = state.profiles.find(candidate => candidate.id === row.artifacts.languageProfileId);
      expect(profile?.pooledSourceBinding?.parents).toContain(row.sourceVersionId);
    }
    expect(new Set(report.reports.map(row => row.artifacts.languageProfileId)).size).toBe(3);
    // Shard totals allocated once, so report sums match the persisted inventories.
    expect(report.reports.reduce((sum, row) => sum + row.languageUnits, 0)).toBe(state.units.length);
    expect(report.reports.reduce((sum, row) => sum + row.languagePatterns, 0)).toBe(state.patterns.length);
    // Per-article evidence and source versions are untouched by pooled training.
    expect(state.evidence).toEqual(evidenceBefore);
    expect(state.sourceVersions).toEqual(sourcesBefore);
  });

  it("replays pooled articles from their sub-shard checkpoint, even regrouped", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    await trainStoredCorpusConstructions(options(storage, ids));
    const counts = { profiles: state.profiles.length, models: state.models.length,
      units: state.units.length, patterns: state.patterns.length, frames: state.frames.length };

    const replay = await trainStoredCorpusConstructions(options(storage, ids));
    expect(replay.articlesTrained).toBe(6);
    expect(replay.batchesFailed).toEqual([]);
    expect(replay.reports.every(row => row.warnings.includes("pooled_shard_replay"))).toBe(true);
    expect({ profiles: state.profiles.length, models: state.models.length,
      units: state.units.length, patterns: state.patterns.length, frames: state.frames.length }).toEqual(counts);

    // A different selection regroups the same articles; pooled coverage still prevents retraining.
    const subset = [ids[0]!, ids[2]!, ids[5]!];
    const regrouped = await trainStoredCorpusConstructions(options(storage, subset));
    expect(regrouped.articlesTrained).toBe(3);
    expect(regrouped.reports.map(row => row.sourceVersionId)).toEqual(subset);
    expect(state.profiles).toHaveLength(counts.profiles);
    expect(state.units).toHaveLength(counts.units);
  });

  it("keeps a lone article on the ordinary per-article path", async () => {
    const { storage, state, ids } = fixture(["Alpha"]);
    const report = await trainStoredCorpusConstructions(options(storage, ids));
    expect(report.articlesTrained).toBe(1);
    expect(report.pooledShards).toMatchObject({ shardsTrained: 0, subShardsTrained: 0, articlesPooled: 0 });
    expect(state.profiles).toHaveLength(1);
    expect(state.profiles[0]?.pooledSourceBinding).toBeUndefined();
    expect(String(state.profiles[0]?.sourceVersionId)).toBe(ids[0]);
    expect(report.reports[0]?.pooledShard).toBeUndefined();
  });

  it("pools full-mode replay by default, under full-mode checkpoint roots", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    const report = await trainStoredCorpusConstructions(fullOptions(storage, ids));

    expect(report.batchesFailed).toEqual([]);
    expect(report.sourcesSkipped).toEqual([]);
    expect(report.articlesTrained).toBe(6);
    expect(report.exhausted).toBe(true);
    expect(report.pooledShards).toMatchObject({ shardsTrained: 1, subShardsTrained: 3, articlesPooled: 6 });
    // Same republication collapse as the language-only lane: one profile/KN model per sub-shard.
    expect(state.profiles).toHaveLength(3);
    expect(state.models).toHaveLength(3);
    const parents = state.profiles.flatMap(profile => profile.pooledSourceBinding?.parents ?? []);
    expect([...parents].sort()).toEqual([...ids].sort());
    for (const row of report.reports) {
      expect(row.pooledShard?.memberCount).toBe(2);
      expect(row.artifacts.evidenceIds).toHaveLength(1);
    }
    expect(report.reports.reduce((sum, row) => sum + row.languageUnits, 0)).toBe(state.units.length);
    expect(report.reports.reduce((sum, row) => sum + row.languagePatterns, 0)).toBe(state.patterns.length);
    // The full compile really ran (not a language-only pass in disguise): it persisted its source
    // projection through the graph store, which the language-only lane never touches.
    expect(state.graphNodes.length).toBeGreaterThan(0);
    // Full-mode pooled checkpoints live under the /full root so a language-only shard checkpoint
    // can never satisfy a full-mode replay (or the reverse).
    const pooledRoots = [...state.checkpoints.values()].map(row => row.rootUri).filter(uri => uri.includes("pooled-shard"));
    expect(pooledRoots.length).toBeGreaterThan(0);
    expect(pooledRoots.every(uri => uri.endsWith("pooled-shard.v1/full"))).toBe(true);
  });

  it("never recovers a pooled replay across the language-only/full checkpoint boundary", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    await trainStoredCorpusConstructions(options(storage, ids));
    const languageRoots = [...state.checkpoints.values()].map(row => row.rootUri).filter(uri => uri.includes("pooled-shard"));
    expect(languageRoots.every(uri => uri.endsWith("pooled-shard.v1"))).toBe(true);

    // Same articles, full mode: the language-only checkpoints must not be read as full compiles.
    const full = await trainStoredCorpusConstructions(fullOptions(storage, ids));
    expect(full.articlesTrained).toBe(6);
    expect(full.batchesFailed).toEqual([]);
    expect(full.reports.every(row => !row.warnings.includes("pooled_shard_replay"))).toBe(true);
    const fullRoots = [...state.checkpoints.values()].map(row => row.rootUri)
      .filter(uri => uri.includes("pooled-shard") && uri.endsWith("/full"));
    expect(fullRoots.length).toBeGreaterThan(0);

    // A second full run DOES recover its own mode's checkpoints.
    const fullReplay = await trainStoredCorpusConstructions(fullOptions(storage, ids));
    expect(fullReplay.articlesTrained).toBe(6);
    expect(fullReplay.reports.every(row => row.warnings.includes("pooled_shard_replay"))).toBe(true);

    // Reverse direction on a fresh brain: full first, then language-only must retrain, because only
    // /full checkpoints exist and the language-only root does not see them.
    const fresh = fixture(SUBJECTS);
    await trainStoredCorpusConstructions(fullOptions(fresh.storage, fresh.ids));
    const language = await trainStoredCorpusConstructions(options(fresh.storage, fresh.ids));
    expect(language.articlesTrained).toBe(6);
    expect(language.batchesFailed).toEqual([]);
    expect(language.reports.every(row => !row.warnings.includes("pooled_shard_replay"))).toBe(true);
  });

  it("honours the shard accumulation budget in full mode", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    // One fixture article is ~5.7k chars; a 12k budget flushes the queue roughly every two
    // articles, producing several shards instead of one.
    const report = await trainStoredCorpusConstructions({ ...fullOptions(storage, ids), pooledShardChars: 12_000 });
    expect(report.batchesFailed).toEqual([]);
    expect(report.articlesTrained).toBe(6);
    expect(report.pooledShards?.articlesPooled).toBe(6);
    expect(report.pooledShards?.shardsTrained).toBeGreaterThan(1);
    expect(state.profiles.length).toBeGreaterThan(1);
    const parents = state.profiles.flatMap(profile => profile.pooledSourceBinding?.parents ?? []);
    expect([...parents].sort()).toEqual([...ids].sort());
  });

  it("keeps a lone article on the ordinary per-article path in full mode", async () => {
    const { storage, state, ids } = fixture(["Alpha"]);
    const report = await trainStoredCorpusConstructions(fullOptions(storage, ids));
    expect(report.articlesTrained).toBe(1);
    expect(report.pooledShards).toMatchObject({ shardsTrained: 0, subShardsTrained: 0, articlesPooled: 0 });
    expect(state.profiles).toHaveLength(1);
    expect(state.profiles[0]?.pooledSourceBinding).toBeUndefined();
    expect(report.reports[0]?.pooledShard).toBeUndefined();
  });

  it("trains nothing when the selection matches no stored source, in either mode", async () => {
    const { storage, state } = fixture(SUBJECTS);
    // An empty sourceVersionIds list means "no filter" in this API, so the no-work case is a
    // selection whose ids match nothing in storage.
    for (const run of [options(storage, ["sv-absent"]), fullOptions(storage, ["sv-absent"])]) {
      const report = await trainStoredCorpusConstructions(run);
      expect(report.articlesTrained).toBe(0);
      expect(report.batchesFailed).toEqual([]);
      expect(report.reports).toEqual([]);
    }
    expect(state.profiles).toHaveLength(0);
    expect(state.patterns).toHaveLength(0);
    expect(state.graphNodes).toHaveLength(0);
  });

  it("writes slim SymbolPatternLearned events: audit identity and digest, no embedded audit tree or corpus metadata", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    const report = await trainStoredCorpusConstructions(options(storage, ids));
    expect(report.batchesFailed).toEqual([]);
    const learned = state.events.filter(event => event.typeId === "SymbolPatternLearned");
    expect(learned.length).toBeGreaterThan(0);
    for (const event of learned) {
      const payload = event.payload as Record<string, unknown>;
      // The fat audit subtrees are gone from the ledger record.
      expect(payload.memory).toBeUndefined();
      expect(payload.kn).toBeUndefined();
      expect(payload.creativeEventSourceCoverage).toBeUndefined();
      expect(payload.sparseTypedIncidenceAlignment).toBeUndefined();
      expect(payload.sourceInductionCoverage).toBeUndefined();
      const audit = payload.audit as Record<string, unknown>;
      expect(audit).toBeDefined();
      expect(audit.auditDigest).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof audit.auditBytes).toBe("number");
      expect(payload.sourceVersionId).toBeDefined();
      // Corpus metadata survives only as identity fields: no links, no page structure trees.
      const corpusMetadata = payload.corpusMetadata as Record<string, unknown>;
      expect(corpusMetadata).toBeDefined();
      expect(corpusMetadata.links).toBeUndefined();
      expect(corpusMetadata.structure).toBeUndefined();
      expect(corpusMetadata.normalization).toBeUndefined();
      // The ledger record stays small even though the training audit it summarizes is not.
      expect(JSON.stringify(payload).length).toBeLessThan(20_000);
    }
  });

  it("commits sub-shards durably and resumes after interruption at the sub-shard boundary", async () => {
    const { storage, state, ids } = fixture(SUBJECTS);
    const controller = new AbortController();
    const put = storage.ingestion.put.bind(storage.ingestion);
    storage.ingestion.put = async row => {
      await put(row);
      if (row.rootUri.includes("pooled-shard") && row.status === "complete") controller.abort();
    };
    const first = await trainStoredCorpusConstructions({ ...options(storage, ids), signal: controller.signal });
    expect(first.stoppedByInterruption).toBe(true);
    expect(first.exhausted).toBe(false);
    expect(first.articlesTrained).toBe(2);
    expect(first.sourcesConsidered).toBe(2);
    expect(first.nextSourceVersionId).toBe(ids[1]);
    expect(state.profiles).toHaveLength(1);

    storage.ingestion.put = put;
    const resumed = await trainStoredCorpusConstructions({
      ...options(storage, ids.slice(2)), afterSourceVersionId: first.nextSourceVersionId!
    });
    expect(resumed.articlesTrained).toBe(4);
    expect(resumed.exhausted).toBe(true);
    expect(resumed.batchesFailed).toEqual([]);
    expect(state.profiles).toHaveLength(3);
    const parents = state.profiles.flatMap(profile => profile.pooledSourceBinding?.parents ?? []);
    expect([...parents].sort()).toEqual([...ids].sort());
  });
});
