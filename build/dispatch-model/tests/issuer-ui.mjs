import {operationImage,grantUiImage} from '../verifier/operation-review.mjs';
// Verify --issuer-ui on shared-enrollment (5c182ab6):
// exact source/worker diff, controller unchanged, all prior reviews except the rewritten sign helper retained,
// all 8 ISSUER UI callbacks left open, default & renamed model behavior across
// all 5 functions (including browserConsent and runConsentDialog security guards),
// tampered-helper refusal, and native/--portable INVALID_ISSUER_POLICY refusals.
//   node tests/issuer-ui.mjs [--compiler]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {issuerUiImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {grantUiGuard,uiGuard,uiHelpers,uiRules} from '../verifier/issuer-pages.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',page='/manager-app.js';
const load=(name,pin)=>{
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
};
const joined=process.argv[2]==='--grant-ui';
const parent=joined?load('operation-review',operationImage):load('shared-enrollment',sharedEnrollmentImage);
const child=joined?load('grant-ui',grantUiImage):load('issuer-ui',issuerUiImage);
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

if(process.argv[joined?3:2]==='--compiler'){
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
assert.equal(child.assets[page].bodyText,parent.assets[page].bodyText);
assert.equal(sha(canonical(source.runtime.issuer.ui)),uiRules);
const uiCheck=r=>r.services['compiler.edgeHost'].output.checks.filter(c=>c.error==='INVALID_ISSUER_POLICY');
assert.equal(sha(canonical(uiCheck(source.runtime))),joined?grantUiGuard:uiGuard);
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
for(const [name,pin] of uiHelpers){
 assert.equal(sha(afterDecls.get(name)),pin,name);
 assert.ok(!afterDecls.get(name).includes('RegExp'),name+' must not construct RegExp');
}

// 3. Review inventory: all prior reviews except the rewritten sign helper retained (including the 3 edge-identity anonymous callbacks).
function inventory(bundle){
 const {callbacks,decisions}=runtimeReview(bundle);
 const reviewed=callbacks.modules.flatMap(m=>m.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>[m.path,r.entry,c.name,c.sha256,c.reviewed])));
 const issuerRow=callbacks.modules.find(m=>m.path===edge).rows.find(r=>r.entry==='ISSUER');
 const openIssuer=issuerRow.callbacks.filter(c=>!c.reviewed).map(c=>[c.name,c.sha256]);
 return {reviewed,openIssuer,open:decisions.counts.modelTargetCallbacks};
}
const before=inventory(parent),after=inventory(child);
const withdrawn=before.reviewed.filter(([p,e,n,h,r])=>!after.reviewed.some(([ap,ae,an,ah,ar])=>ap===p&&ae===e&&an===n&&ah===h&&ar.owner===r.owner));
assert.deepEqual(withdrawn.map(([,,n,,r])=>[n,r.owner]),[['sign','runConsentDialog']]);
assert.equal(after.reviewed.length,before.reviewed.length-1);
assert.equal(after.open,before.open+1);
const openUiNames=after.openIssuer.map(([n])=>n);
for(const name of ['issuerDocument','browserConsent','redirect','consentDocument','runConsentDialog','sign','dispatch','renderConsent']){
 assert.ok(openUiNames.includes(name),name+' must stay open');
}
assert.equal(after.openIssuer.length,joined?15:19);

// 4. Tampered helper refusal on every one of the 5 changed functions.
for(const [name] of uiHelpers){
 const body=afterDecls.get(name);
 const altered=workerText.replace(body,body.slice(0,-1)+' '+body.slice(-1));
 assert.throws(()=>runtimeReview({...child,assets:{...child.assets,[edge]:{...child.assets[edge],bodyText:altered}}}),undefined,name);
}

