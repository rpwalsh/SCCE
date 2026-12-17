// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { SourceLearningApplication as SharedSourceLearningApplication } from "@scce/kernel";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { prepareWorkspaceCodeCommand, runWorkspaceCodeCommand, createWorkspaceRuntime, trustedHostPatchValidationProvider, applySetting, settingsView, listLocalModels, downloadModel, removeLocalModel, formatBytes } from "@scce/adapters-node";
import type { JsonValue } from "@scce/kernel";
import { curriculumItemFromPlan, learningConsentInput, listHeldSources, reviewHeldSource, canonicalStringify, createClock, createEventFactory, createHasher, createIdFactory, toJsonValue } from "@scce/kernel";
import { turnTaskRegistryFor } from "./turn-task-registry.js";
import { registerWorkspaceActionPolicy, registeredWorkspaceActionPolicies, type WorkspaceActionPolicy } from "@scce/adapters-node";
import { compactWorkspaceIngestResult } from "./ingestion-response.js";
import { ApplicationError, TurnApplication } from "./turn-application.js";
import { createLocalGraphqlHandler, type LocalGraphqlHandler, type OperationDocuments } from "./graphql-transport.js";
import type { VscodeApplication } from "./graphql-schema.js";
import { SourceApplication } from "./source-application.js";
import { ROUTES } from "./route-manifest.js";
import { HttpError } from "./http-error.js";

/** Split from routes.ts (item 74): routes-vscode. routes.ts is the facade; branch order and behavior unchanged. */
import { hasExactPostgresCounts, hasRequestedPostgresDetail, healthOk, isRecord, loadPostgresStatus, warmupSatisfied } from "./routes-compact.js";
import { ApiContext } from "./routes-context.js";
import { approved, domainHttpError, isModelId, modelDirectoryForConfig } from "./routes-http.js";
import { executeApplicationTurn, invalidateHydratedRuntimeReadiness, rememberHydratedRuntimeMarker } from "./routes-turn.js";
import { boundedNumber, boundedString, exactRecord, exactRecordWithOptional } from "./routes-validate.js";
import { executeWorkspacePatchApiRequest, parseWorkspaceCodingPatchPlanRequest, parseWorkspacePatchRequest, planWorkspaceCodingPatchApiRequest, resolveWorkspacePatchValidationPolicy, strictInteger, workspacePatchValidationApprovalBinding } from "./routes-workspace-patch.js";

export const localGraphqlHandlers = new WeakMap<object, Promise<LocalGraphqlHandler>>();
export function localGraphqlHandler(context: ApiContext): Promise<LocalGraphqlHandler> {
  const key = context.runtime;
  let handler = localGraphqlHandlers.get(key);
  if (!handler) {
    handler = (async () => {
      const documents = JSON.parse(await readFile(new URL("../operations.json", import.meta.url), "utf8")) as OperationDocuments;
      const database = new URL(context.config.database.url);
      const scope = createHash("sha256").update(JSON.stringify([database.hostname, database.port, database.pathname, context.config.database.schema])).digest("hex");
      const turns = new TurnApplication({ scope, registry: turnTaskRegistryFor(context.runtime.storage),
        async execute(input, control) {
          try {
            const response = await executeApplicationTurn(context, input, {
              startedMonotonicMs: performance.now(), turnExecution: control
            });
            return { status: response.status, value: JSON.parse(response.body) as JsonValue };
          } catch (error) { throw domainHttpError(error); }
        }
      });
      return createLocalGraphqlHandler({ scope, generation: randomUUID(), turns,
        sources: new SourceApplication(context.runtime.storage, createNativeSourceLearningApplication(context)),
        vscode: createVscodeApplication(context),
        storage: context.runtime.storage, async readiness() {
          const warmup = context.startupReadiness.snapshot();
          if (!warmupSatisfied(warmup)) return { phase: warmup.phase, ok: false };
          const status = await loadPostgresStatus(context.runtime);
          return { phase: warmup.phase, ok: healthOk(status) && hasRequestedPostgresDetail(status, { detail: "readiness" }) && rememberHydratedRuntimeMarker(context, status) };
        } }, documents);
    })();
    localGraphqlHandlers.set(key, handler);
    void handler.catch(() => { localGraphqlHandlers.delete(key); });
  }
  return handler;
}

