// Compare all modeled source reads and both prepared transaction paths.
// No network, production identities or live signing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {isDeepStrictEqual} from 'node:util';
import {interactionPolicyImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';

import {sharedInteractionsImage,sharedExchangeImage} from '../verifier/proposal-decisions.mjs';
const shared=process.argv.includes('--shared-interactions');
const state={browser:{uri:'uor://first'}};
const ports={state,endpoint:'https://example.test/mcp',routeFromHash:()=>state.route,sameRecord:isDeepStrictEqual};
function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const text=JSON.parse(raw).assets['/manager-app.js'].bodyText;
 const nodes=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body.map(n=>n.declaration??n);
 const code=['interactionSources','planInteractionPrepare','planInteractionSubmit','flowRules','flowStep','journeyIs','handoffRule','graphValue','requireMatch'].map(id=>{
  const hits=nodes.filter(n=>(n.id??n.declarations?.[0]?.id)?.name===id);
  assert.equal(hits.length,1,id);
  return text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 return Function(...Object.keys(ports),code+'\nreturn {interactionSources,planInteractionPrepare,planInteractionSubmit,flowRules}')(...Object.values(ports));
}
const old=shared?load('shared-exchange',sharedExchangeImage):load('shared-enrollment',sharedEnrollmentImage);
const current=shared?load('shared-interactions',sharedInteractionsImage):load('interaction-policy',interactionPolicyImage);
const contexts=Array.from({length:64},(_,i)=>{
 const target={files:i%2?[]:[{name:String(i)}],value:i%3?'v'+i:''};
 const input={target,key:['k','K','Escape',undefined][i%4],ctrlKey:!!(i&8),metaKey:!!(i&16)};
 const me=i&4?'uor://member'+i:null;
 const ctx={receiver:i&1?target:{},input,selection:i&2?{candidateUuid:String(i)}:null,
  subject:()=>me,publicKey:()=>i&32?'key'+i:null,signedIn:()=>!!me,accountProfile:()=>({index:i})};
 return [ctx,old.interactionSources(...Object.values(ctx))];
});
let reads=0;
assert.equal(Object.keys(current.interactionSources).length,17);
for(const index of [0,1]){
 Object.assign(state,{browser:{uri:'uor://'+index},route:index?'studio':'scm',issuance:index?{role:'member'}:null,
  selectedOidcProvider:index?'https://issuer.example.test':null});
 for(const [ctx,previous] of contexts.reverse()){
  assert.deepEqual(Object.keys(previous),Object.keys(current.interactionSources));
  for(const key of Object.keys(previous)){
   assert.deepEqual(current.interactionSources[key](ctx),previous[key](),key);
   reads++;
  }
 }
}
const {planInteractionPrepare:prepare,planInteractionSubmit:submit,flowRules:rules}=current;
const trusted=()=>({signedIn:true,trusted:true}),signer=()=>'first';
let refusals=0;
function refuse(run,reason){assert.throws(run,reason);refusals++}
for(const kind of ['delta','delegation']){
 const step={kind,verified:'v',statement:'s'},operations=[{op:'edit'}];
 const checked={input:operations,operations:[{op:'checked'}],signer:signer(),expectedRevision:'reviewed',version:'1.52.0'};
 const cache=new Map([['v',checked]]);
 const values=()=>({operations:structuredClone(operations),expectedRevision:'input'});
 const run=(press=trusted,key=signer)=>prepare(step,values,press,key,cache);
 for(const flag of ['trusted','signedIn'])refuse(()=>run(()=>({...trusted(),[flag]:false})),/direct action/);
 if(kind==='delta')refuse(()=>run(trusted,()=>'other'),/Graph review/);
 const plan=run();
 assert.equal(cache.has('v'),kind!=='delta');
 assert.deepEqual(plan.t,rules.transactions[kind]);
 const entry={kind,key:plan.key,checked:plan.checked,reviewed:plan.reviewed};
 const pending=new Map([['s',entry]]);
 const send=(key=signer,press=trusted)=>submit(step,()=>operations,press,key,pending);
 refuse(()=>send(()=>'other'),/Prepared statement/);
 refuse(()=>send(signer,()=>({...trusted(),signedIn:false})),/Prepared statement/);
 assert.equal(pending.size,1);
 const result=send();
 assert.equal(result.p,entry);
 assert.equal(pending.size,0);
 refuse(()=>send(),/Prepared statement/);
 if(kind==='delta'){
  assert.deepEqual(plan.reviewed,{operations:checked.operations,expectedRevision:checked.expectedRevision});
  assert.notEqual(plan.reviewed.operations,checked.operations);
  assert.deepEqual(result.studio,{route:'studio',kind:'graph',vars:plan.reviewed,version:checked.version,signer:signer()});
  pending.set('s',entry);
  refuse(()=>submit(step,()=>[{op:'changed'}],trusted,signer,pending),/Graph changed/);
  assert.equal(pending.size,0);
 }else{
  assert.equal(plan.reviewed,null);
  assert.deepEqual(plan.values,values());
 }
}
console.log(reads,'source comparisons, two transaction paths and',refusals,'refusals');
