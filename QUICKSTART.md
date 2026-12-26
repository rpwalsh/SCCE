# SCCE quickstart

Build a local brain from a small collection you choose, then use the same runtime to inspect it and ask questions. PostgreSQL holds durable state; ingestion, reasoning and language realization run on your CPU.

## Fastest proof (Docker, sample brain)

With Docker available, this is the shortest path from clone to a grounded
answer and an honest decline. It seeds three tiny original sources through
the real ingest API; nothing is downloaded and no corpus training runs.

```sh
node tools/init.mjs
docker compose up --build
node tools/docker-smoke.mjs --url http://127.0.0.1:3874
SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) node tools/seed-sample-brain.mjs --apply
SCCE_SERVER_URL=http://127.0.0.1:3874 SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) \
  node tools/live-probe.mjs "What does the lighthouse keeper do at dawn?" "What is the capital of the Moon?"
```

Expected: the smoke checks pass and the seed reports three sources
ingested. The lighthouse question answers from the seeded source, cited;
the Moon question declines instead of inventing an answer. Measured
2026-12-17 on a brain trained on the three sample documents plus the
Zorblax first-brain document: lighthouse, Bramley-apple and Zorblax-founder
questions answered with evidence in about 7 seconds each; the Moon-capital
and Einstein-shoe-size questions declined. Small-brain answers are exact
source sentences, heading included, not fluent synthesis. The workbench is at
`http://127.0.0.1:3874/workbench/`. `pnpm scce demo` prints this same
checklist. On Windows PowerShell, set the two environment variables with
`$env:SCCE_API_BEARER_TOKEN = Get-Content .scce/docker/api-token` (and
`$env:SCCE_SERVER_URL = "http://127.0.0.1:3874"`) instead of the inline
`VAR=value` prefix.

The rest of this quickstart is the native path: your own PostgreSQL, your
own first collection, server on `http://127.0.0.1:3873/`.

## Install and build

Use Node.js `>=24.18.0 <25` (the `engines` range in `package.json`; `.nvmrc`
pins 24.18.0 for version managers — other 24.x releases at or above 24.18.0
satisfy the range, Node 25 and Node 22 do not), pnpm 10.28.2 (the
`packageManager` field; `corepack enable` picks it up), and a local
PostgreSQL instance **with the pgvector and pg_trgm extensions available**.
Migration runs `CREATE EXTENSION IF NOT EXISTS vector` and
`CREATE EXTENSION IF NOT EXISTS pg_trgm`; without the pgvector package
installed on the server, database creation fails. From the repository:

```sh
pnpm install
pnpm build
```

### PostgreSQL + pgvector, per OS

The database account needs permission to create databases and to create
extensions in the new database (superuser, or the extension must be
allow-listed as trusted for your role). Verify before creating a brain:

```sh
psql "postgresql://YOUR_USER@127.0.0.1:5432/postgres" -c "SELECT name, default_version FROM pg_available_extensions WHERE name IN ('vector','pg_trgm');"
```

Both rows must appear. `pg_trgm` ships with PostgreSQL's contrib modules;
`vector` (pgvector) is a separate package:

- **Docker (any OS, least setup):** use the pinned image from
  `compose.yaml` — `pgvector/pgvector:0.8.3-pg16-bookworm` (PostgreSQL
  16.14, pgvector 0.8.3). `docker compose --profile handoff up -d postgres`
  starts only the database; see [containers](docs/CONTAINERS.md) for what
  the profiles do and do not do.
- **Debian/Ubuntu:** `sudo apt install postgresql-16-pgvector` (package
  name varies by release and by whether you use the PGDG repository;
  `apt search pgvector` shows what your configured repositories offer),
  then restart PostgreSQL.
- **macOS (Homebrew):** `brew install postgresql@16 pgvector`, then
  `brew services start postgresql@16`. Postgres.app bundles pgvector in
  recent releases; check with the query above rather than assuming.
- **Windows:** install PostgreSQL from the official installer, then build
  pgvector from source against it or use the Docker image above — there is
  no first-party pgvector Windows binary installer. The Docker route is
  the one this repository's compose files are pinned to.