/** Native adapter for the shared command; cognition remains in canonical kernel ingestion. */
export function createNativeSourceLearningApplication(context: ApiContext): SharedSourceLearningApplication {
  return new SharedSourceLearningApplication({
    async learnSource(command) {
      const result = await context.runtime.kernel.ingest({
        uri: command.canonicalUri,
        namespace: command.namespace,
        content: command.sourceBytes,
        mediaType: command.mediaType,
        sourceAdmission: { sourceClass: "owner_local", intendedUse: "direct_evidence", promotionAuthority: "owner" },
        sourceTrust: {
          identity: 1, integrity: 1, parserReliability: 1, directness: 1, authority: 0.5, freshness: 1,
          independenceGroup: `owner:${command.namespace}`, accessScope: "owner_private", licenseStatus: "owner_authorized"
        },
        metadata: toJsonValue({
          ...(command.title ? { title: command.title } : {}),
          ...(command.observedAt === undefined ? {} : { transportObservedAt: command.observedAt }),
          ingestionLane: "local_graphql_source_learning"
        })
      });
      const evidenceId = result.promotedEvidenceIds?.[0];
      if (!evidenceId) throw new ApplicationError("UNAVAILABLE", "canonical ingestion produced no promoted evidence");
      const span = (await context.runtime.storage.evidence.getEvidenceBatch([evidenceId]))
        .find(candidate => String(candidate.id) === String(evidenceId));
      if (!span) throw new ApplicationError("UNAVAILABLE", "canonical ingestion evidence could not be restored");
      const source = await context.runtime.storage.evidence.sourceVersionById?.(span.sourceVersionId);
      if (!source) throw new ApplicationError("UNAVAILABLE", "canonical ingestion source version could not be restored");
      const learned = result.events.find(event => event.typeId === "LanguagePatternLearned"
        && isRecord(event.payload) && typeof event.payload.profileId === "string");
      const languageProfileId = learned && isRecord(learned.payload) && typeof learned.payload.profileId === "string"
        ? learned.payload.profileId : undefined;
      if (!languageProfileId) throw new ApplicationError("UNAVAILABLE", "canonical ingestion produced no language profile");
      return { source, evidenceId: String(evidenceId), languageProfileId };
    }
  });
}

/** Application boundary shared by registered GraphQL operations; it never receives an HTTP request or route. */
export function createVscodeApplication(context: ApiContext): VscodeApplication {
  const executions = new Map<string, { name: string; digest: string; result: Promise<unknown> }>();
  const command = <T>(name: string, operationId: string, input: Record<string, unknown>, execute: () => Promise<T>): Promise<T> => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(operationId)) {
      throw new HttpError(400, "operationId must be a UUIDv4 generated once for this command");
    }
    const digest = createHash("sha256").update(canonicalStringify(toJsonValue([name, input]))).digest("hex");
    const prior = executions.get(operationId);
    if (prior) {
      if (prior.name !== name || prior.digest !== digest) throw new HttpError(409, "operationId is already bound to another command");
      return prior.result as Promise<T>;
    }
    if (executions.size >= 1024) throw new HttpError(429, "local command idempotency registry is full; restart the local host before issuing more commands");
    invalidateHydratedRuntimeReadiness(context);
    const result = execute();
    executions.set(operationId, { name, digest, result });
    return result;
  };
  return {
    ready: () => queryVscodeReady(context),
    projectSummary: path => queryVscodeProjectSummary(context, path),
    workspaceStatus: () => queryVscodeWorkspaceStatus(context),
    learningCurriculum: () => queryVscodeLearningCurriculum(context),
    heldSources: first => queryVscodeHeldSources(context, first),
    settings: () => queryVscodeSettings(context),
    models: () => queryVscodeModels(context),
    codeValidationPolicies: () => queryVscodeCodeValidationPolicies(context),
    workspaceInitialize: (operationId, path) => command("vscodeWorkspaceInitialize", operationId, { path }, () => executeVscodeWorkspaceInitialize(context, path)),
    registerWorkspaceActionPolicy: (operationId, input) => command("registerWorkspaceActionPolicy", operationId, input,
      () => executeWorkspaceActionPolicyRegistration(context, input)),
    workspaceIngest: (operationId, path) => command("vscodeWorkspaceIngest", operationId, { path }, () => executeVscodeWorkspaceIngest(context, path)),
    workspaceAsk: (operationId, path, question) => command("vscodeWorkspaceAsk", operationId, { path, question }, () => executeVscodeWorkspaceAsk(context, path, question)),
    workspaceCodingPatchPlan: (operationId, value) => command("vscodeWorkspaceCodingPatchPlan", operationId, { value }, () => executeVscodeWorkspaceCodingPatchPlan(context, value)),
    workspacePatch: (operationId, value) => command("vscodeWorkspacePatch", operationId, { value }, () => executeVscodeWorkspacePatch(context, value)),
    learningPursue: (operationId, planId) => command("vscodeLearningPursue", operationId, { planId }, () => executeVscodeLearningPursue(context, planId)),
    reviewHeldSource: (operationId, id, decision) => command("vscodeReviewHeldSource", operationId, { id, decision }, () => executeVscodeReviewHeldSource(context, id, decision)),
    approvePlan: (operationId, planId) => command("vscodeApprovePlan", operationId, { planId }, () => executeVscodeApprovePlan(context, planId)),
    rejectPlan: (operationId, planId) => command("vscodeRejectPlan", operationId, { planId }, () => executeVscodeRejectPlan(context, planId)),
    updateSetting: (operationId, key, value) => command("vscodeUpdateSetting", operationId, { key, value }, () => executeVscodeUpdateSetting(context, key, value)),
    downloadModel: (operationId, modelId) => command("vscodeDownloadModel", operationId, { modelId }, () => executeVscodeDownloadModel(context, modelId)),
    removeModel: (operationId, modelId) => command("vscodeRemoveModel", operationId, { modelId }, () => executeVscodeRemoveModel(context, modelId)),
    editCode: (operationId, input) => command("vscodeEditCode", operationId, input, () => executeWorkspaceCodeEdit(context, input))
  };
}

