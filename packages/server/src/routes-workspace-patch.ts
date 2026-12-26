// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import path from "node:path";
import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createDockerSandboxPatchValidationProvider, createWorkspaceRuntime, executeWorkspacePatchTransaction, runStructuredPatchValidation, trustedHostPatchValidationProvider, DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID, DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID, validateStructuredPatchValidationPolicy, verifiedCompilerPlansForTurn, WorkspacePatchTransactionError, type GithubOssAcquisitionReport, type StructuredPatchValidationPolicy, type StructuredPatchValidationProvider, type WorkspaceCodingPatchPlanningInput, type WorkspaceCodingPatchPlanningResult, type WorkspacePatchPlanningInput, validateGithubCommitSha, validateGithubPublicRepositoryUrl } from "@scce/adapters-node";
import type { EventLedger, JsonValue, PatchTransactionPlan, ProgramGraph } from "@scce/kernel";
import { behaviorRoleExecutionGraphInputFromTaskConstraintGraph, PROGRAM_BEHAVIOR_VALIDATION_PLAN_BINDING_SCHEMA, PATCH_TRANSACTION_PLAN_SCHEMA, canonicalStringify, createCapabilityExecutorRegistry, createClock, createHasher, createIdFactory, dispatchCapabilityTask, toJsonValue, verifyPatchTransactionPlan, type CapabilityExecutor, type DurableExecutiveEpisode } from "@scce/kernel";
import { HttpError } from "./http-error.js";

/** Split from routes.ts (item 74): routes-workspace-patch. routes.ts is the facade; branch order and behavior unchanged. */
import { isRecord, uniqueServerStrings } from "./routes-compact.js";
import { ApiContext, LoadedConfig, dialoguePersistenceTails } from "./routes-context.js";

import { approved } from "./routes-http.js";
import { programBehaviorValidationLedger, recordProgramBehaviorLearning } from "./routes-turn.js";
import { boundedString, boundedStringArray, exactRecord, exactRecordWithOptional, operationKeys } from "./routes-validate.js";

export const WORKSPACE_PATCH_PLAN_REQUEST_SCHEMA = "scce.workspace-patch-plan-request.v1" as const;
export const WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA = "scce.workspace-coding-patch-plan-request.v1" as const;
export const WORKSPACE_CODING_TURN_REQUEST_SCHEMA = "scce.workspace-coding-turn-request.v1" as const;
export const WORKSPACE_PATCH_REQUEST_SCHEMA = "scce.workspace-patch-request.v1" as const;
export const WORKSPACE_PATCH_RESPONSE_SCHEMA = "scce.workspace-patch-response.v1" as const;
export { DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID, DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID };

/** Stable approval identity for the complete server-owned validation lane. */
export function workspacePatchValidationApprovalBinding(
  policy: StructuredPatchValidationPolicy,
  provider: StructuredPatchValidationProvider
): `sha256:${string}` {
  const providerBinding = provider.approvalBinding?.trim();
  if (!providerBinding) throw new Error(`patch validation provider ${provider.id} does not define an approval binding`);
  const identity = toJsonValue({
    schemaVersion: "scce.workspace-patch-validation-approval-binding.v1",
    policy: {
      schemaVersion: policy.schemaVersion,
      id: policy.id,
      commands: policy.commands.map(command => ({
        executable: command.executable,
        argv: [...command.argv],
        cwd: command.cwd ?? ".",
        checkIds: [...(command.checkIds ?? [])]
      })),
      timeoutMs: policy.timeoutMs,
      maxOutputBytes: policy.maxOutputBytes,
      maxWorkspaceFiles: policy.maxWorkspaceFiles,
      maxWorkspaceBytes: policy.maxWorkspaceBytes,
      ignoredTopLevelNames: [...(policy.ignoredTopLevelNames ?? [])].sort(),
      environment: policy.environment ?? {}
    },
    provider: {
      id: provider.id,
      boundary: provider.boundary,
      approvalBinding: providerBinding
    }
  });
  return `sha256:${createHash("sha256").update(canonicalStringify(identity)).digest("hex")}`;
}

export interface WorkspacePatchPlanApiRequest {
  readonly schemaVersion: typeof WORKSPACE_PATCH_PLAN_REQUEST_SCHEMA;
  readonly input: WorkspacePatchPlanningInput;
}

export interface WorkspaceCodingPatchPlanApiRequest {
  readonly schemaVersion: typeof WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA;
  readonly input: WorkspaceCodingPatchPlanningInput;
}

export interface WorkspaceValidationPolicySelection {
  readonly resolveValidationPolicy?: (policyId: string) => StructuredPatchValidationPolicy;
}

export type WorkspaceCodingTurnPlanningInput = WorkspaceCodingPatchPlanningInput & {
  /**
   * `plan` preserves the review-only transport. `apply` asks the same turn to
   * continue through the already-governed workspace transaction after the
   * exact plan and validation binding have been approved.
   */
  readonly execution: "plan" | "apply";
};

export function workspaceCodingPlanInput(input: WorkspaceCodingTurnPlanningInput): WorkspaceCodingPatchPlanningInput {
  const { execution: _execution, ...planning } = input;
  return planning;
}

/**
 * Parses the optional chat-side compiler selector. The turn text is supplied
 * by the server and cannot be replaced by the nested request. The selector is
 * structured diagnostic identity, never request prose or execution authority.
 */
export function parseTurnWorkspaceCodingRequest(
  value: unknown,
  requestText: string,
  options: WorkspaceValidationPolicySelection = {}
): WorkspaceCodingTurnPlanningInput | undefined {
  if (value === undefined) return undefined;
  const body = exactRecordWithOptional(value, "workspace coding turn request", [
    "schemaVersion",
    "workspaceId",
    "expectedWorkspaceUpdatedAt",
    "requestId",
    "requestedPaths",
    "diagnosticCodes",
    "validationPlan"
  ], ["execution"]);
  if (body.schemaVersion !== WORKSPACE_CODING_TURN_REQUEST_SCHEMA) {
    throw new HttpError(400, `unsupported workspace coding turn request schema: ${String(body.schemaVersion)}`);
  }
  const execution = body.execution === undefined ? "plan" : body.execution;
  if (execution !== "plan" && execution !== "apply") {
    throw new HttpError(400, "workspace coding turn execution must be plan or apply");
  }
  const { execution: _execution, ...planningBody } = body;
  const input = parseWorkspaceCodingPatchPlanRequest({
    ...planningBody,
    schemaVersion: WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA,
    requestText
  }, { ...options, allowEmptyRequestedPaths: true }).input;
  return { ...input, execution };
}

