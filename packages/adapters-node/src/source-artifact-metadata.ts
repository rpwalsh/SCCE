// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { canonicalDigestHex, canonicalStringify, createHasher, normalizeInformationLabel, REQUEST_SEED_PATTERN_JSON_FIELDS, REQUEST_SEED_FRAME_JSON_FIELDS, CREATIVE_SELECTOR_PATTERN_JSON_FIELDS, toJsonValue, validateSourceLanguageCompilationHeader, type SourceId, type SourceVersionId, type ContentHash, type InformationLabel } from "@scce/kernel";
import { profileSourceOwnershipSql } from "./pooled-profile-ownership.js";
import { DECODED_JSON_BYTE_LEDGER_KEY, DECODED_JSON_BYTE_LEDGER_SCHEMA, decodedJsonByteLengths } from "./durable-artifact-storage.js";
import type { CreativeEventStorageHost } from "./canonical-creative-event-store.js";

export const SOURCE_ARTIFACT_METADATA_KEY = "_scceSourceArtifactMetadata";
export const SOURCE_ARTIFACT_METADATA_SCHEMA = "scce.source_artifact_metadata.v1";
export const SOURCE_ARTIFACT_METADATA_REF_SCHEMA = "scce.source_artifact_metadata_ref.v1";
export const SOURCE_ARTIFACT_METADATA_INDEX_REF_SCHEMA = "scce.source_artifact_metadata_ref.v2";
export const LEXICAL_SELECTOR_PATTERN_JSON_FIELDS = ["schema", "entries"] as const;
const hasher = createHasher();
const record = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const fail = (): never => { throw new Error("canonical source artifact metadata is missing, inaccessible or changed"); };
// Shared scalar provenance is factored into the compilation receipt by
// default: decode reconstructs the logical record exactly, so the only
// scalars that must stay physical are the ones SQL reads before logical
// hydration -- expression/generated-column indexes and WHERE roots over
// unit/pattern/frame/model JSON (`sourceSystem` ranked indexes,
// `sourceCompilationId` inventory, frame `profileId`/`surface`, pattern
// `schema`/`formalLanguage`/`bindingId`/`anchor` lookups, model identity).
// The previous allowlist factored only a handful of named scalars, so every
// other shared scalar the trainer stamped on each row (dump/index paths,
// corpus name, page/revision/block identity, lane, recipe) was duplicated
// verbatim on every language unit: measured 1,308 B average unit metadata
// on a 166-article SimpleWiki slice, ~185 units per article.
const SQL_INLINE_SCALAR_FIELDS = new Set([
  "sourceSystem", "sourceCompilationId", "schema", "profileId", "sourceVersionId",
  "surface", "formalLanguage", "parameterCount", "bindingId", "anchor",
  "componentRecipe", "language", "languageHint", "modelId", "relativePath", "streamUri"
]);
const QUERY_ROOTS = new Set<string>([...REQUEST_SEED_PATTERN_JSON_FIELDS, ...REQUEST_SEED_FRAME_JSON_FIELDS, "graphBoundConstructions", "lexicalClasses", "sourceCompilation", "compilation", "inheritedMetadata", "bundle", "segmentationWitness", "profileBinding", "sourceDependencies", "requestDependencies", "trainingWitnesses", "pooledSourceBinding", "requirementCoefficients", "model", "identity", "sourceAdmission", "sourceMetadataBinding", "transcriptArchive"]);
interface Input { artifactFamily?: "language_pattern" | "language_unit"; value: unknown; logicalValue?: unknown; profileId?: string; sourceVersionId?: string; informationLabel?: InformationLabel }
interface Holder { id: string; profile_id: string; pattern_json: Record<string, unknown>; information_label: InformationLabel }
interface ValidatedHolder { metadata: Record<string, unknown>; digest: string; compilationId: string; profileId: string; sourceVersionId: unknown; label: string }
interface Reference { keys: string[]; introducedLedger: boolean; recordDigest: string }
const same = (a: unknown, b: unknown): boolean => canonicalStringify(a) === canonicalStringify(b);
const compilationId = (value: Record<string, unknown>): string | undefined => typeof value.sourceCompilationId === "string" ? value.sourceCompilationId
  : typeof record(value.sourceCompilation)?.compilationId === "string" ? record(value.sourceCompilation)!.compilationId as string : undefined;

