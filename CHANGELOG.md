# Changelog

## Versioning policy

- The package version (`package.json`, currently 3.0.0) is the product
  version. It follows semantic-versioning intent — major for breaking
  runtime/config changes, minor for compatible capability, patch for
  fixes — with one honesty caveat: SCCE is pre-commercial, single-
  maintainer software, and a version bump is a statement of intent, not
  a compatibility guarantee backed by a support matrix. See
  [docs/SUPPORT.md](docs/SUPPORT.md).
- The PostgreSQL schema version (`POSTGRES_SCHEMA_VERSION`) versions
  independently and monotonically. It is generated into
  [docs/REPO_FACTS.md](docs/REPO_FACTS.md) from the code; never quote it
  from memory. A schema bump must say, in the changelog entry that
  introduces it, whether existing brains migrate in place or must be
  rebuilt.
- Every entry is dated and, once released, bound to a revision. An
  entry without a revision describes unreleased work.
- Measured claims (benchmarks, latency, counts) do not live here; they
  live with their run records. This file records what changed.

## Unreleased

As of 2026-12-16, on top of revision `5fb7b3e` (hardening branch
`fix/100-item-hardening`; not yet merged or released):

- Documentation honesty pass: deleted the fictional private-runtime
  description (there is no private runtime and no fitted private
  calibration; shipped values are the public bootstrap values), withdrew
  stale hand-written test/scan counts in favour of generated counts
  (`tools/repo-facts.mjs`, `docs/REPO_FACTS.md`, `pnpm facts:check`),
  corrected schema-version mentions to the generated current value, and
  dated/revision-bound the claims documents.
- QUICKSTART now documents the pgvector + pg_trgm requirement with
  per-OS install steps, the exact Node range, and the real 7168 MiB
  host heap ceiling (container ceilings documented separately).
- Linux/macOS starter scripts (`tools/*.sh`) equivalent to the existing
  PowerShell ones.
- Proposed evaluation-license terms drafted for owner decision
  (`docs/EVALUATION_LICENSE.md`); support statement added
  (`docs/SUPPORT.md`). Neither changes LICENSE.
- Local pre-push hook (`.githooks/pre-push`, `pnpm hooks:install`) —
  there is no paid GitHub CI; the local gate is the gate.
- Test-shard verification and coverage-measurement scripts, a
  corpus-mutation supersession regression test, and a clean-machine
  reproduction script + checklist (non-author run still pending).

## 3.0.0

The version in `package.json` at revision `5fb7b3e`. No changelog was
kept before this file existed; history before 2026-12-16 is the git log,
and reconstructing release notes for it after the fact would be
invention. Entries start here.
