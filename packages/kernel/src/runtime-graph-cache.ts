// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { uniqueKernelStrings } from "./kernel-answer-primitives.js";
import type { SourceProjectionEvidenceBinding } from "./source-projection-evidence.js";
import type {
  EvidenceSpan,
  GraphSlice,
  JsonValue
} from "./types.js";




export type RuntimeGraphSliceValue = {
  graph: GraphSlice;
  evidence: EvidenceSpan[];
  semanticFrameBoundEvidenceIds?: string[];
  /** Exact source/documentation ownership relations, separate from semantic-frame proof support. */
  sourceProjectionBindings?: readonly SourceProjectionEvidenceBinding[];
};


export function positiveRuntimeInt(name: string, fallback: number): number {
  const raw = runtimeEnv(name);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Deployment-selected proof posture from an env var. Only the exact
 * value "grounded" (any case, trimmed) opts into proof-bound mode;
 * every other value, including unset, is the generative default.
 */
export function runtimeProofPosture(name: string): "generative" | "grounded" {
  return runtimeEnv(name)?.trim().toLowerCase() === "grounded" ? "grounded" : "generative";
}


export function runtimeFlag(name: string, fallback: boolean): boolean {
  const raw = runtimeEnv(name);
  if (!raw) return fallback;
  const clean = raw.trim().toLowerCase();
  if (["0", "false", "off", "no"].includes(clean)) return false;
  if (["1", "true", "on", "yes"].includes(clean)) return true;
  return fallback;
}


 function runtimeEnv(name: string): string | undefined {
  const globalWithProcess = globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } };
  return globalWithProcess.process?.env?.[name];
}


/**
 * Per-item byte cost, memoized on the item itself.
 *
 * fitRuntimeGraphSliceToBudget shrinks a slice by ~26% per step until it
 * fits, and re-measured the WHOLE slice on every step -- about fourteen
 * full walks for a large graph, each one re-serializing the same node
 * metadata it had already measured. The cuts are interdependent (edges are
 * kept by which nodes survive), so the walk itself has to be repeated; what
 * does not is the arithmetic for an individual item, which is a pure
 * function of that item. Array.slice preserves object identity, so the same
 * node object recurs across every step and hits this cache.
 *
 * WeakMap, so a retired slice's nodes are collectible: profiling showed
 * 12.5% of a turn in the garbage collector and this path is a large part of
 * what feeds it.
 */
const nodeByteEstimates = new WeakMap<object, number>();

function memoizedBytes(item: object, compute: () => number): number {
  const cached = nodeByteEstimates.get(item);
  if (cached !== undefined) return cached;
  const bytes = compute();
  nodeByteEstimates.set(item, bytes);
  return bytes;
}

export function estimateRuntimeGraphSliceBytes(value: RuntimeGraphSliceValue): number {
  let bytes = 2048;
  for (const node of value.graph.nodes) {
    bytes += memoizedBytes(node, () => 280
      + String(node.id).length * 2 + String(node.typeId).length * 2
      + node.features.reduce((sum, feature) => sum + feature.length * 2 + 24, 0)
      + node.evidenceIds.reduce((sum, id) => sum + String(id).length * 2 + 16, 0)
      + estimateJsonBytes(node.representation, 4096) + estimateJsonBytes(node.metadata, 4096));
  }
  for (const edge of value.graph.edges) {
    bytes += memoizedBytes(edge, () => 260
      + String(edge.id).length * 2 + String(edge.source).length * 2 + String(edge.target).length * 2 + String(edge.relationId).length * 2
      + edge.evidenceIds.reduce((sum, id) => sum + String(id).length * 2 + 16, 0)
      + estimateJsonBytes(edge.metadata, 2048));
  }
  for (const hyperedge of value.graph.hyperedges) {
    bytes += memoizedBytes(hyperedge, () => 220
      + String(hyperedge.id).length * 2 + String(hyperedge.relationId).length * 2
      + hyperedge.memberNodeIds.reduce((sum, id) => sum + String(id).length * 2 + 16, 0)
      + hyperedge.provenanceRefs.reduce((sum, id) => sum + String(id).length * 2 + 16, 0)
      + estimateJsonBytes(hyperedge.weightVector, 2048) + estimateJsonBytes(hyperedge.temporalScope, 2048));
  }
  for (const span of value.evidence) {
    bytes += estimateEvidenceSpanBytes(span);
  }
  bytes += (value.semanticFrameBoundEvidenceIds ?? []).reduce((sum, id) => sum + id.length * 2 + 16, 0);
  return bytes;
}

