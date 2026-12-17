// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CLI_COMMANDS, commandHelp, helpAsJson, renderHelp, suggestCommand } from "../help.js";
import { declineView, renderDecline } from "../decline.js";

describe("CLI grouped and per-command help (items 68-70)", () => {
  it("renders grouped help with every command", () => {
    const help = renderHelp();
    for (const command of CLI_COMMANDS) expect(help).toContain(command.name);
    expect(help).toContain("Ask and inspect:");
    expect(help).toContain("Exit codes:");
  });

  it("renders per-command usage and suggests corrections", () => {
    expect(renderHelp("turn")).toContain("scce turn");
    expect(commandHelp("turn")?.usage.length).toBeGreaterThan(0);
    expect(suggestCommand("trun")).toBe("turn");
    expect(renderHelp("trun")).toContain("Did you mean");
  });

  it("help is available as JSON data", () => {
    const all = helpAsJson() as { ok: boolean; commands: unknown[] };
    expect(all.ok).toBe(true);
    expect(all.commands.length).toBe(CLI_COMMANDS.length);
    expect((helpAsJson("nope") as { ok: boolean }).ok).toBe(false);
  });

  it("registry covers every dispatch case in index.ts", () => {
    const index = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "index.ts"), "utf8");
    const cases = [...index.matchAll(/case "([a-z0-9-]+)":/gu)].map(match => match[1]!);
    expect(cases.length).toBeGreaterThan(15);
    for (const name of cases) expect(commandHelp(name), `missing help for ${name}`).toBeDefined();
  });

  it("package.json declares the scce bin", () => {
    const pkg = JSON.parse(readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "package.json"), "utf8")) as { bin?: Record<string, string> };
    expect(pkg.bin?.scce).toBe("dist/index.js");
  });
});

describe("CLI decline rendering (item 61)", () => {
  it("prints a human answer with the typed reason", () => {
    const view = declineView({
      schema: "scce.runtime.withheld_surface.v1",
      reasonId: "withheld.no_admitted_evidence",
      evidenceCount: 0
    });
    expect(view?.message).toContain("don't have admitted evidence");
    expect(renderDecline(view!)).toContain("(declined: withheld.no_admitted_evidence)");
  });

  it("prefers a server-carried decline view", () => {
    const view = declineView({
      reasonId: "withheld.surface_refused",
      decline: { schema: "scce.decline.v1", reasonId: "withheld.surface_refused", message: "Server wording." }
    });
    expect(view?.message).toBe("Server wording.");
  });
});
