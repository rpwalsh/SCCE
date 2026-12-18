# API Surface

> As of 2026-12-16, revision `5fb7b3e`. Generated counts live in [REPO_FACTS.md](REPO_FACTS.md).

The current package and command boundary. Package manifests, `package.json`, and the exported source are authoritative wherever this document drifts; `GET /api/manifest` returns the live route list and the supported program-repair families.

## Root verification and runtime scripts

- `pnpm build` builds kernel, Node adapters, UI, server, CLI, and VS Code packages.
- `pnpm test` runs the repository's configured test and source-integrity checks.
- `pnpm validate` runs the configured build and repository validation gate.
- `pnpm rehearsal:postgres` runs a disposable-schema lifecycle/migration rehearsal against configured PostgreSQL.
- `pnpm rehearsal:adapter` runs the adapter against a synthetic disposable PostgreSQL corpus and verifies the ingestion, citation, and trace path.
- `pnpm runtime:authority-matrix` runs the six-authority hydrated runtime matrix against a disposable PostgreSQL schema and writes its bounded report under `.tmp`.
- `pnpm cognition:gate` runs the focused cognition checks and the hydrated authority matrix; a missing PostgreSQL prerequisite is reported separately from an internal check failure.
- `pnpm vscode:package` creates the local VSIX artifact; `pnpm vscode:test:host` installs that VSIX into an isolated profile and runs the bounded extension-host smoke test.
- `pnpm scce`, `pnpm server`, and `pnpm scce:server` start the built CLI or server surfaces. Normal server startup binds before background warmup; `GET /api/ready` reports database readiness. `SCCE_STARTUP_WARMUP_STRICT=1` restores a pre-listen warmup gate.
- `GET /api/ready` defaults to schema and active-import metadata. `?detail=population&population=launch` or `population=questions` returns capped population probes for the corresponding gate; `?detail=exact` explicitly requests full table counts. Sampled lower bounds are reported separately from exact totals.
- `pnpm mcp:build` and `pnpm mcp:start` build or run the bounded developer MCP server.
- `pnpm repo:shape`, `repo:search`, `repo:deps`, `repo:cruise`, `repo:dead`, `repo:exports`, and `repo:docs` are developer inspection commands.

## Local GraphQL and Relay workbench

`POST /api/graphql` runs the registered operations compiled from `packages/workbench`. `packages/server/schema.graphql` defines runtime status, scoped Node refetch, turn tasks/results, task-frame connections, and source/evidence node projections. The current client uses the runtime and task operations. Mutations reserve, start and cancel durable turn operations; subscriptions replay task updates after a sequence over POST with `Accept: text/event-stream`.

The endpoint shares the existing native origin, bearer and body limits, and validates protocol version, operation registration, generation, page sizes and work budgets. A reserved server operation ID binds one request; retries cannot launch that operation again. Cursors bind the local state, task and server generation. Published task frames are durable before GraphQL exposes them. Nonterminal work becomes interrupted after restart.

`/workbench/` and `/scce/workbench/` serve the built React/Relay application. The existing `/` workbench and all native engine modules remain available. See the [workbench guide](../packages/workbench/README.md) for build, connection and retry behavior.

## Package APIs

The kernel, adapters, UI, server, and CLI are ESM packages with built output under `dist`. The VS Code extension is a CommonJS extension-host package.

### `@scce/kernel`

The source-neutral cognitive runtime includes evidence, graph/hyperedge types, alpha normalization, directed PPR/PowerWalk, support and relation-potential contracts, the learned turn-requirement field, 17 cognitive operators, proposal/claim-basis planning, candidate/judge/proof/Mouth boundaries, one bounded low-support recovery transition, answer revision, brain lifecycle types, exact-byte workspace snapshots, and content-addressed patch plans. Low-support recovery can learn from eligible local state or use configured search/fetch, but returned material must pass canonical typed ingestion before replanning. Different-title evidence can pass source anchoring only when a request-matched semantic frame explicitly carries that evidence ID; a body-text mention alone is not an anchor.

