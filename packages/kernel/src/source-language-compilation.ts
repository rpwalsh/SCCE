// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { canonicalDigestHex } from "./canonical-json-digest.js";
import { corpusSourceAlias } from "./corpus-registry.js";
import { jsonRecord } from "./kernel-answer-primitives.js";
import { LANGUAGE_SEGMENTATION_WITNESS_MANIFEST_PATTERN_SCHEMA } from "./language-induction-memory.js";
import { LANGUAGE_TRAINING_BATCH_RECIPE_ID, LANGUAGE_TRAINING_MIN_CHUNK_UTF16_LENGTH } from "./language-training-recipe.js";
import { canonicalNgramModelId, sourceLanguageTrainingStreamId } from "./source-language-training-identity.js";
import { toJsonValue } from "./primitives.js";
import { SOURCE_SEGMENTATION_WITNESS_SCHEMA } from "./source-segmentation-witness.js";
import type { LanguageUnitRecord, LanguagePatternRecord, SemanticFrameRecord, NgramModelRecord } from "./storage.js";
import type { ContentHash, Hasher, JsonValue, SourceId, SourceVersionId } from "./types.js";
import { transferNgramModelTrainingReplay } from "./kneser-ney-training-replay.js";

export interface SourceCompilationOwner { sourceId: SourceId; sourceVersionId: SourceVersionId; contentHash: ContentHash }

const READABLE_SOURCE_COMPILATION_RECIPES = new Set([LANGUAGE_TRAINING_BATCH_RECIPE_ID, "kernel.language_training_batch.v3", "kernel.language_training_batch.v4", "kernel.language_training_batch.v5", "kernel.language_training_batch.v6", "kernel.language_training_batch.v7", "kernel.language_training_batch.v8", "kernel.language_training_batch.v9"]);

/** Canonical segmentation evidence is durable archival material, never an active language-memory projection. */
export function isCanonicalSegmentationArchiveSchema(schema: unknown): boolean {
  return schema === SOURCE_SEGMENTATION_WITNESS_SCHEMA || schema === LANGUAGE_SEGMENTATION_WITNESS_MANIFEST_PATTERN_SCHEMA;
}

export function sourceLanguageCompilationReceiptId(compilationId: string): string {
  return `source.language.compilation.${compilationId}`;
}

export function sourceCompilationModelReadLimit(_sourceUtf16Length: number): number {
  // One KN model per population: read the single model plus one extra row so
  // a stale multi-model inventory is detected, never silently truncated.
  return 2;
}

export function sourceLanguageCompilationReceiptIdForModels(input: {
  owner: SourceCompilationOwner; profileId: string; sourceSystem: string; models: readonly NgramModelRecord[]; hasher: Hasher;
}): string | undefined {
  const record = input.models[0];
  if (!record) return undefined;
  return sourceLanguageCompilationReceiptId(validateSourceLanguageCompilationHeader({ ...input, modelJson: record.modelJson }));
}