export async function awaitDialoguePersistence(conversationId: string): Promise<void> {
  await dialoguePersistenceTails.get(conversationId)?.catch(() => undefined);
}

export interface GithubOssIngestRequest {
  remoteUrl: string;
  commitSha: string;
}

/** The API accepts only the two source identity fields; bounds and executables stay server-owned. */
export function parseGithubOssIngestRequest(value: unknown): GithubOssIngestRequest {
  if (!isRecord(value)) throw new HttpError(400, "github OSS ingest body must be an object");
  const unexpected = Object.keys(value).filter(key => key !== "remoteUrl" && key !== "commitSha");
  if (unexpected.length) throw new HttpError(400, `github OSS ingest body has unexpected fields: ${unexpected.join(", ")}`);
  if (typeof value.remoteUrl !== "string" || !value.remoteUrl || value.remoteUrl !== value.remoteUrl.trim()) {
    throw new HttpError(400, "github OSS ingest requires an exact public GitHub repository URL");
  }
  if (typeof value.commitSha !== "string" || !/^[0-9a-f]{40}$/iu.test(value.commitSha)) {
    throw new HttpError(400, "github OSS ingest requires an exact 40-character commit SHA");
  }
  try {
    return {
      remoteUrl: validateGithubPublicRepositoryUrl(value.remoteUrl),
      commitSha: validateGithubCommitSha(value.commitSha)
    };
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : String(error));
  }
}

export const MAX_GITHUB_OSS_RECEIPT_SKIPPED = 128;

export function boundedGithubOssIngestReceipt(report: GithubOssAcquisitionReport): JsonValue {
  const skipped = report.training.filesSkipped.slice(0, MAX_GITHUB_OSS_RECEIPT_SKIPPED).map(file => ({
    path: file.path,
    reason: file.reason,
    ...(file.byteLength === undefined ? {} : { byteLength: file.byteLength })
  }));
  return {
    schema: "scce.githubOssIngestReceipt.v1",
    remoteUrl: report.remoteUrl,
    commitSha: report.commitSha,
    bounds: report.bounds,
    snapshot: {
      fileCount: report.files.length,
      totalBytes: report.totalBytes,
      snapshotHash: report.provenance.snapshotHash
    },
    training: {
      docsTrained: report.training.docsTrained,
      codeTrained: report.training.codeTrained,
      skippedCount: report.training.filesSkipped.length,
      skipped: skipped,
      skippedTruncated: report.training.filesSkipped.length > skipped.length,
      totals: report.training.totals,
      sourceBrainBuild: report.training.sourceBrainBuild ?? null,
      stoppedByHeapSafetyBound: report.training.stoppedByHeapSafetyBound,
      heapMiBAtExit: report.training.heapMiBAtExit
    }
  } as unknown as JsonValue;
}

/**
 * Binds the program selected by the completed cognitive turn to the exact-byte
 * workspace planner. Only a valid, source-bound hydration contract may cross
 * this boundary; client request fields cannot supply or override either value.
 */
export function workspaceCodingInputForProgramGraph(
  input: WorkspaceCodingPatchPlanningInput,
  program: ProgramGraph | undefined
): WorkspaceCodingPatchPlanningInput | undefined {
  if (!program?.hydration?.valid) return undefined;
  const evidenceIds = uniqueServerStrings(program.hydration.program.provenanceEvidenceIds.map(String));
  const ownerRequirementIds = uniqueServerStrings((program.hydration.ownerRequirementIds ?? []).map(String));
  if (evidenceIds.length === 0 && ownerRequirementIds.length === 0) return undefined;
  return {
    ...input,
    requestedPaths: input.requestedPaths.length ? input.requestedPaths : [program.entrypoint],
    program,
    evidenceIds,
    ownerRequirementIds
  };
}

export function parseWorkspaceCodingPatchPlanRequest(
  value: unknown,
  options: WorkspaceValidationPolicySelection & { readonly allowEmptyRequestedPaths?: boolean } = {}
): WorkspaceCodingPatchPlanApiRequest {
  const body = exactRecordWithOptional(value, "workspace coding patch plan request", [
    "schemaVersion",
    "workspaceId",
    "expectedWorkspaceUpdatedAt",
    "requestId",
    "requestText",
    "requestedPaths",
    "validationPlan"
  ], ["diagnosticCodes"]);
  if (body.schemaVersion !== WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA) {
    throw new HttpError(400, `unsupported workspace coding patch plan request schema: ${String(body.schemaVersion)}`);
  }
  const requestedPaths = boundedArray(body.requestedPaths, "requestedPaths", 256)
    .map((item, index) => boundedWorkspacePath(item, `requestedPaths[${index}]`));
  if (requestedPaths.length < 1 && !options.allowEmptyRequestedPaths) throw new HttpError(400, "requestedPaths must contain at least one path");
  rejectDuplicateApiPaths(requestedPaths, "requestedPaths");
  const diagnosticCodes = body.diagnosticCodes === undefined
    ? []
    : boundedArray(body.diagnosticCodes, "diagnosticCodes", 128)
      .map((item, index) => strictInteger(item, `diagnosticCodes[${index}]`, 1, Number.MAX_SAFE_INTEGER));
  if (new Set(diagnosticCodes).size !== diagnosticCodes.length) throw new HttpError(400, "diagnosticCodes must not contain duplicates");
  return {
    schemaVersion: WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA,
    input: {
      workspaceId: boundedString(body.workspaceId, "workspaceId", 256),
      expectedWorkspaceUpdatedAt: strictInteger(body.expectedWorkspaceUpdatedAt, "expectedWorkspaceUpdatedAt", 0, Number.MAX_SAFE_INTEGER),
      requestId: boundedString(body.requestId, "requestId", 256),
      requestText: boundedUtf8Content(body.requestText, "requestText", 20_000),
      requestedPaths,
      ...(diagnosticCodes.length ? { diagnosticCodes } : {}),
      validationPlan: parseWorkspaceValidationPlan(body.validationPlan, options)
    }
  };
}

