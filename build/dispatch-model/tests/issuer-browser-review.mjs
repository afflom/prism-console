import {grantUiImage} from '../verifier/operation-review.mjs';
// Exercise the two rendered consent pages with real browser clicks and an
// ephemeral browser key. Every request is intercepted, including redirects.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {issuerUiImage,issuerFormsImage} from '../verifier/signing-journey.mjs';
import {loadHost,sourcePath} from './runtime.mjs';

const joined=process.argv[2]==='--grant-ui';
import {sharedExchangeImage,sharedFormsImage} from '../verifier/proposal-decisions.mjs';
const exchange=process.argv[2]==='--shared-exchange';
const shared=exchange||process.argv[2]==='--shared-forms';
const forms=shared||process.argv[2]==='--issuer-forms';
const ui=forms||joined||process.argv[2]==='--issuer-ui';
const renamed=forms&&process.argv[3]==='--renamed';
assert.equal(process.argv.length,renamed?4:ui?3:2);
const edge='/artifacts/edge-translator-shim.js';
const bytes=readFileSync(exchange?'build/shared-exchange.json':shared?'build/shared-forms.json':forms?'build/issuer-forms.json':joined?'build/grant-ui.json':ui?'build/issuer-ui.json':'build/issuer-transport.json');
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(bytes),exchange?sharedExchangeImage:shared?sharedFormsImage:forms?issuerFormsImage:joined?grantUiImage:ui?issuerUiImage:'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const {assets}=JSON.parse(bytes);
const {issuer}=JSON.parse(assets[sourcePath].bodyText).runtime;
if(!ui){
 const sibling=readFileSync('build/issuer-pages.json');
 assert.equal(sha(sibling),'61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec');
 assert.ok(assets[edge].bodyText===JSON.parse(sibling).assets[edge].bodyText,'Different issuer worker');
}
const host=await loadHost(assets[edge].bodyText+
 '\nexport {ISSUER,consentDocument,renderConsent,issuerText,issuerKeys};');
assert.deepEqual(host.ISSUER.pages,issuer.pages);
if(ui){
 assert.deepEqual(host.ISSUER.ui,issuer.ui);
 assert.deepEqual(issuer.ui,JSON.parse(readFileSync('models/issuer-ui.json')));
}
// Inspect the actual emitted helpers with an independent text and key oracle.
const sample=String.fromCharCode(...Array.from({length:95},(_,i)=>i+32))+'π🌐';
const escapes={'&':'&#38;','<':'&#60;','>':'&#62;','"':'&#34;',"'":'&#39;'};
assert.equal(host.issuerText(sample),Array.from(sample,c=>escapes[c]??c).join(''));
const rsa={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,hash:'SHA-256',publicExponent:new Uint8Array([1,0,1])};
const make=(algorithm,extractable=false)=>crypto.subtle.generateKey(algorithm,extractable,['sign','verify']);
const keys={RS256:await make(rsa),EdDSA:await make('Ed25519')};
const records=await host.issuerKeys({keys});
assert.deepEqual(records.map(r=>r.alg),['RS256','EdDSA']);
for(const record of records){
 const {privateKey,publicKey}=keys[record.alg];
 const kid='issuer-'+createHash('sha256').update(Buffer.from(await crypto.subtle.exportKey('spki',publicKey))).digest('hex');
 assert.equal(record.kid,kid);
 assert.equal(record.sign,privateKey);
 assert.equal(record.verify,publicKey);
 assert.deepEqual(record.jwk,{...await crypto.subtle.exportKey('jwk',publicKey),kid,alg:record.alg,use:'sig'});
}
const refused=[{RS256:undefined},{EdDSA:undefined},{RS256:keys.EdDSA},{EdDSA:keys.RS256},
 {EdDSA:await make('Ed25519',true)},{RS256:await make({...rsa,hash:'SHA-384'})}];
for(const change of refused)await assert.rejects(host.issuerKeys({keys:{...keys,...change}}),/Issuer key unavailable/);
const origin='https://issuer.example.test',redirect_uri='https://client.example.test/callback';
const client_id='display-test',state='state-A',challenge='a'.repeat(43);
const request=new URL(issuer.discovery.authorization_endpoint);
request.search=new URLSearchParams({client_id,redirect_uri,state,scope:'openid',response_type:'code',
 code_challenge_method:'S256',code_challenge:challenge});
