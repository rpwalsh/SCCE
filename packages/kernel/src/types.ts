// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
export type Brand<T, Name extends string> = T & { readonly __brand: Name };

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type EpisodeId = Brand<string, "EpisodeId">;
export type EventId = Brand<string, "EventId">;
export type EventTypeId = Brand<string, "EventTypeId">;
export type SourceId = Brand<string, "SourceId">;
export type SourceVersionId = Brand<string, "SourceVersionId">;
export type EvidenceId = Brand<string, "EvidenceId">;
export type ChunkId = Brand<string, "ChunkId">;
export type ContentHash = Brand<string, "ContentHash">;
export type FileContentId = Brand<string, "FileContentId">;
export type RawSpanId = Brand<string, "RawSpanId">;
export type ArtifactContentId = Brand<string, "ArtifactContentId">;
export type ToolOutputContentId = Brand<string, "ToolOutputContentId">;
export type TranscriptVersionId = Brand<string, "TranscriptVersionId">;
export type NodeId = Brand<string, "NodeId">;
export type EdgeId = Brand<string, "EdgeId">;
export type HyperedgeId = Brand<string, "HyperedgeId">;
export type RelationId = Brand<string, "RelationId">;
export type DimensionId = Brand<string, "DimensionId">;
export type PatternId = Brand<string, "PatternId">;
export type ShapeId = Brand<string, "ShapeId">;
export type ClaimId = Brand<string, "ClaimId">;
export type ProofId = Brand<string, "ProofId">;
export type ConstructId = Brand<string, "ConstructId">;
export type ValidationId = Brand<string, "ValidationId">;
export type EmissionId = Brand<string, "EmissionId">;
export type ArtifactId = Brand<string, "ArtifactId">;
export type RunId = Brand<string, "RunId">;
export type CapabilityCallId = Brand<string, "CapabilityCallId">;
export type ForecastStateId = Brand<string, "ForecastStateId">;
export type ForecastEnvelopeId = Brand<string, "ForecastEnvelopeId">;

export type EpistemicForce = "proved" | "observed" | "inferred" | "conjectured" | "invented" | "unknown";
export type RequestedAuthority = "factual" | "reasoned" | "creative" | "translation" | "program" | "action";
export type TruthState =
  | "truth.certified"
  | "truth.contradicted"
  | "truth.source_bound_only"
  | "truth.unsupported_prior_only"
  | "truth.insufficient_evidence"
  | "truth.ambiguous";
export type AssistantForceClass =
  | "certified_fact"
  | "source_grounded_answer"
  | "learned_corpus_answer"
  | "reasoned_answer"
  | "translation_answer"
  | "creative_answer"
  | "action_result"
  | "verified_artifact"
  | "conjecture"
  /** The sources were read, they disagree, and each is reported rather than one of them being asserted. */
  | "source_conflict_reported"
  /** The premise was checked against evidence and refuted; the answer denies it. Not a lack of support. */
  | "premise_contradicted"
  | "realization_unavailable"
  | "insufficient_support";

export interface Clock {
  now(): number;
}

export type InformationExportClass =
  | "public"
  | "internal"
  | "confidential"
  | "restricted";

export type InformationMergePolicy = "isolated" | "same_owner" | "explicit";

export interface InformationLabel {
  tenantId: string;
  principals: string[];
  compartments: string[];
  exportClass: InformationExportClass;
  mergePolicy: InformationMergePolicy;
}

export interface InformationAccessContext {
  tenantId: string;
  principalId: string;
  compartments: string[];
  maximumExportClass: InformationExportClass;
  explicitMergeAuthority?: boolean;
}

export interface Hasher {
  digestHex(input: string | Uint8Array): string;
  /** Optional incremental hashing of the exact concatenated bytes. */
  digestChunks?(chunks: Iterable<Uint8Array>): string;
}

export interface ScceEvent {
  id: EventId;
  episodeId: EpisodeId;
  typeId: EventTypeId;
  t: number;
  payload: JsonValue;
  parents: EventId[];
  hash: string;
}

export const EVENT_TYPES = [
  "OwnerAsked",
  "UserCorrected",
  "SourceObserved",
  "SourceVersionObserved",
  "SourceQuarantined",
  "SourcePromoted",
  "GraphUpdated",
  "LanguagePatternLearned",
  "SymbolPatternLearned",
  "SegmentationSpacingObserved",
  "TaskNodeCompleted",
  "TaskReplanned",
  "CorrectionConflictDetected",
  "FieldSeeded",
  "FieldActivated",
  "FieldPropagated",
  "PPFComputed",
  "CausalGraphDiscovered",
  "SemanticEntailmentChecked",
  "EvidenceLinked",
  "CandidateGenerated",
  "CandidateRejected",
  "CandidateSelected",
  "MouthSpoken",
  "CorrectionApplied",
  "ConstructGraphBuilt",
  "ValidationGraphBuilt",
  "EmissionGraphBuilt",
  "CapabilityPlanned",
  "CapabilityInvoked",
  "CapabilitySucceeded",
  "CapabilityFailed",
  "ActionPrepared",
  "ActionCommitted",
  "ActionRolledBack",
  "ProgramGraphBuilt",
  "FileGraphBuilt",
  "SourceEmitted",
  "BuildExecuted",
  "ProgramRepaired",
  "TestExecuted",
  "ExecutiveCapabilityDispatched",
  "CounterfactualSimulated",
  "CausalEffectIdentified",
  "CausalIdentificationRejected",
  "InducedLanguageModelPersisted",
  "ForecastComputed",
  "LearningNeedDetected",
  "LearningPlanBuilt",
  "LearningPromoted",
  "SelfModelProjected",
  "FailureObserved",
  "EpisodeClosed",
  "EpisodeConsolidated",
  "SemanticClaimsConsolidated",
  "ProceduralSkillCompiled",
  "ProceduralSkillExecuted"
] as const;

export type KnownEventType = (typeof EVENT_TYPES)[number];

export interface SourceRedactionInterval {
  originalCharStart: number;
  originalCharEnd: number;
  originalByteStart: number;
  originalByteEnd: number;
  derivativeCharStart: number;
  derivativeCharEnd: number;
  derivativeByteStart: number;
  derivativeByteEnd: number;
  replacement: string;
}

export interface SourceVersionDerivation {
  kind: "redacted-text" | "extracted-text";
  transformId: string;
  derivedFromSourceVersionId: SourceVersionId;
  originalCoordinateSpace: "source-bytes" | "extracted-text-utf8";
  redactionMap: SourceRedactionInterval[];
}

export interface SourceTrust {
  [key: string]: JsonValue;
  identity: number;
  integrity: number;
  parserReliability: number;
  directness: number;
  authority: number;
  freshness: number;
  independenceGroup: string;
  accessScope: string;
  licenseStatus: string;
}

export interface SourceVersion {
  sourceId: SourceId;
  sourceVersionId: SourceVersionId;
  namespace: string;
  canonicalUri: string;
  contentHash: ContentHash;
  mediaType: string;
  observedAt: number;
  byteLength: number;
  sourceTrust: SourceTrust;
  metadata: JsonValue;
  role?: "original" | "evidence-derivative";
  derivation?: SourceVersionDerivation;
  informationLabel?: InformationLabel;
}

