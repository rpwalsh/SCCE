// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Drop/rebuild for graph_evidence_associations (lean-brain program, W1/S5).
 *
 * The registry classifies this table as a cache fold of graph promotion.
 * The overnight P3 trace (2026-12-20) proved the promotion fold cannot be
 * re-run from persisted state on a trained brain:
 * - graph_nodes/graph_edges/graph_hyperedges evidence_ids arrays are empty
 *   on the exercise brain (0 of 35,369 / 14,997 / 577 rows carry any), so
 *   the legacy migration fold (unnest the arrays) yields zero rows;
 * - proposition nodes carry one textRef.evidenceId each (10,433 nodes,
 *   553 distinct spans) — at most 10,433 pairs against 256,365 node
 *   associations; entity-node representation_json is empty and
 *   metadata_json carries only forceClass/sourceSystem;
 * - associations were written at promotion time by
 *   upsertGraphEvidenceAssociations from the in-memory graph state; the
 *   promotion inputs (which semantic artifacts produced which graph object
 *   with which evidence) are not persisted as a mapping.
 *
 * The narrowest rebuild that provably reproduces the table is therefore a
 * value-keyed snapshot/restore cycle: snapshot the association set as
 * (entityKind, entityId, evidenceId) triples — content-derived text ids,
 * never surrogate keys — then drop and reinsert, re-resolving surrogate
 * keys on the target brain. Surrogate keys are brain-local tickets; keying
 * the snapshot by value keeps it merge-safe (no local surrogate id is
 * load-bearing across a merge boundary), and the sha256 checksum over the
 * canonical triple set proves the rebuild reproduced the table exactly.
 */
import { canonicalStringify, createHasher, toJsonValue } from "@scce/kernel";
import type { PostgresStorageAdapter } from "./postgres.js";

export type GraphEvidenceEntityKind = "node" | "edge" | "hyperedge";

export interface GraphEvidenceAssociationTriple {
  entityKind: GraphEvidenceEntityKind;
  entityId: string;
  evidenceId: string;
}

export interface GraphEvidenceAssociationSnapshot {
  schema: "scce.graph_evidence_association_snapshot.v1";
  triples: GraphEvidenceAssociationTriple[];
  rowCount: number;
  checksum: string;
}

const KIND_CODE: Record<GraphEvidenceEntityKind, number> = { node: 1, edge: 2, hyperedge: 3 };
const KIND_NAME: Record<number, GraphEvidenceEntityKind> = { 1: "node", 2: "edge", 3: "hyperedge" };
const ENTITY_TABLE: Record<GraphEvidenceEntityKind, string> = {
  node: "graph_nodes", edge: "graph_edges", hyperedge: "graph_hyperedges"
};

export function graphEvidenceAssociationChecksum(triples: readonly GraphEvidenceAssociationTriple[]): string {
  const sorted = [...triples]
    .map(triple => ({ entityKind: triple.entityKind, entityId: triple.entityId, evidenceId: triple.evidenceId }))
    .sort((a, b) => a.entityKind === b.entityKind
      ? (a.entityId === b.entityId ? (a.evidenceId < b.evidenceId ? -1 : 1) : (a.entityId < b.entityId ? -1 : 1))
      : (a.entityKind < b.entityKind ? -1 : 1));
  return createHasher().digestHex(canonicalStringify(toJsonValue(sorted)));
}

/** Read the full association set as value-keyed triples (surrogate keys resolved away). */
export async function snapshotGraphEvidenceAssociations(
  storage: PostgresStorageAdapter
): Promise<GraphEvidenceAssociationSnapshot> {
  const triples: GraphEvidenceAssociationTriple[] = [];
  for (const kind of ["node", "edge", "hyperedge"] as const) {
    const rows = await storage.query<{ entity_id: string; evidence_id: string }>(
      `SELECT entity.id AS entity_id, evidence.id AS evidence_id
         FROM ${storage.table("graph_evidence_associations")} association
         JOIN ${storage.table(ENTITY_TABLE[kind])} entity ON entity.surrogate_key = association.entity_key
         JOIN ${storage.table("evidence_spans")} evidence ON evidence.surrogate_key = association.evidence_key
        WHERE association.entity_kind = $1
        ORDER BY entity.id, evidence.id`,
      [KIND_CODE[kind]]
    );
    for (const row of rows) triples.push({ entityKind: kind, entityId: String(row.entity_id), evidenceId: String(row.evidence_id) });
  }
  return {
    schema: "scce.graph_evidence_association_snapshot.v1",
    triples,
    rowCount: triples.length,
    checksum: graphEvidenceAssociationChecksum(triples)
  };
}

