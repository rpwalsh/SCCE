// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { encodeProgramArtifactWire, programTaskArtifactsBound, sourceSpanCompletionRequestFromMetadata } from "@scce/kernel";
import { pendingProgramValidationApproval } from "./program-validation-approval.js";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { assertHydratedRuntimeReady, collectRepoFilesForCognition, createWorkspaceRuntime, executeWorkspacePatchTransaction, verifiedCompilerPlansForTurn, type StructuredPatchValidationPolicy, type StructuredPatchValidationProvider } from "@scce/adapters-node";
import type { BenchmarkInput, ConversationTurnRecord, DialogueInterpretationCorrectionInput, EventLedger, GraphSlice, JsonValue, OwnerInput, RequestedAuthority, TrainInput, TurnResult } from "@scce/kernel";
import { createProgramBehaviorValidationLedger, buildCognitiveCreditRecord, cognitiveCreditObservations, type CognitiveCreditRecord, CALIBRATION_IDS, COGNITIVE_CREDIT_SCHEMA, persistCreativeContinuationOffer, creativeContinuationDecisionFromJson, summarizeForTrace, createFrontierBroadCapabilityTasks, FRONTIER_BROAD_CAPABILITY_SUITE_ID, CALIBRATION_TASK_CLASS_IDS, buildDiscourseObjectState, buildTurnDialogueBridge, measureRequestCorpusSubject, createClock, createDialogueCognitiveMemoryV2, createHasher, dialogueOutcomeMemoryForConversation, dialogueInterpretationAdjustmentsForConversation, latestDialoguePragmaticsFromMemory, latestDialogueStyleProfile, persistDialogueTurn, projectProofBearingDialogueTurnV2, resolveDiscourseStateV2, toJsonValue, traceEvent, withheldSurfaceForTurn } from "@scce/kernel";
import { resolveWorkspaceActionContext } from "@scce/adapters-node";
import { programResponseReadiness } from "./program-response-readiness.js";
import { HttpError } from "./http-error.js";

/** Split from routes.ts (item 74): routes-turn. routes.ts is the facade; branch order and behavior unchanged. */
import { compactTurnDialogue, compactTurnResult, isRecord, optionalStringArray, previewText, stringArray, turnAnswerHasSpeech, uniqueServerStrings } from "./routes-compact.js";
import { ApiContext, DialogueShadowPersistence, HYDRATED_RUNTIME_READY_TTL_MS, HydratedRuntimeMarker, INITIAL_VISIBLE_RESPONSE_DEADLINE_MS, INITIAL_VISIBLE_RESPONSE_SCHEMA, ProductionTurnDeadline, RequestTiming, ScceTraceHandle, TurnPersistence, calibrationModelsCache, dialoguePersistenceTails, hydratedRuntimeEpochByStorage, hydratedRuntimeReadyByStorage } from "./routes-context.js";
import { json, jsonRecord } from "./routes-http.js";
import { boundedBoolean, boundedNumber, boundedString, boundedStringArray, validateJsonValue } from "./routes-validate.js";
import { WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA, WorkspacePatchApiResponse, awaitDialoguePersistence, executeWorkspaceCodingTurnPlan, parseTurnWorkspaceCodingRequest, planWorkspaceCodingPatchApiRequest, resolveWorkspacePatchValidationPolicy, workspaceCodingInputForProgramGraph, workspaceCodingPlanInput, workspacePatchValidationApprovalBinding } from "./routes-workspace-patch.js";