export interface EvidenceSpan {
  id: EvidenceId;
  sourceId: SourceId;
  sourceVersionId: SourceVersionId;
  chunkId: ChunkId;
  contentHash: ContentHash;
  mediaType: string;
  byteStart: number;
  byteEnd: number;
  charStart: number;
  charEnd: number;
  /**
   * The exact source bytes this span identifies, decoded as UTF-8.
   * IDENTITY INVARIANT: `text` MUST always be the source's own bytes over
   * [byteStart, byteEnd), and `contentHash` MUST be the hash of exactly
   * those bytes. Nothing may narrow, re-join, reorder, or truncate `text`
   * without recomputing every one of those fields -- a span whose `text`
   * no longer reconstructs from its own byte range is unciteable, and
   * silently breaks every provenance consumer downstream. Retrieval-time
   * narrowing goes in `retrievalWindow` instead.
   */
  text: string;
  textPreview: string;
  /**
   * Optional, non-identity-bearing: a bounded, possibly re-joined and
   * non-contiguous view of `text` selected for relevance during retrieval
   * and answer-sentence scoring. Deliberately NOT a citable surface --
   * it carries no byte range and is never hashed. Read it through
   * `evidenceRetrievalSurface`/`evidenceWindowText`, never in place of
   * `text` when provenance matters.
   */
  retrievalWindow?: string;
  languageHints: JsonValue;
  scriptHints: JsonValue;
  trustVector: JsonValue;
  provenance: JsonValue;
  features: string[];
  status: "quarantined" | "promoted";
  alpha: number;
  observedAt: number;
  /** Title, identity and source kind resolved once at the read boundary; absent only for spans built in memory. */
  sourceIdentity?: EvidenceSourceIdentity;
  informationLabel?: InformationLabel;
}

export interface EvidenceSourceIdentity {
  readonly title: string;
  readonly identity: string;
  readonly sourceKind: string;
}

export interface GraphNode {
  id: NodeId;
  typeId: DimensionId;
  representation: JsonValue;
  alpha: number;
  evidenceIds: EvidenceId[];
  features: string[];
  createdAt: number;
  updatedAt: number;
  metadata: JsonValue;
  informationLabel?: InformationLabel;
}

export type GraphTemporalScope =
  | { status: "known"; validFrom: number; validTo?: number; provenance?: JsonValue }
  | { status: "unknown"; uncertainty: number; provenance?: JsonValue }
  | { status: "atemporal"; provenance?: JsonValue }
  /** Read compatibility only; production compilation audits reject this shape. */
  | { status?: undefined; validFrom: number; validTo?: number };

export interface GraphEdge {
  id: EdgeId;
  source: NodeId;
  target: NodeId;
  relationId: RelationId;
  alpha: number;
  weight: number;
  temporalScope: GraphTemporalScope;
  evidenceIds: EvidenceId[];
  createdAt: number;
  updatedAt: number;
  metadata: JsonValue;
  informationLabel?: InformationLabel;
}

export interface Hyperedge {
  schema: "scce.hyperedge.v2";
  id: HyperedgeId;
  relationId: RelationId;
  participantPorts: Array<{
    portId: string;
    roleId: string;
    nodeId: NodeId | null;
    valueKind: string;
    realization: "observed" | "omitted";
    evidenceIds: EvidenceId[];
  }>;
  /** Derived retrieval index over observed participant ports, never role semantics. */
  memberNodeIds: NodeId[];
  qualifiers: JsonValue;
  modality: JsonValue;
  evidenceIds: EvidenceId[];
  weightVector: JsonValue;
  temporalScope: JsonValue;
  provenanceRefs: string[];
  createdAt: number;
  updatedAt: number;
  informationLabel?: InformationLabel;
}

export interface GraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
  hyperedges: Hyperedge[];
}

export interface GraphSlice extends GraphSnapshot {
  bounded: true;
  query: GraphSliceQuery;
}

export interface GraphSliceQuery {
  seedNodeIds?: NodeId[];
  evidenceIds?: EvidenceId[];
  features?: string[];
  topicTerms?: string[];
  nodeTypes?: string[];
  radius?: number;
  limitNodes?: number;
  limitEdges?: number;
  allowLatestFallback?: boolean;
  /** Skip nodes whose stored representation exceeds this many bytes; for warm-up slices, not targeted lookups. */
  maxRepresentationBytes?: number;
  /** Restrict the slice to graph objects carrying the requested evidence IDs.
   *  This keeps source-anchored factual turns from expanding a corpus-wide
   *  neighbourhood before proof has selected a route. */
  evidenceBoundOnly?: boolean;
}

export interface TemporalGraphQuery extends GraphSliceQuery {
  at?: number;
  since?: number;
  until?: number;
}

export interface TemporalGraph extends GraphSlice {
  temporalQuery: TemporalGraphQuery;
}

export interface AlphaFactors {
  compatibility: number;
  provenance: number;
  temporalFit: number;
  modalityAgreement: number;
  recurrence: number;
  utility: number;
  contradictionPenalty: number;
}

export type AlphaRelationState = "sketch" | "virtual" | "visible" | "bonded" | "structural";

export interface AlphaRelation {
  id: string;
  source: string;
  target: string;
  relationId: string;
  factors: AlphaFactors;
  strength: number;
  state: AlphaRelationState;
  visible: boolean;
  bonded: boolean;
  evidenceIds: EvidenceId[];
}

export interface MatrixSnapshot {
  nodes: string[];
  values: number[][];
}

export interface AlphaNormalizationDiagnostics {
  schema: "scce.alpha_normalization.v1";
  mode: "empirical_quantiles" | "configured" | "degenerate_sample" | "empty_sample";
  method: "hyndman_fan_type_7" | "configured_legacy_threshold_transform" | "degenerate_anchor_interpolation" | "neutral_empty_sample_fallback";
  configuredAlpha: number | null;
  quantileProbabilities: readonly [number, number, number, number] | null;
  sample: {
    count: number;
    uniqueCount: number;
    minimum: number | null;
    median: number | null;
    maximum: number | null;
  };
}

export interface AlphaTrace {
  alpha: number;
  thresholds: { virtual: number; visible: number; bonded: number; structural: number };
  /** Present on traces produced by the runtime; optional for persisted v0 traces. */
  normalization?: AlphaNormalizationDiagnostics;
  relations: AlphaRelation[];
  adjacency: MatrixSnapshot;
  laplacian: MatrixSnapshot;
  normalizedLaplacian: MatrixSnapshot;
  surfaces: {
    pressure: number;
    drift: number;
    contradiction: number;
    bond: number;
    risk: number;
    actionability: number;
  };
  contradictionMass: number;
  bondedLeakage: number;
}

export interface FieldState {
  requestFeatures: string[];
  seeds: Array<{ nodeId: NodeId; feature: string; weight: number }>;
  active: Array<{ nodeId: NodeId; activation: number }>;
  ppf: Array<{ nodeId: NodeId; mass: number }>;
  ppfDiagnostics?: JsonValue;
  alphaTrace: AlphaTrace;
  greenPotential?: JsonValue;
  causalMass: Array<{ nodeId: NodeId; mass: number; reason: string }>;
  /** Second activation channel: mass reaching a node through temporally conflicting edges, kept separate from support. */
  contradictionMass?: Array<{ nodeId: NodeId; mass: number; reserved: boolean }>;
}

