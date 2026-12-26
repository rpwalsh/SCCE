// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { runtimeMotionCandidateField, type RuntimeReplanMotion } from "../runtime-motion.js";
import { createHasher } from "../primitives.js";
import type { CandidateField, CandidateSurface } from "../candidate-contract.js";
import { admitCandidatesForAuthority } from "../request-authority.js";
import { createJudge } from "../judge.js";
import { deriveTurnRequirementField } from "../turn-requirements.js";
import { DEFAULT_POLICY } from "../safety.js";

describe("runtimeMotionCandidateField (plan item: kernel-training sessionBound investigation)", () => {
  it("adds the runtime-motion continuation alongside the base field's candidates instead of discarding them", () => {
    const hasher = createHasher();
    const realAnswer: CandidateSurface = {
      id: "candidate:real-answer",
      kind: "proof-answer",
      answer: "The release codename is Aster.",
      force: "observed",
      evidenceIds: ["evidence:aster" as CandidateSurface["evidenceIds"][number]],
      scores: {
        support: 0.6,
        contradiction: 0,
        faithfulness: 0.9,
        alphaPressure: 0.2,
        actionability: 0.4,
        evidenceCoverage: 0.9,
        novelty: 0.1,
        realizability: 1
      },
      boundaries: [],
      audit: { source: "fixture" }
    };
    const unrelated: CandidateSurface = { ...realAnswer, id: "candidate:unlicensed-continuation", kind: "dialogue-continuation", force: "unknown", evidenceIds: [] };
    const base: CandidateField = admitCandidatesForAuthority({
      candidates: [realAnswer, unrelated],
      surfaceMass: [{ candidateId: realAnswer.id, mass: 0.8, reason: "fixture" }],
      audit: { source: "fixture-base" },
      scoreTrace: []
    }, "factual");
    const motion: RuntimeReplanMotion = {
      schema: "scce.runtime_motion.learn_hydrate_replan.v1",
      motionId: "motion.learn_hydrate_replan",
      guardId: "guard:fixture",
      attempt: 1,
      trigger: "coherence_support_failure",
      requestedAuthority: "factual",
      parentEpisodeId: "episode:fixture",
      queryHash: "hash:fixture",
      connectorConfigured: false,
      status: "unavailable",
      searchResultCount: 0,
      fetchedSourceCount: 0,
      ingestedSourceCount: 0,
      ingestedEvidenceCount: 0,
      sourceUris: [],
      sourceSurfaces: [],
      failures: [],
      priorRejectedHypotheses: []
    };

    const result = runtimeMotionCandidateField({
      base,
      requestText: "The release codename is Aster",
      authority: "factual",
      motion,
      hasher
    });

    // The base field's real candidate must survive so the judge can still
    // weigh it -- an unavailable/failed acquisition attempt is context for
    // the replan, not grounds to discard an answer the field already had.
    expect(result.candidates.map(candidate => candidate.id)).toContain(realAnswer.id);
    expect(result.candidates.length).toBe(base.candidates.length + 1);
    expect(result.candidates.some(candidate => candidate.kind === "dialogue-continuation")).toBe(true);
    expect(result.surfaceMass.map(row => row.candidateId)).toContain(realAnswer.id);
    const continuation = result.candidates.find(candidate => candidate.id.startsWith("runtime-motion:"))!;
    expect(result.authorityAdmission?.compatibleCandidateIds).toEqual([realAnswer.id, continuation.id]);
    expect(result.authorityAdmission?.admittedCandidateIds).toContain(continuation.id);
    const decision = createJudge().select({ field: result, policy: DEFAULT_POLICY, requestedAuthority: "factual", deterministicReplay: true, requirementField: deriveTurnRequirementField({ requestText: "The release codename is Aster" }) });
    expect(decision.scores.find(row => row.candidateId === continuation.id)?.reasons).not.toContain("hard-failure:authority_selection_mismatch");
    expect(decision.rejected.find(row => row.candidate.id === unrelated.id)?.reasons).toContain("hard-failure:authority_selection_mismatch");
  });

  it("never turns search lead titles, snippets, or URIs into the terminal motion surface", () => {
    const hasher = createHasher();
    const motion: RuntimeReplanMotion = {
      schema: "scce.runtime_motion.learn_hydrate_replan.v1",
      motionId: "motion.learn_hydrate_replan",
      guardId: "guard:no-parrot",
      attempt: 1,
      trigger: "coherence_support_failure",
      requestedAuthority: "factual",
      parentEpisodeId: "episode:no-parrot",
      queryHash: "hash:no-parrot",
      connectorConfigured: true,
      status: "held_for_review",
      searchResultCount: 12,
      fetchedSourceCount: 4,
      ingestedSourceCount: 4,
      ingestedEvidenceCount: 0,
      sourceUris: ["https://example.invalid/lead"],
      sourceSurfaces: ["A copied search snippet must never be spoken as an answer."],
      failures: [],
      priorRejectedHypotheses: []
    };
    const result = runtimeMotionCandidateField({
      base: { candidates: [], surfaceMass: [], audit: {}, scoreTrace: [] },
      requestText: "What controls Pump Alpha?",
      authority: "factual",
      motion,
      unresolvedSlots: ["controller"],
      hasher
    });
    const continuation = result.candidates.find(candidate => candidate.kind === "dialogue-continuation");
    expect(continuation?.answer).toBeTruthy();
    expect(continuation?.answer).not.toContain("copied search snippet");
    expect(continuation?.answer).not.toContain("example.invalid");
  });
});