/** Shared turn application boundary: identical validation, readiness, dialogue and approvals for both transports. */
export async function executeApplicationTurn(
  context: ApiContext,
  body: unknown,
  requestTiming: RequestTiming,
  full = false
): Promise<{ status: number; body: string; contentType: string }> {
    const trace = (globalThis as any).__sccTrace;
    const turnStarted = Date.now();
    try {
      requestTiming.turnExecution?.signal?.throwIfAborted();
      const turn = validateTurn(body);
      const originalMetadata = isRecord(turn.metadata) ? turn.metadata as Record<string, JsonValue> : {};
      const originalRuntime = isRecord(originalMetadata.runtime) ? originalMetadata.runtime as Record<string, JsonValue> : {};
      const workspaceActionScope = originalMetadata.workspaceActionContext === undefined ? undefined
        : await resolveWorkspaceActionContext({ storage: context.runtime.storage, config: context.config }, originalMetadata.workspaceActionContext);
      const productionDeadline = createProductionTurnDeadline(requestTiming.startedMonotonicMs);
      const productionDeadlineRuntime = productionTurnDeadlineMetadata(productionDeadline);
      const workspaceCodingInput = parseTurnWorkspaceCodingRequest(
        isRecord(body) ? body.workspaceCoding : undefined,
        turn.text,
        { resolveValidationPolicy: id => resolveWorkspacePatchValidationPolicy(context, id) }
      );
      const workspaceCodingPlanningInput = workspaceCodingInput
        ? workspaceCodingPlanInput(workspaceCodingInput)
        : undefined;
      const sessionId = conversationSessionId(body);
      const conversationId = dialogueConversationId(body, sessionId);
      // A response's dialogue shadow is queued so the first visible frame stays
      // fast.  The next turn must nevertheless observe that shadow before it
      // hydrates prior state; otherwise an immediate follow-up can race the
      // write and lose the owner's newly learned referent correction.
      await awaitDialoguePersistence(conversationId);
      requestTiming.turnExecution?.signal?.throwIfAborted();
      const readinessStarted = Date.now();
      const [
        recentTurns,
        hydratedRuntime,
        workspaceCoding,
        learnedDialogueProfile,
        dialogueOutcomeMemory,
        previousDialogue,
        previousDialogueCognitiveState,
        dialogueInterpretationAdjustments,
        repoCognitionFiles
      ] = await Promise.all([
        sessionId
          ? context.runtime.storage.conversation.listTurns({ sessionId, limit: conversationContextLimit(body) })
          : Promise.resolve([]),
        hydratedRuntimeForTurn(context),
        workspaceCodingPlanningInput
          ? planWorkspaceCodingPatchApiRequest(context, {
            schemaVersion: WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA,
            input: workspaceCodingPlanningInput
          })
          : Promise.resolve(undefined),
        latestDialogueStyleProfile(context.runtime.storage.dialogueMemory, conversationId),
        dialogueOutcomeMemoryForConversation(context.runtime.storage.dialogueMemory, conversationId),
        latestDialoguePragmaticsFromMemory(context.runtime.storage.dialogueMemory, { conversationId }),
        createDialogueCognitiveMemoryV2({
          store: context.runtime.storage.dialogueMemory,
          hasher: createHasher()
        }).latest(conversationId).catch(() => undefined),
        dialogueInterpretationAdjustmentsForConversation(
          context.runtime.storage.dialogueMemory,
          conversationId
        ),
        // Phase 15: real repo cognition (issue localization, affected-test
        // prediction, tree-sitter-backed symbol/call cross-referencing) for
        // the same explicit, bounded requestedPaths the client already
        // named for coding-patch planning -- never a repo-wide scan, and
        // any failure here silently yields no repo context rather than
        // failing the turn.
        workspaceCodingPlanningInput?.requestedPaths.length
          ? createWorkspaceRuntime(context).resolveRoot()
            .then(root => collectRepoFilesForCognition(root, workspaceCodingPlanningInput.requestedPaths))
            .catch(() => [])
          : Promise.resolve([])
      ]);
      requestTiming.turnExecution?.signal?.throwIfAborted();
      traceEvent(trace, {
        stage: "turn.runtime.readiness",
        label: "api.turn",
        durationMs: Date.now() - readinessStarted,
        counts: { cached: hydratedRuntime.source === "startup_verified_cache" ? 1 : 0 },
        support: { source: hydratedRuntime.source }
      });
      const recentTurnsForMetadata = recentTurns.map(conversationTurnForMetadata);
      const recentEvidenceIds = uniqueServerStrings(recentTurns.flatMap(record => record.evidenceIds.map(String)));
      // Whether this request names a subject of its own, measured against the corpus rather than read off its
      // orthography. Asked here because the primed signal a discourse object would otherwise read is the previous
      // request's, which is how a lowercase request naming its own subject inherited the last turn's evidence.
      const requestSubject = await measureRequestCorpusSubject({ requestText: turn.text, evidence: context.runtime.storage.evidence });
      requestTiming.turnExecution?.signal?.throwIfAborted();
      const requestNamesOwnSubject = requestSubject.measured
        ? requestSubject.identities.length > 0
        : requestSubject.contentRuns.length > 0;
      traceEvent(trace, {
        stage: "turn.request.corpus_subject",
        label: "api.turn",
        counts: { identities: requestSubject.identities.length, contentRuns: requestSubject.contentRuns.length },
        support: { measured: requestSubject.measured, identities: requestSubject.identities.slice(0, 4) }
      });
      const discourseObject = sessionId && !requestNamesOwnSubject
        ? buildDiscourseObjectState({ sessionId, currentText: turn.text, recentTurns: recentTurnsForMetadata, requestSubject, now: Date.now() })
        : undefined;
      const sparseSessionFollowup = Boolean(discourseObject) && recentEvidenceIds.length > 0;
      const active = hydratedRuntime.marker;
      const workspacePlans = workspaceCoding ? verifiedCompilerPlansForTurn(workspaceCoding) : [];
      const webRequested = webLearningRequested(body);
      traceEvent(trace, { stage: "turn.input", label: "api.turn", input: previewText(turn.text), counts: { textChars: turn.text.length } });
      traceEvent(trace, { stage: "turn.runtime.start", label: "api.turn" });
      const {
        workspacePlans: _untrustedWorkspacePlans,
        workspaceActionScope: _untrustedWorkspaceActionScope,
        deadline: _untrustedDeadline,
        initialResponseDeadline: _untrustedInitialResponseDeadline,
        ...trustedOriginalRuntime
      } = originalRuntime;
      const originalDialogue = isRecord(originalMetadata.dialogue) ? originalMetadata.dialogue as Record<string, JsonValue> : {};
      const { interpretationAdjustments: _untrustedInterpretationAdjustments, cognitiveState: _untrustedCognitiveState, previousState: _untrustedPreviousState, ...trustedOriginalDialogue } = originalDialogue;
      const discourseEvidenceIds = discourseObject ? uniqueServerStrings(discourseObject.evidenceIds) : [];
      const runtimeEvidenceIds = uniqueServerStrings([
        ...optionalStringArray(originalMetadata.runtimeEvidenceIds),
        ...optionalStringArray(originalMetadata.evidenceIds),
        ...discourseEvidenceIds,
        ...(sparseSessionFollowup ? recentEvidenceIds : [])
      ]);
      const turnInput = {
        ...turn,
        metadata: {
          ...originalMetadata,
          ...(sparseSessionFollowup ? { sessionContextEvidence: true } : {}),
          runtime: {
            ...trustedOriginalRuntime,
            fastLocalEvidenceAnswer: true,
            productionBoundedAnswer: true,
            initialResponseDeadline: productionDeadlineRuntime,
            ...(sparseSessionFollowup ? { sessionContextEvidence: true } : {}),
            workspacePlans: workspacePlans.map(plan => toJsonValue(plan)),
            ...(workspaceActionScope ? { workspaceActionScope: toJsonValue(workspaceActionScope) } : {})
          },
          runtimeEvidenceIds,
          dialogue: {
            ...trustedOriginalDialogue,
            conversationId,
            ...(previousDialogue ? { previousState: toJsonValue(previousDialogue.result.state) } : {}),
            ...(previousDialogueCognitiveState ? { cognitiveState: toJsonValue(previousDialogueCognitiveState) } : {}),
            ...(dialogueInterpretationAdjustments.length ? { interpretationAdjustments: toJsonValue(dialogueInterpretationAdjustments) } : {})
          },
          ...(sessionId ? { session: { sessionId, recentTurns: recentTurnsForMetadata } } : {}),
          ...(discourseObject ? { discourse: { schema: "scce.discourse_runtime_state.v1", activeObject: toJsonValue(discourseObject), queryConcatenationUsed: false } } : {}),
          runtimePath: { hydratedRuntime: true, serverPath: true, sourceOnlySimulation: false },
          activeBrainVersion: active.activeBrainVersion,
          activeImportRunIds: active.activeImportRunIds,
          ...(repoCognitionFiles.length ? { repoFiles: toJsonValue(repoCognitionFiles) } : {})
        }
      };
      const result = await context.runtime.kernel.turn({
        ...turnInput,
        ...(requestTiming.turnExecution ? {
          runtimeControl: requestTiming.turnExecution
        } : {})
      });
      traceEvent(trace, { stage: "turn.kernel.returned", label: "api.turn", durationMs: Date.now() - turnStarted, counts: { evidence: result.evidence.length } });
      const taskActions = Array.isArray(result.actionResults) ? result.actionResults : [];
      const actionPlanIds = new Set(taskActions.flatMap(row => isRecord(row) && typeof row.planId === "string" ? [row.planId] : []));
      const pendingAction = actionPlanIds.size ? context.runtime.approvals.snapshot().pending.find(plan => actionPlanIds.has(plan.planId)) : undefined;
      const taskEffectsFailed = taskActions.some(row => isRecord(row) && ["failed", "indeterminate", "budget_exhausted"].includes(String(row.disposition)));
      const taskEffectsIncomplete = taskActions.some(row => !isRecord(row) || row.disposition !== "succeeded");
      const programReadiness = (result.requestedAuthority === "program" || turn.requestedAuthority === "program") && (!workspaceCodingPlanningInput || taskActions.length > 0)
        ? taskEffectsIncomplete ? { schema: "scce.program.response_readiness.v1", status: "not_ready" as const,
            reasonId: taskEffectsFailed ? "program.readiness.task_effects_failed" : "program.readiness.task_effects_incomplete" }
          : !programTaskArtifactsBound(result.constructGraph.program, result.actionResults)
            ? { schema: "scce.program.response_readiness.v1", status: "not_ready" as const, reasonId: "program.readiness.task_artifacts_unbound" }
            : programResponseReadiness({ program: result.constructGraph.program, buildTest: result.buildTest,construct:result.constructGraph })
        : undefined;
      // Readiness labels verification; it does not suppress an answer.
      // A built-but-unverified program (or any speech answer) returns with
      // programReadiness.status="not_ready" so callers see exactly what was
      // not verified. Decline only when there is nothing to show: no
      // speech and no program artifact. Pending validation approval and
      // failed task effects keep their existing handling.
      const hasProgramArtifact = Boolean(result.constructGraph.program?.files?.length);
      if (programReadiness && programReadiness.status !== "ready"
        && (taskEffectsFailed || (!turnAnswerHasSpeech(result.answer) && !hasProgramArtifact))) {
        const session=context.runtime.approvals?.snapshot();
        const pending = !taskEffectsFailed ? pendingAction ?? (session?pendingProgramValidationApproval({events:result.events??[],pending:session.pending}):undefined) : undefined;
        if(pending)return json({ok:false,pendingApproval:pending,programReadiness,session,
          requestedAuthority: result.requestedAuthority, ...(taskActions.length ? { actionResults: result.actionResults } : {})},202);
        traceEvent(trace, {
          stage: "turn.withheld",
          label: "api.turn.program",
          support: programReadiness
        });
        throw new HttpError(422, "runtime.declined.program_not_ready", toJsonValue(programReadiness));
      }
      if (programReadiness && programReadiness.status !== "ready") {
        const session=context.runtime.approvals?.snapshot();
        const pending = pendingAction ?? (session?pendingProgramValidationApproval({events:result.events??[],pending:session.pending}):undefined);
        if(pending)return json({ok:false,pendingApproval:pending,programReadiness,session,
          requestedAuthority: result.requestedAuthority, ...(taskActions.length ? { actionResults: result.actionResults } : {})},202);
      }
      // A program artifact can answer without a separate prose realization,
      // verified or explicitly labeled not_ready above.
      const programProposalTurn = programReadiness?.status === "ready"
        || hasProgramArtifact
        || Boolean(result.constructGraph.program && workspaceCodingPlanningInput);
      // The decline carries the turn's own typed withholding record, so a surface renders a reason instead of "".
      if (!turnAnswerHasSpeech(result.answer) && !programProposalTurn && !(Array.isArray(result.actionResults) && result.actionResults.length)) {
        const withheld = result.withheld ?? withheldSurfaceForTurn(result);
        // The decline's typed reason, in the trace: a warning string cannot say which stage withheld.
        traceEvent(trace, {
          stage: "turn.withheld",
          label: "api.turn",
          counts: {
            evidence: result.evidence.length,
            unresolvedRequirements: withheld?.unresolvedRequirementIds.length ?? 0,
            learningNeeds: withheld?.learningNeeds.length ?? 0
          },
          support: {
            episodeId: String(result.episodeId),
            reasonId: withheld?.reasonId ?? null,
            basisReasonIds: withheld?.basisReasonIds ?? [],
            truthStateId: withheld?.truthStateId ?? null,
            entailmentVerdict: withheld?.entailmentVerdict ?? null,
            epistemicForce: withheld?.epistemicForce ?? null,
            requestedAuthority: withheld?.requestedAuthority ?? null,
            unresolvedRequirementIds: withheld?.unresolvedRequirementIds ?? [],
            learningNeedIds: (withheld?.learningNeeds ?? []).map(need => need.needId),
            components: withheld?.components ?? []
          }
        });
        throw new HttpError(422, "runtime.declined.no_admissible_surface", toJsonValue(withheld ?? null));
      }
      const turnProgramCodingInput = workspaceCodingPlanningInput
        ? workspaceCodingInputForProgramGraph(workspaceCodingPlanningInput, result.constructGraph.program)
        : undefined;
      const completedWorkspaceCoding = turnProgramCodingInput && !requestTiming.turnExecution?.signal?.aborted
        ? await planWorkspaceCodingPatchApiRequest(context, {
          schemaVersion: WORKSPACE_CODING_PATCH_PLAN_REQUEST_SCHEMA,
          input: turnProgramCodingInput
        })
        : workspaceCoding;
      const workspaceExecution = workspaceCodingInput?.execution === "apply" && completedWorkspaceCoding
        ? await executeWorkspaceCodingTurnPlan(context, workspaceCodingPlanningInput!, completedWorkspaceCoding, requestTiming.turnExecution?.signal)
        : undefined;
      const calibrationStarted = Date.now();
      const calibrationCache = calibrationModelsCache(context);
      const calibrationModels = await calibrationCache.get();
      const calibrationState = calibrationCache.state();
      traceEvent(trace, {
        stage: "turn.calibration.loaded",
        label: "api.turn",
        durationMs: Date.now() - calibrationStarted,
        counts: { observations: calibrationModels.observationCount, artifactAgeMs: calibrationState.ageMs },
        support: { compiled: calibrationState.compiled, refreshing: calibrationState.refreshing, calibrationModelSetId: calibrationModels.id }
      });
      const bridgeStarted = Date.now();
      const dialogue = buildTurnDialogueBridge({
        requestText: turn.text,
        result,
        conversationId,
        turnId: String(result.episodeId),
        previousState: previousDialogue?.result.state,
        targetLanguage: turnTargetLanguage(body),
        userStyleProfile: learnedDialogueProfile,
        calibrationModels,
        calibrationTaskClass: result.calibrationTaskClass ?? CALIBRATION_TASK_CLASS_IDS.dialogueOutcome,
        outcomeMemory: dialogueOutcomeMemory
      });
      traceEvent(trace, { stage: "turn.dialogue.bridged", label: "api.turn", durationMs: Date.now() - bridgeStarted });
      // Keep the real creative offer available for a later owner outcome.
      // This is an offer ledger row, never a preference: it carries only
      // typed structural ids/features and is written on the deferred dialogue
      // tail so an immediate outcome cannot race it.
      const creativeDecision = creativeContinuationDecisionFromJson(result.creativeContinuation);
      const creditRecord = buildCognitiveCreditRecord({
        episodeId: String(result.episodeId),
        conversationId,
        taskClass: result.calibrationTaskClass ?? CALIBRATION_TASK_CLASS_IDS.dialogueOutcome,
        requestedAuthority: result.requestedAuthority,
        answer: result.answer,
        requirementField: result.requirementField,
        operatorActivations: result.operatorActivations,
        cognitiveProposals: result.cognitiveProposals,
        selectedCandidate: result.selectedCandidate,
        judge: result.judge,
        mouth: result.mouth,
        entailment: toJsonValue(result.entailment as unknown as JsonValue),
        field: toJsonValue(result.field as unknown as JsonValue),
        retrievalRoles: toJsonValue((result.retrievalRoles ?? []) as unknown as JsonValue),
        evidenceIds: result.evidence.map(span => String(span.id)),
        withheld: result.withheld ? toJsonValue(result.withheld as unknown as JsonValue) : undefined,
        runtimeMotion: result.runtimeMotion,
        answerRevision: result.answerRevision,
        corrections: result.corrections,
        timing: result.timing ? toJsonValue(result.timing as unknown as JsonValue) : undefined,
        calibrationModelSetId: calibrationModels.id,
        createdAt: Date.now()
      });
      const dialoguePersistence = enqueueDialoguePersistence(conversationId, async () => {
        // Elapsed ms until each write settles, from the moment this turn's persistence starts.
        const persistenceStarted = Date.now();
        const timing: Record<string, number> = {};
        const timed = <T>(step: string, work: Promise<T>): Promise<T> => work.then(value => { timing[step] = Date.now() - persistenceStarted; return value; });
        const [, cognitiveShadow, storedSession, creativeOffer] = await Promise.all([
          timed("dialogueTurnMs", persistDialogueTurn({
            store: context.runtime.storage.dialogueMemory,
            result: dialogue.pragmatics,
            answerGraphHash: dialogue.answerGraphHash,
            now: Date.now()
          })),
          timed("cognitiveShadowMs", persistDialogueCognitiveShadowV2({
            context,
            conversationId,
            sessionId,
            requestText: turn.text,
            result,
            now: Date.now()
          })),
          timed("sessionPairMs", sessionId
            ? persistConversationTurnPair(context, sessionId, turn, result)
            : Promise.resolve(undefined)),
          timed("creativeOfferMs", creativeDecision
            ? persistCreativeContinuationOffer({
              store: context.runtime.storage.dialogueMemory,
              decision: creativeDecision,
              sourceRecordId: String(result.episodeId),
              sourceTraceId: String(result.episodeId),
              createdAt: Date.now()
            })
            : Promise.resolve(undefined)),
          // The credit chain: one record plus one row per stage, keyed by the episode id, in one insert.
          timed("cognitiveCreditMs", persistCognitiveCredit(context, creditRecord))
        ]);
        return {
          cognitiveShadow,
          timing,
          ...(creativeOffer ? { creativeOfferId: creativeOffer.id } : {}),
          ...(storedSession === undefined ? {} : { sessionAudit: storedSession })
        };
      });
      traceEvent(trace, {
        stage: "dialogue.persistence.queued",
        label: "api.turn.dialogue",
        counts: { queued: 1 },
        support: { status: "queued", mode: "deferred_ordered", ordering: "conversation", sessionIncluded: Boolean(sessionId) }
      });
      observeDeferredDialoguePersistence(trace, dialoguePersistence);
      traceEvent(trace, {
        stage: "turn.runtime.end",
        label: "api.turn",
        durationMs: Date.now() - turnStarted,
        counts: {
          evidence: result.evidence.length,
          artifacts: result.emissionGraph.artifacts.length
        }
      });
      traceEvent(trace, {
        stage: "turn.output",
        label: "api.turn",
        output: previewText(result.answer),
        counts: {
          answerChars: result.answer.length,
          evidence: result.evidence.length,
          artifacts: result.emissionGraph.artifacts.length
        }
      });
      const webLearning = webRequested
        ? { schema: "scce.web_learning.disabled.v1", enabled: false, triggered: false, disabledReason: "local_mouth_focus" }
        : undefined;
      const turnResponse = full ? result : compactTurnResult(result);
      const dialogueResponse = compactTurnDialogue(dialogue);
      const deadlineStatus = productionTurnDeadlineStatus(
        productionDeadline,
        requestTiming.firstVisibleFrameMonotonicMs ?? performance.now()
      );
      // Only turns that answered teach the budget. A turn that produced nothing says what failure costs, and
      // fitting to failure would widen the deadline every time the system could not answer.
      observeAnsweringTurnDuration(Number(deadlineStatus.elapsedMs), Boolean(String(result.answer ?? "").trim()));
      traceEvent(trace, {
        stage: "turn.deadline.observed",
        label: "api.turn",
        durationMs: Number(deadlineStatus.elapsedMs),
        support: deadlineStatus,
        ...(deadlineStatus.status === "exceeded" ? { warnings: ["production turn exceeded its first-visible-frame deadline"] } : {})
      });
      const baseResponse = {
        ...turnResponse,
        ...(programReadiness ? {
          programReadiness: toJsonValue(programReadiness),
          programArtifacts: programReadiness.status === "ready"
            ? result.buildTest?.artifacts ?? []
            : result.constructGraph.program?.files ?? []
        } : {}),
        dialogue: dialogueResponse,
        deadline: deadlineStatus,
        persistence: {
          schema: "scce.turn_persistence.v1",
          dialogue: {
            status: "queued",
            mode: "deferred_ordered",
            durableWritesPending: true,
            ordering: "conversation"
          },
          ...(sessionId ? {
            session: {
              status: "queued",
              mode: "deferred_ordered",
              durableWritesPending: true,
              ordering: "conversation"
            }
          } : {})
        },
        ...(completedWorkspaceCoding ? { workspaceCoding: toJsonValue(completedWorkspaceCoding) } : {}),
        ...(workspaceExecution ? { workspaceExecution: toJsonValue(workspaceExecution) } : {})
      };
      const response = { ...baseResponse, ...(webLearning ? { webLearning } : {}),
        ...(pendingAction ? { pendingApproval: pendingAction, session: context.runtime.approvals.snapshot() } : {}) };
      return json(full?response:encodeProgramArtifactWire(response), pendingAction || workspaceExecution?.state === "awaiting_approval" ? 202 : 200);
    } catch (error) {
      traceEvent(trace, { stage: "turn.error", label: "api.turn", durationMs: Date.now() - turnStarted, warnings: [String(error)] });
      throw error;
    }
}

