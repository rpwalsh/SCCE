# Commercial licensing

SCCE's source is published for inspection only (see [LICENSE](LICENSE)).
Running it requires a commercial license.

## What you are licensing

A self-contained cognitive runtime that:

- **Proves what it says.** Every factual answer is bound to ingested evidence
  with an inspectable proof route. There is no generative model anywhere in
  the runtime — not a hosted API, not a local one. Factual admission is not
  delegated to a model whose learned weights serve as the source of truth; it
  is constrained by explicit evidence and proof boundaries, and wording comes
  from learned constructions and language memory over the admitted corpus.
  When it doesn't know, it says so, and that behaviour is measured rather
  than asserted.
- **Runs where your data must stay.** CPU-only, PostgreSQL-backed, zero
  network dependency at inference time. Suitable for air-gapped,
  regulated, and privacy-critical environments where LLM APIs and GPU
  clusters are non-starters.
- **Is auditable end to end.** Sealed evaluation harness with a
  cryptographic custody chain, and a no-hidden-model gate that fails the
  build on any model endpoint or generation call in the scanned source
  and package files. Counts are generated, not hand-written — as of
  2026-12-17 at revision `3308b9f`: 3,592 static `it(`/`test(` call sites in the kernel
  (5,454 across the workspace, in 944 test files) and 2,130 scanned
  source/package files. Call sites are not executed tests; the executed
  count comes only from a test run at a named revision. Regenerate with
  `node tools/repo-facts.mjs --write`; see
  [docs/REPO_FACTS.md](docs/REPO_FACTS.md). The previously quoted
  1,704 / 2,228 / 997 figures were stale hand counts and are withdrawn.

## Verified performance

> Every number in this section is as of the run named beside it. Nothing
> here is a claim about the current tree until it is re-run at a named
> revision; the sealed score below predates the current schema and
> calibration state.

On this repository's sealed cloze benchmark (168 questions, real Wikipedia
corpus, 2026-09-06, revision `663afa2`): **161/168** exact answers against
158/168 for an independent BM25 reference on identical evidence, reproduced
exactly in two back-to-back standalone runs.

The shape of the result matters more than the total. On the 160 answerable
questions BM25 scores 158 and SCCE scores 153: on recall alone, the lexical
baseline is ahead. All of SCCE's margin comes from the eight abstention
probes — **SCCE declines all eight questions the corpus cannot answer; the
reference answers all eight and is wrong all eight times.**

That is the commercial difference, and it is the only one this benchmark
establishes. A system that invents an answer when the evidence is absent
cannot be deployed into regulated review, engineering evidence, or contract
analysis. Recall on this set is five questions below the 2026-09-05 figure
and the cause is under investigation; the earlier number is not quoted as
current.

Latency, measured in the same run: 2,691 ms median per answer in a
resident runtime, 4,833 ms at p90. A fresh CLI process pays an additional
one-time seed of roughly 2.4 s.

Methodology and custody chain: [the sealed evaluation kit](tools/sealed-eval/README_FIRST.md); the per-run record is available on request.

### Measured proof run, 2026-12-17

The newer end-to-end measurement is
[docs/PROOF_2026-12-17.md](docs/PROOF_2026-12-17.md); its numbers bound
what the sealed score above does not. In short: 1,451 SimpleWiki
articles + 92 non-wiki reports trained into a 1.99 GB brain at
~1.4 KB/s wiki throughput (vs ~0.7 KB/s earlier baseline); storage
amplification ~213x on that brain before the fixes, and 231x -> 58.6x
(0.335 MB/article, schema v46 slice; honest floor ~50-55x) after them.
The 55-prompt battery went from factual 0/15, decline 8/8, mean 70.4 s
to a 31-prompt subset at factual 5/15, decline 8/8 preserved, creative
1/4 answered 0 acceptable, code 1/4 answered 0 correct, mean 34.8 s,
RSS 833 MB -> 2,998 MB. Calibration: 13/501 ids with observations,
0 installable, nothing installed. There is no Claude-quality claim:
creative/code quality and proof-scale latency are the remaining gap,
and the sealed-run latency above is not the proof-brain latency.

## What is not being sold

There is no withheld private runtime and no fitted private calibration
behind this source: the shipped calibration values are the public
bootstrap values, and a trained brain is the operator's own PostgreSQL
state. See [private-runtime/README.md](private-runtime/README.md). A
license buys the engine and the right to run it, not accumulated state
that does not exist.

## Intellectual property and dependencies

SCCE's own source is proprietary and inspection-only (see [LICENSE](LICENSE)).
It is not open source, and it does depend on third-party open-source
components — eight direct runtime dependencies, all under permissive
licenses (MIT, Apache-2.0, BSD-2-Clause, Unlicense), with one vendored
archive recorded by checksum. The full manifest is
[`docs/SBOM.md`](docs/SBOM.md), regenerated by `pnpm sbom`. The cognitive
core is deliberately light: `@scce/kernel` declares a single runtime
dependency, and the third-party surface is concentrated in the adapter
layer where SCCE meets PostgreSQL, document parsers and tree-sitter.

## Use cases

- Grounded question answering over private document sets
- Evidence-bound assistants for compliance-sensitive workflows
- Workspace-aware coding assistance with bounded, reviewable changes
- Research platform for non-neural cognitive architectures

## Getting a license

Open an issue at [github.com/rpwalsh/SCCE/issues](https://github.com/rpwalsh/SCCE/issues)
with the label `licensing`, or contact the repository owner. Proposed
evaluation terms are drafted in
[docs/EVALUATION_LICENSE.md](docs/EVALUATION_LICENSE.md); they are an
optional proposal, not an offer, until adopted. The inspection-only
source license itself is already chosen and is not an open decision.
Support expectations are stated in [docs/SUPPORT.md](docs/SUPPORT.md).
