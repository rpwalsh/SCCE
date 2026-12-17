// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { type WorkspaceRuntimeOptions } from "@scce/adapters-node";
import type { CausalAnalysisRequest, CausalDiscoveryRequest, CausalAssumptionDag, CausalAssumptionEdge, CausalObservation, IdentificationDesign, IngestInput, InspectionTarget, JsonValue, NodeId, SourceAdmissionContext, SourceTrust, TrainInput } from "@scce/kernel";
import { CAUSAL_ANALYSIS_REQUEST_SCHEMA, CAUSAL_DISCOVERY_REQUEST_SCHEMA } from "@scce/kernel";
import { HttpError } from "./http-error.js";

/** Split from routes.ts (item 74): routes-validate. routes.ts is the facade; branch order and behavior unchanged. */
import { isRecord } from "./routes-compact.js";
import { validatePolicyPatch, validatePromotion } from "./routes-turn.js";

export function validateIngest(value: unknown): IngestInput {
  if (!isRecord(value)) throw new HttpError(400, "ingest body must be an object");
  const input: IngestInput = {
    sourceAdmission: validateSourceAdmissionContext(value.sourceAdmission),
    sourceTrust: validateSourceTrust(value.sourceTrust)
  };
  if (value.path !== undefined) input.path = boundedString(value.path, "path", 4096);
  if (value.uri !== undefined) input.uri = boundedString(value.uri, "uri", 4096);
  if (value.namespace !== undefined) input.namespace = boundedString(value.namespace, "namespace", 256);
  if (value.mediaType !== undefined) input.mediaType = boundedString(value.mediaType, "mediaType", 256);
  if (value.content !== undefined) input.content = boundedString(value.content, "content", 8 * 1024 * 1024);
  if (value.metadata !== undefined) input.metadata = validateJsonValue(value.metadata, "metadata");
  if (!input.path && !input.uri && input.content === undefined) throw new HttpError(400, "ingest requires path, uri, or content");
  return input;
}

export function validateCodebaseIngest(value: unknown): IngestInput {
  if (!isRecord(value) || typeof value.path !== "string" || !value.path.trim()) throw new HttpError(400, "codebase ingest requires { path }");
  return {
    path: value.path,
    sourceAdmission: {
      sourceClass: "owner_local",
      intendedUse: "direct_evidence",
      promotionAuthority: "owner"
    },
    sourceTrust: {
      identity: 1,
      integrity: 1,
      parserReliability: 0.94,
      directness: 1,
      authority: 1,
      freshness: 0.98,
      independenceGroup: "owner-local-codebase",
      accessScope: "owner_private",
      licenseStatus: "owner_authorized"
    },
    metadata: { ...(isRecord(value.metadata) ? value.metadata as Record<string, JsonValue> : {}), sourceKind: "developer_intelligence", ingestionLane: "codebase" }
  };
}

export function validateSourceAdmissionContext(value: unknown): SourceAdmissionContext {
  if (!isRecord(value)) throw new HttpError(400, "ingest requires sourceAdmission");
  const sourceClass = value.sourceClass;
  const intendedUse = value.intendedUse;
  const promotionAuthority = value.promotionAuthority;
  if (!["owner_local", "trusted_corpus", "connector_private", "runtime_web", "generated"].includes(String(sourceClass))) {
    throw new HttpError(400, "sourceAdmission.sourceClass is invalid");
  }
  if (!["direct_evidence", "learned_prior", "language_only", "quarantine_only"].includes(String(intendedUse))) {
    throw new HttpError(400, "sourceAdmission.intendedUse is invalid");
  }
  if (!["automatic", "training", "owner", "review"].includes(String(promotionAuthority))) {
    throw new HttpError(400, "sourceAdmission.promotionAuthority is invalid");
  }
  return {
    sourceClass: sourceClass as SourceAdmissionContext["sourceClass"],
    intendedUse: intendedUse as SourceAdmissionContext["intendedUse"],
    promotionAuthority: promotionAuthority as SourceAdmissionContext["promotionAuthority"]
  };
}

