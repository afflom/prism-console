// Drive both entry points against the installation and authored revision.
// Only the emitted kernel and public assets are loaded by these requests.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {profile} from './contracts-inputs.mjs';
const read=n=>readFileSync('build/'+profile+'-'+n+'.json');
const {records}=JSON.parse(read('review'));
const flowId='contract-budget',steps=Array.from({length:8},(_,i)=>({id:'task'+i}));
const trials=[];
for(const [file,n,initial,max] of [['seed',0,4,8],['child',2,6,6]]){
 const raw=read(file),bundle=JSON.parse(raw),hash=createHash('sha256').update(raw).digest('hex');
 assert.equal(hash,records[n].bundle);
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 for(const portable of [false,true]){
   const run=await boot(host,d.wasmBytes,d.assets,portable);
   const call=async args=>(await run({flowId,...args},'prism_flow_run')).structuredContent;
   const first=await call({action:'create',steps});
   const original=Date.now;
   Date.now=()=>1800000000000;
   try{
     const mcp=await call({action:'create',steps});
     const gql=(await run({query:'mutation($flowId:String!,$steps:JSON!){createFlowRun(flowId:$flowId,steps:$steps)}',
       variables:{flowId,steps}},'execute_graphql')).structuredContent;
     console.log(file,portable,first.credits,mcp.credits,gql.data?.createFlowRun?.credits);
     assert.equal(first.credits,initial);
     assert.deepEqual(gql.data.createFlowRun,mcp);
     const moved=await call({action:'advance',flowState:mcp,event:{type:'dispatch_ready'}});
     assert.deepEqual(moved.dispatchedStepIds,steps.slice(0,initial).map(s=>s.id));
     assert.deepEqual(await call({action:'get',flowState:moved}),moved);
     const full=await call({action:'create',steps,initialCredits:8});
     assert.equal(full.credits,max);
     trials.push({bundle:hash,engine:portable?'portable':'native',credits:mcp.credits,maximum:full.credits,dispatched:moved.dispatchedStepIds});
   }finally{Date.now=original}
   const standards=(await run({},'prism_verify_standards')).structuredContent;
   assert.equal(standards.allPassed,false);
   const pending='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
   assert.deepEqual(standards.contradictions.map(c=>c.code),[pending,pending,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
   globalThis.gc?.();
 }
}
assert.equal(capturedPosts.length,0);
writeFileSync('build/'+profile+'-flow.json',JSON.stringify({trials,releaseReady:false},null,2)+'\n');
