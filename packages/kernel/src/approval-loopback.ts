// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { canonicalStringify, createHasher } from "./primitives.js";
import type { Hasher, JsonValue } from "./types.js";

/**
 * Approval loopback policy (item 57), kernel side only.
 *
 * Governed-action verification took `approved: boolean` -- a bit any caller
 * in the same process could set, including the loop that proposed the
 * action. That is not approval; it is the proposer agreeing with itself.
 * This module is the policy the UX must satisfy, whatever surface collects
 * the decision:
 *
 * - a challenge binds proposal id + payload attestation + expiry, so an
 *   approval cannot be replayed onto a different payload or a later action;
 * - the approver must be a named principal distinct from the proposer, and
 *   never the autonomous loop itself;
 * - the decision must land inside the proposal's lifetime;
 * - each challenge is single-use: a consumed approval cannot verify twice.
 *
 * The kernel cannot authenticate the human -- that is the host/UX boundary,
 * reported as a hook. What it can do, and does, is refuse every approval
 * shape that is indistinguishable from self-approval.
 */

export interface ApprovalChallenge {
  readonly schema: "scce.approval_challenge.v1";
  readonly proposalId: string;
  readonly attestation: string;
  readonly proposerId: string;
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly challengeHash: string;
}

export interface ApprovalDecision {
  readonly challengeHash: string;
  readonly approverId: string;
  readonly approved: boolean;
  readonly decidedAt: number;
}

export type ApprovalVerdict =
  | { readonly ok: true; readonly reason: "approved" }
  | { readonly ok: false; readonly reason: ApprovalRefusalReason };

export type ApprovalRefusalReason =
  | "approval_missing"
  | "approval_declined"
  | "approval_challenge_mismatch"
  | "approval_self_approval"
  | "approval_unnamed_approver"
  | "approval_expired"
  | "approval_before_issue"
  | "approval_replayed";

/** Principals that can never approve: the loop proposing is not a second party. */
const NON_APPROVER_IDS = new Set([
  "system",
  "autonomous-loop",
  "autonomous_loop",
  "kernel",
  "mouth",
  "judge",
  "proposer"
]);

export function issueApprovalChallenge(input: {
  proposalId: string;
  attestation: string;
  proposerId: string;
  issuedAt: number;
  expiresAt: number;
  hasher?: Hasher;
}): ApprovalChallenge {
  const hasher = input.hasher ?? createHasher();
  const body = {
    schema: "scce.approval_challenge.v1" as const,
    proposalId: input.proposalId,
    attestation: input.attestation,
    proposerId: input.proposerId,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt
  };
  return { ...body, challengeHash: hasher.digestHex(canonicalStringify(body)) };
}

/**
 * Verify a decision against its challenge. `consumedChallengeHashes` is the
 * caller's single-use registry; on success the caller must add the hash.
 * Pure: this function never mutates the registry it is given.
 */
export function verifyApprovalDecision(input: {
  challenge: ApprovalChallenge;
  decision: ApprovalDecision | undefined;
  consumedChallengeHashes?: ReadonlySet<string>;
  now: number;
}): ApprovalVerdict {
  const { challenge, decision } = input;
  if (!decision) return { ok: false, reason: "approval_missing" };
  if (decision.challengeHash !== challenge.challengeHash) {
    return { ok: false, reason: "approval_challenge_mismatch" };
  }
  const approverId = decision.approverId.trim();
  if (!approverId) return { ok: false, reason: "approval_unnamed_approver" };
  if (approverId === challenge.proposerId.trim() || NON_APPROVER_IDS.has(approverId.toLocaleLowerCase())) {
    return { ok: false, reason: "approval_self_approval" };
  }
  if (!decision.approved) return { ok: false, reason: "approval_declined" };
  if (decision.decidedAt < challenge.issuedAt) return { ok: false, reason: "approval_before_issue" };
  if (decision.decidedAt > challenge.expiresAt || input.now > challenge.expiresAt) {
    return { ok: false, reason: "approval_expired" };
  }
  if (input.consumedChallengeHashes?.has(challenge.challengeHash)) {
    return { ok: false, reason: "approval_replayed" };
  }
  return { ok: true, reason: "approved" };
}

/** Audit shape for a challenge/decision pair; carries no payload. */
export function approvalAuditRecord(
  challenge: ApprovalChallenge,
  decision: ApprovalDecision | undefined,
  verdict: ApprovalVerdict
): JsonValue {
  return {
    schema: "scce.approval_audit.v1",
    proposalId: challenge.proposalId,
    challengeHash: challenge.challengeHash,
    proposerId: challenge.proposerId,
    approverId: decision?.approverId ?? null,
    approved: decision?.approved ?? null,
    decidedAt: decision?.decidedAt ?? null,
    expiresAt: challenge.expiresAt,
    verdict: verdict.reason
  } as JsonValue;
}
