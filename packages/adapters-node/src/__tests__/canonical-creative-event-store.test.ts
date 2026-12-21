// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { canonicalStringify, createClock, createHasher, createIdFactory, createLanguageAcquisitionEngine,
  createUniversalCreativeEventConstructionCompiler, createLanguageMemoryRuntime, compileLanguageTrainingBatch, deriveUniversalCreativeEvent, hashEvent, hydrateLanguageConstructionPatterns,
  informationLabelAllowsRead, requestSeedLanguagePattern, type EvidenceSpan, type InformationLabel,
  type JsonValue, type LanguagePatternRecord, type ScceEvent } from "@scce/kernel";
import { PostgresStorageAdapter } from "../postgres.js";
import { canonicalCreativeEventSchemaStatements, createCanonicalCreativeEventCodec } from "../canonical-creative-event-store.js";
import { CREATIVE_EVENT_NORMALIZATION_SCHEMA, CREATIVE_EVENT_NORMALIZATION_TABLES, CREATIVE_EVENT_OCCURRENCE_REFERENCE_SCHEMA,
  CREATIVE_EVENT_SOURCE_DERIVED_STORAGE_SCHEMA, creativeEventStorageJson, normalizeCreativeEventPage, reconstructCreativeEventPage,
  type CreativeEventDomainRecord, type CreativeEventOwner } from "../creative-event-normalization.js";
import { DECODED_JSON_BYTE_LEDGER_KEY, decodedJsonByteLengths } from "../durable-artifact-storage.js";

const hasher = createHasher(), label: InformationLabel = { tenantId: "tenant.owned", principals: [], compartments: [], exportClass: "public", mergePolicy: "same_owner" };
const access = { tenantId: "tenant.owned", principalId: "principal.owned", compartments: [], maximumExportClass: "restricted" as const };
const cold = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("expected object"); return value as Record<string, unknown>;
};
const digest = (value: unknown): string => hasher.digestHex(canonicalStringify(value));
let evidence: EvidenceSpan, patterns: LanguagePatternRecord[], owner: CreativeEventOwner;
beforeAll(() => {
  const text = (JSON.parse(readFileSync(new URL("../../../kernel/src/__tests__/fixtures/dolly-human-16.json", import.meta.url), "utf8")) as { text: string }).text;
  const ids = createIdFactory({ hasher, clock: createClock({ fixedTime: 1 }), deterministicReplay: true, namespace: "canonical-creative" });
  const sourceVersionId = ids.sourceVersionId(text), contentHash = ids.contentHash(text), sourceId = ids.sourceId("dialogue", "fixture://pinned-dolly16"), length = Buffer.byteLength(text);
  evidence = { id: ids.evidenceId({ sourceVersionId, byteStart: 0, byteEnd: length, spanHash: contentHash }), sourceId, sourceVersionId,
    chunkId: ids.chunkId({ sourceVersionId, byteStart: 0, byteEnd: length, chunkHash: contentHash }), contentHash,
    mediaType: "text/plain", byteStart: 0, byteEnd: length, charStart: 0, charEnd: [...text].length, text, textPreview: text,
    languageHints: {}, scriptHints: {}, trustVector: {}, provenance: {}, features: [], status: "promoted", alpha: 1, observedAt: 1, informationLabel: label };
  const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId, text, createdAt: 1 });
  const compiled = createUniversalCreativeEventConstructionCompiler().compile({ profileId: profile.id, evidence: [evidence], hasher, updatedAt: 1 });
  if (compiled.status !== "compiled") throw Error("genuine human source did not compile");
  patterns = (compiled.patterns ?? [compiled.pattern]).filter(pattern => object(pattern.patternJson).bundle).map(pattern => ({ ...pattern, informationLabel: label }));
  owner = { profileId: profile.id, sourceId, sourceVersionId, sourceContentHash: contentHash, evidenceId: evidence.id, evidenceContentHash: contentHash,
    evidenceCharStart: evidence.charStart, evidenceCharEnd: evidence.charEnd, evidenceText: evidence.text, informationLabel: label };
});

const adapters: PostgresStorageAdapter[] = [];
afterEach(async () => { await Promise.all(adapters.splice(0).map(adapter => adapter.close())); });

