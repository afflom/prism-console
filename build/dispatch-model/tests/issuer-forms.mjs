// Verify --issuer-forms (5809fabd) on shared-enrollment (5c182ab6):
// exact source/worker diff, controller unchanged, prior reviews retained except the changed signer
// with nine independent approvals, 5 tampered-helper
// refusals, HTML attribute escaping, native/--portable INVALID_ISSUER_POLICY
// compiler refusals, and real Chromium clicks with both default and substituted
// ISSUER.ui (signKey, consentKey, grant, yes, no).
//   node tests/issuer-forms.mjs [--shared-forms] [--compiler]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {issuerFormsImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {sharedEditorImage,sharedFormsImage} from '../verifier/proposal-decisions.mjs';
import {issuerFormSites,uiFormHelpers,uiGuard as singleGuard,grantUiGuard,uiRules} from '../verifier/issuer-pages.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',pagePath='/manager-app.js';
const load=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
};
const shared=process.argv.includes('--shared-forms');
const uiGuard=shared?grantUiGuard:singleGuard;
const parent=shared?load('shared-editor',sharedEditorImage):load('shared-enrollment',sharedEnrollmentImage);
const name=shared?'shared-forms':'issuer-forms';
const image=shared?sharedFormsImage:issuerFormsImage;
const child=load(name,image);
const source=JSON.parse(child.assets[sourcePath].bodyText);
const parentSource=JSON.parse(parent.assets[sourcePath].bodyText);
const workerText=child.assets[edge].bodyText;

const controls=[
 u=>u.document.nonceBytes=16,
 u=>u.redirect.silentStatus=302,
 u=>u.errors.invalidRedirect='other_redirect',
 u=>u.signIn.challenge.length=42,
 u=>u.consent.schemes.tls='ftp:'
];

if(process.argv.includes('--compiler')){
 const host=await loadHost(workerText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
 for(const edit of controls){
  const copy=structuredClone(source);
  edit(copy.runtime.issuer.ui);
  const inputs=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(copy))});
  for(const portable of [false,true]){
   const run=await boot(host,wasmBytes,inputs,portable);
   const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.isError,true);
   assert.equal(r.structuredContent.code,'INVALID_ISSUER_POLICY');
  }
  console.log('Both engines rejected',edit.toString());
 }
 process.exit(0);
}

// 1. Controller unchanged; source diff strictly runtime.issuer.ui + INVALID_ISSUER_POLICY + library hash.
assert.equal(child.assets[pagePath].bodyText,parent.assets[pagePath].bodyText);
assert.equal(sha(canonical(source.runtime.issuer.ui)),uiRules);
const uiCheck=r=>r.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_ISSUER_POLICY');
assert.equal(sha(canonical(uiCheck(source.runtime))),uiGuard);
const stripped=structuredClone(source);
delete stripped.runtime.issuer.ui;
stripped.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless=
 parentSource.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless;
assert.notEqual(stripped.library,parentSource.library);
stripped.library=parentSource.library;
assert.deepEqual(stripped,parentSource);

// 2. Worker AST diff strictly ISSUER + the 5 UI functions; no runtime RegExp in any of the 5.
const decls=text=>{
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const map=new Map();
 for(const n of tree.body){
  const d=n.declaration??n,name=d.id?.name??d.declarations?.[0].id.name;
  if(name)map.set(name,text.slice(n.start,n.end));
 }
 return map;
};
const beforeDecls=decls(parent.assets[edge].bodyText),afterDecls=decls(workerText);
assert.deepEqual([...afterDecls.keys()],[...beforeDecls.keys()]);
const changed=[...afterDecls.keys()].filter(k=>afterDecls.get(k)!==beforeDecls.get(k));
assert.deepEqual(changed.sort(),['ISSUER','browserConsent','consentDocument','issuerDocument','renderConsent','runConsentDialog']);
for(const [name,pin] of uiFormHelpers){
 assert.equal(sha(afterDecls.get(name)),pin,name);
 assert.ok(!afterDecls.get(name).includes('RegExp'),name+' must not construct RegExp');
}

