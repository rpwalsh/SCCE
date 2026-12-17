# Sample brain fixture

Three tiny original sources for a first-run demo. They exist so a fresh
install can prove the learn → ask → cite loop (and the decline path) in
minutes, without a corpus download and without training anything.

```text
node tools/seed-sample-brain.mjs            # dry run: prints the exact plan
SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) \
  node tools/seed-sample-brain.mjs --apply  # ingest the three sources via the local API
```

Then ask, for example: "What does the lighthouse keeper do at dawn?" and
"What is the capital of the Moon?" — the second should decline instead of
inventing an answer. Known limit, measured 2026-12-17: on a fresh
sample-only brain the first question also declines
(`runtime.declined.no_admissible_surface`); three tiny sources prove the
ingest and decline paths, not yet cited answering.
