#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Quality / calibration / agentic measurement harnesses (items 31-34,
// 40-44, 47, 52, 54, 59). Every subcommand measures files a real run
// produced; none of them invents a number. When the input a measurement
// needs is absent or too small, the command refuses with the reason
// instead of reporting a plausible-looking value.
//
//   node tools/quality-harness.mjs battery-verify [--prompts tools/quality-battery-prompts.json]
//   node tools/quality-harness.mjs battery-score --results results.json [--baseline baseline.json]
//   node tools/quality-harness.mjs preregister --file preregistration.json
//   node tools/quality-harness.mjs prose --results results.json
//   node tools/quality-harness.mjs calibration-fit --observations obs.json [--install-out fitted.json]
//   node tools/quality-harness.mjs ablation --full full.json --ablated ablated.json [--min-delta 0]
//   node tools/quality-harness.mjs regression-gate --baseline base.json --candidate cand.json [--tolerance 0]
//   node tools/quality-harness.mjs qa-number --results results.json
//   node tools/quality-harness.mjs latency --traces traces.jsonl [--budget stage=ms,...]
//   node tools/quality-harness.mjs cold-start --measurements measurements.json
//   node tools/quality-harness.mjs readiness --scores scores.json
//   node tools/quality-harness.mjs localization --cases cases.json
//   node tools/quality-harness.mjs sealed-coding --cases cases.json --runner "<command>"
//   node tools/quality-harness.mjs proof-demo --results results.json [--baseline baseline.json]
//
// Result files are JSON arrays (or {results:[...]}) of
// {id, prompt?, output, correct?, declined?, latencyMs?, stages?{name:ms}}.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function sha256Hex(text) {
  return createHash("sha256").update(text).digest("hex");
}

function refuse(message) {
  const error = new Error(message);
  error.refusal = true;
  throw error;
}

function rowsOf(data, what) {
  const rows = Array.isArray(data) ? data : data?.results ?? data?.rows ?? data?.observations ?? data?.cases ?? data?.measurements ?? data?.scores;
  if (!Array.isArray(rows)) refuse(`${what}: expected a JSON array or an object with a results/rows array`);
  return rows;
}

// ---------------------------------------------------------------- battery (32)

export function verifyBattery(battery) {
  if (battery?.schema !== "scce.quality_battery.v1") refuse("battery: schema must be scce.quality_battery.v1");
  const prompts = battery.prompts;
  if (!Array.isArray(prompts) || prompts.length !== 55) {
    refuse(`battery: expected exactly 55 frozen prompts, found ${Array.isArray(prompts) ? prompts.length : "none"}`);
  }
  const ids = new Set();
  for (const prompt of prompts) {
    if (!prompt.id || !prompt.prompt || !prompt.category || !prompt.expect) refuse(`battery: prompt ${prompt.id ?? "?"} is incomplete`);
    if (ids.has(prompt.id)) refuse(`battery: duplicate prompt id ${prompt.id}`);
    ids.add(prompt.id);
  }
  const digest = sha256Hex(stableStringify(prompts));
  if (battery.promptsSha256 && battery.promptsSha256 !== digest) {
    refuse(`battery: prompts hash mismatch (frozen ${battery.promptsSha256}, computed ${digest}) -- the battery was edited after freezing`);
  }
  const byCategory = {};
  for (const prompt of prompts) byCategory[prompt.category] = (byCategory[prompt.category] ?? 0) + 1;
  return { prompts: prompts.length, promptsSha256: digest, byCategory };
}

