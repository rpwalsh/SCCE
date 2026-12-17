// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { TestContext } from "vitest";
import { findCodeVerifierCapability, type CodeVerifierCapability } from "../../code-verifier-discovery.js";

export type AvailableCodeVerifierCapability = Extract<CodeVerifierCapability, { status: "available" }>;

/**
 * Native-toolchain gate for tests that execute a real compiler/interpreter.
 * A missing toolchain is an environment fact, not a product failure: skip
 * with the discovery reason. Machines that are supposed to have the
 * toolchains (the author's, a release gate) set
 * SCCE_REQUIRE_NATIVE_TOOLCHAINS=1, which turns the skip into a failure so
 * coverage cannot silently evaporate there.
 */
export async function requireNativeToolchains(
  context: TestContext,
  ...languageIds: readonly string[]
): Promise<AvailableCodeVerifierCapability[]> {
  const capabilities = await Promise.all(languageIds.map(languageId => findCodeVerifierCapability(languageId)));
  const missing = capabilities.filter(capability => capability.status !== "available");
  if (missing.length) {
    const detail = missing.map(capability =>
      `${capability.languageId} (${capability.status === "unavailable" ? capability.reason : "unavailable"})`).join(", ");
    if (process.env.SCCE_REQUIRE_NATIVE_TOOLCHAINS === "1") {
      throw new Error(`native toolchain unavailable: ${detail}; SCCE_REQUIRE_NATIVE_TOOLCHAINS=1 forbids skipping`);
    }
    context.skip(`native toolchain unavailable: ${detail}`);
  }
  return capabilities as AvailableCodeVerifierCapability[];
}

export async function requireNativeToolchain(
  context: TestContext,
  languageId: string
): Promise<AvailableCodeVerifierCapability> {
  const [capability] = await requireNativeToolchains(context, languageId);
  return capability!;
}

/** Python command for this platform when discovery has not run: python3 off Windows. */
export function pythonCommand(): string {
  return process.platform === "win32" ? "python" : "python3";
}

/** Discovered Python command, falling back to the platform name. */
export async function discoveredPythonCommand(): Promise<string> {
  const capability = await findCodeVerifierCapability("python");
  return capability.status === "available" ? capability.verifier.command : pythonCommand();
}
