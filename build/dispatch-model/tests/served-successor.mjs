// Isolated transport rehearsal. Exercise the actual emitted browser code
// and signed staging inventory. Never mark this candidate admitted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {identify} from '../verifier/subject.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {compareAttachment,standardsRows,witnessPolicy} from '../verifier/evidence-binding.mjs';
import {buildCapabilityTranscript,capabilitySubject,deriveAdvertisedCapabilities,extractProtocolChecks} from '../verifier/capability-transcript.mjs';
import {projectWitness,checkTranscript} from '../verifier/release-evidence.mjs';
import {browserOptions} from '../verifier/release-evidence-handoff.mjs';
import {rehearsalInventory} from './rehearsal-inventory.mjs';
const [served,child,stable]=process.argv.slice(2);
const sha=x=>createHash('sha256').update(x).digest('hex');
const b3=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const image=readFileSync(served);
const controllers=new Map([
 ['--reader-signing','d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0'],
 [undefined,'013f8b9e2f6d052a433a89c869a8c0da4995cde0634eea1e462f468169417bb9'],
 ['--directory-policy','dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2'],
 ['--factored','d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89'],
 ['--successor-policy','9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a'],
 ['--authority-parts','91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2'],
 ['--directory-transaction','36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de'],
 ['--issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757'],
 ['--live-version','4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba'],
 ['--combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8'],
 ['--issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],
 ['--combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be'],
 ['--catalog-locals','6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4'],
 ['--edge-response','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e'],
 ['--live-continuity','f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6'],
 ['--issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56'],
 ['--issuer-requests','493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e'],
 ['--transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e'],
 ['--peer-address','760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65'],
 ['--identity-browser','398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449'],
 ['--handle-browser','fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6'],
 ['--issuer-controls','d2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08']
]);
assert.ok(process.argv.length<=6&&controllers.has(process.argv[5]),'Unknown controller');
assert.equal(sha(image),controllers.get(process.argv[5]));
const script=JSON.parse(image).assets['/manager-app.js'].bodyText;
const names=['mcpCall','UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex','releaseDigest','sameRecord','requireMatch','attachSuccessor','testnetReview','handoffModel','handoffRule','reviewStep','graphValue','coversStandards','admittedSuccessors','admittedReceipt','assemblyReadback','b64e','proposalReview','releaseReview','reviewProtocol'];
const joint=process.argv[5]==='--reader-signing';
if(joint)names.push('readback','readbackIs','readbackRule','readbackShape','readbackRow','journeyIs');
const code=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id?.name)).map(n=>script.slice(n.start,n.end));
assert.equal(code.length,names.length);
if(joint){
 const html=JSON.parse(image).assets['/index.html'].bodyText;
 code.push('const config='+html.match(/id="uor-model"[^>]*>([^<]+)/)[1]+';');
}
const pending=readFileSync(child);
assert.equal(sha(pending),'821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9');
function inspect(raw){
 const candidate=JSON.parse(raw),{assets}=candidate;
 const asset=n=>JSON.parse(assets['/artifacts/'+n+'.json'].bodyText);
 const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
 const identified=identify(raw.toString(),component),s=identified.reviewSubject;
 const outputs=Object.fromEntries(Object.entries(assets).map(([path,a])=>[path,b3(a.bodyText??Buffer.from(a.bodyBase64,'base64'))]));
 const receipt={...identified,parentRevision:s.parentRevision,kernel:{sha256:s.kernelSha256,blake3:b3(Buffer.from(candidate.wasmBase64,'base64'))},outputs,bundleBlake3:s.bundleBlake3,releaseReady:false};
 return {candidate,component,identified,catalog:asset('standards-catalog'),assembly:{reviewedChild:sha(raw)},receipt};
}
const raw=readFileSync('build/handoff-files-child.json');
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const context=inspect(raw),{identified,component,receipt}=context;
const {reviewSubject:s,reviewSubjectBlake3}=identified;
const observation=JSON.parse(readFileSync('../../docs/evidence/standards-report.json'));
const witness=projectWitness(context,observation);
const {verifications:rows}=JSON.parse(witness.body);
assert.deepEqual(rows.map(({executionMode,...row})=>row),standardsRows(observation,context.catalog,witnessPolicy(context.candidate.assets)));
const failed=readFileSync('build/capability-conformance-transcript.json','utf8');
const {report,completedRuntimeFixture:fixture}=JSON.parse(readFileSync('build/capability-transcript-report.json'));
assert.deepEqual(checkTranscript(context,raw,report,failed).failed,['runtime.accepted']);
// Reconstruct #33's separately pinned in-memory positive control. Never
// change the observed report, persist these bytes or send them to SCM.
const checkMatrix=report.checkMatrix.map((row,i)=>{
 const control=fixture.review.matrix[i];
 assert.equal(control.id,row.id);
 return {...row,...control};
});
const transcript=JSON.stringify(buildCapabilityTranscript({subject:capabilitySubject(context.candidate,raw),
 definitions:extractProtocolChecks(context.candidate),advertised:deriveAdvertisedCapabilities(context.candidate),
 protocolObservations:report.protocolObservations,checkMatrix}));