// 5. Direct execution with default AND renamed issuer.ui fields.
const bytesToB64=(b,url=false)=>{
 let s=Buffer.from(b).toString('base64');
 return url?s.replaceAll('+','-').replaceAll('/','_').replaceAll('=',''):s;
};
const spelledWith=(spec,v)=>typeof v==='string'&&v.length===spec.length&&[...v].every(ch=>spec.characters.includes(ch));
const issuerText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const customIssuer=structuredClone(source.runtime.issuer);
customIssuer.requests.prompts=['quiet'];
customIssuer.ui={
 document:{nonceBytes:18,contentType:'text/html; charset=iso-test',frameOptions:'SAMEORIGIN',dataAttr:'type="application/ld+json"',scriptDirective:'script-src-elem',styleDirective:'style-src-elem'},
 redirect:{stateParam:'st',issuerParam:'is',errorParam:'er',codeParam:'cd',deniedError:'user_no',loginRequiredError:'need_login',silentStatus:302},
 errors:{invalidRequest:'bad_req',invalidScope:'bad_scp',invalidRedirect:'bad_red'},
 signIn:{...customIssuer.ui.signIn,dataId:'pol<x',formSelector:'form.s',keyField:'k',outputSelector:'out',clientSelector:'b',redirectSelector:'pre',allowId:'go',denyValue:'no',approveValue:'yes',scope:'id_only',algorithm:'Ed25519',jtiBytes:16,tokenPrefix:'oidc_alt.',challenge:{length:10,characters:'0123456789'},silentPrompt:'quiet',storeMode:'readonly'},
 consent:{...customIssuer.ui.consent,dataId:'mod<y',formSelector:'form.c',keyField:'ck',outputSelector:'cout',listSelector:'ul',titleSelector:'h2',termTag:'li',detailTag:'span',buttonTag:'div',buttonType:'submit',denyDecision:'reject',approveDecision:'grant',algorithm:'Ed25519',jtiBytes:12,tokenPrefix:'tok_alt.',codePrefix:'code_alt.',authScheme:'Alt ',method:'PUT',credentials:'same-origin',redirectMode:'manual',contentType:'application/alt+json',replyData:'d',replyField:'me',replyOk:'live',replyUri:'sub',storeMode:'readonly',schemes:{tls:'https:',loopback:'http:'}}
};
const makeFailure=(code,status=400)=>new Response(JSON.stringify({error:code}),{status});

// 5a. issuerDocument
{
 const docFn=new Function('ISSUER','bytesToB64','issuerTime','issuerText','oidcHeader',afterDecls.get('issuerDocument')+'\nreturn issuerDocument')(
  customIssuer,bytesToB64,()=>100,issuerText,{'cache-control':'no-store'});
 const res=docFn(customIssuer.pages.signIn,'pol<x',{foo:'a</script>b'},function stub(id){return id},'<p>body</p>');
 assert.equal(res.headers.get('content-type'),'text/html; charset=iso-test');
 assert.equal(res.headers.get('x-frame-options'),'SAMEORIGIN');
 const csp=res.headers.get('content-security-policy');
 assert.match(csp,/script-src-elem 'nonce-[A-Za-z0-9_-]{24}'; style-src-elem 'nonce-[A-Za-z0-9_-]{24}'/);
 const html=await res.text();
 assert.ok(html.includes('type="application/ld+json" id="pol<x"'));
 assert.ok(html.includes('a\\u003c/script>b'));
 assert.ok(html.includes('("pol\\u003cx");</script>'));
}

