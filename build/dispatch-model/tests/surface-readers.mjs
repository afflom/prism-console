// Sharing repeated lookups in compiler.editDecision must preserve reader bounds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadHost,boot,sourcePath} from './runtime.mjs';
const read=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const signing=process.argv.includes('--signing');
const original=read(signing?'compact-integration':'surface-client'),next=read(signing?'draft-signing':'surface-bindings');
const host=await loadHost(original.assets['/artifacts/edge-translator-shim.js'].bodyText);
const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
const options=source(original).graph.contextSchema.properties.edits.items.allOf.find(c=>c.if?.properties?.op?.const==='setReaderLimit').then.oneOf;
const edit=(setting,value)=>({op:'setReaderLimit',setting,value});
const positive=[],negative=[edit('invalid',1)];
for(const {properties:{setting:{const:setting},value:{minimum,maximum}}} of options){
 positive.push(edit(setting,maximum));
 for(const n of [minimum-1,maximum+1,0.5])negative.push(edit(setting,n));
}
if(signing){
 positive.push({op:'setSurfaceFormat',value:'image/svg+xml'},{op:'setPartBytes',value:2048});
 negative.push({op:'setSurfaceFormat',value:1},{op:'setPartBytes',value:24001},{op:'setTitle',value:false});
}
const observed=[];
for(const bundle of [original,next]){
 const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const send=await boot(host,d.wasmBytes,d.assets);
 const run=edits=>send({action:'rebuild_workspace',context:{expectedSource:bundle.manifest.sourceBlake3,view:'edit',edits}});
 const codes=[];
 for(const bad of negative){
   const result=await run([bad]);
   assert.ok(result.isError);
   codes.push(result.structuredContent.code);
 }
 const good=await run(positive);
 assert.ok(!good.isError,good.structuredContent.code);
 assert.deepEqual(good.structuredContent.checkpoint.operations,positive);
 observed.push(codes);
 console.log(positive.length,codes);
}
assert.deepEqual(observed[0],observed[1]);
