import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadHost,boot} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const text=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const host=await loadHost(text+'\nexport {runSavedMachine,executeMachine};');
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
kernel.compiled=await host.compileKernel(kernel.wasmBytes);
const call=await boot(host,kernel.wasmBytes,kernel.assets);
const input={prism:'prism-compiler',state:'Idle',event:'summon'};
const context={view:'bundle',expectedSource:bundle.manifest.sourceBlake3,
 edits:[{op:'setTransition',prism:input.prism,from:input.state,event:input.event,value:'OfflineReady'}]};
const reply=(await call({action:'rebuild_workspace',context})).structuredContent;
assert.equal((await host.runSavedMachine(kernel,reply,input)).nextState,'OfflineReady');
const digest=v=>'blake3:'+host.blake3Hex(Buffer.from(v));
const rehash=r=>{
 const bytes=Buffer.from(JSON.stringify(r.bundle));
 r.bundleBlake3=digest(bytes);
 r.bundleBytes=bytes.length;
};
const ui='/artifacts/console-ui-model.json';
const changes=[
 r=>r.generated=false,r=>r.releaseReady=true,r=>r.bundleBytes++,r=>r.bundleBlake3='stale',
 r=>r.sourceBlake3=bundle.manifest.sourceBlake3,r=>r.kernel.sha256=bundle.manifest.sha256,
 r=>r.kernel.blake3=bundle.manifest.blake3,r=>r.kernel.bytes--,
 r=>{r.bundle.wasmBase64=bundle.wasmBase64;rehash(r)},
 r=>{r.bundle.assets[ui]=bundle.assets[ui];rehash(r)},
 r=>{r.bundle.assets[ui]=bundle.assets[ui];r.outputs[ui]=digest(bundle.assets[ui].bodyText);rehash(r)},
 r=>r.outputs['/artifacts/prism-workspace-source.json']='other'
];
for(const change of changes){
 const altered=structuredClone(reply);
 change(altered);
 await assert.rejects(host.runSavedMachine(kernel,altered,input),/Unverified|mismatch/);
}
const machines=JSON.parse(reply.bundle.assets[ui].bodyText).builtInPrisms;
const fake=fn=>async imports=>({exports:{workspace_transition:(s,e)=>fn(imports,s,e)}});
await assert.rejects(host.executeMachine(machines,input,fake(()=>-1)),/Transition mismatch/);
await assert.rejects(host.executeMachine(machines,input,fake(i=>i.uor_host.now_sec())),/host access/);
console.log('Recovered machine rejected 12 altered inputs, a divergent export and a host call.');
