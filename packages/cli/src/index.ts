#!/usr/bin/env node
// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { spawn } from "node:child_process";
import { runModelCommand, runSensorCommand, runSettingsCommand } from "./settings-commands.js";
import { runCodeCommand } from "./code-command.js";
import { commandHelp, helpAsJson, renderHelp, suggestCommand } from "./help.js";
import { declineView, renderDecline } from "./decline.js";
import { negotiateLearning, runLearnCommand } from "./learning-commands.js";
import { completeInitialSourceBrainFromStoredReport, completeInitialSourceBrainFromDialogueReport } from "@scce/adapters-node";
import { finalizeCorpusBrainManifest, plannedStoredSourceIds, readCorpusBrainManifest, plannedSourceFileAdmission } from "./corpus-brain-manifest.js";
import { runCorpusSegmentationCommand } from "./corpus-segmentation-command.js";
import { canonicalCorpusSourceSystemId, CORPUS_SOURCE_SYSTEM_IDS } from "@scce/kernel";
import { parseUnitMetadataMaintenanceOptions } from "./db-maintenance-options.js";
import { compactUnitSourceMetadata, UnitMetadataMaintenanceError } from "@scce/adapters-node";
import { parseLocalExecutiveGoal } from "@scce/adapters-node";
import { wikiChildArgs, wikiChildFailureStatus, wikiContinueAfterConfiguredPageCap, wikiRunPaths, withWikiIngestCancellation } from "./wiki-process.js";
import { resolveWikipediaCorpusTarget } from "@scce/adapters-node";
import type { StructuredPatchValidationPolicy } from "@scce/adapters-node";
import { describeRelationPotentialCapability, validateRelationPotentialAgainstIdentity } from "@scce/kernel";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BULK_LOAD_DEFERRABLE_TABLES, backupBrain, doctorBrain, restoreBrain, verifyBrainBackup, compileCrossLingualTranslationSeeds, ingestStageTracer, knownLanguageFromBrain, transcribeImageFile, recallScript, rememberScript, ingestTranscribedImage, visualPageSourceTrust, acquireAndTrainGithubOssRepository, assertHydratedRuntimeReady, completeInitialSourceBrainFromGutenbergReport, completeInitialSourceBrainFromOssReport, deferBulkLoadIndexes, deferredBulkLoadIndexes, buildScce2BrainShardIndex, createHydrationPlan, createNodeRuntime, inspectHydrationRecords, fitRelationPotentialFromGraph, runEvaluationReleaseGate, proposeSelfRewrite, createScce2ToV3Importer, createWikipediaV3Ingestor, createWorkspaceRuntime, dryRunDeveloperRepoPlan, dryRunEngineeringCorpusIngest, fullyVerifyEventLedger, graphDeveloperRepo, importHydrationPlan, inspectDeveloperRepo, inspectEngineeringCorpusFolder, inspectHydrationStatus, inspectV2Artifacts, inspectV2GraphShard, inspectV2Ngram, inspectV2Profile, inspectV2Stream, inspectV2StreamTopic, inspectV2Topic, parseRepoDiagnosticsFixture, readScceRuntimeConfig, routeEngineeringCorpusFixture, scanLanguageControlHygiene, trainDialogueCorpus, trainGutenbergCorpus, trainOssCorpus, trainStoredCorpusConstructions, effectiveNgramShardChars, verifiedCompilerPlansForTurn, type WikipediaV3IngestStatus, type WorkspaceRuntimeOptions } from "@scce/adapters-node";
import type { BenchmarkInput, InspectionTarget, WorkspaceReportRecord } from "@scce/kernel";
import { ossCorpusTrainOptionsFrom, parseCorpusTrainOptions, storedCorpusTrainOptionsFrom } from "./corpus-train-options.js";
import { parseScce2ImportOptions, parseScce2InspectOptions } from "./scce2-options.js";
import { defaultWorkspaceCodingRequestId, parseWorkspaceCodingRequest, splitWorkspaceCodingTurnArgs, WORKSPACE_CODE_USAGE } from "./workspace-code-options.js";
import { CALIBRATION_TASK_CLASS_IDS, buildTurnDialogueBridge, createPostgresContract, detailProfileIdFromSignal, detailSignalCount, renderPostgresContractSql, createTrace, summarizeForTrace, traceSpan, createUniversalCreativeEventConstructionCompiler, dialogueOutcomeMemoryForConversation, latestDialoguePragmaticsFromMemory, latestDialogueStyleProfile, loadCalibrationModelSet, persistDialogueTurn, toJsonValue, traceEvent, verifyPostgresContract } from "@scce/kernel";
import {
  createFtrlProximalRanker,
  restoreFtrlProximalRanker,
  evaluateFtrlHeldOut,
  fitFtrlCalibration,
  FTRL_GRAPH_NODE_RANK_TASK_CLASS,
  RETRIEVAL_RANK_FEATURE_SCHEMA_V1,
  type SparseRankingCheckpoint
} from "@scce/kernel";

interface Parsed {
  configPath: string;
  /** --json: machine-readable rendering where a command otherwise prints prose (turn, help, errors). */
  json: boolean;
  /** The brain to act on. A brain is a schema, not a copy of the whole runtime config. */
  schema?: string;
  command?: string;
  args: string[];
}

const TOP_LEVEL_WORKSPACE_REPORTS: Partial<Record<string, WorkspaceReportRecord["reportKind"]>> = {
  brief: "brief",
  "patch-plan": "patch_plan",
  handoff: "handoff",
  review: "review"
};

