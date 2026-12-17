// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Schema compatibility contract (item 29).
 *
 * Migrations are forward-only idempotent statements: an older stored schema
 * upgrades in place, the current version is a no-op, and a *newer* stored
 * schema must refuse rather than be silently "migrated" by older code that
 * would overwrite the version marker and then serve a brain whose tables it
 * does not understand. That refusal is what makes brain backup/restore and
 * A->B portability safe to attempt with the wrong binary.
 */
import { POSTGRES_SCHEMA_VERSION } from "@scce/kernel";

export const SUPPORTED_SCHEMA_VERSION = POSTGRES_SCHEMA_VERSION;

export type SchemaCompatVerdict =
  | { status: "fresh"; storedVersion: undefined; supportedVersion: number }
  | { status: "current"; storedVersion: number; supportedVersion: number }
  | { status: "upgrade"; storedVersion: number; supportedVersion: number }
  | { status: "downgrade_refused"; storedVersion: number; supportedVersion: number }
  | { status: "invalid"; storedVersion: unknown; supportedVersion: number };

export function schemaCompatVerdict(storedVersion: unknown, supportedVersion: number = SUPPORTED_SCHEMA_VERSION): SchemaCompatVerdict {
  if (storedVersion === undefined || storedVersion === null) {
    return { status: "fresh", storedVersion: undefined, supportedVersion };
  }
  if (!Number.isSafeInteger(storedVersion) || (storedVersion as number) < 1) {
    return { status: "invalid", storedVersion, supportedVersion };
  }
  const stored = storedVersion as number;
  if (stored === supportedVersion) return { status: "current", storedVersion: stored, supportedVersion };
  if (stored < supportedVersion) return { status: "upgrade", storedVersion: stored, supportedVersion };
  return { status: "downgrade_refused", storedVersion: stored, supportedVersion };
}

export class SchemaDowngradeRefusedError extends Error {
  readonly code = "SCCE_SCHEMA_DOWNGRADE_REFUSED";
  constructor(readonly storedVersion: number, readonly supportedVersion: number) {
    super(`schema downgrade refused: brain schema version ${storedVersion} is newer than this build supports `
      + `(${supportedVersion}); upgrade SCCE or restore a backup taken at version <= ${supportedVersion}`);
    this.name = "SchemaDowngradeRefusedError";
  }
}

/** Gate for migrate(): fresh/current/upgrade proceed; newer or invalid stored versions refuse. */
export function assertSchemaMigrationAllowed(storedVersion: unknown, supportedVersion: number = SUPPORTED_SCHEMA_VERSION): SchemaCompatVerdict {
  const verdict = schemaCompatVerdict(storedVersion, supportedVersion);
  if (verdict.status === "downgrade_refused") throw new SchemaDowngradeRefusedError(verdict.storedVersion, supportedVersion);
  if (verdict.status === "invalid") {
    throw new Error(`stored schema version is invalid (${JSON.stringify(storedVersion)}); refusing to migrate over it`);
  }
  return verdict;
}

/** Human/operator message for verify()/doctor, or undefined when compatible. */
export function schemaCompatError(storedVersion: unknown, supportedVersion: number = SUPPORTED_SCHEMA_VERSION): string | undefined {
  const verdict = schemaCompatVerdict(storedVersion, supportedVersion);
  switch (verdict.status) {
    case "current": return undefined;
    case "fresh": return "missing schema version (fresh schema; run db migrate)";
    case "upgrade": return `schema version ${verdict.storedVersion} is older than supported ${supportedVersion}; run db migrate to upgrade`;
    case "downgrade_refused":
      return `schema downgrade refused: brain schema version ${verdict.storedVersion} is newer than this build supports (${supportedVersion})`;
    case "invalid": return `stored schema version is invalid: ${JSON.stringify(storedVersion)}`;
  }
}
