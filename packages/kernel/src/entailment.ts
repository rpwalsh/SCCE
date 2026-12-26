// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import type { Claim, ConstructGraph, EvidenceSpan, FieldState, GraphNode, Hasher, Hyperedge, SemanticEntailmentResult, TruthState } from "./types.js";
import type { ProofPosture } from "./mouth-contracts.js";
import type { IdFactory } from "./ids.js";
import { featureSet, sourceTextSurface, toJsonValue, symbolizeData } from "./primitives.js";
import { createProofCalculus } from "./proof-calculus.js";
import { createSemanticGraphEntailment } from "./semantic-graph.js";
import { evaluateSemanticObligations } from "./semantic-obligations.js";
import { evidenceProofBoundaries, evidenceProofBoundariesForClaim, evidenceProofBoundary } from "./proof-boundary.js";
import { constructToProofClaims, evidenceToProofRecords, typedRelationsToProofRecords, type SupportedProofObservation } from "./semantic-proof-adapter.js";
import { typedRelationTraces } from "./typed-relation-trace.js";
import { proveClaim, type ProofClaim, type ProofEvidenceRecord, type ProofForceClass, type SemanticProofResult } from "./semantic-proof-engine.js";
import { CALIBRATION_IDS, CALIBRATION_TASK_CLASS_IDS, calibrateRuntimeScore, type CalibrationModelSet } from "./calibration-spine.js";
import { createSemanticProofSystem, polarityFromSurface, type SemanticProofResult as ScopedSemanticProofResult } from "./semantic-proof-system.js";
import { PROOF_COUNTEREXAMPLE_REASON } from "./semantic-codes.js";

const VALIDATOR_VERSION = "scce3-obligation-structural-alpha-causal-entailment-v5";

