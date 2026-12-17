# SCCE quickstart

Build a local brain from a small collection you choose, then use the same runtime to inspect it and ask questions. PostgreSQL holds durable state; ingestion, reasoning and language realization run on your CPU.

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

This compiles document evidence, cognitive structures and language memory into PostgreSQL. Inspect the returned report for completed files, skipped files and resource stops before adding material. One source can contribute its own observations; a source-count minimum does not decide whether its exact facts are usable. The `pnpm scce` and `pnpm server` scripts set a Node old-space heap ceiling of 7168 MiB (7 GiB); that is a ceiling, not an allocation, and a small first collection uses far less. Container profiles deliberately use smaller ceilings (1536 MiB serving, 3072 MiB heavy jobs — see [containers](docs/CONTAINERS.md#memory-ceilings)); whole-machine memory also includes PostgreSQL, the browser and the operating system. The whole-machine 8 GB qualification remains open.

Starter corpora have per-OS scripts with identical lists:
`tools/download-gutenberg-starter.ps1` / `.sh` and
`tools/clone-oss-starter.ps1` / `.sh` (the `.sh` versions run on Linux and
macOS). Downloading a starter corpus is not training; nothing runs until
you run a training command.

See [corpus training](docs/CORPUS_TRAINING.md) for larger bounded collections, resumable imports and other source formats.

[Reproducible multicorpus initialization](docs/INITIAL_BRAIN_BUILD.md) runs the supervised Wikipedia, Gutenberg, dialogue, and code build with optional pinned lexical annotation files in the same brain.

## Start and use the brain

```sh
pnpm server --config scce.first-brain.local.json
```

Open `http://127.0.0.1:3873/`. `/api/ready` reports startup readiness. Ask about a concrete fact in your document, inspect its supporting evidence, then ask about something the document does not establish. The runtime records decisions and outcomes in the same durable store. Restarting the server reopens that state.

The gear opens evidence, approvals, settings and trace inspection. [Workspace runtime](docs/WORKSPACE_RUNTIME.md) covers governed local actions; [the user guide](docs/USER_GUIDE.md) covers learning and operation.

## Use the Pages interface

[Static Pages workbench](packages/ui/STATIC_PAGES.md) explains the static export and authenticated browser connection to your local server. The operator's device runs the brain. Cloudflare Pages serves the interface assets.

## Verify a change

`pnpm test` builds the packages and runs the repository checks. There is
no paid GitHub CI behind this repository: the local gate is the gate.
`pnpm hooks:install` installs the local pre-push hook (see
[engineering guide](docs/ENGINEERING_GUIDE.md#local-gates-no-paid-ci)).
`pnpm facts:check` verifies the numbers quoted in the docs against a fresh
count. Capability and resource results have their own revision-bound evidence in the [evaluation index](docs/README.md#evidence-and-evaluation) and [recovery audit](docs/INGESTION_RECOVERY_AUDIT.md).
