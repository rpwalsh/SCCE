// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { createDiscourseTurnObservation, type DialogueCognitiveState } from "../discourse-state.js";
import { createDialogueCognitiveMemory, isDialogueCognitiveState } from "../dialogue-cognitive-memory.js";
import { createInMemoryDialogueMemoryStore } from "../dialogue-learning.js";
import { createHasher } from "../primitives.js";
import { resolveTurnDiscourseState, typedDialoguePreselection } from "../turn-dialogue-preselection.js";
import type { EvidenceSpan, GraphSnapshot, TurnResult } from "../types.js";

const CONVERSATION_ID = "conversation.wiring";

describe("discourse turn wiring", () => {
  it("resolves a live turn's preselection into a valid admitted dialogue cognitive state", () => {
    const { resolution } = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });

    expect(isDialogueCognitiveState(resolution.state, createHasher())).toBe(true);
    expect(resolution.state.conversationId).toBe(CONVERSATION_ID);
    expect(resolution.state.turnIndex).toBe(1);
    expect(resolution.state.turnId).toBe("turn.1");
    expect(resolution.state.referents).toHaveLength(1);
    expect(resolution.state.referents[0]).toMatchObject({
      id: "node.a",
      evidenceIds: ["evidence.a"],
      sourceVersionIds: ["source.a"],
      lastMentionTurnIndex: 1
    });
    expect(resolution.state.topics).toHaveLength(1);
    expect(resolution.state.topics[0]?.referentIds).toEqual(["node.a"]);
    expect(resolution.state.activeTopicIds).toEqual([resolution.state.topics[0]?.id]);
    expect(resolution.state.bindings).toHaveLength(1);
    expect(resolution.state.bindings[0]?.admitted).toBe(true);
    expect(resolution.state.bindings[0]?.referentId).toBe("node.a");
    expect(resolution.context.evidenceIds).toEqual(["evidence.a"]);
    expect(resolution.state.unresolvedMentionIds).toEqual([]);
    // The turn's only requested slot was filled by proof-bearing slot bindings.
    expect(resolution.state.openSlotIds).toEqual([]);
  });

  it("persists the resolved state through the writer and returns it from a fresh reader", async () => {
    const store = createInMemoryDialogueMemoryStore();
    const { resolution } = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });
    const writer = createDialogueCognitiveMemory({ store, hasher: createHasher() });

    const persisted = await writer.persist(resolution.state, 100, null);
    expect(persisted.result.stored).toBe(true);

    // A fresh memory instance over the same store models a process restart:
    // only the durable interaction-state record can rebuild the head.
    const reader = createDialogueCognitiveMemory({ store, hasher: createHasher() });
    const latest = await reader.latest(CONVERSATION_ID);
    expect(latest).toEqual(resolution.state);
  });

  it("makes the second turn's resolution reflect the first turn's written state", async () => {
    const store = createInMemoryDialogueMemoryStore();
    const memory = createDialogueCognitiveMemory({ store, hasher: createHasher() });
    const first = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });
    await memory.persist(first.resolution.state, 100, null);

    const previous = await memory.latest(CONVERSATION_ID);
    // The follow-up's graph node id is new; continuity must come from the
    // written state keyed by the shared proof evidence, not the node id.
    const second = runTurn({ turnId: "turn.2", turnIndex: 2, nodeId: "node.rehydrated", previousState: previous });

    expect(second.preselection.candidates[0]?.referentId).toBe("node.a");
    expect(second.resolution.state.turnIndex).toBe(2);
    expect(second.resolution.state.referents).toHaveLength(1);
    expect(second.resolution.state.referents[0]?.id).toBe("node.a");
    // Identity is carried from the written state even though this turn's
    // proof arrived under a new graph node id.
    expect(second.resolution.state.referents[0]?.introducedTurnIndex).toBe(1);
    expect(second.resolution.state.referents[0]?.introducedTurnId).toBe("turn.1");
    expect(second.resolution.state.referents[0]?.topicId).toBe(first.resolution.state.referents[0]?.topicId);
    expect(second.resolution.state.referents[0]?.nodeIds).toEqual(["node.rehydrated"]);
    expect(second.resolution.state.referents[0]?.lastMentionTurnIndex).toBe(2);
    expect(second.resolution.state.historyDigestIds).toHaveLength(2);
    expect(second.resolution.state.bindings[0]?.admitted).toBe(true);
    expect(isDialogueCognitiveState(second.resolution.state, createHasher())).toBe(true);

    // Steady-state invariant: a third turn with the same proof form, resolved
    // from the second turn's written state, reproduces the second turn's
    // binding exactly — the stored salience refresh must not compound.
    const third = runTurn({ turnId: "turn.3", turnIndex: 3, nodeId: "node.rehydrated", previousState: second.resolution.state });
    expect(third.resolution.state.bindings.map(binding => [binding.referentId, binding.admitted, binding.confidence]))
      .toEqual(second.resolution.state.bindings.map(binding => [binding.referentId, binding.admitted, binding.confidence]));

    const persistedSecond = await memory.persist(second.resolution.state, 200, previous ?? null);
    expect(persistedSecond.result.stored).toBe(true);
    const head = await createDialogueCognitiveMemory({ store, hasher: createHasher() }).latest(CONVERSATION_ID);
    expect(head?.id).toBe(second.resolution.state.id);
    expect(head?.turnIndex).toBe(2);
  });

  it("yields the honest empty state for a turn with no proof-bearing mentions", async () => {
    const hasher = createHasher();
    const preselection = typedDialoguePreselection({
      conversationId: CONVERSATION_ID,
      turnId: "turn.empty",
      turnIndex: 1,
      roleId: "session.role.owner",
      surfaceHash: "surface.empty",
      requirementField: requirementField(),
      entailment: entailment([]),
      graph: graph([]),
      selectedEvidence: [],
      hasher
    });
    const resolution = resolveTurnDiscourseState({
      observation: preselection.observation,
      candidates: preselection.candidates,
      graph: graph([]),
      selectedEvidence: [],
      entailment: entailment([]),
      hasher
    });

    expect(resolution.state.referents).toEqual([]);
    expect(resolution.state.topics).toEqual([]);
    expect(resolution.state.bindings).toEqual([]);
    expect(resolution.state.activeTopicIds).toEqual([]);
    expect(resolution.state.unresolvedMentionIds).toEqual([]);
    expect(resolution.state.historyDigestIds).toEqual([preselection.observation.id]);
    expect(isDialogueCognitiveState(resolution.state, hasher)).toBe(true);

    // The empty state is still a writable head: the next turn chains from it.
    const store = createInMemoryDialogueMemoryStore();
    const memory = createDialogueCognitiveMemory({ store, hasher });
    await memory.persist(resolution.state, 100, null);
    expect((await memory.latest(CONVERSATION_ID))?.turnIndex).toBe(1);
    // And an unknown conversation reads back as no state, not an error.
    expect(await memory.latest("conversation.unknown")).toBeUndefined();
    expect(await memory.latest("")).toBeUndefined();
  });

  it("leaves a mention unresolved when its candidate proof is not in the turn's evidence", () => {
    const hasher = createHasher();
    const observation = createDiscourseTurnObservation({
      conversationId: CONVERSATION_ID,
      turnId: "turn.ghost",
      turnIndex: 1,
      roleId: "session.role.owner",
      surfaceHash: "surface.ghost",
      learnedFrameIds: ["frame.event"],
      requestedSlotIds: ["slot.object"],
      explicitAnchorNodeIds: [],
      scopeIds: ["source.ghost"],
      mentions: [{
        schema: "scce.discourse_mention.v2",
        id: "mention.ghost",
        sourceIdentityIds: ["mapping.ghost"],
        kindId: "mention.typed",
        surfaceHash: "mention.ghost.hash",
        semanticRoleIds: ["role.event.argument"],
        requestedSlotIds: ["slot.object"],
        learnedFrameIds: ["frame.event"],
        candidateNodeIds: ["node.ghost"],
        candidateReferentIds: ["referent.ghost"],
        scopeIds: ["source.ghost"]
      }]
    }, hasher);
    const resolution = resolveTurnDiscourseState({
      observation,
      candidates: [{
        referentId: "referent.ghost",
        semanticRoleIds: ["role.event.argument"],
        requestedSlotIds: ["slot.object"],
        learnedFrameIds: ["frame.event"],
        scopeIds: ["source.ghost"],
        proofEvidenceIds: ["evidence.missing"]
      }],
      graph: graph([]),
      selectedEvidence: [],
      entailment: entailment([]),
      hasher
    });

    expect(resolution.state.referents).toEqual([]);
    expect(resolution.state.bindings).toEqual([]);
    expect(resolution.state.unresolvedMentionIds).toEqual(["mention.ghost"]);
    expect(isDialogueCognitiveState(resolution.state, hasher)).toBe(true);
  });

  it("fails closed on malformed stored state: the reader skips it instead of throwing", async () => {
    const { resolution } = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });
    const tampered = { ...resolution.state, id: "disc2.state.forged" } as DialogueCognitiveState;
    const garbage = { schema: "scce.dialogue_cognitive_state.v2", nonsense: true };
    const store = createInMemoryDialogueMemoryStore({
      interactionStates: [
        { id: "record.garbage", conversationId: CONVERSATION_ID, turnId: "turn.0", stateJson: garbage as never, featureRefs: [], signalRefs: [], createdAt: 50 },
        { id: "record.tampered", conversationId: CONVERSATION_ID, turnId: "turn.1", stateJson: tampered as never, featureRefs: [], signalRefs: [], createdAt: 60 }
      ]
    });
    const memory = createDialogueCognitiveMemory({ store, hasher: createHasher() });

    await expect(memory.latest(CONVERSATION_ID)).resolves.toBeUndefined();
  });

  it("rejects a malformed state at the writer and refuses a non-monotonic predecessor", async () => {
    const store = createInMemoryDialogueMemoryStore();
    const memory = createDialogueCognitiveMemory({ store, hasher: createHasher() });
    const { resolution } = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });
    const tampered = { ...resolution.state, turnId: "turn.forged" } as DialogueCognitiveState;

    await expect(memory.persist(tampered, 100, null)).rejects.toThrow("invalid dialogue cognitive state");
    await expect(memory.persist(resolution.state, Number.NaN, null)).rejects.toThrow("invalid dialogue cognitive state timestamp");
    // The same state cannot succeed itself: predecessor turn must be strictly older.
    await expect(memory.persist(resolution.state, 100, resolution.state)).rejects.toThrow("predecessor is not monotonic");
    expect(await memory.latest(CONVERSATION_ID)).toBeUndefined();
  });

  it("reports a compare-and-set conflict instead of overwriting a newer head", async () => {
    const store = createInMemoryDialogueMemoryStore();
    const memory = createDialogueCognitiveMemory({ store, hasher: createHasher() });
    const first = runTurn({ turnId: "turn.1", turnIndex: 1, nodeId: "node.a" });
    await memory.persist(first.resolution.state, 100, null);

    // A stale writer that still believes there is no predecessor must not
    // clobber the head the first writer stored.
    const stale = runTurn({ turnId: "turn.1.alt", turnIndex: 1, nodeId: "node.a" });
    const conflict = await memory.persist(stale.resolution.state, 110, null);
    expect(conflict.result.stored).toBe(false);
    expect(conflict.result.reason).toBe("state_conflict");
    expect((await memory.latest(CONVERSATION_ID))?.id).toBe(first.resolution.state.id);
  });
});