async function main(): Promise<void> {
  const trace = createTrace('cli.main');
  if (trace) (globalThis as any).__sccTrace = trace;
  const parsed = parseArgs(process.argv.slice(2));
  jsonOutput = parsed.json;
  if (!parsed.command) return usage("no command given");
  if (parsed.command === "help" || parsed.command === "--help" || parsed.command === "-h") {
    const topic = parsed.command === "help" ? parsed.args[0] : undefined;
    if (topic && !commandHelp(topic)) return usage(`unknown command: ${topic}`);
    return printHelp(topic);
  }
  // `scce <command> --help` is help, not an argument to the command -- but only as the first
  // argument, so a turn prompt that merely mentions --help later still reaches the brain.
  if (parsed.args[0] === "--help" || parsed.args[0] === "-h" || parsed.args[0] === "help") {
    if (!commandHelp(parsed.command)) return usage(`unknown command: ${parsed.command}`);
    return printHelp(parsed.command);
  }
  if (!commandHelp(parsed.command)) return usage(`unknown command: ${parsed.command}`);
  if (parsed.command === "demo") return printDemo();
  if (parsed.command === "doctor") {
    // Doctor is read-only and must work when the brain/database is broken,
    // so it runs before runtime construction and tolerates a missing config.
    let target;
    try {
      const config = await readScceRuntimeConfig(parsed.configPath);
      target = { databaseUrl: config.database.url, schema: parsed.schema ?? config.database.schema };
    } catch { target = undefined; }
    const report = await doctorBrain({ target, configPath: parsed.configPath });
    printJson(report);
    if (!report.ok) process.exitCode = 1;
    return;
  }
  if (parsed.command === "hygiene") {
    await hygiene(parsed.args);
    return;
  }
  if (parsed.command === "corpus" && parsed.args[0] !== "train" && parsed.args[0] !== "finalize-stored") {
    await corpus(undefined, parsed.args);
    return;
  }
  if (parsed.command === "repo") {
    await repo(parsed.args);
    return;
  }
  const config = await readScceRuntimeConfig(parsed.configPath);
  // One tracked config and one credential overlay; the brain is a flag. Copying the entire runtime config to
  // change one field produced five near-identical files -- new, prof, test, scce5 -- whose names say nothing
  // about which brain they point at, and "new" turned out to be the older one.
  if (parsed.schema) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(parsed.schema)) {
      throw new Error(`--schema must be a safe PostgreSQL identifier: ${parsed.schema}`);
    }
    config.database = { ...config.database, schema: parsed.schema };
  }
  const runtime = createNodeRuntime(config);
  try {
    const reportKind = TOP_LEVEL_WORKSPACE_REPORTS[parsed.command];
    if (reportKind) {
      printJson(await createWorkspaceRuntime({ runtime, config }).report(reportKind, workspacePathArg(parsed.args), parseWorkspaceOptions(parsed.args)));
      return;
    }
    traceEvent(trace, { stage: 'cli.command.start', label: parsed.command });
    switch (parsed.command) {
      case "db":
        await db(runtime, parsed.args, config);
        return;
      case "corpus":
        await corpus(runtime, parsed.args, config);
        return;
      case "relation-potential":
        await relationPotential(parsed.configPath, runtime, parsed.args);
        return;
      case "self-rewrite":
        await selfRewrite(config, runtime, parsed.args);
        return;
      case "eval":
        await evaluationGate(parsed.args);
        return;
      case "hydrate":
        await hydrate(runtime, parsed.args);
        return;
      case "language":
        if (!runtime) return usage("scce language identities [--rebuild]");
        if (parsed.args[0] !== "identities") return usage("scce language identities [--rebuild]");
        printJson(await runtime.kernel.languageIdentities({ rebuild: parsed.args.includes("--rebuild") }));
        return;
      case "translation": {
        const shape = "scce translation compile <sourceIdentityId> <sourceScript> <targetIdentityId> <targetScript>";
        if (!runtime) return usage(shape);
        if (parsed.args[0] !== "compile") return usage(shape);
        const [, sourceLanguage, sourceScript, targetLanguage, targetScript] = parsed.args;
        if (!sourceLanguage || !sourceScript || !targetLanguage || !targetScript) return usage(shape);
        // Training persists source-derived profile signatures; this explicit off-turn command is the boundary that
        // discovers current identities and assigns language_profiles.language_id before the profile-scoped reader runs.
        await runtime.kernel.languageIdentities({ rebuild: true });
        printJson(await compileCrossLingualTranslationSeeds(runtime.storage as never, { sourceLanguage, sourceScript, targetLanguage, targetScript, observedAt: Date.now() }));
        return;
      }
      case "read": {
        // Reads a page with the model-free eye and prints what it found. The transcription itself is not stored
        // here: it is a DERIVED projection of an image, not evidence over it, and storing it belongs with the
        // serialised ingest rather than beside it. What IS kept, when a script is named, is the SIGNS -- the
        // shapes and what they turned out to stand for -- so the next page of that hand starts from them.
        const shape = "scce read image <file> [--language=<hint>] [--flatten-light] [--script=<id>] [--no-recall] [--ingest [--admit]]";
        if (!runtime) return usage(shape);
        if (parsed.args[0] !== "image" || !parsed.args[1]) return usage(shape);
        const languageHint = parsed.args.find(arg => arg.startsWith("--language="))?.slice(11) ?? "en";
        const language = await knownLanguageFromBrain(runtime.storage as never, languageHint);
        if (!language.bigrams.length) {
          printJson({ read: false, reason: `the brain holds no ${languageHint} co-occurrence to read against yet` });
          return;
        }
        const scriptId = parsed.args.find(arg => arg.startsWith("--script="))?.slice(9);
        // Recall is not narrowed by the named script: a page does not announce what it is written in, so every
        // remembered sign for this language is offered and the page's own same-sign scale decides.
        const remembered = parsed.args.includes("--no-recall")
          ? []
          : await recallScript(runtime.storage as never, languageHint);
        const transcription = await transcribeImageFile(parsed.args[1], language, {
          flattenLight: parsed.args.includes("--flatten-light"),
          remembered,
          scriptId,
          targetLanguage: languageHint
        });
        const kept = transcription.learned
          ? await rememberScript(runtime.storage as never, transcription.learned, { observedAt: Date.now() })
          : 0;

        // Closing the loop, when asked. The image's own bytes stay the source and keep their own hash; the
        // transcription is an evidence derivative, the same way a PDF's text layer is, so every span carries
        // its own bytes and nothing claims the image said something it did not.
        //
        // A machine reading of a photograph is held for review unless the caller admits it. The eye abstains on
        // a page it will not stand behind, but standing behind a reading is not the same as the reading being
        // true, and a mis-read page promoted to citable fact is the one failure this corpus cannot absorb.
        const ingest = parsed.args.includes("--ingest");
        const ingested = ingest
          ? await ingestTranscribedImage({
              kernel: runtime.kernel as never,
              imageBytes: await readFile(parsed.args[1]),
              transcription,
              uri: pathToFileURL(path.resolve(parsed.args[1])).href,
              namespace: parsed.args.find(arg => arg.startsWith("--namespace="))?.slice(12) ?? "visual",
              sourceAdmission: {
                sourceClass: "owner_local",
                intendedUse: "direct_evidence",
                promotionAuthority: parsed.args.includes("--admit") ? "owner" : "review"
              },
              sourceTrust: visualPageSourceTrust(transcription, {
                independenceGroup: `owner:visual:${languageHint}`,
                accessScope: "owner_private",
                licenseStatus: "owner_authorized"
              })
            })
          : undefined;
        printJson({ ...transcription, learned: undefined, offered: remembered.length, signsKept: kept, ingested });
        return;
      }
      case "ingest":
        ingestStageTracer().mark("ingest.command", { args: parsed.args.length });
        if (parsed.args[0] === "wiki") {
          await ingestWiki(parsed.configPath, config, runtime, parsed.args.slice(1));
          return;
        }
        if (!parsed.args[0]) return usage("scce ingest <path-or-uri>");
        printJson(await createWorkspaceRuntime({ runtime, config }).ingest(parsed.args[0], parseWorkspaceOptions(parsed.args.slice(1))));
        return;
      case "code": {
        const target = parsed.args.find(arg => arg.startsWith("--path="))?.slice(7);
        const request = parsed.args.filter(arg => !arg.startsWith("--")).join(" ").trim();
        if (!request) return usage("scce code [--path=<workspace-file>] [--root=<dir>] [--validation-policy=<json>] <request>");
        // Which project to repair. Without this the command always read config.runtime.workspaceRoot, so a caller
        // pointing it at another checkout got diagnostics for THIS repository and a target file the compiler had
        // never seen -- it declined every time, correctly, about a file it was never shown. The code-repair
        // benchmark passes a temporary workspace and scored 0 of 7 repairs on exactly that: a measurement of an
        // ignored argument rather than of the repair engine.
        const workspaceRoot = parsed.args.find(arg => arg.startsWith("--root="))?.slice(7)
          ?? (target ? config.runtime.workspaceRoot : await createWorkspaceRuntime({ runtime, config }).resolveRoot());
        const log = (message: string) => process.stderr.write(`[code-mouth] ${message}\n`);
        const validationPolicyPath = parsed.args.find(arg => arg.startsWith("--validation-policy="))?.slice(20);
        const projectValidation = validationPolicyPath
          ? { policy: JSON.parse(await readFile(path.resolve(validationPolicyPath), "utf8")) as StructuredPatchValidationPolicy }
          : undefined;
        const report = await runCodeCommand({ storage: runtime.storage, workspaceRoot, targetPath: target, request,
          informationAccess: config.security?.informationAccess,
          maxAttempts: Number(parsed.args.find(arg => arg.startsWith("--attempts="))?.slice(11) ?? 3), log,
          ...(projectValidation ? { projectValidation } : {}) });
        printJson(report);
        // A caller scripting an edit needs the outcome in the exit code, not only in the report.
        if (report.outcome !== "resolved") process.exitCode = 1;
        break;
      }
      case "executive": {
        if (parsed.args[0] !== "run" || !parsed.args[1]) throw new Error("executive run requires a typed goal JSON path");
        const request = parseLocalExecutiveGoal(JSON.parse(await readFile(parsed.args[1], "utf8")));
        const approval = runtime.approvals.requestApproval({ capabilityId: "process.build_test", input: toJsonValue(request), reason: "owner invoked the explicit local task goal" });
        runtime.approvals.approve(approval.planId);
        const result = await runtime.runExecutiveGoal(request);
        printJson(result);
        if (result.disposition !== "succeeded") process.exitCode = 1;
        return;
      }
      case "learn":
        await runLearnCommand(runtime, parsed.args);
        return;
      case "settings":
        await runSettingsCommand(parsed.configPath ?? "scce.config.json", parsed.args);
        break;
      case "model":
        await runModelCommand(config, parsed.args);
        break;
      case "sensor":
        await runSensorCommand(config, runtime, parsed.args);
        break;
      case "workspace":
        await workspace(createWorkspaceRuntime({ runtime, config }), parsed.args);
        return;
      case "project":
        await project(createWorkspaceRuntime({ runtime, config }), parsed.args);
        return;
      case "codebase":
        await codebase(runtime, parsed.args);
        return;
      case "train":
        if (!parsed.args[0]) return usage("scce train <config>");
        printJson(await runtime.kernel.train({ config: JSON.parse(await readFile(path.resolve(parsed.args[0]), "utf8")) }));
        return;
      case "turn": {
        const workspaceTurn = splitWorkspaceCodingTurnArgs(parsed.args);
        const turnArgs = parseTurnArgs(workspaceTurn.turnArgs);
        const text = turnArgs.text;
        if (!text) return usage("scce turn [--workspace-code --path=<workspace-file> --diagnostic-code=<integer>] <prompt>");
        const turnStarted = Date.now();
        traceEvent(trace, { stage: "turn.input", label: "cli.turn", input: previewText(text), counts: { textChars: text.length } });
        try {
          const active = await assertHydratedRuntimeReady(runtime.storage);
          traceEvent(trace, { stage: "turn.runtime.start", label: "cli.turn" });
          const conversationId = turnArgs.conversationId ?? turnArgs.sessionId ?? "conversation.cli";
          const [learnedDialogueProfile, dialogueOutcomeMemory, previousDialogue] = await Promise.all([
            latestDialogueStyleProfile(runtime.storage.dialogueMemory, conversationId),
            dialogueOutcomeMemoryForConversation(runtime.storage.dialogueMemory, conversationId),
            latestDialoguePragmaticsFromMemory(runtime.storage.dialogueMemory, { conversationId })
          ]);
          const workspaceRuntime = workspaceTurn.codingRequest ? createWorkspaceRuntime({ runtime, config }) : undefined;
          const workspaceProject = workspaceRuntime && workspaceTurn.codingRequest
            ? await workspaceRuntime.project(workspaceTurn.codingRequest.rootPath, parseWorkspaceOptions(workspaceTurn.codingRequest.workspaceOptionArgs))
            : undefined;
          const workspaceCoding = workspaceRuntime && workspaceTurn.codingRequest && workspaceProject
            ? await workspaceRuntime.planCodingPatch({
              workspaceId: workspaceProject.workspace.id,
              expectedWorkspaceUpdatedAt: workspaceProject.workspace.updatedAt,
              requestId: workspaceTurn.codingRequest.requestId ?? defaultWorkspaceCodingRequestId({
                workspaceId: workspaceProject.workspace.id,
                expectedWorkspaceUpdatedAt: workspaceProject.workspace.updatedAt,
                request: workspaceTurn.codingRequest
              }),
              requestText: text,
              requestedPaths: workspaceTurn.codingRequest.requestedPaths,
              ...(workspaceTurn.codingRequest.diagnosticCodes.length
                ? { diagnosticCodes: workspaceTurn.codingRequest.diagnosticCodes }
                : {}),
              validationPlan: {
                validatorId: workspaceTurn.codingRequest.validatorId,
                checks: workspaceTurn.codingRequest.checks
              }
            }, workspaceTurn.codingRequest.rootPath, parseWorkspaceOptions(workspaceTurn.codingRequest.workspaceOptionArgs))
            : undefined;
          const workspacePlans = workspaceCoding ? verifiedCompilerPlansForTurn(workspaceCoding) : [];
          const turnStartedMonotonicMs = performance.now();
          const turnInput = {
            text,
            metadata: {
              runtimePath: { hydratedRuntime: true, serverPath: false, sourceOnlySimulation: false },
              runtime: {
                workspacePlans: workspacePlans.map(plan => toJsonValue(plan)),
                // Owner contract: a hard 10s cap per turn, degraded at stage boundaries rather than killed.
                deadline: { schema: "scce.runtime_deadline.v1", clock: "node.performance.v1", budgetMs: 10_000, responseReserveMs: 1_000, startedMonotonicMs: turnStartedMonotonicMs, deadlineMonotonicMs: turnStartedMonotonicMs + 10_000, computeDeadlineMonotonicMs: turnStartedMonotonicMs + 9_000 }
              },
              activeBrainVersion: active.activeBrainVersion,
              activeImportRunIds: active.activeImportRunIds,
              conversationId,
              sessionId: turnArgs.sessionId ?? conversationId,
              ...(turnArgs.detailProfileId ? { detailProfileId: turnArgs.detailProfileId } : {})
            }
          };
          const result = await negotiateLearning(
            runtime,
            () => traceSpan(trace, "turn.kernel", "cli.turn", () => runtime.kernel.turn(turnInput)),
            await traceSpan(trace, "turn.kernel", "cli.turn", () => runtime.kernel.turn(turnInput))
          );
          const calibrationModels = await loadCalibrationModelSet({
            store: runtime.storage.dialogueMemory,
            minPoints: 2,
            createdAt: Date.now()
          });
          const dialogue = buildTurnDialogueBridge({
            requestText: text,
            result,
            conversationId,
            turnId: String(result.episodeId),
            previousState: previousDialogue?.result.state,
            targetLanguage: turnArgs.targetLanguage,
            userStyleProfile: learnedDialogueProfile,
            calibrationModels,
            calibrationTaskClass: result.calibrationTaskClass ?? CALIBRATION_TASK_CLASS_IDS.dialogueOutcome,
            outcomeMemory: dialogueOutcomeMemory
          });
          await persistDialogueTurn({
            store: runtime.storage.dialogueMemory,
            result: dialogue.pragmatics,
            answerGraphHash: dialogue.answerGraphHash,
            now: Date.now()
          });
          traceEvent(trace, {
            stage: "turn.runtime.end",
            label: "cli.turn",
            durationMs: Date.now() - turnStarted,
            counts: {
              evidence: result.evidence.length,
              artifacts: result.emissionGraph.artifacts.length
            }
          });
          traceEvent(trace, {
            stage: "turn.output",
            label: "cli.turn",
            output: previewText(result.answer),
            counts: {
              answerChars: result.answer.length,
              evidence: result.evidence.length,
              artifacts: result.emissionGraph.artifacts.length
            }
          });
          const decline = !result.answer.trim() ? declineView(result.withheld) : undefined;
          if (parsed.json) {
            printJson({
              ok: true,
              answer: result.answer,
              ...(decline ? { decline } : {}),
              episodeId: result.episodeId,
              evidenceCount: result.evidence.length,
              artifacts: result.emissionGraph.artifacts.map(artifact => ({ path: artifact.path, contentHash: artifact.contentHash })),
              conversationId: dialogue.conversationId
            });
            return;
          }
          // A decline is an answer: print it as one, with its typed reason, not as a blank line.
          process.stdout.write(`${decline ? renderDecline(decline) : result.answer}\n`);
          // The turn asks before it learns; the plan id is what `scce learn pursue <planId>` needs. Data, not prose.
          const motion = result.runtimeMotion && typeof result.runtimeMotion === "object" && !Array.isArray(result.runtimeMotion) ? result.runtimeMotion as Record<string, unknown> : undefined;
          const consent = motion && motion.status === "awaiting_consent" && motion.consent && typeof motion.consent === "object" ? motion.consent as Record<string, unknown> : undefined;
          if (consent && typeof consent.planId === "string") process.stdout.write(`awaiting_consent ${String(consent.capabilityId ?? "")} ${consent.planId}\n`);
          if (result.emissionGraph.artifacts.length) {
            process.stdout.write("\nArtifacts persisted in PostgreSQL:\n");
            for (const artifact of result.emissionGraph.artifacts) process.stdout.write(`- ${artifact.path} ${artifact.contentHash}\n`);
          }
          process.stdout.write(`\nTrace: episode=${result.episodeId} hydratedRuntime=true serverPath=false sourceOnlySimulation=false evidence=${result.evidence.length} conversation=${dialogue.conversationId} dialogue=${dialogue.pragmatics.id} stream=${dialogue.streamPlan.id}\n`);
          if (turnArgs.webRequested) process.stdout.write("Web learning: disabled; local kernel only.\n");
        } catch (error) {
          traceEvent(trace, { stage: "turn.error", label: "cli.turn", durationMs: Date.now() - turnStarted, warnings: [String(error)] });
          throw error;
        }
        return;
      }
      case "inspect":
        await inspect(runtime, config, parsed.args);
        return;
      case "replay":
        if (!parsed.args[0]) return usage("scce replay <episodeId>");
        printJson(await runtime.kernel.replay(parsed.args[0] as never));
        return;
      case "benchmark":
        if (!parsed.args[0]) return usage("scce benchmark <config>");
        printJson(await runtime.kernel.benchmark({ config: JSON.parse(await readFile(path.resolve(parsed.args[0]), "utf8")) as BenchmarkInput["config"] }));
        return;
      case "tools":
        printJson({ configuredConnectors: config.connectors, documentTools: "use server /api/tools for live diagnostics" });
        return;
      case "scce2":
        await scce2(runtime, parsed.args);
        return;
      case "ranker":
        await ranker(runtime, parsed.args);
        return;
      default:
        usage(`unknown command: ${parsed.command}`);
    }
  } finally {
    traceEvent(trace, { stage: 'cli.command.end', label: parsed.command });
    await runtime.close();
  }
}

