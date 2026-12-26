// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { AlignmentAlternativeSet } from "./alignment-alternatives.js";
import {
  alignmentCalibrationFeatures,
  type AlignmentCalibrationObservation
} from "./alignment-calibration.js";
import type { AlignmentPromotionObservation } from "./alignment-promotion.js";
import { normalizeCanonicalSurface } from "./normalization-contract.js";
import { ALIGNABLE_UNIT_KINDS } from "./sparse-alignment-candidates.js";
import { canonicalStringify, createHasher, toJsonValue } from "./primitives.js";
import type { SurfaceLattice } from "./surface-lattice.js";
import type {
  SparseAlignmentCandidateSupport,
  SparseAlignmentTargetIndex
} from "./sparse-alignment-candidates.js";
import type { SparseFusedTransportPlan } from "./sparse-fused-transport.js";
import type { TransportEvidenceAllocation } from "./transport-evidence-allocation.js";
import type { Hasher, JsonValue } from "./types.js";

export const ALIGNMENT_HELDOUT_EVALUATION_SCHEMA =
  "scce.alignment_heldout_evaluation.v1" as const;

export interface AlignmentHeldoutFamilyResult {
  sourceFamilyId: string;
  supportId: string;
  referencePlanId: string;
  requiredGraphTargetCount: number;
  candidateRecoveredGraphTargetCount: number;
  finalRecoveredGraphTargetCount: number;
  candidateRecall: number;
  finalRecall: number;
  exactAnchorsPreserved: boolean;
  unsupportedAdditionCount: number;
  /** Required ports this family's surface never mentions: present-but-unrealized meaning, not a miss. */
  unrealizedGraphTargetIds: string[];
  outcome: boolean;
}

export interface AlignmentHeldoutEvaluationArtifact {
  schema: typeof ALIGNMENT_HELDOUT_EVALUATION_SCHEMA;
  id: string;
  seriesId: string;
  planId: string;
  inductionSupportId: string;
  inductionSourceFamilyId: string;
  evidenceAllocationId: string;
  targetIndexId: string;
  requiredGraphTargetIds: string[];
  heldout: AlignmentHeldoutFamilyResult[];
  minimumCandidateRecall: 1;
  minimumFinalRecall: 0.98;
  maximumUnsupportedAdditions: 0;
  audit: JsonValue;
}

export interface AutomaticAlignmentEvaluation {
  artifacts: AlignmentHeldoutEvaluationArtifact[];
  promotionObservations: AlignmentPromotionObservation[];
  calibrationObservations: AlignmentCalibrationObservation[];
  candidateRecall: {
    evaluatedPlanCount: number;
    heldoutFamilyEvaluations: number;
    minimum: number;
    mean: number;
    perfectCount: number;
  };
}

/**
 * Cross-fits every retained plan against dependency-independent supports.
 * Candidate recall is measured before transport recovery because no downstream
 * solver can recover a target removed from candidate support.
 */
