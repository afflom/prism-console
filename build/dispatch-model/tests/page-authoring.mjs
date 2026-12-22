import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {replayPageEdits} from '../verifier/pages.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {installation as pin,edits} from './page-authoring-inputs.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const seed=JSON.parse(readFileSync('build/page-authoring-seed.json'));
assert.equal(sha(seed),pin);
const uiPath='/artifacts/console-ui-model.json';
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function machine(doc){
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets);
 return (view,edits)=>run({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...(edits?{edits}:{})}});
}
const [page,body,title,alias,navigate]=edits;
const root=await machine(seed),rejected=[],stages=[];
async function reject(run,edit){
 const result=await run('edit',[edit]);assert.ok(result.isError,JSON.stringify(edit));rejected.push(result.structuredContent.code);
}
for(const value of ['home','prototype','constructor','__proto__','a/'.repeat(4),'a'.repeat(33),''])await reject(root,{...page,value});
for(const edit of [body,{...body,control:'home'},navigate])await reject(root,edit);
async function revision(run,base,edits){
 const forms=edits.map(({op,control,value})=>({op:'submitForm',control:control?op+'/'+control:op,value:{text:value,state:'',path:[],selected:[]}}));
 const result=await run('bundle',edits.length===1?forms:edits);assert.ok(!result.isError,result.structuredContent.code);
 const {bundle,checkpoint,releaseReady}=result.structuredContent;
 assert.equal(releaseReady,false);assert.deepEqual(checkpoint.operations,edits);
 const expected=structuredClone(base),source=JSON.parse(expected.assets[sourcePath].bodyText);
 const lib=JSON.parse(expected.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const ui=source.models[uiPath],before=JSON.stringify(ui.interactions);
 replayPageEdits(source,edits);
 const js=expected.assets['/manager-app.js'];
 assert.equal(js.bodyText.split(before).length,2);
 js.bodyText=js.bodyText.replace(before,()=>JSON.stringify(ui.interactions));
 const rebuilt=transportFromModels(expected,source,lib,Object.keys(source.runtime.services).at(-1),[],Buffer.from(bundle.wasmBase64,'base64'),true);
 assert.equal(sha(rebuilt),sha(bundle),'Model replay and transport with candidate kernel');
 stages.push({edits,bundle:sha(bundle),kernel:bundle.manifest.sha256});console.log(stages.at(-1));
 return bundle;
}
const first=await revision(root,seed,[page]),child=await machine(first);
await reject(child,page);await reject(child,{...alias,value:'Notebook'});
const edited=await revision(child,first,[body]);
const second=await revision(await machine(edited),edited,[title,alias,navigate]),cold=await machine(second);
const replay=await cold('bundle');assert.equal(sha(replay.structuredContent.bundle),sha(second));
writeFileSync('build/page-authoring-review.json',JSON.stringify({installation:pin,stages,rejected,cold:true,releaseReady:false},null,2)+'\n');
