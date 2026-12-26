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

// ---- (span, range) text references: the proposition diet ----

const spanRow = (id: string, text: string) => ({
  id, sourceId: "source.fixture", sourceVersionId: "version.fixture", chunkId: "chunk.fixture",
  contentHash: hasher.digestHex(text), mediaType: "text/plain", byteStart: 0, byteEnd: Buffer.byteLength(text),
  charStart: 0, charEnd: [...text].length, text, textPreview: text, status: "promoted", alpha: 1, observedAt: 1,
  features: featureSet(text, 512), languageHints: {}, scriptHints: {},
  trustVector: { forceClass: "direct_evidence" },
  provenance: { uri: "fixture://proposition", sourceVersionId: "version.fixture", byteRange: [0, Buffer.byteLength(text)], charRange: [0, [...text].length] }
}) as unknown as EvidenceSpan;

const nodeRow = (evidenceId: string, representation: unknown) => ({
  id: "node.fixture", evidenceIds: [evidenceId], features: [], alpha: 1, representation
}) as unknown as GraphNode;

const MESSY_TEXT = "April is the fourth month of the year.\n\n  It follows March   and precedes May!  ";
const CLEANED = "April is the fourth month of the year. It follows March and precedes May!";

it("records a (span, range) reference for every evidence atom, indexing the cleaned text", async () => {
  const { cleanSemanticText } = await import("../semantic-proof-system.js");
  expect(cleanSemanticText(MESSY_TEXT)).toBe(CLEANED);
  const system = createSemanticProofSystem({ hasher });
  const span = spanRow("evidence.messy", MESSY_TEXT);
  const atoms = system.atomizeEvidence([span]);
  expect(atoms.length).toBe(2);
  for (const atom of atoms) {
    expect(atom.sourceTextRange).toBeDefined();
    expect(CLEANED.slice(atom.sourceTextRange!.start, atom.sourceTextRange!.end)).toBe(atom.sourceText);
  }
  expect(atoms[0]!.sourceText).toBe("April is the fourth month of the year.");
  expect(atoms[1]!.sourceText).toBe("It follows March and precedes May!");
});

it("stores a textRef instead of the sentence and reconstructs the atom exactly from the span", () => {
  const system = createSemanticProofSystem({ hasher });
  const span = spanRow("evidence.messy", MESSY_TEXT);
  const atom = system.atomizeEvidence([span])[0]!;
  const representation = propositionNodeRepresentation(atom) as Record<string, unknown>;
  expect(representation.text).toBeUndefined();
  expect(representation.textRef).toEqual({
    evidenceId: "evidence.messy", start: atom.sourceTextRange!.start, end: atom.sourceTextRange!.end
  });
  // The reference form is smaller once the sentence is longer than the reference itself; on a short
  // sentence it is within the reference's own byte size. (The diet's measured win is at corpus scale,
  // where the sentence was the largest field of a ~768 B representation.)
  const { sourceTextRange: _range, ...noRange } = atom;
  const inline = propositionNodeRepresentation(noRange) as Record<string, unknown>;
  expect(inline.text).toBe(atom.sourceText);
  expect(JSON.stringify(representation).length)
    .toBeLessThan(JSON.stringify(inline).length + JSON.stringify(representation.textRef).length);
  const longSpan = spanRow("evidence.long", "The history of the calendar is the history of attempts to reconcile the lunar month with the solar year across many centuries of observation.");
  const longAtom = system.atomizeEvidence([longSpan])[0]!;
  expect(longAtom.sourceText.length).toBeGreaterThan(100);
  const longRepresentation = propositionNodeRepresentation(longAtom) as Record<string, unknown>;
  const { sourceTextRange: _longRange, ...longNoRange } = longAtom;
  const longInline = propositionNodeRepresentation(longNoRange) as Record<string, unknown>;
  expect(JSON.stringify(longRepresentation).length).toBeLessThan(JSON.stringify(longInline).length);

  const restored = system.atomizeGraph([nodeRow("evidence.messy", representation)], [span])[0]!;
  expect(restored.sourceText).toBe(atom.sourceText);
  expect(restored.predicate).toBe(atom.predicate);
  expect(restored.predicateFeatures).toEqual(atom.predicateFeatures);
  expect(restored.vector).toEqual(atom.vector);
});

it("degrades to empty source text, without throwing, when the referenced span is not in scope", () => {
  const system = createSemanticProofSystem({ hasher });
  const span = spanRow("evidence.messy", MESSY_TEXT);
  const atom = system.atomizeEvidence([span])[0]!;
  const representation = propositionNodeRepresentation(atom);
  const restored = system.atomizeGraph([nodeRow("evidence.messy", representation)], [])[0]!;
  expect(restored).toBeDefined();
  expect(restored.sourceText).toBe("");
  expect(restored.predicate).toBe(atom.predicate);
});

it("ignores malformed text references instead of slicing garbage", () => {
  const system = createSemanticProofSystem({ hasher });
  const span = spanRow("evidence.messy", MESSY_TEXT);
  const atom = system.atomizeEvidence([span])[0]!;
  const base = propositionNodeRepresentation(atom) as Record<string, unknown>;
  const malformed: unknown[] = [
    { evidenceId: "evidence.messy", start: 30, end: 10 },          // end before start
    { evidenceId: "evidence.messy", start: -1, end: 10 },          // negative start
    { evidenceId: "evidence.messy", start: 0, end: 10_000 },       // past the cleaned text
    { evidenceId: "evidence.messy", start: 0.5, end: 10 },         // non-integer
    { evidenceId: "evidence.other", start: 0, end: 10 },           // unknown span
    { start: 0, end: 10 },                                         // missing evidence id
    "not-an-object",
    null
  ];
  for (const textRef of malformed) {
    const restored = system.atomizeGraph([nodeRow("evidence.messy", { ...base, textRef })], [span])[0]!;
    expect(restored).toBeDefined();
    expect(restored.sourceText).toBe("");
  }
});

it("keeps the sentence inline when the atom is not bound to exactly one span", () => {
  const system = createSemanticProofSystem({ hasher });
  const atom = system.atomizeClaim("Water covers most of the Earth.")[0]!;
  expect(atom.sourceTextRange).toBeDefined();
  const multi = { ...atom, evidenceIds: ["evidence.a", "evidence.b"] as EvidenceSpan["id"][] };
  const multiRepresentation = propositionNodeRepresentation(multi) as Record<string, unknown>;
  expect(multiRepresentation.textRef).toBeUndefined();
  expect(multiRepresentation.text).toBe(atom.sourceText);
  const none = { ...atom, evidenceIds: [] as EvidenceSpan["id"][] };
  const noneRepresentation = propositionNodeRepresentation(none) as Record<string, unknown>;
  expect(noneRepresentation.textRef).toBeUndefined();
  expect(noneRepresentation.text).toBe(atom.sourceText);
  const { sourceTextRange: _range, ...noRange } = { ...atom, evidenceIds: ["evidence.a"] as EvidenceSpan["id"][] };
  const noRangeRepresentation = propositionNodeRepresentation(noRange) as Record<string, unknown>;
  expect(noRangeRepresentation.textRef).toBeUndefined();
  expect(noRangeRepresentation.text).toBe(atom.sourceText);
});
