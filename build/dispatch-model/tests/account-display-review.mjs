// Independently locate the changed account functions and compare their emitted
// behavior in Chromium. Only in-memory identities are used, with no live actions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const owners=['setOnboardingStep','renderOnboardingWizard','renderProfileFields','handleAvatarFile','renderAccountView'];
const envNames=['journeyIs','journeyText','journeyView','graphValue','handoffRule','bindButtonData','accountText',
 'accountView','accountList','accountRole','accountLocked','linkedRows','normalizeHandleLocal','restoreAudience'];
function inspect(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const bundle=JSON.parse(raw),{assets}=bundle;
 const text=assets['/manager-app.js'].bodyText;
 const html=assets['/index.html'].bodyText;
 const {onboarding}=JSON.parse(html.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const {runtime}=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {accountControl:accounts,signingJourney:signing,accountSetup:setup}=runtime;
 assert.ok(text.includes('const accounts='+JSON.stringify(accounts)+';'));
 const {body}=parse(text,{sourceType:'module',locations:true,ecmaVersion:'latest'});
 const callbacks=runtimeReview(bundle).callbacks.modules.find(m=>m.path==='/manager-app.js')
   .rows.find(r=>r.entry==='delegationResults').callbacks;
 const before=(a,b)=>a.line<b.line||a.line===b.line&&a.column<b.column;
 const functions={},positions={};
 for(const id of [...owners,...envNames]){
   const nodes=body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===id);
   assert.equal(nodes.length,1,id);
   const [n]=nodes;
   functions[id]=text.slice(n.start,n.end);
   if(!owners.includes(id))continue;
   positions[id]=callbacks.flatMap((c,i)=>!before(c,n.loc.start)&&before(c,n.loc.end)?[i]:[]);
 }
 return {html,functions,positions,callbacks:callbacks.map(c=>[c.name,c.kind,c.sha256]),accounts,signing,setup,onboarding};
}
const prior=inspect('combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
const next=inspect('account-views','9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f');
const probes=inspect('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708');
const combined=inspect('combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8');
for(const [base,other] of [[prior,probes],[next,combined]]){
 for(const key of ['callbacks','positions','functions','onboarding','setup','accounts','signing'])
   assert.deepEqual(other[key],base[key],key);
}
for(const build of [prior,next]){
 assert.equal(build.callbacks.length,59);
 assert.deepEqual(Object.values(build.positions),[[40],[43,44],[45,46,47],[48,49,50],[51,52,53,54,55,56,57]]);
}
const diff=next.callbacks.flatMap(([name,kind,hash],i)=>{
 assert.deepEqual(prior.callbacks[i].slice(0,2),[name,kind]);
 return hash===prior.callbacks[i][2]?[]:[i];
});
assert.deepEqual(diff,[40,43,45,46,47,48,49,50,51,52,53,54,55,56]);
for(const name of envNames)assert.equal(next.functions[name],prior.functions[name],name);
for(const key of ['onboarding','setup','signing'])assert.deepEqual(next[key],prior[key]);
const {display,initialsLength,type,...rest}=next.accounts;
assert.deepEqual({...rest,type:'prism.account.control.v2'},prior.accounts);
assert.equal(initialsLength,2);
assert.equal(type,'prism.account.control.v3');
console.log('Compared 59 callback bodies, 14 changed in five functions');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const requests=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{requests.push(r.request().url());return r.abort()});
 const run=async(build,length=2)=>page.evaluate(async({build,length})=>{
   const {accounts,signing,setup,functions,html,onboarding}=build;
   if(accounts.display)accounts.initialsLength=length;
   // Keep the emitted controls and run only the selected functions.
   const doc=new DOMParser().parseFromString(html,'text/html');
   for(const node of doc.querySelectorAll('script,link,iframe,object,embed,style'))node.remove();
   for(const node of doc.querySelectorAll('[src]'))node.removeAttribute('src');
   document.body.replaceChildren(...doc.body.children);
   const el=id=>document.getElementById(id);
   const txt=(id,v)=>{el(id).textContent=v};
   const state={profile:{displayName:'Alex',handle:'@Sample',orgs:['Compass'],contacts:['Contact']},
     custody:{publicKeyRaw:'current'},vaultKeys:[{publicKeyRaw:'current'},{publicKeyRaw:'other'}],
     userAccount:{linkedIdentities:[{providerName:'Mail',subject:'sample',verified:false}]},
     liveActorClaims:[{issuer:'google',subject:'member'}],userAgentsList:[{agentAlias:'Helper',
       provider:{providerId:'Provider',modelId:'Model'},role:'author'}],selectedOidcProvider:onboarding.issuers[0][1]};
   const effects=[],env={el,txt,accounts,signing,setup,state,config:{onboarding},effects};
   const api=new Function('env',`
     "use strict";
     const {el,txt,accounts,signing,setup,state,config,effects}=env;
     const ROLES={},pendingAudience=new WeakMap(),privateIdentity=()=>null;
     const renderAccountProgress=()=>{},bindRow=(button,name)=>button.dataset.binding=name;
     const saveProfileLocal=()=>effects.push('save'),renderAvatarWidgets=()=>effects.push('render');
     const pushNotification=(channel,text)=>effects.push([channel,text]);
     ${Object.values(functions).join('\n')}
     return {renderOnboardingWizard,renderProfileFields,renderAccountView,handleAvatarFile};`)(env);
   const steps=[];
   for(const at of [0,2,3,9]){
     state.onboardingStep=at;
     api.renderOnboardingWizard();
     steps.push([el('onb-progress-pill').textContent,onboarding.tabs.flatMap(([tab,panel],i)=>{
       const selected=el(tab).getAttribute('aria-selected')==='true';
       if(selected===el(panel).hidden||selected!==(el(tab).getAttribute('aria-current')==='step'))throw Error(tab);
       return selected?[i+1]:[];
     })]);
   }
   const handle=el('onb-handle-input').value;
   el('onb-handle-input').value='draft';api.renderOnboardingWizard();
   api.renderProfileFields();
   const initials=el('prof-prev-initials').textContent;
   const mode=()=>[el('prof-prev-initials').hidden,el('prof-prev-img').hidden];
   const before=mode();
   api.renderAccountView();
   const ids=['acct-vault-list','acct-agents-list','acct-providers-list','prof-prev-orgs','prof-org-list',
     'prof-contact-list','onb-linked-list','onb-agents-list'];
   const rows=()=>Object.fromEntries(ids.map(id=>[id,el(id).innerHTML]));
   const active=rows();
   state.sessionLocked=true;state.userAgentsList=[];state.liveActorClaims=[];state.userAccount=null;
   api.renderAccountView();api.renderOnboardingWizard();
   const locked=rows();
   const canvas=document.createElement('canvas');
   canvas.width=160;canvas.height=80;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='red';ctx.fillRect(40,0,80,80);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve));
   api.handleAvatarFile(new File([blob],'sample.png',{type:'image/png'}));
   for(let i=0;i<200&&!effects.length;i++)await new Promise(r=>setTimeout(r,10));
   api.renderProfileFields();
   const image=el('prof-prev-img');
   await image.decode();
   ctx.clearRect(0,0,160,80);ctx.drawImage(image,0,0,160,80);
   // Allow resampling at the very edge of the crop. A stretched source leaves clear margins.
   const red=ctx.getImageData(4,4,152,72).data.every((value,i)=>i%4===0||i%4===3?value>220:value<40);
   return {steps,initials,handle,draft:el('onb-handle-input').value,before,after:mode(),active,locked,
     effects,red,size:[image.naturalWidth,image.naturalHeight],mime:image.src.split(',')[0]};
 },{build,length});
 const expected=await run(prior);
 for(const image of [probes,next,combined])assert.deepEqual(await run(image),expected);
 assert.deepEqual(expected.steps,[1,2,3,4].map(i=>['Step '+i+' of 4',[i]]));
 assert.deepEqual([expected.handle,expected.draft,expected.initials],['sample','draft','AL']);
 assert.deepEqual([expected.before,expected.after],[[false,true],[true,false]]);
 assert.deepEqual(expected.effects,['save','render',['profile',prior.accounts.texts.photo]]);
 assert.deepEqual(expected.size,[160,160]);
 assert.equal(expected.red,true);
 assert.equal(expected.mime,'data:image/webp;base64');
 assert.match(expected.active['acct-vault-list'],/>Active · current/);
 assert.doesNotMatch(expected.locked['acct-vault-list'],/>Active · current/);
 assert.match(expected.active['acct-providers-list'],/Google · member/);
 assert.match(expected.active['acct-providers-list'],/Contact \(unverified\)/);
 assert.match(expected.active['acct-agents-list'],/Provider \/ Model/);
 assert.match(expected.active['prof-prev-orgs'],/Compass/);
 for(const image of [next,combined])for(const length of [1,3,4])
   assert.deepEqual(await run(image,length),{...expected,initials:'ALEX'.slice(0,length)});
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log('Chromium matched setup, profile, key, link and agent rows, all four initials lengths and cropped avatar');
}finally{await browser.close()}
