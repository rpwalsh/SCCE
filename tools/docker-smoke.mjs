#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Docker/packaging smoke checks (item 62). No ingestion, no training.
 *
 *   node tools/docker-smoke.mjs                      static checks on Dockerfile/compose
 *   node tools/docker-smoke.mjs --url http://127.0.0.1:3874
 *        + live checks: workbench served, manifest/OpenAPI present,
 *          mutating route without a token is 401, foreign Host is 403.
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const urlArg = process.argv.indexOf("--url");
const base = urlArg >= 0 ? process.argv[urlArg + 1] : process.env.SCCE_SMOKE_URL;
const checks = [];
const check = (name, ok, detail = "") => checks.push({ name, ok: Boolean(ok), ...(detail ? { detail } : {}) });

const dockerfile = readFileSync(path.join(root, "Dockerfile"), "utf8");
check("runtime image copies workbench dist", /COPY --from=build \/app\/packages\/workbench\/dist/u.test(dockerfile));
check("runtime image copies GraphQL schema", dockerfile.includes("packages/server/schema.graphql"));
check("runtime image copies GraphQL operations", dockerfile.includes("packages/server/operations.json"));
check("runtime image copies server dist", dockerfile.includes("packages/server/dist"));
check("runtime image has healthcheck", dockerfile.includes("HEALTHCHECK"));

const compose = readFileSync(path.join(root, "compose.yaml"), "utf8");
const serverBlock = compose.split(/\n  server:\n/u)[1]?.split(/\n  \S/u)[0] ?? "";
check("compose server starts by default (no profile gate)", serverBlock.length > 0 && !serverBlock.includes("profiles:"));
const postgresBlock = compose.split(/\n  postgres:\n/u)[1]?.split(/\n  \S/u)[0] ?? "";
check("compose postgres starts by default (no profile gate)", postgresBlock.length > 0 && !postgresBlock.includes("profiles:"));
check("compose publishes server on loopback only", compose.includes("127.0.0.1:${SCCE_SERVER_PORT:-3874}:3873"));
check("init script exists", existsSync(path.join(root, "tools/init.mjs")));

if (base) {
  const get = async (pathname, headers = {}) => {
    const response = await fetch(new URL(pathname, base), { headers, redirect: "manual" });
    return { status: response.status, text: await response.text() };
  };
  const workbench = await get("/workbench/");
  check("live: /workbench/ served", workbench.status === 200 && workbench.text.includes("<"), `status ${workbench.status}`);
  const manifest = await get("/api/manifest");
  check("live: /api/manifest", manifest.status === 200 && manifest.text.includes("/api/openapi.json"), `status ${manifest.status}`);
  const openapi = await get("/api/openapi.json");
  let openapiOk = false;
  try { openapiOk = JSON.parse(openapi.text).openapi?.startsWith("3."); } catch { /* reported below */ }
  check("live: /api/openapi.json is OpenAPI 3", openapi.status === 200 && openapiOk, `status ${openapi.status}`);
  const mutation = await fetch(new URL("/api/turn", base), {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "smoke" })
  });
  check("live: mutating route without token is 401", mutation.status === 401, `status ${mutation.status}`);
  const foreignHost = await get("/api/manifest", { host: "evil.example.com" }).catch(() => ({ status: 0 }));
  check("live: foreign Host header is 403", foreignHost.status === 403, `status ${foreignHost.status} (fetch may refuse to set Host; verify with curl -H)`);
}

const failed = checks.filter(entry => !entry.ok);
console.log(JSON.stringify({ ok: failed.length === 0, base: base ?? null, checks }, null, 2));
if (failed.length) process.exitCode = 1;
