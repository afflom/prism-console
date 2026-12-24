// Check the compiler guard and the independent verifier against altered
// transport rules. No query is dispatched by this test.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {accountControlPart} from '../verifier/account-control.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {authorityRequests} from './authority-requests.mjs';

const raw=readFileSync('build/account-transport.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d');
const image=JSON.parse(raw),read=p=>JSON.parse(image.assets[p].bodyText);
const source=read(sourcePath),lib=read('/artifacts/prism-runtime-library.json');
const prior=JSON.parse(readFileSync('build/combined-account-views.json'));
const original=JSON.parse(prior.assets[sourcePath].bodyText);
assert.deepEqual(source.runtime.accountControl,{
 ...original.runtime.accountControl,type:'prism.account.control.v4',
 transport:JSON.parse(readFileSync('models/account-transport.json'))
});
assert.deepEqual(authorityRequests(source),authorityRequests(original));
const worker='/artifacts/edge-translator-shim.js';
assert.ok(image.assets[worker].bodyText===prior.assets[worker].bodyText);
const callbacks=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='delegationResults').callbacks;
const before=callbacks(prior),after=callbacks(image);
assert.equal(after.length,59);
assert.deepEqual(after.filter((c,i)=>c.sha256!==before[i].sha256).map(c=>c.name),['delegatedQuery']);
assert.ok(!after.find(c=>c.name==='delegatedQuery').reviewed);
const portable=process.argv.includes('--portable');
const host=await loadHost(image.assets[worker].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
for(const alter of [
 t=>t.endpoint='/other',t=>t.options.credentials='include',t=>t.options.redirect='follow',
 t=>t.rpc.tool='other',t=>t.response.success=403,t=>t.response.envelope='accepted'
]){
 const s=structuredClone(source);
 alter(s.runtime.accountControl.transport);
 assert.throws(()=>accountControlPart(s,lib.drivers),/Unreviewed account rules/);
 const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(s))});
 const run=await boot(host,wasmBytes,input,portable);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(result.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}
console.log(portable?'portable':'native','refused all six altered transport models');
