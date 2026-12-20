// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * The CLI command registry: one declaration per command, grouped for humans.
 * `scce help` renders the groups, `scce help <command>` (or
 * `scce <command> --help`) renders one entry, and `--json` renders this same
 * registry as data. Dispatch in index.ts must cover every name declared here;
 * the help test pins that the two cannot drift apart silently.
 */
export interface CliCommandHelp {
  name: string;
  group: string;
  summary: string;
  usage: string[];
}

export const CLI_GROUPS = [
  "Ask and inspect",
  "Learn",
  "Workspace and code",
  "Database and brain",
  "Operate"
] as const;

export const CLI_COMMANDS: CliCommandHelp[] = [
  { name: "turn", group: "Ask and inspect", summary: "Ask the brain one question; a decline is printed as an answer with its typed reason.", usage: ["scce turn [--detail=brief|normal|detailed|stepwise] [--session-id=<id>] <prompt>", "scce turn --workspace-code --path=<workspace-file> --diagnostic-code=<integer> <prompt>"] },
  { name: "ask", group: "Ask and inspect", summary: "Ask one question through the server API (auto-starts the daemon); the answer streams as it arrives and a decline exits 1.", usage: ["scce ask <prompt>"] },
  { name: "chat", group: "Ask and inspect", summary: "Interactive conversation through the server API (auto-starts the daemon); one server-side conversation per session, /exit or EOF ends it.", usage: ["scce chat"] },
  { name: "inspect", group: "Ask and inspect", summary: "Inspect brain, graph, evidence, traces, and legacy v2 artifacts.", usage: ["scce inspect <last|brain|graph|ingestion|codebase|self|language|graph-priors|language-memory|localization|corrections|math-spine|snapshot|proofs>", "scce inspect <import|source|evidence|trace> <id>", "scce inspect <v2-artifacts|stream|graph-shard|profile|ngram> <path> [limits]", "scce inspect topic <topic> [--question=<question>]", "scce inspect stream-topic <topic> [--path=<lookup-or-root>]"] },
  { name: "replay", group: "Ask and inspect", summary: "Replay a recorded episode.", usage: ["scce replay <episodeId>"] },
  { name: "benchmark", group: "Ask and inspect", summary: "Run a benchmark config.", usage: ["scce benchmark <config>"] },
  { name: "eval", group: "Ask and inspect", summary: "Release gate over a sealed run's objective records; exits 1 when the gate fails.", usage: ["scce eval gate <objective.jsonl> [--system=<id>] [--reference=<id>]"] },
  { name: "read", group: "Ask and inspect", summary: "Read an image with the model-free eye; optionally ingest the transcription.", usage: ["scce read image <file> [--language=<hint>] [--flatten-light] [--script=<id>] [--no-recall] [--ingest [--admit]]"] },
  { name: "language", group: "Ask and inspect", summary: "List learned language identities.", usage: ["scce language identities [--rebuild]"] },
  { name: "translation", group: "Ask and inspect", summary: "Compile cross-lingual translation seeds between two identities.", usage: ["scce translation compile <sourceIdentityId> <sourceScript> <targetIdentityId> <targetScript>"] },

  { name: "ingest", group: "Learn", summary: "Ingest a file or a project folder; wiki dumps have their own bounded pipeline.", usage: ["scce ingest <file-or-folder>", "scce ingest wiki <dump-path> --index=<index-path>", "scce ingest wiki firehose <dump-path>", "scce ingest wiki status [--stop|--clear-stop]"] },
  { name: "learn", group: "Learn", summary: "Review held material and consent to self-proposed learning.", usage: ["scce learn pending | confirm <id> | reject <id> | curriculum | pursue <planId>"] },
  { name: "corpus", group: "Learn", summary: "Inspect, route, and train from corpora (stored, Gutenberg, dialogue, OSS).", usage: ["scce corpus inspect <path>", "scce corpus ingest --dry-run <path>", "scce corpus route --fixture <path>", "scce corpus train stored --source-system=<wikipedia|gutenberg|dialogue|code> [limits]", "scce corpus train <gutenberg|dialogue|oss> <path> [limits]", "scce corpus train oss-github <https://github.com/owner/repo> --commit=<40-hex-sha> [limits]"] },
  { name: "train", group: "Learn", summary: "Train from a training config file.", usage: ["scce train <config>"] },
  { name: "codebase", group: "Learn", summary: "Ingest a repository or folder as a codebase.", usage: ["scce codebase ingest <repo-or-folder-path>"] },
  { name: "repo", group: "Learn", summary: "Inspect and graph a repository without training on it.", usage: ["scce repo inspect <path>", "scce repo graph <path>", "scce repo diagnostics --fixture <path>", "scce repo plan --dry-run <path>"] },
  { name: "hydrate", group: "Learn", summary: "Plan and import SCCE2 hydration fixtures.", usage: ["scce hydrate plan <scce2-fixture-path>", "scce hydrate import <scce2-fixture-path> --plan=<planId>", "scce hydrate status [--status=<path>]", "scce hydrate inspect <scce2-fixture-path> [--kind=<family> --id=<recordId>] [--trace=<traceId>]"] },
  { name: "scce2", group: "Learn", summary: "Inspect or import a legacy SCCE2 brain.", usage: ["scce scce2 inspect <v2-path> [--summary-only] [limits]", "scce scce2 import <v2-path> --summary-only", "scce scce2 import <v2-path> --heap-checkpoint-mb=<n> --status=<path> --stop-file=<path>"] },

  { name: "workspace", group: "Workspace and code", summary: "Initialize, ingest, ask about, and edit a workspace.", usage: ["scce workspace init <path>", "scce workspace ingest [path]", "scce workspace ask <question>", "scce workspace code <request> (alias of the coding-request plan; unauthorized and unexecuted)"] },
  { name: "code", group: "Workspace and code", summary: "Source-learned, compiler-gated patch loop for one file.", usage: ["scce code --path=<workspace-file> [--root=<dir>] [--attempts=3] [--validation-policy=<json>] <request>"] },
  { name: "project", group: "Workspace and code", summary: "Persisted project reports: summary, map, symbols, gaps, contradictions, tasks.", usage: ["scce project <summary|map|symbols|gaps|contradictions|tasks> [path]"] },
  { name: "brief", group: "Workspace and code", summary: "Workspace brief report.", usage: ["scce brief [path]"] },
  { name: "patch-plan", group: "Workspace and code", summary: "Workspace patch-plan report.", usage: ["scce patch-plan [path]"] },
  { name: "handoff", group: "Workspace and code", summary: "Workspace handoff report.", usage: ["scce handoff [path]"] },
  { name: "review", group: "Workspace and code", summary: "Workspace review report.", usage: ["scce review [path]"] },
  { name: "executive", group: "Workspace and code", summary: "Run or resume an explicitly authorized local task DAG.", usage: ["scce executive run <typed-goal.json>"] },

  { name: "db", group: "Database and brain", summary: "Database status, init, migrate, verify, stats, audit, backup/restore, and maintenance.", usage: ["scce db <status|init|migrate|verify|stats|audit>", "scce db contract [--sql]", "scce db backup --out=<brain.dump>", "scce db verify-backup --dump=<brain.dump>", "scce db restore --dump=<brain.dump> --confirm-database=<name> [--replace-schema]", "scce db consolidate-segmentation <plan.json> [--resume]", "scce db compact-unit-metadata [--batch-size=128] [--max-batches=100] [--after-id=<id>]", "scce db reset --confirm-local-dev-only"] },
  { name: "doctor", group: "Operate", summary: "Read-only environment and brain checks: node, memory/heap sizing, disk, pg tools, schema version.", usage: ["scce doctor [--config=<scce.config.json>]"] },
  { name: "ranker", group: "Database and brain", summary: "Sparse ranker lifecycle: init, evaluate, promote, export, import.", usage: ["scce ranker <init|evaluate|promote|export [file]|import <file> [--replace]> [--task-class=<id>]"] },
  { name: "relation-potential", group: "Database and brain", summary: "Fit, inspect, and promote relation-potential models.", usage: ["scce relation-potential fit [--promote] [--max-edges=N] | status | promote --model-id=<id>"] },
  { name: "calibration", group: "Database and brain", summary: "Fit a calibration model-set artifact from recorded observations; server boot installs it.", usage: ["scce calibration fit [--out=<path>] [--limit=N] [--dataset=<id>] | status [--out=<path>]"] },
  { name: "self-rewrite", group: "Database and brain", summary: "Propose a bounded self-rewrite toward a goal.", usage: ["scce self-rewrite propose --target=<goal> [--capability=<id>] [--path=<root>]"] },
  { name: "hygiene", group: "Database and brain", summary: "Source hygiene checks.", usage: ["scce hygiene [language-control]"] },

  { name: "settings", group: "Operate", summary: "Show and edit runtime settings in scce.config.json.", usage: ["scce settings show | get <key> | set <key> <value> | edit"] },
  { name: "model", group: "Operate", summary: "List, download, and remove local models.", usage: ["scce model list | download <org/name> [--clip] [--dtype=q8] | remove <org/name>"] },
  { name: "sensor", group: "Operate", summary: "Run a configured ingestion sensor.", usage: ["scce sensor run <id>"] },
  { name: "tools", group: "Operate", summary: "Configured connectors and document-tool diagnostics pointer.", usage: ["scce tools"] },
  { name: "demo", group: "Operate", summary: "Print the five-minute proof demo: init, compose, seed, ask, decline.", usage: ["scce demo [--json]"] },
  { name: "help", group: "Operate", summary: "Grouped command help, or one command's usage.", usage: ["scce help [command]", "scce <command> --help"] }
];

