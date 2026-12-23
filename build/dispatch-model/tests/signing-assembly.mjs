import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {assembleOriginKernel,verifyInstalledOrigin,verifyFormDistribution,verifyOriginDistribution} from '../verifier/form-release.mjs';
import {signingParent,signingRules,browserParent} from '../verifier/combined-image.mjs';
import {reviewedRule} from '../verifier/compact-image.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const seed=readFileSync('build/reader-signing.json');
assert.equal(sha(seed),signingParent);
const image=readFileSync('build/publisher-signing-review.json');
const model=readFileSync('tests/combined-review-origin.json');
const pin='ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04';
const changes=['modeled-replay','separate-issuer'];
const subject={kernel:'12244bbecae74e6385d9702e28282fc1227144a280332a7faaa03880d304af4b',
 bundle:'1b415fc5c5b602e0fd788b7b32c0f0fbeefa3f525909c76216e3d94f9ebe5cde'};
const {runtime}=JSON.parse(JSON.parse(seed).assets['/artifacts/prism-workspace-source.json'].bodyText);
const first=[records[0],replaceWidth(runtime.services['compiler.chunks'])];
const edits=[...first,records[1],checkpointWidth(first)];
const review=(raw,ops)=>verifyInstalledOrigin(raw,seed,model,pin,ops,subject,changes);
for(const service of ['compiler.controller','compiler.driverModule']){
 const port={service,layouts:[signingRules[service][2]]};
 assert.ok(reviewedRule(port,signingParent));
 assert.ok(!reviewedRule(port,browserParent));
 assert.ok(!reviewedRule({...port,service:'ledger.head'},signingParent));
}
assert.throws(()=>verifyFormDistribution(seed,undefined,edits,subject),/isolated signing reader replay/);
assert.throws(()=>review(Buffer.concat([image,Buffer.from(' ')]),edits),/No reviewed browser installation/);
for(const ops of [[],first,edits.toReversed(),edits.slice(1),edits.concat(edits[0])]){
 assert.throws(()=>review(image,ops),/Unreviewed browser successor edits/);
 assert.throws(()=>assembleOriginKernel(seed,model,pin,ops,subject.kernel,changes),/no reviewed base/);
}
const other=readFileSync('tests/replay-bound-origin.json');
assert.throws(()=>assembleOriginKernel(seed,other,sha(other),edits,subject.kernel,changes),/review.test/);
const report=review(image,edits);
assert.equal(report.recordBindings.length,2);
assert.equal(report.assets,42);
console.log(report.kernel,report.bundle,report.assets);
