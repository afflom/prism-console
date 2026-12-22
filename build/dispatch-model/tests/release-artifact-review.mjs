// Independent artifact envelopes for the countersignature adapter. No
// publisher or signer is connected and no fixture is an admission receipt.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {releaseReview} from '../src/release-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
const base64=text=>Buffer.from(text).toString('base64');
const image=JSON.parse(readFileSync('build/release-models.json'));
const app=image.assets['/manager-app.js'].bodyText;
const protocol=JSON.parse(app.match(/^const reviewProtocol=(.*);$/m)[1]);
assert.deepEqual(protocol.policy,JSON.parse(readFileSync('models/release-review.json')));
const gate=releaseReview(protocol,null,{canonical,sha,base64,bytes:t=>Buffer.from(t)});
const namespace='uor://uor/containers',payloadType='application/vnd.in-toto+json';
function prepare(statement,fields){
 const json=JSON.stringify(statement);
 return {...fields,statement,payloadType,payloadBase64:base64(json),
   paeBase64:base64('DSSEv1 28 '+payloadType+' '+Buffer.byteLength(json)+' '+json)};
}
for(const kind of ['chunk','kernel-head']){
 const chunk=kind==='chunk';
 const blake3='blake3:'+'b'.repeat(64),sha256='a'.repeat(64);
 const path=chunk?'/index.html':'kernel-head.json';
 const predicate=chunk?{blake3,path,chunkIndex:0,chunkCount:1}:
   {version:'1.53.0',kernelSha256:sha256,kernelBlake3:blake3};
 const item={kind,path,label:path,blake3,sha256,tagSha256:sha(kind),artifactUuid:'1'.repeat(80),
   predicateSha256:sha(canonical(predicate))};
 const proposal={candidateUuid:'2'.repeat(80),targetVersion:'1.53.0',stagedArtifacts:[item]};
 const fields={proposal:proposal.candidateUuid,artifactUuid:item.artifactUuid,kind,label:path,productionTag:item.tagSha256};
 const statement={_type:'https://in-toto.io/Statement/v1',subject:[
   {name:namespace,digest:{sha256:item.tagSha256}},
   {name:namespace+(chunk?'/chunk/'+blake3:'/edge-kernel-head/'+sha256),digest:{sha256:item.predicateSha256}}],
   predicateType:'https://uor.foundation/predicates/'+(chunk?'uorc-chunk':'edge-kernel-head')+'/v1',predicate};
 const reply=prepare(statement,fields);
 await gate.countersign(reply,proposal,item);
 for(const edit of [d=>d.subject.reverse(),d=>d.subject[1].name+='x',d=>d.predicateType+='x',
   d=>d.predicate.extension=true,d=>d.predicate={}]){
   const doc=structuredClone(statement);
   edit(doc);
   await assert.rejects(gate.countersign(prepare(doc,fields),proposal,item));
 }
 for(const field of ['proposal','artifactUuid','productionTag','paeBase64','payloadBase64'])
   await assert.rejects(gate.countersign({...reply,[field]:reply[field]+'x'},proposal,item));
 console.log(kind,'matched, 10 altered replies refused');
}

// Assemble a reviewed kernel proposal independently of the producer. The
// fixture exercises the comparison contract without issuing a promotion.
const {blake3}=await import('@noble/hashes/blake3');
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
const testnet=JSON.parse(app.match(/^const testnetReview=(.*);$/m)[1]);
const compare=releaseReview(protocol,testnet,{canonical,sha,digest,base64,bytes:t=>Buffer.from(t)}).compare;
const parent=sha('review-parent'),targetVersion='1.53.0';
const receipt={parentRevision:parent,releaseReady:true,kernel:{sha256:sha('wasm'),blake3:digest('wasm')},
  bundleBlake3:digest('bundle'),outputs:{'/index.html':digest('html')}};
const artifacts=['kernel-head.json','/index.html','/kernel/uor-kernel-bundle.json'].map((path,i)=>({
 kind:i?'chunk':'kernel-head',path,artifactUuid:String(i+1).repeat(80),tagSha256:sha(path),
 predicateSha256:sha('predicate'+i),admissionSealSha256:sha('seal'+i),
 ...(i?{blake3:digest('part'+i)}:receipt.kernel)
}));
const ops=[{op:'upsert_concern',prism:'otel',payload:{id:'accepted-control',summary:'Fixture'}}];
const signal=structuredClone(testnet.contract.signal);
for(const field of testnet.contract.telemetry)signal.payload[field]=field==='operationsKappa'?
 digest(canonical(ops)):testnet.expected[field];
Object.assign(signal.payload,{standardsVerified:true,standardsFailed:0,standardsVerifiedCount:36,
 kernelSha256:receipt.kernel.sha256,kernelBundleBlake3:receipt.bundleBlake3});
const vars={expectedRevision:parent,targetVersion,summary:'Fixture kernel proposal',operations:[...ops,signal],stagedArtifacts:artifacts};
const candidateRevision=sha(canonical({baseRevision:parent,operations:vars.operations}));
const core={type:'uor.graph.delta-candidate.v1',namespace,...vars,candidateRevision};
const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa};
const ledgerTag=sha(namespace+'#pure-kappa-ledger-v1');
const proposal=prepare({_type:'https://in-toto.io/Statement/v1',subject:[
 {name:namespace,digest:{sha256:ledgerTag}},
 {name:namespace+'/release/'+releaseKappa,digest:{sha256:sha(canonical(predicate))}}],
 predicateType:'https://uor.foundation/predicates/release-candidate/v1',predicate},
 {ledgerTag,releaseKappa,candidateRevision,targetVersion,admissible:true});
for(const route of ['scm','mcp']){
 const review={route,kind:'kernel',version:'1.52.0',vars,receipt};
 assert.deepEqual(await compare(proposal,review),predicate);
 for(const edit of [r=>r.receipt.releaseReady=false,r=>r.receipt.parentRevision=sha('other'),
   r=>r.receipt.kernel.sha256=sha('other'),r=>r.receipt.bundleBlake3=digest('other'),
   r=>r.vars.stagedArtifacts.pop(),r=>r.vars.stagedArtifacts.shift(),
   r=>r.vars.stagedArtifacts[1].predicateSha256=sha('different'),
   r=>r.vars.stagedArtifacts.reverse(),r=>r.vars.targetVersion='1.52.0',
   r=>r.vars.operations.at(-1).payload.standardsVerified=false]){
   const changed=structuredClone(review);
   edit(changed);
   await assert.rejects(compare(proposal,changed));
 }
 console.log(route,'reviewed kernel proposal matched, 10 changes refused');
}