export function parseWorkspacePatchPlanRequest(value: unknown, options: WorkspaceValidationPolicySelection = {}): WorkspacePatchPlanApiRequest {
  const body = exactRecordWithOptional(
    value,
    "workspace patch plan request",
    ["schemaVersion", "workspaceId", "expectedWorkspaceUpdatedAt", "proposedFiles", "requestedPaths", "assessment", "validationPlan"],
    ["deletions"]
  );
  if (body.schemaVersion !== WORKSPACE_PATCH_PLAN_REQUEST_SCHEMA) {
    throw new HttpError(400, `unsupported workspace patch plan request schema: ${String(body.schemaVersion)}`);
  }
  const workspaceId = boundedString(body.workspaceId, "workspaceId", 256);
  const expectedWorkspaceUpdatedAt = strictInteger(body.expectedWorkspaceUpdatedAt, "expectedWorkspaceUpdatedAt", 0, Number.MAX_SAFE_INTEGER);
  const rawProposedFiles = boundedArray(body.proposedFiles, "proposedFiles", 256);
  const proposedFiles = rawProposedFiles.map((value, index) => parseWorkspaceProposedFile(value, index));
  const rawDeletions = body.deletions === undefined ? [] : boundedArray(body.deletions, "deletions", 256);
  const deletions = rawDeletions.map((value, index) => parseWorkspaceDeletion(value, index));
  if (proposedFiles.length + deletions.length < 1 || proposedFiles.length + deletions.length > 256) {
    throw new HttpError(400, "workspace patch plan request must contain 1 through 256 proposed files and deletions");
  }
  rejectDuplicateApiPaths([...proposedFiles.map(item => item.path), ...deletions.map(item => item.path)], "workspace patch proposal");
  const requestedPaths = boundedArray(body.requestedPaths, "requestedPaths", 256)
    .map((item, index) => boundedWorkspacePath(item, `requestedPaths[${index}]`));
  if (requestedPaths.length < 1) throw new HttpError(400, "requestedPaths must contain at least one path");
  rejectDuplicateApiPaths(requestedPaths, "requestedPaths");

  const assessmentBody = exactRecord(body.assessment, "assessment", [
    "assessmentId",
    "evidenceIds",
    "requestedBehaviorCoverage",
    "dependencyConsistency",
    "architecturalFit",
    "explanationAccuracy",
    "fabricatedBehavior"
  ]);
  const evidenceIds = boundedStringArray(assessmentBody.evidenceIds, "assessment.evidenceIds", 256, 256);
  rejectDuplicateApiValues(evidenceIds, "assessment.evidenceIds");
  const assessment: WorkspacePatchPlanningInput["assessment"] = {
    assessmentId: boundedString(assessmentBody.assessmentId, "assessment.assessmentId", 256),
    evidenceIds,
    requestedBehaviorCoverage: strictUnitNumber(assessmentBody.requestedBehaviorCoverage, "assessment.requestedBehaviorCoverage"),
    dependencyConsistency: strictUnitNumber(assessmentBody.dependencyConsistency, "assessment.dependencyConsistency"),
    architecturalFit: strictUnitNumber(assessmentBody.architecturalFit, "assessment.architecturalFit"),
    explanationAccuracy: strictUnitNumber(assessmentBody.explanationAccuracy, "assessment.explanationAccuracy"),
    fabricatedBehavior: strictUnitNumber(assessmentBody.fabricatedBehavior, "assessment.fabricatedBehavior")
  };

  const validationPlan = parseWorkspaceValidationPlan(body.validationPlan, options);

  const totalContentBytes = proposedFiles.reduce((total, item) => total + Buffer.byteLength(item.content, "utf8"), 0);
  if (totalContentBytes > 8 * 1024 * 1024) throw new HttpError(400, "proposed file content exceeds the 8388608-byte aggregate bound");
  const input: WorkspacePatchPlanningInput = {
    workspaceId,
    expectedWorkspaceUpdatedAt,
    proposedFiles,
    ...(deletions.length ? { deletions } : {}),
    requestedPaths,
    assessment,
    validationPlan
  };
  return { schemaVersion: WORKSPACE_PATCH_PLAN_REQUEST_SCHEMA, input };
}

/**
 * Produces a reviewable content-addressed plan from the latest durable
 * workspace revision. This boundary never accepts a root, command, approval,
 * authorization, or execution state and never applies the returned plan.
 */
export async function planWorkspacePatchApiRequest(context: ApiContext, request: WorkspacePatchPlanApiRequest) {
  return createWorkspaceRuntime(context).planPatch(request.input);
}

/** Builds ProgramGraph artifacts from the current workspace turn and then uses
 * the same unauthorized exact-byte planner as the structured proposal route. */
export async function planWorkspaceCodingPatchApiRequest(context: ApiContext, request: WorkspaceCodingPatchPlanApiRequest) {
  try {
    const result = await createWorkspaceRuntime(context).planCodingPatch(request.input);
    if ("constraintGraph" in result && "plan" in result && result.plan) {
      const validationPolicy = resolveWorkspacePatchValidationPolicy(context, result.validationPlan.validatorId);
      const graph = behaviorRoleExecutionGraphInputFromTaskConstraintGraph(
        result.constraintGraph,
        validationPolicy.commands.flatMap((command, commandIndex) =>
          (command.checkIds ?? []).map(checkId => ({ checkId, commandIndex })))
      );
      if (graph.constructions.length > 0) {
        const validationProvider = context.patchValidation?.provider ?? trustedHostPatchValidationProvider;
        await programBehaviorValidationLedger(context.runtime.storage.events).bindPlan({
          schema: PROGRAM_BEHAVIOR_VALIDATION_PLAN_BINDING_SCHEMA,
          planHash: result.plan.planHash,
          validationPolicyId: result.validationPlan.validatorId,
          validationBindingHash: workspacePatchValidationApprovalBinding(validationPolicy, validationProvider),
          graph
        });
      }
    }
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith("coding request is unsupported:")) throw new HttpError(422, message);
    throw error;
  }
}

