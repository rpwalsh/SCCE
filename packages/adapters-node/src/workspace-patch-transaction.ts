// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { constants } from "node:fs";
import {
  copyFile,
  link,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rename,
  rmdir,
  rm,
  unlink
} from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import {
  createPatchMutationReceipt,
  createPatchTransactionReceipt,
  createPatchValidationReceipt,
  hashPatchContent,
  verifyPatchTransactionPlan,
  type PatchContentHash,
  type PatchMutationReceipt,
  type PatchTransactionPlan,
  type PatchTransactionReceipt,
  type PatchValidationCheckReceipt,
  type PatchValidationReceipt,
  type StructuredPatchOperation
} from "@scce/kernel";

export type WorkspacePatchErrorCode =
  | "INVALID_PLAN"
  | "WORKSPACE_ESCAPE"
  | "SYMLINK_REFUSED"
  | "INVALID_TARGET"
  | "ASSERTION_FILE_PROTECTED"
  | "DRIFT_DETECTED"
  | "VALIDATION_FAILED"
  | "COMMIT_FAILED"
  | "ROLLBACK_FAILED";

export interface WorkspacePatchValidationView {
  readonly plan: PatchTransactionPlan;
  readFile(path: string): Promise<Uint8Array | undefined>;
  readText(path: string): Promise<string | undefined>;
}

export interface WorkspacePatchValidationResult {
  readonly ok: boolean;
  readonly validatorId: string;
  readonly evidence: unknown;
  readonly executedChecks?: readonly PatchValidationCheckReceipt[];
}

export interface WorkspacePatchRollbackReport {
  readonly attemptedPaths: readonly string[];
  readonly restoredPaths: readonly string[];
  readonly failures: readonly { readonly path: string; readonly message: string }[];
}

export class WorkspacePatchTransactionError extends Error {
  readonly code: WorkspacePatchErrorCode;
  readonly planHash?: PatchContentHash;
  readonly rollback: WorkspacePatchRollbackReport;
  /** Exact failed validation result, retained so cognition can replan from an observed outcome. */
  readonly validation?: WorkspacePatchValidationResult;

  constructor(input: {
    code: WorkspacePatchErrorCode;
    message: string;
    planHash?: PatchContentHash;
    cause?: unknown;
    rollback?: WorkspacePatchRollbackReport;
    validation?: WorkspacePatchValidationResult;
  }) {
    super(input.message, input.cause === undefined ? undefined : { cause: input.cause });
    this.name = "WorkspacePatchTransactionError";
    this.code = input.code;
    this.planHash = input.planHash;
    this.rollback = deepFreeze(input.rollback ?? { attemptedPaths: [], restoredPaths: [], failures: [] });
    this.validation = input.validation;
  }
}

/**
 * Crash journal: written (and fsynced) before the first mutation and
 * updated after each applied operation, deleted on commit or completed
 * rollback. If the process dies mid-transaction, the journal plus the
 * per-file backups it names are enough to roll the workspace back --
 * `recoverWorkspacePatchJournal` is that path. Without it a crash left a
 * half-applied plan with anonymous backup siblings and no record of what
 * had already changed.
 *
 * Two crash windows are closed by construction:
 * - Every journal write is atomic: temp file + fsync + rename + directory
 *   fsync. A crash mid-write leaves the PREVIOUS complete journal, never
 *   a truncated only copy.
 * - The intended operation is journaled (`pending`, with its backup and
 *   stage paths) BEFORE it is applied, and cleared only after the applied
 *   record is durable. A crash between mutation and journal update leaves
 *   a pending entry recovery knows how to undo from on-disk state.
 */
export interface WorkspacePatchJournalEntry {
  readonly index: number;
  readonly kind: StructuredPatchOperation["kind"];
  readonly path: string;
  readonly targetPath: string;
  readonly backupPath: string;
  readonly beforeContentHash: PatchContentHash | null;
  readonly afterContentHash: PatchContentHash | null;
}

