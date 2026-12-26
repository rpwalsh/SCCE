// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { canonicalNormalizationContract, canonicalStringify, createHasher, learnPagedSegmentationPopulations, prepareCorpusSegmentationMeasurement, type JsonValue, type BoundaryFitNumericReplay } from "@scce/kernel";
import { fixtureSegmentationScratch } from "../../../kernel/src/__tests__/fixtures/corpus-segmentation-scratch.js";
import { activateCorpusSegmentationRun, readActiveCorpusSegmentationRun, createCorpusSegmentationRun, corpusSegmentationScopeId, segmentationOrdinalKey } from "../corpus-segmentation-store.js";
import { consolidateCorpusSegmentation, loadCorpusSegmentationContextSlice, corpusSegmentationInputRecipe, prepareCorpusSegmentationInput } from "../corpus-segmentation-producer.js";
import type { PostgresStorageAdapter } from "../postgres.js";
import { corpusMembershipSqlFixture } from "./fixtures/corpus-membership-sql.js";
import { BOUNDARY_MERGE_PAGE_SCHEMA } from "../corpus-segmentation-merge-scratch.js";
import * as numericFiles from "../boundary-fit-numeric-file.js";

async function fixture(pageRows:number, corrupt=false, sourceCount=2, sharedFamily=true, initialize=true) {
  const memory=fixtureSegmentationScratch(pageRows,12000), calls:Array<{sql:string;params:unknown[]}>=[],collections=new Set<string>();
  const put=memory.putMany;memory.putMany=async(collection,rows)=>{collections.add(collection);await put(collection,rows);};
  const label={tenantId:"owner",principals:["owner"],compartments:[],exportClass:"internal" as const,mergePolicy:"same_owner" as const};
  const texts=Array.from({length:sourceCount},(_,index)=>index%2===0?`opaque alpha delta. opaque beta delta. opaque alpha delta. e\u0301?? ${index}`:`opaque alpha delta. opaque gamma delta. opaque alpha delta. ??? ${index}`);
  const owners=texts.map((text,index)=>({evidenceId:`evidence.${index}`,sourceId:`source.${index}`,sourceVersionId:`version.${index}`,
    sourceContentHash:`hash.${index}`,evidenceContentHash:`sha256_${createHash("sha256").update(text).digest("hex")}`,
    codePoints:[...text].length,sourceFamilyId:`source.${index}`,byteStart:0,byteEnd:Buffer.byteLength(text),charStart:0,charEnd:[...text].length,
    informationLabel:label,sourceInformationLabel:label}));
  let state="building", runJson:JsonValue=null, snapshot:unknown, active:JsonValue|null=null, failPublication=false;
  let leased=false;
  const pool={options:{max:2},connect:async()=>({query:async(sql:string)=>{
    if(sql.includes("pg_try_advisory_lock")){const acquired=!leased;if(acquired)leased=true;return {rows:[{acquired}]};}
    const released=leased;leased=false;return {rows:[{released}]};},release:(destroy?:boolean)=>{if(destroy)leased=false;}})};
  const storage={pool,schema:"fixture",table:(name:string)=>`"fixture"."${name}"`,requireWritableInformationLabel:()=>label,requireActiveTransaction:()=>{},
    informationAccessPredicate:(alias:string,index:number)=>({sql:`${alias}.information_label->>'tenantId'=$${index}`,params:["owner"]}),
    internedInformationAccessPredicate:(alias:string,index:number)=>({sql:`${alias}.information_label_id IN (SELECT id FROM graph_information_labels WHERE information_label->>'tenantId'=$${index})`,params:["owner"]}),
    transaction:async<T>(operation:()=>Promise<T>)=>{const previousState=state,previousActive=active;try{return await operation();}catch(error){state=previousState;active=previousActive;throw error;}},
    mutateLanguageMemory:async(sql:string,params:unknown[])=>{calls.push({sql,params});state="complete";active=JSON.parse(String(params[2]));if(failPublication)throw new Error("publication failed");return true;},
    query:async<T>(sql:string,params:unknown[]=[]):Promise<T[]>=>{ calls.push({sql,params});
      const membership = await corpusMembershipSqlFixture(sql,params,memory); if(membership) return membership as T[];
      if(sql.includes("pg_catalog.pg_class c")&&sql.includes("AS valid"))return [{valid:true}] as T[];
      if(sql.includes("INSERT INTO")&&sql.includes("(run_id,scope_id,state,run_json")){runJson=JSON.parse(String(params[2]));return [{run_id:"owned-run"}] as T[];}
      if(sql.includes("segmentation_consolidation_active")&&sql.includes("SELECT r.run_json"))return active&&params[0]===(runJson as Record<string,JsonValue>).scopeId?[{run_json:runJson,snapshot_json:snapshot,inference_json:active,fits:true}] as T[]:[];
      if(sql.includes("END AS run_json")&&!sql.includes("segmentation_consolidation_active"))return [{fits:true,run_json:runJson}] as T[];
      if(sql.includes("SELECT r.run_json"))return [{run_json:runJson}] as T[];
      if(sql.includes("SELECT r.snapshot_json"))return sql.includes("JOIN")&&(!active||state!=="complete"||(active as Record<string,JsonValue>).id!==params[1])?[]:[{snapshot_json:snapshot}] as T[];
      if(sql.startsWith("LOCK TABLE"))return [];
      if(sql.includes("SELECT r.state"))return [{state}] as T[];
      if(sql.includes("'input/inventory'")) {await memory.putMany("input/inventory",owners.map((value,index)=>({orderKey:segmentationOrdinalKey(index+1),value})));return [];}
      if(sql.includes("RETURNING order_key")){const rows=JSON.parse(String(params[2]));await memory.putMany(String(params[1]),rows);return rows.map((row:any)=>({order_key:row.orderKey})) as T[];}
      if(sql.includes("WITH selected AS"))return (params[0] as string[]).flatMap(id=>{const source=owners.find(owner=>owner.sourceVersionId===id);return source?[{fits:true,value:{sourceVersionId:source.sourceVersionId,sourceId:source.sourceId,parentSourceVersionId:null,sourceRole:"original",informationLabel:label}}]:[];}) as T[];
      if(sql.includes("SELECT e.content_hash")&&sql.includes("e.status='promoted'")){const index=owners.findIndex(owner=>owner.evidenceId===params[0]);
        return [{content_hash:owners[index]!.evidenceContentHash}] as T[];}
      if(sql.includes("FROM \"fixture\".\"blobs\" blob")){const index=owners.findIndex(owner=>owner.evidenceContentHash===params[0]);
        if(index<0)return [];const content=Buffer.from(corrupt?"changed":texts[index]!,"utf8");return [{content,byte_length:String(content.byteLength),
          range_parent_hash:null,range_start:null,range_end:null,archive_reference:null,archive:null}] as T[];}
      if(sql.includes("WITH candidate")&&sql.includes("evidence_id"))return owners.filter(owner=>owner.evidenceId>String(params[0])).slice(0,pageRows).map(row_json=>({evidence_id:row_json.evidenceId,row_json,admitted:true})) as T[];
      if(sql.includes("WITH candidate")){const rows=[];for await(const page of memory.pages({collection:String(params[1]),afterKey:String(params[2]),prefix:String(params[3]),pageRows:Number(params[4]),maxPageBytes:12000})){rows.push(...page);break;}
        return rows.map(row=>({order_key:row.orderKey,row_json:row.value,admitted:true,decoded_bytes:Buffer.byteLength(JSON.stringify(row))})) as T[];}
      if(sql.startsWith("DELETE")){await memory.deleteCollection(String(params[1]));return [];}
      if(sql.includes("SET state='fitting'")){state="fitting";snapshot=JSON.parse(String(params[1]));return [{run_id:"owned-run"}] as T[];}
      if(sql.includes("removed AS")&&sql.includes("AS authorized")){
        const authorized=state===params[1];let count=0;
        if(authorized)for(const collection of collections)if(collection.startsWith(String(params[2]))){count+=await memory.count(collection);await memory.deleteCollection(collection);}
        return [{authorized,count:String(count)}] as T[];
      }
      if(sql.includes("AS count"))return [{count:String(await memory.count(String(params[1])))}] as T[];
      throw new Error(`Unimplemented fixture SQL: ${sql.slice(0,80)}`);
    }} as unknown as PostgresStorageAdapter;
  const scope={informationLabel:label,ownerFamilyBindings:sharedFamily?owners.map(owner=>({sourceId:owner.sourceId,familyId:"one-owned-family"})):[]}, declaration={runId:"owned-run",scopeId:corpusSegmentationScopeId(scope),scope,
    normalizationContractId:canonicalNormalizationContract(createHasher()).id,recipeId:corpusSegmentationInputRecipe(28),createdAt:1};
  const bounds={pageRows,maxPageBytes:12000};
  const run=initialize?await createCorpusSegmentationRun(storage,declaration,bounds):null!;
  return {storage,run,declaration,bounds,memory,collections,calls,owners,texts,getSnapshot:()=>snapshot,getState:()=>state,getActive:()=>active,setPublicationFailure:(value:boolean)=>{failPublication=value;}};
}
it("compiles all owned Unicode windows through the real statistics producer without inflating documents or families",async()=>{
  const f=await fixture(2), cursor=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});
  const documents=[];for await(const page of cursor.documents())documents.push(...page);
  expect(documents.map(document=>document.documentId)).toEqual(f.owners.map(owner=>owner.evidenceId));
  expect(documents.every(document=>document.sourceFamilyId==="one-owned-family")).toBe(true);
  expect(cursor.sourceInventory.count).toBe(2);expect(await f.memory.count("input/coverage")).toBeGreaterThan(2);
  for(const document of documents){const statistics=cursor.statistics(document);expect(statistics.header.sourceInventory.count).toBe(1);
    const ids=[];for await(const page of statistics.sourceDocuments())ids.push(...page);expect(ids).toEqual([document.documentId]);
    expect(statistics.header.positiveMass+statistics.header.negativeMass).toBeGreaterThan(0);}
  expect(f.getState()).toBe("fitting");expect(f.getSnapshot()).toMatchObject({snapshot:{completeUnicodeCoverage:true,documentCount:2,coveredUtf16:f.texts.reduce((sum,text)=>sum+text.length,0)}});
  expect(await f.memory.count("scratch/producer/windows")).toBe(0);
  expect(f.calls.some(call=>call.sql.includes("e.status='promoted'")&&call.sql.includes("sv_label.information_label=")&&call.sql.includes("e_label.information_label="))).toBe(true);
  const inventorySql=f.calls.filter(call=>call.sql.includes("'evidenceContentHash'"));
  expect(inventorySql.length).toBeGreaterThan(0);
  expect(inventorySql.every(call=>!call.sql.includes("textSha256")&&call.sql.includes("'codePoints',e.char_end-e.char_start"))).toBe(true);
  expect(inventorySql.some(call=>/sha256\(.*text_content|char_length\(e.text_content\)/u.test(call.sql))).toBe(false);
});
it("has identical source/statistics identities across storage page sizes",async()=>{
  const results=[];
  for(const size of [1,3]){const f=await fixture(size);const cursor=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});const documents=[];
    for await(const page of cursor.documents())documents.push(...page);results.push(canonicalStringify({sourceInventory:cursor.sourceInventory,documents,context:cursor.featureContextId}));}
  expect(results[0]).toBe(results[1]);
});
it("refuses changed canonical bytes before a fit snapshot can be sealed",async()=>{
  const f=await fixture(2,true);await expect(prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28})).rejects.toThrow(/length differs|hash differs|integrity mismatch/);
  expect(f.getState()).toBe("building");expect(f.getSnapshot()).toBeUndefined();
});

