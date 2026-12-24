// Compare exact reviewed callback locations and decisions after the declaration.
// Both images must already have their own verifier bindings.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {digest} from '../verifier/lowering.mjs';
import {declaredImage,selfTestImage} from '../verifier/proposal-decisions.mjs';
import {sourcePath} from './runtime.mjs';

const caps='/artifacts/runtime-capabilities.json';
function inspect(file,pin,complete){
 const raw=readFileSync(file);
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const image=JSON.parse(raw),read=path=>JSON.parse(image.assets[path].bodyText);
 const source=read(sourcePath),declared=source.models[caps];
 assert.equal(declared.inPrismRuntimeComplete,complete);
 assert.equal(declared.graphicalAuthoringOnly,complete);
 assert.equal(declared.hostToolchainRequired,false);
 const review=runtimeReview(image);
 assert.equal(review.boundary.inherited.length,0);
 assert.equal(review.decisions.counts.modelTargetCallbacks,0);
 const rows=review.callbacks.modules.flatMap(({path,rows})=>rows.map(({entry,role,classification,model,callbacks})=>
  ({path,entry,role,classification,model,callbacks})));
 assert.equal(rows.reduce((n,r)=>n+r.callbacks.length,0),review.decisions.counts.genericCallbacks);
 return {source,rows,generated:review.boundary.generated,totals:review.callbacks.totals};
}
const file='build/unsigned-'+declaredImage+'.json';
const before=inspect('build/self-test.json',selfTestImage,false),after=inspect(file,declaredImage,true);
const {modelKappa,...fields}=before.source.models[caps];
fields.inPrismRuntimeComplete=fields.graphicalAuthoringOnly=true;
before.source.models[caps]={...fields,modelKappa:'blake3:'+digest(fields)};
assert.ok(JSON.stringify(before.source)===JSON.stringify(after.source),'Unrelated source change');
assert.deepEqual(after.rows,before.rows);
assert.deepEqual(after.totals,before.totals);
assert.equal(after.generated,before.generated);
console.log(after.generated,'generated functions,',after.totals.libraryAndMixed,'identical callbacks');