async function ingestWiki(configPath: string, config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  if (args[0] === "status") {
    await ingestWikiStatus(config, args.slice(1));
    return;
  }
  if (args[0] === "firehose") {
    await ingestWikiFirehose(configPath, config, args.slice(1));
    return;
  }
  const explicitTarget = args[0] && !args[0].startsWith("--") ? args[0] : undefined;
  const target = explicitTarget ?? config.runtime.corpora?.wikipedia?.dumpPath;
  if (!target) return usage("scce ingest wiki <dump-path> [--index=<path>] [--max-pages=<n>] [--max-blocks=<n>] [--start-offset=<bytes>] [--fresh] [--no-resume] [--acquire-only] [--finish-pending] [--memory-safety-bound-mb=<n>]");
  const options = parseWikiIngestOptions(args.slice(explicitTarget ? 1 : 0));
  const corpusTarget = resolveWikipediaCorpusTarget(config, path.resolve(target));
  process.stderr.write(`[scce wiki ingest] ${JSON.stringify({
    schema: config.database.schema, dumpPath: path.resolve(target),
    indexPath: options.indexPath ?? corpusTarget?.indexPath ?? null,
    maxPages: options.maxPages ?? config.runtime.corpora?.wikipedia?.maxPagesPerRun ?? 2500,
    maxBlocks: options.maxBlocks ?? config.runtime.corpora?.wikipedia?.maxBlocksPerRun ?? 0,
    finishPending: options.finishPending === true,
    resume: !options.fresh && options.resume !== false
  })}\n`);
  const ingestor = createWikipediaV3Ingestor({ storage: runtime.storage, config });
  if (options.statusPath) await mkdir(path.dirname(options.statusPath), { recursive: true });
  const result = await withWikiIngestCancellation(signal => ingestor.ingest({
    dumpPath: path.resolve(target),
    ...options,
    signal,
    onStatus: options.statusPath ? status => writeJsonReplacing(options.statusPath!, status) : undefined
  }));
  printJson(result);
  // Reading blocks and storing nothing is a failure that used to exit 0: a dump configured as its own index
  // decoded garbage at every offset, and 62 seconds of "success" left a clean brain empty. Blocks read with no
  // page stored means the dump could not be read, and the caller has to hear about it.
  if (result.blocks > 0 && result.pages === 0) {
    const reason = result.skipped?.[0]?.reason ?? "no page was extracted from any block";
    throw new Error(`wiki ingest read ${result.blocks} block(s) and stored no page: ${String(reason).split("\n")[0]}`);
  }
}

async function ingestWikiFirehose(configPath: string, config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, args: string[]): Promise<void> {
  const explicitTarget = args[0] && !args[0].startsWith("--") ? args[0] : undefined;
  const configuredTarget = explicitTarget ?? config.runtime.corpora?.wikipedia?.dumpPath;
  if (!configuredTarget) return usage("scce ingest wiki firehose <dump-path> [--runner-max-segments=<n>] [--child-heap-mb=<n>] [--heap-checkpoint-mb=<n>]");
  const target = path.resolve(configuredTarget);
  const firehose = parseWikiFirehoseOptions(args.slice(explicitTarget ? 1 : 0));
  if (firehose.finishPending) throw new Error("--finish-pending is only valid for direct 'scce ingest wiki' resume");
  const paths = wikiFirehosePaths(config, firehose);
  await mkdir(paths.root, { recursive: true });
  const release = await acquireWikiFirehoseLock(paths.lockPath, target, paths.statusPath);
  try {
    let segment = 1;
    while (true) {
      const childFlags = wikiChildFlags(firehose, paths, segment === 1);
      const cliPath = fileURLToPath(import.meta.url);
      const nodeArgs = wikiChildArgs({ cliPath, configPath, schema: config.database.schema,
        childHeapMb: firehose.childHeapMb, target, flags: childFlags });
      process.stdout.write(`\n[scce wiki firehose] segment ${segment} starting: node ${nodeArgs.join(" ")}\n`);
      const code = await runChild(nodeArgs);
      const status = await readJson<WikipediaV3IngestStatus>(paths.statusPath);
      if (code !== 0) {
        const failedStatus = wikiChildFailureStatus(status, code, Date.now());
        if (failedStatus) await writeJsonReplacing(paths.statusPath, failedStatus);
        process.stderr.write(`[scce wiki firehose] segment ${segment} exited ${code}; stopping supervisor.\n`);
        process.exitCode = code;
        return;
      }
      if (status?.fullTrainingComplete) {
        process.stdout.write("[scce wiki firehose] full training complete.\n");
        return;
      }
      if (status?.stoppedByOwner) {
        process.stdout.write(`[scce wiki firehose] owner stop observed: ${status.stopReason ?? "stop requested"}\n`);
        return;
      }
      const continuePageCap = status ? wikiContinueAfterConfiguredPageCap(status, firehose) : false;
      if (!status?.stoppedByHeapSafetyBound && !continuePageCap) {
        process.stdout.write(`[scce wiki firehose] segment finished without heap checkpoint; state=${status?.state ?? "unknown"}.\n`);
        return;
      }
      if (firehose.runnerMaxSegments > 0 && segment >= firehose.runnerMaxSegments) {
        process.stdout.write(`[scce wiki firehose] runner max segments reached (${firehose.runnerMaxSegments}); stopping supervisor.\n`);
        return;
      }
      segment++;
    }
  } finally {
    await release().catch(() => undefined);
  }
}

async function ingestWikiStatus(config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, args: string[]): Promise<void> {
  const options = parseWikiStatusOptions(args);
  const paths = wikiFirehosePaths(config, options);
  await mkdir(paths.root, { recursive: true });
  if (options.clearStop && existsSync(paths.stopFile)) await unlink(paths.stopFile);
  if (options.stop) await writeJsonReplacing(paths.stopFile, { requestedAt: Date.now(), requestedByPid: process.pid });
  const status = await readJson<WikipediaV3IngestStatus>(paths.statusPath);
  const lock = await readJson<{ pid?: number; target?: string; statusPath?: string; startedAt?: number }>(paths.lockPath);
  const running = processIsAlive(lock?.pid) || processIsAlive(status?.pid);
  printJson({ running, stopRequested: existsSync(paths.stopFile), statusPath: paths.statusPath, lockPath: paths.lockPath, stopFile: paths.stopFile, status, lock });
}

async function scce2(runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  const sub = args[0];
  const target = args[1];
  if (!sub || !target) return usage("scce scce2 <inspect|import> <path> [limits]");
  if (sub === "inspect") {
    const inspectOptions = parseScce2InspectOptions(args.slice(2));
    const index = await buildScce2BrainShardIndex(path.resolve(target), inspectOptions);
    printJson(inspectOptions.summaryOnly ? summarizeScce2Index(index) : index);
    return;
  }
  if (sub === "import") {
    const options = parseScce2ImportOptions(args.slice(2));
    if (options.statusPath) await mkdir(path.dirname(options.statusPath), { recursive: true });
    const readiness = await runtime.storage.verify();
    if (!readiness.ok) {
      const status = {
        schema: "scce.scce2ImportStatus.v1",
        state: "failed",
        pid: process.pid,
        rootPath: path.resolve(target),
        currentSection: "postgres.verify",
        stopped: true,
        stopReason: "PostgreSQL schema is not initialized",
        errors: readiness.errors
      };
      if (options.statusPath) await writeJsonReplacing(options.statusPath, status);
      printJson({ ok: false, error: "postgres_schema_not_initialized", tables: readiness.tables, errors: readiness.errors });
      process.exitCode = 1;
      return;
    }
    const importer = createScce2ToV3Importer({ storage: runtime.storage });
    printJson(await importer.import(path.resolve(target), {
      ...options,
      onStatus: options.statusPath ? status => writeJsonReplacing(options.statusPath!, status) : undefined
    }));
    return;
  }
  return usage("scce scce2 <inspect|import> <path> [limits]");
}

/** Proposes changes to SCCE's own source. Proposals persist as `proposed` and are never applied here: approval and the
 *  patch transaction stay separate, governed steps. */
async function selfRewrite(config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  if (args[0] !== "propose") return usage("scce self-rewrite propose --target=<goal> [--capability=<id>]... [--path=<root>] [--max-files=N]");
  const flag = (name: string): string | undefined => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const target = flag("target");
  if (!target) return usage("scce self-rewrite propose --target=<goal>");
  const capabilities = args.filter(arg => arg.startsWith("--capability=")).map(arg => arg.slice("--capability=".length));
  const maxFiles = Number(flag("max-files"));
  printJson(await proposeSelfRewrite({
    storage: runtime.storage,
    rootPath: path.resolve(flag("path") ?? config.runtime.workspaceRoot),
    goal: {
      target,
      requiredCapabilities: capabilities,
      approvalMode: "manual",
      ...(args.some(arg => arg.startsWith("--file=")) ? { preferredFiles: args.filter(arg => arg.startsWith("--file=")).map(arg => arg.slice("--file=".length)) } : {})
    },
    ...(Number.isFinite(maxFiles) && maxFiles > 0 ? { maxFiles } : {})
  }));
}

/** Applies the kernel's release gate to a sealed run's own objective records, so the ship/no-ship decision is read
 *  from measured answers rather than asserted. */
async function evaluationGate(args: string[]): Promise<void> {
  if (args[0] !== "gate" || !args[1]) {
    return usage("scce eval gate <objective.jsonl> [--system=<id>] [--reference=<id>] [--max-unsupported=R] [--min-anchor=R] [--min-cycle=R] [--questions=<questions.jsonl>] [--answers=<raw-answers.jsonl>] [--power=<power-model.json>] [--alpha=R] [--bootstrap=N]");
  }
  const flag = (name: string): number | undefined => {
    const raw = args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`--${name} must be a number`);
    return value;
  };
  const text = (name: string): string | undefined => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const alpha = flag("alpha");
  const report = await runEvaluationReleaseGate({
    objectivePath: path.resolve(args[1]),
    ...(text("system") ? { system: text("system")! } : {}),
    ...(text("reference") ? { reference: text("reference")! } : {}),
    ...(text("questions") ? { questionsPath: path.resolve(text("questions")!) } : {}),
    ...(text("answers") ? { answersPath: path.resolve(text("answers")!) } : {}),
    // Energy is reported only against the operator's own calibrated coefficients; there is no default power model.
    ...(text("power") ? { powerModel: JSON.parse(await readFile(path.resolve(text("power")!), "utf8")) } : {}),
    thresholds: {
      ...(flag("max-unsupported") !== undefined ? { maxUnsupportedRate: flag("max-unsupported")! } : {}),
      ...(flag("min-anchor") !== undefined ? { minExactAnchorAccuracy: flag("min-anchor")! } : {}),
      ...(flag("min-cycle") !== undefined ? { minCycleAccuracy: flag("min-cycle")! } : {}),
      ...(alpha !== undefined
        ? { classEffect: { alpha, lcbOptions: { confidenceLevel: 1 - alpha, bootstrapSamples: flag("bootstrap") ?? 2000 } } }
        : {})
    }
  });
  printJson(report);
  if (!report.gate.passed) process.exitCode = 1;
}

/** Full artifact lifecycle for the relation-potential model: fit from the live graph's own corroboration, validate
 *  on the held-out split against the identity it replaces, persist a durable row, and promote it into the single
 *  active slot the runtime reads. A config paste is not promotion. */
async function relationPotential(configPath: string, runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  const store = runtime.storage.relationPotentialModels;
  if (!store) throw new Error("this storage adapter has no relation-potential artifact store");
  if (args[0] === "status") {
    const promoted = await store.readPromoted();
    const listed = await store.list(10);
    const artifact = promoted ? "promoted" : listed.some(row => row.validation?.beatsIdentity) ? "validated" : listed.length ? "fitted" : "untrained";
    printJson({
      capability: describeRelationPotentialCapability({ artifact, record: promoted }),
      artifacts: listed.map(row => ({ modelId: row.modelId, lifecycle: row.lifecycle, createdAt: row.createdAt, validation: row.validation ?? null }))
    });
    return;
  }
  if (args[0] === "promote") {
    const modelId = args.find(arg => arg.startsWith("--model-id="))?.slice("--model-id=".length);
    if (!modelId) return usage("scce relation-potential promote --model-id=<id>");
    await store.promote({ modelId });
    printJson({ status: "promoted", modelId });
    return;
  }
  if (args[0] !== "fit") return usage("scce relation-potential fit [--promote] [--max-edges=N] | status | promote --model-id=<id>");
  const maxEdges = Number(args.find(arg => arg.startsWith("--max-edges="))?.slice("--max-edges=".length));
  const iterations = Number(args.find(arg => arg.startsWith("--iterations="))?.slice("--iterations=".length));
  const report = await fitRelationPotentialFromGraph({
    storage: runtime.storage,
    ...(Number.isFinite(maxEdges) && maxEdges > 0 ? { maxEdges } : {}),
    ...(Number.isFinite(iterations) && iterations > 0 ? { iterations } : {})
  });
  const model = report.model;
  if (!model) {
    printJson({ status: "not_fitted", edgeCount: report.edgeCount, labelledCount: report.labelledCount, positiveCount: report.positiveCount, datasetCounts: report.datasetCounts, skipped: report.skipped });
    return;
  }
  const validation = validateRelationPotentialAgainstIdentity(model, report.holdout, model.datasetHash, report.fittedPriorEstimate);
  const record = {
    modelId: model.modelId,
    model,
    lifecycle: (validation.beatsIdentity ? "validated" : "rejected") as "validated" | "rejected",
    validation,
    trainingWindow: {
      edgeCount: report.edgeCount,
      labelledCount: report.labelledCount,
      positiveCount: report.positiveCount,
      coefficientTraining: report.datasetCounts.coefficientTraining,
      calibrationFit: report.datasetCounts.calibrationFit,
      evaluationHoldout: report.datasetCounts.evaluationHoldout,
      splitRule: "source-version hash bucket mod 5: 0-2 coefficients, 3 calibration, 4 held out",
      fittedPriorEstimate: report.fittedPriorEstimate
    },
    createdAt: Date.now()
  };
  await store.put(record);
  let promoted = false;
  if (args.includes("--promote")) {
    if (!validation.beatsIdentity) throw new Error(`relation-potential model ${record.modelId} did not beat identity on held-out data; promotion refused`);
    await store.promote({ modelId: record.modelId });
    promoted = true;
  }
  printJson({
    status: promoted ? "promoted" : validation.beatsIdentity ? "validated" : "rejected",
    configPath: path.resolve(configPath),
    modelId: model.modelId,
    datasetHash: model.datasetHash,
    sampleCounts: model.sampleCounts,
    coefficients: model.coefficients,
    contradictionCoefficient: model.contradictionCoefficient,
    intercept: model.intercept,
    calibration: model.calibration,
    validation,
    trainingWindow: record.trainingWindow,
    skipped: report.skipped
  });
}