export interface Claim {
  id: ClaimId;
  text: string;
  normalized: string;
  features: string[];
  polarity: number;
}

export type SemanticEntailmentVerdict = "entailed" | "contradicted" | "unknown" | "underdetermined";
export type SemanticObligationKind = "entity" | "predicate" | "role" | "quantity" | "temporal" | "symbol" | "negation" | "source_version" | "transform";
export type SemanticObligationStatus = "satisfied" | "contradicted" | "missing" | "underdetermined";

export interface SemanticObligationRecord {
  id: string;
  kind: SemanticObligationKind;
  status: SemanticObligationStatus;
  claimText: string;
  evidenceIds: EvidenceId[];
  sourceVersionIds: SourceVersionId[];
  support: number;
  contradiction: number;
  required: boolean;
  reason: string;
  metadata: JsonValue;
}

export interface SemanticEntailmentScores {
  structuralCoverage: number;
  roleCoverage: number;
  relationCompatibility: number;
  transformationSupport: number;
  causalMass: number;
  faithfulnessLCB: number;
  contradiction: number;
  stability: number;
}

export interface SemanticProofMapping {
  id: string;
  obligationId: string;
  kind: SemanticObligationKind;
  status: SemanticObligationStatus;
  claimText: string;
  relation: "exact" | "constraint" | "role_path" | "transform" | "candidate" | "missing";
  evidenceIds: EvidenceId[];
  sourceVersionIds: SourceVersionId[];
  support: number;
  contradiction: number;
  audit: JsonValue;
}

export interface SemanticTransformTrace {
  id: string;
  transformKind: "identity" | "constraint_preservation" | "role_path" | "supported_paraphrase" | "unresolved";
  source: string;
  target?: string;
  registered: boolean;
  support: number;
  evidenceIds: EvidenceId[];
  sourceVersionIds: SourceVersionId[];
  audit: JsonValue;
}

export interface SemanticCounterexampleTrace {
  id: string;
  kind: SemanticObligationKind | "alpha_contradiction";
  claimText: string;
  evidenceIds: EvidenceId[];
  sourceVersionIds: SourceVersionId[];
  contradiction: number;
  reason: string;
  audit: JsonValue;
}

export interface SemanticMissingObligationTrace {
  id: string;
  obligationId: string;
  kind: SemanticObligationKind;
  claimText: string;
  required: boolean;
  reason: string;
  evidenceIds: EvidenceId[];
  sourceVersionIds: SourceVersionId[];
  audit: JsonValue;
}

export interface SemanticEntailmentConfidence {
  verdict: SemanticEntailmentVerdict;
  support: number;
  contradiction: number;
  faithfulnessLcb: number;
  supportingEvidence: number;
  sourceVersions: string[];
  structuralCoverage: number;
  roleCoverage: number;
  relationCompatibility: number;
  transformationSupport: number;
  causalMass: number;
  stability: number;
  satisfiedObligations: number;
  requiredObligations: number;
}

export interface ProofGraphNode {
  id: string;
  kind: "claim" | "evidence" | "transform" | "field" | "contradiction" | "boundary" | "obligation" | "mapping" | "counterexample";
  label: string;
  metadata: JsonValue;
}

export interface ProofGraphEdge {
  source: string;
  target: string;
  relation: "supports" | "contradicts" | "transforms" | "activates" | "bounds" | "screens" | "requires" | "satisfies" | "missing" | "maps_to";
  weight: number;
  evidenceIds: EvidenceId[];
}

export interface SemanticProof {
  id: ProofId;
  claimId: ClaimId;
  verdict: EpistemicForce;
  confidence: JsonValue;
  proofGraph: { nodes: ProofGraphNode[]; edges: ProofGraphEdge[] };
  evidenceIds: EvidenceId[];
  transformIds: string[];
  scores: JsonValue;
  validatorVersion: string;
  createdAt: number;
}

/** Which of the four distinct states a calibration request landed in. `unmeasured_*` are not measurements. */
export type CalibrationMeasurementState =
  | "measured"
  | "unmeasured_no_model"
  | "unmeasured_task_class"
  | "unmeasured_score_region";

export interface SemanticEntailmentResult {
  claim: Claim;
  verdict: SemanticEntailmentVerdict;
  semanticVerdict: SemanticEntailmentVerdict;
  truthState?: TruthState;
  force: EpistemicForce;
  support: number;
  contradiction: number;
  /** Set by the calibrating entailment path only; absent means no calibration was attempted for this result. */
  supportMeasurement?: CalibrationMeasurementState;
  contradictionMeasurement?: CalibrationMeasurementState;
  rawSupport?: number;
  rawContradiction?: number;
  faithfulnessLcb: number;
  confidence: SemanticEntailmentConfidence;
  sourceAssessment?: SourceEvidenceAssessment;
  scores: SemanticEntailmentScores;
  obligations: SemanticObligationRecord[];
  mappings: SemanticProofMapping[];
  transforms: SemanticTransformTrace[];
  counterexamples: SemanticCounterexampleTrace[];
  missing: SemanticMissingObligationTrace[];
  proof: SemanticProof;
  evidenceIds: EvidenceId[];
  boundaries: string[];
}

export interface FileArtifact {
  artifactId: ArtifactId;
  path: string;
  mediaType: string;
  content: string;
  contentHash: ContentHash;
  role: "source" | "test" | "config" | "doc";
}

export interface ProgramGraph {
  id: string;
  language: string;
  packageManager: string;
  entrypoint: string;
  nodes: Array<{ id: string; kind: string; label: string; metadata: JsonValue }>;
  edges: Array<{ source: string; target: string; relation: string; weight: number }>;
  files: FileArtifact[];
  build: { command: string; args: string[]; cwd: string };
  test: { command: string; args: string[]; cwd: string };
  hydration?: ProgramHydrationContract;
  /** Plan items 158-159: the real task-decomposition DAG built from this program's own blueprint operations (see code-learning.ts's taskDecompositionForBlueprintOperations). */
  taskDecomposition?: JsonValue;
}

/** Typed observation of the graph-bound test invocation. */
export interface ProgramTestExecutionReceipt {
  command: string;
  args: string[];
  cwd: string;
  status: "executed" | "skipped";
}

export interface ProgramConstructIntent {
  nativeDeclarations?: import("./program-native-abi.js").ProgramNativeCallableAbi[];
  artifactKindIds: string[];
  capabilityIds: string[];
  languageId?: string;
  runtimeTargetId?: string;
  packageManagerId?: string;
  entrypointPath?: string;
  /** Owner-declared ports require lowering; names alone never license behavior or proof. */
  declaredCallableIds?: readonly string[];
  requiredArtifactPaths?: readonly string[];
  inputMediaTypes?: string[];
  outputMediaTypes?: string[];
  constraints?: string[];
  provenanceEvidenceIds?: string[];
  /** Owner-authoritative executable examples projected once from explicit code structure. */
  behaviorRequirements?: ProgramBehaviorRequirement[];
  /** Ordered owner-authoritative state traces projected from explicit call/result structure. */
  statefulBehaviorRequirements?: ProgramStatefulBehaviorRequirement[];
  /** Internal hypothesis state; owner requirements do not select their own implementation. */
  behaviorImplementationPhase?: "probe" | "selected";
  /** Bounded hypotheses produced after an observed executable failure. */
  behaviorTransformationCandidates?: import("./program-transformation-search.js").ProgramTransformationCandidate[];
  /** Hypotheses selected for realization after fitting the executable obligations. */
  selectedBehaviorTransformationIds?: string[];
  /** Bounded state-transition hypotheses produced only after executable failure. */
  statefulBehaviorTransformationCandidates?: import("./state-transition-search.js").StateTransitionCandidate[];
  /** The state-transition hypotheses selected for concrete realization. */
  selectedStatefulBehaviorTransformationIds?: string[];
  metadata?: JsonValue;
}