export function validateTurn(value: unknown): OwnerInput {
  if (!isRecord(value) || typeof value.text !== "string" || !value.text.trim()) throw new HttpError(400, "turn requires non-empty text");
  if (value.requestedAuthority !== undefined && !isRequestedAuthority(value.requestedAuthority)) {
    throw new HttpError(400, "turn requestedAuthority is invalid");
  }
  const text = boundedString(value.text, "text", 20000);
  const metadata = value.metadata === undefined ? undefined : validateJsonValue(value.metadata, "metadata");
  try { sourceSpanCompletionRequestFromMetadata(metadata, text); }
  catch (error) { throw new HttpError(400, error instanceof Error ? error.message : String(error)); }
  return {
    text,
    ...(value.operationId === undefined ? {} : { operationId: boundedString(value.operationId, "operationId", 256) }),
    ...(value.requestedAuthority ? { requestedAuthority: value.requestedAuthority } : {}),
    metadata
  };
}

export function isRequestedAuthority(value: unknown): value is RequestedAuthority {
  return value === "factual"
    || value === "reasoned"
    || value === "creative"
    || value === "translation"
    || value === "program"
    || value === "action";
}

export function conversationSessionId(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const raw = typeof value.sessionId === "string"
    ? value.sessionId
    : isRecord(value.metadata) && typeof value.metadata.sessionId === "string"
      ? value.metadata.sessionId
      : undefined;
  const sessionId = raw?.trim();
  if (!sessionId) return undefined;
  if (sessionId.length > 256) throw new HttpError(400, "sessionId is too long");
  return sessionId;
}

