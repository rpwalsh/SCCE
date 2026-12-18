// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import http from "node:http";
import { performance } from "node:perf_hooks";
import { acquireAndTrainGithubOssRepository, completeInitialSourceBrainFromOssReport, publicNetworkAcquisitionEnabled } from "@scce/adapters-node";
import type { JsonValue } from "@scce/kernel";
import { traceEvent } from "@scce/kernel";
import { turnTaskRegistryFor, type TurnTaskFrame } from "./turn-task-registry.js";
import { HttpError, httpStatusOf } from "./http-error.js";
import { declineViewFromDetail } from "@scce/kernel";

/** Split from routes.ts (item 74): routes-streaming. routes.ts is the facade; branch order and behavior unchanged. */
import { isRecord } from "./routes-compact.js";
import { ApiContext, INITIAL_VISIBLE_RESPONSE_DEADLINE_MS, RequestTiming, TurnProgress } from "./routes-context.js";
import { dispatch } from "./routes-dispatch.js";
import { domainHttpError, readBody } from "./routes-http.js";
import { invalidateHydratedRuntimeReadiness, isRequestedAuthority, turnTargetLanguage } from "./routes-turn.js";
import { boundedGithubOssIngestReceipt, parseGithubOssIngestRequest } from "./routes-workspace-patch.js";

export function streamingTurnRequested(req: http.IncomingMessage, url: URL): boolean {
  if (req.method !== "POST" || url.pathname !== "/api/turn") return false;
  if (url.searchParams.get("stream") === "1") return true;
  const accept = Array.isArray(req.headers.accept)
    ? req.headers.accept.join(",")
    : req.headers.accept ?? "";
  return accept.toLocaleLowerCase().includes("application/x-ndjson");
}

export function streamingGithubOssIngestRequested(req: http.IncomingMessage, url: URL): boolean {
  if (req.method !== "POST" || url.pathname !== "/api/ingest/github") return false;
  if (url.searchParams.get("stream") === "1") return true;
  const accept = Array.isArray(req.headers.accept)
    ? req.headers.accept.join(",")
    : req.headers.accept ?? "";
  return accept.toLocaleLowerCase().includes("application/x-ndjson");
}

