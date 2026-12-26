# Constants / math audit (2026-12-17, base a9b3dbc)

Question asked: is there 137 / fine-structure-constant numerology, and which
scoring constants are principled vs invented?

## Headline findings

- **No 137 numerology.** `137`, `1/137`, `0.00729`, fine-structure: zero hits
  in source. The only `137` is the PNG magic byte and plan-item numbers in
  comments. No golden ratio / phi / pi / e constants either (phi hits are
  local variable names for a rotation angle and a Chernoff exponent).
  `alpha` is a confidence field name, not the fine-structure constant.
- **The real problem is volume, not numerology:** 6,398 magic `0.x` literals
  across `packages/*/src` (6,168 in kernel) at base. Most are invented
  weights/thresholds in weighted sums. 476 had already been moved into
  `calibrations/public-calibrations.ts` as named, installable bootstrap
  values (unfitted — the table header says so honestly); the rest were
  inline and therefore unfittable.
- **A principled core exists and is real:** Okapi BM25 (k1=1.2, b=0.75,
  Robertson idf; kernel + Postgres anchor-posting variant), Andersen–Chung–Lang
  local-push PPR (restart alpha 0.15 at the call site), Kneser-Ney,
  FTRL-Proximal + Platt calibration (`sparse-ranking.ts`), binned calibration
  with Brier/NLL/ECE (`scoring/calibration.ts`), logistic judge-requirement
  and operator-routing fits (`calibration-spine.ts`), conformal risk
  intervals, Dirichlet smoothing (alpha 0.5), Hyndman-Fan type-7 quantiles
  for alpha thresholds, Chernoff affinity (`causal-math.ts`), Mills bound
  (`free-form-lexicon.ts`). Physics names (boltzmann = softmax, freeEnergy =
  linear penalty, alphaPressure, fieldEnergy) are naming dressing over
  ordinary math, not wrong math.
- **Invented-but-load-bearing:** candidate mass/quality weights, judge
  temperature/force tables, mouth construct-force activations, admission
  risk weights, flat per-kind quality vectors (e.g. workspace plan
  usefulness 0.86). No labeled outcome data exists to fit these (the
  2026-12-17 calibration fit installed 0 values), so deleting/neutralizing
  them would change measured decline/selection behavior on no evidence.
  They are now named calibration keys a fit can replace.

## Fixed in this audit (principled replacement or deletion)

1. **Alpha configured thresholds** `alpha^2 / sqrt(alpha) / 1-alpha^2`: no
   derivation, and it rejected every alpha above ~0.38 (sqrt overtakes
   1-alpha^2). Replaced with anchor interpolation shared with the
   degenerate-sample path; all alpha in (0,1) valid.
2. **Alpha recurrence** `log2(2+n)/4`: 0.25 floor at zero evidence,
   saturates at n>=14. Replaced with Laplace share `(n+1)/(n+2)`.
3. **bondedLeakage** `external/(bonded+1)`: dimensionful +1 made the same
   leakage fraction score differently at different graph sizes. Now the
   external share of visible strength, in [0,1].
4. **Kneser-Ney discount** fixed 0.75 at every call site (language,
   ngram-memory, code construction, model reconstruction): now estimated
   from training counts, Chen & Goodman `D = n1/(n1+2n2)` over
   highest-order grams, shrunk toward 0.75 by a Beta prior of strength 100
   (raw estimator degenerates to D=1 on small corpora). Caller-pinned
   discount still honored. One golden-hash test updated.
5. **hybridRecall blend** `0.38*bm25 + 0.24*vector + 0.22*graph +
   0.16*alpha` over incommensurate scales: replaced with Reciprocal Rank
   Fusion (Cormack et al., k=60, normalized to [0,1]). BM25 now returns
   the raw Okapi score instead of `clamp01(score/queryLength)` saturation;
   cosine drops the `(cos+1)/2` remap that gave unrelated documents a 0.5
   similarity floor; alpha drops the invented 0.45 unpromoted multiplier;
   the fabricated per-role confidence table (0.82/0.78/0.72/...) deleted.
6. **171 invented weights** in candidate.ts / judge.ts / mouth-admission.ts
   / admission.ts / alpha.ts (temporal decay 90d) moved verbatim into
   `PUBLIC_CALIBRATIONS` (476 -> 647 keys) with search-space entries.
   Behavior-identical; each is now installable/fittable.

## Classification of what remains

| Class | Examples | Verdict |
|---|---|---|
| Principled, standard params | BM25 k1/b, PPR alpha/epsilon, FTRL alpha/l1 defaults, KN (now estimated), RRF k=60 | Keep |
| Fitted machinery, unfitted values | calibration-spine logistic models, binned calibration, Platt; 647 bootstrap keys | Machinery real; values are priors until labeled outcomes exist |
| Invented weights, now named | candidate mass, judge temperature, mouth force activations, admission risk | Fittable; do not trust as measurements |
| Invented weights, still inline | walsh-surface-energy (175), question-slot-planner (131), dialogue-pragmatics (122), program-planner (94), learning-loop (86), functional-cognition (86), mouth-assembly/plan/producers, answer-emitter | Next parameterization targets, same mechanical move |
| Decoding heuristics | KN repetition penalty 0.18^n, temperature floors | Named constants would help; not probability claims |
| Thresholds with measured rationale in comments | decline floors, posting caps, title-lead boost history | Keep; comments cite measurements |

## Not done / caveats

- Battery impact since measured on a 12-prompt subset against the proof
  brain (rare-math neutralization, which includes these changes):
  factual/creative/code outputs identical to base, mean latency
  25.9 s -> 23.3 s. See [RARE_MATH_INVENTORY.md](RARE_MATH_INVENTORY.md)
  and [PROOF_2026-12-17.md](PROOF_2026-12-17.md). The full 55x2 was not
  run.
- Pre-existing test failures at base a9b3dbc (verified in a clean
  worktree): creative-selection-calibration (1),
  candidate-commitment-admission (2), kneser-ney-prediction-context
  Map-repair sequence (1). Not caused by this audit.
- Parameterization is not fitting. Until `calibration_observations`
  carries labeled outcomes for these ids, every bootstrap value remains an
  invented prior with a name.