// 5b. consentDocument
{
 const client={client_id:'cli',redirect_uri:'https://app.example/cb'};
 const consentFn=new Function('ISSUER','issuerForm','issuerClient','issuerFailure','issuerDocument','oidcHeader','browserConsent','issuerText','spelledWith',
  afterDecls.get('consentDocument')+'\nreturn consentDocument')(
  customIssuer,
  sp=>Object.fromEntries(sp.entries()),
  (list,id)=>list.find(c=>c.client_id===id),
  makeFailure,
  (pageSpec,dataId,payload,fn,markup)=>({pageSpec,dataId,payload,fn,markup}),
  {'cache-control':'no-store'},
  'BC_FN',issuerText,spelledWith);
 const okUrl=new URL('https://prism.uor.foundation/oauth/identity/authorize?client_id=cli&redirect_uri=https%3A%2F%2Fapp.example%2Fcb&response_type=code&code_challenge_method=S256&code_challenge=0123456789&scope=openid&state=s1');
 const rendered=consentFn(okUrl,[client]);
 assert.equal(rendered.dataId,'pol<x');
 assert.equal(rendered.fn,'BC_FN');
 assert.deepEqual(rendered.payload.ui,customIssuer.ui.signIn);
 assert.deepEqual(rendered.payload.redirect,customIssuer.ui.redirect);
 // Bad challenge spelling / scope / silent prompt
 const badCh=new URL(okUrl);badCh.searchParams.set('code_challenge','abcdefghij');
 assert.equal((await consentFn(badCh,[client]).json()).error,'bad_req');
 const badSc=new URL(okUrl);badSc.searchParams.set('scope','wrong');
 assert.equal((await consentFn(badSc,[client]).json()).error,'bad_scp');
 const silent=new URL(okUrl);silent.searchParams.set('prompt','quiet');
 const sRes=consentFn(silent,[client]);
 assert.equal(sRes.status,302);
 const loc=new URL(sRes.headers.get('location'));
 assert.equal(loc.searchParams.get('er'),'need_login');
 assert.equal(loc.searchParams.get('st'),'s1');
 assert.equal(loc.searchParams.get('is'),customIssuer.discovery.issuer);
}

// 5c. renderConsent
{
 const renderFn=new Function('ISSUER','issuerFailure','issuerDocument','runConsentDialog','issuerText',
  afterDecls.get('renderConsent')+'\nreturn renderConsent')(
  customIssuer,makeFailure,
  (pageSpec,dataId,payload)=>({pageSpec,dataId,payload}),
  'DIALOG_FN',issuerText);
 const claims={claims:{redirect_uri:'https://app.example/cb'}};
 const ok=renderFn(claims);
 assert.equal(ok.dataId,'mod<y');
 assert.equal(ok.payload.ui.codePrefix,'code_alt.');
 assert.equal(claims.ui,undefined,'must not mutate caller claims object');
 for(const badUri of ['https://u:p@app.example/cb','https://app.example/cb#frag','http://evil.example/cb']){
  assert.equal((await renderFn({claims:{redirect_uri:badUri}}).json()).error,'bad_red',badUri);
 }
 assert.equal((await renderFn({claims:{redirect_uri:'not a url'}}).json()).error,'bad_req');
}