export async function streamGithubOssIngestResponse(input: {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  context: ApiContext;
  requestId: string;
  started: number;
}): Promise<void> {
  requirePublicNetworkAcquisition();
  const body = await readBody(input.req, input.context.maxBodyBytes);
  const request = parseGithubOssIngestRequest(body);
  input.res.writeHead(200, {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-store",
    "x-accel-buffering": "no",
    "x-request-id": input.requestId,
    "transfer-encoding": "chunked"
  });
  input.res.flushHeaders();
  writeGithubOssIngestStreamFrame(input.res, {
    schema: "scce.githubOssIngestStream.v1",
    type: "accepted",
    requestId: input.requestId,
    remoteUrl: request.remoteUrl,
    commitSha: request.commitSha
  });
  try {
    const acquire = input.context.githubOssAcquisition ?? acquireAndTrainGithubOssRepository;
    const report = await acquire({
      storage: input.context.runtime.storage,
      remoteUrl: request.remoteUrl,
      commitSha: request.commitSha,
      training: {
        onSourceBrainTrainingComplete: training => completeInitialSourceBrainFromOssReport({
          storage: input.context.runtime.storage,
          informationLabel: input.context.config.security!.defaultSourceInformationLabel!,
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
      await input.context.runtime.kernel.refreshAfterBrainActivation();
      invalidateHydratedRuntimeReadiness(input.context);
    }
    writeGithubOssIngestStreamFrame(input.res, {
      schema: "scce.githubOssIngestStream.v1",
      type: "result",
      requestId: input.requestId,
      elapsedMs: Date.now() - input.started,
      receipt: boundedGithubOssIngestReceipt(report)
    });
  } catch (error) {
    writeGithubOssIngestStreamFrame(input.res, {
      schema: "scce.githubOssIngestStream.v1",
      type: "error",
      requestId: input.requestId,
      status: error instanceof HttpError ? error.status : 500,
      error: error instanceof Error ? error.message : String(error)
    });
  } finally {
    input.res.end();
  }
}

export function requirePublicNetworkAcquisition(): void {
  if (!publicNetworkAcquisitionEnabled()) {
    throw new HttpError(403, "public network acquisition refused: set SCCE_ALLOW_AUTOMATIC_WEB=1 to enable it");
  }
}

export function writeGithubOssIngestStreamFrame(res: http.ServerResponse, frame: Record<string, unknown>): void {
  if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(frame)}\n`);
}

export async function streamTurnResponse(input: {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  url: URL;
  context: ApiContext;
  requestTiming: RequestTiming;
  requestId: string;
  started: number;
}): Promise<void> {
  const { req, res, url, context, requestTiming, requestId, started } = input;
  const registry = turnTaskRegistryFor(context.runtime.storage);
  const task = registry.create({ requestId });
  const controller = registry.controller(task.taskId);
  if (!controller) throw new Error("turn task controller was not created");
  res.writeHead(200, {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-store",
    "x-accel-buffering": "no",
    "x-request-id": requestId,
    "x-scce-turn-task-id": task.taskId,
    "transfer-encoding": "chunked"
  });
  res.flushHeaders();
  requestTiming.firstVisibleFrameMonotonicMs = performance.now();
  writeTurnStreamFrame(res, turnTaskWireFrame(task.frames[0]!, {
    initialVisibleResponseDeadlineMs: INITIAL_VISIBLE_RESPONSE_DEADLINE_MS,
    elapsedMs: performance.now() - requestTiming.startedMonotonicMs,
    statusUrl: `/api/turn/task/${encodeURIComponent(task.taskId)}`,
    streamUrl: `/api/turn/task/${encodeURIComponent(task.taskId)}/stream`,
    cancelUrl: `/api/turn/task/${encodeURIComponent(task.taskId)}/cancel`
  }));
  const unsubscribe = registry.subscribe(task.taskId, frame => {
    if (frame.sequence === 1) return;
    writeTurnStreamFrame(res, turnTaskWireFrame(frame));
  });
  res.once("close", () => unsubscribe?.());
  let latestProgressPhase = "runtime.request.accepted";
  let latestProgressAtMonotonicMs = requestTiming.startedMonotonicMs;
  const appendProgress = (progress: TurnProgress): void => {
    latestProgressPhase = progress.phase;
    latestProgressAtMonotonicMs = progress.observedAtMonotonicMs;
    registry.append(task.taskId, {
      type: "progress",
      requestId,
      phase: progress.phase,
      elapsedMs: progress.observedAtMonotonicMs - requestTiming.startedMonotonicMs,
      ...(progress.answer !== undefined ? { answer: progress.answer, assistantForce: progress.assistantForce } : {}),
      cognition: progress.cognition ?? typedTurnProgress(
        progress.phase,
        progress.answer !== undefined ? "answer.settled" : "stage.boundary"
      )
    });
  };
  requestTiming.turnExecution = {
    signal: controller.signal,
    onProgress: appendProgress
  };
  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) return;
    writeTurnStreamFrame(res, {
      schema: "scce.turn_stream.v1",
      type: "progress",
      taskId: task.taskId,
      requestId,
      phase: latestProgressPhase,
      elapsedMs: performance.now() - requestTiming.startedMonotonicMs,
      cognition: typedTurnProgress(latestProgressPhase, "runtime.heartbeat", {
        lastStageElapsedMs: performance.now() - latestProgressAtMonotonicMs
      })
    });
  }, 3_000);
  heartbeat.unref();
  try {
    const body = await readBody(req, context.maxBodyBytes);
    registry.markRunning(task.taskId);
    // The accepted frame proves the stream is live; this second frame proves
    // the request body has arrived and records only typed request facts while
    // the kernel continues its lazy retrieval and proof work. Clients can
    // render this as an acknowledgement in their own language surface.
    appendProgress({
      phase: "runtime.request.received",
      observedAtMonotonicMs: performance.now(),
      cognition: initialVisibleRequestProgress(body)
    });
    const response = await dispatch(req, url, context, requestTiming, body);
    const value = response.contentType.startsWith("application/json")
      ? JSON.parse(response.body)
      : response.body;
    registry.append(task.taskId, {
      type: response.status >= 200 && response.status < 300 ? "result" : "error",
      requestId,
      status: response.status,
      elapsedMs: performance.now() - requestTiming.startedMonotonicMs,
      // dispatch already serialized this value as JSON. Canonicalizing it
      // again would rewrite NUL-bearing file contents and invalidate hashes.
      value: value as JsonValue
    });
  } catch (error) {
    error = domainHttpError(error);
    const current = await registry.get(task.taskId);
    if (current?.status !== "cancelled") {
      const status = httpStatusOf(error);
      registry.append(task.taskId, {
        type: "error",
        requestId,
        status,
        elapsedMs: performance.now() - requestTiming.startedMonotonicMs,
        error: error instanceof Error ? error.message : String(error),
        // A withheld turn is typed data, not a message: the stream must hand it on as the JSON path does,
        // with the same human decline rendering the JSON error envelope carries.
        ...(error instanceof HttpError && error.detail !== undefined ? { detail: error.detail } : {}),
        ...(declineViewFromDetail(error instanceof HttpError ? error.detail : undefined)
          ? { decline: declineViewFromDetail(error instanceof HttpError ? error.detail : undefined) as unknown as JsonValue } : {})
      });
    }
  } finally {
    clearInterval(heartbeat);
    requestTiming.turnExecution = undefined;
    await registry.drain(task.taskId);
    unsubscribe?.();
    if (!res.writableEnded) res.end();
    const trace = (globalThis as any).__sccTrace;
    if (trace) {
      traceEvent(trace, {
        stage: "api.response",
        label: `200 ${req.method} ${req.url}`,
        durationMs: Date.now() - started,
        support: {
          streaming: true,
          taskId: task.taskId,
          firstVisibleFrameMs: (requestTiming.firstVisibleFrameMonotonicMs ?? performance.now())
            - requestTiming.startedMonotonicMs
        }
      });
    }
  }
}

export function initialVisibleRequestProgress(body: unknown): JsonValue {
  const record = isRecord(body) ? body : {};
  const text = typeof record.text === "string" ? record.text : "";
  return {
    schema: "scce.turn.progress.v1",
    stateId: "request.received",
    sourceId: "request.body",
    request: {
      textChars: [...text].length,
      requestedAuthorityId: isRequestedAuthority(record.requestedAuthority) ? record.requestedAuthority : null,
      targetLanguageId: turnTargetLanguage(body) ?? null
    }
  };
}

/**
 * A stage callback without a settled answer still has useful, typed state for
 * an in-flight client. The phase is an opaque runtime stage id; the server
 * deliberately adds no natural-language interpretation or answer content.
 */
export function typedTurnProgress(
  phaseId: string,
  stateId: "stage.boundary" | "runtime.heartbeat" | "answer.settled",
  extra: Record<string, JsonValue> = {}
): JsonValue {
  return {
    schema: "scce.turn.progress.v1",
    stateId,
    phaseId,
    settled: stateId === "answer.settled",
    ...extra
  };
}

export function reconnectingTurnStreamRequested(req: http.IncomingMessage, url: URL): boolean {
  return req.method === "GET" && turnTaskRoute(url.pathname)?.action === "stream";
}

export async function streamExistingTurnTask(input: {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  url: URL;
  context: ApiContext;
  requestId: string;
  started: number;
}): Promise<void> {
  const route = turnTaskRoute(input.url.pathname);
  if (!route || route.action !== "stream") throw new HttpError(404, "turn task stream not found");
  const registry = turnTaskRegistryFor(input.context.runtime.storage);
  const task = await registry.get(route.taskId);
  if (!task) throw new HttpError(404, "turn task not found");
  const after = boundedSequence(input.url.searchParams.get("after"));
  input.res.writeHead(200, {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-store",
    "x-accel-buffering": "no",
    "x-request-id": input.requestId,
    "x-scce-turn-task-id": task.taskId,
    "transfer-encoding": "chunked"
  });
  input.res.flushHeaders();
  for (const frame of task.frames) {
    if (frame.sequence > after) writeTurnStreamFrame(input.res, turnTaskWireFrame(frame));
  }
  if (task.status === "interrupted") {
    writeTurnStreamFrame(input.res, {
      schema: "scce.turn_stream.v1",
      type: "error",
      taskId: task.taskId,
      status: 503,
      error: "turn execution was interrupted by a server restart; persisted frames remain replayable"
    });
    input.res.end();
    return;
  }
  if (task.status === "succeeded" || task.status === "failed" || task.status === "cancelled") {
    input.res.end();
    return;
  }
  let latestSequence = task.latestSequence;
  const unsubscribe = registry.subscribe(task.taskId, frame => {
    if (frame.sequence <= latestSequence) return;
    latestSequence = frame.sequence;
    writeTurnStreamFrame(input.res, turnTaskWireFrame(frame));
    if (frame.type === "result" || frame.type === "error" || frame.type === "cancelled") {
      unsubscribe?.();
      if (!input.res.writableEnded) input.res.end();
    }
  });
  if (!unsubscribe) {
    input.res.end();
    return;
  }
  const heartbeat = setInterval(() => {
    writeTurnStreamFrame(input.res, {
      schema: "scce.turn_stream.v1",
      type: "progress",
      taskId: task.taskId,
      requestId: input.requestId,
      phase: "runtime.working",
      elapsedMs: Date.now() - task.createdAt
    });
  }, 3_000);
  heartbeat.unref();
  input.res.once("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
}

export function turnTaskWireFrame(
  frame: TurnTaskFrame,
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    ...frame,
    schema: "scce.turn_stream.v1",
    ...overrides
  };
}

export function turnTaskRoute(pathname: string): { taskId: string; action: "status" | "stream" | "cancel" | "surface" } | undefined {
  const match = /^\/api\/turn\/task\/([^/]+)(?:\/(stream|cancel|surface))?$/u.exec(pathname);
  if (!match?.[1]) return undefined;
  return {
    taskId: decodeURIComponent(match[1]),
    action: match[2] === "stream" ? "stream" : match[2] === "cancel" ? "cancel" : match[2] === "surface" ? "surface" : "status"
  };
}

export function boundedSequence(value: string | null): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(parsed)));
}

export function writeTurnStreamFrame(
  res: http.ServerResponse,
  frame: Record<string, unknown>
): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`${JSON.stringify(frame)}\n`);
}