export type WorkspaceCodingTurnExecution =
  | {
      readonly state: "awaiting_approval";
      readonly capabilityId: "workspace.patch.apply";
      readonly planHash: string;
      readonly pendingApproval: ReturnType<ApiContext["runtime"]["approvals"]["requestApproval"]>;
      readonly session: ReturnType<ApiContext["runtime"]["approvals"]["snapshot"]>;
    }
  | {
      readonly state: "not_executable";
      readonly reason: string;
    }
  | ({ readonly state: "applied" } & WorkspacePatchApiResponse);

/**
 * Completes the programming turn through the same exact-byte transaction used
 * by the standalone patch API. Planning never gains mutation authority: the
 * exact plan hash and the complete validation binding remain the approval
 * identity, and a retry of the same turn resumes here after that approval.
 */
export async function executeWorkspaceCodingTurnPlan(
  context: ApiContext,
  input: WorkspaceCodingPatchPlanningInput,
  result: WorkspaceCodingPatchPlanningResult,
  signal?: AbortSignal
): Promise<WorkspaceCodingTurnExecution> {
  const cancelled = (): WorkspaceCodingTurnExecution => ({ state: "not_executable", reason: "workspace.request.cancelled_before_dispatch" });
  if (signal?.aborted) return cancelled();
  if (context.config.policy.allowMutation !== true) {
    throw new HttpError(403, "workspace engineering execution is disabled by config.policy.allowMutation");
  }
  const plans = verifiedCompilerPlansForTurn(result);
  if (plans.length !== 1 || !plans[0]) {
    return { state: "not_executable", reason: "the cognitive turn did not produce one verified workspace patch plan" };
  }
  const plan = plans[0];
  const workspace = await context.runtime.storage.workspace.latestWorkspace();
  if (signal?.aborted) return cancelled();
  if (!workspace || workspace.id !== input.workspaceId) {
    throw new HttpError(409, "workspace engineering requires the same latest workspace revision used by planning");
  }
  const policy = resolveWorkspacePatchValidationPolicy(context, input.validationPlan.validatorId);
  const provider = context.patchValidation?.provider ?? trustedHostPatchValidationProvider;
  const approvalInput = {
    workspaceId: input.workspaceId,
    planHash: plan.planHash,
    validationPolicyId: policy.id,
    validationBinding: workspacePatchValidationApprovalBinding(policy, provider)
  };
  if (!approved(context, "workspace.patch.apply", approvalInput)) {
    const pendingApproval = context.runtime.approvals.requestApproval({
      capabilityId: "workspace.patch.apply",
      input: toJsonValue(approvalInput),
      reason: "operator-approval-required"
    });
    return {
      state: "awaiting_approval",
      capabilityId: "workspace.patch.apply",
      planHash: String(plan.planHash),
      pendingApproval,
      session: context.runtime.approvals.snapshot()
    };
  }
  if (signal?.aborted) return cancelled();
  try {
    const applied = await executeWorkspacePatchApiRequest({
      request: {
        schemaVersion: WORKSPACE_PATCH_REQUEST_SCHEMA,
        workspaceId: input.workspaceId,
        plan,
        validationPolicyId: policy.id
      },
      workspace,
      allowedRoots: context.config.runtime.allowedRoots,
      policy,
      provider,
      signal,
      executive: context.runtime.executive,
      ownerId: context.config.security?.informationAccess?.principalId,
      events: context.runtime.storage.events,
      refreshWorkspace: () => createWorkspaceRuntime(context).ingest(workspace.rootPath)
    });
    return { state: "applied", ...applied };
  } catch (error) {
    if (error instanceof WorkspacePatchCancelledBeforeDispatch) return cancelled();
    throw error;
  }
}

export function parseWorkspaceValidationPlan(value: unknown, options: WorkspaceValidationPolicySelection): WorkspaceCodingPatchPlanningInput["validationPlan"] {
  const validationBody = exactRecord(value, "validationPlan", ["validatorId", "checks"]);
  const validatorId = boundedString(validationBody.validatorId, "validationPlan.validatorId", 128);
  if (validatorId !== DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID && validatorId !== DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID) {
    if (options.resolveValidationPolicy) options.resolveValidationPolicy(validatorId);
    else throw new HttpError(400, `unknown workspace patch validation policy: ${validatorId}`);
  }
  const checks = boundedArray(validationBody.checks, "validationPlan.checks", 3).map((item, index) => {
    if (item !== "compiler" && item !== "typecheck" && item !== "tests") {
      throw new HttpError(400, `validationPlan.checks[${index}] is unsupported`);
    }
    return item;
  });
  if (checks.length < 1) throw new HttpError(400, "validationPlan.checks must contain at least one check");
  rejectDuplicateApiValues(checks, "validationPlan.checks");
  return { validatorId, checks };
}

export function parseWorkspaceProposedFile(value: unknown, index: number): WorkspacePatchPlanningInput["proposedFiles"][number] {
  const label = `proposedFiles[${index}]`;
  const item = exactRecord(value, label, ["path", "content", "mediaType", "role", "expectedContentHash"]);
  const expectedContentHash = item.expectedContentHash === null
    ? null
    : boundedArtifactContentHash(item.expectedContentHash, `${label}.expectedContentHash`);
  const mediaType = boundedString(item.mediaType, `${label}.mediaType`, 256);
  if (isRejectedPatchMediaType(mediaType)) throw new HttpError(400, `${label}.mediaType must describe UTF-8 text`);
  return {
    path: boundedWorkspacePath(item.path, `${label}.path`),
    content: boundedUtf8Content(item.content, `${label}.content`, 4 * 1024 * 1024),
    mediaType,
    role: workspaceArtifactRole(item.role, `${label}.role`),
    expectedContentHash
  };
}

