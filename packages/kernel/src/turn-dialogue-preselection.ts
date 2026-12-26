// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { CandidateField } from "./candidate.js";
import {
  createDiscourseProvenanceBinding,
  createDiscourseTurnObservation,
  interpretationAdjustmentSelectionForTypedCandidate,
  isDiscourseInterpretationAdjustment,
  resolveDiscourseState,
  type DialogueCognitiveState,
  type DiscourseInterpretationAdjustment,
  type DiscoursePreselectionCandidate,
  type DiscourseReferent,
  type DiscourseResolution,
  type DiscourseRouteSignal,
  type DiscourseTopic,
  type DiscourseTurnObservation
} from "./discourse-state.js";
import type { ConversationTurnSurface } from "./language-construction.js";
import { jsonRecord, kernelString, uniqueKernelStrings } from "./kernel-answer-primitives.js";
import { createHasher, toJsonValue } from "./primitives.js";
import type { TurnRequirementField } from "./turn-requirements.js";
import type { EvidenceSpan, GraphSnapshot, JsonValue, TurnResult } from "./types.js";

/** The conversation's own turns, as surfaces. Kept in their own namespace: never projected into evidence ids. */
export function conversationTurnSurfacesFromMetadata(metadata: JsonValue | undefined): ConversationTurnSurface[] {
  const session = jsonRecord(jsonRecord(metadata).session);
  const sessionId = kernelString(session.sessionId);
  const rows = Array.isArray(session.recentTurns) ? session.recentTurns : [];
  if (!sessionId) return [];
  return rows
    .map((value, index): ConversationTurnSurface | undefined => {
      const record = jsonRecord(value as JsonValue);
      const surface = (kernelString(record.text) ?? "").trim();
      if (!surface) return undefined;
      const turnIndex = Number(record.turnIndex);
      return {
        turnId: kernelString(record.id) || `${sessionId}:${index}`,
        turnIndex: Number.isFinite(turnIndex) ? turnIndex : index,
        ...(kernelString(record.roleId) ? { roleId: kernelString(record.roleId) } : {}),
        surface
      };
    })
    .filter((turn): turn is ConversationTurnSurface => turn !== undefined)
    .sort((left, right) => left.turnIndex - right.turnIndex);
}

export function dialogueInterpretationAdjustmentsFromMetadata(
  metadata: JsonValue | undefined,
  previousState?: DialogueCognitiveState,
  durableAdjustments: readonly DiscourseInterpretationAdjustment[] = []
): DiscourseInterpretationAdjustment[] {
  const dialogue = jsonRecord(jsonRecord(metadata).dialogue);
  const byId = new Map<string, DiscourseInterpretationAdjustment>();
  for (const value of previousState?.interpretationAdjustments ?? []) {
    if (isDiscourseInterpretationAdjustment(value)) byId.set(value.id, value);
  }
  for (const value of durableAdjustments) {
    if (isDiscourseInterpretationAdjustment(value)) byId.set(value.id, value);
  }
  const incoming = Array.isArray(dialogue.interpretationAdjustments) ? dialogue.interpretationAdjustments : [];
  for (const value of incoming) {
    if (!isDiscourseInterpretationAdjustment(value)) continue;
    byId.delete(value.id);
    byId.set(value.id, value);
  }
  return [...byId.values()].slice(-128);
}

