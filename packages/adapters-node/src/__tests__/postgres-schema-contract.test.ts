// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SOURCE_COMPUTATION_CONSTRUCTION_SCHEMA, CONTEXTUAL_QA_CONSTRUCTION_RECIPE, CONTEXTUAL_QA_SOURCE_SYSTEM,
  LANGUAGE_CONSTRUCTION_PATTERN_SCHEMA, REQUEST_REQUIREMENT_PATTERN_SCHEMA, SOURCE_REQUEST_EDIT_SCHEMA, SOURCE_REQUEST_EDIT_RECIPE, type InformationAccessContext } from "@scce/kernel";
import * as postgres from "../postgres.js";
import * as schema from "../postgres-schema.js";
import { evidenceTextReferenceSchemaStatements } from "../evidence-text-reference-schema.js";

// Captured from the canonical adapter before extraction; hashes cover every SQL byte and statement order.
const fixtures: Array<{ q: string; access?: InformationAccessContext; statementCount: number; sha256: string }> = [
  {
    "q": "fixture",
    "statementCount": 242,
    "sha256": "20a7ff330a6f02ecbb4c75194141aced85e17dd929a6a493df245f898202659f"
  },
  {
    "q": "fixture",
    "access": {
      "tenantId": "fixture.tenant",
      "principalId": "fixture.owner",
      "compartments": [],
      "maximumExportClass": "restricted"
    },
    "statementCount": 243,
    "sha256": "82f779c46efa06f2e6ebaa170c176193a870e898939ab11f39b0b55efadb3009"
  },
  {
    "q": "fixture",
    "access": {
      "tenantId": "  \uff34enant'\u65e5  ",
      "principalId": " Owner'\ud83e\uddea ",
      "compartments": [
        " \uff33cope ",
        "Scope",
        " secret' ",
        ""
      ],
      "maximumExportClass": "restricted",
      "explicitMergeAuthority": true
    },
    "statementCount": 243,
    "sha256": "9229b20f2fcc606e535d3be1264950ec89ed5d4394a7598c650fc46fbed5c319"
  },
  {
    "q": "\"fixture\"",
    "statementCount": 242,
    "sha256": "1851f98d5973a8594876f3ac7d4e6db1e3b481fc9f6befa4c58068297e0c7d2a"
  },
  {
    "q": "\"fixture\"",
    "access": {
      "tenantId": "fixture.tenant",
      "principalId": "fixture.owner",
      "compartments": [],
      "maximumExportClass": "restricted"
    },
    "statementCount": 243,
    "sha256": "f49ab55c76322d2320134ba48bf264155ae1489b5b6660847540b6d7d19d0e8d"
  },
  {
    "q": "\"fixture\"",
    "access": {
      "tenantId": "  \uff34enant'\u65e5  ",
      "principalId": " Owner'\ud83e\uddea ",
      "compartments": [
        " \uff33cope ",
        "Scope",
        " secret' ",
        ""
      ],
      "maximumExportClass": "restricted",
      "explicitMergeAuthority": true
    },
    "statementCount": 243,
    "sha256": "941a938a2fd28f10f4dcf8d3d618e67d23345e2c714a5c7482db561cf047531b"
  }
];
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const schema32HydrationColumns = {
  segmentation_consolidation_runs: ["run_id", "scope_id", "state", "run_json", "snapshot_json", "inference_json", "information_label", "created_at"],
  segmentation_consolidation_rows: ["run_id", "collection", "order_key", "row_json"],
  segmentation_consolidation_active: ["scope_id", "run_id", "header_json", "activated_at"],
  creative_event_templates: ["id", "kind", "value_json"],
  creative_event_lexemes: ["id", "kind", "value_json"],
  creative_event_witnesses: ["id", "kind", "value_json", "information_label"],
  creative_event_occurrences: ["id", "kind", "value_json", "information_label"]
};
const pageHydrationColumns = {
  creative_event_lexical_pages: ["id", "kind", "member_ids", "value_json"],
  construction_source_decision_pages: ["id", "owner_key", "kind", "value_json", "information_label"]
};
const associationHydrationColumns = {
  graph_evidence_associations: ["association_order", "entity_key", "evidence_key", "entity_kind"]
};
const replayHydrationColumns = {
  source_text_replay_binding_sets: ["id", "model_id", "profile_id", "manifest_pattern_id", "manifest_digest", "binding_json", "binding_digest", "information_label", "created_at"]
};
const continuationHydrationColumns = {
  ngram_model_continuations: ["model_id", "profile_id", "continuation_counts", "model_updated_at", "information_label"]
};
function associationAdditions(statements: readonly string[], q: string): string[] {
  const found = statements.filter(sql =>
    sql.startsWith(`CREATE TABLE IF NOT EXISTS ${q}.graph_evidence_associations (`)
    || sql.startsWith("DO $scce_graph_evidence_intern$")
  );
  expect(found).toHaveLength(2);
  expect(found[0]).toContain("association_order BIGINT GENERATED ALWAYS AS IDENTITY");
  expect(found[0]).toContain("PRIMARY KEY(evidence_key,entity_kind,entity_key)");
  expect(found[1]).toContain("PRIMARY KEY(evidence_key,entity_kind,entity_key)");
  expect(found[1]).toContain("(entity_kind,entity_key,association_order)");
  return found;
}
function sourceReferenceAdditions(statements: readonly string[], q: string): string[] {
  const found = statements.filter(sql => sql.startsWith(`ALTER TABLE ${q}.blobs ADD COLUMN IF NOT EXISTS range_parent_hash `)
    || sql.startsWith("DO $scce_canonical_blob_shape$"));
  expect(found).toHaveLength(2);
  return found;
}