export function dialogueConversationId(value: unknown, sessionId?: string): string {
  if (!isRecord(value)) return sessionId ?? "conversation.default";
  const raw = typeof value.conversationId === "string"
    ? value.conversationId
    : isRecord(value.metadata) && typeof value.metadata.conversationId === "string"
      ? value.metadata.conversationId
      : sessionId;
  const conversationId = raw?.trim();
  if (!conversationId) return "conversation.default";
  if (conversationId.length > 256) throw new HttpError(400, "conversationId is too long");
  return conversationId;
}

export function turnTargetLanguage(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const metadata = isRecord(value.metadata) ? value.metadata : {};
  const raw = typeof value.targetLanguage === "string"
    ? value.targetLanguage
    : typeof metadata.targetLanguage === "string"
      ? metadata.targetLanguage
      : typeof metadata.targetLanguageId === "string"
        ? metadata.targetLanguageId
        : typeof metadata.locale === "string"
          ? metadata.locale
          : undefined;
  const target = raw?.trim();
  return target || undefined;
}

export function conversationContextLimit(value: unknown): number {
  if (!isRecord(value)) return 24;
  const raw = value.sessionContextLimit ?? value.contextTurns;
  const parsed = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(parsed)) return 24;
  return Math.max(0, Math.min(64, Math.floor(parsed)));
}

export function conversationTurnForMetadata(record: ConversationTurnRecord): JsonValue {
  const metadata = isRecord(record.metadata) ? record.metadata : {};
  const storedMetadata = isRecord(metadata.metadata) ? metadata.metadata : {};
  const storedDialogue = isRecord(storedMetadata.dialogue) ? storedMetadata.dialogue : {};
  const turnAct = isRecord(storedDialogue.turnAct)
    ? storedDialogue.turnAct
    : isRecord(storedMetadata.turnAct)
      ? storedMetadata.turnAct
      : undefined;
  const questionAct = isRecord(storedDialogue.questionAct)
    ? storedDialogue.questionAct
    : isRecord(storedMetadata.questionAct)
      ? storedMetadata.questionAct
      : undefined;
  return {
    id: record.id,
    sessionId: record.sessionId,
    episodeId: String(record.episodeId),
    turnIndex: record.turnIndex,
    roleId: record.roleId,
    text: record.text,
    evidenceIds: record.evidenceIds.map(String),
    sourceVersionIds: optionalStringArray(metadata.sourceVersionIds),
    ...(turnAct || questionAct ? {
      dialogue: {
        ...(turnAct ? { turnAct } : {}),
        ...(questionAct ? { questionAct } : {})
      }
    } : {}),
    createdAt: record.createdAt
  };
}

