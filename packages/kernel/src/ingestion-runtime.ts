// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createSourceAdmissionController } from "./admission.js";
import { compileCapabilityDemonstrations, CAPABILITY_CONSTRUCTION_PUBLICATION } from "./capability-construction.js";
import { SOURCE_REQUEST_EDIT_PUBLICATION, sourceRequestEditDependencies } from "./source-request-edit-program.js";
import { validateDeclaredTranscriptSource } from "./dialogue-communicative-act-learning.js";
import {
  compileCreativeEventCompatibilityCorpus,
  creativeEventCompatibilityCorpusLanguageText,
  parseCreativeEventCompatibilityCorpus
} from "./creative-event-compatibility.js";
import { createEventFactory } from "./events.js";
import { createEvidenceExtractor, putSpanBlobs } from "./evidence.js";
import { createSourceGraphBuilder } from "./graphbuild.js";
import { createIdFactory } from "./ids.js";
import { routeStoreCounts, sumRecord } from "./ingestion-diagnostics.js";
import { inlineIngestStream } from "./inline-ingest-source.js";
import { jsonRecord, kernelString, observedEntitySurfacesFromInducedLanguageModel } from "./kernel-answer-primitives.js";
import { prepareConstructionInduction, preparedLanguageInductionProducts, sourceLanguageInductionDocuments } from "./graph-surface-alignment.js";
import { createLanguageMemoryRuntime } from "./language-memory-runtime.js";
import { sourceLanguageTrainingStreamId } from "./source-language-training-identity.js";
import type { SourceReferenceBindingDeclaration } from "./source-reference-bindings.js";
import { LANGUAGE_CONSTRUCTION_PUBLICATION, publishCompiledLanguagePatterns } from "./language-pattern-publication.js";
import {
  compileLanguageTrainingBatch,
  observeLanguageTrainingSegmentation,
  summarizeLanguageTrainingAuditForEvent
} from "./language-training-batch.js";
import { CORPUS_ROLE_IDS, CORPUS_SOURCE_SYSTEM_IDS, canonicalCorpusSourceSystemId, corpusSourceAlias, corpusRoleIdForSourceSystem, DEFAULT_NGRAM_SETTINGS } from "./corpus-registry.js";
import {
  createLanguageAcquisitionEngine
} from "./language.js";
import { canonicalStringify, createClock, createHasher, toJsonValue, sourceTextSurface } from "./primitives.js";
import {
  informationLabelAllowsRead,
  joinInformationLabels,
  normalizeInformationLabel
} from "./information-flow.js";
import {
  compileRequestRequirementCorpus,
  parseRequestRequirementCorpus,
  requestRequirementCorpusLanguageText,
  REQUEST_REQUIREMENT_PATTERN_COMPILER_FINGERPRINT,
  REQUEST_REQUIREMENT_PATTERN_SCHEMA
} from "./request-requirement-learning.js";
import type { ScceKernelDeps } from "./storage.js";
import {
  createTypedIngestProjector,
  slimTypedIngestDiagnostics,
  graphFromStructuredSemanticCandidates
} from "./typed-ingest.js";
import {
  compileRelationPromotionModel,
  relationPromotionNeedsPriors,
  relationObservationsFromCandidates
} from "./relation-promotion.js";
import { compileOpaqueRoleModel } from "./opaque-role-induction.js";
import { compileRoleSurfaceOrderModel } from "./role-surface-order.js";
import {
  compileSparseAlignmentTargetIndex,
  generateSparseAlignmentCandidates
} from "./sparse-alignment-candidates.js";
import {
  createSparseTransportPlanRetentionInterner,
  prepareSparseTransportSolver
} from "./sparse-fused-transport.js";
import { compileTypedNullCostModel } from "./typed-null-alignment.js";
import { compilePopulationOrderingModel } from "./population-ordering.js";
import { compileCrossDocumentAlignmentModel } from "./cross-document-alignment.js";
import {
  compileAlignmentAlternativeSet,
  alignmentAlternativeSeriesId,
  extractAlignmentAlternatives
} from "./alignment-alternatives.js";
import {
  appendBoundedAlignmentEvents,
  boundedCanonicalJsonBytes,
  buildBoundedAlignmentEvents,
  readAlignmentAlternativeSetsFromBoundedPayloads
} from "./bounded-alignment-artifacts.js";
import {
  compileAlignmentCommunityRouting,
  compileCoarseToFineAlignmentResult
} from "./coarse-to-fine-alignment.js";
import { compileAlignmentCalibrationModel } from "./alignment-calibration.js";
import { compileAlignmentPromotionModel } from "./alignment-promotion.js";
import { compileAutomaticAlignmentEvaluation } from "./alignment-heldout-evaluation.js";
import {
  compileReversibleConstructionPattern,
  compileReversibleConstructions,
  reversibleConstructionCreationSnapshotId,
  reversibleConstructionProfileId
} from "./reversible-construction.js";
import {
  compilePairedAntiUnifiedConstructions,
  compilePairedAntiUnifiedPatterns
} from "./paired-anti-unification.js";
import {
  admittedPairedAntiUnifiedConstructions,
  compileGraphCorrelatedVariabilityModel
} from "./graph-correlated-variability.js";
import {
  compileOptionalNullRealizationModel,
  compileOptionalNullRealizationPatterns
} from "./optional-null-realization.js";
import {
  allocateTransportEvidence,
  createTransportEvidenceAllocationRetentionInterner
} from "./transport-evidence-allocation.js";
import { buildSurfaceLattice } from "./surface-lattice.js";
import { evidenceSourceFamilyId } from "./source-family.js";
import { liftHyperedgesToTypedIncidenceGraph } from "./typed-incidence-graph.js";
import type { StructuredSemanticCandidate } from "./structured-semantic-candidate.js";
import type {
  EpisodeId,
  EvidenceSpan,
  IngestInput,
  IngestResult,
  JsonValue,
  InformationLabel,
  ScceEvent,
  SourceVersion
} from "./types.js";

/**
 * Retrieval unit size. At the previous 131072 this produced 1.04 evidence
 * spans per document -- an entire Wikipedia article as ONE span, up to
 * 131024 characters -- so retrieval could only ever return a whole article
 * and the anchor index covered roughly its first 82 distinct words. Every
 * cloze answer living past the lead paragraph was unreachable, which is
 * exactly what the 2026-08-18 sealed run measured: 0/160 on cloze against
 * a BM25 reference at 98%, with retrieval returning an Audi article for a
 * question about a building at Zaragoza University.
 *
 * language-training-batch.ts had already recorded that 128KB was "far too
 * coarse a unit" and worked around it in alignment windowing rather than
 * fixing the chunk size itself.
 *
 * Paragraph boundaries are still respected (segmentByParagraphs); this only
 * decides how many paragraphs accumulate before a new span starts.
 */
export const DEFAULT_EVIDENCE_CHUNK_BYTES = 4096;

/** The alignment bounds compileLanguageTrainingBatch already proved: a corpus is ingested in bounded memory or not at all. */
const INGEST_MAX_ALIGNMENT_LATTICES = 32;
const INGEST_MAX_ALIGNMENT_TEXT_BYTES = 16_384;
const INGEST_MAX_HISTORICAL_ALIGNMENTS = 32;

function ingestAlignmentWindowText(text: string, maxBytes: number): string {
  if (Buffer.byteLength(text, "utf8") <= maxBytes) return text;
  const buffer = Buffer.from(text, "utf8").subarray(0, maxBytes);
  let end = buffer.length;
  while (end > 0 && buffer[end] !== undefined && ((buffer[end] as number) & 0xc0) === 0x80) end--;
  return buffer.subarray(0, end).toString("utf8");
}

