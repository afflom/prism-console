// Recheck the exact sites approved in #8 issuecomment-7973638393.
import {reviewPrimitiveSites} from '../verifier/host-sites.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const UOR_TE=new TextEncoder();
const uorBlake3Hex=value=>Buffer.from(blake3(value)).toString('hex');
const blake3Hex=uorBlake3Hex;
const uorSha256Hex=async data=>Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('hex');
const releaseDigest=value=>'blake3:'+uorBlake3Hex(value);
const digest=bytes=>'blake3:'+ uorBlake3Hex(bytes);
const browser='/manager-app.js',edge='/artifacts/edge-translator-shim.js';
const sites=[
 [browser,'rebuildWorkspace','rebuildWorkspace','digest','bytesB3',digest],
 [browser,'rebuildWorkspace','rebuildWorkspace','textHash','textB3',str=>digest(UOR_TE.encode(str))],
 [browser,'rebuildWorkspace','editWorkspace','hash','textB3',text=>'blake3:'+uorBlake3Hex(UOR_TE.encode(text))],
 [browser,'requireMatch','checkedReviewStatement','(anonymous)','textSHA',text=>uorSha256Hex(UOR_TE.encode(text))],
 [browser,'recordAccountAction','checkPersonalStatement','hash','textSHA',s=>uorSha256Hex(UOR_TE.encode(s))],
 [browser,'recordAccountAction','proposalReview','sha','textSHA',text=>uorSha256Hex(UOR_TE.encode(text))],
 [browser,'recordAccountAction','proposalReview','digest','textB3',text=>releaseDigest(UOR_TE.encode(text))],
 [browser,'recordAccountAction','proposalReview','bytes','utf8',text=>UOR_TE.encode(text)],
 [edge,'serveGraphPreview','runSavedMachine','hash','bytesB3',bytes=>'blake3:'+blake3Hex(bytes)],
 [edge,'serveGraphPreview','compareIsolated','hash','bytesB3',bytes=>'blake3:'+blake3Hex(bytes)],
 [edge,'serveGraphPreview','serveGraphPreview','escape','htmlText',v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')]
];
const candidates=sites.map(([path,entry,owner,name,operation,fn])=>({
 path,entry,owner,name,operation,source:fn.toString(),sha256:sha(fn.toString())
}));
for(const [,,,,operation,fn] of sites){
 for(const text of ['', 'π 🟢\0\n','<"a&b">','a'.repeat(38000)]){
   const bytes=Buffer.from(text);
   const result=await fn(operation==='bytesB3'?new Uint8Array(bytes):text);
   if(operation==='utf8')assert.deepEqual(Buffer.from(result),bytes);
   else if(operation==='textSHA')assert.equal(result,sha(bytes));
   else if(operation==='htmlText')assert.equal(result,text.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]));
   else assert.equal(result,releaseDigest(bytes));
 }
}
const images=[];
for(const [image,pin] of [['compact-browser','5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d'],
  ['short-scopes','317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584']]){
 const raw=readFileSync('build/'+image+'.json');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw),review=runtimeReview(bundle);
 assert.equal(review.decisions.counts.genericCallbacks,182);
 assert.equal(review.decisions.counts.modelTargetCallbacks,647);
 assert.equal(review.callbacks.totals.libraryAndMixed,829);
 for(const path of [browser,edge]){
   const text=bundle.assets[path].bodyText;
   const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   const inventories=[review.callbacks.modules.find(m=>m.path===path).rows];
   if(path===edge)inventories.push(edgeCallbackInventory(bundle).rows);
   for(const rows of inventories){
     const selected=candidates.filter(s=>s.path===path);
     const unreviewed=structuredClone(rows);
     const locate=(groups,site)=>groups.find(r=>r.entry===site.entry).callbacks
       .find(c=>c.sha256===site.sha256&&c.reviewed?.owner===site.owner);
     for(const site of selected)delete locate(unreviewed,site).reviewed;
     for(const row of unreviewed)for(const c of row.callbacks)if(c.reviewed?.owner==='renderStudioFields')delete c.reviewed;
     const different=structuredClone(bundle);
     different.assets[path].bodyText=text.replace(path===browser?'new TextEncoder()':'function blake3Hex',
       path===browser?'new TextEncoderReplacement()':'function otherHash');
     assert.ok(different.assets[path].bodyText!==text);
     const fallback=structuredClone(unreviewed);
     reviewPrimitiveSites(different,path,fallback,tree);
     assert.deepEqual(fallback,unreviewed);
     for(const site of selected){
       for(const change of [{sha256:sha(site.source+' ')},{line:1,column:0}]){
         const altered=structuredClone(rows);
         const changed=locate(altered,site);
         for(const item of selected)delete locate(altered,item).reviewed;
         for(const row of altered)for(const c of row.callbacks)if(c.reviewed?.owner==='renderStudioFields')delete c.reviewed;
         Object.assign(changed,change);
         assert.throws(()=>reviewPrimitiveSites(bundle,path,altered,tree),assert.AssertionError);
       }
       const declarations=tree.body.filter(s=>s.id?.name===site.owner);
       assert.equal(declarations.length,1,site.owner);
       const owner=declarations[0],group=rows.find(r=>r.entry===site.entry);
       assert.equal(group.classification.category,'model-target');
       const match=callbacks=>callbacks.filter(c=>{
         if(c.sha256!==site.sha256||c.name!==site.name||c.reviewed?.owner!==site.owner||c.kind!=='library')return false;
         const start=text.split('\n').slice(0,c.line-1).reduce((n,line)=>n+line.length+1,0)+c.column;
         return start>=owner.start&&start+site.source.length<=owner.end&&text.startsWith(site.source,start);
       });
       const hits=match(group.callbacks);
       assert.equal(hits.length,1,site.owner+' '+site.name);
       const changed=patch=>group.callbacks.map(c=>c===hits[0]?{...c,...patch}:c);
       assert.equal(match(changed({sha256:sha(site.source+' ')})).length,0);
       assert.equal(match(changed({line:1,column:0})).length,0);
     }
   }
 }
 images.push({image,sha256:pin,counts:review.decisions.counts});
}
writeFileSync('build/primitive-review.json',JSON.stringify({images,candidates},null,2)+'\n');
