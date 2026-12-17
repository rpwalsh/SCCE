// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { canonicalStringify, createClock, createEvidenceExtractor, createHasher, createIdFactory, createLanguageAcquisitionEngine, type IngestionCheckpoint } from "@scce/kernel";
import { createWikipediaV3Ingestor } from "../wikipedia-v3-ingestor.js";
import { resolveWikipediaCorpusTarget, streamWikipediaMultistream } from "../wikipedia.js";
import * as corpusTrainer from "../language-corpus-trainer.js";
import * as codeIdentity from "../ingestion-code-identity.js";
import { pythonCommand } from "./fixtures/native-toolchain.js";

const blocks = [
  "QlpoOTFBWSZTWZzIxvAAACMfgEAB4AUBAAQAP+ffQDAA+AKAAaAAAoABoAAAqpo1JibSnpMam1PKIPZqfDYbHBJBY8l6UvrTWqKr/taUyzXmLd0oTh2pHJy+iTgg4LGgzLFSCTwPBjCLi5YqYGaVTI3Ugbknl7dGBiYnJienzk7GTI7LELnSno0Nz2KkDbaqnR0eCcMzQzJnuZ0NUNTWpJ3/lTLKRWuDE3LjEf4u5IpwoSE5kY3g",
  "QlpoOTFBWSZTWZCMf2MAACMbgEAB8AUMAD/n30AwAPgCgAAAABQAAAAAKqaEap4NUybFGnlEHBc/DwPB7KkFD0bSlreW10TbZTlLKbX9imiqFcMZR0dPkqeyD2UNDKCCKEEFTyPJaEb7DYqTMTNVMyOUoHJU3cuzAsWOixu6MCyxgoQ0O0vRmT4NxQgXvNLfs7PBhjkamZWuhmLoXIKH8gxxzE54MTg0Fh/i7kinChISEY/sYA=="
].map(value => Buffer.from(value, "base64"));
// Compressed XML fixtures are two independent streams, with ordinary source
// pages long enough to pass the production minimum-text admission.

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "scce-wiki-recovery-"));
  const dumpPath = path.join(root, "enwiki-latest-pages-articles-multistream.xml.bz2");
  const indexPath = path.join(root, "index.txt");
  await writeFile(dumpPath, Buffer.concat(blocks));
  await writeFile(indexPath, `0:1:First\n${blocks[0]!.length}:2:Second\n`);
  const config = { runtime: { tempRoot: root, corpora: { wikipedia: {
    enabled: true, dumpPath, indexPath, maxPagesPerRun: 100, maxBlocksPerRun: 0,
    ngramShardChars: 100000, memorySafetyBoundMb: 100000
  } } } } as any;
  return { root, dumpPath, indexPath, config, async close() {
    if (path.dirname(root) !== path.resolve(tmpdir())) throw new Error("unexpected fixture path");
    await rm(root, { recursive: true, force: true });
  } };
}

async function sameBlockFixture(repeats = 8, leadingBlock = false) {
  const root = await mkdtemp(path.join(tmpdir(), "scce-wiki-recovery-same-block-"));
  const dumpPath = path.join(root, "enwiki-same-block.xml.bz2");
  const indexPath = path.join(root, "index.txt");
  const page = (id: number, title: string) => `<page><title>${title}</title><ns>0</ns><id>${id}</id><revision><id>${id}9</id><text xml:space="preserve">${"This is source evidence for same-block cursor recovery. ".repeat(repeats)}</text></revision></page>`;
  const xml = Buffer.from(`<mediawiki>${page(1, "First")}\n${page(2, "Second")}</mediawiki>`);
  const compressed = execFileSync(pythonCommand(), ["-c", "import bz2,sys; sys.stdout.buffer.write(bz2.compress(sys.stdin.buffer.read()))"], { input: xml, windowsHide: true });
  const offset = leadingBlock ? blocks[0]!.length : 0;
  await writeFile(dumpPath, leadingBlock ? Buffer.concat([blocks[0]!, compressed]) : compressed);
  await writeFile(indexPath, `${leadingBlock ? "0:1:First\n" : ""}${offset}:1:First\n${offset}:2:Second\n`);
  const config = { runtime: { tempRoot: root, corpora: { wikipedia: {
    enabled: true, dumpPath, indexPath, maxPagesPerRun: 100, maxBlocksPerRun: 0,
    ngramShardChars: 100000, memorySafetyBoundMb: 100000
  } } } } as any;
  return { root, dumpPath, config, async close() {
    if (path.dirname(root) !== path.resolve(tmpdir())) throw new Error("unexpected fixture path");
    await rm(root, { recursive: true, force: true });
  } };
}

