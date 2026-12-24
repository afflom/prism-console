// Independent check of the combined rule and the order of emitted declarations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {edgeProtocol} from '../verifier/protocol.mjs';
import {sourcePath} from './runtime.mjs';

import {createHash} from 'node:crypto';
import {decisionRows} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const raw=readFileSync('build/clock-effects.json');
assert.equal(sha(raw),'dd2c1fdb424e97594e5771c82070aea42a550437d7f20876c0ac47225c9ee9a0');
const bundle=JSON.parse(raw);
assert.equal(bundle.manifest.sha256,'29bc52fd2f360b09ac9b35f4618e852978d9df27f04e769704a22d79f01366fa');
assert.equal(sha(Buffer.from(bundle.wasmBase64,'base64')),bundle.manifest.sha256);
const review=runtimeReview(bundle);
const counts=review.decisions.counts;
assert.deepEqual(counts,{modelTargets:22,generic:22,modelTargetCallbacks:672,genericCallbacks:166});
// Project a completed migration using the reviewed callbacks of this image.
// Run the projection on a copy, without changing the measured inventory.
const issuer=review.callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='ISSUER');
const helpers=issuer.callbacks.filter(c=>c.reviewed);
assert.equal(helpers.length,12);
const projected={...issuer,callbacks:helpers,library:helpers.length,mixed:0,
  model:issuer.model+issuer.library+issuer.mixed-helpers.length};
const [target,...generic]=decisionRows([projected]);
assert.deepEqual(target,{...projected,callbacks:[],library:0});
assert.deepEqual(generic.flatMap(r=>r.callbacks).sort((a,b)=>a.line-b.line||a.column-b.column),helpers);
assert.equal(generic.reduce((n,r)=>n+r.library,0),helpers.length);
const mixed={kind:'mixed'};
const partial={...projected,callbacks:[...helpers,mixed],mixed:1,model:projected.model-1};
assert.deepEqual(decisionRows([partial])[0],{...partial,callbacks:[mixed],library:0});
assert.throws(()=>decisionRows([{...projected,library:helpers.length+1}]),assert.AssertionError);
assert.throws(()=>decisionRows([{...projected,mixed:1}]),assert.AssertionError);
assert.throws(()=>decisionRows([{...partial,callbacks:[...helpers,{...mixed,reviewed:helpers[0].reviewed}]}]),assert.AssertionError);
const edge=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const {runtime}=JSON.parse(bundle.assets[sourcePath].bodyText);
const output=r=>r.services['compiler.edgeHost'].output;
assert.equal(output(runtime).bindings.length,8);
assert.equal(output(runtime).checks.length,8);
assert.equal(edge.split(edgeProtocol(runtime)).length,2);
const mutations=[
 r=>{r.edgeEffectPolicy.fetch.retryAttempts=0},
 r=>{r.edgeEffectPolicy.requiredScheme='http://'},
 r=>{r.releaseSelection.refreshSeconds=301},
 r=>{r.edgeCalls.streamKeepaliveMs=30001},
 r=>{r.edgeCalls.exports.session='identity_claims'},
 r=>{output(r).checks.at(-1).unless.$all.shift()},
 r=>{output(r).checks.at(-1).unless.$all.pop()},
 r=>{output(r).value.at(-1).$join.at(-6).$json.$get.pop()},
 r=>{output(r).value.at(-1).$join.splice(-7,2)}
];
for(const mutate of mutations){
 const copy=structuredClone(runtime);
 mutate(copy);
 assert.throws(()=>edgeProtocol(copy),assert.AssertionError);
}
console.log({image:sha(raw),kernel:bundle.manifest.sha256,bytes:raw.length,counts,refused:mutations.length});