it.each(["statistics-page", "documents"] as const)("releases merged temporary pages after a durable %s failure while retaining canonical partial input",async failure=>{
  const f=await fixture(2),put=f.run.putInput.bind(f.run),primary=new Error(`durable ${failure} failed`);
  f.run.putInput=async(collection,rows)=>{
    if(failure==="documents"&&collection==="documents")throw primary;
    await put(collection,rows);
    if(failure==="statistics-page"&&collection.startsWith("statistics/"))throw primary;
  };
  await expect(prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28})).rejects.toBe(primary);
  expect(await f.memory.count("scratch/producer/document.rows")).toBe(0);
  expect(await f.memory.count("scratch/producer/document.uniqueDocuments")).toBe(0);
  expect(await f.memory.count(`input/statistics/${segmentationOrdinalKey(1)}`)).toBeGreaterThan(0);
  expect(await f.memory.count("input/inventory")).toBe(f.owners.length);
  expect(await f.memory.count("input/documents")).toBe(0);
  expect(f.getState()).toBe("building");expect(f.getSnapshot()).toBeUndefined();
  f.run.putInput=put;
  const resumed=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});
  expect(resumed.documentCount).toBe(f.owners.length);
  expect(await f.memory.count("scratch/producer/document.rows")).toBe(0);
  expect(await f.memory.count("scratch/producer/document.uniqueDocuments")).toBe(0);
});