export function validateSourceLanguageCompilationHeader(input: {
  owner: SourceCompilationOwner; profileId: string; sourceSystem: string; modelJson: JsonValue; hasher: Hasher; compilationReceipt?: JsonValue;
  validationPolicy?: "recompile" | "read_stored";
}): string {
  const model = jsonRecord(input.modelJson);
  const { compilationId, chunk: _chunk, modelDigest: _modelDigest, ...header } = jsonRecord(model.sourceCompilation);
  const readStored = input.validationPolicy === "read_stored";
  const recipe = typeof header.compilerRecipe === "string" ? header.compilerRecipe : "";
  const recipeAllowed = readStored ? READABLE_SOURCE_COMPILATION_RECIPES.has(recipe) : recipe === LANGUAGE_TRAINING_BATCH_RECIPE_ID;
  const streamInput = { ...input.owner, sourceSystem: input.sourceSystem, hasher: input.hasher };
  const streamAllowed = header.parentStreamId === sourceLanguageTrainingStreamId(streamInput)
    || readStored && recipeAllowed && header.parentStreamId === sourceLanguageTrainingStreamId({ ...streamInput, identityRecipe: recipe });
  if (header.schema !== "scce.source_language_compilation.v1" || !recipeAllowed
    || header.sourceId !== input.owner.sourceId || header.sourceVersionId !== input.owner.sourceVersionId || header.contentHash !== input.owner.contentHash
    || header.profileId !== input.profileId || header.sourceSystem !== corpusSourceAlias(input.sourceSystem)
    || model.profileId !== input.profileId || model.sourceVersionId !== input.owner.sourceVersionId
    || !streamAllowed
    || compilationId !== canonicalDigestHex(header, input.hasher)) throw new Error("canonical source compilation header is incomplete or changed");
  if (input.compilationReceipt !== undefined) {
    const { compilationId: receiptId, modelInventory, ...receiptHeader } = jsonRecord(input.compilationReceipt);
    if (receiptId !== compilationId || !Array.isArray(modelInventory) || canonicalDigestHex(receiptHeader, input.hasher) !== compilationId) {
      throw new Error("canonical source compilation receipt changed");
    }
  }
  return String(compilationId);
}

export function validateSourceArtifactOnlyCompilationReceipt(input: {
  owner: SourceCompilationOwner; profileId: string; sourceSystem: string; compilationReceipt: JsonValue; hasher: Hasher;
}): string {
  const receipt = jsonRecord(input.compilationReceipt), { modelInventory: _inventory, ...header } = receipt;
  if (jsonRecord(receipt.options).artifactScope !== "artifacts_only" || receipt.chunkCount !== 0) {
    throw new Error("canonical artifacts-only source compilation scope is incomplete or changed");
  }
  const compilationId = validateSourceLanguageCompilationHeader({ ...input, validationPolicy: "read_stored",
    modelJson: toJsonValue({ profileId: input.profileId, sourceVersionId: input.owner.sourceVersionId, sourceCompilation: header }) });
  validateSourceCompilationModelInventory(input.compilationReceipt, [], input.hasher);
  return compilationId;
}

function modelMaterial(record: NgramModelRecord): JsonValue {
  const row = jsonRecord(record.modelJson);
  return toJsonValue({ id: record.id, streamId: record.streamId, languageHint: record.languageHint, maxOrder: record.maxOrder, discount: record.discount,
    profileId: row.profileId, sourceVersionId: row.sourceVersionId, sourceSystem: row.sourceSystem, model: row.model, compact: row.compact });
}

