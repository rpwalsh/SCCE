# 100-item hardening (2026-12-16, branch fix/100-item-hardening)

As-of 2026-12-16, updated 2026-12-17. This page documents operator-facing
changes. Measured quality numbers now exist and live in
[PROOF_2026-12-17.md](PROOF_2026-12-17.md) (55-prompt battery, ingest,
amplification, calibration), not on this page.

## First run / demo
- `pnpm init` — idempotent local secrets + data dirs (never ingests/trains).
- `pnpm demo` — seven-step proof checklist with real commands.
- `pnpm doctor` — read-only environment/brain diagnosis with remediations.
- `pnpm seed:sample` — dry-run sample-brain seed; `--apply` uses the real ingest API.
- Heap is machine-sized (`tools/run-with-machine-heap.mjs`, `SCCE_HEAP_MB` overrides);
  no more hardcoded 7168 MiB on an 8 GiB box.

## Auth (breaking)
- Mutating routes require a bearer token even from loopback.
  `SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token)` after `pnpm init`, or the
  No opt-out.
- Foreign `Host` headers are refused (403, DNS-rebinding defense);
  allow extra names via `SCCE_ALLOWED_HOSTS`.
- Declines are answers: clients render `decline.message`/`hint`; typed
  `detail`/reasonId unchanged for machines. CLI usage errors exit 2.

## Ingestion
- Remote Wikipedia `.remote.json` descriptors work: only indexed blocks are
  fetched via HTTP Range. `--wiki-selection stratified` samples across the dump.
- `--profile simplewiki-test` — bounded SimpleWiki (~392 MB dump) test profile.
- Stage profiling always on — per-lane timings in build state/receipt.
- New ingestion paths are the only paths: fit-once induction, parallel lanes
  (machine-adaptive), 10% witness sampling, n-gram observation rows skipped,
  stratified wiki selection. No opt-out flags.
- Single KN (item 5, recipe `kernel.language_training_batch.v9`): chunk
  compiles defer the Kneser-Ney fit and contribute symbols/artifacts only;
  exactly one model is fit per population (profileId, sourceSystem,
  languageHint, maxOrder) over the full training-call symbol sequence, and
  the source-compilation receipt inventories that one model plus the
  artifact-chunk ranges it covers. (Previously each ≤150k chunk fit and
  persisted its own model; a post-hoc selection guard existed but was never
  wired into compilation.)
- Memory admission uses MemAvailable/cgroup headroom; QA finalization workers
  adapt to the machine; supervisor retries environmental failures.

## Brain ops
- `pnpm brain:backup|verify-backup|restore` (restore requires explicit
  confirmation; schema downgrades are refused).

## Quality / calibration
- `pnpm quality battery-verify|battery-score|calibration-fit|ablation|latency|cold-start|proof-demo …`
  Fitted calibration values are emitted only when they beat bootstrap on
  held-out Brier. The 2026-12-17 live fit found 13/501 ids with
  observations and 0 installable values; nothing was installed.