export function createSemanticEntailmentEngine(options: { idFactory: IdFactory; hasher: Hasher;
  semanticProofSystem?: ReturnType<typeof createSemanticProofSystem> }) {
  const calculus = createProofCalculus({ hasher: options.hasher });
  const structural = createSemanticGraphEntailment(options);
  const semanticProofSystem = options.semanticProofSystem ?? createSemanticProofSystem({ hasher: options.hasher });
  const scopedProofs = new WeakMap<SemanticEntailmentResult, { result: ScopedSemanticProofResult; durationMs: number }>();
  return {
    semanticProofFor(result: SemanticEntailmentResult): { result: ScopedSemanticProofResult; durationMs: number } {
      const proof = scopedProofs.get(result);
      if (!proof) throw Error("semantic proof requires a result owned by this entailment engine");
      return proof;
    },
    check(input: {
      text: string;
      evidence: EvidenceSpan[];
      nodes: GraphNode[];
      /** Preserve the semantic proof's existing node scope when structural source-span projections add nodes. */
      semanticNodes?: GraphNode[];
      field: FieldState;
      createdAt: number;
      construct?: ConstructGraph;
      typedObservations?: SupportedProofObservation[];
      proofClaims?: ProofClaim[];
      proofEvidence?: ProofEvidenceRecord[];
      typedRelations?: readonly Hyperedge[];
      sourceExcerpts?: Array<{ text: string; evidenceId: EvidenceSpan["id"] }>;
      calibrationModels?: CalibrationModelSet;
      /**
       * Proof-gate posture for this check. Generative (default): the
       * proof gate's certification-failure verdicts are recorded as
       * provenance (proof scores) but do not demote the obligations
       * verdict or cap its support; only a contradicted gate finding --
       * a content result, not a certification failure -- still composes
       * into the verdict. Grounded: the gate composes exactly as the
       * pre-posture system behaved (demotion + support caps).
       */
      proofPosture?: ProofPosture;
    }): SemanticEntailmentResult {
      const claim = claimFrom(input.text, options.idFactory);
      const proofBoundaries = evidenceProofBoundaries(input.evidence);
      const certifyingEvidenceIds = new Set(proofBoundaries.filter(item => item.certifiesFactualProof).map(item => item.evidenceId));
      const certifyingEvidence = input.evidence.filter(span => certifyingEvidenceIds.has(String(span.id)));
      const excludedProofEvidence = proofBoundaries.filter(item => !item.certifiesFactualProof);
      // sourceExcerptProofGate/exactTextProofGate only prove text identity
      // (SourceFidelity(e,y)=1: this exact string really is attested
      // verbatim in evidence) -- they say nothing about whether that text
      // answers the request (Answers(y,Oq)=1). They used to short-circuit
      // this whole function with fabricated perfect scores (support=1,
      // contradiction=0, structuralCoverage=1) whenever they certified, and
      // fed the same "certified" verdict into verdictWithProofGate/
      // proofGateSupport below, which unconditionally trust a certified
      // gate -- overriding evaluateSemanticObligations' real, independently
      // correct coverage/contradiction rejection with a copy-fidelity
      // check. Only structuredProofGate (an actual claim-vs-evidence
      // semantic proof, not a literal-text match) is allowed to carry that
      // override authority now. Text-identity is still tracked below,
      // purely for provenance (sourceAssessment / sourceExcerptExact) so
      // exact quotation stays recoverable where it's actually authorized.
      const excerptGate = sourceExcerptProofGate({
        claim,
        evidence: input.evidence,
        excerpts: input.sourceExcerpts,
        hasher: options.hasher
      });
      const textIdentityGate = excerptGate ?? exactTextProofGate({ claim, evidence: input.evidence, hasher: options.hasher });
      const semanticStarted = Date.now();
      const scopedProof = semanticProofSystem.prove({ claimText: input.text, evidence: input.evidence,
        nodes: input.semanticNodes ?? input.nodes, field: input.field });
      const semanticDurationMs = Date.now() - semanticStarted;
      const claimAtomIds = new Set(scopedProof.claimAtoms.map(atom => atom.id));
      const evidenceAtoms = new Map([...scopedProof.evidenceAtoms, ...scopedProof.graphAtoms].map(atom => [atom.id, atom]));
      const polarityWitnesses = scopedProof.counterexamples.filter(item => {
        const atom = evidenceAtoms.get(item.evidenceAtomId);
        const owners = new Set(atom?.evidenceIds.map(String) ?? []);
        return item.reason === PROOF_COUNTEREXAMPLE_REASON.POLARITY && claimAtomIds.has(item.claimAtomId)
          && atom?.certifiesFactualProof === true && owners.size > 0
          && [...owners].every(id => certifyingEvidenceIds.has(id))
          && item.evidenceIds.length > 0 && item.evidenceIds.length === owners.size
          && item.evidenceIds.every(id => owners.has(String(id)));
      });
      const result = calculus.evaluate({ claim, evidence: certifyingEvidence, nodes: input.nodes, field: input.field, polarityWitnesses });
      const structuralResult = structural.check({ claim, evidence: certifyingEvidence, nodes: input.nodes, field: input.field });
      const obligations = evaluateSemanticObligations({ claim, evidence: input.evidence, nodes: input.nodes, field: input.field, hasher: options.hasher });
      const proofGate = structuredProofGate({
        requestClaim: claim,
        evidence: input.evidence,
        nodes: input.nodes,
        construct: input.construct,
        typedObservations: input.typedObservations,
        proofClaims: input.proofClaims,
        proofEvidence: input.proofEvidence,
        typedRelations: input.typedRelations,
        sourceExcerptsProvided: Boolean(input.sourceExcerpts?.length),
        hasher: options.hasher
      });
      const semanticVerdict = polarityWitnesses.length > 0 ? "contradicted" : verdictWithProofGate(obligations.verdict, proofGate, input.proofPosture);
      // Evidence is a citation, not a gate: a genuinely entailed/contradicted
      // obligation-based verdict is real signal even without the separate,
      // stricter structured proof gate -- it must not be crushed to a
      // pessimistic default just because that gate didn't fire. Only a truly
      // undetermined/unknown verdict (no real signal either way) falls
      // through to "insufficient_evidence", and even then that label is
      // informational (surfaced as an honest caveat), never a reason to
      // withhold the answer.
      const truthState = polarityWitnesses.length > 0 ? truthStateFromSemanticVerdict(semanticVerdict)
        : input.proofPosture === "grounded" && proofGate ? proofGate.truthState : truthStateFromSemanticVerdict(semanticVerdict);
      const structuralSupport = structuralResult.structuralCoverage * 0.34 + structuralResult.causalMass * 0.27 + structuralResult.faithfulnessLCB * 0.21 + structuralResult.stability * 0.18;
      const obligationSupport = proofSupportFromObligations(semanticVerdict, obligations.support, structuralSupport, result.support);
      const rawSupport = polarityWitnesses.length > 0 ? obligationSupport : proofGateSupport(proofGate, obligationSupport, input.proofPosture);
      const rawContradiction = Math.max(result.contradiction, structuralResult.contradiction, obligations.contradiction,
        ...polarityWitnesses.map(item => item.contradiction), proofGate?.verdict === "contradicted" ? 0.72 : 0);
      const supportCalibration = calibrateRuntimeScore({
        raw: rawSupport,
        calibrationId: CALIBRATION_IDS.proofSupport,
        taskClass: CALIBRATION_TASK_CLASS_IDS.sourceBoundQa,
        modelSet: input.calibrationModels,
        meaning: "calibrated proof support",
        provenance: ["entailment.ts:check"],
        inputs: ["obligations.support", "structuralSupport", "calculusSupport", "proofGate"]
      });
      const contradictionAvoidanceCalibration = calibrateRuntimeScore({
        raw: 1 - rawContradiction,
        calibrationId: CALIBRATION_IDS.proofContradiction,
        taskClass: CALIBRATION_TASK_CLASS_IDS.sourceBoundQa,
        modelSet: input.calibrationModels,
        meaning: "calibrated contradiction avoidance",
        provenance: ["entailment.ts:check"],
        inputs: ["obligations.contradiction", "structuralContradiction", "calculusContradiction", "proofGate"]
      });
      const support = supportCalibration.value;
      const contradiction = 1 - contradictionAvoidanceCalibration.value;
      const faithfulnessLcb = Math.max(result.faithfulnessLcb, structuralResult.faithfulnessLCB, obligations.faithfulnessLcb);
      const structuredProofCertified = proofGate?.verdict === "certified" && proofGate.trace.proofPath === "structured_runtime";
      const force = forceFromSemantic(semanticVerdict, structuralResult.verdict, result.force, support, contradiction, faithfulnessLcb, obligations.scores.stability, structuredProofCertified);
      const structuralEvidenceIds = [...new Set(structuralResult.proofPaths.flatMap(path => path.evidenceIds))];
      const certifiedGateEvidenceIds = certifiedGateEvidenceSpanIds(proofGate);
      const gatedEvidenceIds = certifiedGateEvidenceIds ? input.evidence.filter(span => certifiedGateEvidenceIds.has(String(span.id))).map(span => span.id) : undefined;
      const evidenceIds = gatedEvidenceIds ?? [...new Set([...result.evidenceIds, ...structuralEvidenceIds, ...obligations.evidenceIds])];
      const transformIds = [...new Set([...result.transformIds, "structural-proposition-graph", "alpha-causal-entailment", "typed-proof-obligations", ...obligations.transforms.map(item => item.id)])];
      const proofId = options.idFactory.proofId({ claimId: claim.id, evidenceIds, transforms: transformIds, validatorVersion: VALIDATOR_VERSION });
      const confidence = {
        verdict: semanticVerdict,
        support,
        contradiction,
        faithfulnessLcb,
        supportingEvidence: evidenceIds.length,
        sourceVersions: obligations.sourceVersionIds.map(String),
        structuralCoverage: obligations.scores.structuralCoverage,
        roleCoverage: obligations.scores.roleCoverage,
        relationCompatibility: obligations.scores.relationCompatibility,
        transformationSupport: obligations.scores.transformationSupport,
        causalMass: obligations.scores.causalMass,
        stability: obligations.scores.stability,
        satisfiedObligations: obligations.obligations.filter(item => item.required && item.status === "satisfied").length,
        requiredObligations: obligations.obligations.filter(item => item.required).length
      } satisfies SemanticEntailmentResult["confidence"];
      const output: SemanticEntailmentResult = {
        claim,
        verdict: semanticVerdict,
        semanticVerdict,
        truthState,
        force,
        support,
        contradiction,
        supportMeasurement: supportCalibration.measurement,
        contradictionMeasurement: contradictionAvoidanceCalibration.measurement,
        rawSupport,
        rawContradiction,
        faithfulnessLcb,
        confidence,
        scores: obligations.scores,
        obligations: obligations.obligations,
        mappings: obligations.mappings,
        transforms: obligations.transforms,
        counterexamples: obligations.counterexamples,
        missing: obligations.missing,
        proof: {
          id: proofId,
          claimId: claim.id,
          verdict: force,
          confidence: toJsonValue({ ...confidence, structuralVerdict: structuralResult.verdict, calculusForce: result.force, structuralSupport, proofBoundary: { certifyingEvidence: certifyingEvidence.length, excludedProofEvidence }, typedRelations: typedRelationTraces(input.typedRelations ?? []), semanticProofEngine: proofGate }),
          proofGraph: {
            nodes: [
              ...result.proofGraph.nodes,
              { id: structuralResult.claimGraph.id, kind: "claim", label: "structural claim graph", metadata: structuralResult.claimGraph as unknown as import("./types.js").JsonValue },
              ...structuralResult.evidenceGraphs.map(graph => ({ id: graph.id, kind: "evidence" as const, label: "structural evidence graph", metadata: graph as unknown as import("./types.js").JsonValue })),
              ...obligations.proofGraph.nodes
            ],
            edges: [
              ...result.proofGraph.edges,
              ...structuralResult.proofPaths.map(path => ({ source: path.evidencePath[0] ?? structuralResult.claimGraph.id, target: structuralResult.claimGraph.id, relation: "supports" as const, weight: path.support, evidenceIds: path.evidenceIds })),
              ...obligations.proofGraph.edges
            ]
          },
          evidenceIds,
          transformIds,
          scores: { ...result.scores, structuralEntailment: structuralResult.audit, semanticObligations: obligations.audit, semanticScores: toJsonValue(obligations.scores), mappings: toJsonValue(obligations.mappings), transforms: toJsonValue(obligations.transforms), counterexamples: toJsonValue(obligations.counterexamples), missing: toJsonValue(obligations.missing), proofBoundary: toJsonValue({ certifyingEvidence: certifyingEvidence.length, excludedProofEvidence }), typedRelations: toJsonValue(typedRelationTraces(input.typedRelations ?? [])), semanticProofEngine: proofGate ? toJsonValue(proofGate) : null, calibration: toJsonValue({ support: supportCalibration, contradictionAvoidance: contradictionAvoidanceCalibration }), ...(textIdentityGate?.verdict === "certified" ? { sourceExcerptExact: true, textIdentityProofEngine: toJsonValue(textIdentityGate) } : {}) },
          validatorVersion: VALIDATOR_VERSION,
          createdAt: input.createdAt
        },
        evidenceIds,
        boundaries: [...new Set([...result.boundaries, ...obligations.boundaries, ...excludedProofEvidence.map(item => item.reason), ...proofGateBoundaries(proofGate), ...structuralResult.missingEdges.map(edge => `missing-structural-edge:${edge}`), ...(structuralResult.verdict === "contradicted" ? ["structural-contradiction"] : []), ...(textIdentityGate?.verdict === "certified" ? ["source-excerpt-exact"] : [])])],
        // Source fidelity is real and independent of answerhood: this exact
        // text genuinely is attested verbatim in evidence (or it isn't) --
        // that fact stays recoverable through provenance even though it no
        // longer forces verdict/support/coverage to fabricated perfect
        // values above.
        ...(textIdentityGate?.verdict === "certified"
          ? { sourceAssessment: {
              sourceFidelity: 1,
              sourceAttribution: 1,
              externalTruth: "unknown" as const,
              causalSupport: "not_applicable" as const,
              independentCorroboration: { status: "not_measured" as const, independentGroupCount: null }
            } }
          : {})
      };
      scopedProofs.set(output, { result: scopedProof, durationMs: semanticDurationMs });
      return output;
    }
  };
}

