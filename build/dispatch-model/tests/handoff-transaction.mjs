// Exercise a fresh kernel graph evaluation and the emitted browser function.
// The revision binding and successor endpoint are fixtures. No release writes.
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {operations} from './testnet-input.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {stagePlan} from '../verifier/release-handoff.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {handoffPart} from '../verifier/handoff-review.mjs';
import {verifyServedSuccessor} from '../verifier/served-successor.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const hash=x=>digest(canonical(x));
const pins={
 'directory-decisions':'ff4f333d34b21409935cb044a7e9d9a1e13d47e7aca072b83003346fd8dcc08c',
 'directory-transaction':'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de',
 'identity-observations':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354',
 'handoff-transaction':'1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1'
};
const ledger='a'.repeat(64),parentRevision=digest('parent'),kernelSha256=sha('kernel');
const evidence=['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'];
const catalog={id:'profile',authority:'test',validatorIntegrity:digest('validator')};
const standards={allPassed:true,verifiedCount:1,failedChecks:0,contradictions:[],verifications:[{
 standardId:catalog.id,authority:catalog.authority,validatorIntegrity:catalog.validatorIntegrity,
 passedChecks:1,negativeChecks:1,failedChecks:0,conformance:'full'
}]};
const documents=[JSON.stringify({type:'uor.standards-conformance-witness.v1',kernelSha256,...standards}),
 JSON.stringify({type:'uor.capability-conformance-transcript.v1',kernelSha256,allChecksPassed:true,negativeTestsFailed:0})];
function create(docs,graph){
 const assets=Object.fromEntries(evidence.map((path,i)=>[path,{bodyText:docs[i]}]));
 assets['/artifacts/standards-catalog.json']={bodyText:JSON.stringify({standards:[catalog]})};
 const outputs=Object.fromEntries(Object.entries(assets).map(([key,row])=>[key,digest(row.bodyText)]));
 const bundle={assets},raw=JSON.stringify(bundle),bundleBlake3=digest(raw),sourceBlake3=digest('source');
 const reviewSubject={bundleBlake3,sourceBlake3,kernelSha256,parentRevision,evidence:[...evidence],outputsBlake3:hash(outputs)};
 const checkpoint={operations:[]};
 const receipt={bundleBlake3,sourceBlake3,baseSource:digest('base'),kernel:{sha256:kernelSha256},parentRevision,reviewSubject,
   app:{modelKappa:digest('app')},checkpointBlake3:hash(checkpoint),releaseReady:false,reviewSubjectBlake3:hash(reviewSubject),
   outputs,bundleBytes:Buffer.byteLength(raw)};
 return {bundle,receipt,checkpoint,plan:{binding:{ruleTableKappa:graph.ruleTableKappa,targetVersion:graph.specVersion}}};
}
function load(name){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pins[name]);
 return JSON.parse(raw);
}
const ast=s=>parse(s,{sourceType:'module',ecmaVersion:'latest'});
function browser(image,fetch,mcpCall){
 const code=image.assets['/manager-app.js'].bodyText;
 const config=JSON.parse(image.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const names=['UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex','releaseDigest',
   'sameRecord','requireMatch','attachSuccessor','admittedReceipt','admittedSuccessors','handoffModel','graphValue',
   'handoffRule','reviewStep','testnetReview','coversStandards','checkedGraphOperations'];
 const parts=ast(code).body.filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id.name));
 assert.equal(parts.length,names.length);
 return runInNewContext(parts.map(n=>code.slice(n.start,n.end)).join('\n')+
   '\n;({checkedGraphOperations,admittedReceipt,replayLedgers,testnetReview})',
   {config,structuredClone,crypto:webcrypto,Uint8Array,TextEncoder,mcpCall,fetch,buildBearer:async()=>'fixture'});
}
async function exercise(image,graph,fixed){
 const original=create(evidence.map(()=>JSON.stringify({type:'uor.verification-pending.v1'})),graph);
 const final=create(documents,graph);
 const {receipt:r}=original;
 const lookup={parentRevision,reviewSubjectBlake3:r.reviewSubjectBlake3,bundleSha256:sha(JSON.stringify(original.bundle))};
 let duringReview,duringEvaluation,reads=0;
 const client=browser(image,async(path,init)=>{
   assert.equal(path,'/reviewed-successor');
   assert.deepEqual(JSON.parse(init.body),lookup);
   reads++;
   duringReview();
   return Response.json({...lookup,documents,standards:{...standards,independent:true},
     finalBundleSha256:sha(JSON.stringify(final.bundle)),finalReviewSubjectBlake3:final.receipt.reviewSubjectBlake3},
     {headers:{'x-prism-ledger':ledger}});
 },async(method,params,options)=>{
   assert.equal(method,'tools/call');
   assert.equal(params.name,'prism_verify_testnet');
   assert.equal(options.requireAuth,true);
   assert.deepEqual(structuredClone(params.arguments.operations),operations);
   const {bundleBlake3,sourceBlake3,reviewSubjectBlake3,checkpointBlake3}=r;
   assert.deepEqual(structuredClone(params.arguments.revision),{bundleBlake3,sourceBlake3,kernelSha256,reviewSubjectBlake3,
     checkpointBlake3,expectedSource:r.baseSource,checkpoint:original.checkpoint});
   const reply={...graph,bundleBlake3,sourceBlake3,reviewSubjectBlake3,kernelSha256,checkpointBlake3,parentRevision,
     modelKappa:r.app.modelKappa,standards, replay:{matched:true,evaluators:['installed','candidate'],
       graphBlake3:hash(graph),standardsBlake3:hash(standards)}};
   const answer={structuredContent:reply};
   client.replayLedgers.set(answer,ledger);
   duringEvaluation();
   return answer;
 });
 const {checkedGraphOperations,admittedReceipt}=client;
 async function run(change,phase='review'){
   const input=structuredClone(original),batch=structuredClone(operations);
   duringEvaluation=()=>{if(phase==='evaluation')change(input,batch)};
   duringReview=()=>{if(change&&phase==='review')change(input,batch)};
   const result=checkedGraphOperations(batch,input);
   if(fixed&&change){
     await assert.rejects(result,phase==='review'?/Release changed during admission/:/Independent verification pending|Testnet rejected|Testnet did not verify/);
     assert.equal(admittedReceipt(input.receipt),false);
     assert.notEqual(input.receipt.reviewSubjectBlake3,final.receipt.reviewSubjectBlake3);
     return;
   }
   const staged=await result;
   assert.equal(admittedReceipt(input.receipt),true);
   assert.equal(admittedReceipt(structuredClone(input.receipt)),false);
   assert.equal(staged.at(-1).payload.kernelBundleBlake3,final.receipt.bundleBlake3);
   if(change){
     assert.equal(input.receipt.releaseReady,true);
     return;
   }
   assert.deepEqual(structuredClone(input),final);
   assert.equal(input.receipt.releaseReady,false);
   assert.deepEqual(structuredClone(staged.slice(0,-1)),operations);
   input.receipt.releaseReady=true;
   assert.equal(admittedReceipt(input.receipt),false);
 }
 const lateFlag=v=>v.receipt.releaseReady=true;
 if(!fixed){await run(lateFlag);return;}
 await run();
 const changes=[lateFlag,v=>v.receipt.parentRevision='changed',v=>v.receipt.kernel.sha256='changed',
   v=>v.receipt.outputs.extra='changed',v=>v.receipt.app.modelKappa='changed',
   v=>v.receipt={...v.receipt,releaseReady:true},v=>v.bundle={assets:{}},
   v=>v.checkpoint.operations.push({}),v=>v.plan.binding.targetVersion='changed',
   (_,ops)=>ops[0].payload.summary='changed'];
 for(const change of changes)await run(change);
 for(const change of [lateFlag,changes[7],changes[9]])await run(change,'evaluation');
 const before=reads;
 await assert.rejects(checkedGraphOperations([...operations,client.testnetReview.contract.signal],structuredClone(original)),
   /Remove supplied Testnet telemetry/);
 assert.equal(reads,before);
}
const combined=process.argv.includes('--directory-transaction');
const child=combined?'directory-transaction':'handoff-transaction';
const image=load(child);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const call=await boot(host,wasmBytes,assets,portable);
 const {structuredContent:graph}=await call({operations},'prism_verify_testnet');
 assert.equal(graph.allPassed,true);
 assert.equal(graph.plantedDefectInventory.length,53);
 await exercise(load(combined?'directory-decisions':'identity-observations'),graph,false);
 await exercise(image,graph,true);
 console.log(portable?'portable':'native','parent readiness drift reproduced, unchanged release accepted, late changes refused');
}
assert.equal(capturedPosts.length,0);

