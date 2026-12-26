// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { canonicalStringify, createHasher } from "./primitives.js";
import type { Hasher } from "./types.js";

/**
 * Deterministic intended semantics (item 36).
 *
 * The surface contract's round-trip stage used to receive
 * `selectedFacts.map(fact => fact.object).join(" ")` -- whatever order the
 * ranking happened to leave the facts in, duplicates included, with the
 * subject/predicate/relation that make each object a claim discarded. Two
 * runs selecting the same facts in a different order therefore presented
 * different "intended meaning" to the gate, and a surface could splice a
 * subject from one fact onto the object of another without the intended
 * side ever recording that those were different relations.
 *
 * This module is the one canonical construction: facts are deduplicated by
 * their full relation identity, sorted by that identity, and serialized
 * once. `intendedText` is the object text in that canonical order (the
 * surface the round-trip gate re-parses); `relations` keeps the typed
 * triples the commitment relation check judges splices against; `digest`
 * names the whole intended meaning so an audit can tell two turns intended
 * the same thing. Pure and order-independent: permuting the input facts
 * changes nothing.
 */

export interface IntendedRelation {
  readonly subject: string;
  readonly predicate: string;
  readonly object: string;
  readonly relationId: string;
  readonly sourceNodeId: string;
  readonly targetNodeId: string;
}

export interface IntendedSemantics {
  readonly schema: "scce.intended_semantics.v1";
  readonly relations: readonly IntendedRelation[];
  /** Object text of every relation, canonical order, deduplicated. Empty when nothing was intended. */
  readonly intendedText: string;
  readonly digest: string;
}

export interface IntendedFactInput {
  readonly subject?: string;
  readonly predicate?: string;
  readonly object?: string;
  readonly relationId?: string;
  readonly sourceNodeId?: string;
  readonly targetNodeId?: string;
}

function clean(value: string | undefined): string {
  return String(value ?? "").replace(/\s+/gu, " ").trim();
}

function relationKey(relation: IntendedRelation): string {
  return [
    relation.subject.toLocaleLowerCase(),
    relation.relationId.toLocaleLowerCase(),
    relation.predicate.toLocaleLowerCase(),
    relation.object.toLocaleLowerCase(),
    relation.sourceNodeId,
    relation.targetNodeId
  ].join("\u0001");
}

/**
 * One relation as the claim it actually is. An object that already carries
 * its subject ("Paris is the capital of France.") is a sentence; a bare
 * object ("42 nodes in 2024") is a fragment, and presenting the fragment as
 * the intended meaning makes every faithful realization look like it added
 * a subject and predicate it was given. Compose subject/predicate/object
 * deterministically in that case.
 */
function relationText(relation: IntendedRelation): string {
  const object = relation.object;
  const subject = relation.subject;
  if (!subject || object.toLocaleLowerCase().includes(subject.toLocaleLowerCase())) return object;
  const composed = [subject, relation.predicate, object].filter(Boolean).join(" ");
  return /[.!?\u3002\uff01\uff1f]$/.test(composed) ? composed : `${composed}.`;
}

export function intendedSemanticsFromFacts(
  facts: readonly IntendedFactInput[],
  hasher: Hasher = createHasher()
): IntendedSemantics {
  const byKey = new Map<string, IntendedRelation>();
  for (const fact of facts) {
    const relation: IntendedRelation = {
      subject: clean(fact.subject),
      predicate: clean(fact.predicate),
      object: clean(fact.object),
      relationId: clean(fact.relationId),
      sourceNodeId: clean(fact.sourceNodeId),
      targetNodeId: clean(fact.targetNodeId)
    };
    // A fact with no object asserts nothing a surface could realize; it is
    // not intended semantics and must not dilute the gate.
    if (!relation.object) continue;
    const key = relationKey(relation);
    if (!byKey.has(key)) byKey.set(key, relation);
  }
  const relations = [...byKey.values()].sort((left, right) =>
    relationKey(left) < relationKey(right) ? -1 : relationKey(left) > relationKey(right) ? 1 : 0);
  const intendedText = [...new Set(relations.map(relationText))].join(" ");
  return {
    schema: "scce.intended_semantics.v1",
    relations,
    intendedText,
    digest: hasher.digestHex(canonicalStringify({ schema: "scce.intended_semantics.v1", relations }))
  };
}
