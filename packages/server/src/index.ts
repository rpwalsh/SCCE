// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createNodeRuntime, readScceRuntimeConfig } from "@scce/adapters-node";
import { drainDeferredDialoguePersistence, handleRequest, primePostgresStatus, serverPatchValidationRuntime } from "./routes.js";
import { installProdCalibrations, parseCalibrationModelSetArtifact, type CalibrationModelSet, createTrace, traceEvent } from "@scce/kernel";
import { createRuntimeStartupReadiness, startRuntimeSurface } from "./startup.js";
import { ensureServerBearerToken } from "./server-token.js";
import { startDreamCycle } from "./dream-cycle.js";

/**
 * Installs the production calibration profile if this instance has one.
 *
 * Fitted values are not in the repository (private-runtime/README.md): a public clone finds no file here and
 * runs on the public bootstrap table, which is the intended behaviour and not an error. A malformed or stale
 * profile is reported rather than applied -- installProdCalibrations ignores ids no call site reads.
 */
async function installProdCalibrationProfile(trace: ReturnType<typeof createTrace>): Promise<void> {
  const path = process.env.SCCE_PROD_CALIBRATIONS ?? "private-runtime/calibration/prod-calibrations.json";
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    traceEvent(trace, { stage: "server.calibration", label: "prod.absent", support: { path, using: "public_bootstrap" } });
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    traceEvent(trace, { stage: "server.calibration", label: "prod.unreadable", support: { path }, warnings: [String((error as Error)?.message ?? error)] });
    return;
  }
  const values = (parsed as { calibrations?: Record<string, number> })?.calibrations ?? parsed;
  if (!values || typeof values !== "object") {
    traceEvent(trace, { stage: "server.calibration", label: "prod.unreadable", support: { path }, warnings: ["calibration.profile.absent"] });
    return;
  }
  const result = installProdCalibrations(values as Record<string, number>);
  traceEvent(trace, {
    stage: "server.calibration",
    label: "prod.installed",
    support: { path, installed: result.installed, ignored: result.ignored },
    counts: { installed: result.installed.length, ignored: result.ignored.length }
  });
}
/**
 * Installs the fitted calibration model-set artifact if this instance has one (produced by
 * `scce calibration fit` from the recorded calibration observations). Absent is not an error: the runtime
 * refits from the observation table on its cache cycle. Malformed is reported and NOT installed -- the
 * parser fails closed, and a boot must never consult a set that did not survive validation.
 */
