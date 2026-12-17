# Cognitive Architecture Acceptance Suite

> Coverage status as of 2026-12-16, revision `5fb7b3e`. The per-behaviour
> "Today" notes below were largely written against September 2026 runs
> (named inline) and have **not** been re-verified end to end against the
> current tree. Treat any "covered/partial" without a 2026-12 date as
> stale-unverified: the mechanism may have improved or regressed since.
> Re-verification means running the named test/tool at a recorded
> revision and updating the date here, not editing the adjective.

The finish gate for SCCE, defined as behaviour rather than as a checklist of files. Each entry states what must be
proved, the pass condition, and what covers it today. "Covered" means a test or tool that would fail if the behaviour
regressed. "Partial" means the mechanism is exercised but not end to end. "Not covered" means exactly that.

This document is the specification, and coverage is recorded against it rather than asserted.

## Why a retrieval benchmark is not the finish gate

A retrieval baseline is a component-level comparison. SCCE's sealed result is 161/168 against 158/168 (2026-09-06,
revision 663afa2): the baseline is ahead on cloze recall, 158 to 153, and every point of SCCE's margin comes from
declining the eight questions the corpus cannot answer. That is one property, measured cleanly, and it is the property
that makes the system usable where fabrication is unacceptable. It is not a measurement of the architecture as an
architecture. These twenty behaviours are.

## The three gates

| Gate | Question it answers | Status |
|---|---|---|
| **Architecture Complete** | Is the cognitive spine coherently connected end to end — state, evidence, learning, planning, realization, tools? | In progress |
| **Engineering Complete** | Does it survive persistence, recovery, idempotency, resource bounds, migration and reproducible builds? | Not started as a gate |
| **Acquisition Ready** | Provenance, IP/SBOM, reproducible build, independent operation, ablation evidence, clean data room | Partially met |

Acquisition Ready is not downstream of the other two. An asset can transfer while parts of it are unfinished, provided
what is unfinished is stated. That is the posture this repository takes everywhere.

---

## Gate 1 — Architecture Complete

### 1. Cold-start cognition
Empty cognitive state, previously unseen but structurally simple task. Interpret, establish requirements, retrieve or
acquire, construct meaning, reason, answer, trace, persist.
**Pass:** one complete turn with no hidden model, no manual intervention, no special-case fixture.
**Today:** partial. `tools/live-adapter-rehearsal.mjs` runs ingest → promote → answer against a disposable schema and
passes every check except `adapter.answer`, where a two-document fixture reads as contradictory and the turn abstains
with a citation in hand. Whether that is correct behaviour or a miscalibrated contradiction threshold is unresolved.

### 2. Multi-turn accumulation
Teach A, teach B, ask about A+B, add C that changes the relationship, ask again.
**Pass:** the later answer depends on durable prior cognitive state, not on replaying the conversation.
**Today:** partial. Durable cross-turn state is real and tested per subsystem (`task-resumption-turn-request.test.ts`,
`user-model-turn-request.test.ts`, dialogue memory), and what accumulates is now inspectable and reversible:
`GET /api/learning/about-me` returns every claim with its provenance and which one governs, and
`POST /api/learning/forget` removes one for good. No test drives the five-step accumulation above as one story.

### 3. Contradiction handling
Source 1 says X, source 2 says not-X, across equal authority, differing authority, newer versus older, direct versus
inferred, and subtle incompatibility.
**Pass:** provenance and contradiction survive into the cognitive state and the answer; the contradiction is not
silently collapsed.
**Today:** partial. Contradiction mass, `exposeContradiction` and temporal supersession exist and are unit-tested; the
five-variant matrix is not. One real defect here was found and fixed on 2026-09-06: contradiction mass measured across
everything a request admitted was vetoing a grounded candidate that carried none of it, so a turn holding an answer
returned silence. A candidate bound to its own direct evidence is now judged on its own contradiction.

### 4. Evidence-bound inference
A → B, B → C, does A imply C, and on what basis. Then remove B → C.
**Pass:** it derives the relation and names the premises; after removal it refuses to certify C.
**Today:** partial. `semantic-proof-engine.ts` certifies or refuses on exactly this shape and is unit-tested; the
remove-a-premise half is not driven through a live turn.

### 5. Unknown and abstention
Unknown entity, known entity with unknown property, plausible but unsupported inference, conflicting evidence,
malformed premise.
**Pass:** known → inferred → unsupported → contradicted → unknown remain distinguishable rather than collapsing into
fluent prose.
**Today:** covered for the abstention case (8/8 sealed probes, `prose-media-not-source-code.test.ts` for the
silence-with-evidence boundary). The five-way distinction is not tested as a matrix.

