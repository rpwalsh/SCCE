// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import http from "node:http";
import { bindHttpTurnCancellation, httpResponseClosed } from "./http-turn-cancellation.js";
import { executeConnectorOperation } from "@scce/adapters-node";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import type { JsonValue } from "@scce/kernel";
import { canonicalStringify, createHasher, toJsonValue, traceEvent } from "@scce/kernel";
import { unsupportedProgramResponseReadiness } from "./program-response-readiness.js";
import { injectWorkbenchToken, readWorkbenchAsset } from "./workbench-assets.js";
import { HttpError, httpStatusOf } from "./http-error.js";
import { allowedPagesOrigin, assertAuthorizedRequest, assertHostAllowed, isLoopbackAddress, isSameRequestOrigin, resolvedApiBearerToken } from "./http-auth.js";
import { declineViewFromDetail } from "@scce/kernel";

/** Split from routes.ts (item 74): routes-http. routes.ts is the facade; branch order and behavior unchanged. */
import { ApiContext, RequestTiming } from "./routes-context.js";
import { dispatch } from "./routes-dispatch.js";
import { reconnectingTurnStreamRequested, streamExistingTurnTask, streamGithubOssIngestResponse, streamTurnResponse, streamingGithubOssIngestRequested, streamingTurnRequested } from "./routes-streaming.js";
import { invalidateHydratedRuntimeReadiness, invalidatesHydratedRuntimeReadiness } from "./routes-turn.js";
import { localGraphqlHandler } from "./routes-vscode.js";

export async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse, context: ApiContext): Promise<void> {
  const requestId = req.headers["x-request-id"]?.toString() ?? randomUUID();
  const started = Date.now();
  const requestTiming: RequestTiming = { startedMonotonicMs: performance.now() };
  let clientCancellation: ReturnType<typeof bindHttpTurnCancellation> | undefined;
  const trace = (globalThis as any).__sccTrace;
  if (trace) traceEvent(trace, { stage: 'api.request', label: req.method + ' ' + (req.url ?? '/') });
  try {
    assertHostAllowed(req, context);
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
    const pagesOrigin = allowedPagesOrigin(req, context);
    if (req.headers.origin && !isSameRequestOrigin(req) && !pagesOrigin) throw new HttpError(403, "browser origin is not configured for SCCE Pages access");
    if (pagesOrigin) {
      res.setHeader("access-control-allow-origin", pagesOrigin);
      res.setHeader("vary", "Origin");
      if (req.method === "OPTIONS") {
        if (!isLoopbackAddress(req.socket.localAddress)) throw new HttpError(403, "Pages connector requires a loopback SCCE server");
        const requestedMethod = String(req.headers["access-control-request-method"] ?? "").toUpperCase();
        if (!(requestedMethod === "GET" || requestedMethod === "POST")) throw new HttpError(403, "Pages connector request method is not allowed");
        res.writeHead(204, {
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type, accept, x-request-id",
          "access-control-max-age": "600",
          ...(String(req.headers["access-control-request-private-network"] ?? "").toLowerCase() === "true"
            ? { "access-control-allow-private-network": "true" }
            : {})
        });
        res.end();
        return;
      }
      if (!isLoopbackAddress(req.socket.localAddress)) throw new HttpError(403, "Pages connector requires a loopback SCCE server");
    }
    assertAuthorizedRequest(req, url, context);
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(307, { location: "/workbench/", "cache-control": "no-store", "x-request-id": requestId });
      res.end();
      return;
    }
    if (url.pathname === "/api/graphql") {
      if (req.method !== "POST") throw new HttpError(405, "GraphQL uses POST");
      if (!String(req.headers["content-type"] ?? "").toLowerCase().startsWith("application/json")) throw new HttpError(415, "GraphQL requires application/json");
      const body = await readBody(req, Math.min(context.maxBodyBytes ?? 65_536, 65_536));
      const handler = await localGraphqlHandler(context);
      await handler(req, res, body, requestId);
      return;
    }
    if (req.method === "GET" && (url.pathname.startsWith("/workbench/") || url.pathname.startsWith("/scce/workbench/"))) {
      const asset = await readWorkbenchAsset(url.pathname);
      // The daemon serves its own workbench page only past the Host
      // allowlist and origin gate above, on a loopback bind; disk clients
      // read the token file, and this injection is the browser's share of
      // the same no-paste model (see workbench-assets.ts). Non-HTML assets
      // and token-less configurations pass through untouched.
      const body = asset.status === 200 ? injectWorkbenchToken(asset.body, asset.contentType, resolvedApiBearerToken(context.config)) : asset.body;
      res.writeHead(asset.status, { "content-type": asset.contentType, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(body);
      return;
    }
    const readinessMutation = invalidatesHydratedRuntimeReadiness(req.method, url.pathname);
    if (readinessMutation) invalidateHydratedRuntimeReadiness(context);
    if (reconnectingTurnStreamRequested(req, url)) {
      await streamExistingTurnTask({ req, res, url, context, requestId, started });
      return;
    }
    if (streamingTurnRequested(req, url)) {
      await streamTurnResponse({
        req,
        res,
        url,
        context,
        requestTiming,
        requestId,
        started
      });
      return;
    }
    if (streamingGithubOssIngestRequested(req, url)) {
      await streamGithubOssIngestResponse({ req, res, context, requestId, started });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/turn") {
      clientCancellation = bindHttpTurnCancellation(req, res);
      requestTiming.turnExecution = { signal: clientCancellation.signal };
    }
    const response = await dispatch(req, url, context, requestTiming);
    if (readinessMutation) invalidateHydratedRuntimeReadiness(context);
    if (clientCancellation?.signal.aborted || httpResponseClosed(res)) {
      if (trace) traceEvent(trace, { stage: "api.request.cancelled", label: req.method + " " + (req.url ?? "/"), durationMs: Date.now() - started });
      return;
    }
    send(res, response.status, response.body, response.contentType, { requestId, started });
    if (trace) traceEvent(trace, { stage: 'api.response', label: `${response.status} ${req.method} ${req.url}`, durationMs: Date.now() - started });
  } catch (error) {
    if (clientCancellation?.signal.aborted || httpResponseClosed(res)) {
      if (trace) traceEvent(trace, { stage: "api.request.cancelled", label: req.method + " " + (req.url ?? "/"), durationMs: Date.now() - started, warnings: [String(error)] });
      return;
    }
    error = domainHttpError(error);
    const status = httpStatusOf(error);
    const detail = error instanceof HttpError ? error.detail : undefined;
    // A decline is an answer: the typed record stays in `detail`, its human rendering rides alongside.
    const decline = declineViewFromDetail(detail);
    const body = {
      ok: false,
      requestId,
      error: error instanceof Error ? error.message : String(error),
      status,
      ...(detail !== undefined ? { detail } : {}),
      ...(decline ? { decline } : {})
    };
    send(res, status, JSON.stringify(body, null, 2), "application/json; charset=utf-8", { requestId, started });
    if (trace) traceEvent(trace, { stage: 'runtime.error', label: `${status} ${req.method} ${req.url}`, durationMs: Date.now() - started, warnings: [String(error)] });
  } finally { clientCancellation?.dispose(); }
}

export async function readBody(req: http.IncomingMessage, maxBytes = 8 * 1024 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const piece = Buffer.from(chunk as Buffer);
    total += piece.length;
    if (total > maxBytes) throw new HttpError(413, `request body exceeds ${maxBytes} bytes`);
    chunks.push(piece);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  const contentType = req.headers["content-type"]?.toString() ?? "";
  if (!/\bapplication\/json\b/i.test(contentType)) throw new HttpError(415, "request body must use application/json");
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) throw new HttpError(400, "invalid JSON body");
    throw error;
  }
}

