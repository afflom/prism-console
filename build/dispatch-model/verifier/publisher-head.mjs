import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {partitionLengths} from './browser-release.mjs';
import {stagedBytes} from './uorc.mjs';
import {verifyStagingClosure} from './publisher-rehearsal.mjs';
import {parent} from './publisher-parent.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
// Reconstruct the exact ordered SCM inventory, including UTF-8 boundaries.
// The larger transport ceiling does not define the release partitions.
export function bundleChunks(bytes){
 const path='/kernel/uor-kernel-bundle.json',width=38000;
 const lengths=partitionLengths(path,bytes,width,false);
 let offset=0;
 const chunks=lengths.map((length,i)=>{
   const part=bytes.subarray(offset,offset+length);
   offset+=length;
   const [chunk]=stagedBytes(path,'application/json',part,width,i,lengths.length).chunks;
   return chunk;
 });
 assert.equal(offset,bytes.length);
 return chunks;
}
export function bundleReferences(bytes){
 return bundleChunks(bytes).map(({tagSha256,blake3})=>({tagSha256,blake3}));
}
export function headRequests(bytes,pin,staged){
 const info=verifyStagingClosure({bundleBytes:bytes,expectedBundleSha256:pin,
   expectedAssetCount:42,expectedParentRevision:parent.revision});
 const {manifest,wasmBase64}=JSON.parse(bytes);

 const ipns='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
 const ks=info.kernelSha256,kb=info.kernelBlake3,kbb=info.bundleBlake3;
 const kc=bundleReferences(bytes);
 if(staged!==undefined)assert.deepEqual(staged,kc,'Staged bundle references differ from SCM');
 const variables={ks,kb,kbb,b:Buffer.from(wasmBase64,'base64').length,kc,rt:kc.map(c=>c.tagSha256),
  bt:sha(ipns+'#uor-edge-kernel-blob-v1:'+ks),mk:manifest.modelKappa||kb,cmk:manifest.compressionModelKappa||kb,v:'1.52.0'};
 const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$mk:String!,$cmk:String!,$v:String){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$mk,compressionModelKappa:$cmk,version:$v)}';
 const browser=readFileSync('work/live_manager-app.js','utf8');
 assert.ok(browser.includes(query));
 const assembly={action:'assemble_kernel_bundle',kernelSha256:ks,kernelBlake3:kb,kernelBundleBlake3:kbb,
  bytes:variables.b,kernelBytes:variables.b,version:variables.v,targetVersion:variables.v,kernelChunks:kc,
  requiredChunkTags:variables.rt,blobTagSha256:variables.bt,modelKappa:variables.mk,compressionModelKappa:variables.cmk};
 return {manifest,ks,kb,kbb,kc,ipns,query,variables,browser,assembly};
}
