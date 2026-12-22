import {stagedBytes} from '../verifier/uorc.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import './fixtures.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const tag=d=>createHash('sha256').update('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+d).digest('hex');
for(const portable of [false,true]){
 const call=await boot(host,base.wasmBytes,base.assets,portable);
 const invoke=async(args,name)=>(await call(args,name)).structuredContent;
 for(const [contentText,maxChunkBytes,width] of [['',1024,1024],['Prism Ω',12,46000],['x'.repeat(1023)+'🧭'.repeat(600),1024,1024],['é'.repeat(30001),65000,60000]]){
   const bytes=Buffer.from(contentText);
   const chunks=[];
   for(let start=0;start<bytes.length||!chunks.length;start+=width){
     const data=bytes.subarray(start,start+width),blake3=digest(data);
     chunks.push({offset:start,index:chunks.length,bytes:data.length,blake3,tagSha256:tag(blake3)});
   }
   for(const action of ['digest','chunk_plan','chunk']){
     const result=await invoke({action,contentText,maxChunkBytes});
     assert.deepEqual(result,{action,path:null,compiled:true,specVersion:'1.52.0',admissionKernelVersion:'7.9.0',
       blake3:digest(bytes),totalBytes:bytes.length,maxChunkBytes:width,chunkCount:chunks.length,chunks});
   }
 }
 for(const args of [{contentText:[]},{maxChunkBytes:'1024'},{path:{}}])
   assert.equal((await invoke({action:'digest',...args})).code,'INVALID_CHUNK_INPUT');
 {
   const path='/artifacts/Δ.txt',contentType='text/plain';
   const stage=fields=>invoke({path,contentType,...fields},'prism_encode_uorc_stage');
   for(const length of [0,1,127,128,1024,1025,16383,16384,38000,38001,76001]){
     const data=Buffer.from(Array.from({length},(_,i)=>(i*37)%256));
     const width=length<16383?1024:38000;
     const result=await stage({contentBase64:data.toString('base64'),maxChunkBytes:width});
     const expected=stagedBytes(path,contentType,data,width);
     assert.deepEqual(result,expected);
   }
   const contentText='x'.repeat(37999)+'🧭Δ';
   const expected=stagedBytes(path,contentType,Buffer.from(contentText),38000);
   assert.deepEqual(await stage({contentText}),expected);
   const graph=await invoke({query:'query($p:String!,$t:String!,$c:String!){encodeUorcStage(path:$p,contentType:$t,contentText:$c)}',
     variables:{p:path,t:contentType,c:contentText}},'execute_graphql');
   assert.deepEqual(graph.data.encodeUorcStage,expected);
   assert.deepEqual(await stage({contentText:'part',chunkIndex:4,chunkCount:7}),stagedBytes(path,contentType,Buffer.from('part'),38000,4,7));
   for(const [chunkIndex,chunkCount] of [[1,2],[0,1],[-1,5],[1,-1],[2147483647,2147483647]]){
     const refused=await stage({contentText:'a'.repeat(1025),maxChunkBytes:1024,chunkIndex,chunkCount});
     assert.deepEqual(refused,{encoded:false,refused:true,code:'INVALID_CHUNK_INPUT'});
   }
 }
 const verify=args=>invoke(args,'prism_flow_verify');
 const valid=await invoke({action:'create',flowId:'sealed',steps:[{id:'start'}]},'prism_flow_run');
 assert.equal((await verify({flowRun:valid})).verified,true);
 const unsealed=structuredClone(valid);delete unsealed.checkpointKappa;
 for(const args of [{},{flowRun:{}},{flowRun:unsealed},{flowRun:{...valid,credits:77}},{flowRun:[]},{flowModel:{}},{steps:[]},{steps:[{id:'a',requires:['a']}]},{flowRun:valid,flowModel:'wrong'}]){
   const v=await verify(args);assert.equal(v.verified,false);assert.ok(v.contradictions.length);
 }
}
console.log('Native and portable MCP partitions matched UTF-8 bytes, offsets, hashes and tags. Nine invalid verification requests failed on each engine.');
console.log('Both engines reproduced UORC frames and signing payloads for 14 API cases and refused five inconsistent chunk ranges each.');