export async function executeWorkspaceActionPolicyRegistration(context: ApiContext, value: unknown) {
  const body = exactRecord(value, "workspace action registration", ["workspaceId", "expectedWorkspaceUpdatedAt", "policy"]);
  return registerWorkspaceActionPolicy({ storage: context.runtime.storage, config: context.config }, {
    workspaceId: boundedString(body.workspaceId, "workspaceId", 256),
    expectedWorkspaceUpdatedAt: strictInteger(body.expectedWorkspaceUpdatedAt, "expectedWorkspaceUpdatedAt", 0, Number.MAX_SAFE_INTEGER),
    policy: body.policy as unknown as WorkspaceActionPolicy
  });
}

export async function queryVscodeReady(context: ApiContext) {
  const warmup = context.startupReadiness.snapshot();
  if (!warmupSatisfied(warmup)) {
    invalidateHydratedRuntimeReadiness(context);
    return { ok: false, warmup, postgres: undefined, exactCounts: false, serverUrl: context.config.server.url, manifest: ROUTES.length };
  }
  const postgres = await loadPostgresStatus(context.runtime, { detail: "readiness" });
  const exactCounts = hasExactPostgresCounts(postgres);
  const ok = healthOk(postgres) && hasRequestedPostgresDetail(postgres, { detail: "readiness" }) && rememberHydratedRuntimeMarker(context, postgres);
  if (!ok) invalidateHydratedRuntimeReadiness(context);
  return { ok, warmup, postgres, exactCounts, serverUrl: context.config.server.url, manifest: ROUTES.length };
}

export async function queryVscodeProjectSummary(context: ApiContext, requestedPath: string) {
  const project = await createWorkspaceRuntime(context).project(boundedString(requestedPath, "path", 4096), {});
  return { schema: "scce.project.summary.v1", workspace: project.workspace, summary: project.summary };
}

export async function queryVscodeWorkspaceStatus(context: ApiContext) {
  const workspace = await context.runtime.storage.workspace.latestWorkspace();
  return workspace ? { workspace: { ...workspace, actionPolicies: await registeredWorkspaceActionPolicies({ storage: context.runtime.storage, config: context.config }, workspace.id) }, sources: await context.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: 10_000 }) }
    : { workspace: null, sources: [] };
}

export async function queryVscodeLearningCurriculum(context: ApiContext) {
  const items = context.runtime.approvals.snapshot().pending.slice(0, 100)
    .map(record => curriculumItemFromPlan({ id: record.planId as never, capabilityId: record.capabilityId, input: record.input })).filter(Boolean);
  return { schema: "scce.learning.curriculum.v1", items };
}

