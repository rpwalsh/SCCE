// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import {publishWorkspaceOwnedContracts,type WorkspaceContractCompilation,type WorkspaceContractBinding} from "./workspace-owned-contracts.js";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { lstat, open, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  answerFromWorkspaceCoreContext,
  resolveWorkspaceSourceOwnership,
  assertExecutedCompilerWitness,
  canonicalStringify,
  buildWorkspaceTaskConstraintGraph,
  CALIBRATION_TASK_CLASS_IDS,
  latestDialogueStyleProfile,
  loadCalibrationModelSet,
  normalizePath,
  persistDialogueOutcomeAndLearn,
  persistDialogueTurn,
  planStreamRhythm,
  createWorkspaceCoreFusion,
  verifyPatchTransactionPlan,
  createHasher,
  materializeTypeScriptCodeActionRepair,
  TYPESCRIPT_CODE_ACTION_REPAIR_FAMILY,
  toJsonValue,
  createWorkspaceRevisionSnapshot,
  selectWorkspaceTransformationFamily,
  workspaceTaskConstraintEvidenceSpanId,
  generateWorkspacePatchPlan,
  generateWorkspacePatchPlanFromProgramGraph,
  type DialoguePragmaticsResult,
  type FileArtifact,
  type IngestResult,
  type JsonValue,
  type PatchTransactionPlan,
  type ProgramGraph,
  type ProgramDiagnostic,
  type WorkspaceProgramPatchPlanGenerationResult,
  type RepoSnapshot,
  type WorkspaceCorePromotionResult,
  type WorkspaceKernelAnswerResult,
  type WorkspacePatchPlanGenerationResult,
  type WorkspaceTaskConstraintGraph,
  type WorkspaceTransformationFamilySelection,
  type WorkspacePatchProposalAssessment,
  type WorkspacePatchValidationPlan,
  type WorkspaceRecord,
  type WorkspaceReportRecord,
  type WorkspaceRevisionSnapshot,
  type WorkspaceSemanticProgramObservation,
  type WorkspaceSourceFileRecord
} from "@scce/kernel";
import type { ScceRuntimeConfig } from "./config.js";
import type { NodeScceRuntime } from "./runtime.js";
import { analyzeDeveloperRepo, type RepoIntelligenceAnalysis, type RepoIntelligenceFolderOptions } from "./repo-intelligence-folder.js";
import { inspectEngineeringCorpusFolder, type EngineeringCorpusFileInspection, type EngineeringCorpusFolderInspection } from "./engineering-corpus-folder.js";
import {
  deriveTypeScriptCodeActionCandidates,
  deriveTypeScriptCodeActionRepair,
  type TypeScriptCodeActionCandidateSet,
  type TypeScriptObservedCompilerCommand
} from "./typescript-code-actions.js";
import { resolveTypeScriptCommandLane } from "./typescript-command-lane.js";
import { isMeasuredTypeScriptCompilerObservation, semanticCompilerProjectArgs, type ExecutedTypeScriptCompilerObservation } from "./typescript-compiler-observation.js";
import {
  buildTypeScriptSemanticProgramIndex,
  type TypeScriptSemanticProgramBounds,
  type TypeScriptSemanticProgramIndex
} from "./typescript-semantic-program-index.js";

export interface WorkspaceRuntimeOptions extends RepoIntelligenceFolderOptions {
  maxDocumentBytes?: number;
  conversationId?: string;
  targetLanguage?: string;
  useKernelAnswer?: boolean;
}

export interface WorkspaceSourceRef {
  path: string;
  lineStart?: number;
  lineEnd?: number;
  evidenceSpanId?: string;
  contentHash?: string;
  sourceVersionId?: string;
}

export interface WorkspaceFinding {
  id: string;
  kind: string;
  severity: "info" | "warning" | "high";
  statement: string;
  sourceRefs: WorkspaceSourceRef[];
  affectedFiles: string[];
  suggestedFix: string;
  confidence: number;
  metadata: JsonValue;
}

export interface WorkspaceSymbolSummary {
  id: string;
  name: string;
  kind: string;
  path: string;
  exported: boolean;
  defaultExport: boolean;
  sourceRef?: WorkspaceSourceRef;
  importedBy: string[];
  mentionedByDocs: string[];
  calledBy: string[];
}

export interface WorkspaceCommandSummary {
  id: string;
  name: string;
  command: string;
  sourcePath: string;
  kind: string;
  sourceRef?: WorkspaceSourceRef;
}

export interface WorkspaceRouteSummary {
  id: string;
  method: string;
  path: string;
  filePath: string;
  handlerHint?: string;
  sourceRef?: WorkspaceSourceRef;
}

export type WorkspaceQueryAdapterPath = "workspace_query_adapter";
export type WorkspaceKernelAdapterPath = "workspace_kernel_context";

export type WorkspaceIntentId =
  | "workspace.intent.symbol_definition"
  | "workspace.intent.route_inventory"
  | "workspace.intent.command_inventory"
  | "workspace.intent.import_relationship"
  | "workspace.intent.call_relationship"
  | "workspace.intent.test_surface"
  | "workspace.intent.unused_export"
  | "workspace.intent.risk_inventory"
  | "workspace.intent.task_inventory"
  | "workspace.intent.contradiction_inventory"
  | "workspace.intent.general_summary"
  | "workspace.intent.unsupported";

export interface WorkspaceIntentEvidence {
  signals: string[];
  observedTerms: string[];
  candidateCounts: Record<string, number>;
  sourceRefs: WorkspaceSourceRef[];
}

export interface WorkspaceQuestionAnswer {
  schema: "scce.workspace.answer.v1";
  path: WorkspaceQueryAdapterPath | WorkspaceKernelAdapterPath;
  generatedBy: "workspace_query_adapter" | "workspace-kernel-context";
  selectedIntentId: WorkspaceIntentId;
  intentEvidence: WorkspaceIntentEvidence;
  unsupportedReason?: string;
  question: string;
  answer: string;
  confidence: number;
  sourceRefs: WorkspaceSourceRef[];
  data: JsonValue;
  kernel?: WorkspaceKernelAnswerResult;
  streamPlan?: ReturnType<typeof planStreamRhythm>;
  report?: WorkspaceReportRecord;
}

export interface WorkspaceProjectReport {
  schema: "scce.workspace.project.v1";
  rootPath: string;
  workspace: WorkspaceRecord;
  inspection: EngineeringCorpusFolderInspection;
  repo: {
    summary: RepoSnapshot["summary"];
    hydrationValid: boolean;
    warnings: string[];
  };
  sources: WorkspaceSourceFileRecord[];
  summary: {
    body: string;
    sourceRefs: WorkspaceSourceRef[];
    counts: Record<string, number>;
  };
  map: {
    components: Array<{ path: string; kind: string; files: number; symbols: number; routes: number; tests: number; sourceRefs: WorkspaceSourceRef[] }>;
    modules: Array<{ path: string; languageId: string; declarations: number; imports: number; exports: number; roles: string[]; sourceRefs: WorkspaceSourceRef[] }>;
  };
  symbols: WorkspaceSymbolSummary[];
  commands: WorkspaceCommandSummary[];
  routes: WorkspaceRouteSummary[];
  gaps: WorkspaceFinding[];
  contradictions: WorkspaceFinding[];
  tasks: WorkspaceFinding[];
  coreFusion: WorkspaceCorePromotionResult;
  reports: {
    brief: string;
    patchPlan: string;
    handoff: string;
    review: string;
  };
}

export interface WorkspaceIngestReport {
  schema: "scce.workspace.ingest.v1";
  workspace: WorkspaceRecord;
  importBatchId: string;
  ingested: number;
  unchanged: number;
  changed: number;
  missing: number;
  failed: number;
  unsupported: number;
  kernelResults: IngestResult[];
  sources: WorkspaceSourceFileRecord[];
  project: WorkspaceProjectReport;
  sourceContracts: WorkspaceContractCompilation;
}