export interface ProgramBehaviorRequirement {
  readonly id: string;
  readonly requestHash: string;
  readonly callableId: string;
  readonly arguments: JsonValue[];
  readonly expectedResult: JsonValue;
  /** Held-out examples may verify a model but may not participate in fitting it. */
  readonly verificationRole: "fit" | "held_out";
  /** Exact source separator retained as an opaque observed relation surface. */
  readonly relationSurface: string;
  readonly sourceSpan: { readonly charStart: number; readonly charEnd: number };
  /** Exact persisted source-owned assertion identity when this came from an admitted repository contract. */
  readonly sourceContract?: {
    readonly projectClosure?: import("./source-owned-project-contract.js").SourceOwnedProjectContractClosure;
    readonly nativeAbi?: import("./program-native-abi.js").ProgramNativeCallableAbi;
    readonly nativeExpected?: import("./program-native-abi.js").ProgramNativeLiteral;
    readonly nativeArguments?: readonly import("./program-native-abi.js").ProgramNativeLiteral[];
    readonly nativeResultProjection?: "dereference";
    readonly targetSymbolId: string;
    readonly sourcePath: string;
    readonly sourceVersionId: string;
    readonly sourceHash: string;
    readonly testPath: string;
    readonly testSourceVersionId: string;
    readonly testHash: string;
    readonly inputSpan: { readonly start: number; readonly end: number; readonly textHash: string };
    readonly expectedSpan: { readonly start: number; readonly end: number; readonly textHash: string };
    readonly assertionSpan: { readonly start: number; readonly end: number; readonly textHash: string };
  };
}

/** A source-bound ordered behavior trace. Callable IDs retain source identity; their roles are inferred by search. */
export interface ProgramStatefulBehaviorRequirement {
  readonly id: string;
  readonly requestHash: string;
  readonly invocations: Array<{
    readonly callableId: string;
    readonly arguments: JsonValue[];
    readonly sourceSpan: { readonly charStart: number; readonly charEnd: number };
  }>;
  readonly sourceContract?: NonNullable<ProgramBehaviorRequirement["sourceContract"]> & {
    readonly invocations: ReadonlyArray<{
      readonly nativeAbi?: import("./program-native-abi.js").ProgramNativeCallableAbi;
      readonly nativeArguments?: readonly import("./program-native-abi.js").ProgramNativeLiteral[];
      readonly targetSymbolId: string;
      readonly targetName: string;
      readonly sourcePath: string;
      readonly sourceVersionId: string;
      readonly sourceHash: string;
      readonly inputSpan: { readonly start: number; readonly end: number; readonly textHash: string };
      readonly callSpan: { readonly start: number; readonly end: number; readonly textHash: string };
    }>;
  };
  readonly expectedResult: JsonValue;
  readonly verificationRole: "fit" | "held_out";
  readonly relationSurface: string;
  readonly sourceSpan: { readonly charStart: number; readonly charEnd: number };
}

export interface ProgramGraphRecord {
  programId: string;
  languageId: string;
  packageManagerId: string;
  entrypointPath: string;
  buildCommand: { command: string; args: string[]; cwd: string };
  testCommand: { command: string; args: string[]; cwd: string };
  nodeCount: number;
  edgeCount: number;
  fileCount: number;
  provenanceEvidenceIds: string[];
}

export interface ProgramFileRecord {
  programId: string;
  artifactId: ArtifactId;
  path: string;
  role: FileArtifact["role"];
  mediaType: string;
  contentHash: ContentHash;
  byteLength: number;
  imports: string[];
  exports: string[];
  symbols: string[];
  entrypoint: boolean;
  provenanceEvidenceIds: string[];
}

export interface ProgramSymbolRecord {
  programId: string;
  symbolId: string;
  filePath: string;
  symbolKind: string;
  exportKind: string;
  provenanceEvidenceIds: string[];
}

export interface ProgramDependencyRecord {
  programId: string;
  packageName: string;
  dependencyKind: string;
  importedBy: string[];
  evidenceIds: string[];
  missing: boolean;
  risk: number;
}

export interface ProgramValidationRecord {
  programId: string;
  validationId: string;
  command: { command: string; args: string[]; cwd: string };
  commandSource: string;
  expectedFiles: string[];
  staticChecks: string[];
  riskIds: string[];
  missingDependencies: string[];
  evidenceIds: string[];
}

export interface ArtifactEmissionRecord {
  programId: string;
  artifactId: ArtifactId;
  filePath: string;
  emissionKind: string;
  contentHash: ContentHash;
  sourcePlanId: string;
  provenanceEvidenceIds: string[];
}

export interface ProgramHydrationContract {
  schema: "scce.program.hydration.v1";
  /** Owner-authoritative requirements that license artifact origination without being factual evidence. */
  ownerRequirementIds?: string[];
  program: ProgramGraphRecord;
  files: ProgramFileRecord[];
  symbols: ProgramSymbolRecord[];
  dependencies: ProgramDependencyRecord[];
  validations: ProgramValidationRecord[];
  emissions: ArtifactEmissionRecord[];
  diagnostics: string[];
  valid: boolean;
}

export interface ConstructGraph {
  id: ConstructId;
  episodeId: EpisodeId;
  forceVector: JsonValue;
  nodes: Array<{ id: string; kind: string; label: string; metadata: JsonValue }>;
  edges: Array<{ source: string; target: string; relation: string; weight: number }>;
  program?: ProgramGraph;
  artifacts: FileArtifact[];
}

export interface ValidationGraph {
  id: ValidationId;
  constructId: ConstructId;
  checks: Array<{ id: string; status: "passed" | "failed" | "warning"; score: number; message: string; evidenceIds: EvidenceId[] }>;
  pca?: JsonValue;
  passed: boolean;
}

export interface EmissionGraph {
  id: EmissionId;
  constructId: ConstructId;
  answer: string;
  epistemicForce: EpistemicForce;
  assistantForce?: AssistantForceClass;
  /** Mouth outcome distinguishes truthful abstention from an eligible plan it could not realize. */
  realizationAvailability?: JsonValue;
  artifacts: FileArtifact[];
  evidenceIds: EvidenceId[];
  proofId: ProofId;
  pca?: JsonValue;
}

export interface Capability {
  id: string;
  label: string;
  kind: "filesystem" | "process" | "network" | "outlook" | "youtube" | "telephone";
  mutates: boolean;
  risk: number;
  requiresApproval: boolean;
  configured: boolean;
  metadata: JsonValue;
}

export interface CapabilityApprovalScope {
  episodeId: string;
  goalId: string;
  taskId: string;
  inputRef: string;
}

