// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.

import {createHash} from "node:crypto";
import {createScceKernel,createClock,createHasher,createIdFactory,createInMemoryDialogueMemoryStore,createRuntimeCapabilities,createConnectorCapabilityOperations,createCapabilityRegistry,createProgramLocalValidationCapability,type EvidenceSpan,type SourceVersion,type WorkspaceRecord,type WorkspaceSourceFileRecord,type WorkspaceReportRecord,type ScceStorage,type InformationLabel,type GraphNode,type GraphEdge,type Hyperedge} from "@scce/kernel";
import {storageFixtureForEvaluation} from "../../../../kernel/src/__tests__/evidence-promotion-evaluation-fixture.js";
import {capabilityRuntimeFixture} from "../../../../kernel/src/__tests__/fixtures/capability-runtime.js";
import {createWorkspaceCapabilityOperations} from "../../workspace-capability-operations.js";
import {createWorkspaceRuntime} from "../../workspace-runtime.js";
import {createApprovalSession} from "../../approval-session.js";
import {NodeBuildTestAdapter} from "../../process.js";
import {NodeFileIngestAdapter} from "../../files.js";
import type {NodeScceRuntime} from "../../runtime.js";
import type {ScceRuntimeConfig} from "../../config.js";

export function ordinaryWorkspaceProgramFixture(root:string,options:{runtimeWorkspaceRoot?:string;realClock?:boolean;persistGraph?:boolean}={}){
  const clock=createClock(options.realClock?{}:{fixedTime:1000,stepMs:1}),hasher=createHasher(),spans:EvidenceSpan[]=[],versions:SourceVersion[]=[],blobs=new Map<string,Uint8Array>();
  const recorded=storageFixtureForEvaluation({evidence:spans,clockNow:()=>clock.now()}),storage=recorded.storage;
  storage.evidence.putSourceVersion=async row=>{const index=versions.findIndex(old=>old.sourceVersionId===row.sourceVersionId);if(index<0)versions.push(row);else versions[index]=row;};
  storage.evidence.putEvidenceSpan=async row=>{const index=spans.findIndex(old=>old.id===row.id);if(index<0)spans.push(row);else spans[index]=row;};
  storage.evidence.sourceVersionsForEvidence=async ids=>versions.filter(version=>spans.some(span=>ids.includes(span.id)&&span.sourceVersionId===version.sourceVersionId));
  storage.evidence.sourceVersionById=async id=>versions.find(version=>version.sourceVersionId===id)??null;
  storage.blobs.put=async bytes=>{const hash=`sha256_${createHash("sha256").update(bytes).digest("hex")}`;blobs.set(hash,new Uint8Array(bytes));return hash as never;};
  storage.blobs.get=async hash=>{const bytes=blobs.get(hash);if(!bytes)throw new Error("canonical source absent");return bytes;};
  const workspaces:WorkspaceRecord[]=[],files:WorkspaceSourceFileRecord[]=[],reports:WorkspaceReportRecord[]=[];
  storage.workspace={putWorkspace:async row=>{workspaces.splice(0,workspaces.length,row);},getWorkspace:async id=>workspaces.find(row=>row.id===id)??null,latestWorkspace:async()=>workspaces.at(-1)??null,
   registerActionPolicy:async input=>{const row=workspaces.find(row=>row.id===input.workspaceId);if(!row||row.updatedAt!==input.expectedWorkspaceUpdatedAt)return false;const metadata=row.metadata as Record<string,any>;metadata.actionPolicies={...metadata.actionPolicies,[input.policyId]:structuredClone(input.policy)};metadata.actionPolicyRegistrations={...metadata.actionPolicyRegistrations,[input.policyId]:{expectedWorkspaceUpdatedAt:input.expectedWorkspaceUpdatedAt}};return true;},
   claimActionCall:async input=>{const row=workspaces.find(row=>row.id===input.workspaceId);if(!row||row.updatedAt!==input.expectedWorkspaceUpdatedAt)return false;const metadata=row.metadata as Record<string,any>,policy=metadata.actionPolicies?.[input.policyId],key=`${input.policyId}:${input.expectedWorkspaceUpdatedAt}`;if(policy?.maxCalls!==input.maxCalls)return false;const used=metadata.actionPolicyUsage?.[key]??0;if(used>=input.maxCalls)return false;metadata.actionPolicyUsage={...metadata.actionPolicyUsage,[key]:used+1};return true;},
   putSourceFile:async row=>{const index=files.findIndex(old=>old.workspaceId===row.workspaceId&&old.path===row.path);if(index<0)files.push(row);else files[index]=row;},listSourceFiles:async query=>files.filter(row=>!query?.workspaceId||row.workspaceId===query.workspaceId),
   putReport:async row=>{reports.push(row);},listReports:async()=>reports} as ScceStorage["workspace"];
  if(options.persistGraph){
   const nodes=new Map<string,GraphNode>(),edges=new Map<string,GraphEdge>(),hyperedges=new Map<string,Hyperedge>();
   storage.graph.upsertNode=async row=>{nodes.set(String(row.id),JSON.parse(JSON.stringify(row)) as GraphNode);};
   storage.graph.upsertEdge=async row=>{edges.set(String(row.id),JSON.parse(JSON.stringify(row)) as GraphEdge);};
   storage.graph.upsertHyperedge=async row=>{hyperedges.set(String(row.id),JSON.parse(JSON.stringify(row)) as Hyperedge);};
   const read=storage.graph.getSlice.bind(storage.graph),temporal=storage.graph.getTemporalSlice.bind(storage.graph);
   storage.graph.getSlice=async query=>({...await read(query),nodes:[...nodes.values()],edges:[...edges.values()],hyperedges:[...hyperedges.values()]});
   storage.graph.getTemporalSlice=async query=>({...await temporal(query),nodes:[...nodes.values()],edges:[...edges.values()],hyperedges:[...hyperedges.values()]});
  }
  storage.dialogueMemory=createInMemoryDialogueMemoryStore();
  storage.userModelClaims={putClaim:async()=>undefined,listClaims:async()=>[]};
  storage.taskResumption={putSnapshot:async()=>undefined,getLatestSnapshot:async()=>null};
  storage.documentGeneration={putSession:async()=>undefined,getSession:async()=>null,compareAndPutSession:async()=>({stored:true,currentUpdatedAt:null})};
  const label:InformationLabel={tenantId:"workspace-contract-test",principals:["owner"],compartments:[],exportClass:"confidential",mergePolicy:"same_owner"};
  const config={runtime:{workspaceRoot:options.runtimeWorkspaceRoot??root,tempRoot:root,maxFileBytes:1000000,maxChunkBytes:64000,allowedRoots:[root],excludedPaths:[],tools:{}},connectors:{},policy:{allowMutation:false,requireTwoPhaseCommit:true,dryRunByDefault:true,maxNetworkRequests:0,maxToolCalls:0,maxSpendCents:0,alphaRiskCeiling:0.5,encryptSecretsAtRest:true}} as unknown as ScceRuntimeConfig;
  const approvals=createApprovalSession(),ids=createIdFactory({clock,hasher,deterministicReplay:true});
  const adapter=new NodeFileIngestAdapter(config),buildTest=new NodeBuildTestAdapter(config);
  // Compose the kernel the way createNodeRuntime does: approved program
  // validation dispatches through the runtime capability service (durable
  // executive + connector/workspace operations), never straight to the
  // build/test adapter. Omitting capabilities/executive here made every
  // approved ordinary program turn fail with "runtime capability service
  // is unavailable" (HTTP 500 through the API), which production never
  // does because it always wires both. The executive journal is the
  // in-memory one from the kernel capability fixture; storage.blobs and
  // dialogue memory are this fixture's own.
  const executive=capabilityRuntimeFixture().executive();
  const capabilities=createRuntimeCapabilities({executive,blobs:storage.blobs,
   operations:[...createConnectorCapabilityOperations({buildTest,blobs:storage.blobs,
    capabilities:[...createCapabilityRegistry({process:true}).all(),createProgramLocalValidationCapability(true)]}),
    ...createWorkspaceCapabilityOperations({storage,config})],
   now:()=>clock.now(),dialogueMemory:storage.dialogueMemory});
  const kernel=createScceKernel({storage,clock,idFactory:ids,deterministicReplay:true,policy:{allowMutation:true,dryRunByDefault:false,requireTwoPhaseCommit:false,maxToolCalls:20},
   approvals,capabilities,executive,
   sourceInformationLabel:label,informationAccess:{tenantId:label.tenantId,principalId:"owner",compartments:[],maximumExportClass:"restricted"},files:{streamPath:async function*(name,options){for await(const item of adapter.streamPath(name,options))yield item.type==="file"?{...item,file:{...item.file,namespace:"custom-owner-code"}}:item;}},
   buildTest});
  const runtime=createWorkspaceRuntime({runtime:{kernel,storage,approvals,capabilities,executive} as unknown as NodeScceRuntime,config});
  return {kernel,storage,runtime,approvals,capabilities,executive,versions,spans};
}