// 5d. browserConsent (deny, approve, isTrusted, expiry, dedup, onupgradeneeded)
async function runBrowserConsent(opts){
 const ui=customIssuer.ui.signIn,rd=customIssuer.ui.redirect;
 const data={iss:'https://prism.uor.foundation',client_id:'cli',redirect_uri:'https://app.example/cb',challenge:'0123456789',nonce:'n1',state:'s1',until:opts.until??Math.floor(Date.now()/1000)+60,text:customIssuer.pages.signIn.script,ui,redirect:rd};
 let submitHandler,replacedHref=null,signedAlg=null,signedMsg=null,storeModeUsed=null;
 const allowBtn={disabled:true};
 const choice={selectedIndex:0,options:[],add(o){this.options.push(o)}};
 const notice={textContent:''},clientEl={textContent:''},redirEl={textContent:''};
 const form={elements:{[ui.keyField]:choice},addEventListener(ev,h){if(ev==='submit')submitHandler=h}};
 const doc={
  getElementById:id=>id===ui.dataId?{textContent:JSON.stringify(data)}:id===ui.allowId?allowBtn:null,
  querySelector:sel=>({[ui.formSelector]:form,[ui.outputSelector]:notice,[ui.clientSelector]:clientEl,[ui.redirectSelector]:redirEl})[sel]
 };
 const idb={open(){
  const op={objectStoreNames:['keys'],transaction:{abort(){op.aborted=true}}};
  queueMicrotask(()=>{
   if(opts.upgrade){op.onupgradeneeded();op.onerror?.();return;}
   op.result={objectStoreNames:['keys'],close(){},transaction(_s,mode){
    storeModeUsed=mode;
    return {objectStore:()=>({getAll(){const g={result:opts.entries};queueMicrotask(()=>g.onsuccess());return g}})};
   }};
   op.onsuccess();
  });
  return op;
 }};
 const fn=new Function('document','location','indexedDB','Option','crypto','btoa','TextEncoder','Date',
  afterDecls.get('browserConsent')+'\nreturn browserConsent')(
  doc,{replace:h=>{replacedHref=h}},idb,function(t){this.text=t},
  {getRandomValues:a=>a.fill(7),subtle:{sign:async(alg,_k,bytes)=>{signedAlg=alg;signedMsg=new TextDecoder().decode(bytes);return new Uint8Array([1,2,3]).buffer}}},
  btoa,TextEncoder,Date);
 await fn(ui.dataId);
 return {submit:ev=>submitHandler(ev),allowBtn,choice,notice,clientEl,redirEl,get replacedHref(){return replacedHref},get signedAlg(){return signedAlg},get signedMsg(){return signedMsg},get storeModeUsed(){return storeModeUsed}};
}
{
 const entry={uri:'uor://alice',publicKeyRaw:'PK_ALICE_123456',keyPair:{privateKey:{algorithm:{name:'Ed25519'}}}};
 const bc=await runBrowserConsent({entries:[entry,entry]});
 assert.equal(bc.choice.options.length,1,'dedup must keep 1 entry');
 assert.equal(bc.allowBtn.disabled,false);
 assert.equal(bc.storeModeUsed,'readonly');
 await bc.submit({isTrusted:false,submitter:{value:'no'},preventDefault(){}});
 assert.equal(bc.replacedHref,null);
 await bc.submit({isTrusted:true,submitter:{value:'no'},preventDefault(){}});
 assert.equal(new URL(bc.replacedHref).searchParams.get('er'),'user_no');
 assert.equal(new URL(bc.replacedHref).searchParams.get('st'),'s1');
 await bc.submit({isTrusted:true,submitter:{value:'yes',disabled:false},preventDefault(){}});
 assert.equal(bc.signedAlg,'Ed25519');
 assert.ok(bc.signedMsg.startsWith('oidc_alt.'));
 assert.ok(new URL(bc.replacedHref).searchParams.get('cd').startsWith('oidc_alt.'));
 const expired=await runBrowserConsent({entries:[entry],until:1});
 await expired.submit({isTrusted:true,submitter:{value:'yes',disabled:false},preventDefault(){}});
 assert.equal(expired.notice.textContent,customIssuer.pages.signIn.script.expired);
 const upg=await runBrowserConsent({entries:[entry],upgrade:true});
 assert.equal(upg.notice.textContent,customIssuer.pages.signIn.script.missing);
}

