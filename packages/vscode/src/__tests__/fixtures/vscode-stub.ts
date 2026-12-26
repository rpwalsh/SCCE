// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Recording stub of the VS Code extension-host API, aliased in for the
 * "vscode" module by the root vitest config so the host-bound modules
 * (extension.ts, chat-participant.ts, chat-view.ts) can be unit-tested
 * outside the extension host. It implements only the surface those modules
 * actually call (enumerated from their source), with real listener/registry
 * semantics where behavior depends on them: registered commands and chat
 * handlers are captured so tests can invoke them, EventEmitter delivers to
 * subscribers, and the show* dialogs return test-canned answers.
 */

export interface DisposableLike { dispose(): void }

function disposable(fn?: () => void): DisposableLike {
  let disposed = false;
  return { dispose() { if (!disposed) { disposed = true; fn?.(); } } };
}

export class EventEmitter<T> {
  private listeners = new Set<(value: T) => void>();
  readonly event = (listener: (value: T) => void): DisposableLike => {
    this.listeners.add(listener);
    return disposable(() => this.listeners.delete(listener));
  };
  fire(value: T): void { for (const listener of [...this.listeners]) listener(value); }
  dispose(): void { this.listeners.clear(); }
}

export class Uri {
  private constructor(
    readonly scheme: string,
    readonly path: string,
    readonly fsPath: string
  ) {}
  static file(path: string): Uri { return new Uri("file", path, path); }
  static parse(value: string): Uri {
    const match = /^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$/.exec(value);
    return new Uri(match?.[1] ?? "file", match?.[2] ?? value, match?.[2] ?? value);
  }
  static from(components: { scheme: string; path?: string; fsPath?: string }): Uri {
    return new Uri(components.scheme, components.path ?? components.fsPath ?? "", components.fsPath ?? components.path ?? "");
  }
  static joinPath(base: Uri, ...parts: string[]): Uri {
    const joined = [base.path.replace(/\/+$/, ""), ...parts.map(part => part.replace(/^\/+/, ""))].join("/");
    return new Uri(base.scheme, joined, joined);
  }
  toString(): string { return `${this.scheme}:${this.path}`; }
}

export class ThemeIcon {
  constructor(readonly id: string, readonly color?: unknown) {}
}

export class TreeItem {
  constructor(public label?: string, public collapsibleState?: number) {}
  description?: string;
  tooltip?: string;
  iconPath?: unknown;
  contextValue?: string;
  command?: unknown;
}

export class CodeAction {
  constructor(public title: string, public kind?: { value: string }) {}
  edit?: unknown;
  command?: unknown;
  diagnostics?: unknown[];
  isPreferred?: boolean;
}

export const CodeActionKind = { QuickFix: { value: "quickfix" }, Refactor: { value: "refactor" }, Source: { value: "source" } };
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const ProgressLocation = { SourceControl: 1, Window: 10, Notification: 15 };
export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };
export const ViewColumn = { Beside: -2, Active: -1, One: 1, Two: 2 };

export interface RecordedOutputChannel {
  name: string;
  lines: string[];
  appendLine(value: string): void;
  append(value: string): void;
  show(): void;
  hide(): void;
  clear(): void;
  dispose(): void;
}

export interface RecordedStatusBarItem {
  alignment: number;
  priority: number | undefined;
  text: string;
  tooltip: string | undefined;
  command: string | undefined;
  visible: boolean;
  show(): void;
  hide(): void;
  dispose(): void;
}

interface StubState {
  commands: Map<string, (...args: never[]) => unknown>;
  executedCommands: Array<{ command: string; args: unknown[] }>;
  chatHandlers: Map<string, (...args: never[]) => unknown>;
  treeProviders: Map<string, unknown>;
  webviewProviders: Map<string, unknown>;
  contentProviders: Map<string, unknown>;
  codeActionProviders: unknown[];
  outputChannels: RecordedOutputChannel[];
  statusBarItems: RecordedStatusBarItem[];
  configuration: Map<string, unknown>;
  workspaceFolders: Array<{ uri: Uri; name: string; index: number }> | undefined;
  diagnostics: Map<string, unknown[]>;
  inputBoxAnswer: string | undefined;
  warningMessageAnswer: string | undefined;
  quickPickAnswer: unknown;
  openDialogAnswer: Uri[] | undefined;
  informationMessages: string[];
  errorMessages: string[];
  progressTitles: string[];
}

const state: StubState = {
  commands: new Map(),
  executedCommands: [],
  chatHandlers: new Map(),
  treeProviders: new Map(),
  webviewProviders: new Map(),
  contentProviders: new Map(),
  codeActionProviders: [],
  outputChannels: [],
  statusBarItems: [],
  configuration: new Map(),
  workspaceFolders: undefined,
  diagnostics: new Map(),
  inputBoxAnswer: undefined,
  warningMessageAnswer: undefined,
  quickPickAnswer: undefined,
  openDialogAnswer: undefined,
  informationMessages: [],
  errorMessages: [],
  progressTitles: []
};

/** Test control handle: reset between tests, seed dialog answers, inspect registrations. */
export const __vscodeStub = {
  state,
  reset(): void {
    state.commands.clear();
    state.executedCommands.length = 0;
    state.chatHandlers.clear();
    state.treeProviders.clear();
    state.webviewProviders.clear();
    state.contentProviders.clear();
    state.codeActionProviders.length = 0;
    state.outputChannels.length = 0;
    state.statusBarItems.length = 0;
    state.configuration.clear();
    state.workspaceFolders = undefined;
    state.diagnostics.clear();
    state.inputBoxAnswer = undefined;
    state.warningMessageAnswer = undefined;
    state.quickPickAnswer = undefined;
    state.openDialogAnswer = undefined;
    state.informationMessages.length = 0;
    state.errorMessages.length = 0;
    state.progressTitles.length = 0;
  }
};

