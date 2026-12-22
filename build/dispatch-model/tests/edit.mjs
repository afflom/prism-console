import {verifyEditedReview} from './subject.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
const sub='uor://afflom',raw=publicKey.export({format:'jwk'}).x;
const stamp=Buffer.from(JSON.stringify({sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const msg='uor1.'+stamp;
const headers={authorization:'Bearer '+msg+'.'+crypto.sign(null,Buffer.from(msg),privateKey).toString('base64url'),'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')};
let generation=0;
async function fresh(doc=bundle,portable=false){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// isolate '+(++generation)+'\n');
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 return boot(host,d.wasmBytes,d.assets,portable,fixtureDirectory({subject:sub,publicKey:{raw},role:'maintainer'}));
}
const request=context=>({action:'rebuild_workspace',context});
const compile=async(call,ctx)=>{
 const res=await call(request(ctx));assert.ok(!res.isError,JSON.stringify(res.structuredContent.code));return res.structuredContent
};
const refuse=async(ctx,code)=>{const r=await call(request(ctx));assert.equal(r.isError,true);assert.equal(r.structuredContent.code,code)};
const call=await fresh();
const base=(await compile(call,{view:'graph'})).sourceBlake3;
const machine={prism:'prism-compiler',state:'Idle',event:'summon'};
assert.equal((await compile(call,{...machine,view:'run'})).nextState,'Active');
const runtime=(await compile(call,{view:'model'})).runtime;
const response=structuredClone(runtime.services['http.json'].output);
response.headers['x-prism-revision']='private-preview';
const edits=[{op:'setControlLabel',control:'comp-run-btn',value:'Rebuild & verify'},
 {op:'setTransition',prism:machine.prism,from:machine.state,event:machine.event,value:'OfflineReady'},
 {op:'setRoute',control:'home-open-explorer-btn',value:'testnet'},
 {op:'setClientName',value:'Prism Testnet Δ'},
 {op:'setProjection',service:'http.json',value:response}];
const ctx={view:'edit',expectedSource:base,edits};
const preview=await compile(call,ctx);
assert.equal(capturedPosts.length,0);
const persist=async(c,plan,h=headers)=>c(plan.arguments,plan.name,'tools/call',h);
const saved=await persist(call,preview.save);
assert.ok(!saved.isError,JSON.stringify(saved.structuredContent).slice(0,220));
assert.equal(saved.structuredContent.durable,true);
assert.equal(saved.structuredContent.sealed,true);
assert.equal(saved.structuredContent.blake3,preview.checkpointBlake3);
assert.equal(capturedPosts.length,1);
const readSession=await fresh();
const read=await persist(readSession,preview.restore);
assert.equal(read.structuredContent.found,true,JSON.stringify(read.structuredContent).slice(0,220));
assert.equal(read.structuredContent.rekorUuid,saved.structuredContent.rekorUuid);
const checkpoint=JSON.parse(Buffer.from(read.structuredContent.contentBase64,'base64'));
const restored={expectedSource:base,checkpoint,checkpointBlake3:preview.checkpointBlake3};
const next=await compile(readSession,{...restored,view:'bundle'});
assert.equal(next.sourceBlake3,preview.sourceBlake3);
const revisedId=verifyEditedReview(next.bundle,next);
assert.ok(next.bundle.assets['/index.html'].bodyText.includes('Rebuild &amp; verify'));
const edited=await fresh(next.bundle);
assert.equal((await compile(edited,{...machine,view:'run'})).nextState,'OfflineReady');
assert.equal((await compile(call,{...machine,view:'run'})).nextState,'Active');
const route=model=>model.interactions.find(e=>e.target==='home-open-explorer-btn').parameters.route;
assert.equal(route(await compile(edited,{view:'model'})),'testnet');
assert.equal(route(await compile(call,{view:'model'})),'explorer');
await refuse({...ctx,edits:[{...edits[2],value:'https://example.invalid'}]},'INVALID_ROUTE');
await refuse({...ctx,edits:[{...edits[2],control:'comp-run-btn'}]},'NOT_A_NAVIGATION_CONTROL');
const second=await compile(readSession,{...restored,view:'edit',edits:[{op:'setTitle',value:'Revision two'}]});
assert.equal(second.checkpoint.operations.length,6);
assert.equal(JSON.parse(next.bundle.assets['/oauth/client-metadata.json'].bodyText).client_name,'Prism Testnet Δ');
assert.notEqual(next.kernel.sha256,bundle.manifest.sha256);
const edge=await loadHost(next.bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rebuilt=await edge.decodeKernelBundle(next.bundle,null,next.kernel.sha256,0,new Set(),'fixture');
rebuilt.compiled=await edge.compileKernel(rebuilt.wasmBytes);
const requestUrl=new URL('https://prism.uor.foundation/.well-known/openid-configuration');
const reply=await edge.runKernelRequest(rebuilt,null,new Request(requestUrl),requestUrl);
assert.equal(reply.status,200);
assert.equal(reply.headers.get('x-prism-revision'),'private-preview');
const again=await compile(edited,{view:'receipt'});
assert.equal(again.bundleBlake3,next.bundleBlake3);
assert.equal(again.reviewSubjectBlake3,revisedId);
console.log('Restored model changed a generated HTTP response. Booted fork reproduced itself.');
assert.notEqual(second.save.arguments.draftId,preview.save.arguments.draftId);
const changed=structuredClone(restored);changed.checkpoint.operations[0].value='modified';
await refuse({...changed,view:'bundle'},'CHECKPOINT_MISMATCH');
await refuse({...ctx,edits:[{op:'setControlLabel',control:'missing',value:'A'}]},'UNKNOWN_CONTROL');
await refuse({...ctx,edits:[{...edits[1],value:'no-such-state'}]},'BAD_TRANSITION_TO');
await refuse({...ctx,edits:[{...edits[0],script:'anything'}]},'UNSUPPORTED_EDIT_FIELD');
await refuse({...ctx,expectedSource:'stale'},'STALE_WORKSPACE');
const denied=await persist(await fresh(),preview.restore,{...headers,'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')});
assert.notEqual(denied.structuredContent?.found,true);
assert.ok(!denied.structuredContent?.contentBase64);
assert.equal(capturedPosts.length,1);
console.log('Private draft recovered in fresh host. Edited HTML and compiled UML behavior agree. Wrong key, stale parent and tamper rejected.');
const context={...restored,view:'handoff',operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review',summary:'Review edits',pattern:'pat.independent-verifier-evidence-closure'}}],summary:'Review changes'};
const transfer=await compile(call,context);
assert.equal(transfer.bundleBlake3,next.bundleBlake3);
assert.equal(transfer.binding.reviewSubjectBlake3,revisedId);
assert.deepEqual(transfer.uploads,[]);
const last=await compile(call,{...context,index:transfer.uploadCount-1});
assert.equal(last.uploads.length,1);assert.deepEqual(last.finish,transfer.finish);
await refuse({...context,index:transfer.uploadCount},'UNKNOWN_PART');
await refuse({...context,index:1,includeUploads:true},'INVALID_HANDOFF_RANGE');
await refuse({...context,summary:''},'INVALID_HANDOFF_SUMMARY');
await refuse({...context,operations:[]},'INVALID_HANDOFF_OPERATIONS');
await refuse({...context,operations:[{op:'record_otel_signal',prism:'testnet'}]},'VERIFIER_OWNED_TELEMETRY');
const other=[];
for(let i=0;i<66;i++){
 const put=await persist(call,{...preview.save,arguments:{...preview.save.arguments,draftId:'unrelated-'+i,contentText:JSON.stringify({i})}});
 assert.ok(put.structuredContent.sealed);
 other.push(put.structuredContent.rekorUuid);
}
assert.notEqual((await persist(readSession,preview.restore)).structuredContent?.found,true);
const recover=async(recordUuid,h)=>persist(readSession,{...preview.restore,arguments:{...preview.restore.arguments,recordUuid}},h);
const ledger=saved.structuredContent.rekorUuid;
const exact=await recover(ledger);
assert.equal(exact.structuredContent.rekorUuid,ledger);
assert.equal(exact.structuredContent.contentBase64,read.structuredContent.contentBase64);
for(const bad of [await recover(other[0]),await recover('0'.repeat(80)),await recover(ledger,{...headers,'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')})]){
 assert.notEqual(bad.structuredContent?.found,true);
 assert.ok(!bad.structuredContent?.contentBase64);
}
assert.equal((await recover('wrong')).structuredContent.code,'BAD_DRAFT_RECORD');
assert.equal(capturedPosts.length,67);
console.log('Private checkpoint recovered beyond 66 newer posts. Wrong owner key, unrelated and missing ledger entries denied.');
// Append scalar edits to the recovered private history, including a field
// created by an earlier operation. Replay using a fresh portable runtime.
{
 const label={op:'setProjection',service:'resource.label',path:['$firstText',4],value:'No title Δ'};
 const header={op:'setProjection',service:'http.json',path:['headers','x-prism-revision'],value:'private-replay'};
 const scalar=await compile(readSession,{...restored,view:'edit',edits:[label,header]});
 assert.deepEqual(scalar.checkpoint.operations,[...edits,label,header]);
 assert.notEqual(scalar.checkpointBlake3,preview.checkpointBlake3);
 const written=(await persist(readSession,scalar.save)).structuredContent;
 assert.equal(written.durable,true);assert.equal(written.sealed,true);
 assert.equal(written.blake3,scalar.checkpointBlake3);
 const cold=await fresh(bundle,true);
 const fetchPlan={...scalar.restore,arguments:{...scalar.restore.arguments,recordUuid:written.rekorUuid}};
 const recovered=(await persist(cold,fetchPlan)).structuredContent;
 assert.equal(recovered.rekorUuid,written.rekorUuid);
 const restoredChain=JSON.parse(Buffer.from(recovered.contentBase64,'base64'));
 assert.deepEqual(restoredChain,scalar.checkpoint);
 const model=await compile(cold,{view:'model',expectedSource:base,checkpoint:restoredChain,checkpointBlake3:scalar.checkpointBlake3});
 assert.equal(model.sourceBlake3,scalar.sourceBlake3);
 const expected=structuredClone(runtime.services);
 expected['http.json'].output=structuredClone(response);
 expected['http.json'].output.headers['x-prism-revision']=header.value;
 expected['resource.label'].output.$firstText[4]=label.value;
 assert.deepEqual(model.runtime.services,expected);
 const rejected=await cold(request({...restored,view:'edit',edits:[label,{...header,path:['headers','absent']}]}));
 assert.equal(rejected.isError,true);
 assert.equal(rejected.structuredContent.code,'INVALID_PROJECTION_PATH');
 assert.equal(rejected.structuredContent.checkpoint,undefined);
 assert.equal(rejected.structuredContent.save,undefined);
 const untouched=await compile(cold,{view:'model'});
 assert.deepEqual(untouched.runtime.services,runtime.services);
 assert.equal(capturedPosts.length,68);
 console.log('A portable cold start recovered seven private operations. Only the selected scalar fields changed. Failed batches left the original intact.');
}