export async function queryVscodeHeldSources(context: ApiContext, requestedFirst: number) {
  const first = boundedNumber(Number(requestedFirst ?? 20), "first", 1, 100);
  return { schema: "scce.learning.held.v1", held: await listHeldSources(context.runtime.storage, first) };
}

export async function queryVscodeSettings(context: ApiContext) {
  const configPath = path.resolve(context.configPath ?? "scce.config.json");
  const raw = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
  return { schema: "scce.settings.view.v1", configPath, fields: settingsView(raw) };
}

export async function queryVscodeModels(context: ApiContext) {
  const modelDir = modelDirectoryForConfig(context.config);
  const models = await listLocalModels(modelDir);
  const active = [context.config.ingestion?.visual?.embeddings?.modelId].filter(Boolean);
  return { schema: "scce.models.list.v1", modelDir,
    models: models.slice(0, 100).map(model => ({ ...model, active: active.includes(model.id), size: formatBytes(model.bytes) })),
    totalBytes: models.reduce((sum, model) => sum + model.bytes, 0) };
}

export function queryVscodeCodeValidationPolicies(context: ApiContext) {
  const policies = (context.config.runtime.patchValidation?.policies ?? []).slice(0, 100).map(configured => {
    const policy = resolveWorkspacePatchValidationPolicy(context, configured.id);
    return { id: policy.id, checks: [...new Set(policy.commands.flatMap(command => command.checkIds ?? []))] };
  });
  return Promise.resolve({ policies, provider: context.config.runtime.patchValidation?.provider ?? "trusted-host" });
}

export async function executeVscodeWorkspaceInitialize(context: ApiContext, requestedPath: string) {
  return createWorkspaceRuntime(context).init(boundedString(requestedPath, "path", 4096), {});
}

export async function executeVscodeWorkspaceIngest(context: ApiContext, requestedPath: string) {
  return compactWorkspaceIngestResult(await createWorkspaceRuntime(context).ingest(boundedString(requestedPath, "path", 4096), {}));
}

export async function executeVscodeWorkspaceAsk(context: ApiContext, requestedPath: string, requestedQuestion: string) {
  return createWorkspaceRuntime(context).answer(
    boundedString(requestedQuestion, "question", 20_000),
    boundedString(requestedPath, "path", 4096),
    {}
  );
}

export async function executeVscodeWorkspaceCodingPatchPlan(context: ApiContext, value: unknown) {
  const request = parseWorkspaceCodingPatchPlanRequest(value, { resolveValidationPolicy: id => resolveWorkspacePatchValidationPolicy(context, id) });
  return planWorkspaceCodingPatchApiRequest(context, request);
}

export async function executeVscodeLearningPursue(context: ApiContext, requestedPlanId: string) {
  const planId = boundedString(requestedPlanId, "planId", 256);
  const record = context.runtime.approvals.snapshot().pending.find(item => item.planId === planId);
  const item = record ? curriculumItemFromPlan({ id: record.planId as never, capabilityId: record.capabilityId, input: record.input }) : undefined;
  if (!item) throw new HttpError(404, "no pending curriculum item with that planId");
  context.runtime.approvals.approve(planId);
  const consent = context.runtime.approvals.requestApproval({ capabilityId: "network.search", input: learningConsentInput(item.query, createHasher()), reason: "owner-consent-required" });
  context.runtime.approvals.approve(consent.planId);
  const result = await context.runtime.kernel.turn({ text: item.query, metadata: { conversationId: `curriculum:${planId}`, sessionId: `curriculum:${planId}` } });
  return { schema: "scce.learning.pursue.v1", item, answer: result.answer, runtimeMotion: result.runtimeMotion ?? null,
    held: await listHeldSources(context.runtime.storage, 20) };
}

export async function executeVscodeReviewHeldSource(context: ApiContext, requestedId: string, decision: "promoted" | "rejected") {
  const id = boundedString(requestedId, "id", 256);
  try {
    const review = await reviewHeldSource(context.runtime.storage, { id, decision, reviewer: "owner" }, context.runtime.kernel);
    return { schema: "scce.learning.review.v1", review };
  } catch (error) {
    throw new HttpError(/not found/u.test(String(error)) ? 404 : 409, error instanceof Error ? error.message : String(error));
  }
}

