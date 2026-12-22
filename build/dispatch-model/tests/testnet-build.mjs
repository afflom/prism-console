// The SDK connects only to the manager. Each child build runs inside its selected Testnet.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewSession} from './review-session.mjs';
import {capturedPosts} from './fixtures.mjs';
import {gate,rule} from './testnet-policy-inputs.mjs';
const profile=process.argv.includes('--recording-input')?'recording-input':'testnet-build';
const bytes=readFileSync('build/'+profile+'-seed.json'),manager=JSON.parse(bytes);
const expectedSource=manager.manifest.sourceBlake3,owner='uor://afflom',draftId='compiler';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const portable=process.argv.includes('--portable');
const {connect,session}=reviewSession(manager);
const build=(compile,edits)=>compile({action:'rebuild_workspace',context:{expectedSource,view:'bundle',edits}});
const event=(draft,expectedRevision,event,args={})=>draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
 draftId,expectedRevision,operations:[{event,...args}]});
const first=await session(async(draft,compile)=>{
 await assert.rejects(build(compile,[rule]));
 const child=await build(compile,[gate]);
 const saved=await draft({action:'save_revision',expectedSource,edits:[gate],expectedCheckpoint:child.checkpointBlake3});
 assert.equal(saved.sealed,true);
 const reference=saved.reference,instance=child.bundleBlake3;
 const provisioned=await event(draft,'new','provision',{reference,instance});
 const started=await event(draft,provisioned.rekorUuid,'start');
 return {reference,instance,source:child.sourceBlake3,kernel:child.kernel.sha256,head:started.rekorUuid};
});
globalThis.gc?.();
// Send the portable build directly over the authenticated HTTP MCP transport.
async function portableBuild(args){
 const {url,token,draftKey,transport}=await connect(true);
 const response=await transport(url,{method:'POST',headers:{'content-type':'application/json',
   accept:'application/json, text/event-stream',authorization:'Bearer '+token,'x-uor-draft-key':draftKey},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_workspace_draft',arguments:args}})});
 assert.equal(response.status,200);
 const {result,error}=await response.json();
 assert.equal(error,undefined);assert.ok(!result.isError,result.structuredContent?.code);
 return result.structuredContent;
}
const result=await session(async(draft,compile)=>{
 const args={action:'run_testnet',draftId,expectedSource,expectedRevision:first.head,draftState:{owner,head:first.head},edits:[rule]};
 const writes=capturedPosts.length;
 for(const change of [{edits:null},{edits:[]},{edits:Array(33).fill(rule)},{draftState:undefined},{expectedRevision:'new'},{draftState:{owner:'uor://other',head:first.head}}])
   await assert.rejects(draft({...args,...change}));
 const built=portable?await portableBuild(args):await draft(args);
 assert.equal(built.type,'prism.testnet.workspace-build.v1');
 assert.deepEqual([built.owner,built.head,built.reference,built.compiler.bundleBlake3,built.compiler.kernelSha256,built.releaseReady],
   [owner,first.head,first.reference,first.instance,first.kernel,false]);
 const successor=built.successor;
 assert.deepEqual([successor.baseSource,successor.generated,successor.releaseReady],[first.source,true,false]);
 assert.equal(writes,capturedPosts.length);
 const expected=await build(compile,[gate,rule]);
 const bundle=sha(JSON.stringify(successor.bundle));
 assert.deepEqual([bundle,successor.bundleBlake3,successor.sourceBlake3,successor.kernel.sha256],
   [sha(JSON.stringify(expected.bundle)),expected.bundleBlake3,expected.sourceBlake3,expected.kernel.sha256]);
 const saved=await draft({action:'save_revision',reference:first.reference,expectedSource,edits:[rule],expectedCheckpoint:expected.checkpointBlake3});
 const upgraded=await event(draft,first.head,'upgrade',{instance:successor.bundleBlake3,reference:saved.reference});
 const list=async head=>(await draft({action:'list',kind:'testnet-instances',expectedRevision:head})).instances.find(row=>row.name===draftId);
 assert.equal((await list(upgraded.rekorUuid)).selected.instance,successor.bundleBlake3);
 await assert.rejects(draft(args));
 const restored=await event(draft,upgraded.rekorUuid,'rollback');
 assert.equal((await list(restored.rekorUuid)).selected.instance,first.instance);
 const observation=await draft({...args,edits:undefined,expectedRevision:restored.rekorUuid,draftState:{owner,head:restored.rekorUuid}});
 assert.equal(observation.subject.kernelSha256,first.kernel);
 const stopped=await event(draft,restored.rekorUuid,'stop'),retired=await event(draft,stopped.rekorUuid,'retire');
 assert.equal((await list(retired.rekorUuid)).state,'Retired');
 return {bundle,bundleBytes:Buffer.byteLength(JSON.stringify(successor.bundle)),kernel:successor.kernel.sha256,reopened:true,upgraded:true,rollbackKernel:observation.subject.kernelSha256,
   retired:true,writesDuringBuild:0,staleSelectionRefused:true,operations:[gate,rule]};
});
writeFileSync('build/'+profile+'-'+(portable?'portable':'runtime')+'.json',JSON.stringify({installation:sha(bytes),successorEngine:portable?'portable':'native',compilerKernel:first.kernel,...result,
 scope:'Fresh authenticated MCP sessions against the same isolated manager and fixture ledger',releaseReady:false},null,2)+'\n');
