// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Activation-on-core (lean-brain program, step S7).
 *
 * The per-trainer finalization path (source-brain-build.ts) can only activate
 * a brain whose training reports were saved at training time: it revalidates
 * the reports against the persisted artifacts. A brain trained by a driver
 * that discarded its reports (the exercise-brain driver did exactly that) can
 * therefore never activate, even though every artifact the reports described
 * is durably present.
 *
 * This module is the registry-driven alternative. It validates the brain
 * itself, in the layers the W1 classification registry declares to be brain
 * identity:
 * - canonical: source identity and content bindings (sources,
 *   source_versions, blobs, the single label dictionary);
 * - semantic: the learned model (language_profiles, language_patterns,
 *   ngram_models) and that every semantic row resolves to canonical
 *   identity by value (profile ids, source version ids, content hashes).
 * Cache tables are materialized folds and operational tables are runtime
 * state: activation deliberately does not validate them, and their absence
 * or staleness cannot block activation.
 *
 * Identity is content-derived throughout (source version ids are content
 * hashes; the cohort digest is over content bindings), so the manifest a
 * core activation produces is merge-stable: no machine-local surrogate id
 * is load-bearing in it.
 */
import {
  canonicalStringify,
  compileBrainReplayManifest,
  createHasher,
  createLanguageIdentityRuntime,
  toJsonValue,
  validateBrainManifestContract,
  validationDisposition,
  type BrainLifecycleRecord,
  type BrainManifestContract,
  type BrainValidationCheck,
  type BrainValidationReport,
  type InformationLabel
} from "@scce/kernel";
import type { PostgresStorageAdapter } from "./postgres.js";
import {
  POSTGRES_TABLE_CLASSIFICATION,
  brainIdentityTables
} from "./postgres-table-classification.js";
import { sanitizeSourceBrainBuildConfiguration, type SourceBrainBuildResult } from "./source-brain-build.js";

export interface BrainCoreSnapshot {
  /** Row counts for every canonical + semantic table, keyed by table name. */
  tableCounts: Record<string, number>;
  sourceVersions: Array<{ sourceVersionId: string; contentHash: string; byteLength: number }>;
  profileIds: string[];
  profileSourceVersionIds: string[];
  ngramModelIds: string[];
  checks: BrainValidationCheck[];
}

interface CountRow { n: string | number }
interface IdRow { id: string }

function normalizeContentHash(value: string): string { return value.replace(/^sha256_/iu, "").toLowerCase(); }
function compare(left: string, right: string): number { return left < right ? -1 : left > right ? 1 : 0; }

async function count(storage: PostgresStorageAdapter, sql: string, params: unknown[] = []): Promise<number> {
  const rows = await storage.query<CountRow>(sql, params);
  return Number(rows[0]?.n ?? 0);
}

/**
 * Read and validate the canonical + semantic layers of the brain in
 * `storage`, driven by the classification registry. Purely a read: it
 * writes nothing and never touches cache or operational tables.
 */