export interface CapabilityPlan {
  id: CapabilityCallId;
  episodeId: EpisodeId;
  capabilityId: string;
  phase: "read" | "prepare" | "commit";
  status: "planned" | "invoked" | "succeeded" | "failed" | "rolled_back";
  input: JsonValue;
  approvalScope?: CapabilityApprovalScope;
  result?: JsonValue;
  riskVector: JsonValue;
  permission: JsonValue;
  createdAt: number;
  completedAt?: number;
}

export interface BuildTestResult {
  build: { code: number | null; stdout: string; stderr: string; durationMs: number };
  test: { code: number | null; stdout: string; stderr: string; durationMs: number };
  /** The graph-bound test command that was actually attempted, or recorded as skipped after a build failure. */
  testExecutionReceipt?: ProgramTestExecutionReceipt;
  repairAttempted: boolean;
  repairApplied: boolean;
  passed: boolean;
  artifacts: FileArtifact[];
  /** Each attempt in order when more than one ran: the original and the repaired build. */
  attempts?: Array<{ build: BuildTestResult["build"]; test: BuildTestResult["test"]; artifacts: FileArtifact[] }>;
}

export interface ForecastState {
  id: ForecastStateId;
  episodeId?: EpisodeId;
  t: number;
  stateVector: number[];
  alphaSurface: AlphaTrace["surfaces"];
  spectrum: MatrixSnapshot;
}

export interface ForecastEnvelope {
  id: ForecastEnvelopeId;
  sourceStateId: ForecastStateId;
  horizon: number;
  mean: number[];
  covariance: number[][];
  interval: Array<{ mean: number; low: number; high: number }>;
  audit?: JsonValue;
  createdAt: number;
}

export interface LanguageProfile {
  pooledSourceBinding?: import("./pooled-language-profile-binding.js").PooledLanguageProfileOwnership;
  id: string;
  sourceVersionId: SourceVersionId;
  discoveredNames?: Array<{
    surface: string;
    evidenceRefs: string[];
    /** Source-metadata ownership; distinct from evidence proof. */
    sourceVersionRefs?: SourceVersionId[];
    confidence: number;
  }>;
  scripts: Array<{ script: string; mass: number }>;
  symbolShapes: Array<{ shape: string; count: number }>;
  charNgrams: Array<{ ngram: string; count: number }>;
  direction: "ltr" | "rtl" | "mixed" | "unknown";
  entropy: number;
  competenceVector?: LanguageCompetenceVector;
  createdAt: number;
  updatedAt?: number;
  kneserNey?: JsonValue;
  ngramProfile?: JsonValue;
  /** Provisional learned-artifact support used only for deterministic fallback routing. */
  artifactSupport?: number;
  informationLabel?: InformationLabel;
}

export interface SourceEvidenceAssessment {
  sourceFidelity: number;
  sourceAttribution: number;
  externalTruth: "supported" | "contradicted" | "unknown";
  causalSupport: "identified" | "not_identified" | "not_applicable";
  independentCorroboration: {
    status: "measured" | "not_measured";
    independentGroupCount: number | null;
  };
}

export interface LanguageCompetenceVector {
  scriptRecognition: number;
  segmentationQuality: number;
  lexicalCoverage: number;
  phraseFluency: number;
  syntacticCoverage: number;
  semanticFrameCoverage: number;
  translationAlignment: number;
  entailmentReliability: number;
  generationReliability: number;
  correctionStability: number;
  localizationReliability: number;
}

/**
 * Historical persisted shape. Despite the name, current records are weighted
 * feature-frequency sketches rather than fitted latent-variable concepts.
 * @deprecated Use WeightedFeatureSketch for newly produced records.
 */
export interface LatentConcept {
  id: string;
  features: string[];
  basis: number[];
  varianceShare: number;
}

/**
 * Bounded weighted feature-frequency sketch with a deterministic hash
 * projection. It is not a fitted latent-variable model or an eigenspace.
 */
export interface WeightedFeatureSketch extends LatentConcept {
  projection: number[];
  supportShare: number;
  projectionVariance: number;
  method: "weighted_feature_frequency_hash_projection.v1";
  /** @deprecated Persistence compatibility alias for projection. */
  basis: number[];
  /** @deprecated Persistence compatibility alias for supportShare; not explained variance. */
  varianceShare: number;
}

export interface ModelState {
  languageProfiles: LanguageProfile[];
  /** @deprecated Historical persistence key; values are WeightedFeatureSketch records. */
  latentConcepts: LatentConcept[];
  learnedProgramPatterns: JsonValue[];
  learningGoals: string[];
  trainingSteps: number;
  /** Online-calibrated turn requirement coefficients. Absent until the first turn has taught it something. */
  turnRequirementModel?: JsonValue;
}

export interface PolicyProfile {
  allowMutation: boolean;
  requireTwoPhaseCommit: boolean;
  dryRunByDefault: boolean;
  maxNetworkRequests: number;
  maxToolCalls: number;
  maxSpendCents: number;
  alphaRiskCeiling: number;
  encryptSecretsAtRest: boolean;
}

export interface FunctionalSelfState {
  currentGoals: string[];
  memoryState: { nodes: number; edges: number; evidence: number; sourceVersions: number; proofs: number };
  knownLimits: string[];
  uncertainty: number;
  capabilities: string[];
  activePolicies: string[];
  recentFailures: string[];
  commitments: string[];
  permissions: string[];
  learningGoals: string[];
  fcs: number;
  dci: number;
}

export type RuntimeScoreKind =
  | "feature"
  | "guard"
  | "fallback"
  | "estimator"
  | "calibrated_probability"
  | "algebraic_invariant"
  | "provisional_heuristic";

export interface RuntimeScoreTrace {
  id: string;
  kind: RuntimeScoreKind;
  value: number;
  range: readonly [number, number];
  meaning: string;
  inputs: readonly string[];
  provenance: readonly string[];
  calibrated: boolean;
  calibrationId?: string;
  failureModes: readonly string[];
}

export type RuntimeEvidenceForce = "direct" | "inferred" | "prior" | "analogy" | "conjecture" | "creative" | "unknown";
export type RuntimeCalibrationStatus = "calibrated" | "partial" | "uncalibrated";

export interface RuntimeTruthState {
  symbolicState?: TruthState;
  beliefLower: number;
  plausibilityUpper: number;
  supportMass: number;
  contradictionMass: number;
  uncertaintyMass: number;
  validityInterval: { start: number | null; end: number | null } | null;
  evidenceForce: RuntimeEvidenceForce;
  freshness: number;
  sourceDiversity: number;
}

export interface RuntimeAnswerBasis {
  schema: "scce.runtime.answer_basis.v1";
  basisClassId: string;
  certificationId: string;
  evidenceForce: RuntimeEvidenceForce;
  truthState?: TruthState;
  supportMass: number;
  contradictionMass: number;
  uncertaintyMass: number;
  sourceEvidenceCount: number;
  certifiesSourceClaim: boolean;
  fakeEvidenceForbidden: true;
  reasonIds: string[];
}

/** What a turn could not answer from: a typed id and the corpus-derived data it was measured over. */
export interface TurnLearningNeed {
  needId: string;
  subject: string;
  detail?: string;
}

