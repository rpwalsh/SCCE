// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

/**
 * Pure view-model for the trace/evidence explorer: filtering, phase summary,
 * and provenance flattening over the frames and evidence a turn already
 * returns. Kept out of the component so it is unit-testable without Relay.
 */
export interface TraceFrame {
  id?: string;
  sequence: number;
  kind: string;
  phase?: string | null;
  status?: number | null;
  error?: string | null;
  elapsedMs?: number | null;
}

export interface EvidenceRow {
  id?: string | null;
  sourceId?: string | null;
  textPreview?: string | null;
  provenance?: unknown;
}

export interface PhaseSummary {
  phase: string;
  frames: number;
  firstSequence: number;
  lastSequence: number;
  errors: number;
}

export function summarizePhases(frames: readonly TraceFrame[]): PhaseSummary[] {
  const byPhase = new Map<string, PhaseSummary>();
  for (const frame of frames) {
    const phase = frame.phase || frame.kind || "unknown";
    const existing = byPhase.get(phase);
    if (existing) {
      existing.frames++;
      existing.lastSequence = Math.max(existing.lastSequence, frame.sequence);
      existing.firstSequence = Math.min(existing.firstSequence, frame.sequence);
      if (frame.error || (frame.status !== null && frame.status !== undefined && frame.status >= 400)) existing.errors++;
    } else {
      byPhase.set(phase, {
        phase, frames: 1, firstSequence: frame.sequence, lastSequence: frame.sequence,
        errors: frame.error || (frame.status !== null && frame.status !== undefined && frame.status >= 400) ? 1 : 0
      });
    }
  }
  return [...byPhase.values()].sort((a, b) => a.firstSequence - b.firstSequence);
}

export function filterFrames(frames: readonly TraceFrame[], query: string): TraceFrame[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...frames];
  return frames.filter(frame => [frame.phase ?? "", frame.kind, frame.error ?? "", String(frame.sequence), String(frame.status ?? "")]
    .some(value => value.toLowerCase().includes(needle)));
}

export function filterEvidence(evidence: readonly EvidenceRow[], query: string): EvidenceRow[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...evidence];
  return evidence.filter(row => [row.id ?? "", row.sourceId ?? "", row.textPreview ?? "", provenanceText(row.provenance)]
    .some(value => value.toLowerCase().includes(needle)));
}

/** Flat `key: value` lines for a provenance record, bounded so one span cannot flood the panel. */
export function provenanceLines(provenance: unknown, limit = 12): string[] {
  if (!provenance || typeof provenance !== "object") return provenance == null ? [] : [String(provenance).slice(0, 200)];
  const lines: string[] = [];
  const walk = (value: unknown, prefix: string, depth: number): void => {
    if (lines.length >= limit || depth > 3) return;
    if (Array.isArray(value)) {
      value.slice(0, 4).forEach((item, index) => walk(item, `${prefix}[${index}]`, depth + 1));
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        walk(item, prefix ? `${prefix}.${key}` : key, depth + 1);
        if (lines.length >= limit) return;
      }
      return;
    }
    if (value !== undefined && value !== null && value !== "") lines.push(`${prefix}: ${String(value).slice(0, 200)}`);
  };
  walk(provenance, "", 0);
  return lines;
}

function provenanceText(provenance: unknown): string {
  try {
    return JSON.stringify(provenance ?? "").slice(0, 2_000);
  } catch {
    return "";
  }
}
