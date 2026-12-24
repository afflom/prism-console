// Test the actual emitted browser comparison up to the independent receipt
// gate. No approved receipt, private key or signing callback is available.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {distribution,submission} from '../verifier/compact-inventory.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
import {canonical} from '../verifier/canonical.mjs';
const raw=readFileSync('build/inventory-browser.json');
assert.equal(sha(raw),'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90');
const {assets}=JSON.parse(raw);
const app=assets['/manager-app.js'].bodyText;
const policy=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring.releasePolicy;
function extract(name){
 const start=app.indexOf('function '+name+'(');
 assert.ok(start>0);
 return app.slice(start,parseExpressionAt(app,start,{ecmaVersion:'latest'}).end);
}
const factory=Function('admittedReceipt',extract('inlineInventory')+';return '+extract('releaseReview'));
const {revision,version,target}=policy.decision.checkpoint;
const reached=Error('reached independent receipt gate');
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
const review=factory(()=>{throw reached})({policy,candidate:{baseVersion:target}},
 {contract:{signal:{op:'signal',payload:{prism:'audit'}},telemetry:[]}},{canonical,sha,digest});
const release=distribution(),{rows,head}=release;
const {inline,ids}=submission(release);
assert.equal(inline.length,12);
const receipt={bundleBlake3:head.predicate.kernelBundleBlake3};
const compare=(inventory,stagedArtifacts=inline)=>review.compare({},{route:'scm',kind:'kernel',version,receipt,inventory,
 vars:{expectedRevision:revision,targetVersion:target,operations:[{op:'edit'},{op:'signal'}],stagedArtifacts}});
await assert.rejects(compare(rows),e=>e===reached);
const faults=[
 [rows.slice(0,-1)],[rows.toSpliced(1,2,rows[2],rows[1])],[rows.with(2,rows[1])],
 [rows.with(-1,{...rows.at(-1),predicateSha256:sha('bad')})],
 [rows,submission(release,{ids:ids.slice(0,-1)}).inline],[rows,submission(release,{ids:ids.toReversed()}).inline],
 [rows,submission(release,{digest:sha('bad')}).inline],[rows,inline.slice(0,-1)],
 [rows,inline.with(3,inline[2])],[rows,inline.with(1,{...inline[1],artifactUuid:ids[1]})]
];
for(const args of faults)await assert.rejects(compare(...args),{message:policy.review.errors.receipt});
console.log('Twelve inline rows reached receipt verification. Ten altered inventories refused before it.');