export interface WorkspacePatchJournal {
  readonly schema: "scce.workspace_patch_journal.v1";
  readonly planHash: PatchContentHash;
  readonly applied: readonly WorkspacePatchJournalEntry[];
  /** The operation journaled as intent before its mutation, or null. */
  readonly pending: WorkspacePatchJournalEntry | null;
}

export function workspacePatchJournalPath(workspaceRoot: string, planHash: PatchContentHash): string {
  return join(workspaceRoot, `.scce-patch-journal-${planHash.slice(7, 23)}.json`);
}

function journalEntryOf(item: AppliedOperation): WorkspacePatchJournalEntry {
  return {
    index: item.prepared.index,
    kind: item.prepared.operation.kind,
    path: item.prepared.operation.path,
    targetPath: item.prepared.targetPath,
    backupPath: item.prepared.backupPath,
    beforeContentHash: item.prepared.operation.beforeContentHash,
    afterContentHash: item.prepared.operation.afterContentHash
  };
}

async function writePatchJournal(root: string, planHash: PatchContentHash, applied: readonly AppliedOperation[], pending?: AppliedOperation): Promise<void> {
  const journal: WorkspacePatchJournal = {
    schema: "scce.workspace_patch_journal.v1",
    planHash,
    applied: applied.map(journalEntryOf),
    pending: pending ? journalEntryOf(pending) : null
  };
  const journalPath = workspacePatchJournalPath(root, planHash);
  const tempPath = `${journalPath}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
  const handle = await open(tempPath, "w", 0o600);
  try {
    await handle.writeFile(`${JSON.stringify(journal)}\n`, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(tempPath, journalPath);
  // Fsync the directory so the rename itself is durable, not just the bytes.
  const directory = await open(root, "r");
  try {
    await directory.sync();
  } finally {
    await directory.close();
  }
}

/**
 * Roll back a crashed patch transaction from its journal. Returns the
 * rollback report, or undefined when no journal for this plan exists.
 * The journal is removed only when rollback fully succeeds, so a failed
 * recovery can be retried/inspected rather than silently forgotten.
 */
export async function recoverWorkspacePatchJournal(input: {
  workspaceRoot: string;
  planHash: PatchContentHash;
}): Promise<WorkspacePatchRollbackReport | undefined> {
  const root = await canonicalWorkspaceRoot(input.workspaceRoot, input.planHash);
  const journalPath = workspacePatchJournalPath(root, input.planHash);
  let journal: WorkspacePatchJournal;
  try {
    journal = JSON.parse(await readFile(journalPath, "utf8")) as WorkspacePatchJournal;
  } catch (cause) {
    if (isMissing(cause)) return undefined;
    throw cause;
  }
  if (journal.schema !== "scce.workspace_patch_journal.v1" || journal.planHash !== input.planHash) {
    fail("INVALID_PLAN", "patch journal does not match the requested plan", input.planHash);
  }
  const applied: AppliedOperation[] = journal.applied.map(row => ({
    prepared: {
      index: row.index,
      operation: (row.kind === "create"
        ? { kind: "create", path: row.path, beforeContentHash: null, afterContentHash: row.afterContentHash!, content: "" }
        : row.kind === "replace"
          ? { kind: "replace", path: row.path, beforeContentHash: row.beforeContentHash!, afterContentHash: row.afterContentHash!, content: "" }
          : { kind: "delete", path: row.path, beforeContentHash: row.beforeContentHash!, afterContentHash: null }) as StructuredPatchOperation,
      targetPath: row.targetPath,
      backupPath: row.backupPath
    },
    receipt: undefined as unknown as PatchMutationReceipt
  }));
  // The pending (intent) operation is undone first: it is the most recent
  // mutation, and whether it actually landed is decided from on-disk state.
  const pendingOutcome = journal.pending ? await rollbackPendingOperation(journal.pending, input.planHash) : undefined;
  const appliedReport = await rollbackApplied(applied, input.planHash);
  const report: WorkspacePatchRollbackReport = deepFreeze({
    attemptedPaths: [...(pendingOutcome ? [journal.pending!.path] : []), ...appliedReport.attemptedPaths],
    restoredPaths: [...(pendingOutcome?.restored ? [journal.pending!.path] : []), ...appliedReport.restoredPaths],
    failures: [...(pendingOutcome?.failure ? [{ path: journal.pending!.path, message: pendingOutcome.failure }] : []), ...appliedReport.failures]
  });
  if (!report.failures.length) await rm(journalPath, { force: true });
  return report;
}

/**
 * Undo a journaled intent whose applied record never landed. The mutation
 * may be fully applied, partially applied (backup taken, target not yet
 * swapped), or not started -- each state is recognized from the target and
 * backup contents, and anything unrecognized is a failure, never a guess.
 */
async function rollbackPendingOperation(row: WorkspacePatchJournalEntry, planHash: PatchContentHash): Promise<{ restored: boolean; failure?: string }> {
  try {
    const targetExists = await pathExists(row.targetPath);
    const backupExists = await pathExists(row.backupPath);
    const targetHash = targetExists ? hashPatchContent(await readFile(row.targetPath)) : undefined;
    if (row.kind === "create") {
      if (!targetExists) return { restored: false };
      if (targetHash !== row.afterContentHash) return { restored: false, failure: `pending create target content is not the staged content: ${row.path}` };
      await unlink(row.targetPath);
      return { restored: true };
    }
    if (row.kind === "replace") {
      if (!backupExists) {
        // Backup is the first apply step: without it the target was never touched.
        return targetHash === row.beforeContentHash ? { restored: false } : { restored: false, failure: `pending replace has no backup and unexpected target content: ${row.path}` };
      }
      if (targetHash === row.afterContentHash) {
        await rename(row.backupPath, row.targetPath);
        return { restored: true };
      }
      if (targetHash === row.beforeContentHash) {
        // Backup taken, swap never happened: the workspace is already at the
        // before state; remove the orphaned backup sibling.
        await unlink(row.backupPath);
        return { restored: true };
      }
      return { restored: false, failure: `pending replace target matches neither before nor after content: ${row.path}` };
    }
    // delete: the backup IS the moved target.
    if (!backupExists) {
      return targetHash === row.beforeContentHash ? { restored: false } : { restored: false, failure: `pending delete has no backup and unexpected target state: ${row.path}` };
    }
    if (targetExists) return { restored: false, failure: `pending delete has both target and backup present: ${row.path}` };
    await link(row.backupPath, row.targetPath);
    await unlink(row.backupPath);
    return { restored: true };
  } catch (cause) {
    return { restored: false, failure: errorMessage(cause) };
  }
}

export interface WorkspacePatchTransactionOptions {
  readonly workspaceRoot: string;
  readonly plan: PatchTransactionPlan;
  readonly validate?: (view: WorkspacePatchValidationView) => WorkspacePatchValidationResult | Promise<WorkspacePatchValidationResult>;
  /** Test-only deterministic failure seam. Production callers should omit it. */
  readonly testFailpoint?: (event: { readonly phase: "beforeApply" | "afterMutation" | "afterApply"; readonly operationIndex: number; readonly path: string }) => void | Promise<void>;
}

interface PreparedOperation {
  readonly index: number;
  readonly operation: StructuredPatchOperation;
  readonly targetPath: string;
  readonly backupPath: string;
  stagePath?: string;
}

interface AppliedOperation {
  readonly prepared: PreparedOperation;
  readonly receipt: PatchMutationReceipt;
}

/**
 * Applies a deterministic patch plan inside one canonical workspace root.
 *
 * Each create/delete/replace changes its target path atomically. Node does not
 * expose a portable multi-file rename transaction, so transaction scope is the
 * explicitly reported set of per-file mutations plus verified reverse-order
 * rollback if a later mutation fails.
 */
export async function executeWorkspacePatchTransaction(options: WorkspacePatchTransactionOptions): Promise<PatchTransactionReceipt> {
  try {
    verifyPatchTransactionPlan(options.plan);
  } catch (cause) {
    throw new WorkspacePatchTransactionError({ code: "INVALID_PLAN", message: errorMessage(cause), cause });
  }

  const root = await canonicalWorkspaceRoot(options.workspaceRoot, options.plan.planHash);
  const prepared: PreparedOperation[] = [];
  const applied: AppliedOperation[] = [];
  const createdDirectories: string[] = [];
  let stageRoot: string | undefined;
  let validationReceipt: PatchValidationReceipt | undefined;
  // The operation whose intent is journaled but whose applied record has not
  // landed; the catch path undoes it with the same state-tolerant logic the
  // crash-recovery path uses.
  let currentPending: PreparedOperation | undefined;

  try {
    stageRoot = await mkdtemp(join(tmpdir(), "scce-patch-stage-"));
    for (let index = 0; index < options.plan.operations.length; index += 1) {
      const operation = options.plan.operations[index];
      if (!operation) throw new Error(`missing operation at index ${index}`);
      if (operation.kind !== "create" && isAssertionFile(operation.path)) {
        fail("ASSERTION_FILE_PROTECTED", `existing assertion file is immutable in a patch transaction: ${operation.path}`, options.plan.planHash);
      }
      const targetPath = await resolveSecureTarget(root, operation.path, operation.kind === "create", options.plan.planHash);
      await assertBaseState(targetPath, operation, options.plan.planHash);
      const entry: PreparedOperation = {
        index,
        operation,
        targetPath,
        backupPath: temporarySibling(targetPath, options.plan.planHash, index, "backup")
      };
      if (operation.kind !== "delete") {
        // A create target may have a new parent directory. Keep its staged
        // bytes outside the workspace until commit so validation remains
        // observational and a failed validation leaves the workspace alone.
        entry.stagePath = operation.kind === "create"
          ? join(stageRoot, `${index}.stage`)
          : temporarySibling(targetPath, options.plan.planHash, index, "stage");
        const originalMode = operation.kind === "replace" ? (await lstat(targetPath)).mode & 0o777 : 0o600;
        await writeExclusiveSynced(entry.stagePath, operation.content, originalMode);
        const stagedHash = hashPatchContent(await readFile(entry.stagePath));
        if (stagedHash !== operation.afterContentHash) {
          fail("COMMIT_FAILED", `staged content hash mismatch for ${operation.path}`, options.plan.planHash);
        }
      }
      prepared.push(entry);
    }

    if (options.validate) {
      const result = await options.validate(createValidationView(root, options.plan, prepared));
      if (!result.ok) {
        throw new WorkspacePatchTransactionError({
          code: "VALIDATION_FAILED",
          message: `targeted validation failed: ${result.validatorId}`,
          planHash: options.plan.planHash,
          validation: result
        });
      }
      validationReceipt = createPatchValidationReceipt({
        validatorId: result.validatorId,
        evidence: result.evidence,
        ...(result.executedChecks === undefined ? {} : { executedChecks: result.executedChecks })
      });
    }

    // Recheck the whole compare-and-set immediately before the first mutation.
    for (const entry of prepared) {
      await resolveSecureTarget(root, entry.operation.path, entry.operation.kind === "create", options.plan.planHash);
      await assertBaseState(entry.targetPath, entry.operation, options.plan.planHash);
    }

    await writePatchJournal(root, options.plan.planHash, applied);
    for (const entry of prepared) {
      // A per-operation check narrows the race window after earlier operations.
      await resolveSecureTarget(root, entry.operation.path, entry.operation.kind === "create", options.plan.planHash);
      await assertBaseState(entry.targetPath, entry.operation, options.plan.planHash);
      await options.testFailpoint?.({ phase: "beforeApply", operationIndex: entry.index, path: entry.operation.path });
      const pendingRecord: AppliedOperation = { prepared: entry, receipt: undefined as unknown as PatchMutationReceipt };
      // Intent first: the operation, with its backup/stage paths, is durable
      // in the journal BEFORE the mutation it describes.
      currentPending = entry;
      await writePatchJournal(root, options.plan.planHash, applied, pendingRecord);
      await applyPrepared(entry, options.plan.planHash, root, createdDirectories);
      const receipt = createPatchMutationReceipt({
        planHash: options.plan.planHash,
        operationIndex: entry.index,
        operation: entry.operation,
        beforeContentHash: entry.operation.beforeContentHash,
        afterContentHash: entry.operation.afterContentHash
      });
      applied.push({ prepared: entry, receipt });
      // The crash window this seam names: mutation done, journal update not
      // yet written. A kill here leaves the pending intent for recovery.
      await options.testFailpoint?.({ phase: "afterMutation", operationIndex: entry.index, path: entry.operation.path });
      await writePatchJournal(root, options.plan.planHash, applied);
      currentPending = undefined;
      await options.testFailpoint?.({ phase: "afterApply", operationIndex: entry.index, path: entry.operation.path });
    }

    await verifyCommitted(applied, options.plan.planHash);
    const receipt = createPatchTransactionReceipt({
      planHash: options.plan.planHash,
      validation: validationReceipt,
      mutations: applied.map(item => item.receipt)
    });
    await cleanupPrepared(prepared, stageRoot);
    await rm(workspacePatchJournalPath(root, options.plan.planHash), { force: true });
    return receipt;
  } catch (cause) {
    const appliedRollback = await rollbackApplied(applied, options.plan.planHash);
    // The in-flight operation (intent journaled, applied record not landed)
    // is undone with the same state-tolerant logic as crash recovery. Note
    // an entry whose mutation completed IS in `applied` already; the
    // pending entry covers a mutation that stopped mid-apply.
    const pendingOutcome = currentPending && !applied.some(item => item.prepared === currentPending)
      ? await rollbackPendingOperation(journalEntryOf({ prepared: currentPending, receipt: undefined as unknown as PatchMutationReceipt }), options.plan.planHash)
      : undefined;
    const rollback: WorkspacePatchRollbackReport = deepFreeze({
      attemptedPaths: [...(pendingOutcome ? [currentPending!.operation.path] : []), ...appliedRollback.attemptedPaths],
      restoredPaths: [...(pendingOutcome?.restored ? [currentPending!.operation.path] : []), ...appliedRollback.restoredPaths],
      failures: [...(pendingOutcome?.failure ? [{ path: currentPending!.operation.path, message: pendingOutcome.failure }] : []), ...appliedRollback.failures]
    });
    if (!rollback.failures.length) await rm(workspacePatchJournalPath(root, options.plan.planHash), { force: true }).catch(() => undefined);
    await cleanupCreatedDirectories(createdDirectories);
    await cleanupPrepared(prepared, stageRoot);
    const originalCode = cause instanceof WorkspacePatchTransactionError ? cause.code : "COMMIT_FAILED";
    const code = rollback.failures.length > 0 ? "ROLLBACK_FAILED" : originalCode;
    throw new WorkspacePatchTransactionError({
      code,
      message: rollback.failures.length > 0
        ? `patch transaction failed and rollback was incomplete: ${errorMessage(cause)}`
        : errorMessage(cause),
      planHash: options.plan.planHash,
      cause,
      rollback,
      ...(cause instanceof WorkspacePatchTransactionError && cause.validation ? { validation: cause.validation } : {})
    });
  }
}

async function applyPrepared(
  entry: PreparedOperation,
  planHash: PatchContentHash,
  root: string,
  createdDirectories: string[]
): Promise<void> {
  const { operation, targetPath, backupPath } = entry;
  if (operation.kind === "create") {
    const stagePath = requiredStage(entry);
    await ensureParentDirectories(root, targetPath, planHash, createdDirectories);
    try {
      await link(stagePath, targetPath); // exclusive: refuses a concurrent create
    } catch (cause) {
      if (isCrossDevice(cause)) {
        try {
          await copyFile(stagePath, targetPath, constants.COPYFILE_EXCL);
        } catch (fallbackCause) {
          fail("DRIFT_DETECTED", `create target could not be materialized: ${operation.path}`, planHash, fallbackCause);
        }
      } else {
        fail("DRIFT_DETECTED", `create target appeared before commit: ${operation.path}`, planHash, cause);
      }
    }
    // Keep staged bytes until the transaction either commits or rolls back.
    // That leaves no fallible async step between the target mutation and
    // recording it in the applied set, including the cross-device copy path.
    return;
  }

  if (operation.kind === "replace") {
    await copyFile(targetPath, backupPath, constants.COPYFILE_EXCL);
    const backupHash = hashPatchContent(await readFile(backupPath));
    if (backupHash !== operation.beforeContentHash) fail("DRIFT_DETECTED", `base drifted while backing up ${operation.path}`, planHash);
    await assertBaseState(targetPath, operation, planHash);
    await rename(requiredStage(entry), targetPath); // atomic replacement of this path
    entry.stagePath = undefined;
    return;
  }

  await rename(targetPath, backupPath); // atomic removal of this path
}

async function rollbackApplied(applied: readonly AppliedOperation[], planHash: PatchContentHash): Promise<WorkspacePatchRollbackReport> {
  const attemptedPaths: string[] = [];
  const restoredPaths: string[] = [];
  const failures: Array<{ path: string; message: string }> = [];
  for (const item of [...applied].reverse()) {
    const { prepared } = item;
    const { operation, targetPath, backupPath } = prepared;
    attemptedPaths.push(operation.path);
    try {
      if (operation.kind === "create") {
        await assertCurrentHash(targetPath, operation.afterContentHash, operation.path, planHash);
        await unlink(targetPath);
      } else if (operation.kind === "replace") {
        await assertCurrentHash(targetPath, operation.afterContentHash, operation.path, planHash);
        await rename(backupPath, targetPath);
        await assertCurrentHash(targetPath, operation.beforeContentHash, operation.path, planHash);
      } else {
        if (await pathExists(targetPath)) fail("ROLLBACK_FAILED", `delete rollback target is occupied: ${operation.path}`, planHash);
        await link(backupPath, targetPath);
        await unlink(backupPath);
        await assertCurrentHash(targetPath, operation.beforeContentHash, operation.path, planHash);
      }
      restoredPaths.push(operation.path);
    } catch (cause) {
      failures.push({ path: operation.path, message: errorMessage(cause) });
    }
  }
  return deepFreeze({ attemptedPaths, restoredPaths, failures });
}

async function verifyCommitted(applied: readonly AppliedOperation[], planHash: PatchContentHash): Promise<void> {
  for (const { prepared } of applied) {
    const { operation, targetPath } = prepared;
    if (operation.kind === "delete") {
      if (await pathExists(targetPath)) fail("COMMIT_FAILED", `deleted path still exists: ${operation.path}`, planHash);
    } else {
      await assertCurrentHash(targetPath, operation.afterContentHash, operation.path, planHash);
    }
  }
}

async function assertBaseState(targetPath: string, operation: StructuredPatchOperation, planHash: PatchContentHash): Promise<void> {
  if (operation.kind === "create") {
    if (await pathExists(targetPath)) fail("DRIFT_DETECTED", `create target already exists: ${operation.path}`, planHash);
    return;
  }
  await assertCurrentHash(targetPath, operation.beforeContentHash, operation.path, planHash);
}

async function assertCurrentHash(targetPath: string, expected: PatchContentHash, displayPath: string, planHash: PatchContentHash): Promise<void> {
  let stat;
  try {
    stat = await lstat(targetPath);
  } catch (cause) {
    fail("DRIFT_DETECTED", `expected file is missing: ${displayPath}`, planHash, cause);
  }
  if (stat.isSymbolicLink()) fail("SYMLINK_REFUSED", `symbolic-link target refused: ${displayPath}`, planHash);
  if (!stat.isFile()) fail("INVALID_TARGET", `patch target is not a regular file: ${displayPath}`, planHash);
  const actual = hashPatchContent(await readFile(targetPath));
  if (actual !== expected) fail("DRIFT_DETECTED", `content drift detected for ${displayPath}: expected ${expected}, found ${actual}`, planHash);
}

async function canonicalWorkspaceRoot(input: string, planHash: PatchContentHash): Promise<string> {
  let root: string;
  try {
    root = await realpath(resolve(input));
  } catch (cause) {
    fail("INVALID_TARGET", `workspace root cannot be resolved: ${input}`, planHash, cause);
  }
  const stat = await lstat(root);
  if (!stat.isDirectory()) fail("INVALID_TARGET", `workspace root is not a directory: ${root}`, planHash);
  return root;
}

async function resolveSecureTarget(root: string, workspacePath: string, allowMissingTarget: boolean, planHash: PatchContentHash): Promise<string> {
  const target = resolve(root, ...workspacePath.split("/"));
  const relativeTarget = relative(root, target);
  if (!relativeTarget || relativeTarget.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || relativeTarget === ".." || isAbsolute(relativeTarget)) {
    fail("WORKSPACE_ESCAPE", `patch path escapes the workspace: ${workspacePath}`, planHash);
  }

  const parts = workspacePath.split("/");
  let cursor = root;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (!part) fail("WORKSPACE_ESCAPE", `unsafe patch path: ${workspacePath}`, planHash);
    cursor = join(cursor, part);
    const targetSegment = index === parts.length - 1;
    try {
      const stat = await lstat(cursor);
      if (stat.isSymbolicLink()) fail("SYMLINK_REFUSED", `symbolic-link path segment refused: ${workspacePath}`, planHash);
      if (!targetSegment && !stat.isDirectory()) fail("INVALID_TARGET", `patch parent is not a directory: ${workspacePath}`, planHash);
    } catch (cause) {
      if (isMissing(cause) && allowMissingTarget) break;
      if (cause instanceof WorkspacePatchTransactionError) throw cause;
      fail("INVALID_TARGET", `patch path cannot be resolved: ${workspacePath}`, planHash, cause);
    }
  }

  let canonicalParent: string;
  try {
    canonicalParent = await realpath(dirname(target));
  } catch (cause) {
    if (allowMissingTarget && isMissing(cause)) return target;
    throw cause;
  }
  const parentRelative = relative(root, canonicalParent);
  if (parentRelative === ".." || parentRelative.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(parentRelative)) {
    fail("WORKSPACE_ESCAPE", `resolved patch parent escapes the workspace: ${workspacePath}`, planHash);
  }
  return target;
}

function createValidationView(root: string, plan: PatchTransactionPlan, prepared: readonly PreparedOperation[]): WorkspacePatchValidationView {
  const byPath = new Map(prepared.map(item => [item.operation.path, item]));
  const read = async (workspacePath: string): Promise<Uint8Array | undefined> => {
    const staged = byPath.get(workspacePath);
    if (staged?.operation.kind === "delete") return undefined;
    if (staged?.stagePath) return new Uint8Array(await readFile(staged.stagePath));
    const target = await resolveSecureTarget(root, workspacePath, false, plan.planHash);
    const stat = await lstat(target);
    if (!stat.isFile() || stat.isSymbolicLink()) fail("INVALID_TARGET", `validation read refused: ${workspacePath}`, plan.planHash);
    return new Uint8Array(await readFile(target));
  };
  return deepFreeze({
    plan,
    readFile: read,
    async readText(path: string) {
      const bytes = await read(path);
      return bytes === undefined ? undefined : Buffer.from(bytes).toString("utf8");
    }
  });
}

async function writeExclusiveSynced(filePath: string, content: string, mode: number): Promise<void> {
  const handle = await open(filePath, "wx", mode);
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function cleanupPrepared(prepared: readonly PreparedOperation[], stageRoot?: string): Promise<void> {
  await Promise.all(prepared.flatMap(item => [item.stagePath, item.backupPath]
    .filter((value): value is string => Boolean(value))
    .map(value => rm(value, { force: true }).catch(() => undefined))));
  if (stageRoot) await rm(stageRoot, { recursive: true, force: true }).catch(() => undefined);
}

/** Creates only lexical, workspace-contained parents and records them for a
 * reverse-order rollback if a later file operation fails. Existing segments
 * are rechecked so a symlink can never become an authority boundary. */
async function ensureParentDirectories(
  root: string,
  targetPath: string,
  planHash: PatchContentHash,
  createdDirectories: string[]
): Promise<void> {
  const parent = dirname(targetPath);
  const relativeParent = relative(root, parent);
  if (!relativeParent || relativeParent === ".") return;
  if (relativeParent.startsWith("..") || isAbsolute(relativeParent)) {
    fail("WORKSPACE_ESCAPE", `patch parent escapes the workspace: ${relativeParent}`, planHash);
  }
  let cursor = root;
  for (const part of relativeParent.split(/[\\/]/u)) {
    if (!part) continue;
    cursor = join(cursor, part);
    try {
      const info = await lstat(cursor);
      if (info.isSymbolicLink()) fail("SYMLINK_REFUSED", `symbolic-link patch parent refused: ${relative(root, cursor)}`, planHash);
      if (!info.isDirectory()) fail("INVALID_TARGET", `patch parent is not a directory: ${relative(root, cursor)}`, planHash);
    } catch (cause) {
      if (!isMissing(cause)) throw cause;
      await mkdir(cursor);
      createdDirectories.push(cursor);
    }
  }
}

async function cleanupCreatedDirectories(createdDirectories: readonly string[]): Promise<void> {
  for (const directory of [...createdDirectories].reverse()) {
    await rmdir(directory).catch(() => undefined);
  }
}

function temporarySibling(targetPath: string, planHash: PatchContentHash, index: number, suffix: "stage" | "backup"): string {
  const token = randomBytes(12).toString("hex");
  return join(dirname(targetPath), `.${basename(targetPath)}.scce-${planHash.slice(7, 19)}-${index}-${token}.${suffix}`);
}

function requiredStage(entry: PreparedOperation): string {
  if (!entry.stagePath) throw new Error(`missing staged content for ${entry.operation.path}`);
  return entry.stagePath;
}

function isAssertionFile(path: string): boolean {
  return /(^|\/)(?:__tests__|tests?|spec)(?:\/|$)/i.test(path) || /\.(?:test|spec)\.[^/]+$/i.test(path);
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (cause) {
    if (isMissing(cause)) return false;
    throw cause;
  }
}

function isMissing(cause: unknown): boolean {
  return typeof cause === "object" && cause !== null && "code" in cause && (cause as { code?: string }).code === "ENOENT";
}

function isCrossDevice(cause: unknown): boolean {
  return typeof cause === "object" && cause !== null && "code" in cause && (cause as { code?: string }).code === "EXDEV";
}

function fail(code: WorkspacePatchErrorCode, message: string, planHash?: PatchContentHash, cause?: unknown): never {
  throw new WorkspacePatchTransactionError({ code, message, planHash, cause });
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as Record<string, unknown>)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}
