// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import type { LanguagePatternRecord, LanguageUnitRecord, SemanticFrameRecord } from "@scce/kernel";
import { copyBatchEnabled, copyTextRow, escapeCopyTextValue } from "../postgres-copy.js";
import { createPostgresStorageAdapter, type PostgresStorageAdapter } from "../postgres.js";

const adapters: PostgresStorageAdapter[] = [];
const liveDatabaseUrl = process.env.SCCE_TEST_DATABASE_URL?.trim();
const label = { tenantId: "tenant.copy", principals: [], compartments: [], exportClass: "public" as const, mergePolicy: "isolated" as const };

afterEach(async () => {
  delete process.env.SCCE_DISABLE_COPY;
  await Promise.all(adapters.splice(0).map(adapter => adapter.close()));
});

describe("COPY text escaping (item 11)", () => {
  it("escapes exactly the COPY text specials and round-trips the null marker", () => {
    expect(escapeCopyTextValue(null)).toBe("\\N");
    expect(escapeCopyTextValue(undefined)).toBe("\\N");
    expect(escapeCopyTextValue("\\N")).toBe("\\\\N");
    expect(escapeCopyTextValue("a\tb\nc\rd\\e")).toBe("a\\tb\\nc\\rd\\\\e");
    expect(escapeCopyTextValue("plain ✓ text")).toBe("plain ✓ text");
    expect(escapeCopyTextValue("")).toBe("");
  });

  it("serializes rows with null, boolean and non-finite handling matching the jsonb path", () => {
    expect(copyTextRow(["x", null, true, false, 1.5, Number.NaN, Number.POSITIVE_INFINITY]))
      .toBe("x\t\\N\tt\tf\t1.5\t\\N\t\\N\n");
  });

  it("gates COPY at the row threshold with an explicit opt-out", () => {
    expect(copyBatchEnabled(511)).toBe(false);
    expect(copyBatchEnabled(512)).toBe(true);
    process.env.SCCE_DISABLE_COPY = "1";
    expect(copyBatchEnabled(100_000)).toBe(false);
  });
});

