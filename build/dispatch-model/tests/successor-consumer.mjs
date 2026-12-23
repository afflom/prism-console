// Exercise the actual consumer against independently assembled inputs.
// The endpoint is simulated. No network calls, grants, or staging.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {successorImages} from './successor-images.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const hash=x=>digest(canonical(x));
const ledger='a'.repeat(64),kernelSha256=sha('kernel');
const evidence=['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'];
const policy=JSON.parse(readFileSync('models/successor-review.json'));
const combined=process.argv[2]==='--directory-transaction';
const transaction=combined||process.argv[2]==='--handoff-transaction';
assert.equal(process.argv.length,transaction?3:2);
const images=combined?{'directory-transaction':'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de'}:transaction?{'handoff-transaction':'1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1'}:{
 'custody-commit':'cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e',
 'successor-policy':'9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a',
 ...successorImages
};
function build(documents){
 const assets=Object.fromEntries(evidence.map((path,i)=>[path,{bodyText:documents[i]}]));
 assets['/unchanged']={bodyText:'é 🚀'};
 const bundle={assets},raw=JSON.stringify(bundle);
 const outputs=Object.fromEntries(Object.entries(assets).map(([path,a])=>[path,digest(a.bodyText)]));
 const parentRevision=digest('parent'),bundleBlake3=digest(raw);
 const reviewSubject={parentRevision,bundleBlake3,kernelSha256,evidence:[...evidence],outputsBlake3:hash(outputs),sourceBlake3:digest('source')};
 const receipt={parentRevision,bundleBlake3,outputs,kernel:{sha256:kernelSha256},bundleBytes:Buffer.byteLength(raw),
   reviewSubject,reviewSubjectBlake3:hash(reviewSubject),releaseReady:false};
 return {bundle,receipt};
}
const original=build(evidence.map(()=>JSON.stringify({type:'uor.verification-pending.v1'})));
const lookup={parentRevision:original.receipt.parentRevision,reviewSubjectBlake3:original.receipt.reviewSubjectBlake3,
 bundleSha256:sha(JSON.stringify(original.bundle))};
