// Build a genuinely different candidate. Only its explanation of Testnet
// coverage changes. A caller repeating the installed result would miss this.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadHost,boot} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {bootstrap,parameters,operations} from './replay-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/replay-seed.json');
assert.equal(sha(bytes),bootstrap);
const doc=JSON.parse(bytes);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const launch=async d=>{
 const k=await host.decodeKernelBundle(d,null,d.manifest.sha256,0,new Set(),'fixture');
 return boot(host,k.wasmBytes,k.assets);
};
const run=await launch(doc);
const edit={op:'setProjection',service:'testnet.report',path:['$let',1,'$let',8,'journeyExecution'],
 value:'Graph operations only. Browser and machine evidence requires separate observations.'};
const r=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits:[edit]}});
assert.ok(!r.isError,r.structuredContent.code);
const candidate=r.structuredContent;
assert.notEqual(candidate.kernel.sha256,doc.manifest.sha256);
const next=await launch(candidate.bundle),tool='prism_verify_testnet';
const before=(await run({operations},tool)).structuredContent;
const after=(await next({operations},tool)).structuredContent;
assert.equal(before.allPassed,true);assert.equal(after.allPassed,true);
assert.notEqual(before.journeyExecution,edit.value);
assert.equal(after.journeyExecution,edit.value);
assert.deepEqual({...before,journeyExecution:edit.value},after);
console.log('Two passing reports differ in one field',candidate.kernel.sha256);
globalThis.gc?.();
const replay=await run(parameters(candidate),tool);
assert.ok(replay.isError);
assert.equal(replay.structuredContent.code,'TESTNET_REPLAY_MISMATCH');
assert.equal(capturedPosts.length,0);
writeFileSync('build/replay-divergence.json',JSON.stringify({scope:'two offline kernels, one report text change',
 installed:bootstrap,child:sha(JSON.stringify(candidate.bundle)),kernel:candidate.kernel.sha256,
 change:edit,refusal:replay.structuredContent.code},null,2)+'\n');
console.log(replay.structuredContent.code);