export async function executeVscodeApprovePlan(context: ApiContext, requestedPlanId: string) {
  const decision = context.runtime.approvals.approve(boundedString(requestedPlanId, "planId", 256));
  return { approved: decision, session: context.runtime.approvals.snapshot() };
}

export async function executeVscodeRejectPlan(context: ApiContext, requestedPlanId: string) {
  const decision = context.runtime.approvals.reject(boundedString(requestedPlanId, "planId", 256));
  return { rejected: decision, session: context.runtime.approvals.snapshot() };
}

export async function executeVscodeUpdateSetting(context: ApiContext, requestedKey: string, requestedValue: unknown) {
  const configPath = path.resolve(context.configPath ?? "scce.config.json");
  const raw = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
  const key = boundedString(requestedKey, "key", 256);
  const value = applySetting(raw, key, requestedValue === undefined || requestedValue === null ? "" : String(requestedValue));
  await writeFile(configPath, `${JSON.stringify(raw, null, 2)}\n`, "utf8");
  return { schema: "scce.settings.update.v1", key, value, configPath, restartRequired: true };
}

export async function executeVscodeDownloadModel(context: ApiContext, requestedModelId: string) {
  const modelId = boundedString(requestedModelId, "modelId", 256);
  if (!isModelId(modelId)) throw new HttpError(400, "modelId must be org/name");
  const record = await downloadModel({ modelDir: modelDirectoryForConfig(context.config), modelId, kind: "clip" });
  const active = context.config.ingestion?.visual?.embeddings?.modelId === record.id;
  return { schema: "scce.models.download.v1", model: { ...record, active, size: formatBytes(record.bytes) } };
}

export async function executeVscodeRemoveModel(context: ApiContext, requestedModelId: string) {
  const modelId = boundedString(requestedModelId, "modelId", 256);
  if (!isModelId(modelId)) throw new HttpError(400, "modelId must be org/name");
  return { schema: "scce.models.remove.v1", modelId, removed: await removeLocalModel(modelDirectoryForConfig(context.config), modelId) };
}

export async function executeVscodeWorkspacePatch(context: ApiContext, value: unknown): Promise<unknown> {
  if (context.config.policy.allowMutation !== true) throw new HttpError(403, "workspace patch application is disabled by config.policy.allowMutation");
  const request = parseWorkspacePatchRequest(value);
  const workspace = await context.runtime.storage.workspace.latestWorkspace();
  if (!workspace) throw new HttpError(409, "workspace patch requires an initialized workspace");
  if (workspace.id !== request.workspaceId) throw new HttpError(409, "workspaceId does not identify the latest initialized workspace");
  const policy = resolveWorkspacePatchValidationPolicy(context, request.validationPolicyId);
  const provider = context.patchValidation?.provider ?? trustedHostPatchValidationProvider;
  const approvalInput = { workspaceId: request.workspaceId, planHash: request.plan.planHash,
    validationPolicyId: request.validationPolicyId, validationBinding: workspacePatchValidationApprovalBinding(policy, provider) };
  if (!approved(context, "workspace.patch.apply", approvalInput)) {
    const pending = context.runtime.approvals.requestApproval({ capabilityId: "workspace.patch.apply", input: toJsonValue(approvalInput), reason: "operator-approval-required" });
    return { ok: false, pendingApproval: pending, session: context.runtime.approvals.snapshot() };
  }
  return executeWorkspacePatchApiRequest({ request, workspace, allowedRoots: context.config.runtime.allowedRoots, policy, provider,
    executive: context.runtime.executive, ownerId: context.config.security?.informationAccess?.principalId, events: context.runtime.storage.events,
    refreshWorkspace: () => createWorkspaceRuntime(context).ingest(workspace.rootPath) });
}

