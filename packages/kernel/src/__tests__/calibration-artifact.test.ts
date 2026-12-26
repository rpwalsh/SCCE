// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";
import {
  CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA,
  fitCalibrationModelSetArtifact,
  parseCalibrationModelSetArtifact,
  serializeCalibrationModelSetArtifact,
  type CalibrationModelSetArtifact
} from "../calibration-artifact.js";
import {
  CALIBRATION_IDS,
  CALIBRATION_SUBSYSTEM_IDS,
  CALIBRATION_TASK_CLASS_IDS,
  buildCalibrationModelSet,
  calibrateRuntimeScore,
  calibrationObservationRecord,
  type CalibrationObservationRecord
} from "../calibration-spine.js";
import { createRuntimeMemoryControl } from "../runtime-memory-control.js";
import { createClock } from "../primitives.js";

const KEY = `${CALIBRATION_IDS.proofSupport}|${CALIBRATION_TASK_CLASS_IDS.generalCognition}`;

function observation(input: { rawScore: number; outcome: boolean; sourceRecordId: string; index: number }): CalibrationObservationRecord {
  return calibrationObservationRecord({
    calibrationId: CALIBRATION_IDS.proofSupport,
    subsystemId: CALIBRATION_SUBSYSTEM_IDS.proof,
    taskClass: CALIBRATION_TASK_CLASS_IDS.generalCognition,
    rawScore: input.rawScore,
    outcome: input.outcome,
    sourceRecordId: input.sourceRecordId,
    createdAt: 1_000 + input.index,
    idSeed: `artifact-fixture-${input.sourceRecordId}-${input.index}`
  });
}

/** Six source groups of twenty rows; the raw score separates the outcome, so a fit has something real to learn. */
function separableObservations(): CalibrationObservationRecord[] {
  const rows: CalibrationObservationRecord[] = [];
  for (let group = 0; group < 6; group++) {
    for (let index = 0; index < 20; index++) {
      const rawScore = 0.025 + index * 0.05;
      rows.push(observation({ rawScore, outcome: rawScore >= 0.5, sourceRecordId: `source.group.${group}`, index: group * 100 + index }));
    }
  }
  return rows;
}

/** Scores near the middle whose outcomes mostly contradict the raw score: calibration must move the value. */
function invertedObservations(): CalibrationObservationRecord[] {
  const rows: CalibrationObservationRecord[] = [];
  for (let group = 0; group < 4; group++) {
    for (let index = 0; index < 10; index++) {
      const high = index < 5;
      rows.push(observation({
        rawScore: high ? 0.55 : 0.45,
        // In the high bin only 1 of 5 is a success; in the low bin 4 of 5 are.
        outcome: high ? index === 0 : index !== 9,
        sourceRecordId: `source.inverted.${group}`,
        index: group * 100 + index
      }));
    }
  }
  return rows;
}

describe("fitCalibrationModelSetArtifact", () => {
  it("produces an artifact the installer-side parser accepts, with holdout evidence for the fitted key", () => {
    const artifact = fitCalibrationModelSetArtifact({ observations: separableObservations(), datasetId: "calibration_observations@test", createdAt: 5_000 });
    expect(artifact.schema).toBe(CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA);
    expect(artifact.modelSet.models[KEY]).toBeDefined();
    expect(artifact.modelSet.observationCount).toBe(120);
    expect(artifact.evidence.observationCount).toBe(120);
    expect(artifact.evidence.evaluatedKeys).toContain(KEY);
    expect(artifact.evidence.insufficient).toEqual([]);
    expect(artifact.evidence.reportId).toMatch(/^calibration\.holdout_report\./u);
    // Serialize -> JSON -> parse must round-trip to the identical model set id and evidence.
    const reparsed = parseCalibrationModelSetArtifact(JSON.parse(serializeCalibrationModelSetArtifact(artifact)));
    expect(reparsed.modelSet.id).toBe(artifact.modelSet.id);
    expect(reparsed.evidence).toEqual(artifact.evidence);
    expect(serializeCalibrationModelSetArtifact(reparsed)).toBe(serializeCalibrationModelSetArtifact(artifact));
  });

  it("installing the fitted set changes a downstream calibrated score versus the uncalibrated identity", () => {
    const artifact = fitCalibrationModelSetArtifact({ observations: invertedObservations(), datasetId: "calibration_observations@test", createdAt: 5_000 });
    const installed = calibrateRuntimeScore({
      raw: 0.55,
      calibrationId: CALIBRATION_IDS.proofSupport,
      taskClass: CALIBRATION_TASK_CLASS_IDS.generalCognition,
      modelSet: artifact.modelSet
    });
    expect(installed.calibrated).toBe(true);
    expect(installed.measurement).toBe("measured");
    expect(installed.modelId).toBe(artifact.modelSet.models[KEY]?.id);
    // The high bin's observed frequency is 0.2, so the calibrated value must leave the raw score behind.
    expect(installed.value).toBeCloseTo(0.2, 10);
    expect(installed.value).not.toBe(0.55);

    const uninstalled = calibrateRuntimeScore({
      raw: 0.55,
      calibrationId: CALIBRATION_IDS.proofSupport,
      taskClass: CALIBRATION_TASK_CLASS_IDS.generalCognition,
      modelSet: buildCalibrationModelSet({ observations: [], createdAt: 5_000 })
    });
    expect(uninstalled.calibrated).toBe(false);
    expect(uninstalled.value).toBe(0.55);
  });

  it("fails closed on an empty observation table instead of minting an empty artifact", () => {
    expect(() => fitCalibrationModelSetArtifact({ observations: [], datasetId: "calibration_observations@test" }))
      .toThrow(/observation table is empty/u);
  });

  it("fails closed without a dataset identity", () => {
    expect(() => fitCalibrationModelSetArtifact({ observations: separableObservations(), datasetId: "  " }))
      .toThrow(/datasetId/u);
  });
});