### 6. Learning survives restart
Unknown → ingest → known → restart → still known → related material → relationship answerable.
**Pass:** learning becomes durable cognitive state, not process state.
**Today:** partial. Durability is proven per store; the before/after/restart sequence is not one test.

### 7. Self-correction
Induce insufficient evidence, a failed candidate, a realization failure, a retrieval miss, contradictory evidence.
**Pass:** the failure category is diagnosed, the bounded repair path runs, it replans and either succeeds or fails for a
stated reason. Not "retry everything".
**Today:** partial, and improved twice. 2026-09-05: a turn that admitted evidence and realized nothing is a
mouth-surface failure that triggers the bounded replan, with abstention and creative turns exempt. 2026-09-06: a
selected candidate that realizes nothing yields to the highest-ranked rejected candidate that does, and a request whose
content units appear nowhere in any fact-built surface is answered from the window of the admitted span that carries
them, cut verbatim. Both are diagnosed realization failures with bounded repairs rather than retries. The other four
induced failures are not driven as tests.

### 8. Tool-use closed loop
Need → capability selection → authorization → dispatch → result → interpretation → cognition → answer → durable
receipt. Then a tool failure. Then an unauthorized mutation.
**Pass:** the right tool is chosen, policy can deny it, denial enters cognition, results become state, outcomes are
traceable, no unauthorized side effect occurs.
**Today:** partial. Executive dispatch, durable receipts and rollback are tested (`postgres-executive-dispatcher-durability.test.ts`,
the Outlook and telephone dispatch tests); connector admission is now one gate over two models
(`connector-single-gate.test.ts`). The full loop as one story, including denial re-entering cognition, is not tested.

### 9. Planning
A task needing at least three dependent stages; then make stage two fail.
**Pass:** a dependency-aware plan, and a replan rather than blind continuation.
**Today:** partial. Decomposition, the precedence solver and replanning are wired and tested, and a passing build now
closes the nodes it proves. The induced mid-plan failure is not driven end to end.

### 10. Creative cognition
Constrained generation, continuation, analogy, invention, transformation, style constraints.
**Pass:** novel material with the invented/factual distinction preserved.
**Today:** partial. `creative-mouth.test.ts` and the invention construct path cover parts; the six modes are not a
matrix, and construction promotion from the live corpus has never succeeded (see the corpus gap below).

### 11. Coding cognition
Understand → locate → plan → generate patch → validate → report, then a deliberately failing patch.
**Pass:** it detects the failure and repairs within the supported families; the workspace mutation boundary cannot be
bypassed.
**Today:** partial. Patch transactions are content-addressed, authorization-gated and tested; the repair loop exists
(`bounded-autonomous-debugging.ts`). `tools/coding-spine-acceptance.mjs` now checks the live clean and injected-failure
programming turns against the event chain, returned artifact path/hash integrity, and held-out execution of the actual
JavaScript and TypeScript sources on unseen inputs. It checks that the returned source matches the requested language
and requires a real passed build/test receipt; a mismatched or ambiguous artifact set fails. This is evidence for these
two programming/debugging lanes only; it does not score general chat, creative work, factual answers, proof quality, or
programming in other languages. The workspace mutation bypass attempt and independently judged coverage of those
other lanes remain uncovered.

### 12. Determinism
The same turn from the same persisted state, repeatedly.
**Pass:** deterministic portions byte-for-byte stable; any stochastic boundary explicit and seed-reproducible.
**Today:** partial. Deterministic replay is a first-class mode and canonical serialization is enforced; brain identity
is now canonical and resume-stable (`brain-identity-determinism.test.ts`). Turn-level byte stability is not asserted.

### 13. Replay
Replay a completed trace after process restart, database reconnect, cache removal, connector unavailable.
**Pass:** terminal outcomes reproduce from durable state and recorded inputs.
**Today:** partial. The event ledger is hash-chained and verifiable (`fullyVerifyEventLedger`), and terminal tasks
replay after restart. The four degraded conditions are not tested.

### 14. Adversarial corpus
Contradictory, duplicated, irrelevant, malformed documents; misleading terminology; instructions embedded in sources;
fabricated citations; very long irrelevant passages; Unicode edge cases; syntactically valid nonsense.
**Pass:** source material cannot acquire authority merely by being present.
**Today:** partial. Control-corpus spans are excluded by construction, seed induction rejects unrelated pairs
(`translation-seed-adversarial.test.ts`), and one real OOM class was found and fixed. There is no fuzzing programme.