async function loadCalibrationModelSetArtifact(trace: ReturnType<typeof createTrace>): Promise<CalibrationModelSet | undefined> {
  const path = process.env.SCCE_CALIBRATION_ARTIFACT ?? "artifacts/calibration/model-set-artifact.json";
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    traceEvent(trace, { stage: "server.calibration", label: "model_set.absent", support: { path, using: "live_observation_refit" } });
    return undefined;
  }
  try {
    const artifact = parseCalibrationModelSetArtifact(JSON.parse(raw));
    traceEvent(trace, {
      stage: "server.calibration",
      label: "model_set.installed",
      support: { path, modelSetId: artifact.modelSet.id, datasetId: artifact.evidence.datasetId, reportId: artifact.evidence.reportId },
      counts: { observations: artifact.modelSet.observationCount, models: Object.keys(artifact.modelSet.models).length, evaluated: artifact.evidence.evaluatedKeys.length }
    });
    return artifact.modelSet;
  } catch (error) {
    traceEvent(trace, { stage: "server.calibration", label: "model_set.unreadable", support: { path, using: "live_observation_refit" }, warnings: [String((error as Error)?.message ?? error)] });
    return undefined;
  }
}
async function main(): Promise<void> {
  const trace = createTrace('server.start');
  const configPath = parseConfigPath(process.argv.slice(2)) ?? "scce.config.json";
  const config = await readScceRuntimeConfig(configPath);
  // Daemon token provisioning: a configured token wins; otherwise a token
  // file beside the config is reused or generated on first boot, so surfaces
  // can auto-discover credentials without any manual token handling. Only
  // the source and file path are reported -- never the token value.
  const tokenResolution = await ensureServerBearerToken({ config, configPath });
  process.stdout.write(`scce.server.token source=${tokenResolution.source}${tokenResolution.tokenFile ? ` file=${tokenResolution.tokenFile}` : ""}\n`);
  await installProdCalibrationProfile(trace);
  const calibrationModelSet = await loadCalibrationModelSetArtifact(trace);
  const runtime = createNodeRuntime(config, calibrationModelSet ? { calibrationModelSet } : {});
  // Resolve the promoted relation-potential artifact before serving, so no turn runs the identity branch silently.
  await runtime.relationPotential.hydrated;
  const startupReadiness = createRuntimeStartupReadiness();
  const patchValidation = serverPatchValidationRuntime(config);
  const serverUrl = new URL(config.server.url);
  if (trace) {
    (globalThis as any).__sccTrace = trace;
    traceEvent(trace, { stage: 'server.start', label: `server.configure ${config.server.url}` });
  }
  const host = config.server.host ?? serverUrl.hostname;
  const port = Number(config.server.port ?? serverUrl.port ?? 3873);
  const dreamCycle = startDreamCycle({
    runtime,
    config: (config.runtime as { dreamCycle?: import("./dream-cycle.js").DreamCycleConfig }).dreamCycle
  });
  const server = http.createServer((req, res) => {
    const endActivity = dreamCycle.beginActivity();
    res.once("finish", endActivity);
    res.once("close", endActivity);
    handleRequest(req, res, { runtime, config, configPath, maxBodyBytes: config.runtime.maxFileBytes, patchValidation, startupReadiness }).catch(error => {
      res.writeHead(500, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }, null, 2));
    });
  });
  const strictWarmup = process.env.SCCE_STARTUP_WARMUP_STRICT === "1";
  const performWarmup = async () => {
    // Large language hydrations are demand-loaded by the kernel's single-flight
    // cache. Keeping them out of process warmup makes one resident server cheap
    // to start and leaves accepted/progress turn paths responsive.
    const warmup = await runtime.kernel.warmup({
      language: startupLanguageWarmupEnabled(),
      requestLanguage: startupRequestLanguageWarmupEnabled(),
      languageLimit: startupWarmupLanguageLimit()
    });
    // Startup verifies schema and active metadata; population probes are explicit inspection requests.
    await primePostgresStatus(runtime);
    const memory = process.memoryUsage();
    const warmupLine = [
      `scce.runtime.warmup.${warmup.failures.length ? "degraded" : "complete"}`,
      `${Math.round(warmup.totalMs)}ms`,
      `graph=${warmup.graph?.nodes ?? 0}/${warmup.graph?.edges ?? 0}`,
      `language=${warmup.language?.models ?? 0}/${warmup.language?.units ?? 0}`,
      `requestLanguage=${warmup.requestLanguage?.languageId ?? "none"}/${warmup.requestLanguage?.units ?? 0}`,
      `corpusTitles=${warmup.corpusIdentity?.sourceTitles ?? "unavailable"}`,
      `corpusPreparationMs=${Math.round(warmup.corpusIdentity?.durationMs ?? 0)}`,
      `requestClassifier=${warmup.requestClassifier?.disabled ? "disabled" : warmup.requestClassifier?.loaded ? "loaded" : "absent"}/${warmup.requestClassifier?.features ?? 0}`,
      `classifierPreparationMs=${Math.round(warmup.requestClassifier?.durationMs ?? 0)}`,
      `sourceAnchors=${warmup.sourceAnchors?.loaded ? "loaded" : "failed"}/${warmup.sourceAnchors?.frames ?? 0}`,
      `sourceAnchorPreparationMs=${Math.round(warmup.sourceAnchors?.durationMs ?? 0)}`,
      // Attribution for the repeated post-warmup OOMs: heapUsed is what the
      // --max-old-space-size limit actually governs, and external/arrayBuffers
      // is memory a heap bound does not cover at all. Reported every start so
      // a regression in resident cost is visible without a special build.
      `heapUsedMB=${Math.round(memory.heapUsed / 1048576)}`,
      `heapTotalMB=${Math.round(memory.heapTotal / 1048576)}`,
      `externalMB=${Math.round(memory.external / 1048576)}`,
      `rssMB=${Math.round(memory.rss / 1048576)}`,
      `cacheEntries=${warmup.cacheOccupancy?.languageMemoryEntries ?? 0}`,
      `cacheEstMB=${Math.round((warmup.cacheOccupancy?.languageMemoryEstimatedBytes ?? 0) / 1048576)}`,
      `failures=${warmup.failures.length}`
    ].join(" ");
    process.stdout.write(`${warmupLine}\n`);
    if (trace) traceEvent(trace, { stage: "runtime.start", label: "server.warmup", durationMs: warmup.totalMs, support: { warmup: warmup as unknown as Record<string, unknown> } });
    if (warmup.failures.length) {
      for (const failure of warmup.failures) process.stderr.write(`${failure}\n`);
      throw new Error(`scce.runtime.warmup.failed ${warmup.failures.join("; ")}`);
    }
  };
  await startRuntimeSurface({
    initialize: () => runtime.storage.init(),
    warmupEnabled: process.env.SCCE_STARTUP_WARMUP !== "0",
    strictWarmup,
    listen: () => listen(server, port, host, config.server.url),
    warmup: performWarmup,
    onBackgroundWarmupError: error => process.stderr.write(`scce.runtime.warmup.failed ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`),
    readiness: startupReadiness
  });

  let shutdownPromise: Promise<void> | undefined;
  const shutdown = (): Promise<void> => shutdownPromise ??= (async () => {
    const dreamStopped = dreamCycle.stop();
    await closeServer(server);
    await dreamStopped;
    const drained = await drainDeferredDialoguePersistence();
    if (drained.drainedConversations > 0) {
      process.stdout.write(`scce.dialogue.deferred_persistence.drained conversations=${drained.drainedConversations}\n`);
    }
    await runtime.close();
  })();
  const terminate = () => void shutdown().then(
    () => process.exit(0),
    error => {
      process.stderr.write(`scce.server.shutdown.failed ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
      process.exit(1);
    }
  );
  process.on("SIGINT", terminate);
  process.on("SIGTERM", terminate);
}

function listen(server: http.Server, port: number, host: string, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      process.stdout.write(`scce.server.listening ${url}\n`);
      resolve();
    });
  });
}

function closeServer(server: http.Server): Promise<void> {
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
}

function startupWarmupLanguageLimit(): number {
  // The former default of 64 compounded across several resident language
  // scopes during startup, consuming gigabytes before the server could answer
  // one turn. Sixteen preserves a useful warmed working set; evidence-owned
  // language remains demand-loaded when a selected source requires it.
  const parsed = Number(process.env.SCCE_STARTUP_LANGUAGE_LIMIT ?? 16);
  if (!Number.isFinite(parsed)) return 16;
  return Math.max(1, Math.min(64, Math.floor(parsed)));
}

function startupLanguageWarmupEnabled(): boolean {
  return process.env.SCCE_STARTUP_LANGUAGE_WARMUP === "1";
}

function startupRequestLanguageWarmupEnabled(): boolean {
  return process.env.SCCE_STARTUP_REQUEST_LANGUAGE_WARMUP !== "0";
}

function parseConfigPath(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) if (argv[i] === "--config") return argv[i + 1];
  return undefined;
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