export async function inspectBrainCore(storage: PostgresStorageAdapter): Promise<BrainCoreSnapshot> {
  const checks: BrainValidationCheck[] = [];
  const tableCounts: Record<string, number> = {};
  for (const table of brainIdentityTables()) {
    tableCounts[table] = await count(storage, `SELECT count(*)::bigint AS n FROM ${storage.table(table)}`);
  }
  const skippedCache = Object.entries(POSTGRES_TABLE_CLASSIFICATION)
    .filter(([, entry]) => entry.class === "cache" || entry.class === "operational")
    .map(([table]) => table).sort(compare);
  checks.push({
    id: "core.registry_scope", passed: true, severity: "error",
    message: "activation validated canonical + semantic layers only; cache folds and operational state are excluded by the classification registry",
    details: toJsonValue({ validatedTables: brainIdentityTables(), excludedTables: skippedCache, tableCounts })
  });

  // -- canonical layer ------------------------------------------------------
  const sourceVersions = (await storage.query<{ id: string; content_hash: string; byte_length: string | number }>(
    `SELECT id, content_hash, byte_length FROM ${storage.table("source_versions")} ORDER BY id`
  )).map(row => ({ sourceVersionId: String(row.id), contentHash: normalizeContentHash(String(row.content_hash)), byteLength: Number(row.byte_length) }));
  checks.push({
    id: "core.canonical.sources_present",
    passed: (tableCounts.sources ?? 0) > 0 && sourceVersions.length > 0,
    severity: "error",
    message: "the brain has durable source and source-version identity rows",
    details: toJsonValue({ sources: tableCounts.sources ?? 0, sourceVersions: sourceVersions.length })
  });
  const unboundVersions = await count(storage,
    `SELECT count(*)::bigint AS n FROM ${storage.table("source_versions")} sv
      LEFT JOIN ${storage.table("blobs")} b ON b.content_hash = sv.content_hash WHERE b.content_hash IS NULL`);
  checks.push({
    id: "core.canonical.blob_bindings", passed: unboundVersions === 0, severity: "error",
    message: "every source version is bound to a content-addressed blob row",
    details: toJsonValue({ unboundVersions })
  });
  const byteMismatches = await count(storage,
    `SELECT count(*)::bigint AS n FROM ${storage.table("source_versions")} sv
      JOIN ${storage.table("blobs")} b ON b.content_hash = sv.content_hash
      WHERE (octet_length(b.content) > 0 AND b.byte_length <> octet_length(b.content))
         OR (octet_length(b.content) = 0 AND b.archive_reference IS NULL AND b.range_parent_hash IS NULL)`);
  checks.push({
    id: "core.canonical.blob_bytes", passed: byteMismatches === 0, severity: "error",
    message: "persisted blob bytes match their declared lengths; empty-content blobs are archive or range references, never silent gaps",
    details: toJsonValue({ byteMismatches })
  });
  // Inline (non-archive) blob bytes are verified cryptographically against
  // their content-addressed identities. Archive-reference bytes live in the
  // external archive and are bound by the archive digest in the reference.
  let inlineBytesVerified = true;
  const inlineBlobs = await storage.query<{ content_hash: string; byte_length: string | number }>(
    `SELECT DISTINCT b.content_hash, b.byte_length FROM ${storage.table("source_versions")} sv
      JOIN ${storage.table("blobs")} b ON b.content_hash = sv.content_hash
      WHERE octet_length(b.content) > 0`);
  const hasher = createHasher();
  for (const blob of inlineBlobs) {
    const bytes = await storage.blobs.get(blob.content_hash as never);
    if (bytes.byteLength !== Number(blob.byte_length) || hasher.digestHex(bytes) !== normalizeContentHash(String(blob.content_hash))) {
      inlineBytesVerified = false; break;
    }
  }
  checks.push({
    id: "core.canonical.inline_blob_digests", passed: inlineBytesVerified, severity: "error",
    message: "every inline blob's bytes hash to its content-addressed identity",
    details: toJsonValue({ inlineBlobs: inlineBlobs.length })
  });
  checks.push({
    id: "core.canonical.label_dictionary", passed: (tableCounts.graph_information_labels ?? 0) >= 1, severity: "error",
    message: "the single information-label dictionary exists and is populated",
    details: toJsonValue({ labelDictionaryRows: tableCounts.graph_information_labels ?? 0 })
  });

  // -- semantic layer -------------------------------------------------------
  const profileRows = await storage.query<{ id: string; source_version_id: string | null }>(
    `SELECT id, source_version_id FROM ${storage.table("language_profiles")} ORDER BY id`);
  const profileIds = profileRows.map(row => String(row.id)).sort(compare);
  const profileSourceVersionIds = [...new Set(profileRows.map(row => String(row.source_version_id ?? "")).filter(Boolean))].sort(compare);
  const versionIds = new Set(sourceVersions.map(row => row.sourceVersionId));
  checks.push({
    id: "core.semantic.profiles_present", passed: profileIds.length > 0, severity: "error",
    message: "the learned model has durable language profiles",
    details: toJsonValue({ profiles: profileIds.length })
  });
  // Ownership follows the storage layer's own rule (listLanguageProfileHeaders):
  // a profile is owned by its source_version_id directly, or — for pooled
  // shard profiles, whose shard version is synthetic and never a
  // source_versions row — by the canonical members in its pooled binding's
  // parents array. Every parent must resolve; a partially-bound shard is
  // not a fold over canonical identity.
  const unresolvedProfiles = await storage.query<IdRow>(
    `SELECT lp.id FROM ${storage.table("language_profiles")} lp
      WHERE NOT EXISTS (SELECT 1 FROM ${storage.table("source_versions")} sv WHERE sv.id = lp.source_version_id)
        AND NOT (
          jsonb_typeof(lp.profile_json->'pooledSourceBinding'->'parents') = 'array'
          AND jsonb_array_length(lp.profile_json->'pooledSourceBinding'->'parents') > 0
          AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(lp.profile_json->'pooledSourceBinding'->'parents') parent_id
            WHERE NOT EXISTS (SELECT 1 FROM ${storage.table("source_versions")} sv WHERE sv.id = parent_id)
          )
        )
      ORDER BY lp.id`);
  checks.push({
    id: "core.semantic.profile_sources_resolve",
    passed: unresolvedProfiles.length === 0, severity: "error",
    message: "every language profile resolves to canonical source identity, directly or through every member of its pooled binding",
    details: toJsonValue({ profiles: profileIds.length, unresolved: unresolvedProfiles.map(row => String(row.id)) })
  });
  const orphanPatterns = await count(storage,
    `SELECT count(*)::bigint AS n FROM ${storage.table("language_patterns")} lp
      LEFT JOIN ${storage.table("language_profiles")} p ON p.id = lp.profile_id WHERE p.id IS NULL`);
  checks.push({
    id: "core.semantic.pattern_profiles_resolve", passed: orphanPatterns === 0, severity: "error",
    message: "every language pattern belongs to a persisted language profile",
    details: toJsonValue({ orphanPatterns })
  });
  const modelRows = await storage.query<IdRow>(`SELECT id FROM ${storage.table("ngram_models")} ORDER BY id`);
  const ngramModelIds = modelRows.map(row => String(row.id)).sort(compare);
  const orphanModels = await count(storage,
    `SELECT count(*)::bigint AS n FROM ${storage.table("ngram_models")} m
      LEFT JOIN ${storage.table("language_profiles")} p ON p.id = m.profile_id WHERE p.id IS NULL`);
  checks.push({
    id: "core.semantic.ngram_profiles_resolve", passed: orphanModels === 0, severity: "error",
    message: "every n-gram model belongs to a persisted language profile",
    details: toJsonValue({ ngramModels: ngramModelIds.length, orphanModels })
  });

  return { tableCounts, sourceVersions, profileIds, profileSourceVersionIds, ngramModelIds, checks };
}

