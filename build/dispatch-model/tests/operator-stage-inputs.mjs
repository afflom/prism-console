// Compare unsigned input streams, not receipts. A count cannot distinguish
// the title edit and the four operator edits on this installation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {operatorDraft} from './operator-successor.mjs';
import {operatorSuccessor,titleSuccessor} from '../verifier/agent-successor.mjs';
import {issuerTransport} from '../verifier/combined-origin.mjs';
import {handoffDigests} from '../verifier/hosted-browser.mjs';
const [root,stable]=process.argv.slice(2);
const {stageInputs}=await import(resolve(stable,'verifier/stable-release.mjs'));
const image=readFileSync(issuerTransport.projectionPath);
const installed={imageSha256:issuerTransport.projected};
const draft=await operatorDraft(root,{image,modelPath:resolve(root,'tests/replay-bound-origin.json')});
const expectedSource=JSON.parse(image).manifest.sourceBlake3;
const child=operatorSuccessor(image,{edits:draft.edits,expectedSource},draft.bytes);
const control=titleSuccessor(image,installed.imageSha256,{edits:[{op:'setTitle',value:'SCM Δ'}],expectedSource});
function inputs(bytes){
 const hash=createHash('sha256');
 let count=0;
 for(const part of stageInputs(bytes)){
   hash.update(part.path).update('\0').update(part.payloadBase64).update('\n');
   count++;
 }
 assert.equal(count,396);
 return hash.digest('hex');
}
const submitted=inputs(child.bytes),title=inputs(control.bytes);
assert.equal(submitted,'23ffa4e59eca672659db285b064ef697bf8d66bb03f88120f61506ca97541858');
assert.equal(title,'fb77d2c9d87330c02195d129b05e481cfe3b42807d13213c99ffcd9e5aec3fca');
function compare(successorBytes,stream){
 const pair=handoffDigests({bytes:image,installation:installed,successorBytes});
 assert.equal(pair.expectedRebuilt,child.sha256);
 assert.equal(stream,submitted);
}
compare(child.bytes,submitted);
for(const args of [[control.bytes,submitted],[child.bytes,title],[null,submitted],[image,submitted]])
 assert.throws(()=>compare(...args),assert.AssertionError);
console.log('396 unsigned operator chunks',submitted,'four substitutions refused');