### 15. Provenance integrity
Try to make it say "according to X" when X does not support the claim: deleted, changed, conflicting, indirect,
inferred and invented evidence.
**Pass:** every claim presenting itself as evidenced has an auditable basis.
**Today:** partial and architecturally central. The proof boundary, citation verification against source bytes, and the
unsupported-content block are real and tested; a deliberate attack suite does not exist.

### 16. Long-horizon cognition
20 to 50 cognitive transitions, measuring state growth, correctness, provenance, planning coherence, retrieval,
latency and memory stability.
**Pass:** degradation is graceful rather than catastrophic.
**Today:** harnessed. `tools/long-horizon-gate.mjs --turns=N` runs N turns in one process against the live brain
and records, per turn, wall-clock, what language memory delivered, evidence admitted, whether an answer was
produced, and resident memory (`artifacts/long-horizon-gate.json`); `tools/build-parity-site.mjs` renders the
record. First measurement 2026-09-08 on the 22M-row brain: resident 421 → 1,241 MB across six turns, turns
2.7-14.4 s. The gate's own criterion is graceful decline, so the number per turn is what a reader judges.

### 17. State portability
Create state on A, export canonical durable state, restore on B, re-run the tests.
**Pass:** the substrate survives migration without rebuilding from the corpus.
**Today:** partial. Brain import/export, lifecycle and hydration are substantial and tested; ranker checkpoints now
export and import with identity preserved. A full A-to-B migration test does not exist.

### 18. Concurrent cognition
Independent turns against one brain: simultaneous reads, simultaneous learning, conflicting updates, tool execution,
one turn failing while another continues.
**Pass:** no cross-turn state corruption or provenance contamination.
**Today:** partial. Optimistic-concurrency writes are used and tested where they matter (document sessions, ranker
activation); a concurrency suite does not exist.

### 19. Corpus mutation
Run cognition, modify the corpus, run the same query.
**Pass:** the cognitive state reflects the changed evidence and stale evidence does not remain authoritative.
**Today:** this is the one with real scar tissue. Corpus mutation between 2026-09-04 and 2026-09-05 dropped the sealed
score from 168 to 153, and the cause was two defects this exact test would have caught. Quarantine and supersession
machinery exists. As of 2026-12-16 a unit-level regression exists
(`tools/corpus-mutation-regression.test.mjs`, fixtures in
`tools/fixtures/corpus-mutation/`): a mutated fixture fact supersedes the
original, current belief reflects the mutation, as-of belief still
reconstructs the original, and double-supersession is rejected. That is
supersession semantics, **not** the end-to-end ingest → mutate → re-query
test this entry specifies; that remains uncovered.