export function typedDialoguePreselection(input: {
  conversationId: string;
  turnId: string;
  turnIndex: number;
  roleId: string;
  surfaceHash: string;
  requirementField: TurnRequirementField;
  entailment: TurnResult["entailment"];
  graph: GraphSnapshot;
  selectedEvidence: readonly EvidenceSpan[];
  previousState?: DialogueCognitiveState;
  hasher: ReturnType<typeof createHasher>;
}): {
  observation: DiscourseTurnObservation;
  candidates: DiscoursePreselectionCandidate[];
} {
  const selectedEvidenceIds = new Set(input.selectedEvidence.map(span => String(span.id)));
  const proofEvidenceIds = new Set(input.entailment.evidenceIds.map(String).filter(id => selectedEvidenceIds.has(id)));
  const roleIds = uniqueKernelStrings(input.requirementField.requiredFeatures.map(feature => feature.origin.semanticRoleId));
  const frameIds = uniqueKernelStrings(input.requirementField.activatedFrameIds);
  const previousByNodeId = new Map(
    (input.previousState?.referents ?? []).flatMap(referent => referent.nodeIds.map(nodeId => [String(nodeId), referent] as const))
  );
  const graphNodeById = new Map(input.graph.nodes.map(node => [String(node.id), node] as const));
  const previousByEvidenceId = new Map<string, DialogueCognitiveState["referents"][number] | undefined>();
  for (const referent of input.previousState?.referents ?? []) {
    for (const evidenceId of referent.evidenceIds) {
      const key = String(evidenceId);
      const prior = previousByEvidenceId.get(key);
      if (prior && prior.id !== referent.id) previousByEvidenceId.set(key, undefined);
      else if (!previousByEvidenceId.has(key)) previousByEvidenceId.set(key, referent);
    }
  }
  const proofNodes = input.graph.nodes.filter(node => node.evidenceIds.some(id => proofEvidenceIds.has(String(id))));
  const evidenceById = new Map(input.selectedEvidence.map(span => [String(span.id), span]));
  const mappings = input.entailment.mappings.filter(mapping => mapping.evidenceIds.some(id => proofEvidenceIds.has(String(id))));
  const mentions = mappings.flatMap(mapping => {
    const evidenceIds = uniqueKernelStrings(mapping.evidenceIds.map(String).filter(id => proofEvidenceIds.has(id)));
    const candidateNodes = proofNodes.filter(node => node.evidenceIds.some(id => evidenceIds.includes(String(id))));
    if (!candidateNodes.length) return [];
    const candidateReferentIds = uniqueKernelStrings(candidateNodes.map(node => {
      const referent = previousByNodeId.get(String(node.id))
        ?? node.evidenceIds.map(id => previousByEvidenceId.get(String(id))).find((value): value is NonNullable<typeof value> => Boolean(value));
      return referent?.id ?? String(node.id);
    }));
    const sourceVersionIds = uniqueKernelStrings([
      ...mapping.sourceVersionIds.map(String),
      ...evidenceIds.map(id => String(evidenceById.get(id)?.sourceVersionId ?? ""))
    ]);
    return [{
      schema: "scce.discourse_mention.v2" as const,
      id: `disc2.preselection.mention.${input.hasher.digestHex(`${mapping.id}:${evidenceIds.join("|")}:${candidateReferentIds.join("|")}`).slice(0, 32)}`,
      sourceIdentityIds: uniqueKernelStrings([mapping.id, mapping.obligationId, ...evidenceIds, ...candidateReferentIds]),
      kindId: mapping.kind,
      surfaceHash: input.hasher.digestHex(mapping.claimText),
      semanticRoleIds: roleIds,
      requestedSlotIds: [mapping.obligationId],
      learnedFrameIds: frameIds,
      candidateNodeIds: uniqueKernelStrings(candidateNodes.map(node => String(node.id))),
      candidateReferentIds,
      scopeIds: sourceVersionIds
    }];
  });
  const observation = createDiscourseTurnObservation({
    conversationId: input.conversationId,
    turnId: input.turnId,
    turnIndex: input.turnIndex,
    roleId: input.roleId,
    surfaceHash: input.surfaceHash,
    learnedFrameIds: frameIds,
    requestedSlotIds: uniqueKernelStrings(mentions.flatMap(mention => mention.requestedSlotIds)),
    explicitAnchorNodeIds: uniqueKernelStrings(proofNodes.map(node => String(node.id))),
    scopeIds: uniqueKernelStrings(mentions.flatMap(mention => mention.scopeIds)),
    mentions
  }, input.hasher);
  const candidates: DiscoursePreselectionCandidate[] = [];
  for (const mention of mentions) {
    for (const referentId of mention.candidateReferentIds) {
      const nodeIds = mention.candidateNodeIds.filter(nodeId => {
        const referent = previousByNodeId.get(nodeId)
          ?? graphNodeById.get(nodeId)?.evidenceIds
            .map(id => previousByEvidenceId.get(String(id))).find((value): value is NonNullable<typeof value> => Boolean(value));
        return (referent?.id ?? nodeId) === referentId;
      });
      const proofForReferent = uniqueKernelStrings(proofNodes
        .filter(node => nodeIds.includes(String(node.id)))
        .flatMap(node => node.evidenceIds.map(String).filter(id => proofEvidenceIds.has(id))));
      if (!proofForReferent.length) continue;
      candidates.push({
        referentId,
        semanticRoleIds: [...mention.semanticRoleIds],
        requestedSlotIds: [...mention.requestedSlotIds],
        learnedFrameIds: [...mention.learnedFrameIds],
        scopeIds: [...mention.scopeIds],
        proofEvidenceIds: proofForReferent
      });
    }
  }
  return { observation, candidates };
}

