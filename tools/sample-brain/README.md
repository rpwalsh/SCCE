# Sample brain fixture

Four tiny original sources for a first-run demo. They exist so a fresh
install can prove the learn → ask → cite loop (and the decline path) in
minutes, without a corpus download and without training anything.

```text
node tools/seed-sample-brain.mjs            # dry run: prints the exact plan
SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) \
  node tools/seed-sample-brain.mjs --apply  # ingest the four sources via the local API
```

Then ask, for example: "What does the lighthouse keeper do at dawn?" and
"What is the capital of the Moon?" — the first answers from the lighthouse
source, cited; the second declines instead of inventing an answer.
Measured 2026-12-17 on a brain trained on these four documents
(the Zorblax document then lived outside the repo; it is zorblax.md here now): the lighthouse, Bramley-apple and
Zorblax-founder questions answered with evidence in about 7 seconds each,
and the Moon-capital question declined. Answers at this scale are exact
source sentences, not fluent synthesis.