// 3. Review inventory: prior reviews retained except the changed signer.
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const rows=callbacks.modules.find(m=>m.path===edge).rows;
 const issuerRow=rows.find(r=>r.entry==='ISSUER');
 const openIssuer=issuerRow.callbacks.filter(c=>!c.reviewed).map(c=>[c.name,c.sha256]);
 return {rows,reviewed,openIssuer,open:decisions.counts.modelTargetCallbacks};
}
const before=inventory(parent),after=inventory(child);
const withdrawn=before.reviewed.filter(([p,e,n,h,r])=>!after.reviewed.some(([ap,ae,an,ah,ar])=>ap===p&&ae===e&&an===n&&ah===h&&ar.owner===r.owner));
assert.deepEqual(withdrawn.map(([,,n,,r])=>[n,r.owner]),[['sign','runConsentDialog']]);
assert.equal(issuerFormSites.length,9);
assert.equal(after.reviewed.length,before.reviewed.length-1+issuerFormSites.length);
assert.equal(after.open,before.open+1-issuerFormSites.length);
assert.equal(after.openIssuer.length,shared?6:10);
const snapshot=primitiveReviewSnapshot(child);
const tree=parse(workerText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const bare=structuredClone(after.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
snapshot(edge,structuredClone(bare),tree);
for(const [entry,name,hash,category,[owner]] of issuerFormSites){
 const find=rows=>rows.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
 assert.equal(find(after.rows).name,name);
 assert.deepEqual(find(after.rows).reviewed,{owner,category});
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  change(find(copy));
  assert.throws(()=>snapshot(edge,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
}

// 4. Tampered helper refusal on every one of the 5 changed functions.
for(const [name] of uiFormHelpers){
 const body=afterDecls.get(name);
 const altered=workerText.replace(body,body.slice(0,-1)+' '+body.slice(-1));
 assert.throws(()=>runtimeReview({...child,assets:{...child.assets,[edge]:{...child.assets[edge],bodyText:altered}}}),undefined,name);
}

// 5. HTML attribute escaping test (keyField containing quote and angle bracket).
const host=await loadHost(workerText+'\nexport {ISSUER,consentDocument,renderConsent};');
const origin='https://issuer.example.test',redirect_uri='https://client.example.test/callback';
const client_id='display-test',state='state-A',challenge='a'.repeat(43);
const makeRequest=()=>{
 const request=new URL(source.runtime.issuer.discovery.authorization_endpoint);
 request.search=new URLSearchParams({client_id,redirect_uri,state,scope:'openid',response_type:'code',
  code_challenge_method:'S256',code_challenge:challenge});
 return request;
};
const makeConsentArg=()=>({
 title:'Authorize <sample>',
 claims:{client_id,redirect_uri,state,resource:origin+'/mcp',scope:'mcp:read',code_challenge:challenge},
 fields:[['client_id','Client'],['redirect_uri','Destination'],['scope','Scope']],
 actions:[{target:'allow',event:'click',decision:'approve',label:'Allow'},{target:'cancel',event:'click',decision:'deny',label:'Cancel'}],
 accessSeconds:60,refreshSeconds:90
});
const savedUi=structuredClone(host.ISSUER.ui);
host.ISSUER.ui.signIn.keyField='k"x<y';
host.ISSUER.ui.signIn.allowId='a"id';
host.ISSUER.ui.signIn.approveValue='ok"1';
host.ISSUER.ui.signIn.denyValue='no"1';
host.ISSUER.ui.consent.keyField='c"k<z';
const escSign=await host.consentDocument(makeRequest(),[{client_id,redirect_uri,algorithm:'EdDSA'}]).text();
assert.ok(escSign.includes('<select name="k&#34;x&#60;y"></select>'));
assert.ok(escSign.includes('<button value="no&#34;1">'));
assert.ok(escSign.includes('<button id="a&#34;id" value="ok&#34;1" disabled>'));
const escConsent=await host.renderConsent(makeConsentArg()).text();
assert.ok(escConsent.includes('<select name="c&#34;k&#60;z" id="ksel"></select>'));
Object.assign(host.ISSUER.ui,savedUi);

// 6. Real Chromium verification with default AND ca998cc substituted ISSUER.ui.
async function runChromium(label,mutateUi){
 const orig=structuredClone(host.ISSUER.ui);
 try{
  if(mutateUi)mutateUi(host.ISSUER.ui);
  const {issuer}=source.runtime;
  const activeUi=host.ISSUER.ui;
  const pages={
   signIn:()=>host.consentDocument(makeRequest(),[{client_id,redirect_uri,algorithm:'EdDSA'}]),
   consent:()=>host.renderConsent(makeConsentArg())
  };
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try{
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(6000);
   const errors=[],unexpected=[],policies=new Set();
   let redirects=0,lookups=0;
   const {signIn,consent}=issuer.pages;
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
      policies.add(headers['content-security-policy']);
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
    const allowSel=key==='signIn'?'#'+activeUi.signIn.allowId:'#allow';
    assert.ok(await page.locator(allowSel).isDisabled(),label+' '+key+' disabled');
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
    const allowSel=key==='signIn'?'#'+activeUi.signIn.allowId:'#allow';
    await page.waitForFunction(sel=>!document.querySelector(sel).disabled,allowSel);
    const spec=activeUi[key];
    const form=page.locator(spec.formSelector);
    assert.equal(await form.locator('select').getAttribute('name'),spec.keyField,label+' '+key+' keyField');
    if(key==='signIn'){
     assert.equal(await page.locator('#'+spec.allowId).getAttribute('value'),spec.approveValue,label+' approveValue');
     assert.equal(await form.locator('button:enabled').first().getAttribute('value'),spec.denyValue,label+' denyValue');
    }
    assert.equal(await page.locator('select option').count(),1);
    const btn=deny?(key==='signIn'?'button[value='+spec.denyValue+']':'#cancel'):allowSel;
    await Promise.all([page.waitForURL(url=>url.origin+url.pathname===redirect_uri),page.locator(btn).click()]);
    const params=new URL(page.url()).searchParams;
    assert.equal(params.get('state'),state);
    if(deny){
     assert.equal(params.get('error'),'access_denied');assert.equal(params.has('code'),false);continue;
    }
    const [prefix,encoded,signature]=params.get('code').split('.');
    const identity=key==='signIn';
    assert.equal(prefix,identity?'prism_oidc1':'uor_code1');
    const publicKey=await crypto.subtle.importKey('raw',Buffer.from(pub,'base64url'),'Ed25519',false,['verify']);
    const message=(identity?'prism_oidc1.':'uor1.')+encoded;
    assert.ok(await crypto.subtle.verify('Ed25519',publicKey,Buffer.from(signature,'base64url'),Buffer.from(message)));
   }
   assert.deepEqual([redirects,lookups,policies.size],[4,2,6]);
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  }finally{await browser.close()}
 }finally{
  host.ISSUER.ui=orig;
 }
}

await runChromium('default');
await runChromium('substituted',u=>{
 u.signIn.keyField='signKey';
 u.consent.keyField='consentKey';
 u.signIn.allowId='grant';
 u.signIn.approveValue='yes';
 u.signIn.denyValue='no';
});

console.log(JSON.stringify({image,bytes:readFileSync('build/'+name+'.json').length,uiRules,uiGuard,reviewed:after.reviewed.length,open:after.open,openIssuer:after.openIssuer.length,tamperedRefused:uiFormHelpers.length,chromium:['default','substituted'],escaping:true}));
