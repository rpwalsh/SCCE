// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createServer, request as httpRequest, type Server } from "node:http";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bearerAuthorized } from "../http-auth.js";
import { handleRequest, type ApiContext } from "../routes.js";
import { createRuntimeStartupReadiness } from "../startup.js";
import {
  SERVER_TOKEN_FILENAME,
  configuredBearerToken,
  ensureServerBearerToken,
  serverTokenFilePath
} from "../server-token.js";

type TestConfig = Parameters<typeof ensureServerBearerToken>[0]["config"];

function fakeConfig(apiBearerToken?: string): TestConfig {
  return {
    server: { url: "http://127.0.0.1:3873" },
    security: {
      informationAccess: { principalId: "owner.test" },
      defaultSourceInformationLabel: "internal",
      ...(apiBearerToken ? { apiBearerToken } : {})
    }
  } as unknown as TestConfig;
}

async function fixtureDir(): Promise<{ dir: string; configPath: string; home: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), "scce-server-token-"));
  const home = await mkdtemp(path.join(tmpdir(), "scce-server-home-"));
  return { dir, configPath: path.join(dir, "scce.config.json"), home };
}

describe("server token file path resolution", () => {
  it("defaults to the canonical ~/.scce/scce.server-token, independent of the config directory", () => {
    expect(serverTokenFilePath("/some/dir/scce.config.json", {}, "/home/u"))
      .toBe(path.join("/home/u", ".scce", SERVER_TOKEN_FILENAME));
    expect(serverTokenFilePath("/other/place/scce.config.json", {}, "/home/u"))
      .toBe(path.join("/home/u", ".scce", SERVER_TOKEN_FILENAME));
    expect(serverTokenFilePath("relative/scce.config.json", {}, "/home/u"))
      .toBe(path.join("/home/u", ".scce", SERVER_TOKEN_FILENAME));
  });

  it("honours the SCCE_TOKEN_FILE override and resolves it to an absolute path", () => {
    expect(serverTokenFilePath("/some/dir/scce.config.json", { SCCE_TOKEN_FILE: "/elsewhere/tok" })).toBe("/elsewhere/tok");
    expect(serverTokenFilePath("/some/dir/scce.config.json", { SCCE_TOKEN_FILE: "rel/tok" })).toBe(path.resolve("rel/tok"));
  });

  it("treats a blank SCCE_TOKEN_FILE as no override", () => {
    expect(serverTokenFilePath("/some/dir/scce.config.json", { SCCE_TOKEN_FILE: "  " }, "/home/u"))
      .toBe(path.join("/home/u", ".scce", SERVER_TOKEN_FILENAME));
  });
});

