import fs from 'node:fs';
import {grantStorage} from './grant-store.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const policy=JSON.parse(doc.assets[sourcePath].bodyText).runtime.issuer;
const {discovery:d}=policy,origin=d.issuer;
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {DNS_CACHE,KERNEL_CACHE,issuerKeys};');
const kernel=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
kernel.compiled=await host.compileKernel(kernel.wasmBytes);
const cache=()=>{
 host.DNS_CACHE.set(new URL(origin).hostname,{at:Date.now(),ipns:'issuer'});
 host.KERNEL_CACHE.set('issuer',{at:Date.now(),val:{...kernel,manifest:doc.manifest}});
};
cache();
const clients=['RS256','EdDSA'].map(algorithm=>({client_id:'client-'+algorithm,redirect_uri:'https://client.example.test/'+algorithm,algorithm}));
const keys={
 RS256:await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']),
 EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
};
const {storage,tmp}=grantStorage();
const issuer={publisher:policy.publisher,keys,clients,storage};
const env={PRISM_OPENID:issuer,PRISM_DIRECTORY:fixtureDirectory()};
const separate=d.jwks_uri===origin+'/oauth/identity/jwks.json';
const isolated=separate?(await import('./isolated-ledger.mjs')).isolate():null;
// Model the independent publisher JWKS binding from #35. The client
// key set at the standard path is separate from the two test issuer keys.

const publicKeys=separate?(await host.issuerKeys(issuer)).map(k=>k.jwk):null;
const call=(url,options={},bindings=env)=>separate&&url===d.jwks_uri&&(!options.method||options.method==='GET')
 ?Response.json({keys:publicKeys},{headers:{'cache-control':'no-store','x-prism-ledger':isolated.ledgerId}})
 :host.default.fetch(new Request(url,options),!isolated?bindings:{...bindings,PRISM_LEDGER_ID:isolated.ledgerId,PRISM_WORKSPACE_LEDGER:isolated.workspaceLedger});