function mockPipeline(config: any) {
  let checkpoints = new Map<string, IngestionCheckpoint>();
  let transactionDepth = 0;
  const blobBodies = new Map<string, Buffer>();
  const sourceVersions = new Map<string, any>();
  const evidenceSpans = new Map<string, any>();
  const storage = {
    blobs: {
      putArchiveReferences: vi.fn(async () => {}),
      putRanges: vi.fn(async () => {}),
      get: vi.fn(async (hash: string) => {
        const bytes = blobBodies.get(hash);
        if (!bytes) throw new Error(`fixture blob not found: ${hash}`);
        return bytes;
      })
    },
    evidence: {
      sourceVersionById: vi.fn(async (id: string) => sourceVersions.get(id) ?? null),
      getEvidenceBatch: vi.fn(async (ids: readonly string[]) => ids.flatMap(id => {
        const span = evidenceSpans.get(id);
        return span ? [span] : [];
      }))
    },
    events: { append: vi.fn(async () => {}) },
    ingestion: {
      put: vi.fn(async (row: IngestionCheckpoint) => { checkpoints.set(row.id, row); }),
      compareAndPut: vi.fn(async (row: IngestionCheckpoint, expected: IngestionCheckpoint) => {
        const current = checkpoints.get(expected.id);
        if (!current || canonicalStringify(current) !== canonicalStringify(expected)) return false;
        checkpoints.set(row.id, row);
        return true;
      }),
      get: vi.fn(async (id: string) => checkpoints.get(id) ?? null),
      list: vi.fn(async (query: any) => [...checkpoints.values()].filter(row => row.rootUri === query.rootUri
        && (!query.status || row.status === query.status) && (!query.phase || row.phase === query.phase)
        && (!query.itemUriPrefix || row.itemUri.startsWith(query.itemUriPrefix)))
        .sort((a, b) => b.offsetBytes - a.offsetBytes).slice(0, query.limit))
    },
    transaction: async (fn: () => Promise<unknown>) => {
      const before = new Map(checkpoints);
      transactionDepth++;
      try { return await fn(); } catch (error) { checkpoints = before; throw error; }
      finally { transactionDepth--; }
    }
  } as any;
  const ingestor = createWikipediaV3Ingestor({ storage, config });
  const counts = { sources: 1, evidence: 0, graphNodes: 0, graphEdges: 0, graphHyperedges: 0, languageProfiles: 0,
    ngramObservations: 0, ngramModels: 1, languageUnits: 0, languagePatterns: 0,
    semanticFrames: 0, relationCandidates: 0, promotedRelations: 0, warnings: [] };
  const rememberSample = (file: any, evidence: any[] = [], identity?: { sourceVersionId?: string; sourceId?: string; createdAt?: number }) => {
    const bytes = Buffer.from(file.text, "utf8");
    const contentHash = `sha256_${createHash("sha256").update(bytes).digest("hex")}`;
    const sourceVersionId = identity?.sourceVersionId ?? `fixture:${contentHash}`;
    const sourceId = identity?.sourceId ?? evidence[0]?.sourceId ?? `fixture-source:${contentHash}`;
    blobBodies.set(contentHash, bytes);
    for (const span of evidence) evidenceSpans.set(span.id, span);
    sourceVersions.set(sourceVersionId, {
      sourceId, sourceVersionId, namespace: "wikipedia", canonicalUri: file.uri, contentHash,
      mediaType: "text/plain; charset=utf-8", observedAt: identity?.createdAt ?? 0, byteLength: bytes.length,
      sourceTrust: {}, metadata: {}, role: "original"
    });
    return { uri: file.uri, title: "source", text: file.text, evidence, sourceVersionId, createdAt: identity?.createdAt ?? 0,
        languageAliases: [], semanticCandidates: [], sourceReference: { contentHash, byteLength: bytes.length,
          originalSourceVersionId: sourceVersionId, originalContentHash: contentHash, originalByteLength: bytes.length } };
  };
  const page = vi.spyOn(ingestor as any, "ingestPage").mockImplementation(async (...args: any[]) => {
    return { ...counts, languageSample: rememberSample(args[0]) };
  });
  const train = vi.spyOn(ingestor as any, "ingestLanguageShard").mockImplementation(async (...args: any[]) =>
    storage.transaction(async () => {
      trainedShards.push({ shardUri: args[1], samples: args[0].map((sample: any) => ({ title: sample.title, text: sample.text, sourceVersionId: sample.sourceVersionId })) });
      await args[4](counts); return counts;
    }));
  const activate = vi.spyOn(ingestor as any, "registerActiveWikipediaImport").mockResolvedValue(undefined);
  const trainedShards: Array<{ shardUri: string; samples: Array<{ title: string; text: string; sourceVersionId: string }> }> = [];
  return { storage, ingestor, page, train, activate, counts, trainedShards, rememberSample,
    rows: () => [...checkpoints.values()], depth: () => transactionDepth };
}

async function persistMockPageCheckpoint(pipeline: ReturnType<typeof mockPipeline>, callIndex = 0, contentHash?: string): Promise<void> {
  const [file, checkpoint] = pipeline.page.mock.calls[callIndex]! as unknown as [any, IngestionCheckpoint];
  const bytes = file.evidenceDerivative?.bytes ?? file.bytes;
  await pipeline.storage.ingestion.put({
    ...checkpoint,
    phase: "stored",
    status: "complete",
    contentHash: contentHash ?? `sha256_${createHash("sha256").update(bytes).digest("hex")}`,
    byteLength: bytes.byteLength
  });
}

async function persistMockRootReceipt(pipeline: ReturnType<typeof mockPipeline>, dumpPath: string): Promise<void> {
  const journalRow = pipeline.rows().find(row => row.itemUri.endsWith("/language-batch"))!;
  const metadata = journalRow.metadata as any;
  const batch = metadata.languageBatch;
  await pipeline.storage.ingestion.put({
    id: `fixture-root-receipt-${batch.blockOffset}`,
    rootUri: journalRow.rootUri,
    itemUri: dumpPath,
    phase: "stored",
    status: "complete",
    offsetBytes: batch.blockOffset,
    updatedAt: Date.now(),
    metadata: {
      inputManifestId: metadata.inputManifestId,
      emitted: batch.processedPageCount,
      skipped: batch.lastProcessedPageOrdinal - batch.processedPageCount,
      blockCount: 1,
      pageOrdinal: batch.lastProcessedPageOrdinal,
      stoppedAt: "maxPagesPerRun",
      reachedEnd: false
    }
  });
}