export function scoreBattery(battery, results, baseline) {
  verifyBattery(battery);
  const byId = new Map(rowsOf(results, "results").map(row => [row.id, row]));
  const missing = battery.prompts.filter(prompt => !byId.has(prompt.id)).map(prompt => prompt.id);
  if (missing.length) refuse(`battery-score: results are missing ${missing.length} prompt(s): ${missing.slice(0, 8).join(", ")}`);
  const categories = {};
  let answered = 0;
  let declined = 0;
  let correct = 0;
  let judged = 0;
  for (const prompt of battery.prompts) {
    const row = byId.get(prompt.id);
    const output = String(row.output ?? "");
    const isDecline = row.declined === true || output.trim() === "";
    if (isDecline) declined++; else answered++;
    const bucket = categories[prompt.category] ??= { prompts: 0, answered: 0, declined: 0, correct: 0, judged: 0 };
    bucket.prompts++;
    if (isDecline) bucket.declined++; else bucket.answered++;
    if (typeof row.correct === "boolean") {
      judged++;
      bucket.judged++;
      if (row.correct) { correct++; bucket.correct++; }
    }
  }
  const report = {
    prompts: battery.prompts.length,
    answered,
    declined,
    declineRate: declined / battery.prompts.length,
    // Correctness is reported only over rows a judge actually judged.
    judged,
    correct: judged ? correct : null,
    accuracy: judged ? correct / judged : null,
    categories
  };
  if (baseline) {
    const base = scoreBattery(battery, baseline);
    report.baselineDelta = {
      declineRate: report.declineRate - base.declineRate,
      accuracy: report.accuracy !== null && base.accuracy !== null ? report.accuracy - base.accuracy : null
    };
  }
  return report;
}

// ------------------------------------------------------- preregistration (33)

export function verifyPreregistration(doc) {
  const required = ["evaluationId", "hypotheses", "primaryMetric", "successThreshold", "systems", "frozenAt"];
  for (const field of required) {
    if (doc?.[field] === undefined || doc?.[field] === null || doc?.[field] === "") {
      refuse(`preregister: missing required field ${field} -- a preregistration without it cannot be falsified`);
    }
  }
  if (!Array.isArray(doc.hypotheses) || !doc.hypotheses.length) refuse("preregister: hypotheses must be a non-empty array");
  if (typeof doc.successThreshold !== "number" || !Number.isFinite(doc.successThreshold)) {
    refuse("preregister: successThreshold must be a finite number fixed before the run");
  }
  const { preregistrationSha256, ...body } = doc;
  const digest = sha256Hex(stableStringify(body));
  if (preregistrationSha256 && preregistrationSha256 !== digest) {
    refuse("preregister: document hash mismatch -- it was edited after freezing; re-freeze as a new evaluationId");
  }
  return { evaluationId: doc.evaluationId, hypotheses: doc.hypotheses.length, preregistrationSha256: digest, frozen: Boolean(preregistrationSha256) };
}

// ------------------------------------------------------------------ prose (34)

/**
 * Deterministic prose instrument: measurable surface properties only.
 * It does not claim to judge quality -- it gives a run-to-run instrument
 * whose readings a human quality judgement can be checked against.
 */