export const window = {
  createOutputChannel(name: string): RecordedOutputChannel {
    const channel: RecordedOutputChannel = {
      name,
      lines: [],
      appendLine(value: string) { channel.lines.push(value); },
      append(value: string) { channel.lines.push(value); },
      show() {},
      hide() {},
      clear() { channel.lines.length = 0; },
      dispose() {}
    };
    state.outputChannels.push(channel);
    return channel;
  },
  createStatusBarItem(alignment: number, priority?: number): RecordedStatusBarItem {
    const item: RecordedStatusBarItem = {
      alignment, priority, text: "", tooltip: undefined, command: undefined, visible: false,
      show() { item.visible = true; },
      hide() { item.visible = false; },
      dispose() {}
    };
    state.statusBarItems.push(item);
    return item;
  },
  registerTreeDataProvider(id: string, provider: unknown): DisposableLike {
    state.treeProviders.set(id, provider);
    return disposable(() => state.treeProviders.delete(id));
  },
  registerWebviewViewProvider(id: string, provider: unknown): DisposableLike {
    state.webviewProviders.set(id, provider);
    return disposable(() => state.webviewProviders.delete(id));
  },
  showInputBox: async (): Promise<string | undefined> => state.inputBoxAnswer,
  showWarningMessage: async (): Promise<string | undefined> => state.warningMessageAnswer,
  showQuickPick: async (): Promise<unknown> => state.quickPickAnswer,
  showOpenDialog: async (): Promise<Uri[] | undefined> => state.openDialogAnswer,
  showInformationMessage: async (message: string): Promise<undefined> => { state.informationMessages.push(message); return undefined; },
  showErrorMessage: async (message: string): Promise<undefined> => { state.errorMessages.push(message); return undefined; },
  withProgress: async (options: { title?: string }, task: (progress: { report(value: unknown): void }) => unknown): Promise<unknown> => {
    state.progressTitles.push(options.title ?? "");
    return task({ report() {} });
  },
  activeTextEditor: undefined as unknown
};

export const commands = {
  registerCommand(id: string, handler: (...args: never[]) => unknown): DisposableLike {
    state.commands.set(id, handler);
    return disposable(() => state.commands.delete(id));
  },
  async executeCommand(command: string, ...args: unknown[]): Promise<unknown> {
    state.executedCommands.push({ command, args });
    const handler = state.commands.get(command);
    return handler ? handler(...(args as never[])) : undefined;
  }
};

export const workspace = {
  get workspaceFolders(): StubState["workspaceFolders"] { return state.workspaceFolders; },
  registerTextDocumentContentProvider(scheme: string, provider: unknown): DisposableLike {
    state.contentProviders.set(scheme, provider);
    return disposable(() => state.contentProviders.delete(scheme));
  },
  getConfiguration(section?: string): { get<T>(key: string, defaultValue?: T): T | undefined; update(key: string, value: unknown): Promise<void> } {
    const prefix = section ? `${section}.` : "";
    return {
      get<T>(key: string, defaultValue?: T): T | undefined {
        const value = state.configuration.get(`${prefix}${key}`);
        return (value === undefined ? defaultValue : value) as T | undefined;
      },
      async update(key: string, value: unknown): Promise<void> { state.configuration.set(`${prefix}${key}`, value); }
    };
  },
  asRelativePath(path: string | Uri): string {
    const value = typeof path === "string" ? path : path.fsPath;
    const root = state.workspaceFolders?.[0]?.uri.fsPath;
    return root && value.startsWith(root) ? value.slice(root.length).replace(/^\//, "") : value;
  },
  fs: {
    async readFile(uri: Uri): Promise<Uint8Array> { throw new Error(`stub fs has no file: ${uri.fsPath}`); },
    async writeFile(): Promise<void> {},
    async stat(): Promise<{ type: number; ctime: number; mtime: number; size: number }> { return { type: 1, ctime: 0, mtime: 0, size: 0 }; },
    async readDirectory(): Promise<Array<[string, number]>> { return []; }
  },
  onDidChangeConfiguration: (): DisposableLike => disposable(),
  onDidChangeWorkspaceFolders: (): DisposableLike => disposable()
};

export const languages = {
  registerCodeActionsProvider(selector: unknown, provider: unknown): DisposableLike {
    state.codeActionProviders.push({ selector, provider });
    return disposable();
  },
  getDiagnostics(uri?: Uri): unknown[] {
    if (uri) return state.diagnostics.get(uri.toString()) ?? [];
    return [...state.diagnostics.entries()].map(([resource, diagnostics]) => ({ resource, diagnostics }));
  }
};

export const chat = {
  createChatParticipant(id: string, handler: (...args: never[]) => unknown): { id: string; iconPath?: unknown; followupProvider?: unknown; dispose(): void } {
    state.chatHandlers.set(id, handler);
    return { id, dispose() { state.chatHandlers.delete(id); } };
  }
};

export class Range {
  constructor(readonly start: unknown, readonly end: unknown) {}
}
export class Selection extends Range {}
export class Position {
  constructor(readonly line: number, readonly character: number) {}
}
