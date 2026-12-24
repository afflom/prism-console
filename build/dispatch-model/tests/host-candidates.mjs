// Only approved library callbacks leave the application inventory.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash,verify,KeyObject} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const encoder=new TextEncoder();
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
const bytes=value=>encoder.encode(JSON.stringify(value));
const sign=async(key,message)=>encode(await crypto.subtle.sign('Ed25519',key,encoder.encode(message)));
const escapeRequest=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const escapeBootstrap=(s)=>String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const readBody=read.toString();
const candidates=[
 ['ISSUER','encode',encode,2],['ISSUER','read',read,2],
 ['ISSUER','(anonymous)',readBody.slice(readBody.indexOf('(ok,fail)'),-1),2],
 ['ISSUER','onsuccess','()=>ok(op.result)',2],['ISSUER','onerror','()=>fail(op.error)',2],
 ['ISSUER','bytes',bytes,1],['ISSUER','sign',sign,1],
 ['runKernelRequest','esc',escapeRequest,1],['renderBootstrapAnchorHtml','esc',escapeBootstrap,1]
].map(([entry,name,fn,count])=>({entry,name,source:String(fn),sha256:sha(String(fn)),count}));
function match(rows){
 for(const {entry,name,sha256,count} of candidates){
   const group=rows.find(g=>g.entry===entry);
   assert.equal(group.classification.category,'model-target');
   const hits=group.callbacks.filter(c=>c.name===name&&c.sha256===sha256);
   assert.equal(hits.length,count,entry+' '+name);
   assert.ok(hits.every(c=>c.kind==='library'&&c.reviewed.category.startsWith('generic-')));
   assert.equal(new Set(hits.map(c=>c.reviewed.owner)).size,count);
   assert.ok(group.callbacks.some(c=>!c.reviewed));
 }
}
const images=[];
for(const file of ['draft-signing','draft-signing-native','signing-inventory']){
 const b=JSON.parse(readFileSync('build/'+file+'.json'));
 const review=runtimeReview(b);
 for(const rows of [review.callbacks.modules.flatMap(m=>m.rows),edgeCallbackInventory(b).rows]){
   match(rows);
   for(const candidate of candidates){
     const altered=structuredClone(rows.find(g=>g.entry===candidate.entry));
     altered.callbacks.find(c=>c.sha256===candidate.sha256).sha256=sha(candidate.source+' ');
     assert.throws(()=>match(rows.map(g=>g.entry===candidate.entry?altered:g)),assert.AssertionError);
   }
 }
 const counts=review.decisions.counts;
 assert.equal(counts.modelTargetCallbacks,663);
 assert.equal(counts.genericCallbacks,166);
 assert.equal(counts.genericCallbacks+counts.modelTargetCallbacks,review.callbacks.totals.libraryAndMixed);
 // Pair each emitted change with the equivalent library change so the
 // original source attribution still matches. Preserve total function count.
 const mutations=[
   [String(read),String(read).replace('op.result','op.error')],
   [String(sign),String(sign).replace('encoder.encode(message)','encoder.encode(0)')],
   [String(escapeRequest),String(escapeRequest).replace('??','||')],
   [String(escapeBootstrap),String(escapeBootstrap).replace('||','??')],
   ['function browserConsent()','function changedConsent()']];
 for(const [from,to] of mutations){
   const altered=structuredClone(b);
   for(const path of ['/artifacts/edge-translator-shim.js','/artifacts/prism-runtime-library.json']){
     const literal=value=>path.endsWith('.json')?JSON.stringify(value).slice(1,-1):value;
     const asset=altered.assets[path];
     assert.ok(asset.bodyText.includes(literal(from)),from);
     asset.bodyText=asset.bodyText.replace(literal(from),()=>literal(to));
   }
   for(const inventory of [runtimeReview,edgeCallbackInventory])
     assert.throws(()=>inventory(altered),/Unreviewed host helper|Missing host context/,file+from+inventory.name);
 }
 images.push({sha256:review.bundleSha256,counts,pairedChangesRefused:mutations.length});
}
for(const n of [0,1,2,3,256,4096]){
 const data=Buffer.from(Array.from({length:n},(_,i)=>255-i%256));
 assert.equal(encode(data),data.toString('base64url'));
}
const value={text:'π 🌍',list:[true,null,42]};
assert.deepEqual(Buffer.from(bytes(value)),Buffer.from(JSON.stringify(value)));
const pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
const message='review π';
const signature=Buffer.from(await sign(pair.privateKey,message),'base64url');
for(const text of [message,message+'!']){
 assert.equal(verify(null,Buffer.from(text),KeyObject.from(pair.publicKey),signature),text===message);
}
for(const result of [value,0,false,'',null]){
 const request={result},ok=read(request);
 request.onsuccess();
 assert.equal(await ok,result);
}
const failure={error:Error('read failed')},bad=read(failure);
failure.onerror();
await assert.rejects(bad,e=>e===failure.error);
for(const escape of [escapeRequest,escapeBootstrap]){
 assert.equal(escape(null),'');
 assert.equal(escape('&<">'),'&amp;&lt;&quot;&gt;');
}
assert.equal(escapeRequest(0),'0');
assert.equal(escapeBootstrap(0),'');
assert.equal(escapeRequest(false),'false');
assert.equal(escapeBootstrap(false),'');
const report={images,candidates,classified:true,checks:['base64url','UTF-8 JSON','Ed25519','changed message',
 'request success','request failure','HTML escaping','null and zero handling','digest change in each inventory']};
writeFileSync('build/host-candidates.json',JSON.stringify(report,null,2)+'\n');
console.log(images);