function runTurn(input: { turnId: string; turnIndex: number; nodeId: string; previousState?: DialogueCognitiveState }) {
  const hasher = createHasher();
  const span = evidence("evidence.a", "Source A proof.", "source.a");
  const turnEntailment = entailment(["evidence.a"]);
  const turnGraph = graph([{ id: input.nodeId, evidenceId: "evidence.a" }]);
  const preselection = typedDialoguePreselection({
    conversationId: CONVERSATION_ID,
    turnId: input.turnId,
    turnIndex: input.turnIndex,
    roleId: "session.role.owner",
    surfaceHash: `surface.${input.turnId}`,
    requirementField: requirementField(),
    entailment: turnEntailment,
    graph: turnGraph,
    selectedEvidence: [span],
    previousState: input.previousState,
    hasher
  });
  const resolution = resolveTurnDiscourseState({
    observation: preselection.observation,
    candidates: preselection.candidates,
    graph: turnGraph,
    selectedEvidence: [span],
    entailment: turnEntailment,
    previousState: input.previousState,
    hasher
  });
  return { preselection, resolution };
}

function requirementField() {
  return {
    requiredFeatures: [{ origin: { semanticRoleId: "role.event.argument" } }],
    activatedFrameIds: ["frame.event"],
    activatedPatternIds: [],
    activatedPhraseUnitIds: [],
    activatedDialogueMoveIds: [],
    activatedConstructIds: []
  } as never;
}

