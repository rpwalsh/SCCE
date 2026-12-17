// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { automaticWebAcquisitionEnabled, publicNetworkAcquisitionEnabled, DEFAULT_WEB_REQUESTS_PER_MINUTE } from "@scce/adapters-node";
import type { JsonValue, StorageStatusOptions, TurnDialogueBridge, TurnResult } from "@scce/kernel";
import { toJsonValue } from "@scce/kernel";
import type { RuntimeStartupReadinessSnapshot } from "./startup.js";
import { HttpError } from "./http-error.js";

/** Split from routes.ts (item 74): routes-compact. routes.ts is the facade; branch order and behavior unchanged. */
import { ApiContext, LoadedConfig } from "./routes-context.js";

export function publicConfig(config: LoadedConfig) {
  return {
    server: { url: config.server.url },
    database: { urlConfigured: Boolean(config.database.url) },
    runtime: {
      maxFileBytes: config.runtime.maxFileBytes,
      maxChunkBytes: config.runtime.maxChunkBytes,
      tools: Object.fromEntries(Object.entries(config.runtime.tools).map(([key, value]) => [key, Boolean(value)])),
      patchValidationProvider: config.runtime.patchValidation?.provider ?? "trusted-host"
    },
    connectors: connectorPublicConfig(config),
    security: {
      mentalHealthRails: config.security?.mentalHealthRails ?? true,
      redactPublicConfig: true,
      apiAuthConfigured: Boolean(config.security?.apiBearerToken || process.env.SCCE_API_BEARER_TOKEN)
    },
    policy: {
      allowMutation: config.policy.allowMutation,
      dryRunByDefault: config.policy.dryRunByDefault,
      maxNetworkRequests: config.policy.maxNetworkRequests,
      encryptSecretsAtRest: config.policy.encryptSecretsAtRest
    }
  };
}

export function connectorPublicConfig(config: LoadedConfig): JsonValue {
  return toJsonValue({
    web: {
      enabled: config.connectors.web?.enabled ?? false,
      searchProvider: config.connectors.web?.search?.provider ?? null,
      accessScope: config.connectors.web?.accessScope ?? "allowlist",
      runtimeAcquisition: automaticWebAcquisitionEnabled(config)
        ? "automatic"
        : config.connectors.web?.enabled === true && config.connectors.web.accessScope === "public-internet" && !publicNetworkAcquisitionEnabled()
          ? "disabled_explicitly"
          : "refused",
      maxRequestsPerTurn: Math.min(config.policy.maxNetworkRequests, config.connectors.web?.maxRequestsPerTurn ?? config.policy.maxNetworkRequests),
      requestsPerMinute: config.connectors.web?.requestsPerMinute ?? DEFAULT_WEB_REQUESTS_PER_MINUTE
    },
    outlook: { enabled: config.connectors.outlook?.enabled ?? false },
    youtube: { enabled: config.connectors.youtube?.enabled ?? false },
    telephone: { enabled: config.connectors.telephone?.enabled ?? false }
  });
}

/**
 * Default chat projection. The complete cognitive record remains available
 * through `?full=1`; sending it on every ordinary turn made a short answer
 * carry megabytes of working memory, candidate traces, and planner state.
 */
