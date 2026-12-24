// Offline SCM staging inputs, never an approval or a bootstrap statement.
// Run from dispatch-model: node publisher/ledger/account-handoff.mjs BUILD FINAL_SHA256 OUTPUT
// BUILD is the independently observed build directory from account-evidence.mjs.
// The publisher must obtain authentic staging receipts before preparing a delta.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {membershipHost} from '../../tests/membership-image.mjs';
import {capturedPosts} from '../../tests/fixtures.mjs';
import {assembleComponent} from '../../verifier/component.mjs';
import {identify,matchReview} from '../../verifier/subject.mjs';
import {readObservationFiles,reviewEvidence,signingBytes,payloadType} from '../../verifier/evidence-review.mjs';
import {measureEvidenceCapacity} from '../../verifier/evidence-capacity.mjs';
import {verifyStagingClosure} from '../../verifier/publisher-rehearsal.mjs';
import {stagePlan,stageLimit,bundlePath,headPath} from '../../verifier/release-handoff.mjs';

const [directory,pin,output]=process.argv.slice(2);
assert.ok(directory&&output&&process.argv.length===5,'Expected BUILD FINAL_SHA256 OUTPUT');
assert.match(pin,/^[0-9a-f]{64}$/);
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=name=>readFileSync(join(directory,name));
const reviewedChild='129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35';
const parentRevision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
const baseVersion='1.52.0',targetVersion='1.52.1';
const raw=read('bundle.json'),final=read('independent-review/final-bundle.json');
assert.equal(sha(raw),reviewedChild);
assert.equal(sha(final),pin);
const candidate=JSON.parse(raw),receipt=JSON.parse(read('receipt.json'));
const {maximumBundleBytes}=measureEvidenceCapacity(candidate);
assert.ok(final.length<=maximumBundleBytes,'Final bundle exceeds the released SCM limit');
const doc=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const src=doc('prism-workspace-source');
const component=assembleComponent(doc('prism-runtime-library').kernel,src,Buffer.from(candidate.wasmBase64,'base64'));
const identified=identify(raw.toString(),component);
matchReview(identified,receipt);
const subject=identified.reviewSubject;
assert.equal(subject.version,targetVersion);
assert.equal(subject.parentRevision,parentRevision);
assert.deepEqual(src.graph.authoring.releasePolicy.decision.checkpoint,
 {version:baseVersion,revision:parentRevision,target:targetVersion});
const closure=verifyStagingClosure({bundleBytes:final,expectedBundleSha256:pin,expectedKernelSha256:subject.kernelSha256,
 expectedParentRevision:parentRevision,expectedAssetCount:42});

// Reopen both admission results and all independent observations. No input
// claiming a reviewer signature or an approval is consumed by this command.
const worker=new Worker(new URL('../../verifier/evidence-admission.mjs',import.meta.url),
 {workerData:{bundle:candidate,subject},execArgv:[]});
const [admission]=await once(worker,'message');
assert.equal(admission.allPassed,false);
const context={candidate,catalog:doc('standards-catalog'),component,identified,assembly:{reviewedChild},admission};
const review=await reviewEvidence(context,raw,readObservationFiles(directory),final);
const reviewBytes=read('independent-review/review-request.json');
assert.deepEqual(review,JSON.parse(reviewBytes));
assert.equal(review.signatureVerified,false);
assert.equal(review.releaseReady,false);
assert.equal(review.finalBundleSha256,pin);
assert.equal(review.finalAdmission.verifiedCount,36);
assert.equal(review.finalAdmission.plantedDefectsCaught,52);
assert.deepEqual(review.capabilities.failed,[]);

// Every unsigned input is emitted by the released parent WASM. Check its
// output byte-for-byte against the independent browser-compatible partitioner.
const call=await membershipHost();
const run=async(name,args)=>{
 const {structuredContent,isError}=await call(args,name);
 assert.ok(!isError&&structuredContent,name+' refused the offline request');
 return structuredContent;
};
const operations=JSON.parse(readFileSync(new URL('../../models/ledger-account-delta.json',import.meta.url)));
const testnet=await run('prism_verify_testnet',{operations});
assert.equal(testnet.operationsKappa,'blake3:ff8d046b2a2d9d3cf76e29cf154ded1d3bc36da5bed0a3983c9d690f431d45fc');
assert.ok(testnet.allPassed&&testnet.userAdmissible&&testnet.userOperationsEvaluated);
assert.equal(testnet.plantedDefectsCaught,52);
const verdict=await run('execute_graphql',{query:'query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}',
 variables:{ops:operations,r:parentRevision}});