export function parseWorkspaceDeletion(value: unknown, index: number): NonNullable<WorkspacePatchPlanningInput["deletions"]>[number] {
  const label = `deletions[${index}]`;
  const item = exactRecord(value, label, ["path", "expectedContentHash"]);
  return {
    path: boundedWorkspacePath(item.path, `${label}.path`),
    expectedContentHash: boundedArtifactContentHash(item.expectedContentHash, `${label}.expectedContentHash`)
  };
}

export function boundedArray(value: unknown, label: string, maxItems: number): unknown[] {
  if (!Array.isArray(value)) throw new HttpError(400, `${label} must be an array`);
  if (value.length > maxItems) throw new HttpError(400, `${label} may contain at most ${maxItems} items`);
  return value;
}

export function boundedWorkspacePath(value: unknown, label: string): string {
  const workspacePath = boundedString(value, label, 1024);
  if (workspacePath.includes("\u0000") || workspacePath.includes("\\") || workspacePath.startsWith("/") || /^[A-Za-z]:/u.test(workspacePath)) {
    throw new HttpError(400, `${label} must be a relative slash-separated workspace path`);
  }
  if (workspacePath.normalize("NFC") !== workspacePath || workspacePath.split("/").some(part => part === "" || part === "." || part === "..")) {
    throw new HttpError(400, `${label} is unsafe`);
  }
  return workspacePath;
}

export function boundedUtf8Content(value: unknown, label: string, maxBytes: number): string {
  if (typeof value !== "string") throw new HttpError(400, `${label} must be a string`);
  if (value.includes("\u0000")) throw new HttpError(400, `${label} must contain UTF-8 text without NUL bytes`);
  if (Buffer.byteLength(value, "utf8") > maxBytes) throw new HttpError(400, `${label} exceeds ${maxBytes} UTF-8 bytes`);
  return value;
}

export function boundedArtifactContentHash(value: unknown, label: string): string {
  if (typeof value !== "string" || !/^sha256_[0-9a-f]{64}$/u.test(value)) {
    throw new HttpError(400, `${label} must be a lowercase durable SHA-256 content hash`);
  }
  return value;
}

export function workspaceArtifactRole(value: unknown, label: string): WorkspacePatchPlanningInput["proposedFiles"][number]["role"] {
  if (value !== "source" && value !== "test" && value !== "config" && value !== "doc") {
    throw new HttpError(400, `${label} must be source|test|config|doc`);
  }
  return value;
}

export function strictInteger(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${label} must be a safe integer from ${min} through ${max}`);
  }
  return value;
}

export function strictUnitNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new HttpError(400, `${label} must be a finite number from 0 through 1`);
  }
  return value;
}

export function rejectDuplicateApiPaths(values: readonly string[], label: string): void {
  rejectDuplicateApiValues(values.map(value => value.toLocaleLowerCase()), label);
}

export function rejectDuplicateApiValues(values: readonly string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new HttpError(400, `${label} contains duplicate value: ${value}`);
    seen.add(value);
  }
}

export function isRejectedPatchMediaType(mediaType: string): boolean {
  const normalized = mediaType.toLocaleLowerCase();
  return normalized.startsWith("image/")
    || normalized.startsWith("audio/")
    || normalized.startsWith("video/")
    || normalized === "application/octet-stream"
    || normalized.includes("zip")
    || normalized.includes("pdf");
}

export interface WorkspacePatchApiRequest {
  readonly schemaVersion: typeof WORKSPACE_PATCH_REQUEST_SCHEMA;
  readonly workspaceId: string;
  readonly plan: PatchTransactionPlan;
  readonly validationPolicyId: string;
}

export interface WorkspacePatchApiResponse {
  readonly schemaVersion: typeof WORKSPACE_PATCH_RESPONSE_SCHEMA;
  readonly workspaceId: string;
  readonly validationPolicyId: string;
  readonly receipt: Awaited<ReturnType<typeof executeWorkspacePatchTransaction>>;
  readonly behaviorLearning?:
    | { readonly state: "recorded"; readonly supportIds: readonly string[] }
    | { readonly state: "not_applicable" }
    | { readonly state: "persistence_failed"; readonly reason: string };
  readonly workspaceRefresh?:
    | {
        readonly state: "refreshed";
        readonly updatedAt: number;
        readonly ingested: number;
        readonly unchanged: number;
        readonly changed: number;
        readonly missing: number;
        readonly failed: number;
      }
    | { readonly state: "failed"; readonly reason: string };
}

export function parseWorkspacePatchRequest(value: unknown): WorkspacePatchApiRequest {
  const body = exactRecord(value, "workspace patch request", ["schemaVersion", "workspaceId", "plan", "validationPolicyId"]);
  if (body.schemaVersion !== WORKSPACE_PATCH_REQUEST_SCHEMA) throw new HttpError(400, `unsupported workspace patch request schema: ${String(body.schemaVersion)}`);
  const workspaceId = boundedString(body.workspaceId, "workspaceId", 256);
  const validationPolicyId = boundedString(body.validationPolicyId, "validationPolicyId", 128);
  const rawPlan = exactRecord(body.plan, "plan", ["schemaVersion", "operations", "planHash"]);
  if (rawPlan.schemaVersion !== PATCH_TRANSACTION_PLAN_SCHEMA) throw new HttpError(400, `unsupported patch plan schema: ${String(rawPlan.schemaVersion)}`);
  if (!Array.isArray(rawPlan.operations) || rawPlan.operations.length < 1 || rawPlan.operations.length > 256) {
    throw new HttpError(400, "plan.operations must contain 1 through 256 operations");
  }
  if (typeof rawPlan.planHash !== "string" || !/^sha256:[0-9a-f]{64}$/.test(rawPlan.planHash)) throw new HttpError(400, "plan.planHash must be a lowercase SHA-256 content hash");

  const operations = rawPlan.operations.map((item, index) => {
    const operation = exactRecord(item, `plan.operations[${index}]`, operationKeys(item));
    if (operation.kind !== "create" && operation.kind !== "replace" && operation.kind !== "delete") throw new HttpError(400, `plan.operations[${index}].kind is unsupported`);
    if (typeof operation.path !== "string") throw new HttpError(400, `plan.operations[${index}].path must be a string`);
    if (operation.kind === "create") {
      if (operation.beforeContentHash !== null || typeof operation.afterContentHash !== "string" || typeof operation.content !== "string") {
        throw new HttpError(400, `plan.operations[${index}] is not a valid create operation`);
      }
    } else if (operation.kind === "replace") {
      if (typeof operation.beforeContentHash !== "string" || typeof operation.afterContentHash !== "string" || typeof operation.content !== "string") {
        throw new HttpError(400, `plan.operations[${index}] is not a valid replace operation`);
      }
    } else if (typeof operation.beforeContentHash !== "string" || operation.afterContentHash !== null) {
      throw new HttpError(400, `plan.operations[${index}] is not a valid delete operation`);
    }
    return operation;
  });

  const plan = {
    schemaVersion: rawPlan.schemaVersion,
    operations,
    planHash: rawPlan.planHash
  } as unknown as PatchTransactionPlan;
  try {
    verifyPatchTransactionPlan(plan);
  } catch (error) {
    throw new HttpError(400, `invalid content-addressed patch plan: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { schemaVersion: WORKSPACE_PATCH_REQUEST_SCHEMA, workspaceId, plan, validationPolicyId };
}