/**
 * Resolve this turn's discourse state from the preselection the turn already
 * computed. The preselection candidates are the only referents the resolver
 * may bind: each carries proof evidence admitted for this turn, so the
 * referents, topics, provenance bindings, and route signals built here are
 * projections of that proof — never of the request text. A candidate whose
 * proof evidence is missing from the turn's evidence set contributes no
 * referent and no provenance, so its mention stays unresolved rather than
 * acquiring continuity it did not earn. A referent carried from the previous
 * state keeps its identity — id, topic, and introduction turn — but its
 * proof sets and masses are this turn's: the resolver's own admitted-binding
 * refresh already folds a turn's outcome into the stored salience, and
 * carrying that boosted mass back in as the next turn's input would compound
 * it, so a repeated identical turn would not reproduce its predecessor's
 * resolution. Rebuilding the row from current proof keeps the resolution a
 * steady state across a restart.
 */
export function resolveTurnDiscourseState(input: {
  observation: DiscourseTurnObservation;
  candidates: readonly DiscoursePreselectionCandidate[];
  graph: GraphSnapshot;
  selectedEvidence: readonly EvidenceSpan[];
  entailment: TurnResult["entailment"];
  previousState?: DialogueCognitiveState;
  interpretationAdjustments?: readonly DiscourseInterpretationAdjustment[];
  hasher: ReturnType<typeof createHasher>;
}): DiscourseResolution {
  const { observation, hasher } = input;
  const evidenceById = new Map(input.selectedEvidence.map(span => [String(span.id), span]));
  const nodeById = new Map(input.graph.nodes.map(node => [String(node.id), node]));
  const previousReferentById = new Map((input.previousState?.referents ?? []).map(referent => [referent.id, referent]));
  const previousTopicById = new Map((input.previousState?.topics ?? []).map(topic => [topic.id, topic]));
  const referents = new Map<string, DiscourseReferent>();
  const topics = new Map<string, DiscourseTopic>();
  const provenanceBindings: ReturnType<typeof createDiscourseProvenanceBinding>[] = [];
  const routeSignals: DiscourseRouteSignal[] = [];

  for (const mention of observation.mentions) {
    for (const referentId of mention.candidateReferentIds) {
      const proofEvidenceIds = uniqueKernelStrings(
        input.candidates.filter(candidate => candidate.referentId === referentId).flatMap(candidate => candidate.proofEvidenceIds)
      ).filter(id => evidenceById.has(id));
      if (!proofEvidenceIds.length) continue;
      const mappings = input.entailment.mappings.filter(mapping => mapping.evidenceIds.some(id => proofEvidenceIds.includes(String(id))));
      const claimIds = uniqueKernelStrings(mappings.map(mapping => String(mapping.id)));
      const sourceVersionIds = uniqueKernelStrings([
        ...proofEvidenceIds.map(id => String(evidenceById.get(id)?.sourceVersionId ?? "")),
        ...mappings.flatMap(mapping => mapping.sourceVersionIds.map(String))
      ]);
      if (!sourceVersionIds.length) continue;
      const candidateNodes = mention.candidateNodeIds
        .map(nodeId => nodeById.get(nodeId))
        .filter((node): node is NonNullable<typeof node> => node !== undefined);
      const previous = previousReferentById.get(referentId);
      const directNode = nodeById.get(referentId);
      const nodeIds = uniqueKernelStrings([
        ...(directNode ? [String(directNode.id)] : []),
        ...candidateNodes.filter(node => proofEvidenceIds.some(id => node.evidenceIds.map(String).includes(id))).map(node => String(node.id))
      ]);
      if (!nodeIds.length && !claimIds.length) continue;
      const supportMass = clampUnitMass(proofEvidenceIds.reduce((total, id) => total + clampUnitMass(evidenceById.get(id)?.alpha ?? 0), 0) / proofEvidenceIds.length);
      const slotBindings = mention.requestedSlotIds.map(slotId => ({ slotId, nodeIds, claimIds, evidenceIds: proofEvidenceIds }));
      const candidateContext = input.candidates.filter(candidate => candidate.referentId === referentId);
      const topicId = previous?.topicId ?? `disc2.topic.${hasher.digestHex(referentId).slice(0, 32)}`;
      const referent: DiscourseReferent = {
        schema: "scce.discourse_referent.v2",
        id: referentId,
        topicId,
        introducedTurnId: previous?.introducedTurnId ?? observation.turnId,
        introducedTurnIndex: previous?.introducedTurnIndex ?? observation.turnIndex,
        lastMentionTurnIndex: observation.turnIndex,
        nodeIds,
        claimIds,
        relationIds: previous?.relationIds ?? [],
        evidenceIds: proofEvidenceIds,
        sourceVersionIds,
        contradictionIds: previous?.contradictionIds ?? [],
        semanticRoleIds: uniqueKernelStrings([...mention.semanticRoleIds, ...candidateContext.flatMap(candidate => candidate.semanticRoleIds)]),
        learnedFrameIds: uniqueKernelStrings([...mention.learnedFrameIds, ...candidateContext.flatMap(candidate => candidate.learnedFrameIds)]),
        scopeIds: uniqueKernelStrings([...mention.scopeIds, ...candidateContext.flatMap(candidate => candidate.scopeIds)]),
        slotBindings,
        salienceMass: supportMass,
        evidenceSupportMass: supportMass,
        contradictionMass: previous?.contradictionMass ?? 0,
        authorityClassId: previous?.authorityClassId ?? "authority.source"
      };
      referents.set(referentId, referent);
      const previousTopic = previousTopicById.get(topicId);
      topics.set(topicId, {
        schema: "scce.discourse_topic.v2",
        id: topicId,
        statusId: previousTopic?.statusId ?? "topic.active",
        anchorNodeIds: referent.nodeIds,
        referentIds: [referentId],
        claimIds: referent.claimIds,
        evidenceIds: referent.evidenceIds,
        ...(previousTopic?.parentTopicId ? { parentTopicId: previousTopic.parentTopicId } : {}),
        supersedesTopicIds: previousTopic?.supersedesTopicIds ?? [],
        salienceMass: referent.salienceMass,
        lastTurnIndex: observation.turnIndex
      });
      provenanceBindings.push(createDiscourseProvenanceBinding({
        observationId: observation.id,
        mentionId: mention.id,
        referentId,
        routeId: `disc2.route.${hasher.digestHex(`${mention.id}:${referentId}`).slice(0, 32)}`,
        nodeIds: referent.nodeIds.filter(id => nodeIds.includes(id)),
        claimIds: referent.claimIds.filter(id => claimIds.includes(id)),
        evidenceIds: proofEvidenceIds,
        sourceVersionIds: referent.sourceVersionIds.filter(id => sourceVersionIds.includes(id)),
        contradictionIds: referent.contradictionIds
      }, hasher));
      routeSignals.push({ mentionId: mention.id, referentId, graphRouteCoherence: supportMass });
    }
  }

  return resolveDiscourseState({
    observation,
    previousState: input.previousState,
    referents: [...referents.values()],
    topics: [...topics.values()],
    routeSignals,
    provenanceBindings,
    interpretationAdjustments: input.interpretationAdjustments ?? [],
    interpretationContext: typedDialogueTurnContext(input.candidates),
    hasher
  });
}

