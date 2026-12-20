// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { resolveSecret, type readScceRuntimeConfig } from "@scce/adapters-node";
import { HttpError } from "./http-error.js";
import { routeFor, type RouteManifestEntry } from "./route-manifest.js";

type LoadedConfig = Awaited<ReturnType<typeof readScceRuntimeConfig>>;

/**
 * HTTP trust boundary for the local API, in one place:
 *
 * 1. Host allowlist (item 66). A loopback listener is still reachable by any
 *    website the owner visits via DNS rebinding, so the Host header must name
 *    loopback, the configured server host, or an operator-allowlisted host
 *    (SCCE_ALLOWED_HOSTS, comma-separated `host` or `host:port`, `*.suffix`
 *    allowed). Everything else is refused before routing.
 * 2. Token for mutating routes (item 67). Loopback is not authentication:
 *    any local process or rebinding page can POST. Mutating routes therefore
 *    require the bearer token even from loopback. The only way out is the
 *    explicit local-development opt-out SCCE_ALLOW_UNAUTHENTICATED_LOOPBACK=1
 *    (or the equivalent ApiContext flag for embedders/tests), which still
 *    only ever applies to loopback peers.
 * 3. Sensitive reads keep the previous loopback-or-token posture so the
 *    workbench can show readiness before a token is entered.
 */
export interface HttpAuthContext {
  config: LoadedConfig;
  /** Exact HTTPS origins allowed to reach this loopback API from a static Pages UI. */
  pagesOrigins?: readonly string[];
  /** Extra Host header values to allow, beyond loopback and the configured server host. */
  allowedHosts?: readonly string[];
}

export const ALLOWED_HOSTS_ENV = "SCCE_ALLOWED_HOSTS";

const PUBLIC_PATHS = new Set(["/api/manifest", "/api/openapi.json", "/api/ready", "/api/config/public"]);

export function assertHostAllowed(req: http.IncomingMessage, context: HttpAuthContext): void {
  const host = String(req.headers.host ?? "").trim();
  if (!host) throw new HttpError(400, "a Host header is required");
  if (hostAllowed(host, context)) return;
  throw new HttpError(403, `host is not allowlisted for SCCE: ${host} (set ${ALLOWED_HOSTS_ENV} to allow it)`);
}

export function hostAllowed(hostHeader: string, context: HttpAuthContext): boolean {
  const { hostname, port } = parseHostHeader(hostHeader);
  if (!hostname) return false;
  if (isLoopbackHostname(hostname)) return true;
  const configured = safeHostname(context.config?.server?.url);
  if (configured && hostname === configured) return true;
  const entries = [
    ...(context.allowedHosts ?? []),
    ...(process.env[ALLOWED_HOSTS_ENV] ?? "").split(",")
  ].map(value => value.trim().toLowerCase()).filter(Boolean);
  return entries.some(entry => {
    const parsed = parseHostHeader(entry);
    if (!parsed.hostname) return false;
    if (parsed.port && parsed.port !== port) return false;
    if (parsed.hostname.startsWith("*.")) {
      const suffix = parsed.hostname.slice(1); // ".example.com"
      return hostname.endsWith(suffix) && hostname.length > suffix.length;
    }
    return hostname === parsed.hostname;
  });
}

export function assertAuthorizedRequest(req: http.IncomingMessage, url: URL, context: HttpAuthContext): void {
  const route = routeFor(req.method ?? "GET", url.pathname);
  if (url.pathname.startsWith("/api/") && isConfiguredPagesRequest(req, context)) {
    if (!bearerAuthorized(req, context.config)) throw new HttpError(401, "a bearer token is required for SCCE Pages access");
    return;
  }
  if (isMutatingRequest(req.method ?? "GET", url.pathname, route)) {
    if (bearerAuthorized(req, context.config)) return;
    throw new HttpError(401, bearerConfigured(context.config)
      ? "a bearer token is required for mutating SCCE API routes, including from loopback"
      : "mutating SCCE API routes require a bearer <redacted>: set SCCE_API_BEARER_TOKEN (see pnpm init)");
  }
  if (!requiresApiAuth(url.pathname, route)) return;
  if (isLocalRequest(req)) return;
  if (bearerAuthorized(req, context.config)) return;
  throw new HttpError(401, "authentication required for SCCE API route");
}

/** A request mutates when the manifest says so, or when it is a non-read method under /api/. */
export function isMutatingRequest(method: string, pathname: string, route: RouteManifestEntry | undefined): boolean {
  if (route?.mutates) return true;
  if (!pathname.startsWith("/api/")) return false;
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}


export function bearerConfigured(config: LoadedConfig | undefined): boolean {
  // Partial ApiContexts (embedders, tests) may carry no config at all; the
  // env token still applies and auth must answer 401, never crash to 500.
  return Boolean(config?.security?.apiBearerToken || process.env.SCCE_API_BEARER_TOKEN);
}

