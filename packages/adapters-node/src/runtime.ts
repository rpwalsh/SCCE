// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { getHeapStatistics } from "node:v8";
import { join } from "node:path";
import { surfaceLanguageCacheBudgetForHeap } from "./runtime-language-memory-budget.js";
import {
  createDurableExecutiveEpisode,
  createExecutiveEpisodeMachine,
  createHasher,
  createScceKernel,
  createCapabilityRegistry,
  createProgramLocalValidationCapability,
  createConnectorCapabilityOperations,
  createRuntimeCapabilities,
  toJsonValue,
  type Clock,
  type DurableExecutiveEpisode,
  type EvaluationConditionConfig,
  type RelationPotentialModel,
  type CalibrationModelSet,
  type ScceKernel,
  type ScceStorage,
  describeRelationPotentialCapability,
  type RelationPotentialArtifactRecord,
  type CognitiveCapability,
  type RuntimeCapabilities
} from "@scce/kernel";
import { automaticWebAcquisitionEnabled, type ScceRuntimeConfig } from "./config.js";
import { createExecutiveEventJournal, createPostgresStorageAdapter } from "./postgres.js";
import { NodeFileIngestAdapter } from "./files.js";
import { NodeBuildTestAdapter } from "./process.js";
import { runLocalExecutiveGoal, type LocalExecutiveGoalRequest } from "./local-executive-goal.js";
import { ConfiguredConnectorAdapter } from "./connectors.js";
import { createClipVisualEmbedder, registerVisualEmbedder } from "./visual-ingest.js";
import { createApprovalSession, type ApprovalSession } from "./approval-session.js";
import { createNodePostgresGovernanceProbe } from "./governance-probe.js";
import { corpusRegistryEntriesFromConfig } from "./config.js";
import { createWorkspaceCapabilityOperations } from "./workspace-capability-operations.js";

export interface NodeScceRuntime {
  storage: ScceStorage;
  kernel: ScceKernel;
  connectors: ConfiguredConnectorAdapter;
  approvals: ApprovalSession;
  /** Durable, crash-recoverable executive episode coordinator backed by Postgres. */
  executive: DurableExecutiveEpisode;
  capabilities: RuntimeCapabilities;
  runExecutiveGoal(request: LocalExecutiveGoalRequest): ReturnType<typeof runLocalExecutiveGoal>;
  /** Promoted relation-potential artifact resolution: await `hydrated` before claiming the component is active. */
  relationPotential: {
    hydrated: Promise<void>;
    capability(): CognitiveCapability;
    promotedModelId(): string | undefined;
  };
  close(): Promise<void>;
}

export interface NodeScceRuntimeOptions {
  /** Optional lower cache allowance; capped by the actual Node heap limit and resident heap headroom. */
  surfaceLanguageMemoryCacheMaxEstimatedBytes?: number;
  /** Explicit, immutable condition injection for sealed evaluation runs. */
  evaluationCondition?: EvaluationConditionConfig;
  evaluationRunId?: string;
  /** Injected clock/seed make sealed replay independent of ambient process state. */
  clock?: Clock;
  runSeed?: string;
  deterministicReplay?: boolean;
  /** Override the config model; null explicitly selects the identity fallback. */
  relationPotentialModel?: RelationPotentialModel | null;
  /** Installed calibration artifact's fitted model set; null explicitly selects the live observation refit. */
  calibrationModelSet?: CalibrationModelSet | null;
  /** Independent process-level governance controls; defaults to process.env. */
  governanceEnvironment?: Readonly<Record<string, string | undefined>>;
  /** Durable approval store path. Defaults to `scce.approvals.json` in the workspace root,
   *  so consent given in one process (e.g. `scce learn consent`) is honored by later ones. */
  approvalsFile?: string;
}

