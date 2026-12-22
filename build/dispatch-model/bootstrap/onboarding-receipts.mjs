// Display the progress calculated by account.progress for the current account.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {witnessEditorInstallation} from '../verifier/witness-policy-editor.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const {source,controller,finish}=await installation('witness-policy-editor','onboarding-receipts',witnessEditorInstallation,[]);
const ui=source.models['/artifacts/console-ui-model.json'];
const fields=[
 ['accountCreated','Handle'],['profileConfigured','Profile','profile'],
 ['identitiesLinked','3rd-Party ID','identities'],['assistantsConnected','AI Assistant','assistants']
];
const bindings=new Map(ui.onboardingLifecycle.steps.map(({step},i)=>['onb-tab-'+step,fields[i]]));
let count=0;
function bind(nodes){for(const n of nodes){
 const row=bindings.get(n?.attributes?.id);
 if(row){
   const [field,label,skip]=row;
   Object.assign(n.attributes,{'data-progress-field':field,'data-progress-label':label,...(skip?{'data-progress-skip':skip}:{})});
   count++;
 }
 if(n?.children)bind(n.children);
}}
bind(ui.document);assert.equal(count,fields.length);
function change(index,before,after){
 assert.equal(controller[index].split(before).length,2,before);
 controller[index]=controller[index].replace(before,()=>after);
}
function section(index,start,end,body){
 const text=controller[index],a=text.indexOf(start),b=text.indexOf(end,a);
 assert.ok(a>=0&&b>a);change(index,text.slice(a,b),body);
}
change(2,"onboardingProgress:{accountCreated:false,profileConfigured:false,identitiesLinked:false,assistantsConnected:false,completedSteps:0,totalSteps:4,state:'Anonymous'}",
 "onboardingProgress:null,accountReadVersion:0,progressIdentity:null");
section(2,'const prog=state.onboardingProgress','const dn=state.profile','renderAccountProgress();\n');
change(2,'function renderCustodySummary(){','function renderCustodySummary(){\nrenderAccountProgress();');
section(6,'function computeLocalOnboardingProgress(){','async function checkHandleLive',`function renderAccountProgress(){
const owner=state.custodyUnissued?null:privateIdentity();
if(owner!==state.progressIdentity){
  state.progressIdentity=owner;state.accountReadVersion++;
  if(state.onboardingProgress?.owner!==owner)state.onboardingProgress=null;
}
const tabs=Array.from(document.querySelectorAll('[role="tab"][data-progress-field]'));
const stored=state.onboardingProgress;
const p=owner&&stored?.owner===owner?stored.result:null;
const ready=p&&p.totalSteps===tabs.length&&Number.isInteger(p.completedSteps)&&p.completedSteps>=0&&
 p.completedSteps<=p.totalSteps&&Array.isArray(p.skippedSteps)&&tabs.every(t=>typeof p[t.dataset.progressField]==='boolean');
const count=ready?p.completedSteps:0,total=tabs.length;
txt('home-onboarding-progress-pill',owner&&!ready?'Setup progress unavailable':'Setup '+count+'/'+total);
const items=tabs.map((tab,i)=>{
 const confirmed=Boolean(ready&&p[tab.dataset.progressField]);
 const skipped=Boolean(ready&&!confirmed&&tab.dataset.progressSkip&&p.skippedSteps.includes(tab.dataset.progressSkip));
 tab.setAttribute('data-complete',String(confirmed));
 tab.setAttribute('data-skipped',String(skipped));
 return mkEl('span',confirmed?'pill pill-ok':'pill',(confirmed?'✓ ':'○ ')+(i+1)+'. '+tab.dataset.progressLabel+(skipped?' (skipped)':''));
});
el('home-onboarding-checklist')?.replaceChildren(...items);
txt('home-start-onboarding-btn',ready&&count===total?'Manage Account & Setup':owner?'Continue Setup'+(ready?' ('+count+'/'+total+')':''):'Create Account / Get Started');
}
function accountProgressReceipt(owner,reply){
state.accountReadVersion++;
state.onboardingProgress=owner&&owner===privateIdentity()&&reply?.account&&reply.account.subject===state.issuance?.certificate?.subject&&
 reply.account.publicKeyRaw===state.custody?.publicKeyRaw&&!reply.account.revoked&&reply.onboardingProgress?
 {owner,result:reply.onboardingProgress}:null;
renderAccountProgress();
}
`);
section(6,'if(!state.custody?.keyPair?.privateKey || state.custodyUnissued || state.sessionLocked)return null;\nconst d=await gql(\'{ userAccount }\'','state.userAccount=ua.account;',`const owner=state.custodyUnissued?null:privateIdentity();
if(!owner||!state.custody?.keyPair?.privateKey)return null;
if(owner!==state.progressIdentity)renderAccountProgress();
const version=++state.accountReadVersion;
const current=()=>version===state.accountReadVersion&&owner===privateIdentity();
let d;
try{d=await gql('{ userAccount }',{},{requireAuth:true});}
catch(error){if(current())accountProgressReceipt(owner,null);throw error;}
if(!current())return null;
const ua=d?.userAccount;
if(!ua?.found||!ua.account||ua.account.subject!==state.issuance?.certificate?.subject||
 ua.account.publicKeyRaw!==state.custody?.publicKeyRaw||ua.account.revoked){
 accountProgressReceipt(owner,null);return null;
}
`);
change(6,'saveProfileLocal();\n}\nif(ua.onboardingProgress)state.onboardingProgress=ua.onboardingProgress;','saveProfileLocal();\naccountProgressReceipt(owner,ua);');
change(6,'state.onboardingProgress=reg.onboardingProgress || computeLocalOnboardingProgress();','accountProgressReceipt(privateIdentity(),reg);');
change(6,'if(upd.onboardingProgress)state.onboardingProgress=upd.onboardingProgress;','accountProgressReceipt(updating,upd);');
section(6,'const prog=state.onboardingProgress','const hIn=el(\'onb-handle-input\')','renderAccountProgress();\n');
await finish('function accountProgressReceipt(',undefined,[recordingPath]);
