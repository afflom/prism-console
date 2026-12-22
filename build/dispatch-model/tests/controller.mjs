import{execFileSync}from 'node:child_process';
import {loadHost}from './runtime.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const b=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv};');
const {get,alloc,imports,attach}=host.createHostEnv();
const wat=execFileSync('wasm-tools',['print','-'],{input:Buffer.from(b.wasmBase64,'base64'),maxBuffer:16<<20}).toString().trimEnd().slice(0,-1);
const mod=new WebAssembly.Module(execFileSync('wasm-tools',['parse','-'],{input:wat+'(export "audit" (func 255))(export "role" (func 409))(export "prov" (func 376)))',maxBuffer:16<<20}));
const inst=new WebAssembly.Instance(mod,imports);attach(inst);
const {memory,audit,role,prov}=inst.exports,bytes=Buffer.from(memory.buffer);
const err=()=>[0,8].map(i=>{const a=bytes.readUInt32LE(800000+i),n=bytes.readUInt32LE(800004+i);return a?bytes.subarray(a,a+n).toString():null});
const rules=alloc(JSON.parse(b.assets['/artifacts/uorc-rule-table-v1.json'].bodyText));
const path='/manager-app.js',src=b.assets[path].bodyText;
const inspect=(input,offset)=>{
 const data=Buffer.from(input);assert.ok(offset+data.length<bytes.length);
 data.copy(bytes,offset);audit(800000,offset,data.length,rules);
 return err()[0];
};
role(800000,alloc(path),alloc(src));
assert.equal(err()[0],null);
assert.equal(inspect(src,4000000),null);
let samples=0;
for(let i=0;i<src.length;i+=50000){
 const chunk=src.slice(i,i+65536);
 assert.equal(inspect(chunk,1265552),null);
 if(!i)assert.equal(prov(1265552,Buffer.byteLength(chunk)),1);
 samples++;
 if(i+65536>=src.length)break;
}
const personal='UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN';
const pass='MOCK_OR_TOY_VERIFICATION_FORBIDDEN';
for(const [tail,expected]of [
 ['const uri = "uor://personal-controller-probe";',personal],
 ['const row = {o: "named-account"};',personal],
 ['const result={compiledInsidePrism: true};',pass],
 ['const result={samePrincipalInvariant: true};',pass],
 ['const lookup = new RegExp("x");','BRITTLE_ADMISSION_PATTERN_FORBIDDEN']
]){
 assert.equal(inspect(src+'\n'+tail,4000000),expected);
 assert.equal(inspect(src.slice(-256)+'\n'+tail,1265552),expected);
}
console.log('Controller audit passed the complete script and '+samples+' sections. Five late defects rejected at both sizes.');
await (await import('./rows.mjs')).checkRows(b,host,src);
