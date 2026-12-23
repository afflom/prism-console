// Package only the requested installation inputs. Credentials and mutable
// state must be supplied separately by the operator.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {installationRequest,rehearsalRequest,isolatedRequest,peerRequest,modeledRequest} from '../verifier/publisher-installation.mjs';
import {recoverParent} from '../verifier/publisher-parent.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const out=process.argv[2];
assert.ok(out,'Supply a new output directory');
const governance=process.argv[3]==='--model-governance';
const materialized=governance||process.argv[3]==='--model-materialized';
const grants=materialized||process.argv[3]==='--model-grants';
const shell=grants||process.argv[3]==='--model-shell';
const media=shell||process.argv[3]==='--model-media';
const custom=media||process.argv[3]==='--model';
const [modelPath,modelSha256,imagePath,imageSha256,requestSha256]=process.argv.slice(4);
if(custom)assert.ok(process.argv.length===8||process.argv.length===9);
const review=process.argv.includes('--studio-review');
const peer=custom||process.argv.includes('--peer');
const isolated=peer||process.argv.includes('--isolated-oauth');
assert.ok(!(isolated&&review));
const bytes=readFileSync(custom?imagePath:peer?'build/isolated-peer.json':isolated?'build/isolated-oauth.json':review?'build/publisher-studio-review.json':'build/publisher-testnet.json');
const request=Buffer.from(canonical(custom?
 modeledRequest(bytes,readFileSync(modelPath),{modelSha256,imageSha256}):peer?peerRequest(bytes):isolated?isolatedRequest(bytes):review?rehearsalRequest(bytes):installationRequest(bytes)));