describe("Wikipedia recovery boundaries", () => {
  it.each([undefined, 1])("acquires complete source pages without enqueuing learned work or publishing an active language brain (blocks=%s)", async maxBlocks => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      p.counts.ngramModels = 0;
      const result = await p.ingestor.ingest({ dumpPath: f.dumpPath, acquireOnly: true, maxBlocks });
      const pages = maxBlocks === 1 ? 1 : 2;
      expect(p.page).toHaveBeenCalledTimes(pages); expect(p.train).not.toHaveBeenCalled(); expect(p.activate).not.toHaveBeenCalled();
      expect(result).toMatchObject({ pages, sources: pages, ngramModels: 0, languagePatterns: 0, languageMode: "acquisition_only" });
      for (const [file] of p.page.mock.calls) expect(file).toEqual(expect.objectContaining({ text: expect.stringMatching(/\S/u) }));
      const journal = p.rows().find(row => row.itemUri.endsWith("/language-batch"))!;
      expect(journal.metadata).toMatchObject({ languageBatch: { state: "idle", pendingSamples: [], pendingChars: 0, languageTrainingDocumentCount: 0 } });
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, acquireOnly: true, finishPending: true })).rejects.toThrow("cannot finish");
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, resume: true })).rejects.toThrow();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });
  it("records caller cancellation as an owner stop and resumes through the same journal", async () => {
    const f = await fixture();
    try {
      const pipeline = mockPipeline(f.config), controller = new AbortController();
      controller.abort(new Error("owner-stop"));
      const stopped = await pipeline.ingestor.ingest({ dumpPath: f.dumpPath, signal: controller.signal });
      expect(stopped).toMatchObject({ stoppedByOwner: true, stopReason: "owner-abort", pages: 0 });
      expect(pipeline.page).not.toHaveBeenCalled();
      expect(pipeline.train).not.toHaveBeenCalled();
      expect(pipeline.activate).not.toHaveBeenCalled();
      expect((await pipeline.ingestor.ingest({ dumpPath: f.dumpPath, resume: true })).pages).toBe(2);
      expect(pipeline.activate).toHaveBeenLastCalledWith(expect.objectContaining({ fullTrainingComplete: true }));
    } finally { vi.restoreAllMocks(); await f.close(); }
  });
  it.each(["preparation", "commit-phase"])("journals an owner stop arriving during %s before any learned writes and resumes the same batch", async stopAt => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config); p.train.mockRestore();
      const hasher = createHasher();
      const ids = createIdFactory({ hasher, clock: createClock({ fixedTime: 1 }), namespace: "wiki-preparation-stop", deterministicReplay: true });
      const language = createLanguageAcquisitionEngine({ idFactory: ids });
      const extractor = createEvidenceExtractor({ hasher, idFactory: ids });
      p.page.mockImplementation(async (...args: any[]) => {
        const file = args[0]; const sourceId = ids.sourceId("wikipedia", file.uri);
        const sourceVersionId = ids.sourceVersionId(canonicalStringify({ sourceId, contentHash: ids.contentHash(file.text) }));
        const evidence = extractor.extract({ sourceId, sourceVersionId, namespace: "wikipedia", uri: file.uri, mediaType: "text/plain", text: file.text,
          languageProfile: language.acquire({ sourceVersionId, text: file.text, createdAt: 1 }), observedAt: 1, exactSourceText: true, maxChunkBytes: 65536,
          metadata: { sourceFamilyId: "wikimedia:wikipedia" }, sourceTrust: { identity: 1, integrity: 1, parserReliability: 1, directness: 1, authority: 1,
            freshness: 1, independenceGroup: "wikimedia:wikipedia", accessScope: "public", licenseStatus: "fixture" } }).spans
          .map(span => ({ ...span, status: "promoted" as const, provenance: { ...span.provenance as object, sourceFamilyId: "wikimedia:wikipedia" } }));
        return { ...p.counts, languageSample: p.rememberSample(file, evidence, { sourceId, sourceVersionId, createdAt: 1 }) };
      });
      const stopFile = path.join(f.root, "owner.stop");
      const prepare = vi.spyOn(corpusTrainer, "prepareLanguageCorpusTraining").mockImplementation(async () => {
        if (stopAt === "preparation") await writeFile(stopFile, "owner requested stop during preparation"); return {} as any;
      });
      const commit = vi.spyOn(corpusTrainer, "commitLanguageCorpusTraining").mockResolvedValue(p.counts as any);
      const stages: string[] = [], statuses: any[] = [], profileStages: Array<string | undefined> = [];
      const acquire = (p.ingestor as any).language.acquire.bind((p.ingestor as any).language);
      vi.spyOn((p.ingestor as any).language, "acquire").mockImplementation((input: any) => {
        profileStages.push(stages.at(-1)); return acquire(input);
      });
      const stopped = await p.ingestor.ingest({ dumpPath: f.dumpPath, stopFile, onStatus: async status => {
        stages.push(status.stage!); statuses.push(status);
        if (stopAt === "commit-phase" && status.stage === "committing-language") await writeFile(stopFile, "owner requested stop before commit");
      } });
      expect(stopped.stoppedByOwner).toBe(true);
      expect(commit).not.toHaveBeenCalled();
      expect(profileStages).toEqual(["language-profile"]);
      expect(p.rows().filter(row => row.phase === "stored" && row.itemUri.includes("/block/"))).toHaveLength(0);
      expect(stages.slice(stages.indexOf("preparing-language"), stages.indexOf("compiling-language") + 1)).toEqual([
        "preparing-language", "language-profile", "language-induction", "language-profile-binding", "compiling-language"]);
      expect(statuses.find(status => status.stage === "language-profile")).toMatchObject({
        state: "running", pendingLanguagePages: 2, pendingLanguageChars: expect.any(Number), committedLanguageDocuments: 0 });
      expect(statuses.find(status => status.stage === "language-profile").pendingLanguageChars).toBeGreaterThan(0);
      expect(statuses.at(-1)).toMatchObject({ state: "stopped", stoppedByOwner: true, fullTrainingComplete: false,
        pendingLanguagePages: 2, committedLanguageDocuments: 0 });
      await rm(stopFile); prepare.mockResolvedValue({} as any);
      vi.mocked((p.ingestor as any).language.acquire).mockRestore();
      const resumed = await p.ingestor.ingest({ dumpPath: f.dumpPath, stopFile });
      expect(resumed.pages).toBe(0);
      expect(commit).toHaveBeenCalledTimes(1);
      expect(p.page).toHaveBeenCalledTimes(2);
      const journal = p.rows().find(row => row.itemUri.endsWith("/language-batch"))!;
      expect((journal.metadata as any).languageBatch).toMatchObject({ state: "idle", pendingSamples: [], pendingChars: 0, blockComplete: true, blockOrdinal: 2 });
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it.each(["aggregate", "rows"])("propagates a failed relation-prior %s read instead of treating it as no evidence", async failedRead => {
    const unavailable = async () => { throw new Error("prior storage unavailable"); };
    const ingestor = createWikipediaV3Ingestor({ config: { runtime: {} } as any, storage: {
      relationObservations: { list: unavailable, ...(failedRead === "aggregate" ? { sourceFamilyCountsForSeeds: unavailable } : {}) }
    } as any });
    const candidate = { id: "candidate", relationSeedId: "relation", sourceId: "source", channel: "fixture", participants: [],
      qualifiers: {}, provenance: { sourceIndependence: { dependencyGroupIds: ["fixture-family"] } } };
    await expect((ingestor as any).priorRelationObservations([candidate])).rejects.toThrow("prior storage unavailable");
  });

  it("prepares language outside the transaction and commits it before progress inside one transaction", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      p.train.mockRestore();
      const hasher = createHasher();
      const ids = createIdFactory({ hasher, clock: createClock({ fixedTime: 1 }), namespace: "wiki-recovery-source", deterministicReplay: true });
      const language = createLanguageAcquisitionEngine({ idFactory: ids });
      const extractor = createEvidenceExtractor({ hasher, idFactory: ids });
      p.page.mockImplementation(async (...args: any[]) => {
        const file = args[0];
        const sourceId = ids.sourceId("wikipedia", file.uri);
        const sourceVersionId = ids.sourceVersionId(canonicalStringify({ sourceId, contentHash: ids.contentHash(file.text) }));
        const evidence = extractor.extract({ sourceId, sourceVersionId, namespace: "wikipedia", uri: file.uri, mediaType: "text/plain", text: file.text,
          languageProfile: language.acquire({ sourceVersionId, text: file.text, createdAt: 1 }), observedAt: 1, exactSourceText: true, maxChunkBytes: 65536,
          metadata: { sourceFamilyId: "wikimedia:wikipedia" }, sourceTrust: { identity: 1, integrity: 1, parserReliability: 1, directness: 1, authority: 1,
            freshness: 1, independenceGroup: "wikimedia:wikipedia", accessScope: "public", licenseStatus: "fixture" } }).spans
          .map(span => ({ ...span, status: "promoted" as const, provenance: { ...span.provenance as object, sourceFamilyId: "wikimedia:wikipedia" } }));
        return { ...p.counts, languageSample: { uri: file.uri, title: "source", text: file.text, evidence, sourceVersionId, createdAt: 1,
          languageAliases: [], semanticCandidates: [] } };
      });
      const stages: string[] = [];
      vi.spyOn(corpusTrainer, "prepareLanguageCorpusTraining").mockImplementation(async input => {
        expect(input.evidence!.length).toBeGreaterThan(0);
        expect(input.profile!.sourceVersionId).toBe(input.sourceVersionId);
        expect(input.profileBinding).toBeDefined();
        expect(input.preparedInduction).toBeDefined();
        expect(p.depth()).toBe(0); stages.push("prepare"); return {} as any;
      });
      vi.spyOn(corpusTrainer, "commitLanguageCorpusTraining").mockImplementation(async () => {
        expect(p.depth()).toBe(1); stages.push("commit"); return p.counts as any;
      });
      const put = p.storage.ingestion.put;
      p.storage.ingestion.put = async (row: IngestionCheckpoint) => {
        if (row.phase === "stored" && row.itemUri.includes("/block/")) {
          expect(p.depth()).toBe(1); expect(stages.at(-1)).toBe("commit");
        }
        await put(row);
      };
      await p.ingestor.ingest({ dumpPath: f.dumpPath });
      expect(stages).toEqual(["prepare", "commit"]);
      expect(p.rows().filter(row => row.phase === "stored" && row.itemUri.includes("/block/"))).toHaveLength(2);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("resumes after a committed first block at byte zero when the run cap changes", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      const first = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxBlocks: 1 });
      expect(first.pages).toBe(1);
      // The first block remains uncheckpointed while its under-budget language batch is open;
      // its samples survive in the journal, preserving batch membership without reimporting the block.
      expect(p.rows().filter(row => row.phase === "stored" && row.itemUri.endsWith("/block/0"))).toHaveLength(0);
      const next = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxBlocks: 2 });
      expect(next.pages).toBe(1);
      expect(next.resumedFromOffset).toBe(0);
      expect(next.inputManifestId).toBe(first.inputManifestId);
      expect(p.rows().filter(row => row.phase === "stored" && row.itemUri.includes("/block/"))).toHaveLength(1);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("keeps learned shard inputs equivalent across a bounded run and resume", async () => {
    const fullFixture = await fixture();
    const boundedFixture = await fixture();
    try {
      const full = mockPipeline(fullFixture.config);
      await full.ingestor.ingest({ dumpPath: fullFixture.dumpPath });

      const bounded = mockPipeline(boundedFixture.config);
      await bounded.ingestor.ingest({ dumpPath: boundedFixture.dumpPath, maxBlocks: 1 });
      await bounded.ingestor.ingest({ dumpPath: boundedFixture.dumpPath, maxBlocks: 2 });

      expect(bounded.trainedShards).toEqual(full.trainedShards);
    } finally {
      vi.restoreAllMocks();
      await fullFixture.close();
      await boundedFixture.close();
    }
  });

  it("advances a repeated page-bounded resume through a partially processed block", async () => {
    const f = await sameBlockFixture();
    try {
      const p = mockPipeline(f.config);
      const first = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      const second = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      expect(first.pages).toBe(1);
      expect(second.pages).toBe(1);
      expect(second.resumedFromOffset).toBe(0);
      expect(p.trainedShards).toHaveLength(1);
      expect(p.trainedShards[0]!.samples).toHaveLength(2);
      const completed = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      expect(completed.pages).toBe(0);
      expect(p.trainedShards).toHaveLength(1);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("finishes an open language batch without reading another page and retries without duplication", async () => {
    const f = await sameBlockFixture();
    try {
      const p = mockPipeline(f.config);
      const first = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      expect(first.pages).toBe(1);
      const journalBefore = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata as any)?.languageBatch;
      expect(journalBefore?.state).toBe("open");
      expect(journalBefore?.pendingSamples).toHaveLength(1);
      const registerCallsBeforeDrain = p.activate.mock.calls.length;
      const pageCallsBeforeDrain = p.page.mock.calls.length;

      // The training spy commits the journal callback, then loses its acknowledgement. The
      // retry must observe the committed empty journal and avoid training the same sample again.
      const train = p.train.getMockImplementation()!;
      p.train.mockImplementationOnce(async (...args: any[]) => {
        await train(...args);
        throw new Error("lost finish-pending acknowledgement");
      });
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true }))
        .rejects.toThrow("lost finish-pending acknowledgement");
      const journalAfterLostAck = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata as any)?.languageBatch;
      expect(journalAfterLostAck?.pendingSamples).toHaveLength(0);
      expect(journalAfterLostAck?.lastProcessedPageOrdinal).toBe(journalBefore.lastProcessedPageOrdinal);
      expect(p.trainedShards).toHaveLength(1);

      const statuses: any[] = [];
      const retry = await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true, onStatus: status => { statuses.push(status); } });
      expect(retry.pages).toBe(0);
      expect(retry.stopReason).toBe("finish-pending");
      expect(p.page.mock.calls).toHaveLength(pageCallsBeforeDrain);
      expect(p.trainedShards).toHaveLength(1);
      expect(statuses.at(-1)?.fullTrainingRequested).toBe(false);
      expect(statuses.at(-1)?.fullTrainingComplete).toBe(false);
      const journalAfterRetry = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata as any)?.languageBatch;
      expect(journalAfterRetry?.state).toBe("open");
      expect(journalAfterRetry?.pendingSamples).toHaveLength(0);
      expect(p.activate.mock.calls).toHaveLength(registerCallsBeforeDrain + 1);
      expect((p.activate.mock.calls.at(-1)?.[0] as any).fullTrainingComplete).toBe(false);

      // A normal guarded resume still owns the cursor and can process the next page.
      const next = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      expect(next.pages).toBe(1);
      expect(p.trainedShards.flatMap(shard => shard.samples)).toHaveLength(2);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("rejects finish-pending controls that could bypass the stored resume", async () => {
    const f = await sameBlockFixture();
    try {
      const p = mockPipeline(f.config);
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true, fresh: true }))
        .rejects.toThrow(/requires stored resume/);
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true, resume: false }))
        .rejects.toThrow(/requires stored resume/);
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true, startOffset: 0 }))
        .rejects.toThrow(/requires stored resume/);
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true }))
        .rejects.toThrow(/requires a stored language batch journal/);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it.each(["owner", "heap"])("preserves pending training when the %s fence stops a drain", async kind => {
    const f = await sameBlockFixture();
    try {
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      const before = structuredClone(p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata);
      const stopFile = path.join(f.root, "finish-owner.stop");
      if (kind === "owner") await writeFile(stopFile, "stop");
      const stopped = await p.ingestor.ingest({
        dumpPath: f.dumpPath,
        finishPending: true,
        ...(kind === "owner" ? { stopFile } : { heapCheckpointMb: 1 })
      });
      expect(stopped.pages).toBe(0);
      expect(stopped.stoppedByOwner).toBe(kind === "owner");
      expect(stopped.stoppedByHeapSafetyBound).toBe(kind === "heap");
      expect(p.trainedShards).toHaveLength(0);
      expect(p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata).toEqual(before);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("uses block-local ordinals when resuming a later partially processed block", async () => {
    const f = await sameBlockFixture(8, true);
    try {
      const p = mockPipeline(f.config);
      const page = p.page.getMockImplementation()!;
      p.page.mockImplementation(async (...args: any[]) => {
        const imported = await page(...args);
        await p.storage.ingestion.put({ ...args[1], phase: "stored", status: "complete" });
        return imported;
      });
      expect((await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 2 })).pages).toBe(2);
      const pageCheckpointBeforeReplay = p.rows().find(row => row.phase === "stored" && !row.itemUri.includes("/block/") && !row.itemUri.endsWith("/language-batch"));
      expect(pageCheckpointBeforeReplay).toBeDefined();
      expect((await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 })).pages).toBe(1);
      expect(p.rows().find(row => row.id === pageCheckpointBeforeReplay!.id)?.phase).toBe("stored");
      expect(p.trainedShards.flatMap(shard => shard.samples)).toHaveLength(3);
      expect(p.page.mock.calls.map(call => (call[1] as IngestionCheckpoint).metadata as any).map(metadata => metadata.blockOrdinal)).toEqual([1, 2, 2]);
      expect((p.rows().find(row => row.itemUri.endsWith("/language-batch"))?.metadata as any).languageBatch.blockOrdinal).toBe(2);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("does not skip an overflow page after the preceding batch committed and execution failed", async () => {
    const f = await sameBlockFixture(1200);
    try {
      const p = mockPipeline(f.config);
      const train = p.train.getMockImplementation()!;
      p.train.mockImplementationOnce(async (...args: any[]) => {
        await train(...args);
        // Simulates a lost acknowledgement after the database transaction committed.
        throw new Error("lost commit acknowledgement");
      });
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow("lost commit acknowledgement");
      const journal = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))!.metadata as any).languageBatch;
      expect(journal.lastProcessedPageOrdinal).toBe(1);
      expect(journal.pendingSamples).toHaveLength(0);
      expect((await p.ingestor.ingest({ dumpPath: f.dumpPath })).pages).toBe(1);
      expect(p.trainedShards.map(shard => shard.samples.length)).toEqual([1, 1]);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("retains training omissions across EOF-only resumes and refuses an explicit rewind", async () => {
    const f = await sameBlockFixture();
    try {
      f.config.runtime.corpora.wikipedia.languageTrainingDocumentLimit = 1;
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath });
      const statuses: any[] = [];
      const next = await p.ingestor.ingest({ dumpPath: f.dumpPath, onStatus: async status => { statuses.push(status); } });
      expect(next.pages).toBe(0);
      expect(statuses.at(-1).fullTrainingComplete).toBe(false);
      expect(next.warnings).toContain("1 page(s) were not language-trained because languageTrainingDocumentLimit was reached");
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, fresh: true })).rejects.toThrow(/refusing fresh/);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("retains cumulative manifest counts when manifest publication fails before retry", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      const register = vi.spyOn(p.ingestor as any, "registerActiveWikipediaImport")
        .mockRejectedValueOnce(new Error("injected manifest publication failure"))
        .mockResolvedValue(undefined);
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow("injected manifest publication failure");
      await p.ingestor.ingest({ dumpPath: f.dumpPath, resume: true });
      const retried = (register.mock.calls.at(-1)?.[0] as any)?.result;
      expect(retried.pages).toBe(2);
      expect(retried.sources).toBe(2);
      expect(retried.ngramModels).toBe(3);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("retains cumulative counts after an owner stop and validates the resumed manifest", async () => {
    const f = await fixture();
    const stopFile = path.join(f.root, "owner.stop");
    try {
      const p = mockPipeline(f.config);
      const register = vi.spyOn(p.ingestor as any, "registerActiveWikipediaImport").mockResolvedValue(undefined);
      await writeFile(stopFile, "stop");
      const stopped = await p.ingestor.ingest({ dumpPath: f.dumpPath, stopFile });
      expect(stopped.stoppedByOwner).toBe(true);
      await rm(stopFile, { force: true });
      await p.ingestor.ingest({ dumpPath: f.dumpPath, resume: true });
      const resumed = (register.mock.calls.at(-1)?.[0] as any)?.result;
      expect(resumed.pages).toBe(2);
      expect(resumed.sources).toBe(2);
      expect(resumed.stoppedByOwner).toBe(false);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("resumes committed idle progress across executable changes with identical source and recipes", async () => {
    const f = await fixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath });
      const calls = { page: p.page.mock.calls.length, train: p.train.mock.calls.length };
      compiler.mockResolvedValue("compiler-after-unrelated-turn-change");
      const resumed = await p.ingestor.ingest({ dumpPath: f.dumpPath });
      expect(resumed.pages).toBe(0);
      expect(p.page).toHaveBeenCalledTimes(calls.page);
      expect(p.train).toHaveBeenCalledTimes(calls.train);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it.each(["changed", "missing"])("rejects an open journal with %s executable attestation before work or writes", async attestation => {
    const f = await fixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      const journal = p.rows().find(row => row.itemUri.endsWith("/language-batch"))!;
      expect((journal.metadata as any).languageBatch.state).toBe("open");
      if (attestation === "changed") compiler.mockResolvedValue("compiler-after");
      else delete (journal.metadata as any).compilerIdentity;
      p.page.mockClear(); p.train.mockClear(); p.activate.mockClear();
      p.storage.ingestion.put.mockClear(); p.storage.events.append.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/open language batch compiler attestation differs or is missing/);
      expect(p.page).not.toHaveBeenCalled(); expect(p.train).not.toHaveBeenCalled(); expect(p.activate).not.toHaveBeenCalled();
      expect(p.storage.ingestion.put).not.toHaveBeenCalled(); expect(p.storage.events.append).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it.each(["idle", "legacy-open"])("upgrades after a complete-boundary drain with a %s payload-free journal", async state => {
    const f = await fixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxBlocks: 1 });
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      const journal = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))!.metadata as any).languageBatch;
      expect(journal).toMatchObject({ state: "idle", pendingSamples: [], pendingChars: 0, blockComplete: true });
      if (state === "legacy-open") journal.state = "open";
      compiler.mockResolvedValue("compiler-after");
      const resumed = await p.ingestor.ingest({ dumpPath: f.dumpPath });
      expect(resumed.pages).toBe(1);
      expect(p.page).toHaveBeenCalledTimes(2);
      expect(p.trainedShards.flatMap(shard => shard.samples)).toHaveLength(2);
      const trainedCount = p.train.mock.calls.length;
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      expect(p.train).toHaveBeenCalledTimes(trainedCount);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("validates legacy empty complete journals before treating them as compiler-independent", async () => {
    const f = await fixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxBlocks: 1 });
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      const journal = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))!.metadata as any).languageBatch;
      journal.state = "open"; journal.pendingChars = 1;
      compiler.mockResolvedValue("compiler-after");
      p.storage.ingestion.put.mockClear(); p.storage.events.append.mockClear(); p.train.mockClear(); p.page.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/character count is invalid/);
      expect(p.storage.ingestion.put).not.toHaveBeenCalled(); expect(p.storage.events.append).not.toHaveBeenCalled();
      expect(p.train).not.toHaveBeenCalled(); expect(p.page).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("rebases a drained midblock cursor only after its durable prefix replays byte-identically", async () => {
    const f = await sameBlockFixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      await persistMockPageCheckpoint(p);
      await persistMockRootReceipt(p, f.dumpPath);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      const journal = (p.rows().find(row => row.itemUri.endsWith("/language-batch"))!.metadata as any).languageBatch;
      expect(journal).toMatchObject({ state: "open", pendingSamples: [], pendingChars: 0, blockComplete: false, processedPageCount: 1 });
      compiler.mockResolvedValue("compiler-after");
      const resumed = await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      expect(resumed.pages).toBe(1); expect(p.page).toHaveBeenCalledTimes(2);
      expect(p.trainedShards.flatMap(shard => shard.samples)).toHaveLength(2);
      const transitioned = p.rows().find(row => row.itemUri.endsWith("/language-batch"))!;
      expect(transitioned.metadata).toMatchObject({
        compilerIdentity: "compiler-after",
        compilerTransitions: [{
          version: 1,
          fromCompilerIdentity: "compiler-before",
          toCompilerIdentity: "compiler-after",
          processedPageCount: 1,
          skippedPageCount: 0,
          lastProcessedPageOrdinal: 1
        }]
      });
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("refuses a drained midblock compiler transition when the replayed page digest drifts", async () => {
    const f = await sameBlockFixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      await persistMockPageCheckpoint(p, 0, `sha256_${"0".repeat(64)}`);
      await persistMockRootReceipt(p, f.dumpPath);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      compiler.mockResolvedValue("compiler-after");
      p.storage.ingestion.put.mockClear(); p.storage.events.append.mockClear(); p.page.mockClear(); p.train.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/replay differs from its durable cursor prefix/);
      expect(p.storage.ingestion.put).not.toHaveBeenCalled(); expect(p.storage.events.append).not.toHaveBeenCalled();
      expect(p.page).not.toHaveBeenCalled(); expect(p.train).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("refuses page work when a concurrent journal change wins the compiler-transition CAS", async () => {
    const f = await sameBlockFixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      await persistMockPageCheckpoint(p);
      await persistMockRootReceipt(p, f.dumpPath);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      compiler.mockResolvedValue("compiler-after");
      p.storage.ingestion.compareAndPut = vi.fn(async () => false);
      p.storage.ingestion.put.mockClear(); p.storage.events.append.mockClear(); p.page.mockClear(); p.train.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/lost a concurrent journal update/);
      expect(p.storage.ingestion.put).not.toHaveBeenCalled(); expect(p.storage.events.append).not.toHaveBeenCalled();
      expect(p.page).not.toHaveBeenCalled(); expect(p.train).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("refuses the transition when the executable changes between replay and CAS", async () => {
    const f = await sameBlockFixture();
    try {
      const compiler = vi.spyOn(codeIdentity, "ingestionCodeIdentity").mockResolvedValue("compiler-before");
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxPages: 1 });
      await persistMockPageCheckpoint(p);
      await persistMockRootReceipt(p, f.dumpPath);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, finishPending: true });
      compiler.mockResolvedValueOnce("compiler-after").mockResolvedValueOnce("compiler-drifted-during-replay");
      p.storage.ingestion.compareAndPut.mockClear(); p.storage.events.append.mockClear(); p.page.mockClear(); p.train.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/changed while its midblock transition was being verified/);
      expect(p.storage.ingestion.compareAndPut).not.toHaveBeenCalled(); expect(p.storage.events.append).not.toHaveBeenCalled();
      expect(p.page).not.toHaveBeenCalled(); expect(p.train).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("refuses an explicit rewind after a completed idle journal", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath });
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath, fresh: true })).rejects.toThrow(/refusing fresh/);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("uses the completed idle journal cursor when an older block checkpoint lags", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath });
      for (const row of p.rows().filter(row => row.itemUri.includes("/block/") && row.phase === "stored")) {
        row.offsetBytes = 0;
        row.metadata = { ...(row.metadata as any), blockOffset: 0 };
      }
      const resumed = await p.ingestor.ingest({ dumpPath: f.dumpPath, resume: true });
      expect(resumed.pages).toBe(0);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it.each(["dump", "index", "semantic-config", "legacy"] as const)("refuses resume after a %s identity change before any writes", async change => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      await p.ingestor.ingest({ dumpPath: f.dumpPath, maxBlocks: 1 });
      if (change === "dump") await writeFile(f.dumpPath, Buffer.concat([...blocks].reverse()));
      if (change === "index") await writeFile(f.indexPath, `0:999:Changed\n${blocks[0]!.length}:2:Second\n`);
      if (change === "semantic-config") f.config.runtime.corpora.wikipedia.ngramMaxOrder = 3;
      if (change === "legacy") for (const row of p.rows()) row.metadata = {};
      p.storage.ingestion.put.mockClear();
      p.storage.events.append.mockClear();
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/identity differs or is missing/);
      expect(p.storage.ingestion.put).not.toHaveBeenCalled();
      expect(p.storage.events.append).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("refuses checkpoint advancement and activation if an input changes during training", async () => {
    const f = await fixture();
    try {
      const p = mockPipeline(f.config);
      p.train.mockImplementation(async (...args: any[]) => p.storage.transaction(async () => {
        await writeFile(f.indexPath, "changed while training"); await args[4](p.counts); return p.counts;
      }));
      await expect(p.ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow(/input changed during ingestion/);
      expect(p.rows().some(row => row.phase === "stored")).toBe(false);
      expect(p.activate).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); await f.close(); }
  });

  it("distinguishes actual EOF from page and block caps using real compressed input", async () => {
    const f = await fixture();
    try {
      const corpus = resolveWikipediaCorpusTarget(f.config, f.dumpPath)!;
      for (const [bounds, reachedEnd] of [[{}, true], [{ maxPagesPerRun: 1 }, false], [{ maxBlocksPerRun: 1 }, false]] as const) {
        const seen = [];
        for await (const item of streamWikipediaMultistream({ ...corpus, ...bounds })) seen.push(item);
        const last = seen.at(-1)!.checkpoint;
        expect((last.metadata as any).reachedEnd).toBe(reachedEnd);
      }
    } finally { await f.close(); }
  });

  it("fails on a corrupt compressed index instead of claiming EOF", async () => {
    const f = await fixture();
    try {
      const badIndex = path.join(f.root, "bad-index.txt.bz2");
      await writeFile(badIndex, "corrupt");
      const corpus = resolveWikipediaCorpusTarget(f.config, f.dumpPath)!;
      await expect((async () => {
        for await (const item of streamWikipediaMultistream({ ...corpus, indexPath: badIndex })) {
          expect((item.checkpoint.metadata as any).reachedEnd).not.toBe(true);
        }
      })()).rejects.toThrow(/index decode failed/);
    } finally { await f.close(); }
  });

  it("does not advance durable resume when buffered language training fails", async () => {
    const f = await fixture();
    try {
      let checkpoints = new Map<string, IngestionCheckpoint>();
      const list = vi.fn(async (query: any) => [...checkpoints.values()].filter(row =>
        row.rootUri === query.rootUri && (!query.status || row.status === query.status) && (!query.phase || row.phase === query.phase) && (!query.itemUriPrefix || row.itemUri.startsWith(query.itemUriPrefix))
      ).sort((a, b) => b.offsetBytes - a.offsetBytes).slice(0, query.limit));
      const storage = {
        blobs: { putArchiveReferences: vi.fn(async () => {}), putRanges: vi.fn(async () => {}) },
        events: { append: vi.fn(async () => {}) },
        ingestion: {
          put: async (row: IngestionCheckpoint) => { checkpoints.set(row.id, row); },
          get: async (id: string) => checkpoints.get(id) ?? null,
          list
        },
        transaction: async (fn: () => Promise<unknown>) => {
          const before = new Map(checkpoints);
          try { return await fn(); } catch (error) { checkpoints = before; throw error; }
        }
      } as any;
      const ingestor = createWikipediaV3Ingestor({ storage, config: f.config });
      vi.spyOn(ingestor as any, "ingestPage").mockImplementation(async (...args: any[]) => {
        const bytes = Buffer.from(args[0].text, "utf8");
        const contentHash = `sha256_${createHash("sha256").update(bytes).digest("hex")}`;
        const sourceVersionId = `fixture:${contentHash}`;
        return ({
        sources: 1, evidence: 0, graphNodes: 0, graphEdges: 0, graphHyperedges: 0, languageProfiles: 0,
        ngramObservations: 0, ngramModels: 0, languageUnits: 0, languagePatterns: 0,
        semanticFrames: 0, relationCandidates: 0, promotedRelations: 0, warnings: [],
        languageSample: { uri: args[0].uri, title: "source", text: args[0].text, evidence: [], sourceVersionId, createdAt: 0,
          languageAliases: [], semanticCandidates: [], sourceReference: { contentHash, byteLength: bytes.length,
            originalSourceVersionId: sourceVersionId, originalContentHash: contentHash, originalByteLength: bytes.length } }
        });
      });
      const trainedCounts = { languageProfiles: 1, ngramObservations: 0, ngramModels: 1,
        languageUnits: 0, languagePatterns: 0, semanticFrames: 0, relationCandidates: 0,
        promotedRelations: 0, graphHyperedges: 0, warnings: [] };
      const train = vi.spyOn(ingestor as any, "ingestLanguageShard").mockImplementation(async (...args: any[]) => {
        expect([...checkpoints.values()].some(row => row.itemUri.includes("/block/") && row.phase === "stored")).toBe(false);
        // The progress callback runs inside the same transaction as learned writes. Force a failure after
        // it writes both the block checkpoint and language-batch journal so the test proves both roll back.
        await storage.transaction(async () => {
          await args[4](trainedCounts);
          throw new Error("injected training persistence failure");
        });
      });
      await expect(ingestor.ingest({ dumpPath: f.dumpPath })).rejects.toThrow("injected training persistence failure");
      expect(list).toHaveBeenCalledWith(expect.objectContaining({ phase: "stored", itemUriPrefix: expect.stringContaining("/block/"), orderBy: "offsetBytes", limit: 1 }));
      expect([...checkpoints.values()].some(row => row.phase === "stored")).toBe(false);
      expect([...checkpoints.values()].some(row => row.itemUri.endsWith("/language-batch"))).toBe(false);
      train.mockImplementation(async (...args: any[]) => storage.transaction(async () => {
        await args[4](trainedCounts);
        return trainedCounts;
      }));
      vi.spyOn(ingestor as any, "registerActiveWikipediaImport").mockResolvedValue(undefined);
      const recovered = await ingestor.ingest({ dumpPath: f.dumpPath });
      expect(recovered.pages).toBe(2);
      expect(recovered.resumedFromOffset).toBe(0);
      expect([...checkpoints.values()].filter(row => row.itemUri.includes("/block/") && row.phase === "stored")).toHaveLength(2);
    } finally { vi.restoreAllMocks(); await f.close(); }
  });
});
