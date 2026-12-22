import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath} from './runtime.mjs';
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),route=sealed||process.argv.includes('--route'),scoped=route||process.argv.includes('--interface'),profile=protocol?'protocol':sealed?'sealed':route?'route':scoped?'interface':'compose';
const {bootstrap,define,apply,edits,formDefinition,formApplication}=await import('./'+profile+'-inputs.mjs');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/'+profile+'-seed.json'));
const portable=process.argv.includes('--portable');
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/'+profile+'-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
async function start(doc){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets,portable);
 return async (view,edits,error)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...(edits?{edits}:{})}});
   const r=response.structuredContent;
   if(error){
     assert.equal(response.isError,true,error);
     assert.equal(r.code,error);
     assert.ok(!r.bundle&&!r.checkpoint);
     return;
   }
   assert.ok(!response.isError,r?.code+' '+JSON.stringify(r).slice(0,150));
   assert.equal(r.releaseReady,false);
   return r;
 };
}
function inspect(label,doc,n){
 const lib=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const src=JSON.parse(doc.assets[sourcePath].bodyText),rules=src.runtime.services;
 const table=rules['compiler.receiptValues'].output;
 const functions=edits.slice(0,n).filter(e=>e.op==='defineProjection');
 if(route){
   const scope=apply.value.scope,iface=src.graph.authoring.composition.interfaces[scope];
   if(n){
     assert.equal(iface.destination,define.value.destination);
     assert.equal(iface.binding,sealed?'handoff':'preview');
     assert.deepEqual(iface.fields,define.value.fields);
     assert.ok(doc.assets['/index.html'].bodyText.includes(formApplication.control));
   }else assert.equal(iface,undefined);
   if(n===2)assert.equal(table[apply.value.name].binding,sealed?'handoff':'preview');
 }
 assert.equal(lib.kernel.functions.length,824+functions.length);
 assert.deepEqual(Object.keys(table),functions.map(e=>e.value.name));
 for(const [index,{value:spec}] of functions.entries()){
   const prefix='compiler.'+(spec.scope||'receipt')+'.';
   const name=prefix+spec.name;
   if(scoped)assert.equal(table[spec.name].scope,spec.scope);
   assert.equal(lib.kernel.functions[824+index].service,name);
   assert.deepEqual(lib.kernel.functions[824+index].dependencies,spec.inputs.filter(k=>table[k]).map(k=>prefix+k));
   assert.equal(table[spec.name].mode,spec.mode);
   assert.ok(doc.assets['/index.html'].bodyText.includes('setProjection/'+name));
 }
 console.log(label,digest(doc),doc.manifest.sha256,doc.manifest.sourceBlake3);
}
inspect('Installation',parent,0);
const seed=await start(parent);
const child=(await seed('bundle',[formDefinition])).bundle;
inspect('Child',child,1);
const next=await start(child);
const revision=(await next('bundle',[formApplication])).bundle;
inspect('Revision',revision,2);
const cold=await start(revision);
assert.equal(digest((await cold('bundle')).bundle),digest(revision));
console.log('Restored',digest(revision));
if(route&&!portable){
 await next('edit',[define],'INVALID_INTERFACE');
 await seed('edit',[apply],'INVALID_PROJECTION_CONTRACT');
 if(sealed)for(const service of [...(protocol?['compiler.edgeHost','compiler.manifestDocuments','testnet.report','agent.testPermit']:[]),'compiler.controller','compiler.assetDocuments','compiler.record.DraftArguments','compiler.formEdit','compiler.handoff'])
   await seed('edit',[{op:'setProjection',service,path:['output'],value:'replace'}],'PROTECTED_COMPOSITION');
 const {value}=define;
 for(const change of [{fields:[]},{destination:'sign'},{fields:['draft.edits','draft.edits']},{fields:['file.path']},{fields:['draft.privateKey']},{binding:'draft'}])
   await seed('edit',[{...define,value:{...value,...change}}],'INVALID_INTERFACE');
 for(const control of ['constructor','prototype','a.b',''])
   await seed('edit',[{...define,control}],'INVALID_INTERFACE');
 await next('edit',[{...apply,value:{...apply.value,inputs:['draft.bytes','number.one']}}],'INVALID_COMPOSITION_INPUTS');
 await cold('edit',[{op:'setProjection',service:'compiler.'+apply.value.scope+'.'+apply.value.name,path:['output'],value:'change'}],'PROTECTED_COMPOSITION');
 const direct=await seed('bundle',edits);
 assert.equal(digest(direct.bundle),digest(revision));
 console.log('Direct',digest(direct.bundle));
}else if(!portable){
 await next('edit',[define],'STALE_PROJECTION_TARGET');
 await seed('edit',[apply],'INVALID_COMPOSITION_INPUTS');
 for(const change of [{inputs:['WithinLimit','file.parts']},{inputs:['file.path','file.parts']},{inputs:['file.parts','file.parts']},{inputs:['PathSize']},{inputs:['constructor','file.parts']}])
   await next('edit',[{...apply,value:{...apply.value,...change}}],'INVALID_COMPOSITION_INPUTS');
 for(const change of [{name:'constructor'},{operator:'$update'},{layouts:[]},{dependencies:[]},{mode:'write'}])
   await next('edit',[{...apply,value:{...apply.value,...change}}],'INVALID_PROJECTION_CONTRACT');
 await next('edit',[{op:'setProjection',service:'compiler.receiptValues',path:[define.value.name,'mode'],value:'require'}],'PROTECTED_COMPOSITION');
 if(scoped){
   for(const change of [{scope:'receipt'},{scope:'draft'},{inputs:['draft.bytes','number.eight']},{inputs:['ExplainRelease','number.one']}])
     await next('edit',[{...apply,value:{...apply.value,...change}}],'INVALID_COMPOSITION_INPUTS');
   await next('edit',[{...apply,value:{...apply.value,scope:'unknown'}}],'INVALID_PROJECTION_CONTRACT');
   await next('edit',[{op:'setProjection',service:'agent.compiled',path:['output'],value:'replace'}],'PROTECTED_COMPOSITION');
 }
 const direct=await seed('bundle',edits);
 assert.equal(digest(direct.bundle),digest(revision));
 console.log('Direct',digest(direct.bundle));
}