/**
 * Server-callable transaction boundary. The caller supplies a persisted
 * workspace record and server-owned validation policy, never a client root or
 * client executable. Authentication and approval happen in dispatch first.
 */
export const WORKSPACE_PATCH_CAPABILITY_ID = "workspace.patch.apply";

export class WorkspacePatchCancelledBeforeDispatch extends Error {
  constructor() { super("workspace.request.cancelled_before_dispatch"); this.name = "WorkspacePatchCancelledBeforeDispatch"; }
}

/**
 * Routes real workspace-patch execution through the durable executive
 * dispatcher (plan item 45) -- the same prepare/dispatch/receipt pattern
 * `runtime-acquisition.ts`'s `dispatchWebSearchThroughExecutive` (item 43)
 * established for a read-only connector call, applied here to a genuine
 * mutation. The critical difference from that read-only pattern: there is
 * no "dispatch failed, fall back to calling it again directly" path here.
 * A second attempt at a real file mutation is not a safe fallback the way
 * a second search is, so presence/absence of `executive` selects exactly
 * one execution path -- when present, the dispatcher's executor is the
 * only thing that ever calls `runTransaction`; when absent, the caller
 * takes the pre-existing direct path unchanged.
 *
 * The approval decision itself (`approved(context, "workspace.patch.apply",
 * ...)`) already happened in the HTTP handler before this function is ever
 * reached, so the dispatched task's own authority/approval controls are
 * "not_required" -- this wrapper adds replay-safety attestation, it is not
 * a second approval gate. No automated compensating action exists yet for
 * arbitrary file-patch application, so rollback is honestly declared
 * "unavailable", with the risk-acceptance evidence pointing at the exact
 * plan hash the upstream approval gate already required a decision on --
 * real, traceable evidence of a genuine approval, not fabricated.
 */
export async function executeWorkspacePatchTransactionThroughExecutive(input: {
  executive: DurableExecutiveEpisode;
  planHash: string;
  ownerId: string;
  runTransaction: () => Promise<Awaited<ReturnType<typeof executeWorkspacePatchTransaction>>>;
}): Promise<Awaited<ReturnType<typeof executeWorkspacePatchTransaction>>> {
  const hasher = createHasher();
  const idFactory = createIdFactory({ clock: createClock(), hasher, deterministicReplay: false });
  let capturedReceipt: Awaited<ReturnType<typeof executeWorkspacePatchTransaction>> | undefined;
  let capturedError: unknown;
  const executor: CapabilityExecutor = {
    descriptor: { capabilityId: WORKSPACE_PATCH_CAPABILITY_ID, idempotency: "non-repeatable", rollback: "unavailable" },
    execute: async () => {
      try {
        capturedReceipt = await input.runTransaction();
        return {
          status: "succeeded",
          outputRefs: capturedReceipt.mutations.map(mutation => mutation.path),
          evidenceRefs: [`workspace.patch.receipt.${capturedReceipt.receiptHash}`],
          attestationRef: `workspace.patch.${input.planHash}`
        };
      } catch (error) {
        capturedError = error;
        return {
          status: "failed",
          outputRefs: [],
          evidenceRefs: [],
          attestationRef: error instanceof WorkspacePatchCancelledBeforeDispatch
            ? `workspace.patch.cancelled_before_dispatch.${input.planHash}` : `workspace.patch.failed.${input.planHash}`
        };
      }
    }
  };
  const episodeId = idFactory.episodeId();
  const policyVersionId = `policy_workspace_patch_${hasher.digestHex(input.planHash).slice(0, 32)}`;
  const goalId = `goal_workspace_patch_${input.planHash}`;
  const taskId = `task_workspace_patch_${input.planHash}`;
  const dispatched = await dispatchCapabilityTask(
    { executive: input.executive, executors: createCapabilityExecutorRegistry([executor]), hasher, now: () => Date.now() },
    {
      episodeId,
      ownerId: input.ownerId,
      policyVersionId,
      goal: { id: goalId, goalClassId: "goal.class.workspace_patch", objectiveRef: input.planHash, requirementIds: [], ownerId: input.ownerId },
      task: {
        id: taskId,
        goalId,
        taskClassId: "task.class.workspace_patch",
        requirementIds: [],
        dependencyTaskIds: [],
        capabilityId: WORKSPACE_PATCH_CAPABILITY_ID,
        inputRef: input.planHash,
        policyVersionId,
        controls: {
          authority: {
            authorityClassId: "authority.class.workspace_patch",
            subjectId: input.ownerId,
            requiredScopeIds: [],
            state: "not_required",
            justificationRef: input.planHash
          },
          approval: {
            policyId: "approval.policy.workspace_patch",
            state: "not_required",
            approverClassIds: [],
            justificationRef: input.planHash
          }
        },
        rollback: {
          mode: "unavailable",
          justificationRef: "no automated compensating action exists yet for arbitrary file-patch application",
          riskAcceptanceId: `workspace.patch.approval.${input.planHash}`,
          riskAcceptanceEvidenceRefs: [`workspace.patch.approval.${input.planHash}`]
        }
      },
      payload: { planHash: input.planHash } as unknown as JsonValue,
      outcomeEvidenceRefs: []
    }
  );
  if (capturedError) throw capturedError;
  if (!capturedReceipt) throw new Error(`workspace patch dispatch produced no receipt (disposition: ${dispatched.disposition})`);
  return capturedReceipt;
}