it("retains the primary durable-write error and an unknown cleanup failure while attempting the other temporary collection",async()=>{
  const f=await fixture(2),put=f.run.putInput.bind(f.run),remove=f.run.scratch.deleteCollection;
  const primary=new Error("durable document failed"),cleanup={opaque:"temporary removal failed"};let failing=false;
  f.run.putInput=async(collection,rows)=>{if(collection==="documents"){failing=true;throw primary;}await put(collection,rows);};
  f.run.scratch.deleteCollection=async collection=>{if(failing&&collection==="producer/document.rows")throw cleanup;await remove(collection);};
  let received:unknown;
  try{await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});}catch(error){received=error;}
  expect(received).toBeInstanceOf(AggregateError);
  expect((received as AggregateError).errors[0]).toBe(primary);
  const flattened=(value:unknown):unknown[]=>value instanceof AggregateError?value.errors.flatMap(flattened):[value];
  expect(flattened(received)).toContain(cleanup);
  expect(await f.memory.count("scratch/producer/document.uniqueDocuments")).toBe(0);
  expect(await f.memory.count(`input/statistics/${segmentationOrdinalKey(1)}`)).toBeGreaterThan(0);
  expect(f.getState()).toBe("building");expect(f.getSnapshot()).toBeUndefined();
});