export async function executeWorkspaceCodeEdit(context: ApiContext, value: Record<string, unknown>): Promise<unknown> {
  if (context.config.policy.allowMutation !== true) throw new HttpError(403, "code editing is disabled by config.policy.allowMutation");
  const body = exactRecordWithOptional(value, "workspace code request", ["request"], ["path", "attempts", "validationPolicyId"]);
  const targetPath = typeof body.path === "string" ? body.path.trim() : "";
  const request = typeof body.request === "string" ? body.request.trim() : "";
  if (!request || (body.path !== undefined && !targetPath)) throw new HttpError(400, "workspace code requires a request and any supplied path must be nonempty");
  const validationPolicyId = body.validationPolicyId === undefined ? undefined : boundedString(body.validationPolicyId, "validationPolicyId", 128);
  const validationPolicy = validationPolicyId ? resolveWorkspacePatchValidationPolicy(context, validationPolicyId) : undefined;
  const validationProvider = context.patchValidation?.provider ?? trustedHostPatchValidationProvider;
  if (!targetPath && !validationPolicy) throw new HttpError(400, "automatic localization requires validationPolicyId");
  const workspaceRoot = targetPath ? context.config.runtime.workspaceRoot : await createWorkspaceRuntime(context).resolveRoot();
  const attempts = Number.isFinite(Number(body.attempts)) ? Math.max(1, Math.min(5, Math.trunc(Number(body.attempts)))) : 3;
  const command = { storage: context.runtime.storage, workspaceRoot, ...(targetPath ? { targetPath } : {}), request,
    maxAttempts: attempts, informationAccess: context.config.security?.informationAccess,
    ...(validationPolicy ? { projectValidation: { policy: validationPolicy, provider: validationProvider } } : {}) };
  const prepared = await prepareWorkspaceCodeCommand(command);
  // The diff does not exist until the proposer runs, so approval binds the
  // exact base state it will diff against: the target file's content hash
  // (explicit path) or the prepared scope's manifest/graph hashes and
  // writable paths (project mode). If the base moves, the approval no
  // longer matches and the operator is asked again -- an approval of
  // "edit this file" is not an approval of whatever it later contains.
  // A not-yet-existing target binds as "absent": creating the file and
  // overwriting an existing one are different approvals, and the approval
  // request itself must not fail just because the file does not exist yet.
  const baseContentHash = targetPath
    ? await readFile(path.resolve(workspaceRoot, targetPath))
      .then(content => `sha256:${createHash("sha256").update(content).digest("hex")}`)
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return "absent";
        throw error;
      })
    : undefined;
  const approvalInput = { ...(targetPath ? { path: targetPath, baseContentHash } : { workspaceScope: prepared.scope }), request,
    ...(validationPolicy ? { validationPolicyId, validationBinding: workspacePatchValidationApprovalBinding(validationPolicy, validationProvider) } : {}) };
  if (!approved(context, "workspace.code", approvalInput)) {
    const pending = context.runtime.approvals.requestApproval({ capabilityId: "workspace.code", input: toJsonValue(approvalInput), reason: "operator-approval-required" });
    return { ok: false, pendingApproval: pending, session: context.runtime.approvals.snapshot() };
  }
  const execution = await runWorkspaceCodeCommand({ ...command, prepared });
  const codeResult = execution.result;
  if (codeResult.outcome === "resolved" && codeResult.appliedOperations.length > 0) {
    const clock = createClock(), hasher = createHasher(), idFactory = createIdFactory({ clock, hasher });
    const events = createEventFactory({ idFactory, clock, hasher });
    await context.runtime.storage.events.append(events.create({ episodeId: idFactory.episodeId(), typeId: "CodePatchApplied", payload: {
      schema: "scce.code_patch_applied.v1", path: execution.targetPath!, request, attempts: codeResult.attempts, provedBy: codeResult.reason,
      verification: toJsonValue(codeResult.verification), corpusAvailability: toJsonValue(execution.corpusAvailability ?? null),
      ...(codeResult.proposalAudits ? { proposalAudits: toJsonValue(codeResult.proposalAudits) } : {}),
      ...(execution.projectVerification ? { projectVerification: toJsonValue(execution.projectVerification) } : {}),
      operations: codeResult.appliedOperations.map(operation => ({ kind: operation.kind, path: operation.path, reason: operation.reason })),
      remainingDiagnostics: codeResult.finalDiagnostics.length
    } })).catch(() => undefined);
  }
  return { ...codeResult, localization: execution.localization, initialVerification: execution.initialVerification, targetPath: execution.targetPath, corpusAvailability: execution.corpusAvailability ?? null,
    ...(execution.projectVerification ? { projectVerification: execution.projectVerification } : {}) };
}