export async function corpus(
  runtime: ReturnType<typeof createNodeRuntime> | undefined,
  args: string[],
  config?: Awaited<ReturnType<typeof readScceRuntimeConfig>>
): Promise<void> {
  const sub = args[0];
  if (sub === "inspect") {
    const target = args[1];
    if (!target) return usage("scce corpus inspect <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    printJson(await inspectEngineeringCorpusFolder(path.resolve(target), parseCorpusOptions(args.slice(2))));
    return;
  }
  if (sub === "ingest") {
    const rest = args.slice(1).filter(arg => arg !== "--dry-run");
    const target = rest.find(arg => !arg.startsWith("--"));
    if (!target) return usage("scce corpus ingest --dry-run <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    printJson(await dryRunEngineeringCorpusIngest(path.resolve(target), parseCorpusOptions(rest.filter(arg => arg !== target))));
    return;
  }
  if (sub === "route") {
    const targetIndex = args.indexOf("--fixture");
    const target = targetIndex >= 0 ? args[targetIndex + 1] : args[1];
    if (!target) return usage("scce corpus route --fixture <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    const optionArgs = args.slice(1).filter((arg, index, array) => arg !== "--fixture" && array[index - 1] !== "--fixture" && arg !== target);
    printJson(await routeEngineeringCorpusFixture(path.resolve(target), parseCorpusOptions(optionArgs)));
    return;
  }
  if (sub === "finalize-stored") {
    if (!runtime) throw new Error("corpus finalization requires the canonical runtime");
    const access = config?.security?.informationAccess;
    if (!access) throw new Error("corpus finalization requires security.informationAccess");
    const informationLabel = { tenantId: access.tenantId, principals: [access.principalId], compartments: [...access.compartments],
      exportClass: "restricted" as const, mergePolicy: "isolated" as const };
    if (args.slice(1).some(arg => !arg.startsWith("--manifest=") && !arg.startsWith("--max-total-bytes=")))
      throw new Error("corpus finalize-stored accepts only --manifest and --max-total-bytes");
    const options = parseCorpusTrainOptions(args.slice(1).map(arg => arg.startsWith("--manifest=") ? arg.replace("--manifest=", "--brain-manifest=") : arg));
    if (!options.brainManifestPath || options.maxTotalBytes === undefined) throw new Error("scce corpus finalize-stored --manifest=<plan.json> --max-total-bytes=<manifest-and-report-budget>");
    printJson(await finalizeCorpusBrainManifest({ storage: runtime.storage, informationLabel, manifestPath: options.brainManifestPath, maxTotalBytes: options.maxTotalBytes }));
    return;
  }
  if (sub === "train") {
    if (!runtime) return usage("scce corpus train <gutenberg|oss|oss-github|wikipedia-stored> <path-or-url> [limits]");
    const informationLabel = config?.security?.defaultSourceInformationLabel;
    if (!informationLabel) throw new Error("corpus training requires security.defaultSourceInformationLabel");
    const kind = args[1];
    if (kind === "wikipedia-stored" || kind === "stored") {
      // Production lane for building the generation construction
      // inventory from text the blob store already holds (the corpus
      // retrieval already trusts) -- no path argument, the corpus IS the
      // database. Resumable via --start-batch; heap bound honored as
      // given, same contract as the file-based trainers.
      const options = parseCorpusTrainOptions(args.slice(2));
      const manifest = options.brainManifestPath ? await readCorpusBrainManifest(options.brainManifestPath, options.maxTotalBytes ?? 64 * 1024 * 1024) : undefined;
      printCorpusTrainingReport(await trainStoredCorpusConstructions({
        storage: runtime.storage,
        corpusSegmentation: config?.runtime.corpusSegmentation,
        sourceInductionExecution: config?.runtime.sourceInductionExecution,
        ...(canonicalCorpusSourceSystemId(options.sourceSystem ?? "wikipedia") === CORPUS_SOURCE_SYSTEM_IDS.wikipedia ? {
          ngramMaxOrder: config?.runtime.corpora?.wikipedia?.ngramMaxOrder,
          ngramMaxCountersPerOrder: config?.runtime.corpora?.wikipedia?.ngramMaxCountersPerOrder,
          ngramVocabularyLimit: config?.runtime.corpora?.wikipedia?.ngramVocabularyLimit,
          pooledShardChars: effectiveNgramShardChars(config?.runtime.corpora?.wikipedia?.ngramShardChars)
        } : {}),
        ...storedCorpusTrainOptionsFrom(options),
        ...(manifest ? { sourceVersionIds: plannedStoredSourceIds(manifest, options.sourceVersionIds) } : {
          onSourceBrainTrainingComplete: report => completeInitialSourceBrainFromStoredReport({ storage: runtime.storage, informationLabel, report, configuration: options })
        }),
        creativeEventCompiler: createUniversalCreativeEventConstructionCompiler()
      }), options.brainManifestPath);
      return;
    }
    const target = args[2];
    if (!target || (kind !== "gutenberg" && kind !== "oss" && kind !== "oss-github" && kind !== "dialogue")) return usage("scce corpus train <gutenberg|oss|oss-github|dialogue|wikipedia-stored> <path-or-url> [--commit=<sha>] [--language=<source-alias>] [--max-files=<n>] [--max-file-bytes=<n>] [--max-total-bytes=<n>] [--max-depth=<n>] [--ngram-max-order=<n>] [--ngram-max-counters=<n>] [--ngram-vocabulary-limit=<n>] [--acts-only]");
    const options = parseCorpusTrainOptions(args.slice(3));
    const manifest = options.brainManifestPath ? await readCorpusBrainManifest(options.brainManifestPath, options.maxTotalBytes ?? 64 * 1024 * 1024) : undefined;
    const beforeSourceTraining = manifest ? plannedSourceFileAdmission(manifest) : undefined;
    if (kind === "dialogue") {
      const access = config?.security?.informationAccess;
      if (!access) return usage("scce corpus train dialogue requires security.informationAccess in the runtime config");
      const informationLabel = { tenantId: access.tenantId, principals: [access.principalId], compartments: [...access.compartments],
        exportClass: "restricted" as const, mergePolicy: "isolated" as const };
      // The transcript is labelled with the operator's own access context, never the public corpus label.
      printCorpusTrainingReport(await trainDialogueCorpus({
        corpusSegmentation: config?.runtime.corpusSegmentation,
        sourceInductionExecution: config?.runtime.sourceInductionExecution,
        storage: runtime.storage,
        rootPath: path.resolve(target),
        beforeSourceTraining,
        authorship: "human_authored",
        informationLabel,
        startFileIndex: options.startFileIndex,
        maxFilesPerRun: options.maxFiles,
        maxFileBytes: options.maxFileBytes,
        maxDepth: options.maxDepth,
        ngramMaxOrder: options.ngramMaxOrder,
        ngramMaxCountersPerOrder: options.ngramMaxCountersPerOrder,
        ngramVocabularyLimit: options.ngramVocabularyLimit,
        languageAliases: options.languageAliases,
        heapCheckpointMb: options.heapCheckpointMb,
        ...(options.actsOnly ? { actsOnly: true } : {}),
        ...(manifest ? {} : { onSourceBrainTrainingComplete: report => completeInitialSourceBrainFromDialogueReport({
          storage: runtime.storage, informationLabel, report, configuration: options
        }) })
      }), options.brainManifestPath);
      return;
    }
    if (kind === "oss-github") {
      const commitSha = options.commitSha;
      if (!commitSha) return usage("scce corpus train oss-github <https://github.com/owner/repo> --commit=<40-hex-sha> [limits]");
      printJson(await acquireAndTrainGithubOssRepository({
        storage: runtime.storage,
        remoteUrl: target,
        commitSha,
        bounds: {
          ...(options.maxFiles !== undefined ? { maxFiles: options.maxFiles } : {}),
          ...(options.maxFileBytes !== undefined ? { maxFileBytes: options.maxFileBytes } : {}),
          ...(options.maxTotalBytes !== undefined ? { maxTotalBytes: options.maxTotalBytes } : {}),
          ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {})
        },
        training: {
          beforeSourceTraining,
          corpusSegmentation: config?.runtime.corpusSegmentation,
          sourceInductionExecution: config?.runtime.sourceInductionExecution,
          includeDocs: options.includeDocs,
          includeSource: options.includeSource,
          ngramMaxOrder: options.ngramMaxOrder,
          ngramMaxCountersPerOrder: options.ngramMaxCountersPerOrder,
          ngramVocabularyLimit: options.ngramVocabularyLimit,
          languageAliases: options.languageAliases,
          heapCheckpointMb: options.heapCheckpointMb,
          ...(manifest ? {} : { onSourceBrainTrainingComplete: report => completeInitialSourceBrainFromOssReport({
            storage: runtime.storage,
            informationLabel,
            report,
            sourceId: `github:${target}#${commitSha}`,
            sourceSchema: "scce.github-oss-snapshot.v1",
            rootPath: `${target.replace(/\.git$/u, "")}/tree/${commitSha}`,
            configuration: {
              remoteUrl: target,
              commitSha,
              bounds: {
                ...(options.maxFiles !== undefined ? { maxFiles: options.maxFiles } : {}),
                ...(options.maxFileBytes !== undefined ? { maxFileBytes: options.maxFileBytes } : {}),
                ...(options.maxTotalBytes !== undefined ? { maxTotalBytes: options.maxTotalBytes } : {}),
                ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {})
              },
              includeDocs: options.includeDocs,
              includeSource: options.includeSource,
              ngramMaxOrder: options.ngramMaxOrder,
              ngramMaxCountersPerOrder: options.ngramMaxCountersPerOrder,
              ngramVocabularyLimit: options.ngramVocabularyLimit,
              languageAliases: options.languageAliases,
              heapCheckpointMb: options.heapCheckpointMb
            }
          }) })
        }
      }));
      return;
    }
    if (kind === "gutenberg") {
      printJson(await trainGutenbergCorpus({
        corpusSegmentation: config?.runtime.corpusSegmentation,
        sourceInductionExecution: config?.runtime.sourceInductionExecution,
        storage: runtime.storage,
        rootPath: path.resolve(target),
        beforeSourceTraining,
        startFileIndex: options.startFileIndex,
        maxFilesPerRun: options.maxFiles,
        maxFileBytes: options.maxFileBytes,
        maxDepth: options.maxDepth,
        ngramMaxOrder: options.ngramMaxOrder,
        ngramMaxCountersPerOrder: options.ngramMaxCountersPerOrder,
        ngramVocabularyLimit: options.ngramVocabularyLimit,
        languageAliases: options.languageAliases,
        heapCheckpointMb: options.heapCheckpointMb,
        ...(manifest ? {} : { onSourceBrainTrainingComplete: report => completeInitialSourceBrainFromGutenbergReport({
          storage: runtime.storage,
          informationLabel,
          report,
          configuration: {
            startFileIndex: options.startFileIndex,
            maxFilesPerRun: options.maxFiles,
            maxFileBytes: options.maxFileBytes,
            maxDepth: options.maxDepth,
            ngramMaxOrder: options.ngramMaxOrder,
            ngramMaxCountersPerOrder: options.ngramMaxCountersPerOrder,
            ngramVocabularyLimit: options.ngramVocabularyLimit,
            languageAliases: options.languageAliases
          }
        }) }),
        // The universal creative-event construction compiler was built and
        // tested but never wired into any production trainer -- without it,
        // prose training can never yield the creative-event constructions
        // the Mouth's creative realization draws from.
        creativeEventCompiler: createUniversalCreativeEventConstructionCompiler()
      }));
      return;
    }
    const trainingOptions = ossCorpusTrainOptionsFrom(options);
    printJson(await trainOssCorpus({
      corpusSegmentation: config?.runtime.corpusSegmentation,
      sourceInductionExecution: config?.runtime.sourceInductionExecution,
      storage: runtime.storage,
      rootPath: path.resolve(target),
      ...trainingOptions,
      beforeSourceTraining,
      ...(manifest ? {} : { onSourceBrainTrainingComplete: report => completeInitialSourceBrainFromOssReport({
        storage: runtime.storage,
        informationLabel,
        report,
        configuration: trainingOptions
      }) })
    }));
    return;
  }
  return usage("scce corpus <inspect|ingest|route|train> ...");
}

async function repo(args: string[]): Promise<void> {
  const sub = args[0];
  if (sub === "inspect") {
    const target = args[1];
    if (!target) return usage("scce repo inspect <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    printJson(await inspectDeveloperRepo(path.resolve(target), parseRepoOptions(args.slice(2))));
    return;
  }
  if (sub === "graph") {
    const target = args[1];
    if (!target) return usage("scce repo graph <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    printJson(await graphDeveloperRepo(path.resolve(target), parseRepoOptions(args.slice(2))));
    return;
  }
  if (sub === "diagnostics") {
    const fixture = valueAfterFlag(args, "--fixture") ?? args[1];
    if (!fixture) return usage("scce repo diagnostics --fixture <path>");
    printJson(await parseRepoDiagnosticsFixture(path.resolve(fixture)));
    return;
  }
  if (sub === "plan") {
    const rest = args.slice(1).filter(arg => arg !== "--dry-run");
    const target = rest.find(arg => !arg.startsWith("--"));
    if (!target) return usage("scce repo plan --dry-run <path> [--max-files=<n>] [--max-file-bytes=<n>] [--max-depth=<n>]");
    printJson(await dryRunDeveloperRepoPlan(path.resolve(target), parseRepoOptions(rest.filter(arg => arg !== target))));
    return;
  }
  return usage("scce repo <inspect|graph|diagnostics|plan> ...");
}

async function codebase(runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  const sub = args[0];
  const target = args[1];
  if (sub !== "ingest" || !target) return usage("scce codebase ingest <repo-or-folder-path>");
  printJson(await runtime.kernel.ingest({
    path: target,
    sourceAdmission: {
      sourceClass: "owner_local",
      intendedUse: "direct_evidence",
      promotionAuthority: "owner"
    },
    sourceTrust: {
      identity: 1,
      integrity: 1,
      parserReliability: 0.94,
      directness: 1,
      authority: 1,
      freshness: 0.98,
      independenceGroup: "owner-local-codebase",
      accessScope: "owner_private",
      licenseStatus: "owner_authorized"
    },
    metadata: { sourceKind: "developer_intelligence", ingestionLane: "codebase" }
  }));
}

async function hydrate(runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  const sub = args[0];
  const target = args[1];
  if (sub === "status") {
    const options = parseHydrateStatusOptions(args.slice(1));
    printJson(await inspectHydrationStatus(runtime.storage, options));
    return;
  }
  if (sub === "inspect") {
    if (!target) return usage("scce hydrate inspect <path> [--kind=<family> --id=<recordId>] [--trace=<traceId>]");
    const rest = args.slice(2);
    const flag = (name: string): string | undefined => rest.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
    const inspectFlags = new Set(["--kind=", "--id=", "--trace="]);
    printJson(await inspectHydrationRecords(path.resolve(target), {
      ...parseScce2InspectOptions(rest.filter(arg => ![...inspectFlags].some(prefix => arg.startsWith(prefix)))),
      ...(flag("kind") ? { kind: flag("kind")! } : {}),
      ...(flag("id") ? { id: flag("id")! } : {}),
      ...(flag("trace") ? { traceId: flag("trace")! } : {})
    }));
    return;
  }
  if ((sub !== "plan" && sub !== "import") || !target) return usage("scce hydrate <plan|import|status|inspect> <path> [--plan=<planId>] [limits]");
  if (sub === "plan") {
    printJson(await createHydrationPlan(path.resolve(target), parseScce2InspectOptions(args.slice(2))));
    return;
  }
  const planId = optionValue(args.slice(2), "--plan");
  if (!planId) return usage("scce hydrate import <path> --plan=<planId>");
  const options = parseScce2ImportOptions(args.slice(2).filter((arg, index, all) => arg !== "--plan" && all[index - 1] !== "--plan" && !arg.startsWith("--plan=")));
  if (options.statusPath) await mkdir(path.dirname(options.statusPath), { recursive: true });
  const result = await importHydrationPlan(runtime.storage, path.resolve(target), {
    ...options,
    planId,
    onStatus: options.statusPath ? status => writeJsonReplacing(options.statusPath!, status) : undefined
  });
  printJson(result);
  if (!result.ok) process.exitCode = 1;
}

async function workspace(runtime: ReturnType<typeof createWorkspaceRuntime>, args: string[]): Promise<void> {
  const sub = args[0];
  if (sub === "init") {
    const target = args[1];
    if (!target) return usage("scce workspace init <path>");
    printJson(await runtime.init(target, parseWorkspaceOptions(args.slice(2))));
    return;
  }
  if (sub === "ingest") {
    printJson(await runtime.ingest(workspacePathArg(args.slice(1)), parseWorkspaceOptions(args.slice(1))));
    return;
  }
  if (sub === "answer" || sub === "ask") {
    const question = args.slice(1).filter(arg => !arg.startsWith("--")).join(" ").trim();
    if (!question) return usage("scce workspace ask <question>");
    const { kernel: _kernel, streamPlan: _streamPlan, report: _report, ...compact } = await runtime.answer(question, undefined, parseWorkspaceOptions(args.slice(1)));
    printJson(compact);
    return;
  }
  if (sub === "code" || sub === "plan-code") {
    const request = parseWorkspaceCodingRequest(args.slice(1));
    if (!request) return usage(WORKSPACE_CODE_USAGE);
    const options = parseWorkspaceOptions(request.workspaceOptionArgs);
    const project = await runtime.project(request.rootPath, options);
    const requestId = request.requestId ?? defaultWorkspaceCodingRequestId({
      workspaceId: project.workspace.id,
      expectedWorkspaceUpdatedAt: project.workspace.updatedAt,
      request
    });
    printJson(await runtime.planCodingPatch({
      workspaceId: project.workspace.id,
      expectedWorkspaceUpdatedAt: project.workspace.updatedAt,
      requestId,
      requestText: request.text,
      requestedPaths: request.requestedPaths,
      ...(request.diagnosticCodes.length ? { diagnosticCodes: request.diagnosticCodes } : {}),
      validationPlan: {
        validatorId: request.validatorId,
        checks: request.checks
      }
    }, request.rootPath, options));
    return;
  }
  if (sub === "outcome") {
    const status = args[1];
    if (status !== "accepted" && status !== "rejected" && status !== "corrected") return usage("scce workspace outcome <accepted|rejected|corrected> [--correction-text=...] [--report-id=...]");
    printJson(await runtime.recordOutcome({
      status,
      correctionText: optionValue(args.slice(2), "--correction-text"),
      reportId: optionValue(args.slice(2), "--report-id"),
      conversationId: optionValue(args.slice(2), "--conversation-id"),
      promptText: optionValue(args.slice(2), "--prompt")
    }, undefined, parseWorkspaceOptions(args.slice(2))));
    return;
  }
  return usage("scce workspace <init|ingest|ask|plan-code|outcome> ... (workspace code is an alias for plan-code)");
}

async function project(runtime: ReturnType<typeof createWorkspaceRuntime>, args: string[]): Promise<void> {
  const sub = args[0] ?? "summary";
  const target = workspacePathArg(args.slice(1));
  const options = parseWorkspaceOptions(args.slice(1));
  const report = await runtime.project(target, options);
  if (sub === "summary") return printJson({ schema: "scce.project.summary.v1", workspace: report.workspace, summary: report.summary, counts: report.summary.counts, sourceRefs: report.summary.sourceRefs });
  if (sub === "map") return printJson({ schema: "scce.project.map.v1", workspace: report.workspace, map: report.map });
  if (sub === "symbols") return printJson({ schema: "scce.project.symbols.v1", workspace: report.workspace, symbols: report.symbols });
  if (sub === "gaps") return printJson({ schema: "scce.project.gaps.v1", workspace: report.workspace, gaps: report.gaps });
  if (sub === "contradictions") return printJson({ schema: "scce.project.contradictions.v1", workspace: report.workspace, contradictions: report.contradictions });
  if (sub === "tasks") return printJson({ schema: "scce.project.tasks.v1", workspace: report.workspace, tasks: report.tasks });
  if (sub === "commands") return printJson({ schema: "scce.project.commands.v1", workspace: report.workspace, commands: report.commands });
  if (sub === "routes") return printJson({ schema: "scce.project.routes.v1", workspace: report.workspace, routes: report.routes });
  return usage("scce project <summary|map|symbols|gaps|contradictions|tasks|commands|routes> [path]");
}

function parseWorkspaceOptions(args: string[]): WorkspaceRuntimeOptions {
  const out: WorkspaceRuntimeOptions = {};
  for (const arg of args) {
    if (!arg.startsWith("--")) continue;
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--max-files" && Number.isFinite(num)) out.maxFiles = Math.max(1, num);
    else if (flag === "--max-file-bytes" && Number.isFinite(num)) out.maxFileBytes = Math.max(1024, num);
    else if (flag === "--max-depth" && Number.isFinite(num)) out.maxDepth = Math.max(0, num);
    else if (flag === "--max-document-bytes" && Number.isFinite(num)) out.maxDocumentBytes = Math.max(4096, num);
    else if (flag === "--conversation-id" && raw) out.conversationId = raw;
    else if (flag === "--target-language" && raw) out.targetLanguage = raw;
    else if (arg === "--legacy-workspace-answer") out.useKernelAnswer = false;
    else if (arg === "--kernel-workspace-answer") out.useKernelAnswer = true;
    else if (arg === "--no-unsupported") out.includeUnsupported = false;
    else throw new Error(`unknown workspace option: ${arg}`);
  }
  return out;
}

function parseHydrateStatusOptions(args: string[]): { statusFile?: string } {
  const out: { statusFile?: string } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    if (flag === "--status" && raw) out.statusFile = path.resolve(raw);
    else throw new Error(`unknown hydrate status option: ${arg}`);
  }
  return out;
}

function parseV2ArtifactInspectOptions(args: string[]): { maxDepth?: number; maxFiles?: number; hashWorkExtentBytes?: number; maxHashBytesPerFile?: number } {
  const out: { maxDepth?: number; maxFiles?: number; hashWorkExtentBytes?: number; maxHashBytesPerFile?: number } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--max-depth" && Number.isFinite(num)) out.maxDepth = Math.max(0, num);
    else if (flag === "--max-files" && Number.isFinite(num)) out.maxFiles = Math.max(1, num);
    else if (flag === "--hash-work-extent-mb" && Number.isFinite(num)) out.hashWorkExtentBytes = Math.max(0, Math.floor(num * 1024 * 1024));
    else if (flag === "--max-hash-file-mb" && Number.isFinite(num)) out.maxHashBytesPerFile = Math.max(0, Math.floor(num * 1024 * 1024));
    else if (arg === "--no-hashes") {
      out.hashWorkExtentBytes = 0;
      out.maxHashBytesPerFile = 0;
    } else throw new Error(`unknown v2 artifact inspect option: ${arg}`);
  }
  return out;
}

function parseBoundedDecodeOptions(args: string[]): { maxBytes?: number; sampleLimit?: number } {
  const out: { maxBytes?: number; sampleLimit?: number } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--max-decode-mb" && Number.isFinite(num)) out.maxBytes = Math.max(0, Math.floor(num * 1024 * 1024));
    else if (flag === "--sample-limit" && Number.isFinite(num)) out.sampleLimit = Math.max(1, Math.floor(num));
    else throw new Error(`unknown bounded decode option: ${arg}`);
  }
  return out;
}