const currentRequest='5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594';
if(custom&&!requestSha256){
 console.log(request.toString());
 console.log(sha(request));
 process.exit(0);
}
const expected=custom?requestSha256:peer?'a64a393ceb854105394207fedfff308d7ff9e8e7c11c3af4e5389c5e68bce6f5':isolated?'5619c6acf25a9afa5c17b02942dc91b519fd9d4867f439a0414d390ef2fe3061':review?'e7f782475d9f8d0c964a6755aad2b30deff25492a910557baa3eeaa5e468eb90':currentRequest;
assert.equal(sha(request),expected);
let slot=readFileSync('publisher/slot.mjs','utf8');
if(review||isolated){
 const currentImage='f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e';
 for(const [before,after] of [[currentRequest,expected],[currentImage,sha(bytes)]]){
   assert.equal(slot.split(before).length,2);
   slot=slot.replace(before,after);
 }
}
if(peer){
 for(const [before,after] of [
   ['directory,openid}', 'directory,openid,identityPeer}'],
   ['PRISM_DIRECTORY:structuredClone(directory),','PRISM_DIRECTORY:structuredClone(directory),PRISM_IDENTITY_PEER:identityPeer,'],
   ["url.pathname.startsWith('/oauth/identity/')","(url.pathname.startsWith('/oauth/identity/')&&url.pathname!==spec.interop.route)"]
 ]){
   assert.equal(slot.split(before).length,2);
   slot=slot.replace(before,after);
 }
}
const issuer=custom&&JSON.parse(request).openid;
if(issuer){
 const disabled=slot.indexOf("     if((url.pathname.startsWith('/oauth/identity/')");
 const dispatch=slot.indexOf('     return worker.fetch(req,env);',disabled);
 assert.ok(disabled>0&&dispatch>disabled);
 slot=slot.slice(0,disabled)+slot.slice(dispatch);
}
if(media){
 const path='/media/layers.mp3';
 const asset=JSON.parse(bytes).assets[path];
 assert.equal(asset.contentType,'audio/mpeg');
 assert.ok(asset.bodyBase64&&Buffer.from(asset.bodyBase64,'base64').toString('base64')===asset.bodyBase64);
 const dispatch='     return worker.fetch(req,env);';
 assert.equal(slot.split(dispatch).length,2);
 slot=slot.replace(dispatch,`     if(url.pathname==='/media/layers.mp3'){
       if(req.method!=='GET'&&req.method!=='HEAD')return Promise.resolve(new Response(null,{status:405,headers:{allow:'GET, HEAD'}}));
       const asset=image.assets[url.pathname],audio=Buffer.from(asset.bodyBase64,'base64');
       return Promise.resolve(new Response(req.method==='HEAD'?null:audio,{headers:{
         'content-type':asset.contentType,'content-length':String(audio.length),'x-prism-ledger':ledgerSha256
       }}));
     }
${dispatch}`);
}
if(shell){
 const dispatch='     return worker.fetch(req,env);';
 assert.equal(slot.split(dispatch).length,2);
 slot=slot.replace(dispatch,`     // The offline shell accepts only exact public assets from this installation.
     const proofModel=['/artifacts/uorc-rule-table-v1.json','/artifacts/console-ui-model.json'${grants?",'/artifacts/edge-translator-shim.js'":''}].includes(url.pathname);
     if(req.method==='GET'&&!url.search&&!req.headers.has('authorization')&&!req.headers.has('cookie')&&
        (proofModel||['/','/index.html','/manager-app.js','/brand-theme.css','/manifest.webmanifest','/favicon.ico','/catalog/uor-foundation.json'].includes(url.pathname))){
       return Promise.resolve(worker.fetch(req,env)).then(async response=>{
         const headers=new Headers(response.headers);
         if(response.status!==200||response.redirected||headers.get('cache-control')!=='no-cache'||
            headers.has('set-cookie')||headers.has('vary'))return response;
         const asset=image.assets[url.pathname==='/'?'/index.html':url.pathname];
         if(!asset||headers.get('content-type')!==asset.contentType)return response;
         const body=Buffer.from(await response.clone().arrayBuffer());
         if(!body.equals(Buffer.from(asset.bodyText)))return response;
         if(proofModel){
           if(headers.has('x-prism-ledger')&&headers.get('x-prism-ledger')!==ledgerSha256)return response;
           headers.set('x-prism-ledger',ledgerSha256);
         }else headers.set('cache-control','public, max-age=0');
         return new Response(body,{headers});
       });
     }
${dispatch}`);
}
if(materialized){
 const worker="(await import('data:text/javascript;base64,'+Buffer.from(edge).toString('base64'))).default";
 const probe="res.headers.get('x-uor-genesis-substrate')==='dns-uor+rekor+uorc'";
 for(const needle of [worker,probe])assert.equal(slot.split(needle).length,2);
 slot=slot.replace(worker,'await openMaterialized(image,edge,imageSha256)')
   .replace(probe,"res.headers.get('x-prism-installation')===imageSha256");
 let adapter=readFileSync('publisher/materialized.mjs','utf8');
 if(governance){
   // Delegate a single read-only preview to the installed kernel. Keep the
   // original private directory refusal and fail closed on any other shape.
   const guard="(url.pathname==='/'&&url.searchParams.has('candidate'))";
   assert.equal(adapter.split(guard).length,2);
   assert.equal(JSON.parse(bytes).manifest.previewParam,'candidate');
   adapter=adapter.replace(guard,guard.slice(0,-1)+
     "&&(!['GET','HEAD'].includes(req.method)||!/^\\?candidate=[a-f0-9]{80}$/.test(url.search)))");
 }
 slot+='\n'+adapter;
}
const files={
 'publisher-testnet.json':bytes,'publisher-installation-request.json':request,
 'storage.mjs':readFileSync('publisher/storage.mjs'),'slot.mjs':slot,
 'recovery-1.51.0.json':recoverParent()
};
if(isolated){
 files['pinned.mjs']=slot;
 files['slot.mjs']=issuer?readFileSync('publisher/issuer-slot.mjs','utf8').replace('REQUEST_PIN',expected):readFileSync('publisher/oauth-slot.mjs');
 if(issuer?.jwksPath){
   const {blake3}=await import('@noble/hashes/blake3');
   const body=JSON.parse(bytes).assets['/.well-known/jwks.json'].bodyText;
   const etag='"blake3:'+Buffer.from(blake3(Buffer.from(body))).toString('hex')+'"';
   const route="if(url.pathname==='/.well-known/jwks.json'&&req.method==='GET')";
   assert.equal(files['slot.mjs'].split(route).length,2);
   files['slot.mjs']=files['slot.mjs'].replace(route,()=>`${route}
     return new Response(${JSON.stringify(body)},{headers:{'content-type':'application/json','x-prism-ledger':ledgerSha256,etag:${JSON.stringify(etag)}}});
   if(url.pathname===spec.openid.jwksPath&&req.method==='GET')`);
 }
}
mkdirSync(out,{mode:0o700});
const hashes=[];
for(const [name,data] of Object.entries(files)){
 writeFileSync(join(out,name),data,{flag:'wx',mode:0o600});
 hashes.push(sha(data)+'  '+name);
}
const manifest=hashes.join('\n')+'\n';
writeFileSync(join(out,'SHA256SUMS'),manifest,{flag:'wx',mode:0o600});
console.log(sha(manifest));