assert.equal(sha(transcript),'190b361496928eca36ace6acada2a1720283d38cccbe966db4ac0553691b1cf6');
assert.equal(b3(transcript),fixture.transcriptDigest.blake3);
const documents=[witness.body,transcript],final=JSON.parse(raw);
s.evidence.forEach((path,i)=>final.assets[path].bodyText=documents[i]);
const bytes=Buffer.from(JSON.stringify(final));
const {materialized}=compareAttachment(raw.toString(),bytes.toString(),component,{reviewSubjectBlake3,
 documents:Object.fromEntries(s.evidence.map((p,i)=>[p,sha(documents[i])]))});
const lookup={parentRevision:s.parentRevision,reviewSubjectBlake3,bundleSha256:sha(raw)};
const transport={...lookup,documents,standards:{verifications:rows,verifiedCount:rows.length,
 independent:true,allPassed:rows.every(r=>r.failedChecks===0),failedChecks:0,contradictions:[]},
 finalBundleSha256:sha(bytes),finalReviewSubjectBlake3:materialized.reviewSubjectBlake3};
const {directory,receipts,signed}=await rehearsalInventory(stable,bytes);
const {reviewStage}=await browserOptions({stable,directory,browser:{successorBytes:bytes}},raw,{});
const stagedArtifacts=reviewStage(receipts);
assert.equal(stagedArtifacts.length,receipts.length);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const origin='https://isolated.test';
let requested,answer,reads=0,ledger='a'.repeat(64),replayLedger=ledger,replays=0;
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>{
   const req=route.request();
   if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Transport rehearsal</title>'});
   assert.equal(req.method(),'POST');
   assert.equal(req.headers().authorization,'Bearer disposable');
   if(req.url()===origin+'/mcp'){
     const {id,method,params}=req.postDataJSON();
     assert.equal(method,'tools/call');
     assert.equal(params.name,'prism_verify_testnet');
     replays++;
     // Only the transport is under test here. Supply no verdict.
     const headers=replayLedger===null?{}:{'x-prism-ledger':replayLedger};
     return route.fulfill({status:200,headers,contentType:'application/json',
       body:JSON.stringify({jsonrpc:'2.0',id,result:{}})});
   }
   assert.equal(req.url(),origin+'/reviewed-successor');
   requested=req.postDataJSON();
   reads++;
   if(answer)assert.deepEqual(req.postDataJSON(),lookup);
   return route.fulfill({status:answer?200:404,headers:{'x-prism-ledger':ledger},contentType:'application/json',body:JSON.stringify(answer??{})});
 });
 await page.goto(origin);
 await page.addScriptTag({content:code.join('\n')+'\nasync function buildBearer(){return "Bearer disposable"}'});
 // Isolate the emitted post-replay block. The fixture supplies no Testnet
 // verdict or signing session. It cannot exercise the enclosing submit call.
 const start=script.indexOf('const attached=await attachSuccessor(release,replayLedgers.get(answer));');
 const end=script.indexOf('}return[...batch,',start);
 assert.ok(start>0&&end>start);
 await page.addScriptTag({content:`
 const endpoint='/mcp',state={custody:{keyPair:{privateKey:{}}}};
 const handoffActions=new Map(),privateIdentity=()=>'fixture',accountMarker=()=>null;
 async function replayAttachment(release){
   const answer=await mcpCall('tools/call',{name:handoffModel.terms.testnet,arguments:{}},{requireAuth:true});
   const {contract:c}=testnetReview,pinned=release.receipt.reviewSubjectBlake3,current=()=>release.receipt.reviewSubjectBlake3;
   const operations=[],batch=[],payload={},project=(o,fields)=>Object.fromEntries(Object.entries(fields).map(([key,path])=>[key,graphValue(o,path)]));
   release.plan={uploadCount:2};
   const draft={durable:true,sealed:true,artifactManifest:[{},{}]};
   assemblyReadback(draft,release);
   const pending=handoffActions.get('release');
   ${script.slice(start,end)}
   assemblyReadback(draft,release);
   return {pending,entry:handoffActions.get('release'),payload};
 }`});
 const load=async(raw,receipt)=>page.evaluate(({text,receipt})=>{window.input={bundle:JSON.parse(text),receipt}}, {text:raw.toString(),receipt});
 const attach=()=>page.evaluate(async()=>{
   const {receipt,bundle}=await attachSuccessor(window.input,"a".repeat(64));
   return {id:receipt.reviewSubjectBlake3,bundle:receipt.bundleBlake3,sha:await uorSha256Hex(UOR_TE.encode(JSON.stringify(bundle))),ready:receipt.releaseReady};
 });
 if(joint){
   // This build has no independent approval. Check its own request before
   // running the historical transport controls on the same controller.
   const {receipt}=inspect(image);
   await load(image,receipt);
   await assert.rejects(attach(),/Independent verification pending/);
   assert.deepEqual(requested,{parentRevision:receipt.parentRevision,
    reviewSubjectBlake3:receipt.reviewSubjectBlake3,bundleSha256:sha(image)});
   assert.equal(reads,1);
   console.log('Unbound candidate refused without independent approval',requested);
 }
 await load(pending,inspect(pending).receipt);
 await assert.rejects(attach(),/Independent verification pending/);
 await load(raw,receipt);
 for(const field of [...Object.keys(lookup),'finalBundleSha256','finalReviewSubjectBlake3',0,1]){
   answer=structuredClone(transport);
   if(typeof field==='number')answer.documents[field]+=' ';
   else answer[field]+='0';
   await assert.rejects(attach(),/Independent verification pending/);
 }
 answer=structuredClone(transport);
 answer.documents[1]=failed;
 const rejected=JSON.parse(bytes);
 rejected.assets[s.evidence[1]].bodyText=failed;
 const rejectedText=JSON.stringify(rejected);
 answer.finalBundleSha256=sha(rejectedText);
 answer.finalReviewSubjectBlake3=identify(rejectedText,component).reviewSubjectBlake3;
 await assert.rejects(attach(),/Independent verification pending/);
 answer=transport;
 assert.deepEqual(await attach(),{id:materialized.reviewSubjectBlake3,bundle:b3(bytes),sha:sha(bytes),ready:false});
 for(const wrong of [null,42,'{']){
   answer=structuredClone(transport);
   answer.documents[0]=wrong;
   await assert.rejects(attach(),/Independent verification pending/);
 }
 answer=transport;
 ledger='b'.repeat(64);
 await assert.rejects(attach(),/Independent verification pending/);
 ledger='a'.repeat(64);
 const readback=()=>page.evaluate(()=>replayAttachment(window.input));
 answer=structuredClone(transport);
 answer.standards.verifications.pop();
 await assert.rejects(readback(),/Independent verification pending/);
 for(const [name,value] of Object.entries({verifiedCount:0,allPassed:false,failedChecks:1,contradictions:['changed'],independent:false})){
   answer=structuredClone(transport);
   answer.standards[name]=value;
   await assert.rejects(readback(),/Independent verification pending/);
 }
 answer=transport;
 for(const header of [null,'b'.repeat(64)]){
   replayLedger=header;
   await assert.rejects(readback(),/Independent verification pending/);
   assert.equal(await page.evaluate(()=>handoffActions.get('release').blocked),true);
 }
 replayLedger=ledger;
 const {pending:initial,entry,payload}=await readback();
 assert.equal(initial.blocked,true);
 assert.equal(initial.bundle,b3(raw));
 assert.equal(entry.blocked,false);
 assert.equal(entry.bundle,b3(bytes));
 assert.equal(payload.kernelBundleBlake3,b3(bytes));
 assert.equal(payload.standardsVerifiedCount,rows.length);
 await exerciseAuthorization(page,payload,stagedArtifacts);
 assert.equal(replays,9);
 assert.equal(reads,joint?24:23);
 console.log('Chromium transport',sha(bytes),reads,'attachment requests,',reads-2,'refusals, no release authorization');
}finally{await browser.close()}