export function validateSourceTrust(value: unknown): SourceTrust {
  if (!isRecord(value)) throw new HttpError(400, "ingest requires sourceTrust");
  const dimensions = ["identity", "integrity", "parserReliability", "directness", "authority", "freshness"] as const;
  for (const dimension of dimensions) {
    const score = value[dimension];
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1) {
      throw new HttpError(400, `sourceTrust.${dimension} must be a finite number in [0,1]`);
    }
  }
  const independenceGroup = boundedString(value.independenceGroup, "sourceTrust.independenceGroup", 512);
  const accessScope = boundedString(value.accessScope, "sourceTrust.accessScope", 128);
  const licenseStatus = boundedString(value.licenseStatus, "sourceTrust.licenseStatus", 128);
  return {
    identity: value.identity as number,
    integrity: value.integrity as number,
    parserReliability: value.parserReliability as number,
    directness: value.directness as number,
    authority: value.authority as number,
    freshness: value.freshness as number,
    independenceGroup,
    accessScope,
    licenseStatus
  };
}

export function workspaceOptions(value: Record<string, unknown>): WorkspaceRuntimeOptions {
  return {
    maxFiles: finiteOption(value.maxFiles, 1),
    maxFileBytes: finiteOption(value.maxFileBytes, 1024),
    maxDepth: finiteOption(value.maxDepth, 0),
    maxDocumentBytes: finiteOption(value.maxDocumentBytes, 4096),
    includeUnsupported: typeof value.includeUnsupported === "boolean" ? value.includeUnsupported : undefined,
    conversationId: typeof value.conversationId === "string" ? value.conversationId : undefined,
    targetLanguage: typeof value.targetLanguage === "string" ? value.targetLanguage : undefined,
    useKernelAnswer: typeof value.useKernelAnswer === "boolean" ? value.useKernelAnswer : undefined
  };
}

export function workspaceOptionsFromUrl(url: URL): WorkspaceRuntimeOptions {
  return {
    maxFiles: numberParam(url, "maxFiles"),
    maxFileBytes: numberParam(url, "maxFileBytes"),
    maxDepth: numberParam(url, "maxDepth"),
    maxDocumentBytes: numberParam(url, "maxDocumentBytes"),
    includeUnsupported: url.searchParams.has("includeUnsupported") ? url.searchParams.get("includeUnsupported") !== "false" : undefined,
    conversationId: url.searchParams.get("conversationId") ?? undefined,
    targetLanguage: url.searchParams.get("targetLanguage") ?? undefined,
    useKernelAnswer: url.searchParams.has("useKernelAnswer") ? url.searchParams.get("useKernelAnswer") !== "false" : undefined
  };
}

export function finiteOption(value: unknown, min: number): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.max(min, number) : undefined;
}