it("reuses complete owned preparation across an owner abort without rereading source bytes",async()=>{
  const f=await fixture(2),controller=new AbortController();
  await expect(prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28,signal:controller.signal,onProgress:progress=>{
    if(progress.phase==="collecting-context"&&progress.completedOwners===1)controller.abort(new Error("owner stop"));
  }})).rejects.toThrow("owner stop");
  expect(f.getState()).toBe("building");
  const firstReads=f.calls.filter(call=>call.sql.includes("SELECT substring")&&call.params[0]==="evidence.0").length;
  const resumed=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});
  expect(resumed.documentCount).toBe(2);
  expect(f.calls.filter(call=>call.sql.includes("SELECT substring")&&call.params[0]==="evidence.0")).toHaveLength(firstReads);
});

it("fits real source observations then publishes one matched snapshot atomically and validates cold scoped reads",async()=>{
  const f=await fixture(3,false,8,false),cursor=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});
  let rootPopulationId="";for await(const page of cursor.documents()){rootPopulationId=page[0]!.statistics.populationId;break;}
  const {model}=await learnPagedSegmentationPopulations({rootPopulationId,source:cursor,namespace:"fit",featureContextId:cursor.featureContextId,maxPopulations:1});
  f.setPublicationFailure(true);
  await expect(activateCorpusSegmentationRun(f.storage,f.run,model)).rejects.toThrow("publication failed");
  expect(f.getActive()).toBeNull();expect(f.getState()).toBe("fitting");
  f.setPublicationFailure(false);await activateCorpusSegmentationRun(f.storage,f.run,model);
  expect(f.getState()).toBe("complete");
  const required={recipeId:f.run.run.recipeId,normalizationContractId:f.run.run.normalizationContractId};
  const read=await readActiveCorpusSegmentationRun(f.storage,f.run.run.scope,required,f.run.bounds);
  expect(read?.inference).toEqual(model);
  const preparation=prepareCorpusSegmentationMeasurement({documentId:"new-window",text:"novel ???"});
  const slice=await loadCorpusSegmentationContextSlice({storage:f.storage,run:f.run,measurement:preparation,expected:model});
  expect(slice.binding).toMatchObject({measurementId:preparation.id,snapshotId:model.sourceInventory.id,contextId:model.featureContextId});
  expect(Object.keys(slice.featureContext.documentCountBySurfaceFormClass).sort()).toEqual([...preparation.requiredClassIds].sort());
  expect(Object.values(slice.featureContext.documentCountBySurfaceFormClass)).toContain(0);
  await expect(readActiveCorpusSegmentationRun(f.storage,f.run.run.scope,{...required,recipeId:"different"},f.run.bounds)).rejects.toThrow(/incompatible/);
  await expect(loadCorpusSegmentationContextSlice({storage:f.storage,run:f.run,measurement:preparation,expected:{...model,featureContextId:"different"}})).rejects.toThrow(/does not match/);
  const owned=f.owners[0]!,originalDigest=owned.evidenceContentHash;
  const identityBefore={evidenceId:owned.evidenceId,sourceVersionId:owned.sourceVersionId};
  owned.evidenceContentHash=`sha256_${createHash("sha256").update("modified canonical identity").digest("hex")}`;
  await expect(readActiveCorpusSegmentationRun(f.storage,f.run.run.scope,required,f.run.bounds)).rejects.toThrow(/dependencies changed/);
  expect({evidenceId:owned.evidenceId,sourceVersionId:owned.sourceVersionId}).toEqual(identityBefore);
  owned.evidenceContentHash=originalDigest;
  expect((await readActiveCorpusSegmentationRun(f.storage,f.run.run.scope,required,f.run.bounds))?.inference.id).toBe(model.id);
  f.owners[0]!.sourceVersionId="changed-version";
  await expect(readActiveCorpusSegmentationRun(f.storage,f.run.run.scope,required,f.run.bounds)).rejects.toThrow(/dependencies changed|derivation dependencies/);
});

