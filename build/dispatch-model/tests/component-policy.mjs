// Private input mutations must never authorize additional host capabilities
// or replace a binary with a caller-supplied artifact.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const mutate=[
 spec=>spec.hostAccess='network',
 spec=>spec.command='wasi:cli/run@0.1.0',
 spec=>spec.path='/manager-app.js',
 spec=>spec.exports.transition='edge_init',
 spec=>spec.exports['part-bytes']='workspace_dispatch',
 spec=>spec.exports.sign='edge_step',
 spec=>spec.checks.reverse(),
 spec=>spec.checks.pop(),
 spec=>spec.componentBase64='AAAA'
];
const run=async (modify,expected)=>{
 const model=JSON.parse(bundle.assets[sourcePath].bodyText);
 modify(model.graph.component,model);
 const inputs=new Map(base.assets);
 inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(model))});
 const call=await boot(host,base.wasmBytes,inputs);
 const r=await call({action:'rebuild_workspace',context:{view:'component'}});
 assert.equal(r.isError,true);
 assert.deepEqual(r.structuredContent,{code:expected,generated:false});
};
for(const edit of mutate)await run(edit,'INVALID_MACHINE_COMPONENT');
await run((spec,model)=>model.models[spec.path]={content:'substitute'},'DUPLICATE_COMPONENT_PATH');
console.log('Rejected ten component policy edits including a host grant, a substituted export, missing checks and a conflicting artifact.');