export function estimateEvidenceSpanBytes(span: EvidenceSpan): number {
  return memoizedBytes(span, () => 360
      + String(span.id).length * 2 + String(span.sourceId).length * 2 + String(span.sourceVersionId).length * 2
      + (span.text?.length ?? 0) * 2 + (span.textPreview?.length ?? 0) * 2
      + span.features.reduce((sum, feature) => sum + feature.length * 2 + 24, 0)
      + estimateJsonBytes(span.languageHints, 2048) + estimateJsonBytes(span.scriptHints, 2048)
      + estimateJsonBytes(span.trustVector, 2048) + estimateJsonBytes(span.provenance, 4096));
}


/**
 * The result is capped, so fully serializing the value to then clamp it is
 * work thrown away: a node carrying a megabyte of metadata was serialized in
 * full to return 4096. Profiled at 5-6% of a turn's wall clock -- more than
 * the cache it accounts for saves on some turns.
 *
 * This walks the value and stops as soon as the cap is reached, which
 * returns the identical clamped answer for anything at or above the cap and
 * a close structural approximation below it. Both bounds matter: `cap`
 * bounds the arithmetic, and the visit budget bounds traversal of a wide or
 * cyclic object (JSON.stringify threw on cycles and was caught; a walker
 * would otherwise spin).
 */
function estimateJsonBytes(value: JsonValue | undefined, cap: number): number {
  if (value === undefined || value === null) return 0;
  let bytes = 0;
  let visits = 0;
  const pending: unknown[] = [value];
  while (pending.length > 0 && bytes < cap && visits < 4096) {
    visits++;
    const current = pending.pop();
    if (current === undefined || current === null) {
      bytes += 4;
      continue;
    }
    if (typeof current === "string") {
      bytes += current.length * 2 + 2;
      continue;
    }
    if (typeof current === "number" || typeof current === "boolean") {
      bytes += 12;
      continue;
    }
    if (Array.isArray(current)) {
      bytes += 16;
      for (const item of current) {
        pending.push(item);
        if (pending.length >= 4096) break;
      }
      continue;
    }
    if (typeof current === "object") {
      for (const [key, item] of Object.entries(current)) {
        bytes += key.length * 2 + 8;
        pending.push(item);
        if (pending.length >= 4096) break;
      }
    }
  }
  return Math.min(cap, bytes);
}


export function fitRuntimeGraphSliceToBudget(value: RuntimeGraphSliceValue, budgetBytes: number): RuntimeGraphSliceValue {
  if (!Number.isFinite(budgetBytes) || budgetBytes < 0) throw new RangeError("graph slice budget must be a finite nonnegative byte count");
  let current = value;
  let bytes = estimateRuntimeGraphSliceBytes(current);
  let nodeLimit = current.graph.nodes.length;
  let edgeLimit = current.graph.edges.length;
  let evidenceLimit = current.evidence.length;
  while (bytes > budgetBytes && (nodeLimit > 0 || edgeLimit > 0 || evidenceLimit > 0)) {
    nodeLimit = Math.floor(nodeLimit * 0.74);
    edgeLimit = Math.floor(edgeLimit * 0.74);
    evidenceLimit = Math.floor(evidenceLimit * 0.74);
    current = limitRuntimeGraphSlice(value, nodeLimit, edgeLimit, evidenceLimit);
    bytes = estimateRuntimeGraphSliceBytes(current);
  }
  if (bytes > budgetBytes) throw new RangeError(`graph slice requires ${bytes} bytes; budget is ${budgetBytes}`);
  return current;
}


 function limitRuntimeGraphSlice(value: RuntimeGraphSliceValue, nodeLimit: number, edgeLimit: number, evidenceLimit: number): RuntimeGraphSliceValue {
  const nodes = value.graph.nodes.slice(0, nodeLimit);
  const nodeIds = new Set(nodes.map(node => String(node.id)));
  const edges = value.graph.edges
    .filter(edge => nodeIds.has(String(edge.source)) || nodeIds.has(String(edge.target)))
    .slice(0, edgeLimit);
  const hyperedges = value.graph.hyperedges
    .filter(edge => edge.memberNodeIds.some(nodeId => nodeIds.has(String(nodeId))))
    .slice(0, Math.max(64, Math.floor(edgeLimit / 4)));
  const evidenceIds = new Set(uniqueKernelStrings([
    ...nodes.flatMap(node => node.evidenceIds.map(String)),
    ...edges.flatMap(edge => edge.evidenceIds.map(String)),
    ...hyperedges.flatMap(edge => edge.provenanceRefs.map(String))
  ]));
  const evidence = value.evidence.filter(span => evidenceIds.has(String(span.id))).slice(0, evidenceLimit);
  const retainedEvidenceIds = new Set(evidence.map(span => String(span.id)));
  return {
    graph: {
      ...value.graph,
      nodes,
      edges,
      hyperedges,
      query: { ...value.graph.query, limitNodes: nodeLimit, limitEdges: edgeLimit }
    },
    evidence,
    semanticFrameBoundEvidenceIds: value.semanticFrameBoundEvidenceIds?.filter(id => retainedEvidenceIds.has(id))
  };
}


