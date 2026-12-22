import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
assert.equal(process.permission.has('child'),false);
for(const p of ['verifier','bootstrap','build/relation-child.json'])assert.equal(process.permission.has('fs.read',p),false);
const seed=JSON.parse(readFileSync('build/context-parts-seed.json'));
assert.equal(sha(seed),'fba564ab5297e647c757b522438a5369fa0b2edcd822d0ba10e465980c2beb67');
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const portable=process.argv.includes('--portable'),path='/artifacts/agent-operating-context.json';
async function start(doc){
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const ctx=JSON.parse(doc.assets[path].bodyText);
 const plane=(await call({action:'synthesize_control_plane'})).structuredContent;
 assert.ok(plane.synthesized);
 const resolved=(await call({uri:ctx.uri},'resolve_resource')).structuredContent;
 assert.ok(JSON.stringify(ctx)===JSON.stringify(resolved),'Resolver mismatch');
 assert.ok(JSON.stringify(ctx)===JSON.stringify(JSON.parse(plane.artifacts[path].contentText)),'Synthesizer mismatch');
 assert.equal(capturedPosts.length,0);
 return async (context={},error)=>{
   globalThis.gc?.();
   const response=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,...context}});
   const r=response.structuredContent;
   if(error){assert.ok(response.isError);assert.equal(r.code,error);return}
   assert.ok(!response.isError,r.code);
   assert.equal(r.releaseReady,false);
   return r.bundle;
 };
}
const run=await start(seed);
assert.equal(sha(await run()),sha(seed));
console.log('Self',sha(seed));
const edits=[
 'Parent plan.parentRevision receipt.parentRevision','NextSource plan.sourceBlake3 checkpoint.resultSource',
 'Base binding.baseSource plan.baseSource','Draft header.candidateRevision checkpoint.resultSource',
 'Program binding.libraryBlake3 plan.libraryBlake3','Release header.releaseKappa plan.bundleBlake3',
 'Checkpoint binding.checkpointBlake3 preview.checkpointBlake3','Subject binding.reviewSubjectBlake3 plan.reviewSubjectBlake3',
 'Version header.targetVersion binding.targetVersion','Description header.summary binding.summary',
 'Kind header.kind policy.type','Expected binding.parentRevision header.expectedRevision'
].map(s=>{const [control,...value]=s.split(' ');return {op:'defineContract',control,value}});
const child=await run({edits});
const catalog=JSON.parse(child.assets[sourcePath].bodyText).graph.authoring;
const context=JSON.parse(child.assets[path].bodyText),length=Buffer.byteLength(child.assets[path].bodyText);
assert.equal(Object.keys(catalog.contracts).length,16);
assert.ok(length>65536);
assert.equal(child.assets['/manager-app.js'].bodyText.split('Private handoff mismatch · ').length,25);
for(const {control,value} of edits){
 const rule=catalog.contracts[control];
 assert.deepEqual(rule.targets,value);
 assert.deepEqual(rule.dependencies,value.map(key=>key.split('.')[0]));
 assert.deepEqual(context.workspaceGraph.authoring.contracts[control],rule);
}
console.log('Full',sha(child),child.manifest.sha256,length);
const cold=await start(child);
await cold({view:'edit',edits:[{...edits[0],control:'Overflow'}]},'CONTRACT_NAME_UNAVAILABLE');
assert.equal(sha(await cold()),sha(child));
console.log('Restored',sha(child));