function fixture(evidenceOverride = evidence, ownerOverride = owner) {
  const evidence = evidenceOverride, owner = ownerOverride;
  const adapter = new PostgresStorageAdapter({ url: "postgres://offline.invalid/none", schema: "canonical_creative", informationAccess: access });
  adapters.push(adapter);
  const components = new Map(CREATIVE_EVENT_NORMALIZATION_TABLES.map(table => [table, new Map<string, Record<string, unknown>>()]));
  const lexicalPages = new Map<string, { id: Buffer; kind: string; member_ids: Buffer[]; value_json: Record<string, unknown> }>();
  const rows = { patterns: [] as Record<string, unknown>[], models: [] as Record<string, unknown>[], events: [] as Record<string, unknown>[] };
  const calls: string[] = [], state = { inserted: 0, source: { ...owner }, promoted: true, sourceLabel: label, head: undefined as unknown };
  const query = async (sql: string, params: unknown[] = []) => {
    calls.push(sql);
    if (sql.includes("lexical-page writer lock")) return { rows: [{ isolation: "read committed" }] };
    if (sql.includes('"creative_event_lexical_pages"')) {
      if (sql.includes("lexical-page insert")) {
        const id = params[0] as Buffer, key = id.toString("hex");
        if (!lexicalPages.has(key)) { lexicalPages.set(key, { id: Buffer.from(id), kind: "lexical_forms_page", member_ids: (params[1] as Buffer[]).map(value => Buffer.from(value)), value_json: JSON.parse(String(params[2])) }); state.inserted++; }
        return { rows: [] };
      }
      const ids = (params[0] as Buffer[]).map(value => value.toString("hex"));
      const selected = [...lexicalPages.values()].filter(row => sql.includes("lexical-page membership") ? row.member_ids.some(id => ids.includes(id.toString("hex"))) : ids.includes(row.id.toString("hex")));
      return { rows: selected.map(row => sql.includes("lexical-page sizes") ? { id: row.id, stored_bytes: Buffer.byteLength(JSON.stringify(row.value_json)) }
        : sql.includes("lexical-page membership") ? { id: row.id } : { ...row, value_json: cold(row.value_json) }) };
    }
    if (sql.includes("SELECT profile.id AS profile_id")) {
      const requested = JSON.parse(String(params[0])) as Array<{ profileId: string; evidenceId: string }>;
      const selected = requested.filter(item => item.profileId === state.source.profileId && item.evidenceId === state.source.evidenceId
        && (!sql.includes("evidence.status='promoted'") || state.promoted) && informationLabelAllowsRead(state.sourceLabel, access));
      return { rows: selected.map(() => ({ profile_id: state.source.profileId, source_id: state.source.sourceId, source_version_id: state.source.sourceVersionId, source_content_hash: state.source.sourceContentHash,
        evidence_id: state.source.evidenceId, evidence_content_hash: state.source.evidenceContentHash, char_start: state.source.evidenceCharStart,
        char_end: state.source.evidenceCharEnd, byte_start: evidence.byteStart, byte_end: evidence.byteEnd,
        profile_source_version_id: state.source.sourceVersionId, has_pooled_binding: false, pooled_profile: null,
        profile_label: state.sourceLabel, source_label: state.sourceLabel, evidence_label: state.sourceLabel })) };
    }
    if (sql.includes('"blobs" blob')) {
      if (params[0] !== state.source.evidenceContentHash) return { rows: [] };
      const content = Buffer.from(String(state.source.evidenceText), "utf8");
      return { rows: [{ content, byte_length: String(content.byteLength), range_parent_hash: null, range_start: null,
        range_end: null, archive_reference: null, archive: null }] };
    }
    const table = CREATIVE_EVENT_NORMALIZATION_TABLES.find(table => sql.includes(`"${table}"`));
    if (table) {
      const saved = components.get(table)!;
      if (sql.startsWith("INSERT INTO")) {
        for (const row of JSON.parse(String(params[0])) as Record<string, unknown>[]) if (!saved.has(String(row.id))) { saved.set(String(row.id), cold(row)); state.inserted++; }
        return { rows: [] };
      }
      if (sql.includes("AS expected")) {
        const expected = JSON.parse(String(params[0])) as Record<string, unknown>[];
        return { rows: expected.filter(row => saved.has(String(row.id)) && creativeEventStorageJson(saved.get(String(row.id))) === creativeEventStorageJson(row)).map(row => ({ id: row.id })) };
      }
      const ids = params[0] as string[];
      return { rows: ids.flatMap(id => { const row = saved.get(id); return row && (!row.information_label || informationLabelAllowsRead(row.information_label as InformationLabel, access)) ? [cold(row)] : []; }) };
    }
    if (sql.includes("INSERT INTO") && sql.includes('"language_patterns"')) {
      rows.patterns = (JSON.parse(String(params[0])) as Record<string, unknown>[]).map(row => ({ ...row, evidence_ids: row.evidence_ids_json, updated_at: new Date(Number(row.updated_at_ms)) }));
    } else if (sql.includes("INSERT INTO") && sql.includes('"induced_language_models"')) {
      if (!rows.models.some(row => row.id === params[0])) rows.models.push({ id: params[0], training_plan_id: params[1], model_json: JSON.parse(String(params[2])), information_label: JSON.parse(String(params[5])), created_at: new Date(Number(params[6])) });
    } else if (sql.includes("INSERT INTO") && sql.includes("(id, episode_id")) {
      const [id, episode_id, type_id, t, payload, parents, hash, ledger_hash, ledger_position] = params;
      rows.events.push({ id, episode_id, type_id, t, payload_json: JSON.parse(String(payload)), parents, hash, ledger_hash, ledger_position });
    } else if (sql.includes("INSERT INTO") && sql.includes("storage_meta")) state.head = JSON.parse(String(params[1]));
    if (sql.includes("event_ledger_position_snapshot")) return { rows: [{head:state.head??null,present:rows.events.length>0,unpositioned:rows.events.some(row=>row.ledger_position==null),tail_position:rows.events.length?String(rows.events.length):null}] };
    if (sql.startsWith("SELECT value_json")) return { rows: state.head ? [{ value_json: state.head }] : [] };
    if (sql.startsWith("SELECT id, hash")) return { rows: rows.events.filter(row => (params[0] as string[]).includes(String(row.id))) };
    if (sql.startsWith("SELECT id, information_label")) return { rows: [] };
    if (!sql.includes("INSERT INTO") && sql.includes('"induced_language_models"')) return { rows: rows.models };
    if (sql.includes("pattern_headers AS MATERIALIZED")) return { rows: rows.patterns.map(row => {
      if (!sql.includes("CASE WHEN pattern.pattern_schema='scce.request_requirement_pattern.v1' THEN pattern.decoded_artifact_jsonb_bytes ELSE NULL::numeric END AS decoded_jsonb_bytes")) return row;
      const pattern: LanguagePatternRecord = { id: String(row.id), profileId: String(row.profile_id), patternKind: "semantic_role", support: Number(row.support), entropy: Number(row.entropy),
        patternJson: row.pattern_json as JsonValue, evidenceIds: evidence.id ? [evidence.id] : [], updatedAt: 1 };
      return { ...row, pattern_json: requestSeedLanguagePattern(pattern).patternJson };
    }) };
    if (sql.startsWith("SELECT *") && sql.includes('"events"')) return { rows: rows.events };
    return { rows: [] };
  };
  const client = { query, release() {} };
  (adapter.pool as unknown as { connect: () => Promise<unknown> }).connect = async () => client;
  (adapter.pool as unknown as { query: typeof query }).query = query;
  return { adapter, rows, components, lexicalPages, calls, state };
}

