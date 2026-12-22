import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';

const read=name=>readFileSync('build/'+name+'.json');
const raw=read('input-requirements-seed'),seed=JSON.parse(raw),factor=read('factor-seed');
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const hash=b=>createHash('sha256').update(JSON.stringify(b)).digest('hex');
const subject=b=>({bundle:hash(b),kernel:b.manifest.sha256});
const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
const ok=r=>{assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,260));return r.structuredContent};
async function session(bundle,portable=false){
 const parsed=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const invoke=await boot(host,parsed.wasmBytes,parsed.assets,portable);
 return {invoke,workspace:(view,edits=[])=>invoke({action:'rebuild_workspace',context:{view,expectedSource:bundle.manifest.sourceBlake3,edits}})};
}
const guard={op:'requireInput',service:'media.render',control:'text',value:'model.uri'};
const remove={...guard,op:'removeInputRequirement'};
const form=({op,service,control,value:text})=>({op:'submitForm',control:[op,service,control].join('/'),value:{text,selected:[],path:[],state:''}});
const parent=await session(seed);
const planned=ok(await parent.workspace('edit',[form(guard)]));
assert.deepEqual(planned.checkpoint.operations,[guard]);
for(const edit of [remove,{...guard,value:'model.constructor'},{...guard,value:'model.a.b'},{...guard,value:'model.'},
 {...guard,value:'absent'},{...guard,control:'unknown'},{...guard,service:'release.approval'},{...guard,field:'extra'}]){
 assert.ok((await parent.workspace('edit',[edit])).isError,JSON.stringify(edit));
}
const inherited=source(seed).runtime.services['media.render'].output;
const built=ok(await parent.workspace('bundle',[form(guard)]));
const child=built.bundle,renderer=source(child).runtime.services['media.render'].output;
assert.deepEqual(renderer,{$branch:[{$equal:[{$type:{$get:[{$input:'model'},'uri']}},'text']},inherited,
 {rendered:false,refused:true,status:422,code:'INPUT_TYPE_REQUIRED',input:'model.uri',expected:'text'}]});
const active=await session(child);
for(const edit of [guard,{...remove,control:'integer'},{...remove,value:'model' }])
 assert.ok((await active.workspace('edit',[edit])).isError);
const other={...guard,service:'app.compile',control:'object',value:'model'};
assert.deepEqual(ok(await active.workspace('edit',[form(other)])).checkpoint.operations,[other]);
const previews=[];
for(const portable of [false,true]){
 const {invoke}=await session(child,portable);
 for(const [args,expected] of [[{prismUri:'uor://prism/prisms/testnet'},200],[{prismModel:{title:'Unnamed'}},422]]){
   const reply=ok(await invoke({...args,requests:[{path:'/media'}]},'prism_preview_candidate'));
   const media=reply.results[0];assert.equal(media.status,expected,JSON.stringify(media).slice(0,220));
   if(expected===422)assert.equal(media.code,'INPUT_TYPE_REQUIRED');
   previews.push({engine:portable?'portable':'native',status:media.status});
 }
}
const reversed=ok(await active.workspace('bundle',[form(remove)]));
assert.equal(hash(reversed.bundle),hash(seed));
assert.equal(reversed.releaseReady,false);
const installation=verifyFormDistribution(raw,factor,[],subject(seed),read('media-target-child'));
// Published personal namespace models may store their URI on the ledger record.
assert.throws(()=>verifyFormDistribution(raw,factor,[guard],subject(child)),/namespace.resume observation/);
const [supported]=JSON.parse(readFileSync('models/app-execution-input.json'));
const compatible=ok(await parent.workspace('bundle',[form(supported)]));
const revision=verifyFormDistribution(raw,factor,[supported],subject(compatible.bundle));
const restored=verifyFormDistribution(raw,factor,[guard,remove],subject(reversed.bundle));
writeFileSync('build/input-requirements-review.json',JSON.stringify({installation,revision,restored,previews,rejected:{...subject(child),reason:'personal namespace render regression'},releaseReady:false},null,2)+'\n');
