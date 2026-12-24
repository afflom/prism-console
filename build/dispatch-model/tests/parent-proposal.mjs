// Isolated first-upgrade receiver test. Never call prepareStable on synthetic evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fixtureDirectory} from './runtime.mjs';
import {parentIndexReadback,parentReadback,inventory,inventoryTransport} from '../verifier/stable-release.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {concernFor} from '../verifier/stable-command.mjs';
const measured=process.argv[3]==='--measured-runtime';
if(measured)assert.equal(process.argv.length,4);
const bridge=resolve(process.argv[2]);
const {parentStaging}=await import(bridge+'/tests/parent-staging.mjs');
const {fixtureFetch,capturedPosts}=await import(bridge+'/tests/fixtures.mjs');
const raw=readFileSync(measured?'build/measured-runtime.json':bridge+'/build/publisher-parent-control.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const measuredPin='497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb';
assert.equal(sha(raw),measured?measuredPin:'122632bf5cd65e6da4338ff88c6a1accc119af42e59992e76079a449e075320d');
const decode=x=>Buffer.from(x,'base64').toString();
async function receipt({artifactUuid}){
 const reply=await fixtureFetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
   {method:'POST',body:JSON.stringify({entryUUIDs:[artifactUuid]})});
 const [hit]=await reply.json();
 const entry=hit[artifactUuid];
 const {payload,payloadType,signatures}=JSON.parse(decode(entry.body)).spec.content.envelope;
 assert.equal(decode(payload),entry.attestation.data);
 assert.equal(signatures.length,1);
 const [{keyid,sig}]=signatures;
 return {artifactUuid,envelope:{payloadType,payloadBase64:entry.attestation.data,publicKeyRaw:keyid,signatureBase64:decode(sig)}};
}
await parentStaging(raw,new URL('../verifier/stable-release.mjs',import.meta.url),async({certificate,rows,encode,gql,call,queue,signed})=>{
 const directory=fixtureDirectory(certificate);
 const receipts=await Promise.all(rows.map(receipt));
 const result=parentReadback(raw,receipts,directory);
 assert.equal(result.verified,measured?395:397);
 assert.equal(result.inventorySha256,measured?'26d2c241ae3fdb7f9d5a3395d39043d49b41e9bf6b5a590930dc7e93ffe36917':'6cd003939f0fac869c5682ff7efe08b13ed8651cad74935e7991aee0fbe76c50');
 assert.equal(result.inventorySha256,sha(canonical(rows)));
 assert.throws(()=>inventory(raw,receipts,directory),/Wrong staged bytes/);
 const {bytes,parts}=inventoryTransport(raw,rows);
 assert.equal(bytes.length,measured?33107:33273);
 assert.equal(parts.length,1);
 const index=await encode(parts[0]);
 assert.ok(index);
 assert.deepEqual(parentIndexReadback(parts[0],await receipt(index),directory),index);
 const paths=['standards-catalog','standards-conformance-witness','runtime-capabilities',
 'prism-media-projections','oauth-protocol-model','capability-conformance-transcript',
 'admission-observer-model','emission-policy','flow-control-model'].map(x=>'/artifacts/'+x+'.json');
 const stagedArtifacts=[rows[0],index,...[...paths,'/kernel/uor-kernel-bundle.json'].map(path=>rows.find(r=>r.path===path))];
 assert.ok(stagedArtifacts.every(Boolean));
 const before=await queue(),writes=capturedPosts.length;
 const draft=measured?{summary:'Review Prism 1.52.0 contributor runtime '+measuredPin,operations:[concernFor(raw,{
   finalBundleSha256:measuredPin,reviewSubjectBlake3:'blake3:d3250f119b5762387e09dabdb905541c835593fcfeb40ce06b3812de0878e1da'
 })]}:JSON.parse(readFileSync('build/prism-1.52.0-scm-review.json')).draft;
 assert.equal(stagedArtifacts.length,12);
 assert.equal(writes,result.verified+1);
 assert.throws(()=>parentIndexReadback(parts[0],receipts[1],directory),/Wrong parent inventory/);
 const attempts=[];
 const prepare=(operations,artifacts)=>{
   return gql('query($targetVersion:String,$expectedRevision:String,$summary:String,$operations:JSON!,$stagedArtifacts:JSON){prepareGraphDeltaStatement(targetVersion:$targetVersion,expectedRevision:$expectedRevision,summary:$summary,operations:$operations,stagedArtifacts:$stagedArtifacts)}',
     {targetVersion:'1.52.0',expectedRevision:before.data.workspace.revision,summary:draft.summary,operations,stagedArtifacts:artifacts});
 };
 async function attempt(label,operations,expected,artifacts=stagedArtifacts){
   const prepared=await prepare(operations,artifacts);
   const proposal=prepared.data?.prepareGraphDeltaStatement;
   assert.equal(proposal?.admissible,true);
   const envelope=signed(proposal.payloadBase64);
   const payload=decode(envelope.payloadBase64);
   const statement=JSON.parse(payload);
   assert.ok(canonical(statement.predicate.stagedArtifacts)===canonical(artifacts));
   const original=globalThis.fetch,reads=[];
   let reply;
   try{
     globalThis.fetch=async(url,init={})=>{
       const u=new URL(url);
       if(u.origin==='https://rekor.sigstore.dev'&&u.pathname.startsWith('/api/v1/log/entries/')){
         const batch=u.pathname.endsWith('/retrieve');
         const ids=batch?JSON.parse(init.body).entryUUIDs:[u.pathname.split('/').pop()];
         const response=await original(url,init);
         assert.equal(response.status,200);
         const json=await response.clone().json();
         const entries=batch?json:[json];
         assert.equal(entries.length,ids.length);
         assert.deepEqual(entries.map(entry=>Object.keys(entry)),ids.map(id=>[id]));
         reads.push({method:init.method??'GET',ids});
         return response;
       }
       return original(url,init);
     };
     reply=await gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope});
   }finally{globalThis.fetch=original;}
   const oversized=expected==='Payload >= 85 KB';
   const audit=expected==='INCOMPLETE_RELEASE_ARTIFACT_CLOSURE'||oversized;
   const count=audit?Math.ceil(artifacts.length/5):0;
   const initial=reads.slice(0,count);
   assert.ok(initial.every(x=>x.method==='POST'&&x.ids.length<=5));
   assert.deepEqual(initial.flatMap(x=>x.ids),audit?artifacts.map(r=>r.artifactUuid):[]);
   const closure=reads.slice(count);
   const bundle=rows.filter(r=>r.path==='/kernel/uor-kernel-bundle.json');
   if(audit&&!oversized){
     assert.deepEqual(closure[0],{method:'GET',ids:[rows[0].artifactUuid]});
     assert.ok(closure.slice(1).every(x=>x.method==='POST'&&x.ids.length<=10));
     assert.deepEqual(closure.slice(1).flatMap(x=>x.ids),bundle.map(r=>r.artifactUuid));
   }else assert.deepEqual(closure,[]);
   const readback={auditBatches:initial.length,headReads:closure.length?1:0,
     bundleBatches:Math.max(0,closure.length-1),bundleReceipts:closure.length?bundle.length:0};
   const code=reply.rpcError?.message??/^ADMISSION_REJECTED \[([A-Z0-9_]+)\]/.exec(reply.errors?.[0]?.message)?.[1];
   if(reply.rpcError)assert.equal(reply.rpcError.code,oversized?-32602:-32002);
   assert.equal(code,expected,label);
   if(measured)console.log(label,artifacts.length,Buffer.byteLength(payload),code);
   assert.deepEqual(await queue(),before);
   assert.equal(capturedPosts.length,writes);
   attempts.push({label,readback,inline:artifacts.length,payloadBytes:Buffer.byteLength(payload),
     envelopeBytes:Buffer.byteLength(JSON.stringify(envelope)),httpStatus:reply.httpStatus??200,code});
 }
 if(measured){
   const [{prism,...untargeted}]=draft.operations;
   assert.equal(prism,'console-ui');
   const failed=(await prepare([untargeted],stagedArtifacts)).data.prepareGraphDeltaStatement;
   assert.equal(failed.admissible,false);
   assert.deepEqual(failed.contradictions.map(c=>c.code),['UNKNOWN_TARGET_PRISM']);
 }
 await attempt('draft',draft.operations,'HOARE_TESTNET_WITNESS_REQUIRED');
 const witness=await call('prism_verify_testnet',{operations:draft.operations});
 assert.equal(witness.plantedDefectsCaught,44);
 assert.equal(witness.allPassed,true);
 if(measured)assert.equal(witness.userAdmissible,true);
 const fields=['allPassed','userAdmissible','userContradictions','plantedDefectsCaught','plantedDefectsTotal',
   'ruleTableRankCount','closureGates','specVersion','admissionKernelVersion','observerPatternActive'];
 const {kernelSha256,kernelBundleBlake3}=JSON.parse(bytes);
 const signal={op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO',
   ...Object.fromEntries(fields.map(k=>[k,witness[k]])),kernelSha256,kernelBundleBlake3}};
 const operations=[...draft.operations,signal];
 await attempt('parent Testnet',operations,'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN');
 // The historical control uses synthetic values. On the measured image,
 // derive the two capability flags from its pinned transcript.
 const standards=JSON.parse(JSON.parse(raw).assets['/artifacts/standards-conformance-witness.json'].bodyText);
 let capabilityBijectionVerified=true,antiMockVerified=true;
 if(measured){
   const transcript=JSON.parse(JSON.parse(raw).assets['/artifacts/capability-conformance-transcript.json'].bodyText);
   assert.equal(standards.allPassed,true);
   assert.equal(standards.failedChecks,0);
   assert.equal(transcript.allChecksPassed,true);
   assert.equal(transcript.negativeTestsFailed,0);
   assert.equal(transcript.mockTransportOnly,false);
   assert.equal(transcript.realMcpSdkClient,true);
   const advertised=Object.values(transcript.advertisedCapabilities).flat();
   assert.equal(advertised.length,35);
   assert.equal(transcript.capabilityChecks.length,11);
   capabilityBijectionVerified=[...advertised,...transcript.capabilityChecks].every(c=>c.positivePassed&&c.negativePassed);
   antiMockVerified=transcript.realMcpSdkClient&&!transcript.mockTransportOnly&&transcript.negativeTestsFailed===0;
   assert.ok(capabilityBijectionVerified&&antiMockVerified);
 }
 Object.assign(signal.payload,{standardsVerified:standards.allPassed,standardsVerifiedCount:standards.verifiedCount,
   standardsFailed:standards.failedChecks,capabilityBijectionVerified,antiMockVerified});
 const kind=measured?'measured':'synthetic';
 await attempt(kind+' compact',operations,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE');
 const firstByPath=[...new Set(rows.map(r=>r.path))].map(path=>rows.find(r=>r.path===path));
 firstByPath.splice(1,0,index);
 await attempt(kind+' per path',operations,'INCOMPLETE_RELEASE_ARTIFACT_CLOSURE',firstByPath);
 if(measured){
   const kernel=rows.filter(r=>r.path==='/kernel/uor-kernel-bundle.json');
   assert.equal(kernel.length,218);
   // Even without the index and optional assets, list the head, all
   // required model receipts and every ordered kernel part.
   const required=[rows[0],...rows.filter(r=>paths.includes(r.path)),...kernel];
   assert.equal(required.length,228);
   await attempt('measured required models and kernel',operations,'Payload >= 85 KB',required);
 }
 await attempt(kind+' inline',operations,'Payload >= 85 KB',rows);
 writeFileSync(measured?'build/measured-proposal.json':'build/parent-proposal.json',JSON.stringify({
   scope:measured?'Archived 1.51.0 receiver, measured bytes, disposable identities and in-memory ledger. No live submission.':'Archived 1.51.0 receiver, isolated ledger and synthetic control. No live submission.',
   bundleSha256:sha(raw),controller:'7.8.0',verified:result.verified,inventorySha256:result.inventorySha256,
   inventoryBytes:bytes.length,indexVerified:true,attempts,candidateWrites:capturedPosts.length-writes,
   unchanged:before.data},null,2)+'\n');
});