describe("parseCalibrationModelSetArtifact", () => {
  const fitted = (): CalibrationModelSetArtifact =>
    fitCalibrationModelSetArtifact({ observations: separableObservations(), datasetId: "calibration_observations@test", createdAt: 5_000 });
  const roundTripped = (): Record<string, any> => JSON.parse(serializeCalibrationModelSetArtifact(fitted()));

  it("rejects a foreign schema", () => {
    const value = roundTripped();
    value.schema = "scce.prod_calibrations.v1";
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/schema must be scce\.calibration\.model_set_artifact\.v1/u);
  });

  it("rejects an artifact with an extra top-level field", () => {
    const value = roundTripped();
    value.unexpected = true;
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/must contain exactly/u);
  });

  it("rejects a model whose bins no longer tile [0, 1]", () => {
    const value = roundTripped();
    value.modelSet.models[KEY].bins[3].upper = 0.39;
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/contiguous/u);
  });

  it("rejects a non-numeric bin statistic", () => {
    const value = roundTripped();
    value.modelSet.models[KEY].bins[0].empirical = "0.5";
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/within \[0, 1\]/u);
  });

  it("rejects evidence whose observation count disagrees with the model set", () => {
    const value = roundTripped();
    value.evidence.observationCount = value.modelSet.observationCount + 1;
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/observationCount must match/u);
  });

  it("rejects a model filed under a key that names a different task class", () => {
    const value = roundTripped();
    const model = value.modelSet.models[KEY];
    delete value.modelSet.models[KEY];
    value.modelSet.models[`${CALIBRATION_IDS.proofSupport}|${CALIBRATION_TASK_CLASS_IDS.reasoning}`] = model;
    expect(() => parseCalibrationModelSetArtifact(value)).toThrow(/does not end with its taskClass/u);
  });

  it("rejects non-objects outright", () => {
    expect(() => parseCalibrationModelSetArtifact(null)).toThrow(/must be an object/u);
    expect(() => parseCalibrationModelSetArtifact("artifact")).toThrow(/must be an object/u);
    expect(() => parseCalibrationModelSetArtifact([])).toThrow(/must be an object/u);
  });
});

describe("installed calibration artifact in runtime-memory-control", () => {
  it("consults the installed set and never reads the observation table", async () => {
    const artifact = fitCalibrationModelSetArtifact({ observations: invertedObservations(), datasetId: "calibration_observations@test", createdAt: 5_000 });
    const listCalibrationObservations = vi.fn(async () => { throw new Error("table must not be read when an artifact is installed"); });
    const control = createRuntimeMemoryControl({
      deps: {
        storage: { dialogueMemory: { listCalibrationObservations } },
        calibrationModelSet: artifact.modelSet
      } as never,
      clock: createClock({ fixedTime: 9_000, stepMs: 1 })
    });
    await expect(control.calibrationModelsCached()).resolves.toBe(artifact.modelSet);
    expect(listCalibrationObservations).not.toHaveBeenCalled();
  });

  it("consults a provider-supplied set once the provider yields one", async () => {
    const artifact = fitCalibrationModelSetArtifact({ observations: invertedObservations(), datasetId: "calibration_observations@test", createdAt: 5_000 });
    let installed: typeof artifact.modelSet | undefined;
    const control = createRuntimeMemoryControl({
      deps: {
        storage: { dialogueMemory: { listCalibrationObservations: vi.fn(async () => invertedObservations()) } },
        calibrationModelSet: () => installed
      } as never,
      clock: createClock({ fixedTime: 9_000, stepMs: 1 })
    });
    const live = await control.calibrationModelsCached();
    expect(live.id).not.toBe(artifact.modelSet.id);
    installed = artifact.modelSet;
    await expect(control.calibrationModelsCached()).resolves.toBe(artifact.modelSet);
  });

  it("without an installed set it still refits from recorded observations", async () => {
    const control = createRuntimeMemoryControl({
      deps: {
        storage: { dialogueMemory: { listCalibrationObservations: vi.fn(async () => invertedObservations()) } }
      } as never,
      clock: createClock({ fixedTime: 9_000, stepMs: 1 })
    });
    const fittedLive = await control.calibrationModelsCached();
    expect(fittedLive.models[KEY]).toBeDefined();
    expect(fittedLive.observationCount).toBe(40);
  });
});
