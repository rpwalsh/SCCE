#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Brain operations CLI (items 27/28/30). Thin wrapper over the adapters
 * brain-ops module; `scce doctor` and `scce db backup|restore|verify` are
 * the same code paths through packages/cli.
 *
 *   node tools/scce-brain-ops.mjs doctor [--config scce.config.json]
 *   node tools/scce-brain-ops.mjs backup --config <cfg> --out <brain.dump>
 *   node tools/scce-brain-ops.mjs verify --dump <brain.dump>
 *   node tools/scce-brain-ops.mjs restore --config <cfg> --dump <brain.dump> --confirm-database <name> [--replace-schema]
 *   node tools/scce-brain-ops.mjs portability --from-config <a.json> --to-config <b.json> --work-dir <dir> [--replace-schema]
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const USAGE = `Usage:
  node tools/scce-brain-ops.mjs doctor [--config scce.config.json]
  node tools/scce-brain-ops.mjs backup --config <cfg> --out <brain.dump>
  node tools/scce-brain-ops.mjs verify --dump <brain.dump>
  node tools/scce-brain-ops.mjs restore --config <cfg> --dump <brain.dump> --confirm-database <name> [--replace-schema]
  node tools/scce-brain-ops.mjs portability --from-config <a.json> --to-config <b.json> --work-dir <dir> [--replace-schema]`;

function flag(args, name) {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
}

async function targetFromConfig(configPath) {
  const config = JSON.parse(await readFile(path.resolve(configPath), "utf8"));
  if (!config?.database?.url || !config?.database?.schema) {
    throw new Error(`config ${configPath} has no database.url/database.schema`);
  }
  return { databaseUrl: config.database.url, schema: config.database.schema };
}

export async function runBrainOps(args, ops) {
  const [command, ...rest] = args;
  const replaceSchema = rest.includes("--replace-schema");
  switch (command) {
    case "doctor": {
      const configPath = flag(rest, "--config");
      const target = configPath ? await targetFromConfig(configPath) : undefined;
      const report = await ops.doctorBrain({ target, configPath });
      if (!report.ok) process.exitCode = 1;
      return report;
    }
    case "backup": {
      const configPath = flag(rest, "--config"), out = flag(rest, "--out");
      if (!configPath || !out) throw new Error(USAGE);
      return ops.backupBrain({ target: await targetFromConfig(configPath), outputPath: out });
    }
    case "verify": {
      const dump = flag(rest, "--dump");
      if (!dump) throw new Error(USAGE);
      return ops.verifyBrainBackup({ dumpPath: dump });
    }
    case "restore": {
      const configPath = flag(rest, "--config"), dump = flag(rest, "--dump");
      const confirmDatabase = flag(rest, "--confirm-database");
      if (!configPath || !dump || !confirmDatabase) throw new Error(USAGE);
      return ops.restoreBrain({
        dumpPath: dump, target: await targetFromConfig(configPath), confirmDatabase, replaceSchema
      });
    }
    case "portability": {
      const from = flag(rest, "--from-config"), to = flag(rest, "--to-config"), workDir = flag(rest, "--work-dir");
      if (!from || !to || !workDir) throw new Error(USAGE);
      const result = await ops.portabilityTest({
        from: await targetFromConfig(from), to: await targetFromConfig(to), workDir, replaceSchema
      });
      if (!result.ok) process.exitCode = 1;
      return result;
    }
    default:
      throw new Error(USAGE);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  try {
    const ops = await import("../packages/adapters-node/dist/brain-ops.js").catch(() => {
      throw new Error("built adapters-node package not found; run pnpm build first");
    });
    const result = await runBrainOps(process.argv.slice(2), ops);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(JSON.stringify({
      schema: "scce.brain_ops.v1", status: "failed",
      message: error instanceof Error ? error.message : String(error)
    }));
    process.exitCode = 1;
  }
}