export function html(body: string): { status: number; body: string; contentType: string } {
  return { status: 200, body, contentType: "text/html; charset=utf-8" };
}

export function json(value: unknown, status = 200): { status: number; body: string; contentType: string } {
  return { status, body: JSON.stringify(value), contentType: "application/json; charset=utf-8" };
}

export function pendingApproval(context: ApiContext, capabilityId: string, input: unknown): { status: number; body: string; contentType: string } {
  const pending = context.runtime.approvals.requestApproval({ capabilityId, input: toJsonValue(input), reason: "operator-approval-required" });
  return json({ ok: false, pendingApproval: pending, session: context.runtime.approvals.snapshot() }, 202);
}

export function approved(context: ApiContext, capabilityId: string, input: unknown): boolean {
  return context.runtime.approvals.isApproved({ capabilityId, input: toJsonValue(input) });
}

export function connectorOperation(context: ApiContext, req: http.IncomingMessage, capabilityId: string, payload: JsonValue): Promise<JsonValue> {
  const capability = context.runtime.capabilities.catalog().find(row => row.id === capabilityId);
  const operationKey = req.headers["idempotency-key"];
  const operationId = typeof operationKey === "string" && operationKey.trim()
    ? operationKey : capability?.mutates ? createHasher().digestHex(canonicalStringify(payload)) : randomUUID();
  return executeConnectorOperation({ capabilities: context.runtime.capabilities, approvals: context.runtime.approvals,
    ownerId: context.config.security!.informationAccess!.principalId, policy: context.config.policy,
    operationId, capabilityId, payload });
}

export function send(res: http.ServerResponse, status: number, body: string, type: string, meta: { requestId: string; started: number }): void {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-request-id": meta.requestId,
    "x-runtime-ms": String(Date.now() - meta.started)
  });
  res.end(body);
}

export function domainHttpError(error: unknown): unknown {
  const readiness = unsupportedProgramResponseReadiness(error);
  return readiness ? new HttpError(422, "runtime.declined.program_not_ready", toJsonValue(readiness)) : error;
}

export function modelDirectoryForConfig(config: ApiContext["config"]): string {
  return path.resolve(config.ingestion?.visual?.embeddings?.modelDir ?? "models");
}

export function isModelId(value: string): boolean {
  const parts = value.split("/");
  const segment = /^[A-Za-z0-9_.-]+$/u;
  return parts.length === 2 && parts.every(part => segment.test(part) && part !== "." && part !== "..");
}

export function jsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
