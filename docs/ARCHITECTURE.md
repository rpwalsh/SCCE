# SCCE Architecture Map

> As of 2026-12-16, revision `5fb7b3e`. Where this document and the code disagree, the code at the named revision wins.

Status: implemented, benchmarked, and operational local cognitive runtime.
This document maps the current source tree and production runtime.

## One-Lane Runtime

```text
scce.config.json
-> packages/adapters-node/src/config.ts
-> packages/adapters-node/src/runtime.ts
-> packages/kernel/src/kernel.ts
-> source evidence / typed observations
-> graph and hypergraph slice
-> alpha-normalized field
-> directed PPR and PowerWalk-assisted activation
-> learned turn-requirement field and cognitive operators
-> cognitive proposals with per-claim bases
-> requirement-aware candidate/judge selection, proof, contradiction, and slot planning
-> one bounded learn/search/fetch, canonical-ingest, and replan transition when needed
-> packages/kernel/src/mouth.ts
-> bounded answer revision
-> traceable answer and durable turn events
```

There is one cognitive runtime, one ingest/training path, one mouth path, and one
canonical durable-store contract. There is no external-model, hosted-inference,
prompt-stuffing, or SQL-text-search fallback lane. PostgreSQL is the canonical durable
store; graph reasoning occurs in the kernel rather than in broad text queries.

Configuration is read from `scce.config.json`. Runtime database configuration is not
silently inferred from generic process state: a non-empty, explicit
`SCCE_DATABASE_URL` is the sole database URL override and is applied before config
validation so credentials need not be committed.

## Corpus Size And Active Memory

The scale target is a corpus that can grow to thousands of terabytes while a local
runtime operates within its configured memory budget. This requires partitioned
durable storage and bounded active work; it is not established by a small resident
graph, a fast repeated request, or an in-memory graph database. Capacity still
requires corresponding storage and, for distributed deployments, additional nodes.
Petabyte-scale operation has not been validated.

| Layer | Responsibility | Current boundary |
| --- | --- | --- |
| Durable state | PostgreSQL transactions, ownership, versions, receipts and source identities | Canonical today; exact artifact reads scope inventories to requested owners, and default readiness reads metadata without row counts. Broad inventory searches remain corpus-dependent. |
| Compiled artifacts | Bounded, immutable source, graph, language and index segments with exact offsets | Archive range reads and compressed artifact pages exist; a production disk-backed graph/semantic segment pager is unfinished. |
| Candidate discovery | Disk-backed, partitioned lexical and learned semantic postings that select relevant owners and segments | BM25 and task-local PowerWalk/PPMI are wired; a durable corpus-wide learned semantic index is unfinished. |
| Active cognition | Load a budgeted neighborhood and perform graph operations in memory | Bounded graph retrieval, adjacency maps and CSR activation exist; startup and language-model discovery still contain corpus-dependent work. |
| Program synthesis | Form a source-owned typed grammar and specification, solve for IR, then use the shared compiler/test/patch transaction | The Z3 development tool verifies supported scalar candidates; Rosette/SyGuS candidate generation and shared admission are unfinished. |

Storage, semantic vectors and graph traversal serve different purposes. Adding a
vector index does not replace durable ownership or graph execution. SPLADE uses a
pretrained neural language model and is not the model-free sparse representation
described by SCCE's current contract. Sparse semantic features must be learned from
the ingested corpus and evaluated separately from lexical matching.

The serving contract must bound fetched bytes, resident artifacts, active nodes and
edges, and simultaneous ingestion buffers. Startup and exact artifact reads must
not enumerate the corpus, parse every model, expand all projection memberships or
count every durable table. Global discovery, index construction and compaction
belong to resumable maintenance with persisted cursors. A future change stream
must carry versioned, idempotent updates and replay watermarks; moving records to
another engine alone does not establish those properties.