export function compactTurnResult(result: TurnResult): Record<string, unknown> {
  // Cost bound: chat payload size; the full evidence list remains available through ?full=1.
  const evidence = result.evidence.slice(0, 24).map(compactEvidenceSpan);
  return {
    episodeId: result.episodeId,
    answer: result.answer,
    epistemicForce: result.epistemicForce,
    ...(result.actionResults === undefined ? {} : { actionResults: result.actionResults }),
    responseView: { schema: "scce.turn_response.v1", detail: "receipt", fullQuery: "full=1" },
    realizationAvailability: result.realizationAvailability,
    withheld: result.withheld,
    ...(result.assistantForce === undefined ? {} : { assistantForce: result.assistantForce }),
    ...(result.requestedAuthority === undefined ? {} : { requestedAuthority: result.requestedAuthority }),
    ...(result.calibrationTaskClass === undefined ? {} : { calibrationTaskClass: result.calibrationTaskClass }),
    evidence,
    ...(result.evidence.length > evidence.length ? { evidenceTruncated: result.evidence.length - evidence.length } : {}),
    entailment: compactEntailment(result.entailment),
    proofCarryingAnswer: compactPca(result.proofCarryingAnswer),
    learningNeeds: result.learningNeeds.slice(0, 24).map(need => ({ needId: need.needId, subject: previewText(need.subject, 240), ...(need.detail ? { detail: previewText(need.detail, 240) } : {}) })),
    truthState: compactJson(result.truthState, 1),
    answerBasis: compactJson(result.answerBasis, 2),
    evidenceForce: result.evidenceForce,
    guardFlags: compactJson(result.guardFlags, 1),
    calibrationStatus: result.calibrationStatus,
    calibration: compactJson(result.calibration, 2),
    timing: compactJson(result.timing, 2),
    buildTest: result.buildTest,
    runtimeMotion: compactJson(result.runtimeMotion, 3),
    languageAcquisition: compactJson(result.languageAcquisition, 2),
    translation: compactJson(result.translation, 2),
    corrections: compactJson(result.corrections, 2),
    pface: compactJson(result.pface, 2),
    actionGraph: compactJson(result.actionGraph, 1),
    functionalCognition: compactJson(result.functionalCognition, 1),
    diagnostics: {
      selectedCandidate: compactJson(result.selectedCandidate, 1),
      judge: compactJson(result.judge, 1),
      answerRevision: compactJson(result.answerRevision, 1),
      runtimeCoherence: compactJson(result.runtimeCoherence, 1)
    },
    events: result.events.map(compactEvent)
  };
}

export function turnAnswerHasSpeech(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(String(text || ""));
}

export function compactTurnDialogue(dialogue: TurnDialogueBridge): JsonValue {
  return toJsonValue({
    schema: dialogue.schema,
    conversationId: dialogue.conversationId,
    turnId: dialogue.turnId,
    answerGraphHash: dialogue.answerGraphHash,
    pragmaticsId: dialogue.pragmatics.id,
    dialogueStateId: dialogue.pragmatics.state.turnId,
    policyDecisionId: dialogue.pragmatics.policyDecision.id,
    selectedActionIds: dialogue.pragmatics.policyDecision.selectedActionIds,
    selectedCandidateId: dialogue.pragmatics.selected.candidateId,
    selectedScore: dialogue.pragmatics.selected.score,
    ...(dialogue.selectionAudit !== undefined ? { selectionAudit: compactJson(dialogue.selectionAudit, 3) } : {}),
    streamPlan: dialogue.streamPlan,
    trace: compactJson(dialogue.trace, 2)
  });
}

export function compactEvidenceSpan(span: TurnResult["evidence"][number]): Record<string, unknown> {
  return {
    id: span.id,
    sourceId: span.sourceId,
    sourceVersionId: span.sourceVersionId,
    chunkId: span.chunkId,
    contentHash: span.contentHash,
    mediaType: span.mediaType,
    byteStart: span.byteStart,
    byteEnd: span.byteEnd,
    charStart: span.charStart,
    charEnd: span.charEnd,
    textPreview: previewText(span.textPreview || span.text, 420),
    languageHints: compactJson(span.languageHints, 1),
    scriptHints: compactJson(span.scriptHints, 1),
    trustVector: compactJson(span.trustVector, 1),
    provenance: compactJson(span.provenance, 1),
    features: span.features.slice(0, 16).map(feature => previewText(feature, 120)),
    status: span.status,
    alpha: span.alpha,
    observedAt: span.observedAt
  };
}