function sourceReplayAdditions(statements: readonly string[], q: string): string[] {
  const found = statements.filter(sql => sql.startsWith(`CREATE TABLE IF NOT EXISTS ${q}.source_text_replay_binding_sets (`)
    || sql.includes(` ON ${q}.source_text_replay_binding_sets(model_id,profile_id)`));
  expect(found).toHaveLength(2);
  return found;
}

function continuationProjectionAdditions(statements: readonly string[], q: string): string[] {
  const found = statements.filter(sql => sql.startsWith(`CREATE TABLE IF NOT EXISTS ${q}.ngram_model_continuations (`)
    || sql.includes(` ON ${q}.ngram_model_continuations(profile_id,model_id)`)
    || sql.startsWith("WITH pending AS MATERIALIZED (") && sql.includes(`${q}.ngram_model_continuations`));
  expect(found).toHaveLength(3);
  return found;
}

function languageUnitNormalizationAdditions(statements: readonly string[], q: string): string[] {
  const found = statements.filter(sql =>
    sql.startsWith(`CREATE TABLE IF NOT EXISTS ${q}.language_unit_`)
    || sql.startsWith(`ALTER TABLE ${q}.language_units ADD COLUMN IF NOT EXISTS evidence_set_id `)
    || sql.startsWith(`ALTER TABLE ${q}.language_units ADD COLUMN IF NOT EXISTS information_label_id `)
    || sql.startsWith("DO $scce_language_unit_normalization$")
    || sql.startsWith(`CREATE OR REPLACE VIEW ${q}.language_unit_values AS`)
  );
  expect(found).toHaveLength(6);
  expect(found.at(-1)).toContain("evidence_set.evidence_ids");
  expect(found.at(-1)).toContain("label.information_label");
  return found;
}
function pageAdditions(statements: readonly string[], q: string): string[] {
  const expected = [
    `CREATE TABLE IF NOT EXISTS ${q}.creative_event_lexical_pages (id BYTEA PRIMARY KEY,kind TEXT NOT NULL CHECK(kind='lexical_forms_page'),member_ids BYTEA[] NOT NULL,value_json JSONB NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS idx_creative_lexical_members ON ${q}.creative_event_lexical_pages USING GIN(member_ids) WITH (fastupdate=off)`,
    `CREATE TABLE IF NOT EXISTS ${q}.construction_source_decision_pages (id TEXT PRIMARY KEY,owner_key TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind='construction_source_decisions'),value_json JSONB NOT NULL,information_label JSONB NOT NULL)`
  ];
  const found = statements.filter(sql => Object.keys(pageHydrationColumns).some(name => sql.includes(`${q}.${name} `)));
  expect(found).toEqual(expected);
  return found;
}
function schema32Additions(statements: readonly string[], q: string): string[] {
  const referenceStatements = new Set(evidenceTextReferenceSchemaStatements(q));
  const additions = statements.filter(sql => Object.keys(schema32HydrationColumns).some(name => sql.startsWith(`CREATE TABLE IF NOT EXISTS ${q}.${name} (`))
    || referenceStatements.has(sql));
  expect(additions).toHaveLength(Object.keys(schema32HydrationColumns).length + referenceStatements.size);
  // Pin only schema32 additions; all prior SQL keeps its original ordered byte goldens.
  expect(digest(additions.map(sql => sql.replaceAll(q, "SCHEMA")))).toBe("41a02389b5d2e936366cee2428f81831de157d9b73d971026e3d0864e26d586a");
  return additions;
}