export function stampSourceLanguageCompilation(input: {
  owner: SourceCompilationOwner; profileId: string; sourceSystem: string; streamId: string; text: string; chunks: readonly string[];
  inheritedMetadata?: JsonValue;
  models: readonly NgramModelRecord[]; updatedAt?: number;
  options: { maxOrder: number; maxCountersPerOrder: number; vocabularyLimit: number; languageOnly: boolean; retainNgramObservations: boolean; segmentationIdentity?: JsonValue; artifactScope?: "artifacts_only" };
  artifacts: { units: readonly LanguageUnitRecord[]; patterns: readonly LanguagePatternRecord[]; semanticFrames: readonly SemanticFrameRecord[] }; hasher: Hasher;
}): { models: NgramModelRecord[]; units: LanguageUnitRecord[]; patterns: LanguagePatternRecord[]; semanticFrames: SemanticFrameRecord[] } {
  const artifactsOnly = input.options.artifactScope === "artifacts_only";
  // One KN model per population (profileId, sourceSystem, languageHint,
  // maxOrder) over the full source; chunks bound artifact derivation only.
  if (artifactsOnly ? input.models.length !== 0 || input.chunks.length !== 0 || !Number.isFinite(input.updatedAt)
    : input.models.length !== 1 || input.chunks.length === 0 || input.chunks.join("") !== input.text) {
    throw new Error("canonical source compiler must produce exactly one KN model over its complete chunk set, "
      + "or declare artifacts-only scope with an explicit timestamp and empty model inventory for artifacts-only publication");
  }
  const updatedAt = artifactsOnly ? input.updatedAt! : input.models[0]!.updatedAt;
  const sourceArtifacts = { ...input.artifacts, patterns: input.artifacts.patterns.filter(record => record.patternKind !== "source_compilation") };
  const compilationArtifacts = { ...sourceArtifacts, patterns: sourceArtifacts.patterns.filter(record =>
    !isCanonicalSegmentationArchiveSchema(jsonRecord(record.patternJson).schema)) };
  const componentReceipts = input.artifacts.patterns.filter(record => record.patternKind === "source_compilation"
    && jsonRecord(record.patternJson).schema !== "scce.source_language_compilation_receipt.v1");
  const artifacts = Object.fromEntries(Object.entries(compilationArtifacts).map(([kind, rows]) => [kind,
    { count: rows.length, identityDigest: canonicalDigestHex(rows.map(row => row.id).sort(), input.hasher) }]));
  let offset = 0;
  const chunks = input.chunks.map((text, index) => { const start = offset; offset += text.length; return { index, start, end: offset, textHash: input.hasher.digestHex(text) }; });
  const knModel = input.models[0];
  const knPopulation = knModel ? { profileId: input.profileId, sourceSystem: corpusSourceAlias(input.sourceSystem),
    languageHint: knModel.languageHint, maxOrder: knModel.maxOrder } : null;
  const common = { schema: "scce.source_language_compilation.v1", compilerRecipe: LANGUAGE_TRAINING_BATCH_RECIPE_ID, ...input.owner,
    profileId: input.profileId, sourceSystem: corpusSourceAlias(input.sourceSystem), parentStreamId: input.streamId,
    sourceTextHash: input.hasher.digestHex(input.text), sourceUtf16Length: input.text.length, options: { ...input.options,
      ...(input.inheritedMetadata === undefined ? {} : { artifactMetadataDigest: canonicalDigestHex(input.inheritedMetadata, input.hasher) }) },
    artifacts, chunkCount: input.chunks.length, chunks, modelCount: input.models.length, knPopulation };
  const compilationId = canonicalDigestHex(common, input.hasher);
  const coverage = { index: 0, start: 0, end: input.text.length, textHash: common.sourceTextHash };
  return { models: input.models.map(record => {
    const stamped = { ...record, modelJson: toJsonValue({ ...jsonRecord(record.modelJson),
      sourceCompilation: { ...common, compilationId, chunk: coverage, modelDigest: canonicalDigestHex(modelMaterial(record), input.hasher) } }) };
    transferNgramModelTrainingReplay(record, stamped);
    return stamped;
  }),
    units: input.artifacts.units.map(record => ({ ...record, metadata: toJsonValue({ ...jsonRecord(record.metadata), sourceCompilationId: compilationId }) })),
    patterns: [...sourceArtifacts.patterns.map(record => isCanonicalSegmentationArchiveSchema(jsonRecord(record.patternJson).schema) ? record
      : { ...record, patternJson: toJsonValue({ ...jsonRecord(record.patternJson), sourceCompilationId: compilationId }) }), ...componentReceipts,
      { id: sourceLanguageCompilationReceiptId(compilationId), profileId: input.profileId, patternKind: "source_compilation", support: 1, entropy: 0,
        evidenceIds: [], updatedAt, patternJson: toJsonValue({ schema: "scce.source_language_compilation_receipt.v1", sourceSystem: common.sourceSystem,
          ...(input.inheritedMetadata === undefined ? {} : { inheritedMetadata: { schema: "scce.source_artifact_metadata.v1", digest: canonicalDigestHex(input.inheritedMetadata, input.hasher), value: input.inheritedMetadata } }),
          compilation: { ...common, compilationId, modelInventory: input.models.map(record => ({ id: record.id, streamId: record.streamId,
            chunk: coverage, modelDigest: canonicalDigestHex(modelMaterial(record), input.hasher) })) } }) }],
    semanticFrames: input.artifacts.semanticFrames.map(record => ({ ...record, frameJson: toJsonValue({ ...jsonRecord(record.frameJson), sourceCompilationId: compilationId }) })) };

}

