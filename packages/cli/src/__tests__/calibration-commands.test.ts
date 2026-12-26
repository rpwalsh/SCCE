// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";
import {
  calibrationArtifactStatus,
  fitCalibrationArtifact
} from "../calibration-commands.js";
import {
  CALIBRATION_IDS,
  CALIBRATION_SUBSYSTEM_IDS,
  CALIBRATION_TASK_CLASS_IDS,
  calibrationObservationRecord,
  parseCalibrationModelSetArtifact,
  type CalibrationObservationRecord
} from "@scce/kernel";

function observations(): CalibrationObservationRecord[] {
  const rows: CalibrationObservationRecord[] = [];
  for (let group = 0; group < 6; group++) {
    for (let index = 0; index < 20; index++) {
      const rawScore = 0.025 + index * 0.05;
      rows.push(calibrationObservationRecord({
        calibrationId: CALIBRATION_IDS.proofSupport,
        subsystemId: CALIBRATION_SUBSYSTEM_IDS.proof,
        taskClass: CALIBRATION_TASK_CLASS_IDS.generalCognition,
        rawScore,
        outcome: rawScore >= 0.5,
        sourceRecordId: `source.group.${group}`,
        createdAt: 1_000 + group * 100 + index,
        idSeed: `cli-fixture-${group}-${index}`
      }));
    }
  }
  return rows;
}

describe("scce calibration fit", () => {
  it("fits recorded observations and writes an artifact the boot-side parser accepts", async () => {
    const written = new Map<string, string>();
    const report = await fitCalibrationArtifact({
      store: { listCalibrationObservations: vi.fn(async () => observations()) },
      outPath: "artifacts/calibration/model-set-artifact.json",
      writeArtifact: async (target, serialized) => { written.set(target, serialized); }
    });
    expect(report.status).toBe("fitted");
    expect(report.observationCount).toBe(120);
    expect(report.modelKeys).toEqual([`${CALIBRATION_IDS.proofSupport}|${CALIBRATION_TASK_CLASS_IDS.generalCognition}`]);
    expect(report.evaluatedKeys).toEqual(report.modelKeys);
    const serialized = written.get("artifacts/calibration/model-set-artifact.json");
    expect(serialized).toBeDefined();
    const artifact = parseCalibrationModelSetArtifact(JSON.parse(serialized!));
    expect(artifact.modelSet.id).toBe(report.modelSetId);
  });

  it("reports no_observations and writes nothing when the table is empty", async () => {
    const writeArtifact = vi.fn(async () => undefined);
    const report = await fitCalibrationArtifact({
      store: { listCalibrationObservations: vi.fn(async () => []) },
      outPath: "artifacts/calibration/model-set-artifact.json",
      writeArtifact
    });
    expect(report.status).toBe("no_observations");
    expect(report.observationCount).toBe(0);
    expect(writeArtifact).not.toHaveBeenCalled();
  });

  it("refuses to run against a storage adapter with no observation store", async () => {
    await expect(fitCalibrationArtifact({ store: undefined, outPath: "x.json" }))
      .rejects.toThrow(/no calibration observation store/u);
  });
});

describe("scce calibration status", () => {
  it("reports absent when no artifact file exists", async () => {
    const report = await calibrationArtifactStatus({
      artifactPath: "missing.json",
      readArtifact: async () => { throw new Error("ENOENT"); }
    });
    expect(report).toEqual({ artifact: "absent", path: "missing.json" });
  });

  it("reports unreadable with the parser's reason when the artifact is malformed", async () => {
    const report = await calibrationArtifactStatus({
      artifactPath: "bad.json",
      readArtifact: async () => JSON.stringify({ schema: "scce.prod_calibrations.v1", calibrations: {} })
    });
    expect(report.artifact).toBe("unreadable");
    expect(report.error).toMatch(/schema must be scce\.calibration\.model_set_artifact\.v1/u);
  });

  it("summarizes a valid installed artifact", async () => {
    const written = new Map<string, string>();
    const fit = await fitCalibrationArtifact({
      store: { listCalibrationObservations: vi.fn(async () => observations()) },
      outPath: "a.json",
      writeArtifact: async (target, serialized) => { written.set(target, serialized); }
    });
    const report = await calibrationArtifactStatus({
      artifactPath: "a.json",
      readArtifact: async () => written.get("a.json")!
    });
    expect(report.artifact).toBe("installed");
    expect(report.modelSetId).toBe(fit.modelSetId);
    expect(report.observationCount).toBe(120);
  });
});
