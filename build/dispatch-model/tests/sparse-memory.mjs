// Compare all non-data sections and every byte of memory, before any export runs.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
import {installation} from './receipts-inputs.mjs';
const read=n=>readFileSync('build/'+n+'-seed.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const before=read('receipts'),after=read('sparse');
assert.equal(sha(before),installation);
assert.equal(sha(after),'7b3cf2b978ac10111afbffaea1474e738e700b3e585536f0ba569c2ead007cb8');
function sections(bytes){
 assert.equal(bytes.subarray(0,8).toString('hex'),'0061736d01000000');
 let p=8;
 const other=[];
 while(p<bytes.length){
   const start=p,type=bytes[p++];
   let size=0,shift=0,v;
   do{
     assert.ok(shift<=28&&p<bytes.length);
     v=bytes[p++];size+=(v&127)*2**shift;shift+=7;
   }while(v&128);
   p+=size;
   assert.ok(p<=bytes.length);
   if(type!==11)other.push([type,sha(bytes.subarray(start,p))]);
 }
 return other;
}
let initial,code;
const rows=[];
for(const input of [before,after]){
 const doc=JSON.parse(input),bytes=Buffer.from(doc.wasmBase64,'base64'),structure=sections(bytes);
 if(code)assert.deepEqual(structure,code);else code=structure;
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {instantiateKernel};');
 const spec=host.parseWasmPortable(bytes);
 const imports={uor_host:Object.fromEntries(spec.importedFuncs.map(x=>[x.name,()=>assert.fail('Unexpected call on load')]))};
 for(const portable of [false,true]){
   const instance=await host.instantiateKernel(portable?{parsed:spec}:await host.compileKernel(bytes),imports);
   const memory=Buffer.from(instance.exports.memory.buffer);
   if(!initial)initial=Buffer.from(memory);
   assert.ok(initial.equals(memory),'Initialized memory changed');
   rows.push({bundle:sha(input),engine:portable?'portable':'native',kernel:sha(bytes),memory:sha(memory),
     initializedBytes:memory.length,segments:spec.dataSegs.length,wasmBytes:bytes.length,bundleBytes:input.length});
 }
 globalThis.gc?.();
}
const [old,,current]=rows;
assert.equal(current.segments,old.segments+5);
assert.ok(old.bundleBytes-current.bundleBytes>50000);
const result={rows,unchangedSections:code,bytesSaved:before.length-after.length,remainingBytes:8388607-after.length};
writeFileSync('build/sparse-memory.json',JSON.stringify(result,null,2)+'\n');
console.log(result.bytesSaved,'bytes saved',current.initializedBytes,'memory bytes matched',result.remainingBytes,'bytes available');
