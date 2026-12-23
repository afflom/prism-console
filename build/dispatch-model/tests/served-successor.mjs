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
assert.equal(sha(image),'e39ffbcf3d86e36887aeacf12eab298531e21bcb9651ba108ff4e8579918db33');
const script=JSON.parse(image).assets['/manager-app.js'].bodyText;
const names=['UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex','releaseDigest','sameRecord','requireMatch','attachSuccessor','testnetReview','handoffModel','handoffRule','reviewStep','graphValue','coversStandards','admittedSuccessors','assemblyReadback'];
const code=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id?.name)).map(n=>script.slice(n.start,n.end));
assert.equal(code.length,names.length);
const pending=readFileSync(child);
assert.equal(sha(pending),'821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9');
function inspect(raw){
 const candidate=JSON.parse(raw),{assets}=candidate;
 const asset=n=>JSON.parse(assets['/artifacts/'+n+'.json'].bodyText);
 const component=assembleComponent(asset('prism-runtime-library').kernel,asset('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
 const identified=identify(raw.toString(),component),s=identified.reviewSubject;
 const outputs=Object.fromEntries(Object.entries(assets).map(([path,a])=>[path,b3(a.bodyText??Buffer.from(a.bodyBase64,'base64'))]));
 const receipt={...identified,parentRevision:s.parentRevision,kernel:{sha256:s.kernelSha256},outputs,bundleBlake3:s.bundleBlake3,releaseReady:false};
 return {candidate,component,identified,catalog:asset('standards-catalog'),assembly:{reviewedChild:sha(raw)},receipt};
}
const raw=readFileSync('build/handoff-files-child.json');
assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const context=inspect(raw),{identified,component,receipt}=context;
const {reviewSubject:s,reviewSubjectBlake3}=identified;
const observation=JSON.parse(readFileSync('../../docs/evidence/standards-report.json'));
const witness=projectWitness(context,observation);
const rows=standardsRows(observation,context.catalog,witnessPolicy(context.candidate.assets));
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
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const origin='https://isolated.test';
let answer,reads=0;
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',route=>{
   const req=route.request();
   if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Transport rehearsal</title>'});
   assert.equal(req.url(),origin+'/reviewed-successor');
   assert.equal(req.method(),'POST');
   assert.equal(req.headers().authorization,'Bearer disposable');
   reads++;
   if(answer)assert.deepEqual(req.postDataJSON(),lookup);
   return route.fulfill({status:answer?200:404,contentType:'application/json',body:JSON.stringify(answer??{})});
 });
 await page.goto(origin);
 await page.addScriptTag({content:code.join('\n')+'\nasync function buildBearer(){return "Bearer disposable"}'});
 // Isolate the emitted post-replay block. The fixture supplies no Testnet
 // verdict or signing session. It cannot exercise the enclosing submit call.
 const start=script.indexOf('const attached=await attachSuccessor(release);');
 const end=script.indexOf('}return[...batch,',start);
 assert.ok(start>0&&end>start);
 await page.addScriptTag({content:`
 const handoffActions=new Map(),privateIdentity=()=>'fixture',accountMarker=()=>null;
 async function readback(release){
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
   const {receipt,bundle}=await attachSuccessor(window.input);
   return {id:receipt.reviewSubjectBlake3,bundle:receipt.bundleBlake3,sha:await uorSha256Hex(UOR_TE.encode(JSON.stringify(bundle))),ready:receipt.releaseReady};
 });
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
 const readback=()=>page.evaluate(()=>readback(window.input));
 answer=structuredClone(transport);
 answer.standards.verifications.pop();
 await assert.rejects(readback(),/Independent standards evidence/);
 answer=transport;
 const {pending:initial,entry,payload}=await readback();
 assert.equal(initial.blocked,true);
 assert.equal(initial.bundle,b3(raw));
 assert.equal(entry.blocked,false);
 assert.equal(entry.bundle,b3(bytes));
 assert.equal(payload.kernelBundleBlake3,b3(bytes));
 assert.equal(payload.standardsVerifiedCount,rows.length);
 assert.equal(reads,12);
 console.log('Chromium transport',sha(bytes),reads,'requests, ten refusals, no release authorization');
}finally{await browser.close()}

// Independent #38 rehearsal. Sign only fixture rows, never send a proposal.
const {directory,receipts,signed}=await rehearsalInventory(stable,bytes);
const {reviewStage}=await browserOptions({stable,directory,browser:{successorBytes:bytes}},raw,{});
const stagedArtifacts=reviewStage(receipts);
assert.equal(stagedArtifacts.length,receipts.length);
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
