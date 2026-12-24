// Chromium, real disposable custody and a captured request. No real ledger.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {chromium} from 'playwright';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
import {recoveryPolicyImage,sharedFormsImage,sharedExchangeImage} from '../verifier/proposal-decisions.mjs';
const exchange=process.argv.includes('--shared-exchange');
const modeled=exchange||process.argv.includes('--recovery-policy');
const shared=process.argv.includes('--shared-browser');
const raw=readFileSync(exchange?'build/shared-exchange.json':modeled?'build/recovery-policy.json':shared?'build/shared-browser.json':'build/recovery-page.json');
assert.equal(sha(raw),exchange?sharedExchangeImage:modeled?recoveryPolicyImage:shared?'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb':'f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e');
const {assets}=JSON.parse(raw);
const source=assets['/artifacts/edge-translator-shim.js'].bodyText;
const previous=readFileSync(exchange?'build/recovery-policy.json':modeled?'build/shared-forms.json':'build/issuer-transport.json');
assert.equal(sha(previous),exchange?recoveryPolicyImage:modeled?sharedFormsImage:'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const before=JSON.parse(previous).assets['/artifacts/edge-translator-shim.js'].bodyText;
function outside(text){
 const start=text.indexOf('function renderBootstrapAnchorHtml(');
 assert.ok(start>0);
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 return [sha(text.slice(0,start)),sha(text.slice(end))];
}
if(exchange){
 for(const marker of ['function renderBootstrapAnchorHtml(','const edgeDisplay=','const releaseModel=']){
  const extract=text=>{
   const start=text.indexOf(marker);
   assert.ok(start>0);
   const {end}=parseExpressionAt(text,marker.startsWith('const ')?start+marker.length:start,{ecmaVersion:'latest'});
   return text.slice(start,end);
  };
  assert.equal(extract(source),extract(before));
 }
}else if(!modeled)assert.deepEqual(outside(before),outside(source));
else{
 const declaration='const edgeDisplay=';
 const offset=source.indexOf(declaration)+declaration.length;
 const {end}=parseExpressionAt(source,offset,{ecmaVersion:'latest'});
 const display=JSON.parse(source.slice(offset,end));
 assert.ok(display.recovery);
 delete display.recovery;
 assert.deepEqual(outside(before),outside(source.slice(0,offset)+JSON.stringify(display)+source.slice(end)));
}
const {renderBootstrapAnchorHtml:render,releaseModel}=await import('data:text/javascript;base64,'+
 Buffer.from(source+'\nexport {renderBootstrapAnchorHtml,releaseModel};').toString('base64'));
const origin='https://offline.test',url=origin+'/recovery',ledger=releaseModel.ledger.origin+'/api/v1/log/entries';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[],unexpected=[],posts=[],replies=[];
 page.on('pageerror',e=>errors.push(e.message));
 let html='<html></html>';
 await page.route('**/*',async route=>{
  const r=route.request();
  if(r.url()===url)return route.fulfill({contentType:'text/html',body:html});
  if(r.url()!==ledger){unexpected.push(r.url());return route.abort()}
  const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST','access-control-allow-headers':'content-type'};
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers});
  posts.push(r.postDataJSON());
  return route.fulfill({status:replies.shift()??201,headers,body:'{}'});
 });
 await page.goto(url);
 const key=await page.evaluate(async()=>{
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const publicKeyRaw=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('raw',keyPair.publicKey))));
  await new Promise((resolve,reject)=>{
   const req=indexedDB.open('uor-identity-custody-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('keys');
   req.onsuccess=()=>{
    const tx=req.result.transaction('keys','readwrite');
    tx.objectStore('keys').put({keyPair,publicKeyRaw},'ed25519-keypair');
    tx.oncomplete=()=>{req.result.close();resolve()};
    tx.onabort=()=>reject(tx.error);
   };
   req.onerror=()=>reject(req.error);
  });
  return publicKeyRaw;
 });
 const type='application/vnd.in-toto+json',body=Buffer.from('{"label":"Δ"}');
 const pae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+body.length+' '),body]);
 const item={payloadType:type,payloadBase64:body.toString('base64'),paeBase64:pae.toString('base64')};
 const dns='</ScRiPt><b id="dns-value">text</b>';
 const show=async keys=>{
  html=render('offline',dns,keys,'diagnostic');
  await page.goto(url);
  await page.waitForFunction(k=>document.getElementById('bk').textContent===k,key);
  assert.equal(await page.locator('#dns-value').count(),0);
  assert.equal(await page.locator('#lt').textContent(),dns);
  assert.ok((await page.locator('#ak').textContent()).includes(dns));
 };
 const button=page.locator('#anchorBtn'),input=page.locator('#pkgText');
 await show([dns]);
 await input.fill(JSON.stringify(item));
 assert.ok(await button.isDisabled());
 await show([dns,key]);
 await input.fill(JSON.stringify({...item,chunkStatements:[item,{...item,payloadBase64:'YQ=='}]}));
 assert.ok(await button.isDisabled());
 assert.equal(posts.length,0);
 await input.fill(JSON.stringify(item));
 await button.click();
 await page.waitForFunction(()=>document.getElementById('out').textContent.startsWith('Anchored'),null,{timeout:5000});
 assert.equal(posts.length,1);
 const {envelope,hash,payloadHash}=posts[0].spec.content;
 assert.equal(hash.value,sha(JSON.stringify(envelope)));
 assert.equal(payloadHash.value,sha(body));
 const [sig]=envelope.signatures;
 const pub=createPublicKey(Buffer.from(sig.publicKey,'base64'));
 assert.equal(sig.keyid,key);
 assert.equal(pub.export({format:'jwk'}).x,Buffer.from(key,'base64').toString('base64url'));
 assert.ok(verify(null,pae,pub,Buffer.from(atob(sig.sig),'base64')));
 if(modeled){
  // A recorded entry can be followed by the head. A failed chunk must
  // stop the sequence before the head, even with a valid signing key.
  const head=Buffer.from('{"label":"head"}');
  const headPae=Buffer.concat([Buffer.from('DSSEv1 '+Buffer.byteLength(type)+' '+type+' '+head.length+' '),head]);
  const bundle={...item,chunkStatements:[item],kernelHeadStatement:{
   payloadBase64:head.toString('base64'),paeBase64:headPae.toString('base64')}};
  async function send(statuses,expected){
   await show([dns,key]);
   replies.push(...statuses);
   const start=posts.length;
   await input.fill(JSON.stringify(bundle));
   await button.click({timeout:3000});
   await page.waitForFunction(msg=>document.getElementById('out').textContent.includes(msg),expected,{timeout:5000});
   assert.equal(replies.length,0);
   return posts.slice(start);
  }
  const accepted=await send([409,201],'Anchored');
  assert.equal(accepted.length,2);
  for(const [i,bytes] of [pae,headPae].entries()){
   const entry=accepted[i].spec.content;
   assert.equal(entry.payloadHash.value,sha(i?head:body));
   const [signature]=entry.envelope.signatures;
   assert.equal(signature.keyid,key);
   assert.ok(verify(null,bytes,pub,Buffer.from(atob(signature.sig),'base64')));
  }
  const failed=await send([503],'HTTP 503');
  assert.equal(failed.length,1);
  assert.equal(failed[0].spec.content.payloadHash.value,sha(body));
  console.log('Chromium confirmed chunk before head, duplicate accepted and failed chunk stopped the head');
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
 console.log('Chromium verified one disposable entry, unauthorized key and changed chunk refused');
}finally{await browser.close()}