/** A turn that emitted no speech, as typed data a surface can render. Never a reply string. */
export interface RuntimeWithheldSurface {
  schema: "scce.runtime.withheld_surface.v1";
  reasonId: string;
  basisReasonIds: string[];
  truthStateId?: string;
  evidenceCount: number;
  entailmentVerdict: string;
  epistemicForce: string;
  requestedAuthority?: string;
  unresolvedRequirementIds: string[];
  learningNeeds: TurnLearningNeed[];
  components: Array<{ id: string; status: string }>;
}

export interface RuntimeGuardFlags {
  requireEvidence: boolean;
  blockCertifiedFact: boolean;
  allowInference: boolean;
  allowCreative: boolean;
  exposeContradiction: boolean;
  sourceBacked: boolean;
  missingEvidence: boolean;
  contradictionPresent: boolean;
  preservationChecked: boolean;
  unsupportedContentBlocked: boolean;
}

export interface RuntimeCalibrationSummary {
  taskClass: string;
  rawScore: number;
  calibrationStatus: RuntimeCalibrationStatus;
  calibrationId?: string;
  reliabilityBucket?: string;
}

export type RetrievalRole =
  | "support"
  | "contradiction"
  | "definition"
  | "example"
  | "counterexample"
  | "source_context"
  | "code_symbol"
  | "test_evidence";

export interface RuntimeRetrievalRoleTrace {
  evidenceId?: EvidenceId;
  nodeId?: NodeId;
  role: RetrievalRole;
  score: number;
  /** The pre-calibration blend and its measurement state, so an observer of this id never records its output. */
  rawScore?: number;
  scoreMeasurement?: CalibrationMeasurementState;
  scoreTraces: RuntimeScoreTrace[];
  reason: string;
}

export interface TurnResult {
  episodeId: EpisodeId;
  answer: string;
  actionResults?: JsonValue;
  epistemicForce: EpistemicForce;
  assistantForce?: AssistantForceClass;
  /** Mouth outcome distinguishes truthful abstention from an eligible plan it could not realize. */
  realizationAvailability?: JsonValue;
  requestedAuthority?: RequestedAuthority;
  /** Opaque calibration class selected by the typed requirement/authority lane for this turn. */
  calibrationTaskClass?: string;
  requestedAuthorityDecision?: JsonValue;
  requirementField?: JsonValue;
  operatorActivations?: JsonValue;
  cognitiveProposals?: JsonValue;
  answerRevision?: JsonValue;
  /** Admitted context spans; emissionGraph.evidenceIds names the sources actually bound to the answer. */
  evidence: EvidenceSpan[];
  field: FieldState;
  entailment: SemanticEntailmentResult;
  constructGraph: ConstructGraph;
  validationGraph: ValidationGraph;
  emissionGraph: EmissionGraph;
  forecast: ForecastEnvelope;
  learningNeeds: TurnLearningNeed[];
  candidateField?: JsonValue;
  /** Candidate admitted by the judge before Mouth realization. */
  selectedCandidate?: JsonValue;
  /** Typed creative candidates actually offered to this turn's judge and the selected identity. */
  creativeContinuation?: JsonValue;
  judge?: JsonValue;
  /** Plan items 156-157: this turn's candidate hypotheses, task-scoped working memory -- the judge's rejected candidates abandoned, the selected one promoted with its full derivation. */
  workingMemory?: JsonValue;
  /** Plan items 217-218: a real long-horizon task-resumption snapshot combining this turn's own real task-decomposition graph (items 158-159) and working memory (items 156-157). Absent (not fabricated) for any turn with no real task decomposition (i.e. not code-shaped). */
  taskResumptionSnapshot?: JsonValue;
  /** Plan items 173-174: a real constraint-solver (Kahn's-algorithm topological sort) dispatch over this turn's own task-decomposition graph, whenever one exists -- a genuine valid execution order, or an honest "infeasible" report naming the real cycle, never a silently-wrong or arbitrary ordering. Absent for any turn with no real task decomposition. */
  taskSchedule?: JsonValue;
  /** Plan items 180-181: real replanning triggered by this turn's own build/test failure (a genuine meaningful observation), reusing every completed task-decomposition node whose own claims that failure doesn't touch rather than restarting the plan. Absent when this turn had no task decomposition or its build/test passed (or never ran). */
  taskReplanning?: JsonValue;
  /** Task nodes a passing build proved complete this turn, and the ones that could not be completed with the reason. */
  taskCompletion?: JsonValue;
  /** Plan items 219-220: the real, provenance-aware user-model store (metadata.userModelStore in, updated store out), with every real correction detected this turn recorded as a real explicit_instruction claim -- always present (an empty claim list when nothing was supplied or detected), never fabricated. */
  userModelStore?: JsonValue;
  /** How the stored claims were learned: explicit owner instructions counted apart from anything inferred. */
  userModelProvenance?: JsonValue;
  /** Plan item 211: this turn's own event history, consolidated into a bounded goal/context/actions/outcomes/corrections/lessons summary with every claim traceable back to a real event id. */
  episodeConsolidation?: JsonValue;
  /** Plan item 212 (read-back): past consolidated episodes (episodic-memory-consolidation.ts's retrieveRelevantEpisodes) whose request genuinely overlaps this turn's, ranked by real feature-overlap similarity -- never a fabricated match. Their lessons feed this turn's learningNeeds, genuinely influencing candidate generation and functional-cognition goal signals, not just reported here for show. Absent (not empty) when no past episode clears the similarity floor. */
  relevantPastEpisodes?: JsonValue;
  /** Plan items 213-214: this turn's construct:semantic_answer facts (if any), consolidated by subject + canonicalized value. Distinct claimed values for the same subject are preserved as a genuine disagreement (contradictory: true), never collapsed into false consensus. Absent (not empty) when the turn's winning candidate carries no semantic_answer construct. */
  semanticConsolidation?: JsonValue;
  /** Plan items 160/162: a checked reasoning-operators.ts comparisonOperator receipt proving the final selected cognitive proposals' relative order follows MMR's declared weights. Absent when fewer than two proposals were selected. */
  cognitiveProposalComparison?: JsonValue;
  /** Plan items 229-230: pragmatics-authorization-guard.ts applied to this turn's real caveat bindings, capability permissions, and dialogue-pragmatics preferences -- structurally proves presentation preference never suppressed a required disclosure or authorized a capability. */
  presentationGuard?: JsonValue;
  /** Plan items 169-170: real Allen-relation conflicts among this turn's graph edges (same source/target/relationId, genuinely overlapping bounded temporal scopes). */
  temporalConflicts?: JsonValue;
  /** Plan items 183-186, 189-190: issue-to-symbol localization plus affected-test prediction over repo files supplied via metadata.repoFiles. Absent (not empty) when no repo files were supplied -- never fabricated. */
  repoCognition?: JsonValue;
  /** Plan items 221-228: document-generation-session.ts's real combined completion gate (anti-copy + narrative consistency), run against a session supplied via metadata.documentGeneration. Absent when no document-generation request was supplied this turn -- never fabricated. */
  documentGeneration?: JsonValue;
  actionGraph?: JsonValue;
  selfState?: FunctionalSelfState;
  selfDistillation?: JsonValue;
  functionalConsciousness?: JsonValue;
  functionalCognition?: JsonValue;
  runtimeCoherence?: JsonValue;
  /** Bounded internal continuation state for a learn/hydrate/replan retry. */
  runtimeMotion?: JsonValue;
  discourseObject?: JsonValue;
  proofCarryingAnswer?: JsonValue;
  pface?: JsonValue;
  languageAcquisition?: JsonValue;
  translation?: JsonValue;
  mouth?: JsonValue;
  corrections?: JsonValue;
  brain?: JsonValue;
  learningLoop?: JsonValue;
  evaluationTrace?: JsonValue;
  /** The runtime's own verification of that trace: violations, bypassed components, and the condition's disabled set. */
  evaluationTraceVerification?: JsonValue;
  timing?: TurnTiming;
  buildTest?: BuildTestResult;
  scoreTraces: RuntimeScoreTrace[];
  calibrationStatus: RuntimeCalibrationStatus;
  calibration?: RuntimeCalibrationSummary;
  truthState: RuntimeTruthState;
  answerBasis?: RuntimeAnswerBasis;
  /** This turn's request-level communicative act classification, with the classifier's own status. */
  requestCommunicativeAct?: JsonValue;
  /** Present exactly when the turn emitted no speech: why, and what it could not resolve. */
  withheld?: RuntimeWithheldSurface;
  evidenceForce: RuntimeEvidenceForce;
  guardFlags: RuntimeGuardFlags;
  retrievalRoles?: RuntimeRetrievalRoleTrace[];
  events: ScceEvent[];
}