export function proseInstrument(text) {
  const clean = String(text ?? "").trim();
  const sentences = clean.split(/(?<=[.!?])\s+/u).map(s => s.trim()).filter(Boolean);
  const words = clean.toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const unique = new Set(words);
  const lengths = sentences.map(sentence => (sentence.match(/[\p{L}\p{N}']+/gu) ?? []).length);
  const meanLength = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  const variance = lengths.length
    ? lengths.reduce((sum, length) => sum + (length - meanLength) ** 2, 0) / lengths.length
    : 0;
  const trigrams = new Map();
  for (let i = 0; i + 2 < words.length; i++) {
    const key = words.slice(i, i + 3).join(" ");
    trigrams.set(key, (trigrams.get(key) ?? 0) + 1);
  }
  const repeatedTrigrams = [...trigrams.values()].filter(count => count > 1).reduce((sum, count) => sum + count - 1, 0);
  return {
    chars: clean.length,
    words: words.length,
    sentences: sentences.length,
    meanSentenceWords: meanLength,
    sentenceLengthStdDev: Math.sqrt(variance),
    lexicalDiversity: words.length ? unique.size / words.length : 0,
    repeatedTrigramRate: words.length > 2 ? repeatedTrigrams / (words.length - 2) : 0,
    degenerate: words.length === 0 || (words.length >= 20 && unique.size / words.length < 0.2)
  };
}

export function proseReport(results) {
  const all = rowsOf(results, "results");
  // A decline is not degenerate prose; it is no prose. Measure only what was said.
  const rows = all.filter(row => String(row.output ?? "").trim())
    .map(row => ({ id: row.id, ...proseInstrument(row.output) }));
  if (!rows.length) refuse("prose: no non-empty outputs to measure");
  const mean = pick => rows.reduce((sum, row) => sum + pick(row), 0) / rows.length;
  return {
    outputs: rows.length,
    emptyOutputsSkipped: all.length - rows.length,
    degenerate: rows.filter(row => row.degenerate).length,
    meanWords: mean(row => row.words),
    meanSentenceLengthStdDev: mean(row => row.sentenceLengthStdDev),
    meanLexicalDiversity: mean(row => row.lexicalDiversity),
    meanRepeatedTrigramRate: mean(row => row.repeatedTrigramRate),
    rows
  };
}

// -------------------------------------------------------- calibration fit (31)

/**
 * Offline Platt-style fitting for one calibration id from
 * {rawScore, outcome} observations, with a deterministic holdout split.
 * Fitted values are emitted only when they beat the identity (bootstrap)
 * mapping on held-out Brier score; otherwise the report says so and no
 * install file is written. No observations, no fit -- never a fake value.
 */
export function fitCalibration(observations, options = {}) {
  const rows = rowsOf(observations, "observations")
    .filter(row => Number.isFinite(row.rawScore) && typeof row.outcome === "boolean")
    .map(row => ({ score: Math.min(1, Math.max(0, row.rawScore)), outcome: row.outcome ? 1 : 0, id: String(row.id ?? row.sourceRecordId ?? "") }));
  const minRows = options.minRows ?? 40;
  if (rows.length < minRows) refuse(`calibration-fit: ${rows.length} usable observations, need at least ${minRows} -- refusing to fit noise`);
  const positives = rows.reduce((sum, row) => sum + row.outcome, 0);
  if (positives === 0 || positives === rows.length) refuse("calibration-fit: outcomes are single-class; nothing to calibrate against");
  const holdoutFraction = options.holdoutFraction ?? 0.25;
  const isHoldout = row => (parseInt(sha256Hex(row.id || String(row.score)).slice(0, 8), 16) % 1000) / 1000 < holdoutFraction;
  const train = rows.filter(row => !isHoldout(row));
  const holdout = rows.filter(isHoldout);
  if (train.length < 20 || holdout.length < 10) refuse(`calibration-fit: split too small (train ${train.length}, holdout ${holdout.length})`);
  // Logistic regression on logit(score): p = sigmoid(a*logit + b).
  let a = 1;
  let b = 0;
  const logit = score => Math.log(Math.min(1 - 1e-6, Math.max(1e-6, score)) / (1 - Math.min(1 - 1e-6, Math.max(1e-6, score))));
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  for (let iteration = 0; iteration < 500; iteration++) {
    let gradA = 0;
    let gradB = 0;
    for (const row of train) {
      const x = logit(row.score);
      const error = sigmoid(a * x + b) - row.outcome;
      gradA += error * x;
      gradB += error;
    }
    const rate = 0.5 / train.length;
    a -= rate * gradA;
    b -= rate * gradB;
  }
  const brier = (set, predict) => set.reduce((sum, row) => sum + (predict(row.score) - row.outcome) ** 2, 0) / set.length;
  const identityHoldout = brier(holdout, score => score);
  const fittedHoldout = brier(holdout, score => sigmoid(a * logit(score) + b));
  const ece = (set, predict) => {
    const bins = Array.from({ length: 10 }, () => ({ n: 0, predicted: 0, actual: 0 }));
    for (const row of set) {
      const p = predict(row.score);
      const bin = bins[Math.min(9, Math.floor(p * 10))];
      bin.n++; bin.predicted += p; bin.actual += row.outcome;
    }
    return bins.reduce((sum, bin) => bin.n ? sum + (bin.n / set.length) * Math.abs(bin.predicted / bin.n - bin.actual / bin.n) : sum, 0);
  };
  const improves = fittedHoldout < identityHoldout;
  return {
    observations: rows.length,
    train: train.length,
    holdout: holdout.length,
    fitted: improves ? { slope: a, intercept: b } : null,
    holdoutBrier: { identity: identityHoldout, fitted: fittedHoldout },
    holdoutEce: { identity: ece(holdout, s => s), fitted: ece(holdout, s => sigmoid(a * logit(s) + b)) },
    verdict: improves ? "fitted values beat bootstrap on held-out data" : "no held-out improvement; bootstrap retained, nothing to install"
  };
}

// ------------------------------------------------------------- ablation (40/41)

export function ablationReport(full, ablated, options = {}) {
  const fullById = new Map(rowsOf(full, "full").map(row => [row.id, row]));
  const pairs = [];
  for (const row of rowsOf(ablated, "ablated")) {
    const counterpart = fullById.get(row.id);
    if (!counterpart) continue;
    if (typeof row.correct !== "boolean" || typeof counterpart.correct !== "boolean") continue;
    pairs.push({ id: row.id, full: counterpart.correct, ablated: row.correct });
  }
  if (!pairs.length) refuse("ablation: no paired judged rows between full and ablated results");
  const fullAccuracy = pairs.filter(pair => pair.full).length / pairs.length;
  const ablatedAccuracy = pairs.filter(pair => pair.ablated).length / pairs.length;
  const wins = pairs.filter(pair => pair.full && !pair.ablated).length;
  const losses = pairs.filter(pair => !pair.full && pair.ablated).length;
  const delta = fullAccuracy - ablatedAccuracy;
  const minDelta = options.minDelta ?? 0;
  return {
    pairs: pairs.length,
    fullAccuracy,
    ablatedAccuracy,
    delta,
    discordant: { fullOnlyCorrect: wins, ablatedOnlyCorrect: losses },
    // Acceptance (41): the ablated component earns its place only if
    // removing it costs more than the preregistered minimum delta.
    acceptance: delta > minDelta ? "component earns its place" : "ablation does not hurt; component not justified by this measurement",
    minDelta
  };
}

// ------------------------------------------------------- regression gate (42)

export function regressionGate(baseline, candidate, options = {}) {
  const tolerance = options.tolerance ?? 0;
  const metrics = options.metrics ?? ["accuracy", "declineRate"];
  const failures = [];
  const deltas = {};
  for (const metric of metrics) {
    const base = baseline?.[metric];
    const cand = candidate?.[metric];
    if (typeof base !== "number" || typeof cand !== "number") {
      failures.push(`${metric}: missing in baseline or candidate -- a gate cannot pass on absent numbers`);
      continue;
    }
    deltas[metric] = cand - base;
    // Accuracy must not fall; decline rate must not rise.
    const regressed = metric === "declineRate" ? cand - base > tolerance : base - cand > tolerance;
    if (regressed) failures.push(`${metric}: baseline ${base} -> candidate ${cand} exceeds tolerance ${tolerance}`);
  }
  return { passed: failures.length === 0, tolerance, deltas, failures };
}

// -------------------------------------------------------------- QA number (43)

export function qaNumber(results) {
  const rows = rowsOf(results, "results");
  const judged = rows.filter(row => typeof row.correct === "boolean");
  if (!judged.length) refuse("qa-number: no judged rows; there is no current QA number to report");
  const correct = judged.filter(row => row.correct).length;
  const declined = rows.filter(row => row.declined === true || String(row.output ?? "").trim() === "").length;
  return {
    judged: judged.length,
    correct,
    accuracy: correct / judged.length,
    total: rows.length,
    declined,
    declineRate: rows.length ? declined / rows.length : 0,
    note: "accuracy is over judged rows only; unjudged rows are not silently counted either way"
  };
}

// ---------------------------------------------------------------- latency (44)

export function latencyReport(traces, budgets = {}) {
  const stageSamples = new Map();
  const push = (stage, ms) => {
    if (!Number.isFinite(ms)) return;
    const samples = stageSamples.get(stage) ?? [];
    samples.push(ms);
    stageSamples.set(stage, samples);
  };
  for (const row of traces) {
    if (row && typeof row === "object") {
      if (row.stages && typeof row.stages === "object") {
        for (const [stage, ms] of Object.entries(row.stages)) push(stage, ms);
      }
      if (typeof row.stage === "string") push(row.stage, row.durationMs ?? row.ms);
      if (Number.isFinite(row.latencyMs)) push("total", row.latencyMs);
    }
  }
  if (!stageSamples.size) refuse("latency: no stage timings found in the supplied traces");
  const percentile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const stages = {};
  const budgetFailures = [];
  for (const [stage, samples] of [...stageSamples.entries()].sort()) {
    const sorted = [...samples].sort((a, b) => a - b);
    stages[stage] = {
      samples: sorted.length,
      p50Ms: percentile(sorted, 0.5),
      p95Ms: percentile(sorted, 0.95),
      maxMs: sorted[sorted.length - 1],
      meanMs: sorted.reduce((a, b) => a + b, 0) / sorted.length
    };
    const budget = budgets[stage];
    if (budget !== undefined && stages[stage].p95Ms > budget) {
      budgetFailures.push(`${stage}: p95 ${stages[stage].p95Ms}ms exceeds budget ${budget}ms`);
    }
  }
  return { stages, budgetFailures, withinBudget: budgetFailures.length === 0 };
}

// ------------------------------------------------------------- cold start (47)

export function coldStartCurve(measurements) {
  const rows = rowsOf(measurements, "measurements")
    .filter(row => Number.isFinite(row.brainEvidenceCount))
    .sort((a, b) => a.brainEvidenceCount - b.brainEvidenceCount);
  if (rows.length < 2) refuse("cold-start: need at least two measured brain sizes to draw a curve");
  const points = rows.map(row => ({
    brainEvidenceCount: row.brainEvidenceCount,
    declineRate: typeof row.declineRate === "number" ? row.declineRate : null,
    accuracy: typeof row.accuracy === "number" ? row.accuracy : null,
    latencyP95Ms: typeof row.latencyP95Ms === "number" ? row.latencyP95Ms : null
  }));
  // Log-linear fit of decline rate on brain size, reported with its R^2 so
  // a curve through noise is visibly a curve through noise.
  const usable = points.filter(point => point.declineRate !== null);
  let fit = null;
  if (usable.length >= 3) {
    const xs = usable.map(point => Math.log1p(point.brainEvidenceCount));
    const ys = usable.map(point => point.declineRate);
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    const slope = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i] - meanY), 0)
      / Math.max(1e-12, xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0));
    const intercept = meanY - slope * meanX;
    const ssTot = ys.reduce((sum, y) => sum + (y - meanY) ** 2, 0);
    const ssRes = ys.reduce((sum, y, i) => sum + (y - (slope * xs[i] + intercept)) ** 2, 0);
    fit = { model: "declineRate ~ a*log1p(brainEvidenceCount) + b", a: slope, b: intercept, r2: ssTot ? 1 - ssRes / ssTot : null };
  }
  return { points, fit };
}

