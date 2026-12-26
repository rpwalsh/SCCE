// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Brain table classification registry (lean-brain program, step W1).
 *
 * Every table in the runtime schema declares exactly one class:
 * - `canonical`   -- the core. Content-addressed inputs, identity and
 *   provenance records, value dictionaries, lifecycle/active pointers.
 *   This (plus the training recipe) IS the brain: exports, backups and
 *   merges carry it, and activation validates it.
 * - `semantic`    -- the learned model. Kept with the brain and travels by
 *   content identity on merge; not derivable by a cheaper fold than
 *   training itself.
 * - `cache`       -- a materialized fold of canonical+semantic state.
 *   Droppable and rebuildable by the named fold; excluded from brain
 *   identity, export and merge payloads. A cache entry MUST name its
 *   rebuild fold.
 * - `operational` -- live runtime/session state. Not brain content at all:
 *   never exported, merged, or validated by activation.
 *
 * The contract test (postgres-table-classification.test.ts) migrates a
 * fresh schema and fails if any real table is undeclared here, if any
 * entry names a nonexistent table, or if a cache entry lacks a fold.
 * When a classification is disputed, resolve toward the stricter class
 * (canonical/semantic) until a rebuild fold is proven for the table.
 */
export type PostgresTableClass = "canonical" | "semantic" | "cache" | "operational";

export interface PostgresTableClassification {
  readonly class: PostgresTableClass;
  /** Rebuild fold name. Required for `cache`, forbidden otherwise. */
  readonly fold?: string;
}

const canonical = (): PostgresTableClassification => ({ class: "canonical" });
const semantic = (): PostgresTableClassification => ({ class: "semantic" });
const operational = (): PostgresTableClassification => ({ class: "operational" });
const cache = (fold: string): PostgresTableClassification => ({ class: "cache", fold });

export const POSTGRES_TABLE_CLASSIFICATION: Readonly<Record<string, PostgresTableClassification>> = {
  // -- canonical: content, identity, provenance, dictionaries, pointers --
  blobs: canonical(),
  sources: canonical(),
  source_versions: canonical(),
  graph_information_labels: canonical(),
  language_unit_information_labels: canonical(),
  graph_terms: canonical(),
  storage_meta: canonical(),
  model_state: canonical(),
  brain_import_lifecycle: canonical(),
  scce2_import_ledger: canonical(),
  quarantine_sources: canonical(),
  correction_rules: canonical(),
  user_correction_records: canonical(),
  user_model_claims: canonical(),
  style_preference_snapshots: canonical(),
  translation_seeds: canonical(),
  translation_corrections: canonical(),
  locale_bundles: canonical(),
  relation_potential_active_model: canonical(),
  sparse_ranking_active_model: canonical(),
  segmentation_consolidation_active: canonical(),

  // -- semantic: the learned model --
  language_profiles: semantic(),
  language_patterns: semantic(),
  language_profile_aliases: semantic(),
  language_profile_signatures: semantic(),
  language_identities: semantic(),
  induced_language_models: semantic(),
  ngram_models: semantic(),
  target_profile_patterns: semantic(),
  relation_potential_models: semantic(),
  segmentation_population_models: semantic(),
  sparse_ranking_models: semantic(),
  policy_genomes: semantic(),
  construct_graphs: semantic(),
  translation_alignments: semantic(),
  translation_constructions: semantic(),

  // -- cache: materialized folds of canonical+semantic state --
  evidence_spans: cache("segmentation"),
  language_units: cache("language induction"),
  language_unit_evidence_sets: cache("language induction"),
  semantic_frames: cache("frame induction"),
  graph_nodes: cache("graph promotion"),
  graph_edges: cache("graph promotion"),
  graph_hyperedges: cache("graph promotion"),
  graph_evidence_associations: cache("graph promotion"),
  relation_observations: cache("relation promotion"),
  ngram_observations: cache("ngram counting"),
  ngram_model_continuations: cache("ngram model build"),
  creative_event_occurrences: cache("creative event extraction"),
  creative_event_templates: cache("creative event extraction"),
  creative_event_witnesses: cache("creative event extraction"),
  creative_event_lexemes: cache("creative event extraction"),
  creative_event_lexical_pages: cache("creative event extraction"),
  segmentation_aggregates: cache("segmentation consolidation"),
  segmentation_consolidation_rows: cache("segmentation consolidation"),
  segmentation_consolidation_runs: cache("segmentation consolidation"),
  construction_source_decision_pages: cache("construction decisions"),
  source_text_replay_binding_sets: cache("replay binding"),
  calibration_observations: cache("alignment evaluation"),
  sparse_ranking_comparisons: cache("sparse ranking training"),
  forecast_envelopes: cache("forecasting"),
  forecast_states: cache("forecasting"),
  validation_graphs: cache("validation graph build"),
  emission_graphs: cache("emission graph build"),
  semantic_proofs: cache("proof generation"),
  ppf_cache: cache("ppf"),
  ingestion_checkpoints: cache("ingestion scan"),

  // -- operational: live runtime state, not brain content --
  alpha_traces: operational(),
  benchmark_cases: operational(),
  benchmark_runs: operational(),
  capability_calls: operational(),
  conversation_outcome_records: operational(),
  conversation_turns: operational(),
  dialogue_policy_decision_records: operational(),
  document_generation_sessions: operational(),
  events: operational(),
  executive_command: operational(),
  executive_episode: operational(),
  executive_event: operational(),
  interaction_state_records: operational(),
  learning_needs: operational(),
  policy_evaluations: operational(),
  program_builds: operational(),
  response_candidate_records: operational(),
  self_rewrite_episodes: operational(),
  self_rewrite_patches: operational(),
  task_resumption_snapshots: operational(),
  workspace_reports: operational(),
  workspace_source_files: operational(),
  workspaces: operational()
};

export function postgresTableClass(table: string): PostgresTableClass | undefined {
  return POSTGRES_TABLE_CLASSIFICATION[table]?.class;
}

/** Tables that constitute brain identity: carried by export, backup and merge, validated by activation. */
export function brainIdentityTables(): string[] {
  return Object.entries(POSTGRES_TABLE_CLASSIFICATION)
    .filter(([, entry]) => entry.class === "canonical" || entry.class === "semantic")
    .map(([table]) => table)
    .sort();
}

/** Materialized folds: droppable and rebuildable, excluded from brain identity. */
export function cacheTables(): string[] {
  return Object.entries(POSTGRES_TABLE_CLASSIFICATION)
    .filter(([, entry]) => entry.class === "cache")
    .map(([table]) => table)
    .sort();
}