function clampUnitMass(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

export function typedDialogueTurnContext(candidates: readonly DiscoursePreselectionCandidate[]): Pick<DiscoursePreselectionCandidate, "semanticRoleIds" | "requestedSlotIds" | "learnedFrameIds" | "scopeIds"> {
  return {
    semanticRoleIds: uniqueKernelStrings(candidates.flatMap(context => context.semanticRoleIds)),
    requestedSlotIds: uniqueKernelStrings(candidates.flatMap(context => context.requestedSlotIds)),
    learnedFrameIds: uniqueKernelStrings(candidates.flatMap(context => context.learnedFrameIds)),
    scopeIds: uniqueKernelStrings(candidates.flatMap(context => context.scopeIds))
  };
}

export function preselectionReferentProofEvidenceIds(candidates: readonly DiscoursePreselectionCandidate[]): string[][] {
  const byReferent = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const ids = byReferent.get(candidate.referentId) ?? new Set<string>();
    for (const id of candidate.proofEvidenceIds) ids.add(id);
    byReferent.set(candidate.referentId, ids);
  }
  return [...byReferent.values()].map(ids => [...ids].sort());
}

export function preferredDialogueEvidenceForAdjustments(
  candidates: readonly DiscoursePreselectionCandidate[],
  adjustments: readonly DiscourseInterpretationAdjustment[]
): ReadonlySet<string> | undefined {
  if (!adjustments.length) return undefined;
  const context = typedDialogueTurnContext(candidates);
  const owners = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const ids = owners.get(candidate.referentId) ?? new Set<string>();
    for (const id of candidate.proofEvidenceIds) ids.add(id);
    owners.set(candidate.referentId, ids);
  }
  const ranked = [...owners].map(([referentId, evidenceIds]) => ({ evidenceIds, selection: interpretationAdjustmentSelectionForTypedCandidate({
    candidate: { referentId, ...context, proofEvidenceIds: [...evidenceIds] }, adjustments
  }) })).sort((left, right) => right.selection.delta - left.selection.delta);
  const first = ranked[0];
  return first && first.selection.delta > 0 && first.selection.delta > (ranked[1]?.selection.delta ?? 0)
    ? first.evidenceIds : undefined;
}