describe("canonical creative-event domain normalization", () => {
  it("encodes and decodes values without event bundles without opening a database transaction", async () => {
    const codec = createCanonicalCreativeEventCodec({ table: name => `"pure"."${name}"`,
      query: async () => { throw Error("unexpected SQL query"); }, transaction: async () => { throw Error("unexpected transaction"); },
      requireWritableInformationLabel: value => value ?? label, informationAccessPredicate: () => ({ sql: "TRUE", params: [] }), internedInformationAccessPredicate: () => ({ sql: "TRUE", params: [] }) });
    const original = { retained: { exact: "🧪é\u0000雪" }, unrelated: { schema: "fixture.non_join.v1" } };
    const encoded = await codec.encodeMany([{ value: original }]);
    expect(await codec.decodeMany(cold(encoded))).toEqual([original]);
    expect(await codec.encode({ retained: "pure" })).toEqual({ retained: "pure" });
  });
  it("cold-restores actual learner agent frames through the production canonical codec", async () => {
    const events = patterns.flatMap(pattern => object(object(pattern.patternJson).bundle).events as Array<{
      id: string; valencyId: string; argumentFrame: { bindings: Array<{ roleId: string }> }
    }>);
    const agentOnly = events.filter(event => event.argumentFrame.bindings.length === 1
      && event.argumentFrame.bindings[0]!.roleId === "scce.role.agent");
    const mixed = events.filter(event => event.argumentFrame.bindings.some(port => port.roleId === "scce.role.agent")
      && event.argumentFrame.bindings.some(port => port.roleId === "scce.role.patient"));
    expect(agentOnly.length).toBeGreaterThan(0);
    expect(mixed.length).toBeGreaterThan(0);
    expect(agentOnly.every(event => event.valencyId === "scce.valency.agent")).toBe(true);
    const { adapter } = fixture();
    await adapter.languageMemory.putLanguagePatterns!(patterns);
    const restored = await adapter.languageMemory.listLanguagePatterns({ patternIds: patterns.map(pattern => pattern.id),
      limit: patterns.length, maxTotalJsonBytes: patterns.reduce((sum, pattern) => sum + decodedJsonByteLengths(pattern.patternJson).decodedJsonbBytes, 0), requireComplete: true });
    expect(restored.map(pattern => pattern.patternJson)).toEqual(patterns.map(pattern => pattern.patternJson));
    const original = hydrateLanguageConstructionPatterns({ patterns, evidence: [evidence], hasher });
    const decoded = hydrateLanguageConstructionPatterns({ patterns: restored, evidence: [evidence], hasher });
    expect(decoded).toEqual(original);
    const restoredIds = new Set(decoded.bundles.flatMap(bundle => bundle.creativeEvents?.map(event => event.id) ?? []));
    expect(agentOnly.some(event => restoredIds.has(event.id))).toBe(true);
    expect(mixed.some(event => restoredIds.has(event.id))).toBe(true);
    const bundle = object(object(patterns[0]!.patternJson).bundle);
    const mutated = cold(bundle), invalidEvents = mutated.events as Array<Record<string, unknown>>;
    const frame = object(invalidEvents[0]!.argumentFrame);
    (frame.bindings as Array<Record<string, unknown>>)[0]!.roleId = "scce.role.unsupported";
    const owners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), owner]]);
    expect(() => normalizeCreativeEventPage({ bundle: mutated, owners })).toThrow("invalid canonical creative-event normalization");
  });

  it("cold-replays learned partial creative correspondences through the canonical PostgreSQL ledger codec", async () => {
    const pair = JSON.parse(readFileSync(new URL("../../../kernel/src/__tests__/fixtures/dolly-human-creative-pair.json", import.meta.url), "utf8"));
    const ids = createIdFactory({ hasher, clock: createClock({ fixedTime: 1 }), deterministicReplay: true, namespace: "canonical.partial" });
    const sourceVersionId = ids.sourceVersionId(pair.text), contentHash = ids.contentHash(pair.text), length = Buffer.byteLength(pair.text);
    const premise: EvidenceSpan = { ...evidence, id: ids.evidenceId({ sourceVersionId, byteStart: 0, byteEnd: length, spanHash: contentHash }),
      sourceVersionId, contentHash, byteStart: 0, byteEnd: length, charStart: 0, charEnd: [...pair.text].length, text: pair.text, textPreview: pair.text };
    const profile = createLanguageAcquisitionEngine({ idFactory: ids }).acquire({ sourceVersionId, text: pair.text, createdAt: 1 });
    const runtime = createLanguageMemoryRuntime({ hasher, idFactory: ids });
    const learned = compileLanguageTrainingBatch({ runtime, hasher, batch: { streamId: "fixture://canonical.partial", sourceSystem: "dialogue",
      profile, sourceVersionId, text: pair.text, evidence: [premise], transcriptTurns: pair.turns, createdAt: 1, retainNgramObservations: false } });
    const ownedPatterns = learned.patterns.map(pattern => ({ ...pattern, informationLabel: label }));
    const ownerForPair = { ...owner, profileId: profile.id, sourceVersionId, sourceContentHash: contentHash,
      evidenceId: premise.id, evidenceContentHash: contentHash, evidenceCharStart: 0, evidenceCharEnd: premise.charEnd, evidenceText: premise.text };
    const { adapter } = fixture(premise, ownerForPair);
    const codec = createCanonicalCreativeEventCodec(adapter);
    const input = { id: "event.partial.creative", episodeId: "episode.partial.creative", typeId: "InducedLanguageModelPersisted", t: 1,
      parents: [], payload: { memoryProjection: { patterns: ownedPatterns } } } as unknown as Omit<ScceEvent, "hash">;
    const event = { ...input, hash: hashEvent(input, [], hasher) };
    const encoded = await codec.encode(event, label);
    expect(JSON.stringify(encoded)).toContain(CREATIVE_EVENT_OCCURRENCE_REFERENCE_SCHEMA);
    const decoded = (await codec.decodeMany([cold(encoded)]))[0] as ScceEvent;
    expect(decoded).toEqual(event);
    expect(hashEvent(decoded, [], hasher)).toBe(event.hash);
    const restoredPatterns = object(object(decoded.payload).memoryProjection).patterns as LanguagePatternRecord[];
    const before = runtime.hydrate({ models: [], patterns: ownedPatterns, constructionEvidence: [premise] });
    const after = createLanguageMemoryRuntime({ hasher, idFactory: ids }).hydrate({ models: [], patterns: restoredPatterns, constructionEvidence: [premise] });
    expect(after).toEqual(before);
    const events = after.importedConstructionBundles.flatMap(bundle => bundle.creativeEvents ?? []);
    expect(after.creativeEventCompatibilityModels.some(model => model.sourceObservations?.some(row =>
      row.request.sourceAuthority === "creative" && row.bindings.length < events.find(event => event.id === row.eventId)!.argumentFrame.bindings.length))).toBe(true);
  });

  it("stores shared definitions once and cold-restores every genuine event through the production pattern API", async () => {
    const { adapter, rows, components, lexicalPages, calls, state } = fixture();
    if (!adapter.languageMemory.putLanguagePatterns) throw Error("missing batch pattern writer");
    await adapter.languageMemory.putLanguagePatterns(patterns);
    expect(components.get("creative_event_templates")!.size).toBe(2);
    expect(components.get("creative_event_lexemes")!.size).toBe(0);
    expect(lexicalPages.size).toBe(0);
    expect(components.get("creative_event_witnesses")!.size).toBe(1);
    expect(components.get("creative_event_occurrences")!.size).toBe(patterns.length);
    for (const row of rows.patterns) {
      const stored = object(row.pattern_json), original = patterns.find(pattern => pattern.id === row.id)!;
      expect(object(object(stored.bundle).events).schema).toBe(CREATIVE_EVENT_OCCURRENCE_REFERENCE_SCHEMA);
      expect(object(stored[DECODED_JSON_BYTE_LEDGER_KEY])).toMatchObject(decodedJsonByteLengths(original.patternJson));
      const { events: _events, ...headers } = object(stored.bundle), { events: _originalEvents, ...originalHeaders } = object(object(original.patternJson).bundle);
      expect(headers).toEqual(originalHeaders);
    }
    const restored = await adapter.languageMemory.listLanguagePatterns({ patternIds: patterns.map(pattern => pattern.id), limit: patterns.length,
      maxTotalJsonBytes: patterns.reduce((sum, pattern) => sum + decodedJsonByteLengths(pattern.patternJson).decodedJsonbBytes, 0), requireComplete: true });
    expect(restored.map(pattern => digest(pattern.patternJson))).toEqual(patterns.map(pattern => digest(pattern.patternJson)));
    expect(hydrateLanguageConstructionPatterns({ patterns: restored, evidence: [evidence], hasher }))
      .toEqual(hydrateLanguageConstructionPatterns({ patterns, evidence: [evidence], hasher }));
    const insertions = state.inserted;
    await adapter.languageMemory.putLanguagePatterns(patterns);
    expect(state.inserted).toBe(insertions);
    const beforeSeed = calls.length;
    const seed = await adapter.languageMemory.listLanguagePatterns({ view: "request_seed", profileIds: [owner.profileId], maxTotalJsonBytes: 8192 });
    expect(seed.map(pattern => pattern.patternJson)).toEqual(patterns.map(pattern => requestSeedLanguagePattern(pattern).patternJson));
    expect(calls.slice(beforeSeed).some(sql => CREATIVE_EVENT_NORMALIZATION_TABLES.some(table => sql.includes(`"${table}"`)))).toBe(false);
    expect(calls.slice(beforeSeed).some(sql => sql.includes("SELECT profile.id AS profile_id"))).toBe(false);
  });

  it("reuses the same canonical records in immutable ledger payloads without changing replay hashes", async () => {
    const { adapter, components, rows, state } = fixture();
    const count = state.inserted;
    const input = { id: "event.genuine.creative", episodeId: "episode.owned", typeId: "InducedLanguageModelPersisted", t: 1, parents: [],
      payload: { memoryProjection: { patterns } } } as unknown as Omit<ScceEvent, "hash">;
    const event = { ...input, hash: hashEvent(input, [], hasher) };
    await adapter.events.append(event);
    expect(state.inserted).toBeGreaterThan(count);
    const canonicalInsertions = state.inserted;
    expect(components.get("creative_event_occurrences")!.size).toBe(patterns.length);
    expect(JSON.stringify(rows.events[0]!.payload_json).includes(CREATIVE_EVENT_OCCURRENCE_REFERENCE_SCHEMA)).toBe(true);
    const restored = (await adapter.events.readEpisode(event.episodeId))[0]!;
    expect(restored).toEqual(event);
    expect(hashEvent(restored, [], hasher)).toBe(event.hash);
    expect((await adapter.events.readRange({ episodeId: event.episodeId }))[0]).toEqual(event);
    await adapter.events.append(event);
    expect(rows.events).toHaveLength(1);
    expect(state.inserted).toBe(canonicalInsertions);
  });

  it("rejects changed canonical owners, inaccessible labels, missing components and understated decoded budgets", async () => {
    for (const mutate of [
      (f: ReturnType<typeof fixture>) => { f.state.source = { ...owner, sourceVersionId: "foreign.version" }; },
      (f: ReturnType<typeof fixture>) => { f.state.source = { ...owner, evidenceContentHash: "changed.hash" }; },
      (f: ReturnType<typeof fixture>) => { f.state.source = { ...owner, sourceContentHash: "changed.raw.source.hash" }; },
      (f: ReturnType<typeof fixture>) => { f.state.sourceLabel = { ...label, tenantId: "tenant.foreign", exportClass: "restricted", principals: ["foreign"] }; },
      (f: ReturnType<typeof fixture>) => { f.components.get("creative_event_templates")!.clear(); },
      (f: ReturnType<typeof fixture>) => { object(object(f.rows.patterns[0]!.pattern_json)[DECODED_JSON_BYTE_LEDGER_KEY]).decodedJsonBytes = 1; }
    ]) {
      const f = fixture(); await f.adapter.languageMemory.putLanguagePattern(patterns[0]!); mutate(f);
      let rejected: unknown;
      try { await f.adapter.languageMemory.listLanguagePatterns({ patternIds: [patterns[0]!.id] }); } catch (error) { rejected = error; }
      expect(rejected).toBeInstanceOf(Error);
    }
    const f = fixture(); f.state.promoted = false;
    await expect(f.adapter.languageMemory.putLanguagePattern(patterns[0]!)).rejects.toThrow("source owner missing");
    expect([...f.components.values()].every(rows => rows.size === 0)).toBe(true);
  });

  it("preserves array-root event payloads and their immutable public hashes", async () => {
    const { adapter, rows } = fixture();
    const input = { id: "event.genuine.array", episodeId: "episode.array", typeId: "InducedLanguageModelPersisted", t: 1, parents: [],
      payload: patterns.map(pattern => pattern.patternJson) } as unknown as Omit<ScceEvent, "hash">;
    const event = { ...input, hash: hashEvent(input, [], hasher) };
    await adapter.events.append(event);
    expect(JSON.stringify(rows.events[0]!.payload_json).includes(CREATIVE_EVENT_OCCURRENCE_REFERENCE_SCHEMA)).toBe(true);
    const restored = (await adapter.events.readEpisode(event.episodeId))[0]!;
    expect(restored).toEqual(event);
    expect(Array.isArray(restored.payload)).toBe(true);
    expect(hashEvent(restored, [], hasher)).toBe(event.hash);
  });

  it("checks historical source ownership before hydrating shared lexical pages", async () => {
    const f = fixture(); await f.adapter.languageMemory.putLanguagePattern(patterns[0]!);
    f.state.source.sourceContentHash = "changed.owner";
    const before = f.calls.length;
    await expect(f.adapter.languageMemory.listLanguagePatterns({ patternIds: [patterns[0]!.id] })).rejects.toThrow("changed canonical source witness");
    expect(f.calls.slice(before).some(sql => sql.includes("lexical-page read"))).toBe(false);
  });

  it("shares pure definitions across independent owner scopes while retaining all contextual identities", () => {
    const bundle = object(object(patterns[0]!.patternJson).bundle), owners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), owner]]);
    const first = normalizeCreativeEventPage({ bundle, owners });
    const secondOwner = { ...owner, profileId: "profile.independent", sourceId: "source.independent", sourceVersionId: "version.independent", evidenceId: "evidence.independent" };
    const secondBundle = { ...bundle, profileId: secondOwner.profileId, events: (bundle.events as Parameters<typeof deriveUniversalCreativeEvent>[0][])
      .map(event => deriveUniversalCreativeEvent({ ...event, profileId: secondOwner.profileId, sourceVersionId: secondOwner.sourceVersionId, evidenceId: secondOwner.evidenceId }, hasher)) };
    const second = normalizeCreativeEventPage({ bundle: secondBundle, owners: new Map([[creativeEventStorageJson([secondOwner.profileId, secondOwner.evidenceId]), secondOwner]]) });
    expect(first.records.creative_event_lexemes).toEqual([]);
    expect(first.records.creative_event_occurrences[0]!.value).toMatchObject({ storageEncoding: CREATIVE_EVENT_SOURCE_DERIVED_STORAGE_SCHEMA });
    expect(first.records.creative_event_occurrences[0]!.value).not.toHaveProperty("lexemes");
    expect(second.records.creative_event_templates.map(row => row.id)).toEqual(first.records.creative_event_templates.map(row => row.id));
    expect(second.records.creative_event_lexemes.map(row => row.id)).toEqual(first.records.creative_event_lexemes.map(row => row.id));
    expect(second.reference.pageId).not.toBe(first.reference.pageId);
    const records = new Map<string, CreativeEventDomainRecord>();
    for (const rows of Object.values(second.records)) for (const row of rows) records.set(row.id, cold(row));
    const secondOwners = new Map([[creativeEventStorageJson([secondOwner.profileId, secondOwner.evidenceId]), secondOwner]]);
    expect(reconstructCreativeEventPage({ reference: second.reference, records, owners: secondOwners })).toEqual(secondBundle.events);
  });

  it("retains the exact lexical-record fallback when source derivation is unavailable", () => {
    const bundle = object(object(patterns[0]!.patternJson).bundle);
    const { evidenceText: _text, ...legacyOwner } = owner;
    const owners = new Map([[creativeEventStorageJson([legacyOwner.profileId, legacyOwner.evidenceId]), legacyOwner]]);
    const plan = normalizeCreativeEventPage({ bundle, owners });
    expect(plan.records.creative_event_lexemes.length).toBeGreaterThan(0);
    expect(plan.records.creative_event_occurrences[0]!.value).not.toHaveProperty("storageEncoding");
    const records = new Map<string, CreativeEventDomainRecord>();
    for (const rows of Object.values(plan.records)) for (const row of rows) records.set(row.id, cold(row));
    expect(reconstructCreativeEventPage({ reference: plan.reference, records })).toEqual(bundle.events);
  });

  it("preserves Unicode, NUL and future JSON extensions without repairing noncanonical identities", () => {
    const bundle = cold(object(object(patterns[0]!.patternJson).bundle)), events = bundle.events as Parameters<typeof deriveUniversalCreativeEvent>[0][];
    const changed = { ...events[0]!, futureData: JSON.parse('{"__proto__":"owned","text":"雪🧭\\u0000","values":[false,null,12.5]}'),
      argumentFrame: { ...events[0]!.argumentFrame, futureFrame: { retained: true } } };
    events[0] = deriveUniversalCreativeEvent(changed, hasher);
    const owners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), owner]]), plan = normalizeCreativeEventPage({ bundle, owners });
    const records = new Map<string, CreativeEventDomainRecord>();
    for (const rows of Object.values(plan.records)) for (const row of rows) records.set(row.id, cold(row));
    const restored = reconstructCreativeEventPage({ reference: plan.reference, records, owners });
    expect(creativeEventStorageJson(restored)).toBe(creativeEventStorageJson(events));
    object(restored[0]!.futureData).text = "changed";
    expect(creativeEventStorageJson(reconstructCreativeEventPage({ reference: plan.reference, records, owners }))).toBe(creativeEventStorageJson(events));
    const invalid = cold(bundle); object((invalid.events as unknown[])[0]).id = "forged";
    expect(() => normalizeCreativeEventPage({ bundle: invalid, owners })).toThrow("noncanonical");
    object((invalid.events as unknown[])[0]).compilerId = "compiler.unknown";
    expect(() => normalizeCreativeEventPage({ bundle: invalid, owners })).toThrow("unsupported");
  });

  it("reuses immutable owner codepoints and domain hashes only within one synchronous page reconstruction", () => {
    const bundle = object(object(patterns[0]!.patternJson).bundle);
    const owners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), owner]]);
    const plan = normalizeCreativeEventPage({ bundle, owners });
    expect((bundle.events as unknown[]).length).toBeGreaterThan(4);
    let textReads = 0;
    const observedOwner = { ...owner };
    Object.defineProperty(observedOwner, "evidenceText", { get: () => { textReads++; return owner.evidenceText; }, enumerable: true });
    const observedOwners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), observedOwner]]);
    const records = new Map<string, CreativeEventDomainRecord>(), verifications = new Map<string, number>();
    for (const rows of Object.values(plan.records)) for (const input of rows) {
      const row = cold(input), id = row.id;
      Object.defineProperty(row, "id", { get: () => { verifications.set(id, (verifications.get(id) ?? 0) + 1); return id; }, enumerable: true });
      records.set(id, row);
    }
    const restored = reconstructCreativeEventPage({ reference: plan.reference, records, owners: observedOwners });
    expect(creativeEventStorageJson(restored)).toBe(creativeEventStorageJson(bundle.events));
    expect(textReads).toBe(2); // typeof and spread, once for the entire source owner rather than once per event.
    expect([...verifications.values()].every(count => count === 1)).toBe(true);
    expect(verifications.size).toBe(records.size);
    reconstructCreativeEventPage({ reference: plan.reference, records, owners: observedOwners });
    expect(textReads).toBe(4);
    expect([...verifications.values()].every(count => count === 2)).toBe(true);
  });

  it("rechecks changed domain values and same-object owner text on every separate reconstruction", () => {
    const bundle = object(object(patterns[0]!.patternJson).bundle), mutableOwner = { ...owner };
    const owners = new Map([[creativeEventStorageJson([owner.profileId, owner.evidenceId]), mutableOwner]]);
    const plan = normalizeCreativeEventPage({ bundle, owners });
    const records = new Map<string, CreativeEventDomainRecord>();
    for (const rows of Object.values(plan.records)) for (const row of rows) records.set(row.id, cold(row));
    const read = () => reconstructCreativeEventPage({ reference: plan.reference, records, owners });
    expect(creativeEventStorageJson(read())).toBe(creativeEventStorageJson(bundle.events));
    mutableOwner.evidenceText = "x";
    expect(read).toThrow("invalid canonical");
    mutableOwner.evidenceText = owner.evidenceText;
    expect(creativeEventStorageJson(read())).toBe(creativeEventStorageJson(bundle.events));
    const template = records.get(plan.records.creative_event_templates[0]!.id)!;
    template.value.tenseId = "scce.tense.future";
    expect(read).toThrow("invalid canonical");
  });

  it("retains four logical domain tables and adds indexed lexical pages while keeping contextual labels", () => {
    const ddl = canonicalCreativeEventSchemaStatements('"test"');
    expect(ddl).toHaveLength(6);
    for (const table of CREATIVE_EVENT_NORMALIZATION_TABLES) expect(ddl.some(sql => sql.includes(`.${table} (`))).toBe(true);
    expect(ddl.filter(sql => sql.includes("information_label JSONB NOT NULL"))).toHaveLength(2);
    expect(ddl.filter(sql => sql.includes("CREATE TABLE")).every(sql => sql.includes("PRIMARY KEY") && sql.includes("CHECK(kind="))).toBe(true);
    expect(ddl.some(sql => sql.includes("USING GIN(member_ids)") && sql.includes("fastupdate=off"))).toBe(true);
    expect(CREATIVE_EVENT_NORMALIZATION_SCHEMA).toBe("scce.creative_event_normalization.v1");
  });
});
