// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { RouteManifestEntry } from "./route-manifest.js";

/**
 * OpenAPI 3.1 generated from the route manifest (route-manifest.ts), so the
 * published contract cannot drift from the routes the server actually
 * dispatches or from their declared mutation/auth posture. Request/response
 * bodies are deliberately permissive JSON: the manifest declares routes, not
 * payload schemas, and inventing payload schemas here would be fiction.
 * The one payload shape that is contractual -- a 422 decline -- is declared.
 */
export function openApiFromRoutes(routes: readonly RouteManifestEntry[], serverUrl: string): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of routes) {
    const parameters = route.path.split("/").filter(part => part.startsWith(":")).map(part => ({
      name: part.slice(1), in: "path", required: true, schema: { type: "string" }
    }));
    const openApiPath = route.path.replace(/:([A-Za-z0-9_]+)/gu, "{$1}");
    const operation: Record<string, unknown> = {
      operationId: `${route.method.toLowerCase()}_${route.path.replace(/[^A-Za-z0-9]+/gu, "_").replace(/^_+|_+$/gu, "") || "root"}`,
      summary: route.label,
      "x-scce-mutates": route.mutates,
      "x-scce-requires-db": route.requiresDb,
      ...(parameters.length ? { parameters } : {}),
      ...(route.method !== "GET" ? {
        requestBody: { required: false, content: { "application/json": { schema: { type: "object" } } } }
      } : {}),
      responses: {
        "200": { description: "Success (JSON unless the route serves an asset or stream)." },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "422": { $ref: "#/components/responses/Decline" }
      },
      ...(route.mutates ? { security: [{ bearerAuth: [] }] } : {})
    };
    (paths[openApiPath] ??= {})[route.method.toLowerCase()] = operation;
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "SCCE local API",
      version: "3.0.0",
      description: "Generated from the server route manifest. Mutating routes require a bearer token "
        + "(SCCE_API_BEARER_TOKEN) unless the operator explicitly opted out for local development "
        + "Host headers are allowlisted (loopback, the "
        + "configured server host, and SCCE_ALLOWED_HOSTS)."
    },
    servers: [{ url: serverUrl }],
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      responses: {
        Unauthorized: { description: "Missing or invalid bearer token for a mutating or sensitive route." },
        Forbidden: { description: "Host header or browser origin is not allowlisted." },
        Decline: {
          description: "The runtime declined to answer. This is an answer, not a transport failure: "
            + "`detail` carries the typed reason record and `decline` its human rendering.",
          content: { "application/json": { schema: { $ref: "#/components/schemas/DeclineEnvelope" } } }
        }
      },
      schemas: {
        DeclineEnvelope: {
          type: "object",
          properties: {
            ok: { type: "boolean", const: false },
            status: { type: "integer", const: 422 },
            error: { type: "string", description: "Stable machine-readable decline code." },
            detail: {
              type: "object",
              description: "Typed withheld-surface or program-readiness record, including reasonId."
            },
            decline: { $ref: "#/components/schemas/Decline" }
          },
          required: ["ok", "status", "error"]
        },
        Decline: {
          type: "object",
          properties: {
            schema: { type: "string", const: "scce.decline.v1" },
            reasonId: { type: "string" },
            message: { type: "string", description: "Human rendering, suitable as the assistant reply." },
            hint: { type: "string" },
            evidenceCount: { type: "integer" }
          },
          required: ["schema", "reasonId", "message"]
        }
      }
    }
  };
}