// ---------------------------------------------------- readiness / judge (54)

export function readinessCalibration(scores) {
  const rows = rowsOf(scores, "scores")
    .filter(row => Number.isFinite(row.score) && typeof row.outcome === "boolean")
    .map(row => ({ score: Math.min(1, Math.max(0, row.score)), outcome: row.outcome ? 1 : 0 }));
  if (rows.length < 20) refuse(`readiness: ${rows.length} scored outcomes, need at least 20 to judge calibration`);
  const bins = Array.from({ length: 10 }, (_, i) => ({ bin: i / 10, n: 0, predicted: 0, actual: 0 }));
  for (const row of rows) {
    const bin = bins[Math.min(9, Math.floor(row.score * 10))];
    bin.n++; bin.predicted += row.score; bin.actual += row.outcome;
  }
  const reliability = bins.filter(bin => bin.n).map(bin => ({
    bin: bin.bin,
    n: bin.n,
    meanPredicted: bin.predicted / bin.n,
    observedRate: bin.actual / bin.n
  }));
  const ece = reliability.reduce((sum, bin) => sum + (bin.n / rows.length) * Math.abs(bin.meanPredicted - bin.observedRate), 0);
  const brier = rows.reduce((sum, row) => sum + (row.score - row.outcome) ** 2, 0) / rows.length;
  return {
    scored: rows.length,
    brier,
    expectedCalibrationError: ece,
    reliability,
    verdict: ece <= 0.05 ? "judge scores are calibrated within 0.05 ECE on this sample" : "judge scores are miscalibrated on this sample; readiness claims must not rest on them"
  };
}

