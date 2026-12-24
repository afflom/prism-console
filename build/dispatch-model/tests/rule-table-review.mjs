// Compare the independently reconstructed browser policy against both
// engines. The altered claims below exist only in memory. They are never
// submitted, used as evidence, written to disk or eligible for release.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {testnetProgram} from '../verifier/protocol.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const raw=readFileSync('build/combined-live.json','utf8');
assert.equal(createHash('sha256').update(raw).digest('hex'),'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
const image=JSON.parse(raw);
const digest=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
const hash=x=>digest(Buffer.from(canonical(x)));
const read=(b,k)=>JSON.parse(b.assets[k].bodyText);
const caps='/artifacts/runtime-capabilities.json',rules='/artifacts/uorc-rule-table-v1.json';
const flag='inPrismRuntimeComplete',graphical='graphicalAuthoringOnly';
const src=read(image,sourcePath);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
function verify(b,source){
 const {kappa,...fields}=read(b,rules);
 assert.equal(hash(fields),kappa);
 assert.equal(fields[flag],source.models[caps][flag]);
 const program=testnetProgram(source);
 const declarations=[...b.assets['/manager-app.js'].bodyText.matchAll(/^const testnetReview=(.*);$/gm)];
 assert.equal(declarations.length,1);
 assert.ok(declarations[0][0]+'\n'===program,'Stale browser policy');
 const ui=JSON.parse(declarations[0][1]);
 assert.equal(ui.policy.ruleTableKappa,kappa);
 assert.equal(ui.expected.ruleTableKappa,kappa);
 return kappa;
}
const initial=verify(image,src);
for(const key of [flag,graphical]){
 for(const value of [null,0,'false',undefined]){
   const input=structuredClone(src);
   if(value===undefined)delete input.models[caps][key];
   else input.models[caps][key]=value;
   assert.throws(()=>testnetProgram(input),/Invalid runtime capability/);
 }
}
for(const value of [false,true]){
 const input=structuredClone(src);
 input.models[rules][flag]=value;
 assert.throws(()=>testnetProgram(input),/Duplicate runtime claim/);
}
assert.deepEqual([src.models[caps][flag],src.models[caps][graphical]],[false,false]);
const alternate=structuredClone(src),model=alternate.models[caps];
model[flag]=model[graphical]=true;
delete model.modelKappa;
model.modelKappa=hash(model);
const graphicalOnly=structuredClone(src);
graphicalOnly.models[caps][graphical]=true;
assert.equal(testnetProgram(graphicalOnly),testnetProgram(src));
assert.notEqual(testnetProgram(alternate),testnetProgram(src));
const input=Buffer.from(JSON.stringify(alternate));
const inputs=new Map(base.assets);
inputs.set(sourcePath,{...inputs.get(sourcePath),body:input});
const results=[];
for(const portable of [false,true]){
 const call=await boot(host,base.wasmBytes,inputs,portable);
 const reply=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:digest(input)}});
 assert.ok(!reply.isError,reply.structuredContent?.code);
 const {bundle,releaseReady}=reply.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(bundle.assets[sourcePath].bodyText,input.toString());
 const updated=verify(bundle,alternate);
 assert.notEqual(updated,initial);
 const stale={...bundle,assets:{...bundle.assets,'/manager-app.js':image.assets['/manager-app.js']}};
 assert.throws(()=>verify(stale,alternate),/Stale browser policy/);
 results.push(updated);
}
assert.equal(results[0],results[1]);
console.log('Both engines matched the independent rule table. Ten malformed inputs and both stale controllers refused.');