After one exhausted acquisition attempt, the current user policy licenses a terminal creative continuation for an under-supported factual or reasoned turn only through an admitted `learned_continuation` or `learned_structural_composition` realization with nonempty `sourcePieceIds`, bounded repetition, novel non-request material, and passing non-echo, risk, and unsupported-fact gates. Structural composition records exact request-owned code-point and UTF-8 byte spans plus source-activation IDs; those spans are constraints, not evidence. The selected claims carry `invented` claim basis, have zero evidence references, carry `generated_not_evidence` provenance, and cannot receive factual certification. Empty connector, graph, and language state is not eligible for invention; the planner instead selects a non-assertive answer limited to source-derived material. Mouth realizes the selected semantic values from learned language memory and permitted source-bound surfaces and keeps proof/control identifiers out of answer prose.

`projectRequestAuthority` is the shared requirement-field projection used by the kernel and source-only runtime; its six authority scores are explicitly uncalibrated routing energies, and an explicit structured authority remains a traced override. `createSourceOnlyScceRuntime` is the named in-memory source-only factory; `createScceRuntime` currently aliases it. Its exported ProgramGraph conversion primitive structurally accepts a trusted internal hydrated full-file graph only with exact-base repair lineage, current live absence observations, and a linked candidate test. It does not authenticate caller metadata, establish semantic correctness, or execute the candidate test; `regressionProtection` remains `0` until execution evidence exists. It has no external runtime dependency.

### `@scce/adapters-node`

