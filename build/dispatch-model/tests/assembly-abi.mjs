// Directly exercise document service failures without recompiling a bundle
// per malformed fixture. Instrumentation adds only two exports.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {loadHost,sourcePath} from './runtime.mjs';
const b=JSON.parse(fs.readFileSync('build/assembly-trial.json'));
const source=JSON.parse(b.assets[sourcePath].bodyText);
const lib=JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText);
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const wasm=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=wasm('print',Buffer.from(b.wasmBase64,'base64')).toString();
const exports=['discoveryDocuments','manifestDocuments'].map(name=>{
 const n=lib.kernel.functions.findIndex(f=>f.service==='compiler.'+name);
 assert.ok(n>0);
 return '(export "'+name+'" (func '+(n+lib.kernel.imports.length)+'))';
});
const bytes=wasm('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join(' ')+')');
const cases=[
 ['ARRAY_REQUIRED',(m,man)=>delete man.tools],
 ['ARRAY_REQUIRED',(m,man)=>delete man.resources],
 ['COMPILER_NOT_DISCOVERABLE',(m,man)=>man.tools=man.tools.filter(t=>t.name!=='prism_compile')],
 ['COMPILER_NOT_DISCOVERABLE',(m,man)=>man.tools.push(structuredClone(man.tools.find(t=>t.name==='prism_compile')))],
 ['STALE_DRAFT_DISCOVERY',(m,man)=>man.tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.edits={}],
 ['INVALID_DISCOVERY_REVISION',(m,man,r)=>r.parentRevision='stale'],
 ['MISSING_SERVICE_MODEL',m=>delete m['/artifacts/flow-control-model.json']],
 ['INCOMPLETE_DISCOVERY',(m,man,r)=>r.graph.discovery.documents.pop()],
 ['INVALID_DISCOVERY_PROJECTION',(m,man,r)=>r.graph.discovery.documents[2].property='jwks'],
 ['INVALID_DISCOVERY_PROJECTION',(m,man,r)=>r.graph.discovery.documents[2].path='/unbound'],
 ['INVALID_DISCOVERY_PROJECTION',(m,man,r)=>r.graph.discovery.documents[2]=r.graph.discovery.documents[1]],
 ['INVALID_DISCOVERY_PROJECTION',m=>m['/.well-known/jwks.json']={}],
 ['MISSING_MANIFEST',m=>delete m['/artifacts/edge-kernel-manifest.json'],true],
 ['MISSING_WASM_VALIDATOR',m=>m['/artifacts/standards-catalog.json'].standards=[],true],
 [null,()=>{}]
];
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 for(const [error,edit,manifest] of cases){
   const root=structuredClone(source),m=root.models,man=m['/mcp-manifest.json'];
   edit(m,man,root);
   const arg=env.alloc({root,binary:{sha256:b.manifest.sha256,component:new Uint8Array([1]),raw:new Uint8Array([2])}});
   const fn=manifest?'manifestDocuments':'discoveryDocuments';
   const result=env.get(instance.exports[fn](arg));
   if(error)assert.equal(result?.error,error);
   else{
    assert.equal(result?.value,true);
    assert.equal(man.revision,root.parentRevision);
    assert.equal(man.tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.edits.minItems,1);
    for(const {path,property} of root.graph.discovery.documents)assert.deepEqual(m[path],m['/artifacts/oauth-protocol-model.json'][property]);
   }
 }
 console.log(portable?'portable':'native',cases.length,'document model observations');
}