// Independent #38 rehearsal. Sign only fixture rows, never send a proposal.
const original=await browserOptions({stable,directory,browser:{}},raw,{});
assert.throws(()=>original.reviewStage(receipts),assert.AssertionError);
const {reviewQueue}=await import(join(stable,'verifier/stable-release.mjs'));
const {draft}=JSON.parse(readFileSync(join(stable,'build/prism-1.52.0-scm-review.json')));
const {expectedRevision,summary,targetVersion}=draft;
assert.equal(expectedRevision,s.parentRevision);
const operations=[...draft.operations,{op:'record_otel_signal',prism:'otel',payload:{
 prism:'testnet',kernelBundleBlake3:b3(bytes),kernelSha256:s.kernelSha256}}];
const namespace=s.target,request={expectedRevision,summary,targetVersion,operations,stagedArtifacts};
const candidateRevision=sha(canonical({baseRevision:expectedRevision,operations}));
const core={type:'uor.graph.delta-candidate.v1',namespace,...request,candidateRevision};
const releaseKappa=b3(canonical(core)),candidateUuid='3f28651b144fe93c'+sha(releaseKappa);
function statement(kind,path,predicate,key){
 return signed(JSON.stringify({_type:'https://in-toto.io/Statement/v1',subject:[
   {name:namespace,digest:{sha256:sha(namespace+'#pure-kappa-ledger-v1')}},
   {name:namespace+path,digest:{sha256:sha(canonical(predicate))}}],
   predicateType:'https://uor.foundation/predicates/'+kind+'/v1',predicate}),key);
}
const candidate=statement('release-candidate','/release/'+releaseKappa,{...core,releaseKappa},0);
const vote=statement('release-approval','/approval/'+candidateUuid,{type:'uor.release.approval.v1',
 candidateUuid,releaseKappa,targetVersion,candidateRevision,decision:'approved'},1);
