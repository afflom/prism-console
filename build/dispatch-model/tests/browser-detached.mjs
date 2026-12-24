// Offline comparison only. A matching layout is not a signing receipt.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {blake3} from '@noble/hashes/blake3';
import {stagePlan,bundlePath,stageLimit} from '../verifier/release-handoff.mjs';
import {providerSelection} from '../verifier/combined-origin.mjs';
import {operatorDraft} from './operator-successor.mjs';
import {operatorSuccessor} from '../verifier/agent-successor.mjs';
import {sha} from '../verifier/hosted-browser.mjs';

const [root,stable]=process.argv.slice(2);
const origin=providerSelection(['--candidate','b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909']);
const image=readFileSync(resolve(root,origin.projectionPath));
const draft=await operatorDraft(root,{image,modelPath:resolve(root,'tests/combined-review-origin.json')},origin);
const expectedSource=JSON.parse(image).manifest.sourceBlake3;
const child=operatorSuccessor(image,{edits:draft.edits,expectedSource},draft.bytes);
assert.equal(child.sha256,'98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1');

function layout(raw){
 const {bundle,parts}=stagePlan(raw);
 assert.deepEqual(bundle.chunkManifest,{});
 const chunkManifest={};
 let assetParts=0;
 for(const [path,{contentType}] of Object.entries(bundle.assets)){
   const rows=parts.get(path);
   const bytes=Buffer.concat(rows.map(r=>r.part));
   chunkManifest[path]={contentType,blake3:'blake3:'+Buffer.from(blake3(bytes)).toString('hex'),
     chunks:rows.map(({tagSha256,blake3})=>({tagSha256,blake3}))};
   assetParts+=rows.length;
 }
 const archive=Buffer.from(JSON.stringify({...bundle,assets:{},chunkManifest}));
 const kernelParts=Math.ceil(archive.length/stageLimit);
 const models=['standards-catalog','standards-conformance-witness','oauth-protocol-model',
   'capability-conformance-transcript','admission-observer-model','flow-control-model',
   'runtime-capabilities','prism-media-projections','emission-policy'];
 for(const model of models)assert.equal(chunkManifest['/artifacts/'+model+'.json'].chunks.length,1);
 const groups=[];
 for(let n=assetParts-models.length;n>0;n-=60)groups.push(Math.min(n,60));
 return {bundleSha256:sha(raw),archiveSha256:sha(archive),archiveBytes:archive.length,
   assetParts,kernelParts,records:1+assetParts+kernelParts,inline:1+assetParts+parts.get(bundlePath).length,
   groups,final:kernelParts+models.length+2}; // index and head
}
const measured=layout(readFileSync(resolve(stable,'build/measured-runtime.json')));
const report=JSON.parse(readFileSync(resolve(stable,'../../docs/evidence/measured-handoff-split.json')));
assert.equal(measured.bundleSha256,'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb');
for(const key of ['bundleSha256','archiveSha256','archiveBytes','assetParts','kernelParts','records'])
 assert.equal(measured[key],report[key],key);
const browser=layout(child.bytes);
assert.notEqual(browser.bundleSha256,measured.bundleSha256);
assert.notEqual(browser.archiveSha256,measured.archiveSha256);
assert.equal(browser.archiveSha256,'a27b7908fce95442b8a60ee0ab4198be4b18191ca87a9180b19d9eef11649aa9');
assert.equal(browser.inline,394);
assert.equal(measured.inline,395);
for(const plan of [browser,measured]){
 assert.deepEqual([...plan.groups,plan.final],report.companions.proposals.filter(p=>p.accepted).map(p=>p.rows));
 assert.deepEqual(plan.groups,[60,60,47]);
 assert.equal(plan.final,67);
 assert.equal(plan.final+plan.groups.reduce((a,b)=>a+b),plan.records+1);
}
console.log({measured,browser});

const evidence=process.argv[4];
if(evidence){
 const raw=readFileSync(resolve(evidence,'build/measured-successor.json'));
 assert.equal(sha(raw),'5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70');
 const copy=JSON.parse(child.bytes);
 const dir=resolve(evidence,'../../docs/evidence/declared-successor');
 for(const name of ['standards-conformance-witness','capability-conformance-transcript']){
   const asset=copy.assets['/artifacts/'+name+'.json'];
   const body=readFileSync(resolve(dir,name+'.json'),'utf8');
   assert.notEqual(sha(body),sha(asset.bodyText));
   asset.bodyText=body;
 }
 assert.ok(Buffer.from(JSON.stringify(copy)).equals(raw),'Changes outside the two measured documents');
 const paired=layout(raw);
 assert.equal(paired.archiveSha256,"fcd9b040bf43a7eee8b81dc18650f5ea3ef5fca9b51765f91e15b695b4eb5a90");
 assert.equal(paired.archiveBytes,browser.archiveBytes);
 assert.equal(paired.inline,395);
 assert.deepEqual([...paired.groups,paired.final],[60,60,47,67]);
 assert.equal(new Set([measured,browser,paired].map(p=>p.archiveSha256)).size,3);
 console.log({paired});
}
