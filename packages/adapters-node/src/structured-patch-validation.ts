// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { killProcessGroup, processGroupSpawnOptions } from "./process-group.js";
import { createReadStream } from "node:fs";
import { chmod, copyFile, lstat, mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { canonicalStringify, compilerWorkspaceManifestHash, hashPatchContent, type PatchTransactionPlan, type PatchValidationCheckReceipt } from "@scce/kernel";
import type { WorkspacePatchValidationResult, WorkspacePatchValidationView } from "./workspace-patch-transaction.js";

export const STRUCTURED_PATCH_VALIDATION_POLICY_SCHEMA = "scce.patch-validation-policy.v1" as const;
export const STRUCTURED_PATCH_VALIDATION_EVIDENCE_SCHEMA = "scce.patch-validation-evidence.v2" as const;
export const TRUSTED_HOST_PATCH_VALIDATION_PROVIDER_ID = "trusted-host-process.v1" as const;
const trustedHostReceipts = new WeakSet<object>();
export function isTrustedHostValidationCommandReceipt(receipt: StructuredPatchValidationCommandResult): boolean { return trustedHostReceipts.has(receipt); }
export const DEFAULT_WORKSPACE_PATCH_VALIDATION_POLICY_ID = "trusted-host-pnpm-validate.v1" as const;
export const DOCKER_WORKSPACE_PATCH_VALIDATION_POLICY_ID = "docker-pnpm-validate.v1" as const;

export interface StructuredPatchValidationCommand {
  /** Server-owned executable. It is never read from the patch request. */
  readonly executable: string;
  readonly argv: readonly string[];
  readonly cwd?: string;
  /** Server-owned cognitive checks this command actually exercises. */
  readonly checkIds?: readonly PatchValidationCheckReceipt["checkId"][];
}

export interface StructuredPatchValidationPolicy {
  readonly schemaVersion: typeof STRUCTURED_PATCH_VALIDATION_POLICY_SCHEMA;
  readonly id: string;
  readonly commands: readonly StructuredPatchValidationCommand[];
  readonly timeoutMs: number;
  readonly maxOutputBytes: number;
  readonly maxWorkspaceFiles: number;
  readonly maxWorkspaceBytes: number;
  readonly ignoredTopLevelNames?: readonly string[];
  /** Explicit environment values. Only platform process-launch variables are inherited. */
  readonly environment?: Readonly<Record<string, string>>;
}

export interface StructuredPatchValidationCommandResult {
  readonly index: number;
  readonly executable: string;
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly checkIds: readonly PatchValidationCheckReceipt["checkId"][];
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly timedOut: boolean;
  readonly outputLimitExceeded: boolean;
  readonly durationMs: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly stdoutHash: `sha256:${string}`;
  readonly stderrHash: `sha256:${string}`;
}

export interface StructuredPatchValidationEvidence {
  readonly schemaVersion: typeof STRUCTURED_PATCH_VALIDATION_EVIDENCE_SCHEMA;
  readonly policyId: string;
  readonly planHash: PatchTransactionPlan["planHash"];
  readonly stagedFileCount: number;
  readonly stagedByteCount: number;
  readonly execution: StructuredPatchValidationExecutionEvidence;
  readonly dependencyMaterialization?: unknown;
  readonly commands: readonly StructuredPatchValidationCommandResult[];
}

export interface StructuredWorkspaceValidationEvidence extends Omit<StructuredPatchValidationEvidence, "schemaVersion" | "planHash"> {
  readonly schemaVersion: "scce.workspace-validation-evidence.v1";
  readonly workspaceHash: `sha256:${string}`;
  readonly workspaceManifestHash: string;
}

export interface StructuredWorkspaceValidationResult extends Omit<WorkspacePatchValidationResult, "evidence"> {
  readonly evidence: StructuredWorkspaceValidationEvidence;
  /** Transient mapping context for diagnostics; never included in persisted evidence. */
  readonly locationContext: { readonly stageRoot: string; readonly workspaceRoot: string };
}

export type StructuredPatchValidationBoundary = "trusted-host" | "os-sandbox";

export interface StructuredPatchValidationExecutionEvidence {
  readonly providerId: string;
  readonly boundary: StructuredPatchValidationBoundary;
  readonly backend: string;
  /** Describes what was actually exercised, not what the adapter could do. */
  readonly verificationLevel: "local-process-executed" | "implementation-only" | "os-sandbox-executed";
  readonly executionId?: string;
  readonly backendIdentity?: Readonly<Record<string, string>>;
}

export interface StructuredPatchValidationProviderInput {
  readonly stageRoot: string;
  readonly policy: StructuredPatchValidationPolicy;
}

export interface StructuredPatchValidationProviderResult {
  readonly ok: boolean;
  readonly execution: StructuredPatchValidationExecutionEvidence;
  readonly dependencyMaterialization?: unknown;
  readonly commands: readonly StructuredPatchValidationCommandResult[];
}

/**
 * Execution provider for validation commands. A provider may claim
 * `os-sandbox` only when commands execute outside the server host's OS
 * authority. Filesystem staging and shell:false are explicitly trusted-host.
 */
export interface StructuredPatchValidationProvider {
  readonly id: string;
  readonly boundary: StructuredPatchValidationBoundary;
  /** Stable server-owned configuration identity used by approval binding. */
  readonly approvalBinding?: string;
  execute(input: StructuredPatchValidationProviderInput): Promise<StructuredPatchValidationProviderResult>;
}

export interface RunStructuredPatchValidationOptions {
  readonly workspaceRoot: string;
  readonly validationView: WorkspacePatchValidationView;
  readonly policy: StructuredPatchValidationPolicy;
  /** Defaults to the explicit trusted-host provider. */
  readonly provider?: StructuredPatchValidationProvider;
}

const GLOBAL_IGNORES = [".git", ".scce", ".scce-validation", "coverage", "dist", "node_modules"] as const;

/**
 * Validates the transaction against a private staged copy of the workspace.
 * Commands are fixed by a server-owned policy and are spawned directly with
 * shell:false. This is filesystem staging, not an OS sandbox: command code has
 * the host authority of the server process. The stage is always removed before
 * this function returns.
 */
export async function runStructuredPatchValidation(options: RunStructuredPatchValidationOptions): Promise<WorkspacePatchValidationResult> {
  const staged = await validateStagedWorkspace(options, options.validationView);
  const { workspaceHash: _workspaceHash, ...executionEvidence } = staged.evidence;
  const evidence: StructuredPatchValidationEvidence = {
    schemaVersion: STRUCTURED_PATCH_VALIDATION_EVIDENCE_SCHEMA,
    policyId: options.policy.id,
    planHash: options.validationView.plan.planHash,
    ...executionEvidence
  };
  return deepFreeze({ ...staged.result, evidence });
}

/** The same bounded staging and execution boundary also verifies a complete existing application. */
export async function runStructuredWorkspaceValidation(options: Omit<RunStructuredPatchValidationOptions, "validationView">): Promise<StructuredWorkspaceValidationResult> {
  const staged = await validateStagedWorkspace(options);
  return deepFreeze({ ...staged.result, evidence: {
    schemaVersion: "scce.workspace-validation-evidence.v1" as const,
    policyId: options.policy.id,
    ...staged.evidence
  }, locationContext: staged.locationContext });
}

async function validateStagedWorkspace(options: Omit<RunStructuredPatchValidationOptions, "validationView">, validationView?: WorkspacePatchValidationView) {
  validateStructuredPatchValidationPolicy(options.policy);
  const workspaceRoot = await realpath(resolve(options.workspaceRoot));
  const stageRoot = await mkdtemp(join(tmpdir(), "scce-patch-validation-"));
  await chmod(stageRoot, 0o700);

  try {
    const copied = await copyWorkspaceSnapshot({
      sourceRoot: workspaceRoot,
      stageRoot,
      ignoredTopLevelNames: new Set(options.policy.ignoredTopLevelNames ?? []),
      maxFiles: options.policy.maxWorkspaceFiles,
      maxBytes: options.policy.maxWorkspaceBytes
    });
    if (validationView) await applyPlanToStage(stageRoot, validationView.plan, validationView);

    const provider = options.provider ?? trustedHostPatchValidationProvider;
    const execution = await provider.execute({ stageRoot, policy: options.policy });
    validateProviderResult(provider, options.policy, execution);

    const evidence = {
      workspaceHash: copied.contentHash,
      workspaceManifestHash: copied.manifestHash,
      stagedFileCount: copied.files,
      stagedByteCount: copied.bytes,
      execution: execution.execution,
      ...(execution.dependencyMaterialization === undefined ? {} : { dependencyMaterialization: execution.dependencyMaterialization }),
      commands: execution.commands
    };
    const ok = execution.ok
        && execution.commands.length === options.policy.commands.length
        && execution.commands.every(command => command.code === 0 && !command.timedOut && !command.outputLimitExceeded);
    return { evidence, locationContext: { stageRoot, workspaceRoot }, result: { ok, validatorId: options.policy.id,
      executedChecks: ok ? executedCheckReceipts(execution.commands) : [] } };
  } finally {
    await rm(stageRoot, { recursive: true, force: true });
  }
}

export const trustedHostPatchValidationProvider: StructuredPatchValidationProvider = deepFreeze({
  id: TRUSTED_HOST_PATCH_VALIDATION_PROVIDER_ID,
  boundary: "trusted-host",
  approvalBinding: "trusted-host-process.v1",
  async execute(input: StructuredPatchValidationProviderInput): Promise<StructuredPatchValidationProviderResult> {
    const commands: StructuredPatchValidationCommandResult[] = [];
    for (let index = 0; index < input.policy.commands.length; index += 1) {
      const command = input.policy.commands[index];
      if (!command) throw new Error(`validation policy command missing at index ${index}`);
      const result = await runStructuredCommand({ stageRoot: input.stageRoot, command, index, policy: input.policy });
      trustedHostReceipts.add(result);
      commands.push(result);
      if (result.code !== 0 || result.timedOut || result.outputLimitExceeded) break;
    }
    return deepFreeze({
      ok: commands.length === input.policy.commands.length
        && commands.every(command => command.code === 0 && !command.timedOut && !command.outputLimitExceeded),
      execution: {
        providerId: TRUSTED_HOST_PATCH_VALIDATION_PROVIDER_ID,
        boundary: "trusted-host",
        backend: "node-child-process",
        verificationLevel: "local-process-executed"
      },
      commands
    });
  }
});

interface CopySnapshotOptions {
  readonly sourceRoot: string;
  readonly stageRoot: string;
  readonly ignoredTopLevelNames: ReadonlySet<string>;
  readonly maxFiles: number;
  readonly maxBytes: number;
}

async function copyWorkspaceSnapshot(options: CopySnapshotOptions): Promise<{ files: number; bytes: number; contentHash: `sha256:${string}`; manifestHash: string }> {
  let files = 0;
  let bytes = 0;
  const snapshotHash = createHash("sha256");
  const manifest: Array<{path:string;contentHash:string}> = [];
  const visit = async (sourceDirectory: string, stageDirectory: string, depth: number): Promise<void> => {
    const entries = await readdir(sourceDirectory, { withFileTypes: true });
    entries.sort((a, b) => compareCanonical(a.name, b.name));
    for (const entry of entries) {
      if (GLOBAL_IGNORES.includes(entry.name as (typeof GLOBAL_IGNORES)[number]) || (depth === 0 && options.ignoredTopLevelNames.has(entry.name))) continue;
      const sourcePath = join(sourceDirectory, entry.name);
      const stagePath = join(stageDirectory, entry.name);
      const info = await lstat(sourcePath);
      if (info.isSymbolicLink()) throw new Error(`validation staging refuses symbolic links: ${relative(options.sourceRoot, sourcePath)}`);
      if (info.isDirectory()) {
        await mkdir(stagePath, { mode: info.mode & 0o777 });
        await visit(sourcePath, stagePath, depth + 1);
        continue;
      }
      if (!info.isFile()) throw new Error(`validation staging refuses non-file entry: ${relative(options.sourceRoot, sourcePath)}`);
      files += 1;
      bytes += info.size;
      if (files > options.maxFiles) throw new Error(`validation workspace exceeds policy file limit: ${options.maxFiles}`);
      if (bytes > options.maxBytes) throw new Error(`validation workspace exceeds policy byte limit: ${options.maxBytes}`);
      await copyFile(sourcePath, stagePath);
      const fileHash = createHash("sha256");
      for await (const chunk of createReadStream(stagePath)) fileHash.update(chunk);
      const digest = fileHash.digest("hex"), name = normalizeRelative(relative(options.sourceRoot, sourcePath));
      snapshotHash.update(canonicalStringify({ path: name, hash: digest }));
      manifest.push({path:name,contentHash:`sha256:${digest}`});
    }
  };
  await visit(options.sourceRoot, options.stageRoot, 0);
  return { files, bytes, contentHash: `sha256:${snapshotHash.digest("hex")}`, manifestHash:compilerWorkspaceManifestHash(manifest) };
}

async function applyPlanToStage(stageRoot: string, plan: PatchTransactionPlan, view: WorkspacePatchValidationView): Promise<void> {
  for (const operation of plan.operations) {
    const target = resolveContained(stageRoot, operation.path, "patch path");
    if (operation.kind === "delete") {
      await rm(target, { force: true });
      continue;
    }
    const content = await view.readFile(operation.path);
    if (!content) throw new Error(`staged patch content is missing: ${operation.path}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, { flag: operation.kind === "create" ? "wx" : "w" });
  }
}

async function runStructuredCommand(input: {
  readonly stageRoot: string;
  readonly command: StructuredPatchValidationCommand;
  readonly index: number;
  readonly policy: StructuredPatchValidationPolicy;
}): Promise<StructuredPatchValidationCommandResult> {
  const cwdPath = resolveContained(input.stageRoot, input.command.cwd ?? ".", "validation cwd");
  const canonicalCwd = await realpath(cwdPath);
  assertContained(input.stageRoot, canonicalCwd, "validation cwd");
  const started = Date.now();

  return new Promise(resolveResult => {
    const child = spawn(input.command.executable, [...input.command.argv], {
      cwd: canonicalCwd,
      env: validationEnvironment(input.policy.environment),
      shell: false,
      windowsHide: true,
      ...processGroupSpawnOptions(),
      stdio: ["ignore", "pipe", "pipe"]
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let outputLimitExceeded = false;
    let spawnError: Error | undefined;
    let settled = false;

    const kill = (): void => killProcessGroup(child);
    const collect = (target: Buffer[], chunk: unknown, stream: "stdout" | "stderr"): void => {
      const bytes = Buffer.from(chunk as Uint8Array);
      if (stream === "stdout") stdoutBytes += bytes.length;
      else stderrBytes += bytes.length;
      const remaining = Math.max(0, input.policy.maxOutputBytes - totalBytes(target, stream === "stdout" ? stderr : stdout));
      if (remaining > 0) target.push(bytes.subarray(0, remaining));
      if (stdoutBytes + stderrBytes > input.policy.maxOutputBytes) {
        outputLimitExceeded = true;
        kill();
      }
    };
    child.stdout?.on("data", chunk => collect(stdout, chunk, "stdout"));
    child.stderr?.on("data", chunk => collect(stderr, chunk, "stderr"));
    child.on("error", error => {
      spawnError = error;
    });
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, input.policy.timeoutMs);

    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const stdoutText = Buffer.concat(stdout).toString("utf8");
      const stderrText = spawnError
        ? `${Buffer.concat(stderr).toString("utf8")}${Buffer.concat(stderr).length ? "\n" : ""}${spawnError.message}`
        : Buffer.concat(stderr).toString("utf8");
      resolveResult(deepFreeze({
        index: input.index,
        executable: input.command.executable,
        argv: [...input.command.argv],
        cwd: normalizeRelative(relative(input.stageRoot, canonicalCwd)) || ".",
        checkIds: [...(input.command.checkIds ?? [])],
        code,
        signal,
        timedOut,
        outputLimitExceeded,
        durationMs: Date.now() - started,
        stdout: stdoutText,
        stderr: stderrText,
        stdoutHash: hashText(stdoutText),
        stderrHash: hashText(stderrText)
      }));
    });
  });
}

export function validateStructuredPatchValidationPolicy(policy: StructuredPatchValidationPolicy): void {
  exactPolicyKeys(policy, ["schemaVersion", "id", "commands", "timeoutMs", "maxOutputBytes", "maxWorkspaceFiles", "maxWorkspaceBytes", "ignoredTopLevelNames", "environment"], "validation policy");
  if (policy.schemaVersion !== STRUCTURED_PATCH_VALIDATION_POLICY_SCHEMA) throw new Error(`unsupported patch validation policy schema: ${policy.schemaVersion}`);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(policy.id)) throw new Error("patch validation policy id is invalid");
  if (!Array.isArray(policy.commands) || policy.commands.length < 1 || policy.commands.length > 16) throw new Error("patch validation policy requires 1 through 16 commands");
  boundedInteger(policy.timeoutMs, "timeoutMs", 100, 15 * 60_000);
  boundedInteger(policy.maxOutputBytes, "maxOutputBytes", 1024, 16 * 1024 * 1024);
  boundedInteger(policy.maxWorkspaceFiles, "maxWorkspaceFiles", 1, 100_000);
  boundedInteger(policy.maxWorkspaceBytes, "maxWorkspaceBytes", 1, 4 * 1024 * 1024 * 1024);
  for (const [index, command] of policy.commands.entries()) {
    exactPolicyKeys(command, ["executable", "argv", "cwd", "checkIds"], `validation command ${index}`);
    if (typeof command.executable !== "string" || !command.executable || command.executable.includes("\u0000")) throw new Error(`validation command ${index} executable is invalid`);
    if (!Array.isArray(command.argv) || command.argv.length > 128 || command.argv.some((arg: unknown) => typeof arg !== "string" || arg.includes("\u0000") || arg.length > 4096)) {
      throw new Error(`validation command ${index} argv is invalid`);
    }
    if (command.cwd !== undefined && typeof command.cwd !== "string") throw new Error(`validation command ${index} cwd must be a string`);
    resolveContained("C:\\validation-root", command.cwd ?? ".", `validation command ${index} cwd`);
    const commandCheckIds: readonly PatchValidationCheckReceipt["checkId"][] = command.checkIds ?? [];
    if (!Array.isArray(commandCheckIds) || commandCheckIds.some(checkId => checkId !== "compiler" && checkId !== "typecheck" && checkId !== "tests")) {
      throw new Error(`validation command ${index} check ids are invalid`);
    }
  }
  const checkIds = policy.commands.flatMap(command => command.checkIds ?? []);
  if (new Set(checkIds).size !== checkIds.length) throw new Error("validation policy check ids must be unique");
  if (policy.ignoredTopLevelNames !== undefined && (!Array.isArray(policy.ignoredTopLevelNames) || policy.ignoredTopLevelNames.some(value =>
    typeof value !== "string" || !value || value === "." || value === ".." || /[\\/\u0000]/u.test(value)))) throw new Error("validation ignoredTopLevelNames must contain directory names");
  if (policy.environment !== undefined) {
    if (!policy.environment || typeof policy.environment !== "object" || Array.isArray(policy.environment)) throw new Error("validation environment must be an object");
    for (const [name, value] of Object.entries(policy.environment)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) || typeof value !== "string" || value.includes("\u0000")) throw new Error(`validation environment entry is invalid: ${name}`);
    }
  }
}

function exactPolicyKeys(value: unknown, allowed: readonly string[], label: string): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  const unexpected = Object.keys(value).filter(key => !allowed.includes(key));
  if (unexpected.length) throw new Error(`${label} has unexpected fields: ${unexpected.join(", ")}`);
}

function validateProviderResult(
  provider: StructuredPatchValidationProvider,
  policy: StructuredPatchValidationPolicy,
  result: StructuredPatchValidationProviderResult
): void {
  if (result.execution.providerId !== provider.id) throw new Error("patch validation provider evidence id does not match provider");
  if (result.execution.boundary !== provider.boundary) throw new Error("patch validation provider evidence boundary does not match provider");
  if (provider.boundary === "trusted-host" && result.execution.verificationLevel === "os-sandbox-executed") {
    throw new Error("trusted-host patch validation cannot report OS-sandbox execution");
  }
  if (provider.boundary === "os-sandbox" && result.execution.verificationLevel === "local-process-executed") {
    throw new Error("OS-sandbox patch validation cannot report trusted-host execution");
  }
  if (!Array.isArray(result.commands) || result.commands.length > 16) throw new Error("patch validation provider returned an invalid command result set");
  for (const [index, command] of result.commands.entries()) {
    const policyCommand = policy.commands[index];
    if (!policyCommand || command.index !== index
      || command.executable !== policyCommand.executable
      || canonicalStringify(command.argv) !== canonicalStringify(policyCommand.argv)
      || command.cwd !== (policyCommand.cwd ?? ".")
      || canonicalStringify(command.checkIds) !== canonicalStringify(policyCommand.checkIds ?? [])) {
      throw new Error("patch validation provider command evidence does not match policy");
    }
    const commandCheckIds: readonly PatchValidationCheckReceipt["checkId"][] = command.checkIds;
    if (!Array.isArray(commandCheckIds) || commandCheckIds.some(checkId => checkId !== "compiler" && checkId !== "typecheck" && checkId !== "tests")) {
      throw new Error("patch validation provider returned invalid command check ids");
    }
  }
}

function executedCheckReceipts(commands: readonly StructuredPatchValidationCommandResult[]): PatchValidationCheckReceipt[] {
  return commands.flatMap(command => command.checkIds.map(checkId => ({
    checkId,
    commandIndex: command.index,
    commandEvidenceHash: hashPatchContent(canonicalStringify(command))
  })));
}

function validationEnvironment(extra: Readonly<Record<string, string>> | undefined): NodeJS.ProcessEnv {
  const inheritedNames = process.platform === "win32"
    ? ["PATH", "Path", "PATHEXT", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA"]
    : ["PATH", "HOME", "TMPDIR"];
  const env: NodeJS.ProcessEnv = {};
  for (const name of inheritedNames) if (process.env[name] !== undefined) env[name] = process.env[name];
  for (const [name, value] of Object.entries(extra ?? {})) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || value.includes("\u0000")) throw new Error(`validation environment entry is invalid: ${name}`);
    env[name] = value;
  }
  return env;
}

function resolveContained(root: string, relativePath: string, label: string): string {
  if (!relativePath || relativePath.includes("\u0000") || isAbsolute(relativePath)) throw new Error(`${label} must be workspace relative`);
  const target = resolve(root, relativePath);
  assertContained(root, target, label);
  return target;
}

function assertContained(root: string, target: string, label: string): void {
  const rel = relative(resolve(root), resolve(target));
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error(`${label} escapes staged workspace`);
}

function boundedInteger(value: number, label: string, min: number, max: number): void {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`patch validation ${label} must be an integer from ${min} through ${max}`);
}

function totalBytes(primary: readonly Buffer[], secondary: readonly Buffer[]): number {
  return primary.reduce((sum, item) => sum + item.length, 0) + secondary.reduce((sum, item) => sum + item.length, 0);
}

function normalizeRelative(value: string): string {
  return value.split(sep).join("/");
}

function hashText(value: string): `sha256:${string}` {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function compareCanonical(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}
