import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {reviewReceiptBuild} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {installation,edits} from './receipts-inputs.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const write=(name,r)=>writeFileSync('build/receipts-'+name+'.json',JSON.stringify(r,null,2)+'\n');
const sha=value=>createHash('sha256').update(value).digest('hex');
const seed=read('receipts-seed'),prior=read('factor-seed');
assert.equal(sha(seed),installation);
const baseline=boundary(JSON.parse(read('forms-seed')));
const observations=[];
for(const intent of [[],edits]){
 globalThis.gc?.();
 const {raw,report}=reviewReceiptBuild(prior,seed,intent);
 const doc=JSON.parse(raw),inventory=boundary(doc),registry=driverRegister(doc);
 const predicates=registry.definitions.filter(x=>x.operations.includes('receipt'));
 assert.equal(predicates.length,10);
 assert.equal(registry.bundleSha256,report.bundleSha256);
 assert.deepEqual(inventory.abi,baseline.abi);
 assert.equal(report.built.byteIdentical,true);
 assert.equal(report.built.functions,821);
 assert.equal(report.assets,42);
 assert.equal(report.releaseReady,false);
 assert.equal(report.bundleSha256,sha(raw));
 assert.ok(raw.length<8388608&&Buffer.byteLength(raw)<8388608);
 observations.push({bundle:report.bundleSha256,kernel:report.kernelSha256,subject:report.reviewSubjectBlake3,
   source:report.source,bytes:Buffer.byteLength(raw),interface:inventory.interfaceSha256});
 console.log(observations.at(-1));
 if(intent.length){
   assert.notEqual(observations[0].bundle,report.bundleSha256);
   assert.notEqual(observations[0].subject,report.reviewSubjectBlake3);
   assert.equal(observations[0].kernel,report.kernelSha256);
   write('inspection',report);
   write('drivers',registry);
   writeFileSync('build/receipts-child.json',raw);
 }
}
write('review',{observations,releaseReady:false});