export function numberParam(url: URL, key: string, fallback?: number): number | undefined {
  const raw = url.searchParams.get(key);
  if (raw === null) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function validateTrain(value: unknown): TrainInput {
  if (!isRecord(value) || !isRecord(value.config)) throw new HttpError(400, "train requires { config }");
  const config = value.config;
  return {
    config: {
      learningGoals: config.learningGoals === undefined ? undefined : boundedStringArray(config.learningGoals, "config.learningGoals", 64, 512),
      programPatterns: config.programPatterns === undefined ? undefined : boundedJsonArray(config.programPatterns, "config.programPatterns", 128),
      promotion: config.promotion === undefined ? undefined : validatePromotion(config.promotion),
      policy: config.policy === undefined ? undefined : validatePolicyPatch(config.policy),
      metadata: config.metadata === undefined ? undefined : validateJsonValue(config.metadata, "config.metadata")
    }
  };
}

/**
 * The typed, non-conversational entry point for identified causal
 * inference (per the production-integration plan: never inferred from
 * chat text). Business-rule rejection (missing adjustment, insufficient
 * observations, failed positivity, etc.) is the engine's own job and comes
 * back as a transparent `{status: "rejected", audit: {reasons}}` result,
 * not an HTTP error -- this validator only enforces that the request is
 * well-typed enough to reach the engine at all, and that every assumption
 * field is an explicit `true` attestation from the caller, never injected
 * on their behalf.
 */
/** Bounded like the analysis validator beside it: a discovery request is caller-supplied data, so it is checked, not trusted. */
export function validateCausalDiscoveryRequest(value: unknown): CausalDiscoveryRequest {
  if (!isRecord(value)) throw new HttpError(400, "causal discovery request must be an object");
  if (value.schema !== CAUSAL_DISCOVERY_REQUEST_SCHEMA) {
    throw new HttpError(400, `schema must be "${CAUSAL_DISCOVERY_REQUEST_SCHEMA}"`);
  }
  if (!Array.isArray(value.series) || !value.series.length) throw new HttpError(400, "series must be a non-empty array");
  if (value.series.length > 256) throw new HttpError(400, "series may contain at most 256 entries");
  const series = value.series.map((raw, index) => {
    if (!isRecord(raw)) throw new HttpError(400, `series[${index}] must be an object`);
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!id) throw new HttpError(400, `series[${index}].id must be a non-empty string`);
    if (!Array.isArray(raw.values)) throw new HttpError(400, `series[${index}].values must be an array`);
    if (raw.values.length > 100_000) throw new HttpError(400, `series[${index}].values may contain at most 100000 points`);
    const values = raw.values.map((point, at) => {
      if (typeof point !== "number" || !Number.isFinite(point)) throw new HttpError(400, `series[${index}].values[${at}] must be a finite number`);
      return point;
    });
    return { id, values };
  });
  return {
    schema: CAUSAL_DISCOVERY_REQUEST_SCHEMA,
    series,
    ...(value.maxLag === undefined ? {} : { maxLag: boundedNumber(value.maxLag, "maxLag", 1, 64) }),
    ...(value.fdrQ === undefined ? {} : { fdrQ: boundedNumber(value.fdrQ, "fdrQ", 0, 1) }),
    ...(value.minSamples === undefined ? {} : { minSamples: boundedNumber(value.minSamples, "minSamples", 2, 100_000) }),
    ...(value.transferEntropyBins === undefined ? {} : { transferEntropyBins: boundedNumber(value.transferEntropyBins, "transferEntropyBins", 2, 64) })
  };
}

export function validateCausalAnalysisRequest(value: unknown): CausalAnalysisRequest {
  if (!isRecord(value)) throw new HttpError(400, "causal analysis request must be an object");
  if (value.schema !== CAUSAL_ANALYSIS_REQUEST_SCHEMA) {
    throw new HttpError(400, `schema must be "${CAUSAL_ANALYSIS_REQUEST_SCHEMA}"`);
  }
  if (!Array.isArray(value.observations)) throw new HttpError(400, "observations must be an array");
  if (value.observations.length > 100_000) throw new HttpError(400, "observations may contain at most 100000 items");
  const observations = value.observations.map((raw, index) => validateCausalObservation(raw, `observations[${index}]`));
  const design = value.design === undefined ? undefined : validateIdentificationDesign(value.design);
  const targetRiskCoverage = boundedNumber(value.targetRiskCoverage, "targetRiskCoverage", 0, 1);
  return {
    schema: CAUSAL_ANALYSIS_REQUEST_SCHEMA,
    observations,
    ...(design ? { design } : {}),
    targetRiskCoverage
  };
}

export function validateCausalObservation(value: unknown, label: string): CausalObservation {
  if (!isRecord(value)) throw new HttpError(400, `${label} must be an object`);
  const id = boundedString(value.id, `${label}.id`, 256);
  if (!isRecord(value.values)) throw new HttpError(400, `${label}.values must be an object`);
  const values: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value.values)) {
    values[key] = boundedNumber(raw, `${label}.values.${key}`, -1e12, 1e12);
  }
  const evidenceIds = boundedStringArray(value.evidenceIds, `${label}.evidenceIds`, 64, 256);
  return { id, values, evidenceIds };
}