export async function hydratedRuntimeForTurn(
  context: ApiContext
): Promise<{ marker: HydratedRuntimeMarker; source: "startup_verified_cache" | "durable_verification" }> {
  const storageKey = context.runtime.storage as object;
  const epoch = hydratedRuntimeEpoch(storageKey);
  const startup = context.startupReadiness.snapshot();
  const cached = hydratedRuntimeReadyByStorage.get(storageKey);
  if (
    startup.ok
    && cached
    && cached.epoch === epoch
    && Date.now() - cached.verifiedAt <= HYDRATED_RUNTIME_READY_TTL_MS
  ) {
    return { marker: cached.marker, source: "startup_verified_cache" };
  }
  const marker = await assertHydratedRuntimeReady(context.runtime.storage);
  if (startup.ok && hydratedRuntimeEpoch(storageKey) === epoch) {
    hydratedRuntimeReadyByStorage.set(storageKey, { marker, verifiedAt: Date.now(), epoch });
  }
  return { marker, source: "durable_verification" };
}

export function rememberHydratedRuntimeMarker(context: ApiContext, status: unknown): boolean {
  if (!isRecord(status) || !isRecord(status.activeBrain)) return false;
  const activeBrainVersion = status.activeBrain.activeBrainVersion;
  const activeImportRunIds = optionalStringArray(status.activeBrain.activeImportRunIds);
  if (typeof activeBrainVersion !== "string" || !activeBrainVersion.trim() || activeImportRunIds.length === 0) return false;
  const storageKey = context.runtime.storage as object;
  const epoch = hydratedRuntimeEpoch(storageKey);
  hydratedRuntimeReadyByStorage.set(storageKey, {
    marker: { activeBrainVersion: activeBrainVersion.trim(), activeImportRunIds },
    verifiedAt: Date.now(),
    epoch
  });
  return true;
}

export function hydratedRuntimeEpoch(storageKey: object): number {
  return hydratedRuntimeEpochByStorage.get(storageKey) ?? 0;
}

export function invalidateHydratedRuntimeReadiness(context: ApiContext): void {
  const storageKey = context.runtime.storage as object;
  hydratedRuntimeEpochByStorage.set(storageKey, hydratedRuntimeEpoch(storageKey) + 1);
  hydratedRuntimeReadyByStorage.delete(storageKey);
}

export function invalidatesHydratedRuntimeReadiness(method: string | undefined, pathname: string): boolean {
  if (method !== "POST") return false;
  return pathname === "/api/db/init"
    || pathname === "/api/db/migrate"
    || pathname === "/api/ingest"
    || pathname === "/api/ingest/github"
    || pathname === "/api/codebase/ingest"
    || pathname === "/api/workspace/init"
    || pathname === "/api/workspace/ingest"
    || pathname === "/api/train";
}

/**
 * What a turn is given to answer in, fitted to what answering has actually cost.
 *
 * This was a declared ten seconds. A deadline that is invented rather than measured is wrong in both directions at
 * once: it refuses work the system needed in order to answer, and it waits on work that was never going to finish.
 * The server already knows what an answer costs, because it times every turn it completes.
 *
 * Durations of turns that produced an answer are split into two classes by Otsu -- the same parameter-free split
 * used for corpus concentration and language membership -- and the budget is the boundary. That admits the
 * population that answers and cuts the tail that does not, without anyone choosing a percentile. Until enough turns
 * have been observed the bootstrap below is used, and it is reported as a bootstrap rather than as a measurement.
 */
export const answeringTurnDurationsMs: number[] = [];
/** Cost bound on the observation window, not a modeling parameter: the fit reads recent behaviour, not all history. */
export const ANSWERING_TURN_WINDOW = 256;
/** Below this many observations the split is noise, so the bootstrap stands. Two classes need members on both sides. */
export const ANSWERING_TURN_MINIMUM = 24;

export function observeAnsweringTurnDuration(totalMs: number, answered: boolean): void {
  if (!answered || !Number.isFinite(totalMs) || totalMs <= 0) return;
  answeringTurnDurationsMs.push(totalMs);
  if (answeringTurnDurationsMs.length > ANSWERING_TURN_WINDOW) answeringTurnDurationsMs.shift();
}

export function fittedTurnBudgetMs(): { budgetMs: number; source: "otsu_fit_observed_turns" | "bootstrap"; observations: number } {
  const observations = answeringTurnDurationsMs.length;
  if (observations < ANSWERING_TURN_MINIMUM) {
    return { budgetMs: INITIAL_VISIBLE_RESPONSE_DEADLINE_MS, source: "bootstrap", observations };
  }
  const split = otsuSplit(answeringTurnDurationsMs);
  // The boundary must still admit the slowest turn of the fast class, which is what the split means.
  const admitted = answeringTurnDurationsMs.filter(value => value <= split);
  const budgetMs = Math.ceil(Math.max(split, ...admitted));
  return { budgetMs, source: "otsu_fit_observed_turns", observations };
}

/** Otsu's threshold: the split maximizing between-class variance of the observed values. Parameter-free. */
export function otsuSplit(values: readonly number[]): number {
  const bins = 256;
  let ceiling = 0;
  for (const value of values) if (value > ceiling) ceiling = value;
  if (!(ceiling > 0)) return INITIAL_VISIBLE_RESPONSE_DEADLINE_MS;
  const histogram = new Array<number>(bins).fill(0);
  for (const value of values) {
    const bin = Math.min(bins - 1, Math.floor((value / ceiling) * bins));
    histogram[bin] = (histogram[bin] ?? 0) + 1;
  }
  let weighted = 0;
  for (let bin = 0; bin < bins; bin += 1) weighted += bin * (histogram[bin] ?? 0);
  let belowWeight = 0;
  let belowWeighted = 0;
  let best = -1;
  let bestBin = 0;
  for (let bin = 0; bin < bins; bin += 1) {
    belowWeight += histogram[bin] ?? 0;
    if (!belowWeight) continue;
    const aboveWeight = values.length - belowWeight;
    if (!aboveWeight) break;
    belowWeighted += bin * (histogram[bin] ?? 0);
    const belowMean = belowWeighted / belowWeight;
    const aboveMean = (weighted - belowWeighted) / aboveWeight;
    const between = belowWeight * aboveWeight * (belowMean - aboveMean) * (belowMean - aboveMean);
    if (between > best) { best = between; bestBin = bin; }
  }
  return ((bestBin + 1) / bins) * ceiling;
}

export function createProductionTurnDeadline(startedMonotonicMs: number): ProductionTurnDeadline {
  const fitted = fittedTurnBudgetMs();
  const deadlineMonotonicMs = startedMonotonicMs + fitted.budgetMs;
  return {
    schema: INITIAL_VISIBLE_RESPONSE_SCHEMA,
    clock: "node.performance.v1",
    budgetMs: fitted.budgetMs,
    budgetSource: fitted.source,
    budgetObservations: fitted.observations,
    startedMonotonicMs,
    deadlineMonotonicMs
  };
}

export function productionTurnDeadlineMetadata(deadline: ProductionTurnDeadline): Record<string, JsonValue> {
  const propagatedAtMonotonicMs = performance.now();
  return {
    schema: deadline.schema,
    clock: deadline.clock,
    budgetMs: deadline.budgetMs,
    startedMonotonicMs: deadline.startedMonotonicMs,
    deadlineMonotonicMs: deadline.deadlineMonotonicMs,
    propagatedAtMonotonicMs,
    remainingMs: Math.max(0, deadline.deadlineMonotonicMs - propagatedAtMonotonicMs)
  };
}

export function productionTurnDeadlineStatus(
  deadline: ProductionTurnDeadline,
  firstVisibleFrameMonotonicMs: number
): Record<string, JsonValue> {
  const observedAtMonotonicMs = performance.now();
  const elapsedMs = Math.max(0, observedAtMonotonicMs - deadline.startedMonotonicMs);
  const firstVisibleFrameMs = Math.max(
    0,
    firstVisibleFrameMonotonicMs - deadline.startedMonotonicMs
  );
  return {
    schema: deadline.schema,
    budgetMs: deadline.budgetMs,
    elapsedMs,
    firstVisibleFrameMs,
    completionMs: elapsedMs,
    remainingMs: Math.max(0, deadline.deadlineMonotonicMs - firstVisibleFrameMonotonicMs),
    status: firstVisibleFrameMonotonicMs <= deadline.deadlineMonotonicMs ? "met" : "exceeded",
    contract: "time_to_first_visible_frame",
    outputSource: "runtime"
  };
}