export function createNodeRuntime(config: ScceRuntimeConfig, options: NodeScceRuntimeOptions = {}): NodeScceRuntime {
  const informationAccess = config.security?.informationAccess;
  const sourceInformationLabel = config.security?.defaultSourceInformationLabel;
  if (!informationAccess || !sourceInformationLabel) {
    throw new Error("runtime requires security.informationAccess and security.defaultSourceInformationLabel");
  }
  const storage = createPostgresStorageAdapter({
    url: config.database.url,
    schema: config.database.schema,
    ssl: config.database.ssl,
    informationAccess
  });
  const files = new NodeFileIngestAdapter(config);
  const buildTest = new NodeBuildTestAdapter(config);
  const approvals = createApprovalSession(config, { filePath: options.approvalsFile ?? join(config.runtime.workspaceRoot, "scce.approvals.json") });
  const connectors = new ConfiguredConnectorAdapter(config, () => approvals.policyPatch());
  const governance = createNodePostgresGovernanceProbe({
    storage,
    approvals,
    workspaceRoot: config.runtime.workspaceRoot,
    environment: options.governanceEnvironment
  });
  // Lifecycle, not a config paste: the promoted artifact is read from the durable store. The explicit option still
  // wins (sealed evaluation), then the config model, and only a promoted artifact can make the component active.
  let resolvedRelationPotentialModel = options.relationPotentialModel === undefined
    ? config.runtime.relationPotentialModel
    : options.relationPotentialModel ?? undefined;
  let relationPotentialArtifact: RelationPotentialArtifactRecord | undefined;
  const relationPotentialPinned = options.relationPotentialModel !== undefined;
  const relationPotentialHydrated = relationPotentialPinned
    ? Promise.resolve()
    : storage.relationPotentialModels.readPromoted()
      .then(record => {
        if (!record) return;
        relationPotentialArtifact = record;
        resolvedRelationPotentialModel = record.model;
      })
      .catch(error => { console.error(`[scce] relation-potential artifact hydration failed: ${error instanceof Error ? error.message : String(error)}`); });
  const executive = createDurableExecutiveEpisode({
    machine: createExecutiveEpisodeMachine(createHasher()),
    journal: createExecutiveEventJournal(storage),
    maxConflictRetries: 5
  });
  const capabilities = createRuntimeCapabilities({ executive, blobs: storage.blobs,
    requestSignal: () => connectors.requestSignal(),
    withDispatchedEffect: operation => connectors.withRequestCancellationMasked(operation),
    operations: [...createConnectorCapabilityOperations({ connectors, blobs: storage.blobs, buildTest,
      capabilities: [...createCapabilityRegistry({ process: true,
        network: config.connectors.web?.enabled === true,
        outlook: config.connectors.outlook?.enabled === true,
        youtube: config.connectors.youtube?.enabled === true,
        telephone: config.connectors.telephone?.enabled === true }).all(), createProgramLocalValidationCapability(true)] }), ...createWorkspaceCapabilityOperations({ storage, config })],
    now: () => options.clock?.now() ?? Date.now(), dialogueMemory: storage.dialogueMemory });
  // Declared, config-gated visual embedder (Phase 3): registered for document extraction and
  // handed to the kernel only as a text->visual-space query function.
  const visualEmbeddings = config.ingestion?.visual?.embeddings;
  const visualEmbedder = visualEmbeddings?.enabled
    ? createClipVisualEmbedder({ modelId: visualEmbeddings.modelId, modelDir: visualEmbeddings.modelDir, log: message => console.error(`[scce] ${message}`) })
    : undefined;
  registerVisualEmbedder(visualEmbedder);
  const kernel = createScceKernel({
    storage,
    files,
    buildTest,
    governance,
    connectors,
    approvals,
    capabilities,
    ...(visualEmbedder ? { visualQueryEmbedder: (text: string) => visualEmbedder.embedText(text) } : {}),
    runtimeWebAutomaticAdmission: automaticWebAcquisitionEnabled(config),
    policy: config.policy,
    maxChunkBytes: config.runtime.maxChunkBytes,
    surfaceLanguageMemoryCacheMaxEstimatedBytes: surfaceLanguageCacheBudgetForHeap({
      heapLimitBytes: getHeapStatistics().heap_size_limit,
      residentHeapBytes: process.memoryUsage().heapUsed,
      requestedBytes: options.surfaceLanguageMemoryCacheMaxEstimatedBytes
    }),
    informationAccess,
    sourceInformationLabel,
    namespace: "scce-v3-runtime",
    // Real, long-lived adapter-backed runtime (server or CLI) -- safe and
    // worth it to isolate the deferred functional-cognition self-projection
    // in its own heap-capped child process. See storage.ts's
    // ScceKernelDeps.functionalCognitionOffloadProcess for why this must
    // stay opt-in rather than the default.
    functionalCognitionOffloadProcess: true,
    // Explicit config opt-in only -- see ScceRuntimeConfig.runtime.
    allowSyntheticRequestRequirementBootstrap: config.runtime.allowSyntheticRequestRequirementBootstrap === true,
    // Live functional-consciousness authorization: with the standing
    // self-state register, authorized mode costs a turn nothing (the gate
    // reads the latest completed background projection under a freshness
    // bound), so it is config-driven rather than hardwired off.
    functionalCognitionAuthorizeCapabilities: config.runtime.functionalCognitionAuthorizeCapabilities === true,
    corpusRegistry: corpusRegistryEntriesFromConfig(config),
    evaluationCondition: options.evaluationCondition,
    evaluationRunId: options.evaluationRunId,
    clock: options.clock,
    runSeed: options.runSeed,
    deterministicReplay: options.deterministicReplay,
    relationPotentialModel: () => resolvedRelationPotentialModel,
    // An installed calibration artifact is frozen at load time; the provider form matches the
    // relation-potential seam and leaves the door open to a durable-store hydration later.
    calibrationModelSet: () => options.calibrationModelSet ?? undefined,
    fieldOperatorRouting: config.runtime.fieldOperatorRouting,
    executive
  });
  const relationPotential = {
    hydrated: relationPotentialHydrated,
    capability: () => describeRelationPotentialCapability({
      artifact: relationPotentialArtifact ? "promoted" : "untrained",
      record: relationPotentialArtifact,
      note: relationPotentialArtifact
        ? `promoted artifact ${relationPotentialArtifact.modelId} selected`
        : relationPotentialPinned && resolvedRelationPotentialModel
          ? `model pinned by caller (${resolvedRelationPotentialModel.modelId}); not a promoted artifact`
          : "no promoted relation-potential artifact; field engine returns identity"
    }),
    promotedModelId: () => relationPotentialArtifact?.modelId
  };
  const productionTurn = kernel.turn.bind(kernel);
  kernel.turn = input => connectors.withRequestBudget(() => productionTurn(input), input.runtimeControl?.signal);
  return { storage, kernel, connectors, approvals, executive, capabilities, relationPotential,
    runExecutiveGoal: request => runLocalExecutiveGoal({ request, capabilities, ownerId: informationAccess.principalId, policy: config.policy,
      approved: approvals.isApproved({ capabilityId: "process.build_test", input: toJsonValue(request) }) }),
    close: () => storage.close() };
}
