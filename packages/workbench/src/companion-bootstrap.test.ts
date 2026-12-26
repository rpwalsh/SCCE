// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as network from "./network.js";

// The workbench is companion-only: one brain, hosted by the server, and every
// surface is a client of it. There is no browser mode, no dedicated runtime
// worker, and no OPFS/SQLite state store in this package.
describe("workbench companion-only bootstrap", () => {
  it("exposes only the server GraphQL client factory", () => {
    expect(typeof network.createLocalEnvironment).toBe("function");
    expect(network).not.toHaveProperty("createBrowserEnvironment");
  });

  it("boots into companion mode with no mode select, worker, or OPFS registration", () => {
    const main = readFileSync(new URL("./main.tsx", import.meta.url), "utf8");
    expect(main).toContain("createLocalEnvironment({ endpoint, token })");
    expect(main).not.toMatch(/createBrowserEnvironment|mode|Worker|OPFS|opfs|sqlite/i);
    const networkSource = readFileSync(new URL("./network.ts", import.meta.url), "utf8");
    expect(networkSource).not.toMatch(/Worker|OPFS|opfs|sqlite|browser/i);
  });
});
