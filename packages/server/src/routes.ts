// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Facade for the server HTTP surface (item 74 split). Implementation lives in
 * per-domain modules; this file re-exports every name routes.ts exported
 * before the split so existing imports (server index, tests) are unchanged.
 *
 * - routes-context.ts: ApiContext, shared types and runtime state (barrier)
 * - routes-http.ts: handleRequest, body/response helpers (barrier)
 * - routes-dispatch.ts: the dispatch branch table, order preserved verbatim
 * - routes-vscode.ts: GraphQL/VS Code application wiring
 * - routes-turn.ts: application turn, dialogue persistence, credit
 * - routes-workspace-patch.ts: patch plan/parse/execute + validation policy
 * - routes-executive-connectors.ts: Outlook/telephone executive dispatch
 * - routes-validate.ts: request validators and bounded-field helpers
 * - routes-compact.ts: compact projections, readiness/status helpers
 * - routes-streaming.ts: NDJSON turn/ingest streaming, turn-task frames
 * - developer-surface.ts: GET /api/turn/task/:id/surface projection (item 64)
 */
export { ROUTES } from "./route-manifest.js";
export { HttpError } from "./http-error.js";
export { compactTurnResult, primePostgresStatus } from "./routes-compact.js";
export { ApiContext, dialoguePersistenceTailsSizeForTest } from "./routes-context.js";
export { dispatchOutlookDraftCreateThroughExecutive, dispatchOutlookDraftRollback, dispatchOutlookSendDraftThroughExecutive, dispatchOutlookCalendarEventCreateThroughExecutive, dispatchOutlookCalendarEventRollback, dispatchTelephoneCallThroughExecutive } from "./routes-executive-connectors.js";
export { handleRequest } from "./routes-http.js";
export { executeApplicationTurn, observeAnsweringTurnDuration, persistCognitiveCredit, loadCognitiveCreditRecord, enqueueDialoguePersistence, drainDeferredDialoguePersistence } from "./routes-turn.js";
export { WORKSPACE_PATCH_PLAN_REQUEST_SCHEMA, WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA, WORKSPACE_CODING_TURN_REQUEST_SCHEMA, WORKSPACE_PATCH_REQUEST_SCHEMA, WORKSPACE_PATCH_RESPONSE_SCHEMA, workspacePatchValidationApprovalBinding, WorkspacePatchPlanApiRequest, WorkspaceCodingPatchPlanApiRequest, WorkspaceValidationPolicySelection, WorkspaceCodingTurnPlanningInput, parseTurnWorkspaceCodingRequest, awaitDialoguePersistence, GithubOssIngestRequest, parseGithubOssIngestRequest, boundedGithubOssIngestReceipt, workspaceCodingInputForProgramGraph, parseWorkspaceCodingPatchPlanRequest, parseWorkspacePatchPlanRequest, planWorkspacePatchApiRequest, planWorkspaceCodingPatchApiRequest, executeWorkspaceCodingTurnPlan, WorkspacePatchApiRequest, WorkspacePatchApiResponse, parseWorkspacePatchRequest, executeWorkspacePatchApiRequest, serverPatchValidationPolicy, serverPatchValidationRuntime } from "./routes-workspace-patch.js";
export { DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID, DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID } from "@scce/adapters-node";