function proofSupportFromObligations(semanticVerdict: string, obligationSupport: number, structuralSupport: number, calculusSupport: number): number {
  if (semanticVerdict === "contradicted") return Math.min(0.24, obligationSupport);
  if (semanticVerdict === "entailed") return Math.max(obligationSupport, Math.min(0.12 + structuralSupport * 0.32 + calculusSupport * 0.18, obligationSupport + 0.14));
  if (semanticVerdict === "underdetermined") return Math.min(0.54, 0.76 * obligationSupport + 0.16 * structuralSupport + 0.08 * calculusSupport);
  return Math.min(0.28, 0.82 * obligationSupport + 0.12 * structuralSupport + 0.06 * calculusSupport);
}

function forceFromSemantic(semanticVerdict: string, structuralVerdict: string, prior: SemanticEntailmentResult["force"], support: number, contradiction: number, faithfulnessLcb: number, stability: number, structuredProofCertified: boolean): SemanticEntailmentResult["force"] {
  if (semanticVerdict === "contradicted" || structuralVerdict === "contradicted" || contradiction > 0.52) return "unknown";
  // "entailed" from evaluateSemanticObligations alone can come purely from
  // lexical/text-level matching (predicate/transform/source_version
  // obligations), with no real graph or construct behind it at all --
  // structuralVerdict stays "unknown" whenever there's no graph to reason
  // over (see semantic-graph.ts's verdictFrom). Text matching itself to
  // itself is not independent corroboration, so it must not alone earn
  // "observed"/"proved" -- only once the separate structural entailment
  // also found something real (entailed or even just underdetermined, not
  // "unknown"), OR a real structuredProofGate certification fired via an
  // actual typed construct/proofClaims proof (proofPath
  // "structured_runtime" -- a genuine, separate proof calculus over typed
  // claims, not just text matching itself), does the stronger claim
  // become honest. structuredProofCertified deliberately excludes the
  // "exact_text_fallback" proofPath (entailment.ts's textIdentityGate):
  // a bare whole-claim text match is still not independent corroboration
  // no matter how exact, which is why that path never sets
  // structuredProofCertified -- see mouth-runtime.test.ts's "uses the
  // bounded exact-excerpt entailment route" for the explicit, intentional
  // case that must keep resolving to "inferred", not "observed".
  // Not "underdetermined" too: verdictFrom's own underdetermined branch
  // fires from faithfulnessLCB alone, which can clear its 0.14 floor even
  // with an empty graph -- only a real "entailed" structural verdict is
  // actual corroboration independent of the lexical obligations check.
  const structurallyCorroborated = structuralVerdict === "entailed" || structuredProofCertified;
  if (semanticVerdict === "entailed" && structuralVerdict === "entailed" && support >= 0.78 && faithfulnessLcb >= 0.42 && stability >= 0.55) return "proved";
  if (semanticVerdict === "entailed" && structurallyCorroborated && support >= 0.56) return "observed";
  if ((semanticVerdict === "underdetermined" || structuralVerdict === "underdetermined" || (semanticVerdict === "entailed" && !structurallyCorroborated)) && support >= 0.34) return "inferred";
  return prior === "invented" || prior === "conjectured" ? prior : "unknown";
}