// ---------------------------------------------------------- localization (52)

export function localizationReport(cases) {
  const rows = rowsOf(cases, "cases");
  if (!rows.length) refuse("localization: no labeled cases supplied");
  const scored = rows.map(row => {
    const ranked = row.rankedSymbolIds ?? row.ranked ?? [];
    const expected = new Set(row.expectedSymbolIds ?? []);
    if (!expected.size) refuse(`localization: case ${row.id ?? "?"} has no expectedSymbolIds`);
    const firstHit = ranked.findIndex(id => expected.has(id));
    return {
      language: row.language ?? "unknown",
      at1: ranked.slice(0, 1).some(id => expected.has(id)),
      at5: ranked.slice(0, 5).some(id => expected.has(id)),
      at10: ranked.slice(0, 10).some(id => expected.has(id)),
      reciprocalRank: firstHit >= 0 ? 1 / (firstHit + 1) : 0
    };
  });
  const mean = (set, pick) => set.length ? set.reduce((sum, row) => sum + pick(row), 0) / set.length : 0;
  const byLanguage = {};
  for (const language of [...new Set(scored.map(row => row.language))].sort()) {
    const set = scored.filter(row => row.language === language);
    byLanguage[language] = { cases: set.length, recallAt5: mean(set, r => Number(r.at5)), meanReciprocalRank: mean(set, r => r.reciprocalRank) };
  }
  return {
    cases: scored.length,
    recallAt1: mean(scored, r => Number(r.at1)),
    recallAt5: mean(scored, r => Number(r.at5)),
    recallAt10: mean(scored, r => Number(r.at10)),
    meanReciprocalRank: mean(scored, r => r.reciprocalRank),
    byLanguage
  };
}

