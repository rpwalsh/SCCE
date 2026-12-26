// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  dropGraphEvidenceAssociations,
  rebuildGraphEvidenceAssociations,
  snapshotGraphEvidenceAssociations
} from "../graph-evidence-association-rebuild.js";
import { createPostgresStorageAdapter, type PostgresStorageAdapter } from "../postgres.js";

const liveDatabaseUrl = process.env.SCCE_TEST_DATABASE_URL?.trim();

async function withSchema<T>(run: (storage: PostgresStorageAdapter) => Promise<T>): Promise<T> {
  const schema = `assoc_rebuild_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const storage = createPostgresStorageAdapter({ url: liveDatabaseUrl!, schema });
  try {
    await storage.migrate();
    return await run(storage);
  } finally {
    await storage.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`, []).catch(() => undefined);
    await storage.close();
  }
}

describe.skipIf(!liveDatabaseUrl)("graph evidence association drop/rebuild (W1/S5)", () => {
  it("reproduces the exact association set from a value-keyed snapshot", async () => {
    await withSchema(async storage => {
      const bytes = new TextEncoder().encode("Call me Ishmael.\n");
      const digest = createHash("sha256").update(bytes).digest("hex");
      const contentHash = `sha256_${digest}`;
      const sourceVersionId = `source_version_${digest}`;
      const labelRows = await storage.query<{ id: string }>(
        `INSERT INTO ${storage.table("graph_information_labels")}(information_label) VALUES ('{"classification":"public"}'::jsonb) RETURNING id`);
      const labelId = labelRows[0]!.id;
      await storage.query(
        `INSERT INTO ${storage.table("blobs")}(content_hash, media_type, byte_length, content) VALUES ($1, 'text/plain', $2, $3)`,
        [contentHash, bytes.byteLength, Buffer.from(bytes)]);
      await storage.query(
        `INSERT INTO ${storage.table("sources")}(id, namespace, canonical_uri, first_seen_at, last_seen_at)
         VALUES ('source.rebuild-test', 'test', 'test://rebuild', NOW(), NOW())`);
      await storage.query(
        `INSERT INTO ${storage.table("source_versions")}(id, source_id, content_hash, media_type, observed_at, byte_length, trust_vector, metadata_json, information_label_id)
         VALUES ($1, 'source.rebuild-test', $2, 'text/plain', NOW(), $3, '{}'::jsonb, '{}'::jsonb, $4)`,
        [sourceVersionId, contentHash, bytes.byteLength, labelId]);
      await storage.query(
        `INSERT INTO ${storage.table("evidence_spans")}(id, source_id, source_version_id, chunk_id, content_hash, media_type,
           byte_start, byte_end, char_start, char_end, text_preview, language_hints, script_hints, trust_vector,
           provenance_json, features, status, alpha, observed_at, information_label_id)
         VALUES ('evidence_span.rebuild_test', 'source.rebuild-test', $1, 'chunk.1', $2, 'text/plain',
           0, $3, 0, $3, 'Call me Ishmael.', '[]'::jsonb, '[]'::jsonb, '{}'::jsonb,
           '{}'::jsonb, '{}', 'promoted', 1, NOW(), $4)`,
        [sourceVersionId, contentHash, bytes.byteLength, labelId]);
      const termRows = await storage.query<{ id: string }>(
        `INSERT INTO ${storage.table("graph_terms")}(term) VALUES ('entity') RETURNING id`);
      await storage.query(
        `INSERT INTO ${storage.table("graph_nodes")}(id, type_key, representation_json, alpha, evidence_ids, features, created_at, updated_at, metadata_json, information_label_id)
         VALUES ('node.rebuild_test', $1, '{}'::jsonb, 1, '{}', '{}', NOW(), NOW(), '{}'::jsonb, $2)`,
        [termRows[0]!.id, labelId]);
      const nodeKey = await storage.query<{ surrogate_key: string }>(
        `SELECT surrogate_key FROM ${storage.table("graph_nodes")} WHERE id = 'node.rebuild_test'`);
      const evidenceKey = await storage.query<{ surrogate_key: string }>(
        `SELECT surrogate_key FROM ${storage.table("evidence_spans")} WHERE id = 'evidence_span.rebuild_test'`);
      await storage.query(
        `INSERT INTO ${storage.table("graph_evidence_associations")}(entity_kind, entity_key, evidence_key) VALUES (1, $1, $2)`,
        [nodeKey[0]!.surrogate_key, evidenceKey[0]!.surrogate_key]);

      const before = await snapshotGraphEvidenceAssociations(storage);
      expect(before.rowCount).toBe(1);
      expect(before.triples).toEqual([{ entityKind: "node", entityId: "node.rebuild_test", evidenceId: "evidence_span.rebuild_test" }]);

      expect(await dropGraphEvidenceAssociations(storage)).toBe(1);
      expect((await snapshotGraphEvidenceAssociations(storage)).rowCount).toBe(0);

      const rebuilt = await rebuildGraphEvidenceAssociations(storage, before);
      expect(rebuilt.inserted).toBe(1);
      expect(rebuilt.unresolved).toEqual([]);
      expect(rebuilt.checksum).toBe(before.checksum);

      const tampered = { ...before, triples: [...before.triples, { entityKind: "node" as const, entityId: "node.missing", evidenceId: "evidence_span.rebuild_test" }] };
      await expect(rebuildGraphEvidenceAssociations(storage, tampered)).rejects.toThrow(/checksum mismatch/);
    });
  });
});
