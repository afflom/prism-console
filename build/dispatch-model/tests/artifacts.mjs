// Reconstruct binary and text resources from MCP alone. Compare each response
// to the sealed files, including unaligned boundaries and end-of-file.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost} from './runtime.mjs';
import './fixtures.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={bundleSha256:sha(raw),runs:[]};
for(const engine of ['native','portable']){
 const invoke=await boot(host,base.wasmBytes,base.assets,engine==='portable');
 const call=args=>invoke(args,'prism_inspect_artifact');
 const run={engine,files:[],refusals:[]};
 for(const path of ['/index.html','/media/layers.mp3']){
   const file=bundle.assets[path],bytes=file.bodyBase64?Buffer.from(file.bodyBase64,'base64'):Buffer.from(file.bodyText);
   const slices=[],chunks=[];
   const read=async(offset,limit)=>{
     const response=await call({path,offset,limit});
     assert.ok(!response.isError,JSON.stringify(response.structuredContent).slice(0,120));
     const item=response.structuredContent;
     const fragment=bytes.subarray(offset,offset+limit);
     const text=fragment.toString(),lossless=Buffer.from(text).equals(fragment)&&!text.startsWith('\ufeff');
     assert.deepEqual(item,{ok:true,path,offset,totalBytes:bytes.length,returnedBytes:fragment.length,contentType:file.contentType,
       blake3:digest(bytes),contentBase64:fragment.toString('base64'),...lossless?{content:text}:{}});
     assert.deepEqual(JSON.parse(response.content[0].text),item);
     const part=Buffer.from(item.contentBase64,'base64');
     slices.push([offset,limit,part.length,sha(part),Object.hasOwn(item,'content')]);
     return part;
   };
   for(let pos=0;pos<bytes.length;pos+=16381)chunks.push(await read(pos,16381));
   const combined=Buffer.concat(chunks);assert.ok(combined.equals(bytes));
   const high=bytes.findIndex(x=>x>=128);
   await read(high,1);await read(high+1,2);await read(0,0);await read(bytes.length,1);
   await read(bytes.length-3,2147483647);
   run.files.push({path,slices,sha256:sha(combined),blake3:digest(combined),bytes:combined.length});
   for(const values of [{offset:-1},{offset:bytes.length+1},{limit:1.5},{limit:'32'},{limit:-1},{offset:2147483648}]){
     const denied=await call({path,...values});
     assert.equal(denied.isError,true);
     assert.deepEqual(denied.structuredContent,{error:'INVALID_ARTIFACT_RANGE',status:400});
     run.refusals.push(denied.structuredContent.error);
   }
 }
 for(const path of ['/proposals.json','proposals.json']){
   const denied=await call({path});
   assert.equal(denied.isError,true);
   assert.deepEqual(denied.structuredContent,{error:'ARTIFACT_NOT_FOUND',status:404});
   run.refusals.push(denied.structuredContent.error);
 }
 report.runs.push(run);
}
assert.deepEqual(report.runs[1],{...report.runs[0],engine:'portable'});
fs.writeFileSync('build/artifacts-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Native and portable MCP reads matched the full HTML and MP3. Refused out-of-range reads and private directory paths.');
