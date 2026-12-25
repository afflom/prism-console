// Verify cold reads without importing either edge translator. Only the
// inventory digest is retained for the historical publisher directory.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=value=>createHash('sha256').update(value).digest('hex');
function snapshot(bundle,version){
 const assets=Object.entries(bundle.assets).map(([name,entry])=>{
   assert.ok(name.startsWith('/'));
   return [name,sha(entry.bodyText??Buffer.from(entry.bodyBase64,'base64'))];
 }).sort();
 const kernel=sha(Buffer.from(bundle.wasmBase64,'base64'));
 assert.equal(kernel,bundle.manifest.sha256);
 return {version,bundle:sha(JSON.stringify(bundle)),kernel,inventory:sha(JSON.stringify(assets)),assets:assets.length};
}
let parent;
export function recoveryBytes(){
 const raw=fs.readFileSync('work/bundle_v151.json');
 assert.equal(sha(raw),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
 const old=JSON.parse(raw);
 for(const [name,metadata] of Object.entries(old.chunkManifest)){
   const path=name==='/artifacts/uor_admission_v2.rs'?'uor_admission_v2.v1510.rs':'live_'+name.substring(1).split('/').join('__');
   const bytes=fs.readFileSync('work/'+path);
   old.assets[name]={contentType:metadata.contentType,bodyBase64:bytes.toString('base64')};
 }
 old.chunkManifest={};
 const materialized=Buffer.from(JSON.stringify(old));
 assert.equal(sha(materialized),'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
 return materialized;
}
function original(){
 if(parent)return parent;
 const view=snapshot(JSON.parse(recoveryBytes()),'1.51.0');
 assert.equal(view.bundle,'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
 return parent=view;
}
const reviewed=new Map();
export function reviewRollout(report,candidate,inspection){
 const before=original();
 if(!reviewed.has(inspection.bundleSha256)){
    const check=snapshot(candidate,inspection.version);
    assert.equal(check.bundle,inspection.bundleSha256);
    assert.equal(check.kernel,inspection.kernelSha256);
    assert.equal(check.assets,inspection.assets);
    reviewed.set(check.bundle,check);
 }
 const during={...reviewed.get(inspection.bundleSha256),executed:inspection.built.transitionCases};
 const trace={before,during,after:before};
 assert.deepEqual(report,{scope:'temporary offline slot, materialized v1.51 assets, no publisher writes',...trace,portable:trace});
 return {scope:report.scope,restored:before.bundle,assets:[before.assets,during.assets,before.assets],engines:['native','portable']};
}
