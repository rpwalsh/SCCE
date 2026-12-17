// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/** Minimal typings for pg-copy-streams (the package ships no declarations). */
declare module "pg-copy-streams" {
  import type { Writable, Readable, Duplex } from "node:stream";
  export function from(sql: string, options?: { binary?: boolean }): Writable;
  export function to(sql: string, options?: { binary?: boolean }): Readable;
  export function both(sql: string, options?: { binary?: boolean }): Duplex;
}