/** Drop every association row. The graph and evidence layers are untouched. */
export async function dropGraphEvidenceAssociations(storage: PostgresStorageAdapter): Promise<number> {
  const rows = await storage.query<{ n: string | number }>(
    `WITH dropped AS (DELETE FROM ${storage.table("graph_evidence_associations")} RETURNING 1)
     SELECT count(*)::bigint AS n FROM dropped`);
  return Number(rows[0]?.n ?? 0);
}

/**
 * Rebuild the association table from a value-keyed snapshot, re-resolving
 * surrogate keys against this brain's graph/evidence rows. Triples whose
 * entity or evidence id does not exist on this brain are reported, never
 * silently inserted. Runs in one transaction: a failed rebuild leaves the
 * table untouched.
 */
export async function rebuildGraphEvidenceAssociations(
  storage: PostgresStorageAdapter,
  snapshot: GraphEvidenceAssociationSnapshot
): Promise<{ inserted: number; unresolved: GraphEvidenceAssociationTriple[]; checksum: string }> {
  if (snapshot.schema !== "scce.graph_evidence_association_snapshot.v1") throw new Error("unsupported association snapshot schema");
  if (graphEvidenceAssociationChecksum(snapshot.triples) !== snapshot.checksum) throw new Error("association snapshot checksum mismatch");
  const unresolved: GraphEvidenceAssociationTriple[] = [];
  let inserted = 0;
  await storage.transaction(async () => {
    await storage.query(`DELETE FROM ${storage.table("graph_evidence_associations")}`);
    for (const kind of ["node", "edge", "hyperedge"] as const) {
      const wanted = snapshot.triples.filter(triple => triple.entityKind === kind);
      for (let offset = 0; offset < wanted.length; offset += 2000) {
        const page = wanted.slice(offset, offset + 2000);
        const rows = await storage.query<{ entity_id: string; evidence_id: string }>(
          `WITH wanted AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS w("entityId" text, "evidenceId" text))
           INSERT INTO ${storage.table("graph_evidence_associations")}(entity_kind, entity_key, evidence_key)
           SELECT $2, entity.surrogate_key, evidence.surrogate_key
             FROM wanted
             JOIN ${storage.table(ENTITY_TABLE[kind])} entity ON entity.id = wanted."entityId"
             JOIN ${storage.table("evidence_spans")} evidence ON evidence.id = wanted."evidenceId"
           ON CONFLICT (evidence_key, entity_kind, entity_key) DO NOTHING
           RETURNING entity_key, evidence_key`,
          [JSON.stringify(page.map(triple => ({ entityId: triple.entityId, evidenceId: triple.evidenceId }))), KIND_CODE[kind]]
        );
        inserted += rows.length;
      }
    }
    const after = await snapshotGraphEvidenceAssociations(storage);
    if (after.checksum !== snapshot.checksum) {
      // Collect exactly which triples failed to land so the caller sees the
      // gap; the transaction rolls back on this throw.
      const landed = new Set(after.triples.map(triple => `${triple.entityKind}\n${triple.entityId}\n${triple.evidenceId}`));
      for (const triple of snapshot.triples) {
        if (!landed.has(`${triple.entityKind}\n${triple.entityId}\n${triple.evidenceId}`)) unresolved.push(triple);
      }
      throw new Error(`association rebuild did not reproduce the snapshot: ${unresolved.length} unresolved triples`);
    }
  });
  const after = await snapshotGraphEvidenceAssociations(storage);
  return { inserted, unresolved, checksum: after.checksum };
}
