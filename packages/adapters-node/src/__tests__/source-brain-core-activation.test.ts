// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { activateSourceBrainFromCore, inspectBrainCore } from "../source-brain-core-activation.js";
import { createPostgresStorageAdapter, type PostgresStorageAdapter } from "../postgres.js";

const liveDatabaseUrl = process.env.SCCE_TEST_DATABASE_URL?.trim();
const label = { classification: "public" } as never;

async function withSchema<T>(run: (storage: PostgresStorageAdapter, schema: string) => Promise<T>): Promise<T> {
  const schema = `core_activation_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const storage = createPostgresStorageAdapter({ url: liveDatabaseUrl!, schema });
  try {
    await storage.migrate();
    return await run(storage, schema);
  } finally {
    await storage.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`, []).catch(() => undefined);
    await storage.close();
  }
}

describe.skipIf(!liveDatabaseUrl)("source brain core activation (S7)", () => {
  it("reports an empty brain as failing canonical + semantic checks and refuses activation", async () => {
    await withSchema(async storage => {
      const core = await inspectBrainCore(storage);
      const byId = new Map(core.checks.map(check => [check.id, check.passed]));
      expect(byId.get("core.registry_scope")).toBe(true);
      expect(byId.get("core.canonical.sources_present")).toBe(false);
      expect(byId.get("core.semantic.profiles_present")).toBe(false);
      await expect(activateSourceBrainFromCore({
        storage, informationLabel: label, sourceId: "test", sourceSchema: "test.v1", rootPath: "test-root"
      })).rejects.toThrow(/nonempty canonical source cohort/);
    });
  });

  it("activates a persisted core without trainer reports, and is idempotent", async () => {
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
         VALUES ('source.core-test', 'test', 'test://core', NOW(), NOW())`);
      await storage.query(
        `INSERT INTO ${storage.table("source_versions")}(id, source_id, content_hash, media_type, observed_at, byte_length, trust_vector, metadata_json, information_label_id)
         VALUES ($1, 'source.core-test', $2, 'text/plain', NOW(), $3, '{}'::jsonb, '{}'::jsonb, $4)`,
        [sourceVersionId, contentHash, bytes.byteLength, labelId]);
      await storage.query(
        `INSERT INTO ${storage.table("language_profiles")}(id, source_version_id, profile_json, created_at, information_label)
         VALUES ('language_profile_core_test', $1, $2::jsonb, NOW(), '{"classification":"public"}'::jsonb)`,
        [sourceVersionId, JSON.stringify({ id: "language_profile_core_test", sourceVersionId })]);

      // A pooled shard profile: its own source_version_id is synthetic and
      // never a source_versions row; it resolves through its binding parents.
      await storage.query(
        `INSERT INTO ${storage.table("language_profiles")}(id, source_version_id, profile_json, created_at, information_label)
         VALUES ('language_profile_core_pooled', 'source_version_synthetic_shard', $1::jsonb, NOW(), '{"classification":"public"}'::jsonb)`,
        [JSON.stringify({ id: "language_profile_core_pooled", sourceVersionId: "source_version_synthetic_shard",
          pooledSourceBinding: { parents: [sourceVersionId] } })]);

      const core = await inspectBrainCore(storage);
      expect(core.checks.every(check => check.passed)).toBe(true);
      expect(core.sourceVersions).toEqual([{ sourceVersionId, contentHash: digest, byteLength: bytes.byteLength }]);

      const input = { storage, informationLabel: label, sourceId: "test", sourceSchema: "test.v1", rootPath: "test-root" };
      const result = await activateSourceBrainFromCore(input);
      expect(result.active).toBe(true);
      expect(result.report.disposition).toBe("PASSED");
      expect(result.report.validatorVersion).toBe("source-brain-core-activation.v1");
      const active = await storage.brainImports.active();
      expect(active.activeBrainVersion).toBe(result.lifecycle.brainVersion);
      expect(active.activeImportRunIds).toEqual([result.lifecycle.importRunId]);

      const again = await activateSourceBrainFromCore(input);
      expect(again.active).toBe(true);
      expect(again.idempotent).toBe(true);
    });
  });
});
