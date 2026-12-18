# Rare-math / numerology inventory (2026-12-17, base a9b3dbc)

Trace of `0.19782`, classification of the exotic-math surface, and what the
`raremath-neutral` branch neutralizes. Rule applied throughout: a formula is
kept when it is a textbook estimator whose parameters are either standard
defaults, fitted by an existing calibration path, or structural (counts,
ratios, means). A constant is numerology when it is hand-set, never fitted,
and silently decides routing/ranking. Neutralization means identity or
equal-weight composition (sign and mapping preserved), never a new tuned
number. PPR, Kneser-Ney, BM25 and the calibration machinery are kept as-is.

## 1. Where 0.19782 comes from

- `0.19782` is not a source constant. In tracked non-fixture code at
  `a9b3dbc` it occurs **zero** times. It occurs **1,163 times in 255 rows of
  one test fixture**,
  `packages/kernel/src/__tests__/fixtures/authority-projection-live-20260916.ts`
  (turn-requirement fields recorded live 2026-09-16, rounded to 5 dp), plus
  24 times as `0.19781611144141825` in two test files. The "1163x in kernel"
  claim is a grep over that fixture (and its `dist/` copy), not 1,163 call
  sites.
- The value is `sigmoid(-1.4) = 0.19781611144141825`: the neutral reading of
  14 of the 16 turn-requirement dimensions. `DEFAULT_TURN_REQUIREMENT_MODEL`
  (`turn-requirements.ts:205-221`) sets intercept `-1.4` for every dimension
  except `uncertaintyTolerance` and `brevityDetailBalance` (0), with
  `reliability: "uncalibrated_bootstrap"` and empty `activationWeights`.
- Derivation: `r_d = sigmoid(b_d + Σ activation coefficients + explicit +
  context)` (`deriveTurnRequirementField`). Learned targets enter as
  `boundedLogit(target) - b_d`, explicit requirements as
  `confidence * (boundedLogit(value) - b_d)`, so a fully-activated target
  reads back exactly regardless of `b_d`; the intercept only sets the
  no-evidence floor and the slope region for partial evidence.
- Consumers of the floor: `turnRequirementNeutralValue()` (deviation scoring
  in `request-authority.ts:117,231`), absolute gates
  (`cognitive-planner.ts` 0.55/0.7, `turn-request-control.ts` 0.5/0.6,
  `code-request.ts` 0.5, `judge.ts` 0.6/0.7), operator activation
  (`activateCognitiveOperators`, own intercept `-1.35` for all 17 operators,
  hand-set requirement weights 0.2-1.55), and candidate temperature
  (`candidate.ts` Boltzmann temperature from novelty/uncertainty/authority).
