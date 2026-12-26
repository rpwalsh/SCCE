// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  POSTGRES_TABLE_CLASSIFICATION,
  brainIdentityTables,
  cacheTables
} from "../postgres-table-classification.js";
import { createPostgresStorageAdapter } from "../postgres.js";

const liveDatabaseUrl = process.env.SCCE_TEST_DATABASE_URL?.trim();

describe("postgres table classification registry", () => {
  it("requires a rebuild fold on cache tables and forbids it elsewhere", () => {
    for (const [table, entry] of Object.entries(POSTGRES_TABLE_CLASSIFICATION)) {
      if (entry.class === "cache") {
        expect(entry.fold, `${table} is cache and must name its rebuild fold`).toBeTruthy();
      } else {
        expect(entry.fold, `${table} is ${entry.class} and must not name a fold`).toBeUndefined();
      }
    }
  });

  it("keeps brain identity and cache sets disjoint and covering the non-operational registry", () => {
    const identity = new Set(brainIdentityTables());
    for (const table of cacheTables()) expect(identity.has(table)).toBe(false);
    for (const [table, entry] of Object.entries(POSTGRES_TABLE_CLASSIFICATION)) {
      if (entry.class === "operational") {
        expect(identity.has(table)).toBe(false);
        expect(cacheTables()).not.toContain(table);
      } else if (entry.class === "cache") {
        expect(cacheTables()).toContain(table);
      } else {
        expect(identity.has(table)).toBe(true);
      }
    }
  });

  it.skipIf(!liveDatabaseUrl)("covers exactly the tables a fresh migrate creates", async () => {
    const schema = `classification_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
    const storage = createPostgresStorageAdapter({ url: liveDatabaseUrl!, schema });
    try {
      await storage.migrate();
      const rows = await storage.query(
        `SELECT table_name FROM information_schema.tables
          WHERE table_schema = $1 AND table_type = 'BASE TABLE' ORDER BY table_name`,
        [schema]
      ) as Array<{ table_name: string }>;
      const actual = rows.map(row => String(row.table_name));
      const declared = Object.keys(POSTGRES_TABLE_CLASSIFICATION).sort();
      expect(actual).toEqual(declared);
    } finally {
      await storage.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`, []).catch(() => undefined);
      await storage.close();
    }
  });
});
