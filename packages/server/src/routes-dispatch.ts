// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import http from "node:http";
import { restoreFetchedCapabilityResult } from "@scce/kernel";
import { connectorOperationIdentity } from "@scce/adapters-node";
import path from "node:path";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { acquireAndTrainGithubOssRepository, completeInitialSourceBrainFromOssReport, createWorkspaceRuntime, diagnoseDocumentTools, trustedHostPatchValidationProvider, applySetting, settingsView, listLocalModels, downloadModel, removeLocalModel, formatBytes } from "@scce/adapters-node";
import type { JsonValue } from "@scce/kernel";
import { curriculumItemFromPlan, withGradedOutcome, type CreditGradedVerdict, learningConsentInput, creativeContinuationDecisionFromObservation, persistCreativeContinuationPreference, CREATIVE_CONTINUATION_OFFER_CALIBRATION_ID, listHeldSources, reviewHeldSource, summarizeForTrace, installProdCalibrations, clearProdCalibrations, prodCalibrationIds, CALIBRATION_SEARCH_IDS, SUPPORTED_PROGRAM_REPAIR_FAMILIES, canonicalStringify, createClock, createCorrectionEngine, createCorrectionObservation, createHasher, previewDialogueLearning, executiveResumePlan, persistDialogueOutcomeFromMemory, toJsonValue, type DurableExecutiveEpisode } from "@scce/kernel";
import { createDeveloperSurfaceState, hydrateApprovals, hydrateSurfaceFromTurn, routeForCommand } from "./developer-surface.js";
import { turnTaskRegistryFor } from "./turn-task-registry.js";
import { parseLocalExecutiveGoal } from "@scce/adapters-node";
import { compactIngestResult, compactWorkspaceIngestResult } from "./ingestion-response.js";
import { ROUTES } from "./route-manifest.js";
import { HttpError } from "./http-error.js";
import { openApiFromRoutes } from "./openapi.js";

/** Split from routes.ts (item 74): routes-dispatch. routes.ts is the facade; branch order and behavior unchanged. */
import { hasExactPostgresCounts, hasRequestedPostgresDetail, healthOk, isRecord, loadPostgresStatus, postgresStatusOptions, publicConfig, requireFields, stringArray, warmupSatisfied } from "./routes-compact.js";
import { ApiContext, RequestTiming } from "./routes-context.js";
import { approved, connectorOperation, isModelId, json, jsonRecord, modelDirectoryForConfig, pendingApproval, readBody } from "./routes-http.js";
import { requirePublicNetworkAcquisition, turnTaskRoute } from "./routes-streaming.js";
import { enqueueDialoguePersistence, executeApplicationTurn, invalidateHydratedRuntimeReadiness, loadCognitiveCreditRecord, persistCognitiveCredit, readConversationHistory, rememberHydratedRuntimeMarker, translationCorrectionInput, validateBenchmark, validatedInterpretationCorrection } from "./routes-turn.js";
import { boundedNumber, numberParam, parseInspect, validateCausalAnalysisRequest, validateCausalDiscoveryRequest, validateCodebaseIngest, validateIngest, validateTrain, workspaceOptions, workspaceOptionsFromUrl } from "./routes-validate.js";
import { executeWorkspaceActionPolicyRegistration, executeWorkspaceCodeEdit } from "./routes-vscode.js";
import { boundedGithubOssIngestReceipt, executeWorkspacePatchApiRequest, parseGithubOssIngestRequest, parseWorkspaceCodingPatchPlanRequest, parseWorkspacePatchPlanRequest, parseWorkspacePatchRequest, planWorkspaceCodingPatchApiRequest, planWorkspacePatchApiRequest, resolveWorkspacePatchValidationPolicy, workspacePatchValidationApprovalBinding } from "./routes-workspace-patch.js";