export function validateSourceLanguageCompilation(input: {
  owner: SourceCompilationOwner; profileId: string; sourceSystem: string; models: readonly NgramModelRecord[]; hasher: Hasher;
}): { models: number; compilationId: string; artifacts: JsonValue; options: JsonValue } | undefined {
  if (!input.models.length) return undefined;
  const fail = (): never => { throw new Error(`canonical language compilation for ${input.owner.sourceVersionId} is incomplete or changed; recompile through its source producer`); };
  // Exactly one KN model per population; a multi-model inventory is a stale
  // pre-single-KN compilation and must recompile, never partially validate.
  if (input.models.length !== 1) fail();
  const expectedStream = sourceLanguageTrainingStreamId({ ...input.owner, sourceSystem: input.sourceSystem, hasher: input.hasher });
  const record = input.models[0]!;
  const receipt = jsonRecord(jsonRecord(record.modelJson).sourceCompilation);
  const { chunk: rawChunk, modelDigest, compilationId, ...common } = receipt;
  const chunk = jsonRecord(rawChunk);
  const model = jsonRecord(record.modelJson);
  const options = jsonRecord(receipt.options);
  const population = jsonRecord(receipt.knPopulation);
  const chunks = Array.isArray(receipt.chunks) ? receipt.chunks.map(jsonRecord) : [];
  let offset = 0;
  const chunksTile = chunks.length > 0 && chunks.every((entry, index) => {
    const ok = entry.index === index && entry.start === offset && typeof entry.end === "number"
      && entry.end >= offset && typeof entry.textHash === "string";
    if (ok) offset = entry.end as number;
    return ok;
  }) && offset === receipt.sourceUtf16Length;
  if (receipt.schema !== "scce.source_language_compilation.v1" || receipt.compilerRecipe !== LANGUAGE_TRAINING_BATCH_RECIPE_ID
    || receipt.sourceId !== input.owner.sourceId || receipt.sourceVersionId !== input.owner.sourceVersionId || receipt.contentHash !== input.owner.contentHash
    || receipt.profileId !== input.profileId || receipt.sourceSystem !== corpusSourceAlias(input.sourceSystem) || receipt.parentStreamId !== expectedStream
    || receipt.modelCount !== 1 || receipt.chunkCount !== chunks.length || !chunksTile
    || population.profileId !== input.profileId || population.sourceSystem !== corpusSourceAlias(input.sourceSystem)
    || population.languageHint !== record.languageHint || population.maxOrder !== record.maxOrder
    || chunk.index !== 0 || chunk.start !== 0 || chunk.end !== receipt.sourceUtf16Length || chunk.textHash !== receipt.sourceTextHash
    || typeof receipt.sourceTextHash !== "string" || typeof receipt.sourceUtf16Length !== "number"
    || typeof options.maxOrder !== "number" || typeof options.maxCountersPerOrder !== "number" || typeof options.vocabularyLimit !== "number"
    || typeof options.languageOnly !== "boolean" || typeof options.retainNgramObservations !== "boolean" || !Object.keys(jsonRecord(receipt.artifacts)).length
    || record.maxOrder !== options.maxOrder || model.sourceVersionId !== input.owner.sourceVersionId || model.profileId !== input.profileId
    || modelDigest !== canonicalDigestHex(modelMaterial(record), input.hasher)) fail();
  if (record.streamId !== expectedStream || record.id !== canonicalNgramModelId({ streamId: expectedStream, profileId: input.profileId,
    sourceVersionId: input.owner.sourceVersionId, sourceSystem: input.sourceSystem, languageHint: record.languageHint,
    order: record.maxOrder, hasher: input.hasher })) fail();
  if (compilationId !== canonicalDigestHex(common, input.hasher)) fail();
  return { models: 1, compilationId: String(compilationId), artifacts: receipt.artifacts!, options: receipt.options! };
}

