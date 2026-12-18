# Evaluation license — proposed terms (optional, not an offer)

> **Status: proposal, not an offer.** The inspection-only source license
> is already chosen and governs today ([LICENSE](../LICENSE), plus any
> separate written agreement); it is not an open decision or a blocker.
> These optional evaluation terms are a draft the owner may adopt, amend,
> or reject if a published evaluation offer is ever wanted. Nothing here
> grants any right. Do not rely on this document to run SCCE.
>
> Choices that would need deciding before this became an offer are marked
> **[DECIDE]** inline and collected at the end.

## Why an evaluation license exists at all

Inspection-only source cannot be evaluated as a runtime: the interesting
claims (evidence-bound answers, abstention, local operation) only exist
when it runs against a corpus. An evaluator therefore needs a bounded
right to run it, and the owner needs that right to be narrower than a
commercial license.

## Proposed terms

1. **Grant.** A non-exclusive, non-transferable, revocable license to
   build and run SCCE from this repository, on hardware the evaluator
   controls, for internal evaluation only. **[DECIDE: named-individual,
   named-organization, or click-through?]**
2. **Term.** 90 days from first run or from written grant, whichever is
   earlier, renewable in writing. **[DECIDE: 30 / 90 / 180 days?]**
3. **Scope limits.** No production use, no service to third parties, no
   redistribution, no sublicensing, no derivative works except local
   configuration and corpora the evaluator supplies. Benchmarking is
   permitted; publishing benchmark results requires sharing the full
   run record (revision, config, corpus identity) with the owner first
   and a **[DECIDE: 14 / 30]**-day review window for factual correction —
   not approval of conclusions.
4. **Corpora and brains.** Material the evaluator ingests, and the
   resulting brain state, remain the evaluator's. The license claims no
   rights over them, and they need not be deleted at term end; the
   runtime needed to query them does need a further license.
5. **No private components.** Evaluation is of exactly this repository.
   There is no withheld private runtime or fitted private calibration
   (see [private-runtime/README.md](../private-runtime/README.md)), so
   an evaluation result is a result about the shipped bootstrap values
   plus whatever calibration the evaluator's own training produces.
6. **Support during evaluation.** Best-effort, as stated in
   [SUPPORT.md](SUPPORT.md); no SLA unless separately agreed.
   **[DECIDE: is paid evaluation support offered?]**
7. **Feedback.** The owner may use evaluation feedback (defect reports,
   measurements) without restriction; the evaluator retains rights in
   their own material under clause 4.
8. **Termination.** Either party may terminate in writing; material
   breach terminates automatically. On termination the evaluator stops
   running SCCE and deletes copies of the source, retaining clause-4
   material and records needed to substantiate published results.
9. **No warranty.** As-is, to the extent permitted by law. Evaluation
   results are the dated, revision-bound measurements in
   [COMMERCIAL.md](../COMMERCIAL.md); nothing here warrants fitness for a
   regulated use.
10. **Conversion.** Evaluation fees, if any, **[DECIDE: none / credited
    against a commercial license / separate]**.

## Owner decision checklist

- [ ] Grant mechanism (clause 1) and who may sign
- [ ] Term length (clause 2)
- [ ] Benchmark-publication review window (clause 3)
- [ ] Evaluation support offering (clause 6)
- [ ] Fee / credit policy (clause 10)
- [ ] Governing law and venue (not drafted above — needs counsel)
- [ ] Whether adopted terms live here, in LICENSE, or in a signed PDF

Until every box is decided and the owner adopts the result in writing,
the honest one-line summary is: **evaluation licenses are available by
separate written agreement; terms are negotiable and not yet published.**
