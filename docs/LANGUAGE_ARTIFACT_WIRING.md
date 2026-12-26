# Language/math artifact wiring audit (2026-12-17, 166-article slice)

Measured slice: 166 articles, 950,639 B corpus. Classification is by who
reads the artifact at query time, traced in code and verified against the
slice database (`scce_amp_edge`).

| Artifact | Slice size | Query-time reader | Class |
| --- | ---: | --- | --- |
| `semantic_frames` | 1.96 MB (329 rows) | Hydration → `importedSemanticFrames`; surfaces via `semanticFrameSurfaces` | Wired, but `frame_json.preview` was never read — fixed. `featureSample`/`roleSignature` (~618 KB) have no query reader; they are derivation-receipt material. Embedding column + index (~0.65 MB) has no query reader in the language lane. |
| `language_units` | 1.88 MB (985 rows) | Hydration → pieces/suggest/vocabulary (symbol+phrase only) | Wired. Metadata envelope (`pooledShard`/`sourceUri`/`streamUri`/ids, ~0.65 MB) is maintenance/ownership material, not generation. Grapheme/syntax units are aggregates no reader consumes individually. |
| `source_versions` | 1.74 MB (332 rows) | Evidence/provenance, profile ownership | Wired (evidence lane). `metadata_json` links/normalization/structure ~3.3 MB decoded across 332 rows is the largest single duplication; owned by the evidence lane. |
| `events` | 1.48 MB (839 rows) | Episode skeletons, consolidation, turn substrate | Wired. `GraphUpdated` typed diagnostics payload duplicated checkpoint copy — slimmed at write. |
| `ngram_models` | 0.88 MB (5 models, order 4) | Hydration → KN generation/scoring; replay-decoded by adapter | Wired, but generation returned empty at normal extents (single-sentence continuation vs extent-scaled adequacy) — fixed by chaining. |
| `ngram_model_continuations` | 0.25 MB (5 rows) | `continuationPopulation` → closed-class derivation | Wired projection, duplicated from `model_json` continuation pairs. Kept: deleting it forces boot-time detoast/replay of every model to rank function symbols; schema-migration cost not justified by 0.25 MB. |
| `ingestion_checkpoints` | 0.87 MB (181 rows) | Resume, trainer/closure receipts, diagnostics summary | Wired for resume/receipts. Complete-row `typedIngest` contracts/confidenceTrace (608 KB) had no reader beyond count summaries — slimmed at write. |
| `language_patterns` | 0.61 MB (55 rows) | Hydration → pattern surfaces, construction bundles, request controls | Wired. Slice kinds are discourse/morphology/cadence/syntax/narrative/segmentation/semantic_role — no construction or code patterns, which is why creative/code lanes starved. |
| `quarantine_sources` | 0.55 MB (166 rows, all promoted) | Pending review only (`listPending`/`get`) | Decided rows are a re-quarantine guard only; payloads (~360 KB) slimmed at write. |
| `language_profile_signatures` | 0.39 MB (166 rows) | `listProfileSignatures` → language-identity discovery | Wired (identity lane, not generation). Orphaned from the 5 pooled profiles by design: per-page signatures are the discovery population. |
| `blobs` | 0.32 MB (556 rows) | Evidence text ranges, source replay | Wired (evidence lane). |
| `language_profiles` | 0.31 MB (5 rows) | Hydration scoping, identity, ownership | Wired. |
| `creative_event_*` | 0 rows | Creative-event compatibility/speech grammar when populated | Unwired on this slice because empty: no creative-event training ran. Wiring buys nothing until the trainer publishes them. |
| `ngram_observations` | 0 rows | Model reconstruction fallback | Empty; models are canonical. |

## Generation wiring fixes

- KN continuation chains beam sentences to the requested extent
  (was: one sentence, always inadequate at extent >= 60 → empty).
- Creative sections: cast terms hard, content terms steer + one anchor
  (was: every request token verbatim → uncovered-content always).
- Creative seed is context, not prompt echo (whole-goal anchor).
- Frame `preview` surfaces are read.
- Code lane falls back to `generateLearnedCodeSurface` over KN code
  models + documentation intent when no code patterns realize
  (was: computed, discarded, declined). Labeled unverified.
- Chat conversation-memory lane is not suppressed by evidence presence
  (was: unreachable whenever retrieval found anything).

Decline preservation: factual generation with required terms still
returns empty/coverage-incomplete on the slice; semantic-answer and
generated constructs still block the chat lane; code with no learned
models still declines; commitment licensing still gates chat surfaces.