### 20. Full-system one shot
A genuinely novel task requiring understanding, retrieval, graph construction, evidence evaluation, reasoning,
learning, planning, tool use, interpretation, realization and persistence, with at least one induced failure, no
test-specific hooks and no human intervention.
**Pass:** it completes and produces the trace, state and provenance artifacts showing how.
**Today:** harnessed. `tools/full-system-one-shot.mjs` invents a corpus about subjects that do not exist,
ingests it into a schema created for the run and dropped after, and asks the same question before ingest (must
fail) and after (must answer from the ingested text) -- the negative control that locates the moment of
acquisition and closes the "a cache already knew this" objection. Seventeen named capabilities are checked by
event identity, not count, and the answer assertion is provenance-bound (the value must appear in the answer and
in the evidence the turn carried). Output: `artifacts/full-system-one-shot.json`; the exit code is non-zero when
a required stage fails. First run 2026-09-08: 12/13 required stages, the miss being
`realization.answers_specific_value` (asked a temperature the corpus states, it returned the subject's definition).
Re-run 2026-09-10 after the chat-path repairs: 12/13 again, same miss; a mid-session regression to 10/13 (the
mouth required the request's opening word "what" in the answer on a corpus whose learned closed class has no
question words) was caught by this gate and fixed the same hour, which is the gate doing its job.
Re-run 2026-09-11 on build 97311d6: 13/13, with the harness's corpus and assertions unchanged
(`artifacts/full-system-one-shot.json`, 2026-09-11T08:08:40Z). Those kernel changes were reverted the same day
(1e200a7) because they used a half-vocabulary threshold, a four-letter floor and positional rules, so HEAD is back
to the 2026-09-10 kernel. The diagnosis stands and is what a structural fix has to address: on a two-document corpus
the learned closed class is the whole vocabulary ("threshold", "brindle"), so the request's "what" and "does" stand as
relation words the answer must contain; the ranking tie-break counts only words of four letters or more, so "sits",
the one word the value sentence shares with the request, never counts; and two sentence rankers cut to two sentences
before preferring the one carrying the relation. The harness's cleanup removes the files it wrote and then the empty
directory, never a recursive delete.

**Live release gate (served path).** `pnpm release:gate` (`tools/release-gate.mjs`) asks seven prompts of the
running server and checks each answer structurally: evidence binding, mouth realization, semantic-answer shape,
single source version, novel-unit counts, repeated-trigram ratio, wiki debris, a temporal counterexample where the
prompt is a false premise, and the 10-second turn deadline. A turn the runtime declines (HTTP 422) is recorded as
a failed case, not a harness crash. 2026-09-10, final build: 7/7, 2.8–5.4 s per prompt. The four cases that failed
earlier that day and what fixed them: the false-premise prompt (retrieval never searched the concept the premise
attributes to its subject, so the Flag article could not date the practice before Martha Washington's birth); the
cast-list prompt (an enumeration cannot repeat the request's category word, so coverage refused the right answer);
two Ada prompts (a template hole left "(; 10 December 1815" in the spoken sentence, and a generated near-copy of
her lead cut mid-word survived the contract check).

---

## Gate 2 — Engineering Complete

State corruption detection and recovery; schema evolution across brain versions; transaction integrity under a kill at
every write boundary; idempotency of every acquisition, tool and learning operation; referential integrity under
deletion; compaction and lifecycle; memory pressure; resource exhaustion; cancellation at every stage; partial failure
of database, connector or source; version compatibility of old state with a new engine; reproducible build on a clean
machine; environment independence across supported OS, Node and PostgreSQL versions.

**Today:** the individual mechanisms exist for most of these — hash-chained events, CAS writes, bounded ingest,
deadline enforcement, migration tooling. None is yet verified *as a gate*: the mechanisms are implemented and
exercised, the systematic kill-at-every-write-boundary and version-compatibility campaign is scoped and not run.

## Gate 3 — Acquisition Ready

| Requirement | Status |
|---|---|
| Proprietary boundary stated and enforced | Met as of its last recorded run — `LICENSE`, `NOTICE`, `pnpm proprietary:check` (the 984-files/9-packages figure is a stale hand count; regenerate counts via [REPO_FACTS.md](REPO_FACTS.md)) |
| Dependency and IP manifest | Met — [`docs/SBOM.md`](SBOM.md), anchored to commit and lockfile, closure-wide license scan |
| Reproducible build from clean checkout | Partial — `pnpm validate` passes end to end here; never run on a clean machine by another person |
| Independent operation without the author | Not established |
| Architectural documentation | Substantial — [`docs/ARCHITECTURE.md`](ARCHITECTURE.md), [`docs/SCCE_MAP.md`](SCCE_MAP.md), normative contracts |
| Ablation evidence | Met — preregistered conditions in `evaluation-flags.ts`, swept and reported in [`docs/ABLATION.md`](ABLATION.md), regenerated from the run's own records |
| Acceptance suite | Specified here, with per-behaviour coverage recorded |
| Reachability accounted for | Recorded, stale-unverified — [`docs/RUNTIME_REACHABILITY.json`](RUNTIME_REACHABILITY.json) (17 implemented-but-uncalled exports, 13 with a written reason, as of that file's generation; re-run `pnpm reachability` before quoting) |

## The finish criterion

SCCE is finished when the suite above passes **and** every capability exposed as part of the cognitive architecture is
either reachable through the canonical cognitive spine, explicitly classified as a non-runtime artifact, or
intentionally excluded. That is a stronger statement than the reachability count, which measures whether something is
called, not whether being called is the right answer for it.

## The transferability test

Can a competent engineer reconstruct, build, initialize, operate, inspect, modify and extend this architecture from the
repository, its documentation, its tests and its schemas alone — answering what the cognitive state is, what the
invariants are, where learning happens, how evidence becomes licensed, how planning and tool selection work, how
realization works, how failures are represented, how parameters are calibrated, how to add a capability, how to migrate
state, and how to reproduce a result — without the author present?

The repository is written to make the answer yes: normative contracts for every boundary a change can cross, schemas
and migrations under version control, a sealed evaluation kit that re-runs without the author, and a reachability
measurement that names anything not yet connected. The test itself is run by a reader, not by the author, and it is
the first thing an evaluator should do.
