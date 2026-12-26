// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Placeholder the workbench's index.html carries in its
 * `scce-bearer-token` meta tag. The daemon replaces it with the resolved
 * bearer token when serving the page (routes-http.ts), so the served
 * workbench connects with no token pasting -- the browser equivalent of
 * disk clients reading the token file. The string is deliberately
 * distinctive: it must never appear in a built asset for any other reason,
 * and the client treats the unreplaced placeholder as "no token".
 */
export const WORKBENCH_TOKEN_PLACEHOLDER = "__SCCE_BEARER_TOKEN__";

export function injectWorkbenchToken(body: Buffer, contentType: string, token: string | undefined): Buffer {
  if (!contentType.startsWith("text/html") || !body.includes(WORKBENCH_TOKEN_PLACEHOLDER)) return body;
  return Buffer.from(body.toString("utf8").split(WORKBENCH_TOKEN_PLACEHOLDER).join(token ?? ""), "utf8");
}

const root = fileURLToPath(new URL("../../workbench/dist/", import.meta.url));
const mediaTypes: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
export async function readWorkbenchAsset(pathname: string) {
  let relative: string;
  try { relative = decodeURIComponent(pathname.replace(/^\/(?:scce\/)?workbench\//u, "")) || "index.html"; }
  catch { return missing(); }
  if (relative.includes("\\") || relative.split("/").some(part => part === ".." || part.startsWith(".")) || relative.includes("\0")) return missing();
  const contentType = mediaTypes[path.extname(relative)];
  if (!contentType) return missing();
  try {
    const [resolvedRoot, resolvedFile] = await Promise.all([realpath(root), realpath(path.join(root, relative))]);
    const local = path.relative(resolvedRoot, resolvedFile);
    if (local.startsWith("..") || path.isAbsolute(local)) return missing();
    return { status: 200, contentType, body: await readFile(resolvedFile) };
  } catch { return missing(); }
}
function missing() { return { status: 404, contentType: "text/plain; charset=utf-8", body: Buffer.from("Workbench asset not found. Run pnpm build.") }; }