function fixture(change=()=>{}){
 const standards={verifications:[{id:'one'}],verifiedCount:1,failedChecks:0,allPassed:true,contradictions:[]};
 const docs=[{...standards,type:'uor.standards-conformance-witness.v1',kernelSha256},
   {type:'uor.capability-conformance-transcript.v1',kernelSha256,allChecksPassed:true,negativeTestsFailed:0}];
 change(docs);
 const documents=docs.map(doc=>JSON.stringify(doc)),final=build(documents);
 const result={...lookup,documents,standards:{...standards,independent:true},
   finalBundleSha256:sha(JSON.stringify(final.bundle)),finalReviewSubjectBlake3:final.receipt.reviewSubjectBlake3};
 return {result,final};
}
let projections;
function consumer(name,fetch){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),images[name]);
 const {assets}=JSON.parse(bytes);
 const script=assets['/manager-app.js'].bodyText;
 if(Object.hasOwn(successorImages,name)){
   const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
   const current=[script,assets['/artifacts/edge-translator-shim.js'].bodyText,
     source.runtime.handoffReview,source.graph.authoring.partitions];
   if(projections)assert.deepEqual(current.map(hash),projections);
   else projections=current.map(hash);
 }
 const names=['UOR_TE','UOR_B3_IV','UOR_B3_PERM','uorBlake3Hex','canonJsonStr','uorSha256Hex','releaseDigest',
   'sameRecord','requireMatch','attachSuccessor','admittedReceipt','admittedSuccessors','handoffModel','graphValue','handoffRule','reviewStep'];
 const nodes=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body;
 const code=nodes.filter(n=>names.includes(n.id?.name??n.declarations?.[0]?.id.name)).map(n=>script.slice(n.start,n.end));
 assert.equal(code.length,names.length);
 return runInNewContext(code.join('\n')+'\n;({attachSuccessor,admittedReceipt,admittedSuccessors,handoffModel})',
   {crypto:webcrypto,structuredClone,TextEncoder,Uint8Array,fetch,buildBearer:async()=>'fixture'});
}
for(const name of Object.keys(images)){
 let calls=0,reply;
 const {attachSuccessor,admittedReceipt,admittedSuccessors,handoffModel}=consumer(name,async(path,options)=>{
   calls++;
   assert.equal(path,'/reviewed-successor');
   assert.deepEqual(structuredClone(options),{method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
     headers:{authorization:'fixture','content-type':'application/json'},body:JSON.stringify(lookup)});
   reply.duringFetch?.();
   return {ok:reply.ok,headers:new Headers(reply.headers),json:async()=>reply.result};
 });
 if(name!=='custody-commit')assert.deepEqual(structuredClone(handoffModel.successor),policy);
 const reset=change=>reply={...fixture(change),ok:true,headers:{'x-prism-ledger':ledger,'content-type':'application/json'}};
 reset();
 const input=structuredClone(original);
 const attached=await attachSuccessor(input,ledger);
 assert.equal(calls,1);
 assert.deepEqual(input,original);
 assert.deepEqual(structuredClone(attached.bundle),reply.final.bundle);
 assert.deepEqual(structuredClone(attached.receipt),reply.final.receipt);
 const {receipt,identity}=attached;
 const {bundleBlake3,reviewSubjectBlake3,reviewSubject:{sourceBlake3}}=reply.final.receipt;
 assert.deepEqual(structuredClone(identity),{bundleBlake3,sourceBlake3,kernelSha256,reviewSubjectBlake3});
 assert.deepEqual(structuredClone(attached.standards),{...reply.result.standards,...identity});
 assert.equal(admittedReceipt(receipt),false);
 admittedSuccessors.set(receipt,canonical(receipt));
 assert.equal(admittedReceipt(receipt),true);
 assert.equal(admittedReceipt(structuredClone(receipt)),false);
 receipt.reviewSubject.sourceBlake3=digest('change');
 assert.equal(admittedReceipt(receipt),false);
 let refused=0;
 async function reject(value,reason=/Independent verification pending/){
   await assert.rejects(attachSuccessor(value,ledger),reason);
   refused++;
 }
 for(const change of [r=>r.releaseReady=true,r=>r.parentRevision='',r=>r.kernel.sha256='',r=>r.outputs={},
     r=>r.bundleBlake3='',r=>r.reviewSubjectBlake3='']){
   const copy=structuredClone(original);
   change(copy.receipt);
   await reject(copy);
 }
 const changed=structuredClone(original);
 changed.bundle.assets['/unchanged'].bodyText+='!';
 await reject(changed);
 assert.equal(calls,1,'Invalid input reached the endpoint');
 for(const change of [
   r=>r.ok=false,r=>delete r.headers['x-prism-ledger'],r=>r.headers['x-prism-ledger']='b'.repeat(64),
   r=>r.headers['content-type']='text/plain',r=>r.result.documents.pop(),r=>r.result.documents.reverse(),
   r=>r.result.documents[1]+=' ',r=>r.result.documents[0]='{',
   ...[...Object.keys(lookup),'finalBundleSha256','finalReviewSubjectBlake3'].map(k=>r=>r.result[k]+='0'),
   ...['independent','verifications','allPassed','verifiedCount','failedChecks','contradictions'].map(k=>r=>delete r.result.standards[k])
 ]){
   change(reset());
   await reject(structuredClone(original));
 }
 // Recompute both final digests so that a stale hash cannot explain a rejection.
 for(const change of [d=>d[0].allPassed=false,d=>d[1].allChecksPassed=false,d=>d[1].negativeTestsFailed=1,
   ...[0,1].flatMap(i=>[d=>d[i].type='wrong',d=>d[i].kernelSha256=sha('different'),d=>d[i].contradictions=['failed']])]){
   reset(change);
   await reject(structuredClone(original));
 }
 // Do not use a response for inputs edited while the request was in flight.
 for(const change of [v=>v.bundle.assets['/unchanged'].bodyText+='!',
   v=>v.receipt.reviewSubject.sourceBlake3=digest('different')]){
   const live=structuredClone(original);
   reset().duringFetch=()=>change(live);
   await reject(live,transaction?/Release changed during admission/:/Independent verification pending/);
 }
 assert.equal(refused,37);
 console.log(name,refused,'refusals, matching attachment and receipt identity checks');
}