// 5e. runConsentDialog (deny, approve, custom DOM/fetch/reply, dedup, isTrusted, expiry, busy)
async function runDialog(opts){
 const ui=customIssuer.ui.consent,rd=customIssuer.ui.redirect;
 const dialog={title:'T',accessSeconds:60,refreshSeconds:120,until:opts.until??Math.floor(Date.now()/1000)+60,
  claims:{resource:'/mcp',client_id:'cli',redirect_uri:'https://app.example/cb',scope:'s',code_challenge:'0123456789',state:'s2'},
  fields:[['client_id','Client']],
  actions:[{target:'d1',event:'click',decision:'reject',label:'No'},{target:'a1',event:'click',decision:'grant',label:'Yes'}],
  text:customIssuer.pages.consent.script,ui,redirect:rd};
 let replacedHref=null,fetchSeen=null;
 const keys={selectedIndex:0,options:[],add(o){this.options.push(o)}};
 const status={textContent:''},title={textContent:''},rows={items:[],append(...x){this.items.push(...x)}};
 const buttons=[];
 const form={elements:{[ui.keyField]:keys},append(...x){buttons.push(...x)}};
 const doc={
  querySelector:sel=>({['#'+ui.dataId]:{textContent:JSON.stringify(dialog)},[ui.formSelector]:form,[ui.outputSelector]:status,[ui.listSelector]:rows,[ui.titleSelector]:title})[sel],
  createElement:tag=>({tag,listeners:{},addEventListener(ev,h){this.listeners[ev]=h}})
 };
 const idb={open(){
  const op={objectStoreNames:['keys'],transaction:{abort(){op.aborted=true}}};
  queueMicrotask(()=>{
   op.result={objectStoreNames:['keys'],close(){},transaction:()=>({objectStore:()=>({getAll(){const g={result:opts.entries};queueMicrotask(()=>g.onsuccess());return g}})})};
   op.onsuccess();
  });
  return op;
 }};
 const fn=new Function('document','location','indexedDB','Option','fetch','crypto','btoa','TextEncoder','Date',
  afterDecls.get('runConsentDialog')+'\nreturn runConsentDialog')(
  doc,{replace:h=>{replacedHref=h}},idb,function(t){this.text=t},
  async(_url,init)=>{
   fetchSeen={method:init.method,credentials:init.credentials,redirect:init.redirect,auth:init.headers.authorization,ct:init.headers['content-type']};
   return {json:async()=>({[ui.replyData]:{[ui.replyField]:{[ui.replyOk]:true,[ui.replyUri]:'uor://alice'}}})};
  },
  {getRandomValues:a=>a.fill(5),subtle:{sign:async()=>new Uint8Array([4,5,6]).buffer}},
  btoa,TextEncoder,Date);
 await fn(ui.dataId);
 return {buttons,keys,status,rows,fetchSeen,get replacedHref(){return replacedHref}};
}
{
 const entry={publicKeyRaw:'PK_ALICE_123456',keyPair:{privateKey:{algorithm:{name:'Ed25519'}}}};
 const dlg=await runDialog({entries:[entry,entry]});
 assert.equal(dlg.keys.options.length,1);
 assert.equal(dlg.buttons[0].tag,'div');
 assert.equal(dlg.buttons[0].type,'submit');
 assert.equal(dlg.fetchSeen.method,'PUT');
 assert.equal(dlg.fetchSeen.credentials,'same-origin');
 assert.equal(dlg.fetchSeen.redirect,'manual');
 assert.equal(dlg.fetchSeen.ct,'application/alt+json');
 assert.ok(dlg.fetchSeen.auth.startsWith('Alt tok_alt.'));
 await dlg.buttons[0].listeners.click({isTrusted:false,currentTarget:dlg.buttons[0],type:'click'});
 assert.equal(dlg.replacedHref,null);
 await dlg.buttons[0].listeners.click({isTrusted:true,currentTarget:dlg.buttons[0],type:'click'});
 assert.equal(new URL(dlg.replacedHref).searchParams.get('er'),'user_no');
 const dlgOk=await runDialog({entries:[entry]});
 await dlgOk.buttons[1].listeners.click({isTrusted:true,currentTarget:dlgOk.buttons[1],type:'click'});
 assert.ok(new URL(dlgOk.replacedHref).searchParams.get('cd').startsWith('code_alt.'));
 assert.equal(new URL(dlgOk.replacedHref).searchParams.get('st'),'s2');
 const dlgExp=await runDialog({entries:[entry],until:1});
 await dlgExp.buttons[1].listeners.click({isTrusted:true,currentTarget:dlgExp.buttons[1],type:'click'});
 assert.equal(dlgExp.status.textContent,customIssuer.pages.consent.script.expired);
}

console.log(JSON.stringify({image:joined?grantUiImage:issuerUiImage,bytes:readFileSync(joined?'build/grant-ui.json':'build/issuer-ui.json').length,uiRules,uiGuard:joined?grantUiGuard:uiGuard,reviewed:after.reviewed.length,open:after.open,openIssuer:after.openIssuer.length,tamperedRefused:uiHelpers.length}));