export async function dispatch(
  req: http.IncomingMessage,
  url: URL,
  context: ApiContext,
  requestTiming: RequestTiming,
  preloadedBody?: unknown
): Promise<{ status: number; body: string; contentType: string }> {
  if (req.method === "GET" && url.pathname === "/health") {
    const status = { verify: await context.runtime.storage.verify() };
    const ok = healthOk(status);
    return json({ ok, db: status, postgres: status.verify, serverUrl: context.config.server.url }, ok ? 200 : 503);
  }
  if (req.method === "GET" && url.pathname === "/api/manifest") {
    // What code repair this build actually supports, with its own stated limits, is part of the contract a client
    // needs before it composes a request. The descriptor set existed and was published nowhere.
    return json({ routes: ROUTES, serverUrl: context.config.server.url, programRepairFamilies: SUPPORTED_PROGRAM_REPAIR_FAMILIES, openapi: "/api/openapi.json" });
  }
  if (req.method === "GET" && url.pathname === "/api/openapi.json") {
    return json(openApiFromRoutes(ROUTES, context.config.server.url));
  }
  if (req.method === "GET" && url.pathname === "/api/brain/status") return json(await context.runtime.kernel.inspect("brain"));
  if (req.method === "GET" && url.pathname === "/api/language/finalization") return json(await context.runtime.kernel.languageIdentityManifest());
  if (req.method === "GET" && url.pathname === "/api/ready") {
    const options = postgresStatusOptions(url);
    const warmup = context.startupReadiness.snapshot();
    // Warmup itself already answers "not ready" from in-memory state --
    // no DB round trip needed to know that, and warmup is exactly when
    // the connection pool is under its heaviest load. Live-verified: this
    // endpoint's own DB status query was hanging behind warmup's own
    // queries, so the one route whose job is answering "is it ready yet"
    // could not respond WHILE the system was busy, which is precisely
    // when a caller most needs a fast answer.
    if (!warmupSatisfied(warmup)) {
      invalidateHydratedRuntimeReadiness(context);
      return json({ ok: false, warmup, postgres: undefined, exactCounts: false, serverUrl: context.config.server.url, manifest: ROUTES.length }, 503);
    }
    const postgres = await loadPostgresStatus(context.runtime, options);
    const exactCounts = hasExactPostgresCounts(postgres);
    const ok = healthOk(postgres) && hasRequestedPostgresDetail(postgres, options) && rememberHydratedRuntimeMarker(context, postgres);
    if (!ok) invalidateHydratedRuntimeReadiness(context);
    return json({ ok, warmup, postgres, exactCounts, serverUrl: context.config.server.url, manifest: ROUTES.length }, ok ? 200 : 503);
  }
  // Calibration surface, off unless SCCE_ALLOW_CALIBRATION_API=1. A fitter has to evaluate one id at many
  // values; restarting the server for each turns a fit into an overnight job and changes nothing else about
  // the measurement. Values are installed exactly as a production profile installs them, and ids no call site
  // reads are reported rather than applied.
  if (req.method === "POST" && url.pathname === "/api/calibrations") {
    if (process.env.SCCE_ALLOW_CALIBRATION_API !== "1") return json({ error: "calibration api disabled" }, 404);
    const body = await readBody(req) as { calibrations?: Record<string, number>; reset?: boolean };
    if (body?.reset) clearProdCalibrations();
    const result = body?.calibrations ? installProdCalibrations(body.calibrations) : { installed: [], ignored: [] };
    return json({ ok: true, installed: result.installed, ignored: result.ignored, active: prodCalibrationIds() });
  }
  if (req.method === "GET" && url.pathname === "/api/calibrations") {
    if (process.env.SCCE_ALLOW_CALIBRATION_API !== "1") return json({ error: "calibration api disabled" }, 404);
    return json({ ok: true, active: prodCalibrationIds(), searchable: CALIBRATION_SEARCH_IDS.length });
  }
  if (req.method === "POST" && url.pathname === "/api/db/init") {
    await context.runtime.storage.migrate();
    return json({ ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/db/migrate") {
    await context.runtime.storage.migrate();
    return json({ ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/executive/run") {
    let request;
    try { request = parseLocalExecutiveGoal(await readBody(req, context.maxBodyBytes)); }
    catch (error) { throw new HttpError(400, error instanceof Error ? error.message : String(error)); }
    const result = await context.runtime.runExecutiveGoal(request);
    if (result.disposition === "not_ready" && !approved(context, "process.build_test", request)) return pendingApproval(context, "process.build_test", request);
    return json(result);
  }
  if (req.method === "GET" && url.pathname === "/api/executive/resume") {
    // What a restart would have to pick up for one episode: invocations still in flight, attempts awaiting an
    // outcome, tasks ready to run, and tasks whose rollback is ready. Reporting only; nothing is dispatched here.
    const episodeId = url.searchParams.get("episodeId")?.trim();
    if (!episodeId) throw new HttpError(400, "episodeId is required");
    const executive = context.runtime.executive;
    if (!executive) throw new HttpError(409, "no durable executive episode store is configured");
    const state = await executive.load(episodeId as Parameters<DurableExecutiveEpisode["load"]>[0]);
    return json({ episodeId, ...executiveResumePlan(state) });
  }
  if (req.method === "GET" && url.pathname === "/api/db/verify") return json(await context.runtime.storage.verify());
  if (req.method === "GET" && url.pathname === "/api/db/stats") return json(await context.runtime.storage.stats());
  if (req.method === "GET" && url.pathname === "/api/tools") return json(await diagnoseDocumentTools(context.config));
  if (req.method === "GET" && url.pathname === "/api/session/approvals") return json(context.runtime.approvals.snapshot());
  if (req.method === "GET" && url.pathname === "/api/conversation/history") return json(await readConversationHistory(context, url));
  if (req.method === "POST" && url.pathname === "/api/session/approve") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["planId"]);
    return json({ approved: context.runtime.approvals.approve(String(body.planId)), session: context.runtime.approvals.snapshot() });
  }
  if (req.method === "POST" && url.pathname === "/api/session/operator-grant") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["enabled"]);
    return json(context.runtime.approvals.setTemporaryOperatorGrant(Boolean(body.enabled), {
      ...(Array.isArray(body.capabilityIds) ? { capabilityIds: body.capabilityIds.map(String) } : {}),
      ...(Number.isFinite(Number(body.ttlMs)) && body.ttlMs !== undefined ? { ttlMs: Number(body.ttlMs) } : {})
    }));
  }
  if (req.method === "GET" && url.pathname === "/api/connectors/quota") return json(context.runtime.connectors.audit());
  if (req.method === "POST" && url.pathname === "/api/connectors/search") {
    requirePublicNetworkAcquisition();
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["query"]);
    return json(await connectorOperation(context, req, "network.search", { query: String(body.query), limit: Number(body.limit ?? 10) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/fetch") {
    requirePublicNetworkAcquisition();
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["uri"]);
    const fetched = await restoreFetchedCapabilityResult(await connectorOperation(context, req, "network.fetch", { uri: String(body.uri) }), context.runtime.storage.blobs);
    const derivative = fetched.evidenceDerivative;
    return json({
      uri: fetched.uri,
      mediaType: fetched.mediaType,
      metadata: summarizeForTrace(fetched.metadata, 8192),
      bytes: {
        byteLength: fetched.bytes.byteLength,
        sha256: createHash("sha256").update(fetched.bytes).digest("hex"),
        previewUtf8: new TextDecoder().decode(fetched.bytes.slice(0, 4096))
      },
      evidenceDerivative: derivative ? {
        kind: derivative.kind,
        transformId: derivative.transformId.slice(0, 256),
        originalCoordinateSpace: derivative.originalCoordinateSpace,
        byteLength: derivative.bytes.byteLength,
        sha256: createHash("sha256").update(derivative.bytes).digest("hex"),
        previewUtf8: new TextDecoder().decode(derivative.bytes.slice(0, 4096)),
        redactionIntervalCount: derivative.redactionMap.length
      } : undefined
    });
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/search") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["query"]);
    return json(await connectorOperation(context, req, "outlook.search_mail", { query: String(body.query), limit: Number(body.limit ?? 25) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/read") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["messageId"]);
    return json(await connectorOperation(context, req, "outlook.read_mail", { messageId: String(body.messageId) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/draft") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["to", "subject", "body"]);
    const input = { to: stringArray(body.to), subject: String(body.subject), body: String(body.body), ...(body.cc ? { cc: stringArray(body.cc) } : {}) };
    if (!approved(context, "outlook.create_draft", input)) return pendingApproval(context, "outlook.create_draft", input);
    return json(await connectorOperation(context, req, "outlook.create_draft", toJsonValue(input)));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/draft/rollback") {
    // Symmetric to calendar rollback below: creating the draft declared outlook.delete_draft as its
    // compensation (connector-capabilities.ts), but no route exposed the rollback, so a created draft had no undo.
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["to", "subject", "body"]);
    const input = { to: stringArray(body.to), subject: String(body.subject), body: String(body.body), ...(body.cc ? { cc: stringArray(body.cc) } : {}) };
    if (!approved(context, "outlook.create_draft", input)) return pendingApproval(context, "outlook.create_draft", input);
    const ownerId = context.config.security!.informationAccess!.principalId;
    const operationKey = req.headers["idempotency-key"];
    const operationId = typeof operationKey === "string" && operationKey.trim() ? operationKey : createHasher().digestHex(canonicalStringify(toJsonValue(input)));
    const identity = connectorOperationIdentity({ ownerId, operationId, capabilityId: "outlook.create_draft" });
    const result = await context.runtime.capabilities.rollback(identity);
    return json({ disposition: result.disposition });
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/send") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["messageId"]);
    const input = { messageId: String(body.messageId) };
    if (!approved(context, "outlook.send_mail", input)) return pendingApproval(context, "outlook.send_mail", input);
    return json(await connectorOperation(context, req, "outlook.send_mail", input));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/calendar") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["start", "end"]);
    return json(await connectorOperation(context, req, "outlook.read_calendar", { start: String(body.start), end: String(body.end) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/calendar/create") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["subject", "start", "end"]);
    const input = { subject: String(body.subject), start: String(body.start), end: String(body.end), ...(body.attendees ? { attendees: stringArray(body.attendees) } : {}), ...(body.body ? { body: String(body.body) } : {}) };
    if (!approved(context, "outlook.create_calendar_event", input)) return pendingApproval(context, "outlook.create_calendar_event", input);
    return json(await connectorOperation(context, req, "outlook.create_calendar_event", toJsonValue(input)));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/calendar/rollback") {
    // Creating the event was durable and reversible on paper: the executive records the attempt and the rollback
    // path was written with it. Nothing exposed the rollback, so the one mutating calendar action had no undo.
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["subject", "start", "end"]);
    const input = { subject: String(body.subject), start: String(body.start), end: String(body.end), ...(body.attendees ? { attendees: stringArray(body.attendees) } : {}), ...(body.body ? { body: String(body.body) } : {}) };
    if (!approved(context, "outlook.create_calendar_event", input)) return pendingApproval(context, "outlook.create_calendar_event", input);
    const ownerId = context.config.security!.informationAccess!.principalId;
    const operationKey = req.headers["idempotency-key"];
    const operationId = typeof operationKey === "string" && operationKey.trim() ? operationKey : createHasher().digestHex(canonicalStringify(toJsonValue(input)));
    const identity = connectorOperationIdentity({ ownerId, operationId, capabilityId: "outlook.create_calendar_event" });
    const result = await context.runtime.capabilities.rollback(identity);
    return json({ disposition: result.disposition });
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/outlook/contacts") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body)) throw new HttpError(400, "contacts body must be an object");
    return json(await connectorOperation(context, req, "outlook.read_contacts", typeof body.query === "string" ? { query: body.query } : {}));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/youtube/search") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["query"]);
    return json(await connectorOperation(context, req, "youtube.search", { query: String(body.query), limit: Number(body.limit ?? 10) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/youtube/video") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["videoId"]);
    return json(await connectorOperation(context, req, "youtube.read_video_metadata", { videoId: String(body.videoId) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/youtube/channel") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["channelId"]);
    return json(await connectorOperation(context, req, "youtube.read_channel_metadata", { channelId: String(body.channelId) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/youtube/comments") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["videoId"]);
    return json(await connectorOperation(context, req, "youtube.read_comments", { videoId: String(body.videoId), limit: Number(body.limit ?? 50) }));
  }
  if (req.method === "POST" && url.pathname === "/api/connectors/telephone/call") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["to", "twiml"]);
    const input = { to: String(body.to), twiml: String(body.twiml) };
    if (!approved(context, "telephone.call", input)) return pendingApproval(context, "telephone.call", input);
    return json(await connectorOperation(context, req, "telephone.call", input));
  }
  if (req.method === "GET" && url.pathname === "/api/config/public") return json(publicConfig(context.config));
  if (req.method === "POST" && url.pathname === "/api/ingest") {
    const result = await context.runtime.kernel.ingest(validateIngest(await readBody(req, context.maxBodyBytes)));
    return json(url.searchParams.get("full") === "1" ? result : compactIngestResult(result));
  }
  if (req.method === "POST" && url.pathname === "/api/ingest/github") {
    requirePublicNetworkAcquisition();
    const request = parseGithubOssIngestRequest(preloadedBody ?? await readBody(req, context.maxBodyBytes));
    const acquire = context.githubOssAcquisition ?? acquireAndTrainGithubOssRepository;
    const report = await acquire({
      storage: context.runtime.storage,
      remoteUrl: request.remoteUrl,
      commitSha: request.commitSha,
      training: {
        onSourceBrainTrainingComplete: training => completeInitialSourceBrainFromOssReport({
          storage: context.runtime.storage,
          informationLabel: context.config.security!.defaultSourceInformationLabel!,
          report: training,
          sourceId: `github:${request.remoteUrl}#${request.commitSha}`,
          sourceSchema: "scce.github-oss-snapshot.v1",
          rootPath: `${request.remoteUrl.replace(/\.git$/u, "")}/tree/${request.commitSha}`,
          configuration: {
            remoteUrl: request.remoteUrl,
            commitSha: request.commitSha,
            bounds: { maxFiles: 2000, maxFileBytes: 1_000_000, maxTotalBytes: 50_000_000, maxDepth: 12 },
            includeDocs: true,
            includeSource: true
          }
        })
      }
    });
    if (report.training.sourceBrainBuild?.status === "activated") {
      await context.runtime.kernel.refreshAfterBrainActivation();
      invalidateHydratedRuntimeReadiness(context);
    }
    return json(boundedGithubOssIngestReceipt(report));
  }
  if (req.method === "POST" && url.pathname === "/api/session/reject") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body) || typeof body.planId !== "string" || !body.planId.trim()) throw new HttpError(400, "session rejection requires planId");
    return json({ rejected: context.runtime.approvals.reject(body.planId), session: context.runtime.approvals.snapshot() });
  }
  if (req.method === "POST" && url.pathname === "/api/codebase/ingest") {
    const result = await context.runtime.kernel.ingest(validateCodebaseIngest(await readBody(req, context.maxBodyBytes)));
    return json(url.searchParams.get("full") === "1" ? result : compactIngestResult(result));
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/init") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["path"]);
    return json(await createWorkspaceRuntime(context).init(String(body.path), workspaceOptions(body)));
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/actions/register") {
    const registered = await executeWorkspaceActionPolicyRegistration(context, await readBody(req, context.maxBodyBytes));
    return json({ workspaceActionContext: registered });
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/ingest") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body)) throw new HttpError(400, "workspace ingest body must be an object");
    const result = await createWorkspaceRuntime(context).ingest(typeof body.path === "string" ? body.path : undefined, workspaceOptions(body));
    return json(url.searchParams.get("full") === "1" ? result : compactWorkspaceIngestResult(result));
  }
  if (req.method === "GET" && url.pathname === "/api/workspace/sources") {
    const workspace = await context.runtime.storage.workspace.latestWorkspace();
    if (!workspace) return json({ workspace: null, sources: [] });
    return json({ workspace, sources: await context.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: numberParam(url, "limit", 10000) }) });
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/ask") {
    const body = requireFields(await readBody(req, context.maxBodyBytes), ["question"]);
    return json(await createWorkspaceRuntime(context).answer(String(body.question), typeof body.path === "string" ? body.path : undefined, workspaceOptions(body)));
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/outcome") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body)) throw new HttpError(400, "workspace outcome body must be an object");
    const status = body.status;
    if (status !== "accepted" && status !== "rejected" && status !== "corrected") throw new HttpError(400, "workspace outcome requires status accepted|rejected|corrected");
    return json(await createWorkspaceRuntime(context).recordOutcome({
      status,
      correctionText: typeof body.correctionText === "string" ? body.correctionText : undefined,
      reportId: typeof body.reportId === "string" ? body.reportId : undefined,
      conversationId: typeof body.conversationId === "string" ? body.conversationId : undefined,
      promptText: typeof body.promptText === "string" ? body.promptText : undefined
    }, typeof body.path === "string" ? body.path : undefined, workspaceOptions(body)));
  }
  if (req.method === "GET" && url.pathname === "/api/workspace/code/validation-policies") {
    const policies = (context.config.runtime.patchValidation?.policies ?? []).map(configured => {
      const policy = resolveWorkspacePatchValidationPolicy(context, configured.id);
      return { id: policy.id, checks: [...new Set(policy.commands.flatMap(command => command.checkIds ?? []))] };
    });
    return json({ policies, provider: context.config.runtime.patchValidation?.provider ?? "trusted-host" });
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/code") {
    const result = await executeWorkspaceCodeEdit(context, jsonRecord(await readBody(req, context.maxBodyBytes)));
    return json(result as JsonValue, result && typeof result === "object" && "pendingApproval" in result ? 202 : 200);
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/patch/plan") {
    const request = parseWorkspacePatchPlanRequest(await readBody(req, context.maxBodyBytes), { resolveValidationPolicy: id => resolveWorkspacePatchValidationPolicy(context, id) });
    return json(await planWorkspacePatchApiRequest(context, request));
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/patch/plan/request") {
    const request = parseWorkspaceCodingPatchPlanRequest(await readBody(req, context.maxBodyBytes), { resolveValidationPolicy: id => resolveWorkspacePatchValidationPolicy(context, id) });
    return json(await planWorkspaceCodingPatchApiRequest(context, request));
  }
  if (req.method === "POST" && url.pathname === "/api/workspace/patch") {
    if (context.config.policy.allowMutation !== true) throw new HttpError(403, "workspace patch application is disabled by config.policy.allowMutation");
    const request = parseWorkspacePatchRequest(await readBody(req, context.maxBodyBytes));
    const workspace = await context.runtime.storage.workspace.latestWorkspace();
    if (!workspace) throw new HttpError(409, "workspace patch requires an initialized workspace");
    if (workspace.id !== request.workspaceId) throw new HttpError(409, "workspaceId does not identify the latest initialized workspace");
    const policy = resolveWorkspacePatchValidationPolicy(context, request.validationPolicyId);
    const provider = context.patchValidation?.provider ?? trustedHostPatchValidationProvider;
    const approvalInput = {
      workspaceId: request.workspaceId,
      planHash: request.plan.planHash,
      validationPolicyId: request.validationPolicyId,
      validationBinding: workspacePatchValidationApprovalBinding(policy, provider)
    };
    if (!approved(context, "workspace.patch.apply", approvalInput)) return pendingApproval(context, "workspace.patch.apply", approvalInput);
    return json(await executeWorkspacePatchApiRequest({
      request,
      workspace,
      allowedRoots: context.config.runtime.allowedRoots,
      policy,
      provider,
      executive: context.runtime.executive,
      ownerId: context.config.security?.informationAccess?.principalId,
      events: context.runtime.storage.events,
      refreshWorkspace: () => createWorkspaceRuntime(context).ingest(workspace.rootPath)
    }));
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/project/")) {
    const project = await createWorkspaceRuntime(context).project(url.searchParams.get("path") ?? undefined, workspaceOptionsFromUrl(url));
    const target = url.pathname.slice("/api/project/".length);
    if (target === "summary") return json({ schema: "scce.project.summary.v1", workspace: project.workspace, summary: project.summary });
    if (target === "map") return json({ schema: "scce.project.map.v1", workspace: project.workspace, map: project.map });
    if (target === "symbols") return json({ schema: "scce.project.symbols.v1", workspace: project.workspace, symbols: project.symbols });
    if (target === "gaps") return json({ schema: "scce.project.gaps.v1", workspace: project.workspace, gaps: project.gaps });
    if (target === "contradictions") return json({ schema: "scce.project.contradictions.v1", workspace: project.workspace, contradictions: project.contradictions });
    if (target === "tasks") return json({ schema: "scce.project.tasks.v1", workspace: project.workspace, tasks: project.tasks });
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/reports/")) {
    const runtime = createWorkspaceRuntime(context);
    const target = url.pathname.slice("/api/reports/".length);
    if (target === "brief") return json(await runtime.report("brief", url.searchParams.get("path") ?? undefined, workspaceOptionsFromUrl(url)));
    if (target === "patch-plan") return json(await runtime.report("patch_plan", url.searchParams.get("path") ?? undefined, workspaceOptionsFromUrl(url)));
    if (target === "handoff") return json(await runtime.report("handoff", url.searchParams.get("path") ?? undefined, workspaceOptionsFromUrl(url)));
    if (target === "review") return json(await runtime.report("review", url.searchParams.get("path") ?? undefined, workspaceOptionsFromUrl(url)));
  }
  if (req.method === "POST" && url.pathname === "/api/train") return json(await context.runtime.kernel.train(validateTrain(await readBody(req, context.maxBodyBytes))));
  if (req.method === "POST" && url.pathname === "/api/causal/analyze") return json(await context.runtime.kernel.analyzeCausalEffect(validateCausalAnalysisRequest(await readBody(req, context.maxBodyBytes))));
  if (req.method === "POST" && url.pathname === "/api/causal/discover") return json(await context.runtime.kernel.discoverCausalStructure(validateCausalDiscoveryRequest(await readBody(req, context.maxBodyBytes))));
  // Phase 6/8: settings and local-model management through the shared schema.
  if (url.pathname === "/api/settings" && (req.method === "GET" || req.method === "POST")) {
    const configPath = path.resolve(context.configPath ?? "scce.config.json");
    const raw = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
    if (req.method === "POST") {
      const body = jsonRecord(await readBody(req, context.maxBodyBytes));
      const key = typeof body.key === "string" ? body.key : "";
      const value = applySetting(raw, key, body.value === undefined || body.value === null ? "" : String(body.value));
      await writeFile(configPath, `${JSON.stringify(raw, null, 2)}
`, "utf8");
      return json({ schema: "scce.settings.update.v1", key, value, configPath, restartRequired: true });
    }
    return json({ schema: "scce.settings.view.v1", configPath, fields: settingsView(raw) });
  }
  if (url.pathname === "/api/learning/curriculum" && req.method === "GET") {
    const items = context.runtime.approvals.snapshot().pending.map(record => curriculumItemFromPlan({ id: record.planId as never, capabilityId: record.capabilityId, input: record.input })).filter(Boolean);
    return json({ schema: "scce.learning.curriculum.v1", items });
  }
  if (url.pathname === "/api/learning/pursue" && req.method === "POST") {
    const body = jsonRecord(await readBody(req, context.maxBodyBytes));
    const planId = typeof body.planId === "string" ? body.planId.trim() : "";
    const record = context.runtime.approvals.snapshot().pending.find(item => item.planId === planId);
    const item = record ? curriculumItemFromPlan({ id: record.planId as never, capabilityId: record.capabilityId, input: record.input }) : undefined;
    if (!item) throw new HttpError(404, "no pending curriculum item with that planId");
    context.runtime.approvals.approve(planId);
    const consent = context.runtime.approvals.requestApproval({ capabilityId: "network.search", input: learningConsentInput(item.query, createHasher()), reason: "owner-consent-required" });
    context.runtime.approvals.approve(consent.planId);
    const result = await context.runtime.kernel.turn({ text: item.query, metadata: { conversationId: `curriculum:${planId}`, sessionId: `curriculum:${planId}` } });
    return json({ schema: "scce.learning.pursue.v1", item, answer: result.answer, runtimeMotion: result.runtimeMotion ?? null, held: await listHeldSources(context.runtime.storage, 20) });
  }
  if (url.pathname === "/api/learning/held" && req.method === "GET") {
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 20));
    return json({ schema: "scce.learning.held.v1", held: await listHeldSources(context.runtime.storage, limit) });
  }
  if (url.pathname === "/api/learning/review" && req.method === "POST") {
    const body = jsonRecord(await readBody(req, context.maxBodyBytes));
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const decision = body.decision === "promoted" || body.decision === "rejected" ? body.decision : undefined;
    if (!id || !decision) throw new HttpError(400, "id and decision (promoted|rejected) are required");
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 500) : undefined;
    try {
      const review = await reviewHeldSource(context.runtime.storage, { id, decision, reason, reviewer: "owner" }, context.runtime.kernel);
      return json({ schema: "scce.learning.review.v1", review });
    } catch (error) {
      throw new HttpError(/not found/u.test(String(error)) ? 404 : 409, error instanceof Error ? error.message : String(error));
    }
  }
  if (url.pathname === "/api/learning/about-me" && req.method === "GET") {
    const conversationId = (url.searchParams.get("conversationId") ?? "").trim();
    if (!conversationId) throw new HttpError(400, "conversationId is required");
    const limitParam = url.searchParams.get("limit");
    const limit = limitParam === null ? undefined : boundedNumber(Number(limitParam), "limit", 1, 500);
    const [claims, dialogue] = await Promise.all([
      context.runtime.kernel.listUserModelClaims({ conversationId, ...(limit === undefined ? {} : { limit }) }),
      // The style profile is learned separately from the claim store and moves on every accepted or rejected turn;
      // showing one without the other answers half of "what have you learned about me".
      previewDialogueLearning({ store: context.runtime.storage.dialogueMemory, conversationId, ...(limit === undefined ? {} : { limit }) })
    ]);
    return json({ ...claims, dialogue });
  }
  if (url.pathname === "/api/learning/forget" && req.method === "POST") {
    const body = jsonRecord(await readBody(req, context.maxBodyBytes));
    const conversationId = typeof body.conversationId === "string" ? body.conversationId.trim() : "";
    const claimId = typeof body.claimId === "string" ? body.claimId.trim() : "";
    if (!conversationId || !claimId) throw new HttpError(400, "conversationId and claimId are required");
    const result = await context.runtime.kernel.forgetUserModelClaim({ conversationId, claimId });
    if (!result.removed && result.reason === "unknown_claim") throw new HttpError(404, `no claim ${claimId} in conversation ${conversationId}`);
    if (!result.removed) throw new HttpError(501, "this deployment's claim store cannot delete");
    return json({ schema: "scce.learning.forget.v1", ...result, store: undefined, claims: [...result.store.claims.values()] });
  }
  if (url.pathname === "/api/models" && req.method === "GET") {
    const modelDir = modelDirectoryForConfig(context.config);
    const models = await listLocalModels(modelDir);
    const active = [context.config.ingestion?.visual?.embeddings?.modelId].filter(Boolean);
    return json({ schema: "scce.models.list.v1", modelDir, models: models.map(model => ({ ...model, active: active.includes(model.id), size: formatBytes(model.bytes) })), totalBytes: models.reduce((sum, model) => sum + model.bytes, 0) });
  }
  if (url.pathname === "/api/models/download" && req.method === "POST") {
    const body = jsonRecord(await readBody(req, context.maxBodyBytes));
    const modelId = typeof body.modelId === "string" ? body.modelId : "";
    if (!isModelId(modelId)) throw new HttpError(400, "modelId must be org/name");
    const record = await downloadModel({ modelDir: modelDirectoryForConfig(context.config), modelId, kind: "clip" });
    return json({ schema: "scce.models.download.v1", model: { ...record, size: formatBytes(record.bytes) } });
  }
  if (url.pathname === "/api/models/remove" && req.method === "POST") {
    const body = jsonRecord(await readBody(req, context.maxBodyBytes));
    const modelId = typeof body.modelId === "string" ? body.modelId : "";
    if (!isModelId(modelId)) throw new HttpError(400, "modelId must be org/name");
    const removed = await removeLocalModel(modelDirectoryForConfig(context.config), modelId);
    return json({ schema: "scce.models.remove.v1", modelId, removed });
  }
  if (req.method === "POST" && url.pathname === "/api/turn") {
    return executeApplicationTurn(context, preloadedBody ?? await readBody(req, context.maxBodyBytes), requestTiming, url.searchParams.get("full") === "1");
  }
  // A graded run's verdict is an EXTERNAL judgement, kept separate from accepted/rejected/corrected, which mean
  // a person said so. Re-stamps the persisted credit record and its per-stage rows with source outcome.source.graded.
  if (req.method === "POST" && url.pathname === "/api/turn/graded") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body)) throw new HttpError(400, "graded outcome body must be an object");
    const episodeId = typeof body.episodeId === "string" && body.episodeId.trim() ? body.episodeId.trim() : undefined;
    const verdict = typeof body.verdict === "string" && body.verdict.trim() ? body.verdict.trim() : undefined;
    if (!episodeId) throw new HttpError(400, "graded outcome requires episodeId");
    if (!verdict) throw new HttpError(400, "graded outcome requires verdict");
    const conversationId = typeof body.conversationId === "string" && body.conversationId.trim() ? body.conversationId.trim() : "conversation.default";
    const graded: CreditGradedVerdict = {
      suiteId: typeof body.suiteId === "string" ? body.suiteId : "",
      itemId: typeof body.itemId === "string" ? body.itemId : "",
      verdict,
      declined: body.declined === true
    };
    const stamped = await enqueueDialoguePersistence(conversationId, async () => {
      const record = await loadCognitiveCreditRecord(context, episodeId);
      if (!record) throw new HttpError(404, "no cognitive credit record for that episode");
      const next = withGradedOutcome(record, graded);
      await persistCognitiveCredit(context, next);
      return next;
    });
    return json({ ok: true, creditRecordId: stamped.id, episodeId, outcome: toJsonValue(stamped.outcome as unknown as JsonValue) });
  }
  if (req.method === "POST" && url.pathname === "/api/turn/outcome") {
    const body = await readBody(req, context.maxBodyBytes);
    if (!isRecord(body)) throw new HttpError(400, "turn outcome body must be an object");
    const status = body.status;
    if (status !== "accepted" && status !== "rejected" && status !== "corrected") throw new HttpError(400, "turn outcome requires status accepted|rejected|corrected");
    const conversationId = typeof body.conversationId === "string" && body.conversationId.trim() ? body.conversationId.trim() : undefined;
    if (!conversationId) throw new HttpError(400, "turn outcome requires conversationId");
    const turnId = typeof body.turnId === "string" && body.turnId.trim()
      ? body.turnId.trim()
      : typeof body.episodeId === "string" && body.episodeId.trim()
        ? body.episodeId.trim()
        : undefined;
    const correctionText = typeof body.correctionText === "string" && body.correctionText.trim()
      ? body.correctionText
      : undefined;
    const typedInterpretationCorrectionRequested = status === "corrected" && body.interpretationCorrection !== undefined;
    if (typedInterpretationCorrectionRequested && !turnId) {
      throw new HttpError(422, "typed interpretation correction requires turnId");
    }
    const translation = translationCorrectionInput(body);
    const alignment = translation
      ? createCorrectionEngine({ clock: createClock() }).recordFeedback({
        episodeId: (turnId ?? conversationId) as never,
        ...translation,
        evidenceIds: [] as never[]
      })
      : undefined;
    const persistedCorrectionText = correctionText ?? alignment?.correctedOutput;
    const correctionObservation = alignment && translation
      ? createCorrectionObservation({
        target: { kind: "translation", id: alignment.id },
        prior: { stateId: turnId, surface: alignment.previousOutput },
        corrected: { stateId: turnId, surface: alignment.correctedOutput },
        scope: {
          conversationId,
          turnId,
          sourceLanguage: translation.sourceLanguage,
          targetLanguage: translation.targetLanguage,
          sourceProfileId: translation.sourceProfileId,
          targetProfileId: translation.targetProfileId
        },
        confidence: alignment.alpha,
        cause: {
          id: "cause.translation_surface_correction.v1",
          kind: "translation_surface_correction",
          provenance: toJsonValue({ changedTerms: alignment.changedTerms, protectedTerms: alignment.protectedTerms })
        },
        provenance: { sourceRecordId: turnId, evidenceIds: [] },
        affectedModelIds: [translation.sourceProfileId, translation.targetProfileId]
      })
      : undefined;
    // Outcome admission runs behind the same per-conversation persistence
    // tail as the turn it targets. A fast correction submission can no
    // longer race the deferred cognitive-state write and fail merely because
    // the public turn response arrived first.
    const learned = await enqueueDialoguePersistence(conversationId, async () => {
      const interpretationCorrection = typedInterpretationCorrectionRequested
        ? await validatedInterpretationCorrection({
          store: context.runtime.storage.dialogueMemory,
          conversationId,
          turnId: turnId!,
          value: body.interpretationCorrection
        })
        : undefined;
      if (interpretationCorrection && !correctionText) throw new HttpError(422, "typed interpretation correction requires correctionText");
      // Translation correction evidence has its own typed, queryable store.
      // Keep the write on the same per-conversation persistence tail as the
      // dialogue outcome so a following turn cannot observe the outcome while
      // missing the alignment that caused it. The record is training evidence;
      // the translation planner still requires independently admitted target
      // evidence before it can affect a surface.
      if (alignment) await context.runtime.storage.translationCorrections?.putCorrection(alignment);
      const dialogueLearned = await persistDialogueOutcomeFromMemory({
        store: context.runtime.storage.dialogueMemory,
        conversationId,
        turnId,
        promptText: typeof body.promptText === "string" ? body.promptText : typeof body.text === "string" ? body.text : "turn outcome",
        accepted: status === "accepted",
        rejected: status === "rejected",
        corrected: status === "corrected",
        correctionText: persistedCorrectionText,
        interpretationCorrection,
        correctionObservation,
        now: Date.now()
      });
      // A creative preference is learned only from candidate identities that
      // this exact turn offered. Acceptance makes the selected candidate the
      // preferred member and supplies a real alternative. Rejection or
      // correction alone does not reveal which alternative the owner wanted;
      // those cases require an explicit preferredCandidateId.
      const offerRows = await context.runtime.storage.dialogueMemory.listCalibrationObservations({
        calibrationId: CREATIVE_CONTINUATION_OFFER_CALIBRATION_ID,
        sourceRecordId: dialogueLearned.replay.turnId,
        limit: 1
      });
      const offer = offerRows.map(creativeContinuationDecisionFromObservation).find((value): value is NonNullable<typeof value> => Boolean(value));
      const explicitPreferredCandidateId = typeof body.preferredCandidateId === "string" && body.preferredCandidateId.trim()
        ? body.preferredCandidateId.trim()
        : undefined;
      const selectedContinuationCandidateId = offer?.selectedContinuationCandidateId;
      const preferredCandidateId = status === "accepted" ? selectedContinuationCandidateId : explicitPreferredCandidateId;
      const preferred = preferredCandidateId ? offer?.offered.find(candidate => candidate.candidateId === preferredCandidateId) : undefined;
      const rejectedCandidateId = preferred && selectedContinuationCandidateId !== preferred.candidateId
        ? selectedContinuationCandidateId
        : offer?.offered.find(candidate => candidate.candidateId !== preferred?.candidateId)?.candidateId;
      const rejected = rejectedCandidateId ? offer?.offered.find(candidate => candidate.candidateId === rejectedCandidateId) : undefined;
      const creativePreferenceObservations = preferred && rejected && preferred.candidateId !== rejected.candidateId
        ? await persistCreativeContinuationPreference({
          store: context.runtime.storage.dialogueMemory,
          preference: {
            state: offer!.state,
            preferred,
            rejected,
            preferenceKind: status === "corrected" ? "corrected_original" : "accepted_rejected",
            sourceTraceId: dialogueLearned.replay.result.id,
            sourceRecordId: dialogueLearned.outcome.id,
            createdAt: Date.now()
          }
        })
        : [];
      return { ...dialogueLearned, creativePreferenceObservations };
    });
    return json({
      schema: "scce.turn.dialogue_outcome.v1",
      conversationId: learned.replay.conversationId,
      turnId: learned.replay.turnId,
      outcomeId: learned.outcome.id,
      styleSnapshotId: learned.learning.snapshot.id,
      calibrationObservationIds: [...learned.calibrationObservations, ...learned.creativePreferenceObservations].map(observation => observation.id),
      correctionId: learned.correction?.id,
      ...(alignment ? { translationAlignment: { id: alignment.id, alpha: alignment.alpha, changedTerms: alignment.changedTerms } } : {}),
      reversible: true
    });
  }
  const taskRoute = turnTaskRoute(url.pathname);
  if (taskRoute && req.method === "GET" && taskRoute.action === "status") {
    const task = await turnTaskRegistryFor(context.runtime.storage).get(taskRoute.taskId);
    if (!task) throw new HttpError(404, "turn task not found");
    return json(task);
  }
  if (taskRoute && req.method === "GET" && taskRoute.action === "surface") {
    const task = await turnTaskRegistryFor(context.runtime.storage).get(taskRoute.taskId);
    if (!task) throw new HttpError(404, "turn task not found");
    const result = [...task.frames].reverse().find(frame => frame.type === "result")?.value;
    if (result === undefined) throw new HttpError(409, "turn task has produced no result frame yet");
    const hydrated = hydrateSurfaceFromTurn(createDeveloperSurfaceState(context.config.server.url), result);
    // The same projection carries what still needs a decision and where each command actually goes, so a client
    // renders approvals and routes commands without a second copy of either table.
    const approvals = hydrateApprovals(context.runtime.approvals.snapshot());
    return json({
      ...hydrated,
      approvals: approvals.approvals,
      status: { ...hydrated.status, operatorGrant: approvals.operatorGrant },
      commandRoutes: hydrated.commands.flatMap(command => {
        const route = routeForCommand(command);
        return route ? [{ id: command.id, method: route.method, path: route.path }] : [];
      })
    });
  }
  if (taskRoute && req.method === "POST" && taskRoute.action === "cancel") {
    const task = turnTaskRegistryFor(context.runtime.storage).cancel(taskRoute.taskId);
    if (!task) throw new HttpError(404, "live turn task not found");
    return json(task, 202);
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/turn/")) return json(await context.runtime.kernel.replay(decodeURIComponent(path.basename(url.pathname)) as never));
  if (req.method === "GET" && url.pathname === "/api/inspect/grammar") {
    const limitParam = url.searchParams.get("constructionLimit");
    const limit = limitParam === null ? undefined : boundedNumber(Number(limitParam), "constructionLimit", 1, 256);
    return json(await context.runtime.kernel.inspectGenerativeStructure(limit === undefined ? {} : { constructionLimit: limit }));
  }
  if (req.method === "GET" && url.pathname === "/api/inspect/alpha") {
    const kind = url.searchParams.get("kind") as "adjacency" | "laplacian" | "normalizedLaplacian" | null;
    if (kind && kind !== "adjacency" && kind !== "laplacian" && kind !== "normalizedLaplacian") {
      throw new HttpError(400, "kind must be adjacency, laplacian or normalizedLaplacian");
    }
    const graphHash = url.searchParams.get("graphHash");
    const limitParam = url.searchParams.get("limit");
    const limit = limitParam === null ? undefined : boundedNumber(Number(limitParam), "limit", 1, 100);
    return json(await context.runtime.kernel.inspectAlphaTraces({
      ...(graphHash ? { graphHash } : {}),
      ...(limit === undefined ? {} : { limit }),
      ...(kind ? { kind } : {})
    }));
  }
  if (req.method === "GET" && url.pathname === "/api/inspect/brain") return json(await context.runtime.kernel.inspect("brain"));
  if (req.method === "GET" && url.pathname.startsWith("/api/inspect/import/")) return json(await context.runtime.kernel.inspect({ kind: "brain-import", importRunId: decodeURIComponent(path.basename(url.pathname)) }));
  if (req.method === "GET" && url.pathname === "/api/inspect") return json(await context.runtime.kernel.inspect(parseInspect(url.searchParams.get("target") ?? "last")));
  if (req.method === "GET" && url.pathname.startsWith("/api/replay/")) return json(await context.runtime.kernel.replay(decodeURIComponent(path.basename(url.pathname)) as never));
  if (req.method === "POST" && url.pathname === "/api/benchmark") return json(await context.runtime.kernel.benchmark(validateBenchmark(await readBody(req, context.maxBodyBytes))));
  throw new HttpError(404, `not_found: ${req.method ?? "GET"} ${url.pathname}`);
}