// Exercise HTML decoding and the handler together with non-default names.
// Only the in-memory test worker is changed.
if(renamed){
 Object.assign(host.ISSUER.ui.signIn,{keyField:'primary"&<key',allowId:'confirm-access',approveValue:'grant"&<',denyValue:'reject"&<'});
 host.ISSUER.ui.consent.keyField='delegated"&<key';
}
const allowSelector=key=>key==='signIn'&&ui?'#'+host.ISSUER.ui.signIn.allowId:'#allow';
const pages={
 signIn:()=>host.consentDocument(request,[{client_id,redirect_uri,algorithm:'EdDSA'}]),
 consent:()=>host.renderConsent({title:'Authorize <sample>',claims:{client_id,redirect_uri,state,
   resource:origin+'/mcp',scope:'mcp:read',code_challenge:challenge},
   fields:[['client_id','Client'],['redirect_uri','Destination'],['scope','Scope']],
   actions:[{target:'allow',event:'click',decision:'approve',label:'Allow'},
     {target:'cancel',event:'click',decision:'deny',label:'Cancel'}],accessSeconds:60,refreshSeconds:90})
};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 page.setDefaultTimeout(6000);
 const errors=[],unexpected=[],policies=new Set();
 let redirects=0,lookups=0;
 const {signIn,consent}=issuer.pages;
 assert.equal(consent.script.store,signIn.script.store);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin){
     if(url.pathname==='/setup')return route.fulfill({body:'<title>Fixture</title>',contentType:'text/html'});
     if(req.method()==='POST'&&url.href===new URL(consent.script.endpoint,origin).href){
       assert.deepEqual(req.postDataJSON(),{query:consent.script.query});
       lookups++;
       return route.fulfill({json:{data:{whoAmI:{authenticated:true,uri:'uor://sample'}}}});
     }
     const key=url.pathname.slice(1);
     if(Object.hasOwn(pages,key)){
       const response=pages[key]();
       assert.equal(response.status,200);
       const headers=Object.fromEntries(response.headers);
       const policy=headers['content-security-policy'];
       assert.equal(headers['x-frame-options'],'DENY');
       assert.equal(headers['content-type'],'text/html;charset=utf-8');
       const script=policy.match(/script-src 'nonce-([a-zA-Z0-9_-]{32})'/);
       assert.ok(script);
       assert.ok(policy.includes("style-src 'nonce-"+script[1]+"'"));
       policies.add(policy);
       return route.fulfill({headers,body:await response.text()});
     }
   }
   if(url.origin+url.pathname===redirect_uri){
     redirects++;
     return route.fulfill({contentType:'text/html',body:'<title>Returned</title>'});
   }
   unexpected.push(url.pathname);return route.abort();
 });
 const open=key=>page.goto(origin+'/'+key);
 for(const key of Object.keys(pages)){
   await open(key);
   await page.getByText(issuer.pages[key].script.missing,{exact:true}).waitFor();
   assert.ok(await page.locator(allowSelector(key)).isDisabled());
   // The upgrade handler must abort an open that would create a key store.
   assert.deepEqual(await page.evaluate(async()=>await indexedDB.databases()),[]);
 }
 await open('setup');
 const pub=await page.evaluate(async name=>{
   const pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const {x}=await crypto.subtle.exportKey('jwk',pair.publicKey);
   const opened=indexedDB.open(name,1);
   opened.onupgradeneeded=()=>opened.result.createObjectStore('keys');
   const db=await new Promise((yes,no)=>{opened.onsuccess=()=>yes(opened.result);opened.onerror=()=>no(opened.error)});
   const tx=db.transaction('keys','readwrite');
   for(const i of [1,2])tx.objectStore('keys').put({keyPair:pair,publicKeyRaw:x,uri:'uor://sample'},i);
   await new Promise((yes,no)=>{tx.oncomplete=yes;tx.onabort=()=>no(tx.error)});
   db.close();return x;
 },signIn.script.store);
 for(const key of Object.keys(pages))for(const deny of [true,false]){
   await open(key);
   await page.waitForFunction(selector=>!document.querySelector(selector).disabled,allowSelector(key));
   if(ui){
     const spec=host.ISSUER.ui[key];
     const form=page.locator(spec.formSelector);
     assert.equal(await form.locator('select').getAttribute('name'),spec.keyField);
     if(key==='signIn'){
       assert.equal(await page.locator('#'+spec.allowId).getAttribute('value'),spec.approveValue);
       assert.equal(await form.locator('button:enabled').first().getAttribute('value'),spec.denyValue);
     }
   }
   assert.equal(await page.locator('select option').count(),1);
   assert.equal(await page.locator('h1').textContent(),key==='signIn'?signIn.heading:'Authorize <sample>');
   if(key==='consent')assert.deepEqual(await page.locator('dd').allTextContents(),[client_id,redirect_uri,'mcp:read']);
   const button=deny?(key==='signIn'?page.locator('form button:enabled').first():page.locator('#cancel')):page.locator(allowSelector(key));
   await Promise.all([page.waitForURL(url=>url.origin+url.pathname===redirect_uri),button.click()]);
   const params=new URL(page.url()).searchParams;
   assert.equal(params.get('state'),state);
   if(deny){
     assert.equal(params.get('error'),'access_denied');assert.equal(params.has('code'),false);continue;
   }
   const [prefix,encoded,signature]=params.get('code').split('.');
   const identity=key==='signIn';
   assert.equal(prefix,identity?'prism_oidc1':'uor_code1');
   const claims=JSON.parse(Buffer.from(encoded,'base64url'));
   assert.deepEqual([claims.client_id,claims.redirect_uri,identity?claims.key:claims.publicKeyRaw,
     identity?claims.challenge:claims.pkce_s256],[client_id,redirect_uri,pub,challenge]);
   if(!identity)assert.deepEqual([claims.sub,claims.aud,claims.scope],['uor://sample',origin+'/mcp','mcp:read']);
   const publicKey=await crypto.subtle.importKey('raw',Buffer.from(pub,'base64url'),'Ed25519',false,['verify']);
   const message=(identity?'prism_oidc1.':'uor1.')+encoded;
   assert.ok(await crypto.subtle.verify('Ed25519',publicKey,Buffer.from(signature,'base64url'),Buffer.from(message)));
 }
 assert.deepEqual([redirects,lookups,policies.size],[4,2,6]);
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('Both pages passed missing custody, duplicate key, denial and signed approval with intercepted requests');
}finally{await browser.close()}
