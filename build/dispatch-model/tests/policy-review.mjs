import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {inspectPrivatePolicy} from '../verifier/check.mjs';
const prior=readFileSync('build/factor-seed.json','utf8'),seed=readFileSync('build/policy-seed.json','utf8');
const raw=readFileSync(0,'utf8'),expected=JSON.parse(readFileSync('tests/policy-intent.json'));
const result=inspectPrivatePolicy(prior,seed,raw,expected);
assert.ok(result.byteIdentical&&!result.authorized&&!result.releaseReady);
for(const change of [x=>x.edits[1].value++,x=>x.edits[0].value=['ceiling/chunkCount'],x=>x.base=result.bundle,x=>x.edits[0].approved=true]){
 const other=structuredClone(expected);change(other);
 assert.throws(()=>inspectPrivatePolicy(prior,seed,raw,other));
}
console.log(JSON.stringify(result));
