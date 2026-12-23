// Compare unsigned input streams, not receipts. A count cannot distinguish
// the title edit and the four operator edits on this installation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {stagePlan} from '../verifier/release-handoff.mjs';
import {operatorDraft} from './operator-successor.mjs';
import {operatorSuccessor,titleSuccessor} from '../verifier/agent-successor.mjs';
import {issuerTransport,sharedBrowser} from '../verifier/combined-origin.mjs';
import {handoffDigests} from '../verifier/hosted-browser.mjs';
const [root,stable,...flags]=process.argv.slice(2);
const shared=flags[0]==='--shared-browser';
assert.deepEqual(flags,shared?['--shared-browser']:[]);
const origin=shared?sharedBrowser:issuerTransport;
const {stageInputs}=await import(resolve(stable,'verifier/stable-release.mjs'));
const image=readFileSync(origin.projectionPath);
const installed={imageSha256:origin.projected};
const draft=await operatorDraft(root,{image,modelPath:resolve(root,'tests/replay-bound-origin.json')},origin);
const expectedSource=JSON.parse(image).manifest.sourceBlake3;
const child=operatorSuccessor(image,{edits:draft.edits,expectedSource},draft.bytes);
const control=titleSuccessor(image,installed.imageSha256,{edits:[{op:'setTitle',value:'SCM Δ'}],expectedSource});
function inputs(bytes){
 // For J-29 compare the receiver with the browser plan before checking
 // the pinned digest. Equal counts alone cannot identify the edited child.
 const plan=shared?stagePlan(bytes):null;
 const expected=plan&&[...plan.parts].flatMap(([path,parts])=>parts.map(part=>({path,payload:part.payloadBase64})));
 const hash=createHash('sha256');
 let count=0;
 for(const part of stageInputs(bytes)){
   if(expected){
     assert.equal(expected[count]?.path,part.path,'Receiver path differs at part '+count);
     assert.ok(expected[count].payload===part.payloadBase64,'Receiver payload differs at part '+count);
   }
   hash.update(part.path).update('\0').update(part.payloadBase64).update('\n');
   count++;
 }
 assert.equal(count,396);
 if(expected)assert.equal(count,expected.length);
 return hash.digest('hex');
}
const submitted=inputs(child.bytes),title=inputs(control.bytes);
assert.equal(submitted,shared?'235b6675ef6e77c0b0d388d38af66ce40610b46193fc352564f1bfcb6b4042d1':'23ffa4e59eca672659db285b064ef697bf8d66bb03f88120f61506ca97541858');
assert.equal(title,shared?'5f1f17d4f777413eb6a4613dba5e7bb3241f15ba60c8e0fae21a47b4465dd213':'fb77d2c9d87330c02195d129b05e481cfe3b42807d13213c99ffcd9e5aec3fca');
function compare(successorBytes,stream){
 const pair=handoffDigests({bytes:image,installation:installed,successorBytes});
 assert.equal(pair.expectedRebuilt,child.sha256);
 assert.equal(stream,submitted);
}
compare(child.bytes,submitted);
if(shared){
 const parent=readFileSync(origin.seedPath);
 assert.equal(createHash('sha256').update(parent).digest('hex'),origin.candidate);
 const parentStream=inputs(parent),installedStream=inputs(image);
 assert.equal(parentStream,'ea605e315128f210c02b5dc4278cce5e7279d1d16592c81bc615e31adf977b88');
 assert.equal(installedStream,'001f3c1910cd21e6a8a888ff45e749ddc7505ee95234570cace7aff0a513641c');
 assert.equal(new Set([parentStream,installedStream,submitted,title]).size,4);
 for(const stream of [parentStream,installedStream])
   assert.throws(()=>compare(child.bytes,stream),assert.AssertionError);
 console.log('Refused candidate and installation streams with the same chunk count');
}
for(const args of [[control.bytes,submitted],[child.bytes,title],[null,submitted],[image,submitted]])
 assert.throws(()=>compare(...args),assert.AssertionError);
console.log('396 unsigned operator chunks',submitted,'four substitutions refused');
