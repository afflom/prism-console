// Exercise the compiler through MCP and separately apply the reviewed edits
// to the parent model. No published ledger or signing credentials are used.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bootstrap,edits} from './named-routes-inputs.mjs';
import {boot,loadHost} from './runtime.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const seed=JSON.parse(readFileSync('build/named-routes-seed.json'));
const uiPath='/artifacts/console-ui-model.json';
const sourcePath='/artifacts/prism-workspace-source.json';
assert.equal(hash(seed),bootstrap);
const [define,use]=edits;
const {control:surface,value:name}=define,{control}=use;
const form=(control,text)=>({op:'submitForm',control,value:{text,selected:[],path:[],state:''}});
async function machine(doc){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets);
 return (view,edits)=>call({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...(edits?{edits}:{})}});
}
function independentlyApply(doc,editing){
 const base=structuredClone(doc),source=JSON.parse(base.assets[sourcePath].bodyText);
 const lib=JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const ui=source.models[uiPath];
 if(editing.op==='defineRoute')ui.configuration.navigation.aliases[name]=surface;
 else{
   const before=JSON.stringify(ui.interactions);
   ui.interactions.find(event=>event.target===control).parameters.route=name;
   const js=base.assets['/manager-app.js'];
   assert.equal(js.bodyText.split(before).length,2);
   js.bodyText=js.bodyText.replace(before,()=>JSON.stringify(ui.interactions));
 }
 return transportFromModels(base,source,lib,Object.keys(source.runtime.services).at(-1),[],Buffer.from(base.wasmBase64,'base64'),true);
}
const root=await machine(seed);
const rejected=[];
async function reject(run,edit){
 const result=await run('edit',[edit]);
 assert.equal(result.isError,true,JSON.stringify(edit));
 rejected.push(result.structuredContent.code);
}
for(const invalid of ['home','constructor','prototype','__proto__','path/escape','a'.repeat(33),''])
 await reject(root,{...define,value:invalid});
await reject(root,{...define,control:'unknown'});
await reject(root,use);
const journals=[];
async function child(run,base,edit,via){
 const result=await run('bundle',[via]);
 assert.ok(!result.isError,result.structuredContent.code);
 const {bundle,checkpoint,releaseReady}=result.structuredContent;
 assert.deepEqual(checkpoint.operations,[edit]);
 assert.equal(releaseReady,false);
 assert.equal(hash(independentlyApply(base,edit)),hash(bundle));
 journals.push({op:edit.op,bundle:hash(bundle),source:bundle.manifest.sourceBlake3,kernel:bundle.manifest.sha256});
 return bundle;
}
const first=await child(root,seed,define,form('defineRoute/'+surface,name));
const next=await machine(first);
await reject(next,define);
await reject(next,{...define,value:'ReviewDeskTwo',control:name});
const revision=await child(next,first,use,form('setRoute/'+control,name));
const direct=await root('bundle',[define,use]);
assert.equal(hash(direct.structuredContent.bundle),hash(revision));
const cold=await machine(revision);
assert.equal(hash((await cold('bundle')).structuredContent.bundle),hash(revision));
writeFileSync('build/named-routes-review.json',JSON.stringify({installation:hash(seed),journals,rejected,releaseReady:false},null,2)+'\n');
console.log('Independent builds matched',journals,'Rejected',rejected.length);