export function compactEntailment(entailment: TurnResult["entailment"]): Record<string, unknown> {
  return {
    claim: compactJson(entailment.claim, 1),
    verdict: entailment.verdict,
    semanticVerdict: entailment.semanticVerdict,
    truthState: compactJson(entailment.truthState, 1),
    force: entailment.force,
    support: entailment.support,
    contradiction: entailment.contradiction,
    faithfulnessLcb: entailment.faithfulnessLcb,
    confidence: compactJson(entailment.confidence, 1),
    sourceAssessment: compactJson(entailment.sourceAssessment, 1),
    scores: compactJson(entailment.scores, 1),
    proof: {
      id: entailment.proof.id,
      claimId: entailment.proof.claimId,
      verdict: entailment.proof.verdict,
      confidence: compactJson(entailment.proof.confidence, 3),
      proofGraph: {
        nodes: entailment.proof.proofGraph.nodes.slice(0, 32).map(node => ({
          id: node.id,
          kind: node.kind,
          label: previewText(node.label, 240),
          metadata: compactJson(node.metadata, 1)
        })),
        edges: entailment.proof.proofGraph.edges.slice(0, 48).map(edge => ({
          source: edge.source,
          target: edge.target,
          relation: edge.relation,
          weight: edge.weight,
          evidenceIds: edge.evidenceIds.slice(0, 16)
        }))
      },
      evidenceIds: entailment.proof.evidenceIds.slice(0, 32),
      transformIds: entailment.proof.transformIds.slice(0, 32),
      scores: compactJson(entailment.proof.scores, 2),
      validatorVersion: entailment.proof.validatorVersion,
      createdAt: entailment.proof.createdAt
    },
    evidenceIds: entailment.evidenceIds.slice(0, 32),
    boundaries: entailment.boundaries.slice(0, 32).map(value => previewText(value, 240)),
    obligations: entailment.obligations.slice(0, 16).map(row => compactJson(row, 1)),
    mappings: entailment.mappings.slice(0, 16).map(row => compactJson(row, 1)),
    transforms: entailment.transforms.slice(0, 16).map(row => compactJson(row, 1)),
    counterexamples: entailment.counterexamples.slice(0, 8).map(row => compactJson(row, 1)),
    missing: entailment.missing.slice(0, 8).map(row => compactJson(row, 1))
  };
}

export const PUBLIC_TURN_OUTCOME_EVENTS: ReadonlySet<string> = new Set([
  "CapabilityPlanned", "CapabilityInvoked", "CapabilitySucceeded", "CapabilityFailed",
  "ActionCommitted", "ActionRolledBack", "ExecutiveCapabilityDispatched", "FailureObserved",
  "SourceEmitted", "ProgramRepaired", "ProceduralSkillExecuted"
]);

/** Execution outcome receipts stay exact; cognitive event payloads remain explicit summaries. */
export function compactEvent(event: TurnResult["events"][number]): Record<string, unknown> {
  if (PUBLIC_TURN_OUTCOME_EVENTS.has(String(event.typeId))) return { ...event };
  return {
    ...event,
    payloadView: "summary",
    // Depth 1 keeps every scalar payload field; nesting is the cost bound, not the event count.
    payload: compactJson(event.payload, 1)
  };
}

export function compactPca(value: unknown): unknown {
  if (!isRecord(value)) return value;
  const audit = isRecord(value.audit) ? value.audit : value;
  return compactJson(audit, 3);
}

export function compactJson(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return previewText(value, 500);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    const out = value.slice(0, 48).map(item => compactJson(item, depth - 1));
    if (value.length > out.length) out.push({ truncated: value.length - out.length });
    return out;
  }
  if (!isRecord(value)) return String(value);
  if (depth <= 0) return compactRecordSummary(value);
  const entries = Object.entries(value).slice(0, 64);
  const out: Record<string, unknown> = {};
  for (const [key, item] of entries) out[key] = compactJson(item, depth - 1);
  const remaining = Object.keys(value).length - entries.length;
  if (remaining > 0) out.truncatedKeys = remaining;
  return out;
}

export function compactRecordSummary(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ["schema", "source", "id", "force", "verdict", "support", "contradiction", "grounding", "supportedSentences", "totalSentences"]) {
    if (value[key] !== undefined) out[key] = value[key];
  }
  const keys = Object.keys(value);
  out.keys = keys.slice(0, 16);
  if (keys.length > 16) out.truncatedKeys = keys.length - 16;
  return out;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function optionalStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === "string" && item.trim()).map(item => item.trim()) : [];
}

