// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, vi } from "vitest";
import { createDaemonEnsurer, daemonSpawnCommand, defaultTokenFilePath, readTokenFile, resolveClientToken } from "../daemon.js";

describe("defaultTokenFilePath", () => {
  it("prefers an explicit SCCE_TOKEN_FILE over the home default", () => {
    expect(defaultTokenFilePath({ SCCE_TOKEN_FILE: " /tmp/custom-token " }, "/home/u")).toBe("/tmp/custom-token");
  });

  it("defaults to ~/.scce/scce.server-token", () => {
    expect(defaultTokenFilePath({}, "/home/u")).toBe("/home/u/.scce/scce.server-token");
    expect(defaultTokenFilePath({ SCCE_TOKEN_FILE: "   " }, "/home/u")).toBe("/home/u/.scce/scce.server-token");
  });
});

describe("readTokenFile", () => {
  it("reads and trims a stored token", async () => {
    await expect(readTokenFile("/t", async () => "  abc123\n")).resolves.toBe("abc123");
  });

  it("returns undefined for a missing or unreadable file instead of throwing", async () => {
    await expect(readTokenFile("/t", async () => { throw new Error("ENOENT"); })).resolves.toBeUndefined();
  });

  it("returns undefined for an empty or whitespace-only file", async () => {
    await expect(readTokenFile("/t", async () => "  \n ")).resolves.toBeUndefined();
    await expect(readTokenFile("/t", async () => "")).resolves.toBeUndefined();
  });

  it("returns undefined for a malformed token instead of propagating it to a header", async () => {
    await expect(readTokenFile("/t", async () => "bad\ntoken")).resolves.toBeUndefined();
    await expect(readTokenFile("/t", async () => "x".repeat(5000))).resolves.toBeUndefined();
  });
});

describe("resolveClientToken", () => {
  it("prefers the explicit secret and never reads the file", async () => {
    const read = vi.fn(async () => "file-token");
    await expect(resolveClientToken({ secretToken: " secret ", tokenFilePath: "/t", read })).resolves.toBe("secret");
    expect(read).not.toHaveBeenCalled();
  });

  it("falls back to the token file when no secret is stored", async () => {
    const read = vi.fn(async () => "file-token");
    await expect(resolveClientToken({ secretToken: undefined, tokenFilePath: "/t", read })).resolves.toBe("file-token");
    await expect(resolveClientToken({ secretToken: "   ", tokenFilePath: "/t", read })).resolves.toBe("file-token");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("returns undefined when neither source has a token", async () => {
    await expect(resolveClientToken({ tokenFilePath: "/t", read: async () => { throw new Error("ENOENT"); } })).resolves.toBeUndefined();
  });
});

describe("createDaemonEnsurer", () => {
  function harness(probeResults: boolean[], options: { maxWaitMs?: number; pollIntervalMs?: number } = {}) {
    let tick = 0;
    const probe = { ready: vi.fn(async () => probeResults[Math.min(tick, probeResults.length - 1)] ?? false) };
    const spawnDaemon = vi.fn(() => { tick = Math.max(tick, 1); });
    let now = 0;
    const ensurer = createDaemonEnsurer({
      probe,
      spawnDaemon,
      sleep: async ms => { now += ms; tick++; },
      now: () => now,
      pollIntervalMs: options.pollIntervalMs ?? 10,
      maxWaitMs: options.maxWaitMs ?? 100
    });
    return { ensurer, probe, spawnDaemon };
  }

  it("reports already-running and never spawns when the probe answers", async () => {
    const { ensurer, spawnDaemon } = harness([true]);
    await expect(ensurer.ensure()).resolves.toBe("already-running");
    expect(spawnDaemon).not.toHaveBeenCalled();
  });

  it("spawns once and reports started when the daemon comes up while polling", async () => {
    const { ensurer, spawnDaemon } = harness([false, false, true]);
    await expect(ensurer.ensure()).resolves.toBe("started");
    expect(spawnDaemon).toHaveBeenCalledTimes(1);
  });

  it("shares one spawn across concurrent ensure calls", async () => {
    const { ensurer, spawnDaemon } = harness([false, true]);
    const [first, second] = await Promise.all([ensurer.ensure(), ensurer.ensure()]);
    expect(first).toBe("started");
    expect(second).toBe("started");
    expect(spawnDaemon).toHaveBeenCalledTimes(1);
  });

  it("gives up after the ready deadline with an honest error, and a later ensure may retry", async () => {
    const { ensurer, spawnDaemon } = harness([false], { maxWaitMs: 50, pollIntervalMs: 10 });
    await expect(ensurer.ensure()).rejects.toThrow(/did not become ready within 50ms/);
    await expect(ensurer.ensure()).rejects.toThrow(/did not become ready within 50ms/);
    expect(spawnDaemon).toHaveBeenCalledTimes(2);
  });

  it("treats a throwing probe as not-ready rather than crashing", async () => {
    let calls = 0;
    const ensurer = createDaemonEnsurer({
      probe: { ready: async () => { calls++; if (calls < 3) throw new Error("ECONNREFUSED"); return true; } },
      spawnDaemon: () => {},
      sleep: async () => {},
      now: () => 0,
      pollIntervalMs: 1,
      maxWaitMs: 1_000
    });
    await expect(ensurer.ensure()).resolves.toBe("started");
  });
});

describe("daemonSpawnCommand", () => {
  it("defaults to the packaged scce serve entry", () => {
    expect(daemonSpawnCommand(undefined)).toEqual({ command: "scce", args: ["serve"] });
    expect(daemonSpawnCommand("")).toEqual({ command: "scce", args: ["serve"] });
    expect(daemonSpawnCommand("   ")).toEqual({ command: "scce", args: ["serve"] });
  });

  it("splits a configured command line into command and args", () => {
    expect(daemonSpawnCommand("node /opt/scce/server.js --daemon")).toEqual({ command: "node", args: ["/opt/scce/server.js", "--daemon"] });
    expect(daemonSpawnCommand("scce serve")).toEqual({ command: "scce", args: ["serve"] });
  });
});
