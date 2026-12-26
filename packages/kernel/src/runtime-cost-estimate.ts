// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
/**
 * Explicit, tested cost estimate for graph-surface alignment, calibrated
 * against real measured behavior rather than guessed, so a training pass
 * can report what its alignment work is expected to cost as a number
 * rather than a stall. It prices nothing and admits nothing: no turn work
 * is gated on an estimate.
 */

/**
 * `buildSurfaceLattice` (`surface-lattice.ts`). Measured directly against
 * real Wikipedia corpus text from 2,000 to 103,000 characters, after the
 * quadratic-cost fixes to `surface-lattice.ts`/`segmentation-forest.ts`/
 * Historical full-vocabulary generation measured 245ms, 407ms, 737ms,
 * 1228ms, 2376ms, and 4369ms at
 * 2K/8K/16K/32K/64K/103K characters respectively -- linear at roughly
 * 42ms per 1,000 characters of document text.
 */
export function estimateAlignmentCostMs(totalDocumentChars: number): number {
  const bounded = Math.max(0, Math.floor(finiteOrZero(totalDocumentChars)));
  return 50 + bounded * 0.05;
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}
