// Independent roster oracle for the served registration code. Use the signed
// two-tab test separately for the real ledger and transport.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {isDeepStrictEqual} from 'node:util';
import {registrationImage} from './registration-images.mjs';
const [stem,pin]=registrationImage;
const raw=readFileSync('build/'+stem+'.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
const text=JSON.parse(raw).assets['/manager-app.js'].bodyText;
const nodes=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body;
const extract=name=>{
 const hits=nodes.filter(n=>n.id?.name===name||n.declarations?.[0].id.name===name);
 assert.equal(hits.length,1,name);
 return text.slice(hits[0].start,hits[0].end);
};
const body=['accounts','registerAssistantToAccount','generateAndRegisterAgent','accountIs','accountStep','accountText',
 'graphValue','journeyIs','journeyText','handoffRule','requireMatch','sameRecord','canonJsonStr','privateIdentity'].map(extract).join('\n');
const create=new Function('env',`
const {state,readOwnAccount,commitAccountUpdate,pushNotification,crypto,document,URL}=env;
const ROLES={},accountMarker=JSON.stringify,b64u=x=>Buffer.from(x).toString('base64url'),b64e=()=>'<fixture>';
${body}
return {register:registerAssistantToAccount,generate:generateAndRegisterAgent};
`);
const key=n=>Buffer.alloc(32,n).toString('base64url');
const row=n=>({agentAlias:'agent'+n,agentPublicKeyRaw:key(n),role:'contributor',revoked:false});
function tab(known,current,fault){
 const state={issuance:{certificate:{subject:'uor://owner'}},custody:{publicKeyRaw:key(9)},userAccount:{agents:known},sessionLocked:fault==='locked'};
 const effects=[];
 function step(name){
   effects.push(name);
   if(fault===name)state.custody.publicKeyRaw=key(10);
 }
 let write;
 const app=create({
   state,async readOwnAccount(){step('read');return {agents:structuredClone(current)}},
   async commitAccountUpdate(update){
     step('commit');
     write=structuredClone(update);
     const account=structuredClone(update);
     if(fault==='receipt')account.agents.at(-1).role='unexpected';
     return {account};
   },
   pushNotification(){step('notice')},
   crypto:{subtle:{
     async generateKey(){step('key');return {}},
     async exportKey(format){step(format);return Buffer.alloc(32,8)}
   }},
   document:{createElement:()=>({click(){step('download')}})},URL:{createObjectURL:()=>''}
 });
 return {...app,effects,write:()=>write};
}
let saved=0,refused=0;
const all=[0,1,2].map(row);
for(let mask=0;mask<64;mask++){
 const known=all.filter((_,i)=>mask&(1<<i));
 const base=all.filter((_,i)=>mask&(8<<i));
 for(const change of ['unchanged','revoked','role','deleted']){
   const current=structuredClone(base);
   if(current.length){
     if(change==='revoked')current[0].revoked=true;
     if(change==='role')current[0].role='operator';
     if(change==='deleted')current.shift();
   }
   for(let id=0;id<4;id++)for(let k=0;k<4;k++){
     const alias='agent'+id;
     const collides=r=>r.agentAlias===alias||r.agentPublicKeyRaw===key(k);
     const unseen=current.filter(collides).some(r=>!known.some(before=>isDeepStrictEqual(before,r)));
     const page=tab(known,current);
     const result=page.register(' '+alias+' ',' '+key(k)+' ','operator');
     if(unseen){
       await assert.rejects(result,/assistant changed/);
       assert.deepEqual(page.effects,['read']);
       refused++;
     }else{
       await result;
       assert.deepEqual(page.effects,['read','commit','notice']);
       const {agents}=page.write(),last=agents.pop();
       assert.deepEqual(agents,current.filter(r=>!collides(r)));
       assert.equal(new Date(last.addedAt).toISOString(),last.addedAt);
       assert.deepEqual(last,{...row(id),agentPublicKeyRaw:key(k),role:'operator',addedAt:last.addedAt});
       saved++;
     }
   }
 }
}
for(const fault of ['locked','key','spki','pkcs8','read','commit','receipt',null]){
 const page=tab([],[],fault);
 const generated=page.generate('sample','operator');
 if(!fault){
   await generated;
   assert.deepEqual(page.effects,['key','spki','pkcs8','read','commit','notice','download']);
 }else{
   await assert.rejects(generated,/Unlock|Account changed|Reload|unconfirmed/);
   assert.equal(page.effects.includes('commit'),['commit','receipt'].includes(fault),fault);
   assert.ok(!page.effects.includes('notice')&&!page.effects.includes('download'));
   if(fault==='locked')assert.deepEqual(page.effects,[]);
 }
}
console.log(pin,{saved,refused,generationCases:8});
