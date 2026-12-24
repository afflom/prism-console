// Test the declared ledger checkpoint predicate on a disposable installation.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {sha} from '../verifier/hosted-browser.mjs';
import {withDisposableWorkspace} from './disposable-workspace.mjs';
import {parseExpressionAt} from 'acorn';
import {runInNewContext} from 'node:vm';
export function parentCheckpoint(file){
const raw=readFileSync(file);
assert.equal(sha(raw),'59f703bf36fe04c05b6c236f836ea7d27f129512a848ae6f597a32a2fb05ab61');
const parent=JSON.parse(raw);
assert.equal(parent.status,'promoted');
assert.equal(parent.targetVersion,'1.51.0');
assert.equal(parent.candidateRevision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
const bound=process.env.PRISM_DISPOSABLE_IMAGE_SHA256==='ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9'||process.env.PRISM_DISPOSABLE_IMAGE_SHA256==='f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90'||process.env.PRISM_DISPOSABLE_IMAGE_SHA256==='07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416';
const common=bound||['daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2','d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01','ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501'].includes(process.env.PRISM_DISPOSABLE_IMAGE_SHA256);
const image=common?process.env.PRISM_DISPOSABLE_IMAGE_SHA256:'23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294';
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,image);
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const subject='uor://test-review/agents/checkpoint',publicKeyRaw=publicKey.export({format:'jwk'}).x;
const certificate={issuer:'uor://uor.foundation',subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked:false};
return {issuedCertificates:[{certificate}],async restore(slot,{previous=[],resumeSelected=false}={}){
 if(common)assert.equal(slot.origin,'https://bridge.test');
 else assert.match(slot.origin,/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/);
 const {installed}=slot;
 assert.equal(installed.imageSha256,image);
 assert.equal(sha(slot.image),image);
 const ledger=installed.ledger.ledgerSha256;
 let id=0;
 async function call(name,args){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,...(bound?{aud:installed.origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
   const res=await slot.fetch(new Request(installed.origin+'/mcp',{method:'POST',
     headers:{authorization,'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})}));
   assert.equal(res.headers.get('x-prism-installation'),image);
   assert.equal(res.headers.get('x-prism-ledger'),ledger);
   const rpc=await res.json();
   assert.equal(rpc.id,id);
   if(res.status===400)assert.fail("HTTP 400 "+rpc.error?.message);
   assert.equal(res.status,200);
   assert.ok(rpc.result&&!rpc.result.isError,name+' '+JSON.stringify(rpc.error??rpc.result?.structuredContent)?.slice(0,160));
   return rpc.result.structuredContent;
 }
 async function gql(query,variables={}){
   const result=await call('execute_graphql',{query,variables});
   assert.ok(!result.errors?.length,JSON.stringify(result.errors)?.slice(0,160));
   return result.data;
 }
 const queue=()=>gql('query {workspace {version revision} releaseProposals {candidateUuid status}}');

 const before=await queue();
 assert.equal(before.workspace.revision,parent.candidateRevision);
 assert.equal(before.workspace.version,'1.52.0');
 const {checkpointPredicate}=JSON.parse(JSON.parse(slot.image).assets['/artifacts/uor-kernel-bundle-manifest.json'].bodyText);
 assert.equal(checkpointPredicate,'https://uor.foundation/predicates/ledger-checkpoint/v1');
 const snapshot=JSON.parse(JSON.parse(slot.image).assets['/mcp-snapshot.json'].bodyText);
 const uri=snapshot.workspace.uri;
 assert.ok(uri);
 const subjects=[{name:uri,digest:{sha256:sha(uri+'#pure-kappa-ledger-v1')}}];
 const _type='https://in-toto.io/Statement/v1';
 const stateSnapshot={version:parent.targetVersion,revision:parent.candidateRevision};
 async function submit(checkpointRevision,stateSnapshot){
   const stmt={_type,subject:subjects,predicateType:checkpointPredicate,predicate:{checkpointRevision,stateSnapshot}};
   const text=Buffer.from(JSON.stringify(stmt)),payloadBase64=text.toString('base64');
   const payloadType='application/vnd.in-toto+json';
   const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+text.length+' '),text]);
   const d={payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')};
   return gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d});
 }
 const pending=rows=>rows.map(({candidateUuid,status})=>{
   assert.equal(status,'ready_to_sign');
   return candidateUuid;
 }).sort();
 assert.deepEqual(pending(before.releaseProposals),previous.toSorted());
 await assert.rejects(submit('0'.repeat(64),stateSnapshot),/HTTP 400 .*Bad checkpoint/);
 assert.deepEqual(await queue(),before);
 const result=await submit(parent.candidateRevision,stateSnapshot);
 assert.equal(result.submitGraphDelta.admitted,true);
 const check=async()=>{
   const after=await queue();
   assert.deepEqual(after.workspace,stateSnapshot);
   assert.deepEqual(after.releaseProposals,before.releaseProposals);
   return after.workspace;
 };
 await check();
 await slot.restart();
 await check();
 console.log('Signed parent checkpoint restored 1.51.0 after restart, stale revision refused, proposal queue preserved');
 if(resumeSelected){
   assert.ok(['ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9','f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90'].includes(image));
   // J-29 targets the prior receiver. Restore only the original signed
   // slot's workspace after its cold readback. Keep the proposal intact.
   return async()=>{
     const recorded=await queue();
     assert.deepEqual(recorded.workspace,stateSnapshot);
     const ids=pending(recorded.releaseProposals);
     assert.equal(ids.length,previous.length+1);
     assert.equal(new Set(ids).size,ids.length);
     assert.ok(previous.every(id=>ids.includes(id)));
     const restored=await submit(recorded.workspace.revision,before.workspace);
     assert.equal(restored.submitGraphDelta.admitted,true);
     const expected={...recorded,workspace:before.workspace};
     assert.deepEqual(await queue(),expected);
     await slot.restart();
     assert.deepEqual(await queue(),expected);
     console.log('Selected workspace restored with signed checkpoint and pending proposal intact');
   };
 }
 return async plan=>{
   const workspace=await check();
   const app=JSON.parse(slot.image).assets['/manager-app.js'].bodyText;
   const start=app.indexOf('function cmpSemver(');
   assert.ok(start>=0);
   const compare=runInNewContext('('+app.slice(start,parseExpressionAt(app,start,{ecmaVersion:'latest'}).end)+')');
   assert.equal(plan.parentRevision,workspace.revision);
   const target=plan.finish.arguments.targetVersion;
   assert.equal(target,'1.52.0');
   assert.ok(compare(target,workspace.version)>0);
   assert.equal(plan.releaseReady,false);
   console.log('SDK target newer than restored workspace. Independent review remains pending.');
 };
}};
}
if(process.argv[1]===import.meta.filename){
 const fixture=parentCheckpoint(process.argv[2]);
 await withDisposableWorkspace(fixture.restore,undefined,fixture.issuedCertificates);
}