const source=JSON.parse(image.assets[sourcePath].bodyText);
const {drivers}=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const rules=JSON.parse(readFileSync('models/handoff-transaction.json'));
const script=image.assets['/manager-app.js'].bodyText;
const parts=stagePlan(Buffer.from(JSON.stringify(image))).parts.get('/manager-app.js');
const names=text=>text.match(/uor:\/\/[a-z0-9._-]*/ig)??[];
assert.deepEqual(parts.flatMap(({part})=>names(new TextDecoder('utf8',{fatal:true}).decode(part))),names(script));
assert.equal(runtimeReview(image).bundleSha256,pins[child]);
for(const token of ["reviewStep('attachment'","reviewStep('commit'",'receipt:digest(release.receipt)','structuredClone(release.receipt)']){
 assert.ok(script.includes(token));
 const changed=script.replace(token,token==='receipt:digest(release.receipt)'?'receipt:null':
   token==='structuredClone(release.receipt)'?'release.receipt':"reviewStep('other'");
 assert.throws(()=>verifyServedSuccessor(ast(changed),changed,true,true),/Changed successor declaration/);
}
const altered=structuredClone(source);
const guard=altered.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION');
guard.unless.$all.splice(1,1);
assert.throws(()=>handoffPart(altered,drivers),/Changed transaction guard/);
for(const [key,rule] of Object.entries(rules)){
 assert.equal(source.runtime.handoffReview.steps[key],rule);
 const bad=structuredClone(source);
 bad.runtime.handoffReview.steps[key]=rule.split('|').slice(0,-1).join('|');
 assert.throws(()=>handoffPart(bad,drivers),/Unreviewed handoff rules/);
}
console.log('Four consumer changes, two weakened rules and one missing compiler guard refused');
if(process.argv.includes('--compiler')){
 for(const portable of [false,true]){
   const bad=structuredClone(source);
   bad.runtime.handoffReview.steps.commit='Changed|same batch operations';
   const modified=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(bad))});
   const send=await boot(host,wasmBytes,modified,portable);
   const result=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(result.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
   console.log(portable?'portable':'native','weakened commit refused during rebuild');
 }
}