function exactTextProofGate(input: { claim: Claim; evidence: EvidenceSpan[]; hasher: Hasher }): SemanticProofResult | undefined {
  const claimTextId = textIdentity(input.claim.normalized, input.hasher);
  const exactEvidence = input.evidence.filter(span => textIdentity(normalizedText(span.text || span.textPreview), input.hasher) === claimTextId);
  if (!exactEvidence.length) return undefined;
  const typedClaim: ProofClaim = {
    id: String(input.claim.id),
    subject: { id: "proof.atom.claim_text", kindId: "proof.atom.text" },
    relationId: "relation.test.has_value",
    object: { id: claimTextId, kindId: "proof.atom.text" },
    polarityId: input.claim.polarity < 0 ? "polarity.negative" : "polarity.positive",
    modalityId: "modality.asserted",
    requiredSourceBinding: true
  };
  const candidateEvidence: ProofEvidenceRecord[] = exactEvidence.map(span => {
    const boundary = evidenceProofBoundary(span);
    const forceClass = proofForceClassFromBoundary(boundary.forceClass);
    const textId = textIdentity(normalizedText(span.text || span.textPreview), input.hasher);
    return {
      id: String(span.id),
      forceClass,
      sourceVersionId: String(span.sourceVersionId),
      // This is a provisional binding for the claim-scoped boundary pass;
      // that pass removes it unless the typed proposition and independent
      // lineage requirements all hold.
      evidenceSpanId: forceClass === "direct_evidence" ? String(span.id) : undefined,
      subject: { id: "proof.atom.claim_text", kindId: "proof.atom.text" },
      relationId: "relation.test.has_value",
      object: { id: textId, kindId: "proof.atom.text" },
      polarityId: input.claim.polarity < 0 ? "polarity.negative" : "polarity.positive",
      modalityId: "modality.asserted"
    };
  });
  const scopedBoundaries = evidenceProofBoundariesForClaim({ claim: typedClaim, evidence: exactEvidence, proofEvidence: candidateEvidence });
  const scopedIds = new Set(scopedBoundaries.filter(boundary => boundary.certifiesFactualProof).map(boundary => boundary.evidenceId));
  const assertedIds = new Set(exactEvidence.map(evidenceProofBoundary).filter(boundary => boundary.reason === "proof-boundary.source-assertion-not-promoted").map(boundary => boundary.evidenceId));
  const scopedEvidence = candidateEvidence.map(record => record.evidenceSpanId && assertedIds.has(String(record.evidenceSpanId)) && !scopedIds.has(String(record.evidenceSpanId))
    ? { ...record, evidenceSpanId: undefined }
    : record);
  return proveClaim({
    claim: typedClaim,
    candidateEvidence: scopedEvidence
  });
}

