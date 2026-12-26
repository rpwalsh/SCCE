// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { expect, it } from "vitest";
import { createHasher, featureSet } from "../primitives.js";
import { createSemanticProofSystem, propositionNodeRepresentation } from "../semantic-proof-system.js";
import type { EvidenceSpan, GraphNode } from "../types.js";

const hasher = createHasher();

it("stores predicate index instead of predicate features and reconstructs the atom exactly", () => {
  const system = createSemanticProofSystem({ hasher });
  const text = "April is the fourth month of the year in the Julian and Gregorian calendars.";
  const atom = system.atomizeClaim(text)[0]!;
  expect(atom.predicateIndex).toBeDefined();
  const evidenceId = "evidence.fixture" as EvidenceSpan["id"];
  const withEvidence = {
    ...atom,
    evidenceIds: [evidenceId],
    roles: atom.roles.map(role => ({ ...role, evidenceId })),
    constraints: atom.constraints.map(constraint => ({ ...constraint, evidenceIds: [evidenceId] }))
  };
  const representation = propositionNodeRepresentation(withEvidence) as Record<string, unknown>;
  expect(representation.predicateFeatures).toBeUndefined();
  expect(representation.predicateIndex).toBe(atom.predicateIndex);
  for (const role of representation.roles as Array<Record<string, unknown>>) expect(role.evidenceId).toBeUndefined();
  for (const constraint of representation.constraints as Array<Record<string, unknown>>) expect(constraint.evidenceIds).toBeUndefined();

  const row = {
    id: evidenceId, sourceId: "source.fixture", sourceVersionId: "version.fixture", chunkId: "chunk.fixture",
    contentHash: hasher.digestHex(text), mediaType: "text/plain", byteStart: 0, byteEnd: Buffer.byteLength(text),
    charStart: 0, charEnd: [...text].length, text, textPreview: text, status: "promoted", alpha: 1, observedAt: 1,
    features: featureSet(text, 512), languageHints: {}, scriptHints: {},
    trustVector: { forceClass: "direct_evidence" },
    provenance: { uri: "fixture://proposition", sourceVersionId: "version.fixture", byteRange: [0, Buffer.byteLength(text)], charRange: [0, [...text].length] }
  } as unknown as EvidenceSpan;
  const node = {
    id: "node.fixture", evidenceIds: [evidenceId], features: [], alpha: 1, representation
  } as unknown as GraphNode;
  const restored = system.atomizeGraph([node], [row])[0]!;
  expect(restored.predicate).toBe(atom.predicate);
  expect(restored.predicateIndex).toBe(atom.predicateIndex);
  expect(restored.predicateFeatures).toEqual(atom.predicateFeatures);
  expect(restored.roles.map(role => role.evidenceId)).toEqual(withEvidence.roles.map(role => role.evidenceId));
  expect(restored.constraints.map(constraint => constraint.evidenceIds))
    .toEqual(withEvidence.constraints.map(constraint => constraint.evidenceIds));
  expect(restored.vector).toEqual(atom.vector);
});

it("keeps predicate features inline when no predicate index was measured", () => {
  const system = createSemanticProofSystem({ hasher });
  const atom = system.atomizeClaim("Water covers most of the Earth.")[0]!;
  const { predicateIndex: _index, ...withoutIndex } = atom;
  const representation = propositionNodeRepresentation(withoutIndex) as Record<string, unknown>;
  expect(representation.predicateFeatures).toEqual(atom.predicateFeatures);
  expect(representation.predicateIndex).toBeUndefined();
});