function parseStreamTopicArgs(args: string[], config: Awaited<ReturnType<typeof readScceRuntimeConfig>>): { topic: string; paths: string[]; maxLookupBytes?: number } {
  const topicParts: string[] = [];
  const paths: string[] = [];
  let maxLookupBytes: number | undefined;
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if ((flag === "--path" || flag === "--root" || flag === "--index") && raw) paths.push(path.resolve(raw));
    else if (flag === "--max-lookup-mb" && Number.isFinite(num)) maxLookupBytes = Math.max(1024, Math.floor(num * 1024 * 1024));
    else if (!arg.startsWith("--")) topicParts.push(arg);
    else throw new Error(`unknown stream-topic option: ${arg}`);
  }
  if (!paths.length) {
    const wiki = config.runtime.corpora?.wikipedia;
    if (wiki?.indexPath) paths.push(path.resolve(wiki.indexPath));
    if (wiki?.dumpPath) paths.push(path.dirname(path.resolve(wiki.dumpPath)));
  }
  return { topic: topicParts.join(" ").trim(), paths, maxLookupBytes };
}

function parseTopicInspectArgs(args: string[]): { topic: string; question?: string } {
  const topicParts: string[] = [];
  let question: string | undefined;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? "";
    const [flag, raw] = arg.split("=", 2);
    if (flag === "--question") {
      const value = raw ?? args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("missing --question value");
      question = value;
      if (raw === undefined) index++;
      continue;
    }
    if (!arg.startsWith("--")) {
      topicParts.push(arg);
      continue;
    }
    throw new Error(`unknown topic inspect option: ${arg}`);
  }
  return { topic: topicParts.join(" ").trim(), question: question?.trim() || undefined };
}

function workspacePathArg(args: string[]): string | undefined {
  return args.find(arg => arg && !arg.startsWith("--"));
}

async function tryWorkspaceAnswer(runtime: ReturnType<typeof createWorkspaceRuntime>, text: string): Promise<Awaited<ReturnType<ReturnType<typeof createWorkspaceRuntime>["answer"]>> | undefined> {
  try {
    return await runtime.answer(text);
  } catch {
    return undefined;
  }
}