// structuredProofGate's own fallback for when no typedObservations/
// construct/proofClaims exist at all: reuses exactTextProofGate's real
// synthetic subject/relation/object proof (not a fabricated verdict) so a
// plain, unstructured claim that is verbatim present in certifying
// evidence still gets a genuine "certified" gate -- just tagged with a
// distinct proofPath so callers can tell it apart from a real structured
// semantic proof.
function exactTextStructuredFallback(input: { requestClaim: Claim; evidence: EvidenceSpan[]; hasher: Hasher }): SemanticProofResult | undefined {
  const result = exactTextProofGate({ claim: input.requestClaim, evidence: input.evidence, hasher: input.hasher });
  if (!result) return undefined;
  return { ...result, trace: { ...result.trace, proofPath: "exact_text_fallback" } };
}

function sourceExcerptProofGate(input: {
  claim: Claim;
  evidence: EvidenceSpan[];
  excerpts?: Array<{ text: string; evidenceId: EvidenceSpan["id"] }>;
  hasher: Hasher;
}): SemanticProofResult | undefined {
  if (!input.excerpts?.length) return undefined;
  const claimContent = normalizedContentText(input.claim.text);
  const normalizedExcerpts = input.excerpts
    .map(excerpt => ({
      excerpt,
      normalized: normalizedText(excerpt.text),
      content: normalizedContentText(excerpt.text)
    }))
    .filter(item => item.normalized && item.content);
  if (!normalizedExcerpts.length) return undefined;
  const exactClaimExcerpts = normalizedExcerpts.filter(item => item.content === claimContent);
  const selectedExcerpts = exactClaimExcerpts.length
    ? exactClaimExcerpts
    : normalizedExcerpts.map(item => item.content).join(" ") === claimContent
      ? normalizedExcerpts
      : [];
  if (!selectedExcerpts.length) return undefined;
  const evidenceById = new Map(input.evidence.map(span => [String(span.id), span]));
  const verified = new Map<string, EvidenceSpan>();
  for (const { excerpt, content: excerptContent } of selectedExcerpts) {
    const span = evidenceById.get(String(excerpt.evidenceId));
    if (!span || !evidenceProofBoundary(span).certifiesFactualProof) return undefined;
    const source = span.text || span.textPreview;
    const sourceContainsExcerpt = source.includes(excerpt.text)
      || normalizedContentText(sourceTextSurface(source, 24000)).includes(excerptContent);
    if (!sourceContainsExcerpt) return undefined;
    verified.set(String(span.id), span);
  }
  const claimTextId = textIdentity(input.claim.normalized, input.hasher);
  const candidateEvidence: ProofEvidenceRecord[] = [...verified.values()].map(span => ({
    id: String(span.id),
    forceClass: "direct_evidence",
    sourceVersionId: String(span.sourceVersionId),
    evidenceSpanId: String(span.id),
    subject: { id: "proof.atom.claim_text", kindId: "proof.atom.text" },
    relationId: "relation.test.has_value",
    object: { id: claimTextId, kindId: "proof.atom.text" },
    polarityId: input.claim.polarity < 0 ? "polarity.negative" : "polarity.positive",
    modalityId: "modality.asserted"
  }));
  return proveClaim({
    claim: {
      id: String(input.claim.id),
      subject: { id: "proof.atom.claim_text", kindId: "proof.atom.text" },
      relationId: "relation.test.has_value",
      object: { id: claimTextId, kindId: "proof.atom.text" },
      polarityId: input.claim.polarity < 0 ? "polarity.negative" : "polarity.positive",
      modalityId: "modality.asserted",
      requiredSourceBinding: true
    },
    candidateEvidence
  });
}

