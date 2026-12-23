import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/studio-operation.json');
assert.equal(hash(raw),'3b87e43dd8e20e00d258d5beb660ccda7d7aecdf06c15a364d93b585830158d7');
const bundle=JSON.parse(raw),host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv.includes('--portable');
const send=await boot(host,decoded.wasmBytes,decoded.assets,portable);
const run=(view,edits)=>send({action:'rebuild_workspace',context:{view,expectedSource:bundle.manifest.sourceBlake3,edits}});
const op='setStudioOperation',edit={op,value:'record_otel_signal'};
const refused=[];
for(const value of ['','unknown','constructor','__proto__','toString','<b>',1]){
 const r=await run('edit',[{op,value}]);
 assert.ok(r.isError,JSON.stringify(value));
 refused.push(r.structuredContent.code);
}
assert.deepEqual(refused,[...Array(6).fill('INVALID_EDIT_TEXT'),'MISSING_TEXT']);
console.log(refused);
for(const [name,edits] of [['edited',[edit]],['reverted',[edit,{op,value:'first'}]]]){
 const r=await run('bundle',edits);
 assert.ok(!r.isError,r.structuredContent.code);
 const doc=r.structuredContent.bundle;
 const value=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText).configuration.studio.select.initial;
 assert.equal(value,edits.at(-1).value);
 const bytes=Buffer.from(JSON.stringify(doc));
 console.log(name,hash(bytes),bytes.length);
 assert.ok(bytes.length<8388608);
 assert.equal(doc.manifest.sha256,bundle.manifest.sha256);
 if(name==='reverted')assert.ok(bytes.equals(raw));
 else {
   assert.equal(hash(bytes),'d91fa2632969a05de9c5e112655d1758cdd988fbfacfe949b7c3d5a12f798b3e');
   writeFileSync('build/studio-operation-'+(portable?'portable':'native')+'.json',bytes);
 }
}