export interface TurnTiming {
  schema: "scce.turn_timing.v1";
  totalMs: number;
  seedMs?: number;
  graphSliceMs?: number;
  proofMs?: number;
  candidateMs?: number;
  planningMs?: number;
  mouthMs?: number;
  validationMs?: number;
  forecastMs?: number;
  maintenanceMs?: number;
  persistenceMode: "foreground" | "deferred";
  budgetsMs: {
    graphSlice: number;
    proof: number;
    mouth: number;
    total: number;
  };
  budgetExceeded: string[];
  /** Measured, not estimated: what this turn actually consumed. */
  resourceUsage?: {
    cpuUserMs: number;
    cpuSystemMs: number;
    peakResidentSetBytes: number;
    wallClockMs: number;
    diskBytesRead: number;
    diskBytesWritten: number;
  };
}

export interface SourceAdmissionContext {
  sourceClass:
    | "owner_local"
    | "trusted_corpus"
    | "connector_private"
    | "runtime_web"
    | "generated";
  intendedUse:
    | "direct_evidence"
    | "learned_prior"
    | "language_only"
    | "quarantine_only";
  /** review: held in quarantine until the owner confirms the material is truthful. */
  promotionAuthority: "automatic" | "training" | "owner" | "review";
}

/**
 * A source-preserving text projection produced by a bounded media adapter.
 * `bytes` must encode `text` exactly; the original source bytes remain the
 * `IngestInput.content` and receive their own durable source-version hash.
 */
export interface EvidenceDerivative {
  bytes: Uint8Array;
  text: string;
  kind: "redacted-text" | "extracted-text";
  transformId: string;
  originalCoordinateSpace: "source-bytes" | "extracted-text-utf8";
  redactionMap: SourceRedactionInterval[];
}

export interface IngestInput {
  path?: string;
  uri?: string;
  namespace?: string;
  content?: string | Uint8Array;
  evidenceDerivative?: EvidenceDerivative;
  mediaType?: string;
  metadata?: JsonValue;
  sourceAdmission: SourceAdmissionContext;
  sourceTrust: SourceTrust;
  informationLabel?: InformationLabel;
  /**
   * Explicit opt-in: compile capability demonstrations found in this source
   * into executable capability constructions. Default off -- ingesting a
   * document must never silently teach the runtime new actions it can take.
   * Only a caller who asked for exactly that sets this.
   */
  compileCapabilityDemonstrations?: boolean;
}

export interface IngestResult {
  episodeId: EpisodeId;
  files: number;
  sources: number;
  evidence: number;
  /** Bounded receipt of evidence admitted for live use by this ingest (at most 80 IDs). */
  promotedEvidenceIds?: EvidenceId[];
  graphNodes: number;
  graphEdges: number;
  graphHyperedges: number;
  languageProfiles: number;
  relationCandidates: number;
  promotedRelations: number;
  relationPromotionModelId: string;
  opaqueRoleModelId: string;
  roleSurfaceOrderModelId: string;
  typedObservations: Record<string, number>;
  observationRoutes: Record<string, number>;
  skipped: Array<{ path: string; reason: string }>;
  events: ScceEvent[];
}

export interface TrainInput {
  config: {
    learningGoals?: string[];
    programPatterns?: JsonValue[];
    promotion?: { minTrust?: number; namespaces?: string[] };
    policy?: Partial<PolicyProfile>;
    metadata?: JsonValue;
  };
}

export interface TrainResult {
  episodeId: EpisodeId;
  promotedEvidence: number;
  /** Honest name for the records produced by the feature-frequency learner. */
  featureSketches?: number;
  /** @deprecated Compatibility count; identical to featureSketches. */
  latentConcepts: number;
  languageProfiles: number;
  learningGoals: string[];
  events: ScceEvent[];
}

export type InspectionTarget =
  | "last"
  | "graph"
  | "ingestion"
  | "codebase"
  | "model"
  | "self"
  | "snapshot"
  | "proofs"
  | "brain"
  | "language"
  | "graph-priors"
  | "language-memory"
  | "localization"
  | "corrections"
  | "math-spine"
  | { kind: "episode"; episodeId: EpisodeId }
  | { kind: "brain-import"; importRunId: string }
  | { kind: "event"; eventId: EventId };

export interface InspectionResult {
  kind: string;
  value: JsonValue;
}

export interface EpisodeReplay {
  episodeId: EpisodeId;
  events: ScceEvent[];
  ledgerHash: string;
  selectedCandidate?: JsonValue;
  entailment?: JsonValue;
  constructGraph?: JsonValue;
  validationGraph?: JsonValue;
  emissionGraph?: JsonValue;
  mouth?: JsonValue;
  corrections?: JsonValue;
  finalOutput?: string;
}

export interface BenchmarkTask {
  id: string;
  input: string;
  caseType?:
    | "SmokeCase"
    | "FactualEvidenceCase"
    | "ContradictionCase"
    | "SemanticEntailmentCase"
    | "ReasoningCase"
    | "TranslationCase"
    | "ProgramArtifactCase"
    | "CodeEditingCase"
    | "LearningAcquisitionCase"
    | "LongFormNarrativeCase"
    | "MultiTurnCoherenceCase";
  criteria?: JsonValue;
  expectedEvidence?: string[];
  expectedArtifacts?: string[];
}

export interface BenchmarkInput {
  config?: { tasks?: BenchmarkTask[]; metadata?: JsonValue };
  tasks?: BenchmarkTask[];
}

export interface BenchmarkResult {
  runId: RunId;
  tasks: Array<{
    id: string;
    score: number;
    correctness: number;
    evidenceEntailment: number;
    toolSuccess: number;
    codeBuildTest: number;
    learningImprovement: number;
    multilingual: number;
    efficiency: number;
    auditability: number;
    notes: string[];
  }>;
  score: number;
  events: ScceEvent[];
  note: string;
}

