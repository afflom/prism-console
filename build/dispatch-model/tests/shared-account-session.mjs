// Exercise the installed v7 account interpreter, audience listener and identity
// marker against delayed agent responses in one browser state.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {sharedEnrollmentImage,enrollmentImage} from '../verifier/signing-journey.mjs';
import {accountControlPart} from '../verifier/account-control.mjs';
import {sourcePath} from './runtime.mjs';
const path='/manager-app.js';
function extract(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const {assets}=JSON.parse(raw),text=assets[path].bodyText;
 const source=JSON.parse(assets[sourcePath].bodyText),model=source.runtime.accountControl;
 assert.equal(model.type,'prism.account.control.v7');
 const {drivers}=JSON.parse(assets['/artifacts/prism-runtime-library.json'].bodyText);
 accountControlPart(source,drivers);
 for(const change of [m=>m.flowWrites.state.push('custody'),m=>m.audienceEvent.type='input',
   m=>m.flows.agents[1].if=['locked'],m=>m.flows.agents[3].try[1].if=['locked'],
   m=>m.flows.agents[3].catch[0].if=['locked']]){
  const copy=structuredClone(source);
  change(copy.runtime.accountControl);
  assert.throws(()=>accountControlPart(copy,drivers),/Unreviewed account/);
 }
 const tree=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body;
 const declarations=['accountLocked','privateIdentity','accountMarker','graphValue','canonJsonStr','releaseDigest',
  'loadConnectedAgents','accountRun','accountSync','accountPut','accountVal','accountAct','pendingAudience','accounts'];
 const code=declarations.map(name=>{
  const hits=tree.filter(n=>(n.id?.name??n.declarations?.[0]?.id.name)===name);
  assert.equal(hits.length,1,name);
  return text.slice(hits[0].start,hits[0].end);
 });
 const event=tree.filter(n=>n.type==='ExpressionStatement'&&text.slice(n.start,n.end).startsWith('document.addEventListener(accounts.audienceEvent.'));
 assert.equal(event.length,1);
 code.push(text.slice(event[0].start,event[0].end));
 return {model,code:code.join('\n')};
}
const input=extract('shared-enrollment',sharedEnrollmentImage);
assert.deepEqual(input,extract('enrollment',enrollmentImage));
function open(){
 const listeners=[],requests=[],renders=[],prior=[{agentAlias:'replacement'}],claims=['replacement'];
 const state={sessionLocked:false,custody:{publicKeyRaw:'A',keyPair:{privateKey:{}}},
   issuance:{certificate:{subject:'uor://alice'}},liveActorClaims:claims,userAgentsList:prior};
 const env={state,UOR_TE:new TextEncoder(),uorBlake3Hex:data=>Buffer.from(blake3(data)).toString('hex'),
  document:{addEventListener:(type,run)=>listeners.push({type,run})},
  renderAccountView:()=>renders.push(state.userAgentsList),
  gqlFull(...args){const p=Promise.withResolvers();requests.push({...p,args});return p.promise}};
 const api=Function(...Object.keys(env),input.code+'\nreturn {loadConnectedAgents,accounts,accountPut,privateIdentity,pendingAudience}')(...Object.values(env));
 assert.deepEqual(api.accounts,input.model);
 return {...api,state,requests,renders,prior,claims,listeners};
}
const t=open();
assert.equal(t.listeners.length,1);
assert.equal(t.listeners[0].type,'change');
for(const id of [...input.model.audience,'unrelated']){
 const target={id};
 t.listeners[0].run({target});
 assert.equal(t.pendingAudience.get(target),id==='unrelated'?undefined:t.privateIdentity());
}
for(const field of ['state.sessionLocked','state.custody','owner.subject','unused']){
 assert.throws(()=>t.accountPut('agents',{},field,1),/Forbidden account/);
}
const changes=[
 s=>{s.sessionLocked=true},s=>{s.custody.publicKeyRaw='B'},
 s=>{s.issuance.certificate.subject='uor://bob'},s=>{s.issuance=null},s=>{s.custody.keyPair=null}
];
const agents=[{agentAlias:'original'}],claims=['original'];
function finish(t,fail=false){
 assert.equal(t.requests.length,1);
 const [p]=t.requests;
 assert.deepEqual(p.args,[input.model.requests.assistant,{},{requireAuth:true}]);
 if(fail)p.reject(Error('offline'));
 else p.resolve({data:{whoAmI:{authenticated:true},userAgents:{agents}},meta:{[input.model.actor]:{claims}}});
}
for(const change of changes)for(const failure of [false,true]){
 const a=open(),pending=a.loadConnectedAgents();
 change(a.state);
 finish(a,failure);
 await pending;
 assert.equal(a.state.liveActorClaims,a.claims);
 assert.equal(a.state.userAgentsList,a.prior);
 assert.equal(a.renders.length,0);
}
for(const change of [changes[0],changes[3],changes[4]]){
 const a=open();
 change(a.state);
 await a.loadConnectedAgents();
 assert.equal(a.requests.length,0);
 assert.deepEqual(a.state.userAgentsList,[]);
}
const request=t.loadConnectedAgents();
finish(t);
await request;
assert.deepEqual(t.state.userAgentsList,agents);
assert.deepEqual(t.state.liveActorClaims,claims);
assert.deepEqual(t.renders,[agents]);
console.log('Same v7 account code and model, 10 stale outcomes discarded, 3 signed-out entries, current success, audience and writes checked.');
