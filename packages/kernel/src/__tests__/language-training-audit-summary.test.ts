// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { canonicalStringify, createHasher, toJsonValue } from "../primitives.js";
import { summarizeLanguageTrainingAuditForEvent } from "../language-training-batch.js";

const hasher = createHasher();

const fatAudit = () => toJsonValue({
  compiler: "scce.language_training_batch.v3",
  corpusRole: "encyclopedic",
  naturalLanguageInduction: true,
  inputUtf16Length: 12_345,
  chunks: 7,
  chunkUtf16Lengths: [100, 200, 300],
  completeInputCoverage: true,
  kn: { fits: 2, populations: [{ id: "pop", trainingSymbols: 999 }] },
  memory: [{ audit: { big: "x".repeat(500) } }, { audit: { big: "y".repeat(500) } }, { audit: {} }],
  creativeEventSourceCoverage: { spans: Array.from({ length: 50 }, (_, i) => ({ id: i })) },
  constructionPromotion: { report: "z".repeat(800) }
});

describe("summarizeLanguageTrainingAuditForEvent", () => {
  it("carries the audit identity fields and counts, not the diagnostics tree", () => {
    const summary = summarizeLanguageTrainingAuditForEvent(fatAudit(), hasher) as Record<string, unknown>;
    expect(summary.compiler).toBe("scce.language_training_batch.v3");
    expect(summary.naturalLanguageInduction).toBe(true);
    expect(summary.inputUtf16Length).toBe(12_345);
    expect(summary.chunks).toBe(7);
    expect(summary.completeInputCoverage).toBe(true);
    expect(summary.memoryAudits).toBe(3);
    // The fat subtrees themselves are gone.
    expect(summary.memory).toBeUndefined();
    expect(summary.kn).toBeUndefined();
    expect(summary.creativeEventSourceCoverage).toBeUndefined();
    expect(summary.constructionPromotion).toBeUndefined();
    expect(summary.corpusRole).toBeUndefined();
    expect(summary.chunkUtf16Lengths).toBeUndefined();
  });

  it("digests the full audit canonically: stable under key reordering, sensitive to content", () => {
    const a = summarizeLanguageTrainingAuditForEvent(fatAudit(), hasher) as Record<string, unknown>;
    const reordered = toJsonValue(Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(fatAudit()))).reverse()));
    const b = summarizeLanguageTrainingAuditForEvent(reordered, hasher) as Record<string, unknown>;
    expect(b.auditDigest).toBe(a.auditDigest);
    expect(a.auditDigest).toMatch(/^[0-9a-f]{64}$/);
    const changed = fatAudit() as Record<string, unknown>;
    changed.inputUtf16Length = 12_346;
    const c = summarizeLanguageTrainingAuditForEvent(toJsonValue(changed), hasher) as Record<string, unknown>;
    expect(c.auditDigest).not.toBe(a.auditDigest);
  });

  it("reports the canonical byte size of the full audit and is far smaller than it", () => {
    const audit = fatAudit();
    const summary = summarizeLanguageTrainingAuditForEvent(audit, hasher) as Record<string, unknown>;
    expect(summary.auditBytes).toBe(canonicalStringify(audit).length);
    expect(summary.auditBytes as number).toBeGreaterThan(2_000);
    expect(JSON.stringify(summary).length).toBeLessThan((summary.auditBytes as number) / 4);
  });

  it("degrades to null identity fields for missing or malformed audits, without throwing", () => {
    for (const bad of [null, [], "text", 42, {}, { compiler: 7, memory: "nope", chunks: "3" }]) {
      const summary = summarizeLanguageTrainingAuditForEvent(toJsonValue(bad), hasher) as Record<string, unknown>;
      expect(summary.compiler).toBeNull();
      expect(summary.naturalLanguageInduction).toBeNull();
      expect(summary.inputUtf16Length).toBeNull();
      expect(summary.chunks).toBeNull();
      expect(summary.completeInputCoverage).toBeNull();
      expect(summary.memoryAudits).toBe(0);
      expect(summary.auditDigest).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof summary.auditBytes).toBe("number");
    }
  });

  it("distinguishes an empty audit from a populated one by digest", () => {
    const empty = summarizeLanguageTrainingAuditForEvent(toJsonValue({}), hasher) as Record<string, unknown>;
    const full = summarizeLanguageTrainingAuditForEvent(fatAudit(), hasher) as Record<string, unknown>;
    expect(empty.auditDigest).not.toBe(full.auditDigest);
    expect(empty.auditBytes).toBeLessThan(full.auditBytes as number);
  });
});
