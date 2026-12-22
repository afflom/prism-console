import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {stagedBytes} from './uorc.mjs';
import {verifyStagingClosure} from './publisher-rehearsal.mjs';
import {parent} from './publisher-parent.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export function headRequests(bytes,pin){
 const info=verifyStagingClosure({bundleBytes:bytes,expectedBundleSha256:pin,
   expectedAssetCount:42,expectedParentRevision:parent.revision});
 const {manifest,wasmBase64}=JSON.parse(bytes);
 const {chunks}=stagedBytes('/kernel/uor-kernel-bundle.json','application/json',bytes,38500);
 const ipns='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
 const ks=info.kernelSha256,kb=info.kernelBlake3,kbb=info.bundleBlake3;
 const kc=chunks.map(({tagSha256,blake3})=>({tagSha256,blake3}));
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