/** Storage-only normalization. The public record is reconstructed exactly; no learned payload is inferred. */
export function createSourceArtifactMetadataCodec(host: Omit<CreativeEventStorageHost, "transaction">) {
  async function holders(inputs: readonly Input[], encoding: boolean): Promise<Map<string, Holder>> {
    const ids = [...new Set(inputs.flatMap(input => {
      const root = record(input.value); if (!root) return [];
      const reference = record(root[SOURCE_ARTIFACT_METADATA_KEY]);
      if (reference) {
        if (reference.schema === SOURCE_ARTIFACT_METADATA_INDEX_REF_SCHEMA) {
          const id = compilationId(root); return id ? [`source.language.compilation.${id}`] : fail();
        }
        return typeof reference.receiptId === "string" ? [reference.receiptId] : fail();
      }
      const id = encoding ? compilationId(root) : undefined;
      return id ? [`source.language.compilation.${id}`] : [];
    }))];
    const result = new Map<string, Holder>();
    for (let offset = 0; offset < ids.length; offset += 128) {
      const params: unknown[] = [ids.slice(offset, offset + 128)];
      const access = host.informationAccessPredicate("receipt", params.length + 1); params.push(...access.params);
      const profileAccess = host.informationAccessPredicate("profile", params.length + 1); params.push(...profileAccess.params);
      const ownership = profileSourceOwnershipSql(host, params, "profile");
      const versionAccess = host.internedInformationAccessPredicate!("version", params.length + 1); params.push(...versionAccess.params);
      const rows = await host.query<Holder>(`SELECT receipt.id,receipt.profile_id,receipt.pattern_json,receipt.information_label
        FROM ${host.table("language_patterns")} receipt JOIN ${host.table("language_profiles")} profile ON profile.id=receipt.profile_id
        JOIN ${host.table("source_versions")} version ON version.id=receipt.pattern_json->'compilation'->>'sourceVersionId'
          AND version.source_id=receipt.pattern_json->'compilation'->>'sourceId'
          AND version.content_hash=receipt.pattern_json->'compilation'->>'contentHash'
          AND profile.source_version_id=version.id
        WHERE receipt.id=ANY($1::text[]) AND receipt.pattern_kind='source_compilation' AND ${access.sql} AND ${profileAccess.sql} AND ${versionAccess.sql} AND ${ownership}`, params);
      for (const row of rows) result.set(row.id, row);
    }
    return result;
  }
  function validateBase(holder: Holder): ValidatedHolder | undefined {
    const compilation = record(holder.pattern_json.compilation), shared = record(holder.pattern_json.inheritedMetadata);
    if (!shared) return undefined;
    const metadata = record(shared.value);
    const { compilationId: id, modelInventory: _inventory, ...header } = compilation ?? {};
    if (holder.pattern_json.schema !== "scce.source_language_compilation_receipt.v1" || compilation?.schema !== "scce.source_language_compilation.v1"
      || typeof compilation.compilerRecipe !== "string" || !metadata || shared.schema !== SOURCE_ARTIFACT_METADATA_SCHEMA || typeof shared.digest !== "string"
      || shared.digest !== canonicalDigestHex(metadata, hasher) || record(compilation?.options)?.artifactMetadataDigest !== shared.digest
      || typeof id !== "string" || holder.id !== `source.language.compilation.${id}` || canonicalDigestHex(header, hasher) !== id
      || compilation?.profileId !== holder.profile_id) return fail();
    try {
      validateSourceLanguageCompilationHeader({ owner: { sourceId: header.sourceId as SourceId, sourceVersionId: header.sourceVersionId as SourceVersionId,
        contentHash: header.contentHash as ContentHash }, profileId: holder.profile_id, sourceSystem: String(header.sourceSystem), hasher,
        modelJson: toJsonValue({ profileId: holder.profile_id, sourceVersionId: header.sourceVersionId, sourceCompilation: { ...header, compilationId: id } }), validationPolicy: "read_stored" });
    } catch { return fail(); }
    return { metadata, digest: shared.digest, compilationId: id, profileId: holder.profile_id,
      sourceVersionId: compilation.sourceVersionId, label: canonicalStringify(normalizeInformationLabel(holder.information_label)) };
  }
  function validate(input: Input, holder: Holder | undefined, expectedId: string,
    validated: Map<Holder, ValidatedHolder | undefined>, expectedDigest?: string): ValidatedHolder | undefined {
    if (!holder) return fail();
    // The owner read and this memo belong only to this single invocation, never another call or database snapshot.
    if (!validated.has(holder)) validated.set(holder, validateBase(holder));
    const shared = validated.get(holder);
    if (!shared) { if (expectedDigest !== undefined) return fail(); return undefined; }
    const root = record(input.value)!;
    if (shared.compilationId !== expectedId || input.profileId !== undefined && input.profileId !== shared.profileId
      || input.sourceVersionId !== undefined && input.sourceVersionId !== shared.sourceVersionId
      || typeof root.profileId === "string" && root.profileId !== shared.profileId
      || input.informationLabel !== undefined && canonicalStringify(normalizeInformationLabel(input.informationLabel)) !== shared.label
      || expectedDigest !== undefined && expectedDigest !== shared.digest) return fail();
    return shared;
  }
  /** Selector fields license only a later full admitted read, which still verifies the complete record digest. */
  async function decodeSelectors(inputs: readonly Input[], fields: readonly string[]): Promise<unknown[]> {
      const owners = await holders(inputs, false), validated = new Map<Holder, ValidatedHolder | undefined>();
      return inputs.map(input => {
        const root = record(input.value); if (!root) return input.value;
        const ref = record(root[SOURCE_ARTIFACT_METADATA_KEY]);
        let shared: ValidatedHolder | undefined, keys: string[] = [];
        if (Object.hasOwn(root, SOURCE_ARTIFACT_METADATA_KEY)) {
          if (!ref || typeof ref.recordDigest !== "string" || typeof ref.introducedLedger !== "boolean") return fail();
          const id = compilationId(root); if (!id) return fail();
          const indexed = ref.schema === SOURCE_ARTIFACT_METADATA_INDEX_REF_SCHEMA;
          if (indexed ? Object.keys(ref).sort().join(",") !== "fieldIndexes,introducedLedger,recordDigest,schema"
            : ref.schema !== SOURCE_ARTIFACT_METADATA_REF_SCHEMA || ref.receiptId !== `source.language.compilation.${id}` || typeof ref.digest !== "string") return fail();
          shared = validate(input, owners.get(`source.language.compilation.${id}`), id, validated, indexed ? undefined : ref.digest as string);
          if (!shared) return fail();
          const dictionary = Object.keys(shared.metadata).sort();
          if (indexed && (!Array.isArray(ref.fieldIndexes) || ref.fieldIndexes.some((position, index, positions) =>
            !Number.isSafeInteger(position) || position < 0 || position >= dictionary.length || index > 0 && position <= positions[index - 1]))) return fail();
          const selected = indexed ? (ref.fieldIndexes as number[]).map(position => dictionary[position]) : ref.keys;
          if (!Array.isArray(selected) || !selected.length || selected.some(key => typeof key !== "string" || QUERY_ROOTS.has(key)
            || key === SOURCE_ARTIFACT_METADATA_KEY || key === DECODED_JSON_BYTE_LEDGER_KEY) || new Set(selected).size !== selected.length) return fail();
          keys = selected as string[];
        }
        const projected: Record<string, unknown> = {};
        for (const key of fields) {
          if (keys.includes(key)) {
            if (!shared || !Object.hasOwn(shared.metadata, key) || Object.hasOwn(root, key)) return fail();
            projected[key] = structuredClone(shared.metadata[key]);
          } else if (Object.hasOwn(root, key)) projected[key] = root[key];
        }
        return projected;
      });
  }
  return {
    async decodeCreativeSelectors(inputs: readonly Input[]): Promise<unknown[]> { return decodeSelectors(inputs, CREATIVE_SELECTOR_PATTERN_JSON_FIELDS); },
    async decodeLexicalSelectors(inputs: readonly Input[]): Promise<unknown[]> { return decodeSelectors(inputs, LEXICAL_SELECTOR_PATTERN_JSON_FIELDS); },
    async encodeMany(inputs: readonly Input[]): Promise<unknown[]> {
      const owners = await holders(inputs, true), validated = new Map<Holder, ValidatedHolder | undefined>();
      return inputs.map(input => {
        const root = record(input.value); if (!root || root.schema === "scce.source_language_compilation_receipt.v1") return input.value;
        if (root[SOURCE_ARTIFACT_METADATA_KEY] !== undefined) return fail();
        const id = compilationId(root); if (!id) return input.value;
        const shared = validate(input, owners.get(`source.language.compilation.${id}`), id, validated); if (!shared) return input.value;
        const keys = Object.keys(shared.metadata).filter(key => !QUERY_ROOTS.has(key) && !SQL_INLINE_SCALAR_FIELDS.has(key)
          && key !== DECODED_JSON_BYTE_LEDGER_KEY && key !== SOURCE_ARTIFACT_METADATA_KEY
          && root[key] !== undefined && same(root[key], shared.metadata[key])
          && (root[key] !== null && typeof root[key] === "object"
            ? !Array.isArray(root[key]) || (root[key] as unknown[]).some(value => value !== null && typeof value === "object")
            : true));
        if (!keys.length) return input.value;
        const existingLedger = record(root[DECODED_JSON_BYTE_LEDGER_KEY]);
        if (Object.hasOwn(root, DECODED_JSON_BYTE_LEDGER_KEY)) {
          if (input.logicalValue === undefined || Object.hasOwn(record(input.logicalValue) ?? {}, DECODED_JSON_BYTE_LEDGER_KEY)) return fail();
          const sizes = decodedJsonByteLengths(input.logicalValue);
          if (existingLedger?.schema !== DECODED_JSON_BYTE_LEDGER_SCHEMA || existingLedger.decodedJsonBytes !== sizes.decodedJsonBytes
            || existingLedger.decodedJsonbBytes !== sizes.decodedJsonbBytes) return fail();
        }
        const next = { ...root }; for (const key of keys) delete next[key];
        const introducedLedger = root[DECODED_JSON_BYTE_LEDGER_KEY] === undefined;
        if (introducedLedger) next[DECODED_JSON_BYTE_LEDGER_KEY] = { schema: DECODED_JSON_BYTE_LEDGER_SCHEMA, ...decodedJsonByteLengths(root) };
        // The compilation identity already binds its metadata digest. Store only
        // selected field positions; repeating that identity, digest and key names
        // on every observation costs more than the factored occurrence itself.
        const dictionary = Object.keys(shared.metadata).sort();
        next[SOURCE_ARTIFACT_METADATA_KEY] = { schema: SOURCE_ARTIFACT_METADATA_INDEX_REF_SCHEMA,
          fieldIndexes: keys.map(key => dictionary.indexOf(key)).sort((a, b) => a - b),
          introducedLedger, recordDigest: canonicalDigestHex(root, hasher) };
        return next;
      });
    },
    async decodeMany(inputs: readonly Input[]): Promise<unknown[]> {
      const owners = await holders(inputs, false), validated = new Map<Holder, ValidatedHolder | undefined>();
      return inputs.map(input => {
        const root = record(input.value); if (!root || !Object.hasOwn(root, SOURCE_ARTIFACT_METADATA_KEY)) return input.value;
        const raw = record(root[SOURCE_ARTIFACT_METADATA_KEY]); if (!raw) return fail();
        if (typeof raw.recordDigest !== "string" || typeof raw.introducedLedger !== "boolean") return fail();
        const id = compilationId(root); if (!id) return fail();
        const receiptId = `source.language.compilation.${id}`;
        const indexed = raw.schema === SOURCE_ARTIFACT_METADATA_INDEX_REF_SCHEMA;
        if (indexed ? Object.keys(raw).sort().join(",") !== "fieldIndexes,introducedLedger,recordDigest,schema"
          : raw.schema !== SOURCE_ARTIFACT_METADATA_REF_SCHEMA || raw.receiptId !== receiptId || typeof raw.digest !== "string") return fail();
        const shared = validate(input, owners.get(receiptId), id, validated, indexed ? undefined : raw.digest as string)!;
        if (!shared) return fail();
        const dictionary = Object.keys(shared.metadata).sort();
        let keys: unknown = raw.keys;
        if (indexed) {
          if (!Array.isArray(raw.fieldIndexes) || raw.fieldIndexes.some((position, index, positions) =>
            !Number.isSafeInteger(position) || position < 0 || position >= dictionary.length || index > 0 && position <= positions[index - 1])) return fail();
          keys = raw.fieldIndexes.map(position => dictionary[position]);
        }
        if (!Array.isArray(keys) || !keys.length || keys.some(key => typeof key !== "string" || QUERY_ROOTS.has(key)
          || key === SOURCE_ARTIFACT_METADATA_KEY || key === DECODED_JSON_BYTE_LEDGER_KEY) || new Set(keys).size !== keys.length) return fail();
        const ref: Reference = { keys: keys as string[], introducedLedger: raw.introducedLedger, recordDigest: raw.recordDigest };
        const next = { ...root }; delete next[SOURCE_ARTIFACT_METADATA_KEY];
        for (const key of ref.keys) { if (!Object.hasOwn(shared.metadata, key) || Object.hasOwn(root, key)) return fail();
          Object.defineProperty(next, key, { value: structuredClone(shared.metadata[key]), enumerable: true, writable: true, configurable: true }); }
        if (ref.introducedLedger) {
          const ledger = record(next[DECODED_JSON_BYTE_LEDGER_KEY]); delete next[DECODED_JSON_BYTE_LEDGER_KEY];
          const sizes = decodedJsonByteLengths(next);
          if (ledger?.schema !== DECODED_JSON_BYTE_LEDGER_SCHEMA || ledger.decodedJsonBytes !== sizes.decodedJsonBytes || ledger.decodedJsonbBytes !== sizes.decodedJsonbBytes) return fail();
        }
        if (canonicalDigestHex(next, hasher) !== ref.recordDigest) return fail();
        return next;
      });
    }
  };
}