/**
 * CRITICAL fix: `dialoguePersistenceTails` self-cleans each entry once its
 * chain resolves, so it is bounded by concurrent in-flight conversations,
 * not total historical ones -- but a burst of many distinct, attacker- or
 * client-influenceable `conversationId` values arriving faster than real
 * Postgres writes can drain could still grow it without an explicit
 * ceiling. Once the map is at this cap, a genuinely new conversationId
 * (nothing to order against yet, since it has no existing entry) is
 * persisted directly instead of being added to the ordering map -- the
 * real write always still happens, only the cross-turn ordering
 * bookkeeping for a brand-new key is skipped, and the map itself can
 * never grow past this size.
 */
/** One multi-row insert where the store offers it; otherwise the same rows one at a time. */
export async function persistCognitiveCredit(context: ApiContext, record: CognitiveCreditRecord): Promise<void> {
  const store = context.runtime.storage.dialogueMemory;
  const rows = cognitiveCreditObservations(record);
  if (store.putCalibrationObservations) {
    await store.putCalibrationObservations(rows);
    return;
  }
  for (const row of rows) await store.putCalibrationObservation(row);
}

/** Reads back the persisted credit record for an episode, so a grader can stamp it after a restart. */
export async function loadCognitiveCreditRecord(context: ApiContext, episodeId: string): Promise<CognitiveCreditRecord | undefined> {
  const rows = await context.runtime.storage.dialogueMemory.listCalibrationObservations({
    calibrationId: CALIBRATION_IDS.turnCognitiveCredit,
    sourceRecordId: episodeId,
    limit: 8
  });
  for (const row of rows) {
    const value = row.metadata;
    if (isRecord(value) && value.schema === COGNITIVE_CREDIT_SCHEMA) return value as unknown as CognitiveCreditRecord;
  }
  return undefined;
}

export const DIALOGUE_PERSISTENCE_TAILS_MAX_ENTRIES = 5000;

export function enqueueDialoguePersistence<T>(
  conversationId: string,
  persist: () => Promise<T>
): Promise<T> {
  if (!dialoguePersistenceTails.has(conversationId) && dialoguePersistenceTails.size >= DIALOGUE_PERSISTENCE_TAILS_MAX_ENTRIES) {
    return persist();
  }
  const previous = dialoguePersistenceTails.get(conversationId) ?? Promise.resolve();
  const ready = previous
    .catch(() => undefined)
    .then(() => new Promise<void>(resolve => setImmediate(resolve)));
  const current = ready.then(persist);
  const tail = current.then(() => undefined, () => undefined);
  dialoguePersistenceTails.set(conversationId, tail);
  void tail.then(() => {
    if (dialoguePersistenceTails.get(conversationId) === tail) dialoguePersistenceTails.delete(conversationId);
  });
  return current;
}

export async function drainDeferredDialoguePersistence(): Promise<{ drainedConversations: number }> {
  let drainedConversations = 0;
  while (dialoguePersistenceTails.size > 0) {
    const pending = [...dialoguePersistenceTails.values()];
    drainedConversations += pending.length;
    await Promise.all(pending);
  }
  return { drainedConversations };
}

export function observeDeferredDialoguePersistence(trace: ScceTraceHandle, persistence: Promise<TurnPersistence>): void {
  void persistence.then(persisted => {
    const cognitiveShadow = persisted.cognitiveShadow;
    traceEvent(trace, {
      stage: "dialogue.persistence.completed",
      label: "api.turn.dialogue",
      counts: { queued: 0, persisted: cognitiveShadow.counts.persisted ?? 0, ...persisted.timing },
      support: { status: cognitiveShadow.warning ? "completed_with_warning" : "completed", mode: "deferred_ordered" },
      ...(cognitiveShadow.warning ? { warnings: [cognitiveShadow.warning] } : {})
    });
    traceDialogueShadow(trace, cognitiveShadow);
    if (cognitiveShadow.warning) writeDeferredPersistenceError(cognitiveShadow.warning);
  }, error => {
    const warning = error instanceof Error ? error.stack ?? error.message : String(error);
    traceEvent(trace, {
      stage: "dialogue.persistence.error",
      label: "api.turn.dialogue",
      counts: { queued: 0, persisted: 0 },
      support: { status: "error", mode: "deferred_ordered" },
      warnings: [warning]
    });
    writeDeferredPersistenceError(warning);
  });
}

export function traceDialogueShadow(trace: ScceTraceHandle, cognitiveShadow: DialogueShadowPersistence): void {
  traceEvent(trace, {
    stage: "dialogue.shadow",
    label: "api.turn.discourse-v2",
    counts: cognitiveShadow.counts,
    support: cognitiveShadow.support,
    ...(cognitiveShadow.warning ? { warnings: [cognitiveShadow.warning] } : {})
  });
}

export function writeDeferredPersistenceError(error: string): void {
  process.stderr.write(`SCCE deferred dialogue persistence failed: ${String(summarizeForTrace(error, 2000))}\n`);
}

export async function persistDialogueCognitiveShadowV2(input: {
  context: ApiContext;
  conversationId: string;
  sessionId?: string;
  requestText: string;
  result: TurnResult;
  now: number;
}): Promise<{ counts: Record<string, number>; support: Record<string, unknown>; warning?: string }> {
  try {
    const hasher = createHasher();
    const memory = createDialogueCognitiveMemoryV2({
      store: input.context.runtime.storage.dialogueMemory,
      hasher
    });
    // Elapsed ms at each phase: this deferred work coincided with 6 s stalls in unrelated turns.
    const phaseStarted = Date.now();
    const phases: Record<string, number> = {};
    const phase = (step: string) => { phases[step] = Date.now() - phaseStarted; };
    const previousState = await memory.latest(input.conversationId);
    phase("latestMs");
    // The production kernel persists this exact proof-bearing resolver state
    // before returning the turn. The API shadow is retained for adapters and
    // test kernels that do not own the production runtime, but must not write
    // a second state for the same turn (which would advance the durable head
    // without a new observation and make a restart restore the wrong index).
    if (previousState?.turnId === String(input.result.episodeId)) {
      return {
        counts: { persisted: 0, alreadyPersisted: 1, ...phases },
        support: {
          schema: "scce.dialogue_cognitive_shadow_projection.v2",
          status: "already_persisted",
          stateId: previousState.id,
          turnIndex: previousState.turnIndex,
          queryConcatenationUsed: false
        }
      };
    }
    const interpretationAdjustments = await dialogueInterpretationAdjustmentsForConversation(
      input.context.runtime.storage.dialogueMemory,
      input.conversationId
    );
    phase("interpretationFeedbackMs");
    const proofEvidenceIds = uniqueServerStrings(input.result.entailment.proof.evidenceIds.map(String));
    const graph: GraphSlice = proofEvidenceIds.length
      ? await input.context.runtime.storage.graph.getSlice({
        evidenceIds: input.result.entailment.proof.evidenceIds,
        radius: 1,
        limitNodes: 128,
        limitEdges: 256,
        allowLatestFallback: false
      })
      : { nodes: [], edges: [], hyperedges: [], bounded: true, query: { evidenceIds: [] } };
    phase("sliceMs");
    const projection = projectProofBearingDialogueTurnV2({
      conversationId: input.conversationId,
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      turnId: String(input.result.episodeId),
      turnIndex: (previousState?.turnIndex ?? 0) + 1,
      roleId: "session.role.owner",
      surfaceHash: hasher.digestHex(input.requestText),
      result: input.result,
      graph,
      previousState,
      hasher
    });
    phase("projectMs");
    if (projection.status === "not_observed") {
      return {
        counts: { evidence: proofEvidenceIds.length, graphNodes: graph.nodes.length, persisted: 0, ...phases },
        support: {
          schema: projection.schema,
          status: projection.status,
          reasonId: projection.reasonId,
          queryConcatenationUsed: false
        }
      };
    }
    const resolution = resolveDiscourseStateV2({
      observation: projection.observation,
      previousState,
      referents: projection.referents,
      topics: projection.topics,
      routeSignals: projection.routeSignals,
      provenanceBindings: projection.provenanceBindings,
      interpretationAdjustments,
      hasher
    });
    phase("resolveMs");
    const persistence = await memory.persist(resolution.state, input.now, previousState ?? null);
    phase("persistMs");
    return {
      counts: {
        evidence: proofEvidenceIds.length,
        graphNodes: graph.nodes.length,
        mentions: projection.observation.mentions.length,
        routeSignals: projection.routeSignals.length,
        interpretationAdjustments: interpretationAdjustments.length,
        persisted: persistence.result.stored ? 1 : 0,
        ...phases
      },
      support: {
        schema: projection.schema,
        status: persistence.result.stored ? "persisted" : "persistence_conflict",
        stateId: resolution.state.id,
        turnIndex: resolution.state.turnIndex,
        expectedStateId: previousState?.id ?? null,
        expectedTurnIndex: previousState?.turnIndex ?? null,
        currentStateId: persistence.result.currentStateId,
        currentTurnIndex: persistence.result.currentTurnIndex,
        persistenceReason: persistence.result.reason,
        queryConcatenationUsed: false
      }
    };
  } catch (error) {
    return {
      counts: { persisted: 0 },
      support: {
        schema: "scce.dialogue_cognitive_shadow_projection.v2",
        status: "shadow_error",
        queryConcatenationUsed: false
      },
      warning: error instanceof Error ? error.message : String(error)
    };
  }
}

