import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {headRequests,bundleReferences} from '../verifier/publisher-head.mjs';
import {imageFile,pinnedImage} from '../verifier/publisher-images.mjs';
const raw=readFileSync(imageFile);
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),pinnedImage);
const app=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const plan=JSON.parse(app.split('const partitionPlan=')[1].split(';')[0]);
assert.equal(plan.limit,38000);
const start=app.indexOf('function stageParts('),end=app.indexOf('async function runCrossOsUserInteropCheck',start);
assert.ok(start>=0&&end>start);
const split=new Function('partitionPlan',app.slice(start,end)+';return stageParts;')(plan);
function compare(bytes){
 const parts=split('/kernel/uor-kernel-bundle.json',bytes,plan.limit);
 assert.ok(Buffer.concat(parts).equals(bytes));
 const refs=parts.map(part=>{
   new TextDecoder('utf8',{fatal:true}).decode(part);
   const digest='blake3:'+Buffer.from(blake3(part)).toString('hex');
   return {blake3:digest,tagSha256:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+digest)};
 });
 assert.deepEqual(bundleReferences(bytes),refs);
 return refs;
}
for(const text of ['Ω','水','🌍'])compare(Buffer.from('a'.repeat(37999)+text));
const refs=compare(raw);
assert.equal(refs.length,220);
assert.deepEqual(headRequests(raw,pinnedImage,refs).assembly.requiredChunkTags,refs.map(x=>x.tagSha256));
for(const bad of [refs.slice(1),refs.toReversed(),[refs[1],...refs.slice(1)]])
 assert.throws(()=>headRequests(raw,pinnedImage,bad),/Staged bundle references differ/);
console.log(pinnedImage,refs.length,refs[0].tagSha256);
