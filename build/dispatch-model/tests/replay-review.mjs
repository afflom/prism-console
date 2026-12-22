import {checkReplay,deriveReplay} from '../verifier/check.mjs';
import {edits,bootstrap} from './replay-inputs.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const hash=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/'+name+'.json','utf8');
const seed=read('replay-seed'),previous=read('factor-seed');
assert.equal(hash(seed),bootstrap);
const lines=readFileSync('build/replay-loop.log','utf8').split('\n');
const results=[];
for(const changes of [[],edits]){
 const expected=deriveReplay(seed,changes),raw=JSON.stringify(expected);
 const bundle=hash(raw),kernel=expected.manifest.sha256;
 if(changes.length)assert.equal(lines[0],'Child '+bundle+' '+kernel);
 else assert.equal(bundle,bootstrap);
 const review=checkReplay(previous,seed,raw,changes);
 assert.deepEqual([review.built.functions,review.built.byteIdentical,review.releaseReady,review.assets],[818,true,false,42]);
 results.push({bundle,kernel,subject:review.reviewSubjectBlake3});
 if(changes.length){
  const {revision}=JSON.parse(lines[1].slice(8));
  assert.equal(revision.reviewSubjectBlake3,review.reviewSubjectBlake3);
  assert.equal(revision.sourceBlake3,review.source);
  assert.equal(revision.bundleBlake3,review.bundleBlake3);
  writeFileSync('build/replay-child.json',raw);
  writeFileSync('build/replay-inspection.json',JSON.stringify(review,null,2)+'\n');
 }
 console.log(bundle,review.reviewSubjectBlake3);
 globalThis.gc?.();
}
assert.notEqual(results[0].subject,results[1].subject);
assert.equal(results[0].kernel,results[1].kernel);
writeFileSync('build/replay-review.json',JSON.stringify({results,releaseReady:false},null,2)+'\n');