const decision=verdict.data.evaluateGraphDelta;
assert.equal(decision.headRevision,parentRevision);
assert.ok(decision.admissible&&decision.simdVerified&&decision.patternVerdict.monotonicImprovement);
assert.deepEqual(decision.contradictions,[]);
assert.deepEqual(decision.missingFacetsGraph,[]);
assert.equal(decision.patternVerdict.antiPatternHits,0);

const plan=stagePlan(final),parts=[],files=[];
function wire(item){
 const payload=Buffer.from(item.payloadBase64,'base64');
 assert.equal(payload.toString('base64'),item.payloadBase64);
 assert.ok(signingBytes(payload).equals(Buffer.from(item.dssePaeBase64,'base64')));
 return {path:item.path,payloadType,payloadBase64:item.payloadBase64,dssePaeBase64:item.dssePaeBase64};
}
for(const [path,rows] of plan.parts){
 const first=parts.length;
 let bytes=0;
 for(const {part,...expected} of rows){
   const {contentType,chunkIndex,chunkCount}=expected;
   assert.ok(part.length>0&&part.length<=stageLimit);
   const result=await run('prism_encode_uorc_stage',{path,contentType,chunkIndex,chunkCount,
     contentBase64:part.toString('base64'),maxChunkBytes:stageLimit});
   assert.equal(result.encoded,true);
   assert.deepEqual(result.chunks,[expected],path+' part '+chunkIndex);
   const [chunk]=result.chunks;
   parts.push({...wire(chunk),chunkIndex,chunkCount,tagSha256:chunk.tagSha256,blake3:chunk.blake3});
   bytes+=part.length;
 }
 files.push({path,contentType:rows[0].contentType,first,count:rows.length,bytes});
}
assert.equal(files.length,43);
assert.equal(files.at(-1).path,bundlePath);
assert.equal(files.at(-1).bytes,final.length);
// The released GraphQL prepareKernelHead defaults to the current version.
// The explicit target is supported by prism_compile. Only the expected head
// predicate version advances. Parent emission receipts remain at 1.52.0.
const p=plan.head.predicate;
assert.equal(p.version,baseVersion);
const expected={...plan.head,predicate:{...p,version:targetVersion}};
const {kernelSha256,kernelBlake3,kernelBundleBlake3,bytes,kernelChunks,requiredChunkTags,
 blobTagSha256,modelKappa,compressionModelKappa}=p;
assert.equal(kernelBundleBlake3,closure.bundleBlake3);
const response=await run('prism_compile',{action:'assemble_kernel_bundle',kernelSha256,kernelBlake3,
 kernelBundleBlake3,bytes,kernelBytes:bytes,version:targetVersion,targetVersion,kernelChunks,
 requiredChunkTags,blobTagSha256,modelKappa,compressionModelKappa});
assert.equal(response.assembled,true);
const head=response.kernelHead;
assert.equal(head.path,headPath);
assert.equal(head.prepared,true);
assert.deepEqual(head.statement,expected);
assert.ok(Buffer.from(head.payloadBase64,'base64').equals(Buffer.from(JSON.stringify(expected))));
assert.equal(capturedPosts.length,0);
const summary={publisher:subject.publisher,target:subject.target,baseVersion,parentRevision,targetVersion,
 reviewedChild,finalBundleSha256:pin,kernelSha256,kernelBlake3,kernelBundleBlake3,
 finalReviewSubjectBlake3:review.finalReviewSubjectBlake3,reviewRequestSha256:sha(reviewBytes),
 bundleBytes:final.length,maximumBundleBytes,remainingBytes:maximumBundleBytes-final.length,
 assets:files.length-1,bundleParts:kernelChunks.length,totalParts:parts.length,releaseReady:false,
 reviewSignatureVerified:false,staged:false};
const out=Buffer.from(JSON.stringify({summary,operations,operationsKappa:testnet.operationsKappa,files,parts,kernelHead:wire(head)}));
writeFileSync(output,out,{flag:'wx',mode:0o600});
console.log(JSON.stringify({...summary,handoffSha256:sha(out),handoffBytes:out.length}));
