// Move document, browser consent, dialog and redirect choices in the 5 ISSUER
// UI functions into runtime.issuer.ui on shared-enrollment (5c182ab6), keeping
// all security guards and the 3 previously reviewed anonymous callbacks intact.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {helpers,sections,fixed} from '../verifier/issuer-pages.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
export const issuerUiModel=()=>JSON.parse(local('models/issuer-ui.json'));

export function changeIssuerUi(parts){
 const at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes('function issuerDocument(')?[i]:[]);
 assert.equal(at.length,1);
 const prior=new Map(helpers);
 function replace(name,edits,isAsync=false){
  const text=parts[at[0]],prefix=(isAsync?'async ':'')+'function '+name+'(',start=text.indexOf(prefix);
  assert.ok(start>=0&&start===text.lastIndexOf(prefix),name);
  const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
  let body=text.slice(start,end);
  assert.equal(sha(body),prior.get(name),name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,name+': '+from);
   body=body.replace(from,()=>to);
  }
  parts[at[0]]=text.slice(0,start)+body+text.slice(end);
  return sha(body);
 }
 const out={};
 out.issuerDocument=replace('issuerDocument',[
  ['const b=bytesToB64(crypto.getRandomValues(new Uint8Array(24)),true)',
   'const u=ISSUER.ui.document,b=bytesToB64(crypto.getRandomValues(new Uint8Array(u.nonceBytes)),true)'],
  ["' type=\"application/json\" id=\"'",
   "' '+u.dataAttr+' id=\"'"],
  ["'content-type':'text/html;charset=utf-8','x-frame-options':'DENY','content-security-policy':a.policy+\"; script-src 'nonce-\"+b+\"'; style-src 'nonce-\"+b+\"'\"",
   "'content-type':u.contentType,'x-frame-options':u.frameOptions,'content-security-policy':a.policy+\"; \"+u.scriptDirective+\" 'nonce-\"+b+\"'; \"+u.styleDirective+\" 'nonce-\"+b+\"'\""],
  ["+h.toString()+')();</script></body></html>'",
   "+h.toString()+')('+JSON.stringify(f).replaceAll('<','\\\\u003c')+');</script></body></html>'"]
 ]);
 out.browserConsent=replace('browserConsent',[
  ["async function browserConsent(){const form=document.querySelector('form'),choice=form.elements.key,notice=document.querySelector('output');const data=JSON.parse(document.getElementById('policy').textContent),text=data.text;",
   "async function browserConsent(id='policy'){const data=JSON.parse(document.getElementById(id).textContent),{text,ui,redirect:rd}=data;const form=document.querySelector(ui.formSelector),choice=form.elements[ui.keyField],notice=document.querySelector(ui.outputSelector);"],
  ["if(data.state)target.searchParams.set('state',data.state);target.searchParams.set('iss',data.iss);",
   "if(data.state)target.searchParams.set(rd.stateParam,data.state);target.searchParams.set(rd.issuerParam,data.iss);"],
  ["document.querySelector('strong').textContent=data.client_id;document.querySelector('code').textContent=data.redirect_uri;",
   "document.querySelector(ui.clientSelector).textContent=data.client_id;document.querySelector(ui.redirectSelector).textContent=data.redirect_uri;"],
  ["if(event.submitter.value==='deny'){redirect('error','access_denied');return}",
   "if(event.submitter.value===ui.denyValue){redirect(rd.errorParam,rd.deniedError);return}"],
  ["event.submitter.value!=='approve'",
   "event.submitter.value!==ui.approveValue"],
  ["scope:'openid',key:record.publicKeyRaw,iat:Math.floor(Date.now()/1000),jti:encode(crypto.getRandomValues(new Uint8Array(32)))",
   "scope:ui.scope,key:record.publicKeyRaw,iat:Math.floor(Date.now()/1000),jti:encode(crypto.getRandomValues(new Uint8Array(ui.jtiBytes)))"],
  ["message='prism_oidc1.'+",
   "message=ui.tokenPrefix+"],
  ["crypto.subtle.sign('Ed25519',",
   "crypto.subtle.sign(ui.algorithm,"],
  ["redirect('code',message+'.'+encode(signature))",
   "redirect(rd.codeParam,message+'.'+encode(signature))"],
  ["db.transaction(store,'readonly')",
   "db.transaction(store,ui.storeMode)"],
  ["item?.keyPair?.privateKey?.algorithm.name==='Ed25519'",
   "item?.keyPair?.privateKey?.algorithm.name===ui.algorithm"],
  ["document.getElementById('allow').disabled=false",
   "document.getElementById(ui.allowId).disabled=false"]
 ],true);
 out.consentDocument=replace('consentDocument',[
  ['const {discovery:b,requests:d,pages:{signIn:a}}=ISSUER;',
   'const {discovery:b,requests:d,pages:{signIn:a},ui:{signIn:s,redirect:rd,errors:er}}=ISSUER;'],
  ['!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)',
   '!spelledWith(s.challenge,p.code_challenge)'],
  ["return issuerFailure('invalid_request');if(p.scope!==b.scopes_supported[0])return issuerFailure('invalid_scope');if(p.prompt==='none'){const c=new URL(p.redirect_uri);c.searchParams.set('error','login_required');if(p.state)c.searchParams.set('state',p.state);c.searchParams.set('iss',b.issuer);return new Response(null,{status:303,headers:{...oidcHeader,location:c.href}});}",
   "return issuerFailure(er.invalidRequest);if(p.scope!==b.scopes_supported[0])return issuerFailure(er.invalidScope);if(p.prompt===s.silentPrompt){const c=new URL(p.redirect_uri);c.searchParams.set(rd.errorParam,rd.loginRequiredError);if(p.state)c.searchParams.set(rd.stateParam,p.state);c.searchParams.set(rd.issuerParam,b.issuer);return new Response(null,{status:rd.silentStatus,headers:{...oidcHeader,location:c.href}});}"],
  ["issuerDocument(a,'policy',{iss:b.issuer,client_id:p.client_id,redirect_uri:p.redirect_uri,challenge:p.code_challenge,nonce:p.nonce??null,state:p.state},browserConsent,",
   "issuerDocument(a,s.dataId,{iss:b.issuer,client_id:p.client_id,redirect_uri:p.redirect_uri,challenge:p.code_challenge,nonce:p.nonce??null,state:p.state,ui:s,redirect:rd},browserConsent,"]
 ]);
 out.runConsentDialog=replace('runConsentDialog',[
  ["async function runConsentDialog(){const dialog=JSON.parse(document.querySelector('#model').textContent);const{claims,fields,actions,until,text}=dialog;const form=document.querySelector('form'),keys=form.elements.key,status=document.querySelector('output');const rows=document.querySelector('dl'),options=[],controls=[];document.querySelector('h1').textContent=dialog.title;for(const[name,label]of fields){const dt=document.createElement('dt'),dd=document.createElement('dd');",
   "async function runConsentDialog(id='model'){const dialog=JSON.parse(document.querySelector('#'+id).textContent);const{claims,fields,actions,until,text,ui,redirect:rd}=dialog;const form=document.querySelector(ui.formSelector),keys=form.elements[ui.keyField],status=document.querySelector(ui.outputSelector);const rows=document.querySelector(ui.listSelector),options=[],controls=[];document.querySelector(ui.titleSelector).textContent=dialog.title;for(const[name,label]of fields){const dt=document.createElement(ui.termTag),dd=document.createElement(ui.detailTag);"],
  ["const sign=async(key,message)=>encode(await crypto.subtle.sign('Ed25519',key,encoder.encode(message)));",
   "const sign=async(key,message)=>encode(await crypto.subtle.sign(ui.algorithm,key,encoder.encode(message)));"],
  ["if(claims.state)target.searchParams.set('state',claims.state);if(action.decision==='deny'){target.searchParams.set('error','access_denied');",
   "if(claims.state)target.searchParams.set(rd.stateParam,claims.state);if(action.decision===ui.denyDecision){target.searchParams.set(rd.errorParam,rd.deniedError);"],
  ["if(action.decision!=='approve'||Date.now()/1000>=until)",
   "if(action.decision!==ui.approveDecision||Date.now()/1000>=until)"],
  ["jti:encode(crypto.getRandomValues(new Uint8Array(24)))",
   "jti:encode(crypto.getRandomValues(new Uint8Array(ui.jtiBytes)))"],
  ["await sign(keyPair.privateKey,'uor1.'+payload);target.searchParams.set('code','uor_code1.'+payload+'.'+signature);",
   "await sign(keyPair.privateKey,ui.tokenPrefix+payload);target.searchParams.set(rd.codeParam,ui.codePrefix+payload+'.'+signature);"],
  ["const control=document.createElement('button');control.id=action.target;control.type='button';control.textContent=action.label;control.disabled=action.decision==='approve';",
   "const control=document.createElement(ui.buttonTag);control.id=action.target;control.type=ui.buttonType;control.textContent=action.label;control.disabled=action.decision===ui.approveDecision;"],
  ["db.transaction(db.objectStoreNames[0],'readonly')",
   "db.transaction(db.objectStoreNames[0],ui.storeMode)"],
  ["keyPair?.privateKey?.algorithm?.name!=='Ed25519'",
   "keyPair?.privateKey?.algorithm?.name!==ui.algorithm"],
  ["const message='uor1.'+encode(bytes({publicKeyRaw,iat:Math.floor(Date.now()/1000)}));const authorization='Bearer '+message+'.'+await sign(keyPair.privateKey,message);const response=await fetch(text.endpoint,{method:'POST',credentials:'omit',redirect:'error',headers:{authorization,'content-type':'application/json'},body:JSON.stringify({query:text.query})});const identity=(await response.json()).data?.whoAmI;if(!identity?.authenticated||!identity.uri)continue;options.push({record,subject:identity.uri});",
   "const message=ui.tokenPrefix+encode(bytes({publicKeyRaw,iat:Math.floor(Date.now()/1000)}));const authorization=ui.authScheme+message+'.'+await sign(keyPair.privateKey,message);const response=await fetch(text.endpoint,{method:ui.method,credentials:ui.credentials,redirect:ui.redirectMode,headers:{authorization,'content-type':ui.contentType},body:JSON.stringify({query:text.query})});const identity=(await response.json())[ui.replyData]?.[ui.replyField];if(!identity?.[ui.replyOk]||!identity[ui.replyUri])continue;options.push({record,subject:identity[ui.replyUri]});"],
  ["keys.add(new Option(identity.uri+",
   "keys.add(new Option(identity[ui.replyUri]+"]
 ],true);
 out.renderConsent=replace('renderConsent',[
  ['const a=new URL(c.claims.redirect_uri),b=ISSUER.pages.consent;if(a.username||a.password||a.hash||a.href.includes(\'#\')||!(a.protocol===\'https:\'||a.protocol===\'http:\'&&ISSUER.grants.loopback.includes(a.hostname)))return issuerFailure(\'invalid_redirect_uri\');return issuerDocument(b,\'model\',c,runConsentDialog,',
   'const a=new URL(c.claims.redirect_uri),b=ISSUER.pages.consent,{consent:u,redirect:rd,errors:er}=ISSUER.ui;if(a.username||a.password||a.hash||a.href.includes(\'#\')||!(a.protocol===u.schemes.tls||a.protocol===u.schemes.loopback&&ISSUER.grants.loopback.includes(a.hostname)))return issuerFailure(er.invalidRedirect);return issuerDocument(b,u.dataId,{...c,ui:u,redirect:rd},runConsentDialog,'],
  ["catch{return issuerFailure('invalid_request')}",
   "catch{return issuerFailure(ISSUER.ui.errors.invalidRequest)}"]
 ]);
 return out;
}

export function installIssuerUi(source,lib,host){
 const model=issuerUiModel(),{issuer}=source.runtime;
 assert.ok(!Object.hasOwn(issuer,'ui'));
 changeIssuerUi(lib.drivers.edgeHost);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const checks=output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless.$all;
  assert.deepEqual(checks[0],{$equal:[{$length:{$keys:{$input:'issuer'}}},7+sections.length]});
  checks[0].$equal[1]++;
  checks.splice(-1,0,fixed('ui',host.blake3Hex(Buffer.from(canonical(model)))));
 });
 return ()=>{issuer.ui=model};
}