export function validateIdentificationDesign(value: unknown): IdentificationDesign {
  if (!isRecord(value)) throw new HttpError(400, "design must be an object");
  const treatment = boundedString(value.treatment, "design.treatment", 256) as NodeId;
  const outcome = boundedString(value.outcome, "design.outcome", 256) as NodeId;
  if (value.kind === "backdoor_adjustment") {
    return {
      kind: "backdoor_adjustment",
      treatment,
      outcome,
      adjustmentSet: boundedStringArray(value.adjustmentSet, "design.adjustmentSet", 64, 256) as NodeId[],
      dag: validateCausalAssumptionDag(value.dag),
      assumptions: {
        consistency: requireAssumptionTrue(value, "consistency"),
        noInterference: requireAssumptionTrue(value, "noInterference"),
        noUnmeasuredConfoundingGivenAdjustment: requireAssumptionTrue(value, "noUnmeasuredConfoundingGivenAdjustment"),
        temporalOrderEstablished: requireAssumptionTrue(value, "temporalOrderEstablished"),
        positivityExpected: requireAssumptionTrue(value, "positivityExpected")
      }
    };
  }
  if (value.kind === "randomized_intervention") {
    return {
      kind: "randomized_intervention",
      treatment,
      outcome,
      assignmentMechanismId: boundedString(value.assignmentMechanismId, "design.assignmentMechanismId", 256),
      assignmentEvidenceIds: boundedStringArray(value.assignmentEvidenceIds, "design.assignmentEvidenceIds", 64, 256),
      assumptions: {
        randomizedAssignment: requireAssumptionTrue(value, "randomizedAssignment"),
        consistency: requireAssumptionTrue(value, "consistency"),
        noInterference: requireAssumptionTrue(value, "noInterference"),
        outcomeObservedAfterAssignment: requireAssumptionTrue(value, "outcomeObservedAfterAssignment")
      }
    };
  }
  throw new HttpError(400, `design.kind must be "backdoor_adjustment" or "randomized_intervention"`);
}

export function requireAssumptionTrue(design: Record<string, unknown>, key: string): true {
  const assumptions = isRecord(design.assumptions) ? design.assumptions : {};
  if (assumptions[key] !== true) {
    throw new HttpError(400, `design.assumptions.${key} must be explicitly asserted as true -- it is never inferred`);
  }
  return true;
}

export function validateCausalAssumptionDag(value: unknown): CausalAssumptionDag {
  if (!isRecord(value)) throw new HttpError(400, "design.dag must be an object");
  const assumptionSetId = boundedString(value.assumptionSetId, "design.dag.assumptionSetId", 256);
  if (!Array.isArray(value.nodes)) throw new HttpError(400, "design.dag.nodes must be an array");
  if (value.nodes.length > 4096) throw new HttpError(400, "design.dag.nodes may contain at most 4096 items");
  const nodes = value.nodes.map((node, index) => boundedString(node, `design.dag.nodes[${index}]`, 256)) as NodeId[];
  if (!Array.isArray(value.edges)) throw new HttpError(400, "design.dag.edges must be an array");
  if (value.edges.length > 8192) throw new HttpError(400, "design.dag.edges may contain at most 8192 items");
  const edges = value.edges.map((raw, index) => validateCausalAssumptionEdge(raw, `design.dag.edges[${index}]`));
  const evidenceIds = boundedStringArray(value.evidenceIds, "design.dag.evidenceIds", 64, 256);
  return { kind: "causal_assumption_dag", assumptionSetId, nodes, edges, evidenceIds };
}

export function validateCausalAssumptionEdge(value: unknown, label: string): CausalAssumptionEdge {
  if (!isRecord(value)) throw new HttpError(400, `${label} must be an object`);
  return {
    id: boundedString(value.id, `${label}.id`, 256),
    cause: boundedString(value.cause, `${label}.cause`, 256) as NodeId,
    effect: boundedString(value.effect, `${label}.effect`, 256) as NodeId,
    evidenceIds: boundedStringArray(value.evidenceIds, `${label}.evidenceIds`, 64, 256)
  };
}

export function operationKeys(value: unknown): readonly string[] {
  if (!isRecord(value)) throw new HttpError(400, "patch operation must be an object");
  if (value.kind === "create" || value.kind === "replace") return ["kind", "path", "beforeContentHash", "afterContentHash", "content"];
  if (value.kind === "delete") return ["kind", "path", "beforeContentHash", "afterContentHash"];
  return ["kind", "path", "beforeContentHash", "afterContentHash"];
}

