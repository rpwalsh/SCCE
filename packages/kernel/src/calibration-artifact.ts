// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { buildCalibrationModelSet, type CalibrationModelSet, type CalibrationObservationRecord } from "./calibration-spine.js";
import { fitAndEvaluateCalibrationObservations, type CalibrationEvaluationReport } from "./calibration-evaluation.js";
import { canonicalStringify } from "./primitives.js";
import type { CalibrationModel } from "./scoring/calibration.js";

export const CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA = "scce.calibration.model_set_artifact.v1" as const;

/**
 * A fitted calibration model set packaged as a durable, installable artifact: the model set itself plus the
 * source-disjoint holdout evidence the fit produced. This is the joint the learning loop was missing -- turns
 * write observations and the runtime refits them on a cache cycle, but nothing persisted a fitted set in a
 * shape a boot could install. Producers (the CLI fit command) write this artifact; consumers (server boot,
 * through the adapter's calibrationModelSet option) parse it with {@link parseCalibrationModelSetArtifact},
 * which fails closed on anything malformed, and hand the model set to the kernel, where
 * runtime-memory-control consults it instead of refitting.
 */
export interface CalibrationModelSetArtifact {
  readonly schema: typeof CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA;
  readonly modelSet: CalibrationModelSet;
  readonly evidence: {
    readonly datasetId: string;
    readonly reportId: string;
    readonly reportInputHash: string;
    /** Observation rows the fit consumed, after canonicalization. */
    readonly observationCount: number;
    /** `calibrationId|taskClass` keys whose probability model was evaluated on the source-disjoint holdout. */
    readonly evaluatedKeys: readonly string[];
    /** Keys the holdout could not evaluate, with the reasons; their models carry no held-out evidence. */
    readonly insufficient: readonly { readonly key: string; readonly reasons: readonly string[] }[];
    readonly claimBoundary: CalibrationEvaluationReport["claimBoundary"];
  };
  readonly createdAt: number;
}

/**
 * Fits a calibration artifact from recorded observations. The model set is the same full fit the live runtime
 * builds (buildCalibrationModelSet over every observation); the evidence is the source-disjoint holdout
 * evaluation of the same rows, so an operator can see which keys were actually measured out-of-sample before
 * installing the artifact at boot. Empty input is an error, not an empty artifact: a boot that installs an
 * empty set would silently run uncalibrated while claiming a fit happened.
 */
export function fitCalibrationModelSetArtifact(input: {
  observations: readonly CalibrationObservationRecord[];
  datasetId: string;
  seed?: string;
  holdoutFraction?: number;
  binCount?: number;
  minimumFitPoints?: number;
  minimumHoldoutPoints?: number;
  minPoints?: number;
  createdAt?: number;
}): CalibrationModelSetArtifact {
  if (!Array.isArray(input.observations) || input.observations.length === 0) {
    throw new Error("calibration artifact fit requires recorded observations; the observation table is empty");
  }
  const datasetId = typeof input.datasetId === "string" ? input.datasetId.trim() : "";
  if (!datasetId) throw new Error("calibration artifact fit requires a datasetId naming the observation source");
  const createdAt = input.createdAt ?? Math.max(...input.observations.map(observation => observation.createdAt));
  const evaluation = fitAndEvaluateCalibrationObservations({
    observations: input.observations,
    datasetId,
    ...(input.seed !== undefined ? { seed: input.seed } : {}),
    ...(input.holdoutFraction !== undefined ? { holdoutFraction: input.holdoutFraction } : {}),
    ...(input.binCount !== undefined ? { binCount: input.binCount } : {}),
    ...(input.minimumFitPoints !== undefined ? { minimumFitPoints: input.minimumFitPoints } : {}),
    ...(input.minimumHoldoutPoints !== undefined ? { minimumHoldoutPoints: input.minimumHoldoutPoints } : {}),
    createdAt
  });
  const modelSet = buildCalibrationModelSet({
    observations: input.observations,
    ...(input.minPoints !== undefined ? { minPoints: input.minPoints } : {}),
    ...(input.binCount !== undefined ? { binCount: input.binCount } : {}),
    createdAt
  });
  const artifact: CalibrationModelSetArtifact = {
    schema: CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA,
    modelSet,
    evidence: {
      datasetId,
      reportId: evaluation.report.id,
      reportInputHash: evaluation.report.inputHash,
      observationCount: evaluation.report.observationCount,
      evaluatedKeys: evaluation.report.results.filter(result => result.status === "evaluated").map(result => result.key).sort(),
      insufficient: evaluation.report.results
        .filter(result => result.status === "insufficient_data")
        .map(result => ({ key: result.key, reasons: [...result.reasons] }))
        .sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0)),
      claimBoundary: evaluation.report.claimBoundary
    },
    createdAt: modelSet.createdAt
  };
  // The producer validates its own output through the consumer's gate, so a fit that cannot be installed
  // fails here, at fit time, instead of at some later boot.
  return parseCalibrationModelSetArtifact(artifact);
}

