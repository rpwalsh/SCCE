# SCCE — Self-Contained Cognitive Engine

**Build a brain from your knowledge. Run it on your own machine. Keep what it learns.**

SCCE turns documents, conversations, books, and source code into persistent cognitive structure. It learns language and program patterns, connects knowledge in a graph, and brings reasoning, planning, response composition, and local actions into one runtime.

> **Claims and evidence.** Capability statements in this README describe
> what the code is built to do. Measured results — the sealed cloze
> benchmark, ablation, latency — are dated, revision-bound, and recorded in
> [COMMERCIAL.md](COMMERCIAL.md), the
> [2026-12-17 measured proof run](docs/PROOF_2026-12-17.md), and the
> [evaluation index](docs/README.md#evidence-and-evaluation), including
> where a lexical baseline beats SCCE. Repository counts (schema version,
> test files) are generated, not hand-written: see
> [docs/REPO_FACTS.md](docs/REPO_FACTS.md). Where this README and a dated
> measurement disagree, the measurement wins.

Your material becomes persistent memory the engine can work with. Add sources, ask questions, explore connections, work on a project, and carry the learned state into the next session.

The engine runs on your CPU, with PostgreSQL holding durable memory. Local operation has no per-token inference bill and requires no external model API or GPU.

[Visit the SCCE project site at rpwalsh.com](https://rpwalsh.com/)

## See it

Real captures of the running system (December 2026), not mockups.

**Workbench — an answer with its source.** The engine answers from its learned brain and names the exact source the answer came from.

![Workbench chat answering "Who is Albert Einstein?" with the source passage cited](docs/screenshots/workbench-chat.png)

**Workbench — evidence details open.** Follow-up questions stay grounded; the details pane exposes the answer's graph identity for inspection.

![Workbench answering Star Trek questions with the evidence details pane open](docs/screenshots/workbench-evidence-details.png)

**Workbench — a false premise, answered from evidence.** Asked whether Apollo 11 landed on Mars, the engine answers with what its evidence actually says — and separately reports where it has no evidence yet.

![Workbench answering "Did Apollo 11 land on Mars?" from its evidence](docs/screenshots/workbench-false-premise.png)

**Workbench — a decline is an answer.** With no admissible evidence, the runtime declines instead of inventing one.

![Workbench declining "What was Albert Einstein's shoe size?" with "runtime declined: no admissible answer surface"](docs/screenshots/workbench-decline.png)

**VS Code — the same brain in the editor.** The extension's chat panel works against the local service and the workspace it has actually read, with brain status in the output pane.

![SCCE chat panel inside VS Code beside a TypeScript workspace file](docs/screenshots/vscode.png)

## Your knowledge, working together

| Bring to SCCE | Put it to work |
|---|---|
| Documents, reference material, and books | Ask about their contents, follow relationships, and inspect the supporting passages. |
| Conversations and language examples | Build language memory and reusable structures for interpreting requests and composing responses. |
| Source code, documentation, and examples | Inspect workspaces, propose source-derived repairs, and validate changes through compilers and configured tests. |
| Corrections and recorded outcomes | Retain feedback and execution history alongside the knowledge that informed the work. |

Use the browser workbench, command line, local HTTP API, or VS Code integration against the same PostgreSQL-backed brain.

## How SCCE works

SCCE learns and operates on an explicit cognitive structure. Ingestion preserves source identity and builds evidence, graph relationships, language profiles, and learned patterns. A request activates relevant knowledge; the runtime reasons over it, selects meaning or an action plan, and composes a response through the shared language system.

```mermaid
flowchart LR
  S[Documents, conversations, books, code] --> L[Ingest and learn]
  L --> B[(Your persistent brain)]
  Q[Request and context] --> R[Interpret, reason, and plan]
  B --> R
  R --> C[Compose a response]
  R --> A[Execute an approved action]
  A --> O[Record outcomes and corrections]
  O --> B
```

**Language and knowledge develop together.** A shared Unicode-based learning pipeline captures forms and structures from the material you provide. Language profiles, relationships, and program patterns remain connected to their sources.

**Memory survives the session.** Sources, learned structures, conversation state, and recorded outcomes live in the local store. Restarting the runtime reopens that brain.

**Reasoning follows relationships.** The runtime activates relevant graph neighborhoods and learned artifacts to connect a request with the knowledge and actions it needs.

**Actions close the loop.** Planning, reviewed workspace changes, validation, and recorded outcomes connect the engine's decisions with what happened afterward.

## Inspect the work when you need to

The workbench lets you explore sources, evidence, traces, settings, and action approvals. For code changes, verification receipts show which compiler and project checks ran. Source links and proof metadata accompany the operations that produce them; conversation and creative composition use their own learned structures.

## Start locally

You need Node.js `>=24.18.0 <25` (`.nvmrc` pins 24.18.0), pnpm 10.28.2, and PostgreSQL with the **pgvector** and **pg_trgm** extensions available — migration creates both extensions and fails without them. Per-OS install steps are in the [quickstart](QUICKSTART.md#postgresql--pgvector-per-os).

```sh
pnpm install
pnpm build
```

Fastest proof, with Docker: `node tools/init.mjs`, `docker compose up --build`, seed the sample brain, and ask it a question it can answer and one it must decline — the exact commands are in the [quickstart](QUICKSTART.md#fastest-proof-docker-sample-brain), and `pnpm scce demo` prints the same checklist. For the native path, follow the [quickstart](QUICKSTART.md) to configure your local database, teach the engine your first collection, and start the workbench at `http://127.0.0.1:3873/`.

- [User guide](docs/USER_GUIDE.md) — work with the brain, inspect answers, and manage local operations.
- [Corpus training](docs/CORPUS_TRAINING.md) — bring in documents, books, conversations, and code.
- [Workspace runtime](docs/WORKSPACE_RUNTIME.md) — inspect projects and use reviewed local actions.
- [Code lane](docs/CODE_LANE.md) — learned repair, compiler integration, and project validation.
- [Architecture](docs/ARCHITECTURE.md) — the cognitive pipeline, package boundaries, and persistence model.
- [Engineering and evaluation](docs/README.md) — implementation references, reproducible checks, benchmarks, and development plans.

## Explore the repository

| Package | Responsibility |
|---|---|
| `packages/kernel` | Reasoning, learning, planning, language, and cognitive contracts |
| `packages/adapters-node` | PostgreSQL persistence, ingestion, and local runtime adapters |
| `packages/server` | Local HTTP API and workbench server |
| `packages/workbench` | Browser workbench |
| `packages/cli` | Ingestion, training, inspection, and operations |
| `packages/vscode` | Reviewed workspace integration |

[Commercial licensing](COMMERCIAL.md) · [Evaluation license proposal](docs/EVALUATION_LICENSE.md) · [Source terms](LICENSE) · [Support](docs/SUPPORT.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

[![Ryan P. Walsh](.github/ryan-p-walsh.svg)](https://github.com/rpwalsh)