export function exactRecord(value: unknown, label: string, keys: readonly string[]): Record<string, unknown> {
  if (!isRecord(value)) throw new HttpError(400, `${label} must be an object`);
  const expected = new Set(keys);
  const actual = Object.keys(value);
  const unexpected = actual.filter(key => !expected.has(key));
  const missing = keys.filter(key => !(key in value));
  if (unexpected.length || missing.length) {
    throw new HttpError(400, `${label} fields are invalid${unexpected.length ? `; unexpected: ${unexpected.join(",")}` : ""}${missing.length ? `; missing: ${missing.join(",")}` : ""}`);
  }
  return value;
}

export function exactRecordWithOptional(value: unknown, label: string, requiredKeys: readonly string[], optionalKeys: readonly string[]): Record<string, unknown> {
  if (!isRecord(value)) throw new HttpError(400, `${label} must be an object`);
  const expected = new Set([...requiredKeys, ...optionalKeys]);
  const actual = Object.keys(value);
  const unexpected = actual.filter(key => !expected.has(key));
  const missing = requiredKeys.filter(key => !(key in value));
  if (unexpected.length || missing.length) {
    throw new HttpError(400, `${label} fields are invalid${unexpected.length ? `; unexpected: ${unexpected.join(",")}` : ""}${missing.length ? `; missing: ${missing.join(",")}` : ""}`);
  }
  return value;
}

export function boundedString(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string") throw new HttpError(400, `${label} must be a string`);
  const clean = label.endsWith("content") ? value : value.trim();
  if (!clean.length && !label.endsWith("content")) throw new HttpError(400, `${label} must be non-empty`);
  if ([...clean].length > maxLength) throw new HttpError(400, `${label} exceeds ${maxLength} characters`);
  return clean;
}

export function boundedStringArray(value: unknown, label: string, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) throw new HttpError(400, `${label} must be an array`);
  if (value.length > maxItems) throw new HttpError(400, `${label} may contain at most ${maxItems} items`);
  return value.map((item, index) => boundedString(item, `${label}[${index}]`, maxLength));
}

export function boundedJsonArray(value: unknown, label: string, maxItems: number): JsonValue[] {
  if (!Array.isArray(value)) throw new HttpError(400, `${label} must be an array`);
  if (value.length > maxItems) throw new HttpError(400, `${label} may contain at most ${maxItems} items`);
  return value.map((item, index) => validateJsonValue(item, `${label}[${index}]`));
}

export function boundedNumber(value: unknown, label: string, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new HttpError(400, `${label} must be a finite number from ${min} through ${max}`);
  return parsed;
}

export function boundedBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new HttpError(400, `${label} must be a boolean`);
  return value;
}

export function validateJsonValue(value: unknown, label: string, depth = 0): JsonValue {
  if (depth > 8) throw new HttpError(400, `${label} is nested too deeply`);
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new HttpError(400, `${label} must be finite`);
    return value;
  }
  if (typeof value === "string") {
    if ([...value].length > 20000) throw new HttpError(400, `${label} string exceeds 20000 characters`);
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 256) throw new HttpError(400, `${label} array may contain at most 256 items`);
    return value.map((item, index) => validateJsonValue(item, `${label}[${index}]`, depth + 1));
  }
  if (isRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length > 256) throw new HttpError(400, `${label} object may contain at most 256 keys`);
    const out: Record<string, JsonValue> = {};
    for (const [key, item] of entries) {
      if (!key || key.length > 256) throw new HttpError(400, `${label} contains an invalid key`);
      out[key] = validateJsonValue(item, `${label}.${key}`, depth + 1);
    }
    return out;
  }
  throw new HttpError(400, `${label} must be JSON-compatible`);
}

export function parseInspect(value: string): InspectionTarget {
  if (value === "last" || value === "graph" || value === "ingestion" || value === "codebase" || value === "model" || value === "self" || value === "snapshot" || value === "proofs" || value === "brain" || value === "language" || value === "graph-priors" || value === "language-memory" || value === "localization" || value === "corrections" || value === "math-spine") return value;
  return { kind: "episode", episodeId: value as never };
}