export async function persistConversationTurnPair(context: ApiContext, sessionId: string, turn: OwnerInput, result: TurnResult): Promise<JsonValue> {
  const createdAt = Date.now();
  const owner: ConversationTurnRecord = {
    id: conversationTurnId(sessionId, result.episodeId, "session.role.owner", createdAt * 10, turn.text),
    sessionId,
    episodeId: result.episodeId,
    turnIndex: createdAt * 10,
    roleId: "session.role.owner",
    text: turn.text,
    evidenceIds: [],
    metadata: conversationStoredMetadata(turn.metadata),
    createdAt
  };
  const assistant: ConversationTurnRecord = {
    id: conversationTurnId(sessionId, result.episodeId, "session.role.assistant", createdAt * 10 + 1, result.answer),
    sessionId,
    episodeId: result.episodeId,
    turnIndex: createdAt * 10 + 1,
    roleId: "session.role.assistant",
    text: result.answer,
    evidenceIds: result.evidence.map(span => span.id),
    metadata: {
      schema: "scce.conversation_turn.assistant.v1",
      assistantForce: result.assistantForce ?? null,
      epistemicForce: result.epistemicForce,
      sourceVersionIds: uniqueServerStrings(result.evidence.map(span => String(span.sourceVersionId))),
      discourseObject: result.discourseObject ?? null
    },
    createdAt: createdAt + 1
  };
  await context.runtime.storage.conversation.putTurn(owner);
  await context.runtime.storage.conversation.putTurn(assistant);
  return {
    schema: "scce.session_context.v1",
    sessionId,
    storedTurns: 2,
    ownerTurnId: owner.id,
    assistantTurnId: assistant.id,
    contextEvidence: result.evidence.filter(span => String(span.id).startsWith("evidence_session_")).length
  };
}

export function conversationTurnId(sessionId: string, episodeId: unknown, roleId: string, turnIndex: number, text: string): string {
  const hash = createHash("sha256").update(`${sessionId}\n${String(episodeId)}\n${roleId}\n${turnIndex}\n${text}`).digest("hex");
  return `conversation_turn_${hash.slice(0, 48)}`;
}

export function conversationStoredMetadata(metadata: JsonValue | undefined): JsonValue {
  const record = isRecord(metadata) ? { ...metadata as Record<string, JsonValue> } : {};
  delete record.session;
  return { schema: "scce.conversation_turn.owner.v1", metadata: record };
}

export function webLearningRequested(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return value.web === true || (isRecord(value.webLearning) && value.webLearning.enabled === true);
}

export function validateBenchmark(value: unknown): BenchmarkInput {
  if (!isRecord(value)) throw new HttpError(400, "benchmark body must be an object");
  // A named suite is the server's own preregistered task set, so it is built here rather than accepted from the caller.
  if (value.suite !== undefined) {
    if (value.suite !== FRONTIER_BROAD_CAPABILITY_SUITE_ID) throw new HttpError(400, "suite is not a known benchmark suite");
    return { tasks: createFrontierBroadCapabilityTasks() };
  }
  const tasks = value.tasks === undefined ? undefined : validateBenchmarkTasks(value.tasks, "tasks");
  const config = value.config === undefined ? undefined : validateBenchmarkConfig(value.config);
  if (!tasks && !config) throw new HttpError(400, "benchmark requires tasks or config");
  return { tasks, config };
}

export function validatePromotion(value: unknown): NonNullable<TrainInput["config"]["promotion"]> {
  if (!isRecord(value)) throw new HttpError(400, "config.promotion must be an object");
  return {
    minTrust: value.minTrust === undefined ? undefined : boundedNumber(value.minTrust, "config.promotion.minTrust", 0, 1),
    namespaces: value.namespaces === undefined ? undefined : boundedStringArray(value.namespaces, "config.promotion.namespaces", 64, 256)
  };
}

export function validatePolicyPatch(value: unknown): NonNullable<TrainInput["config"]["policy"]> {
  if (!isRecord(value)) throw new HttpError(400, "config.policy must be an object");
  const out: NonNullable<TrainInput["config"]["policy"]> = {};
  if (value.allowMutation !== undefined) out.allowMutation = boundedBoolean(value.allowMutation, "config.policy.allowMutation");
  if (value.requireTwoPhaseCommit !== undefined) out.requireTwoPhaseCommit = boundedBoolean(value.requireTwoPhaseCommit, "config.policy.requireTwoPhaseCommit");
  if (value.dryRunByDefault !== undefined) out.dryRunByDefault = boundedBoolean(value.dryRunByDefault, "config.policy.dryRunByDefault");
  if (value.maxNetworkRequests !== undefined) out.maxNetworkRequests = Math.floor(boundedNumber(value.maxNetworkRequests, "config.policy.maxNetworkRequests", 0, 10000));
  if (value.maxToolCalls !== undefined) out.maxToolCalls = Math.floor(boundedNumber(value.maxToolCalls, "config.policy.maxToolCalls", 0, 10000));
  if (value.maxSpendCents !== undefined) out.maxSpendCents = Math.floor(boundedNumber(value.maxSpendCents, "config.policy.maxSpendCents", 0, 100000));
  if (value.alphaRiskCeiling !== undefined) out.alphaRiskCeiling = boundedNumber(value.alphaRiskCeiling, "config.policy.alphaRiskCeiling", 0, 1);
  if (value.encryptSecretsAtRest !== undefined) out.encryptSecretsAtRest = boundedBoolean(value.encryptSecretsAtRest, "config.policy.encryptSecretsAtRest");
  return out;
}

export function validateBenchmarkConfig(value: unknown): NonNullable<BenchmarkInput["config"]> {
  if (!isRecord(value)) throw new HttpError(400, "benchmark config must be an object");
  return {
    tasks: value.tasks === undefined ? undefined : validateBenchmarkTasks(value.tasks, "config.tasks"),
    metadata: value.metadata === undefined ? undefined : validateJsonValue(value.metadata, "config.metadata")
  };
}