export function uniqueServerStrings(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/**
 * Warmup is satisfied for readiness purposes when it actually finished
 * ("ready") or was deliberately turned off ("disabled" via
 * SCCE_STARTUP_WARMUP=0) â€” a disabled warmup is an operator choice, not an
 * outstanding failure, and must not permanently block /api/ready. "pending",
 * "running", and "failed" still block: warmup is enabled but not yet done.
 */
export function warmupSatisfied(warmup: RuntimeStartupReadinessSnapshot): boolean {
  return warmup.phase === "ready" || warmup.phase === "disabled";
}

export const postgresStatusInFlightByRuntime = new WeakMap<ApiContext["runtime"], Map<string, Promise<JsonValue>>>();

export function postgresStatusOptions(url: URL): StorageStatusOptions {
  if (url.searchParams.getAll("detail").length > 1 || url.searchParams.getAll("population").length > 1) throw new HttpError(400, "ambiguous status detail");
  const detail = url.searchParams.get("detail") ?? "readiness";
  const population = url.searchParams.get("population") ?? undefined;
  if (detail !== "readiness" && detail !== "population" && detail !== "exact") throw new HttpError(400, "invalid status detail");
  if ((population !== undefined && population !== "launch" && population !== "questions")
    || (population !== undefined && detail !== "population")) throw new HttpError(400, "invalid population detail");
  return { detail, ...(detail === "population" ? { population: population ?? "launch" } : {}) };
}

export function loadPostgresStatus(runtime: ApiContext["runtime"], options: StorageStatusOptions = { detail: "readiness" }): Promise<JsonValue> {
  const key = options.detail === "population" ? `population:${options.population ?? "launch"}` : options.detail ?? "readiness";
  let pending = postgresStatusInFlightByRuntime.get(runtime);
  if (!pending) { pending = new Map(); postgresStatusInFlightByRuntime.set(runtime, pending); }
  const active = pending;
  const existing = pending.get(key);
  if (existing) return existing;
  const load = (runtime.storage.status ? runtime.storage.status(options)
    : options.detail === "readiness" ? Promise.all([runtime.storage.verify(), runtime.storage.brainImports?.active() ?? Promise.resolve({ activeImportRunIds: [] })])
      .then(([verify, activeBrain]) => ({ ...verify, schema: "scce.postgres.status.v1", detail: "readiness", connected: true,
        countSemantics: "postgres_schema_readiness", activeBrain } as JsonValue))
      : Promise.resolve({ ok: false, detail: options.detail ?? "readiness", countSemantics: "unavailable", errors: ["storage status inspection unavailable"] } as JsonValue))
    .finally(() => { active.delete(key); if (!active.size) postgresStatusInFlightByRuntime.delete(runtime); });
  pending.set(key, load);
  return load;
}

/** Startup uses the same current metadata check as ordinary readiness. */
export async function primePostgresStatus(runtime: ApiContext["runtime"]): Promise<void> {
  await loadPostgresStatus(runtime, { detail: "readiness" });
}

export function hasRequestedPostgresDetail(value: unknown, options: StorageStatusOptions): boolean {
  if (!isRecord(value) || value.schema !== "scce.postgres.status.v1" || value.connected !== true || value.detail !== options.detail) return false;
  if (options.detail === "readiness") return value.countSemantics === "postgres_schema_readiness";
  if (options.detail === "exact") return hasExactPostgresCounts(value);
  return value.countSemantics === "postgres_bounded_population" && value.population === options.population && isRecord(value.tablePopulation);
}

export function healthOk(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.ok === true) return true;
  const verify = value.verify;
  return isRecord(verify) && verify.ok === true;
}

export function hasExactPostgresCounts(value: unknown): boolean {
  if (!isRecord(value) || value.countSemantics !== "postgres_exact_table_counts") return false;
  return isRecord(value.tableCounts);
}

export function requireFields(value: unknown, fields: string[]): Record<string, unknown> {
  if (!isRecord(value)) throw new HttpError(400, "request body must be an object");
  for (const field of fields) if (value[field] === undefined || value[field] === null || value[field] === "") throw new HttpError(400, `missing required field: ${field}`);
  return value;
}

export function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(item => String(item)).filter(Boolean);
  if (typeof value === "string") return splitContactList(value).map(item => item.trim()).filter(Boolean);
  throw new HttpError(400, "expected string array");
}

export function previewText(value: string, maxChars = 600): string {
  return value.length <= maxChars ? value : `${value.slice(0, maxChars)}...`;
}

export function splitContactList(value: string): string[] {
  const out: string[] = [];
  let current = "";
  for (const char of value) {
    if (char === ";" || char === ",") {
      out.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  out.push(current);
  return out;
}

