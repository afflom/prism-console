import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const decoder=new TextDecoder('utf-8',{fatal:true});
// Decode the original artifact independently of any returned text or base64.
export function reviewArtifacts(report,bundle,inspection){
 const paths=['/index.html','/media/layers.mp3'];
 const files=paths.map(path=>{
   const asset=bundle.assets[path];
   const bytes=Buffer.from(asset.bodyText??asset.bodyBase64,asset.bodyText===undefined?'base64':'utf8');
   const n=bytes.length;
   const block=16381;
   const start=bytes.findIndex(b=>b>127);assert.ok(start>=0);
   const spans=Array.from({length:Math.ceil(n/block)},(_,i)=>[i*block,block]);
   spans.push([start,1],[start+1,2],[0,0],[n,1],[n-3,2147483647]);
   const slices=spans.map(([offset,limit])=>{
     const fragment=bytes.subarray(offset,offset+limit);
     let lossless=false;
     try{lossless=Buffer.from(decoder.decode(fragment)).equals(fragment)}catch{}
     return [offset,limit,fragment.length,sha(fragment),lossless];
   });
   return {path,slices,sha256:sha(bytes),blake3:digest(bytes),bytes:n};
 });
 const refusals=[...Array(12).fill('INVALID_ARTIFACT_RANGE'),'ARTIFACT_NOT_FOUND','ARTIFACT_NOT_FOUND'];
 assert.deepEqual(report,{bundleSha256:inspection.bundleSha256,runs:['native','portable'].map(engine=>({engine,files,refusals}))});
 return {paths,bytes:files.map(f=>f.bytes),slices:files.reduce((sum,f)=>sum+f.slices.length,0),refusals:refusals.length};
}