export function sourceCompilationChunkCount(receiptValue: JsonValue, sourceByteLength: number): number {
  const receipt = jsonRecord(receiptValue);
  const count = receipt.chunkCount;
  const length = receipt.sourceUtf16Length;
  if (receipt.schema !== "scce.source_language_compilation.v1" || receipt.modelCount !== 1 || !Array.isArray(receipt.chunks)
    || receipt.chunks.length !== count || !Number.isSafeInteger(count) || !Number.isSafeInteger(length)
    || Number(count) < 1 || Number(length) < 0 || Number(length) > sourceByteLength || Number(count) > Math.max(1, Math.ceil(Number(length) / LANGUAGE_TRAINING_MIN_CHUNK_UTF16_LENGTH))) {
    throw new Error("canonical source compilation has an invalid bounded chunk inventory");
  }
  return count as number;
}

export async function validateSourceCompilationArtifactInventory(input: {
  compilation: { compilationId: string; artifacts: JsonValue }; profileId: string; hasher: Hasher;
  list: (query: { compilationId: string; profileId: string; family: "units" | "patterns" | "semanticFrames"; afterId?: string; limit: number }) => Promise<string[]>;
}): Promise<void> {
  const summary = jsonRecord(input.compilation.artifacts);
  for (const family of ["units", "patterns", "semanticFrames"] as const) {
    const expected = jsonRecord(summary[family]);
    if (!Number.isSafeInteger(expected.count) || Number(expected.count) < 0 || typeof expected.identityDigest !== "string") throw new Error("canonical source compilation has an invalid artifact inventory");
    const ids: string[] = [];
    let afterId: string | undefined;
    while (true) {
      const page = await input.list({ compilationId: input.compilation.compilationId, profileId: input.profileId, family, afterId, limit: 256 });
      if (page.some((id, index) => id <= (index ? page[index - 1]! : afterId ?? ""))) throw new Error("canonical artifact inventory page is not ordered");
      ids.push(...page);
      if (ids.length > Number(expected.count)) throw new Error("canonical source compilation artifact inventory changed");
      if (page.length < 256) break;
      afterId = page[page.length - 1];
    }
    if (ids.length !== expected.count || canonicalDigestHex(ids, input.hasher) !== expected.identityDigest) throw new Error("canonical source compilation artifact inventory is incomplete or changed");
  }
}

export function validateSourceCompilationReceipt(receiptValue: JsonValue, models: readonly NgramModelRecord[], hasher: Hasher): void {
  validateSourceCompilationModelInventory(receiptValue, models.map(record => ({ id: record.id, streamId: record.streamId,
    chunk: jsonRecord(jsonRecord(record.modelJson).sourceCompilation).chunk!, modelDigest: canonicalDigestHex(modelMaterial(record), hasher) })), hasher);
}

export function validateSourceCompilationModelInventory(receiptValue: JsonValue,
  models: readonly { id: string; streamId: string; chunk: JsonValue; modelDigest: string }[], hasher: Hasher): void {
  const receipt = jsonRecord(receiptValue);
  const { compilationId, modelInventory, ...common } = receipt;
  if (compilationId !== canonicalDigestHex(common, hasher) || !Array.isArray(modelInventory)) throw new Error("canonical source compilation receipt changed");
  if (modelInventory.length !== models.length || modelInventory.length > 1) throw new Error("canonical source compilation model inventory is incomplete or changed");
  const actual = [...models].sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
  const expected = [...modelInventory].sort((left, right) => String(jsonRecord(left).id) < String(jsonRecord(right).id) ? -1 : String(jsonRecord(left).id) > String(jsonRecord(right).id) ? 1 : 0);
  if (canonicalDigestHex(actual, hasher) !== canonicalDigestHex(expected, hasher)) throw new Error("canonical source compilation model inventory is incomplete or changed");
}