- **Fedora/RHEL:** `sudo dnf install pgvector` (version tracks your
  PostgreSQL major; it must match the server's major version).

Extension binaries are per-PostgreSQL-major-version: a pgvector built for
PostgreSQL 15 will not load into 16. If `CREATE EXTENSION vector` fails
with a missing-file error, that mismatch is the usual cause.

## Configure your local database

Put your local PostgreSQL connection settings in the ignored `scce.config.local.json`, which overlays `scce.config.json`. The account needs permission to create databases; the existing `postgres` maintenance database can supply the initial connection:

```json
{
  "database": {
    "url": "postgresql://YOUR_USER:YOUR_PASSWORD@127.0.0.1:5432/postgres",
    "schema": "scce"
  }
}
```

Create a fresh physical database for this brain build:

```sh
node tools/create-brain-database.mjs --config scce.config.json --output-config scce.first-brain.local.json
```

The tool creates, migrates and verifies a new database, confirms its source and learned tables are empty, and writes its connection settings to the new ignored config. It refuses an existing database or output file. Choose a new output path for each new build. Acquisition, consolidation, learning, publication and serving for that build all use the same configuration.

## Teach a bounded first collection

Put a short README or Markdown document you own in `corpus/first-brain/`, then run:

```sh
pnpm scce --config scce.first-brain.local.json corpus train oss corpus/first-brain --docs-only --max-files=1 --max-file-bytes=65536
```

This compiles document evidence, cognitive structures and language memory into PostgreSQL. Inspect the returned report for completed files, skipped files and resource stops before adding material. One source can contribute its own observations; a source-count minimum does not decide whether its exact facts are usable. The `pnpm scce` and `pnpm run server` scripts size the Node old-space heap ceiling to this machine (`tools/run-with-machine-heap.mjs`; `SCCE_HEAP_MB` overrides, and `pnpm scce doctor` prints the sized values); that is a ceiling, not an allocation, and a small first collection uses far less. Container profiles deliberately use smaller ceilings (1536 MiB serving, 3072 MiB heavy jobs — see [containers](docs/CONTAINERS.md#memory-ceilings)); whole-machine memory also includes PostgreSQL, the browser and the operating system. The whole-machine 8 GB qualification remains open.

Honest limit, measured 2026-12-17 on the native path: a small brain
answers concrete questions its documents settle, with exact cited source
sentences, and declines the rest with
`runtime.declined.no_admissible_surface`. Declines are the designed failure
mode — the engine would rather say nothing than invent — but do not expect
fluent Q&A or synthesis from the first documents alone.

Starter corpora have per-OS scripts with identical lists:
`tools/download-gutenberg-starter.ps1` / `.sh` and
`tools/clone-oss-starter.ps1` / `.sh` (the `.sh` versions run on Linux and
macOS). Downloading a starter corpus is not training; nothing runs until
you run a training command.

See [corpus training](docs/CORPUS_TRAINING.md) for larger bounded collections, resumable imports and other source formats.

[Reproducible multicorpus initialization](docs/INITIAL_BRAIN_BUILD.md) runs the supervised Wikipedia, Gutenberg, dialogue, and code build with optional pinned lexical annotation files in the same brain.

## Start and use the brain

```sh
# `pnpm server` is a pnpm builtin; the script needs `run` and `--`:
SCCE_API_BEARER_TOKEN=$(cat .scce/docker/api-token) pnpm run server -- --config scce.first-brain.local.json
```

Open `http://127.0.0.1:3873/`. `/api/ready` reports startup readiness. Ask about a concrete fact in your document, inspect its supporting evidence, then ask about something the document does not establish. The runtime records decisions and outcomes in the same durable store. Restarting the server reopens that state.

The gear opens evidence, approvals, settings and trace inspection. [Workspace runtime](docs/WORKSPACE_RUNTIME.md) covers governed local actions; [the user guide](docs/USER_GUIDE.md) covers learning and operation.

## Use the workbench

The browser workbench is `packages/workbench`, served by the local server at `/workbench/` (`/` redirects there). The operator's device runs the brain; there is no hosted interface.

## Verify a change

`pnpm test` builds the packages and runs the repository checks. There is
no paid GitHub CI behind this repository: the local gate is the gate.
`pnpm hooks:install` installs the local pre-push hook (see
[engineering guide](docs/ENGINEERING_GUIDE.md#local-gates-no-paid-ci)).
`pnpm facts:check` verifies the numbers quoted in the docs against a fresh
count. Capability and resource results have their own revision-bound evidence in the [evaluation index](docs/README.md#evidence-and-evaluation) and [recovery audit](docs/INGESTION_RECOVERY_AUDIT.md).