const queue={candidateUuid,candidate,approvals:[vote]};
const checked=reviewQueue(request,directory,queue,1);
assert.equal(checked.inventorySha256,sha(canonical(stagedArtifacts)));
const changed=structuredClone(request);
changed.operations.at(-1).payload.kernelBundleBlake3=b3(raw);
assert.throws(()=>reviewQueue(changed,directory,queue,1),assert.AssertionError);
assert.throws(()=>reviewQueue({...request,stagedArtifacts:stagedArtifacts.slice(1)},directory,queue,1),assert.AssertionError);
console.log('Rehearsal only:',receipts.length,'signed records and queue verified, pending digest and missing head refused');

// Use the emitted protocol and reviewer up to a disposable signing callback.
// A prepared statement is built independently of the call to authorize.
// The fixture key and signature never leave the page.
async function exerciseAuthorization(page,telemetry,stagedArtifacts){
 const results=await page.evaluate(async({telemetry,stagedArtifacts})=>{
   const {candidate,namespace,suffix,envelope,policy}=reviewProtocol;
   const {receipt}=window.input;
   const original=receipt.bundleBlake3;
   const bytes=t=>UOR_TE.encode(t),sha=t=>uorSha256Hex(bytes(t)),digest=t=>releaseDigest(bytes(t));
   const changes=[{op:'upsert_concern',payload:{id:'rehearsal'}}];
   const {contract,expected}=testnetReview;
   const payload={...contract.signal.payload,...telemetry};
   for(const field of contract.telemetry)payload[field]=field==='operationsKappa'?digest(canonJsonStr(changes)):expected[field];
   const operations=[...changes,{...contract.signal,payload}];
   const vars={expectedRevision:receipt.parentRevision,targetVersion:candidate.defaultVersion,summary:'Rehearsal',operations,stagedArtifacts};
   const version=candidate.baseVersion,head={revision:vars.expectedRevision,version};
   const review={route:'scm',kind:'kernel',vars,version,receipt,signer:'fixture'};
   const tag=await sha(namespace+suffix),core={type:candidate.type,namespace,...vars,
     candidateRevision:await sha(canonJsonStr({baseRevision:vars.expectedRevision,operations}))};
   const releaseKappa=digest(canonJsonStr(core)),predicate={...core,releaseKappa};
   const subject=[{name:namespace,digest:{sha256:tag}},
     {name:namespace+candidate.path+releaseKappa,digest:{sha256:await sha(canonJsonStr(predicate))}}];
   const text=JSON.stringify({_type:envelope,subject,predicateType:candidate.predicateType,predicate});
   const type=policy.payloadType,pae=bytes('DSSEv1 '+bytes(type).length+' '+type+' '+bytes(text).length+' '+text);
   const prepared={admissible:true,ledgerTag:tag,candidateRevision:core.candidateRevision,targetVersion:vars.targetVersion,
     releaseKappa,payloadType:type,payloadBase64:b64e(bytes(text)),paeBase64:b64e(pae)};
   const key=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   let calls=0;
   const sign=async(data,verified)=>{
     calls++;
     if(data!==prepared.paeBase64||!sameRecord(verified,predicate))throw Error('Changed signing input');
     return crypto.subtle.verify('Ed25519',key.publicKey,await crypto.subtle.sign('Ed25519',key.privateKey,pae),pae);
   };
   const run=(input,current=()=>input,read=async()=>head)=>proposalReview().authorize(prepared,input,read,current,sign);
   const refused=[];
   for(const [name,invoke] of [
     ['copy',()=>run(structuredClone(review))],
     ['pending',()=>run({...review,receipt:{...receipt,releaseReady:false,bundleBlake3:'pending'}})],
     ['asserted ready',()=>run({...review,receipt:{...receipt,releaseReady:true}})],
     ['replacement',()=>run(review,()=>structuredClone(review))],
     ['before',()=>{receipt.bundleBlake3='other';return run(review)}],
     ['during',()=>run(review,()=>review,async()=>{receipt.bundleBlake3='other';return head})]
   ]){
     try{await invoke()}catch(e){refused.push([name,e.message])}
     finally{receipt.bundleBlake3=original}
   }
   return {refused,ok:await run(review),calls,ready:receipt.releaseReady};
 },{telemetry,stagedArtifacts});
 assert.equal(results.ok,true);
 assert.equal(results.ready,false);
 assert.equal(results.calls,1);
 assert.equal(results.refused.length,6);
 for(const [,message] of results.refused)assert.match(message,/Release receipt (changed|mismatch)/);
 console.log('Browser authorization reached one disposable signer and refused six receipt substitutions');
}