it("exposes one ordinary consolidation workflow with idempotent resume and declared fit-policy binding",async()=>{
  const f=await fixture(3,false,8,false,false),options={storage:f.storage,scope:f.declaration.scope,runId:"owned-run",createdAt:1,bounds:f.bounds,windowUtf16:28,maxPopulations:1};
  const created=await consolidateCorpusSegmentation(options);expect(created.alreadyComplete).toBe(false);
  const fitMerges=f.calls.filter(call=>call.sql.includes("RETURNING order_key")&&String(call.params[1]).startsWith("scratch/fit.")&&/\.rows$|\.rawRows|\.sortedRows/u.test(String(call.params[1])));
  expect(fitMerges.length).toBeGreaterThan(0);
  for(const call of fitMerges)for(const row of JSON.parse(String(call.params[2])) as Array<{value:{schema?:string}}>)expect(row.value.schema).toBe(BOUNDARY_MERGE_PAGE_SCHEMA);
  const reads=f.calls.filter(call=>call.sql.includes("SELECT substring")).length,writes=f.calls.filter(call=>call.sql.includes("INSERT INTO")).length;
  const resumed=await consolidateCorpusSegmentation({...options,resume:true});
  expect(resumed).toMatchObject({alreadyComplete:true,runId:created.runId});expect(resumed.model).toEqual(created.model);
  expect(f.calls.filter(call=>call.sql.includes("SELECT substring"))).toHaveLength(reads);
  expect(f.calls.filter(call=>call.sql.includes("INSERT INTO"))).toHaveLength(writes);
  await expect(consolidateCorpusSegmentation({...options,resume:true,maxPopulations:2})).rejects.toThrow(/declaration differs/);
});