export function compileAutomaticAlignmentEvaluation(input: {
  alternativeSets: readonly AlignmentAlternativeSet[];
  supports: readonly SparseAlignmentCandidateSupport[];
  referencePlans: readonly SparseFusedTransportPlan[];
  evidenceAllocations: readonly TransportEvidenceAllocation[];
  targetIndex: SparseAlignmentTargetIndex;
  lattices?: readonly SurfaceLattice[];
  hasher?: Hasher;
}): AutomaticAlignmentEvaluation {
  const hasher = input.hasher ?? createHasher();
  const supportById = uniqueMap(input.supports, row => row.id);
  const latticeById = uniqueMap(input.lattices ?? [], row => row.id);
  const referenceBySupportId = uniqueMap(
    input.referencePlans,
    row => row.supportId
  );
  const allocationByPlanId = uniqueMap(
    input.evidenceAllocations,
    row => row.transportPlanId
  );
  const targetById = uniqueMap(input.targetIndex.targets, row => row.id);
  const oneSupportPerFamily = representativeSupports(input.supports);
  const artifacts: AlignmentHeldoutEvaluationArtifact[] = [];
  const promotionObservations: AlignmentPromotionObservation[] = [];
  const calibrationObservations: AlignmentCalibrationObservation[] = [];
  // Per-support and per-target structures the cross-fit loop reads are
  // functions of ONE support (or ONE target) but were rebuilt inside the
  // innermost (hypothesis x family) loop: with H hypotheses and F families
  // every support's candidate set, reference-plan selection, lattice surface
  // set and anchor list was reconstructed H times, and every target's
  // surface-key set once per selected-target scan. That recomputation --
  // not the cross-fit itself -- was the quadratic term. Each bundle below is
  // built exactly once; the loop body only does set lookups against them,
  // and every produced value is identical to the rebuilt version.
  const targetSurfaceKeys = new Map<string, ReadonlySet<string>>();
  for (const target of input.targetIndex.targets) {
    targetSurfaceKeys.set(target.id, new Set([
      ...(target.observableSurfaceKeys ?? []),
      ...(target.observableSurfaceUnitKeys ?? [])
    ]));
  }
  interface SupportBundle {
    candidateTargets: ReadonlySet<string>;
    exactAnchorCandidates: SparseAlignmentCandidateSupport["candidates"];
    latticeSurfaceSet: ReadonlySet<string> | undefined;
    latticeEvidence: ReadonlySet<string> | undefined;
    selectedTargets: ReadonlySet<string> | undefined;
    selectedCandidateIds: ReadonlySet<string> | undefined;
  }
  const supportBundles = new Map<string, SupportBundle>();
  for (const support of oneSupportPerFamily) {
    const referencePlan = referenceBySupportId.get(support.id);
    const lattice = latticeById.get(support.latticeId);
    supportBundles.set(support.id, {
      candidateTargets: new Set(support.candidates.map(candidate =>
        candidate.graphTargetId)),
      exactAnchorCandidates: support.candidates.filter(candidate =>
        candidate.supportKinds.includes("exact_observable_anchor")),
      latticeSurfaceSet: lattice ? new Set(latticeSurfaces(lattice)) : undefined,
      latticeEvidence: lattice ? latticeEvidenceIds(lattice) : undefined,
      selectedTargets: referencePlan
        ? new Set(selectedGraphTargetIds(referencePlan))
        : undefined,
      selectedCandidateIds: referencePlan
        ? new Set(referencePlan.cells
          .filter(cell => cell.mass > 1e-12)
          .map(cell => cell.candidateId))
        : undefined
    });
  }

  for (const set of [...input.alternativeSets].sort((left, right) =>
    left.id.localeCompare(right.id))) {
    for (const hypothesis of set.hypotheses) {
      const plan = hypothesis.plan;
      const inductionSupport = supportById.get(plan.supportId);
      const allocation = allocationByPlanId.get(plan.id);
      if (!inductionSupport || !allocation
        || allocation.status !== "conserved"
        || plan.targetIndexId !== input.targetIndex.id) continue;
      const requiredGraphTargetIds = selectedGraphTargetIds(plan);
      if (!requiredGraphTargetIds.length) continue;
      const required = new Set(requiredGraphTargetIds);
      const requiredHyperedges = new Set(requiredGraphTargetIds.map(id =>
        targetById.get(id)?.hyperedgeId).filter(Boolean));
      // Union of surface keys per required hyperedge, built once per
      // hypothesis: the addition scan below is then a set intersection per
      // selected target instead of a required-list scan with per-target set
      // construction inside the family loop.
      const requiredKeysByHyperedge = new Map<string, Set<string>>();
      for (const requiredId of requiredGraphTargetIds) {
        const hyperedgeId = targetById.get(requiredId)?.hyperedgeId;
        if (!hyperedgeId) continue;
        const keys = requiredKeysByHyperedge.get(hyperedgeId) ?? new Set<string>();
        for (const key of targetSurfaceKeys.get(requiredId) ?? []) keys.add(key);
        requiredKeysByHyperedge.set(hyperedgeId, keys);
      }
      const heldout: AlignmentHeldoutFamilyResult[] = [];
      for (const support of oneSupportPerFamily) {
        if (support.sourceFamilyId === inductionSupport.sourceFamilyId) continue;
        const referencePlan = referenceBySupportId.get(support.id);
        if (!referencePlan) continue;
        const bundle = supportBundles.get(support.id)!;
        const selectedTargets = bundle.selectedTargets!;
        const expressible = bundle.latticeSurfaceSet
          ? expressibleTargetIds(requiredGraphTargetIds, targetById, bundle.candidateTargets, bundle.latticeSurfaceSet, bundle.latticeEvidence!)
          : requiredGraphTargetIds;
        if (!expressible.length) continue;
        const expressibleSet = new Set(expressible);
        const unrealizedGraphTargetIds = requiredGraphTargetIds.filter(id => !expressibleSet.has(id));
        const candidateRecoveredGraphTargetCount = expressible.filter(id =>
          bundle.candidateTargets.has(id)).length;
        const finalRecoveredGraphTargetCount = expressible.filter(id =>
          selectedTargets.has(id)).length;
        const candidateRecall =
          candidateRecoveredGraphTargetCount / expressible.length;
        const finalRecall =
          finalRecoveredGraphTargetCount / expressible.length;
        const heldoutExactAnchors = bundle.exactAnchorCandidates.filter(candidate =>
          expressibleSet.has(candidate.graphTargetId));
        const exactAnchorsPreserved = heldoutExactAnchors.every(candidate =>
          bundle.selectedCandidateIds!.has(candidate.id));
        // A sibling port of a required hyperedge that shows the same surface is the same alignment seen twice, not an addition.
        const unsupportedAdditionCount = [...selectedTargets].filter(id => {
          if (required.has(id)) return false;
          const hyperedgeId = targetById.get(id)?.hyperedgeId;
          if (!hyperedgeId || !requiredHyperedges.has(hyperedgeId)) return false;
          const requiredKeys = requiredKeysByHyperedge.get(hyperedgeId);
          if (!requiredKeys) return true;
          const surfaces = targetSurfaceKeys.get(id);
          if (!surfaces) return true;
          return ![...surfaces].some(key => requiredKeys.has(key));
        }).length;
        heldout.push({
          sourceFamilyId: support.sourceFamilyId,
          supportId: support.id,
          referencePlanId: referencePlan.id,
          requiredGraphTargetCount: expressible.length,
          candidateRecoveredGraphTargetCount,
          finalRecoveredGraphTargetCount,
          candidateRecall,
          finalRecall,
          exactAnchorsPreserved,
          unsupportedAdditionCount,
          unrealizedGraphTargetIds,
          outcome: candidateRecall === 1
            && finalRecall >= 0.98
            && exactAnchorsPreserved
            && unsupportedAdditionCount === 0
        });
      }
      const canonical = {
        schema: ALIGNMENT_HELDOUT_EVALUATION_SCHEMA,
        seriesId: set.seriesId,
        planId: plan.id,
        inductionSupportId: inductionSupport.id,
        inductionSourceFamilyId: inductionSupport.sourceFamilyId,
        evidenceAllocationId: allocation.id,
        targetIndexId: input.targetIndex.id,
        requiredGraphTargetIds,
        heldout: heldout.sort((left, right) =>
          left.sourceFamilyId.localeCompare(right.sourceFamilyId)),
        minimumCandidateRecall: 1 as const,
        minimumFinalRecall: 0.98 as const,
        maximumUnsupportedAdditions: 0 as const
      };
      const artifact: AlignmentHeldoutEvaluationArtifact = {
        ...canonical,
        id: stableId(hasher, "alignment_heldout_evaluation", canonical),
        audit: toJsonValue({
          evaluator: "kernel.alignment_heldout.crossfit.v1",
          contentAddressedPlanBinding: true,
          contentAddressedEvidenceAllocationBinding: true,
          sourceFamilyDisjoint: true,
          candidateRecallMeasuredBeforeTransport: true,
          finalRecallCannotExceedCandidateRecall:
            heldout.every(row => row.finalRecall <= row.candidateRecall + 1e-12)
        })
      };
      artifacts.push(artifact);
      promotionObservations.push({
        id: stableId(hasher, "alignment_promotion_observation", [
          artifact.id,
          "induction",
          inductionSupport.sourceFamilyId
        ]),
        seriesId: set.seriesId,
        planId: plan.id,
        sourceFamilyId: inductionSupport.sourceFamilyId,
        partition: "induction",
        requiredGraphTargetCount: requiredGraphTargetIds.length,
        recoveredGraphTargetCount: requiredGraphTargetIds.length,
        exactAnchorsPreserved: true,
        cycleRecall: 1,
        unsupportedAdditionCount: 0
      });
      for (const result of heldout) {
        promotionObservations.push({
          id: stableId(hasher, "alignment_promotion_observation", [
            artifact.id,
            result.sourceFamilyId,
            result.referencePlanId
          ]),
          seriesId: set.seriesId,
          planId: plan.id,
          sourceFamilyId: result.sourceFamilyId,
          partition: "heldout",
          requiredGraphTargetCount: result.requiredGraphTargetCount,
          recoveredGraphTargetCount: result.finalRecoveredGraphTargetCount,
          exactAnchorsPreserved: result.exactAnchorsPreserved,
          cycleRecall: result.finalRecall,
          unsupportedAdditionCount: result.unsupportedAdditionCount
        });
      }
      const minimumCycleRecall = heldout.length
        ? Math.min(...heldout.map(row => row.finalRecall))
        : 0;
      const unsupported = heldout.reduce((sum, row) =>
        sum + row.unsupportedAdditionCount, 0);
      const features = alignmentCalibrationFeatures({
        plan,
        independentAnchorSourceFamilies: heldout.length,
        cycleRecall: minimumCycleRecall,
        unsupportedAdditionRate: unsupported / Math.max(
          1,
          heldout.length * requiredGraphTargetIds.length
        )
      });
      for (const result of heldout) {
        calibrationObservations.push({
          id: stableId(hasher, "alignment_calibration_observation", [
            artifact.id,
            result.sourceFamilyId
          ]),
          sourceFamilyId: result.sourceFamilyId,
          partition: calibrationPartition(result.sourceFamilyId, hasher),
          outcome: result.outcome,
          features
        });
      }
    }
  }
  const recallValues = artifacts.flatMap(artifact =>
    artifact.heldout.map(row => row.candidateRecall));
  return {
    artifacts: artifacts.sort((left, right) => left.id.localeCompare(right.id)),
    promotionObservations: uniqueObservations(promotionObservations),
    calibrationObservations: uniqueObservations(calibrationObservations),
    candidateRecall: {
      evaluatedPlanCount: artifacts.length,
      heldoutFamilyEvaluations: recallValues.length,
      minimum: recallValues.length ? Math.min(...recallValues) : 0,
      mean: recallValues.length
        ? recallValues.reduce((sum, value) => sum + value, 0)
          / recallValues.length
        : 0,
      perfectCount: recallValues.filter(value => value === 1).length
    }
  };
}