/** Canonical JSON for the artifact file. Key order is canonicalized, so the bytes are a stable content identity. */
export function serializeCalibrationModelSetArtifact(artifact: CalibrationModelSetArtifact): string {
  return `${canonicalStringify(parseCalibrationModelSetArtifact(artifact))}\n`;
}

/**
 * Strictly validates an artifact read from disk or a request body. Every structural invariant the fit
 * guarantees is rechecked -- schema tags, bin coverage of [0,1], finite in-range bin statistics, evidence
 * counts consistent with the model set -- and any violation throws. A malformed artifact is never partially
 * installed: callers either get the whole validated artifact or an error.
 */
export function parseCalibrationModelSetArtifact(value: unknown): CalibrationModelSetArtifact {
  const artifact = record(value, "calibration artifact");
  if (artifact.schema !== CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA) {
    throw new Error(`calibration artifact schema must be ${CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA}`);
  }
  assertExactKeys(artifact, ["schema", "modelSet", "evidence", "createdAt"], "calibration artifact");
  const createdAt = timestamp(artifact.createdAt, "calibration artifact createdAt");
  const modelSet = parseModelSet(artifact.modelSet);
  if (modelSet.createdAt !== createdAt) throw new Error("calibration artifact createdAt must match its model set createdAt");
  const evidence = record(artifact.evidence, "calibration artifact evidence");
  assertExactKeys(evidence, ["datasetId", "reportId", "reportInputHash", "observationCount", "evaluatedKeys", "insufficient", "claimBoundary"], "calibration artifact evidence");
  const observationCount = nonNegativeInteger(evidence.observationCount, "calibration artifact evidence observationCount");
  if (observationCount !== modelSet.observationCount) {
    throw new Error("calibration artifact evidence observationCount must match its model set observationCount");
  }
  if (evidence.claimBoundary !== "supplied_source_disjoint_holdout_only") {
    throw new Error("calibration artifact evidence claimBoundary must be supplied_source_disjoint_holdout_only");
  }
  const evaluatedKeys = stringArray(evidence.evaluatedKeys, "calibration artifact evidence evaluatedKeys");
  if (!Array.isArray(evidence.insufficient)) throw new Error("calibration artifact evidence insufficient must be an array");
  const insufficient = evidence.insufficient.map((entry, index) => {
    const row = record(entry, `calibration artifact evidence insufficient[${index}]`);
    assertExactKeys(row, ["key", "reasons"], `calibration artifact evidence insufficient[${index}]`);
    return { key: requiredText(row.key, "calibration artifact evidence insufficient key"), reasons: stringArray(row.reasons, "calibration artifact evidence insufficient reasons") };
  });
  const overlap = evaluatedKeys.filter(key => insufficient.some(row => row.key === key));
  if (overlap.length) throw new Error(`calibration artifact evidence lists keys as both evaluated and insufficient: ${overlap.join(", ")}`);
  return Object.freeze({
    schema: CALIBRATION_MODEL_SET_ARTIFACT_SCHEMA,
    modelSet,
    evidence: Object.freeze({
      datasetId: requiredText(evidence.datasetId, "calibration artifact evidence datasetId"),
      reportId: requiredText(evidence.reportId, "calibration artifact evidence reportId"),
      reportInputHash: requiredText(evidence.reportInputHash, "calibration artifact evidence reportInputHash"),
      observationCount,
      evaluatedKeys: Object.freeze(evaluatedKeys),
      insufficient: Object.freeze(insufficient),
      claimBoundary: "supplied_source_disjoint_holdout_only" as const
    }),
    createdAt
  });
}

function parseModelSet(value: unknown): CalibrationModelSet {
  const modelSet = record(value, "calibration artifact modelSet");
  assertExactKeys(modelSet, ["schema", "id", "models", "creativePreferenceModels", "judgeRequirementModels", "operatorRoutingModels", "observationCount", "createdAt"].filter(key => key in modelSet), "calibration artifact modelSet");
  if (modelSet.schema !== "scce.calibration.model_set.v1") throw new Error("calibration artifact modelSet schema must be scce.calibration.model_set.v1");
  const modelsValue = record(modelSet.models, "calibration artifact modelSet models");
  const models: Record<string, CalibrationModel> = {};
  for (const [key, rawModel] of Object.entries(modelsValue)) {
    models[key] = parseProbabilityModel(key, rawModel);
  }
  const structured = (field: "creativePreferenceModels" | "judgeRequirementModels" | "operatorRoutingModels") => {
    const raw = modelSet[field];
    if (raw === undefined) return undefined;
    const rows = record(raw, `calibration artifact modelSet ${field}`);
    for (const [key, entry] of Object.entries(rows)) record(entry, `calibration artifact modelSet ${field}.${key}`);
    return rows;
  };
  const creativePreferenceModels = structured("creativePreferenceModels");
  const judgeRequirementModels = structured("judgeRequirementModels");
  const operatorRoutingModels = structured("operatorRoutingModels");
  return {
    schema: "scce.calibration.model_set.v1",
    id: requiredText(modelSet.id, "calibration artifact modelSet id"),
    models,
    ...(creativePreferenceModels !== undefined ? { creativePreferenceModels: creativePreferenceModels as CalibrationModelSet["creativePreferenceModels"] } : {}),
    ...(judgeRequirementModels !== undefined ? { judgeRequirementModels: judgeRequirementModels as CalibrationModelSet["judgeRequirementModels"] } : {}),
    ...(operatorRoutingModels !== undefined ? { operatorRoutingModels: operatorRoutingModels as CalibrationModelSet["operatorRoutingModels"] } : {}),
    observationCount: nonNegativeInteger(modelSet.observationCount, "calibration artifact modelSet observationCount"),
    createdAt: timestamp(modelSet.createdAt, "calibration artifact modelSet createdAt")
  };
}

