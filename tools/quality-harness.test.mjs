// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ablationReport,
  coldStartCurve,
  fitCalibration,
  latencyReport,
  localizationReport,
  proofDemoCard,
  proseInstrument,
  qaNumber,
  readinessCalibration,
  regressionGate,
  runSealedCoding,
  scoreBattery,
  sealedCaseForRunner,
  verifyBattery,
  verifyPreregistration
} from "./quality-harness.mjs";

const battery = JSON.parse(readFileSync(new URL("./quality-battery-prompts.json", import.meta.url), "utf8"));

test("battery is frozen at 55 prompts with a matching hash (32)", () => {
  const report = verifyBattery(battery);
  assert.equal(report.prompts, 55);
  assert.equal(report.promptsSha256, battery.promptsSha256);
  const tampered = structuredClone(battery);
  tampered.prompts[0].prompt = "edited after freezing";
  assert.throws(() => verifyBattery(tampered), /hash mismatch/);
});

test("battery scoring refuses missing results and reports judged accuracy only (32)", () => {
  assert.throws(() => scoreBattery(battery, []), /missing/);
  const results = battery.prompts.map((prompt, i) => ({
    id: prompt.id,
    output: prompt.expect === "decline" ? "" : "an answer",
    declined: prompt.expect === "decline",
    correct: i % 2 === 0
  }));
  const report = scoreBattery(battery, results);
  assert.equal(report.declined, 8);
  assert.equal(report.judged, 55);
  assert.ok(report.accuracy > 0.4 && report.accuracy < 0.6);
});

test("preregistration must be falsifiable and frozen (33)", () => {
  const doc = {
    evaluationId: "eval.1",
    hypotheses: ["decline rate falls"],
    primaryMetric: "declineRate",
    successThreshold: 0.1,
    systems: ["scce"],
    frozenAt: "2026-12-16"
  };
  assert.equal(verifyPreregistration(doc).frozen, false);
  assert.throws(() => verifyPreregistration({ evaluationId: "x" }), /missing required field/);
});

test("prose instrument measures surface properties and flags degeneracy (34)", () => {
  const good = proseInstrument("The river bent around the hill. Marta watched the light change, slowly, over the water. She had waited all winter for this.");
  assert.equal(good.sentences, 3);
  assert.equal(good.degenerate, false);
  const bad = proseInstrument("word ".repeat(40));
  assert.equal(bad.degenerate, true);
});

test("calibration fit refuses thin data and only emits held-out improvements (31)", () => {
  assert.throws(() => fitCalibration([{ rawScore: 0.5, outcome: true }]), /refusing to fit noise/);
  // Deterministic synthetic observations: raw scores are overconfident.
  const observations = Array.from({ length: 400 }, (_, i) => {
    const rawScore = (i % 100) / 100;
    const outcome = ((i * 37) % 100) / 100 < rawScore * 0.6;
    return { id: `obs.${i}`, rawScore, outcome };
  });
  const report = fitCalibration(observations);
  assert.ok(report.holdout > 50);
  if (report.fitted) assert.ok(report.holdoutBrier.fitted < report.holdoutBrier.identity);
});

test("ablation acceptance needs a real paired cost (40, 41)", () => {
  const full = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, correct: i < 8 }));
  const ablated = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, correct: i < 5 }));
  const report = ablationReport(full, ablated);
  assert.ok(Math.abs(report.delta - 0.3) < 1e-9);
  assert.match(report.acceptance, /earns its place/);
  const noCost = ablationReport(full, full);
  assert.match(noCost.acceptance, /not justified/);
});

test("regression gate fails on absent numbers and on real regressions (42)", () => {
  assert.equal(regressionGate({ accuracy: 0.8, declineRate: 0.1 }, { accuracy: 0.81, declineRate: 0.1 }).passed, true);
  assert.equal(regressionGate({ accuracy: 0.8, declineRate: 0.1 }, { accuracy: 0.7, declineRate: 0.1 }).passed, false);
  assert.equal(regressionGate({ accuracy: 0.8 }, { accuracy: 0.9, declineRate: 0.1 }).passed, false);
});