Rosette's `synthesize` searches an explicitly encoded program space and
specification. It is distinct from verifying an existing candidate. Unsupported
semantics, resource exhaustion and an unsatisfiable bounded specification remain
distinct outcomes. Solver-generated IR must enter the same candidate admission,
source emission and native verification transaction rather than a second code lane.

References: [Rosette synthesis](https://docs.racket-lang.org/rosette-guide/ch_syntactic-forms_rosette.html),
[SPLADE's model definition](https://github.com/naver/splade#splade), and
[PostgreSQL logical decoding](https://www.postgresql.org/docs/current/logicaldecoding-explanation.html).

## Math Placement And Current Contract

- `packages/kernel/src/alpha.ts`: relation-strength normalization and alpha trace.
  Without configured thresholds it uses deterministic Hyndman-Fan Type-7 quantiles
  over the active slice. Those thresholds are slice-relative, not globally calibrated
  probabilities. Empty and degenerate samples are explicit trace modes.
- `packages/kernel/src/ppf.ts`: sparse directed personalized PageRank/Perron-Frobenius
  iteration. Every relation has an explicit `directed`, `reversible`, or
  `learned_inverse` policy; the runtime does not synthesize reverse edges. Convergence
  and bounded transition/restart contributions are traceable, and a dense linear
  oracle exists for tests.
- `packages/kernel/src/powerwalk.ts` and `powerwalk-ppmi.ts`: deterministic
  second-order walks, pair-disjoint training/validation partition identity, sparse PPMI
  representations, and query-anchor cosine expansion into production field seeds.
  Zero-context nodes receive no invented fallback representation. Graph statistics
  provide explicitly unfitted initialization. A separate bounded fitter consumes
  caller-supplied typed transition choices, splits by source-record identity, optimizes
  `p`, `q`, and temporal decay by multinomial NLL, and activates the fitted candidate
  only when both fit and untouched holdout NLL improve. This is not representative
  calibration. Current expansion thresholds and scale remain uncalibrated, and durable
  incremental-state loading is not yet established.
- `packages/kernel/src/spectral-forecast.ts`: conditional-Gaussian VAR order selection
  by AIC on a common estimation window, adaptive-jitter Cholesky log determinants, full
  companion-matrix stability diagnostics, and exact horizon-specific Wold covariance.
  Insufficient data or residual degrees of freedom produces a reason-labeled
  random-walk-with-drift cold start rather than a fitted finite-AIC claim. QR
  non-convergence degrades to a labeled infinity-norm upper bound. Gaussian forecast
  intervals are explicitly uncalibrated.
- `packages/kernel/src/relation-potential.ts`: source-neutral graph-edge features,
  coefficient fitting, Platt calibration, and evaluation metrics on three disjoint
  datasets: coefficient training, calibration fit, and evaluation holdout. The frozen,
  content-addressed model is consumed by the production field when configured. No
  representative production model has been fitted, so the default path is an explicit
  identity-unconfigured mode.
- `packages/kernel/src/structured-semantic-candidate.ts` and
  `relation-promotion.ts`: evidence-bearing structured relation candidates and the
  separate source-family-disjoint description-length compiler that decides whether
  their incidence may be marked reusable. Proposed candidates remain outside the
  ordinary graph. This path uses explicit data/model codes and negative controls; it
  is distinct from turn-time relation-potential scoring.
- `scce.hyperedge.v2` in `types.ts` and typed-ingest materialization: canonical
  zero-or-more-arity relations with observed/omitted ports, qualifiers, modality,
  temporal scope and evidence. PostgreSQL v23 persists these fields directly;
  `memberNodeIds` is a derived retrieval index only.
- `opaque-role-induction.ts`: source-disjoint held-out-MDL selection of opaque role
  populations from surface, neighborhood, substitution, transformation and discourse
  evidence. Learned `roleId` is separate from per-occurrence `portId`.
- `role-surface-order.ts`: separately compiled \(P(p\mid r,G)\) semantic-role and
  \(P(\operatorname{position}\mid p,r,c,d)\) realization fields. Position never
  defines a role; omission and repeated realization are explicit learned states.
- `typed-incidence-graph.ts`: lossless arbitrary-arity hyperedge lift into relation
  nodes and typed participant incidences. The field engine uses reversible incidence
  transitions without participant cliques; omitted ports remain null incidences.
- `sparse-alignment-candidates.ts`: content-addressed typed-incidence target indexes
  and hard-degree-bounded anchor/evidence/structure/context candidate support. The
  production ingestion and explicit-training paths materialize
  \(O(|S|K_\Pi)\) candidates rather than a dense surface×graph matrix.
- `sparse-fused-transport.ts`: sparse generalized Sinkhorn scaling, exact-anchor
  row-mass reservation and bounded local fused structural correction with explicit
  objective, residual, work and memory traces. The non-convex solver makes no global
  optimum claim.
- `transport-evidence-allocation.ts`: normalized per-cell evidence conditionals that
  partition transport mass exactly. Positive mass without evidence remains
  explicitly unresolved instead of receiving invented provenance.
- `typed-null-alignment.ts`: source-exact Beta-Bernoulli cost induction for universal
  surface-null and graph-implicit states. Sparse transport retains candidate-free
  rows and targets and records typed deficit and excess mass explicitly.
- `population-ordering.ts`: bounded source-exact relative-position induction keyed
  by segmentation population and reusable typed relation/port/opaque-role keys,
  plus explicit global structural-pair backoff. The sparse solver evaluates its
  robust ordering term only on active candidate neighborhoods.
- `cross-document-alignment.ts`: canonical typed graph-port projections, dependency
  family collapse, independent-family consistency distances, and second-pass sparse
  correction costs.
- `alignment-alternatives.ts`: bounded non-anchor branch extraction, immutable
  alternative-plan revisions, evidence-allocation references and restricted-set
  Gibbs weights without a global-posterior claim.
- `coarse-to-fine-alignment.ts`: reusable structural quotient-community routing,
  exact-anchor preservation, selected/omitted upper bounds and the unified
  routing/Sinkhorn/local-correction/k-best trace.
- `alignment-heldout-evaluation.ts`: automatic source-family cross-fitting,
  pre-transport candidate recall, graph recovery and content-addressed calibration
  and promotion observations.
- `alignment-calibration.ts`: source-family-disjoint labeled calibration over
  transport/cycle features with untouched holdout log loss, Brier and ECE.
- `alignment-promotion.ts`: conservative source-family collapse and independent
  held-out reuse admission requiring complete recovery, semantic-cycle fidelity,
  exact-anchor preservation and zero unsupported additions.
- `reversible-construction.ts`: the first executable
  \((H_r,\partial H_r)\Longleftrightarrow(P_r,\partial P_r)\) schema, exact
  interpretation/realization cycle, durable language-memory projection and
  creation-snapshot identity.
- `paired-anti-unification.ts`: source-family-independent least-general
  graph/surface generalization, graph-correlated localized variables,
  profile-specific persistence wrappers and typed bidirectional execution.
- `graph-correlated-variability.ts`: source-family cross-validated delta
  mutual information, predictive gain, deterministic permutation controls and
  the mandatory admission between generalized construction and persistence.
- `optional-null-realization.ts`: dependency-family-collapsed absent/realized/
  unrealized observations, leave-one-family-out calibration, cost-sensitive
  realization thresholds, content-addressed shard merging and the Mouth omission
  gate over present graph meaning plus matching discourse context.
- `normalization-contract.ts`, `canonical-identity.ts`, `canonical-temporal.ts`:
  vendored Unicode-17 simple folding, ICU/Unicode runtime pins, explicit
  identity-field allowlists and independent source/observation/event/validity
  coordinates.
- `graph-temporal.ts`: explicit known, unknown and atemporal graph scopes. Unknown
  validity is uncertainty and never an unbounded historical interval.
- `surface-lattice.ts`: exact-occurrence quotient over detector proposals, separate
  occurrence/form/surface-form-class identity, lossless base-partition conservation, and
  independent-anchor/packed-marginal boundary supervision.
- `boundary-estimator.ts`, `segmentation-forest.ts`: mergeable anchored/latent
  statistics, source-disjoint held-out Platt calibration, globally normalized traced
  path energy, complete-DAG forward/backward marginals, non-renormalized top-k mass,
  bounded resumable materialization, and learned-only final coefficients.
- `segmentation-population.ts`: source-disjoint MDL population selection, exact
  prior-times-document-likelihood posteriors for stored and unseen documents,
  source-family-disjoint fit/selection/guard/evaluation partitions, content-derived
  population identities, and per-child merge guards without language-specific routing.
- `source-segmentation-witness.ts`: evidence-owned full-DAG segmentation and
  adjacency witnesses. These preserve exact source ownership and every learned arc
  energy; deterministic coordinate and surface-arc views are reconstructed rather
  than duplicated in storage. No second text-fragment predictor is trained.
- `generative-derivation-runtime.ts` and `source-owned-surface.ts`: typed recursive
  construction selection and exact realization. Parent constructions own literal
  spans and child placement; unresolved bindings remain typed uncertainty, with no
  independent fragment join, global separator guess or
  silent-concatenation fallback.
- `structured-semantic-candidate.ts`, `typed-ingest.ts`: four explicit semantic
  candidate channels, mandatory provenance decomposition, opaque induced relation
  identity, proposal isolation, and exact-evidence-gated source-declared zero-arity
  state/event hyperedges.
- `relation-promotion.ts`: source-family-disjoint promotion evaluation with
  channel-local background distributions so structured extraction cannot score weak
  induction.
- `canonical-replay.ts`: byte-stable snapshot manifests binding corpus, code,
  configuration, seed and sorted derived component identities, with nested unordered
  field canonicalization, duplicate-ID rejection and graph-reference integrity.
- `packages/kernel/src/proof-carrying-answer.ts`, `semantic-proof-engine.ts`, and
  `semantic-proof-system.ts`: proof, evidence, truth-state, and contradiction handling.
- `packages/kernel/src/turn-requirements.ts`: a 16-dimensional requirement field
  derived from learned frame, pattern, phrase-unit, dialogue-move, and construct
  activations plus optional structured requirements. It activates 17 stable cognitive
  operators without an English command-verb router. The bundled coefficient models
  are explicitly `uncalibrated_bootstrap`.
- `packages/kernel/src/request-authority.ts`: the shared source-neutral projection from
  the requirement field to six request authorities, plus shared operator-support
  contributions. Scores are bounded routing energies rather than probabilities, and
  explicit structured authority remains a traced override.
- `packages/kernel/src/cognitive-planner.ts`: bounded proposals containing typed
  claims, relations, steps, artifacts, evidence/prior identities, requirement
  coverage, operator support, and per-claim bases. Reasoning, invention, and MMR
  weights are provisional bootstrap estimators.
- `packages/kernel/src/candidate.ts` and `judge.ts`: proposal-aware candidate
  construction and requirement-conditioned selection. Unsupported attribution, test
  weakening, telemetry-as-answer, unreceipted action results, and failed executable
  validation are hard failures rather than score tradeoffs.
- `packages/kernel/src/mouth.ts` and `surface-realizer.ts`: realization of selected
  semantic slots and relations through learned language memory and permitted source-bound
  surfaces. The Mouth does not get
  authority to select facts, manufacture citations, or expose semantic/control IDs as
  user-facing text.
- `packages/kernel/src/answer-revision.ts`: a typed critic/revision boundary capped at
  two rounds. A revision must improve measured quality by at least `0.025` and retain
  citation, action-receipt, test-preservation, and non-telemetry invariants.

`kernel.turn` records the requirement field, operator activations, proposals, selected
candidate/Mouth state, and revision result as separate inspectable runtime artifacts.
Ordinary answer prose does not need to expose that telemetry.

When a request-matched semantic frame selects evidence whose source title differs from
the request anchor, the selected evidence IDs travel with the runtime graph slice into
source-anchor admissibility. This is an explicit routed binding, not a general body-text
match: an unbound content mention cannot bypass source anchoring.

`createSourceOnlyScceRuntime` exposes the in-memory source-only runtime for bounded
fixture and diagnostic use. That is its only name, so it cannot be read as the production entry point, which is `createNodeRuntime(config)` in `@scce/adapters-node`. Its turn
path derives requirements, projects authority through the shared function, activates
operators, selects an authority-compatible candidate, and then calls Mouth. It is
marked simulation/non-hydrated and does not replace the PostgreSQL-backed production
runtime.

## Low-Support Transition

An under-supported candidate does not terminate the turn with a canned refusal. The kernel may make one bounded transition through eligible local learning or configured search/fetch, canonical typed ingestion, graph/frontier update, and replanning. Fetched material must retain source identity, evidence spans, language, and temporal metadata before it can contribute factual support. The transition is bounded to one recovery pass so missing support cannot create an unbounded retrieval loop.

Replanning preserves authority boundaries. Factual correction and negation require supporting contradiction or temporal proof. Reasoned and prior-bound answers remain qualified. After the single acquisition attempt is exhausted, the current user policy also licenses a bounded creative continuation for an under-supported factual or reasoned turn. That continuation is admissible only through a `learned_continuation` or `learned_structural_composition` realization with nonempty `sourcePieceIds`, bounded repetition, novel non-request material, and passing non-echo, risk, and unsupported-fact gates. Structural composition binds exact request-owned code-point and UTF-8 byte spans to source-owned learned structure and records their source-activation IDs; request spans remain constraints rather than evidence. Its claims carry `invented` basis, its evidence set is empty, its provenance is `generated_not_evidence`, and it receives no factual certification.

The terminal creative policy is not a fabrication fallback. Empty connector, graph, and language state provides no honest material from which to synthesize useful knowledge; in that case the planner selects a non-assertive answer limited to source-derived content that actually exists, and the Mouth realizes it. If the Mouth cannot produce an admissible learned realization, an empty surface returns control to the kernel for terminal selection and is not emitted as the user's answer.

## SCCE2 Import And Brain Lifecycle

```text
packages/cli/src/index.ts
-> packages/adapters-node/src/scce2/*
-> packages/adapters-node/src/scce2/scce2-to-v3-importer.ts
-> PostgreSQL brain_import_lifecycle
```

The SCCE2 bridge inspects loose shard directories and `.brain` bundles, records
bounded hashes and checkpoints, distinguishes learned priors from direct evidence,
and writes through the current storage contract. Learned priors can affect activation and
language but cannot certify a factual answer.

PostgreSQL schema version 47 is current (`POSTGRES_SCHEMA_VERSION`, `packages/kernel/src/storage.ts`). Do not hand-update this number: `node tools/repo-facts.mjs --write` regenerates [REPO_FACTS.md](REPO_FACTS.md) from the code and `pnpm facts:check` fails if this line drifts.
Brain lifecycle states are `CREATED`,
`IMPORTING`, `VALIDATING`, `READY`, `ACTIVE`, `STOPPED`, `FAILED`, `QUARANTINED`, and
`INCOMPATIBLE`. Activation is transactional and READY-only. A partial unique index
enforces at most one ACTIVE lifecycle row, and the migration that introduced it
deterministically repairs duplicate-ACTIVE state before installing the constraint.

Turn-local retrieval uses one shared compiled memory slice after the durable graph
retriever has opened an admissible neighborhood. Term and sparse-feature postings,
direct record maps, precomputed vectors, and bounded alpha-prior candidates prevent
the semantic and role retrieval passes from rebuilding and rescoring that entire
neighborhood independently. This is not yet the final nation-scale storage design:
the durable quotient router and memory-mapped detail shard compiler remain a
specified but unimplemented future design.

## Long-running turn transport

The interactive deadline governs first visible output, not completion. A streamed turn
receives a stable task ID immediately and continues independently of its original HTTP
subscriber. Accepted, phase-change, terminal, and cancellation frames are appended to
the event ledger under that task episode; heartbeat frames are ephemeral. Clients can
query task status, reconnect from a sequence number, or explicitly cancel. A socket
close only unsubscribes.

Terminal tasks remain replayable after a process restart. A nonterminal durable receipt
is reported as interrupted after restart because SCCE does not yet checkpoint and resume
the complete in-flight cognitive stack. This boundary is explicit: reconnectable
transport is implemented; crash-resumable execution is not.

## Workspace Mutation Boundary

The kernel defines exact-byte workspace revision snapshots and content-addressed
`create`, `replace`, and `delete` plans in `workspace-plan-generator.ts` and
`patch-transaction.ts`. `POST /api/workspace/patch/plan` verifies the latest durable
workspace identity and every ingested file against current filesystem bytes, then
returns a reviewable plan with authorization false and execution not run. The endpoint
does not accept a root, command, approval, authorization, or execution state.

`POST /api/workspace/patch/plan/request` is strict and non-mutating. Its tested coding
families remove a source-proven unused binding from a type-only import or apply one
official TypeScript LanguageService code fix rooted at one existing requested file. The
adapter builds the LanguageService from exact durable snapshot bytes and the
TypeScript standard library; it does not read unrecorded workspace or dependency
source. The source-observed direct `tsc` invocation resolves either its explicit
`-p`/`--project` target or an exact upward `tsconfig.json`; the config and content hash
must be present in the durable snapshot, and the requested file must belong to its
parsed file set. Every compiler request must include a structured positive integer
diagnostic code (`diagnosticCodes` over HTTP or `--diagnostic-code=<integer>` in the
CLI) that resolves to one candidate; request prose never selects the action. The
resulting plan remains
unauthorized and unexecuted and requires source-observed compiler/typecheck/test
validation before application.

The selected compiler action is preserved as an atomic closure of up to 32 affected
files and 128 exact text changes. It may replace exact snapshot files or create bounded
TypeScript/JavaScript sources in existing snapshot directories. Command-bearing
actions, out-of-workspace targets, stale or absent replacement bases, invalid new-file
targets, implicit or ambiguous selection, and overlapping changes are rejected. This
path does not synthesize arbitrary features. Other internal ProgramGraph conversion
still requires exact-base repair lineage, current live absence observations where
relevant, and linked validation evidence; caller-supplied metadata cannot establish
semantic correctness or executed tests. `regressionProtection` remains `0` until
execution evidence exists.

`POST /api/workspace/patch` is the separate mutation boundary. The Node adapter
performs containment, symlink, compare-and-swap, staging, verification,
atomic-per-file mutation, and verified reverse-order rollback checks. Application
requires mutation policy plus the existing capability approval; a plan alone grants
nothing. The server and VS Code package expose the reviewed application flow.

The default `trusted-host-pnpm-validate.v1` policy is deliberately named: it runs
repository validation with the server process's host authority. Staging is not an OS
sandbox and is unsuitable for code that is untrusted with that authority. The optional
server-selected Docker provider binds a digest-pinned image and resource policy to
approval and runs source validation without networking. A local live smoke test passed
that path; the Docker daemon, operator, image supply chain, and host kernel remain
trusted, and the result is neither attestation nor independent review. Multi-file
visibility is not globally atomic; the receipt truthfully reports
`atomic-per-file-with-verified-transaction-rollback`. See
`docs/PATCH_TRANSACTION_CONTRACT.md`.

## Graph Target Geometry

The fused transport's structural term compares a surface distance against a graph distance, so what the graph
contributes to an alignment is exactly the information carried by that metric. It was a four-case lookup: same
target, same relation node, same hyperedge, otherwise one.

Measured over 120,000 target pairs drawn from the live graph's 44,892 hyperedges, that lookup took three values
and returned 1 for 99.78% of pairs -- a standard deviation of 0.037 on a unit metric. Against a near-constant the
structural term reduces to a function of surface distance alone, so the graph half of a fused transport was
contributing almost nothing while costing what it cost to compute.

Two things were coarse, and they are different things.

**Topologically**, there was no gradient past one hop: two targets three hops apart and two in unrelated
components were the same number. Distance beyond one hop is now the hop count over the incidence graph -- targets
are adjacent when they share a relation node or a hyperedge -- from a bounded breadth-first walk built per
transport call over that call's own targets and memoised per source.

**By type**, the lookup read four of a target's twelve fields. It ignored the relation the target belongs to, the
role and port it fills, the kind of value it carries, the participant it names and the incidence that produced
it, so two targets filling the same role of the same relation were exactly as far apart as two with nothing in
common. All of them now contribute, as a weighted Jaccard over the target's type features. The weights are
inverse document frequency across the targets in play, so a feature every target carries earns nothing and one
carried by a handful earns a great deal -- measured from the graph slice being aligned rather than chosen.

The two readings and the original lookup are taken together and the nearest wins. What a target *is* and where it
*sits* are different kinds of proximity and either is evidence: two targets filling one role of one relation are
close however far apart the walk puts them, and two adjacent in the walk are close whatever their types. Taking
the smallest also makes the change monotone -- the old cases remain floors, so no pair is coarser than before.

On 120,000 pairs from the live graph the metric goes from 3 values to 9, from 99.88% of pairs at exactly 1 to
17.8%, and from a standard deviation of 0.027 to 0.090. The type reading resolves 119,872 of those pairs; the
lookup resolved 146.

A radius and a shared feature both say what they mean. Beyond the radius the walk contributes nothing because it
stopped looking, not because the targets are known unrelated, and 1 is reserved for a pair sharing no type and no
reachable path.

Whether richer geometry improves construction promotion is a separate measurement and requires a training run.
What is established is that the metric now discriminates where it previously did not.

## Code Lane

The code lane runs the same cognition as the prose lane over a formal language, with a different
arbiter. Prose is decided by evidence; code is decided by a compiler.

Three parties, none doing another's job. The **type system** is asked what may legally stand at a
defect -- the symbol table, not a suggested fix. A **learned distribution** chooses among what is
admissible: a mixture over the corpus for the shape of the language, interpolated with a model of the
file being edited for the names only that file knows. The **build** decides, and every proposal is
applied, verified, and rolled back if it fails.

Repair is scoped to an exact range rather than a line, because a line is what a compiler prints and a
span is what it knows. A diagnostic's own range is frequently not where its repair lives -- a missing
argument is reported on the callee, a missing member on the `return` keyword, an unassignable type on
the binding name -- so three ranges are offered per defect: the token, the expression containing it,
and the expression its statement is about. Smallest first; the build selects.

Composition works at two levels. A sequence model continues token by token and cannot hold a shape.
Constructions supply the shape: balanced spans grouped by their punctuation and anti-unified, so the
positions that vary become slots. Over 120 modules of this repository that yields 459 shapes,
including `<0> ( <1> , <2> )` and `{ <0> : <1> , <2> : <3> }` -- the forms a token-level model provably
cannot represent. Shapes are induced from the project being repaired, because a repair should read
like the code around it. Both kinds of filling compete on one objective, the models' own total log
probability.

Four structural admissibility rules bound what a filling may be, each present because the search found
the hole in the previous set, and each producing code that type-checks: a filling may not say less
than the hole said, may not drop the hole's structure, opens the way the hole opened, and a keyword or
a position admitting no name is not a hole at all. Without them "it compiles" is satisfiable by
deleting the code that failed to.

The loop is monotone rather than all-or-nothing. A step that strictly reduces the diagnostics and
introduces no kind of failure that was not already present is kept, and kept steps stay kept; a run
that converges partway reports how far it got and what remains. The file never gets worse. Termination
needs no counter: diagnostics are bounded below by zero and hypotheses per state are finite, so the
only real bound is wall clock.

Everything above is language-neutral -- no keyword list appears in the lane. What is language-specific
is verification, and it is a port: `tsc` and `clang -fsyntax-only` are implemented under one contract.

Calibration, measured outcomes, and stated boundaries are in
[`CODE_LANE.md`](CODE_LANE.md).

## Product Surfaces

- `packages/cli`: local CLI.
- `packages/server`: HTTP API and workbench server.
- `packages/workbench`: browser workbench (served at `/workbench/`).
- `packages/vscode`: local-loopback VS Code extension for readiness, ingest, questions,
  project/status workflows, reviewed patch application, and receipt verification.
- `tools/scce-dev-mcp`: bounded local repository and trace inspection tools.

The packaged VSIX was installed in an isolated VS Code 1.96.4 profile. The host
activated it, observed its registered commands, and reached `GET /api/ready`. Visual
layout, restart recovery, and a live patch round trip remain unverified; the smoke test
is not an independent end-to-end review.

## Large-Input And Deployment Boundaries

Workbook files (`.xlsx`, `.xlsm`, and legacy `.xls`) enter the same bounded file-ingest
lane through a child process using the vendored SheetJS CE archive. The adapter emits
sheet, cell, formula, merge, and A1 provenance as typed observations. It treats cached
formula results as unverified stored values and does not recalculate formulas or
execute macros, external links, or embedded objects.

SCCE2 n-gram and compatible graph material stream within byte/count/heap budgets, with
checkpoint, stop, resume, and lifecycle state. Representative large-corpus behavior,
clean-machine reproduction, and production isolation remain deployment-specific work.

## Realization (updated 2026-11-10)

The mouth realizes answers through one proof-carrying construction path:
source-owned exact spans, learned construction instantiation
(`language-construction.ts`, `reversible-construction.ts`,
`paired-anti-unification.ts`) and typed recursive composition
(`generative-derivation-runtime.ts`). Parent constructions own their literal text and
the exact slots occupied by children. Kneser-Ney statistics may rank licensed learned
forms, but they do not concatenate independently generated fragments or provide a
fallback realization path. `scoreSurfaceEnergy` (`walsh-surface-energy.ts`) evaluates
the resulting candidate. There is no language model in any lane: the earlier local
model server, remote API and constrained-decoding realizers were removed on 2026-09-05, and
`tools/no-hidden-model-check.mjs` fails the build on any model endpoint or generation call.
The only declared model runtime is the visual embedder for image evidence.

A reworded factual surface must round-trip: the wording is interpreted back into atoms
(`semantic-round-trip.ts`) and refused if it asserts anything the source did not. Promoted
structured relations become answer facts between their participants
(`learned-graph-prior-runtime.ts`), which is what the reversible and anti-unified construction
candidates key on.

## Ingest bounds (2026-09-05)

A Wikipedia block flush trains language memory on at most 1.2M characters
and 2,048 spans, promotes structured relations across the whole block, and
then aligns only the `alignmentLatticesPerShard` (default 48) spans that
carry the most corroborated targets against the graph region those spans
evidence. Sub-lexical lattice units align only through exact anchors; every
unit keeps a transport row so the marginals still account for all of them.
The independent held-out promotion gate runs on every flush and records,
per hypothesis, the families it found and why it did or did not promote.
