// Chromium consent with an in-browser, nonextractable holder key. The
// fixture never persists or logs an authorization code or token.
import {chromium} from 'playwright';
import {createHash,randomBytes,verify,KeyObject} from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory} from './runtime.mjs';
export async function exerciseConsent(openSlot,options,clients,d){
 const {origin,ledgerSha256}=options;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
 let slot;
 const call=async(url,init)=>{
   const response=await slot.fetch(new Request(url,init));
   assert.equal(response.headers.get('x-prism-ledger'),ledgerSha256);
   return response;
 };
 try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(clients.some(c=>url.href.startsWith(c.redirect_uri+'?')))return route.fulfill({status:200,body:'callback',contentType:'text/plain'});
   if(url.href===origin+'/start')return route.fulfill({status:200,body:'<title>Account</title>',contentType:'text/html'});
   if(!url.href.startsWith(d.authorization_endpoint+'?'))return route.abort();
   const r=await call(url);
   assert.equal(r.status,200);
   assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
 });
 await page.goto(origin+'/start');
 const publicKeyRaw=await page.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const op=indexedDB.open('uor-identity-custody-v1',1);
   op.onupgradeneeded=()=>op.result.createObjectStore('vault');
   const db=await new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=fail});
   const tx=db.transaction('vault','readwrite');
   tx.objectStore('vault').put({publicKeyRaw,keyPair},'active');
   await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail});db.close();return publicKeyRaw;
 });
 const actor={subject:'uor://issuer-fixture',publicKey:{raw:publicKeyRaw}};
 const bound={...options,directory:fixtureDirectory(actor)};
 slot=await openSlot(bound);
 for(const client of clients){
   const {client_id,redirect_uri,algorithm}=client;
   const code_verifier=randomBytes(48).toString('base64url');
   const state='abc</script><script>window.injected=true</script>',nonce=randomBytes(24).toString('base64url');
   const query={client_id,redirect_uri,response_type:'code',scope:'openid',nonce,state,code_challenge_method:'S256',
     code_challenge:createHash('sha256').update(code_verifier).digest('base64url')};
   const auth=changes=>d.authorization_endpoint+'?'+new URLSearchParams({...query,...changes});
   for(const scope of ['openid email','profile','uor:admin']){
     const rejected=await call(auth({scope}));
     assert.equal(rejected.status,400);
     assert.equal((await rejected.json()).error,'invalid_scope');
   }
   await page.goto(auth());await page.getByText('Cancel').click();await page.waitForURL(redirect_uri+'?**');
     assert.equal(new URL(page.url()).searchParams.get('error'),'access_denied');
   await page.goto(auth());
   assert.equal(await page.evaluate(()=>window.injected),undefined);
   await page.locator('#allow').click({timeout:5000});await page.waitForURL(redirect_uri+'?**',{timeout:5000});
   const callback=new URL(page.url()).searchParams;
   assert.equal(callback.get('state'),state);assert.equal(callback.get('iss'),origin);
   const code=callback.get('code');assert.ok(code);
   const exchange=(changes={})=>call(d.token_endpoint,{method:'POST',
     body:new URLSearchParams({client_id,redirect_uri,code,code_verifier,grant_type:'authorization_code',...changes})});
   for(const grant_type of ['refresh_token','client_credentials']){
     const rejected=await exchange({grant_type});
     assert.equal(rejected.status,400);
     assert.equal((await rejected.json()).error,'unsupported_grant_type');
   }
   assert.equal((await exchange({code_verifier:'x'.repeat(43)})).status,400);
   const response=await exchange();
   assert.equal(response.status,200);
   const {id_token,access_token}=await response.json();
   const [head,body,signature]=id_token.split('.');
   const claims=JSON.parse(Buffer.from(body,'base64url'));
   assert.equal(JSON.parse(Buffer.from(head,'base64url')).alg,algorithm);
   assert.ok(verify(algorithm==='EdDSA'?null:'sha256',Buffer.from(head+'.'+body),
     KeyObject.from(options.openid.keys[algorithm].publicKey),Buffer.from(signature,'base64url')));
   assert.deepEqual([claims.iss,claims.aud,claims.nonce,claims.sub],[origin,client_id,nonce,actor.subject]);
   await slot.close();
   slot=await openSlot(bound);
   assert.equal((await exchange()).status,400);
   const info=token=>call(d.userinfo_endpoint,{headers:{authorization:'Bearer '+token}});
   assert.deepEqual(await (await info(access_token)).json(),{sub:actor.subject});
   assert.equal((await info(id_token)).status,401);
   console.log(algorithm,'consent, signed identity and readback. Wrong verifier, reused code and ID bearer refused.');
 }
 assert.deepEqual(errors,[]);
 }finally{await slot?.close();await browser.close()}
}
