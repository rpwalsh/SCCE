// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
//
// Unit tests for the proof-posture plumbing: the gate predicate, the
// per-turn metadata selector, and the deployment env selector.
import { describe, expect, it } from "vitest";
import { proofGateAllowsFactualSurface, proofGateVerdict, type ProofGateVerdict } from "../mouth-plan.js";
import { proofPostureFromMetadata } from "../kernel-input-controls.js";
import { runtimeProofPosture } from "../runtime-graph-cache.js";
import { toJsonValue } from "../primitives.js";
import type { SemanticEntailmentResult } from "../types.js";

function entailmentWithGate(verdict: ProofGateVerdict | undefined): SemanticEntailmentResult {
  return {
    proof: { scores: toJsonValue(verdict ? { semanticProofEngine: { verdict } } : {}) },
    boundaries: []
  } as unknown as SemanticEntailmentResult;
}

describe("proofGateAllowsFactualSurface", () => {
  const certificationFailures: ProofGateVerdict[] = ["insufficient_evidence", "unsupported_prior_only", "source_bound_only", "ambiguous"];

  it("reads the gate verdict from proof scores and from boundary markers", () => {
    expect(proofGateVerdict(entailmentWithGate("certified"))).toBe("certified");
    expect(proofGateVerdict(entailmentWithGate(undefined))).toBeUndefined();
    const viaBoundary = { proof: { scores: toJsonValue({}) }, boundaries: ["semantic-proof-engine:source_bound_only"] } as unknown as SemanticEntailmentResult;
    expect(proofGateVerdict(viaBoundary)).toBe("source_bound_only");
  });

  it("generative posture (and the default) never lets the gate veto the factual surface", () => {
    for (const verdict of [...certificationFailures, "certified", "contradicted"] as ProofGateVerdict[]) {
      expect(proofGateAllowsFactualSurface(entailmentWithGate(verdict))).toBe(true);
      expect(proofGateAllowsFactualSurface(entailmentWithGate(verdict), "generative")).toBe(true);
    }
    expect(proofGateAllowsFactualSurface(entailmentWithGate(undefined))).toBe(true);
  });

  it("grounded posture preserves the strict gate exactly", () => {
    expect(proofGateAllowsFactualSurface(entailmentWithGate("certified"), "grounded")).toBe(true);
    expect(proofGateAllowsFactualSurface(entailmentWithGate(undefined), "grounded")).toBe(true);
    for (const verdict of [...certificationFailures, "contradicted"] as ProofGateVerdict[]) {
      expect(proofGateAllowsFactualSurface(entailmentWithGate(verdict), "grounded")).toBe(false);
    }
  });
});

describe("proofPostureFromMetadata", () => {
  it("accepts the exact posture values under both key spellings", () => {
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "grounded" }))).toBe("grounded");
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "generative" }))).toBe("generative");
    expect(proofPostureFromMetadata(toJsonValue({ proof_posture: "grounded" }))).toBe("grounded");
  });

  it("normalizes case and surrounding whitespace", () => {
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "  Grounded " }))).toBe("grounded");
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "GENERATIVE" }))).toBe("generative");
  });

  it("ignores anything else instead of guessing a posture", () => {
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "strict" }))).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: "" }))).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: 1 }))).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue({ proofPosture: true }))).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue({ other: "grounded" }))).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue({}))).toBeUndefined();
    expect(proofPostureFromMetadata(undefined)).toBeUndefined();
    expect(proofPostureFromMetadata(toJsonValue(["grounded"]))).toBeUndefined();
    expect(proofPostureFromMetadata("grounded" as never)).toBeUndefined();
  });
});

describe("runtimeProofPosture (deployment env selector)", () => {
  const KEY = "SCCE_PROOF_POSTURE_TEST";
  function withEnv(value: string | undefined, run: () => void) {
    const previous = process.env[KEY];
    try {
      if (value === undefined) delete process.env[KEY]; else process.env[KEY] = value;
      run();
    } finally {
      if (previous === undefined) delete process.env[KEY]; else process.env[KEY] = previous;
    }
  }

  it("defaults to generative when unset or unrecognized", () => {
    withEnv(undefined, () => expect(runtimeProofPosture(KEY)).toBe("generative"));
    withEnv("", () => expect(runtimeProofPosture(KEY)).toBe("generative"));
    withEnv("strict", () => expect(runtimeProofPosture(KEY)).toBe("generative"));
    withEnv("generative", () => expect(runtimeProofPosture(KEY)).toBe("generative"));
  });

  it("selects grounded only on the exact value, case-insensitively", () => {
    withEnv("grounded", () => expect(runtimeProofPosture(KEY)).toBe("grounded"));
    withEnv(" Grounded ", () => expect(runtimeProofPosture(KEY)).toBe("grounded"));
  });
});