export function validateBenchmarkTasks(value: unknown, label: string): NonNullable<BenchmarkInput["tasks"]> {
  if (!Array.isArray(value)) throw new HttpError(400, `${label} must be an array`);
  if (value.length > 200) throw new HttpError(400, `${label} may contain at most 200 tasks`);
  return value.map((task, index) => validateBenchmarkTask(task, `${label}[${index}]`));
}

export function validateBenchmarkTask(value: unknown, label: string): NonNullable<BenchmarkInput["tasks"]>[number] {
  if (!isRecord(value)) throw new HttpError(400, `${label} must be an object`);
  const out: NonNullable<BenchmarkInput["tasks"]>[number] = {
    id: boundedString(value.id, `${label}.id`, 256),
    input: boundedString(value.input, `${label}.input`, 20000)
  };
  if (value.caseType !== undefined) {
    const caseType = boundedString(value.caseType, `${label}.caseType`, 64);
    if (!["SmokeCase", "FactualEvidenceCase", "ContradictionCase", "SemanticEntailmentCase", "TranslationCase", "ProgramArtifactCase", "LearningAcquisitionCase"].includes(caseType)) throw new HttpError(400, `${label}.caseType is not supported`);
    out.caseType = caseType as NonNullable<typeof out.caseType>;
  }
  if (value.criteria !== undefined) out.criteria = validateJsonValue(value.criteria, `${label}.criteria`);
  if (value.expectedEvidence !== undefined) out.expectedEvidence = boundedStringArray(value.expectedEvidence, `${label}.expectedEvidence`, 128, 512);
  if (value.expectedArtifacts !== undefined) out.expectedArtifacts = boundedStringArray(value.expectedArtifacts, `${label}.expectedArtifacts`, 128, 512);
  return out;
}


export async function validatedInterpretationCorrection(input: {
  store: ApiContext["runtime"]["storage"]["dialogueMemory"];
  conversationId: string;
  turnId: string;
  value: unknown;
}): Promise<DialogueInterpretationCorrectionInput | undefined> {
  if (input.value === undefined) return undefined;
  const value = jsonRecord(input.value);
  const mentionId = typeof value.mentionId === "string" && value.mentionId.trim() ? value.mentionId.trim() : undefined;
  const preferredReferentId = typeof value.preferredReferentId === "string" && value.preferredReferentId.trim()
    ? value.preferredReferentId.trim()
    : undefined;
  if (!mentionId || !preferredReferentId) throw new HttpError(422, "interpretationCorrection requires mentionId and preferredReferentId");
  const memory = createDialogueCognitiveMemoryV2({ store: input.store, hasher: createHasher() });
  const [state, replay] = await Promise.all([
    memory.latest(input.conversationId),
    latestDialoguePragmaticsFromMemory(input.store, { conversationId: input.conversationId, turnId: input.turnId })
  ]);
  if (!state || state.turnId !== input.turnId || !replay || replay.turnId !== input.turnId) {
    throw new HttpError(422, "interpretationCorrection must target the persisted corrected turn");
  }
  const binding = state.bindings.find(candidate => candidate.mentionId === mentionId);
  if (!binding || !binding.admitted) throw new HttpError(422, "interpretationCorrection must target an admitted typed binding");
  const preferred = binding.alternatives.find(candidate => candidate.referentId === preferredReferentId && candidate.hardAdmissible);
  if (!preferred) {
    throw new HttpError(422, "interpretationCorrection preferred referent is not a typed candidate for the corrected mention");
  }
  const rejected = state.referents.find(referent => referent.id === binding.referentId);
  if (!rejected) throw new HttpError(422, "interpretationCorrection selected referent is missing from persisted state");
  return {
    semanticRoleIds: rejected.semanticRoleIds,
    requestedSlotIds: binding.inheritedSlotBindings.map(slot => slot.slotId),
    learnedFrameIds: rejected.learnedFrameIds,
    scopeIds: rejected.scopeIds,
    rejectedReferentIds: [rejected.id],
    preferredReferentIds: [preferredReferentId],
    supportMass: preferred.confidence,
    contradictionMass: binding.confidence
  };
}

export async function recordProgramBehaviorLearning(
  events: EventLedger | undefined,
  workspaceId: string,
  validationPolicyId: string,
  validationPolicy: StructuredPatchValidationPolicy,
  validationProvider: StructuredPatchValidationProvider,
  receipt: Awaited<ReturnType<typeof executeWorkspacePatchTransaction>>
): Promise<WorkspacePatchApiResponse["behaviorLearning"]> {
  if (!events) return undefined;
  if (!receipt.validation?.executedChecks?.some(check => check.checkId === "tests")) return { state: "not_applicable" };
  try {
    const ledger = programBehaviorValidationLedger(events);
    const binding = await ledger.loadPlan({ workspaceId, planHash: receipt.planHash });
    if (!binding) return { state: "not_applicable" };
    const supports = await ledger.recordExecution({
      workspaceId,
      planHash: receipt.planHash,
      validationPolicyId,
      validationBindingHash: workspacePatchValidationApprovalBinding(validationPolicy, validationProvider),
      receipt: {
        planHash: receipt.planHash,
        transactionReceiptHash: receipt.receiptHash,
        validationEvidenceHash: receipt.validation.evidenceHash,
        commandOutcomes: receipt.validation.executedChecks.map(check => ({
          checkId: check.checkId,
          commandIndex: check.commandIndex,
          commandEvidenceHash: check.commandEvidenceHash,
          executed: true,
          passed: true
        }))
      }
    });
    return { state: "recorded", supportIds: supports.map(support => support.id) };
  } catch (error) {
    return { state: "persistence_failed", reason: error instanceof Error ? error.message : String(error) };
  }
}

export function programBehaviorValidationLedger(events: EventLedger) {
  const clock = createClock();
  const hasher = createHasher();
  return createProgramBehaviorValidationLedger({
    events,
    clock,
    hasher
  });
}

/** The translation pair a corrected outcome may carry, or nothing when the correction was not a translation. */
export function translationCorrectionInput(body: Record<string, unknown>): {
  sourceLanguage: string;
  targetLanguage: string;
  sourceText: string;
  generatedTranslation: string;
  correctedTranslation: string;
  protectedTerms: string[];
  changedTerms: Array<{ original: string; corrected: string; reason: string }>;
  sourceProfileId: string;
  targetProfileId: string;
} | undefined {
  const text = (key: string): string => (typeof body[key] === "string" ? String(body[key]).trim() : "");
  const sourceLanguage = text("sourceLanguage");
  const targetLanguage = text("targetLanguage");
  const sourceText = text("sourceText");
  const generatedTranslation = text("generatedTranslation");
  const correctedTranslation = text("correctionText") || text("correctedTranslation");
  if (!sourceLanguage || !targetLanguage || !sourceText || !generatedTranslation || !correctedTranslation) return undefined;
  const changed = Array.isArray(body.changedTerms) ? body.changedTerms.filter(isRecord) : [];
  return {
    sourceLanguage,
    targetLanguage,
    sourceText,
    generatedTranslation,
    correctedTranslation,
    protectedTerms: Array.isArray(body.protectedTerms) ? stringArray(body.protectedTerms) : [],
    changedTerms: changed.map(row => ({
      original: typeof row.original === "string" ? row.original : "",
      corrected: typeof row.corrected === "string" ? row.corrected : "",
      reason: typeof row.reason === "string" ? row.reason : "owner_correction"
    })).filter(row => row.original && row.corrected),
    sourceProfileId: text("sourceProfileId") || `language.profile.${sourceLanguage}`,
    targetProfileId: text("targetProfileId") || `language.profile.${targetLanguage}`
  };
}
