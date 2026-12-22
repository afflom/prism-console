import assert from 'node:assert/strict';
const offsets={"compileId":15858968,"compileArgs":15858972,"compileRecord":15858980,"compileIndex":15858976};
export const services=['compiler.start','compiler.continue','compiler.finish'];
export function initialize(memory,store,c){
 const view=new DataView(memory.buffer);
 new Uint8Array(memory.buffer,1462160,360).fill(0);
 for(const [k,offset] of Object.entries(offsets)){
   if(k==='compileIndex')view.setUint8(offset,+!!c[k]);
   else view.setInt32(offset,store(structuredClone(c[k])),true);
 }
}
export function readEntry(memory,get){
 const view=new DataView(memory.buffer);
 return Object.fromEntries(Object.entries(offsets).map(([k,a])=>[k,k==='compileIndex'?view.getUint8(a):get(view.getInt32(a,true))]));
}
const envelope=(name,args)=>({method:'POST',pathname:'/mcp',bodyText:JSON.stringify({jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args},id:19})});
const args={action:'rebuild_workspace'},recordUuid='face'.repeat(20);
const check=(r,id)=>{assert.equal(r.op,'respond');assert.equal(r.status,200);const rpc=JSON.parse(r.body);assert.equal(rpc.id,id);return rpc.result.structuredContent};
export function examples(recordingInput=false){
 const tests=[];
 const add=(method,args,state,test)=>tests.push({name:'compiler.'+method,args,context:{entryFixture:true,...state},test});
 const stale={compileId:12,compileArgs:{action:'stale'},compileRecord:recordUuid,compileIndex:true};
 for(const request of [args,{action:'assemble_kernel_bundle',context:{source:'/artifacts/prism-workspace-source.json'}}]){
   add('start',[envelope('prism_compile',request)],stale,(r,s)=>{
     assert.deepEqual(r,{op:'batch',ops:['/artifacts/prism-workspace-source.json','/artifacts/prism-runtime-library.json',...(recordingInput?['/media/layers.mp3']:[])].map(path=>({op:'fetch_cid',path}))});
     assert.equal(s.compileId,19);assert.equal(s.compileRecord,null);assert.equal(s.compileIndex,0);assert.deepEqual(s.compileArgs,request);
   });
 }
 const valid={action:'get_artifact',chunkIndex:0,draftId:'sample',path:'/a',recordUuid};
 for(const [change,code]of [[{action:'list'},'RECORD_REQUIRES_ARTIFACT_LOOKUP'],[{chunkIndex:-1},'EXPECTED_UNSIGNED_INTEGER'],[{recordUuid:'xyz'},'BAD_DRAFT_RECORD']]){
   add('start',[envelope('prism_workspace_draft',{...valid,...change})],stale,(r,s)=>{
     assert.equal(check(r,19).code,code);assert.equal(s.compileArgs,null);assert.equal(s.compileRecord,null);assert.equal(s.compileIndex,0);
   });
 }
 add('start',[envelope('prism_workspace_draft',valid)],stale,(r,s)=>{assert.ok(r.op);assert.equal(s.compileRecord,recordUuid);assert.equal(s.compileArgs,null)});
 const yes={status:200,bodyText:'{}'},missing={status:404,bodyText:'{}'};
 for(const results of [[],[yes],[missing,yes],[yes,missing]])add('continue',[{results}],{compileId:42,compileArgs:args},(r,s)=>{
   assert.equal(check(r,42).code,'WORKSPACE_SOURCE_UNAVAILABLE');assert.equal(s.compileArgs,null);
 });
 add('continue',[{results:[yes,yes]}],{compileId:31,compileArgs:args},(r,s)=>{
   const response=check(r,31);assert.equal(response.generated,false);assert.ok(response.code);assert.equal(s.compileArgs,null);
 });
 add('finish',[null,'DRAFT_RECORD_MISMATCH'],{compileId:31},r=>assert.deepEqual(check(r,31),{generated:false,code:'DRAFT_RECORD_MISMATCH'}));
 add('finish',[{generated:true,items:[1,2,3]},null],{compileId:42},r=>assert.deepEqual(check(r,42),{generated:true,items:[1,2,3]}));
 return tests;
}
export function inspectEntry(memory,store,get,lookup,recordingInput=false){
 const segments=[[1462160,360],[offsets.compileId,8],[offsets.compileIndex,8]].map(([a,n])=>new Uint8Array(memory.buffer,a,n));
 const saved=segments.map(s=>s.slice());
 let count=0;
 try{
  for(const {args,name,test,context}of examples(recordingInput)){
   initialize(memory,store,context);
   const inputs=structuredClone(args);
   try{
     const result=get(lookup(name)(...inputs.map(x=>store(x))));
     test(result,readEntry(memory,get));assert.deepEqual(inputs,args);
   }catch(e){assert.fail(name+' observation '+count+' '+e.message.slice(0,310))}
   count++;
  }
 }finally{segments.forEach((s,i)=>s.set(saved[i]))}
 return count;
}
