import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {assembleOriginKernel,verifyInstalledOrigin,verifyFormDistribution,verifyOriginDistribution} from '../verifier/form-release.mjs';
import {sharedEnrollmentParent,sharedEnrollmentRules,combinedEnrollmentParent,combinedEnrollmentRules,enrollmentParent,enrollmentRules,signingParent,signingRules,browserParent} from '../verifier/combined-image.mjs';
import {reviewedRule} from '../verifier/compact-image.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const shared=process.argv[2]==='--shared-enrollment';
const combined=process.argv[2]==='--combined-enrollment';
const enrollment=process.argv[2]==='--enrollment';
assert.equal(process.argv.length,shared||combined||enrollment?3:2);
const parent=shared?sharedEnrollmentParent:combined?combinedEnrollmentParent:enrollment?enrollmentParent:signingParent;
const seed=readFileSync(shared?'build/shared-enrollment.json':combined?'build/combined-enrollment.json':enrollment?'build/enrollment.json':'build/reader-signing.json');
assert.equal(sha(seed),parent);
const image=readFileSync(shared?'build/publisher-shared-enrollment-review.json':combined?'build/publisher-combined-enrollment-review.json':enrollment?'build/publisher-enrollment-review.json':'build/publisher-signing-review.json');
const model=readFileSync('tests/combined-review-origin.json');
const pin='ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04';
const changes=['modeled-replay','separate-issuer'];
const subject=shared?{kernel:'e72323f28ddf4d443b5c849d46477607a189329fbef3b75d85bb4f1706db95ef',bundle:'bfc5ab5c6f8b0cf91c52dff058462f1a25e6df69baebb441ea2b03cf591f6ead'}:combined?{kernel:'9e873e8fcedf64aa34652de0898869c7b446a7a9011800f03ff7fb92b1081dca',bundle:'44c9ce54c3800737d99f200dcd4eb1ee7e143f1c4130f32ede67e9167e50ede5'}:enrollment?{kernel:'72ab560ee65dbe8b568191ade28d70aeda49b167278ea2a7645dc6cad4cf5ad2',
 bundle:'d1e1245dde35046bf170a1e0af78044dbc5e704ee9f462554f5c3eb22967a451'}:{kernel:'12244bbecae74e6385d9702e28282fc1227144a280332a7faaa03880d304af4b',
 bundle:'1b415fc5c5b602e0fd788b7b32c0f0fbeefa3f525909c76216e3d94f9ebe5cde'};
const {runtime}=JSON.parse(JSON.parse(seed).assets['/artifacts/prism-workspace-source.json'].bodyText);
const first=[records[0],replaceWidth(runtime.services['compiler.chunks'])];
const edits=[...first,records[1],checkpointWidth(first)];
const review=(raw,ops)=>verifyInstalledOrigin(raw,seed,model,pin,ops,subject,changes);
for(const service of ['compiler.controller','compiler.driverModule']){
 const port={service,layouts:[(shared?sharedEnrollmentRules:combined?combinedEnrollmentRules:enrollment?enrollmentRules:signingRules)[service][2]]};
 assert.ok(reviewedRule(port,parent));
 assert.ok(!reviewedRule(port,browserParent));
 assert.ok(!reviewedRule({...port,service:'ledger.head'},parent));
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
