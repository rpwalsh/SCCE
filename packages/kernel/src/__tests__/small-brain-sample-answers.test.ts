// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { deriveClosedClassWords, requestClosedClassWords } from "../closed-class-words.js";
import { trainKneserNey } from "../kneser-ney.js";
import { proposeSourceExactEvidenceAnswer } from "../local-evidence-runtime.js";
import type { EvidenceId, EvidenceSpan, SourceVersionId } from "../types.js";

/**
 * The tonight-test brain: the four sample-brain documents (lighthouse,
 * orchard, railway, Zorblax), nothing else. All fixtures live in
 * tools/sample-brain/ so a fresh clone can run this test; the Zorblax
 * document previously sat in gitignored corpus/first-brain/. On this corpus the rank-limit closed
 * class used to swallow most of the vocabulary (96 of ~158 word types), so
 * coverage required only "when" for the Bramley question and a lighthouse
 * sentence answered it, while the lighthouse question required the frame
 * words "what does do" and declined (live 2026-12-17). These tests pin the
 * composition: train on the sample docs, ask, get the grounded sentence;
 * ask about the Moon, get no proposal.
 */
const here = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");
const DOCUMENTS = [
  { id: "lighthouse", title: "lighthouse", path: join(repoRoot, "tools", "sample-brain", "lighthouse.md") },
  { id: "orchard", title: "orchard", path: join(repoRoot, "tools", "sample-brain", "orchard.md") },
  { id: "railway", title: "railway", path: join(repoRoot, "tools", "sample-brain", "railway.md") },
  { id: "zorblax", title: "readme", path: join(repoRoot, "tools", "sample-brain", "zorblax.md") }
].map(row => ({ ...row, text: readFileSync(row.path, "utf8") }));

const model = trainKneserNey(DOCUMENTS.map(row => row.text).join("\n"), { order: 3 });

function span(row: (typeof DOCUMENTS)[number]): EvidenceSpan {
  return {
    id: row.id as EvidenceId,
    sourceVersionId: `${row.id}:v1` as SourceVersionId,
    text: row.text,
    textPreview: row.text,
    status: "promoted",
    alpha: 1,
    charStart: 0,
    features: [],
    provenance: {
      uri: `fixture://${row.id}`,
      title: row.title,
      sourceVersionId: `${row.id}:v1`,
      byteRange: [0, row.text.length],
      charRange: [0, row.text.length],
      // Production provenance carries the ingest identity bag (leading
      // content words); for Zorblax it contains "founded" itself, which is
      // what let the director sentence cover the founder question live.
      metadata: { title: row.title, identity: row.id === "zorblax"
        ? "zorblax observatory fictional hilltop founded 1974 astronomer mara ellison houses metre reflecting telescope nicknamed brass opens public first friday each month archive contains 14,000"
        : row.title }
    }
  } as unknown as EvidenceSpan;
}

const spans = DOCUMENTS.map(span);

function ask(requestText: string): { text: string; evidenceIds: string[] } | undefined {
  const closedClassWords = requestClosedClassWords({ requestText, models: [model] });
  const proposal = proposeSourceExactEvidenceAnswer({
    requestText,
    selectedEvidence: spans,
    closedClassWords,
    functionSymbols: deriveClosedClassWords({ models: [model] })
  });
  if (!proposal) return undefined;
  const text = Object.values(proposal.plan.slotSurfaces).flat().join(" ");
  return { text, evidenceIds: proposal.evidence.map(row => String(row.id)) };
}

describe("small-brain sample composition", () => {
  it("does not classify sample content words as closed class merely because the vocabulary is small", () => {
    const closed = deriveClosedClassWords({ models: [model] });
    for (const content of ["bramley", "apples", "picked", "lighthouse", "keeper", "dawn", "zorblax", "founded", "observatory"]) {
      expect(closed.has(content), content).toBe(false);
    }
    expect(closed.has("the")).toBe(true);
  });

  it("answers the lighthouse question from the lighthouse document", () => {
    const answer = ask("What does the lighthouse keeper do at dawn?");
    expect(answer).toBeDefined();
    expect(answer!.evidenceIds).toContain("lighthouse");
    expect(answer!.text.toLowerCase()).toMatch(/dawn/);
    expect(answer!.text.toLowerCase()).toMatch(/lamp wick|logbook|harbour cat|ninety-four steps/);
    // The document's markdown heading is not part of the answer surface
    // (live: "# The Lighthouse at Gull Rock Maren the lighthouse keeper...").
    expect(answer!.text).not.toMatch(/^#/);
    expect(answer!.text).not.toContain("Gull Rock Maren");
  });

  it("answers the Bramley question from the orchard document, not the lighthouse", () => {
    const answer = ask("When are Bramley apples picked?");
    expect(answer).toBeDefined();
    expect(answer!.evidenceIds).toContain("orchard");
    expect(answer!.text).toMatch(/late September/);
  });

  it("names Mara Ellison as Zorblax founder, not the current director", () => {
    const answer = ask("Who founded the Zorblax Observatory?");
    expect(answer).toBeDefined();
    expect(answer!.evidenceIds).toContain("zorblax");
    expect(answer!.text).toMatch(/Mara Ellison/);
    expect(answer!.text).not.toMatch(/current director is Tomas Reyes/);
    expect(answer!.text).not.toMatch(/^#/);
  });

  it("proposes nothing for the capital of the Moon", () => {
    expect(ask("What is the capital of the Moon?")).toBeUndefined();
  });
});