describe("ensureServerBearerToken provisioning", () => {
  it("generates a token on first boot: file written 0600, installed into config, never the configured value", async () => {
    const { configPath, home } = await fixtureDir();
    const config = fakeConfig();
    const resolution = await ensureServerBearerToken({ config, configPath, env: {}, home });

    expect(resolution.source).toBe("generated");
    expect(resolution.tokenFile).toBe(serverTokenFilePath(configPath, {}, home));
    const onDisk = (await readFile(resolution.tokenFile!, "utf8")).trim();
    expect(onDisk.length).toBeGreaterThanOrEqual(32);
    expect((config as { security?: { apiBearerToken?: string } }).security?.apiBearerToken).toBe(onDisk);
    expect((await stat(resolution.tokenFile!)).mode & 0o777).toBe(0o600);
  });

  it("reuses the token file on second boot (idempotent restart)", async () => {
    const { configPath, home } = await fixtureDir();
    const first = fakeConfig();
    const firstResolution = await ensureServerBearerToken({ config: first, configPath, env: {}, home });
    const firstToken = (await readFile(firstResolution.tokenFile!, "utf8")).trim();

    const second = fakeConfig();
    const secondResolution = await ensureServerBearerToken({ config: second, configPath, env: {}, home });
    expect(secondResolution.source).toBe("token-file");
    expect((await readFile(firstResolution.tokenFile!, "utf8")).trim()).toBe(firstToken);
    expect((second as { security?: { apiBearerToken?: string } }).security?.apiBearerToken).toBe(firstToken);
  });

  it("shares one canonical token across config directories under the same home, distinct across homes", async () => {
    const a = await fixtureDir();
    const b = await fixtureDir();
    await ensureServerBearerToken({ config: fakeConfig(), configPath: a.configPath, env: {}, home: a.home });
    // A second config under the SAME home reuses the canonical token:
    // every surface reads the one file, whichever config started the daemon.
    const secondResolution = await ensureServerBearerToken({ config: fakeConfig(), configPath: b.configPath, env: {}, home: a.home });
    expect(secondResolution.source).toBe("token-file");
    const tokenA = (await readFile(serverTokenFilePath(a.configPath, {}, a.home), "utf8")).trim();
    // A different home provisions its own token.
    await ensureServerBearerToken({ config: fakeConfig(), configPath: b.configPath, env: {}, home: b.home });
    const tokenOtherHome = (await readFile(serverTokenFilePath(b.configPath, {}, b.home), "utf8")).trim();
    expect(tokenOtherHome).not.toBe(tokenA);
  });

  it("configured config token wins: no token file is written and config is untouched", async () => {
    const { configPath, home } = await fixtureDir();
    const config = fakeConfig("configured-token-value");
    const resolution = await ensureServerBearerToken({ config, configPath, env: {}, home });
    expect(resolution).toEqual({ source: "configured", tokenFile: null });
    expect(configuredBearerToken(config, {})).toBe("configured-token-value");
    await expect(readFile(serverTokenFilePath(configPath, {}, home), "utf8")).rejects.toThrow();
  });

  it("SCCE_API_BEARER_TOKEN env token wins: no token file is written", async () => {
    const { configPath, home } = await fixtureDir();
    const resolution = await ensureServerBearerToken({
      config: fakeConfig(), configPath, env: { SCCE_API_BEARER_TOKEN: "env-token-value" }
    });
    expect(resolution).toEqual({ source: "configured", tokenFile: null });
    await expect(readFile(serverTokenFilePath(configPath, {}, home), "utf8")).rejects.toThrow();
  });

  it("a token file never overrides a configured token, and its content is left alone", async () => {
    const { configPath, home } = await fixtureDir();
    const tokenFile = serverTokenFilePath(configPath, {}, home);
    await mkdir(path.dirname(tokenFile), { recursive: true });
    await writeFile(tokenFile, "file-token-that-must-not-win\n", { mode: 0o600 });
    const config = fakeConfig("configured-token-value");
    const resolution = await ensureServerBearerToken({ config, configPath, env: {}, home });
    expect(resolution.source).toBe("configured");
    expect((config as { security?: { apiBearerToken?: string } }).security?.apiBearerToken).toBe("configured-token-value");
    expect((await readFile(tokenFile, "utf8")).trim()).toBe("file-token-that-must-not-win");
  });

  it("honours SCCE_TOKEN_FILE for provisioning, creating parent directories", async () => {
    const { dir, configPath } = await fixtureDir();
    const tokenFile = path.join(dir, "nested", "daemon.token");
    const config = fakeConfig();
    const resolution = await ensureServerBearerToken({ config, configPath, env: { SCCE_TOKEN_FILE: tokenFile } });
    expect(resolution).toEqual({ source: "generated", tokenFile });
    expect((await readFile(tokenFile, "utf8")).trim().length).toBeGreaterThanOrEqual(32);
    expect((await stat(tokenFile)).mode & 0o777).toBe(0o600);
  });

  it("repairs an empty or whitespace-only token file instead of installing an empty secret", async () => {
    const { configPath, home } = await fixtureDir();
    const tokenFile = serverTokenFilePath(configPath, {}, home);
    await mkdir(path.dirname(tokenFile), { recursive: true });
    await writeFile(tokenFile, "  \n", { mode: 0o600 });
    const config = fakeConfig();
    const resolution = await ensureServerBearerToken({ config, configPath, env: {}, home });
    expect(resolution.source).toBe("generated");
    const repaired = (await readFile(tokenFile, "utf8")).trim();
    expect(repaired.length).toBeGreaterThanOrEqual(32);
    expect((config as { security?: { apiBearerToken?: string } }).security?.apiBearerToken).toBe(repaired);
  });

  it("tightens permissions when reusing a token file that was created loose", async () => {
    const { configPath, home } = await fixtureDir();
    const tokenFile = serverTokenFilePath(configPath, {}, home);
    await mkdir(path.dirname(tokenFile), { recursive: true });
    await writeFile(tokenFile, "existing-token-with-plenty-of-length\n", { mode: 0o644 });
    const resolution = await ensureServerBearerToken({ config: fakeConfig(), configPath, env: {}, home });
    expect(resolution.source).toBe("token-file");
    expect((await stat(tokenFile)).mode & 0o777).toBe(0o600);
  });

  it("trims a trailing newline from a reused token file", async () => {
    const { configPath, home } = await fixtureDir();
    const tokenFile = serverTokenFilePath(configPath, {}, home);
    await mkdir(path.dirname(tokenFile), { recursive: true });
    await writeFile(tokenFile, "token-with-trailing-newline-0123456789\n", { mode: 0o600 });
    const config = fakeConfig();
    await ensureServerBearerToken({ config, configPath, env: {}, home });
    expect((config as { security?: { apiBearerToken?: string } }).security?.apiBearerToken)
      .toBe("token-with-trailing-newline-0123456789");
  });
});

