// Independent regression against two previously measured, isolated builds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {peerSuccessor,titleSuccessor} from '../verifier/agent-successor.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const [address,handoff]=process.argv.slice(2).map(path=>readFileSync(path));
const expectedSource=bytes=>JSON.parse(bytes).manifest.sourceBlake3;
const title=titleSuccessor(address,'f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2',
 {expectedSource:expectedSource(address),edits:[{op:'setTitle',value:'SCM Δ'}]});
assert.equal(title.sha256,'19de67d14200c298ac8d77fe1b8dd3348a87c34e83cee2b1a84c189984031fd1');
assert.equal(title.reviewSubjectBlake3,'blake3:d4a4fdec59c09afd65db436286223fdc7ecc0793a1165efd5b973b7fd6d01614');
const pin='7aed16fbc0b612dfc280ce97622bcde83b25beca3faad01ebc23d7e727593c6d';
const context={expectedSource:expectedSource(handoff),edits:[{op:'setPeerFreshness',value:15}]};
const peer=peerSuccessor(handoff,pin,context);
assert.equal(peer.sha256,'26ae3dc29c775da88b7e7ed1fde2daeacda86c63a9a4c84d25688c66565b3a2c');
const before=JSON.parse(handoff),after=JSON.parse(peer.bytes);
assert.equal(after.wasmBase64,before.wasmBase64);
const paths=Object.keys(after.assets).filter(k=>after.assets[k].bodyText!==before.assets[k].bodyText);
assert.deepEqual(paths.sort(),['/manager-app.js','/sw.js','/artifacts/edge-translator-shim.js',
 '/artifacts/edge-kernel-manifest.json','/artifacts/uor-kernel-bundle-manifest.json',
 '/artifacts/prism-app-bundle-manifest.json','/artifacts/prism-workspace-source.json'].sort());
assert.throws(()=>peerSuccessor(handoff,pin,{...context,expectedSource:'stale'}),assert.AssertionError);
assert.throws(()=>peerSuccessor(handoff,pin,{...context,edits:[...context.edits,...context.edits]}),assert.AssertionError);
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js']){
 for(const repeat of [false,true]){
   const damaged=structuredClone(before),asset=damaged.assets[path];
   asset.bodyText=repeat?asset.bodyText.repeat(2):'';
   const bytes=Buffer.from(JSON.stringify(damaged));
   assert.throws(()=>peerSuccessor(bytes,sha(bytes),context),/Expected one installed policy/);
 }
}
console.log('Both distributions matched. Six invalid requests or policy projections refused.');
