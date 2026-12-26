# Gate audit (2026-12-17, branch fix/gates, base a9b3dbc)

Sarah flagged `retainedDialogueQaPublished=false` in the 5 GB brain-build
receipt as hallucinated ceremony she did not write. It existed in exactly one
place (`tools/build-5gb-multicorpus-brain.mjs`, receipt `checks`) and blocked
nothing by itself — but it was a symptom. This audit inventories every
boolean gate / readiness flag / admission veto / publication flag / decline
reason that can block answering or activation across kernel, adapters-node,
server, cli, and tools, classifies each as real safety/provenance/abstention
or ceremony, and removes the ceremony. No opt-outs: removed gates are gone,
not flag-flipped.

## Inventory counts (measured at base)

- 730 non-test TypeScript files in kernel/adapters-node/server/cli;
  269 non-test `.mjs` files in tools.
- 938 boolean-typed fields (532 unique names). Most are data (converged,
  exported, hasTests, outcome, …), not gates. Gate-shaped names:
  ready/readiness 5 fields, admit/eligible/allowed/permitted/authorized 31,
  publish/promote/activate 10, verify/certify/approve 35,
  decline/abstain/withheld/block/reject 34, enabled/disabled 21,
  `require*` 28, `allow*` 20.
- Word hits in kernel/adapters/server/cli source: `gate*` 455, `veto*` 13
  (all comments), `readiness` 136, `*Published` 44, `decline*` 152,
  `abstain*` 44, `quarantine*` 139, `*Eligible` 185.
- Decline reasons: 3 withheld reasons (`withheld.no_admitted_evidence`,
  `withheld.surface_refused`, `withheld.program_candidate_unverified`) and
  10 `program.readiness.*` reasons rendered in `packages/server/src/decline.ts`.
- 9 gate scripts in tools (`release-gate`, `launch-ready` + contract,
  `focused-cognition-gate`, `production-live-question-gate`,
  `runtime-load-gate`, `integration-gate`, `long-horizon-gate`,
  `multilingual-parity-gate`, `program-emitter-offline-gate`,
  `full-system-one-shot-gates`).

## Verdicts