const pub=origin+'/.well-known/openid-configuration';
const refused=[];
async function reject(id,response,status,error){
 const r=await response;
 assert.equal(r.status,status,id);
 assert.deepEqual(await r.json(),{error},id);
 assert.equal(r.headers.get('cache-control'),'no-store');
 refused.push(id);
}
const unavailable='temporarily_unavailable';
const discovery=await (await call(pub)).json();assert.deepEqual(discovery,d);
const jwks=(await (await call(d.jwks_uri)).json()).keys.filter(x=>x.kid.startsWith('issuer-'));
assert.equal(jwks.length,2);
assert.equal((await (await call(pub,{},{})).json()).scopes_supported.includes('openid'),false);
await reject('unconfigured',call(d.authorization_endpoint,{headers:{PRISM_OPENID:'spoof'}},{}),503,unavailable);
for(const [id,extra]of [['publisher',{publisher:'other'}],['no storage',{storage:null}],['no signing key',{keys:{}}],['ambiguous client',{clients:[...clients,clients[0]]}]]){
 await reject(id,call(pub,{}, {...env,PRISM_OPENID:{...issuer,...extra}}),503,unavailable);
}
const browser=await chromium.launch({headless:true});
const receipts=[];
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(clients.some(c=>url.href.startsWith(c.redirect_uri+'?')))return route.fulfill({status:200,body:'callback',contentType:'text/plain'});
   if(url.href===origin+'/start')return route.fulfill({status:200,body:'<title>Account</title>',contentType:'text/html'});
   if(!url.href.startsWith(d.authorization_endpoint+'?'))return route.abort();
   const started=Math.floor(Date.now()/1000);
   const r=await call(url);
   assert.equal(r.status,200);
   assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
   const body=await r.text();
   const {until}=JSON.parse(body.match(/id="policy">([^<]+)<\/script>/)[1]);
   assert.ok(until>=started+policy.requestSeconds&&until<=Math.floor(Date.now()/1000)+policy.requestSeconds);
   await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body});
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
 env.PRISM_DIRECTORY=fixtureDirectory(actor);
 const revoked={...env,PRISM_DIRECTORY:fixtureDirectory({...actor,revoked:true})};
 for(const client of clients){
   const {client_id,redirect_uri,algorithm}=client;
   const code_verifier=randomBytes(48).toString('base64url');
   const state='abc</script><script>window.injected=true</script>',nonce=randomBytes(24).toString('base64url');
   const query={client_id,redirect_uri,response_type:'code',scope:'openid',nonce,state,code_challenge_method:'S256',
     code_challenge:createHash('sha256').update(code_verifier).digest('base64url')};
   const auth=changes=>d.authorization_endpoint+'?'+new URLSearchParams({...query,...changes});
   if(!receipts.length){
     for(const [key,value]of Object.entries({client_id:'other',redirect_uri:redirect_uri+'/',code_challenge_method:'plain',code_challenge:'x',response_type:'token',scope:'openid email'}))
       await reject(key,call(auth({[key]:value})),400,key==='scope'?'invalid_scope':'invalid_request');
     await reject('duplicate nonce',call(auth()+'&nonce=another'),400,'invalid_request');
     const quiet=await call(auth({prompt:'none'}));
     assert.equal(quiet.status,303);assert.equal(new URL(quiet.headers.get('location')).searchParams.get('error'),'login_required');
     await page.goto(auth());await page.getByText('Cancel').click();await page.waitForURL(redirect_uri+'?**');
     assert.equal(new URL(page.url()).searchParams.get('error'),'access_denied');
   }else{
     kernel.compiled={parsed:host.parseWasmPortable(kernel.wasmBytes)};cache();
   }
   await page.goto(auth());
   assert.equal(await page.evaluate(()=>window.injected),undefined);
   await page.locator('#allow').click({timeout:5000});await page.waitForURL(redirect_uri+'?**',{timeout:5000});
   const callback=new URL(page.url()).searchParams;
   assert.equal(callback.get('state'),state);assert.equal(callback.get('iss'),origin);
   const code=callback.get('code');assert.ok(code);
   const exchange=(changes={},binding=env)=>call(d.token_endpoint,{method:'POST',
     body:new URLSearchParams({client_id,redirect_uri,code,code_verifier,grant_type:'authorization_code',...changes})},binding);
   if(!receipts.length){
     await reject('wrong verifier',exchange({code_verifier:'x'.repeat(43)}),400,'invalid_grant');
     await reject('signature',exchange({code:code.slice(0,-6)+'aaaaaa'}),400,'invalid_grant');
     await reject('callback',exchange({redirect_uri:redirect_uri+'?other'}),400,'invalid_client');
     await reject('revoked consent',exchange({},revoked),400,'invalid_grant');
     await reject('storage offline',exchange({},{...env,PRISM_OPENID:{...issuer,storage:{transaction:async()=>{throw Error('offline')}}}}),503,unavailable);
   }
   const responses=await Promise.all([exchange(),exchange()]);
   assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);
   const result=responses.find(r=>r.ok);
   await reject(algorithm+' concurrent duplicate',responses.find(r=>!r.ok),400,'invalid_grant');
   cache();await reject(algorithm+' spent after reopen',exchange(),400,'invalid_grant');
   assert.equal(result.headers.get('cache-control'),'no-store');
   const {id_token,access_token,scope,expires_in,token_type,...other}=await result.json();
   assert.deepEqual(other,{});assert.equal(scope,'openid');assert.equal(token_type,'Bearer');assert.equal(expires_in,policy.sessionSeconds);
   const info=(token,binding=env)=>call(d.userinfo_endpoint,{headers:{authorization:'Bearer '+token}},binding);
   const payload=token=>JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
   for(const token of [id_token,access_token]){
     const {exp,iat}=payload(token);
     assert.equal(exp-iat,policy.sessionSeconds);
   }
   if(process.argv.includes('--lifetime')){
     const now=Date.now;
     try{
       const {exp}=payload(access_token);
       for(const age of [-1,0]){
         Date.now=()=>(exp+age)*1000;
         cache();
         assert.equal((await info(access_token)).status,age<0?200:401);
       }
     }finally{Date.now=now;cache()}
   }
   const userinfo=await (await info(access_token)).json();
   assert.deepEqual(userinfo,{sub:actor.subject});
   await reject(algorithm+' id as bearer',info(id_token),401,'invalid_token');
   await reject(algorithm+' revoked identity',info(access_token,revoked),401,'invalid_token');
   receipts.push({client_id,algorithm,nonce,id_token,userinfo});
   if(process.argv.includes('--lifetime')){
     // A distinct, freshly approved code at each age. Change only the
     // worker clock for redemption and restore it before the next consent.
     for(const age of [39,40,59,60]){
       await page.goto(auth());
       await page.locator('#allow').click({timeout:5000});
       await page.waitForURL(redirect_uri+'?**',{timeout:5000});
       const next=new URL(page.url()).searchParams.get('code');
       assert.ok(next&&next!==code);
       const {iat}=JSON.parse(Buffer.from(next.split('.')[1],'base64url'));
       const now=Date.now;
       try{
         Date.now=()=>(iat+age)*1000;
         cache();
         const response=await exchange({code:next});
         assert.equal(response.status,age<policy.codeSeconds?200:400,algorithm+' age '+age);
         if(!response.ok)assert.equal((await response.json()).error,'invalid_grant');
       }finally{Date.now=now;cache()}
     }
     console.log(algorithm,'checked ages 39, 40, 59 and 60 at lifetime',policy.codeSeconds);
   }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
const report={bundleSha256:createHash('sha256').update(raw).digest('hex'),scope:'isolated publisher keys and SQLite',discovery,jwks,receipts,refused};
fs.writeFileSync('build/issuer-report.json',JSON.stringify(report,null,2)+'\n');
console.log('OpenID consent, two signing algorithms and '+refused.length+' rejected requests checked.');