function parseCorpusOptions(args: string[]): { maxFiles?: number; maxFileBytes?: number; maxDepth?: number; includeUnsupported?: boolean } {
  const out: { maxFiles?: number; maxFileBytes?: number; maxDepth?: number; includeUnsupported?: boolean } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--max-files" && Number.isFinite(num)) out.maxFiles = Math.max(1, num);
    else if (flag === "--max-file-bytes" && Number.isFinite(num)) out.maxFileBytes = Math.max(1024, num);
    else if (flag === "--max-depth" && Number.isFinite(num)) out.maxDepth = Math.max(0, num);
    else if (arg === "--no-unsupported") out.includeUnsupported = false;
    else throw new Error(`unknown corpus option: ${arg}`);
  }
  return out;
}

function parseRepoOptions(args: string[]): { maxFiles?: number; maxFileBytes?: number; maxDepth?: number; includeUnsupported?: boolean } {
  const out: { maxFiles?: number; maxFileBytes?: number; maxDepth?: number; includeUnsupported?: boolean } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--max-files" && Number.isFinite(num)) out.maxFiles = Math.max(1, num);
    else if (flag === "--max-file-bytes" && Number.isFinite(num)) out.maxFileBytes = Math.max(1024, num);
    else if (flag === "--max-depth" && Number.isFinite(num)) out.maxDepth = Math.max(0, num);
    else if (arg === "--no-unsupported") out.includeUnsupported = false;
    else throw new Error(`unknown repo option: ${arg}`);
  }
  return out;
}

function valueAfterFlag(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function optionValue(args: readonly string[], flag: string): string | undefined {
  const direct = valueAfterFlag(args, flag);
  if (direct) return direct;
  const prefix = `${flag}=`;
  const match = args.find(arg => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

async function hygiene(args: string[]): Promise<void> {
  const sub = args[0] ?? "language-control";
  if (sub !== "language-control") return usage("scce hygiene [language-control] [--root=<path>] [--max-issues=<n>]");
  const options = parseHygieneLanguageControlOptions(args.slice(args[0] ? 1 : 0));
  const result = await scanLanguageControlHygiene(options);
  printJson(result);
  if (result.failed) process.exitCode = 1;
}

function parseHygieneLanguageControlOptions(args: string[]): { root?: string; maxIssues?: number } {
  const out: { root?: string; maxIssues?: number } = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--root" && raw) out.root = path.resolve(raw);
    else if (flag === "--max-issues" && Number.isFinite(num)) out.maxIssues = Math.max(1, num);
    else throw new Error(`unknown hygiene option: ${arg}`);
  }
  return out;
}

function summarizeScce2Index(index: Awaited<ReturnType<typeof buildScce2BrainShardIndex>>): unknown {
  return {
    rootPath: index.rootPath,
    sourceId: index.sourceId,
    totals: index.totals,
    filesFound: index.filesFound,
    importableSections: index.importableSections.length,
    unsupportedSections: index.unsupportedSections.length,
    unknownSections: index.unknownSections.length,
    languagePriorCounts: index.languagePriorCounts,
    graphConceptPriorCounts: index.graphConceptPriorCounts,
    directEvidenceCoverage: index.directEvidenceCoverage,
    hashing: index.hashing,
    forceClasses: countBy(index.entries.map(entry => entry.forceClass)),
    forceClassExplanation: {
      direct_evidence: "exact external source URI/version/span; may certify factual proof after import",
      profile_excerpt_evidence: "profile-contained excerpt only; not external factual proof",
      learned_language_prior: "language prior for runtime surface behavior",
      learned_concept_prior: "graph prior for alpha and PPF activation",
      learned_program_prior: "program-language prior",
      unknown_prior: "unsupported or uncertain semantics"
    },
    kinds: countBy(index.entries.map(entry => entry.kind)),
    sampleEntries: index.entries.slice(0, 12).map(entry => ({
      kind: entry.kind,
      id: entry.id,
      byteLength: entry.byteLength,
      readable: entry.readable,
      format: entry.format,
      forceClass: entry.forceClass,
      rowsAvailable: entry.records,
      hashStatus: entry.hashStatus,
      sha256: entry.sha256
    })),
    warnings: index.warnings
  };
}

function countBy(values: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const value of values) out[value] = (out[value] ?? 0) + 1;
  return out;
}

interface WikiCliIngestOptions {
  acquireOnly?: boolean;
  indexPath?: string;
  maxPages?: number;
  maxBlocks?: number;
  finishPending?: boolean;
  startOffset?: number;
  fresh?: boolean;
  resume?: boolean;
  memorySafetyBoundMb?: number;
  heapCheckpointMb?: number;
  statusPath?: string;
  lockPath?: string;
  stopFile?: string;
}

interface WikiFirehoseOptions extends WikiCliIngestOptions {
  runnerMaxSegments: number;
  childHeapMb: number;
}

interface WikiStatusOptions {
  statusPath?: string;
  lockPath?: string;
  stopFile?: string;
  stop?: boolean;
  clearStop?: boolean;
}

function parseWikiIngestOptions(args: string[]): WikiCliIngestOptions {
  const out: WikiCliIngestOptions = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--index" && raw) out.indexPath = path.resolve(raw);
    else if (flag === "--max-pages" && Number.isFinite(num)) out.maxPages = Math.max(1, num);
    else if (flag === "--max-blocks" && Number.isFinite(num)) out.maxBlocks = Math.max(0, num);
    else if (arg === "--finish-pending") out.finishPending = true;
    else if (arg === "--acquire-only") out.acquireOnly = true;
    else if (flag === "--start-offset" && Number.isFinite(num)) out.startOffset = Math.max(0, Math.floor(num));
    else if (flag === "--memory-safety-bound-mb" && Number.isFinite(num)) out.memorySafetyBoundMb = Math.max(512, num);
    else if (flag === "--heap-checkpoint-mb" && Number.isFinite(num)) out.heapCheckpointMb = Math.max(128, num);
    else if (flag === "--status" && raw) out.statusPath = path.resolve(raw);
    else if (flag === "--lock" && raw) out.lockPath = path.resolve(raw);
    else if (flag === "--stop-file" && raw) out.stopFile = path.resolve(raw);
    else if (arg === "--fresh") out.fresh = true;
    else if (arg === "--no-resume") out.resume = false;
    else throw new Error(`unknown wiki ingest option: ${arg}`);
  }
  return out;
}

function parseWikiFirehoseOptions(args: string[]): WikiFirehoseOptions {
  const base = parseWikiIngestOptions(args.filter(arg => !arg.startsWith("--runner-max-segments=") && !arg.startsWith("--child-heap-mb=")));
  let runnerMaxSegments = 0;
  let childHeapMb = 1536;
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    const num = raw === undefined ? NaN : Number(raw);
    if (flag === "--runner-max-segments" && Number.isFinite(num)) runnerMaxSegments = Math.max(0, num);
    if (flag === "--child-heap-mb" && Number.isFinite(num)) childHeapMb = Math.max(512, num);
  }
  return { ...base, runnerMaxSegments, childHeapMb, heapCheckpointMb: base.heapCheckpointMb ?? Math.max(256, Math.floor(childHeapMb * 0.72)) };
}

function parseWikiStatusOptions(args: string[]): WikiStatusOptions {
  const out: WikiStatusOptions = {};
  for (const arg of args) {
    const [flag, raw] = arg.split("=", 2);
    if (flag === "--status" && raw) out.statusPath = path.resolve(raw);
    else if (flag === "--lock" && raw) out.lockPath = path.resolve(raw);
    else if (flag === "--stop-file" && raw) out.stopFile = path.resolve(raw);
    else if (arg === "--stop") out.stop = true;
    else if (arg === "--clear-stop") out.clearStop = true;
    else throw new Error(`unknown wiki status option: ${arg}`);
  }
  return out;
}

function wikiFirehosePaths(config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, options: WikiStatusOptions): { root: string; statusPath: string; lockPath: string; stopFile: string } {
  return wikiRunPaths(config.runtime.tempRoot, config.database.schema, options);
}

function wikiChildFlags(options: WikiFirehoseOptions, paths: { statusPath: string; lockPath: string; stopFile: string }, firstSegment: boolean): string[] {
  const flags: string[] = [`--status=${paths.statusPath}`, `--lock=${paths.lockPath}`, `--stop-file=${paths.stopFile}`, `--heap-checkpoint-mb=${options.heapCheckpointMb}`];
  if (options.indexPath) flags.push(`--index=${options.indexPath}`);
  if (options.maxPages !== undefined) flags.push(`--max-pages=${options.maxPages}`);
  if (options.maxBlocks !== undefined) flags.push(`--max-blocks=${options.maxBlocks}`);
  if (options.acquireOnly) flags.push("--acquire-only");
  if (options.startOffset !== undefined) flags.push(`--start-offset=${options.startOffset}`);
  if (options.memorySafetyBoundMb !== undefined) flags.push(`--memory-safety-bound-mb=${options.memorySafetyBoundMb}`);
  if (options.fresh && firstSegment) flags.push("--fresh");
  if (options.resume === false && firstSegment) flags.push("--no-resume");
  return flags;
}

async function runChild(args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: process.cwd(), stdio: "inherit", windowsHide: false });
    child.on("error", reject);
    child.on("close", code => resolve(code ?? 1));
  });
}

async function acquireWikiFirehoseLock(lockPath: string, target: string, statusPath: string): Promise<() => Promise<void>> {
  await mkdir(path.dirname(lockPath), { recursive: true });
  const existing = await readJson<{ pid?: number; target?: string; statusPath?: string }>(lockPath);
  if (processIsAlive(existing?.pid)) throw new Error(`wiki firehose already running: pid=${existing?.pid} target=${existing?.target ?? "unknown"} status=${existing?.statusPath ?? statusPath}`);
  await writeJsonReplacing(lockPath, { pid: process.pid, target, statusPath, startedAt: Date.now() });
  return async () => {
    const current = await readJson<{ pid?: number }>(lockPath);
    if (current?.pid === process.pid) await unlink(lockPath).catch(() => undefined);
  };
}