export function createIngestionRuntime(options: {
  deps: ScceKernelDeps;
  clock: ReturnType<typeof createClock>;
  hasher: ReturnType<typeof createHasher>;
  idFactory: ReturnType<typeof createIdFactory>;
  eventFactory: ReturnType<typeof createEventFactory>;
  language: ReturnType<typeof createLanguageAcquisitionEngine>;
  languageMemoryRuntime: ReturnType<typeof createLanguageMemoryRuntime>;
  append(event: ScceEvent): Promise<ScceEvent>;
  onKernelStateMutation(input: { episodeId: EpisodeId; output: string; invalidateRuntimeCaches: boolean }): void;
}) {
  const {
    deps, clock, hasher, idFactory, eventFactory, language, languageMemoryRuntime, append, onKernelStateMutation
  } = options;

  const evidenceExtractor = createEvidenceExtractor({ idFactory, hasher });

  const graphBuilder = createSourceGraphBuilder({ idFactory });

  const admission = createSourceAdmissionController();

  const typedIngest = createTypedIngestProjector({ idFactory, hasher });

  return {
    async ingest(input: IngestInput): Promise<IngestResult> {
      if (!deps.sourceInformationLabel || !deps.informationAccess) {
        throw new Error("ingestion requires an explicit information access context and source information label");
      }
      const informationLabel = input.informationLabel
        ? joinInformationLabels(
          [deps.sourceInformationLabel, input.informationLabel],
          { explicitMergeAuthority: deps.informationAccess.explicitMergeAuthority === true }
        )
        : normalizeInformationLabel(deps.sourceInformationLabel);
      if (!informationLabelAllowsRead(informationLabel, deps.informationAccess)) {
        throw new Error("ingestion information label is not authorized by the active access context");
      }

      const episodeId = idFactory.episodeId();
      const events: ScceEvent[] = [];
      events.push(await append(eventFactory.create({ episodeId, typeId: "OwnerAsked", payload: { ingest: input.path ?? input.uri ?? "inline", metadata: input.metadata ?? null } })));
      let sources = 0;
      let fileCount = 0;
      let evidenceCount = 0;
      const promotedEvidenceIds: EvidenceSpan["id"][] = [];
      let graphNodes = 0;
      let graphEdges = 0;
      let graphHyperedges = 0;
      let languageProfiles = 0;
      let languagePersistenceAllowed = false;
      const typedObservationCounts: Record<string, number> = {};
      const observationRouteCounts: Record<string, number> = {};
      const relationCandidates: StructuredSemanticCandidate[] = [];
      const profileIdBySourceVersion = new Map<string, string>();
      const skipped: Array<{ path: string; reason: string }> = [];
      const stream = input.content !== undefined
        ? inlineIngestStream(input, clock.now(), hasher)
        : deps.files.streamPath(input.path ?? input.uri ?? ".", { metadata: input.metadata });
      for await (const item of stream) {
        if (item.type === "checkpoint") {
          await deps.storage.ingestion.put(item.checkpoint);
          continue;
        }
        if (item.type === "skipped") {
          await deps.storage.ingestion.put(item.checkpoint);
          skipped.push(item.skipped);
          continue;
        }
        const file = item.file;
        fileCount++;
        await deps.storage.transaction(async () => {
        await deps.storage.ingestion.put(item.checkpoint);
        const now = clock.now();
        // A document can always enter the corpus, but its contents begin as
        // source-qualified assertions.  Do not honor a caller supplied
        // "promoted" tag here: promotion is a proof outcome, never an ingest
        // option.
        const suppliedMetadata = jsonRecord(file.metadata);
        const declaredSystem = kernelString(suppliedMetadata.sourceSystem);
        const declaredSystemId = kernelString(suppliedMetadata.sourceSystemId);
        const sourceSystemId = declaredSystem ? canonicalCorpusSourceSystemId(declaredSystem) : declaredSystemId ?? CORPUS_SOURCE_SYSTEM_IDS.workspace;
        if (declaredSystemId && declaredSystemId !== sourceSystemId) throw new Error(`ingestion source ${file.uri} has conflicting source system declarations`);
        const sourceSystem = corpusSourceAlias(declaredSystem ?? sourceSystemId);
        const sourceMetadata = assertedSourceMetadata(toJsonValue({ ...suppliedMetadata, sourceSystem, sourceSystemId }), input.sourceAdmission);
        const sourceId = idFactory.sourceId(file.namespace, file.uri);
        const originalContentHash = await deps.storage.blobs.put(file.bytes, file.mediaType);
        const originalSourceVersionId = idFactory.sourceVersionId(canonicalStringify({
          contract: "scce.owned-source-version.v1", role: "original", sourceId, contentHash: originalContentHash
        }));
        const originalSource: SourceVersion = {
          sourceId,
          sourceVersionId: originalSourceVersionId,
          namespace: file.namespace,
          canonicalUri: file.uri,
          contentHash: originalContentHash,
          mediaType: file.mediaType,
          observedAt: now,
          byteLength: file.bytes.byteLength,
          sourceTrust: input.sourceTrust,
          informationLabel,
          metadata: sourceMetadata,
          role: "original"
        };
        await deps.storage.evidence.putSourceVersion(originalSource);
        const fileDerivative = file.evidenceDerivative;
        const rawSourceText = fileDerivative?.text ?? file.text;
        // HTML is never language evidence raw: strip scripts/styles/chrome before any
        // lattice/induction sees it (a fetched page carried 100KB of inline JS -> OOM).
        const sourceText = file.mediaType.toLocaleLowerCase().startsWith("text/html") ? sourceTextSurface(rawSourceText, 0) : rawSourceText;
        // That scrub IS a derivative, and its bytes have to encode the scrubbed text. Leaving the original
        // bytes here made the identity check below reject every fetched page, so nothing from the web could
        // ever be learned even after the owner consented to it.
        const derivative = sourceText === rawSourceText
          ? fileDerivative
          : {
            bytes: Buffer.from(sourceText, "utf8"),
            text: sourceText,
            // HTML surfacing is a second coordinate-changing transform.  The
            // upstream map cannot be carried through it: tags/comments and
            // chrome are removed, so its byte/character offsets no longer
            // identify the same intervals in this derivative.
            kind: fileDerivative?.kind ?? "extracted-text" as const,
            transformId: fileDerivative?.transformId
              ? `${fileDerivative.transformId}+scce.html-text-surface.v1`
              : "scce.html-text-surface.v1",
            originalCoordinateSpace: "extracted-text-utf8" as const,
            redactionMap: []
          };
        const sourceBytes = derivative?.bytes ?? file.bytes;
        if (!Buffer.from(sourceText, "utf8").equals(Buffer.from(sourceBytes))) {
          throw new Error(`evidence derivative bytes do not encode source text: ${file.uri}`);
        }
        const derivativeMediaType = derivative ? "text/plain; charset=utf-8" : file.mediaType;
        const contentHash = derivative
          ? await deps.storage.blobs.put(sourceBytes, derivativeMediaType)
          : originalContentHash;
        const sourceVersionId = derivative
          ? idFactory.sourceVersionId(canonicalStringify({
            contract: "scce.owned-source-version.v1", role: "evidence-derivative", sourceId,
            parentSourceVersionId: originalSourceVersionId, contentHash,
            transform: { kind: derivative.kind, transformId: derivative.transformId,
              originalCoordinateSpace: derivative.originalCoordinateSpace, redactionMap: derivative.redactionMap }
          }))
          : originalSourceVersionId;
        const source: SourceVersion = derivative
          ? {
            sourceId,
            sourceVersionId,
            namespace: file.namespace,
            canonicalUri: file.uri,
            contentHash,
            mediaType: derivativeMediaType,
            observedAt: now,
            byteLength: sourceBytes.byteLength,
            sourceTrust: input.sourceTrust,
            informationLabel,
            metadata: sourceMetadata,
            role: "evidence-derivative",
            derivation: {
              kind: derivative.kind,
              transformId: derivative.transformId,
              derivedFromSourceVersionId: originalSourceVersionId,
              originalCoordinateSpace: derivative.originalCoordinateSpace,
              redactionMap: derivative.redactionMap
            }
          }
          : originalSource;
        // Request-requirement corpora are a hand-authored English intent-routing
        // bootstrap, not organically observed language evidence -- schema-sniffing
        // alone must not be enough to let anyone promote one into production
        // authority/response-form patterns by simply pointing ingestion at a file.
        const requestRequirementCorpus = deps.allowSyntheticRequestRequirementBootstrap
          ? parseRequestRequirementCorpus(sourceText)
          : undefined;
        const creativeEventCompatibilityCorpus = parseCreativeEventCompatibilityCorpus(sourceText);
        if (derivative) await deps.storage.evidence.putSourceVersion(source);
        events.push(await append(eventFactory.create({ episodeId, typeId: "SourceObserved", payload: { sourceId, uri: file.uri, namespace: file.namespace } })));
        events.push(await append(eventFactory.create({
          episodeId,
          typeId: "SourceVersionObserved",
          payload: {
            sourceVersionId: originalSourceVersionId,
            contentHash: originalContentHash,
            byteLength: file.bytes.byteLength,
            role: "original"
          }
        })));
        if (derivative) {
          events.push(await append(eventFactory.create({
            episodeId,
            typeId: "SourceVersionObserved",
            payload: {
              sourceVersionId,
              contentHash,
              byteLength: sourceBytes.byteLength,
              role: "evidence-derivative",
              derivedFromSourceVersionId: originalSourceVersionId,
              transformId: derivative.transformId
            }
          })));
        }
        sources += derivative ? 2 : 1;
        const preview = typedIngest.preview({ uri: file.uri, mediaType: file.mediaType, text: sourceText, metadata: sourceMetadata });
        const languageSurface = requestRequirementCorpus
          ? requestRequirementCorpusLanguageText(requestRequirementCorpus)
          : creativeEventCompatibilityCorpus
            ? creativeEventCompatibilityCorpusLanguageText(creativeEventCompatibilityCorpus)
          : preview.languageText || (preview.suppressRawLanguageTraining ? "" : sourceText);
        const profile = {
          ...language.acquire({ sourceVersionId, text: languageSurface, createdAt: now }),
          informationLabel
        };
        profileIdBySourceVersion.set(String(sourceVersionId), profile.id);
        const extracted = evidenceExtractor.extract({
          sourceId,
          sourceVersionId,
          namespace: file.namespace,
          uri: file.uri,
          mediaType: source.mediaType,
          text: sourceText,
          languageProfile: profile,
          sourceTrust: source.sourceTrust,
          observedAt: now,
          maxChunkBytes: deps.maxChunkBytes ?? DEFAULT_EVIDENCE_CHUNK_BYTES,
          metadata: sourceMetadata,
          sourceVersionDerivation: source.derivation,
          exactSourceText: true
        });
        const decision = admission.decide({
          source,
          evidence: extracted.spans,
          context: input.sourceAdmission,
          metadata: sourceMetadata
        });
        await deps.storage.quarantine.put({
          id: `${sourceVersionId}:admission`,
          sourceId,
          sourceVersionId,
          uri: file.uri,
          contentHash,
          mediaType: file.mediaType,
          fetchedAt: now,
          trustVector: decision.audit,
          permissionVector: toJsonValue({
            disposition: decision.disposition,
            sourceAdmission: decision.context,
            activeInfluence: decision.activeInfluence,
            safetyRails: decision.safetyRails
          }),
          decision: decision.disposition === "reject" ? "rejected" : decision.disposition === "promote" ? "promoted" : "pending",
          decisionJson: decision.audit
        });
        events.push(await append(eventFactory.create({ episodeId, typeId: decision.disposition === "promote" ? "SourcePromoted" : "SourceQuarantined", payload: decision.audit })));
        if (decision.disposition === "reject") {
          events.push(await append(eventFactory.create({ episodeId, typeId: "FailureObserved", payload: { sourceVersionId, reasons: decision.reasons } })));
          return;
        }
        const actionByEvidence = new Map(decision.evidenceActions.map(action => [action.evidenceId, action]));
        const admittedSpans = extracted.spans.map(span => {
          const action = actionByEvidence.get(String(span.id));
          return {
            ...span,
            alpha: action?.action === "lower-alpha" ? Math.min(span.alpha, action.alpha) : span.alpha,
            status: decision.disposition === "promote" ? "promoted" as const : "quarantined" as const,
            informationLabel,
            // Control corpora (request-requirement / creative-event bootstraps) are language and
            // routing evidence, never answer evidence: stamped so retrieval can exclude them.
            ...(requestRequirementCorpus || creativeEventCompatibilityCorpus
              ? { provenance: { ...(span.provenance as Record<string, JsonValue>), controlCorpus: requestRequirementCorpus ? "request-requirements" : "creative-event-compatibility" } }
              : {}),
            trustVector: { ...(span.trustVector as Record<string, JsonValue>), admission: decision.audit, action: action?.action ?? "quarantine" }
          };
        });
        await putSpanBlobs(deps.storage.blobs, admittedSpans, source.mediaType, { contentHash, bytes: sourceBytes });
        if (deps.storage.evidence.putEvidenceSpans) await deps.storage.evidence.putEvidenceSpans(admittedSpans);
        else for (const span of admittedSpans) await deps.storage.evidence.putEvidenceSpan(span);
        // Visual attributes (Phase 3) ride on the first admitted span of the document; provenance stays on the node.
        const visual = visualAttributesFromMetadata(sourceMetadata);
        if (visual && admittedSpans[0] && deps.storage.evidence.putEvidenceVisual) {
          await deps.storage.evidence.putEvidenceVisual({ evidenceId: admittedSpans[0].id, embedding: visual.embedding, regions: visual.regions, model: visual.model });
        }
        evidenceCount += admittedSpans.length;
        if (decision.disposition === "promote") {
          promotedEvidenceIds.push(...admittedSpans.slice(0, Math.max(0, 80 - promotedEvidenceIds.length)).map(span => span.id));
        }
        if (decision.disposition !== "promote") {
          await deps.storage.ingestion.put({
            ...item.checkpoint,
            phase: "stored",
            status: "complete",
            offsetBytes: file.bytes.byteLength,
            contentHash: originalContentHash,
            byteLength: file.bytes.byteLength,
            updatedAt: clock.now(),
            metadata: {
              ...(item.checkpoint.metadata as Record<string, JsonValue>),
              admission: decision.audit,
              activeInfluence: decision.activeInfluence
            }
          });
          return;
        }
        if (decision.activeInfluence.language) {
          languagePersistenceAllowed = true;
          if (deps.storage.model.putLanguageProfiles) await deps.storage.model.putLanguageProfiles([profile]);
          else await deps.storage.model.putLanguageProfile(profile);
          events.push(await append(eventFactory.create({
            episodeId,
            typeId: "LanguagePatternLearned",
            payload: { profileId: profile.id, scripts: profile.scripts.slice(0, 4), entropy: profile.entropy }
          })));
          languageProfiles++;
        }
        const inductionDocuments = sourceLanguageInductionDocuments(admittedSpans);
        const preparedInduction = (decision.activeInfluence.language || decision.activeInfluence.graph) && corpusRoleIdForSourceSystem(sourceSystem) !== CORPUS_ROLE_IDS.softwareSymbolic
          ? prepareConstructionInduction({ documents: inductionDocuments, hasher }) : undefined;
        const inducedProducts = preparedInduction ? preparedLanguageInductionProducts({ documents: inductionDocuments, hasher, prepared: preparedInduction }) : undefined;
        const typedProjection = typedIngest.project({
          sourceId,
          sourceVersionId,
          uri: file.uri,
          mediaType: file.mediaType,
          text: sourceText,
          metadata: sourceMetadata,
          evidence: admittedSpans,
          entitySurfaces: inducedProducts?.models.flatMap(model => observedEntitySurfacesFromInducedLanguageModel(model, admittedSpans.map(span => String(span.id)))) ?? [],
          entityConstructions: inducedProducts?.models.flatMap(model => model.graphBoundConstructions),
          observedAt: now
        });
        for (const [kind, count] of Object.entries(typedProjection.observationCounts)) typedObservationCounts[kind] = (typedObservationCounts[kind] ?? 0) + count;
        const routeCounts = routeStoreCounts(typedProjection.routes);
        for (const [store, count] of Object.entries(routeCounts)) observationRouteCounts[store] = (observationRouteCounts[store] ?? 0) + count;
        if (decision.activeInfluence.graph) {
          relationCandidates.push(...typedProjection.semanticCandidates);
          const typedGraphNodes = labelRecords(typedProjection.graphNodes, informationLabel);
          const typedGraphEdges = labelRecords(typedProjection.graphEdges, informationLabel);
          if (deps.storage.graph.upsertNodes) await deps.storage.graph.upsertNodes(typedGraphNodes);
          else for (const graphNode of typedGraphNodes) await deps.storage.graph.upsertNode(graphNode);
          if (deps.storage.graph.upsertEdges) await deps.storage.graph.upsertEdges(typedGraphEdges);
          else for (const graphEdge of typedGraphEdges) await deps.storage.graph.upsertEdge(graphEdge);
          const typedHyperedges = labelRecords(typedProjection.graphHyperedges, informationLabel);
          if (deps.storage.graph.upsertHyperedges) await deps.storage.graph.upsertHyperedges(typedHyperedges);
          else for (const hyperedge of typedHyperedges) await deps.storage.graph.upsertHyperedge(hyperedge);
          graphNodes += typedProjection.graphNodes.length;
          graphEdges += typedProjection.graphEdges.length;
          graphHyperedges += typedProjection.graphHyperedges.length;
          events.push(await append(eventFactory.create({ episodeId, typeId: "GraphUpdated", payload: { typedIngest: slimTypedIngestDiagnostics(typedProjection.diagnostics) } })));
        }

        const languageTrainingText = jsonRecord(sourceMetadata).sourceReferenceBindings || Array.isArray(jsonRecord(sourceMetadata).transcriptTurns)
          ? sourceText
          : requestRequirementCorpus
          ? requestRequirementCorpusLanguageText(requestRequirementCorpus)
          : creativeEventCompatibilityCorpus
            ? creativeEventCompatibilityCorpusLanguageText(creativeEventCompatibilityCorpus)
          : typedProjection.languageText;
        if (decision.activeInfluence.language) {
        if (languageTrainingText.trim()) {
        const requestRequirementSourceSystem = kernelString(jsonRecord(file.metadata).sourceSystem) ?? "corrections";
        const requestRequirementLearning = requestRequirementCorpus
          ? compileRequestRequirementCorpus({
            corpus: requestRequirementCorpus,
            profileId: profile.id,
            sourceVersionId,
            evidenceIds: admittedSpans.map(span => span.id),
            sourceSystem: requestRequirementSourceSystem,
            updatedAt: now,
            makeId: representation => String(idFactory.semanticId("request_requirement_pattern", representation))
          })
          : undefined;
        const creativeEventCompatibilityLearning = creativeEventCompatibilityCorpus
          ? compileCreativeEventCompatibilityCorpus({
            corpus: creativeEventCompatibilityCorpus,
            profileId: profile.id,
            evidenceIds: admittedSpans.map(span => span.id),
            updatedAt: now,
            makeId: representation => String(idFactory.semanticId(
              "creative_event_compatibility_pattern",
              representation
            ))
          })
          : undefined;
        const compiledBatch = compileLanguageTrainingBatch({
          runtime: languageMemoryRuntime,
          hasher,
          batch: {
            streamId: sourceLanguageTrainingStreamId({ sourceId, sourceVersionId, sourceSystem, hasher }),
            sourceSystem,
            profile,
            sourceVersionId,
            canonicalSource: { sourceId, contentHash: source.contentHash },
            text: languageTrainingText,
            evidence: admittedSpans,
            ...(Array.isArray(jsonRecord(sourceMetadata).transcriptTurns) ? { transcriptTurns: validateDeclaredTranscriptSource({
              schema: "scce.dialogue_transcript.v1", text: languageTrainingText, turns: jsonRecord(sourceMetadata).transcriptTurns }).turns } : {}),
            ...(typeof jsonRecord(sourceMetadata).authorship === "string" ? { sourceAuthorship: String(jsonRecord(sourceMetadata).authorship) } : {}),
            ...(jsonRecord(sourceMetadata).sourceReferenceBindings ? {
              sourceReferenceBindings: jsonRecord(sourceMetadata).sourceReferenceBindings as unknown as SourceReferenceBindingDeclaration
            } : {}),
            ...(preparedInduction ? { preparedInduction } : {}),
            createdAt: now,
            // Measured, not assumed: orders 6 through 9 are identical on this corpus (no 6-gram context recurs) and
            // cost several times the training; see tools/prose-order-calibration.
            maxOrder: DEFAULT_NGRAM_SETTINGS.maxOrder,
            maxCountersPerOrder: 12000,
            retainNgramObservations: false,
            vocabularyLimit: 24000,
            // THE ZERO-PRODUCING GATE. compileLanguageTrainingBatch gates
            // its entire alignment -> reversible-construction branch on
            // `batch.graphSnapshot?.hyperedges.length`. This call site
            // never supplied one, so alignmentLattices was the first thing
            // to become zero and every downstream stage (sparse candidates,
            // retained alternatives, promotion decisions, construction
            // promotion) was starved by a branch that never executed --
            // which is why a corpus with 21,552 promoted spans and 21,555
            // persisted hyperedges still produced 0 reversible
            // constructions.
            //
            // The graph handed over is this file's own typed projection,
            // already built and persisted immediately above, so the
            // hyperedges are genuinely aligned to the exact evidence spans
            // being compiled -- not a corpus-wide slice that would pair
            // surfaces with unrelated relations. Gated on the same
            // activeInfluence.graph decision that governs persisting it.
            ...(decision.activeInfluence.graph && typedProjection.graphHyperedges.length
              ? {
                graphSnapshot: {
                  nodes: typedProjection.graphNodes,
                  edges: typedProjection.graphEdges,
                  hyperedges: typedProjection.graphHyperedges
                }
              }
              : {}),
            additionalPatterns: [
              ...(requestRequirementLearning?.patterns ?? []),
              ...(creativeEventCompatibilityLearning?.patterns ?? [])
            ]
          }
        });
        const spacingEvidence = await observeLanguageTrainingSegmentation({
          storage: deps.storage,
          batch: { text: languageTrainingText, createdAt: now },
          tenantId: informationLabel.tenantId,
          corpusRole: corpusRoleIdForSourceSystem(sourceSystem),
          activeImportVersion: kernelString(jsonRecord(file.metadata).activeImportVersion) ?? file.namespace,
          hasher,
          principals: informationLabel.principals
        });
        // What the corpus itself has now observed about this script's word spacing, recorded where the rest of the
        // batch's learning is recorded.
        if (spacingEvidence) {
          events.push(await append(eventFactory.create({
            episodeId,
            typeId: "SegmentationSpacingObserved",
            payload: toJsonValue({
              keyId: spacingEvidence.keyId,
              languageCluster: spacingEvidence.languageCluster,
              spacedRatio: spacingEvidence.spacedRatio,
              boundaryObservations: spacingEvidence.boundaryObservations,
              label: spacingEvidence.label
            })
          })));
        }
        const models = labelRecords(compiledBatch.models, informationLabel);
        const units = labelRecords(compiledBatch.units, informationLabel);
        const capabilityPatterns = compileCapabilityDemonstrations({ sourceText,
          owner: { sourceId, sourceVersionId, contentHash: source.contentHash, profileId: profile.id }, evidence: admittedSpans, hasher, updatedAt: now,
          explicitRequest: input.compileCapabilityDemonstrations === true });
        const learnedPatterns = labelRecords([...compiledBatch.patterns, ...capabilityPatterns], informationLabel);
        const requestRequirementPatternIds = new Set(
          (requestRequirementLearning?.patterns ?? []).map(pattern => pattern.id)
        );
        const labeledRequestRequirementPatterns = learnedPatterns.filter(pattern => requestRequirementPatternIds.has(pattern.id));
        const otherLearnedPatterns = learnedPatterns.filter(pattern => !requestRequirementPatternIds.has(pattern.id));
        const semanticFrames = labelRecords(compiledBatch.semanticFrames, informationLabel);
        if (deps.storage.languageMemory.putNgramModels) await deps.storage.languageMemory.putNgramModels(models);
        else for (const model of models) await deps.storage.languageMemory.putNgramModel(model);
        if (deps.storage.languageMemory.putLanguageUnits) await deps.storage.languageMemory.putLanguageUnits(units);
        else for (const unit of units) await deps.storage.languageMemory.putLanguageUnit(unit);
        if (requestRequirementLearning && deps.storage.languageMemory.replaceRequestRequirementPatterns) {
          await deps.storage.languageMemory.replaceRequestRequirementPatterns({
            profileId: profile.id,
            sourceVersionId,
            sourceSystem: requestRequirementSourceSystem,
            schema: REQUEST_REQUIREMENT_PATTERN_SCHEMA,
            compilerFingerprint: REQUEST_REQUIREMENT_PATTERN_COMPILER_FINGERPRINT,
            patterns: labeledRequestRequirementPatterns
          });
        }
        const patternsToPersist = requestRequirementLearning && deps.storage.languageMemory.replaceRequestRequirementPatterns
          ? otherLearnedPatterns
          : learnedPatterns;
        await publishCompiledLanguagePatterns({ store: deps.storage.languageMemory,
          owner: { sourceId, sourceVersionId, contentHash: source.contentHash }, profileId: profile.id, sourceSystem, informationLabel,
          patterns: patternsToPersist, projections: [LANGUAGE_CONSTRUCTION_PUBLICATION,
            ...(capabilityPatterns.length ? [CAPABILITY_CONSTRUCTION_PUBLICATION] : []),
            ...(Array.isArray(jsonRecord(sourceMetadata).transcriptTurns)
              && (jsonRecord(sourceMetadata).transcriptTurns as JsonValue[]).some(turn => jsonRecord(turn).replyToTurnIndex !== undefined)
              ? [{ ...SOURCE_REQUEST_EDIT_PUBLICATION, sourceDependencies: sourceRequestEditDependencies(patternsToPersist) }] : [])] });
        if (deps.storage.languageMemory.putSemanticFrames) await deps.storage.languageMemory.putSemanticFrames(semanticFrames);
        else for (const frame of semanticFrames) await deps.storage.languageMemory.putSemanticFrame(frame);
        events.push(await append(eventFactory.create({
          episodeId,
          typeId: "SymbolPatternLearned",
          payload: requestRequirementLearning || creativeEventCompatibilityLearning
            ? toJsonValue({
              languageMemory: summarizeLanguageTrainingAuditForEvent(compiledBatch.audit, hasher),
              ...(requestRequirementLearning
                ? { requestRequirements: requestRequirementLearning.audit }
                : {}),
              ...(creativeEventCompatibilityLearning
                ? { creativeEventCompatibility: creativeEventCompatibilityLearning.audit }
                : {})
            })
            : summarizeLanguageTrainingAuditForEvent(compiledBatch.audit, hasher)
        })));
        } else {
          events.push(await append(eventFactory.create({ episodeId, typeId: "SymbolPatternLearned", payload: { skipped: "no language-bearing observations", uri: file.uri, typedIngest: slimTypedIngestDiagnostics(typedProjection.diagnostics) } })));
        }
        }
        if (decision.activeInfluence.graph) {
          const builtGraph = graphBuilder.build({ sourceVersionId, uri: file.uri, mediaType: file.mediaType, languageProfile: profile, evidence: admittedSpans, observedAt: now });
          const builtGraphNodes = labelRecords(builtGraph.nodes, informationLabel);
          const builtGraphEdges = labelRecords(builtGraph.edges, informationLabel);
          const builtHyperedges = labelRecords(builtGraph.hyperedges, informationLabel);
          if (deps.storage.graph.upsertNodes) await deps.storage.graph.upsertNodes(builtGraphNodes);
          else for (const graphNode of builtGraphNodes) await deps.storage.graph.upsertNode(graphNode);
          if (deps.storage.graph.upsertEdges) await deps.storage.graph.upsertEdges(builtGraphEdges);
          else for (const graphEdge of builtGraphEdges) await deps.storage.graph.upsertEdge(graphEdge);
          if (deps.storage.graph.upsertHyperedges) await deps.storage.graph.upsertHyperedges(builtHyperedges);
          else for (const hyperedge of builtHyperedges) await deps.storage.graph.upsertHyperedge(hyperedge);
          graphNodes += builtGraph.nodes.length;
          graphEdges += builtGraph.edges.length;
          graphHyperedges += builtGraph.hyperedges.length;
          events.push(await append(eventFactory.create({ episodeId, typeId: "GraphUpdated", payload: builtGraph.diagnostics })));
        }
        await deps.storage.ingestion.put({ ...item.checkpoint, phase: "stored", status: "complete", offsetBytes: file.bytes.byteLength, contentHash: originalContentHash, byteLength: file.bytes.byteLength, updatedAt: clock.now(), metadata: { ...(item.checkpoint.metadata as Record<string, JsonValue>), typedIngest: slimTypedIngestDiagnostics(typedProjection.diagnostics) } });
        events.push(await append(eventFactory.create({ episodeId, typeId: "EvidenceLinked", payload: { sourceVersionId, diagnostics: extracted.diagnostics } })));
        });
      }
      // Independence is a property of the corpus, not of one batch: the sources that supported a relation in
      // earlier runs count here too, or a corpus ingested a few files at a time can never promote anything.
      // Read only when they can change a verdict -- see relationPromotionCanScore.
      const priorRelationObservations = await priorRelationObservationsFor(deps.storage, relationCandidates);
      const relationPromotionModel = compileRelationPromotionModel({
        candidates: relationCandidates,
        priorObservations: priorRelationObservations.map(row => ({
          candidateId: row.candidateId,
          relationSeedId: row.relationSeedId,
          channel: row.channel as StructuredSemanticCandidate["channel"],
          sourceId: row.sourceId,
          sourceFamilyId: row.sourceFamilyId,
          signature: row.signature
        })),
        hasher
      });
      if (deps.storage.relationObservations && relationCandidates.length) {
        await deps.storage.relationObservations.put(
          relationObservationsFromCandidates(relationCandidates).map(row => ({ ...row, observedAt: clock.now() }))
        );
      }
      const opaqueRoleModel = compileOpaqueRoleModel({
        candidates: relationCandidates,
        promotionModel: relationPromotionModel,
        hasher
      });
      const roleSurfaceOrderModel = compileRoleSurfaceOrderModel({
        candidates: relationCandidates,
        promotionModel: relationPromotionModel,
        opaqueRoleModel,
        hasher
      });
      if (relationCandidates.length) {
        const promotedGraph = graphFromStructuredSemanticCandidates({
          candidates: relationCandidates,
          observedAt: clock.now(),
          ids: idFactory,
          hasher,
          relationPromotionModel,
          opaqueRoleModel
        });
        const promotedNodes = labelRecords(promotedGraph.nodes, informationLabel);
        const promotedEdges = labelRecords(promotedGraph.edges, informationLabel);
        if (deps.storage.graph.upsertNodes) await deps.storage.graph.upsertNodes(promotedNodes);
        else for (const node of promotedNodes) await deps.storage.graph.upsertNode(node);
        if (deps.storage.graph.upsertEdges) await deps.storage.graph.upsertEdges(promotedEdges);
        else for (const edge of promotedEdges) await deps.storage.graph.upsertEdge(edge);
        const promotedHyperedges = labelRecords(promotedGraph.hyperedges, informationLabel);
        if (deps.storage.graph.upsertHyperedges) await deps.storage.graph.upsertHyperedges(promotedHyperedges);
        else for (const hyperedge of promotedHyperedges) await deps.storage.graph.upsertHyperedge(hyperedge);
        graphHyperedges += promotedGraph.hyperedges.length;
        const incidenceGraph = liftHyperedgesToTypedIncidenceGraph({
          hyperedges: promotedGraph.hyperedges,
          hasher
        });
        const transportSolver = prepareSparseTransportSolver({ targetIndex: compileSparseAlignmentTargetIndex({
          incidenceGraph,
          nodes: promotedGraph.nodes,
          hasher
        }) });
        const alignmentTargetIndex = transportSolver.targetIndex;
        const relationEvidenceIds = [...new Set(
          relationCandidates.flatMap(candidate => candidate.evidenceIds.map(String))
        )].sort();
        const relationEvidence = (await deps.storage.evidence.getEvidenceBatch(
          relationEvidenceIds.slice(0, INGEST_MAX_ALIGNMENT_LATTICES) as EvidenceSpan["id"][]
        )).slice(0, INGEST_MAX_ALIGNMENT_LATTICES);
        let alignmentCandidateCount = 0;
        let alignmentSurfaceUnitCount = 0;
        let maximumAlignmentDegree = 0;
        const alignmentSupportIds: string[] = [];
        const routedAlignmentSupportIds: string[] = [];
        const alignmentCommunityRoutingIds: string[] = [];
        const transportPlanIds: string[] = [];
        let transportIterationCount = 0;
        let transportedCellCount = 0;
        const transportEvidenceAllocationIds: string[] = [];
        const planRetentionInterner = createSparseTransportPlanRetentionInterner();
        const evidenceAllocationRetentionInterner = createTransportEvidenceAllocationRetentionInterner();
        let unresolvedTransportEvidenceCount = 0;
        let unresolvedTransportEvidenceAllocationCount = 0;
        let maximumTransportEvidenceResidual = 0;
        const typedNullCostModelIds = new Set<string>();
        const populationOrderingModelIds = new Set<string>();
        const crossDocumentAlignmentModelIds = new Set<string>();
        const alignmentAlternativeSetIds: string[] = [];
        const alignmentAlternativeSets:
          ReturnType<typeof compileAlignmentAlternativeSet>[] = [];
        const alignmentAlternativeSetsBySeries = new Map<string, ReturnType<typeof compileAlignmentAlternativeSet>[]>();
        const coarseToFineAlignments:
          ReturnType<typeof compileCoarseToFineAlignmentResult>[] = [];
        const allAlignmentEvidenceAllocations:
          ReturnType<typeof allocateTransportEvidence>[] = [];
        // Each payload is large; reading a thousand back re-inflated every prior run's alignments.
        const historicalAlignmentPayloads = (await deps.storage.events.readRange({
          typeId: "SparseAlignmentCandidatesCompiled",
          limit: INGEST_MAX_HISTORICAL_ALIGNMENTS
        })).map(event => event.payload);
        let retainedAlignmentHypothesisCount = 0;
        let omittedAlignmentSearchBranchCount = 0;
        let surfaceNullMass = 0;
        let graphImplicitMass = 0;
        const alignmentSupports:
          ReturnType<typeof generateSparseAlignmentCandidates>[] = [];
        const alignmentLattices:
          ReturnType<typeof buildSurfaceLattice>[] = [];
        for (const span of relationEvidence) {
          const lattice = buildSurfaceLattice({
            documentId: String(span.id),
            sourceFamilyId: evidenceSourceFamilyId(span),
            text: ingestAlignmentWindowText(span.text, INGEST_MAX_ALIGNMENT_TEXT_BYTES),
            sourceVersionId: span.sourceVersionId,
            evidenceIds: [span.id],
            hasher
          });
          alignmentLattices.push(lattice);
          const support = generateSparseAlignmentCandidates({
            lattice,
            targetIndex: alignmentTargetIndex,
            hasher
          });
          alignmentSupportIds.push(support.id);
          alignmentCandidateCount += support.candidates.length;
          alignmentSurfaceUnitCount += support.rows.length;
          // Spreading a wide support's rows into arguments is its own crash; fold instead.
          maximumAlignmentDegree = support.rows.reduce(
            (widest, row) => Math.max(widest, row.candidateIds.length),
            maximumAlignmentDegree
          );
          alignmentSupports.push(support);
        }
        const alignmentCommunityRoutings = alignmentSupports.map(support =>
          compileAlignmentCommunityRouting({
            support,
            targetIndex: alignmentTargetIndex,
            hasher
          }));
        const routedAlignmentSupports = alignmentCommunityRoutings.map(routing => {
          alignmentCommunityRoutingIds.push(routing.id);
          routedAlignmentSupportIds.push(routing.routedSupport.id);
          return routing.routedSupport;
        });
        // Routing copies the support rows/candidates it retains; the pre-routing supports are no longer read.
        alignmentSupports.length = 0;
        const typedNullCostModel = compileTypedNullCostModel({
          supports: routedAlignmentSupports,
          targetIndex: alignmentTargetIndex,
          hasher
        });
        const populationOrderingModel = compilePopulationOrderingModel({
          supports: routedAlignmentSupports,
          hasher
        });
        const initialTransportPlans = routedAlignmentSupports.map(support =>
          planRetentionInterner.compact(transportSolver.solve({
            support,
            typedNullCostModel,
            populationOrderingModel,
            hasher
          })));
        const crossDocumentAlignmentModel = compileCrossDocumentAlignmentModel({
          supports: routedAlignmentSupports,
          plans: initialTransportPlans,
          targetIndex: alignmentTargetIndex,
          hasher
        });
        // Cross-document compilation materializes projections and estimates, with no plan aliases.
        initialTransportPlans.length = 0;
        const finalTransportPlans = routedAlignmentSupports.map(support =>
          planRetentionInterner.compact(transportSolver.solve({
            support,
            typedNullCostModel,
            populationOrderingModel,
            crossDocumentAlignmentModel,
            hasher
          })));
        for (let index = 0; index < finalTransportPlans.length; index++) {
          const support = routedAlignmentSupports[index]!;
          const transport = finalTransportPlans[index]!;
          transportPlanIds.push(transport.id);
          transportIterationCount += transport.iterations.length;
          transportedCellCount += transport.cells.length;
          typedNullCostModelIds.add(transport.typedNullCostModelId);
          populationOrderingModelIds.add(transport.populationOrderingModelId);
          if (transport.crossDocumentAlignmentModelId) {
            crossDocumentAlignmentModelIds.add(
              transport.crossDocumentAlignmentModelId
            );
          }
          surfaceNullMass += transport.rowMarginals.reduce(
            (sum, row) => sum + row.surfaceNullMass,
            0
          );
          graphImplicitMass += transport.columnMarginals.reduce(
            (sum, column) => sum + column.graphImplicitMass,
            0
          );
          const extractedAlternatives = extractAlignmentAlternatives({
            basePlan: transport,
            support,
            targetIndex: alignmentTargetIndex,
            solver: transportSolver,
            typedNullCostModel,
            populationOrderingModel,
            crossDocumentAlignmentModel,
            retentionPolicy: planRetentionInterner,
            hasher
          });
          const alternativeAllocations = extractedAlternatives.plans.map(plan =>
            evidenceAllocationRetentionInterner.compact(allocateTransportEvidence({
              plan,
              support,
              hasher
            })));
          allAlignmentEvidenceAllocations.push(...alternativeAllocations);
          const seriesId = alignmentAlternativeSeriesId({
            support,
            targetIndex: alignmentTargetIndex,
            hasher
          });
          const alternativeSet = compileAlignmentAlternativeSet({
            seriesId,
            plans: extractedAlternatives.plans,
            evidenceAllocations: alternativeAllocations,
            attemptedBranchCount: extractedAlternatives.attemptedBranchCount,
            totalBranchCount: extractedAlternatives.totalBranchCount,
            branchSearchBudget: extractedAlternatives.branchSearchBudget,
            predecessorSets: [
              ...(await readAlignmentAlternativeSetsFromBoundedPayloads(
                historicalAlignmentPayloads,
                seriesId,
                deps.storage.blobs,
                bytes => String(idFactory.contentHash(bytes))
              )),
              ...(alignmentAlternativeSetsBySeries.get(seriesId) ?? [])
            ],
            omittedSearchBranchCount: extractedAlternatives.omittedSearchBranchCount,
            hasher
          });
          alignmentAlternativeSetIds.push(alternativeSet.id);
          alignmentAlternativeSets.push(alternativeSet);
          alignmentAlternativeSetsBySeries.set(alternativeSet.seriesId, [...(alignmentAlternativeSetsBySeries.get(alternativeSet.seriesId) ?? []), alternativeSet]);
          coarseToFineAlignments.push(compileCoarseToFineAlignmentResult({
            routing: alignmentCommunityRoutings[index]!,
            primaryPlan: transport,
            alternativeSet,
            hasher
          }));
          retainedAlignmentHypothesisCount += alternativeSet.hypotheses.length;
          omittedAlignmentSearchBranchCount += alternativeSet.omittedSearchBranchCount;
          const allocation = alternativeAllocations.find(item =>
            item.transportPlanId === transport.id)!;
          transportEvidenceAllocationIds.push(allocation.id);
          unresolvedTransportEvidenceCount += allocation.unresolvedCandidateIds.length;
          unresolvedTransportEvidenceAllocationCount +=
            allocation.status === "unresolved_evidence" ? 1 : 0;
          maximumTransportEvidenceResidual = Math.max(
            maximumTransportEvidenceResidual,
            allocation.conservationResidual
          );
        }
        const alignmentHeldoutEvaluation =
          compileAutomaticAlignmentEvaluation({
            alternativeSets: alignmentAlternativeSets,
            supports: routedAlignmentSupports,
            referencePlans: finalTransportPlans,
            evidenceAllocations: allAlignmentEvidenceAllocations,
            targetIndex: alignmentTargetIndex,
            hasher
          });
        const alignmentCalibrationModel = compileAlignmentCalibrationModel({
          observations: alignmentHeldoutEvaluation.calibrationObservations,
          hasher
        });
        const alignmentPromotionModel = compileAlignmentPromotionModel({
          alternativeSets: alignmentAlternativeSets,
          observations: alignmentHeldoutEvaluation.promotionObservations,
          hasher
        });
        const reversibleConstructionCompilation =
          compileReversibleConstructions({
            // One set per series: each set already carries its predecessors, so the newest supersedes the rest.
            alternativeSets: [...alignmentAlternativeSetsBySeries.values()].map(sets => sets[sets.length - 1]!),
            promotionModel: alignmentPromotionModel,
            calibrationModel: alignmentCalibrationModel,
            supports: routedAlignmentSupports,
            targetIndex: alignmentTargetIndex,
            lattices: alignmentLattices,
            evidenceAllocations: allAlignmentEvidenceAllocations,
            profileId: reversibleConstructionProfileId({
              sourceVersionIds: relationEvidence.map(span =>
                String(span.sourceVersionId)),
              populationPosteriors: routedAlignmentSupports.map(support =>
                support.populationPosterior),
              hasher
            }),
            profileIdBySourceVersion,
            creationSnapshotId: reversibleConstructionCreationSnapshotId({
              sourceVersionId: [...new Set(relationEvidence.map(span =>
                String(span.sourceVersionId)))].sort().join("\u001f"),
              graphNodeIds: promotedGraph.nodes.map(node => String(node.id)),
              graphEdgeIds: promotedGraph.edges.map(edge => String(edge.id)),
              hyperedgeIds: promotedGraph.hyperedges.map(edge => String(edge.id)),
              hasher
            }),
            createdAt: clock.now(),
            hasher
          });
        const reversibleConstructionPatterns =
          reversibleConstructionCompilation.constructions.map(
            compileReversibleConstructionPattern
          );
        const pairedAntiUnifiedCompilation =
          compilePairedAntiUnifiedConstructions({
            constructions: reversibleConstructionCompilation.constructions,
            createdAt: clock.now(),
            creationSnapshotId: `paired_anti_unification_snapshot.${
              hasher.digestHex(reversibleConstructionCompilation.constructions
                .map(construction => construction.id).sort()
                .join("\u001f")).slice(0, 40)
            }`,
            hasher
          });
        const pairedAntiUnifiedPatterns =
          (() => {
            const graphCorrelatedVariabilityModel =
              compileGraphCorrelatedVariabilityModel({
                constructions: pairedAntiUnifiedCompilation.constructions,
                hasher
              });
            const admitted = admittedPairedAntiUnifiedConstructions({
              constructions: pairedAntiUnifiedCompilation.constructions,
              model: graphCorrelatedVariabilityModel
            });
            return {
              graphCorrelatedVariabilityModel,
              admitted,
              patterns: admitted.flatMap(({ construction, admission }) =>
                compilePairedAntiUnifiedPatterns(construction, admission))
            };
          })();
        const optionalNullRealizationModel =
          compileOptionalNullRealizationModel({
            constructions: reversibleConstructionCompilation.constructions,
            hasher
          });
        const optionalNullRealizationPatterns =
          compileOptionalNullRealizationPatterns(
            optionalNullRealizationModel,
            clock.now()
          );
        const labeledReversiblePatterns = labelRecords(
          [
            ...reversibleConstructionPatterns,
            ...pairedAntiUnifiedPatterns.patterns,
            ...optionalNullRealizationPatterns
          ],
          informationLabel
        );
        if (languagePersistenceAllowed && labeledReversiblePatterns.length) {
          await deps.storage.transaction(async () => {
            if (deps.storage.languageMemory.putLanguagePatterns) {
              await deps.storage.languageMemory.putLanguagePatterns(
                labeledReversiblePatterns
              );
            } else {
              for (const pattern of labeledReversiblePatterns) {
                await deps.storage.languageMemory.putLanguagePattern(pattern);
              }
            }
          });
        }
        events.push(await append(eventFactory.create({
          episodeId,
          typeId: "RelationPromotionCompiled",
          payload: toJsonValue({
            modelId: relationPromotionModel.id,
            opaqueRoleModelId: opaqueRoleModel.id,
            roleSurfaceOrderModelId: roleSurfaceOrderModel.id,
            candidateCount: relationCandidates.length,
            promotedRelationSeedIds: relationPromotionModel.decisions
              .filter(decision => decision.promoted)
              .map(decision => decision.relationSeedId),
            decisions: relationPromotionModel.decisions.map(decision => ({
              relationSeedId: decision.relationSeedId,
              promoted: decision.promoted,
              gainNats: decision.descriptionLength.gainNats,
              recoveryGain: decision.recovery.gain,
              reasons: decision.reasons
            }))
          })
        })));
        const alignmentPayload = {
            schema: "scce.sparse_alignment_candidate_batch.v1",
            incidenceGraphId: incidenceGraph.id,
            targetIndexId: alignmentTargetIndex.id,
            evidenceCount: relationEvidence.length,
            surfaceUnitCount: alignmentSurfaceUnitCount,
            candidateCount: alignmentCandidateCount,
            maximumCandidateDegree: maximumAlignmentDegree,
            supportIds: alignmentSupportIds,
            routedSupportIds: routedAlignmentSupportIds,
            communityRoutingIds: alignmentCommunityRoutingIds,
            communityCount: alignmentCommunityRoutings.reduce(
              (sum, routing) => sum + routing.communities.length,
              0
            ),
            transportPlanIds,
            transportIterationCount,
            transportedCellCount,
            transportEvidenceAllocationIds,
            transportEvidenceAllocations: allAlignmentEvidenceAllocations,
            unresolvedTransportEvidenceCount,
            unresolvedTransportEvidenceAllocationCount,
            maximumTransportEvidenceResidual,
            evidenceMassConserved: unresolvedTransportEvidenceAllocationCount === 0,
            typedNullCostModelIds: [...typedNullCostModelIds].sort(),
            typedNullCostsCalibrated: false,
            populationOrderingModelIds: [...populationOrderingModelIds].sort(),
            crossDocumentAlignmentModelIds:
              [...crossDocumentAlignmentModelIds].sort(),
            alignmentAlternativeSetIds,
            alignmentAlternativeSets,
            coarseToFineAlignments,
            alignmentCalibrationModel,
            alignmentPromotionModel,
            alignmentHeldoutEvaluation,
            reversibleConstructions:
              reversibleConstructionCompilation.constructions,
            reversibleConstructionRejections:
              reversibleConstructionCompilation.rejections,
            pairedAntiUnifiedConstructions:
              pairedAntiUnifiedCompilation.constructions,
            pairedAntiUnifiedConstructionRejections:
              pairedAntiUnifiedCompilation.rejections,
            graphCorrelatedVariabilityModel:
              pairedAntiUnifiedPatterns.graphCorrelatedVariabilityModel,
            optionalNullRealizationModel,
            admittedPairedAntiUnifiedConstructions:
              pairedAntiUnifiedPatterns.admitted.map(row => row.construction),
            retainedAlignmentHypothesisCount,
            omittedAlignmentSearchBranchCount,
            alignmentPosteriorScope: "retained_candidate_set_only",
            exactGlobalAlignmentPosteriorClaimed: false,
            surfaceNullMass,
            graphImplicitMass,
            transportSolver: "scce.sparse_fused_unbalanced_transport.v1",
            globalOptimalityClaimed: false,
            candidateMemory: "O(|S|*K_pi)",
            denseMatrixMaterialized: false
        };
        const appendAlignmentPayload = async (payload: JsonValue): Promise<void> => {
          events.push(await append(eventFactory.create({
            episodeId,
            typeId: "SparseAlignmentCandidatesCompiled",
            payload
          })));
        };
        let inlineBytes: Uint8Array | undefined;
        try {
          inlineBytes = boundedCanonicalJsonBytes(alignmentPayload, 16 * 1024 * 1024);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
        if (inlineBytes) {
          await appendAlignmentPayload(JSON.parse(Buffer.from(inlineBytes).toString("utf8")) as JsonValue);
        } else {
          const boundedEvents = await buildBoundedAlignmentEvents({
            episodeId: String(episodeId),
            payload: alignmentPayload,
            blobs: deps.storage.blobs,
            idFactory,
            hashContent: bytes => String(idFactory.contentHash(bytes))
          });
          await appendBoundedAlignmentEvents(appendAlignmentPayload, boundedEvents);
        }
      }
      const output = `ingested ${sources} source version(s), ${evidenceCount} evidence span(s), ${sumRecord(typedObservationCounts)} typed observation(s)`;
      const invalidateRuntimeCaches = Boolean(sources || evidenceCount || graphNodes || graphEdges || graphHyperedges || languageProfiles);
      onKernelStateMutation({ episodeId, output, invalidateRuntimeCaches });
      events.push(await append(eventFactory.create({ episodeId, typeId: "EpisodeClosed", payload: { output, typedObservations: typedObservationCounts, observationRoutes: observationRouteCounts } })));

      return {
        episodeId,
        files: fileCount,
        sources,
        evidence: evidenceCount,
        promotedEvidenceIds,
        graphNodes,
        graphEdges,
        graphHyperedges,
        languageProfiles,
        relationCandidates: relationCandidates.length,
        promotedRelations: relationPromotionModel.decisions.filter(decision => decision.promoted).length,
        relationPromotionModelId: relationPromotionModel.id,
        opaqueRoleModelId: opaqueRoleModel.id,
        roleSurfaceOrderModelId: roleSurfaceOrderModel.id,
        typedObservations: typedObservationCounts,
        observationRoutes: observationRouteCounts,
        skipped,
        events
      };
    
    }
  };
}

function labelRecords<T extends { informationLabel?: InformationLabel }>(
  records: readonly T[],
  informationLabel: InformationLabel
): Array<T & { informationLabel: InformationLabel }> {
  return records.map(record => ({ ...record, informationLabel }));
}

function assertedSourceMetadata(metadata: JsonValue | undefined, admission: IngestInput["sourceAdmission"]): JsonValue {
  const existing = jsonRecord(metadata);
  return toJsonValue({
    ...existing,
    // This is intentionally written after caller metadata. A caller may
    // describe a document, but cannot elevate its assertions by supplying an
    // epistemic-state field at ingest time.
    epistemicState: "asserted",
    epistemicProvenance: {
      schema: "scce.source_assertion.v1",
      sourceClass: admission.sourceClass,
      intendedUse: admission.intendedUse,
      promotionAuthority: admission.promotionAuthority
    }
  });
}

function visualAttributesFromMetadata(metadata: unknown): { embedding: number[]; regions: number[][]; model: string } | undefined {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return undefined;
  const visual = (metadata as Record<string, unknown>).visual;
  if (!visual || typeof visual !== "object" || Array.isArray(visual)) return undefined;
  const record = visual as Record<string, unknown>;
  const embedding = Array.isArray(record.embedding) ? record.embedding.map(Number).filter(Number.isFinite) : [];
  if (!embedding.length) return undefined;
  const regions = Array.isArray(record.regions) ? record.regions.filter(Array.isArray).map(region => (region as unknown[]).map(Number).filter(Number.isFinite)) : [];
  return { embedding, regions, model: typeof record.model === "string" ? record.model : "unknown" };
}

/**
 * Prior relation observations, read only when they could change a verdict this batch is responsible for. The
 * check is one indexed aggregate over the batch's own seeds; the read it guards is the whole table.
 */
async function priorRelationObservationsFor(
  storage: ScceKernelDeps["storage"],
  candidates: readonly StructuredSemanticCandidate[]
): Promise<Awaited<ReturnType<NonNullable<ScceKernelDeps["storage"]["relationObservations"]>["list"]>>> {
  const store = storage.relationObservations;
  if (!store) return [];
  const batch = relationObservationsFromCandidates(candidates);
  if (!batch.length) return [];
  if (!store.sourceFamilyCountsForSeeds) return store.list({}).catch(() => []);
  const familyCountsOnFile = await store
    .sourceFamilyCountsForSeeds([...new Set(batch.map(row => row.relationSeedId))])
    .catch(() => undefined);
  if (!familyCountsOnFile) return store.list({}).catch(() => []);
  if (!relationPromotionNeedsPriors({ batch, familyCountsOnFile })) return [];
  return store.list({}).catch(() => []);
}
