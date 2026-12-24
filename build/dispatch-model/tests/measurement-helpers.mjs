import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const read=name=>JSON.parse(readFileSync('build/measurement-'+name+'.json'));
assert.throws(()=>runtimeReview(read('fit')),/Unreviewed surface helper/);
for(const [name,pin] of [
 ['preserved','8da9de8edeb9c45231de95393fb713e47d24ae2baae177c48b14a8bfa694872b'],
 ['combined','b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547']
]){
 const doc=read(name);
 const report=runtimeReview(doc);
 assert.equal(report.bundleSha256,pin);
 assert.deepEqual(report.decisions.counts,name==='combined'?{modelTargets:22,generic:35,modelTargetCallbacks:634,genericCallbacks:196}:{modelTargets:22,generic:22,modelTargetCallbacks:664,genericCallbacks:166});
 console.log(name,report.bundleSha256,report.decisions.counts);
}
