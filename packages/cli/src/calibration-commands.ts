// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  fitCalibrationModelSetArtifact,
  parseCalibrationModelSetArtifact,
  serializeCalibrationModelSetArtifact,
  type CalibrationModelSetArtifact,
  type DialogueMemoryStore
} from "@scce/kernel";

/** The default artifact path the server boot installs from; SCCE_CALIBRATION_ARTIFACT overrides it on both sides. */
export function calibrationArtifactPath(flagValue?: string): string {
  return flagValue ?? process.env.SCCE_CALIBRATION_ARTIFACT ?? "artifacts/calibration/model-set-artifact.json";
}

export interface CalibrationFitReport {
  status: "fitted" | "no_observations";
  path: string;
  observationCount: number;
  modelSetId?: string;
  modelKeys?: string[];
  evaluatedKeys?: readonly string[];
  insufficient?: readonly { key: string; reasons: readonly string[] }[];
  datasetId: string;
}

/**
 * The runtime-reachable fit producer the learning loop was missing: read the recorded calibration
 * observations from the live storage, fit the model set with its source-disjoint holdout evidence, and
 * persist the artifact in exactly the shape the server boot installer parses. An empty observation table
 * is a reported no-op, never an empty artifact -- installing one would let a boot claim a fit happened.
 */
export async function fitCalibrationArtifact(input: {
  store: Pick<DialogueMemoryStore, "listCalibrationObservations"> | undefined;
  outPath: string;
  limit?: number;
  datasetId?: string;
  writeArtifact?: (path: string, serialized: string) => Promise<void>;
}): Promise<CalibrationFitReport> {
  if (!input.store) throw new Error("this storage adapter has no calibration observation store");
  const limit = Math.max(1, Math.min(50_000, Math.floor(input.limit ?? 5_000)));
  const datasetId = input.datasetId ?? "calibration_observations";
  const observations = await input.store.listCalibrationObservations({ limit });
  if (!observations.length) {
    return { status: "no_observations", path: input.outPath, observationCount: 0, datasetId };
  }
  const artifact = fitCalibrationModelSetArtifact({ observations, datasetId });
  const write = input.writeArtifact ?? (async (target: string, serialized: string) => {
    await mkdir(path.dirname(path.resolve(target)), { recursive: true });
    await writeFile(target, serialized, "utf8");
  });
  await write(input.outPath, serializeCalibrationModelSetArtifact(artifact));
  return {
    status: "fitted",
    path: input.outPath,
    observationCount: artifact.modelSet.observationCount,
    modelSetId: artifact.modelSet.id,
    modelKeys: Object.keys(artifact.modelSet.models).sort(),
    evaluatedKeys: artifact.evidence.evaluatedKeys,
    insufficient: artifact.evidence.insufficient,
    datasetId
  };
}

export interface CalibrationStatusReport {
  artifact: "installed" | "absent" | "unreadable";
  path: string;
  modelSetId?: string;
  observationCount?: number;
  modelKeys?: string[];
  evaluatedKeys?: readonly string[];
  error?: string;
}

/** Reads the artifact exactly as server boot does: absent is a state, malformed is an error state. */
export async function calibrationArtifactStatus(input: {
  artifactPath: string;
  readArtifact?: (path: string) => Promise<string>;
}): Promise<CalibrationStatusReport> {
  const read = input.readArtifact ?? ((target: string) => readFile(target, "utf8"));
  let raw: string;
  try {
    raw = await read(input.artifactPath);
  } catch {
    return { artifact: "absent", path: input.artifactPath };
  }
  try {
    const artifact: CalibrationModelSetArtifact = parseCalibrationModelSetArtifact(JSON.parse(raw));
    return {
      artifact: "installed",
      path: input.artifactPath,
      modelSetId: artifact.modelSet.id,
      observationCount: artifact.modelSet.observationCount,
      modelKeys: Object.keys(artifact.modelSet.models).sort(),
      evaluatedKeys: artifact.evidence.evaluatedKeys
    };
  } catch (error) {
    return { artifact: "unreadable", path: input.artifactPath, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function runCalibrationCommand(
  runtime: { storage: { dialogueMemory?: Pick<DialogueMemoryStore, "listCalibrationObservations"> } },
  args: string[]
): Promise<CalibrationFitReport | CalibrationStatusReport> {
  const flag = (name: string): string | undefined => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const outPath = calibrationArtifactPath(flag("out"));
  if (args[0] === "status") {
    const report = await calibrationArtifactStatus({ artifactPath: outPath });
    if (report.artifact === "unreadable") process.exitCode = 1;
    return report;
  }
  if (args[0] !== "fit") {
    throw new Error("usage: scce calibration fit [--out=<path>] [--limit=N] [--dataset=<id>] | status [--out=<path>]");
  }
  const limit = Number(flag("limit"));
  const report = await fitCalibrationArtifact({
    store: runtime.storage.dialogueMemory,
    outPath,
    ...(Number.isFinite(limit) && limit > 0 ? { limit } : {}),
    ...(flag("dataset") ? { datasetId: flag("dataset") } : {})
  });
  if (report.status === "no_observations") process.exitCode = 1;
  return report;
}
