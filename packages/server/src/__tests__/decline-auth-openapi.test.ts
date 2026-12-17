// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { afterEach, describe, expect, it, vi } from "vitest";
import type http from "node:http";
import { declineViewFromDetail, declineViewForReason } from "../decline.js";
import { assertAuthorizedRequest, assertHostAllowed, hostAllowed, isMutatingRequest } from "../http-auth.js";
import { openApiFromRoutes } from "../openapi.js";
import { ROUTES, routeFor } from "../route-manifest.js";

const config = {
  server: { url: "http://127.0.0.1:3873" },
  security: { apiBearerToken: "test-token" }
} as never;

function fakeReq(options: { method?: string; host?: string; authorization?: string; remoteAddress?: string } = {}): http.IncomingMessage {
  return {
    method: options.method ?? "POST",
    headers: {
      host: options.host ?? "127.0.0.1:3873",
      ...(options.authorization ? { authorization: options.authorization } : {})
    },
    socket: { remoteAddress: options.remoteAddress ?? "127.0.0.1", localAddress: "127.0.0.1" }
  } as unknown as http.IncomingMessage;
}

afterEach(() => vi.unstubAllEnvs());

describe("decline rendering (item 61)", () => {
  it("renders withheld reasons as human answers, keeping the typed reason", () => {
    const view = declineViewFromDetail({
      schema: "scce.runtime.withheld_surface.v1",
      reasonId: "withheld.no_admitted_evidence",
      evidenceCount: 0
    });
    expect(view?.message).toContain("don't have admitted evidence");
    expect(view?.reasonId).toBe("withheld.no_admitted_evidence");
    expect(view?.hint).toBeTruthy();
  });

  it("renders program readiness and unknown reasons without leaking raw ids as the message", () => {
    expect(declineViewFromDetail({
      schema: "scce.program.response_readiness.v1", status: "not_ready",
      reasonId: "program.readiness.unsupported_language", languageId: "rust"
    })?.message).toContain("rust");
    const unknown = declineViewForReason("withheld.some_future_reason");
    expect(unknown.message).not.toBe("withheld.some_future_reason");
    expect(unknown.reasonId).toBe("withheld.some_future_reason");
  });

  it("does not invent a decline for non-decline detail", () => {
    expect(declineViewFromDetail({ reasonId: "x" })).toBeUndefined();
    expect(declineViewFromDetail(undefined)).toBeUndefined();
    expect(declineViewFromDetail(null)).toBeUndefined();
  });
});

describe("host allowlist (item 66)", () => {
  it("allows loopback and the configured host, refuses rebinding hosts", () => {
    const context = { config };
    expect(hostAllowed("127.0.0.1:3873", context)).toBe(true);
    expect(hostAllowed("localhost:3873", context)).toBe(true);
    expect(hostAllowed("[::1]:3873", context)).toBe(true);
    expect(hostAllowed("127.0.0.2:3873", context)).toBe(true);
    expect(hostAllowed("evil.example.com", context)).toBe(false);
    expect(() => assertHostAllowed(fakeReq({ host: "evil.example.com" }), context)).toThrow(/not allowlisted/u);
  });

  it("honors SCCE_ALLOWED_HOSTS including port-scoped and wildcard entries", () => {
    vi.stubEnv("SCCE_ALLOWED_HOSTS", "brain.lan:3873, *.home.example");
    const context = { config };
    expect(hostAllowed("brain.lan:3873", context)).toBe(true);
    expect(hostAllowed("brain.lan:9999", context)).toBe(false);
    expect(hostAllowed("nas.home.example", context)).toBe(true);
    expect(hostAllowed("home.example", context)).toBe(false);
  });
});

describe("token for mutating loopback routes (item 67)", () => {
  it("requires a token for mutating routes even from loopback", () => {
    const url = new URL("http://127.0.0.1:3873/api/turn");
    expect(() => assertAuthorizedRequest(fakeReq(), url, { config })).toThrow(/bearer token is required/u);
    expect(() => assertAuthorizedRequest(fakeReq({ authorization: "Bearer test-token" }), url, { config })).not.toThrow();
    expect(() => assertAuthorizedRequest(fakeReq({ authorization: "Bearer wrong" }), url, { config })).toThrow(/bearer token/u);
  });


  it("names the fix when no token is configured at all", () => {
    vi.stubEnv("SCCE_API_BEARER_TOKEN", undefined);
    const bare = { server: { url: "http://127.0.0.1:3873" }, security: {} } as never;
    expect(() => assertAuthorizedRequest(fakeReq(), new URL("http://127.0.0.1:3873/api/turn"), { config: bare }))
      .toThrow(/SCCE_API_BEARER_TOKEN/su);
  });

  it("public and read routes keep their posture", () => {
    for (const path of ["/api/manifest", "/api/openapi.json", "/api/ready"]) {
      expect(() => assertAuthorizedRequest(fakeReq({ method: "GET" }), new URL(`http://127.0.0.1:3873${path}`), { config })).not.toThrow();
    }
    expect(isMutatingRequest("POST", "/api/graphql", routeFor("POST", "/api/graphql"))).toBe(true);
    expect(isMutatingRequest("GET", "/api/project/summary", routeFor("GET", "/api/project/summary"))).toBe(true);
    expect(isMutatingRequest("GET", "/api/manifest", routeFor("GET", "/api/manifest"))).toBe(false);
  });
});

describe("OpenAPI from the manifest (item 73)", () => {
  it("covers every manifest route with its mutation posture", () => {
    const doc = openApiFromRoutes(ROUTES, "http://127.0.0.1:3873") as {
      openapi: string;
      paths: Record<string, Record<string, { "x-scce-mutates": boolean; security?: unknown }>>;
    };
    expect(doc.openapi).toBe("3.1.0");
    for (const route of ROUTES) {
      const openApiPath = route.path.replace(/:([A-Za-z0-9_]+)/gu, "{$1}");
      const operation = doc.paths[openApiPath]?.[route.method.toLowerCase()];
      expect(operation, `${route.method} ${route.path}`).toBeDefined();
      expect(operation?.["x-scce-mutates"]).toBe(route.mutates);
      if (route.mutates) expect(operation?.security).toBeDefined();
    }
    expect(doc.paths["/api/openapi.json"]?.get).toBeDefined();
    expect(doc.paths["/api/turn/task/{id}"]?.get).toBeDefined();
  });
});
