# SCCE — Self-Contained Cognitive Engine

**A cognitive runtime designed to build a persistent brain from your own material, and run entirely on your own machine.**

SCCE is designed to turn documents, conversations, books, and source code into durable cognitive structure: sources are preserved as evidence, language and program patterns are learned from that evidence, knowledge is connected in a graph, and requests are answered — or declined — from what the brain actually holds. There is no generative model anywhere in the design: no hosted API, no local LLM, no GPU. Ingestion, learning, reasoning, and language realization are the engine's own mechanisms, running on CPU against a local PostgreSQL store.

> **Status: in active development.** This README describes the design and how the code is built and run. No benchmark results, performance figures, or measured proofs are published for this tree — earlier run reports were removed because they were produced from unfinished code. Verified results will be published with the finished version.

## Screenshots

Captures of the workbench and the VS Code extension from December 2026.

**Workbench — an answer with its source named.**

![Workbench chat answering a question, with the source passage cited](docs/screenshots/workbench-chat.png)

**Workbench — evidence details open.** Follow-up questions stay tied to the same sources; the details pane exposes the answer's graph identity.

![Workbench with the evidence details pane open](docs/screenshots/workbench-evidence-details.png)

**Workbench — a false premise, answered from evidence.** Asked whether Apollo 11 landed on Mars, the engine answers with what its evidence says, and separately reports where it has no evidence yet.

![Workbench answering a false-premise question from its evidence](docs/screenshots/workbench-false-premise.png)

**Workbench — a decline instead of an invention.** With no admissible evidence, the runtime declines.

![Workbench declining a question with "runtime declined: no admissible answer surface"](docs/screenshots/workbench-decline.png)

**VS Code — the same brain in the editor.**

![SCCE chat panel inside VS Code beside a TypeScript workspace file](docs/screenshots/vscode.png)

## How it works

1. **Ingest.** Material arrives as a stream — local files, Wikipedia, Gutenberg texts, code repositories, conversations. Every source is registered under a source system with its exact bytes preserved and content-hashed; derivatives carry lineage back to the original.
2. **Evidence.** Text is cut into evidence spans, each identified by source version, byte interval, and hash. Content enters as source-qualified assertions; nothing is "promoted" at ingest — promotion is an outcome of later proof, never an ingest option.
3. **Learn.** A language pipeline segments and inducts each source: morphology, lexical classes, syntax templates, constructions, and a Kneser-Ney sequence model — fit once per population, from the corpus itself.
4. **Connect.** Evidence is projected into a typed graph: nodes, edges, and hyperedges with typed ports and roles, all traceable back to spans.
5. **Answer.** A request activates a bounded graph neighborhood, retrieval and proof select what the evidence supports, and the mouth composes a response from learned constructions and source surfaces. Where the evidence does not support an answer, the designed behavior is to decline or to ask to learn.

## Requirements

- Node.js `>=24.18.0 <25` (`.nvmrc` pins 24.18.0)
- pnpm 10.28.2 (`corepack enable` picks it up from `packageManager`)
- PostgreSQL with the **pgvector** and **pg_trgm** extensions available (the Docker route below provides this)
- No GPU, no model downloads, no external API keys

## Quick start (Docker, sample brain)

The shortest path from clone to a running brain, seeded with three tiny sample sources through the real ingest API:

```sh
node tools/init.mjs
docker compose up --build
node tools/docker-smoke.mjs --url http://127.0.0.1:3874
```

The workbench is served at `http://127.0.0.1:3874/workbench/`. To probe the running server from the command line:

```sh
SCCE_SERVER_URL=http://127.0.0.1:3874 SCCE_API_BEARER_TOKEN=<redacted> .scce/docker/api-token) \
  node tools/live-probe.mjs "What does the lighthouse keeper do at dawn?" "What is the capital of the Moon?"
```

The sample brain is deliberately tiny: it is a wiring check, not a demonstration of learned fluency.

## Native install

```sh
pnpm install
pnpm build
```

Configure your local database in the ignored `scce.config.local.json`, which overlays `scce.config.json`:

```json
{
  "database": {
    "url": "postgresql://YOUR_USER:YOUR_PASSWORD@127.0.0.1:5432/postgres",
    "schema": "scce"
  }
}
```

Create a fresh physical database for a brain build (the tool creates, migrates, and verifies it, and refuses an existing database):

```sh
node tools/create-brain-database.mjs --config scce.config.json --output-config scce.first-brain.local.json
```

Teach it a first document of your own:

```sh
pnpm scce --config scce.first-brain.local.json corpus train oss corpus/first-brain --docs-only --max-files=1 --max-file-bytes=65536
```

Start the server and open `http://127.0.0.1:3873/`:

```sh
pnpm run server
```

`/api/ready` reports startup readiness. Restarting the server reopens the same durable brain.

## Surfaces

- **Workbench** — the browser UI (`packages/workbench`), served by the local server at `/workbench/`: chat, evidence and approval inspection, settings, traces.
- **CLI** — the `scce` command (`packages/cli`): corpus training, brain management, diagnostics (`pnpm scce doctor`).
- **HTTP API** — the local server (`packages/server`), GraphQL/Relay at the application boundary.
- **VS Code** — the extension (`packages/vscode`): a chat participant and workspace tools against the same brain, with its API token held in VS Code SecretStorage.

## Project layout

| Package | Role |
|---|---|
| `packages/kernel` | The engine: ingestion, language learning, graph, activation, retrieval, proof, planning, mouth |
| `packages/adapters-node` | PostgreSQL storage, corpus trainers, ingestors |
| `packages/server` | Local HTTP/GraphQL server |
| `packages/cli` | The `scce` command line |
| `packages/workbench` | Browser workbench UI |
| `packages/vscode` | VS Code extension |
| `tools/` | Brain build, corpus acquisition, evaluation kits, release packaging |

## Development

```sh
pnpm build   # type-check and build all packages, build the workbench
pnpm test    # build, then the repository's checks
```

There is no paid CI behind this repository: the local gate is the gate. `pnpm hooks:install` installs the local pre-push hook.

## License

**Proprietary. Source-available for inspection only. Not open source.**

Copyright © 2026 Ryan P. Walsh. All rights reserved. See [LICENSE](LICENSE): no license is granted to use, copy, modify, distribute, sublicense, sell, or create derivative works from this software, except under a separate written agreement with the copyright holder or as required by law. Running SCCE requires the owner's permission.

Third-party components retain their respective copyright notices and license terms.

## Author

Ryan P. Walsh — [rpwalsh.com](https://rpwalsh.com) · [github.com/rpwalsh](https://github.com/rpwalsh)
