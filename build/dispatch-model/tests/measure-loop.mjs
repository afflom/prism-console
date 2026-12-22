// Restricted client. Only the bundle and typed intent are readable.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {bootstrap,edits} from './measure-inputs.mjs';
import {loadHost,boot} from './runtime.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/measure-seed.json'));
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/core-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function launch(doc){
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,decoded.wasmBytes,decoded.assets);
 return async (ops,reason,expectedSource=doc.manifest.sourceBlake3)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{expectedSource,view:reason?'edit':'bundle',...(ops.length?{edits:ops}:{})}});
   const {bundle,code,releaseReady}=response.structuredContent;
   if(reason){assert.ok(response.isError);assert.equal(code,reason);assert.equal(bundle,undefined);return}
   assert.ok(!response.isError,code);
   assert.equal(releaseReady,false);return bundle;
 };
}
const before=await launch(parent);
const previous=parent.manifest.sourceBlake3;
const child=await before([edits[0]]);
console.log('Child',digest(child),child.manifest.sha256);
const next=await launch(child);
await next([edits[0]],'STALE_PROJECTION_TARGET');
await next(edits.slice(1),'STALE_WORKSPACE',previous);
const revision=await next(edits.slice(1));
console.log('Child',digest(revision),revision.manifest.sha256);
const cold=await launch(revision);
assert.equal(digest(await cold([])),digest(revision));
console.log('Restored',digest(revision),revision.manifest.sha256);
for(const [doc,portable] of [[child,false],[revision,false],[revision,true]]){
 globalThis.gc?.();
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const check=await run({action:'rebuild_workspace',context:{view:'graph',expectedSource:doc.manifest.sourceBlake3}});
 assert.ok(!check.isError,check.structuredContent.code);
 const {measurements,graph,releaseReady}=check.structuredContent;
 assert.equal(releaseReady,false);
 const ports=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
 const rows=ports.filter(f=>f.derive==='projection'&&f.service?.startsWith('compiler.'));
 const Build=rows.length,Links=rows.reduce((sum,f)=>sum+f.dependencies.length,0);
 const Slots=rows.reduce((sum,f)=>sum+f.kinds.length,0);
 const expected=doc===child?{Build}:{Build,Links,Volume:Build+Links,Larger:Math.max(Build,Links),Slots};
 assert.deepEqual(measurements,expected);
 const nodes=graph.nodes.filter(n=>n.kind==='calculation');
 assert.deepEqual(nodes.map(n=>n.label),Object.entries(expected).map(([k,v])=>k+' · '+v));
 console.log(portable?'portable':'native',digest(doc),JSON.stringify(measurements));
}
