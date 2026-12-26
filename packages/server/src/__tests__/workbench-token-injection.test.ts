// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { afterEach, describe, expect, it } from "vitest";
import { resolvedApiBearerToken } from "../http-auth.js";
import { WORKBENCH_TOKEN_PLACEHOLDER, injectWorkbenchToken } from "../workbench-assets.js";

// The daemon serves its own workbench page; disk clients read the token
// file, and the served page carries the token in a meta placeholder the
// server fills at serve time. These tests pin the injection contract the
// workbench client relies on: the placeholder never survives serving, a
// token-less daemon serves an empty value (which the client treats as
// "no token"), and non-HTML assets are never rewritten.

const HTML = `<meta name="scce-bearer-token" content="${WORKBENCH_TOKEN_PLACEHOLDER}" />`;
const configWith = (apiBearerToken?: string) => ({ security: { apiBearerToken } }) as never;

const savedEnv = process.env.SCCE_API_BEARER_TOKEN;
afterEach(() => {
  if (savedEnv === undefined) delete process.env.SCCE_API_BEARER_TOKEN;
  else process.env.SCCE_API_BEARER_TOKEN = savedEnv;
});

describe("injectWorkbenchToken", () => {
  it("replaces the placeholder with the resolved token in HTML", () => {
    const out = injectWorkbenchToken(Buffer.from(HTML), "text/html; charset=utf-8", "tok-123");
    expect(out.toString("utf8")).toBe(`<meta name="scce-bearer-token" content="tok-123" />`);
  });

  it("replaces every occurrence, not just the first", () => {
    const body = Buffer.from(`${HTML}<script>window.x="${WORKBENCH_TOKEN_PLACEHOLDER}"</script>`);
    const out = injectWorkbenchToken(body, "text/html", "tok-123").toString("utf8");
    expect(out).not.toContain(WORKBENCH_TOKEN_PLACEHOLDER);
    expect(out.match(/tok-123/g)).toHaveLength(2);
  });

  it("serves an empty value when the daemon has no token, so the placeholder never reaches the client", () => {
    const out = injectWorkbenchToken(Buffer.from(HTML), "text/html", undefined);
    expect(out.toString("utf8")).toBe(`<meta name="scce-bearer-token" content="" />`);
  });

  it("leaves non-HTML assets byte-identical even when they contain the placeholder text", () => {
    const body = Buffer.from(`const marker = "${WORKBENCH_TOKEN_PLACEHOLDER}";`);
    const out = injectWorkbenchToken(body, "text/javascript; charset=utf-8", "tok-123");
    expect(out.equals(body)).toBe(true);
  });

  it("leaves HTML without the placeholder byte-identical", () => {
    const body = Buffer.from("<html><head><title>SCCE</title></head></html>");
    expect(injectWorkbenchToken(body, "text/html", "tok-123").equals(body)).toBe(true);
  });
});

describe("resolvedApiBearerToken", () => {
  it("returns the configured token", () => {
    delete process.env.SCCE_API_BEARER_TOKEN;
    expect(resolvedApiBearerToken(configWith("configured-token"))).toBe("configured-token");
  });

  it("falls back to the environment token when none is configured", () => {
    process.env.SCCE_API_BEARER_TOKEN = "env-token";
    expect(resolvedApiBearerToken(configWith(undefined))).toBe("env-token");
    expect(resolvedApiBearerToken(undefined)).toBe("env-token");
  });

  it("prefers the configured token over the environment", () => {
    process.env.SCCE_API_BEARER_TOKEN = "env-token";
    expect(resolvedApiBearerToken(configWith("configured-token"))).toBe("configured-token");
  });

  it("returns undefined when no token is in force anywhere", () => {
    delete process.env.SCCE_API_BEARER_TOKEN;
    expect(resolvedApiBearerToken(configWith(undefined))).toBeUndefined();
    expect(resolvedApiBearerToken(undefined)).toBeUndefined();
    expect(resolvedApiBearerToken(configWith(""))).toBeUndefined();
  });
});