function processIsAlive(pid: number | undefined): boolean {
  if (!pid || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function writeJsonReplacing(filePath: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, filePath).catch(async error => {
    await unlink(filePath).catch(() => undefined);
    await rename(tmp, filePath).catch(async () => {
      await unlink(tmp).catch(() => undefined);
      throw error;
    });
  });
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

async function db(runtime: ReturnType<typeof createNodeRuntime>, args: string[], config: Awaited<ReturnType<typeof readScceRuntimeConfig>>): Promise<void> {
  const sub = args[0];
  if (sub === "consolidate-segmentation") {
    const argsWithoutResume=args.slice(1).filter(arg=>arg!=="--resume");
    if(argsWithoutResume.length!==1||argsWithoutResume[0]!.startsWith("--"))return usage("scce db consolidate-segmentation <plan.json> [--resume] (PostgreSQL pool max >=2 required)");
    const plan=JSON.parse(await readFile(path.resolve(argsWithoutResume[0]!),"utf8"));
    return printJson(await runCorpusSegmentationCommand(runtime.storage,plan,{createdAt:Date.now(),resume:args.includes("--resume"),
      onProgress:progress=>{process.stderr.write(`${JSON.stringify({schema:"scce.corpus_segmentation_progress.v1",...progress})}\n`);}}));
  }
  if (sub === "compact-unit-metadata") {
    try {
      return printJson(await compactUnitSourceMetadata(runtime.storage, parseUnitMetadataMaintenanceOptions(args.slice(1))));
    } catch (error) {
      if (!(error instanceof UnitMetadataMaintenanceError)) throw error;
      printJson({ ...error.report, status: "failed", error: error.cause instanceof Error ? error.cause.message : String(error.cause) });
      process.exitCode = 1;
      return;
    }
  }
  if (sub === "init" || sub === "migrate") {
    await runtime.storage.migrate();
    printJson(runtime.storage.status ? await runtime.storage.status() : { ok: true });
    return;
  }
  if (sub === "status") {
    printJson(runtime.storage.status ? await runtime.storage.status() : { verify: await runtime.storage.verify(), stats: await runtime.storage.stats(), activeBrain: await runtime.storage.brainImports.active() });
    return;
  }
  if (sub === "reset") {
    if (!args.includes("--confirm-local-dev-only")) return usage("scce db reset --confirm-local-dev-only");
    if (!runtime.storage.resetLocalDevOnly) throw new Error("storage adapter does not expose local reset");
    printJson(await runtime.storage.resetLocalDevOnly({ confirmLocalDevOnly: true }));
    return;
  }
  if (sub === "verify") {
    // The live schema check and the declared storage contract are one command: a schema that verifies against a
    // contract that is itself inconsistent proves nothing.
    const contract = createPostgresContract({ schema: config.database.schema });
    const contractChecks = verifyPostgresContract(contract);
    return printJson({
      ...await runtime.storage.verify(),
      contract: {
        schema: contract.schema,
        tables: contract.tables.length,
        failed: contractChecks.filter(check => !check.passed),
        passed: contractChecks.filter(check => check.passed).length
      }
    });
  }
  if (sub === "indexes") {
    // Deferring read indexes for a corpus build is a scheduling change, not a schema change: db migrate is the
    // only way back, and db verify refuses the schema until it has run.
    const storage = runtime.storage as unknown as Parameters<typeof deferBulkLoadIndexes>[0];
    if (args[1] === "defer") {
      if (!args.includes("--confirm-not-serving")) {
        return usage("scce db indexes defer --confirm-not-serving   (drops read indexes for a bulk corpus build; db verify fails until db migrate restores them)");
      }
      const result = await deferBulkLoadIndexes(storage, config.database.schema);
      return printJson({ ...result, restoreWith: "scce db migrate", verifyFailsUntilRestored: true });
    }
    if (args[1] === "status" || args[1] === undefined) {
      const deferred = await deferredBulkLoadIndexes(storage);
      return printJson({ deferred, deferrableTables: [...BULK_LOAD_DEFERRABLE_TABLES], restoreWith: deferred.length ? "scce db migrate" : null });
    }
    return usage("scce db indexes [status] | defer --confirm-not-serving");
  }
  if (sub === "backup" || sub === "restore" || sub === "verify-backup") {
    const flag = (name: string) => args.find(arg => arg.startsWith(`${name}=`))?.slice(name.length + 1);
    const target = { databaseUrl: config.database.url, schema: config.database.schema };
    if (sub === "backup") {
      const out = flag("--out");
      if (!out) return usage("scce db backup --out=<brain.dump>");
      return printJson(await backupBrain({ target, outputPath: out }));
    }
    const dump = flag("--dump");
    if (!dump) return usage(`scce db ${sub} --dump=<brain.dump>`);
    if (sub === "verify-backup") return printJson(await verifyBrainBackup({ dumpPath: dump }));
    const confirmDatabase = flag("--confirm-database");
    if (!confirmDatabase) return usage("scce db restore --dump=<brain.dump> --confirm-database=<name> [--replace-schema]");
    return printJson(await restoreBrain({
      dumpPath: dump, target, confirmDatabase, replaceSchema: args.includes("--replace-schema")
    }));
  }
  if (sub === "stats") return printJson(await runtime.storage.stats());
  if (sub === "contract") {
    // The declared schema, printable as the SQL it stands for, so an operator can diff the contract against the database.
    const contract = createPostgresContract({ schema: config.database.schema });
    if (args.includes("--sql")) {
      for (const statement of renderPostgresContractSql(contract)) process.stdout.write(`${statement}\n`);
      return;
    }
    return printJson({
      schema: contract.schema,
      extensions: contract.extensions,
      tables: contract.tables.map(table => ({ name: table.name, columns: table.columns.length, indexes: table.indexes?.length ?? 0 })),
      checks: verifyPostgresContract(contract)
    });
  }
  if (sub === "audit") {
    // Plan items 66/68: the periodic full-audit maintenance command --
    // deliberately ignores any in-process governance checkpoint and
    // recomputes the entire event hash chain from scratch (item 67
    // proved live that the bounded/incremental verification path used
    // during normal turn processing cannot see a tamper before its
    // checkpoint anchor; this command is the only thing that can).
    // Run this on a real schedule (see docs/IMPLEMENTATION_STATUS.md's
    // governance verification section for the recommended cadence) --
    // this repo does not install an automated cron for it.
    const storage = runtime.storage as unknown as {
      query<T>(sql: string, params?: unknown[]): Promise<T[]>;
      table(name: string): string;
    };
    const report = await fullyVerifyEventLedger(storage);
    printJson(report);
    if (!report.passed) process.exitCode = 1;
    return;
  }
  return usage("scce db <status|init|migrate|verify|stats|audit|compact-unit-metadata|consolidate-segmentation|reset --confirm-local-dev-only>");
}

// Default thresholds a shadow model must clear to be considered
// promotable. Conservative starting defaults, not yet validated against
// real production comparison volume -- see docs/IMPLEMENTATION_STATUS.md
// (plan item 36) for the honest caveat and how to override them.
const RANKER_DEFAULT_MIN_RECALL_AT_1 = 0.6;
const RANKER_DEFAULT_MIN_PAIRWISE_ACCURACY = 0.6;
const RANKER_DEFAULT_HOLDOUT_FRACTION = 0.2;
const RANKER_DEFAULT_EXAMPLE_LIMIT = 2000;

async function ranker(runtime: ReturnType<typeof createNodeRuntime>, args: string[]): Promise<void> {
  const sub = args[0];
  const rest = args.slice(1);
  const taskClass = flagValue(rest, "--task-class=") ?? FTRL_GRAPH_NODE_RANK_TASK_CLASS;
  const featureSchemaId = RETRIEVAL_RANK_FEATURE_SCHEMA_V1;
  const store = runtime.storage.sparseRanking;
  const comparisons = runtime.storage.sparseRankingComparisons;
  if (!store) return usage("no sparseRanking model store configured on this runtime");

  if (sub === "init") {
    const existing = await store.readActive(taskClass, featureSchemaId);
    if (existing) {
      printJson({ status: "already_active", modelId: existing.modelId, lifecycle: existing.lifecycle });
      return;
    }
    const modelId = `ftrl:${taskClass}:${Date.now()}`;
    const now = Date.now();
    // Bootstrap only: a freshly-created model with zero coordinates
    // scores every candidate identically (rawScore=0), so it cannot
    // yet influence anything -- it exists purely as the canonical
    // checkpoint id that shadow ranking and comparison logging attach
    // real, later-evaluated updates to. This is the one place
    // "approved"/"active" is assigned without a held-out evaluation
    // pass, and only because an empty model has nothing to evaluate.
    // Every subsequent promotion of a *trained* model must go through
    // `evaluate` -- this bootstrap step runs exactly once per task
    // class (guarded by the readActive check above).
    const bootstrap: SparseRankingCheckpoint = {
      modelId,
      taskClass,
      featureSchemaId,
      lifecycle: "approved",
      state: {
        schemaVersion: "scce.ftrl-proximal-ranker.v1",
        modelId,
        featureSchemaId,
        hyperparameters: { alpha: 0.1, beta: 1, l1: 0.1, l2: 1 },
        createdAt: now,
        updatedAt: now,
        examplesSeen: 0,
        coordinates: []
      },
      trainingWindow: { firstExampleAt: now, lastExampleAt: now },
      examplesSeen: 0,
      informationLabel: { tenantId: "scce.local", principals: [], compartments: [], exportClass: "public", mergePolicy: "isolated" },
      createdAt: now
    };
    await store.putCheckpoint(bootstrap);
    await store.activate({ modelId, taskClass, featureSchemaId });
    printJson({ status: "bootstrapped", modelId, note: "empty model, zero coordinates -- collects shadow comparisons until a real evaluate/promote cycle trains and validates it" });
    return;
  }

  if (sub === "evaluate") {
    if (!comparisons) return usage("no sparseRankingComparisons log configured on this runtime");
    const checkpoint = await store.readActive(taskClass, featureSchemaId);
    if (!checkpoint) return usage(`no active checkpoint for task class ${taskClass} -- run "scce ranker init" first`);
    const holdoutFraction = numberFlag(rest, "--holdout=") ?? RANKER_DEFAULT_HOLDOUT_FRACTION;
    const limit = numberFlag(rest, "--examples=") ?? RANKER_DEFAULT_EXAMPLE_LIMIT;
    const minRecallAt1 = numberFlag(rest, "--min-recall-at-1=") ?? RANKER_DEFAULT_MIN_RECALL_AT_1;
    const minPairwiseAccuracy = numberFlag(rest, "--min-pairwise-accuracy=") ?? RANKER_DEFAULT_MIN_PAIRWISE_ACCURACY;
    const examples = await comparisons.listRecent({ taskClass, featureSchemaId, limit });
    const evaluation = evaluateFtrlHeldOut({
      examples,
      modelId: checkpoint.modelId,
      featureSchemaId,
      holdoutFraction,
      kValues: [1, 3, 5]
    });
    if (!evaluation) {
      printJson({ status: "insufficient_data", modelId: checkpoint.modelId, exampleCount: examples.length, note: "not enough comparison examples on both sides of the temporal holdout split to produce a real evaluation" });
      return;
    }
    const evaluationRanker = createFtrlProximalRanker({ modelId: checkpoint.modelId, featureSchemaId, state: checkpoint.state });
    const calibration = fitFtrlCalibration({ ranker: evaluationRanker, examples, calibrationId: `${checkpoint.modelId}:${Date.now()}` });
    const passed = evaluation.recallAtK[1]! >= minRecallAt1 && evaluation.pairwiseAccuracy >= minPairwiseAccuracy;
    const evaluationRecord = {
      evaluation,
      calibration,
      thresholds: { minRecallAt1, minPairwiseAccuracy },
      passed,
      evaluatedAt: Date.now()
    };
    await store.putCheckpoint({ ...checkpoint, lifecycle: "evaluated", evaluation: toJsonValue(evaluationRecord) });
    printJson({ status: "evaluated", modelId: checkpoint.modelId, ...evaluationRecord });
    return;
  }

  if (sub === "promote") {
    const checkpoint = await store.readActive(taskClass, featureSchemaId);
    if (!checkpoint) return usage(`no active checkpoint for task class ${taskClass}`);
    if (checkpoint.lifecycle !== "evaluated") {
      printJson({ status: "refused", reason: `checkpoint lifecycle is "${checkpoint.lifecycle}", not "evaluated" -- run "scce ranker evaluate" first` });
      return;
    }
    const record = checkpoint.evaluation as { passed?: boolean } | undefined;
    if (!record?.passed) {
      printJson({ status: "refused", reason: "the recorded evaluation did not pass its thresholds", evaluation: checkpoint.evaluation });
      return;
    }
    await store.putCheckpoint({ ...checkpoint, lifecycle: "approved" });
    await store.activate({ modelId: checkpoint.modelId, taskClass, featureSchemaId, expectedCurrentModelId: checkpoint.modelId });
    printJson({ status: "promoted", modelId: checkpoint.modelId });
    return;
  }

  if (sub === "export") {
    const checkpoint = await store.readActive(taskClass, featureSchemaId);
    if (!checkpoint) return usage(`no active checkpoint for task class ${taskClass}`);
    const target = rest.find(arg => !arg.startsWith("--"));
    // Serialized by the ranker itself, so what leaves here is exactly what restore reads back.
    const serialized = createFtrlProximalRanker({
      modelId: checkpoint.modelId,
      featureSchemaId,
      state: checkpoint.state
    }).serialize();
    if (target) await writeFile(path.resolve(target), serialized, "utf8");
    else process.stdout.write(`${serialized}
`);
    printJson({ status: "exported", modelId: checkpoint.modelId, examplesSeen: checkpoint.examplesSeen, ...(target ? { path: path.resolve(target) } : {}) });
    return;
  }

  if (sub === "import") {
    const source = rest.find(arg => !arg.startsWith("--"));
    if (!source) return usage("scce ranker import <state.json> [--task-class=<id>]");
    const serialized = await readFile(path.resolve(source), "utf8");
    // The state is restored through the ranker before anything is stored: a malformed or foreign-schema state is
    // rejected here rather than written into the checkpoint store and discovered at ranking time.
    // A trained model keeps its own identity across machines; the import stores it under the id it was trained as.
    const declaredModelId = ((): string | undefined => {
      try {
        const parsed = JSON.parse(serialized) as { modelId?: unknown };
        return typeof parsed.modelId === "string" && parsed.modelId.trim() ? parsed.modelId : undefined;
      } catch {
        return undefined;
      }
    })();
    if (!declaredModelId) {
      printJson({ status: "refused", reason: "serialized ranker state does not name its own modelId" });
      process.exitCode = 1;
      return;
    }
    const modelId = declaredModelId;
    let restored;
    try {
      restored = restoreFtrlProximalRanker(serialized, { modelId, featureSchemaId });
    } catch (error) {
      printJson({ status: "refused", reason: error instanceof Error ? error.message : String(error) });
      process.exitCode = 1;
      return;
    }
    const state = restored.snapshot();
    const now = Date.now();
    // Importing must never quietly demote a model that is already approved or active for this task class.
    const existing = await store.readActive(taskClass, featureSchemaId);
    if (existing && existing.modelId === modelId && !rest.includes("--replace")) {
      printJson({
        status: "refused",
        reason: `${modelId} is the active checkpoint for ${taskClass} (lifecycle "${existing.lifecycle}"); pass --replace to overwrite it`
      });
      process.exitCode = 1;
      return;
    }
    await store.putCheckpoint({
      modelId,
      taskClass,
      featureSchemaId,
      lifecycle: "candidate",
      state,
      trainingWindow: { firstExampleAt: state.createdAt, lastExampleAt: state.updatedAt },
      examplesSeen: state.examplesSeen,
      informationLabel: { tenantId: "scce.local", principals: [], compartments: [], exportClass: "public", mergePolicy: "isolated" },
      createdAt: now
    });
    printJson({
      status: "imported",
      modelId,
      lifecycle: "candidate",
      examplesSeen: state.examplesSeen,
      coordinates: state.coordinates.length,
      note: "stored as a candidate; it must pass scce ranker evaluate before it can be promoted"
    });
    return;
  }

  return usage("scce ranker <init|evaluate|promote|export|import> [--task-class=graph.node_rank.v1] [--holdout=0.2] [--examples=2000] [--min-recall-at-1=0.6] [--min-pairwise-accuracy=0.6]");
}

async function inspect(runtime: ReturnType<typeof createNodeRuntime>, config: Awaited<ReturnType<typeof readScceRuntimeConfig>>, args: string[]): Promise<void> {
  const target = args[0] ?? "last";
  if (target === "v2-artifacts") {
    const artifactRoot = args[1];
    if (!artifactRoot) return usage("scce inspect v2-artifacts <copied-v2-root> [--max-depth=<n>] [--max-files=<n>] [--hash-work-extent-mb=<n>|--no-hashes]");
    printJson(await inspectV2Artifacts(path.resolve(artifactRoot), parseV2ArtifactInspectOptions(args.slice(2))));
    return;
  }
  if (target === "stream") {
    const streamPath = args[1];
    if (!streamPath) return usage("scce inspect stream <path>");
    printJson(await inspectV2Stream(path.resolve(streamPath), parseV2ArtifactInspectOptions(args.slice(2))));
    return;
  }
  if (target === "stream-topic") {
    const parsed = parseStreamTopicArgs(args.slice(1), config);
    if (!parsed.topic) return usage("scce inspect stream-topic <topic> [--path=<lookup-or-root>] [--index=<lookup>] [--root=<root>]");
    printJson(await inspectV2StreamTopic(parsed.topic, parsed.paths, { maxLookupBytes: parsed.maxLookupBytes }));
    return;
  }
  if (target === "graph-shard") {
    const filePath = args[1];
    if (!filePath) return usage("scce inspect graph-shard <file>");
    printJson(await inspectV2GraphShard(path.resolve(filePath), parseBoundedDecodeOptions(args.slice(2))));
    return;
  }
  if (target === "topic") {
    const parsed = parseTopicInspectArgs(args.slice(1));
    if (!parsed.topic) return usage("scce inspect topic <topic> [--question=<question>]");
    printJson(await inspectV2Topic(runtime.storage, parsed.topic, { question: parsed.question }));
    return;
  }
  if (target === "profile") {
    const filePath = args[1];
    if (!filePath) return usage("scce inspect profile <file>");
    printJson(await inspectV2Profile(path.resolve(filePath)));
    return;
  }
  if (target === "ngram") {
    const filePath = args[1];
    if (!filePath) return usage("scce inspect ngram <file>");
    printJson(await inspectV2Ngram(path.resolve(filePath), parseBoundedDecodeOptions(args.slice(2))));
    return;
  }
  if (target === "brain" && args[1] === "--import" && args[2]) {
    printJson(await runtime.kernel.inspect({ kind: "brain-import", importRunId: args[2] }));
    return;
  }
  if (target === "import" && args[1]) {
    printJson(await runtime.kernel.inspect({ kind: "brain-import", importRunId: args[1] }));
    return;
  }
  if (target === "source" && args[1]) {
    printJson(await inspectSourceVersion(runtime, args[1]));
    return;
  }
  if (target === "evidence" && args[1]) {
    const evidence = await runtime.storage.evidence.getEvidence(args[1] as never);
    const sourceVersions = evidence ? await runtime.storage.evidence.sourceVersionsForEvidence([evidence.id]) : [];
    printJson({ schema: "scce.inspect.evidence.v1", evidence, sourceVersions, found: Boolean(evidence) });
    return;
  }
  if (target === "trace" && args[1]) {
    printJson(await runtime.kernel.replay(args[1] as never));
    return;
  }
  printJson(await runtime.kernel.inspect(parseInspect(args)));
}

async function inspectSourceVersion(runtime: ReturnType<typeof createNodeRuntime>, sourceVersionId: string): Promise<unknown> {
  const storage = runtime.storage as unknown as {
    query?<T>(sql: string, params?: unknown[]): Promise<T[]>;
    table?(name: string): string;
  };
  if (storage.query && storage.table) {
    const rows = await storage.query<{
      id: string;
      source_id: string;
      namespace: string;
      canonical_uri: string;
      content_hash: string;
      media_type: string;
      observed_at: Date;
      byte_length: string;
      trust: string;
      metadata_json: unknown;
    }>(
      `SELECT sv.*, s.namespace, s.canonical_uri FROM ${storage.table("source_versions")} sv JOIN ${storage.table("sources")} s ON s.id=sv.source_id WHERE sv.id=$1`,
      [sourceVersionId]
    );
    return { schema: "scce.inspect.source_version.v1", found: rows.length > 0, sourceVersion: rows[0] ?? null };
  }
  return { schema: "scce.inspect.source_version.v1", found: false, sourceVersion: null, warning: "source lookup requires PostgreSQL adapter" };
}

function parseInspect(args: string[]): InspectionTarget {
  const value = args[0] ?? "last";
  if (value === "brain" && args[1] === "--import" && args[2]) return { kind: "brain-import", importRunId: args[2] };
  if (value === "last" || value === "graph" || value === "ingestion" || value === "codebase" || value === "model" || value === "self" || value === "snapshot" || value === "proofs" || value === "brain" || value === "language" || value === "graph-priors" || value === "language-memory" || value === "localization" || value === "corrections" || value === "math-spine") return value;
  return { kind: "episode", episodeId: value as never };
}

function flagValue(args: string[], prefix: string): string | undefined {
  const arg = args.find(entry => entry.startsWith(prefix));
  return arg ? requiredStringFlag(arg, prefix) : undefined;
}

function numberFlag(args: string[], prefix: string): number | undefined {
  const value = flagValue(args, prefix);
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`invalid ${prefix.slice(0, -1)} value`);
  return parsed;
}

function parseArgs(argv: string[]): Parsed {
  const args = [...argv];
  let configPath = "scce.config.json";
  let schema: string | undefined;
  let json = false;
  while (args[0]?.startsWith("--")) {
    const flag = args.shift();
    if (flag === "--config") configPath = args.shift() ?? configPath;
    else if (flag === "--schema") schema = args.shift() ?? schema;
    else if (flag === "--json") json = true;
    else if (flag === "--help" || flag === "-h") { args.unshift(flag); break; }
    else throw new UsageError(`unknown flag: ${flag}`);
  }
  const command = args.shift();
  if (args[0] === "--json") { json = true; args.shift(); }
  // The same flag after the command means the same thing; requiring it first silently used the default config.
  const rest: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const value = args[index];
    if (value === "--config") { configPath = args[++index] ?? configPath; continue; }
    if (value?.startsWith("--config=")) { configPath = value.slice("--config=".length) || configPath; continue; }
    if (value === "--schema") { schema = args[++index] ?? schema; continue; }
    if (value?.startsWith("--schema=")) { schema = value.slice("--schema=".length) || schema; continue; }
    if (value !== undefined) rest.push(value);
  }
  return { configPath, json, command, args: rest, ...(schema ? { schema } : {}) };
}

