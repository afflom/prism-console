// Independent review of runCrossOsUserInteropCheck (45 open callbacks) on
// e78f20a3. Clears 15 strictly model-/caller-driven shared adapters
// (449 -> 434 open on e78f20a3) and keeps 30 policy/workflow callbacks open.
//   node tests/account-setup-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {openAccountSetup,reviewedAccountSetup} from '../verifier/account-setup-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/issuer-transport.json');
assert.equal(sha(bytes),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const bundle=JSON.parse(bytes);
const appPath='/manager-app.js';
const appText=bundle.assets[appPath].bodyText;
const tree=parse(appText,{ecmaVersion:'latest',sourceType:'module',locations:true});
const lines=appText.split('\n');
const lineStarts=[];let acc=0;for(const l of lines){lineStarts.push(acc);acc+=l.length+1;}
const offsetOf=c=>lineStarts[c.line-1]+c.column;

// 1. Complete inventory partition on e78f20a3.
const review=runtimeReview(bundle);
const inv=classifyCallbacks(bundle);
const appMod=inv.modules.find(m=>m.path===appPath);
const setupRow=appMod.rows.find(r=>r.entry==='runCrossOsUserInteropCheck');
assert.equal(reviewedAccountSetup.length,15);
assert.equal(openAccountSetup.length,30);
assert.equal(review.decisions.counts.modelTargetCallbacks,434);
assert.equal(review.decisions.counts.genericCallbacks,544);

const openActual=setupRow.callbacks.filter(c=>!c.category&&!c.reviewed)
 .map(c=>['runCrossOsUserInteropCheck',c.name,c.sha256]);
assert.deepEqual(openActual,openAccountSetup,'runCrossOsUserInteropCheck open callbacks mismatch');

for(const [,name,digest,category,[holder]] of reviewedAccountSetup){
 const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
 assert.ok(node,'Missing owner '+holder);
 const hits=setupRow.callbacks.filter(c=>c.name===name&&c.sha256===digest&&
  offsetOf(c)>=node.start&&offsetOf(c)<node.end);
 assert.equal(hits.length,1,name+' '+digest);
 assert.equal(hits[0].reviewed?.category,category,name);
 assert.equal(hits[0].reviewed?.owner,holder,name);
}
const setupOpen=review.decisions.modelTargets.find(g=>g.path===appPath&&g.entry==='runCrossOsUserInteropCheck');
assert.deepEqual([setupOpen.library,setupOpen.mixed],[30,0]);

// 2. Pre-issuer isolation: none of the 15 sites are cleared on 352aa7f3.
const preBytes=readFileSync('build/combined-paths.json');
assert.equal(sha(preBytes),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const preBundle=JSON.parse(preBytes);
const preRow=classifyCallbacks(preBundle).modules.find(m=>m.path===appPath)
 .rows.find(r=>r.entry==='runCrossOsUserInteropCheck');
for(const [,name,digest] of reviewedAccountSetup){
 const hit=preRow.callbacks.find(c=>c.name===name&&c.sha256===digest);
 if(hit)assert.equal(hit.reviewed,undefined,'Unexpected pre-issuer clearance: '+name);
}

// Extract emitted source slices directly from e78f20a3.
const runtime=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const setupModel=structuredClone(runtime.accountSetup);
const handleMatch=appText.match(/const handlePolicy=(\{[\s\S]*?\});function isValidHandleLocal\(/);
assert.ok(handleMatch,'Missing emitted handlePolicy');
const handlePolicyModel=JSON.parse(handleMatch[1]);
const fnSrc=name=>{
 const n=tree.body.find(s=>s.type==='FunctionDeclaration'&&s.id.name===name);
 assert.ok(n,'Missing function '+name);
 return appText.slice(n.start,n.end);
};
const cbSrc=digest=>{
 const c=setupRow.callbacks.find(x=>x.sha256===digest);
 assert.ok(c,'Missing callback '+digest);
 const s=offsetOf(c);
 return appText.slice(s,s+c.bytes);
};

// 3. Emitted-code behavioral + model-substitution tests for all 15 cleared sites.
// 3a. setupIs, setupText, setupStep, setupOwner, setupEnvelope, setupProviders (+ inner callback).
{
 const calls=[],facts={a:1};
 let verdict=true,state={issuance:{certificate:{subject:'uor://alice'}},custody:{publicKeyRaw:'pk-1'}};
 let active='uor://alice';
 const setup=structuredClone(setupModel);
 const api=new Function('env',`
  const {setup,getState,privateIdentity,journeyIs,journeyText,requireMatch}=env;
  const state=new Proxy({},{get:(_,k)=>getState()[k]});
  ${['setupIs','setupText','setupStep','setupOwner','setupEnvelope','setupProviders'].map(fnSrc).join('\n')}
  return {setupIs,setupText,setupStep,setupOwner,setupEnvelope,setupProviders};
 `)({
  setup,getState:()=>state,privateIdentity:()=>active,
  journeyIs:(r,f)=>{calls.push(['is',r,f]);return verdict;},
  journeyText:(t,f)=>{calls.push(['text',t,f]);return 'T:'+JSON.stringify(t);},
  requireMatch:(ok,msg)=>{if(!ok)throw new Error(msg);}
 });

 for(const [key,rule] of Object.entries(setup.rules)){
  for(verdict of [true,false]){
   assert.equal(api.setupIs(key,facts),verdict);
   assert.deepEqual(calls.splice(0),[['is',rule,facts]]);
  }
 }
 setup.rules.trial=['is x true'];
 verdict=false;
 assert.equal(api.setupIs('trial',facts),false);
 assert.deepEqual(calls.splice(0),[['is',['is x true'],facts]]);

 for(const [key,tmpl] of Object.entries(setup.texts)){
  assert.equal(api.setupText(key,facts),'T:'+JSON.stringify(tmpl));
  assert.deepEqual(calls.splice(0),[['text',tmpl,facts]]);
 }
 setup.texts.trial='custom-{a}';
 assert.equal(api.setupText('trial',facts),'T:"custom-{a}"');
 assert.deepEqual(calls.splice(0),[['text','custom-{a}',facts]]);

 for(const [key,[msg,...rules]] of Object.entries(setup.steps)){
  verdict=true;
  api.setupStep(key,facts);
  assert.deepEqual(calls.splice(0),[['is',rules,facts],['text',msg,facts]]);
  verdict=false;
  assert.throws(()=>api.setupStep(key,facts),e=>e.message==='T:'+JSON.stringify(msg));
  assert.deepEqual(calls.splice(0),[['is',rules,facts],['text',msg,facts]]);
 }
 setup.steps.empty=['empty-msg'];
 verdict=true;
 assert.throws(()=>api.setupStep('empty',facts),e=>e.message==='T:"empty-msg"');
 calls.splice(0);
 setup.steps.trial=['trial-msg','is ok true'];
 verdict=true;
 api.setupStep('trial',facts);
 assert.deepEqual(calls.splice(0),[['is',['is ok true'],facts],['text','trial-msg',facts]]);

 assert.deepEqual(api.setupOwner(),{subject:'uor://alice',key:'pk-1',active:'uor://alice'});
 state={};active=null;
 assert.deepEqual(api.setupOwner(),{subject:undefined,key:undefined,active:null});

 assert.deepEqual(
  api.setupEnvelope({payloadType:'pt',payloadBase64:'pb',extra:'ignored'},'sig','pub'),
  {payloadType:'pt',payloadBase64:'pb',signatureBase64:'sig',publicKeyRaw:'pub'}
 );

 setup.texts.provider='PROV:{link.id}';
 assert.deepEqual(
  api.setupProviders([{id:1},{id:2}]),
  ['T:"PROV:{link.id}"','T:"PROV:{link.id}"']
 );
 assert.deepEqual(calls.splice(0),[
  ['text','PROV:{link.id}',{link:{id:1}}],
  ['text','PROV:{link.id}',{link:{id:2}}]
 ]);
}

// 3b. normalizeHandleLocal and isValidHandleLocal (defaults + substituted policy).
{
 const setup=structuredClone(setupModel);
 const handlePolicy=structuredClone(handlePolicyModel);
 const api=new Function('setup','handlePolicy',
  fnSrc('normalizeHandleLocal')+'\n'+fnSrc('isValidHandleLocal')+
  '\nreturn {normalizeHandleLocal,isValidHandleLocal};')(setup,handlePolicy);

 assert.equal(api.normalizeHandleLocal('  uor://@Alice/sub/path  '),'alice');
 assert.equal(api.normalizeHandleLocal('@@Bob/x'),'@bob');
 assert.equal(api.normalizeHandleLocal(''),'');
 assert.equal(api.normalizeHandleLocal(null),'');

 assert.deepEqual(api.isValidHandleLocal('uor://@alice-1/profile'),{handle:'alice-1',ok:true,reason:''});
 for(const [input,reasonKey] of [
  ['ab','length'],
  ['a'.repeat(33),'length'],
  ['1abc','start'],
  ['abc-','end'],
  ['ab_c','symbol'],
  ['ab--cd','pair'],
  ['admin','reserved'],
 ]){
  const res=api.isValidHandleLocal(input);
  assert.equal(res.ok,false,input);
  assert.equal(res.reason,handlePolicy.messages[reasonKey],input+' -> '+reasonKey);
 }

 // Substituted handle normalization & validation policy.
 setup.handle.prefixes=['id:'];
 setup.handle.end=':';
 assert.equal(api.normalizeHandleLocal('  ID:Zed:extra  '),'zed');
 handlePolicy.min=2;handlePolicy.max=4;handlePolicy.initial='xy';handlePolicy.suffix='z';
 handlePolicy.alphabet='xyz';handlePolicy.pair='xx';handlePolicy.reserved=['xy'];
 handlePolicy.messages={length:'L',start:'S',end:'E',symbol:'Y',pair:'P',reserved:'R'};
 assert.deepEqual(api.isValidHandleLocal('id:yy:1'),{handle:'yy',ok:true,reason:''});
 assert.equal(api.isValidHandleLocal('id:x:1').reason,'L');
 assert.equal(api.isValidHandleLocal('id:zy:1').reason,'S');
 assert.equal(api.isValidHandleLocal('id:xz:1').reason,'E');
 assert.equal(api.isValidHandleLocal('id:xa:1').reason,'Y');
 assert.equal(api.isValidHandleLocal('id:xxy:1').reason,'P');
 assert.equal(api.isValidHandleLocal('id:xy:1').reason,'R');
}

// 3c. progressMatches (synthetic tab datasets).
{
 const progressMatches=new Function(fnSrc('progressMatches')+'\nreturn progressMatches;')();
 const tabs=[
  {dataset:{progressField:'f1',progressSkip:'s1'}},
  {dataset:{progressField:'f2',progressSkip:'s2'}},
  {dataset:{progressField:'f3'}},
 ];
 assert.equal(progressMatches({totalSteps:3,f1:true,f2:false,f3:true,skippedSteps:['s2'],verifiedSteps:2,completedSteps:3},tabs,['s2']),true);
 assert.equal(progressMatches({totalSteps:2,f1:true,f2:true,f3:true,skippedSteps:[],verifiedSteps:3,completedSteps:3},tabs,[]),false);
 assert.equal(progressMatches({totalSteps:3,f1:'yes',f2:true,f3:true,skippedSteps:[],verifiedSteps:2,completedSteps:2},tabs,[]),false);
 assert.equal(progressMatches({totalSteps:3,f1:false,f2:false,f3:true,skippedSteps:['s2','s1'],verifiedSteps:1,completedSteps:3},tabs,['s1','s2']),false);
 assert.equal(progressMatches({totalSteps:3,f1:true,f2:false,f3:true,skippedSteps:['s2'],verifiedSteps:1,completedSteps:3},tabs,['s2']),false);
 assert.equal(progressMatches({totalSteps:3,f1:true,f2:false,f3:true,skippedSteps:['s2'],verifiedSteps:2,completedSteps:2},tabs,['s2']),false);
 assert.equal(progressMatches(null,tabs,[]),false);
 assert.equal(progressMatches({totalSteps:3,skippedSteps:'bad'},tabs,[]),false);
}

// 3d. copyTextWithFeedback (writable + unwritable clipboard + substituted topics/texts).
{
 const setup=structuredClone(setupModel);
 setup.topics.copied='custom-topic';
 const notes=[],texts=[];
 let navigator={clipboard:{writeText:async v=>{notes.push(['clip',v]);}}};
 const copyTextWithFeedback=new Function('env',`
  const {setup,txt,pushNotification,setupText,getNav}=env;
  const navigator=new Proxy({},{get:(_,k)=>getNav()[k]});
  function setupStep(c,a){const [d,...b]=setup.steps[c];if(!(b.length&&a.writable===true))throw new Error(d);}
  ${fnSrc('copyTextWithFeedback')}
  return copyTextWithFeedback;
 `)({
  setup,txt:(id,v)=>texts.push([id,v]),
  pushNotification:(t,m)=>notes.push(['note',t,m]),
  setupText:(k,d)=>k+':'+d.label+'='+d.value+(d.error?'!'+d.error.message:''),
  getNav:()=>navigator
 });
 const ok=await copyTextWithFeedback('hello','tok','status-id');
 assert.deepEqual(ok,{copied:true,value:'hello'});
 assert.deepEqual(texts.splice(0),[['status-id','copiedValue:tok=hello']]);
 assert.deepEqual(notes.splice(0),[['clip','hello'],['note','custom-topic','copied:tok=hello']]);

 navigator={};
 const bad=await copyTextWithFeedback('secret','key','status-id');
 assert.equal(bad.copied,false);
 assert.equal(bad.value,'secret');
 assert.equal(bad.error,setup.steps.clipboard[0]);
 assert.deepEqual(texts.splice(0),[['status-id','manual:key=secret!'+setup.steps.clipboard[0]]]);
 assert.deepEqual(notes.splice(0),[['note','custom-topic','manual:key=secret!'+setup.steps.clipboard[0]]]);
}

// 3e. decodeJwtPayloadUnsafe.
{
 const b64uD=s=>new Uint8Array(Buffer.from(s,'base64url'));
 const decodeJwtPayloadUnsafe=new Function('b64uD',fnSrc('decodeJwtPayloadUnsafe')+'\nreturn decodeJwtPayloadUnsafe;')(b64uD);
 const payload={sub:'uor://alice',name:'José'};
 const tok='a.'+Buffer.from(JSON.stringify(payload),'utf8').toString('base64url')+'.c';
 assert.deepEqual(decodeJwtPayloadUnsafe(tok),payload);
 assert.equal(decodeJwtPayloadUnsafe('a.b'),null);
 assert.equal(decodeJwtPayloadUnsafe('a.b.c.d'),null);
 assert.equal(decodeJwtPayloadUnsafe('a..c'),null);
 assert.equal(decodeJwtPayloadUnsafe('a.'+Buffer.from('{bad').toString('base64url')+'.c'),null);
}

// 3f. Nested closures in runCrossOsUserInteropCheck and identityReceipt.
{
 const hex=new Function('return '+cbSrc('1a0bc77dbfaddca7a817fba05df8f703aedf18fd2d5ecf6d6d3d3119446327e2'))();
 assert.equal([0,10,15,16,255].map(hex).join(''),'000a0f10ff');

 const b64u=buf=>Buffer.from(buf).toString('base64url');
 const b64uD=s=>new Uint8Array(Buffer.from(s,'base64url'));
 const checkB64=new Function('b64u','b64uD','return '+cbSrc('e42fc894da707870473536c8bf733b596c2696c56cf5c8d429e196cac93a1697'))(b64u,b64uD);
 const k32=b64u(new Uint8Array(32).fill(7));
 const k64=b64u(new Uint8Array(64).fill(9));
 assert.equal(checkB64(k32,32),true);
 assert.equal(checkB64(k64,64),true);
 assert.equal(checkB64(k32,64),false);
 assert.equal(checkB64(123,32),false);
 const b64Alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const nonCanonical=k32.slice(0,-1)+b64Alphabet[b64Alphabet.indexOf(k32.at(-1))^1];
 assert.equal(checkB64(nonCanonical,32),false);

 const zipFn=new Function('a','return '+cbSrc('990e23c9f9c2789096afc72ef27153592ab46a762b32612a2d0c9dc14981483e'))(['v1','v2']);
 assert.deepEqual(['x','y'].map(zipFn),[['x','v1'],['y','v2']]);
}

// 4. Mutation & relocation refusal controls (15 mutations + 1 move = 16).
const bare=structuredClone(appMod.rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(bundle);
let refused=0;
for(const [entry,name,digest] of reviewedAccountSetup){
 const changed=structuredClone(bare);
 const row=changed.find(r=>r.entry===entry);
 const cb=row.callbacks.find(c=>c.name===name&&c.sha256===digest);
 assert.ok(cb,'Missing bare callback '+name);
 cb.sha256='0'.repeat(64);
 assert.throws(()=>check(appPath,changed,tree),/Unreviewed host helper runCrossOsUserInteropCheck/);
 refused++;
}
{
 const moved=structuredClone(bare);
 const row=moved.find(r=>r.entry==='runCrossOsUserInteropCheck');
 const cb=row.callbacks.find(c=>c.name==='setupIs'&&c.sha256==='580f7d8dbff99b8bb97f20383abdbbf140bd85cd8d187dd33a52ea1a90c8fec0');
 cb.line=0;
 assert.throws(()=>check(appPath,moved,tree),/Moved host helper/);
 refused++;
}

// 5. Verify composed-review browserSites count on e78f20a3 (258 = 243 + 15).
const browserSites=appMod.rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed)).length;
assert.equal(browserSites,258,'Expected 258 reviewed browser sites on e78f20a3');

console.log({
 counts:review.decisions.counts,
 cleared:reviewedAccountSetup.length,
 open:{runCrossOsUserInteropCheck:setupOpen.library,total:openAccountSetup.length},
 browserSites,
 refused
});
