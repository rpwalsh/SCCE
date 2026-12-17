// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it } from "vitest";
import { isHeadingSurface, splitSurfaceSentences, splitTidySurfaceSentences, tidySurfaceText } from "../surface-linguistics.js";

/**
 * Live 2026-12-17, 4-doc brain: "What does the lighthouse keeper do at
 * dawn?" answered "# The Lighthouse at Gull Rock Maren the lighthouse
 * keeper climbs the ninety-four steps at dawn." The span was tidied
 * (newlines collapsed to spaces) before sentence splitting, so the
 * markdown heading -- no terminal punctuation -- glued onto the first
 * prose sentence, and the heading filter only knew wikitext "== ==".
 */
const LIGHTHOUSE = [
  "# The Lighthouse at Gull Rock",
  "",
  "Maren the lighthouse keeper climbs the ninety-four steps at dawn. At dawn she",
  "trims the lamp wick, records the night's ships in the logbook, and feeds the",
  "harbour cat."
].join("\n");

describe("heading surfaces", () => {
  it("segments a markdown heading away from the prose after it, in tidy space", () => {
    const sentences = splitTidySurfaceSentences(LIGHTHOUSE);
    expect(sentences[0]).toBe("# The Lighthouse at Gull Rock");
    expect(sentences[1]).toBe("Maren the lighthouse keeper climbs the ninety-four steps at dawn.");
    // Wrapped lines still join into one sentence.
    expect(sentences[2]).toContain("trims the lamp wick");
    expect(sentences[2]).toContain("feeds the harbour cat.");
    // Every segment stays a verbatim substring of the tidied span, so
    // source-excerpt verification downstream is unchanged.
    const tidySpan = tidySurfaceText(LIGHTHOUSE);
    for (const sentence of sentences) expect(tidySpan.includes(sentence), sentence).toBe(true);
  });

  it("recognizes markdown and wikitext headings, not hashtags or prose", () => {
    expect(isHeadingSurface("# The Lighthouse at Gull Rock")).toBe(true);
    expect(isHeadingSurface("### Deep section")).toBe(true);
    expect(isHeadingSurface("== Life and career ==")).toBe(true);
    expect(isHeadingSurface("#hashtagged opening sentence.")).toBe(false);
    expect(isHeadingSurface("Maren climbs the steps at dawn.")).toBe(false);
  });

  it("keeps a mid-document heading out of the sentences around it", () => {
    const text = "The lamp burns whale oil in winter.\n\n## Fog\n\nShips sound their horn twice when the fog is thick.";
    const sentences = splitTidySurfaceSentences(text);
    expect(sentences).toEqual([
      "The lamp burns whale oil in winter.",
      "## Fog",
      "Ships sound their horn twice when the fog is thick."
    ]);
    expect(sentences.filter(sentence => !isHeadingSurface(sentence))).toHaveLength(2);
  });

  it("splits raw text at an ATX heading line too", () => {
    const sentences = splitSurfaceSentences(LIGHTHOUSE);
    expect(sentences[0]).toBe("# The Lighthouse at Gull Rock");
    expect(sentences.some(sentence => sentence.startsWith("# The Lighthouse at Gull Rock Maren"))).toBe(false);
  });

  it("does not invent boundaries in heading-free prose", () => {
    const text = "Bramley apples are picked in late September\nand stored in the north barn. They keep until spring.";
    expect(splitTidySurfaceSentences(text)).toEqual([
      "Bramley apples are picked in late September and stored in the north barn.",
      "They keep until spring."
    ]);
  });
});
