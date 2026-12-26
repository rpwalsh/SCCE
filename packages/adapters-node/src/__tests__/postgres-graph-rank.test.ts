// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { afterEach, describe, expect, it } from "vitest";
import { POSTGRES_REQUIRED_TABLES } from "@scce/kernel";
import type { EvidenceId } from "@scce/kernel";
import { createPostgresStorageAdapter, type PostgresStorageAdapter } from "../postgres.js";

const adapters: PostgresStorageAdapter[] = [];

afterEach(async () => {
  await Promise.all(adapters.splice(0).map(adapter => adapter.close()));
});

describe("Postgres graph-node rank contract", () => {
  it("keeps latest fallback ordering aligned with the alpha-rank index", async () => {
    const { adapter, calls } = fixture();

    await adapter.graph.getSlice({ allowLatestFallback: true, limitNodes: 3000, limitEdges: 6000 });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain("FROM \"fixture\".\"graph_nodes\"");
    expect(calls[0]?.sql).toContain("ORDER BY alpha DESC, updated_at DESC, id LIMIT $1");
    expect(calls[0]?.params).toEqual([3000, "fixture-tenant", ["public"], "fixture-principal", "[]"]);
  });

  it("runs evidence-bound node groups concurrently as the evidence set grows", async () => {
    const { adapter } = fixture();
    let activeNodeQueries = 0;
    let maximumActiveNodeQueries = 0;
    const nodeGroupSizes: number[] = [];
    adapter.query = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
      if (sql.includes('FROM "fixture"."graph_nodes"') && sql.includes("evidence_candidates")) {
        nodeGroupSizes.push((params[0] as string[]).length);
        activeNodeQueries += 1;
        maximumActiveNodeQueries = Math.max(maximumActiveNodeQueries, activeNodeQueries);
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        activeNodeQueries -= 1;
      }
      return [];
    };

    await adapter.graph.getSlice({
      evidenceBoundOnly: true,
      evidenceIds: Array.from({ length: 129 }, (_, index) => `evidence:${index}` as EvidenceId),
      limitNodes: 64,
      limitEdges: 64
    });

    expect(nodeGroupSizes).toHaveLength(5);
    expect(nodeGroupSizes.sort((left, right) => left - right)).toEqual([1, 32, 32, 32, 32]);
    expect(maximumActiveNodeQueries).toBe(3);
  });

  it("aliases evidence-bound hyperedges before applying the information-access predicate", async () => {
    const { adapter, calls } = fixture();

    await adapter.graph.getSlice({
      evidenceBoundOnly: true,
      evidenceIds: ["evidence:one" as EvidenceId],
      limitNodes: 64,
      limitEdges: 64
    });

    const hyperedgeQuery = calls.find(call => call.sql.includes('FROM "fixture"."graph_hyperedges"'));
    expect(hyperedgeQuery?.sql).toContain('FROM "fixture"."graph_hyperedges" AS hyperedge');
    expect(hyperedgeQuery?.sql).toContain("hyperedge.information_label");
  });


  it("expands one radius hop to edge endpoints so states edges deliver proposition nodes", async () => {
    const { adapter, calls } = fixture();
    const label = { tenantId: "fixture-tenant", principals: ["fixture-principal"], compartments: [], exportClass: "public", mergePolicy: "join" };
    const nodeRow = (id: string, representation: unknown) => ({
      id, type_id: "dimension_fixture", representation_json: representation, alpha: 0.7,
      evidence_ids: ["evidence:one"], features: ["sym:france"], created_at: new Date(1000),
      updated_at: new Date(1000), metadata_json: {}, information_label: label
    });
    adapter.query = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
      calls.push({ sql, params });
      if (sql.includes("features &&")) return [nodeRow("node:chunk", { chunkId: "chunk:one" })] as T[];
      if (sql.includes("source_candidates")) return [{
        id: "edge:states", source_node_id: "node:chunk", target_node_id: "node:proposition",
        relation_id: "relation_fixture", alpha: 0.8, weight: 0.8, temporal_scope: { validFrom: 1000 },
        evidence_ids: ["evidence:one"], created_at: new Date(1000), updated_at: new Date(1000),
        metadata_json: { relation: "states" }, information_label: label, seed_ord: 1, edge_rank: 1
      }] as T[];
      if (sql.includes("member_node_ids &&")) return [];
      if (sql.includes("id=ANY")) {
        expect(params[0]).toEqual(["node:proposition"]);
        return [nodeRow("node:proposition", { schema: "scce.proposition_node.v1", predicate: "capital" })] as T[];
      }
      return [];
    };

    const slice = await adapter.graph.getSlice({ features: ["sym:france"], radius: 2, limitNodes: 16, limitEdges: 32 });

    expect(slice.nodes.map(node => String(node.id))).toEqual(["node:chunk", "node:proposition"]);
    expect(slice.edges).toHaveLength(1);
  });

  it("boosts proof-bearing evidence-bound nodes so figure alpha cannot crowd out proof", async () => {
    const { adapter, calls } = fixture();
    await adapter.graph.getSlice({
      evidenceBoundOnly: true,
      evidenceIds: ["evidence:one" as EvidenceId],
      limitNodes: 16,
      limitEdges: 32
    });
    const nodeQuery = calls.find(call => call.sql.includes("evidence_candidates"));
    expect(nodeQuery?.sql).toContain("alpha + CASE WHEN representation_json->>'schema'='scce.proposition_node.v1' OR representation_json ? 'chunkId' THEN 0.3 ELSE 0 END DESC");
  });

  it("migrates one idempotent index matching the exact fallback rank", async () => {
    const { adapter } = fixture();
    const statements: string[] = [];
    const client = {
      async query(sql: string): Promise<{ rows: Array<Record<string, string>> }> {
        statements.push(sql);
        if (sql.includes("information_schema.tables")) {
          return { rows: POSTGRES_REQUIRED_TABLES.map(table_name => ({ table_name })) };
        }
        if (sql.includes("information_schema.columns")) {
          const identifiers = [...new Set(statements
            .filter(statement => /^(CREATE TABLE|ALTER TABLE)/u.test(statement))
            .flatMap(statement => statement.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []))];
          return {
            rows: POSTGRES_REQUIRED_TABLES.flatMap(table_name => identifiers.map(column_name => ({ table_name, column_name })))
          };
        }
        return { rows: [] };
      },
      release(): void {}
    };
    (adapter.pool as unknown as { connect: () => Promise<typeof client> }).connect = async () => client;

    await adapter.migrate();

    const alphaRank = statements.filter(statement => statement.includes("nodes_alpha_rank"));
    expect(alphaRank).toHaveLength(1);
    expect(alphaRank[0]).toContain("(alpha DESC, updated_at DESC)");
  });
});

function fixture(): {
  adapter: PostgresStorageAdapter;
  calls: Array<{ sql: string; params: unknown[] }>;
} {
  const adapter = createPostgresStorageAdapter({
    url: "postgres://fixture:fixture@127.0.0.1/fixture",
    schema: "fixture",
    // Real graph queries require an explicit multi-tenant access context
    // (postgres.ts's requireInformationAccess throws without one); this
    // fixture never needed it before this test started exercising
    // getSlice() directly instead of just asserting on migration SQL.
    informationAccess: { tenantId: "fixture-tenant", principalId: "fixture-principal", compartments: [], maximumExportClass: "public" }
  });
  adapters.push(adapter);
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  adapter.query = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
    calls.push({ sql, params });
    return [];
  };
  return { adapter, calls };
}