function structuredProofGate(input: {
  requestClaim: Claim;
  evidence: EvidenceSpan[];
  nodes: GraphNode[];
  construct?: ConstructGraph;
  typedObservations?: SupportedProofObservation[];
  proofClaims?: ProofClaim[];
  proofEvidence?: ProofEvidenceRecord[];
  typedRelations?: readonly Hyperedge[];
  /** When the caller explicitly supplied sourceExcerpts, they've opted into the separate, deliberately-weaker sourceExcerptProofGate/textIdentityGate path (provenance only, never strengthens force) -- the exact-text fallback below must not also fire and produce a second, stronger certification for the same bare text match. */
  sourceExcerptsProvided?: boolean;
  hasher: Hasher;
}): SemanticProofResult | undefined {
  const claims = dedupeProofClaims([
    ...(input.proofClaims ?? []),
    ...(input.construct ? constructToProofClaims({ construct: input.construct }) : [])
  ]);
  // No structured observation/claim data was ever passed in (no
  // typedObservations, no construct, no proofClaims/proofEvidence) --
  // there's nothing for proveClaim's subject/relation/object comparison to
  // run on. That doesn't mean there's no real proof available: if the
  // request text is verbatim present in a certifying evidence span, that
  // is itself a legitimate, narrow certification (identical text really is
  // identical text) -- just one that must stay clearly distinguishable
  // (via trace.proofPath) from an actual structured semantic proof.
  if (!claims.length && !input.sourceExcerptsProvided) {
    return exactTextStructuredFallback({ requestClaim: input.requestClaim, evidence: input.evidence, hasher: input.hasher });
  }
  if (!claims.length) return undefined;
  const results = claims.map(proofClaim => {
    // Asserted source spans are promoted only after this exact typed claim is
    // bound to them. Building records per claim prevents unrelated P and Q
    // records from sharing a set-level corroboration result.
    const sourceDerivedEvidence = [
      ...evidenceToProofRecords({ evidence: input.evidence, nodes: input.nodes, observations: input.typedObservations ?? [], claim: proofClaim }),
      ...typedRelationsToProofRecords({ hyperedges: input.typedRelations ?? [], nodes: input.nodes, evidence: input.evidence, claim: proofClaim })
    ];
    const candidateEvidence = dedupeProofEvidence([
      ...sourceDerivedEvidence,
      // Caller-carried records are advisory projections. Their force class,
      // source version, and span binding are re-derived from the actual
      // evidence set before they can reach proof admission. A forged direct
      // record must not turn an unrelated span into typed world evidence.
      ...revalidateCallerProofEvidence(input.proofEvidence ?? [], input.evidence, proofClaim, sourceDerivedEvidence)
    ]);
    return {
      claim: proofClaim,
      result: proveClaim({ claim: proofClaim, candidateEvidence }),
      proposalScore: structuredClaimProposalScore(input.requestClaim, proofClaim, candidateEvidence, input.hasher),
      candidateEvidence
    };
  });
  const selected = rankProofResults(results)[0];
  return selected ? withStructuredEvidenceBindings(selected.result, selected.candidateEvidence, selected.claim, selected.proposalScore) : undefined;
}

function rankProofResults(results: ReadonlyArray<{ claim: ProofClaim; result: SemanticProofResult; proposalScore: number; candidateEvidence: ProofEvidenceRecord[] }>): Array<{ claim: ProofClaim; result: SemanticProofResult; proposalScore: number; candidateEvidence: ProofEvidenceRecord[] }> {
  return [...results].sort((left, right) =>
    proofRank(right.result) - proofRank(left.result) ||
    right.proposalScore - left.proposalScore ||
    right.result.certifiedEvidenceIds.length - left.result.certifiedEvidenceIds.length ||
    left.claim.id.localeCompare(right.claim.id)
  );
}

function proofRank(result: SemanticProofResult): number {
  if (result.verdict === "contradicted") return 60;
  if (result.verdict === "certified") return 50;
  if (result.verdict === "ambiguous") return 40;
  if (result.verdict === "source_bound_only") return 30;
  if (result.verdict === "unsupported_prior_only") return 20;
  return 10;
}

function structuredClaimProposalScore(requestClaim: Claim, proofClaim: ProofClaim, records: readonly ProofEvidenceRecord[], hasher: Hasher): number {
  const requestFeatures = requestClaim.features.length ? requestClaim.features : featureSet(requestClaim.text, 128);
  const claimFeatures = proofClaimFeatures(proofClaim, hasher);
  const evidenceFeatures = records.flatMap(record => proofRecordFeatures(record, hasher)).slice(0, 128);
  const featureScore = jaccard(requestFeatures, [...claimFeatures, ...evidenceFeatures]);
  const numericScore = proofClaim.quantity && requestContainsNumber(requestClaim.text, proofClaim.quantity.value) ? 0.25 : 0;
  const dateScore = proofClaim.dateTime && requestClaim.text.includes(proofClaim.dateTime.value) ? 0.25 : 0;
  return Math.min(1, featureScore + numericScore + dateScore);
}

