// Change a rule through the same public model-edit API used in the compiler.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const bytes=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(bytes);
const read=(b,p)=>JSON.parse(b.assets[p].bodyText);
const base=read(bundle,sourcePath),definition=base.runtime.services['syntax.version'].output;
const compiler=read(bundle,'/artifacts/console-ui-model.json').builtInPrisms.find(t=>t.prism==='prism-compiler');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function start(b){
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const kernel=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 return [await boot(host,kernel.wasmBytes,kernel.assets),await boot(host,kernel.wasmBytes,kernel.assets,true)];
}
const [native,portable]=await start(bundle);
const versions=['0.0.0','1.2.3','1.2.3-1','1.2.3-01a','1.2.3-a.0+01','1.2.3+002','1.2.3--','1.2.3-rc.1+build.56','12.10.2026',
 '01.2.3','1.00.0','1.0.01','1.0.0-01','1.0.0-a.00','1.0.0-a..b','1.0.0-.a','1.0.0-α','1.0.0+','1.0.0+a+b','1.0.0+.', '1.0.0\n',
 '1.2','1.2.3.0','1.0.0+'+'a'.repeat(57),'1.0.0+'+'a'.repeat(58)];
const uris=['uor://uor','uor://uor.foundation/prisms/compiler','uor://雪/Δ','uor://org?view=x','uor://org#part',
 'uor://','uor:///missing','uor://?view','uor://#part','uor://example/path with spaces','uor://a<b','uor://a"b','uor://a\\b',
 'uor://'+'a'.repeat(248),'uor://'+'a'.repeat(249)];
async function run(call,changes){
 const observed=[];
 for(const delta of changes){
   const prismModel={...compiler,...delta};
   const assessment=await call({action:'validate_completeness',prismModel},'prism_model_graph');
   const emission=await call({action:'compile_wasm',prismModel});
   const a=assessment.structuredContent,e=emission.structuredContent;
   const codes=x=>(x.contradictions||[]).map(c=>c.code);
   assert.equal(e.compiled,a.ok);
   assert.equal(a.complete,a.semanticValid);
   assert.equal(a.complete,e.conforms===true);
   assert.equal(e.refused,!a.complete);
   assert.equal(emission.isError===true,!e.compiled);
   assert.deepEqual(codes(e),codes(a));
   observed.push([delta,a.complete,e.status,codes(e)]);
 }
 return observed;
}
const changes=[...versions.map(version=>({version})),...uris.map(uri=>({uri}))];
const results=[];
for(const call of [native,portable])results.push(await run(call,changes));
assert.deepEqual(...results);
const expectedSource=bundle.manifest.sourceBlake3;
const edit=(service,value,path)=>({op:'setProjection',service,value,...path?{path}:{}});
const request=(edits,view='edit')=>({action:'rebuild_workspace',context:{view,expectedSource,edits}});
const rejected=[];
for(const [change,reason]of [
 [{start:'unregistered'},'UNKNOWN_INITIAL_STATE'],
 [{accept:['unregistered']},'UNKNOWN_ACCEPTING_STATE'],
 [{accept:['patchZero','patchZero']},'DUPLICATE_ACCEPTING_STATE'],
 [{classes:{...definition.classes,duplicate:'1'}},'OVERLAPPING_SYMBOL_CLASSES'],
 [{states:{...definition.states,dead:{}}},'UNUSABLE_GRAMMAR_STATE'],
 [{states:{...definition.states,major:{zero:'unknown'}}},'UNKNOWN_GRAMMAR_STATE'],
 [{states:{...definition.states,major:{invalid:'patchZero'}}},'UNKNOWN_SYMBOL_CLASS'],
 [{minimumDistinct:40},'INVALID_GRAMMAR'],
 [{maxBytes:1025},'INVALID_GRAMMAR_RANGE'],
 [{prefix:'雪'},'INVALID_GRAMMAR_PREFIX'],
 [{forbidden:['']},'INVALID_GRAMMAR_EXCLUSION']
]){
 const r=await native(request([edit('syntax.version',{...definition,...change})]));
 assert.equal(r.isError,true,reason);assert.equal(r.structuredContent.code,reason);rejected.push(reason);
}
for(const [op,expected]of [
 [edit('syntax.blake3',{prefix:'blake3:',format:'syntax.version'}),'INVALID_TAGGED_FORMAT'],
 [edit('syntax.hex64',63,['minBytes']),'VARIABLE_TAGGED_FORMAT'],
 [edit('record.defaults',{}),'INVALID_RECORD_VARIANTS'],
 [edit('record.select',{}),'INVALID_RECORD_VARIANTS']
]){
 const r=await native(request([op]));assert.equal(r.isError,true,expected);assert.equal(r.structuredContent.code,expected);rejected.push(expected);
}
const edits=[edit('syntax.version',12,['maxBytes'])];
const fork=await native(request(edits,'bundle'));
assert.ok(!fork.isError,fork.structuredContent.code);
const {bundle:edited,checkpoint,checkpointBlake3,sourceBlake3}=fork.structuredContent;
assert.notEqual(edited.manifest.sha256,bundle.manifest.sha256);
const forkChanges=[{version:'1.2.3-rc.123'},{version:'1.2.3-rc.1234'}];
const child=[];
for(const call of await start(edited))child.push(await run(call,forkChanges));
assert.deepEqual(...child);
assert.deepEqual(child[0].map(r=>r[1]),[true,false]);
const unchanged=await run(native,forkChanges);
assert.ok(unchanged.every(r=>r[1]));
const report={bundleSha256:sha(bytes),results,rejected,child,checkpoint,checkpointBlake3,sourceBlake3,unchanged,kernel:edited.manifest.sha256};
fs.writeFileSync('build/languages-report.json',JSON.stringify(report,null,2));
console.log('Native and portable model validation and compilation agreed on',changes.length,'language cases. Rejected',rejected.length,'malformed grammars and table edits. Booted fork enforced its new byte bound.');