describe("provisioned token authentication", () => {
  it("bearerAuthorized accepts the provisioned token exactly like a configured one and rejects others", async () => {
    const { configPath, home } = await fixtureDir();
    const config = fakeConfig();
    await ensureServerBearerToken({ config, configPath, env: {}, home });
    const token = (config as { security?: { apiBearerToken?: string } }).security!.apiBearerToken!;
    const reqWith = (authorization?: string) => ({ headers: { authorization } }) as never;
    expect(bearerAuthorized(reqWith(`Bearer ${token}`), config)).toBe(true);
    expect(bearerAuthorized(reqWith("Bearer wrong-token-value"), config)).toBe(false);
    expect(bearerAuthorized(reqWith(undefined), config)).toBe(false);
    expect(bearerAuthorized(reqWith(token), config)).toBe(false);
  });
});

// HTTP-level contract, exercised with raw http requests so the test setup's
// fetch wrapper (which auto-attaches a bearer token) cannot mask a missing
// Authorization header.
const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))));
});

function rawRequest(base: string, method: string, requestPath: string, authorization?: string): Promise<{ status: number; body: string }> {
  const url = new URL(requestPath, base);
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      hostname: url.hostname, port: url.port, path: url.pathname, method,
      headers: authorization ? { authorization } : {}
    }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(chunk as Buffer));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    req.end();
  });
}

async function startDaemonFixture(): Promise<{ base: string; token: string }> {
  const { configPath, home } = await fixtureDir();
  const config = fakeConfig();
  const resolution = await ensureServerBearerToken({ config, configPath, env: {}, home });
  const token = (await readFile(resolution.tokenFile!, "utf8")).trim();
  const readiness = createRuntimeStartupReadiness();
  readiness.disable();
  const runtime = {
    storage: {
      status: async () => ({
        schema: "scce.postgres.status.v1", ok: true, connected: true, detail: "readiness",
        activeBrain: { activeBrainVersion: "brain-one", activeImportRunIds: ["import-one"] },
        countSemantics: "postgres_schema_readiness"
      }),
      migrate: async () => undefined,
      verify: async () => ({ ok: true })
    }
  };
  const context = { runtime, config, configPath, startupReadiness: readiness } as unknown as ApiContext;
  const server = createServer((req, res) => { void handleRequest(req, res, context); });
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fixture server has no TCP address");
  return { base: `http://127.0.0.1:${address.port}`, token };
}

describe("daemon discovery contract over HTTP", () => {
  it("readiness is readable without a token while a mutating route still 401s without one", async () => {
    const { base, token } = await startDaemonFixture();

    const ready = await rawRequest(base, "GET", "/api/ready");
    expect(ready.status).toBe(200);
    expect(JSON.parse(ready.body)).toMatchObject({ ok: true, warmup: { phase: "disabled" } });

    const health = await rawRequest(base, "GET", "/health");
    expect(health.status).not.toBe(401);

    const denied = await rawRequest(base, "POST", "/api/db/init");
    expect(denied.status).toBe(401);

    const wrongToken = await rawRequest(base, "POST", "/api/db/init", "Bearer not-the-daemon-token");
    expect(wrongToken.status).toBe(401);

    const allowed = await rawRequest(base, "POST", "/api/db/init", `Bearer ${token}`);
    expect(allowed.status).toBe(200);
    expect(JSON.parse(allowed.body)).toMatchObject({ ok: true });
  });
});
