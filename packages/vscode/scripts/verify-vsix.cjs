// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

/** Verify the packaged VSIX exists, matches its sha256 sidecar, and is a real zip. */
function main() {
  const extensionPath = path.resolve(__dirname, "..");
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionPath, "package.json"), "utf8"));
  const packagePath = path.resolve(extensionPath, "..", "..", "artifacts", `scce-vscode-${manifest.version}.vsix`);
  if (!fs.existsSync(packagePath)) {
    console.error(`missing ${packagePath}; run: pnpm --dir packages/vscode package`);
    process.exitCode = 1;
    return;
  }
  const bytes = fs.readFileSync(packagePath);
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  const sidecar = fs.existsSync(`${packagePath}.sha256`)
    ? fs.readFileSync(`${packagePath}.sha256`, "utf8").trim().split(/\s+/u)[0] : undefined;
  const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const ok = isZip && sidecar === digest;
  console.log(JSON.stringify({ vsix: packagePath, bytes: bytes.length, sha256: digest, sidecarMatches: sidecar === digest, isZip, ok }, null, 2));
  if (!ok) process.exitCode = 1;
}

main();
