// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { EvidenceId, JsonValue, NodeId } from "./types.js";
import type { RelationHypothesis } from "./relation-hypothesis.js";

export type SemanticAtomPolarity = 1 | -1;
export type SemanticProofVerdict = string;
export type SemanticConstraintKind = string;

export interface SemanticRoleBinding {
  name: string;
  value: string;
  normalized: string;
  type: string;
  features: string[];
  weight: number;
  nodeId?: NodeId;
  evidenceId?: EvidenceId;
}

export interface SemanticQuantity {
  value: number;
  unit?: string;
  lower?: number;
  upper?: number;
  inclusiveLower: boolean;
  inclusiveUpper: boolean;
}

export interface SemanticTemporalScope {
  lower?: number;
  upper?: number;
  instant?: number;
  granularity: string;
}

export interface SemanticConstraint {
  id: string;
  kind: SemanticConstraintKind;
  subject: string;
  operator: string;
  value: JsonValue;
  confidence: number;
  evidenceIds: EvidenceId[];
}

export interface SemanticAtom {
  id: string;
  predicate: string;
  predicateHypotheses?: RelationHypothesis[];
  /** Symbol index of the predicate in sourceText; predicateFeatures is a pure function of (predicate, sourceText, predicateIndex). */
  predicateIndex?: number;
  predicateFeatures: string[];
  roles: SemanticRoleBinding[];
  constraints: SemanticConstraint[];
  polarity: SemanticAtomPolarity;
  alpha: number;
  modality: string;
  source: string;
  sourceText: string;
  /**
   * Char range of sourceText inside the cleaned source text it was split from
   * (cleanSemanticText / splitSemanticSentencesWithRanges). Present only when the sentence is an exact
   * substring of that cleaned text, so a stored proposition node can reference its evidence span by
   * (evidenceId, range) instead of re-materializing the sentence a second time.
   */
  sourceTextRange?: { start: number; end: number };
  evidenceIds: EvidenceId[];
  nodeIds: NodeId[];
  vector: number[];
  proofClass: string;
  certifiesFactualProof: boolean;
  proofBoundaryReason?: string;
}