export function applyDialogueInterpretationAdjustments(input: {
  field: CandidateField;
  candidates: readonly DiscoursePreselectionCandidate[];
  adjustments: readonly DiscourseInterpretationAdjustment[];
}): CandidateField {
  if (!input.adjustments.length || !input.candidates.length) return input.field;
  // A field candidate answers the whole request, so its typed context is the turn's, not one mention's source.
  const turnContext = typedDialogueTurnContext(input.candidates);
  let adjustedCount = 0;
  const candidates = input.field.candidates.map(candidate => {
    const evidenceIds = new Set(candidate.evidenceIds.map(String));
    const contexts = input.candidates.filter(context => context.proofEvidenceIds.some(id => evidenceIds.has(id)));
    const referentIds = uniqueKernelStrings(contexts.map(context => context.referentId));
    // A candidate carrying evidence for multiple typed referents is ambiguous;
    // leave it neutral rather than letting feedback choose among unresolved proof.
    if (referentIds.length !== 1) return candidate;
    const selection = interpretationAdjustmentSelectionForTypedCandidate({
      candidate: { referentId: referentIds[0]!, ...turnContext, proofEvidenceIds: uniqueKernelStrings(contexts.flatMap(context => context.proofEvidenceIds)) },
      adjustments: input.adjustments
    });
    if (!selection.delta) return candidate;
    adjustedCount++;
    return {
      ...candidate,
      selectionAdjustment: selection.delta,
      audit: toJsonValue({
        ...jsonRecord(candidate.audit),
        typedDialogueSelection: {
          referentId: referentIds[0],
          delta: selection.delta,
          adjustmentIds: selection.adjustmentIds,
          proofEvidenceIds: contexts.flatMap(context => context.proofEvidenceIds)
        }
      })
    };
  });
  return adjustedCount
    ? { ...input.field, candidates }
    : input.field;
}
