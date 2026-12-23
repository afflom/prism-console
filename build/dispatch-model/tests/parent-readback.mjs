import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parentInventory,parentReadback,inventory,parentStatements,stageInputs} from '../verifier/stable-release.mjs';
import {fixtureDirectory} from './runtime.mjs';
const bridge=resolve(process.argv[2]);
const selected=process.argv[3]==='--selected';
assert.ok(selected||process.argv.includes('--view'));
if(selected)assert.match(process.argv[5],/^[a-f0-9]{64}$/);
const {parentStaging}=await import(bridge+'/tests/parent-staging.mjs');
const {fixtureFetch}=await import(bridge+'/tests/fixtures.mjs');
const raw=readFileSync(selected?process.argv[4]:bridge+'/build/publisher-combined-view.json');
const {rows,certificate,report}=await parentStaging(raw,new URL('../verifier/stable-release.mjs',import.meta.url),undefined,selected?process.argv[5]:undefined);
const directory=fixtureDirectory(certificate);
const receipts=[];
const inner=text=>Buffer.from(text,'base64').toString();
for(const row of rows){
 if(!row){receipts.push(null);continue}
 const {artifactUuid}=row;
 const response=await fixtureFetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
   {method:'POST',body:JSON.stringify({entryUUIDs:[artifactUuid]})});
 const [hit]=await response.json();
 const entry=hit[artifactUuid];
 const {payload,payloadType,signatures}=JSON.parse(inner(entry.body)).spec.content.envelope;
 assert.equal(inner(payload),entry.attestation.data);
 assert.equal(signatures.length,1);
 const [{keyid,sig}]=signatures;
 receipts.push({artifactUuid,envelope:{payloadType,payloadBase64:entry.attestation.data,publicKeyRaw:keyid,signatureBase64:inner(sig)}});
}
const result=parentReadback(raw,receipts,directory);
if(selected){
 assert.equal(report.bundleSha256,process.argv[5]);
 assert.equal(report.assemblyVersion,'1.52.0');
 assert.equal(report.graphqlVersion,'1.51.0');
 assert.equal(result.acceptedRowsSha256,report.acceptedRowsSha256);
 assert.equal(result.verified,report.verifiedPosts);
 assert.deepEqual(result.missing.map(r=>r.path),report.refused.map(r=>r.path));
 console.log(JSON.stringify({report,result}));
 if(process.argv.includes('--require-complete'))parentInventory(raw,receipts,directory);
 process.exitCode=result.missing.length?1:0;
}else{
assert.equal(result.verified,393);
assert.equal(result.acceptedRowsSha256,report.acceptedRowsSha256);
assert.equal(result.inventorySha256,null);
assert.throws(()=>parentInventory(raw,receipts,directory),/Incomplete parent staging/);
assert.deepEqual(result.missing.map(r=>r.path),report.refused.map(r=>r.path));
assert.throws(()=>inventory(raw,receipts,directory),/Wrong staged bytes/);
assert.throws(()=>parentReadback(raw,receipts.with(1,receipts[2]),directory),/Parent statement mismatch/);
assert.throws(()=>parentReadback(raw,receipts.with(2,receipts[1]),directory),/Duplicate parent receipt/);
const bad=structuredClone(receipts[1]);
bad.envelope.signatureBase64=Buffer.alloc(64).toString('base64');
assert.throws(()=>parentReadback(raw,receipts.with(1,bad),directory),/Invalid signature/);
console.log(result);
writeFileSync('build/parent-readback.json',JSON.stringify({scope:report.scope,bundleSha256:report.bundleSha256,...result},null,2)+'\n');

// Exercise the complete-inventory branch with an independent disposable
// signer. Never combine these synthetic statements with real readbacks.
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x;
const syntheticDirectory=fixtureDirectory({role:'maintainer',subject:'uor://offline-test',publicKey:{raw:publicKeyRaw}});
function signStatement(statement){
 const payload=Buffer.from(JSON.stringify(statement));
 const artifactUuid='3f28651b144fe93c'+createHash('sha256').update(payload).digest('hex');
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
 return {artifactUuid,envelope:{payloadType:'application/vnd.in-toto+json',payloadBase64:payload.toString('base64'),
   publicKeyRaw,signatureBase64:sign(null,pae,privateKey).toString('base64')}};
}
const all=Array.from(parentStatements(raw),({statement})=>signStatement(statement));
all.unshift(all.pop());
const complete=parentReadback(raw,all,syntheticDirectory);
assert.equal(complete.verified,396);
assert.deepEqual(complete.missing,[]);
assert.match(complete.inventorySha256,/^[a-f0-9]{64}$/);
assert.equal(complete.inventorySha256,complete.acceptedRowsSha256);
const newer=JSON.parse(Buffer.from(stageInputs(raw).next().value.payloadBase64,'base64'));
assert.throws(()=>parentReadback(raw,all.with(1,signStatement(newer)),syntheticDirectory),/Parent statement mismatch/);
const stale=JSON.parse(Buffer.from(all[0].envelope.payloadBase64,'base64'));
stale.predicate.version='1.51.0';
assert.throws(()=>parentReadback(raw,all.with(0,signStatement(stale)),syntheticDirectory),/Parent statement mismatch/);
console.log('Synthetic full control verified. Mixed issuer and stale version refused.');
const ordered=parentInventory(raw,all,syntheticDirectory);
assert.equal(ordered[0].path,'kernel-head.json');
assert.deepEqual(ordered.map(row=>row.artifactUuid),all.map(row=>row.artifactUuid));
assert.throws(()=>parentInventory(raw,all.with(0,signStatement(stale)),syntheticDirectory),/Parent statement mismatch/);
}
