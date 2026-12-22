import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const integrated=process.argv.includes('--inventory');
const image=integrated?'account-inventory':'account-observation';
const raw=readFileSync('build/'+image+'.json');
assert.equal(sha(raw),integrated?'d30317a85d948d66c4236cf7ac18d7185bdfbc77a42a2ec21de60bf19084c245':'b4a459ddcae8bc2b27c1d3d235fb68301329153107494a58e601de8421ba9b6b');
const base=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(base.assets[edge].bodyText);
const d=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv.includes('--portable');
const run=await boot(host,d.wasmBytes,d.assets,portable);
const edit={op:'setAccountReads',value:3};
const submit=(change,view='edit')=>run({action:'rebuild_workspace',context:{expectedSource:base.manifest.sourceBlake3,view,edits:[change]}});
const result=await submit(edit,'bundle');
assert.ok(!result.isError,result.structuredContent.code);
const {bundle,checkpoint,releaseReady}=result.structuredContent;
assert.equal(releaseReady,false);
assert.deepEqual(checkpoint.operations,[edit]);
const ui=b=>JSON.parse(b.assets['/artifacts/console-ui-model.json'].bodyText);
assert.deepEqual(ui(base).configuration.accountObservation,{reads:2});
assert.deepEqual(ui(bundle).configuration.accountObservation,{reads:3});
assert.deepEqual(ui(base).userJourneys,ui(bundle).userJourneys);
const child=Buffer.from(JSON.stringify(bundle));
writeFileSync('build/'+image+'-'+(portable?'portable':'native')+'.json',child);
console.log(sha(child),child.length);
for(const change of [1,5,2.5,'3',null,true,{},[]].map(value=>({...edit,value})).concat([{...edit,path:'roles'}])){
 const r=await submit(change);
 assert.ok(r.isError,JSON.stringify(change));
}
for(const value of [2,4]){
 const r=await submit({...edit,value});
 assert.ok(!r.isError,r.structuredContent.code);
}
console.log('Rejected nine invalid edits and accepted both bounds');