describe("Postgres schema contract extraction", () => {
  it.each(fixtures)("preserves exact ordered prior DDL apart from explicit lookup upgrades and schema32 additions for $q with access $access", fixture => {
    const statements = schema.schemaStatements(fixture.q, fixture.access);
    const schema32 = schema32Additions(statements, fixture.q);
    const pages = pageAdditions(statements, fixture.q);
    const associations = associationAdditions(statements, fixture.q);
    const sourceReferences = sourceReferenceAdditions(statements, fixture.q);
    const sourceReplay = sourceReplayAdditions(statements, fixture.q);
    const continuationProjection = continuationProjectionAdditions(statements, fixture.q);
    const unitNormalization = languageUnitNormalizationAdditions(statements, fixture.q);
    const key = fixture.q.replaceAll('"', "");
    const pooledParentIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_language_profiles_pooled_parents ON ${fixture.q}.language_profiles USING GIN ((profile_json->'pooledSourceBinding'->'parents')) WHERE profile_json ? 'pooledSourceBinding'`;
    expect(statements).toContain(pooledParentIndex);
    const editIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_source_request_edit_lookup ON ${fixture.q}.language_patterns USING GIN ((pattern_json->'sourceEditRequestFeatures')) WHERE pattern_kind='semantic_role' AND pattern_json->>'schema'='${SOURCE_REQUEST_EDIT_SCHEMA}' AND pattern_json->>'componentRecipe'='${SOURCE_REQUEST_EDIT_RECIPE}'`;
    expect(statements).toContain(editIndex);
    const requirementIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_request_requirement_feature_lookup ON ${fixture.q}.language_patterns(source_system,(pattern_json->>'anchor'),(pattern_json->>'surface'),support DESC,updated_at DESC,id) WHERE pattern_schema='${REQUEST_REQUIREMENT_PATTERN_SCHEMA}'`;
    expect(statements).toContain(requirementIndex);
    const addedColumn = `ALTER TABLE ${fixture.q}.semantic_frames ADD COLUMN IF NOT EXISTS normalized_surface_hash TEXT`;
    const retiredIndex = `DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_semantic_frames_surface_rank`;
    const hashIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_semantic_frames_normalized_surface_hash_rank ON ${fixture.q}.semantic_frames(normalized_surface_hash,alpha DESC,created_at DESC,id ASC)`;
    const oldIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_semantic_frames_surface_rank ON ${fixture.q}.semantic_frames((frame_json->>'surface'),alpha DESC,created_at DESC,id ASC)`;
    const historyIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_source_versions_history ON ${fixture.q}.source_versions(source_id,observed_at DESC,id DESC)`;
    const computationIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_source_computation_binding_lookup ON ${fixture.q}.language_patterns(source_system,(pattern_json->>'bindingId'),support DESC,updated_at DESC,id) WHERE pattern_json->>'schema'='${SOURCE_COMPUTATION_CONSTRUCTION_SCHEMA}'`;
    const contextualQaIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_contextual_qa_request_lookup ON ${fixture.q}.language_patterns USING GIN ((pattern_json->'contextualQaRequestFeatures')) WHERE pattern_kind='semantic_role' AND pattern_json->>'schema'='${LANGUAGE_CONSTRUCTION_PATTERN_SCHEMA}' AND pattern_json->>'componentRecipe'='${CONTEXTUAL_QA_CONSTRUCTION_RECIPE}' AND source_system='${CONTEXTUAL_QA_SOURCE_SYSTEM}'`;
    const anchorTable = `CREATE TABLE IF NOT EXISTS ${fixture.q}.evidence_anchor_index (evidence_id TEXT PRIMARY KEY REFERENCES ${fixture.q}.evidence_spans(id) ON DELETE CASCADE, features TEXT[] NOT NULL)`;
    const anchorIndex = `CREATE INDEX IF NOT EXISTS idx_${key}_evidence_anchor_features ON ${fixture.q}.evidence_anchor_index USING GIN(features)`;
    const retiredAnchorTable = `DROP TABLE IF EXISTS ${fixture.q}.evidence_anchor_index`;
    const headerStatements = statements.filter(sql => sql.startsWith(`ALTER TABLE ${fixture.q}.language_patterns`) && sql.includes("pattern_schema"));
    expect(headerStatements).toHaveLength(1);
    expect(statements).toContain(addedColumn);
    expect(statements).toContain(retiredIndex);
    expect(statements).toContain(hashIndex);
    expect(statements).not.toContain(oldIndex);
    expect(statements).toContain(historyIndex);
    expect(statements).toContain(computationIndex);
    expect(statements).toContain(contextualQaIndex);
    expect(statements).toContain(retiredAnchorTable);
    expect(statements).not.toContain(anchorTable);
    expect(statements).not.toContain(anchorIndex);
    expect(statements).toHaveLength(fixture.statementCount + 8 + schema32.length + pages.length + associations.length + sourceReferences.length + sourceReplay.length + continuationProjection.length + unitNormalization.length - 2);
    const prior = statements.filter(sql => !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_evidence_source_version`) && !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_evidence_status`) && !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_nodes_evidence`) && !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_edges_source`) && !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_edges_target`) && !sql.startsWith(`DROP INDEX IF EXISTS ${fixture.q}.idx_${key}_edges_evidence`) && sql !== editIndex && sql !== pooledParentIndex && sql !== requirementIndex && sql !== addedColumn && sql !== retiredIndex && sql !== historyIndex && sql !== computationIndex && sql !== contextualQaIndex && !headerStatements.includes(sql) && !schema32.includes(sql) && !pages.includes(sql) && !associations.includes(sql) && !sourceReferences.includes(sql) && !sourceReplay.includes(sql) && !continuationProjection.includes(sql) && !unitNormalization.includes(sql))
      .map(sql => sql === hashIndex ? oldIndex : sql === retiredAnchorTable ? anchorTable : sql.includes(`${fixture.q}.evidence_spans (`)
        ? sql.replace("text_preview TEXT NOT NULL, language_hints", "text_preview TEXT NOT NULL, text_content TEXT NOT NULL, language_hints") : sql);
    for (const operation of ["ADD COLUMN IF NOT EXISTS information_label", "ALTER COLUMN information_label DROP DEFAULT"]) {
      const modelIndex = prior.findIndex(sql => sql.startsWith(`ALTER TABLE ${fixture.q}.ngram_models ${operation}`));
      expect(modelIndex).toBeGreaterThan(0);
      prior.splice(modelIndex + 1, 0, prior[modelIndex]!.replace(`${fixture.q}.ngram_models`, `${fixture.q}.language_units`));
    }
    // Schema 43 retired prefix-redundant/dead indexes: filter the DROP
    // statements and restore the retired CREATEs at their prior positions.
    const retired43: Array<[string, string]> = [
      [`CREATE INDEX IF NOT EXISTS idx_${key}_evidence_source ON ${fixture.q}.evidence_spans(source_id)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_evidence_source_version ON ${fixture.q}.evidence_spans(source_version_id)`],
      [`CREATE INDEX IF NOT EXISTS idx_${key}_evidence_source_name_trgm ON ${fixture.q}.evidence_spans USING gin(source_name gin_trgm_ops)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_evidence_status ON ${fixture.q}.evidence_spans(status)`],
      [`CREATE INDEX IF NOT EXISTS idx_${key}_nodes_features ON ${fixture.q}.graph_nodes USING GIN(features)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_nodes_evidence ON ${fixture.q}.graph_nodes USING GIN(evidence_ids)`],
      [`CREATE INDEX IF NOT EXISTS idx_${key}_nodes_alpha_rank ON ${fixture.q}.graph_nodes(alpha DESC,updated_at DESC,id)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_edges_source ON ${fixture.q}.graph_edges(source_node_id)`],
      [`CREATE INDEX IF NOT EXISTS idx_${key}_edges_source ON ${fixture.q}.graph_edges(source_node_id)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_edges_target ON ${fixture.q}.graph_edges(target_node_id)`],
      [`CREATE INDEX IF NOT EXISTS idx_${key}_edges_target_rank ON ${fixture.q}.graph_edges(target_node_id, alpha DESC, updated_at DESC, id)`,
       `CREATE INDEX IF NOT EXISTS idx_${key}_edges_evidence ON ${fixture.q}.graph_edges USING GIN(evidence_ids)`]
    ];
    for (const [after, retired] of retired43) {
      expect(statements).toContain(`DROP INDEX IF EXISTS ${fixture.q}.${retired.match(/idx_\S+/)![0]}`);
      expect(statements).not.toContain(retired);
      const at = prior.indexOf(after);
      expect(at).toBeGreaterThan(0);
      prior.splice(at + 1, 0, retired);
    }
    const nodeFeatureIndex = prior.indexOf(`CREATE INDEX IF NOT EXISTS idx_${key}_nodes_features ON ${fixture.q}.graph_nodes USING GIN(features)`);
    expect(nodeFeatureIndex).toBeGreaterThan(0);
    prior.splice(nodeFeatureIndex, 0, anchorIndex);
    expect(digest(prior)).toBe(fixture.sha256);
    expect(postgres.schemaStatements(fixture.q, fixture.access)).toEqual(statements);
  });

  it("preserves the fresh-schema indexes and required hydration column contract", () => {
    const columns = schema.requiredHydrationColumns();
    const sourceReferenceColumns = ["range_parent_hash", "range_start", "range_end", "archive_reference"];
    expect(columns.blobs).toEqual(["content_hash", "media_type", "byte_length", "content", ...sourceReferenceColumns]);
    expect(columns.semantic_frames).toContain("normalized_surface_hash");
    expect(columns.evidence_spans).not.toContain("text_sha256");
    expect(columns.evidence_spans).not.toContain("text_content");
    expect(columns.language_units).toContain("evidence_set_id");
    expect(columns.language_units).toContain("information_label_id");
    expect(columns.language_units).not.toContain("evidence_ids");
    expect(columns.language_units).not.toContain("information_label");
    expect(columns.language_unit_values).toEqual(["id", "profile_id", "source_version_id", "script", "unit_kind", "unit_text", "features", "competence_vector", "alpha", "evidence_ids", "metadata_json", "information_label"]);
    const priorColumns = { ...columns };
    for (const [name, expected] of Object.entries({ ...schema32HydrationColumns, ...pageHydrationColumns, ...associationHydrationColumns,
      ...replayHydrationColumns, ...continuationHydrationColumns })) {
      expect(columns[name]).toEqual(expected);
      delete priorColumns[name];
    }
    delete priorColumns.language_unit_evidence_sets;
    delete priorColumns.language_unit_information_labels;
    delete priorColumns.language_unit_values;
    priorColumns.language_units = ["id", "profile_id", "source_version_id", "script", "unit_kind", "unit_text", "features", "competence_vector", "alpha", "evidence_ids", "metadata_json", "information_label"];
    const headers = ["pattern_schema", "component_recipe", "source_compilation_id", "owned_source_version_id", "pattern_language", "has_source_compilation", "has_source_version", "decoded_artifact_jsonb_bytes"];
    expect(digest({ ...priorColumns, blobs: columns.blobs!.filter(column => !sourceReferenceColumns.includes(column)),
      evidence_spans: ["id", "source_id", "source_version_id", "content_hash", "byte_start", "byte_end", "text_content", "trust_vector", "provenance_json", "features", "status", "alpha", "information_label"],
      semantic_frames: columns.semantic_frames!.filter(column => column !== "normalized_surface_hash"),
      language_patterns: columns.language_patterns!.filter(column => !headers.includes(column)) })).toBe("6d64b59743095f63ec2a19f7a2bfe9a38558acda0e00e86e11f1d40ce682c31a");
    expect(digest(schema.freshSchemaIndexStatements("fixture"))).toBe("b9869ea350648b3a938f9f7e210ce2f01c038626a72cdf7f663dd276fb4f4ffd");
    expect(digest(schema.freshSchemaIndexStatements("\"fixture\""))).toBe("99d5d211dbddc3ac3eb50d88e2d08a178e1115a04b7068a75cf9c78ca2f5b8f5");
  });

  it("keeps existing schema APIs available from the adapter export", () => {
    const names = ["schemaStatements", "isDuplicateExtensionError", "DEFERRED_INDEX_META_KEY",
      "DEFERRED_INDEX_RESTORE_SORT_MEMORY", "DEFERRED_INDEX_RESTORE_PARALLEL_WORKERS", "BULK_LOAD_DEFERRABLE_TABLES"] as const;
    for (const name of names) expect(postgres[name]).toBe(schema[name]);
  });
});
