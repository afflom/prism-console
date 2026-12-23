import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {selectServingBytes} from '../verifier/serving-gate.mjs';
import {loadHost} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');

export function fixtureGate(h,p,archive,candidate,request){
 const envelope=id=>{
   const entry=h.rekorDb.get(id);
   const e=JSON.parse(Buffer.from(entry.body,'base64')).spec.content.envelope;
   return {payloadType:e.payloadType,payloadBase64:entry.attestation.data,publicKeyRaw:e.signatures[0].keyid,
     signatureBase64:Buffer.from(e.signatures[0].sig,'base64').toString()};
 };
 const proposal=envelope(p);
 const predicate=JSON.parse(Buffer.from(proposal.payloadBase64,'base64')).predicate;
 const route={mode:'reviewed',archiveSha256:sha(archive),candidateUuid:p,
   parentRevision:request.expectedRevision,version:request.targetVersion,
   revision:predicate.candidateRevision,releaseKappa:predicate.releaseKappa,
   inventorySha256:sha(canonical(request.stagedArtifacts))};
 const review={request,candidateUuid:p,bundleSha256:sha(candidate)};
 const policy={review,route,required:1,directory:h.directory};
 const queue={candidateUuid:p,candidate:proposal,approvals:[]};
 const states=[];
 const option=process.argv.indexOf('--publisher-entry');
 const entry=option<0?null:import('./publisher-cutover.mjs').then(({publisherCutover})=>
   publisherCutover(process.argv[option+1],policy,archive,candidate,queue));
 function select(q=queue,settings=policy,raw=candidate){
   return selectServingBytes(settings,archive,raw,q);
 }
 function archived(){
   return select(queue,{...policy,route:{mode:'archive',archiveSha256:route.archiveSha256}});
 }
 async function cold(stage,bytes){
   const doc=JSON.parse(bytes),shim=doc.assets['/artifacts/edge-translator-shim.js'];
   const text=shim.bodyText??Buffer.from(shim.bodyBase64,'base64').toString();
   const host=await loadHost(text+'\n// pinned cold '+stage);
   const bundle=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
   assert.equal(bundle.chunkManifest.size,0);
   const kernel={...bundle,compiled:await host.compileKernel(bundle.wasmBytes),publisherDirectory:h.directory};
   const url=new URL('https://bridge.test/mcp');
   const req=new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
   const res=await host.runKernelRequest(kernel,null,req,url);
   assert.equal(res.status,200);
   const tools=(await res.json()).result.tools;
   assert.ok(tools.length);
   states.push({stage,sha256:sha(bytes),kernel:sha(bundle.wasmBytes),assets:bundle.assets.size,tools:tools.length});
 }
 async function check(stage,receipt){
   if(stage==='approved')queue.approvals.push(envelope(receipt));
   if(stage==='promoted')queue.promotion=envelope(receipt);
   let selected;
   if(stage==='promoted'){
     selected=select();
     assert.ok(selected.equals(candidate));
   }else{
     assert.throws(()=>select(),stage==='approved'?/Promotion required/:/Insufficient approvals/);
     selected=archived();
     assert.ok(selected.equals(archive));
   }
   await cold(stage,selected);
   if(entry)await (await entry).check(stage);
 }
 async function rollback(){
   const refused=[];
   for(const key of ['candidateUuid','revision','version','releaseKappa','parentRevision','inventorySha256']){
     assert.throws(()=>select(queue,{...policy,route:{...route,[key]:'other'}}));
     refused.push(key);
   }
   for(const key of ['promotion','candidate']){
     assert.throws(()=>select({...queue,[key]:{...queue[key],signatureBase64:'invalid'}}));
     refused.push(key);
   }
   assert.throws(()=>select({...queue,approvals:[...queue.approvals,...queue.approvals]}),/distinct/);
   assert.throws(()=>select(queue,policy,archive),/Wrong reviewed/);
   assert.throws(()=>select({...queue,promotion:undefined}),/Promotion required/);
   const prior=archived();
   assert.ok(prior.equals(archive));
   await cold('rollback',prior);
   if(entry)await (await entry).check('rollback');
   if(entry)assert.equal((await entry).rows.length,12);
   return {states,...entry?{publisher:(await entry).rows}:{},refused:[...refused,'duplicate voter','other image','no promotion']};
 }
 return {check,rollback,async verify(...args){if(entry)(await entry).verify(...args)}};
}
