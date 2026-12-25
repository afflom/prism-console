// Isolated 1.52.0 rehearsal. Disposable fixture authority. No network, no
// publication, no channel promotion and no persisted signatures or receipts.
// Usage: node publisher/ledger/account-staging.mjs BUILD
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {generateKeyPairSync,sign,createHash,createPublicKey,verify} from 'node:crypto';
import {membershipHost} from '../../tests/membership-image.mjs';
import {fixtureDirectory,boot,loadHost} from '../../tests/runtime.mjs';
import {fixtureFetch,resetLedger,capturedPosts} from '../../tests/fixtures.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {signingBytes,payloadType} from '../../verifier/evidence-review.mjs';
import {stagePlan,compareStaging,compareRows,headPath,requireClosure} from '../../verifier/release-handoff.mjs';


const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pin=(path,digest)=>{
 const bytes=readFileSync(join(process.argv[2],path));
 assert.equal(sha(bytes),digest);
 return bytes;
};
const {summary,parts,kernelHead}=JSON.parse(pin('unsigned-scm-handoff.json',
 '3ac1f89e5f8192fc6f302f13ad95a685024c72609d60f43c54d7802af24738e0'));
assert.equal(summary.finalBundleSha256,'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
const final=pin('independent-review/final-bundle.json',summary.finalBundleSha256);
const plan=stagePlan(final);
assert.equal(plan.head.predicate.version,summary.baseVersion);
assert.equal(summary.targetVersion,'1.52.1');
plan.head.predicate.version=summary.targetVersion;
resetLedger();
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x,subject='uor://scm-fixture';
const directory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:publicKeyRaw}});
const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const headers={authorization:'Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url')};
const decode=s=>Buffer.from(s,'base64');
let call=await membershipHost(directory);
const gql=async(query,variables={})=>(await call({query,variables},'execute_graphql','tools/call',headers)).structuredContent;
const actor=(await call({},'who_am_i','tools/call',headers)).structuredContent;
assert.equal(actor.uri,subject);
assert.equal(actor.isMaintainer,true);
const queue=async()=>(await gql('query { workspace { version revision } releaseProposals }')).data;
const before=await queue();
assert.equal(before.workspace.revision,summary.parentRevision);
assert.equal(before.workspace.version,summary.baseVersion);
assert.deepEqual(before.releaseProposals,[]);
function envelope({payloadBase64,dssePaeBase64,paeBase64}){
 const bytes=signingBytes(decode(payloadBase64));
 assert.ok(bytes.equals(decode(dssePaeBase64??paeBase64)));
 return {payloadType,payloadBase64,publicKeyRaw,signatureBase64:sign(null,bytes,privateKey).toString('base64')};
}
async function retrieve(id){
 const response=await fixtureFetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
  {method:'POST',body:JSON.stringify({entryUUIDs:[id]})});
 assert.equal(response.status,200);
 const rows=await response.json();
 assert.equal(rows.length,1);
 assert.deepEqual(Object.keys(rows[0]),[id]);
 return rows[0][id];
}
const path='/artifacts/standards-conformance-witness.json';
const asset=plan.bundle.assets[path],witness=JSON.parse(asset.bodyText);
assert.equal(sha(asset.bodyText),'10db161b6fbece0946526c76ffd8f92503940c45009785d66f6aab86a33470ea');
assert.equal(witness.specVersion,summary.targetVersion);
assert.equal(witness.handRolledValidators,false);
const failure='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
const artifacts=[{path,contentType:asset.contentType,contentText:asset.bodyText}];
const assemble=async()=>(await call({artifacts},'prism_assemble_bundle')).structuredContent;
const parent=await assemble();
assert.equal(parent.admissionPassed,false);
assert.deepEqual(parent.contradictions.map(c=>c.code),[failure]);
assert.match(parent.contradictions[0].message,/Rank 25/);
const records=[],stagedArtifacts=[],refused=[];
async function stage(item){
 const {path,chunkIndex=0}=item;
 const payload=decode(item.payloadBase64);
 const {predicate:p,subject:subjects}=JSON.parse(payload);
 const isHead=path===headPath;
 const d=envelope(item);
 const count=capturedPosts.length;
 const response=await gql('mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',{d});
 const receipt=response.data?.stageReleaseArtifact;
 if(!receipt?.artifactUuid){
  assert.equal(capturedPosts.length,count);
  refused.push({path,chunkIndex,error:response.errors?.[0]?.message?.slice(0,128)??'missing receipt'});
  return;
 }
 assert.equal(capturedPosts.length,count+1);
 const {artifactUuid,rekorLogIndex}=receipt;
 assert.ok(receipt.staged);
 assert.equal(receipt.blake3,isHead?p.kernelBlake3:p.blake3);
 assert.match(artifactUuid,/^[a-f0-9]{80}$/);
 const entry=await retrieve(artifactUuid);
 assert.equal(entry.logIndex,rekorLogIndex);
 assert.ok(entry.attestation.data===item.payloadBase64);
 const wire=JSON.parse(decode(entry.body)).spec.content.envelope;
 assert.equal(wire.payloadType,payloadType);
 assert.ok(decode(wire.payload).toString()===item.payloadBase64);
 assert.equal(wire.signatures.length,1);
 const [signature]=wire.signatures;
 const key=createPublicKey(decode(signature.publicKey));
 assert.equal(key.export({format:'jwk'}).x,publicKeyRaw);
 assert.ok(verify(null,signingBytes(payload),key,decode(decode(signature.sig).toString())));
 records.push({path,chunkIndex,artifactUuid,entry});
 const row={kind:isHead?'kernel-head':'chunk',artifactUuid,label:path,path,blake3:isHead?p.kernelBlake3:p.blake3,
   ...(isHead?{sha256:p.kernelSha256}:{}),tagSha256:subjects[0].digest.sha256,emissionReceipt:p.emissionReceipt,
   admissionSealSha256:p.admissionSealSha256,predicateSha256:sha(canonical(p))};
 if(isHead)stagedArtifacts.unshift(row);else stagedArtifacts.push(row);

}
for(const part of parts)await stage(part);
await stage(kernelHead);
assert.equal(refused.length,1);
assert.equal(refused[0].path,path);
assert.equal(refused[0].chunkIndex,0);
assert.ok(refused[0].error.startsWith('ADMISSION_REJECTED ['+failure+']'));
const closure=compareStaging(plan,records,publicKeyRaw);
assert.deepEqual(closure.absent,[path]);
assert.equal(closure.receipts,396);
assert.throws(()=>requireClosure(closure),/Incomplete evidence/);
compareRows(plan,stagedArtifacts[0],stagedArtifacts.slice(1),records);
assert.equal(capturedPosts.length,396);
assert.deepEqual(await queue(),before);
console.log(JSON.stringify({fixture:true,version:summary.baseVersion,verified:records.length,refused:path,
 rejection:failure,complete:closure.complete,proposals:0}));

// Reopen the exact materialized successor under a new isolated ledger.
// No relabeling, omitted evidence, mutated rule or simulated activation.
const host=await loadHost(plan.bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(plan.bundle,null,summary.kernelSha256,0,new Set(),'fixture');
const witnessParts=parts.filter(item=>item.path===path);
assert.equal(witnessParts.length,1);
assert.ok(plan.parts.get(path)[0].part.equals(Buffer.from(asset.bodyText)));
for(const portable of [false,true]){
 resetLedger();
 const prior=capturedPosts.length;
 call=await boot(host,decoded.wasmBytes,new Map(decoded.assets),portable,directory);
 const result=await assemble();
 assert.equal(result.assembled,true);
 assert.equal(result.admissionPassed,true);
 assert.deepEqual(result.contradictions,[]);
 await stage(witnessParts[0]);
 assert.equal(refused.length,1,refused.at(-1).error);
 assert.equal(capturedPosts.length,prior+1);
 assert.equal(records.at(-1).path,path);
 console.log(JSON.stringify({fixture:true,version:summary.targetVersion,engine:portable?'portable':'native',
  witnessSha256:sha(asset.bodyText),admissionPassed:true,isolatedWitnessReadback:true}));
}
