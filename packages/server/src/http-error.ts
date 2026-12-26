// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { JsonValue } from "@scce/kernel";

/** An HTTP failure carrying typed runtime data (`detail`), never an assistant surface. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string, readonly detail?: JsonValue) {
    super(message);
    this.name = "HttpError";
  }
}

export function httpStatusOf(error: unknown): number {
  if (error instanceof HttpError) return error.status;
  const status = error && typeof error === "object" ? (error as { status?: unknown }).status : undefined;
  return typeof status === "number" && Number.isSafeInteger(status) && status >= 400 && status < 600 ? status : 500;
}