export interface WorkspaceRuntime {
  /** Resolves and validates the real workspace root a caller would otherwise have to re-derive per method (explicit rootPath if given, else the most recently ingested workspace's root). */
  resolveRoot(rootPath?: string): Promise<string>;
  init(rootPath: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceRecord>;
  ingest(rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceIngestReport>;
  project(rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceProjectReport>;
  answer(question: string, rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceQuestionAnswer>;
  recordOutcome(input: WorkspaceAnswerOutcomeInput, rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceAnswerOutcomeResult>;
  planPatch(input: WorkspacePatchPlanningInput, rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspacePatchPlanGenerationResult>;
  planCodingPatch(input: WorkspaceCodingPatchPlanningInput, rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceCodingPatchPlanningResult>;
  observeTypeScript(input: WorkspaceTypeScriptSemanticObservationInput, rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceTypeScriptSemanticObservation>;
  report(kind: WorkspaceReportRecord["reportKind"], rootPath?: string, options?: WorkspaceRuntimeOptions): Promise<WorkspaceReportRecord>;
}

export interface WorkspaceTypeScriptSemanticObservationInput {
  workspaceId: string;
  expectedWorkspaceUpdatedAt: number;
  tsconfigPath: string;
  bounds: TypeScriptSemanticProgramBounds;
}

export type WorkspaceTypeScriptSemanticObservation = WorkspaceSemanticProgramObservation<TypeScriptSemanticProgramIndex>;

export interface WorkspacePatchPlanningInput {
  workspaceId: string;
  expectedWorkspaceUpdatedAt: number;
  proposedFiles: Array<{
    path: string;
    content: string;
    mediaType: string;
    role: FileArtifact["role"];
    expectedContentHash: string | null;
  }>;
  deletions?: Array<{ path: string; expectedContentHash: string }>;
  requestedPaths: string[];
  assessment: WorkspacePatchProposalAssessment;
  validationPlan: WorkspacePatchValidationPlan;
}

export interface WorkspaceCodingPatchPlanningInput {
  workspaceId: string;
  expectedWorkspaceUpdatedAt: number;
  requestId: string;
  requestText: string;
  requestedPaths: string[];
  diagnosticCodes?: number[];
  /** The hydrated program graph the turn already planned; without it only the compiler-diagnostic lane can run. */
  program?: ProgramGraph;
  evidenceIds?: readonly string[];
  ownerRequirementIds?: readonly string[];
  validationPlan: WorkspacePatchValidationPlan;
}

export const WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA = "scce.workspace.compiler_patch_plan.v1" as const;

export interface WorkspaceCompilerPatchPlanGenerationResult {
  readonly schemaVersion: typeof WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA;
  readonly statusId: "scce.workspace.compiler_patch.selected.v1";
  readonly workspaceId: string;
  readonly revisionId: string;
  readonly revisionHash: string;
  readonly constraintGraph: WorkspaceTaskConstraintGraph;
  readonly selection: WorkspaceTransformationFamilySelection;
  readonly plan: NonNullable<WorkspaceTransformationFamilySelection["selected"]>["patchPlan"];
  /** The kernel repair lineage for the selected action, recomputed from exact base bytes; absent when it cannot be materialized. */
  readonly repairLineage?: JsonValue;
  readonly validationPlan: WorkspacePatchValidationPlan;
  readonly authorization: {
    readonly required: true;
    readonly granted: false;
    readonly capabilityId: "workspace.patch.apply";
  };
  readonly execution: {
    readonly state: "not_executed";
    readonly receipt: null;
  };
}

export type WorkspaceCompilerPatchUnresolvedReasonId =
  | "scce.workspace.compiler_patch.unresolved.diagnostic_selector_absent.v1"
  | "scce.workspace.compiler_patch.unresolved.compiler_lane_absent.v1"
  | "scce.workspace.compiler_patch.unresolved.compiler_lane_ambiguous.v1"
  | "scce.workspace.compiler_patch.unresolved.compiler_config_absent.v1";

export interface WorkspaceCompilerPatchUnresolvedResult {
  readonly schemaVersion: typeof WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA;
  readonly statusId: "scce.workspace.compiler_patch.unresolved.v1";
  readonly workspaceId: string;
  readonly revisionId: string;
  readonly revisionHash: string;
  readonly requestId: string;
  readonly requestedPaths: readonly string[];
  readonly reasonIds: readonly WorkspaceCompilerPatchUnresolvedReasonId[];
  readonly observedCompilerLaneCount: number;
  readonly selection: null;
  readonly plan: null;
  readonly execution: { readonly state: "not_executed"; readonly receipt: null };
}

/** An unresolved selector result is returned as data; request prose is never used to break ties. */
export type WorkspaceCodingPatchPlanningResult =
  | WorkspaceCompilerPatchPlanGenerationResult
  | WorkspaceCompilerPatchUnresolvedResult
  | WorkspaceTransformationFamilySelection
  | WorkspaceProgramPatchPlanGenerationResult;

/**
 * Converts only the server-owned compiler-planning success state into the
 * kernel handoff. This helper never accepts an approval or execution receipt.
 */
/** One fusion runtime for this module: promotion derives semantic ids from its clock and id factory, so they are stable. */
const workspaceCoreFusion = createWorkspaceCoreFusion();

export function verifiedCompilerPlansForTurn(
  result: WorkspaceCodingPatchPlanningResult
): readonly PatchTransactionPlan[] {
  // The program-graph lane hands off under the same rule as the compiler lane: authority absent, plan unexecuted.
  if ("programProposalTrace" in result) {
    if (result.authorization.required !== true
      || result.authorization.granted !== false
      || result.authorization.capabilityId !== "workspace.patch.apply") {
      throw new Error("workspace program plan handoff requires absent execution authority");
    }
    if (result.execution.state !== "not_executed" || result.execution.receipt !== null) {
      throw new Error("workspace program plan handoff requires an unexecuted plan");
    }
    verifyPatchTransactionPlan(result.plan);
    return Object.freeze([result.plan]);
  }
  if (!("statusId" in result) || result.statusId !== "scce.workspace.compiler_patch.selected.v1") return [];
  if (result.authorization.required !== true
    || result.authorization.granted !== false
    || result.authorization.capabilityId !== "workspace.patch.apply") {
    throw new Error("workspace compiler plan handoff requires absent execution authority");
  }
  if (result.execution.state !== "not_executed" || result.execution.receipt !== null) {
    throw new Error("workspace compiler plan handoff requires an unexecuted plan");
  }
  const selected = result.selection.selected;
  if (!selected || selected.execution.state !== "not_executed") {
    throw new Error("workspace compiler plan handoff requires the selected unexecuted transformation");
  }
  verifyPatchTransactionPlan(result.plan);
  verifyPatchTransactionPlan(selected.patchPlan);
  if (selected.patchPlan.planHash !== result.plan.planHash) {
    throw new Error("workspace compiler plan handoff selection does not match the returned plan");
  }
  return Object.freeze([result.plan]);
}

export interface WorkspaceAnswerOutcomeInput {
  status: "accepted" | "rejected" | "corrected";
  correctionText?: string;
  reportId?: string;
  conversationId?: string;
  promptText?: string;
}

export interface WorkspaceAnswerOutcomeResult {
  schema: "scce.workspace.answer_outcome.v1";
  reportId: string;
  conversationId: string;
  outcomeId: string;
  styleSnapshotId: string;
  calibrationObservationIds: string[];
  correctionId?: string;
  reversible: true;
}

interface DocumentLine {
  path: string;
  line: number;
  text: string;
  contentHash?: string;
}

interface CallSite {
  symbol: string;
  path: string;
  line: number;
}

interface WorkspaceSourceVersionBinding extends WorkspaceContractBinding {
  sourceVersionId: string;
  evidenceIds: string[];
}

const DEFAULT_OPTIONS: Required<WorkspaceRuntimeOptions> = {
  maxFiles: 4000,
  maxFileBytes: 2 * 1024 * 1024,
  maxDepth: 14,
  includeUnsupported: true,
  maxDocumentBytes: 512 * 1024,
  conversationId: "",
  targetLanguage: "und",
  useKernelAnswer: true
};

const FINDING_RANK: Record<WorkspaceFinding["severity"], number> = { high: 3, warning: 2, info: 1 };
const WORKSPACE_QUERY_ADAPTER_PATH: WorkspaceQueryAdapterPath = "workspace_query_adapter";
const WORKSPACE_REPORT_TEMPLATE = "workspace_report_template";

export function createWorkspaceRuntime(input: { runtime: NodeScceRuntime; config: ScceRuntimeConfig }): WorkspaceRuntime {
  return {
    async resolveRoot(rootPath) {
      return rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
    },
    async init(rootPath, options = {}) {
      const root = resolveAllowedRoot(rootPath, input.config);
      const now = Date.now();
      return await persistWorkspaceRecord(input.runtime,workspaceRecord(root,now,options));
    },
    async ingest(rootPath, options = {}) {
      const resolvedRoot = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      // A file target is a scoped ingest of that one file, not a workspace
      // rooted at the file itself: the folder inspector finds no sources
      // under a file path, so `scce ingest <file>` silently reported
      // ingested: 0 while the help text promises "Ingest a path". Root the
      // workspace at the containing folder and scope the pass to the file.
      let singleFile: string | undefined;
      let root = resolvedRoot;
      try {
        if ((await stat(resolvedRoot)).isFile()) { singleFile = resolvedRoot; root = path.dirname(resolvedRoot); }
      } catch { /* not stat-able: keep directory behavior and let the folder pass surface the error */ }
      const normalizedOptions = normalizeOptions(options);
      const now = Date.now();
      const workspace = await persistWorkspaceRecord(input.runtime,workspaceRecord(root,now,normalizedOptions));
      const importBatchId = `workspace_batch_${hashParts(workspace.id, String(now)).slice(0, 24)}`;
      const previous = await input.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: normalizedOptions.maxFiles * 2 });
      const previousBindings = await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot, previous);
      const project = await analyzeWorkspaceProject(root, normalizedOptions, previousBindings);
      const previousByPath = new Map(previous.map(file => [file.path, file]));
      const scopedSources = singleFile
        ? project.sources.filter(source => path.resolve(source.absolutePath) === singleFile)
        : project.sources;
      const currentPaths = new Set(scopedSources.map(source => source.path));
      const kernelResults: IngestResult[] = [];
      let ingested = 0;
      let unchanged = 0;
      let changed = 0;
      let failed = 0;
      let unsupported = singleFile ? (scopedSources.length === 0 ? 1 : 0) : project.inspection.totals.filesUnsupported;
      const pendingIngested: Array<{ source: WorkspaceSourceFileRecord; evidenceIds: string[] }> = [];

      for (const source of scopedSources) {
        const before = previousByPath.get(source.path);
        if (!source.contentHash) {
          await input.runtime.storage.workspace.putSourceFile({ ...source, ingestionStatus: "skipped", importBatchId, updatedAt: Date.now() });
          continue;
        }
        if (before?.contentHash === source.contentHash && (before.ingestionStatus === "ingested"
          || before.ingestionStatus === "skipped" && jsonRecord(before.metadata).skipReason === "unchanged")) {
          unchanged++;
          await input.runtime.storage.workspace.putSourceFile({ ...source, ingestionStatus: "skipped", importBatchId, updatedAt: Date.now(), metadata: mergeMetadata(source.metadata, { skipReason: "unchanged" }) });
          continue;
        }
        try {
          const result = await input.runtime.kernel.ingest({
            path: source.absolutePath,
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
              independenceGroup: `workspace:${workspace.id}`,
              accessScope: "owner_private",
              licenseStatus: "owner_authorized"
            },
            metadata: toJsonValue({
              workspace: workspaceMetadata(workspace),
              workspaceFile: {
                path: source.path,
                contentHash: source.contentHash,
                modifiedTime: source.modifiedTime,
                importBatchId
              },
              ingestionLane: "workspace",
              sourceKind: source.metadata && typeof source.metadata === "object" && !Array.isArray(source.metadata)
                ? (source.metadata as Record<string, JsonValue>).sourceKind ?? "workspace"
                : "workspace"
            })
          });
          kernelResults.push(result);
          ingested++;
          if (before) changed++;
          const evidenceIds = [...new Set(result.events.flatMap(event => evidenceIdsFromPayload(event.payload)))];
          // Resolve all newly ingested files together after the kernel work has
          // completed.  The durable evidence adapter can answer one batch for
          // the whole incremental suffix; resolving here per file turns a
          // multi-file ingest into an avoidable 2N query pattern.
          pendingIngested.push({ source, evidenceIds });
        } catch (error) {
          failed++;
          await input.runtime.storage.workspace.putSourceFile({ ...source, ingestionStatus: "failed", importBatchId, errors: [messageOf(error)], updatedAt: Date.now() });
        }
      }

      const ingestedBindings = await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot, pendingIngested.map(item => ({
        ...item.source,
        ingestionStatus: "ingested" as const,
        sourceVersionId: undefined,
        evidenceIds: item.evidenceIds as never[]
      })));
      for (const item of pendingIngested) {
        const binding = ingestedBindings.get(normalizePath(item.source.path));
        await input.runtime.storage.workspace.putSourceFile({
          ...item.source,
          ingestionStatus: "ingested",
          importBatchId,
          ...(binding ? { sourceVersionId: binding.sourceVersionId as WorkspaceSourceFileRecord["sourceVersionId"] } : {}),
          evidenceIds: (binding?.evidenceIds ?? item.evidenceIds) as never[],
          updatedAt: Date.now()
        });
      }

      let missing = 0;
      // A single-file pass makes no claim about its siblings: never mark
      // them missing for not appearing in a scope they were not part of.
      for (const old of singleFile ? [] : previous) {
        if (currentPaths.has(old.path)) continue;
        missing++;
        await input.runtime.storage.workspace.putSourceFile({ ...old, ingestionStatus: "missing", importBatchId, errors: [], warnings: [...old.warnings, "file missing during incremental ingest"], updatedAt: Date.now() });
      }

      const persisted = await input.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: normalizedOptions.maxFiles * 2 });
      const finalBindings=await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot,persisted);
      const refreshed = await analyzeWorkspaceProject(root, normalizedOptions, finalBindings);
      const sourceContracts=await publishWorkspaceOwnedContracts({storage:input.runtime.storage,workspace,root,records:persisted,bindings:finalBindings,
        complete:!refreshed.inspection.skipped.some(row=>row.reason==="max_files"||row.reason==="max_depth"),maxFileBytes:normalizedOptions.maxFileBytes});
      await persistProjectReports(input.runtime, refreshed);
      return { schema: "scce.workspace.ingest.v1", workspace, importBatchId, ingested, unchanged, changed, missing, failed, unsupported, kernelResults, sources: refreshed.sources, project: refreshed,sourceContracts };
    },
    async project(rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      const workspace = workspaceRecord(root, Date.now(), options);
      const persisted = await input.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: normalizeOptions(options).maxFiles * 2 });
      const project = await analyzeWorkspaceProject(root, options, await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot, persisted));
      await persistWorkspaceRecord(input.runtime,project.workspace);
      await persistProjectReports(input.runtime, project);
      return project;
    },
    async observeTypeScript(observationInput, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      return observeWorkspaceTypeScriptSemanticProgram({
        runtime: input.runtime,
        root,
        input: observationInput,
        options: normalizeOptions(options)
      });
    },
    async answer(question, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      const normalizedOptions = normalizeOptions(options);
      const workspace = workspaceRecord(root, Date.now(), normalizedOptions);
      const persisted = await input.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: normalizedOptions.maxFiles * 2 });
      const project = await analyzeWorkspaceProject(root, normalizedOptions, await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot, persisted));
      await persistWorkspaceRecord(input.runtime,project.workspace);
      const adapterBaseline = answerWorkspaceQuestion(project, question);
      if (!normalizedOptions.useKernelAnswer) {
        const report = workspaceReportRecord(project.workspace, "answer", `Answer: ${question.slice(0, 80)}`, adapterBaseline.answer, toJsonValue(adapterBaseline), adapterBaseline.sourceRefs);
        await input.runtime.storage.workspace.putReport(report);
        return { ...adapterBaseline, report };
      }
      const conversationId = normalizedOptions.conversationId || project.workspace.id;
      if (adapterBaseline.selectedIntentId === "workspace.intent.unsupported" && typeof input.runtime.kernel.turn === "function") {
        // Free-text questions get the real evidence-bound turn pipeline, not
        // the structural-intent adapter that would otherwise recite findings.
        const turn = await input.runtime.kernel.turn({
          text: question,
          metadata: toJsonValue({ workspaceId: project.workspace.id, conversationId, requestOrigin: "workspace-ask" })
        }).catch(() => undefined);
        const turnText = typeof turn?.answer === "string" && /[\p{L}\p{N}]/u.test(turn.answer) ? turn.answer : "";
        if (turn && turnText) {
          const answer: WorkspaceQuestionAnswer = {
            ...adapterBaseline,
            path: "workspace_kernel_context",
            generatedBy: "workspace-kernel-context",
            answer: turnText,
            confidence: Math.min(1, Math.max(0, Math.max(adapterBaseline.confidence, turn.entailment?.support ?? 0))),
            sourceRefs: turn.evidence.slice(0, 12).map(span => ({
              path: String(span.provenance && typeof span.provenance === "object" && !Array.isArray(span.provenance) ? (span.provenance as Record<string, JsonValue>).uri ?? span.id : span.id),
              evidenceSpanId: String(span.id),
              contentHash: String(span.contentHash)
            })),
            data: toJsonValue({ adapterBaseline, kernel: { episodeId: String(turn.episodeId), epistemicForce: turn.epistemicForce } })
          };
          const report = workspaceReportRecord(project.workspace, "answer", `Answer: ${question.slice(0, 80)}`, answer.answer, toJsonValue(answer), answer.sourceRefs);
          await input.runtime.storage.workspace.putReport(report);
          return { ...answer, report };
        }
      }
      const learnedProfile = await latestDialogueStyleProfile(input.runtime.storage.dialogueMemory, conversationId);
      const calibrationModels = await loadCalibrationModelSet({
        store: input.runtime.storage.dialogueMemory,
        minPoints: 2,
        createdAt: Date.now()
      });
      const kernel = await answerFromWorkspaceCoreContext({
        promotion: project.coreFusion,
        question,
        options: {
          conversationId,
          targetLanguage: normalizedOptions.targetLanguage,
          userStyleProfile: learnedProfile,
          calibrationModels
        }
      });
      const streamPlan = planStreamRhythm({ policyDecision: kernel.dialoguePolicyDecision, answerGraph: kernel.answerGraph, finalText: kernel.spoken.text });
      await persistDialogueTurn({
        store: input.runtime.storage.dialogueMemory,
        result: kernel.pragmatics,
        answerGraphHash: hashParts(kernel.answerGraph.id, kernel.answerGraph.statusId, kernel.answerGraph.claims.map(claim => claim.id)),
        now: Date.now()
      });
      const answer: WorkspaceQuestionAnswer = {
        ...adapterBaseline,
        path: "workspace_kernel_context",
        generatedBy: "workspace-kernel-context",
        answer: kernel.spoken.text,
        confidence: Math.max(adapterBaseline.confidence, kernel.pragmatics.selected.score),
        sourceRefs: adapterBaseline.sourceRefs.length ? adapterBaseline.sourceRefs : kernel.mouthInput.speakInput.evidence.map(span => ({
          path: String(span.provenance && typeof span.provenance === "object" && !Array.isArray(span.provenance) ? (span.provenance as Record<string, JsonValue>).uri ?? span.id : span.id),
          evidenceSpanId: String(span.id),
          contentHash: String(span.contentHash)
        })),
        data: toJsonValue({
          adapterBaseline,
          kernel: {
            answerGraphId: kernel.answerGraph.id,
            dialogueStateId: kernel.dialogueState.turnId,
            dialoguePolicyDecisionId: kernel.dialoguePolicyDecision.id,
            pragmaticsCriticId: kernel.pragmatics.selected.criticId,
            streamPlanId: streamPlan.id
          }
        }),
        kernel,
        streamPlan
      };
      // Report keeps a compact kernel summary, never the full payload (RangeError at V8 string cap).
      const { kernel: _kernel, streamPlan: _streamPlan, ...reportableAnswer } = answer;
      const reportKernel = {
        pragmatics: kernel.pragmatics,
        answerGraphId: kernel.answerGraph.id,
        dialogueStateId: kernel.dialogueState.turnId
      };
      const report = workspaceReportRecord(project.workspace, "answer", `Answer: ${question.slice(0, 80)}`, answer.answer, toJsonValue({ ...reportableAnswer, kernel: reportKernel }), answer.sourceRefs);
      await input.runtime.storage.workspace.putReport(report);
      return { ...answer, report };
    },
    async recordOutcome(outcomeInput, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      const workspace = workspaceRecord(root, Date.now(), normalizeOptions(options));
      const reports = await input.runtime.storage.workspace.listReports({ workspaceId: workspace.id, reportKind: "answer", limit: 50 });
      const report = outcomeInput.reportId
        ? reports.find(item => item.id === outcomeInput.reportId)
        : reports[0];
      if (!report) throw new Error("workspace.answer.outcome requires a persisted workspace answer report");
      const reportData = jsonRecord(report.data);
      const payload = jsonRecord(reportData.payload);
      const answerPayload = Object.keys(payload).length ? payload : reportData;
      const kernel = jsonRecord(answerPayload.kernel);
      const pragmatics = kernel.pragmatics as DialoguePragmaticsResult | undefined;
      if (!pragmatics || pragmatics.schema !== "scce.dialogue.pragmatics_result.v1") throw new Error("workspace.answer.outcome requires a kernel-backed workspace answer report");
      const conversationId = outcomeInput.conversationId ?? pragmatics.state.conversationId;
      const currentProfile = await latestDialogueStyleProfile(input.runtime.storage.dialogueMemory, conversationId);
      const learned = await persistDialogueOutcomeAndLearn({
        store: input.runtime.storage.dialogueMemory,
        result: pragmatics,
        promptText: outcomeInput.promptText ?? String(report.title),
        accepted: outcomeInput.status === "accepted",
        rejected: outcomeInput.status === "rejected",
        corrected: outcomeInput.status === "corrected",
        correctionText: outcomeInput.correctionText,
        currentProfile,
        taskClass: CALIBRATION_TASK_CLASS_IDS.workspaceAnswer,
        now: Date.now()
      });
      return {
        schema: "scce.workspace.answer_outcome.v1",
        reportId: report.id,
        conversationId,
        outcomeId: learned.outcome.id,
        styleSnapshotId: learned.learning.snapshot.id,
        calibrationObservationIds: learned.calibrationObservations.map(observation => observation.id),
        correctionId: learned.correction?.id,
        reversible: true
      };
    },
    async planPatch(planInput, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      return planWorkspacePatchFromDurableRevision({
        runtime: input.runtime,
        root,
        input: planInput,
        options: normalizeOptions(options)
      });
    },
    async planCodingPatch(planInput, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      return planWorkspaceCodingPatchFromDurableRevision({
        runtime: input.runtime,
        root,
        input: planInput,
        options: normalizeOptions(options)
      });
    },
    async report(kind, rootPath, options = {}) {
      const root = rootPath ? resolveAllowedRoot(rootPath, input.config) : await latestWorkspaceRoot(input.runtime, input.config);
      const workspace = workspaceRecord(root, Date.now(), options);
      const persisted = await input.runtime.storage.workspace.listSourceFiles({ workspaceId: workspace.id, limit: normalizeOptions(options).maxFiles * 2 });
      const project = await analyzeWorkspaceProject(root, options, await exactWorkspaceSourceVersionBindings(input.runtime,input.config.runtime.workspaceRoot, persisted));
      await persistWorkspaceRecord(input.runtime,project.workspace);
      const body = reportBody(project, kind);
      const record = workspaceReportRecord(project.workspace, kind, reportTitle(kind), body, project as unknown as JsonValue, reportRefs(project, kind));
      await input.runtime.storage.workspace.putReport(record);
      return record;
    }
  };
}

export async function analyzeWorkspaceProject(rootPath: string, options: WorkspaceRuntimeOptions = {}, sourceBindings?: ReadonlyMap<string, WorkspaceSourceVersionBinding>): Promise<WorkspaceProjectReport> {
  const normalizedOptions = normalizeOptions(options);
  const root = path.resolve(rootPath);
  const now = Date.now();
  const workspace = workspaceRecord(root, now, normalizedOptions);
  const inspection = await inspectEngineeringCorpusFolder(root, normalizedOptions);
  const repo = await analyzeDeveloperRepo(root, normalizedOptions);
  const docs = await loadDocumentLines(root, inspection, normalizedOptions);
  const calls = await collectCallSites(root, repo, normalizedOptions);
  const sources = await workspaceSources(workspace, inspection, repo, sourceBindings);
  const symbols = symbolSummaries(repo, docs, calls);
  const commands = commandSummaries(repo);
  const routes = await routeSummaries(root, repo, sources, normalizedOptions);
  const rawContradictions = detectContradictions(root, repo, docs, commands, routes);
  const rawGaps = detectGaps(repo, docs, symbols, commands, routes);
  const rawTasks = prioritizedTasks([...rawContradictions, ...rawGaps], repo);
  const summary = projectSummary(inspection, repo, commands, routes);
  const map = projectMap(repo);
  // Through the factory, so the clock and id factory the promotion derives semantic ids from are constructed once
  // for this module rather than rebuilt on every analysis. `createWorkspaceCoreFusion` exists to hold exactly that
  // pair and had no caller, while the direct call let each analysis mint its own.
  const coreFusion = workspaceCoreFusion.promote({
    schema: "scce.workspace.project.v1",
    rootPath: root,
    workspace,
    sources,
    summary,
    map,
    symbols,
    commands,
    routes,
    gaps: rawGaps,
    contradictions: rawContradictions,
    tasks: rawTasks,
    reports: {}
  });
  const contradictions = attachCoreRecords(rawContradictions, coreFusion.records.contradictions.map(record => ({ findingId: record.workspaceFindingId, recordId: record.id })));
  const gaps = attachCoreRecords(rawGaps, coreFusion.records.gaps.map(record => ({ findingId: record.workspaceFindingId, recordId: record.id, learningNeedId: record.learningNeed.id })));
  const tasks = attachCoreRecords(rawTasks, coreFusion.records.tasks.map(record => ({ findingId: record.workspaceFindingId, recordId: record.id, plannerInputId: record.programPlannerInput.id })));
  return {
    schema: "scce.workspace.project.v1",
    rootPath: root,
    workspace,
    inspection,
    repo: { summary: repo.snapshot.summary, hydrationValid: repo.snapshot.hydration.valid, warnings: repo.snapshot.warnings },
    sources,
    summary,
    map,
    symbols,
    commands,
    routes,
    gaps,
    contradictions,
    tasks,
    coreFusion,
    reports: {
      brief: citedBrief(summary, contradictions, gaps, tasks),
      patchPlan: patchPlan(tasks),
      handoff: handoffNote(summary, tasks, repo),
      review: workspaceReview(contradictions, gaps)
    }
  };
}

