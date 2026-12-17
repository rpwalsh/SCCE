# private-runtime — there isn't one

> As of 2026-12-16, revision `5fb7b3e`. This file replaces an earlier
> version of this README that described a withheld production runtime.
> That description was fiction, and it is deleted rather than softened.

There is no private SCCE runtime. Nothing is mounted here, nothing is
withheld from this repository, and the public source does not fall back
from a private artifact that exists somewhere else:

- **No private calibration.** The values in
  `packages/kernel/src/calibrations/prod-calibrations.ts` are a copy of the
  public bootstrap values. "Prod" in that filename is a naming artifact,
  not a fitted production profile. SCCE is expected to ship calibrated
  from its own training, and until a fitted calibration is actually
  produced and recorded with its evidence, the bootstrap values are the
  values — in every build.
- **No brain snapshots, checkpoints, or learned state in this repo.** A
  trained brain lives in the operator's PostgreSQL database. That is
  ordinary local state, not a withheld component: anyone who runs the
  training commands produces their own.
- **No production profile.** There is no configuration that "produces the
  best measured results" being kept back. Measured results are the dated,
  revision-bound ones in [COMMERCIAL.md](../COMMERCIAL.md) and the
  [evaluation index](../docs/README.md#evidence-and-evaluation).

This directory is kept, empty except for this note, so that anyone who
followed a link to the old description lands on the correction instead of
a 404. If a genuinely private artifact ever exists, this file must say
what it is, when it was created, and what evidence supports it — or the
directory should be removed entirely.

What the old README got right, and remains true: learned state is
PostgreSQL state, bootstrap defaults exist in source, and a clone can
build, create a brain, ingest, and train its own calibration from its own
operation. What it got wrong was implying someone else's accumulated
intelligence exists behind a boundary. It does not.