function selectedGraphTargetIds(plan: SparseFusedTransportPlan): string[] {
  const rows = new Map<string, typeof plan.cells>();
  for (const cell of plan.cells) {
    const values = rows.get(cell.surfaceUnitId) ?? [];
    values.push(cell);
    rows.set(cell.surfaceUnitId, values);
  }
  return [...rows.values()].flatMap(cells => {
    const maximum = Math.max(0, ...cells.map(cell => cell.mass));
    return cells.filter(cell => cell.mass > 1e-12
      && cell.mass >= maximum - 1e-12)
      .map(cell => cell.graphTargetId);
  }).filter((id, index, values) => values.indexOf(id) === index).sort();
}

// Only units the candidate generator can align; sub-lexical units align solely through exact anchors, which are candidates already.
function latticeEvidenceIds(lattice: SurfaceLattice): Set<string> {
  return new Set([...(lattice.evidenceIds ?? []), ...lattice.units.flatMap(unit => unit.evidenceIds ?? [])].map(String));
}

function latticeSurfaces(lattice: SurfaceLattice): string[] {
  return [...new Set(lattice.units
    .filter(unit => {
      const kinds = unit.proposalSources ?? (unit.kind ? [unit.kind] : undefined);
      return !kinds || kinds.some(kind => ALIGNABLE_UNIT_KINDS.has(kind));
    })
    .map(unit => normalizeCanonicalSurface(unit.normalized, lattice.normalizationContract)))];
}