test("qa number refuses to invent a denominator (43)", () => {
  assert.throws(() => qaNumber([{ id: "a", output: "x" }]), /no judged rows/);
  const report = qaNumber([
    { id: "a", output: "x", correct: true },
    { id: "b", output: "", correct: false },
    { id: "c", output: "y" }
  ]);
  assert.equal(report.accuracy, 0.5);
  assert.equal(report.judged, 2);
});

test("latency report profiles stages and enforces budgets (44)", () => {
  const traces = Array.from({ length: 20 }, (_, i) => ({ stages: { graph: 100 + i, mouth: 50 }, latencyMs: 200 + i }));
  const report = latencyReport(traces, { graph: 1000 });
  assert.equal(report.withinBudget, true);
  assert.ok(report.stages.graph.p95Ms >= report.stages.graph.p50Ms);
  assert.equal(latencyReport(traces, { graph: 10 }).withinBudget, false);
});

test("cold-start curve reports points and fit quality (47)", () => {
  const report = coldStartCurve([
    { brainEvidenceCount: 1, declineRate: 0.9 },
    { brainEvidenceCount: 100, declineRate: 0.5 },
    { brainEvidenceCount: 10000, declineRate: 0.2 }
  ]);
  assert.equal(report.points.length, 3);
  assert.ok(report.fit.r2 > 0.8);
  assert.throws(() => coldStartCurve([{ brainEvidenceCount: 1 }]), /at least two/);
});

test("readiness calibration reports ECE and refuses thin samples (54)", () => {
  assert.throws(() => readinessCalibration([{ score: 0.9, outcome: true }]), /at least 20/);
  const scores = Array.from({ length: 100 }, (_, i) => ({ score: 0.9, outcome: i < 50 }));
  const report = readinessCalibration(scores);
  assert.ok(report.expectedCalibrationError > 0.3);
  assert.match(report.verdict, /miscalibrated/);
});

test("localization report breaks down by language (52)", () => {
  const report = localizationReport([
    { id: "a", language: "ts", rankedSymbolIds: ["s1", "s2"], expectedSymbolIds: ["s1"] },
    { id: "b", language: "py", rankedSymbolIds: ["s3", "s4", "s5", "s6", "s7", "s8"], expectedSymbolIds: ["s8"] }
  ]);
  assert.equal(report.recallAt1, 0.5);
  assert.equal(report.byLanguage.py.recallAt5, 0);
});

test("sealed coding strips expectations before the runner sees a case (59)", () => {
  const visible = sealedCaseForRunner({ id: "c1", prompt: "add", expectedOutput: "3", solution: "secret" });
  assert.deepEqual(Object.keys(visible).sort(), ["id", "prompt"]);
  const report = runSealedCoding(
    [{ id: "c1", prompt: "1+2", expectedOutput: "3" }],
    `node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{for(const l of d.trim().split('\\\\n')){const c=JSON.parse(l);console.log(JSON.stringify({id:c.id,output:'3'}))}})"`
  );
  assert.equal(report.correct, 1);
});

test("proof demo card combines quality, prose, coding and latency honestly", () => {
  const results = battery.prompts.map(prompt => ({
    id: prompt.id,
    output: prompt.expect === "decline" ? "" : "A clear, complete answer. It explains the point in two sentences.",
    declined: prompt.expect === "decline",
    correct: true,
    latencyMs: 120,
    stages: { graph: 40, mouth: 30 }
  }));
  const card = proofDemoCard(battery, results);
  assert.equal(card.battery.prompts, 55);
  assert.equal(card.quality.accuracy, 1);
  assert.equal(card.coding.judged, 8);
  assert.ok(card.latency.stages.mouth.p95Ms <= 30);
  assert.equal(card.prose.degenerate, 0);
});
