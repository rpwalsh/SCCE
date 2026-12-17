#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Sample-brain demo seed (item 84). Dry-run by default: prints the plan and
 * touches nothing. With --apply it ingests the three tiny fixture sources in
 * tools/sample-brain/ through the local server API (no training, no corpus
 * download). Mutating routes require the bearer token.
 *
 *   node tools/seed-sample-brain.mjs
 *   SCCE_API_BEARER_TOKEN=... node tools/seed-sample-brain.mjs --apply [--url http://127.0.0.1:3874]
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(here, "sample-brain");
const apply = process.argv.includes("--apply");
const urlArg = process.argv.indexOf("--url");
const base = urlArg >= 0 ? process.argv[urlArg + 1] : (process.env.SCCE_SERVER_URL ?? "http://127.0.0.1:3874");
const token = process.env.SCCE_API_BEARER_TOKEN ?? "";

const sources = readdirSync(fixtureDir)
  .filter(name => name.endsWith(".md") && name !== "README.md")
  .sort()
  .map(name => ({
    name,
    uri: `scce-sample://${name}`,
    bytes: readFileSync(path.join(fixtureDir, name))
  }));

const plan = {
  mode: apply ? "apply" : "dry-run",
  server: base,
  sources: sources.map(source => ({ name: source.name, uri: source.uri, bytes: source.bytes.length })),
  thenAsk: [
    "What does the lighthouse keeper do at dawn?",
    "When are Bramley apples picked?",
    "What is the capital of the Moon?  (should decline: withheld.no_admitted_evidence)"
  ]
};

if (!apply) {
  console.log(JSON.stringify({ ok: true, ...plan, hint: "re-run with --apply and SCCE_API_BEARER_TOKEN set to ingest" }, null, 2));
  process.exit(0);
}
if (!token) {
  console.error("SCCE_API_BEARER_TOKEN is required for --apply (mutating routes require a token).");
  process.exit(2);
}

const results = [];
for (const source of sources) {
  const response = await fetch(new URL("/api/ingest", base), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      uri: source.uri,
      namespace: "sample-brain",
      mediaType: "text/markdown",
      content: source.bytes.toString("utf8"),
      sourceAdmission: {
        sourceClass: "owner_local",
        intendedUse: "direct_evidence",
        promotionAuthority: "owner"
      },
      sourceTrust: {
        identity: 1, integrity: 1, parserReliability: 0.94, directness: 1, authority: 1, freshness: 1,
        independenceGroup: "owner:sample-brain", accessScope: "owner_private",
        licenseStatus: "owner_authorized"
      }
    })
  });
  const text = await response.text();
  results.push({ name: source.name, status: response.status, ok: response.ok, body: text.slice(0, 500) });
  if (!response.ok) break;
}
console.log(JSON.stringify({ ok: results.every(entry => entry.ok), ...plan, results }, null, 2));
if (!results.every(entry => entry.ok)) process.exitCode = 1;
