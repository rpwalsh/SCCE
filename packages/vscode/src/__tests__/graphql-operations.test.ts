// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The extension speaks to the server by operation NAME only (client.ts sends
 * { operationName, variables }); the server resolves names from its persisted
 * operation registry (packages/server/operations.json). If a name the client
 * sends is ever renamed or dropped server-side, every call fails at runtime --
 * this test makes that drift a build-time failure instead. It also pins the
 * extension's own operations.graphql (the human-readable document copy) to
 * the same registry so the three sources cannot silently diverge.
 */
const registry = JSON.parse(readFileSync(path.resolve(process.cwd(), "packages/server/operations.json"), "utf8")) as Record<string, string>;
const clientSource = readFileSync(path.resolve(process.cwd(), "packages/vscode/src/client.ts"), "utf8");
const operationsDocument = readFileSync(path.resolve(process.cwd(), "packages/vscode/graphql/operations.graphql"), "utf8");

function clientOperationNames(): string[] {
  return [...new Set([...clientSource.matchAll(/"(Vscode\w+)"/g)].map(match => match[1]!))].sort();
}

function declaredOperationNames(): string[] {
  return [...new Set([...operationsDocument.matchAll(/(?:query|mutation|subscription)\s+(Vscode\w+)/g)].map(match => match[1]!))].sort();
}

describe("VS Code GraphQL operation wiring", () => {
  it("every operation name the client sends resolves in the server registry", () => {
    const names = clientOperationNames();
    expect(names.length).toBeGreaterThan(20);
    for (const name of names) {
      expect(registry, `server registry is missing client operation ${name}`).toHaveProperty(name);
      expect(typeof registry[name]).toBe("string");
      expect(registry[name]).toContain(name);
    }
  });

  it("every operation declared in operations.graphql resolves in the server registry", () => {
    const names = declaredOperationNames();
    expect(names.length).toBeGreaterThan(20);
    for (const name of names) {
      expect(registry, `server registry is missing declared operation ${name}`).toHaveProperty(name);
    }
  });

  it("the client sends no operation that operations.graphql does not declare", () => {
    const declared = new Set(declaredOperationNames());
    for (const name of clientOperationNames()) {
      expect(declared, `client sends ${name} but operations.graphql does not declare it`).toContain(name);
    }
  });
});