it("binds the actual numeric fit factory and removes its file when the owner aborts during replay",async()=>{
  const f=await fixture(3,false,8,false,false),controller=new AbortController(),primary=Error("owner aborts numeric replay");
  const directory=await mkdtemp(path.join(tmpdir(),"scce-corpus-replay-abort-")),create=numericFiles.createBoundaryFitNumericFile;let files=0,pages=0;
  const spy=vi.spyOn(numericFiles,"createBoundaryFitNumericFile").mockImplementation(async(bounds):Promise<BoundaryFitNumericReplay>=>{
    const replay=await create(bounds,{directory,onFile:()=>{files++;}});return{...replay,
      pages:async function*(section,binding){for await(const page of replay.pages(section,binding)){pages++;controller.abort(primary);yield page;}}};
  });
  try{
    await expect(consolidateCorpusSegmentation({storage:f.storage,scope:f.declaration.scope,runId:"owned-run",createdAt:1,
      bounds:f.bounds,windowUtf16:28,maxPopulations:1,signal:controller.signal})).rejects.toBe(primary);
    expect(files).toBe(1);expect(pages).toBe(1);expect(await readdir(directory)).toEqual([]);
    expect(f.getState()).toBe("fitting");expect(f.getActive()).toBeNull();
  }finally{spy.mockRestore();await rm(directory,{recursive:true,force:true});}
});
it("reclaims old binary-sort levels on fitting resume without modifying immutable preparation or complete artifacts",async()=>{
  const f=await fixture(3,false,8,false,false),options={storage:f.storage,scope:f.declaration.scope,runId:"owned-run",createdAt:1,bounds:f.bounds,windowUtf16:28,maxPopulations:1};
  f.setPublicationFailure(true);await expect(consolidateCorpusSegmentation(options)).rejects.toThrow("publication failed");
  f.setPublicationFailure(false);expect(f.getState()).toBe("fitting");
  const inventory=async()=>{const rows=[];for(const collection of [...f.collections].filter(name=>name.startsWith("input/")).sort()){
    const values=[];for await(const page of f.memory.pages({collection,...f.bounds}))values.push(...page);rows.push({collection,values});}return canonicalStringify(rows);};
  const before=await inventory(),reads=f.calls.filter(call=>call.sql.includes("SELECT substring")).length;
  const old=["scratch/fit.population.0.sortedRows.sort.7.0","scratch/fit.population.0.sortedRows.sort.6.1"];
  for(const collection of [...old,"scratch/producer/windows","scratch/unrelated"])await f.memory.putMany(collection,[{orderKey:"old",value:"preserve unless leased"}]);
  // Opening through the ordinary workflow validates its original declaration before resetting scratch.
  const result=await consolidateCorpusSegmentation({...options,resume:true});
  for(const collection of old)expect(await f.memory.count(collection)).toBe(0);
  expect(await inventory()).toBe(before);expect(f.calls.filter(call=>call.sql.includes("SELECT substring"))).toHaveLength(reads);
  expect(await f.memory.count("scratch/producer/windows")).toBe(1);expect(await f.memory.count("scratch/unrelated")).toBe(1);
  const resets=f.calls.filter(call=>call.sql.includes("removed AS")&&call.sql.includes("AS authorized"));expect(resets).toHaveLength(1);expect(resets[0]!.params[2]).toBe("scratch/fit.");
  const completed=await consolidateCorpusSegmentation({...options,resume:true});expect(completed.model).toEqual(result.model);
  expect(f.calls.filter(call=>call.sql.includes("removed AS")&&call.sql.includes("AS authorized"))).toHaveLength(1);
});

