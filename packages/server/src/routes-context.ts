// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

import { createNodeRuntime, type GithubOssAcquisitionOptions, type GithubOssAcquisitionReport, type readScceRuntimeConfig, type StructuredPatchValidationPolicy, type StructuredPatchValidationProvider } from "@scce/adapters-node";
import type { JsonValue, OwnerInput } from "@scce/kernel";
import { loadCalibrationModelSet, traceEvent } from "@scce/kernel";
import type { RuntimeStartupReadiness } from "./startup.js";
import { createStaleWhileRevalidateCache, type StaleWhileRevalidateCache } from "./stale-while-revalidate.js";

/** Split from routes.ts (item 74): routes-context. routes.ts is the facade; branch order and behavior unchanged. */

import type { persistDialogueCognitiveShadowV2 } from "./routes-turn.js";

export interface ApiContext {
  /** Path of scce.config.json; settings routes write back through the shared schema. */
  configPath?: string;
  runtime: ReturnType<typeof createNodeRuntime>;
  config: Awaited<ReturnType<typeof readScceRuntimeConfig>>;
  startupReadiness: RuntimeStartupReadiness;
  maxBodyBytes?: number;
  /** Optional server-owned remote isolation lane; never selected by request data. */
  patchValidation?: {
    readonly provider: StructuredPatchValidationProvider;
    readonly resolvePolicy: (policyId: string) => StructuredPatchValidationPolicy;
  };
  /** Test/infrastructure seam; production always uses the canonical bounded adapter path. */
  githubOssAcquisition?: (input: GithubOssAcquisitionOptions) => Promise<GithubOssAcquisitionReport>;
  /** Exact HTTPS origins allowed to reach this loopback API from a static Pages UI. */
  pagesOrigins?: readonly string[];
  /** Extra Host header values to allow beyond loopback and the configured server host (SCCE_ALLOWED_HOSTS). */
  allowedHosts?: readonly string[];
}

export type LoadedConfig = Awaited<ReturnType<typeof readScceRuntimeConfig>>;

export type HydratedRuntimeMarker = {
  readonly activeBrainVersion: string;
  readonly activeImportRunIds: string[];
};

export type DialogueShadowPersistence = Awaited<ReturnType<typeof persistDialogueCognitiveShadowV2>>;
export type TurnPersistence = {
  readonly cognitiveShadow: DialogueShadowPersistence;
  readonly sessionAudit?: JsonValue;
  readonly timing: Record<string, number>;
};
export type TurnProgress = Parameters<NonNullable<NonNullable<OwnerInput["runtimeControl"]>["onProgress"]>>[0];
export type ScceTraceHandle = Parameters<typeof traceEvent>[0];

export const HYDRATED_RUNTIME_READY_TTL_MS = 5 * 60 * 1000;
// The owner's per-turn contract is ten seconds; the earlier 5s budget was spent before the mouth ran on every
// served turn (measured 2026-09-10: "mouth.realize.learned ... response_deadline_elapsed" on all twelve probes).
export const INITIAL_VISIBLE_RESPONSE_DEADLINE_MS = 10_000;
export const INITIAL_VISIBLE_RESPONSE_SCHEMA = "scce.initial_visible_response.v1" as const;
export const hydratedRuntimeReadyByStorage = new WeakMap<object, { marker: HydratedRuntimeMarker; verifiedAt: number; epoch: number }>();
export const hydratedRuntimeEpochByStorage = new WeakMap<object, number>();
export const dialoguePersistenceTails = new Map<string, Promise<void>>();
// The judge refits its coefficients on a 120s cycle; the dialogue bridge reads the same observations, so it shares
// that cadence instead of pulling and refitting the calibration table on every turn.
export const CALIBRATION_MODELS_CACHE_MS = 120_000;
export const calibrationModelsCacheByRuntime = new WeakMap<ApiContext["runtime"], StaleWhileRevalidateCache<Awaited<ReturnType<typeof loadCalibrationModelSet>>>>();

// The fit is a property of the observation population; the refit runs beside the turn, never inside it.
export function calibrationModelsCache(context: ApiContext): StaleWhileRevalidateCache<Awaited<ReturnType<typeof loadCalibrationModelSet>>> {
  let cache = calibrationModelsCacheByRuntime.get(context.runtime);
  if (!cache) {
    cache = createStaleWhileRevalidateCache({
      ttlMs: CALIBRATION_MODELS_CACHE_MS,
      now: () => Date.now(),
      load: () => loadCalibrationModelSet({ store: context.runtime.storage.dialogueMemory, minPoints: 2, createdAt: Date.now() })
    });
    calibrationModelsCacheByRuntime.set(context.runtime, cache);
  }
  return cache;
}

/** Test-only accessor -- exposes the real map's current size without exposing the map itself. */
export function dialoguePersistenceTailsSizeForTest(): number {
  return dialoguePersistenceTails.size;
}

export interface RequestTiming {
  readonly startedMonotonicMs: number;
  firstVisibleFrameMonotonicMs?: number;
  turnExecution?: NonNullable<OwnerInput["runtimeControl"]>;
}

export interface ProductionTurnDeadline {
  readonly schema: typeof INITIAL_VISIBLE_RESPONSE_SCHEMA;
  readonly clock: "node.performance.v1";
  readonly budgetMs: number;
  readonly budgetSource?: "otsu_fit_observed_turns" | "bootstrap";
  readonly budgetObservations?: number;
  readonly startedMonotonicMs: number;
  readonly deadlineMonotonicMs: number;
}


