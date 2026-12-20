// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../extension.js";
import { Uri, __vscodeStub } from "./fixtures/vscode-stub.js";

class FakeMemento {
  private values = new Map<string, unknown>();
  get<T>(key: string, defaultValue?: T): T | undefined {
    return (this.values.has(key) ? this.values.get(key) : defaultValue) as T | undefined;
  }
  async update(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.values.delete(key);
    else this.values.set(key, structuredClone(value));
  }
  keys(): string[] { return [...this.values.keys()]; }
}

class FakeSecrets {
  private values = new Map<string, string>();
  async store(key: string, value: string): Promise<void> { this.values.set(key, value); }
  async get(key: string): Promise<string | undefined> { return this.values.get(key); }
  async delete(key: string): Promise<void> { this.values.delete(key); }
}

function fakeContext(): { context: never; secrets: FakeSecrets; subscriptions: unknown[] } {
  const secrets = new FakeSecrets();
  const subscriptions: unknown[] = [];
  const context = {
    subscriptions,
    extensionUri: Uri.file("/ext"),
    extensionPath: "/ext",
    workspaceState: new FakeMemento(),
    globalState: new FakeMemento(),
    secrets,
    storageUri: Uri.file("/ext/storage"),
    globalStorageUri: Uri.file("/ext/global-storage"),
    logUri: Uri.file("/ext/logs"),
    extensionMode: 3,
    extension: { id: "walsh-technical-group.scce-vscode", packageJSON: {} },
    asAbsolutePath: (relative: string) => `/ext/${relative}`,
    environmentVariableCollection: { persistent: true },
    languageModelAccessInformation: {}
  };
  return { context: context as never, secrets, subscriptions };
}

const manifest = JSON.parse(readFileSync(path.resolve(process.cwd(), "packages/vscode/package.json"), "utf8")) as {
  contributes: { commands: Array<{ command: string }> };
};

describe("extension activation", () => {
  beforeEach(() => __vscodeStub.reset());

  it("registers every command the manifest contributes, and no extras", async () => {
    const { context, subscriptions } = fakeContext();
    await activate(context);
    const contributed = manifest.contributes.commands.map(row => row.command).sort();
    expect(contributed.length).toBeGreaterThan(0);
    expect([...__vscodeStub.state.commands.keys()].sort()).toEqual(contributed);
    expect(subscriptions.length).toBeGreaterThan(0);
  });

  it("registers the chat view, task timeline, patch preview provider, and chat participant", async () => {
    const { context } = fakeContext();
    await activate(context);
    expect(__vscodeStub.state.webviewProviders.has("scce.chat")).toBe(true);
    expect(__vscodeStub.state.treeProviders.has("scce.taskTimeline")).toBe(true);
    expect(__vscodeStub.state.contentProviders.has("scce-patch-preview")).toBe(true);
    expect(__vscodeStub.state.chatHandlers.has("scce.chat")).toBe(true);
    expect(__vscodeStub.state.codeActionProviders.length).toBeGreaterThan(0);
  });

  it("creates the output channel and a visible status bar item wired to readiness", async () => {
    const { context } = fakeContext();
    await activate(context);
    expect(__vscodeStub.state.outputChannels.map(channel => channel.name)).toContain("SCCE");
    const status = __vscodeStub.state.statusBarItems[0];
    expect(status?.command).toBe("scce.checkReadiness");
    expect(status?.visible).toBe(true);
  });

  it("setServerToken stores a trimmed token in secrets", async () => {
    const { context, secrets } = fakeContext();
    await activate(context);
    __vscodeStub.state.inputBoxAnswer = "  token-abc  ";
    await __vscodeStub.state.commands.get("scce.setServerToken")!();
    expect(await secrets.get("scce.serverToken.v1")).toBe("token-abc");
    expect(__vscodeStub.state.informationMessages).toContain("scce.server.token.stored");
  });

  it("setServerToken with an empty answer removes the stored token, and cancelling changes nothing", async () => {
    const { context, secrets } = fakeContext();
    await activate(context);
    await secrets.store("scce.serverToken.v1", "existing");
    __vscodeStub.state.inputBoxAnswer = "   ";
    await __vscodeStub.state.commands.get("scce.setServerToken")!();
    expect(await secrets.get("scce.serverToken.v1")).toBeUndefined();
    expect(__vscodeStub.state.informationMessages).toContain("scce.server.token.removed");

    await secrets.store("scce.serverToken.v1", "kept");
    __vscodeStub.state.inputBoxAnswer = undefined;
    await __vscodeStub.state.commands.get("scce.setServerToken")!();
    expect(await secrets.get("scce.serverToken.v1")).toBe("kept");
  });

  it("checkReadiness reports unavailable when no server answers, without throwing", async () => {
    __vscodeStub.state.configuration.set("scce.daemonCommand", "true");
    __vscodeStub.state.configuration.set("scce.daemonReadyTimeoutMs", 1000);
    const { context } = fakeContext();
    await activate(context);
    const status = __vscodeStub.state.statusBarItems[0]!;
    await __vscodeStub.state.commands.get("scce.checkReadiness")!();
    expect(status.text).toBe("$(error) scce.unavailable");
  });

  it("deactivate is a safe no-op after activation", async () => {
    const { context } = fakeContext();
    await activate(context);
    expect(() => deactivate()).not.toThrow();
  });
});
