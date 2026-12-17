// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
// Coverage config: extends the root vitest config (singleFork, heap
// ceiling, kernel alias) and adds v8 coverage over package sources.
// Measure-only: no thresholds until a baseline is recorded at a named
// revision. Used by tools/coverage.mjs; requires @vitest/coverage-v8.
import { defineConfig, mergeConfig } from "vitest/config";
import base from "../vitest.config.ts";

export default mergeConfig(base, defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**/*.ts"],
      exclude: ["packages/*/src/**/*.test.ts", "packages/*/src/__tests__/**"]
    }
  }
}));
