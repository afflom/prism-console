// Compare the historical announcement to its exact archive, not to the
// larger decoded image used for rollback. No voting, posting or promotion.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {stageInputs} from '../verifier/stable-release.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const scope='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#';
const kernel='/kernel/uor-kernel-bundle.json',width=38000;
const archive=readFileSync('work/bundle_v151.json');
const observed=JSON.parse(readFileSync('../../docs/evidence/promoted-151.json'));
const blob=JSON.parse(archive);
const issuer=digest('uor://uor/prisms/admission-controller@7.7.0');
function compare(bytes,proposal){
 assert.equal(sha(bytes),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
 assert.equal(proposal.status,'promoted');
 assert.equal(proposal.targetVersion,'1.51.0');
 assert.equal(proposal.candidateUuid,'3f28651b144fe93c61f3d766d4e2401316cc2dfd27a6434f3b55cf2506f74e3c03c487d890f7f81f');
 assert.equal(proposal.candidateRevision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
 assert.equal(proposal.releaseKappa,'blake3:89eea175d88c13211a508efb45db27cf0536b752a14e4620e943bf9145898394');
 const rows=proposal.stagedArtifacts;
 assert.equal(rows.length,53);
 assert.equal(new Set(rows.map(r=>r.artifactUuid)).size,53);
 const wasm=Buffer.from(blob.wasmBase64,'base64');
 assert.equal(sha(wasm),blob.manifest.sha256);
 const assets=rows.slice(0,32),parts=rows.slice(32,-1),head=rows.at(-1);
 for(const [index,r] of rows.entries()){
   const {path,tagSha256,emissionReceipt:e,blake3:b}=r;
   assert.match(r.artifactUuid,/^[0-9a-f]{80}$/);
   const isHead=r===head;
   assert.equal(r.kind,isHead?'kernel-head':'chunk');
   assert.equal(r.label,isHead?path:path+'#'+r.chunkIndex);
   assert.equal(tagSha256,sha(scope+(isHead?'uor-edge-kernel-head-v1':'uorc-chunk-v1:'+b)));
   if(isHead){
     assert.equal(path,'kernel-head.json');
     assert.equal(r.sha256,sha(wasm));
     assert.equal(b,digest(wasm));
     assert.equal(r.kernelBundleBlake3,digest(bytes));
   }else if(index>=assets.length){
     assert.equal(path,kernel);
     assert.equal(r.chunkIndex,index-assets.length);
     assert.equal(r.chunkCount,Math.ceil(bytes.length/width));
     assert.equal(b,digest(bytes.subarray(width*r.chunkIndex,width*(r.chunkIndex+1))));
   }else{
     const meta=blob.chunkManifest[path];
     assert.equal(e.mediaType,meta.contentType);
     assert.equal(r.chunkCount,meta.chunks.length);
     assert.deepEqual(meta.chunks[r.chunkIndex],{blake3:b,tagSha256});
   }
   assert.equal(e.emittedVia,'https://prism.uor.foundation/mcp#execute_graphql');
   assert.equal(e.admissionKernelVersion,'7.7.0');
   assert.equal(e.specVersion,'1.50.0');
   assert.equal(e.graphqlOp,isHead?'prepareKernelHead':'encodeUorcStage');
   assert.equal(e.outputBlake3,b);
   assert.equal(e.sourceModelKappa,b);
   assert.equal(e.target,isHead?'uor://uor/containers/'+path:path);
   assert.equal(e.emissionTagSha256,sha(['uor-emission-v1',b,e.mediaType,b,e.graphqlOp].join(':')));
   assert.equal(r.admissionSealSha256,sha(['uor-admitted-stage-v1',path,b,tagSha256,e.emissionTagSha256,issuer].join(':')));
 }
 assert.equal(sha(pack(rows)),'557298543aa09bd9c8acf7fa799b9cad6a6aa5baeb70ad44dac79db8c21014ec');
 return {archiveSha256:sha(bytes),archiveBytes:bytes.length,issuer:'7.7.0',receiver:'7.8.0',
   manifestPaths:Object.keys(blob.chunkManifest).length,assetRows:assets.length,assetPaths:new Set(assets.map(r=>r.path)).size,
   kernelRows:parts.length,headPosition:rows.indexOf(head),rows:rows.length,rowsBytes:pack(rows).length,rowsSha256:sha(pack(rows))};
}
const historical=compare(archive,observed);
const closure=JSON.parse(readFileSync('../../docs/evidence/promoted-151-closure.json'));
for(const [key,n] of [['idOnly',0],['explicit',historical.rows]]){
 assert.deepEqual(closure[key],{candidateUuid:observed.candidateUuid,verified:true,
   totalArtifacts:n,normativeMatched:n,mismatched:[],allClosed:n>0,admissionKernelVersion:historical.receiver});
}
const rejects=[];
for(const [name,change] of Object.entries({
 issuer:r=>r[0].emissionReceipt.admissionKernelVersion='7.8.0',
 asset:r=>r[0].chunkIndex++,swapped:r=>[r[32],r[33]]=[r[33],r[32]],
 digest:r=>r[32].blake3=r[33].blake3,head:r=>r.unshift(r.pop()),
 seal:r=>r.at(-1).admissionSealSha256=r[0].admissionSealSha256
})){
 const altered=structuredClone(observed);
 change(altered.stagedArtifacts);
 assert.throws(()=>compare(archive,altered),assert.AssertionError);
 rejects.push(name);
}
console.log(historical);
// A sizing experiment only. Keep every byte and its order. No example
// receipt is treated as an issued statement for the proposed distribution.
const raw=readFileSync(process.argv[2]),doc=JSON.parse(raw);
assert.equal(sha(raw),'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703');
assert.deepEqual(doc.chunkManifest,{});
const manifest={},saved=new Map();
for(const part of stageInputs(raw)){
 if(part.path===kernel)continue;
 const ref={tagSha256:part.tagSha256,blake3:part.blake3};
 const bytes=Buffer.from(part.uorcChunkBase64,'base64').subarray(-32-part.rawBytes,-32);
 assert.equal(digest(bytes),ref.blake3);
 assert.equal(ref.tagSha256,sha(scope+'uorc-chunk-v1:'+ref.blake3));
 saved.set(ref.blake3,bytes);
 const entry=manifest[part.path]??={contentType:part.contentType,chunks:[]};
 assert.equal(entry.chunks.length,part.chunkIndex);
 entry.chunks.push(ref);
}
const assets={};
for(const [path,entry] of Object.entries(manifest)){
 const bytes=Buffer.concat(entry.chunks.map(c=>saved.get(c.blake3)));
 const asset=doc.assets[path];
 const body=Object.hasOwn(asset,'bodyText')?'bodyText':'bodyBase64';
 const encoded=bytes.toString(body==='bodyText'?'utf8':'base64');
 assert.equal(sha(encoded),sha(asset[body]));
 assert.equal(entry.contentType,asset.contentType);
 assets[path]={...asset,[body]:encoded};
 entry.blake3=digest(bytes);
}
const detached=pack({...doc,assets:{},chunkManifest:manifest});
const roundtrip=pack({...JSON.parse(detached),assets,chunkManifest:{}});
assert.ok(roundtrip.equals(raw));
assert.equal(Object.keys(manifest).length,42);
const sizeRows=n=>pack(Array.from({length:n},(_,i)=>({...observed.stagedArtifacts[32],
 label:kernel+'#'+i,chunkIndex:i,chunkCount:n}))).length;
const reduced=Math.ceil(detached.length/width),original=Math.ceil(raw.length/width);
const assetCount=Object.values(manifest).reduce((n,row)=>n+row.chunks.length,0);
const withPriorAssets=sizeRows(reduced)+pack(observed.stagedArtifacts.slice(0,32)).length-1;
// Model lengths only. Preserve the historical fixed-width ID and log index
// fields, substituting the new path, media type and ordinal for each asset.
const assetShapes=Object.entries(manifest).flatMap(([path,entry])=>
 entry.chunks.map((_,chunkIndex)=>{
   const row=observed.stagedArtifacts[0];
   return {...row,path,label:path+'#'+chunkIndex,chunkIndex,chunkCount:entry.chunks.length,
     emissionReceipt:{...row.emissionReceipt,mediaType:entry.contentType,target:path}};
 }));
const fullBytes=sizeRows(reduced)+pack([...assetShapes,observed.stagedArtifacts.at(-1)]).length-1;
assert.equal(assetShapes.length,assetCount);
assert.ok(fullBytes>withPriorAssets && withPriorAssets>87040);
const measured={inputSha256:sha(raw),inputBytes:raw.length,roundtripSha256:sha(roundtrip),
 wasmBase64Characters:doc.wasmBase64.length,manifestPaths:Object.keys(manifest).length,assetParts:assetCount,
 archiveBytes:detached.length,minimumKernelParts:reduced,originalMinimumKernelParts:original,
 originalKernelRowsBytes:sizeRows(original),reducedKernelRowsBytes:sizeRows(reduced),
 reducedWithHistoricalAssetRowsBytes:withPriorAssets,modeledAllRowsBytes:fullBytes,payloadLimit:87040};
const report={scope:'Public promoted metadata and local lossless size comparison. No candidate issued.',historical,rejects,measured};
console.log(measured);
writeFileSync('build/promotion-shape.json',JSON.stringify(report,null,2)+'\n');
