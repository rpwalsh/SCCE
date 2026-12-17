// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { from as copyFrom } from "pg-copy-streams";
import type { PoolClient } from "pg";

/**
 * COPY-to-temp bulk ingest (item 11).
 *
 * Large batch writes previously shipped one giant jsonb parameter per chunk
 * and expanded it with jsonb_to_recordset. For batches at or above
 * COPY_BATCH_MIN_ROWS the payload rows are instead streamed with
 * COPY ... FROM STDIN (text format) into a transaction-local temp table, and
 * the caller's existing merge/upsert SQL runs against that temp table
 * unchanged in semantics. Below the threshold (or with SCCE_DISABLE_COPY=1)
 * callers keep the jsonb path, which is cheaper for small batches and keeps
 * every existing test double working.
 */

export const COPY_BATCH_MIN_ROWS = 512;

export function copyBatchEnabled(rowCount: number): boolean {
  if (process.env.SCCE_DISABLE_COPY === "1") return false;
  const configured = Number(process.env.SCCE_COPY_BATCH_MIN_ROWS);
  const threshold = Number.isSafeInteger(configured) && configured > 0 ? configured : COPY_BATCH_MIN_ROWS;
  return rowCount >= threshold;
}

export type CopyValue = string | number | boolean | null | undefined;

export interface CopyColumn {
  name: string;
  /** Temp-table column type; restricted to the allowlist below. */
  type: string;
}

const COPY_COLUMN_TYPES = new Set([
  "text", "integer", "bigint", "double precision", "boolean", "jsonb", "text[]", "double precision[]"
]);
const COPY_IDENTIFIER = /^[a-z_][a-z0-9_]*$/u;

/**
 * Escape one value for COPY text format. Null is \N; backslash, tab, LF and
 * CR are backslash-escaped, which is the complete set COPY text treats
 * specially (a literal "\N" string therefore round-trips as "\\N").
 */
export function escapeCopyTextValue(value: string | null | undefined): string {
  if (value === null || value === undefined) return "\\N";
  return value
    .replace(/\\/gu, "\\\\")
    .replace(/\t/gu, "\\t")
    .replace(/\n/gu, "\\n")
    .replace(/\r/gu, "\\r");
}

export function copyTextRow(values: readonly CopyValue[]): string {
  return values.map(value => {
    if (value === null || value === undefined) return "\\N";
    if (typeof value === "boolean") return value ? "t" : "f";
    // JSON.stringify maps non-finite numbers to null on the jsonb path;
    // mirror that instead of letting COPY store NaN/Infinity doubles.
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "\\N";
    return escapeCopyTextValue(value);
  }).join("\t") + "\n";
}

/** JSON payloads travel as their JSON text; the temp column type casts it. */
export function copyJsonValue(value: unknown): string | null {
  return value === undefined ? null : JSON.stringify(value) ?? null;
}

/**
 * Create a transaction-local temp table and COPY the rows into it. Must run
 * inside the caller's transaction on `client`; the table drops on commit.
 * Returns the number of rows copied. The caller then runs its merge SQL
 * referencing the temp table by name.
 */
export async function copyRowsToTempTable(
  client: PoolClient,
  input: { tempTable: string; columns: readonly CopyColumn[]; rows: Iterable<readonly CopyValue[]> }
): Promise<number> {
  if (!COPY_IDENTIFIER.test(input.tempTable)) throw new Error(`invalid COPY temp table name ${input.tempTable}`);
  for (const column of input.columns) {
    if (!COPY_IDENTIFIER.test(column.name)) throw new Error(`invalid COPY column name ${column.name}`);
    if (!COPY_COLUMN_TYPES.has(column.type)) throw new Error(`unsupported COPY column type ${column.type}`);
  }
  await client.query(`DROP TABLE IF EXISTS pg_temp.${input.tempTable}`);
  await client.query(
    `CREATE TEMP TABLE ${input.tempTable} (${input.columns.map(column => `${column.name} ${column.type}`).join(", ")}) ON COMMIT DROP`
  );
  const copyStream = copyFrom(
    `COPY ${input.tempTable} (${input.columns.map(column => column.name).join(", ")}) FROM STDIN`
  );
  // pg accepts a submittable stream; its typings model that as QueryConfig.
  const stream = (client.query as unknown as (submittable: typeof copyStream) => typeof copyStream)(copyStream);
  let copied = 0;
  try {
    for (const row of input.rows) {
      if (row.length !== input.columns.length) {
        throw new Error(`COPY row has ${row.length} values for ${input.columns.length} columns`);
      }
      copied++;
      if (!stream.write(copyTextRow(row))) {
        await new Promise<void>((resolve, reject) => {
          stream.once("drain", resolve);
          stream.once("error", reject);
        });
      }
    }
    stream.end();
    await new Promise<void>((resolve, reject) => {
      stream.once("finish", resolve);
      stream.once("error", reject);
    });
  } catch (error) {
    stream.destroy(error instanceof Error ? error : new Error(String(error)));
    throw error;
  }
  return copied;
}
