# 100-item hardening (2026-12-16, branch fix/100-item-hardening)

As-of 2026-12-16. This page documents operator-facing changes; measured quality
numbers are intentionally absent until a real battery run records them
(`tools/quality-harness.mjs` refuses to invent them).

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
  (machine-adaptive), 10% witness sampling, single KN model, n-gram
  observation rows skipped, stratified wiki selection. No opt-out flags.
- Memory admission uses MemAvailable/cgroup headroom; QA finalization workers
  adapt to the machine; supervisor retries environmental failures.

## Brain ops
- `pnpm brain:backup|verify-backup|restore` (restore requires explicit
  confirmation; schema downgrades are refused).

## Quality / calibration
- `pnpm quality battery-verify|battery-score|calibration-fit|ablation|latency|cold-start|proof-demo …`
  Fitted calibration values are emitted only when they beat bootstrap on
  held-out Brier. No baseline is recorded yet — that requires a live run.