export function allowedPagesOrigin(req: http.IncomingMessage, context: HttpAuthContext): string | undefined {
  const supplied = req.headers.origin;
  if (!supplied) return undefined;
  const origin = Array.isArray(supplied) ? supplied[0] : supplied;
  const allowed = context.pagesOrigins ?? configuredPagesOrigins();
  return origin && allowed.includes(origin) && isExactHttpsOrigin(origin) ? origin : undefined;
}

function configuredPagesOrigins(): readonly string[] {
  return (process.env.SCCE_PAGES_ORIGINS ?? "").split(",").map(value => value.trim()).filter(isExactHttpsOrigin);
}

function isExactHttpsOrigin(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.origin === value && parsed.pathname === "/" && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

function isConfiguredPagesRequest(req: http.IncomingMessage, context: HttpAuthContext): boolean {
  const origin = allowedPagesOrigin(req, context);
  if (!origin) return false;
  return !isSameRequestOrigin(req);
}

export function isSameRequestOrigin(req: http.IncomingMessage): boolean {
  const supplied = req.headers.origin;
  const origin = Array.isArray(supplied) ? supplied[0] : supplied;
  const host = String(req.headers.host ?? "");
  return origin === `http://${host}` || origin === `https://${host}`;
}

export function isLoopbackAddress(address: string | undefined): boolean {
  const normalized = address?.replace(/^::ffff:/u, "").toLowerCase();
  return normalized === "127.0.0.1" || normalized === "::1" || normalized === "localhost";
}

export function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/gu, "").toLowerCase();
  if (normalized === "localhost" || normalized.endsWith(".localhost") || normalized === "::1") return true;
  const parts = normalized.split(".");
  return parts.length === 4 && parts[0] === "127"
    && parts.every(part => /^\d{1,3}$/u.test(part) && Number(part) <= 255);
}

function requiresApiAuth(pathname: string, route: RouteManifestEntry | undefined): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (PUBLIC_PATHS.has(pathname)) return false;
  if (route?.mutates) return true;
  return pathname.startsWith("/api/db/")
    || pathname === "/api/tools"
    || pathname.startsWith("/api/connectors/")
    || pathname.startsWith("/api/conversation/")
    || pathname.startsWith("/api/session/")
    || pathname.startsWith("/api/workspace/")
    || pathname.startsWith("/api/project/")
    || pathname.startsWith("/api/reports/")
    || pathname.startsWith("/api/inspect")
    || pathname.startsWith("/api/replay/")
    || pathname.startsWith("/api/turn/");
}

export function isLocalRequest(req: http.IncomingMessage): boolean {
  const address = req.socket.remoteAddress?.replace(/^::ffff:/u, "") ?? "";
  return address === "127.0.0.1" || address === "::1" || address === "localhost"
    || isLoopbackHostname(address);
}

/**
 * The plaintext bearer token this server authenticates against, resolved
 * exactly as bearerAuthorized resolves it (configured value, `enc:v1:`
 * unsealed, environment fallback). Exists for the one caller that must
 * hand the token to the daemon's own served workbench page
 * (routes-http.ts's asset branch): disk clients read the token file, a
 * browser page cannot, and the alternative is the operator pasting the
 * token into a connect form. Returns undefined when no token is in force.
 */
export function resolvedApiBearerToken(config: LoadedConfig | undefined): string | undefined {
  const raw = config?.security?.apiBearerToken || process.env.SCCE_API_BEARER_TOKEN || "";
  if (!raw) return undefined;
  return raw.startsWith("enc:v1:") && config ? resolveSecret(raw, config, "SCCE API bearer token") : raw;
}

export function bearerAuthorized(req: http.IncomingMessage, config: LoadedConfig | undefined): boolean {
  const expectedRaw = config?.security?.apiBearerToken || process.env.SCCE_API_BEARER_TOKEN || "";
  if (!expectedRaw) return false;
  const supplied = authorizationBearer(req.headers.authorization);
  if (!supplied) return false;
  const expected = expectedRaw.startsWith("enc:v1:") && config
    ? resolveSecret(expectedRaw, config, "SCCE API bearer token")
    : expectedRaw;
  return timingSafeStringEqual(supplied, expected);
}

function authorizationBearer(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = /^Bearer\s+(.+)$/iu.exec(raw ?? "");
  return match?.[1]?.trim();
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function parseHostHeader(value: string): { hostname: string; port: string } {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("[")) {
    const close = trimmed.indexOf("]");
    if (close < 0) return { hostname: "", port: "" };
    const rest = trimmed.slice(close + 1);
    return { hostname: trimmed.slice(1, close), port: rest.startsWith(":") ? rest.slice(1) : "" };
  }
  const colon = trimmed.lastIndexOf(":");
  if (colon > 0 && /^\d+$/u.test(trimmed.slice(colon + 1))) {
    return { hostname: trimmed.slice(0, colon), port: trimmed.slice(colon + 1) };
  }
  return { hostname: trimmed, port: "" };
}

function safeHostname(url: string | undefined): string | undefined {
  try {
    return url ? new URL(url).hostname.replace(/^\[|\]$/gu, "").toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}
