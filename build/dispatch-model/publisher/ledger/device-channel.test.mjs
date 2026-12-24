import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {layoutDigest} from '../foundation/partitions.mjs';
import {membershipHost} from '../../tests/membership-image.mjs';
import {authorizeLayout,connectLedger,serveWriter} from './device-channel.mjs';
import {devicePort} from './device-link.mjs';
import {assembleDevice} from './device-emission.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../../models/ledger-'+name+'.json',import.meta.url)));
const policy=read('placement'),transition=read('transition');
const {publisherHost}=await import('data:text/javascript;base64,'+Buffer.from(assembleDevice()).toString('base64'));
const {ISSUER}=publisherHost(null);
const storeIds=['a'.repeat(64),'b'.repeat(64)];
const pin=layoutDigest(ISSUER,storeIds.map(databaseId=>({databaseId})));
const input={policy,transition,storeIds,pin,isCurrent:()=>true,isAuthorized:()=>true};
const event={use:'present',presented:'c'.repeat(64)};
const session=i=>policy.storage.session+i.toString(16).padStart(8,'0')+'0'.repeat(56);

test('Prism placement guards reject public access, stale or unapproved writers and failover',async()=>{
 const call=await membershipHost();
 const ruleExpr=policy.admission;
 const expected=Object.fromEntries(ruleExpr.steps.map(r=>[r.path,r.value]));
 for(const name of [null,...Object.keys(expected)]){
   const context={...expected},value=context[name];
   if(name)context[name]=typeof value==='string'?'other':typeof value==='boolean'?!value:2;
   const {structuredContent:v}=await call({action:'eval_rule',ruleExpr,context},'prism_compile');
   assert.equal(v.evaluatedBy,'uor.prism-kappa.v2');
   assert.equal(v.admissible,!name);
 }
 for(const change of [{isAuthorized:()=>false},{isCurrent:()=>false},{storeIds:[...storeIds].reverse()},
    {storeIds:[storeIds[0],storeIds[0]]},{pin:'0'.repeat(64)},{policy:{...policy,visibility:'public'}},
    {policy:{...policy,writersPerRecord:2}},{policy:{...policy,reassignOnFailure:true}}])
   await assert.rejects(authorizeLayout({...input,...change}));
});
test('only the selected writer receives the private event and a missing one cannot redirect it',async t=>{
 let authorized=true,active=true;
 const layout=await authorizeLayout({...input,isCurrent:()=>active,isAuthorized:()=>authorized});
 const {port1,port2}=new MessageChannel();
 const observed=[];
 const device={storeId:storeIds[0],storage:{transaction:(work)=>work({})}};
 const stop=serveWriter({layout,port:port1,device,apply:(storage,id,receipt)=>
   storage.transaction(()=>{observed.push([id,receipt]);return {active:true}},id)});
 const client=connectLedger({layout,ports:new Map([[storeIds[0],port2]])});
 t.after(()=>{client.close();stop()});
 await assert.rejects(client.transition(session(1),event));
 await assert.rejects(client.transition(session(0),{...event,extra:'forbidden'}));
 await assert.rejects(client.transition('invalid',event));
 assert.deepEqual(observed,[]);
 assert.deepEqual(await client.transition(session(2),event),{active:true});
 authorized=false;
 await assert.rejects(client.transition(session(0),event));
 authorized=true;active=false;
 await assert.rejects(client.transition(session(0),event));
 assert.deepEqual(observed,[[session(2),event]]);
});
test('withdrawal during evaluation suppresses completion and never retries on another writer',async t=>{
 const layout=await authorizeLayout(input);
 let live=true,calls=0;
 const writer=await authorizeLayout({...input,isCurrent:()=>live});
 const {port1,port2}=new MessageChannel();
 const device={storeId:storeIds[0],storage:{transaction:async work=>work({})}};
 const stop=serveWriter({layout:writer,port:port1,device,apply:(storage,id)=>
   storage.transaction(()=>{calls++;live=false;return {active:true}},id)});
 const client=connectLedger({layout,ports:new Map([[storeIds[0],port2]])});
 t.after(()=>{client.close();stop()});
 await assert.rejects(client.transition(session(0),event));
 assert.equal(calls,1);
});
test('the peer adapter refuses wrong protocol, partial delivery and unordered channels',()=>{
 const spec={label:'prism.ledger.v1',readyState:'open',ordered:true,maxPacketLifeTime:null,maxRetransmits:null};
 for(const bad of [{label:'other'},{readyState:'closed'},{ordered:false},{maxPacketLifeTime:5},{maxRetransmits:0}])
   assert.throws(()=>devicePort({...spec,...bad}),/Private Prism channel unavailable/);
});