export function answerWorkspaceQuestion(project: WorkspaceProjectReport, question: string): WorkspaceQuestionAnswer {
  const lower = question.toLocaleLowerCase();
  const terms = lexicalTerms(question).filter(term => term.length > 1);
  const sourceRefs: WorkspaceSourceRef[] = [];
  let surface = "";
  let data: JsonValue = {};
  let confidence = 0.42;
  let selectedIntentId: WorkspaceIntentId = "workspace.intent.unsupported";
  let signals: string[] = [];
  let unsupportedReason: string | undefined;

  if (includesAll(lower, ["where", "defined"]) || includesAny(lower, ["definition", "defined"])) {
    selectedIntentId = "workspace.intent.symbol_definition";
    signals = ["symbol_definition.surface", "symbol_definition.term_match"];
    const symbols = matchingSymbols(project.symbols, terms).slice(0, 8);
    sourceRefs.push(...symbols.flatMap(symbol => symbol.sourceRef ? [symbol.sourceRef] : []));
    surface = symbols.length
      ? workspaceAnswerSurface("workspace.intent.symbol_definition", symbols.map(symbol => `symbol.name=${symbol.name} symbol.path=${formatRef(symbol.sourceRef ?? { path: symbol.path })} symbol.kind=${symbol.kind}`))
      : workspaceAnswerSurface("workspace.intent.symbol_definition", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ symbols });
    confidence = symbols.length ? 0.86 : 0.38;
  } else if (includesAny(lower, ["imports", "importing", "import"])) {
    selectedIntentId = "workspace.intent.import_relationship";
    signals = ["import_relationship.surface", "import_relationship.term_match"];
    const symbols = matchingSymbols(project.symbols, terms).filter(symbol => symbol.importedBy.length).slice(0, 12);
    sourceRefs.push(...symbols.flatMap(symbol => symbol.sourceRef ? [symbol.sourceRef] : []));
    surface = symbols.length
      ? workspaceAnswerSurface("workspace.intent.import_relationship", symbols.map(symbol => `symbol.name=${symbol.name} imported.by=${symbol.importedBy.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.import_relationship", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ symbols });
    confidence = symbols.length ? 0.78 : 0.36;
  } else if (includesAny(lower, ["calls", "called", "callers"])) {
    selectedIntentId = "workspace.intent.call_relationship";
    signals = ["call_relationship.surface", "call_relationship.term_match"];
    const symbols = matchingSymbols(project.symbols, terms).filter(symbol => symbol.calledBy.length).slice(0, 12);
    sourceRefs.push(...symbols.flatMap(symbol => symbol.sourceRef ? [symbol.sourceRef] : []));
    surface = symbols.length
      ? workspaceAnswerSurface("workspace.intent.call_relationship", symbols.map(symbol => `symbol.name=${symbol.name} called.by=${symbol.calledBy.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.call_relationship", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ symbols });
    confidence = symbols.length ? 0.74 : 0.34;
  } else if (includesAny(lower, ["route", "routes", "endpoint", "endpoints"])) {
    selectedIntentId = "workspace.intent.route_inventory";
    signals = ["route_inventory.surface", "route_inventory.source_extraction"];
    sourceRefs.push(...project.routes.flatMap(route => route.sourceRef ? [route.sourceRef] : []));
    surface = project.routes.length
      ? workspaceAnswerSurface("workspace.intent.route_inventory", project.routes.map(route => `route.method=${route.method} route.path=${route.path} route.source=${formatRef(route.sourceRef ?? { path: route.filePath })}`))
      : workspaceAnswerSurface("workspace.intent.route_inventory", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ routes: project.routes });
    confidence = project.routes.length ? 0.84 : 0.4;
  } else if (includesAny(lower, ["cli", "command", "commands", "script", "scripts"])) {
    selectedIntentId = "workspace.intent.command_inventory";
    signals = ["command_inventory.surface", "command_inventory.package_evidence"];
    sourceRefs.push(...project.commands.flatMap(command => command.sourceRef ? [command.sourceRef] : []));
    surface = project.commands.length
      ? workspaceAnswerSurface("workspace.intent.command_inventory", project.commands.map(command => `command.name=${command.name} command.value=${command.command} command.source=${formatRef(command.sourceRef ?? { path: command.sourcePath })}`))
      : workspaceAnswerSurface("workspace.intent.command_inventory", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ commands: project.commands });
    confidence = project.commands.length ? 0.84 : 0.4;
  } else if (includesAny(lower, ["test", "tests", "covered", "coverage"])) {
    selectedIntentId = "workspace.intent.test_surface";
    signals = ["test_surface.surface", "test_surface.source_roles"];
    const modules = project.map.modules.filter(module => module.roles.includes("source.role.test") || module.path.toLocaleLowerCase().includes("test"));
    sourceRefs.push(...modules.flatMap(module => module.sourceRefs));
    surface = modules.length
      ? workspaceAnswerSurface("workspace.intent.test_surface", modules.map(module => `module.path=${module.path} declaration.count=${module.declarations} import.count=${module.imports}`))
      : workspaceAnswerSurface("workspace.intent.test_surface", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ tests: modules });
    confidence = modules.length ? 0.78 : 0.36;
  } else if (includesAny(lower, ["unused", "dead"])) {
    selectedIntentId = "workspace.intent.unused_export";
    signals = ["unused_export.surface", "unused_export.symbol_graph"];
    const findings = project.gaps.filter(item => item.kind === "exported_symbol_unused").slice(0, 12);
    sourceRefs.push(...findings.flatMap(item => item.sourceRefs));
    surface = findings.length
      ? workspaceAnswerSurface("workspace.intent.unused_export", findings.map(item => `finding.id=${item.id} finding.kind=${item.kind} affected.files=${item.affectedFiles.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.unused_export", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ findings });
    confidence = findings.length ? 0.72 : 0.44;
  } else if (includesAny(lower, ["risky", "riskiest", "risk"])) {
    selectedIntentId = "workspace.intent.risk_inventory";
    signals = ["risk_inventory.surface", "risk_inventory.finding_rank"];
    const risky = riskiestModules(project).slice(0, 8);
    sourceRefs.push(...risky.flatMap(item => item.sourceRefs));
    surface = risky.length
      ? workspaceAnswerSurface("workspace.intent.risk_inventory", risky.map(item => `module.path=${item.path} risk.score=${item.score.toFixed(2)} reasons=${item.reasons.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.risk_inventory", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ risky });
    confidence = risky.length ? 0.76 : 0.44;
  } else if (includesAny(lower, ["gap", "gaps", "missing", "tasks"])) {
    selectedIntentId = "workspace.intent.task_inventory";
    signals = ["task_inventory.surface", "task_inventory.findings"];
    sourceRefs.push(...project.tasks.slice(0, 12).flatMap(item => item.sourceRefs));
    surface = project.tasks.length
      ? workspaceAnswerSurface("workspace.intent.task_inventory", project.tasks.slice(0, 12).map((item, index) => `task.rank=${index + 1} task.id=${item.id} task.kind=${item.kind} affected.files=${item.affectedFiles.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.task_inventory", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ tasks: project.tasks });
    confidence = project.tasks.length ? 0.78 : 0.42;
  } else if (includesAny(lower, ["contradiction", "conflict", "conflicts"])) {
    selectedIntentId = "workspace.intent.contradiction_inventory";
    signals = ["contradiction_inventory.surface", "contradiction_inventory.findings"];
    sourceRefs.push(...project.contradictions.flatMap(item => item.sourceRefs));
    surface = project.contradictions.length
      ? workspaceAnswerSurface("workspace.intent.contradiction_inventory", project.contradictions.map(item => `finding.id=${item.id} finding.kind=${item.kind} affected.files=${item.affectedFiles.join(",")}`))
      : workspaceAnswerSurface("workspace.intent.contradiction_inventory", ["workspace.status.no_matching_record"]);
    data = toJsonValue({ contradictions: project.contradictions });
    confidence = project.contradictions.length ? 0.8 : 0.46;
  } else if (includesAny(lower, ["summary", "overview", "inventory", "map"])) {
    selectedIntentId = "workspace.intent.general_summary";
    signals = ["general_summary.surface", "general_summary.project_counts"];
    sourceRefs.push(...project.summary.sourceRefs);
    surface = project.summary.body;
    data = toJsonValue({ summary: project.summary, counts: project.summary.counts });
    confidence = 0.68;
  } else {
    unsupportedReason = "workspace.query.unsupported_intent";
    surface = workspaceAnswerSurface("workspace.intent.unsupported", ["workspace.status.unsupported_intent"]);
    data = toJsonValue({
      questionTerms: terms,
      supportedIntentIds: [
        "workspace.intent.symbol_definition",
        "workspace.intent.route_inventory",
        "workspace.intent.command_inventory",
        "workspace.intent.import_relationship",
        "workspace.intent.call_relationship",
        "workspace.intent.test_surface",
        "workspace.intent.unused_export",
        "workspace.intent.risk_inventory",
        "workspace.intent.task_inventory",
        "workspace.intent.contradiction_inventory",
        "workspace.intent.general_summary"
      ]
    });
    confidence = 0.18;
  }
  const refs = uniqueRefs(sourceRefs);
  return {
    schema: "scce.workspace.answer.v1",
    path: WORKSPACE_QUERY_ADAPTER_PATH,
    generatedBy: "workspace_query_adapter",
    selectedIntentId,
    intentEvidence: workspaceIntentEvidence(project, signals, terms, refs),
    unsupportedReason,
    question,
    answer: surface,
    confidence,
    sourceRefs: refs,
    data
  };
}

function normalizeOptions(options: WorkspaceRuntimeOptions): Required<WorkspaceRuntimeOptions> {
  return {
    maxFiles: Math.max(1, options.maxFiles ?? DEFAULT_OPTIONS.maxFiles),
    maxFileBytes: Math.max(1024, options.maxFileBytes ?? DEFAULT_OPTIONS.maxFileBytes),
    maxDepth: Math.max(0, options.maxDepth ?? DEFAULT_OPTIONS.maxDepth),
    includeUnsupported: options.includeUnsupported ?? DEFAULT_OPTIONS.includeUnsupported,
    maxDocumentBytes: Math.max(4096, options.maxDocumentBytes ?? DEFAULT_OPTIONS.maxDocumentBytes),
    conversationId: options.conversationId ?? DEFAULT_OPTIONS.conversationId,
    targetLanguage: options.targetLanguage ?? DEFAULT_OPTIONS.targetLanguage,
    useKernelAnswer: options.useKernelAnswer ?? DEFAULT_OPTIONS.useKernelAnswer
  };
}

function workspaceRecord(root: string, now: number, metadata: unknown): WorkspaceRecord {
  const rootPath = path.resolve(root);
  const rootUri = fileUri(rootPath);
  const id = `workspace_${hashParts(rootPath.toLocaleLowerCase()).slice(0, 32)}`;
  const corpusId = `corpus_${hashParts(rootUri).slice(0, 32)}`;
  return { id, rootPath, rootUri, corpusId, status: "active", createdAt: now, updatedAt: now, metadata: toJsonValue({ options: metadata }) };
}

async function workspaceSources(
  workspace: WorkspaceRecord,
  inspection: EngineeringCorpusFolderInspection,
  repo: RepoIntelligenceAnalysis,
  sourceBindings?: ReadonlyMap<string, WorkspaceSourceVersionBinding>
): Promise<WorkspaceSourceFileRecord[]> {
  const symbolsByPath = new Map<string, string[]>();
  for (const symbol of repo.snapshot.symbolGraph.nodes) {
    const list = symbolsByPath.get(symbol.sourcePath) ?? [];
    list.push(symbol.id);
    symbolsByPath.set(symbol.sourcePath, list);
  }
  const importable = inspection.files.filter(file => file.importable);
  const records: WorkspaceSourceFileRecord[] = [];
  for (const file of importable) {
    const info = await stat(file.absolutePath);
    const normalizedPath = normalizePath(file.path);
    const binding = sourceBindings?.get(normalizedPath);
    records.push({
      workspaceId: workspace.id,
      corpusId: workspace.corpusId,
      path: normalizedPath,
      absolutePath: file.absolutePath,
      mediaType: file.mediaType,
      contentHash: file.contentHash as never,
      modifiedTime: info.mtimeMs,
      byteLength: file.byteLength,
      ingestionStatus: "pending",
      ...(binding ? { sourceVersionId: binding.sourceVersionId as never } : {}),
      evidenceIds: (binding?.evidenceIds ?? repo.snapshot.evidenceSpans.filter(span => span.sourcePath === normalizedPath).map(span => span.id)).map(id => id as never),
      symbolIds: symbolsByPath.get(normalizedPath) ?? [],
      conceptIds: [],
      warnings: file.warnings,
      errors: [],
      metadata: toJsonValue({
        extractor: file.extractor,
        supportedSections: file.supportedSections,
        unsupportedSections: file.unsupportedSections,
        sourceKind: file.sourceKind
      }),
      updatedAt: Date.now()
    });
  }
  return records.sort((a, b) => a.path.localeCompare(b.path));
}

async function loadDocumentLines(root: string, inspection: EngineeringCorpusFolderInspection, options: Required<WorkspaceRuntimeOptions>): Promise<DocumentLine[]> {
  const docs: DocumentLine[] = [];
  for (const file of inspection.files.filter(isDocumentLike).slice(0, options.maxFiles)) {
    if (file.byteLength > options.maxDocumentBytes) continue;
    const text = await readTextBounded(file.absolutePath, options.maxDocumentBytes);
    const lines = splitLines(text);
    for (let index = 0; index < lines.length; index++) {
      const line = collapseSpace(lines[index] ?? "");
      if (!line) continue;
      docs.push({ path: normalizePath(path.relative(root, file.absolutePath)), line: index + 1, text: line, contentHash: file.contentHash });
      if (docs.length >= 20000) return docs;
    }
  }
  return docs;
}

function isDocumentLike(file: EngineeringCorpusFileInspection): boolean {
  return file.importable && (file.extractor === "document_text" || file.extractor === "structured_json" || file.extractor === "structured_json_lines" || file.extractor === "document_metadata_fixture");
}

async function collectCallSites(root: string, repo: RepoIntelligenceAnalysis, options: Required<WorkspaceRuntimeOptions>): Promise<CallSite[]> {
  const sourcePaths = repo.snapshot.files
    .filter(file => file.kind === "source_file" && file.byteLength <= options.maxFileBytes)
    .map(file => file.sourcePath)
    .slice(0, options.maxFiles);
  const calls: CallSite[] = [];
  for (const sourcePath of sourcePaths) {
    const absolute = path.join(root, sourcePath);
    const text = await readTextBounded(absolute, options.maxFileBytes).catch(() => "");
    const lines = splitLines(text);
    for (let i = 0; i < lines.length && i < 16000; i++) {
      for (const name of callNames(lines[i] ?? "")) calls.push({ symbol: name, path: sourcePath, line: i + 1 });
      if (calls.length >= 50000) return calls;
    }
  }
  return calls;
}

function symbolSummaries(repo: RepoIntelligenceAnalysis, docs: DocumentLine[], calls: CallSite[]): WorkspaceSymbolSummary[] {
  const imports = repo.snapshot.symbolGraph.imports;
  const docText = docs.map(line => ({ ...line, lower: line.text.toLocaleLowerCase() }));
  return repo.snapshot.symbolGraph.nodes.map(symbol => {
    const lower = symbol.name.toLocaleLowerCase();
    const importedBy = imports
      .filter(item => item.importedNames.some(name => name === symbol.name) || item.moduleSpecifier.includes(symbol.name))
      .map(item => item.sourcePath)
      .sort();
    const mentionedByDocs = docText.filter(line => line.lower.includes(lower)).slice(0, 16).map(line => `${line.path}:${line.line}`);
    const calledBy = calls.filter(call => call.symbol === symbol.name).slice(0, 32).map(call => `${call.path}:${call.line}`);
    return {
      id: symbol.id,
      name: symbol.name,
      kind: symbol.symbolKind,
      path: symbol.sourcePath,
      exported: symbol.exported,
      defaultExport: symbol.defaultExport,
      sourceRef: refFromEvidence(symbol.sourcePath, symbol.evidenceSpan),
      importedBy,
      mentionedByDocs,
      calledBy
    };
  }).sort((a, b) => a.path.localeCompare(b.path) || a.name.localeCompare(b.name));
}

function commandSummaries(repo: RepoIntelligenceAnalysis): WorkspaceCommandSummary[] {
  return repo.snapshot.buildGraph.scripts.map(script => ({
    id: script.id,
    name: script.scriptName,
    command: script.command,
    sourcePath: script.sourcePath,
    kind: script.kind,
    sourceRef: refFromEvidence(script.sourcePath, script.evidenceSpan)
  })).sort((a, b) => a.name.localeCompare(b.name) || a.command.localeCompare(b.command));
}

async function routeSummaries(root: string, repo: RepoIntelligenceAnalysis, sources: readonly WorkspaceSourceFileRecord[], options: Required<WorkspaceRuntimeOptions>): Promise<WorkspaceRouteSummary[]> {
  const sourceByPath = new Map(sources.map(source => [normalizePath(source.path), source]));
  const out: WorkspaceRouteSummary[] = [];
  for (const route of repo.snapshot.engineeringContext.routes) {
    out.push({
      id: route.id,
      method: route.method,
      path: route.path,
      filePath: route.filePath,
      handlerHint: route.handlerHint,
      sourceRef: await routeSourceRef(root, route, sourceByPath.get(normalizePath(route.filePath)), options)
    });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

async function routeSourceRef(
  root: string,
  route: RepoSnapshot["engineeringContext"]["routes"][number],
  source: WorkspaceSourceFileRecord | undefined,
  options: Required<WorkspaceRuntimeOptions>
): Promise<WorkspaceSourceRef | undefined> {
  const normalizedPath = normalizePath(route.filePath);
  const observedEvidenceId = route.evidenceIds.length ? String(route.evidenceIds[0]) : undefined;
  const line = await sourceLineContaining(root, normalizedPath, route.path, options).catch(() => undefined);
  const evidenceSpanId = observedEvidenceId ?? (line && source?.contentHash ? routeEvidenceSpanId(route, source.contentHash, line.line) : undefined);
  return {
    path: normalizedPath,
    lineStart: line?.line,
    lineEnd: line?.line,
    evidenceSpanId,
    contentHash: source?.contentHash,
    ...(source?.sourceVersionId && observedEvidenceId && source.evidenceIds.some(id => String(id) === observedEvidenceId)
      ? { sourceVersionId: String(source.sourceVersionId) }
      : {})
  };
}

async function sourceLineContaining(root: string, sourcePath: string, needle: string, options: Required<WorkspaceRuntimeOptions>): Promise<{ line: number; text: string } | undefined> {
  if (!needle) return undefined;
  const absolute = path.join(root, sourcePath);
  const text = await readTextBounded(absolute, options.maxFileBytes);
  const lines = splitLines(text);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    if (line.includes(needle)) return { line: index + 1, text: line };
  }
  return undefined;
}

function routeEvidenceSpanId(route: RepoSnapshot["engineeringContext"]["routes"][number], contentHash: string, line: number): string {
  return `developer_route_${hashParts(route.id, route.filePath, route.method, route.path, contentHash, line).slice(0, 40)}`;
}

function detectContradictions(root: string, repo: RepoIntelligenceAnalysis, docs: DocumentLine[], commands: WorkspaceCommandSummary[], routes: WorkspaceRouteSummary[]): WorkspaceFinding[] {
  const findings: WorkspaceFinding[] = [];
  const commandNames = new Set(commands.map(command => command.name));
  const commandTexts = new Set(commands.map(command => command.command));
  const routePaths = new Set(routes.map(route => route.path));
  const knownFiles = new Set(repo.snapshot.files.map(file => file.sourcePath));

  for (const line of docs) {
    const lower = line.text.toLocaleLowerCase();
    if (includesAny(lower, ["command", "script", "run", "cli"])) {
      for (const quoted of quotedSegments(line.text)) {
        const command = quoted.trim();
        if (!command || command.length > 120 || !looksCommandLike(command)) continue;
        const scriptName = shellWords(command)[0] ?? command;
        if (!commandNames.has(scriptName) && !commandTexts.has(command)) {
          findings.push(finding("doc_claim_missing_cli_command", "warning", `Documentation claims command '${command}', but package scripts do not expose it.`, [lineRef(line)], [], "Add the script, correct the documentation, or cite the external command surface.", 0.76, { command }));
        }
      }
    }
    for (const route of routeSegments(line.text)) {
      if (!routePaths.has(route)) {
        findings.push(finding("doc_claim_missing_route", "warning", `Documentation claims route '${route}', but source route extraction did not find it.`, [lineRef(line)], [], "Add the route handler or update the documentation.", 0.78, { route }));
      }
    }
  }

  for (const script of commands) {
    for (const candidate of shellWords(script.command)) {
      const normalized = normalizePath(candidate);
      if (!looksPathLike(normalized) || normalized.startsWith("-")) continue;
      if (knownFiles.has(normalized)) continue;
      const exists = fileExistsSyncish(root, normalized);
      if (!exists) findings.push(finding("package_script_missing_path", "high", `Script '${script.name}' references missing path '${candidate}'.`, [script.sourceRef ?? { path: script.sourcePath }], [script.sourcePath], "Create the referenced file/path or correct the script.", 0.82, { script: script.name, command: script.command, path: candidate }));
    }
  }

  const valuesByKey = new Map<string, Array<{ value: string; ref: WorkspaceSourceRef }>>();
  for (const line of docs) {
    const kv = keyValueClaim(line.text);
    if (!kv || kv.value.length > 80) continue;
    const key = kv.key.toLocaleLowerCase();
    const current = valuesByKey.get(key) ?? [];
    current.push({ value: kv.value, ref: lineRef(line) });
    valuesByKey.set(key, current);
  }
  for (const [key, values] of valuesByKey) {
    const uniqueValues = [...new Set(values.map(value => value.value.toLocaleLowerCase()))];
    if (uniqueValues.length <= 1) continue;
    findings.push(finding("document_value_conflict", "warning", `Documents give conflicting values for '${key}'.`, values.map(value => value.ref).slice(0, 8), [], "Choose the authoritative value and update the conflicting document lines.", 0.68, { key, values: values.slice(0, 8) }));
  }

  return uniqueFindings(findings);
}

function detectGaps(repo: RepoIntelligenceAnalysis, docs: DocumentLine[], symbols: WorkspaceSymbolSummary[], commands: WorkspaceCommandSummary[], routes: WorkspaceRouteSummary[]): WorkspaceFinding[] {
  const findings: WorkspaceFinding[] = [];
  const docBlob = docs.map(line => line.text.toLocaleLowerCase()).join("\n");
  const testFiles = new Set(repo.snapshot.testGraph.testFiles.map(file => file.sourcePath));
  const importedNames = new Set(repo.snapshot.symbolGraph.imports.flatMap(item => item.importedNames));

  for (const symbol of symbols.filter(item => item.exported)) {
    if (!importedNames.has(symbol.name) && !symbol.calledBy.length) {
      findings.push(finding("exported_symbol_unused", "info", `Exported symbol '${symbol.name}' has no observed import or call site.`, symbol.sourceRef ? [symbol.sourceRef] : [{ path: symbol.path }], [symbol.path], "Confirm it is public API, add usage, or remove the export.", 0.64, { symbol: symbol.name }));
    }
    if (!docBlob.includes(symbol.name.toLocaleLowerCase())) {
      findings.push(finding("public_api_undocumented", "warning", `Exported symbol '${symbol.name}' is not mentioned in indexed documentation.`, symbol.sourceRef ? [symbol.sourceRef] : [{ path: symbol.path }], [symbol.path], "Add concise API documentation with source-bound examples.", 0.66, { symbol: symbol.name }));
    }
    if (!symbol.calledBy.some(site => testFiles.has(site.split(":")[0] ?? "")) && !symbol.importedBy.some(file => testFiles.has(file))) {
      findings.push(finding("exported_symbol_missing_test_support", "warning", `Exported symbol '${symbol.name}' has no observed test support.`, symbol.sourceRef ? [symbol.sourceRef] : [{ path: symbol.path }], [symbol.path], "Add a test or cite the existing integration coverage.", 0.62, { symbol: symbol.name }));
    }
  }
  for (const command of commands) {
    if (!docBlob.includes(command.name.toLocaleLowerCase()) && !docBlob.includes(command.command.toLocaleLowerCase())) {
      findings.push(finding("command_undocumented", "info", `Command '${command.name}' is exposed but not documented.`, command.sourceRef ? [command.sourceRef] : [{ path: command.sourcePath }], [command.sourcePath], "Document the command, expected use, and validation behavior.", 0.58, { command: command.name }));
    }
  }
  for (const route of routes) {
    if (!docBlob.includes(route.path.toLocaleLowerCase())) {
      findings.push(finding("route_undocumented", "warning", `Route '${route.method} ${route.path}' is exposed but not documented.`, route.sourceRef ? [route.sourceRef] : [{ path: route.filePath }], [route.filePath], "Document the route contract or mark it internal.", 0.64, { route: route.path }));
    }
  }
  if (!repo.snapshot.testGraph.testCommands.length && symbols.some(symbol => symbol.exported)) {
    findings.push(finding("missing_test_command", "high", "Repository exposes exported symbols but no test command was observed.", [], [], "Add an observed package test command or a validation command in project config.", 0.8, {}));
  }
  if (!repo.snapshot.buildGraph.buildCommands.length && repo.snapshot.summary.sourceFileCount > 0) {
    findings.push(finding("missing_build_command", "warning", "Source files are present but no build command was observed.", [], [], "Add an observed package build command or document the build procedure.", 0.72, {}));
  }
  return uniqueFindings(findings);
}

function prioritizedTasks(findings: WorkspaceFinding[], repo: RepoIntelligenceAnalysis): WorkspaceFinding[] {
  const tasks = findings
    .map(item => ({ ...item, kind: `task.${item.kind}`, metadata: mergeMetadata(item.metadata, { sourceFindingKind: item.kind }) }))
    .sort((a, b) => FINDING_RANK[b.severity] - FINDING_RANK[a.severity] || b.confidence - a.confidence || a.statement.localeCompare(b.statement));
  if (!tasks.length && repo.snapshot.summary.sourceFileCount > 0) {
    tasks.push(finding("task.workspace_hardening", "info", "No blocking gaps were detected; next useful work is hardening docs, tests, and route/command contracts.", [], [], "Run build/test and promote any diagnostics into workspace findings.", 0.5, {}));
  }
  return tasks.slice(0, 80);
}

function attachCoreRecords(findings: WorkspaceFinding[], links: Array<{ findingId: string; recordId: string; learningNeedId?: string; plannerInputId?: string }>): WorkspaceFinding[] {
  const byFinding = new Map<string, Array<{ recordId: string; learningNeedId?: string; plannerInputId?: string }>>();
  for (const link of links) byFinding.set(link.findingId, [...(byFinding.get(link.findingId) ?? []), link]);
  return findings.map(item => {
    const matched = byFinding.get(item.id) ?? [];
    if (!matched.length) return item;
    return {
      ...item,
      metadata: mergeMetadata(item.metadata, {
        promotedCoreRecordIds: matched.map(link => link.recordId).sort(),
        promotedLearningNeedIds: matched.flatMap(link => link.learningNeedId ? [link.learningNeedId] : []).sort(),
        promotedPlannerInputIds: matched.flatMap(link => link.plannerInputId ? [link.plannerInputId] : []).sort()
      })
    };
  });
}

function projectSummary(inspection: EngineeringCorpusFolderInspection, repo: RepoIntelligenceAnalysis, commands: WorkspaceCommandSummary[], routes: WorkspaceRouteSummary[]): WorkspaceProjectReport["summary"] {
  const refs = [
    ...commands.slice(0, 3).flatMap(command => command.sourceRef ? [command.sourceRef] : []),
    ...routes.slice(0, 3).flatMap(route => route.sourceRef ? [route.sourceRef] : []),
    ...repo.snapshot.evidenceSpans.slice(0, 3).map(span => refFromCodeSpan(span.sourcePath, span))
  ];
  const counts = {
    files: inspection.totals.filesFound,
    importableFiles: inspection.totals.filesImportable,
    sourceFiles: repo.snapshot.summary.sourceFileCount,
    symbols: repo.snapshot.summary.symbolCount,
    imports: repo.snapshot.summary.importCount,
    exports: repo.snapshot.summary.exportCount,
    dependencies: repo.snapshot.summary.dependencyCount,
    commands: commands.length,
    routes: routes.length,
    tests: repo.snapshot.summary.testCommandCount
  };
  const body = [
    `Workspace contains ${counts.files} files (${counts.importableFiles} importable), ${counts.sourceFiles} source files, ${counts.symbols} symbols, ${counts.dependencies} dependencies, ${counts.commands} commands, and ${counts.routes} routes.`,
    `Primary package managers: ${repo.snapshot.engineeringContext.plannerHints.packageManagers.join(", ") || "none observed"}.`,
    `Hydration contract valid: ${repo.snapshot.hydration.valid}.`
  ].join("\n");
  return { body, sourceRefs: uniqueRefs(refs), counts };
}

function projectMap(repo: RepoIntelligenceAnalysis): WorkspaceProjectReport["map"] {
  const groups = new Map<string, { files: number; symbols: number; routes: number; tests: number; refs: WorkspaceSourceRef[] }>();
  for (const file of repo.snapshot.files) {
    const root = firstPathPiece(file.sourcePath);
    const current = groups.get(root) ?? { files: 0, symbols: 0, routes: 0, tests: 0, refs: [] };
    current.files++;
    if (file.kind === "source_file") {
      current.symbols += file.declarationCount;
      current.tests += file.testCount;
    }
    current.refs.push({ path: file.sourcePath, contentHash: file.sourceHash });
    groups.set(root, current);
  }
  for (const route of repo.snapshot.engineeringContext.routes) {
    const root = firstPathPiece(route.filePath);
    const current = groups.get(root) ?? { files: 0, symbols: 0, routes: 0, tests: 0, refs: [] };
    current.routes++;
    groups.set(root, current);
  }
  return {
    components: [...groups.entries()].map(([path, value]) => ({
      path,
      kind: componentKind(path),
      files: value.files,
      symbols: value.symbols,
      routes: value.routes,
      tests: value.tests,
      sourceRefs: uniqueRefs(value.refs.slice(0, 8))
    })).sort((a, b) => b.files - a.files || a.path.localeCompare(b.path)),
    modules: repo.snapshot.files.filter(file => file.kind === "source_file").map(file => ({
      path: file.sourcePath,
      languageId: file.languageId,
      declarations: file.kind === "source_file" ? file.declarationCount : 0,
      imports: file.kind === "source_file" ? file.importCount : 0,
      exports: file.kind === "source_file" ? file.exportCount : 0,
      roles: file.roles,
      sourceRefs: [{ path: file.sourcePath, contentHash: file.sourceHash }]
    })).sort((a, b) => b.declarations - a.declarations || a.path.localeCompare(b.path))
  };
}

function citedBrief(summary: WorkspaceProjectReport["summary"], contradictions: WorkspaceFinding[], gaps: WorkspaceFinding[], tasks: WorkspaceFinding[]): string {
  const sourceBacked = sourceBackedFindings([...contradictions, ...gaps]);
  const sourceBackedTasks = sourceBackedFindings(tasks);
  return [
    "# Workspace Brief",
    "",
    summary.body,
    "",
    "## Highest Risk Findings",
    ...(sourceBacked.length ? sourceBacked.sort((a, b) => FINDING_RANK[b.severity] - FINDING_RANK[a.severity]).slice(0, 8).map(item => `- ${item.severity}: ${item.statement} ${formatRefs(item.sourceRefs)}`) : ["[scce:workspace.findings.empty]"]),
    "",
    "## Next Tasks",
    ...(sourceBackedTasks.length ? sourceBackedTasks.slice(0, 8).map((item, index) => `${index + 1}. ${item.suggestedFix} ${formatRefs(item.sourceRefs)}`) : ["[scce:workspace.tasks.empty]"])
  ].join("\n");
}

function patchPlan(tasks: WorkspaceFinding[]): string {
  const sourceBackedTasks = sourceBackedFindings(tasks);
  if (!sourceBackedTasks.length) return ["# Patch Plan", "", "[scce:workspace.tasks.empty]"].join("\n");
  const byFile = new Map<string, WorkspaceFinding[]>();
  for (const task of sourceBackedTasks) {
    const files = task.affectedFiles.length ? task.affectedFiles : task.sourceRefs.map(ref => ref.path);
    for (const file of files) byFile.set(file, [...(byFile.get(file) ?? []), task]);
  }
  const lines = ["# Patch Plan", ""];
  for (const [file, fileTasks] of [...byFile.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    lines.push(`## ${file}`);
    for (const task of fileTasks.slice(0, 12)) lines.push(`- ${task.suggestedFix} (${task.kind}; core ${metadataCoreIds(task).join(",")}) ${formatRefs(task.sourceRefs)}`);
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

function handoffNote(summary: WorkspaceProjectReport["summary"], tasks: WorkspaceFinding[], repo: RepoIntelligenceAnalysis): string {
  const sourceBackedTasks = sourceBackedFindings(tasks);
  return [
    "# Handoff",
    "",
    summary.body,
    "",
    `Hydration: ${repo.snapshot.hydration.valid ? "valid" : "invalid"}; warnings: ${repo.snapshot.warnings.length}.`,
    "",
    "## Start Here",
    ...(sourceBackedTasks.length ? sourceBackedTasks.slice(0, 10).map((task, index) => `${index + 1}. ${task.statement} -> ${task.suggestedFix} ${formatRefs(task.sourceRefs)}`) : ["[scce:workspace.handoff.empty]"])
  ].join("\n");
}

function workspaceReview(contradictions: WorkspaceFinding[], gaps: WorkspaceFinding[]): string {
  const findings = sourceBackedFindings([...contradictions, ...gaps]).sort((a, b) => FINDING_RANK[b.severity] - FINDING_RANK[a.severity] || b.confidence - a.confidence);
  return [
    "# Review",
    "",
    ...(findings.length ? findings.map(item => `- [${item.severity}] ${item.statement} -> ${item.suggestedFix} ${formatRefs(item.sourceRefs)}`) : ["[scce:workspace.review.empty]"])
  ].join("\n");
}

function reportBody(project: WorkspaceProjectReport, kind: WorkspaceReportRecord["reportKind"]): string {
  const builders: Record<WorkspaceReportRecord["reportKind"], () => string> = {
    summary: () => project.summary.body,
    map: () => JSON.stringify(project.map, null, 2),
    symbols: () => project.symbols.map(symbol => `${symbol.name} ${symbol.kind} ${formatRef(symbol.sourceRef ?? { path: symbol.path })}`).join("\n"),
    gaps: () => project.gaps.map(item => `${item.severity}: ${item.statement}`).join("\n"),
    contradictions: () => project.contradictions.map(item => `${item.severity}: ${item.statement}`).join("\n"),
    tasks: () => project.tasks.map((item, index) => `${index + 1}. ${item.statement} -> ${item.suggestedFix}`).join("\n"),
    brief: () => project.reports.brief,
    patch_plan: () => project.reports.patchPlan,
    handoff: () => project.reports.handoff,
    review: () => project.reports.review,
    answer: () => project.summary.body
  };
  return builders[kind]();
}

function reportRefs(project: WorkspaceProjectReport, kind: WorkspaceReportRecord["reportKind"]): WorkspaceSourceRef[] {
  if (kind === "gaps") return uniqueRefs(project.gaps.flatMap(item => item.sourceRefs));
  if (kind === "contradictions") return uniqueRefs(project.contradictions.flatMap(item => item.sourceRefs));
  if (kind === "tasks" || kind === "patch_plan" || kind === "handoff" || kind === "review") return uniqueRefs(project.tasks.flatMap(item => item.sourceRefs));
  if (kind === "symbols") return uniqueRefs(project.symbols.flatMap(item => item.sourceRef ? [item.sourceRef] : []));
  return project.summary.sourceRefs;
}

function workspaceReportRecord(workspace: WorkspaceRecord, kind: WorkspaceReportRecord["reportKind"], title: string, body: string, data: JsonValue, refs: WorkspaceSourceRef[]): WorkspaceReportRecord {
  const createdAt = Date.now();
  const sourceRefs = uniqueRefs(refs);
  const payload = jsonRecord(data);
  const generatedBy = kind === "answer" && typeof payload.generatedBy === "string" ? payload.generatedBy : kind === "answer" ? "workspace_query_adapter" : WORKSPACE_REPORT_TEMPLATE;
  return {
    id: `workspace_report_${hashParts(workspace.id, kind, title, body.slice(0, 2048)).slice(0, 40)}`,
    workspaceId: workspace.id,
    corpusId: workspace.corpusId,
    reportKind: kind,
    title,
    body,
    data: toJsonValue({
      generatedBy,
      reportKind: kind,
      sourceRefCount: sourceRefs.length,
      sourceRefs,
      payload: data
    }),
    sourceRefs: toJsonValue(sourceRefs),
    createdAt
  };
}

async function persistProjectReports(runtime: NodeScceRuntime, project: WorkspaceProjectReport): Promise<void> {
  for (const kind of ["summary", "map", "symbols", "gaps", "contradictions", "tasks", "brief", "patch_plan", "handoff", "review"] as const) {
    const record = workspaceReportRecord(project.workspace, kind, reportTitle(kind), reportBody(project, kind), project as unknown as JsonValue, reportRefs(project, kind));
    await runtime.storage.workspace.putReport(record);
  }
}

function reportTitle(kind: WorkspaceReportRecord["reportKind"]): string {
  if (kind === "patch_plan") return "Patch plan";
  return kind.split("_").map(capitalize).join(" ");
}

function finding(kind: string, severity: WorkspaceFinding["severity"], statement: string, refs: WorkspaceSourceRef[], affectedFiles: string[], suggestedFix: string, confidence: number, metadata: unknown): WorkspaceFinding {
  const sourceRefs = uniqueRefs(refs);
  const files = [...new Set(affectedFiles)].sort();
  return {
    id: `finding_${hashParts(kind, statement, sourceRefs.map(formatRef)).slice(0, 40)}`,
    kind,
    severity,
    statement,
    sourceRefs,
    affectedFiles: files,
    suggestedFix,
    confidence,
    metadata: mergeMetadata(toJsonValue(metadata), {
      originatingEvidence: {
        sourceRefs,
        sourceRefCount: sourceRefs.length,
        affectedFiles: files
      }
    })
  };
}

function sourceBackedFindings(findings: WorkspaceFinding[]): WorkspaceFinding[] {
  return findings.filter(item => item.sourceRefs.length > 0);
}

function metadataCoreIds(finding: WorkspaceFinding): string[] {
  if (!finding.metadata || typeof finding.metadata !== "object" || Array.isArray(finding.metadata)) return [];
  const value = finding.metadata.promotedCoreRecordIds;
  return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
}

function matchingSymbols(symbols: WorkspaceSymbolSummary[], terms: readonly string[]): WorkspaceSymbolSummary[] {
  const normalized = terms.map(term => term.toLocaleLowerCase());
  return symbols
    .map(symbol => {
      const hay = [symbol.name, symbol.path, symbol.kind].join(" ").toLocaleLowerCase();
      const score = normalized.reduce((sum, term) => sum + (hay.includes(term) ? 1 : 0), 0);
      return { symbol, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.symbol.path.localeCompare(b.symbol.path) || a.symbol.name.localeCompare(b.symbol.name))
    .map(item => item.symbol);
}

function workspaceIntentEvidence(project: WorkspaceProjectReport, signals: string[], terms: string[], refs: WorkspaceSourceRef[]): WorkspaceIntentEvidence {
  return {
    signals,
    observedTerms: [...new Set(terms)].sort().slice(0, 32),
    candidateCounts: {
      symbols: project.symbols.length,
      routes: project.routes.length,
      commands: project.commands.length,
      gaps: project.gaps.length,
      contradictions: project.contradictions.length,
      tasks: project.tasks.length,
      sourceRefs: refs.length
    },
    sourceRefs: refs
  };
}

function workspaceAnswerSurface(intentId: string, lines: readonly string[]): string {
  return [`workspace.answer.intent=${intentId}`, ...lines].join("\n");
}

function riskiestModules(project: WorkspaceProjectReport): Array<{ path: string; score: number; reasons: string[]; sourceRefs: WorkspaceSourceRef[] }> {
  const byPath = new Map<string, { score: number; reasons: string[]; refs: WorkspaceSourceRef[] }>();
  for (const item of [...project.contradictions, ...project.gaps]) {
    const paths = item.affectedFiles.length ? item.affectedFiles : item.sourceRefs.map(ref => ref.path);
    for (const path of paths) {
      const current = byPath.get(path) ?? { score: 0, reasons: [], refs: [] };
      current.score += FINDING_RANK[item.severity] * item.confidence;
      current.reasons.push(item.kind);
      current.refs.push(...item.sourceRefs);
      byPath.set(path, current);
    }
  }
  return [...byPath.entries()].map(([path, value]) => ({ path, score: value.score, reasons: [...new Set(value.reasons)], sourceRefs: uniqueRefs(value.refs) })).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}

function refFromEvidence(path: string, span: { id: string; lineStart?: number; lineEnd?: number; sourceHash?: string } | undefined): WorkspaceSourceRef | undefined {
  if (!span) return { path };
  return { path, lineStart: span.lineStart, lineEnd: span.lineEnd, evidenceSpanId: span.id, contentHash: span.sourceHash };
}

function refFromCodeSpan(path: string, span: { id: string; lineStart?: number; lineEnd?: number; sourceHash?: string }): WorkspaceSourceRef {
  return { path, lineStart: span.lineStart, lineEnd: span.lineEnd, evidenceSpanId: span.id, contentHash: span.sourceHash };
}

function lineRef(line: DocumentLine): WorkspaceSourceRef {
  return { path: line.path, lineStart: line.line, lineEnd: line.line, contentHash: line.contentHash };
}

function uniqueFindings(findings: WorkspaceFinding[]): WorkspaceFinding[] {
  const seen = new Map<string, WorkspaceFinding>();
  for (const item of findings) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()].sort((a, b) => FINDING_RANK[b.severity] - FINDING_RANK[a.severity] || b.confidence - a.confidence || a.statement.localeCompare(b.statement));
}

function uniqueRefs(refs: WorkspaceSourceRef[]): WorkspaceSourceRef[] {
  const seen = new Map<string, WorkspaceSourceRef>();
  for (const ref of refs) {
    const key = `${ref.path}:${ref.lineStart ?? ""}:${ref.lineEnd ?? ""}:${ref.evidenceSpanId ?? ""}:${ref.contentHash ?? ""}:${ref.sourceVersionId ?? ""}`;
    if (!seen.has(key)) seen.set(key, ref);
  }
  return [...seen.values()].slice(0, 256);
}

function formatRefs(refs: readonly WorkspaceSourceRef[]): string {
  return refs.length ? refs.slice(0, 4).map(formatRef).join(", ") : "";
}

function formatRef(ref: WorkspaceSourceRef): string {
  const line = ref.lineStart ? `:${ref.lineStart}${ref.lineEnd && ref.lineEnd !== ref.lineStart ? `-${ref.lineEnd}` : ""}` : "";
  return `${ref.path}${line}`;
}

function workspaceMetadata(workspace: WorkspaceRecord): JsonValue {
  return toJsonValue({ id: workspace.id, rootPath: workspace.rootPath, rootUri: workspace.rootUri, corpusId: workspace.corpusId });
}

function mergeMetadata(left: JsonValue, right: unknown): JsonValue {
  const a = left && typeof left === "object" && !Array.isArray(left) ? left as Record<string, JsonValue> : {};
  const b = toJsonValue(right);
  const bRecord = b && typeof b === "object" && !Array.isArray(b) ? b as Record<string, JsonValue> : {};
  return { ...a, ...bRecord };
}

function jsonRecord(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}

function evidenceIdsFromPayload(payload: JsonValue): string[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const out: string[] = [];
  const visit = (value: JsonValue, depth: number) => {
    if (depth > 4 || value === null) return;
    if (typeof value === "string" && (value.startsWith("ev_") || value.startsWith("evidence_span_"))) out.push(value);
    else if (Array.isArray(value)) for (const child of value) visit(child, depth + 1);
    else if (typeof value === "object") for (const [key, child] of Object.entries(value)) {
      if (key.toLocaleLowerCase().includes("evidence") && typeof child === "string") out.push(child);
      else visit(child, depth + 1);
    }
  };
  visit(payload, 0);
  return out;
}

/**
 * Resolves source versions only through the exact evidence ids persisted on a
 * workspace file.  The repository analyzer emits CodeEvidenceSpan ids for
 * its structural view; those ids are intentionally never treated as durable
 * evidence ids here.
 */
async function exactWorkspaceSourceVersionBindings(
  runtime: NodeScceRuntime,
  sourceUriBase: string,
  records: readonly WorkspaceSourceFileRecord[]
): Promise<ReadonlyMap<string, WorkspaceSourceVersionBinding>> {
  const resolved=await resolveWorkspaceSourceOwnership({storage:runtime.storage,records,verifyBytes:false});
  const bindings=new Map<string,WorkspaceSourceVersionBinding>();
  for(const record of records){
    const binding=resolved.get(record.path);
    if(!binding||!workspaceSourceVersionPathMatches(record,binding.sourceVersion.canonicalUri,sourceUriBase))continue;
    bindings.set(normalizePath(record.path),{...binding,evidenceIds:[...binding.evidenceIds]});
  }
  return bindings;
}

function workspaceSourceVersionPathMatches(record: WorkspaceSourceFileRecord, canonicalUri: string, sourceUriBase: string): boolean {
  // File ingestion records plain relative paths against the configured runtime
  // root, which can differ from the nested workspace being analyzed. URL
  // decoding belongs only to actual file URLs, not percent-bearing file names.
  let sourcePath: string;
  try {
    if (path.isAbsolute(canonicalUri)) sourcePath = canonicalUri;
    else if (/^file:/iu.test(canonicalUri)) sourcePath = fileURLToPath(canonicalUri);
    else {
      if (/^[a-z][a-z0-9+.-]*:/iu.test(canonicalUri)) return false;
      sourcePath = path.resolve(sourceUriBase, canonicalUri);
    }
  } catch {
    return false;
  }
  const comparable = (value: string): string => {
    const resolved = path.normalize(path.resolve(value));
    return process.platform === "win32" ? resolved.toLowerCase() : resolved;
  };
  return comparable(sourcePath) === comparable(record.absolutePath);
}

async function latestWorkspaceRoot(runtime: NodeScceRuntime, config: ScceRuntimeConfig): Promise<string> {
  const latest = await runtime.storage.workspace.latestWorkspace();
  return latest?.rootPath ?? config.runtime.workspaceRoot;
}

async function planWorkspacePatchFromDurableRevision(args: {
  runtime: NodeScceRuntime;
  root: string;
  input: WorkspacePatchPlanningInput;
  options: Required<WorkspaceRuntimeOptions>;
}): Promise<WorkspacePatchPlanGenerationResult> {
  const revision = await loadDurableWorkspaceRevision(args);
  const { workspace, snapshot, durableHashByPath } = revision;
  const snapshotByPath = new Map(snapshot.files.map(file => [file.path, file]));
  const proposedFiles = args.input.proposedFiles.map((proposal, index) => {
    const workspacePath = normalizePath(proposal.path);
    const current = snapshotByPath.get(workspacePath);
    const durableHash = durableHashByPath.get(workspacePath);
    if (proposal.expectedContentHash === null) {
      const absolute = path.resolve(args.root, workspacePath);
      if (!isWithin(absolute, args.root)) throw new Error(`workspace creation path escapes root: ${workspacePath}`);
      if (current || existsSync(absolute)) throw new Error(`workspace creation target is not absent: ${workspacePath}`);
    } else if (!current || durableHash !== proposal.expectedContentHash) {
      throw new Error(`stale proposed base for ${workspacePath}: expected ${proposal.expectedContentHash}, found ${durableHash ?? "absent"}`);
    }
    const artifact: FileArtifact = {
      artifactId: ("workspace_artifact_" + hashParts(workspace.id, snapshot.revisionId, workspacePath, index).slice(0, 32)) as FileArtifact["artifactId"],
      path: workspacePath,
      mediaType: proposal.mediaType,
      content: proposal.content,
      contentHash: sha256ArtifactHash(Buffer.from(proposal.content, "utf8")) as FileArtifact["contentHash"],
      role: proposal.role
    };
    return { artifact, expectedBaseContentHash: current?.contentHash ?? null };
  });
  const deletions = (args.input.deletions ?? []).map(deletion => {
    const workspacePath = normalizePath(deletion.path);
    const current = snapshotByPath.get(workspacePath);
    const durableHash = durableHashByPath.get(workspacePath);
    if (!current || durableHash !== deletion.expectedContentHash) {
      throw new Error(`stale deletion base for ${workspacePath}: expected ${deletion.expectedContentHash}, found ${durableHash ?? "absent"}`);
    }
    return { path: workspacePath, expectedBaseContentHash: current.contentHash };
  });
  return generateWorkspacePatchPlan({
    snapshot,
    expectedRevisionId: snapshot.revisionId,
    expectedRevisionHash: snapshot.revisionHash,
    proposedFiles,
    deletions,
    requestedPaths: args.input.requestedPaths,
    assessment: args.input.assessment,
    validationPlan: args.input.validationPlan
  });
}

async function observeWorkspaceTypeScriptSemanticProgram(args: {
  runtime: NodeScceRuntime;
  root: string;
  input: WorkspaceTypeScriptSemanticObservationInput;
  options: Required<WorkspaceRuntimeOptions>;
}): Promise<WorkspaceTypeScriptSemanticObservation> {
  if (args.input.bounds.maxFiles > args.options.maxFiles) {
    throw new Error("typescript semantic observation maxFiles exceeds the workspace runtime bound");
  }
  if (args.input.bounds.maxFileBytes > args.options.maxFileBytes) {
    throw new Error("typescript semantic observation maxFileBytes exceeds the workspace runtime bound");
  }
  const revisionInput = {
    workspaceId: args.input.workspaceId,
    expectedWorkspaceUpdatedAt: args.input.expectedWorkspaceUpdatedAt
  };
  const initial = await loadDurableWorkspaceRevision({
    runtime: args.runtime,
    root: args.root,
    input: revisionInput,
    options: args.options
  });
  const program = await buildTypeScriptSemanticProgramIndex({
    workspaceRoot: args.root,
    tsconfigPath: args.input.tsconfigPath,
    bounds: args.input.bounds
  });
  const confirmed = await loadDurableWorkspaceRevision({
    runtime: args.runtime,
    root: args.root,
    input: revisionInput,
    options: args.options
  });
  if (confirmed.snapshot.revisionId !== initial.snapshot.revisionId
    || confirmed.snapshot.revisionHash !== initial.snapshot.revisionHash) {
    throw new Error("workspace revision changed while the TypeScript semantic observation was being built");
  }
  const durableByPath = new Map(confirmed.snapshot.files.map(file => [file.path, file]));
  for (const file of program.files) {
    const durable = durableByPath.get(file.path);
    if (!durable || hashDigest(String(durable.contentHash)) !== hashDigest(file.contentHash)) {
      throw new Error(`TypeScript semantic observation is not bound to the durable workspace file: ${file.path}`);
    }
  }
  const requestedPaths = [...args.input.bounds.workspacePaths].sort();
  const observedPaths = program.files.map(file => file.path).sort();
  if (requestedPaths.length !== observedPaths.length
    || requestedPaths.some((workspacePath, index) => workspacePath !== observedPaths[index])) {
    throw new Error("TypeScript semantic observation paths do not match the explicit bounded request");
  }
  return {
    schema: "scce.workspace_kernel.semantic_program_observation.v1",
    id: `workspace_semantic_observation_${hashParts(
      confirmed.workspace.id,
      confirmed.snapshot.revisionId,
      confirmed.snapshot.revisionHash,
      program.revisionHash,
      program.config.id
    ).slice(0, 40)}`,
    workspace: {
      id: confirmed.workspace.id,
      corpusId: confirmed.workspace.corpusId,
      rootPath: confirmed.workspace.rootPath,
      rootUri: confirmed.workspace.rootUri
    },
    workspaceRevision: {
      workspaceId: confirmed.workspace.id,
      revisionId: confirmed.snapshot.revisionId,
      revisionHash: confirmed.snapshot.revisionHash,
      workspaceUpdatedAt: confirmed.workspace.updatedAt
    },
    analyzer: {
      id: "scce.analyzer.typescript.compiler_api.semantic_program.v1",
      version: program.config.compilerVersion
    },
    semanticRevisionHash: program.revisionHash,
    program,
    execution: { state: "not_executed" },
    audit: toJsonValue({
      workspaceRevisionId: confirmed.snapshot.revisionId,
      workspaceRevisionHash: confirmed.snapshot.revisionHash,
      semanticRevisionHash: program.revisionHash,
      configPath: program.config.path,
      observedPaths,
      counts: {
        files: program.files.length,
        symbols: program.symbols.length,
        declarations: program.declarations.length,
        references: program.references.length,
        imports: program.imports.length,
        calls: program.calls.length,
        diagnostics: program.diagnostics.length,
        commands: program.commands.length,
        testRelations: program.testRelations.length
      }
    })
  };
}

async function planWorkspaceCodingPatchFromDurableRevision(args: {
  runtime: NodeScceRuntime;
  root: string;
  input: WorkspaceCodingPatchPlanningInput;
  options: Required<WorkspaceRuntimeOptions>;
}): Promise<WorkspaceCodingPatchPlanningResult> {
  const initial = await loadDurableWorkspaceRevision(args);
  const requestedPaths = uniqueWorkspacePaths(args.input.requestedPaths);
  // A hydrated program graph is a complete proposal on its own; the compiler-diagnostic lane below repairs an existing
  // file instead. Neither is executed here: the returned plan carries absent authority and an unexecuted state.
  if (args.input.program) {
    const program = args.input.program;
    const artifactPaths = program.files.map(file => normalizePath(file.path));
    const existingDirectoryPaths = await existingProgramDirectoryPaths(args.root, initial.snapshot, artifactPaths);
    return generateWorkspacePatchPlanFromProgramGraph({
      snapshot: initial.snapshot,
      expectedRevisionId: initial.snapshot.revisionId,
      expectedRevisionHash: initial.snapshot.revisionHash,
      request: {
        requestId: args.input.requestId,
        text: args.input.requestText,
        requestedPaths,
        evidenceIds: [...new Set(args.input.evidenceIds ?? [])],
        ownerRequirementIds: [...new Set(args.input.ownerRequirementIds ?? [])]
      },
      program,
      existingDirectoryPaths,
      verifiedAbsentPaths: await verifiedProgramArtifactAbsences(args.root, artifactPaths, initial.snapshot),
      validationPlan: args.input.validationPlan
    });
  }
  if (!args.input.diagnosticCodes?.length) {
    return {
      schemaVersion: WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA,
      statusId: "scce.workspace.compiler_patch.unresolved.v1",
      workspaceId: initial.snapshot.workspaceId,
      revisionId: initial.snapshot.revisionId,
      revisionHash: initial.snapshot.revisionHash,
      requestId: args.input.requestId,
      requestedPaths,
      reasonIds: ["scce.workspace.compiler_patch.unresolved.diagnostic_selector_absent.v1"],
      observedCompilerLaneCount: 0,
      selection: null,
      plan: null,
      execution: { state: "not_executed", receipt: null }
    };
  }
  const compilerLaneResolution = resolveCompilerCommandBinding(initial.snapshot, requestedPaths);
  if (!compilerLaneResolution.selected) {
    return {
      schemaVersion: WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA,
      statusId: "scce.workspace.compiler_patch.unresolved.v1",
      workspaceId: initial.snapshot.workspaceId,
      revisionId: initial.snapshot.revisionId,
      revisionHash: initial.snapshot.revisionHash,
      requestId: args.input.requestId,
      requestedPaths,
      reasonIds: compilerLaneResolution.reasonIds,
      observedCompilerLaneCount: compilerLaneResolution.observedCompilerLaneCount,
      selection: null,
      plan: null,
      execution: { state: "not_executed", receipt: null }
    };
  }
  const compilerLane = compilerLaneResolution.selected;
  const semanticPaths = semanticProgramPaths(initial.snapshot, compilerLane.configPath, compilerLane.command.sourcePath);
  const semanticProgram = await buildTypeScriptSemanticProgramIndex({
    workspaceRoot: args.root,
    tsconfigPath: compilerLane.configPath,
    bounds: {
      workspacePaths: semanticPaths,
      observedTestPaths: initial.snapshot.files.filter(file => file.role === "test").map(file => file.path),
      maxFiles: Math.min(args.options.maxFiles, semanticPaths.length),
      maxFileBytes: args.options.maxFileBytes,
      maxTotalBytes: semanticPaths.reduce((total, workspacePath) => total + initial.snapshot.files.find(file => file.path === workspacePath)!.byteLength, 0)
    }
  });
  const confirmed = await loadDurableWorkspaceRevision(args);
  assertSameWorkspaceRevision(initial.snapshot, confirmed.snapshot);
  assertSemanticProgramRevision(semanticProgram, confirmed.snapshot, semanticPaths);

  const observation = workspaceTypeScriptObservation(confirmed, semanticProgram);
  const analyzedFiles = semanticPaths.map(workspacePath => {
    const file = confirmed.snapshot.files.find(candidate => candidate.path === workspacePath)!;
    return { path: file.path, content: decodeExactWorkspaceSource(file), contentHash: file.contentHash };
  });
  const family = args.input.diagnosticCodes?.length ? deriveTypeScriptCodeActionCandidates({
    rootPath: args.root,
    requestedPaths,
    files: analyzedFiles,
    workspaceManifest: confirmed.snapshot.files.map(file => ({ path: file.path, contentHash: file.contentHash })),
    semanticAnalyzer: {
      analyzerId: observation.analyzer.id,
      semanticRevisionHash: observation.semanticRevisionHash
    },
    compilerCommand: compilerLane.command,
    diagnosticCodes: args.input.diagnosticCodes,
    maxEdits: 128
  }) : undefined;
  const { graph, selection } = selectCompilerTaskRepair({
    revision: confirmed.snapshot,
    observation,
    input: { ...args.input, requestedPaths },
    family,
    semanticProgram,
    compilerLane
  });
  if (!selection.selected) return selection;

  const finalRevision = await loadDurableWorkspaceRevision(args);
  assertSameWorkspaceRevision(confirmed.snapshot, finalRevision.snapshot);
  return {
    schemaVersion: WORKSPACE_COMPILER_PATCH_PLAN_SCHEMA,
    statusId: "scce.workspace.compiler_patch.selected.v1",
    workspaceId: finalRevision.snapshot.workspaceId,
    revisionId: finalRevision.snapshot.revisionId,
    revisionHash: finalRevision.snapshot.revisionHash,
    constraintGraph: graph,
    selection,
    plan: selection.selected.patchPlan,
    repairLineage: codeActionRepairLineage({
      snapshot: finalRevision.snapshot,
      analyzedFiles,
      compilerLane,
      family,
      selectedCodeFixIdentity: selection.selected.codeFixIdentity,
      requestText: args.input.requestText
    }),
    validationPlan: args.input.validationPlan,
    authorization: { required: true, granted: false, capabilityId: "workspace.patch.apply" },
    execution: { state: "not_executed", receipt: null }
  };
}

/**
 * The repair lineage for the selected compiler action, recomputed from exact base bytes.
 *
 * The compiler lane emitted a patch transaction and stopped there, while the program-graph lane's verifier
 * (`workspace-plan-generator.ts`) checks a `program_repair_full_file_materialization` lineage that only
 * `materializeTypeScriptCodeActionRepair` produces -- and nothing called it, so one of the two lanes shipped patches
 * the other lane's verifier could never be pointed at. This closes that: the selected action is materialized through
 * the kernel's own repair lane, which recomputes complete output bytes from the exact base artifacts and bounded text
 * spans rather than accepting the compiler's output bytes. Absent, never fabricated, when the action cannot be
 * materialized -- the patch plan above is unchanged either way.
 */
function codeActionRepairLineage(input: {
  snapshot: WorkspaceRevisionSnapshot;
  analyzedFiles: readonly { path: string; content: string; contentHash: string }[];
  compilerLane: SourceObservedCompilerLane;
  family: TypeScriptCodeActionCandidateSet | undefined;
  selectedCodeFixIdentity: string;
  requestText: string;
}): JsonValue | undefined {
  const transformation = input.family?.transformations.find(candidate => candidate.codeFixIdentity === input.selectedCodeFixIdentity);
  if (!transformation) return undefined;
  const hasher = createHasher();
  const contentByPath = new Map(input.analyzedFiles.map(file => [file.path, file.content]));
  const files: FileArtifact[] = input.snapshot.files.flatMap(file => {
    const content = contentByPath.get(file.path) ?? decodeExactWorkspaceSource(file);
    return [{
      artifactId: `artifact_${hasher.digestHex(file.path)}` as FileArtifact["artifactId"],
      path: file.path,
      mediaType: file.mediaType,
      content,
      contentHash: `sha256_${hasher.digestHex(content)}` as FileArtifact["contentHash"],
      role: file.role
    }];
  });
  const program: ProgramGraph = {
    id: `program.workspace.${input.snapshot.revisionId}`,
    language: "typescript",
    packageManager: "pnpm",
    entrypoint: input.compilerLane.command.sourcePath,
    nodes: [],
    edges: [],
    files,
    build: { command: input.compilerLane.command.executable, args: [...input.compilerLane.command.args], cwd: input.compilerLane.command.cwd },
    test: { command: input.compilerLane.command.executable, args: [...input.compilerLane.command.args], cwd: input.compilerLane.command.cwd }
  };
  const base = files.find(file => file.path === transformation.path);
  if (!base) return undefined;
  const artifactIdByPath = new Map(files.map(file => [file.path, String(file.artifactId)]));
  const contentHashByPath = new Map(files.map(file => [file.path, String(file.contentHash)]));
  try {
    const materialized = materializeTypeScriptCodeActionRepair({
      program,
      requestText: input.requestText,
      hasher,
      transformations: [{
        path: transformation.path,
        baseArtifactId: String(base.artifactId),
        baseContentHash: String(base.contentHash),
        snapshotHash: input.family?.snapshotHash,
        diagnostic: { ...transformation.diagnostic, path: transformation.path, diagnosticIdentity: transformation.diagnosticIdentity },
        codeFix: {
          fixName: transformation.codeFix.fixName,
          description: transformation.codeFix.description,
          ...(transformation.codeFix.fixId ? { fixId: transformation.codeFix.fixId } : {}),
          codeFixIdentity: transformation.codeFixIdentity,
          fileChanges: transformation.codeFix.fileChanges.map(change => ({
            path: change.path,
            isNewFile: change.isNewFile,
            baseContentHash: change.isNewFile ? null : contentHashByPath.get(change.path) ?? null,
            baseArtifactId: change.isNewFile ? null : artifactIdByPath.get(change.path) ?? null,
            textChanges: change.textChanges.map(edit => ({ start: edit.start, length: edit.length, newText: edit.newText }))
          }))
        },
        compiler: {
          version: transformation.compiler.version,
          tsconfigPath: transformation.compiler.tsconfigPath,
          tsconfigContentHash: transformation.compiler.tsconfigContentHash,
          compilerOptionsHash: transformation.compiler.compilerOptionsHash,
          compilerOptionsSource: transformation.compiler.compilerOptionsSource,
          configDiagnosticCodes: [...transformation.compiler.configDiagnosticCodes],
          sourceFileBoundary: transformation.compiler.sourceFileBoundary,
          compilerCommand: {
            executable: transformation.compiler.compilerCommand.executable,
            args: [...transformation.compiler.compilerCommand.args],
            cwd: transformation.compiler.compilerCommand.cwd,
            sourcePath: transformation.compiler.compilerCommand.sourcePath,
            sourceContentHash: contentHashByPath.get(transformation.compiler.compilerCommand.sourcePath)
              ?? transformation.compiler.compilerCommand.sourceContentHash
          }
        }
      }]
    });
    return toJsonValue({
      schema: "scce.workspace.compiler_patch.repair_lineage.v1",
      programId: materialized.program.id,
      familyId: TYPESCRIPT_CODE_ACTION_REPAIR_FAMILY,
      codeFixIdentity: transformation.codeFixIdentity,
      diagnosticIdentity: transformation.diagnosticIdentity,
      changedPaths: materialized.changedPaths,
      lineage: materialized.program.nodes.find((node: { kind: string }) => node.kind === 'program_repair_full_file_materialization')?.metadata ?? null,
      trace: materialized.trace
    });
  } catch (error) {
    // A materialization that cannot be recomputed from exact bytes is reported as unavailable with its reason, never
    // as a lineage the verifier would then accept.
    return toJsonValue({
      schema: "scce.workspace.compiler_patch.repair_lineage.v1",
      available: false,
      codeFixIdentity: transformation.codeFixIdentity,
      reason: error instanceof Error ? error.message : String(error)
    });
  }
}

interface SourceObservedCompilerLane {
  readonly command: TypeScriptObservedCompilerCommand;
  readonly configPath: string;
  readonly sourceSelector: string;
  readonly rawCommand: string;
}

type SourceObservedCompilerLaneResolution =
  | { readonly selected: SourceObservedCompilerLane; readonly reasonIds: readonly []; readonly observedCompilerLaneCount: 1 }
  | {
    readonly selected: null;
    readonly reasonIds: readonly WorkspaceCompilerPatchUnresolvedReasonId[];
    readonly observedCompilerLaneCount: number;
  };

function uniqueWorkspacePaths(values: readonly string[]): string[] {
  const normalized = values.map(normalizePath);
  if (normalized.length === 0 || new Set(normalized).size !== normalized.length) {
    throw new Error("workspace compiler planning requires unique requested paths");
  }
  return [...normalized].sort(compareCanonicalText);
}

function sourceDeclaredCompilerWitness(
  snapshot: WorkspaceRevisionSnapshot,
  requestedPaths: readonly string[]
): SourceObservedCompilerLaneResolution {
  const candidates: Array<SourceObservedCompilerLane & { contextDepth: number; configPresent: boolean }> = [];
  for (const source of snapshot.files) {
    if (path.posix.basename(source.path) !== "package.json") continue;
    const cwd = path.posix.dirname(source.path) === "." ? "." : path.posix.dirname(source.path);
    if (!requestedPaths.every(requestedPath => cwd === "." || requestedPath.startsWith(`${cwd}/`))) continue;
    let manifest: unknown;
    try {
      manifest = JSON.parse(decodeExactWorkspaceSource(source)) as unknown;
    } catch {
      continue;
    }
    const scripts = manifest && typeof manifest === "object" && !Array.isArray(manifest)
      ? (manifest as Record<string, unknown>).scripts
      : undefined;
    if (!scripts || typeof scripts !== "object" || Array.isArray(scripts)) continue;
    for (const [name, rawCommand] of Object.entries(scripts as Record<string, unknown>).sort((left, right) => compareCanonicalText(left[0], right[0]))) {
      if (typeof rawCommand !== "string") continue;
      const sourceSelector = `scripts.${name}`;
      const resolved = resolveTypeScriptCommandLane({ rawCommand, sourceSelector, sourcePath: source.path, cwd });
      if (!resolved.ok || resolved.lane.wrapper !== "direct" || !resolved.lane.languageServiceCompatible) continue;
      const configPath = compilerProjectConfigPath(resolved.lane.normalizedTscArgs, cwd, snapshot);
      if (!configPath) continue;
      candidates.push({
        command: {
          executable: resolved.lane.compilerExecutable,
          args: resolved.lane.normalizedTscArgs,
          cwd,
          sourcePath: source.path
        },
        configPath,
        sourceSelector,
        rawCommand,
        contextDepth: cwd === "." ? 0 : cwd.split("/").length,
        configPresent: snapshot.files.some(file => file.path === configPath)
      });
    }
  }
  const deepest = candidates.reduce((depth, candidate) => Math.max(depth, candidate.contextDepth), -1);
  const contextual = candidates.filter(candidate => candidate.contextDepth === deepest);
  if (contextual.length === 0) {
    return {
      selected: null,
      reasonIds: ["scce.workspace.compiler_patch.unresolved.compiler_lane_absent.v1"],
      observedCompilerLaneCount: 0
    };
  }
  if (contextual.length !== 1) {
    return {
      selected: null,
      reasonIds: ["scce.workspace.compiler_patch.unresolved.compiler_lane_ambiguous.v1"],
      observedCompilerLaneCount: contextual.length
    };
  }
  if (!contextual[0]!.configPresent) {
    return {
      selected: null,
      reasonIds: ["scce.workspace.compiler_patch.unresolved.compiler_config_absent.v1"],
      observedCompilerLaneCount: 1
    };
  }
  const { contextDepth: _contextDepth, configPresent: _configPresent, ...selected } = contextual[0]!;
  return { selected, reasonIds: [], observedCompilerLaneCount: 1 };
}

/** Declaration and execution witnesses share one config/argv/revision resolver. Execution never falls back to an unexecuted declaration. */
/** Declaration and execution witnesses share one config/argv/revision resolver. Execution never falls back to an unexecuted declaration. */
function resolveCompilerCommandBinding(snapshot: WorkspaceRevisionSnapshot, requestedPaths: readonly string[], executions?: readonly ExecutedTypeScriptCompilerObservation[] | null): SourceObservedCompilerLaneResolution {
    const declaration = sourceDeclaredCompilerWitness(snapshot, requestedPaths);
    if (executions === undefined)
        return declaration.selected ? {
            ...declaration, selected: {
                ...declaration.selected, command: {
                    ...declaration.selected.command, witness: {
                        kind: "source_declaration"
                    }
                }
            }
        } : declaration;
    const unavailable: SourceObservedCompilerLaneResolution = {
        selected: null, reasonIds: [
            "scce.workspace.compiler_patch.unresolved.compiler_lane_absent.v1"
        ], observedCompilerLaneCount: executions?.length ?? 0
    };
    if (executions?.length !== 1 || !isMeasuredTypeScriptCompilerObservation(executions[0]!))
        return unavailable;
    const executed = executions[0]!, command = executed.command, witness = executed.witness, config = snapshot.files.find(file => file.path === witness.configPath);
    if (!config)
        return unavailable;
    assertExecutedCompilerWitness(witness, {
        files: snapshot.files, configPath: config.path, configContentHash: config.contentHash, compilerVersion: witness.compilerVersion
    });
    if (declaration.observedCompilerLaneCount > 0 && (!declaration.selected || declaration.selected.configPath !== witness.configPath
        || declaration.selected.command.cwd !== command.cwd || JSON.stringify(semanticCompilerProjectArgs(declaration.selected.command.args)) !== JSON.stringify(command.args)))
        return unavailable;
    return {
        selected: {
            command, configPath: config.path, sourceSelector: `owner_policy.${witness.policyHash}.commands.${witness.commandIndex}`, rawCommand: canonicalStringify(command)
        }, reasonIds: [], observedCompilerLaneCount: 1
    };
}

function compilerProjectConfigPath(args: readonly string[], cwd: string, snapshot: WorkspaceRevisionSnapshot): string | undefined {
  const values: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index]!;
    if (value === "-p" || value === "--project") {
      const next = args[index + 1];
      if (!next) return undefined;
      values.push(next);
      index += 1;
    } else if (value.startsWith("--project=")) {
      values.push(value.slice("--project=".length));
    }
  }
  if (values.length > 1) return undefined;
  const raw = values[0] ?? "tsconfig.json";
  const joined = cwd === "." ? raw : path.posix.join(cwd, raw);
  try {
    const direct = normalizePath(joined);
    return snapshot.files.some(file => file.path === direct) ? direct : normalizePath(path.posix.join(joined,"tsconfig.json"));
  } catch {
    return undefined;
  }
}

function semanticProgramPaths(
  snapshot: WorkspaceRevisionSnapshot,
  configPath: string,
  commandSourcePath: string
): string[] {
  const supported = snapshot.files
    .filter(file => /\.(?:[cm]?[jt]s|[jt]sx|json)$/u.test(file.path))
    .map(file => file.path);
  for (const requiredPath of [configPath, commandSourcePath]) {
    if (!supported.includes(requiredPath)) supported.push(requiredPath);
  }
  return [...new Set(supported)].sort(compareCanonicalText);
}

function workspaceTypeScriptObservation(
  revision: { workspace: WorkspaceRecord; snapshot: WorkspaceRevisionSnapshot },
  program: TypeScriptSemanticProgramIndex
): WorkspaceTypeScriptSemanticObservation {
  return {
    schema: "scce.workspace_kernel.semantic_program_observation.v1",
    id: `workspace_semantic_observation_${hashParts(
      revision.workspace.id,
      revision.snapshot.revisionId,
      revision.snapshot.revisionHash,
      program.revisionHash,
      program.config.id
    ).slice(0, 40)}`,
    workspace: {
      id: revision.workspace.id,
      corpusId: revision.workspace.corpusId,
      rootPath: revision.workspace.rootPath,
      rootUri: revision.workspace.rootUri
    },
    workspaceRevision: {
      workspaceId: revision.workspace.id,
      revisionId: revision.snapshot.revisionId,
      revisionHash: revision.snapshot.revisionHash,
      workspaceUpdatedAt: revision.workspace.updatedAt
    },
    analyzer: {
      id: "scce.analyzer.typescript.compiler_api.semantic_program.v1",
      version: program.config.compilerVersion
    },
    semanticRevisionHash: program.revisionHash,
    program,
    execution: { state: "not_executed" },
    audit: toJsonValue({
      workspaceRevisionHash: revision.snapshot.revisionHash,
      semanticRevisionHash: program.revisionHash,
      configPath: program.config.path,
      observedPaths: program.files.map(file => file.path),
      requestTextUsed: false
    })
  };
}

function selectCompilerTaskRepair(args: Parameters<typeof buildCompilerTaskConstraintGraph>[0]) {
  const graph = buildCompilerTaskConstraintGraph(args);
  return { graph, selection: selectWorkspaceTransformationFamily({
    graph, revision: args.revision, families: args.family ? [args.family] : []
  }) };
}

async function captureObservedCompilerWorkspace(root: string) {
    const workspace = workspaceRecord(root, Date.now(), {
        observation: "local_filesystem"
    });
    // No ignored files or truncated neighbourhood may establish workspace completeness.
    const files: Array<{
        path: string;
        bytes: Uint8Array;
        mediaType: string;
        role: FileArtifact["role"];
    }> = [];
    let total = 0;
    const walk = async (directory: string, depth: number): Promise<void> => {
        if (depth > 24)
            throw new Error("compiler planning snapshot exceeds depth bound");
        for (const entry of await readdir(directory, {
            withFileTypes: true
        })) {
            const absolute = path.join(directory, entry.name);
            if (entry.isSymbolicLink())
                throw new Error("compiler planning snapshot contains a symbolic link");
            if (entry.isDirectory()) {
                await walk(absolute, depth + 1);
                continue;
            }
            if (!entry.isFile() || files.length >= 400)
                throw new Error("compiler planning snapshot exceeds file bound");
            const info = await lstat(absolute);
            if (!info.isFile() || info.size > 4000000 - total)
                throw new Error("compiler planning snapshot exceeds byte bound");
            const bytes = await readFile(absolute);
            total += bytes.byteLength;
            if (total > 4000000)
                throw new Error("compiler planning snapshot exceeds byte bound");
            const relative = path.relative(root, absolute).replace(/\\/gu, "/");
            files.push({
                path: relative, bytes, mediaType: "application/octet-stream",
                role: /(?:^|\/)(?:__tests__|test|tests)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(relative) ? "test" : relative.endsWith(".json") ? "config" : "source"
            });
        }
    };
    await walk(root, 0);
    const snapshot = createWorkspaceRevisionSnapshot({
        workspaceId: workspace.id, revisionId: "local_compiler_observation", files
    });
    return {
        workspace, snapshot
    };
}

/** Shared immutable workspace/command binding for compiler actions and exact parser recovery. */
export async function bindObservedTypeScriptCompilerCommand(input: {
    root: string;
    targetPath: string;
    targetText: string;
    compilerObservations?: readonly ExecutedTypeScriptCompilerObservation[] | null;
}) {
    const root = path.resolve(input.root), targetPath = normalizePath(path.relative(root, path.resolve(root, input.targetPath)).replace(/\\/gu, "/"));
    const { workspace, snapshot } = await captureObservedCompilerWorkspace(root), target = snapshot.files.find(file => file.path === targetPath);
    if (!target || decodeExactWorkspaceSource(target) !== input.targetText)
        return undefined;
    const compilerLane = resolveCompilerCommandBinding(snapshot, [
        targetPath
    ], input.compilerObservations).selected;
    if (!compilerLane)
        return undefined;
    return {
        root, targetPath, workspace, snapshot, compilerLane
    };
}

/** Plans against captured local bytes; it neither persists nor authorizes a patch. */
export async function planObservedTypeScriptFailure(input: {
  root: string;
  targetPath: string;
  targetText: string;
  requestText: string;
  diagnostics: readonly ProgramDiagnostic[];
  compilerObservations?: readonly ExecutedTypeScriptCompilerObservation[] | null;
}) {
  const root = path.resolve(input.root);
  const targetPath = normalizePath(path.relative(root, path.resolve(root, input.targetPath)).replace(/\\/gu, "/"));
  const failed = input.diagnostics.filter(row => row.path && path.resolve(root, row.path) === path.resolve(root, targetPath)
    && /^TS\d+$/u.test(row.patternId ?? "") && row.line !== undefined && row.column !== undefined);
  if (!failed.length) return undefined;
  const binding=await bindObservedTypeScriptCompilerCommand(input);
  if(!binding)return undefined;
  const {workspace,snapshot,compilerLane}=binding;
  const semanticPaths = semanticProgramPaths(snapshot, compilerLane.configPath, compilerLane.command.sourcePath);
  const semanticProgram = await buildTypeScriptSemanticProgramIndex({ workspaceRoot: root, tsconfigPath: compilerLane.configPath,
    bounds: { workspacePaths: semanticPaths, observedTestPaths: snapshot.files.filter(file => file.role === "test").map(file => file.path),
      maxFiles: 400, maxFileBytes: 4_000_000, maxTotalBytes: 4_000_000 } });
  assertSemanticProgramRevision(semanticProgram, snapshot, semanticPaths);
  const bound = failed.filter(row => semanticProgram.diagnostics.some(diagnostic => diagnostic.span?.path === targetPath
    && diagnostic.compilerCode === Number(row.patternId!.slice(2)) && diagnostic.span.startLine === row.line
    && diagnostic.span.startColumn === row.column && diagnostic.rawMessageEvidence === row.message));
  if (bound.length !== failed.length) return undefined;
  const observation = workspaceTypeScriptObservation({ workspace, snapshot }, semanticProgram);
  const snapshotFileByPath = new Map(snapshot.files.map(file => [file.path, file] as const));
  const family = deriveTypeScriptCodeActionCandidates({ rootPath: root, requestedPaths: [targetPath],
    files: semanticPaths.map(workspacePath => { const file = snapshotFileByPath.get(workspacePath);
      if (!file) throw new Error(`semantic program path is absent from captured workspace revision: ${workspacePath}`);
      return { path: file.path, content: decodeExactWorkspaceSource(file), contentHash: file.contentHash }; }),
    workspaceManifest: snapshot.files.map(file => ({ path: file.path, contentHash: file.contentHash })),
    semanticAnalyzer: { analyzerId: observation.analyzer.id, semanticRevisionHash: observation.semanticRevisionHash },
    compilerCommand: compilerLane.command, diagnosticCodes: [...new Set(bound.map(row => Number(row.patternId!.slice(2))))], maxEdits: 128 });
  const planned = selectCompilerTaskRepair({ revision: snapshot, observation, family, semanticProgram, compilerLane,
    input: { workspaceId: workspace.id, expectedWorkspaceUpdatedAt: workspace.updatedAt,
      requestId: `compiler_failure_${hashParts(snapshot.revisionHash, bound.map(row => row.id))}`,
      requestText: input.requestText, requestedPaths: [targetPath], validationPlan: { validatorId: "typescript", checks: ["compiler"] } } });
  assertSameWorkspaceRevision(snapshot, (await captureObservedCompilerWorkspace(root)).snapshot);
  const transformation=family?.transformations.find(row => row.codeFixIdentity === planned.selection.selected?.codeFixIdentity);
  // A caller's existing formal diagnostic/fix selector is operator authority, distinct from autonomous graph selection.
  const operatorChoice=deriveTypeScriptCodeActionRepair({rootPath:root,requestedPaths:[targetPath],requestText:input.requestText,
    files:semanticPaths.map(workspacePath=>{const file=snapshotFileByPath.get(workspacePath)!;return {path:file.path,content:decodeExactWorkspaceSource(file),contentHash:file.contentHash};}),
    compilerCommand:compilerLane.command});
  const operatorSelectedTransformation=operatorChoice?.selection.mode==="selected"?family?.transformations.find(row=>row.codeFixIdentity===operatorChoice.transformations[0]?.codeFixIdentity):undefined;
  return { ...planned, transformation, operatorSelectedTransformation };
}

function buildCompilerTaskConstraintGraph(args: {
  revision: WorkspaceRevisionSnapshot;
  observation: WorkspaceTypeScriptSemanticObservation;
  input: WorkspaceCodingPatchPlanningInput;
  family: TypeScriptCodeActionCandidateSet | undefined;
  semanticProgram: TypeScriptSemanticProgramIndex;
  compilerLane: SourceObservedCompilerLane;
}): WorkspaceTaskConstraintGraph {
  const transformations = args.family?.transformations ?? [];
  const affectedPaths = [...args.input.requestedPaths].sort(compareCanonicalText);
  const requestedPathSet = new Set(affectedPaths);
  const candidateDiagnostics = new Set(transformations.map(transformation => [
    transformation.path,
    transformation.diagnostic.code,
    transformation.diagnostic.start,
    transformation.diagnostic.length,
    transformation.diagnostic.message
  ].join("\0")));
  const diagnosticEvidenceByPath = new Map<string, string[]>();
  for (const diagnostic of args.semanticProgram.diagnostics) {
    if (!diagnostic.span || !candidateDiagnostics.has([
      diagnostic.span.path,
      diagnostic.compilerCode,
      diagnostic.span.start,
      diagnostic.span.length,
      diagnostic.rawMessageEvidence
    ].join("\0"))) continue;
    const ids = diagnosticEvidenceByPath.get(diagnostic.span.path) ?? [];
    ids.push(workspaceTaskConstraintEvidenceSpanId(diagnostic.span));
    diagnosticEvidenceByPath.set(diagnostic.span.path, ids);
  }
  const semanticCommand = args.semanticProgram.commands.find(command => {
    const source = args.semanticProgram.files.find(file => file.id === command.sourceFileId);
    return source?.path === args.compilerLane.command.sourcePath
      && `scripts.${command.sourceNameEvidence}` === args.compilerLane.sourceSelector
      && command.rawCommandEvidence === args.compilerLane.rawCommand;
  });
  const evidenceIds = [...new Set([...diagnosticEvidenceByPath.values()].flat())].sort(compareCanonicalText);
  const diagnosticSymbolBindings = compilerDiagnosticSymbolBindings(args.semanticProgram, transformations);
  return buildWorkspaceTaskConstraintGraph({
    revision: args.revision,
    observation: args.observation,
    request: {
      requestId: args.input.requestId,
      text: args.input.requestText,
      requestedPaths: args.input.requestedPaths,
      evidenceIds
    },
    programContext: {
      patchPlans: [{
        plannerInputId: `compiler_planner_${hashParts(args.input.requestId, args.revision.revisionHash).slice(0, 32)}`,
        workspaceTaskId: `compiler_task_${hashParts(args.input.requestId, affectedPaths).slice(0, 32)}`,
        workspaceTaskRecordId: `compiler_task_record_${hashParts(args.input.requestId, args.observation.id).slice(0, 32)}`,
        affectedFiles: affectedPaths,
        evidenceSpanIds: evidenceIds
      }]
    },
    preservation: {
      protectedFilePaths: args.semanticProgram.files
        .map(file => file.path)
        .filter(workspacePath => !requestedPathSet.has(workspacePath)),
      protectedSourcePaths: [],
      protectedEvidenceSpanIds: []
    },
    requestedOutcomes: args.input.requestedPaths.map((requestedPath, index) => ({
      id: `compiler_outcome_${hashParts(args.input.requestId, requestedPath, index).slice(0, 32)}`,
      postconditionId: "workspace.requested_path.bound",
      affectedPath: requestedPath,
      evidenceSpanIds: [...new Set(diagnosticEvidenceByPath.get(requestedPath) ?? evidenceIds)].sort(compareCanonicalText)
    })),
    validationPlan: { validatorId: args.input.validationPlan.validatorId, checks: ["compiler"] },
    validationCommandBindings: semanticCommand
      ? [{ id: `compiler_validation_${hashParts(semanticCommand.id, args.input.requestId).slice(0, 32)}`, checkId: "compiler", commandId: semanticCommand.id }]
      : [],
    ...(args.family?.analyzer.compilerCommand.witness?.kind === "executed_owner_policy" ? { executedValidationCommandBindings: [{
      id:`compiler_execution_${args.family.analyzer.compilerCommand.identity}`,checkId:"compiler" as const,
      command:{...args.family.analyzer.compilerCommand,witness:args.family.analyzer.compilerCommand.witness}
    }] } : {}),
    diagnosticSymbolBindings
  });
}

function compilerDiagnosticSymbolBindings(
  program: TypeScriptSemanticProgramIndex,
  transformations: readonly TypeScriptCodeActionCandidateSet["transformations"][number][]
): Array<{ diagnosticId: string; symbolId: string }> {
  const bindings = new Map<string, { diagnosticId: string; symbolId: string }>();
  for (const transformation of transformations) {
    const diagnostic = program.diagnostics.find(row => row.span
      && row.span.path === transformation.path
      && row.compilerCode === transformation.diagnostic.code
      && row.span.start === transformation.diagnostic.start
      && row.span.length === transformation.diagnostic.length
      && row.rawMessageEvidence === transformation.diagnostic.message);
    if (!diagnostic) continue;
    const replacementSurfaces = new Set(transformation.codeFix.fileChanges
      .flatMap(change => change.textChanges)
      .map(change => change.newText.normalize("NFC").trim())
      .filter(Boolean));
    for (const surface of replacementSurfaces) {
      const symbols = program.symbols.filter(symbol => symbol.nameEvidence.normalize("NFC") === surface);
      if (symbols.length !== 1) continue;
      const symbol = symbols[0]!;
      bindings.set(`${diagnostic.id}\0${symbol.id}`, { diagnosticId: diagnostic.id, symbolId: symbol.id });
    }
  }
  return [...bindings.values()].sort((left, right) => compareCanonicalText(left.diagnosticId, right.diagnosticId)
    || compareCanonicalText(left.symbolId, right.symbolId));
}

function assertSameWorkspaceRevision(
  expected: WorkspaceRevisionSnapshot,
  actual: WorkspaceRevisionSnapshot
): void {
  if (actual.workspaceId !== expected.workspaceId
    || actual.revisionId !== expected.revisionId
    || actual.revisionHash !== expected.revisionHash) {
    throw new Error("workspace revision changed while compiler evidence was being analyzed");
  }
}

function assertSemanticProgramRevision(
  program: TypeScriptSemanticProgramIndex,
  revision: WorkspaceRevisionSnapshot,
  semanticPaths: readonly string[]
): void {
  const revisionByPath = new Map(revision.files.map(file => [file.path, file]));
  const observed = program.files.map(file => file.path).sort(compareCanonicalText);
  if (observed.length !== semanticPaths.length || observed.some((workspacePath, index) => workspacePath !== semanticPaths[index])) {
    throw new Error("TypeScript semantic observation paths changed during compiler analysis");
  }
  for (const file of program.files) {
    const durable = revisionByPath.get(file.path);
    if (!durable || hashDigest(durable.contentHash) !== hashDigest(file.contentHash)) {
      throw new Error(`TypeScript semantic observation is stale for ${file.path}`);
    }
  }
}

function compareCanonicalText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function hashDigest(value: string): string {
  const match = /^(?:sha256[:_])?([0-9a-f]{64})$/iu.exec(value.trim());
  if (!match?.[1]) throw new Error(`compiler repair hash is not SHA-256: ${value}`);
  return match[1].toLocaleLowerCase();
}

function decodeExactWorkspaceSource(file: WorkspaceRevisionSnapshot["files"][number]): string {
  if (file.bytes.includes(0)) throw new Error(`unused type-import repair does not support binary source: ${file.path}`);
  let content: string;
  try {
    content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(file.bytes);
  } catch {
    throw new Error(`unused type-import repair requires exact UTF-8 source: ${file.path}`);
  }
  const roundTrip = new TextEncoder().encode(content);
  if (!Buffer.from(roundTrip).equals(Buffer.from(file.bytes))) {
    throw new Error(`unused type-import repair source does not round-trip as exact UTF-8: ${file.path}`);
  }
  return content;
}

export async function verifiedProgramArtifactAbsences(
  root: string,
  artifactPaths: readonly string[],
  snapshot: WorkspaceRevisionSnapshot
): Promise<string[]> {
  const snapshotPaths = new Set(snapshot.files.map(file => file.path));
  const absent: string[] = [];
  for (const artifactPath of artifactPaths) {
    const normalized = normalizePath(artifactPath);
    if (snapshotPaths.has(normalized)) continue;
    const absolute = path.resolve(root, normalized);
    if (!isWithin(absolute, root)) continue;
    try {
      await lstat(absolute);
    } catch (error) {
      if (isFileNotFound(error)) absent.push(normalized);
      else throw error;
    }
  }
  return [...new Set(absent)].sort();
}

async function loadDurableWorkspaceRevision(args: {
  runtime: NodeScceRuntime;
  root: string;
  input: Pick<WorkspacePatchPlanningInput, "workspaceId" | "expectedWorkspaceUpdatedAt">;
  options: Required<WorkspaceRuntimeOptions>;
}): Promise<{
  workspace: WorkspaceRecord;
  snapshot: WorkspaceRevisionSnapshot;
  durableHashByPath: Map<string, string>;
}> {
  const workspace = await args.runtime.storage.workspace.latestWorkspace();
  if (!workspace || workspace.id !== args.input.workspaceId) throw new Error("workspace patch planning requires the latest durable workspace");
  if (path.resolve(workspace.rootPath) !== path.resolve(args.root)) throw new Error("workspace patch planning root does not match the durable workspace");
  if (workspace.updatedAt !== args.input.expectedWorkspaceUpdatedAt) {
    throw new Error(`stale workspace revision: expected updatedAt ${args.input.expectedWorkspaceUpdatedAt}, found ${workspace.updatedAt}`);
  }
  const records = await args.runtime.storage.workspace.listSourceFiles({
    workspaceId: workspace.id,
    limit: args.options.maxFiles + 1
  });
  if (records.length === 0) await assertWorkspaceHasNoUndurableFiles(args.root);
  if (records.length > args.options.maxFiles) throw new Error("workspace patch planning exceeded the configured file bound");
  const unusable = records.filter(record => record.ingestionStatus === "pending" || record.ingestionStatus === "changed" || record.ingestionStatus === "missing" || record.ingestionStatus === "failed");
  if (unusable.length) throw new Error(`workspace revision is not fully committed: ${unusable.map(record => record.path).sort().join(", ")}`);

  const durableHashByPath = new Map<string, string>();
  const revisionFiles: Array<{
    path: string;
    bytes: Uint8Array;
    mediaType: string;
    role: FileArtifact["role"];
  }> = [];
  for (const record of records.sort((left, right) => left.path.localeCompare(right.path))) {
    const workspacePath = normalizePath(record.path);
    const absolute = path.resolve(args.root, workspacePath);
    if (!isWithin(absolute, args.root)) throw new Error(`workspace revision path escapes root: ${workspacePath}`);
    const info = await lstat(absolute);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error(`workspace revision requires a regular non-symlink file: ${workspacePath}`);
    if (info.size > args.options.maxFileBytes) throw new Error(`workspace revision file exceeds configured byte bound: ${workspacePath}`);
    const bytes = await readBytesBounded(absolute, args.options.maxFileBytes);
    const durableHash = sha256ArtifactHash(bytes);
    if (!record.contentHash || String(record.contentHash) !== durableHash) {
      throw new Error(`stale durable workspace bytes for ${workspacePath}: expected ${String(record.contentHash ?? "missing")}, found ${durableHash}`);
    }
    durableHashByPath.set(workspacePath, durableHash);
    revisionFiles.push({
      path: workspacePath,
      bytes,
      mediaType: record.mediaType,
      role: workspaceFileRole(workspacePath)
    });
  }

  const revisionId = workspace.id + ":" + workspace.updatedAt;
  const snapshot = createWorkspaceRevisionSnapshot({
    workspaceId: workspace.id,
    revisionId,
    files: revisionFiles
  });
  return { workspace, snapshot, durableHashByPath };
}

async function existingProgramDirectoryPaths(
  root: string,
  snapshot: WorkspaceRevisionSnapshot,
  artifactPaths: readonly string[]
): Promise<string[]> {
  const candidates = new Set<string>([
    "",
    ...snapshot.files.map(file => path.posix.dirname(normalizePath(file.path))).filter(value => value && value !== "."),
    ...artifactPaths.map(artifactPath => path.posix.dirname(normalizePath(artifactPath))).filter(value => value && value !== ".")
  ]);
  const observed = [""];
  for (const candidate of [...candidates].filter(Boolean).sort(compareCanonicalText)) {
    const absolute = path.resolve(root, candidate);
    if (!isWithin(absolute, root)) throw new Error(`workspace program directory escapes root: ${candidate}`);
    try {
      const info = await lstat(absolute);
      if (info.isDirectory() && !info.isSymbolicLink()) observed.push(candidate);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return observed;
}

async function assertWorkspaceHasNoUndurableFiles(root: string): Promise<void> {
  const ignoredRootNames = new Set([".git", ".scce", ".scce-validation", "node_modules"]);
  const visit = async (directory: string, depth: number): Promise<void> => {
    if (depth > 24) throw new Error("blank workspace verification exceeded depth bound");
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (depth === 0 && ignoredRootNames.has(entry.name)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error("blank workspace verification found a symbolic link");
      if (entry.isDirectory()) { await visit(absolute, depth + 1); continue; }
      throw new Error("workspace patch planning requires an ingested durable revision when workspace files exist");
    }
  };
  await visit(root, 0);
}

function workspaceFileRole(workspacePath: string): FileArtifact["role"] {
  const normalized = normalizePath(workspacePath).toLocaleLowerCase();
  if (/(?:^|\/)(?:__tests__|test|tests)(?:\/|$)|\.(?:test|spec)\.[^/]+$/u.test(normalized)) return "test";
  if (/(?:^|\/)(?:package\.json|pnpm-lock\.yaml|tsconfig[^/]*\.json|vitest[^/]*\.[^/]+|\.github\/workflows\/[^/]+)$/u.test(normalized)) return "config";
  if (/\.(?:md|mdx|rst|adoc|txt)$/u.test(normalized)) return "doc";
  return "source";
}

function sha256ArtifactHash(bytes: Uint8Array): string {
  return `sha256_${createHash("sha256").update(bytes).digest("hex")}`;
}

function resolveAllowedRoot(target: string, config: ScceRuntimeConfig): string {
  const root = path.resolve(config.runtime.workspaceRoot, target);
  if (!config.runtime.allowedRoots.some(allowed => isWithin(root, allowed))) throw new Error(`workspace path outside allowedRoots: ${root}`);
  return root;
}

function isWithin(candidate: string, root: string): boolean {
  const c = path.resolve(candidate).toLocaleLowerCase();
  const r = path.resolve(root).toLocaleLowerCase();
  return c === r || c.startsWith(`${r}${path.sep}`);
}

function fileUri(filePath: string): string {
  return `file://${filePath.split(path.sep).join("/")}`;
}

function hashParts(...parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

async function readTextBounded(filePath: string, maxBytes: number): Promise<string> {
  const bytes = await readBytesBounded(filePath, maxBytes);
  return Buffer.from(bytes).toString("utf8").replaceAll("\r\n", "\n").replaceAll("\r", "\n");
}

async function readBytesBounded(filePath: string, maxBytes: number): Promise<Uint8Array> {
  const handle = await open(filePath, "r");
  const chunks: Buffer[] = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let total = 0;
  try {
    while (true) {
      const result = await handle.read(buffer, 0, buffer.byteLength, null);
      if (result.bytesRead <= 0) break;
      total += result.bytesRead;
      if (total > maxBytes) throw new Error(`workspace read exceeded max bytes: ${filePath}`);
      chunks.push(Buffer.from(buffer.subarray(0, result.bytesRead)));
    }
  } finally {
    await handle.close();
  }
  return Buffer.concat(chunks, total);
}

function splitLines(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "\n") continue;
    out.push(text.slice(start, i));
    start = i + 1;
  }
  out.push(text.slice(start));
  return out;
}

function collapseSpace(text: string): string {
  let out = "";
  let spacing = false;
  for (const ch of text.trim()) {
    if (ch.trim() === "") {
      if (!spacing) out += " ";
      spacing = true;
    } else {
      out += ch;
      spacing = false;
    }
  }
  return out;
}

function quotedSegments(text: string): string[] {
  const out: string[] = [];
  let quote: string | undefined;
  let current = "";
  let escaped = false;
  for (const ch of text) {
    if (quote) {
      if (escaped) {
        current += ch;
        escaped = false;
      } else if (ch === "\\") escaped = true;
      else if (ch === quote) {
        if (current.trim()) out.push(current.trim());
        current = "";
        quote = undefined;
      } else current += ch;
    } else if (ch === "`" || ch === "\"" || ch === "'") quote = ch;
  }
  return out;
}

function routeSegments(text: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "/") continue;
    if (i > 0 && routeChar(text[i - 1] ?? "")) continue;
    let end = i + 1;
    while (end < text.length && routeChar(text[end] ?? "")) end++;
    const value = text.slice(i, end);
    if (value.length > 1 && value !== "//" && !value.includes("*") && !value.includes(".")) out.add(value);
  }
  return [...out].sort();
}

function routeChar(ch: string): boolean {
  if (!ch || ch.trim() === "") return false;
  return !["`", "\"", "'", ")", "(", "]", "[", "{", "}", ",", ";"].includes(ch);
}

function looksCommandLike(value: string): boolean {
  const words = shellWords(value);
  if (!words.length || words.length > 12) return false;
  if (value.startsWith("/") || value.startsWith("./") || value.startsWith("../")) return false;
  return words.some(word => word.length > 1 && !word.startsWith("-"));
}

function shellWords(value: string): string[] {
  const out: string[] = [];
  let current = "";
  let quote: string | undefined;
  for (const ch of value.trim()) {
    if (quote) {
      if (ch === quote) quote = undefined;
      else current += ch;
    } else if (ch === "\"" || ch === "'" || ch === "`") quote = ch;
    else if (ch.trim() === "") {
      if (current) {
        out.push(current);
        current = "";
      }
    } else current += ch;
  }
  if (current) out.push(current);
  return out;
}

function looksPathLike(value: string): boolean {
  if (!value || value.length > 240) return false;
  if (value.startsWith("http:") || value.startsWith("https:")) return false;
  if (value.includes("/") || value.includes("\\")) return true;
  const ext = extensionOf(value);
  return Boolean(ext && ext.length <= 8);
}

function extensionOf(value: string): string {
  const file = value.split("/").pop()?.split("\\").pop() ?? value;
  const dot = file.lastIndexOf(".");
  return dot > 0 && dot < file.length - 1 ? file.slice(dot).toLocaleLowerCase() : "";
}

function fileExistsSyncish(root: string, relative: string): boolean {
  const target = path.resolve(root, relative);
  return existsSync(target);
}

function keyValueClaim(text: string): { key: string; value: string } | undefined {
  const colon = text.indexOf(":");
  const equals = text.indexOf("=");
  const splitAt = colon >= 0 && (equals < 0 || colon < equals) ? colon : equals;
  if (splitAt <= 0) return undefined;
  const key = collapseSpace(text.slice(0, splitAt));
  const value = collapseSpace(text.slice(splitAt + 1));
  if (!key || !value || key.length > 80) return undefined;
  return { key, value };
}

function lexicalTerms(text: string): string[] {
  const terms: string[] = [];
  let current = "";
  for (const ch of text.normalize("NFKC")) {
    if (identifierChar(ch)) current += ch;
    else if (current) {
      terms.push(current.toLocaleLowerCase());
      current = "";
    }
  }
  if (current) terms.push(current.toLocaleLowerCase());
  return [...new Set(terms)];
}

function callNames(line: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== "(") continue;
    let end = i - 1;
    while (end >= 0 && (line[end] ?? "").trim() === "") end--;
    let start = end;
    while (start >= 0 && identifierChar(line[start] ?? "")) start--;
    const name = line.slice(start + 1, end + 1);
    if (name && !controlWord(name)) out.push(name);
  }
  return out;
}

function identifierChar(ch: string): boolean {
  if (!ch) return false;
  const cp = ch.codePointAt(0) ?? 0;
  return cp === 95 || cp === 36 || cp >= 48 && cp <= 57 || cp >= 65 && cp <= 90 || cp >= 97 && cp <= 122 || cp > 127 && ch.trim() !== "";
}

function controlWord(value: string): boolean {
  const lower = value.toLocaleLowerCase();
  return ["if", "for", "while", "switch", "catch", "return", "throw", "function"].includes(lower);
}

function includesAny(value: string, needles: readonly string[]): boolean {
  return needles.some(needle => value.includes(needle));
}

function includesAll(value: string, needles: readonly string[]): boolean {
  return needles.every(needle => value.includes(needle));
}

function firstPathPiece(value: string): string {
  const pieces = normalizePath(value).split("/").filter(Boolean);
  return pieces[0] ?? ".";
}

function componentKind(piece: string): string {
  const lower = piece.toLocaleLowerCase();
  if (lower.includes("doc")) return "documentation";
  if (lower.includes("test") || lower.includes("spec")) return "validation";
  if (lower.includes("src") || lower.includes("lib") || lower.includes("app")) return "source";
  if (lower.includes("config")) return "configuration";
  return "component";
}

function capitalize(value: string): string {
  return value ? `${value[0]?.toLocaleUpperCase() ?? ""}${value.slice(1)}` : value;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isFileNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "ENOENT";
}

async function listFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  const pending = [root];
  while (pending.length) {
    const current = pending.pop();
    if (!current) continue;
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) pending.push(next);
      else if (entry.isFile()) out.push(next);
    }
  }
  return out;
}

export async function workspaceFixtureFileList(rootPath: string): Promise<string[]> {
  const root = path.resolve(rootPath);
  return (await listFiles(root)).map(file => normalizePath(path.relative(root, file))).sort();
}

async function persistWorkspaceRecord(runtime:NodeScceRuntime,next:WorkspaceRecord):Promise<WorkspaceRecord>{
 const previous=await runtime.storage.workspace.getWorkspace(next.id);
 const record={...next,...(previous?{createdAt:previous.createdAt}:{}),metadata:mergeMetadata(previous?.metadata??{},next.metadata)};
 await runtime.storage.workspace.putWorkspace(record);
 return record;
}
