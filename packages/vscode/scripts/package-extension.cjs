// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createVSIX } = require("@vscode/vsce");

/**
 * VSIX release path (item 72):
 *   pnpm --dir packages/vscode package          build + versioned VSIX + sha256 sidecar
 *   pnpm --dir packages/vscode package:verify   re-check the artifact and its hash
 *   code --install-extension artifacts/scce-vscode-<version>.vsix
 * Publishing to a marketplace is a separate, deliberate step (vsce publish)
 * and is never done by this script.
 */
async function main() {
  const extensionPath = path.resolve(__dirname, "..");
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionPath, "package.json"), "utf8"));
  if (!manifest.version || !manifest.publisher) throw new Error("package.json must declare version and publisher");
  const entry = path.join(extensionPath, manifest.main);
  if (!fs.existsSync(entry)) throw new Error(`built entry point missing: ${manifest.main} (run pnpm build first)`);
  const outputDirectory = path.resolve(extensionPath, "..", "..", "artifacts");
  const packagePath = path.join(outputDirectory, `scce-vscode-${manifest.version}.vsix`);
  const aliasPath = path.join(outputDirectory, "scce-vscode.vsix");

  fs.mkdirSync(outputDirectory, { recursive: true });
  await createVSIX({ cwd: extensionPath, packagePath });
  fs.copyFileSync(packagePath, aliasPath);
  const digest = crypto.createHash("sha256").update(fs.readFileSync(packagePath)).digest("hex");
  fs.writeFileSync(`${packagePath}.sha256`, `${digest}  ${path.basename(packagePath)}\n`);
  console.log(JSON.stringify({
    vsix: packagePath, alias: aliasPath, version: manifest.version, publisher: manifest.publisher,
    bytes: fs.statSync(packagePath).size, sha256: digest,
    install: `code --install-extension ${packagePath}`
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