function proofClaimFeatures(claim: ProofClaim, hasher: Hasher): string[] {
  void hasher;
  return [
    claim.subject.id,
    claim.subject.kindId,
    claim.subject.surface,
    claim.relationId,
    claim.object.id,
    claim.object.kindId,
    claim.object.surface,
    claim.quantity ? String(claim.quantity.value) : undefined,
    claim.quantity?.unitId,
    claim.dateTime?.value,
    claim.polarityId,
    claim.modalityId
  ].flatMap(value => value ? featureSet(value, 32).slice(0, 12) : []);
}

function proofRecordFeatures(record: ProofEvidenceRecord, hasher: Hasher): string[] {
  void hasher;
  return [
    record.subject.id,
    record.subject.kindId,
    record.subject.surface,
    record.relationId,
    record.object.id,
    record.object.kindId,
    record.object.surface,
    record.quantity ? String(record.quantity.value) : undefined,
    record.quantity?.unitId,
    record.dateTime?.value,
    record.polarityId,
    record.modalityId
  ].flatMap(value => value ? featureSet(value, 32).slice(0, 12) : []);
}

function dedupeProofClaims(claims: readonly ProofClaim[]): ProofClaim[] {
  const seen = new Map<string, ProofClaim>();
  for (const claim of claims) if (!seen.has(claim.id)) seen.set(claim.id, claim);
  return [...seen.values()];
}

function dedupeProofEvidence(records: readonly ProofEvidenceRecord[]): ProofEvidenceRecord[] {
  const seen = new Map<string, ProofEvidenceRecord>();
  for (const record of records) if (!seen.has(record.id)) seen.set(record.id, record);
  return [...seen.values()];
}

function revalidateCallerProofEvidence(
  records: readonly ProofEvidenceRecord[],
  evidence: readonly EvidenceSpan[],
  claim: ProofClaim,
  sourceDerivedEvidence: readonly ProofEvidenceRecord[]
): ProofEvidenceRecord[] {
  const evidenceById = new Map(evidence.map(span => [String(span.id), span]));
  return records.map(record => {
    const span = record.evidenceSpanId ? evidenceById.get(String(record.evidenceSpanId)) : undefined;
    const boundary = span ? evidenceProofBoundary(span) : undefined;
    const claimMatches = proofRecordMatchesClaim(record, claim);
    const sourceRecord = span && sourceDerivedEvidence.find(candidate =>
      candidate.evidenceSpanId === String(span.id)
      && candidate.forceClass === "direct_evidence"
      && proofRecordMatchesClaim(candidate, claim));
    // The caller cannot mint a binding or upgrade a source assertion. The
    // adapter's source-derived records are the only path that can restore a
    // claim-scoped assertion after lineage corroboration.
    if (!span || !boundary?.certifiesFactualProof || !claimMatches || !sourceRecord) {
      return {
        ...record,
        forceClass: "unknown_prior" as const,
        sourceVersionId: undefined,
        evidenceSpanId: undefined
      };
    }
    return {
      ...sourceRecord,
      // Keep the adapter identity; a caller-controlled record id is another
      // provenance field and must not create a second witness for one span.
      id: sourceRecord.id,
      text: record.text ?? sourceRecord.text
    };
  });
}

function proofRecordMatchesClaim(record: ProofEvidenceRecord, claim: ProofClaim): boolean {
  return proofAtomMatchesClaim(record.subject, claim.subject)
    && record.relationId === claim.relationId
    && proofAtomMatchesClaim(record.object, claim.object)
    && proofScalarMatches(record.quantity, claim.quantity)
    && proofDateTimeMatches(record.dateTime, claim.dateTime)
    && (record.polarityId ?? "polarity.positive") === (claim.polarityId ?? "polarity.positive")
    && (record.modalityId ?? "modality.asserted") === (claim.modalityId ?? "modality.asserted");
}

function proofAtomMatchesClaim(record: ProofClaim["subject"], claim: ProofClaim["subject"]): boolean {
  return Boolean(record.id && claim.id && record.id === claim.id)
    && Boolean(record.kindId && claim.kindId && record.kindId === claim.kindId)
    && (record.roleId ?? "") === (claim.roleId ?? "");
}

function proofScalarMatches(record: ProofClaim["quantity"], claim: ProofClaim["quantity"]): boolean {
  if (!record || !claim) return !record && !claim;
  return record.value === claim.value
    && (record.unitId ?? "") === (claim.unitId ?? "")
    && (record.tolerance ?? 0) === (claim.tolerance ?? 0);
}

function proofDateTimeMatches(record: ProofClaim["dateTime"], claim: ProofClaim["dateTime"]): boolean {
  if (!record || !claim) return !record && !claim;
  return record.value === claim.value && (record.precisionId ?? "") === (claim.precisionId ?? "");
}

function jaccard(left: readonly string[], right: readonly string[]): number {
  const a = new Set(left);
  const b = new Set(right);
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection++;
  return intersection / Math.max(1, a.size + b.size - intersection);
}

function requestContainsNumber(text: string, value: number): boolean {
  const needle = String(value);
  return text.includes(needle);
}