function parseProbabilityModel(key: string, value: unknown): CalibrationModel {
  const model = record(value, `calibration artifact model ${key}`);
  const id = requiredText(model.id, `calibration artifact model ${key} id`);
  const taskClass = requiredText(model.taskClass, `calibration artifact model ${key} taskClass`);
  if (!key.endsWith(`|${taskClass}`)) throw new Error(`calibration artifact model key ${key} does not end with its taskClass ${taskClass}`);
  if (!Array.isArray(model.bins) || model.bins.length < 2) throw new Error(`calibration artifact model ${key} requires at least two bins`);
  const bins = model.bins.map((rawBin, index) => {
    const bin = record(rawBin, `calibration artifact model ${key} bin ${index}`);
    const lower = unitInterval(bin.lower, `calibration artifact model ${key} bin ${index} lower`);
    const upper = unitInterval(bin.upper, `calibration artifact model ${key} bin ${index} upper`);
    if (upper <= lower) throw new Error(`calibration artifact model ${key} bin ${index} must have upper above lower`);
    return {
      lower,
      upper,
      confidence: unitInterval(bin.confidence, `calibration artifact model ${key} bin ${index} confidence`),
      empirical: unitInterval(bin.empirical, `calibration artifact model ${key} bin ${index} empirical`),
      count: nonNegativeInteger(bin.count, `calibration artifact model ${key} bin ${index} count`)
    };
  });
  // Bins tile [0, 1] contiguously: a gap or overlap means the artifact was truncated or hand-edited, and a
  // score falling in the gap would silently calibrate against the wrong bin.
  if (bins[0]!.lower !== 0 || bins[bins.length - 1]!.upper !== 1) throw new Error(`calibration artifact model ${key} bins must cover [0, 1]`);
  for (let index = 1; index < bins.length; index++) {
    if (Math.abs(bins[index]!.lower - bins[index - 1]!.upper) > 1e-9) throw new Error(`calibration artifact model ${key} bins must be contiguous at bin ${index}`);
  }
  return {
    id,
    taskClass,
    bins,
    ...(model.trainingLoss !== undefined ? { trainingLoss: finiteNumber(model.trainingLoss, `calibration artifact model ${key} trainingLoss`) } : {}),
    ...(model.metrics !== undefined ? { metrics: parseMetrics(model.metrics, key) } : {}),
    createdAt: timestamp(model.createdAt, `calibration artifact model ${key} createdAt`)
  };
}

function parseMetrics(value: unknown, key: string): NonNullable<CalibrationModel["metrics"]> {
  const metrics = record(value, `calibration artifact model ${key} metrics`);
  return {
    sampleCount: nonNegativeInteger(metrics.sampleCount, `calibration artifact model ${key} metrics sampleCount`),
    brier: unitInterval(metrics.brier, `calibration artifact model ${key} metrics brier`),
    nll: finiteNumber(metrics.nll, `calibration artifact model ${key} metrics nll`),
    ece: unitInterval(metrics.ece, `calibration artifact model ${key} metrics ece`)
  };
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as Record<string, unknown>;
}

function assertExactKeys(row: Record<string, unknown>, expected: readonly string[], label: string): void {
  const actual = Object.keys(row).sort();
  const required = [...expected].sort();
  if (actual.length !== required.length || actual.some((key, index) => key !== required[index])) {
    throw new Error(`${label} must contain exactly: ${required.join(", ")}`);
  }
}

function requiredText(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some(entry => typeof entry !== "string" || !entry)) throw new Error(`${label} must be an array of non-empty strings`);
  return [...value] as string[];
}

function unitInterval(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be a finite number within [0, 1]`);
  return value;
}

function finiteNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} must be a finite number`);
  return value;
}

function nonNegativeInteger(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error(`${label} must be a non-negative integer`);
  return value;
}

function timestamp(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error(`${label} must be a non-negative finite timestamp`);
  return Math.floor(value);
}