function parseTurnArgs(args: string[]): { text: string; webRequested: boolean; sessionId?: string; conversationId?: string; targetLanguage?: string; detailProfileId?: string } {
  const textParts: string[] = [];
  let webRequested = false;
  let sessionId: string | undefined;
  let conversationId: string | undefined;
  let targetLanguage: string | undefined;
  let detailProfileId: string | undefined;
  for (const arg of args) {
    if (arg === "--web") {
      webRequested = true;
      continue;
    }
    if (arg.startsWith("--session-id=")) {
      sessionId = requiredStringFlag(arg, "--session-id=");
      continue;
    }
    if (arg.startsWith("--conversation-id=")) {
      conversationId = requiredStringFlag(arg, "--conversation-id=");
      continue;
    }
    if (arg.startsWith("--target-language=")) {
      targetLanguage = requiredStringFlag(arg, "--target-language=");
      continue;
    }
    if (arg.startsWith("--detail=")) {
      // The signal-to-profile table lives with the profiles themselves, so a new detail signal is added in one place.
      const detail = requiredStringFlag(arg, "--detail=").toLocaleLowerCase();
      const profile = detailProfileIdFromSignal(detail);
      if (!profile) throw new Error(`turn detail must be one of the ${detailSignalCount()} declared detail signals`);
      detailProfileId = profile;
      continue;
    }
    if (arg.startsWith("--detail-profile=")) {
      detailProfileId = requiredStringFlag(arg, "--detail-profile=");
      continue;
    }
    if (arg.startsWith("--web-limit=")) {
      webRequested = true;
      positiveNumberFlag(arg, "--web-limit=");
      continue;
    }
    if (arg.startsWith("--web-max-pages=")) {
      webRequested = true;
      positiveNumberFlag(arg, "--web-max-pages=");
      continue;
    }
    if (arg.startsWith("--web-max-bytes=")) {
      webRequested = true;
      positiveNumberFlag(arg, "--web-max-bytes=");
      continue;
    }
    if (arg.startsWith("--web-min-evidence=")) {
      webRequested = true;
      positiveNumberFlag(arg, "--web-min-evidence=");
      continue;
    }
    if (arg.startsWith("--web-min-lcb=")) {
      webRequested = true;
      boundedNumberFlag(arg, "--web-min-lcb=", 0, 1);
      continue;
    }
    textParts.push(arg);
  }
  return { text: textParts.join(" ").trim(), webRequested, sessionId, conversationId, targetLanguage, detailProfileId };
}

function requiredStringFlag(arg: string, prefix: string): string {
  const value = arg.slice(prefix.length).trim();
  if (!value) throw new Error(`invalid ${prefix.slice(0, -1)} value`);
  return value;
}

function positiveNumberFlag(arg: string, prefix: string): number {
  const value = Number(arg.slice(prefix.length));
  if (!Number.isFinite(value) || value <= 0) throw new Error(`invalid ${prefix.slice(0, -1)} value`);
  return value;
}

function boundedNumberFlag(arg: string, prefix: string, min: number, max: number): number {
  const value = Number(arg.slice(prefix.length));
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(`invalid ${prefix.slice(0, -1)} value`);
  return value;
}

/** Set from --json before dispatch; read by usage/help/error rendering. */
let jsonOutput = false;

class UsageError extends Error {
  constructor(message: string) { super(message); this.name = "UsageError"; }
}

/** The investor proof moment, as a checklist: every step is a real command in this repo. */
function printDemo(): void {
  const steps = [
    { step: "init", command: "node tools/init.mjs", proves: "one-command local setup; secrets generated, nothing downloaded" },
    { step: "serve", command: "docker compose up --build", proves: "postgres + native server + workbench at http://127.0.0.1:3874/workbench/" },
    { step: "smoke", command: "node tools/docker-smoke.mjs --url http://127.0.0.1:3874", proves: "workbench served, OpenAPI present, mutating routes token-gated, foreign Host refused" },
    { step: "seed", command: "SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) node tools/seed-sample-brain.mjs --apply", proves: "three tiny sources learned through the real ingest API" },
    { step: "ask", command: "SCCE_SERVER_URL=http://127.0.0.1:3874 SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) node tools/live-probe.mjs \"What does the lighthouse keeper do at dawn?\"", proves: "grounded answer from admitted evidence on a trained brain; on a fresh sample-only brain this currently declines (no admissible surface) — see QUICKSTART known limit" },
    { step: "decline", command: "SCCE_SERVER_URL=http://127.0.0.1:3874 SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) node tools/live-probe.mjs \"What is the capital of the Moon?\"", proves: "honest decline as an answer: human message plus typed reason withheld.no_admitted_evidence" },
    { step: "inspect", command: "open the workbench task: Evidence explorer + Trace explorer", proves: "every claim and frame inspectable; nothing is a black box" }
  ];
  if (jsonOutput) { printJson({ ok: true, demo: steps }); return; }
  process.stdout.write("SCCE proof demo\n\n" + steps.map((entry, index) =>
    `${index + 1}. ${entry.step}: ${entry.command}\n   proves: ${entry.proves}`).join("\n") + "\n");
}

function printHelp(topic?: string): void {
  if (jsonOutput) printJson(helpAsJson(topic));
  else process.stdout.write(renderHelp(topic));
}

/**
 * Usage errors exit 2 and print to stderr; only explicit help exits 0.
 * Call sites pass the exact expected shape, which stays the first line so
 * existing operator muscle memory (and log greps) keep working.
 */
function usage(error?: string): void {
  process.exitCode = 2;
  if (jsonOutput) {
    process.stderr.write(`${JSON.stringify({ ok: false, error: error ?? "usage error", help: helpAsJson() }, null, 2)}\n`);
    return;
  }
  if (error) {
    const suggestion = error.startsWith("unknown command: ")
      ? suggestCommand(error.slice("unknown command: ".length)) : undefined;
    process.stderr.write(`${error}\n${suggestion ? `Did you mean \`scce ${suggestion}\`?\n` : ""}\n`);
  }
  process.stderr.write(renderHelp());
}

/** Manifest phases with an explicit source-selection receipt must not report successful process completion for a partial run. */
function printCorpusTrainingReport(report: unknown, brainManifestPath: string | undefined): void {
  printJson(report);
  if (!brainManifestPath) return;
  const selection = report !== null && typeof report === "object" && "selection" in report ? report.selection : undefined;
  if (selection === null || typeof selection !== "object" || Array.isArray(selection) || !("languageTrainingComplete" in selection)
    || selection.languageTrainingComplete !== true) process.exitCode = 1;
}

function printJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function previewText(value: string, maxChars = 600): string {
  return String(summarizeForTrace(value, maxChars));
}

main().catch(error => {
  if (error instanceof UsageError) {
    usage(error.message);
    return;
  }
  if (jsonOutput) {
    process.stderr.write(`${JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }, null, 2)}\n`);
  } else {
    process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  }
  process.exitCode = 1;
});