// Real support without the stricter typed-observation proof gate is still
// real support -- honestly labeled one tier below full certification
// (source_bound_only, not certified) rather than forced down to
// insufficient_evidence. Only a genuinely undetermined/unknown verdict (no
// real signal either way) keeps the insufficient_evidence label.
function truthStateFromSemanticVerdict(verdict: SemanticEntailmentResult["semanticVerdict"]): TruthState {
  if (verdict === "entailed") return "truth.source_bound_only";
  if (verdict === "contradicted") return "truth.contradicted";
  return "truth.insufficient_evidence";
}

function verdictWithProofGate(current: SemanticEntailmentResult["semanticVerdict"], gate: SemanticProofResult | undefined, posture: ProofPosture = "generative"): SemanticEntailmentResult["semanticVerdict"] {
  if (!gate) return current;
  if (gate.verdict === "certified") return "entailed";
  if (gate.verdict === "contradicted") return "contradicted";
  // Certification-failure verdicts demote the obligations verdict only in
  // the grounded posture. In the generative posture the obligations
  // verdict stands on its merits and the gate verdict rides in the
  // proof scores as provenance.
  if (posture === "grounded" && (gate.verdict === "insufficient_evidence" || gate.verdict === "unsupported_prior_only" || gate.verdict === "source_bound_only" || gate.verdict === "ambiguous")) return "underdetermined";
  return current;
}

function proofGateSupport(gate: SemanticProofResult | undefined, support: number, posture: ProofPosture = "generative"): number {
  if (!gate) return support;
  if (gate.verdict === "certified") return Math.max(support, 0.86);
  if (gate.verdict === "contradicted") return Math.min(support, 0.18);
  // Support caps for certification-failure verdicts are grounded-only,
  // for the same reason as the verdict demotion above.
  if (posture !== "grounded") return support;
  if (gate.verdict === "source_bound_only" || gate.verdict === "unsupported_prior_only") return Math.min(support, 0.28);
  if (gate.verdict === "ambiguous") return Math.min(support, 0.48);
  return Math.min(support, 0.34);
}

function proofGateBoundaries(gate: SemanticProofResult | undefined): string[] {
  if (!gate) return [];
  return [
    `semantic-proof-engine:${gate.verdict}`,
    ...gate.rejectedEvidence.slice(0, 12).map(item => `semantic-proof-engine.rejected:${item.reason}`),
    ...gate.contradictions.slice(0, 12).map(item => `semantic-proof-engine.contradiction:${item.kind}:${item.reason}`)
  ];
}

function certifiedGateEvidenceSpanIds(gate: SemanticProofResult | undefined): Set<string> | undefined {
  if (!gate || gate.verdict !== "certified") return undefined;
  const out = new Set(gate.certifiedEvidenceIds);
  const certified = new Set(gate.certifiedEvidenceIds);
  const bindings = unknownArray((gate.trace as Record<string, unknown>).structuredEvidenceBindings);
  for (const item of bindings) {
    const record = unknownRecord(item);
    const recordId = stringUnknown(record?.recordId);
    const evidenceSpanId = stringUnknown(record?.evidenceSpanId);
    if (recordId && evidenceSpanId && certified.has(recordId)) out.add(evidenceSpanId);
  }
  return out;
}

function withStructuredEvidenceBindings(result: SemanticProofResult, evidence: readonly ProofEvidenceRecord[], claim: ProofClaim, proposalScore: number): SemanticProofResult {
  return {
    ...result,
    trace: {
      ...result.trace,
      proofPath: "structured_runtime",
      structuredClaimId: claim.id,
      structuredProposalScore: proposalScore,
      structuredEvidenceBindings: evidence.map(record => ({
        recordId: record.id,
        evidenceSpanId: record.evidenceSpanId,
        sourceVersionId: record.sourceVersionId,
        forceClass: record.forceClass
      }))
    }
  };
}

function proofForceClassFromBoundary(value: string): ProofForceClass {
  if (value === "direct_evidence" || value === "profile_excerpt_evidence" || value === "learned_language_prior" || value === "learned_concept_prior" || value === "learned_program_prior" || value === "unknown_prior") return value;
  return "unknown_prior";
}

function unknownRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function unknownArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringUnknown(value: unknown): string | undefined {
  return typeof value === "string" && value.length ? value : undefined;
}

function normalizedText(text: string): string {
  return symbolizeData(text).join(" ");
}

function normalizedContentText(text: string): string {
  return symbolizeData(text)
    .flatMap(symbol => symbol.match(/[\p{Letter}\p{Number}\p{Mark}]+/gu) ?? [])
    .join(" ");
}

function textIdentity(text: string, hasher: Hasher): string {
  return `proof.text.${hasher.digestHex(text).slice(0, 32)}`;
}

function claimFrom(text: string, idFactory: IdFactory): Claim {
  const normalized = symbolizeData(text).join(" ");
  const features = featureSet(text, 512);
  const polarity = polarityFromSurface(text, symbolizeData(text));
  return { id: idFactory.claimId({ normalized, polarity, features: features.slice(0, 96) }), text, normalized, features, polarity };
}