it("singleflights identical in-process jobs while refusing conflicting scope or fit declarations",async()=>{
  const f=await fixture(3,false,8,false,false),options={storage:f.storage,scope:f.declaration.scope,runId:"owned-run",createdAt:1,bounds:f.bounds,windowUtf16:28,maxPopulations:1};
  const first=consolidateCorpusSegmentation(options),second=consolidateCorpusSegmentation({...options,resume:true});
  await expect(consolidateCorpusSegmentation({...options,maxPopulations:2})).rejects.toThrow(/declaration differs/);
  const [a,b]=await Promise.all([first,second]);expect(a.model.id).toBe(b.model.id);expect(a.runId).toBe(b.runId);
  expect(f.calls.filter(call=>call.sql.includes("(run_id,scope_id,state,run_json"))).toHaveLength(1);
});

it("rejects disagreement between the declared span identity and the canonical body",async()=>{
  const f=await fixture(2);f.owners[0]!.evidenceContentHash=`sha256_${createHash("sha256").update("tampered body").digest("hex")}`;
  await f.memory.putMany("input/inventory",f.owners.map((value,index)=>({orderKey:segmentationOrdinalKey(index+1),value})));
  await expect(prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28})).rejects.toThrow(/text changed|inaccessible|integrity mismatch/);
  expect(f.getState()).toBe("building");expect(f.getSnapshot()).toBeUndefined();
});

it("stores completed count pages while reclaiming pair memberships before fitting",async()=>{
  const f=await fixture(3),cursor=await prepareCorpusSegmentationInput({storage:f.storage,run:f.run,windowUtf16:28});
  expect(await f.memory.count("input/class-documents")).toBe(0);
  expect(await f.memory.count("input/context-classes")).toBe(0);
  expect(await f.memory.count("input/class-counts")).toBeGreaterThan(0);
  expect(await f.memory.count("input/context-counts")).toBeGreaterThan(0);
  expect(await f.memory.count("input/context-count-receipt")).toBe(1);
  expect(await f.memory.count("scratch/producer/class-membership")).toBe(0);
  expect(await f.memory.count("scratch/producer/context-membership")).toBe(0);
  expect(f.calls.filter(call=>call.sql.includes("exact_counts AS MATERIALIZED"))).toHaveLength(2);
  const lookups=f.calls.filter(call=>call.sql.includes("located AS MATERIALIZED")&&call.sql.includes("SELECT q.key"));
  expect(lookups.length).toBeGreaterThan(0);
  expect(lookups.every(call=>call.sql.includes("SELECT q.key,matched.order_key,matched.count,matched.page_schema,matched.end_hash")&&call.sql.includes('ORDER BY v.order_key COLLATE "C" DESC LIMIT 1) leaf')&&call.sql.includes("payload.entries->>q.key")&&!call.sql.includes("selected_pages")&&!call.sql.includes("page_members"))).toBe(true);
  for await(const page of cursor.documents())for(const document of page){
    const physical=await f.memory.count(`input/statistics/${segmentationOrdinalKey(document.ordinal)}`),logical=[];
    for await(const rows of cursor.statistics(document).rows())logical.push(...rows);
    expect(logical).toHaveLength(document.statistics.rowCount);
    expect(physical).toBeLessThan(document.statistics.rowCount);
  }
  const mergeWrites=f.calls.filter(call=>call.sql.includes("RETURNING order_key")&&String(call.params[1]).startsWith("scratch/producer/document."));
  expect(mergeWrites.length).toBeGreaterThan(0);
  for(const call of mergeWrites)for(const row of JSON.parse(String(call.params[2])) as Array<{value:{schema?:string}}>)expect(row.value.schema).toBe(BOUNDARY_MERGE_PAGE_SCHEMA);
});