| # | Gate / flag | Where | Blocked | Verdict |
|---|---|---|---|---|
| 1 | `retainedDialogueQaPublished` receipt check | tools/build-5gb-multicorpus-brain.mjs | nothing (receipt only); read as a failed requirement | **Removed** |
| 2 | `languageIdentitiesFinalized` receipt check + `freshPhysicalDatabase: true` (hardcoded) | same | nothing; hardcoded-true check is pure ceremony | **Removed** |
| 3 | `assertStoredDialogueQaPublication` in brain build (deferred sources / zero cold-verified patterns hard-fail) | tools/lib/stored-dialogue-qa-publication.mjs, called from build | whole-brain activation over one capability's bounded publication | **Removed from build** (recorded as required/degraded in finalization+configuration; strict assert kept for the dedicated `publish-stored-dialogue-qa` tool whose sole job is that publication) |
| 4 | Language-identity readiness throws (`finalizeBuildLanguageIdentities`, post-activation `ready` throw) | tools/build-5gb-multicorpus-brain.mjs | brain-build completion | **Removed** (readiness recorded, not thrown) |
| 5 | `source.language_identity_ready` validation check, severity error | adapters-node/source-brain-build.ts | brain activation (READY→FAILED) | **Demoted to warning** |
| 6 | Functional-cognition candidate veto (`functionalCandidateGateFailures`: fc/efc/gov/selected-goal hard failures) | kernel/functional-cognition.ts → candidate.ts, judge.ts | program/workspace/action candidates; cold start (standing gate missing/stale) rejected every one | **Removed** (function deleted; fc/efc/gov remain audit state) |
| 7 | Functional tool-planning veto (`functionalCapabilityAdmissible`) | kernel/tool-cognition.ts | all capability plans when gate absent/down | **Removed** |
| 8 | Functional filter on learning capability plans | kernel/production-turn-runtime.ts | learning plans | **Removed** |
| 9 | Admission trust-threshold gate for owner-vouched sources (identity/integrity/parser/directness/authority floors + diagnostic formula over parserCount/charLength + non-empty independence/access strings, all-must-pass) | kernel/admission.ts | promotion of owner_local/trusted_corpus evidence → quarantined → excluded from answering | **Removed for owner-vouched classes** (checks stay in audit); thresholds still gate runtime_web/connector_private/generated |
| 10 | Undeclared corpus = `unmeasured` → quarantined evidence | adapters-node/language-corpus-trainer.ts `corpusAdmissionContext` | any corpus without a table row (custom corpora) could never answer | **Removed**: explicit training admits as trusted_corpus |
| 11 | Custom corpus `graphEvidenceEligible=false` default; no-registry-row corpus excluded from graph projection | kernel/corpus-registry.ts, adapters-node/language-corpus-trainer.ts | graph projection/fan-out for custom corpora | **Flipped**: eligible unless explicitly registered ineligible (dialogue/corrections stay ineligible: wording, never factual authority) |
| 12 | Runtime-readiness pressure in `emitAllowed` (`readinessPressure < 0.82`) + demotion | kernel/runtime-coherence.ts | emission/force based on ceremonial DAG stage bookkeeping | **Removed** from emit/demote (pressure still audited); mouth-surface hard gate still blocks |
| 13 | Program-readiness 422 suppression | server/routes-turn.ts + program-response-readiness.ts | built-but-unverified program, and any speech answer on a program turn, discarded | **Removed suppression**: returns with `programReadiness.status="not_ready"` + artifacts labeled; declines only when no speech and no program, on failed task effects, or pending validation approval |
| 14 | Relevance gate + decline floors (direct/requested/partial support decisions, small-brain floor scaling) | kernel/learned-graph-prior-runtime.ts, decline-thresholds.ts | prior answers below support floors | **Keep** — this is the abstention mechanism (decline 8/8) |
| 15 | Withheld-surface reasons (3) | kernel/withheld-surface.ts, server/decline.ts | renders why a turn said nothing | **Keep** — typed abstention record, blocks nothing itself |
| 16 | Assistant-force per-claim vetoes (unsupported claim, action result without durable receipt, contradiction) | kernel/assistant-force.ts | force label, not the answer text | **Keep** — provenance labeling |
| 17 | Admission for untrusted classes; namespace reject, binary-ratio reject, sensitive alpha ceiling, quarantine_only, promotion-authority mismatch, network-disabled | kernel/admission.ts | promotion of web/connector/generated sources | **Keep** — real source safety |
| 18 | Evidence status promoted/quarantined filtering in retrieval/mouth | kernel/local-evidence-runtime.ts etc. | quarantined spans answering | **Keep** — consequence of #17; #9/#10 stop owner material landing there |
| 19 | Brain lifecycle states/transitions, manifest contract checks, replay-manifest-required-for-activation, source-brain provenance checks (bytes, ownership, artifacts, selection completeness, no-replace-active) | kernel/brain-lifecycle.ts, adapters-node/source-brain-build.ts, scce2 importer | activation of corrupt/incomplete brains | **Keep** — provenance/integrity |
| 20 | Contextual-QA cold verification (`verifyContextualQaConstruction`, admission disposition + proof boundary per span) | kernel/contextual-qa-runtime.ts, contextual-qa-acquisition.ts | QA constructions whose evidence does not verify | **Keep** — provenance |
| 21 | Language-pattern active-projection publication scope checks | kernel/language-pattern-publication.ts | publishing patterns under wrong source/profile/label | **Keep** — information-label provenance |
| 22 | Judge hard failures (candidate quality/authority admission), discourse hard admissibility | kernel/judge.ts, discourse-state.ts | candidate selection | **Keep** — quality/provenance selection, fallbacks exist |
| 23 | Mouth hard surface violations (`surfaceValid`) | kernel/mouth*.ts, runtime-coherence | emitting forbidden/canned/leaked surfaces | **Keep** — real surface safety |
| 24 | Safety rails (crisis/block_mutation/high_caution), governed-action gates (gov/audit/rollback/kill-switch/approval), approval loopback, connector governance, capability dispatcher readiness, executive dispatch readiness | kernel/safety-rail-engine.ts, governed-action.ts, approval-loopback.ts, connector-governance.ts, capability-dispatcher.ts, executive-episode.ts | mutating/external actions | **Keep** — action safety; note governed `propose/plan/verify` are unused in production paths (only `summarizePlans` is called), defaults fail closed |
| 25 | Information-access labels / merge authority | kernel information-access, ingestion-runtime | reading/ingesting across labels | **Keep** — confidentiality boundary |
| 26 | Corpus registry enabled/languageMemoryEligible, dialogue/corrections graph-ineligible, request-language plan excluding code corpus | kernel/corpus-registry.ts, language-population-selection.ts | hydration populations | **Keep** — explicit configuration, factual-authority separation |
| 27 | Alignment promotion, calibration spine gates, learned-artifact promoted-only-active status | kernel/alignment-promotion.ts, calibration-spine.ts, cognitive-capability-manifest.ts | activating unvalidated learned artifacts | **Keep** — held-out validation |
| 28 | Evaluation feature flags (disableGraph etc.), evaluation release gate, benchmarks readiness | kernel/evaluation-flags.ts, evaluation-release-gate.ts, benchmarks.ts | ablation conditions only; default all-enabled | **Keep** — measurement tooling, not production path |
| 29 | Config flags: connectors enabled=false (outlook/youtube/telephone, no credentials), dreamCycle disabled, policy allowMutation/dryRun/maxSpend | scce.config.json | unconfigured connectors, mutation | **Keep** — owner configuration |
| 30 | Server startup warmup readiness | server/startup.ts | readiness endpoint only; server listens during warmup | **Keep** — honest health signal |
| 31 | Tools gate scripts (9) + launch-ready contract | tools/*gate*.mjs, launch-ready.mjs | nothing at runtime; opt-in CI/release checks | **Keep** — not in answering/activation path |
| 32 | Program readiness reasons themselves (behavior contract, build/test, artifact binding) | server/program-response-readiness.ts | the `ready` label | **Keep as label** (see #13); unsupported-language decline kept |
| 33 | Ingestion-lane language/proof eligibility, typed-observation routing | kernel/ingestion-lanes.ts | routing material to language vs proof lanes | **Keep** — provenance routing |
| 34 | Operator routing (`operatorSupported`, operatorRequirementGate) | kernel/candidate.ts, cognitive-planner.ts | candidate kinds when planner routed elsewhere | **Keep for now** — routing, with bootstrap fallback; not a readiness ceremony. Flagged for future measurement, not removed blind |
| 35 | Coherence demotion dimensions other than readiness (evidence cluster, generic contamination, proof pressure, counterfactual, language-prior leakage) | kernel/runtime-coherence.ts | force demotion | **Keep** — proof/leakage are provenance; cluster/contamination heuristics noted |

## Removed, and what each blocked

1. `retainedDialogueQaPublished`, `languageIdentitiesFinalized`,
   `freshPhysicalDatabase` receipt checks — blocked nothing; deleted so a
   receipt cannot be misread as a failed requirement.
2. Stored-dialogue-QA publication assert in the brain build — blocked
   activation of the whole brain when dialogue-QA publication deferred
   sources or cold-verified zero patterns.
3. Language-identity readiness throws in the brain build and the
   error-severity `source.language_identity_ready` activation check —
   blocked build completion/activation on a learned clustering.
4. Functional-cognition vetoes (candidate, judge, tool planning, learning
   plans) — blocked every program/workspace/action candidate and capability
   plan whenever fc/efc/gov/selected-goal were unavailable, including every
   cold start. Execution approval/policy gates downstream are unchanged.
5. Admission trust floors for owner-vouched sources — quarantined owner /
   trusted-corpus evidence (excluded from answering) for failing
   self-declared paperwork numbers.
6. `unmeasured` admission for undeclared corpora — quarantined custom
   corpora forever.
7. Custom-corpus graph ineligibility defaults — kept custom corpora out of
   graph projection.
8. Runtime-readiness emit veto/demotion — could suppress/demote answers
   based on DAG bookkeeping.
9. Program-readiness answer suppression — discarded built programs and
   speech answers instead of labeling them unverified.