describe("COPY batch equivalence (item 11)", () => {
  (liveDatabaseUrl ? it : it.skip)(
    "COPY and jsonb paths persist identical patterns, units, frames and graph rows",
    async () => {
      const suffix = randomUUID().replace(/-/gu, "").slice(0, 12);
      const nasty = "tab\tnewline\ncarriage\rbackslash\\ literal\\N unicode ✓ emoji 😀";
      const patterns: LanguagePatternRecord[] = Array.from({ length: 600 }, (_, index) => ({
        id: `pattern.copy.${index}`, profileId: "profile.copy", patternKind: "semantic_role",
        support: index / 10, entropy: 0.25,
        patternJson: { schema: "fixture.copy.v1", index, text: `${nasty} ${index}`, nested: { list: [1, "two", null] } },
        evidenceIds: [`evidence.${index}`] as never, updatedAt: 1_700_000_000_000 + index, informationLabel: label
      }));
      const units: LanguageUnitRecord[] = Array.from({ length: 600 }, (_, index) => ({
        id: `unit.copy.${index}`, profileId: "profile.copy", sourceVersionId: "version.copy" as never,
        script: "Latn", unitKind: "symbol", text: `${nasty} unit ${index}`,
        features: ["f1", "f\t2"], competenceVector: [0.1, 0.2, 0.3], alpha: 0.5,
        evidenceIds: [`evidence.${index}`] as never, metadata: { index }, informationLabel: label
      } as LanguageUnitRecord));
      const frames: SemanticFrameRecord[] = Array.from({ length: 600 }, (_, index) => ({
        id: `frame.copy.${index}`, frameJson: { schema: "fixture.frame.v1", index, text: nasty },
        embedding: Array.from({ length: 64 }, () => 0.01), evidenceIds: [`evidence.${index}`] as never,
        alpha: 0.75, createdAt: 1_700_000_000_000 + index, informationLabel: label
      } as SemanticFrameRecord));

      const nodes = Array.from({ length: 600 }, (_, index) => ({
        id: `node.copy.${index}`, typeId: "entity.fixture", representation: `${nasty} node ${index}`,
        alpha: 0.5, evidenceIds: [], features: ["f1"], createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 + index,
        metadata: { index }, informationLabel: label
      }));
      const edges = Array.from({ length: 600 }, (_, index) => ({
        id: `edge.copy.${index}`, source: `node.copy.${index}`, target: `node.copy.${(index + 1) % 600}`,
        relationId: "relation.fixture", alpha: 0.5, weight: 1, temporalScope: {}, evidenceIds: [],
        createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 + index, metadata: { index }, informationLabel: label
      }));
      const hyperedges = Array.from({ length: 600 }, (_, index) => ({
        id: `hyperedge.copy.${index}`, schema: "scce.hyperedge.v2", relationId: "relation.fixture",
        participantPorts: [{ portId: "port.0", roleId: "role.fixture", nodeId: `node.copy.${index}`,
          valueKind: "observable.string", realization: "observed", evidenceIds: [] }],
        memberNodeIds: [`node.copy.${index}`], qualifiers: {}, modality: {}, evidenceIds: [],
        weightVector: {}, temporalScope: { validFrom: 0 }, provenanceRefs: [`ref.${index}`],
        createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 + index, informationLabel: label
      }));
      const snapshots: Record<string, unknown>[] = [];
      for (const mode of ["copy", "jsonb"] as const) {
        if (mode === "jsonb") process.env.SCCE_DISABLE_COPY = "1";
        else delete process.env.SCCE_DISABLE_COPY;
        const adapter = createPostgresStorageAdapter({
          url: liveDatabaseUrl!, schema: `copy_eq_${mode}_${suffix}`,
          informationAccess: { tenantId: "tenant.copy", principalId: "principal.copy", compartments: [], maximumExportClass: "restricted" }
        });
        adapters.push(adapter);
        await adapter.migrate();
        await adapter.languageMemory.putLanguagePatterns!(patterns);
        await adapter.languageMemory.putLanguageUnits!(units);
        await adapter.languageMemory.putSemanticFrames!(frames);
        await adapter.graph.upsertNodes!(nodes as never);
        await adapter.graph.upsertEdges!(edges as never);
        await adapter.graph.upsertHyperedges!(hyperedges as never);
        // Re-put exercises the ON CONFLICT merge against COPY-staged rows too.
        await adapter.languageMemory.putLanguagePatterns!(patterns.map(pattern => ({ ...pattern, support: pattern.support + 1 })));
        const schema = `copy_eq_${mode}_${suffix}`;
        snapshots.push({
          patterns: await adapter.query(`SELECT id,profile_id,pattern_kind,support,entropy,pattern_json,evidence_ids,information_label FROM "${schema}".language_patterns ORDER BY id`),
          units: await adapter.query(`SELECT id,profile_id,source_version_id,script,unit_kind,unit_text,features,competence_vector,alpha,metadata_json FROM "${schema}".language_units ORDER BY id`),
          frames: await adapter.query(`SELECT id,frame_json,evidence_ids,alpha,information_label FROM "${schema}".semantic_frames ORDER BY id`),
          nodes: await adapter.query(`SELECT node.id,term.term AS type_id,node.representation_json,node.alpha,node.features,node.metadata_json,label.information_label FROM "${schema}".graph_nodes node JOIN "${schema}".graph_terms term ON term.id=node.type_key JOIN "${schema}".graph_information_labels label ON label.id=node.information_label_id ORDER BY node.id`),
          edges: await adapter.query(`SELECT edge.id,source_node.id AS source_node_id,target_node.id AS target_node_id,term.term AS relation_id,edge.alpha,edge.weight,edge.temporal_scope,edge.metadata_json,label.information_label FROM "${schema}".graph_edges edge JOIN "${schema}".graph_nodes source_node ON source_node.surrogate_key=edge.source_key JOIN "${schema}".graph_nodes target_node ON target_node.surrogate_key=edge.target_key JOIN "${schema}".graph_terms term ON term.id=edge.relation_key JOIN "${schema}".graph_information_labels label ON label.id=edge.information_label_id ORDER BY edge.id`),
          hyperedges: await adapter.query(`SELECT hyperedge.id,hyperedge.schema_id,hyperedge.relation_id,hyperedge.participant_ports,hyperedge.member_node_ids,hyperedge.qualifiers_json,hyperedge.modality_json,hyperedge.weight_vector,hyperedge.temporal_scope,hyperedge.provenance_refs,label.information_label FROM "${schema}".graph_hyperedges hyperedge JOIN "${schema}".graph_information_labels label ON label.id=hyperedge.information_label_id ORDER BY hyperedge.id`)
        });
      }
      expect(snapshots[0]!.patterns).toHaveLength(600);
      expect(snapshots[0]).toEqual(snapshots[1]);
    },
    120_000
  );
});