export async function executeWorkspacePatchApiRequest(input: {
  readonly request: WorkspacePatchApiRequest;
  readonly workspace: { readonly id: string; readonly rootPath: string };
  readonly allowedRoots: readonly string[];
  readonly policy: StructuredPatchValidationPolicy;
  readonly provider?: StructuredPatchValidationProvider;
  /** Admission control ends when the transaction is invoked; committed work keeps its receipt. */
  readonly signal?: AbortSignal;
  /** When present, routes execution through the durable executive dispatcher (plan item 45); when absent, the pre-existing direct path is unchanged. */
  readonly executive?: DurableExecutiveEpisode;
  readonly ownerId?: string;
  /** Existing durable event ledger used to join server-authored plan bindings to real receipts. */
  readonly events?: EventLedger;
  /** Reconciles the durable workspace revision after a successful commit. */
  readonly refreshWorkspace?: () => Promise<{
    readonly workspace: { readonly updatedAt: number };
    readonly ingested: number;
    readonly unchanged: number;
    readonly changed: number;
    readonly missing: number;
    readonly failed: number;
  }>;
}): Promise<WorkspacePatchApiResponse> {
  if (input.workspace.id !== input.request.workspaceId) throw new HttpError(409, "workspaceId does not identify the selected workspace");
  if (input.policy.id !== input.request.validationPolicyId) throw new HttpError(400, "validationPolicyId is not registered for this request");
  const workspaceRoot = await canonicalAllowedWorkspaceRoot(input.workspace.rootPath, input.allowedRoots);
  if (input.signal?.aborted) throw new WorkspacePatchCancelledBeforeDispatch();
  const runTransaction = () => {
    if (input.signal?.aborted) throw new WorkspacePatchCancelledBeforeDispatch();
    return executeWorkspacePatchTransaction({
      workspaceRoot,
      plan: input.request.plan,
      validate: async view => {
        try {
          return await runStructuredPatchValidation({ workspaceRoot, validationView: view, policy: input.policy, provider: input.provider });
        } catch (error) {
          return {
            ok: false,
            validatorId: input.policy.id,
            evidence: {
              schemaVersion: "scce.patch-validation-error.v1",
              policyId: input.policy.id,
              planHash: input.request.plan.planHash,
              error: error instanceof Error ? error.message : String(error)
            }
          };
        }
      }
    });
  };
  try {
    const receipt = input.executive
      ? await executeWorkspacePatchTransactionThroughExecutive({
        executive: input.executive,
        planHash: input.request.plan.planHash,
        ownerId: input.ownerId ?? "scce-server",
        runTransaction
      })
      : await runTransaction();
    const behaviorLearning = await recordProgramBehaviorLearning(
      input.events,
      input.workspace.id,
      input.request.validationPolicyId,
      input.policy,
      input.provider ?? trustedHostPatchValidationProvider,
      receipt
    );
    let workspaceRefresh: WorkspacePatchApiResponse["workspaceRefresh"];
    if (input.refreshWorkspace) {
      try {
        const refreshed = await input.refreshWorkspace();
        workspaceRefresh = {
          state: "refreshed",
          updatedAt: refreshed.workspace.updatedAt,
          ingested: refreshed.ingested,
          unchanged: refreshed.unchanged,
          changed: refreshed.changed,
          missing: refreshed.missing,
          failed: refreshed.failed
        };
      } catch (error) {
        // The validated transaction is already committed. Report reconciliation
        // failure explicitly so a client never retries the mutation as though it
        // had rolled back.
        workspaceRefresh = { state: "failed", reason: error instanceof Error ? error.message : String(error) };
      }
    }
    return {
      schemaVersion: WORKSPACE_PATCH_RESPONSE_SCHEMA,
      workspaceId: input.request.workspaceId,
      validationPolicyId: input.request.validationPolicyId,
      receipt,
      ...(behaviorLearning ? { behaviorLearning } : {}),
      ...(workspaceRefresh ? { workspaceRefresh } : {})
    };
  } catch (error) {
    if (!(error instanceof WorkspacePatchTransactionError)) throw error;
    if (error.code === "INVALID_PLAN" || error.code === "INVALID_TARGET") throw new HttpError(400, error.message);
    if (error.code === "WORKSPACE_ESCAPE" || error.code === "SYMLINK_REFUSED") throw new HttpError(403, error.message);
    if (error.code === "VALIDATION_FAILED") throw new HttpError(422, error.message);
    if (error.code === "ROLLBACK_FAILED") throw new HttpError(500, error.message);
    throw new HttpError(409, error.message);
  }
}

export function serverPatchValidationPolicy(config: LoadedConfig, policyId: string): StructuredPatchValidationPolicy {
  const configured = configuredPatchValidationPolicy(config, policyId);
  if (configured) return configured;
  if (policyId !== DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID) throw new HttpError(400, `unknown workspace patch validation policy: ${policyId}`);
  const command = serverPnpmValidationCommand(config.runtime.tools.pnpm ?? "pnpm");
  return {
    schemaVersion: "scce.patch-validation-policy.v1",
    id: DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID,
    commands: [
      { executable: command.executable, argv: [...command.argvPrefix, "install", "--offline", "--frozen-lockfile", "--ignore-scripts"], cwd: "." },
      {
        executable: command.executable,
        argv: [...command.argvPrefix, "validate"],
        cwd: ".",
        checkIds: ["compiler", "typecheck", "tests"]
      }
    ],
    timeoutMs: 15 * 60_000,
    maxOutputBytes: 16 * 1024 * 1024,
    maxWorkspaceFiles: 100_000,
    maxWorkspaceBytes: 2 * 1024 * 1024 * 1024,
    ignoredTopLevelNames: [".tmp", "artifacts", "data"],
    environment: { CI: "1" }
  };
}