- Origin: `git blame`/`git log -S '-1.4'` and `-S '0.19782'` both land on the
  squashed root commit `6bf204c` (2026-11-09, "Reuse the source-owned graph
  fact construction plan binder"); the only later touches to
  `turn-requirements.ts` are copyright/branding (`3ec68e2`, `30ef6f1`). There
  is no commit, comment, fit, or measurement justifying `-1.4` (or `-1.35`)
  anywhere in history. The repo's own later analysis
  (`turn-requirement-calibration.ts:12-18`, `production-turn-runtime.ts:6574`)
  calls it a dead-subsystem bug: 0.198 sits below every reasoning gate, so no
  unlearned request could reach a reasoning lane. Verdict: **hallucinated
  prior**, honestly labelled `uncalibrated_bootstrap` but load-bearing.
  Note the online calibration deliberately never updates intercepts, so a
  stored model row preserves `-1.4` forever unless the loader drops it.

## 2. Classification

### Principled — kept untouched

| Component | Why |
|---|---|
| PPR (`ppf.ts`, `ppr-local-push.ts`) | Textbook personalized random walk with restart, dense reference solver, convergence diagnostics. Restart 0.15 at call sites is the standard PageRank-family default. |
| Kneser-Ney (`kneser-ney.ts`) | Real interpolated KN: discounted counts + continuation-count backoff. Discount 0.75 is the conventional fixed discount (not Chen-Goodman estimated — noted, kept). |
| BM25 (`retrieval.ts:272`, `sparse-ranking.ts`) | Standard Robertson BM25, k1=1.2, b=0.75, log-idf with +0.5 smoothing. |
| Calibration (`calibration-spine.ts`, `calibrations/`, `turn-requirement-calibration.ts`, `relation-potential.ts`, `sparse-ranking-calibration.ts`) | Logistic/Platt-style fits, Otsu split, regularized toward prior, identifiability guards. The *mechanism* is principled; most shipped *values* are bootstrap (see below). |
| `equation-operators.ts` formulas | Bayes, Shannon entropy, heat/wave on a validated Laplacian (stability-bounded step), Fiedler spectral partition, max-flow/min-cut, Kirchhoff balance, Potts ICM, Dijkstra least-action, Kalman, replicator dynamics, log-loss. Implementations are textbook and mostly correct. The numerology is in how their outputs are *composed* into decisions, not the operators. |
| Alpha layer (`alpha.ts`) | Equal-exponent geometric mean of factors (explicitly unweighted), Hyndman-Fan type-7 empirical quantile thresholds. Minor: 90-day temporal decay, recurrence `log2(2+n)/4`. |
| Sparse fused transport (`sparse-fused-transport.ts`) | Unbalanced OT for alignment; a real solver with an objective, not a score blend. |
| Spectral forecast (`spectral-forecast.ts`) | VAR fit by AIC + Wold decomposition; textbook, off the answer path (prediction envelopes). |
| Causal math (`causal-math.ts`) | Wald SPRT, Hoeffding LCB, Chernoff information, Holm step-down, Davis-Kahan envelope, Robbins-Monro. Real bounds; decorative when fed non-sample inputs (e.g. alpha drift as sin-theta). |
| PowerWalk (`powerwalk.ts`) | Typed temporal walk with fitted transition parameters; PPR-family. Seed expansion feeds retrieval, parameters are fit, not hand-set. |

### Numerology — neutralized on this branch

Decision choke points on the answer path where hand-set, never-fitted
constants compose scores. Kernel-wide there are ~5,962 decimal literals in
511 production files (245 distinct values; top: 0.5×401, 0.2×275, 0.18×228,
0.08×209) and 439 `calibrated()` keys whose own header
(`public-calibrations.ts:8-14`) admits none has ever been fitted. This branch
does not pretend to re-derive all of them; it neutralizes the compositions
that decide routing, candidate mass, proof support, retrieval order and
mouth selection, and leaves the calibration registry intact so fitted values
can still replace the neutral ones.

1. **Turn-requirement prior** `-1.4`/`0.19782` and operator intercept
   `-1.35` + weights 0.2-1.55 (`turn-requirements.ts`).
   → intercepts 0 (neutral 0.5); operator weights sign-only, intercept
   derived as `-0.5·Σw` so a neutral field gives logit 0; stored legacy
   intercepts dropped by the loader (they were never fitted).
2. **Request-authority coefficients** 4.6/3.7/-3.4/4.8/4.9… and
   `projection_bias 0.5 / projection_scale 10`
   (`public-calibrations.ts:46-84`, `request-authority.ts:121`).
   → coefficients sign-only (±1, mapping/direction preserved);
   score = `0.5 + Σ(sign · deviation-from-neutral)/maxPrototypeDims`
   (unmapped dimensions count as neutral votes; mean normalization was
   tried first and routed factual evidence to "action" by prototype-size
   dilution — 5 vs 7 dimensions — caught by source-only routing test),
   ties to factual, in [0,1] by construction, no scale constant.
   Absolute dimension gates at exactly 0.5 became strict (`> 0.5`), since
   0.5 is now the no-evidence reading.
3. **Candidate mass** weights 0.24/0.18/0.14… and quality weights
   0.16/0.12/…-0.90/-1.00, plus Boltzmann/free-energy/least-action blend
   `0.68·base + 0.32·boltzmann(T)` with `lambda 0.26, gamma 0.34`,
   temperature formula from requirement field (`candidate.ts`).
   → equal-weight mean of positive terms minus equal-weight mean of penalty
   terms; surface mass is the normalized base mass, creative mass
   proportional to selection score with no temperature (equal scores give
   equal mass, the cold-start contract). Creative preference/constraint
   selection (calibration-backed) is kept.
4. **Green potential** (`green-potential.ts`): damped-Laplacian solve with
   hand-set source mixes (0.44/0.32/0.18/0.06, 0.42/0.30/0.28, λ=0.08,
   answerability = support − 0.72·contradiction) feeding candidate
   support/contradiction/alphaPressure/actionability at 0.18/0.42/0.28/0.24.
   → removed from candidate scoring; field returns a zeroed neutral result
   (same shape/audit) instead of solving. PPR already carries graph mass.
5. **Field heat/wave/spectral routing** (`field.ts`): already diagnostic-only
   unless `fieldOperatorRouting` weights are supplied — but still computed
   on diagnostic/evaluation turns and able to rescale PPR mass.
   → operators no longer computed or routed; PPR mass is final.
6. **Proof-calculus composition** (`proof-calculus.ts`): support =
   `0.7·belief + 0.18·alphaPressure + 0.12·causalMass`, then
   `0.84·support + 0.16·flowRatio`; contradiction floored by
   `0.42·Potts + 0.18·Kirchhoff`; witness support weights
   0.22/0.15/0.18/0.20/0.15/0.10 − 0.40·contradiction (`calculus.witness_*`).
   → support = source-dependent evidence belief; contradiction =
   max(contradiction ratio, max-min contradiction); witness support =
   equal-weight mean of its factors minus contradiction. Max-flow/Potts/
   Kirchhoff remain in `scores.proofOperators` as diagnostics, and
   Hoeffding LCB / force floors (calibration keys) are unchanged.
7. **Hybrid retrieval blend** `0.38·BM25 + 0.24·vector + 0.22·graph +
   0.16·alpha` (`retrieval.ts:173`). → Reciprocal Rank Fusion (k=60,
   normalized) from the constants lane, kept at integration: equal weight
   across the four channels in rank space, invariant to each channel's
   scale (raw BM25, true cosine, no 0.45 unpromoted-alpha multiplier, no
   per-role confidence table).
8. **Walsh surface energy** (`walsh-surface-energy.ts`): LAMBDA table
   1.35/1.75/0.9/1.3/0.72…, general-cognition coefficients
   0.22/0.16/0.13…-0.70, utility rescaling `(score+1.54)/2.54`,
   `(score+1.04)/2.04`. This is the mouth's candidate selector.
   → all lambdas 1, coefficients sign-only, utility rescaled by the actual
   component count. Hard violations and calibration of the resulting
   utility are unchanged.

### Not neutralized (recorded, out of scope for one ablation)

- The remaining ~430 `calibrated()` bootstrap values (language_memory 79,
  tool_cognition 42, judge 41, graph_edge_quality 34, obligations 34,
  graph_prior 33, proof 31, …) and inline literals in mouth/judge/planner
  composition. They are the same species; neutralizing them wholesale in
  one step would make the ablation uninterpretable. The registry + search
  space remain the path to fitted values.
- Functional cognition (`functional-cognition.ts`, egpf/cmps/dci/fsi blends),
  CCR, invention-planner and dialogue-pragmatics Kalman/replicator inputs:
  off or beside the factual answer path; recorded here as decorative
  composition over real operators.
- `walsh-spine.ts` is a status report, not math. No golden-ratio/Fibonacci/
  zeta/Riemann constants exist in the kernel; "rare math" here means
  textbook operators from physics/statistics applied to semantic graphs
  with invented coupling constants, not exotic constants.

## 3. Ablation

Unit: neutral-composition tests (`rare-math-neutral.test.ts`, 8 tests) pin
the no-evidence readings (0.5 field, 0.5 authority scores, inactive
operators, sign-only coefficients, unit surface lambdas) and that
PPR/KN/BM25 entry points behave (PPR mass normalized, seed mass = restart
0.15, KN continuation ordering, BM25 rare-term ranking). Final relevant
batch: **16 files, 212/212 passed** (turn-requirements, authority x3,
source-only routing, code-request, candidate-judge, mouth x3, proof,
retrieval, planner, invention, semantic-proof). Two failures in adjacent
files are pre-existing at a9b3dbc, verified in the clean base checkout:
`creative-selection-calibration` (premise_contradicted vs
insufficient_support) and `mouth-request-controls` (wrong-relation answer
not refused). Kernel+adapters+server `tsc -b` clean.

Battery (measured 2026-12-17/18): the proof DB on 127.0.0.1:5433 predates
schema v46, so it was cloned twice (`CREATE DATABASE ... TEMPLATE`), one
clone migrated to v46, then re-cloned so base (a9b3dbc) and neutral ran on
byte-identical migrated brains; the shared proof DB was not migrated or
written. One migration step was skipped on the clones via its run-once
marker: `proposition_metadata_diet` (byte-reclaim only; readers recompute
absent fields) ran >13 min without finishing — correlated subquery over
123k graph_nodes x 507k associations — and the whole migration is one
transaction, so cancelling rolled back the earlier interning steps.
Subset: 12 of the 55 prompts (factual .01/.02/.05/.07/.11/.12/.13,
decline .01/.02, creative .01, code .01/.02), same order, unique
conversations, heap 3072. Full 55x2 was not run: ~26s/prompt mean and
RSS >2.1GB by prompt 12 make it ~50 min with OOM risk; the subset covers
every category that answered in phase J. Raw results:
`docs/raremath-battery-{base,neutral}.json`.

| | base a9b3dbc | neutral |
|---|---|---|
| answered / declined | 8 / 4 | 8 / 4 |
| factual answered (of 7) | 6 | 6 |
| decline declined (of 2) | 2 | 2 |
| creative / code answered | 1 / 1 | 1 / 1 |
| latency mean / median | 25.9s / 26.9s | 23.3s / 21.7s |
| max server RSS | 2,323 MB | 2,131 MB |

Outputs are **byte-identical on 10/12 prompts**, including all six factual
answers (Paris, Jupiter fragment, Au, speed of light, Pacific, castle
clock), the creative seed-echo garble, and both code outputs. The only
differences: decline .01/.02 still decline but with evidenceCount 0 and
"I don't have admitted evidence to answer that yet." instead of
evidenceCount 1-2 and the generic supported-answer message; code .01/.02
evidenceCount 2 -> 1. Latency/RSS differences are within run-to-run noise
(single run each, neutral first). Verdict: on this brain the neutralized
constants were not carrying answer quality — removing them changed
evidence admission counts on decline/code prompts and nothing else
measured. That is evidence the compositions were decorative at this
scale, not evidence they would be decorative on a larger brain.