/**
 * Finalize the brain already persisted in `storage` as the owner's first
 * active brain, validating the canonical + semantic core instead of
 * per-trainer reports. Mirrors the lifecycle discipline of
 * completeInitialSourceBrainBuild: refuses to replace an existing active
 * brain, is idempotent for its own brain version, and activates only
 * through the storage adapter's atomic activateReady transaction.
 */
export async function activateSourceBrainFromCore(input: {
  storage: PostgresStorageAdapter;
  informationLabel: InformationLabel;
  sourceId: string;
  sourceSchema: string;
  rootPath: string;
  configuration?: unknown;
  now?: number;
  activate?: boolean;
}): Promise<SourceBrainBuildResult> {
  const now = input.now ?? Date.now();
  const hasher = createHasher();
  const configuration = sanitizeSourceBrainBuildConfiguration(input.configuration ?? {});
  const core = await inspectBrainCore(input.storage);

  const selected = core.sourceVersions
    .map(row => ({ sourceVersionId: row.sourceVersionId, contentHash: row.contentHash, byteLength: row.byteLength }))
    .sort((a, b) => compare(a.sourceVersionId, b.sourceVersionId));
  if (!selected.length) throw new Error("core activation requires a nonempty canonical source cohort");
  for (const item of selected) {
    if (!/^[a-f0-9]{64}$/iu.test(item.contentHash) || !Number.isSafeInteger(item.byteLength) || item.byteLength <= 0) {
      throw new Error(`core activation found an invalid canonical source binding: ${item.sourceVersionId}`);
    }
  }
  // The cohort manifest hash is a digest of content bindings only
  // (source version id = content-derived identity, content hash, length),
  // so two machines that trained the same sources derive the same hash.
  const sourceManifestHash = hasher.digestHex(canonicalStringify(toJsonValue(selected)));
  const selectedDigest = hasher.digestHex(canonicalStringify(toJsonValue({
    sourceId: input.sourceId, sourceSchema: input.sourceSchema, sourceManifestHash, selected, configuration,
    activationPath: "core.v1"
  })));
  const importRunId = `source_brain.${selectedDigest.slice(0, 40)}`;
  const brainVersion = `source_brain_v1_${selectedDigest.slice(0, 32)}`;
  const rootPath = input.rootPath.trim();
  if (!rootPath || !input.sourceId.trim() || !input.sourceSchema.trim()) {
    throw new Error("core activation identity requires root, source, and schema");
  }

  const activeBefore = await input.storage.brainImports.active();
  let existingActive: BrainLifecycleRecord | undefined;
  if (activeBefore.activeImportRunIds.length || activeBefore.activeBrainVersion) {
    if (activeBefore.activeImportRunIds.includes(importRunId) && activeBefore.activeBrainVersion === brainVersion) {
      const existing = await input.storage.brainImports.getLifecycle(importRunId);
      if (!existing || existing.state !== "ACTIVE" || existing.validation?.disposition !== "PASSED" || !existing.manifest.replayManifest) {
        throw new Error("active source brain marker does not match a validated lifecycle record");
      }
      existingActive = existing;
    } else throw new Error("core activation refuses to replace an existing active brain");
  }

  // Language identity is a learned clustering over profiles; ensure it as
  // the report-based path does, but keep it a warning, never a gate.
  const identityRuntime = createLanguageIdentityRuntime({
    store: input.storage.languageIdentities, hasher, now: () => now, informationLabel: input.informationLabel
  });
  let identityReady = false;
  let identityDetail: Record<string, number> = {};
  try {
    const identityResult = await identityRuntime.ensure({ initializeIfMissing: true, requiredProfileIds: core.profileIds });
    const assignments = input.storage.languageIdentities
      ? await input.storage.languageIdentities.listProfileLanguages({ profileIds: core.profileIds }) : [];
    const identities = input.storage.languageIdentities ? await input.storage.languageIdentities.listIdentities() : [];
    identityReady = Boolean(input.storage.languageIdentities) && identities.length > 0
      && core.profileIds.every(id => assignments.some(row => row.profileId === id))
      && identityResult.readiness === "ready";
    identityDetail = { identityCount: identities.length, assignedProfileCount: assignments.length };
  } catch { identityReady = false; }

  const content = {
    graphShardCount: 0,
    languageShardCount: core.profileIds.length,
    ngramStateCount: core.ngramModelIds.length,
    priorSectionCount: 2
  } as const;
  const replayManifest = compileBrainReplayManifest({
    sourceSchema: input.sourceSchema,
    sourceManifestHash,
    componentIds: [...selected.map(item => item.sourceVersionId), ...core.profileIds, ...core.ngramModelIds].sort(compare),
    content,
    configuration: toJsonValue(configuration),
    hasher
  });
  const manifestHash = hasher.digestHex(canonicalStringify(toJsonValue({
    sourceId: input.sourceId, sourceSchema: input.sourceSchema, sourceManifestHash, selected,
    replayManifestHash: replayManifest.byteHash, configuration, activationPath: "core.v1"
  })));
  const manifest: BrainManifestContract = {
    schema: "scce.brainManifestContract.v1",
    importRunId, brainVersion, rootPath, manifestHash,
    sourceId: input.sourceId, sourceSchema: input.sourceSchema,
    runtimeContractVersion: 1,
    content, replayManifest,
    metadata: toJsonValue({
      sourceBuild: true, activationPath: "core.v1",
      selectedItems: selected, sourceManifestHash, sourceManifestDigest: selectedDigest,
      configuration, coreTableCounts: core.tableCounts,
      persistedArtifacts: { profileIds: core.profileIds, ngramModelIds: core.ngramModelIds }
    }),
    createdAt: now
  };
  const checks: BrainValidationCheck[] = [
    ...validateBrainManifestContract(manifest),
    ...core.checks,
    { id: "core.language_identity_ready", passed: identityReady, severity: "warning",
      message: "every profile has a persisted assignment to a durable learned identity",
      details: toJsonValue(identityDetail) },
    { id: "core.no_existing_active_brain",
      passed: Boolean(existingActive) || (activeBefore.activeImportRunIds.length === 0 && !activeBefore.activeBrainVersion),
      severity: "error", message: "core activation did not replace an existing active brain" }
  ];
  const validation: BrainValidationReport = {
    schema: "scce.brainValidationReport.v1",
    importRunId, brainVersion, manifestHash,
    validatorVersion: "source-brain-core-activation.v1",
    disposition: validationDisposition(checks),
    checks, validatedAt: now
  };

  if (existingActive) {
    if (validation.disposition !== "PASSED") throw new Error("active source brain no longer satisfies core validation");
    if (existingActive.manifest.replayManifest?.byteHash !== replayManifest.byteHash) throw new Error("active source brain replay artifact identity changed");
    return { lifecycle: existingActive, report: validation, replayManifestHash: replayManifest.byteHash, active: true, idempotent: true };
  }
  let lifecycle = await input.storage.brainImports.getLifecycle(importRunId);
  if (!lifecycle) {
    await input.storage.brainImports.putLifecycle({ importRunId, brainVersion, rootPath, state: "CREATED", manifest, revision: 0, createdAt: now, updatedAt: now });
    lifecycle = await input.storage.brainImports.getLifecycle(importRunId);
  }
  if (!lifecycle || lifecycle.brainVersion !== brainVersion || lifecycle.manifest.manifestHash !== manifestHash) {
    throw new Error("source brain lifecycle identity conflict");
  }
  if (lifecycle.state === "CREATED" || lifecycle.state === "STOPPED" || lifecycle.state === "FAILED") {
    lifecycle = await input.storage.brainImports.transitionLifecycle({ importRunId, expectedState: lifecycle.state, toState: "IMPORTING", updatedAt: now, reason: "core cohort registered for activation" });
  }
  if (lifecycle.state === "IMPORTING") {
    await input.storage.brainImports.putLedger({
      id: `source-build.${hasher.digestHex(`${importRunId}\ncomplete`).slice(0, 40)}`,
      importRunId, brainVersion, rootPath, sectionId: "__import_complete__", sectionKind: "manifest", forceClass: "learned_language_prior",
      fileHash: manifestHash, evidenceIds: [], nodeIds: [], rowCounts: {},
      warnings: [],
      metadata: toJsonValue({ complete: true, activationPath: "core.v1", selectedSourceVersionIds: selected.map(item => item.sourceVersionId), replayManifestHash: replayManifest.byteHash }),
      importedAt: now
    });
    lifecycle = await input.storage.brainImports.transitionLifecycle({ importRunId, expectedState: "IMPORTING", toState: "VALIDATING", updatedAt: now, reason: "canonical + semantic core validated" });
  }
  if (lifecycle.state === "VALIDATING") {
    lifecycle = await input.storage.brainImports.transitionLifecycle({ importRunId, expectedState: "VALIDATING", toState: validation.disposition === "PASSED" ? "READY" : "FAILED", updatedAt: now, reason: validation.disposition === "PASSED" ? "core checks passed" : "core checks failed", validation });
  }
  if (lifecycle.state === "ACTIVE") return { lifecycle, report: lifecycle.validation ?? validation, replayManifestHash: replayManifest.byteHash, active: true, idempotent: true };
  if (lifecycle.state === "READY" && validation.disposition !== "PASSED") throw new Error("ready source brain no longer satisfies core validation");
  if (lifecycle.state !== "READY") return { lifecycle, report: lifecycle.validation ?? validation, replayManifestHash: replayManifest.byteHash, active: false, idempotent: false };
  if (input.activate === false) return { lifecycle, report: validation, replayManifestHash: replayManifest.byteHash, active: false, idempotent: false };
  await input.storage.brainImports.activateReady({ brainVersion, importRunId, updatedAt: now, requireNoActive: true });
  lifecycle = await input.storage.brainImports.getLifecycle(importRunId);
  if (!lifecycle || lifecycle.state !== "ACTIVE") throw new Error("core activation did not persist an ACTIVE lifecycle");
  return { lifecycle, report: validation, replayManifestHash: replayManifest.byteHash, active: true, idempotent: false };
}