// ------------------------------------------------------- sealed coding (59)

/**
 * Sealed coding adapter: the runner receives each case with expected/
 * solution fields stripped, over stdin, one JSON object per line; it
 * answers one JSON object per line ({id, output}). Scoring happens here,
 * after the runner exits, against the sealed expectations it never saw.
 */
export function sealedCaseForRunner(testCase) {
  const { expected, expectedOutput, solution, answer, tests, ...visible } = testCase;
  return visible;
}

export function runSealedCoding(cases, runnerCommand) {
  const rows = rowsOf(cases, "cases");
  if (!rows.length) refuse("sealed-coding: no cases supplied");
  for (const row of rows) {
    if (row.expectedOutput === undefined && row.expected === undefined) {
      refuse(`sealed-coding: case ${row.id ?? "?"} carries no sealed expectation to score against`);
    }
  }
  const input = rows.map(row => JSON.stringify(sealedCaseForRunner(row))).join("\n") + "\n";
  const run = spawnSync(runnerCommand, { shell: true, input, encoding: "utf8", timeout: 600_000 });
  if (run.error) refuse(`sealed-coding: runner failed to start: ${run.error.message}`);
  const answers = new Map();
  for (const line of String(run.stdout ?? "").split("\n").filter(Boolean)) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.id !== undefined) answers.set(parsed.id, parsed.output);
    } catch { /* non-JSON runner output is not an answer */ }
  }
  const scored = rows.map(row => {
    const expected = row.expectedOutput ?? row.expected;
    const output = answers.get(row.id);
    return { id: row.id, answered: output !== undefined, correct: output !== undefined && String(output).trim() === String(expected).trim() };
  });
  return {
    cases: scored.length,
    answered: scored.filter(row => row.answered).length,
    correct: scored.filter(row => row.correct).length,
    accuracy: scored.filter(row => row.correct).length / scored.length,
    runnerExitCode: run.status,
    rows: scored
  };
}

// ---------------------------------------------------------- proof demo card

/**
 * One report card for a demonstration run: battery integrity, judged
 * accuracy, decline behaviour, prose instrument readings, and stage
 * latency, from the same results file. Sections whose inputs are absent
 * say so; the card never fills a gap with a plausible number.
 */
export function proofDemoCard(battery, results, options = {}) {
  const card = { schema: "scce.proof_demo_card.v1", battery: verifyBattery(battery) };
  card.quality = scoreBattery(battery, results, options.baseline);
  card.prose = proseReport(results);
  delete card.prose.rows;
  const rows = rowsOf(results, "results");
  card.latency = rows.some(row => row.stages || Number.isFinite(row.latencyMs))
    ? latencyReport(rows, options.budgets ?? {})
    : { unavailable: "results carry no stage timings; latency not measured in this run" };
  card.coding = (() => {
    const codeIds = new Set(battery.prompts.filter(prompt => prompt.category === "code").map(prompt => prompt.id));
    const codeRows = rows.filter(row => codeIds.has(row.id) && typeof row.correct === "boolean");
    return codeRows.length
      ? { judged: codeRows.length, correct: codeRows.filter(row => row.correct).length, accuracy: codeRows.filter(row => row.correct).length / codeRows.length }
      : { unavailable: "no judged coding rows in this run" };
  })();
  return card;
}