export function uniqueById<T extends { id: unknown }>(values: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const value of values) {
    const id = String(value.id);
    if (!byId.has(id)) byId.set(id, value);
  }
  return [...byId.values()];
}

/**
 * Graph slice cache (item 45).
 *
 * The retrieval layer's slice cache was a bare Map: entries never expired
 * (an empty slice cached before ingestion was served forever in-process --
 * one concrete way a small brain keeps declining after it learns), eviction
 * rescanned every entry on each insert, and callers received the cached
 * object itself, so one turn mutating its slice poisoned every later hit.
 *
 * This cache is LRU by Map order (O(1) touch/evict), byte- and entry-
 * bounded, TTL-expiring with a shorter TTL for empty (negative) slices,
 * and copy-on-read at the array level: node/edge/evidence objects are
 * shared (they are treated as immutable records), but the containers a
 * caller might sort, splice, or push into are not.
 */
export interface GraphSliceCacheStats {
  hits: number;
  misses: number;
  expirations: number;
  evictions: number;
  entries: number;
  bytes: number;
}

interface GraphSliceCacheRecord {
  value: RuntimeGraphSliceValue;
  bytes: number;
  loadedAt: number;
  source: string;
}

export class GraphSliceCache {
  private readonly records = new Map<string, GraphSliceCacheRecord>();
  private bytes = 0;
  private hits = 0;
  private misses = 0;
  private expirations = 0;
  private evictions = 0;

  constructor(private readonly options: {
    maxEntries: number;
    maxBytes: number;
    /** Lifetime of a non-empty slice. */
    ttlMs: number;
    /** Lifetime of an empty slice; negative results go stale fastest. Defaults to ttlMs / 10. */
    negativeTtlMs?: number;
    now: () => number;
  }) {
    if (!(options.maxEntries > 0) || !(options.maxBytes > 0) || !(options.ttlMs > 0)) {
      throw new RangeError("graph slice cache bounds must be positive");
    }
  }

  get(key: string): RuntimeGraphSliceValue | undefined {
    const record = this.records.get(key);
    if (!record) {
      this.misses++;
      return undefined;
    }
    const empty = record.value.graph.nodes.length === 0 && record.value.evidence.length === 0;
    const ttl = empty ? (this.options.negativeTtlMs ?? this.options.ttlMs / 10) : this.options.ttlMs;
    if (this.options.now() - record.loadedAt >= ttl) {
      this.records.delete(key);
      this.bytes -= record.bytes;
      this.expirations++;
      this.misses++;
      return undefined;
    }
    // LRU touch: reinsertion moves the entry to the newest end.
    this.records.delete(key);
    this.records.set(key, record);
    this.hits++;
    return copyGraphSliceValue(record.value);
  }

  set(key: string, value: RuntimeGraphSliceValue, source: string): RuntimeGraphSliceValue {
    const bytes = estimateRuntimeGraphSliceBytes(value);
    if (bytes > this.options.maxBytes) return value;
    const previous = this.records.get(key);
    if (previous) {
      this.bytes -= previous.bytes;
      this.records.delete(key);
    }
    this.records.set(key, { value, bytes, loadedAt: this.options.now(), source });
    this.bytes += bytes;
    while (this.records.size > this.options.maxEntries || this.bytes > this.options.maxBytes) {
      const oldest = this.records.keys().next();
      if (oldest.done) break;
      const victim = this.records.get(oldest.value)!;
      this.records.delete(oldest.value);
      this.bytes -= victim.bytes;
      this.evictions++;
    }
    return value;
  }

  clear(): void {
    this.records.clear();
    this.bytes = 0;
  }

  stats(): GraphSliceCacheStats {
    return {
      hits: this.hits,
      misses: this.misses,
      expirations: this.expirations,
      evictions: this.evictions,
      entries: this.records.size,
      bytes: this.bytes
    };
  }
}

function copyGraphSliceValue(value: RuntimeGraphSliceValue): RuntimeGraphSliceValue {
  return {
    ...value,
    graph: {
      ...value.graph,
      nodes: [...value.graph.nodes],
      edges: [...value.graph.edges],
      hyperedges: [...value.graph.hyperedges]
    },
    evidence: [...value.evidence],
    ...(value.semanticFrameBoundEvidenceIds
      ? { semanticFrameBoundEvidenceIds: [...value.semanticFrameBoundEvidenceIds] }
      : {})
  };
}
