// Exercise a fresh kernel and its immutable asset reads, including loss or
// substitution of the recording after the distribution was decoded.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {recordingPath,recordingInstallation} from '../verifier/recording-input.mjs';
const load=name=>readFileSync('build/'+name+'-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=load('recording-input');
assert.equal(sha(bytes),recordingInstallation);
const bundle=JSON.parse(bytes),parent=JSON.parse(load('testnet-lifecycle'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const original=decoded.assets.get(recordingPath);
assert.deepEqual(bundle.assets[recordingPath],parent.assets[recordingPath]);
const catalog='/catalog/uor-foundation.json';
assert.deepEqual(bundle.assets[catalog],parent.assets[catalog]);
const model=JSON.parse(bundle.assets[sourcePath].bodyText).models[catalog];
const embedded=model.items.flatMap(row=>row.embeds??[]).map(row=>row.recording).filter(Boolean);
assert.deepEqual(embedded,[{path:recordingPath,encodingFormat:'audio/mpeg',contentDigest:'blake3:'+host.blake3Hex(original.body),bytes:original.body.length}]);
const encoded=Buffer.from(original.body).toString('base64');
assert.ok(bytes.includes(encoded));
assert.equal(bytes.indexOf(encoded),bytes.lastIndexOf(encoded));
const request={action:'rebuild_workspace',context:{view:'bundle'},recordings:{[recordingPath]:bundle.assets[recordingPath].bodyBase64}};
async function run(label,transform,portable=false){
 const assets=new Map(decoded.assets);
 transform(assets);
 const call=await boot(host,decoded.wasmBytes,assets,portable);
 const response=await call(request);
 if(label==='intact'){
  assert.equal(sha(JSON.stringify(response.structuredContent.bundle)),recordingInstallation);
 }else{
  assert.equal(response.structuredContent.generated,false,label);
  assert.equal(response.structuredContent.code,'INVALID_MEDIA_ENCODING',label);
 }
 globalThis.gc?.();
 return label;
}
const results=[];
results.push(await run('intact',()=>{},true));
results.push(await run('missing',assets=>assets.delete(recordingPath)));
const altered=Buffer.from(original.body);altered[0]^=1;
results.push(await run('different bytes, same length',assets=>assets.set(recordingPath,{...original,body:altered})));
results.push(await run('shorter recording',assets=>assets.set(recordingPath,{...original,body:original.body.subarray(1)})));
writeFileSync('build/recording-input-media.json',JSON.stringify({installation:recordingInstallation,results,media:embedded[0],
 catalogSha256:sha(bundle.assets[catalog].bodyText),mediaSha256:sha(original.body),bytesRecovered:load('testnet-lifecycle').length-bytes.length,
 capacity:measureEvidenceCapacity(bundle),releaseReady:false},null,2)+'\n');