// ---------------------------------------------------------------------- CLI

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function readJsonLines(file) {
  return readFileSync(file, "utf8").split("\n").filter(line => line.trim()).map(line => JSON.parse(line));
}

function argValue(args, name) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

function requireArg(args, name, command) {
  const value = argValue(args, name);
  if (!value) refuse(`${command}: --${name} is required`);
  return value;
}

export function main(argv) {
  const [command, ...args] = argv;
  const here = path.dirname(fileURLToPath(import.meta.url));
  let report;
  switch (command) {
    case "battery-verify":
      report = verifyBattery(readJson(argValue(args, "prompts") ?? path.join(here, "quality-battery-prompts.json")));
      break;
    case "battery-score": {
      const battery = readJson(argValue(args, "prompts") ?? path.join(here, "quality-battery-prompts.json"));
      const baselineFile = argValue(args, "baseline");
      report = scoreBattery(battery, readJson(requireArg(args, "results", command)), baselineFile ? readJson(baselineFile) : undefined);
      break;
    }
    case "preregister":
      report = verifyPreregistration(readJson(requireArg(args, "file", command)));
      break;
    case "prose":
      report = proseReport(readJson(requireArg(args, "results", command)));
      break;
    case "calibration-fit": {
      report = fitCalibration(readJson(requireArg(args, "observations", command)));
      const installOut = argValue(args, "install-out");
      if (installOut) {
        if (!report.fitted) refuse(`calibration-fit: ${report.verdict}; not writing ${installOut}`);
        writeFileSync(installOut, JSON.stringify({ schema: "scce.calibration_fit.v1", ...report }, null, 2) + "\n");
        report = { ...report, installedTo: installOut };
      }
      break;
    }
    case "ablation":
      report = ablationReport(
        readJson(requireArg(args, "full", command)),
        readJson(requireArg(args, "ablated", command)),
        { minDelta: Number(argValue(args, "min-delta") ?? 0) }
      );
      break;
    case "regression-gate":
      report = regressionGate(
        readJson(requireArg(args, "baseline", command)),
        readJson(requireArg(args, "candidate", command)),
        { tolerance: Number(argValue(args, "tolerance") ?? 0) }
      );
      if (!report.passed) {
        process.stdout.write(JSON.stringify(report, null, 2) + "\n");
        process.exit(1);
      }
      break;
    case "qa-number":
      report = qaNumber(readJson(requireArg(args, "results", command)));
      break;
    case "latency": {
      const file = requireArg(args, "traces", command);
      const traces = file.endsWith(".jsonl") ? readJsonLines(file) : rowsOf(readJson(file), "traces");
      const budgets = {};
      for (const pair of (argValue(args, "budget") ?? "").split(",").filter(Boolean)) {
        const [stage, ms] = pair.split("=");
        budgets[stage] = Number(ms);
      }
      report = latencyReport(traces, budgets);
      if (!report.withinBudget) {
        process.stdout.write(JSON.stringify(report, null, 2) + "\n");
        process.exit(1);
      }
      break;
    }
    case "cold-start":
      report = coldStartCurve(readJson(requireArg(args, "measurements", command)));
      break;
    case "readiness":
      report = readinessCalibration(readJson(requireArg(args, "scores", command)));
      break;
    case "localization":
      report = localizationReport(readJson(requireArg(args, "cases", command)));
      break;
    case "proof-demo": {
      const battery = readJson(argValue(args, "prompts") ?? path.join(here, "quality-battery-prompts.json"));
      const baselineFile = argValue(args, "baseline");
      report = proofDemoCard(battery, readJson(requireArg(args, "results", command)), {
        ...(baselineFile ? { baseline: readJson(baselineFile) } : {})
      });
      break;
    }
    case "sealed-coding":
      report = runSealedCoding(readJson(requireArg(args, "cases", command)), requireArg(args, "runner", command));
      break;
    default:
      refuse(`unknown command ${command ?? "(none)"}; see the header of tools/quality-harness.mjs`);
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(error.refusal ? 2 : 1);
  }
}