- Dependencies: `@scce/kernel`, `pg`, `mammoth`, `typescript`, and the locally vendored SheetJS CE 0.20.3 archive.
- Storage: `PostgresStorageAdapter` at schema v47 (`POSTGRES_SCHEMA_VERSION` in `packages/kernel/src/storage.ts`; generated value in [REPO_FACTS.md](REPO_FACTS.md), enforced by `pnpm facts:check`), with lifecycle enforcement, durable segmentation populations, and canonical arbitrary-arity hyperedge fields.
- Runtime: `NodeScceRuntime` and hydration/import/corpus adapters. A non-empty `SCCE_DATABASE_URL` overrides `database.url` while configuration is loaded, allowing the PostgreSQL secret to stay outside `scce.config.json`. The server does not run schema migration automatically; run `pnpm scce db migrate` before startup for the exact checkout.
- Workspace: `WorkspaceRuntime`, filesystem inspection, exact-byte durable-revision verification, content-addressed patch-plan generation and execution, source-proven unused type-only import repair, and official TypeScript LanguageService code fixes. Compiler fixes use only durable snapshot files plus the TypeScript standard library. The source-observed direct `tsc` invocation must resolve an exact snapshot project config and include the sole requested diagnostic file. Structured positive integer `diagnosticCodes` (`--diagnostic-code=<integer>` in the CLI) must scope the compiler candidates to one action; request prose is never a selector. That compiler-owned action may include up to 32 affected files and 128 exact text changes as one transaction, including `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, or `.cjs` creation under an existing snapshot directory. Command-bearing actions, implicit or ambiguous selection, paths outside the workspace, stale or absent replacement bases, and creation outside an existing directory are rejected. Validation uses the default trusted-host provider or the optional server-selected digest-pinned Docker provider.
- Connectors: `ConfiguredConnectorAdapter` under configured policy.
- Spreadsheet extraction accepts `.xlsx`, `.xlsm`, and `.xls` through the bounded child-process ingestion lane. Formula results are stored workbook values marked unverified; formulas are not evaluated, and macros/external links/embedded objects are not executed or resolved. See [Spreadsheet Ingestion Contract](SPREADSHEET_INGESTION_CONTRACT.md).

### `@scce/server`

Depends on kernel, Node adapters, and UI. It exposes the route manifest and the HTTP runtime. `POST /api/turn?stream=1` (or `Accept: application/x-ndjson`) flushes a `scce.turn_stream.v1` acceptance frame immediately. The frame includes a stable turn-task ID plus status, reconnect-stream, and explicit-cancel URLs. Cognitive-stage progress frames and three-second heartbeats continue until a terminal `result`, `error`, or `cancelled` frame.

The five-second contract applies to the first visible frame, not total answer completion; long tasks may continue for hours. A client disconnect only detaches that subscriber and does **not** cancel the turn. The workbench reconnects a dropped stream from its last durable sequence and restores an active receipt after a page reload. Cancellation is explicit:

```text
GET  /api/turn/task/:id
GET  /api/turn/task/:id/stream?after=<sequence>
GET  /api/turn/task/:id/surface
POST /api/turn/task/:id/cancel
```

`GET /api/turn/task/:id/surface` returns the task's result rendered as developer-surface state: panes, editors, terminal lines, trace rows and a status line, derived from the turn the task already produced. It also carries the session's pending approvals and, in `commandRoutes`, the endpoint each surface command maps to, so a client neither restates the approval shape nor hardcodes a command's route. It is a projection for clients that draw a workbench rather than a chat bubble; a task with no result frame answers 409 instead of an empty surface.

Accepted, phase-change, terminal, and cancellation frames are appended to the existing durable event ledger. New task events use the storage-only `scce.turn_task_event.v2` envelope: `frameJsonText` contains `JSON.stringify(frame)` and `frameJsonSha256` its UTF-8 SHA-256 digest. This escapes NUL and surrogate code units before canonicalization and JSONB storage. The task reader verifies the digest and frame identity/types, then restores the ordinary public frame before status, reconnect or surface delivery. Existing `scce.turn_task_event.v1` entries remain readable without rewriting their payloads or hashes. Heartbeats are intentionally ephemeral. The initial frame reports persistence as pending until the append completes; the status endpoint reports whether all current frames are durable. After a server restart, completed tasks remain replayable. A task that had no terminal ledger frame is reported as interrupted rather than pretending execution resumed. Plain `POST /api/turn` remains a single JSON compatibility response and has no five-second completion claim.

#### Versioned native artifact transport

Default turn responses use a lossless content-reference envelope when file artifacts recur outside the final `programArtifacts` list. The final list remains ordinary `FileArtifact[]`, with exact `artifactId`, `path`, `mediaType`, `role`, `contentHash` and `content` fields. This is also the shape used by the workbench's program editor and downloads.

Every other complete file-artifact occurrence, including `buildTest.artifacts`, ordered `buildTest.attempts[*].artifacts` and nested capability-event artifacts, keeps all its non-content fields. Its `content` member is replaced in the same position by:

```json
{
  "contentRef": {
    "schema": "scce.file_artifact_content_ref.v1",
    "contentHash": "sha256_<UTF-8-content-SHA-256>",
    "artifactIdentityHash": "sha256_<identity-tuple-SHA-256>"
  }
}
```

The identity checksum hashes the exact UTF-8 bytes of `JSON.stringify([artifactId, path, mediaType, role, contentHash])`, in that order. It checks that a reference is attached to the same file descriptor; source ownership, readiness and application authorization remain separate contracts.

The response carries one envelope:

```json
{
  "artifactContents": {
    "schema": "scce.file_artifact_contents.v1",
    "additional": {
      "sha256_<content-SHA-256>": "exact content of an additional probe or attempt file"
    }
  }
}
```

Resolve content hashes against the full top-level `programArtifacts` first, then `artifactContents.additional`. The additional dictionary contains only distinct contents absent from the final list, including nonfinal probe variants and attempt-only files. There is no previewing, normalization or clipping of file contents. Attempt order, commands, stdout/stderr, exit codes, timings, test-execution receipts, owner/proof fields and event hashes remain intact. Distinct data can still exceed a caller's response budget; this format does not change that budget.

Node consumers that inspect nested artifacts use the shared `decodeProgramArtifactWire(response)` export from `@scce/kernel` before projecting, replaying or applying them. The decoder verifies content SHA-256 and descriptor identity, and rejects missing or dangling references, conflicting content/ref pairs, unknown owned-envelope/ref fields and inconsistent dictionaries. It reconstructs the original JSON, including member order, and removes only the validated transport envelope. Original ledger-event hashes refer to the restored original event payloads, not the intermediate reference-bearing payloads.

`POST /api/turn?full=1` bypasses this envelope and retains the original diagnostic JSON. Streaming and reconnect terminal `result.value` carry the same response selected by `full`; accepted/progress/heartbeat frames are unchanged. Clients that only use the answer, readiness, event summaries or full top-level final artifacts do not need to resolve nested artifacts. Browser and VS Code stream clients do not import the Node decoder.

The built consumers use the following boundaries:

| Consumer | Artifact handling |
| --- | --- |
| Blind native code-generation adapter | Verifies and applies the unchanged final `programArtifacts` list. |
| Blind native tool-operation adapter | Decodes before reading execution artifacts and capability-event payloads. |
| Coding-spine acceptance | Decodes before saving its projected build/attempt/event receipt, retaining probe-only content. |
| Workbench and VS Code streaming clients | Read answer/readiness, generic event summaries and final artifact bodies; do not materialize nested build artifacts. |
| Turn-task stream/reconnect registry | Carries the complete response envelope in terminal `result.value`. |
| CLI and sealed-eval JSONL integration | Call the kernel directly and receive ordinary internal `FileArtifact` values. |
| Head-to-head, conversation, factual and latency probes | Read surfaces, evidence and scalar diagnostics, not nested artifact contents. |
| Release, cognitive-state and runtime-load diagnostics | Explicitly request `full=1`. |

`POST /api/workspace/patch/plan` is non-mutating: it accepts only the strict `scce.workspace-patch-plan-request.v1` body, verifies the latest durable workspace against exact current bytes, and returns an unauthorized, unexecuted review plan. The schema prefix is scce.*. `POST /api/workspace/patch/plan/request` is also strict and non-mutating. It supports the proven unused type-only import removal and official TypeScript LanguageService fixes when structured positive integer `diagnosticCodes` resolve to one action rooted at the sole requested existing target; request prose never selects a compiler candidate. The complete selected action may replace multiple exact snapshot files or create bounded TypeScript/JavaScript source files under existing directories, subject to the 32-file and 128-text-change limits. The LanguageService is bound to exact durable snapshot bytes and an exact project config resolved from the source-observed direct `tsc` invocation. Missing or unbound configs and requested files outside the parsed project are rejected. The route requires source-observed build/test commands; command-bearing actions and unsupported feature synthesis are rejected. Plans require compiler, typecheck, and test validation and do not authorize or execute it. A selected compiler action is additionally materialized through the kernel's own repair lane, which recomputes complete output bytes from the exact base artifacts and bounded, non-overlapping text spans rather than accepting the compiler's output bytes; the resulting `program_repair_full_file_materialization` lineage travels with the plan and is independently verifiable. `POST /api/workspace/patch` is the separate, disabled-by-default application boundary requiring mutation policy and capability approval. Project/report GET handlers persist records and are declared mutating in the manifest.

### Owner-model and learning routes

`GET /api/learning/held` and `POST /api/learning/review` are the quarantine surface: material fetched after consent is held with a preview and becomes evidence only when the owner confirms it. `GET /api/learning/curriculum` and `POST /api/learning/pursue` are the same contract for learning the system proposes for itself.

`GET /api/learning/about-me` returns everything recorded about the owner in one conversation — every claim with its source (explicit instruction, demonstrated behavior, or inference), which claim currently governs each subject, and what that conversation's outcome history would make of the style profile, computed against a sandbox so the durable store is untouched. `POST /api/learning/forget` removes one claim for good: a real delete, not a superseding tombstone, scoped to the conversation that recorded it.

### Inspection routes

`GET /api/inspect/grammar` runs the unconditioned derivation over the learned construction grammar and reports what it composes with no semantic target — diagnostic only; nothing it returns is ever spoken. `GET /api/inspect/alpha` reads back persisted alpha traces and the named matrix (adjacency, Laplacian or normalized Laplacian) from each, for replay debugging of a turn's field. `GET /api/manifest` returns the live route list and the program-repair families this build supports, each with its own stated limits.

### `@scce/cli`

Depends on kernel and Node adapters. It exposes runtime, corpus, workspace, project, report, inspection, and hygiene commands through `dist/index.js`.

### `@scce/workbench`

Browser workbench served by the local server at `/workbench/`. The
developer-surface projection behind `GET /api/turn/task/:id/surface` lives in
`packages/server/src/developer-surface.ts`.

### SCCE for VS Code (`scce-vscode` package)

Local loopback client for the existing server lane. It provides readiness, workspace ingestion/questions/status, project summaries, persisted task state, SecretStorage authentication, and reviewed patch application. The packaged VSIX has been installed in an isolated VS Code 1.96.4 profile; that host activated it, observed its commands, and called `GET /api/ready`. The smoke test does not cover visual layout, restart recovery, or a live patch transaction. The extension does not invoke a model or provide an OS sandbox.

### `tools/scce-dev-mcp`

Bounded read/diagnostic tools for repository shape/search/symbols/callsites/routes/dependencies, git summaries, targeted tests, PostgreSQL schema/explain, and trace inspection. It does not expose arbitrary shell execution.
