import {candidatePath,candidate as target} from './candidate-path.mjs';
// The WASI host runs the component returned by the compiler and a separate MCP fork.
// It receives no files, directory handles, environment or networking grants.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent,componentPath,executeComponent} from '../verifier/component.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const payload=fs.readFileSync(candidatePath('child')),candidate=JSON.parse(payload);
const pin=JSON.parse(fs.readFileSync('verifier/policy.json')).wasmtime;
const sha=x=>createHash('sha256').update(x).digest('hex');
const host=await loadHost(candidate.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(candidate,null,candidate.manifest.sha256,0,new Set(),'test');
const call=await boot(host,base.wasmBytes,base.assets);
const expectedSource=candidate.manifest.sourceBlake3;
const request=async (context,path)=>{
 const r=await call({action:'rebuild_workspace',context:{expectedSource,...context},path});
 assert.ok(!r.isError,r.structuredContent.code);
 return r.structuredContent;
};
const edits=[{op:'setTitle',value:'Private console'},
 {op:'setProjection',service:'resource.label',path:['$firstText',4],value:'Untitled resource'},
 {op:'setProjection',service:'testnet.inventory',path:['$cases',0,'label'],value:'Rank 1 imperative content'},
 {op:'setTransition',prism:'prism-compiler',from:'Idle',event:'summon',value:'OfflineReady'}];
const fork=await request({view:'bundle',edits});
const results=[];
const publishedResponse=await request({view:'component'});
const published=Buffer.from(publishedResponse.componentBase64,'base64');
const cold=await boot(host,base.wasmBytes,base.assets,true);
const generated=(await cold({action:'rebuild_workspace',context:{view:'component',expectedSource}})).structuredContent;
assert.ok(!generated.bundle);
assert.equal(generated.bundleBlake3,publishedResponse.bundleBlake3);
assert.deepEqual(generated.machineComponent,publishedResponse.machineComponent);
const portable=sha(Buffer.from(generated.componentBase64,'base64'));
assert.equal(portable,sha(published));
assert.deepEqual(publishedResponse.machineComponent,candidate.manifest.machineComponent);
assert.equal(publishedResponse.bundleBlake3,'blake3:'+host.blake3Hex(payload));
assert.equal(publishedResponse.machineComponent.blake3,'blake3:'+host.blake3Hex(published));
assert.equal(publishedResponse.machineComponent.bytes,published.length);
assert.ok(!Object.hasOwn(candidate.assets,componentPath));
const changedResponse=await request({view:'component',edits});
assert.deepEqual(changedResponse.machineComponent,fork.bundle.manifest.machineComponent);
assert.equal(changedResponse.bundleBlake3,fork.bundleBlake3);
for(const bundle of [candidate,fork.bundle]){
 const binary=bundle===candidate?published:Buffer.from(changedResponse.componentBase64,'base64');
 const wasm=Buffer.from(bundle.wasmBase64,'base64');
 const model=JSON.parse(bundle.assets[sourcePath].bodyText);
 const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
 assert.ok(assembleComponent(lib.kernel,model,wasm).equals(binary));
 const cases=[];
 executeComponent(binary,pin,run=>{
   assert.equal(run([],''),true);
   assert.ok(run(['--invoke','part-bytes()'],model.graph.transport.partBytes));
   for(const [i,m] of model.models['/artifacts/console-ui-model.json'].builtInPrisms.entries()){
     const {states,transitions}=m.facets.uml,events=[...new Set(transitions.map(e=>e.event))];
     for(const [j,state] of states.entries())for(const [k,event] of events.entries()){
       const next=transitions.find(t=>t.from===state&&t.event===event);
       const expected=next?256*i+states.indexOf(next.to):-1;
       assert.ok(run(['--invoke','transition('+(256*i+j)+', '+k+')'],expected));
       cases.push([256*i+j,k,expected]);
     }
   }
 });
 results.push({component:sha(binary),kernel:sha(wasm),bundle:'blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(bundle))),
   partBytes:model.graph.transport.partBytes,cases});
}
if(!target)fs.writeFileSync('build/machine.wasm',published);
const width=JSON.parse(candidate.assets[sourcePath].bodyText).graph.transport.partBytes;
const parts=[];
for(const index of [0,Math.ceil(published.length/width)-1]){
 const response=await request({view:'artifact',index},componentPath);
 const part=Buffer.from(response.contentBase64,'base64');
 assert.equal(response.artifactBlake3,'blake3:'+host.blake3Hex(published));
 assert.ok(part.equals(published.subarray(index*width,(index+1)*width)));
 parts.push([index,response.count,sha(part)]);
}
// Keep the component valid while changing the command's expected part size.
const wrong=Buffer.from(published);
const pos=wrong.lastIndexOf(Buffer.from([0x10,1,0x41,0xc0,0xbb,1,0x47]));
assert.ok(pos>0);
wrong[pos+3]^=1;
assert.equal(spawnSync('wasm-tools',['validate','-'],{input:wrong}).status,0);
executeComponent(wrong,pin,run=>{
 assert.ok(run(['--invoke','part-bytes()'],width));
 assert.equal(run([],''),false);
});
fs.writeFileSync(candidatePath('component-report'),JSON.stringify({bundleSha256:sha(payload),pin,portable,parts,results,altered:sha(wrong)},null,2));
console.log('WASI command and 81 exported state and event pairs passed on each build. Altered part-size expectation caused the command to fail.');