function entailment(evidenceIds: string[]): TurnResult["entailment"] {
  return {
    evidenceIds,
    mappings: evidenceIds.map(id => ({
      id: "mapping.typed",
      obligationId: "slot.object",
      kind: "claim",
      claimText: "typed claim",
      evidenceIds: [id],
      sourceVersionIds: ["source.a"]
    }))
  } as unknown as TurnResult["entailment"];
}

function graph(nodes: Array<{ id: string; evidenceId: string }>): GraphSnapshot {
  return {
    nodes: nodes.map(node => ({
      id: node.id,
      typeId: "dimension.fixture",
      representation: {},
      alpha: 0.9,
      evidenceIds: [node.evidenceId],
      features: [node.id],
      createdAt: 1,
      updatedAt: 1,
      metadata: {}
    })),
    edges: [],
    hyperedges: []
  } as unknown as GraphSnapshot;
}

function evidence(id: string, text: string, sourceVersionId: string): EvidenceSpan {
  return {
    id,
    sourceId: `source.${id}`,
    sourceVersionId,
    chunkId: `chunk.${id}`,
    contentHash: `hash.${id}`,
    mediaType: "text/plain",
    byteStart: 0,
    byteEnd: text.length,
    charStart: 0,
    charEnd: text.length,
    text,
    textPreview: text,
    languageHints: {},
    scriptHints: {},
    trustVector: {},
    provenance: {},
    features: [id],
    status: "promoted",
    alpha: 0.9,
    observedAt: 1
  } as unknown as EvidenceSpan;
}