export interface OwnerInput {
  text: string;
  operationId?: string;
  metadata?: JsonValue;
  requestedAuthority?: RequestedAuthority;
  /**
   * Trusted in-process execution control. This is never accepted from JSON
   * request metadata and is deliberately excluded from durable input state.
   */
  runtimeControl?: {
    signal?: AbortSignal;
    /**
     * Sealed-corpus evidence allowlist. When present, the turn may select,
     * prove from, cite, and realize ONLY evidence whose sourceVersionId is
     * in this list; everything else is filtered out immediately after
     * retrieval, before any proposal or realization sees it. Trusted
     * in-process control only (like signal): never parsed from JSON
     * request metadata, so callers outside the process cannot widen or
     * narrow another caller's evidence scope. An empty list seals the turn
     * completely (every factual answer becomes insufficient_support).
     */
    evidenceSourceAllowlist?: readonly SourceVersionId[];
    onProgress?: (progress: {
      phase: string;
      observedAtMonotonicMs: number;
      /**
       * Present only on the "answer.ready" phase: the turn's final answer
       * text, fired the moment it's settled and stable for this turn (past
       * answer-revision and the coherence-replan check, so it will never be
       * silently discarded or replaced afterward) -- lets a streaming
       * consumer render it well before the turn's remaining bookkeeping
       * (persistence, learning-loop planning, event writes) finishes.
       */
      answer?: string;
      assistantForce?: AssistantForceClass;
      /** Bounded typed plan snapshot for in-flight clients; never a surface answer. */
      cognition?: JsonValue;
    }) => void;
  };
}

export interface RuntimeWarmupInput {
  graph?: boolean;
  language?: boolean;
  /** Warm the compact seed used to interpret a natural-language request, without generation histories. */
  requestLanguage?: boolean;
  brain?: boolean;
  profile?: boolean;
  corrections?: boolean;
  languageLimit?: number;
}

export interface RuntimeWarmupResult {
  schema: "scce.runtime_warmup.v1";
  totalMs: number;
  /** Input-independent corpus title index and unchanged promoted-source spread threshold, completed before readiness. */
  corpusIdentity?: { loaded: boolean; sourceTitles: number | null; concentration: number; durationMs: number };
  /** The same admitted classifier instance used by ordinary turns. */
  requestClassifier?: { loaded: boolean; features: number; disabled: boolean; durationMs: number };
  /** The existing global source-frame cache used by ordinary evidence anchoring, prepared without a request. */
  sourceAnchors?: { loaded: boolean; frames: number; durationMs: number; failure?: string };
  languageIdentities?: { readiness: import("./language-identity-runtime.js").LanguageIdentityReadiness; identities: number; assigned: number | null };
  graph?: {
    loaded: boolean;
    nodes: number;
    edges: number;
    hyperedges: number;
    evidence: number;
    bytes: number;
  };
  language?: {
    loaded: boolean;
    models: number;
    observations: number;
    units: number;
    patterns: number;
    semanticFrames: number;
  };
  requestLanguage?: {
    loaded: boolean;
    languageId?: string;
    units: number;
    patterns: number;
    semanticFrames: number;
  };
  brain?: {
    loaded: boolean;
  };
  profile?: {
    loaded: boolean;
  };
  corrections?: {
    loaded: boolean;
    rules: number;
  };
  /** Resident cache occupancy after warmup -- see surface-language-runtime's cacheOccupancy(). */
  cacheOccupancy?: {
    languageMemoryEntries: number;
    languageMemoryEstimatedBytes: number;
    candidateProfileEntries: number;
    aliasProfileEntries: number;
    surfaceProfiles: number;
    sourceAnchorFrames: number;
    /** Memo hit rates for the kernel's hottest derived values. */
    featureSetMemo?: { entries: number; chars: number; hits: number; misses: number; uncacheable: number };
    tidySurfaceTextMemo?: { entries: number; chars: number; hits: number; misses: number; uncacheable: number };
  };
  failures: string[];
}

export interface ScceKernel {
  warmup(input?: RuntimeWarmupInput): Promise<RuntimeWarmupResult>;
  turn(input: OwnerInput): Promise<TurnResult>;
  ingest(input: IngestInput): Promise<IngestResult>;
  train(input: TrainInput): Promise<TrainResult>;
  replay(episodeId: EpisodeId): Promise<EpisodeReplay>;
  inspect(target: InspectionTarget): Promise<InspectionResult>;
  benchmark(input: BenchmarkInput): Promise<BenchmarkResult>;
  /**
   * Identified causal inference's only entry point. Never invoked from
   * `turn()` -- a caller must supply a fully typed, schema-versioned,
   * evidence-bound request (HTTP endpoint or CLI JSON input), not prose.
   */
  analyzeCausalEffect(request: import("./causal-analysis-runtime.js").CausalAnalysisRequest): Promise<import("./causal-analysis-runtime.js").CausalAnalysisResult>;
  /** Temporal causal discovery over caller-supplied series. Typed input only, never inferred from prose. */
  discoverCausalStructure(request: import("./causal-analysis-runtime.js").CausalDiscoveryRequest): Promise<import("./causal-analysis-runtime.js").CausalDiscoveryResult>;
  /** Explicit catalog initialization/inspection; serving warmup never invokes corpus discovery. */
  languageIdentityManifest(): Promise<import("./language-identity-finalization.js").LanguageIdentityFinalizationManifest>;
  languageIdentities(input?: { rebuild?: boolean }): Promise<import("./language-identity-runtime.js").LanguageIdentityLoadResult & {
    schema: "scce.language_identities.v1";
  }>;
  /** Drop in-process state cached against the previous active brain and reload persisted language identities. */
  refreshAfterBrainActivation(): Promise<{ languageIdentities: number; assignedProfiles: number | null; readiness: import("./language-identity-runtime.js").LanguageIdentityReadiness }>;
  /** What the learned construction grammar composes with no semantic target. Diagnostic only; never spoken. */
  inspectGenerativeStructure(query?: { constructionLimit?: number; maxRecursionDepth?: number; treewidthBudget?: number }): Promise<{
    schema: "scce.generative_structure_inspection.v1";
    constructions: number;
    composed: number;
    derivable: boolean;
    reason?: string;
    derivedChars?: number;
    bestScore?: number;
    alternatives?: number;
    treewidth?: number;
  }>;
  /** Read back persisted alpha traces and the named matrix from each, for replay debugging of a turn's field. */
  inspectAlphaTraces(query?: { graphHash?: string; limit?: number; kind?: "adjacency" | "laplacian" | "normalizedLaplacian" }): Promise<{
    schema: "scce.alpha_trace_inspection.v1";
    kind: "adjacency" | "laplacian" | "normalizedLaplacian";
    traces: Array<{ id: string; graphHash: string; alpha: number; createdAt: number; matrix?: MatrixSnapshot }>;
  }>;
  /** Everything the system has recorded about its owner in one conversation, and which claim currently governs each subject. */
  listUserModelClaims(query: { conversationId: string; limit?: number }): Promise<{
    schema: "scce.user_model_claims.v1";
    conversationId: string;
    claims: import("./user-model-store.js").UserModelClaim[];
    governing: import("./user-model-store.js").UserModelClaim[];
    provenance: JsonValue;
  }>;
  /** Withdraw one recorded claim for good. Real removal, not supersession -- the claim stops governing and stops being held. */
  forgetUserModelClaim(query: { conversationId: string; claimId: string }): Promise<import("./user-model-turn-request.js").ForgetUserModelClaimResult>;
}