/** A required port counts only when the held-out surface could express it: it has a candidate, or its own fact is evidenced there and its surface occurs. */
function expressibleTargetIds(
  required: readonly string[],
  targetById: ReadonlyMap<string, SparseAlignmentTargetIndex["targets"][number]>,
  candidateTargets: ReadonlySet<string>,
  surfaceSet: ReadonlySet<string>,
  evidenceIds: ReadonlySet<string>
): string[] {
  // Same rule the candidate postings use: a unit surface equal to an observable surface key.
  const mentioned = (keys: readonly string[]) => keys.some(key => key.length > 0 && surfaceSet.has(key));
  const expressible = new Set(required.filter(id => {
    if (candidateTargets.has(id)) return true;
    const target = targetById.get(id);
    // A port is expressible only where its own fact is evidenced and its surface occurs; a bare mention of the surface asserts nothing.
    return target?.kind === "incidence"
      && mentioned([...target.observableSurfaceKeys, ...(target.observableSurfaceUnitKeys ?? [])])
      && target.evidenceIds.some(evidenceId => evidenceIds.has(String(evidenceId)));
  }));
  for (const id of required) {
    const target = targetById.get(id);
    if (target?.kind === "relation" && required.some(other =>
      other !== id && expressible.has(other) && targetById.get(other)?.hyperedgeId === target.hyperedgeId)) {
      expressible.add(id);
    }
  }
  return required.filter(id => expressible.has(id));
}

