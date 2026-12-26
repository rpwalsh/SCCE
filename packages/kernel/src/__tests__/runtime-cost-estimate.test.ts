// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { estimateAlignmentCostMs } from "../index.js";

describe("runtime cost estimates", () => {
  it("estimateAlignmentCostMs matches the measured buildSurfaceLattice scaling across the real benchmark range", () => {
    // Measured directly against real corpus text after the L-phase
    // quadratic-cost fixes: 2K->245ms, 8K->407ms, 16K->737ms, 32K->1228ms,
    // 64K->2376ms, 103K->4369ms.
    const measured: Array<[number, number]> = [
      [2_000, 245], [8_000, 407], [16_000, 737], [32_000, 1228], [64_000, 2376], [103_000, 4369]
    ];
    for (const [chars, measuredMs] of measured) {
      const estimate = estimateAlignmentCostMs(chars);
      expect(estimate).toBeGreaterThanOrEqual(measuredMs * 0.5);
      expect(estimate).toBeLessThan(measuredMs * 3);
    }
    expect(estimateAlignmentCostMs(0)).toBeGreaterThan(0);
    expect(estimateAlignmentCostMs(1_000)).toBeLessThan(estimateAlignmentCostMs(50_000));
  });

  it("the estimator is non-negative and finite for negative, NaN, or non-finite input", () => {
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(Number.isFinite(estimateAlignmentCostMs(bad))).toBe(true);
      expect(estimateAlignmentCostMs(bad)).toBeGreaterThanOrEqual(0);
    }
  });
});
