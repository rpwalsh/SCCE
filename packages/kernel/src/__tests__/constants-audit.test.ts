// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { estimateKneserNeyDiscount, trainKneserNey } from "../kneser-ney.js";
import { reciprocalRankFusion } from "../retrieval.js";

describe("constants audit: principled replacements", () => {
  it("estimates the Kneser-Ney discount from count-of-counts (Chen & Goodman D = n1/(n1+2n2))", () => {
    const counts = new Map<string, number>([
      ["a\u0001b", 1], ["b\u0001c", 1], ["c\u0001d", 1], ["d\u0001e", 2], ["e\u0001f", 5],
      ["a", 9], ["b", 9] // lower-order grams do not enter the estimate
    ]);
    expect(estimateKneserNeyDiscount(counts, 2)).toBeCloseTo((3 + 75) / (5 + 100), 12);
    expect(estimateKneserNeyDiscount(new Map([["a\u0001b", 4]]), 2)).toBeCloseTo(0.75, 12);
    expect(estimateKneserNeyDiscount(new Map(), 3)).toBeCloseTo(0.75, 12);
  });

  it("trains with the estimated discount unless the caller pins one", () => {
    // Thousands of hapax trigrams: the estimate, not the prior, decides.
    const hapaxHeavy = trainKneserNey(
      Array.from({ length: 3000 }, (_, i) => `w${i} x${i} y${i}`).join(" "),
      { order: 3, vocabularyLimit: 20000 }
    );
    expect(hapaxHeavy.discount).toBeGreaterThan(0.9);
    const repetitive = trainKneserNey("the cat sat on the mat ".repeat(500), { order: 3 });
    expect(repetitive.discount).toBeLessThan(0.8);
    expect(trainKneserNey("a b c d e f", { order: 2, discount: 0.75 }).discount).toBe(0.75);
  });

  it("fuses signal rankings by reciprocal rank, invariant to signal scale", () => {
    // Doc 0 wins signal A by 1000x, doc 1 wins signal B narrowly: RRF ties
    // them, where a linear blend of raw scales would crown doc 0.
    const fused = reciprocalRankFusion([[1000, 1], [1, 2]]);
    expect(fused[0]).toBeCloseTo(fused[1]!, 12);
    // A signal contributes nothing to documents it ranks at zero.
    const sparse = reciprocalRankFusion([[5, 0], [0, 0]]);
    expect(sparse[0]).toBeGreaterThan(0);
    expect(sparse[1]).toBe(0);
    // Normalized to [0, 1]: rank 1 on every signal is exactly 1.
    expect(reciprocalRankFusion([[2, 2], [1, 1]])[0]).toBe(1);
    expect(reciprocalRankFusion([])).toEqual([]);
  });
});