function representativeSupports(
  supports: readonly SparseAlignmentCandidateSupport[]
): SparseAlignmentCandidateSupport[] {
  const byFamily = new Map<string, SparseAlignmentCandidateSupport>();
  for (const support of [...supports].sort((left, right) =>
    left.id.localeCompare(right.id))) {
    if (!byFamily.has(support.sourceFamilyId)) {
      byFamily.set(support.sourceFamilyId, support);
    }
  }
  return [...byFamily.values()].sort((left, right) =>
    left.sourceFamilyId.localeCompare(right.sourceFamilyId));
}

function calibrationPartition(
  sourceFamilyId: string,
  hasher: Hasher
): "fit" | "holdout" {
  const prefix = hasher.digestHex(sourceFamilyId).slice(0, 2);
  return Number.parseInt(prefix, 16) % 5 === 0 ? "holdout" : "fit";
}

function uniqueMap<T>(
  rows: readonly T[],
  key: (row: T) => string
): Map<string, T> {
  const out = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    if (!out.has(id)) out.set(id, row);
  }
  return out;
}

function uniqueObservations<T extends { id: string }>(rows: readonly T[]): T[] {
  return [...new Map(rows.map(row => [row.id, row])).values()].sort((left, right) =>
    left.id.localeCompare(right.id));
}

function stableId(hasher: Hasher, namespace: string, value: unknown): string {
  return `${namespace}.${hasher.digestHex(canonicalStringify(value)).slice(0, 40)}`;
}
