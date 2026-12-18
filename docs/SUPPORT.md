# Support statement

> As of 2026-12-16, revision `5fb7b3e`. This statement describes support
> as it actually is, not as a sales page would like it to be.

## What exists

- **One maintainer.** SCCE is maintained by its author. There is no
  support team, no on-call rotation, and no paid GitHub CI behind the
  repository — the local test gate (`pnpm test`, plus the pre-push hook
  installed by `pnpm hooks:install`) is the gate.
- **Issues:** [github.com/rpwalsh/SCCE/issues](https://github.com/rpwalsh/SCCE/issues).
  Defect reports with a revision, config (secrets removed), corpus
  identity, and a reproduction get read; feature requests get read too.
  Neither carries a response-time commitment.
- **Security reports:** the private vulnerability-reporting form under
  the repository's Security tab (see [SECURITY.md](../SECURITY.md)).
  There is no bug bounty and no guaranteed response-time SLA.
- **Licensing questions:** an issue labelled `licensing`, or contact the
  repository owner. Proposed evaluation terms are in
  [EVALUATION_LICENSE.md](EVALUATION_LICENSE.md) is an optional proposal,
  not an offer; the inspection-only license is already chosen.

## What does not exist

- No SLA, uptime commitment, or support contract is offered with the
  inspection-only source. Commercial support, if wanted, is part of a
  separate written license agreement — scope and response times are
  whatever that agreement says, and nothing here pre-commits them.
- No supported-version matrix beyond the default branch
  ([SECURITY.md](../SECURITY.md)): fixes land on that line. The package
  version and schema version policy is in
  [CHANGELOG.md](../CHANGELOG.md).
- No guarantee that a given corpus, machine, or PostgreSQL version is
  qualified. Known open qualifications (whole-machine 8 GB, clean-machine
  reproduction by a non-author) are stated where they belong:
  [QUICKSTART.md](../QUICKSTART.md) and
  [CLEAN_MACHINE.md](CLEAN_MACHINE.md).

## Before filing

Include: revision (`git rev-parse HEAD`), Node and PostgreSQL versions,
whether pgvector/pg_trgm are installed, the exact command, and the full
error. A report that says only "it doesn't work" cannot be acted on by a
single maintainer, and saying so here is cheaper than discovering it in
the thread.
