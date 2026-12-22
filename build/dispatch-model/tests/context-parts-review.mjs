import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewContextParts} from '../verifier/check.mjs';
import {capacity} from './plan-capacity.mjs';
const read=name=>readFileSync('build/'+name,'utf8');
const seed=read('context-parts-seed.json'),parent=read('relation-child.json'),pre=read('factor-seed.json');
const log=read('context-parts-native.log');
const [self,full,restored]=log.trim().split('\n').map(row=>row.split(' '));
const report={parent:capacity(parent),after:capacity(seed),releaseReady:false,observations:[]};
assert.equal(report.after.bundle,self[1]);
assert.ok(report.after.largest<60000);
assert.equal(report.parent.largest,64877);
for(const [isFull,row] of [[false,self],[true,full]]){
 const result=reviewContextParts(pre,parent,seed,isFull,row[2]);
 assert.equal(result.bundleSha256,row[1]);
 assert.equal(result.releaseReady,false);
 assert.equal(result.built.byteIdentical,true);
 assert.deepEqual([result.assets,result.built.functions],[42,821]);
 if(isFull){
   assert.equal(result.kernelSha256,full[2]);
   assert.ok(+full[3]>65536);
   assert.equal(restored[1],row[1]);
 }
 console.log(row[0],result.bundleSha256,result.reviewSubjectBlake3);
 report.observations.push({scope:row[0],bundle:row[1],kernel:result.kernelSha256,subject:result.reviewSubjectBlake3,contextBytes:isFull?+full[3]:Buffer.byteLength(JSON.parse(seed).assets['/artifacts/agent-operating-context.json'].bodyText)});
 globalThis.gc?.();
}
writeFileSync('build/context-parts-review.json',JSON.stringify(report,null,2)+'\n');
