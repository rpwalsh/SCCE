// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { schemaStatements } from "../postgres.js";

// Dead-pointer cleanup (2026-12-19, measured on the exercise brain):
// - idx_..._language_patterns_source_system_rank indexed the JSON expression
//   pattern_json->>'sourceSystem' while the stored generated column
//   source_system carries the same values and has its own rank index in the
//   same shape. Two indexes, one value set. The last expression-form scope
//   filter (replaceRequestRequirementPatterns) now reads the column too.
// - idx_..._semantic_frames_embedding was an ivfflat index no SQL query ever
//   used: frame embeddings are read as text and compared in-process. Same
//   ruling the schema already applied to evidence_visual_embedding.
// Both indexes must be dropped for existing brains and never re-created.
describe("duplicated and dead indexes are dropped, not created", () => {
  const statements = schemaStatements("fixture");
  const mentions = (sql: string, fragment: string) => new RegExp(`${fragment}(?![\\w])`, "u").test(sql);
  const creates = (fragment: string) => statements.some(sql => sql.includes("CREATE INDEX") && mentions(sql, fragment));
  const drops = (fragment: string) => statements.some(sql => sql.includes("DROP INDEX") && mentions(sql, fragment));

  it("drops the JSON-expression language_patterns rank index and keeps the stored-column one", () => {
    expect(drops("idx_fixture_language_patterns_source_system_rank")).toBe(true);
    expect(creates("idx_fixture_language_patterns_source_system_rank")).toBe(false);
    expect(creates("idx_fixture_language_patterns_source_system_stored_rank")).toBe(true);
  });

  it("drops the unused semantic_frames ivfflat embedding index", () => {
    expect(drops("idx_fixture_semantic_frames_embedding")).toBe(true);
    expect(creates("idx_fixture_semantic_frames_embedding")).toBe(false);
  });

  it("retires the semantic_frames expression rank indexes for stored-column shapes and drops the dead source-version rank", () => {
    expect(drops("idx_fixture_semantic_frames_source_version_rank")).toBe(true);
    expect(creates("idx_fixture_semantic_frames_source_version_rank")).toBe(false);
    // source_system/profile rank names are reused for the column indexes:
    // both dropped (expression form) and created (column form).
    expect(drops("idx_fixture_semantic_frames_source_system_rank")).toBe(true);
    expect(creates("idx_fixture_semantic_frames_source_system_rank")).toBe(true);
    expect(drops("idx_fixture_semantic_frames_profile_rank")).toBe(true);
    expect(creates("idx_fixture_semantic_frames_profile_rank")).toBe(true);
  });

  it("drops every ngram_models JSON-expression index and keeps the stored-column shapes", () => {
    for (const dead of [
      "idx_fixture_ngram_model_source_version_updated",
      "idx_fixture_ngram_model_profile_updated",
      "idx_fixture_ngram_model_source_system_trained",
      "idx_fixture_ngram_model_profile_ranked",
      "idx_fixture_ngram_model_source_system_ranked"
    ]) {
      expect(drops(dead)).toBe(true);
      expect(creates(dead)).toBe(false);
    }
    // The old source_system_updated name is reused for the column index, so
    // it is both dropped (expression form) and created (column form).
    expect(drops("idx_fixture_ngram_model_source_system_updated")).toBe(true);
    expect(creates("idx_fixture_ngram_model_source_system_updated")).toBe(true);
    expect(creates("idx_fixture_ngram_model_profile_id_updated")).toBe(true);
    expect(creates("idx_fixture_ngram_model_profile_id_trained_rank")).toBe(true);
    expect(creates("idx_fixture_ngram_model_source_system_trained_rank")).toBe(true);
  });
});
