// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { calibrated } from "./calibrations/prod-calibrations.js";
import { clamp01 } from "./primitives.js";

/**
 * Decline thresholds for small brains (item 39).
 *
 * The relevance gate's floors are absolute numbers tuned where support mass
 * accumulates from many corroborating priors. A one-document brain has, by
 * construction, almost none of that mass: graph-prior support is
 * log-normalized by prior count, answer-grade mass averages over facts that
 * mostly do not exist yet, and requested-support mass is thin. Held to the
 * large-corpus floors it declines questions its only document directly
 * answers -- measured behaviour, not a hypothetical.
 *
 * The correction is evidence-relative, not a blanket lowering. Floors scale
 * down with measured brain size (log scale, bounded below), and the scaling
 * applies only when the turn itself shows the evidence a decline decision
 * actually turns on: direct evidence present, a subject match, and question
 * overlap. A small brain asked about something it does not hold gets no
 * relaxation at all, so this cannot turn "declines everything" into
 * "answers everything".
 */

export interface DeclineFloorScaleInput {
  /** Measured brain size: direct-evidence plus graph-prior rows the marker reports. */
  readonly brainEvidenceCount: number;
  readonly directEvidenceCount: number;
  readonly maxSubjectAffinity: number;
  readonly maxQuestionOverlap: number;
}

export interface DeclineFloorScale {
  /** Multiplier applied to relevance/support floors, in [small_brain_floor_scale_min, 1]. */
  readonly scale: number;
  readonly smallBrain: boolean;
  /** True only when size scaling AND the turn's own evidence both permit relaxation. */
  readonly relaxationApplies: boolean;
  readonly reasonId: string;
}

export function declineFloorScale(input: DeclineFloorScaleInput): DeclineFloorScale {
  const reference = Math.max(2, calibrated("decline.small_brain_reference_evidence"));
  const minScale = clamp01(calibrated("decline.small_brain_floor_scale_min"));
  const brainEvidenceCount = Number.isFinite(input.brainEvidenceCount)
    ? Math.max(0, Math.floor(input.brainEvidenceCount))
    : 0;
  const smallBrain = brainEvidenceCount < reference;
  if (!smallBrain) {
    return { scale: 1, smallBrain: false, relaxationApplies: false, reasonId: "decline.scale.reference_brain" };
  }
  // Log scale: each halving of brain size below the reference moves the
  // scale the same step toward the floor, so a 1-document brain and a
  // 100-document brain are not treated as the same regime, and neither is
  // held to a floor its support mass cannot reach.
  const sizeRatio = Math.log1p(brainEvidenceCount) / Math.log1p(reference);
  const scale = minScale + (1 - minScale) * clamp01(sizeRatio);
  const evidenceShown = input.directEvidenceCount > 0
    && input.maxSubjectAffinity >= calibrated("decline.small_brain_subject_affinity_floor")
    && input.maxQuestionOverlap >= calibrated("decline.small_brain_question_overlap_floor");
  return {
    scale: evidenceShown ? scale : 1,
    smallBrain: true,
    relaxationApplies: evidenceShown,
    reasonId: evidenceShown
      ? "decline.scale.small_brain_direct_evidence"
      : "decline.scale.small_brain_evidence_not_shown"
  };
}

/** One floor under a scale. Never raises a floor, never drops it to zero. */
export function scaledDeclineFloor(floor: number, scale: DeclineFloorScale): number {
  if (!Number.isFinite(floor)) return floor;
  return Math.max(0.01, floor * scale.scale);
}
