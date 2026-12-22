// Local signatures only. No ledger or network access.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {randomBytes,createPublicKey,verify} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {marker,signingParts} from '../verifier/draft-signing.mjs';
const read=name=>readFileSync('build/'+name+'.json');
assert.ok(read('draft-signing-native').equals(read('draft-signing-portable')));
const results=[];
for(const [image,maxBytes] of [['draft-signing',98304],['draft-signing-native',65536]]){
 const b=JSON.parse(read(image)),source=JSON.parse(b.assets[sourcePath].bodyText);
 const {drivers}=JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText);
 const runtime=source.runtime;
 const {destination}=runtime.draftSigning;
 assert.equal(runtime.draftSigning.maxBytes,maxBytes);
 const review=runtimeReview(b);
 const group=review.callbacks.modules.flatMap(x=>x.rows).find(x=>x.entry==='signDraftContent');
 const inventory=edgeCallbackInventory(b).rows.find(x=>x.entry===group.entry);
 for(const row of [group,inventory]){
   assert.equal(row.classification.category,'generic-crypto');
   assert.equal(row.model,1);
   assert.equal(row.library,2);
   assert.equal(row.mixed,0);
 }
 const edge=b.assets['/artifacts/edge-translator-shim.js'].bodyText;
 const host=await loadHost(edge+'\nexport {signDraftContent};');
 const effect={op:'draft_anchor',domain:randomBytes(32).toString('hex'),payload:'fixture',framed:randomBytes(maxBytes)};
 const complete=(body,[key,sig])=>{
   assert.equal(body,effect.payload);
   const publicKey=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:Buffer.from(key).toString('base64url')},format:'jwk'});
   assert.ok(verify(null,effect.framed,publicKey,sig));
   return {...destination,body};
 };
 assert.deepEqual(await host.signDraftContent(effect,complete),{...destination,body:effect.payload});
 const invalid=[{op:'other'},{domain:'invalid'},{payload:1},{framed:randomBytes(maxBytes+1)},{framed:[]}];
 for(const change of invalid)await assert.rejects(host.signDraftContent({...effect,...change},complete),/Missing draft|Invalid draft signing/);
 const redirects=[{url:'https://example.invalid'},{method:'GET'},{op:'other'},{body:''}];
 for(const change of redirects)await assert.rejects(host.signDraftContent(effect,()=>({...destination,body:'fixture',...change})),/Invalid draft destination/);
 const mutations=[
   (p,d)=>d.edgeHost[2]=d.edgeHost[2].replace(marker,''),
   (p,d)=>d.edgeHost[2]+=marker,
   p=>p.maxBytes=98305,p=>p.maxBytes=65535,p=>p.maxBytes=String(maxBytes),
   p=>p.operation='other',p=>p.destination.url='https://example.invalid',p=>p.destination.method='GET',
   (p,d,r)=>r.services['compiler.edgeHost'].output.value[4].$branch[1].$join.splice(-3,1,JSON.stringify(p))
 ];
 for(const mutate of mutations){
   const r=structuredClone(runtime),d=structuredClone(drivers);
   mutate(r.draftSigning,d,r);
   assert.throws(()=>signingParts(r,d),assert.AssertionError);
 }
 // Change the emitted code and its library input together. Byte attribution
 // alone must not authorize a modified interpreter.
 const libraryPath='/artifacts/prism-runtime-library.json';
 for(const [old,changed] of [['framed.length>policy.maxBytes','false'],['x=>parseInt(x,16)','x=>0'],
   ['post.url!==policy.destination.url','false']]){
   const altered=structuredClone(b);
   for(const path of ['/artifacts/edge-translator-shim.js',libraryPath]){
     const asset=altered.assets[path];
     assert.ok(asset.bodyText.includes(old));
     asset.bodyText=asset.bodyText.replace(old,changed);
   }
   assert.throws(()=>runtimeReview(altered),/Unreviewed signing helper/);
   assert.throws(()=>edgeCallbackInventory(altered),/Unreviewed signing helper/);
 }
 results.push({image,unreviewedHelpersRefused:3,bundleSha256:review.bundleSha256,kernelSha256:review.kernelSha256,maxBytes,
   signatureVerified:true,invalidFrames:invalid.length,invalidDestinations:redirects.length,
   invalidProjections:mutations.length,counts:review.decisions.counts,group});
}
writeFileSync('build/draft-signing-review.json',JSON.stringify(results,null,2)+'\n');
console.log(results);