export function commandHelp(name: string): CliCommandHelp | undefined {
  return CLI_COMMANDS.find(command => command.name === name);
}

/** Closest command name for a typo, or undefined when nothing is close. */
export function suggestCommand(name: string): string | undefined {
  const scored = CLI_COMMANDS.map(command => ({ name: command.name, distance: editDistance(name, command.name) }))
    .filter(entry => entry.distance <= 2 || entry.name.startsWith(name) || name.startsWith(entry.name))
    .sort((a, b) => a.distance - b.distance);
  return scored[0]?.name;
}

export function renderHelp(topic?: string): string {
  if (topic) {
    const command = commandHelp(topic);
    if (!command) {
      const suggestion = suggestCommand(topic);
      return `unknown command: ${topic}${suggestion ? `\nDid you mean \`scce help ${suggestion}\`?` : ""}\n\n${renderHelp()}`;
    }
    return [
      `scce ${command.name} -- ${command.summary}`,
      "",
      "Usage:",
      ...command.usage.map(line => `  ${line}`),
      "",
      "Global flags: --config <path> | --config=<path>, --schema <name>, --json (machine-readable output where the command has a human rendering; most commands already print JSON)."
    ].join("\n") + "\n";
  }
  const lines = [
    "SCCE v3 CLI",
    "",
    "Usage: scce [--config <path>] [--schema <name>] [--json] <command> [args]",
    "       scce help [command]    per-command usage",
    ""
  ];
  for (const group of CLI_GROUPS) {
    lines.push(`${group}:`);
    for (const command of CLI_COMMANDS.filter(entry => entry.group === group)) {
      lines.push(`  ${command.name.padEnd(20)} ${command.summary}`);
    }
    lines.push("");
  }
  lines.push("Config defaults to scce.config.json. SCCE_DATABASE_URL may override the complete PostgreSQL connection URL; other config values are read from the file.");
  lines.push("Exit codes: 0 success (a decline is an answer, not a failure), 1 runtime failure, 2 usage error.");
  return lines.join("\n") + "\n";
}

export function helpAsJson(topic?: string): unknown {
  if (topic) {
    const command = commandHelp(topic);
    return command
      ? { ok: true, command }
      : { ok: false, error: `unknown command: ${topic}`, suggestion: suggestCommand(topic) ?? null };
  }
  return { ok: true, groups: CLI_GROUPS, commands: CLI_COMMANDS };
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}
