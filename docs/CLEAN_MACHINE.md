# Clean-machine reproduction

> Status as of 2026-12-16, revision `5fb7b3e`: **the non-author run has
> not happened.** Everything below is ready to run; until a person who
> did not write SCCE completes it on a machine that has never held this
> checkout and records the result here, "reproducible from a clean
> checkout" remains *partial* in
> [ACCEPTANCE_SUITE.md](ACCEPTANCE_SUITE.md) Gate 3. The author running
> this script does not close the item.

## What "clean" means

- A machine (or VM/container) with no prior SCCE checkout, no existing
  SCCE database, and no author-supplied config files.
- Only public prerequisites installed by following
  [QUICKSTART.md](../QUICKSTART.md): Node `>=24.18.0 <25`, pnpm 10.28.2,
  PostgreSQL with pgvector + pg_trgm (or the pinned Docker image).
- No help from the author during the run. Every place the runner gets
  stuck is a finding, recorded verbatim, not a failure of the runner.

## Checklist

1. Clone the repository at a recorded revision; note OS, CPU, RAM.
2. `node tools/clean-machine-check.mjs` — environment audit. Fix only
   what QUICKSTART.md tells you to fix; record anything it doesn't.
3. `node tools/clean-machine-check.mjs --build` — frozen-lockfile
   install and build.
4. `pnpm facts:check` and `node tools/verify-test-shards.mjs`.
5. Follow QUICKSTART.md to create a fresh brain database and train the
   bounded first collection (one small document). Record wall time and
   peak memory if observable. Do not ingest a large corpus for this
   check; a Simple English Wikipedia dump is ~392 MB compressed if a
   bigger bounded corpus is wanted, and that is a separate, longer run.
6. Start the server, open the workbench, ask one question the document
   answers and one it does not. Record both answers verbatim.
7. Restart the server; confirm the state survived.
8. `pnpm test` if time permits — record pass/fail and duration; a
   timeout is a finding, not a pass.
9. Write the run up in the table below, including every doc gap hit.

## Run record

| Date | Runner (non-author?) | Revision | OS / RAM | Result | Doc gaps found |
|---|---|---|---|---|---|
| — | — | — | — | **pending: no non-author run yet** | — |

A completed row with "non-author: yes" and a named revision is the only
thing that closes this item. Author runs may be recorded too, labelled
as author runs, and do not close it.