export function configuredPatchValidationPolicy(config: LoadedConfig, policyId: string): StructuredPatchValidationPolicy | undefined {
  const matches = (config.runtime.patchValidation?.policies ?? []).filter(policy => policy.id === policyId);
  if (matches.length > 1) throw new Error(`duplicate configured workspace validation policy: ${policyId}`);
  const policy = matches[0];
  if (!policy) return undefined;
  if (policy.id === DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID || policy.id === DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID) throw new Error(`configured workspace validation policy id is reserved: ${policy.id}`);
  validateStructuredPatchValidationPolicy(policy);
  return policy;
}

export function resolveWorkspacePatchValidationPolicy(context: ApiContext, policyId: string): StructuredPatchValidationPolicy {
  let policy: StructuredPatchValidationPolicy;
  if (policyId === DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID) policy = serverPatchValidationPolicy(context.config, policyId);
  else if (policyId === DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID) {
    if (context.config.runtime.patchValidation?.provider !== "docker") throw new HttpError(400, "Docker workspace validation policy requires the configured Docker provider");
    policy = serverPatchValidationRuntime(context.config)!.resolvePolicy(policyId);
  } else {
    const configured = configuredPatchValidationPolicy(context.config, policyId);
    if (configured) policy = configured;
    else if (context.patchValidation) policy = context.patchValidation.resolvePolicy(policyId);
    else throw new HttpError(400, `unknown workspace patch validation policy: ${policyId}`);
  }
  if (policy.id !== policyId) throw new HttpError(400, `workspace validation policy did not resolve the requested id: ${policyId}`);
  validateStructuredPatchValidationPolicy(policy);
  return policy;
}

/** Resolves the server-owned execution provider once at startup. Request data
 * can select neither the provider nor its image, executable, network, or argv. */
export function serverPatchValidationRuntime(config: LoadedConfig): ApiContext["patchValidation"] | undefined {
  const selected = config.runtime.patchValidation?.provider ?? "trusted-host";
  if (selected === "trusted-host") return config.runtime.patchValidation?.policies?.length
    ? { provider: trustedHostPatchValidationProvider, resolvePolicy: policyId => serverPatchValidationPolicy(config, policyId) }
    : undefined;
  const docker = config.runtime.patchValidation?.docker;
  if (!docker) throw new Error("runtime.patchValidation.docker is required when the Docker validation provider is selected");
  const image = docker.image?.trim() || process.env.SCCE_PATCH_VALIDATION_DOCKER_IMAGE?.trim();
  if (!image) throw new Error("Docker patch validation requires a digest-pinned image in config or SCCE_PATCH_VALIDATION_DOCKER_IMAGE");
  const provider = createDockerSandboxPatchValidationProvider({
    image,
    dockerExecutable: docker.dockerExecutable,
    materializationNetwork: docker.materializationNetwork,
    memoryBytes: docker.memoryBytes,
    cpus: docker.cpus,
    pidsLimit: docker.pidsLimit,
    tmpfsBytes: docker.tmpfsBytes,
    workspaceTmpfsBytes: docker.workspaceTmpfsBytes,
    maxHostSnapshotBytes: docker.maxHostSnapshotBytes,
    maxMaterializedFiles: docker.maxMaterializedFiles,
    maxMaterializedBytes: docker.maxMaterializedBytes,
    user: docker.user,
    dependencyMaterialization: {
      schemaVersion: "scce.pnpm-frozen-materialization.v1",
      rootPackagePath: docker.rootPackagePath,
      lockfilePath: docker.lockfilePath,
      inputPaths: docker.dependencyInputPaths
    }
  });
  return {
    provider,
    resolvePolicy(policyId) {
      const configured = configuredPatchValidationPolicy(config, policyId);
      if (configured) return configured;
      if (policyId !== DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID) throw new HttpError(400, `unknown Docker workspace patch validation policy: ${policyId}`);
      return {
        schemaVersion: "scce.patch-validation-policy.v1",
        id: DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID,
        commands: [{
          executable: "corepack",
          argv: ["pnpm", "validate"],
          cwd: ".",
          checkIds: ["compiler", "typecheck", "tests"]
        }],
        timeoutMs: 15 * 60_000,
        maxOutputBytes: 16 * 1024 * 1024,
        maxWorkspaceFiles: 100_000,
        maxWorkspaceBytes: 2 * 1024 * 1024 * 1024,
        ignoredTopLevelNames: [".tmp", "artifacts", "data"],
        environment: { CI: "1" }
      };
    }
  };
}

export function serverPnpmValidationCommand(configured: string): { executable: string; argvPrefix: string[] } {
  if (process.platform !== "win32" || !/^pnpm(?:\.(?:cmd|ps1))?$/iu.test(path.basename(configured))) {
    return { executable: configured, argvPrefix: [] };
  }
  const corepackPnpm = path.join(path.dirname(process.execPath), "node_modules", "corepack", "dist", "pnpm.js");
  if (!existsSync(corepackPnpm)) throw new HttpError(500, "trusted-host-pnpm-validate.v1 cannot resolve the shell-free Corepack pnpm entrypoint");
  return { executable: process.execPath, argvPrefix: [corepackPnpm] };
}

export async function canonicalAllowedWorkspaceRoot(rootPath: string, allowedRoots: readonly string[]): Promise<string> {
  let workspaceRoot: string;
  try {
    workspaceRoot = await realpath(path.resolve(rootPath));
  } catch (error) {
    throw new HttpError(400, `workspace root cannot be resolved: ${error instanceof Error ? error.message : String(error)}`);
  }
  for (const allowedRoot of allowedRoots) {
    try {
      const canonicalAllowed = await realpath(path.resolve(allowedRoot));
      const rel = path.relative(canonicalAllowed, workspaceRoot);
      if (rel === "" || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel))) return workspaceRoot;
    } catch {
      // A missing configured root cannot authorize a real workspace path.
    }
  }
  throw new HttpError(403, "persisted workspace root is outside runtime.allowedRoots");
}

