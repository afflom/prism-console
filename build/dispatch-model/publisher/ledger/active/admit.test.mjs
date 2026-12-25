// Local policy tests. Browser DTLS and SCTP are exercised by remote.test.mjs.
// These small certificate-shaped byte fixtures hold no key or credentials.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {membershipHost} from '../../../tests/membership-image.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url));
const model=JSON.parse(read('../../../models/ledger-peer.json'));
const placement=JSON.parse(read('../../../models/ledger-placement.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fp=bytes=>sha(bytes).toUpperCase().match(/../g).join(':');
const storeId=sha('temporary-partition');
const {session,expiry,width}=placement.storage;
const pin=sha(JSON.stringify([placement.selection,placement.publisher,session,expiry,width,[storeId]]));
const instant=1900000000;
const issuer={
 publisher:'uor://uor.foundation',endpoint:'https://prism.uor.foundation/mcp',
 pin,storeId,issuedAt:instant,expiresAt:instant+45,
 client:{subject:'uor://fixture-client',fingerprint:fp('client')},
 writer:{subject:'uor://fixture-writer',fingerprint:fp('writer')}
};
async function installed(t){
 const path=mkdtempSync(join(tmpdir(),'prism-peer-guards-'));
 t.after(()=>rmSync(path,{recursive:true,force:true}));
 for(const name of ['ledger-peer.json','ledger-placement.json','ledger-transition.json','device-channel.mjs','admit.mjs']){
   const src=name.endsWith('json')?'../../../models/'+name:name==='device-channel.mjs'?'../'+name:name;
   writeFileSync(join(path,name),read(src),{mode:0o600,flag:'wx'});
 }
 return import(pathToFileURL(join(path,'admit.mjs')).href);
}
function fixture(role='client'){
 const remote=role==='client'?'writer':'client';
 const state={role,storeId,current:true,authorized:true,approval:structuredClone(issuer)};
 state.binding={pin,storeIds:[storeId],isCurrent:()=>state.current,isAuthorized:()=>state.authorized,
   isWriter:id=>role==='writer'&&id===storeId,
   currentPeer:(id,requested)=>id===storeId&&requested===role?state.approval:null};
 state.channel={label:model.channel.label,readyState:'open',ordered:true,maxPacketLifeTime:null,maxRetransmits:null};
 const local={expires:(instant+90)*1000,getFingerprints:()=>[{algorithm:'sha-256',value:fp(role)}]};
 state.connection={connectionState:'connected',getConfiguration:()=>({certificates:[local]}),
   sctp:{state:'connected',transport:{state:'connected',getRemoteCertificates:()=>[new TextEncoder().encode(remote)]}}};
 return state;
}

test('Prism evaluates the placement and peer admission facts independently',async()=>{
 const call=await membershipHost();
 for(const ruleExpr of [placement.admission,model.admission]){
   const context=Object.fromEntries(ruleExpr.steps.map(({path,value})=>[path,value]));
   for(const key of [null,...Object.keys(context)]){
     const value=context[key],changed=typeof value==='boolean'?!value:'other';
     const {structuredContent:result}=await call({action:'eval_rule',ruleExpr,
       context:key?{...context,[key]:changed}:context},'prism_compile');
     assert.equal(result.evaluatedBy,'uor.prism-kappa.v2');
     assert.equal(result.admissible,key===null,key||'all');
   }
 }
});

test('the current publisher alone selects the endpoint, placement, parties, roles and term',async t=>{
 t.mock.method(Date,'now',()=>instant*1000);
 const {checkAdmission}=await installed(t);
 for(const change of [
   f=>{f.authorized=false},f=>{f.current=false},f=>{f.binding.currentPeer=()=>null},
   f=>{f.approval.publisher='uor://other'},f=>{f.approval.endpoint+='/other'},
   f=>{f.approval.pin=f.binding.pin=sha('replaced')},f=>{f.approval.storeId=sha('other')},
   f=>{f.role='reviewer'},f=>{f.binding.isWriter=()=>false},
   f=>{f.approval.writer.fingerprint=f.approval.client.fingerprint},
   f=>{f.approval.writer.subject=f.approval.client.subject},
   f=>{f.approval.client.subject=''},f=>{f.approval.issuedAt++},
   f=>{f.approval.expiresAt=instant},f=>{f.approval.client.extra=true}
 ]){
   const f=fixture('writer');
   change(f);
   await assert.rejects(checkAdmission(f),/Private Prism peer unavailable/);
 }
});

test('a one-use preflight is bound to this connected pair and is withdrawn permanently on drift',async t=>{
 let now=instant;
 t.mock.method(Date,'now',()=>now*1000);
 const {checkAdmission,admitPeer}=await installed(t);
 for(const change of [
   f=>{f.connection.sctp.transport.getRemoteCertificates=()=>[new Uint8Array([1])]},
   f=>{f.connection.getConfiguration=()=>({certificates:[]})},
   f=>{f.connection.sctp.state='closed'},f=>{f.connection.sctp.transport.state='new'},
   f=>{f.approval.writer.subject='uor://changed'},f=>{f.channel.ordered=false},
   f=>{f.channel.label='other'},f=>{f.channel.maxRetransmits=3},f=>{f.authorized=false}
 ]){
   const f=fixture(),approval=await checkAdmission(f);
   change(f);
   await assert.rejects(admitPeer({...f,approval}));
 }
 for(const role of ['client','writer']){
   const f=fixture(role),approval=await checkAdmission(f);
   assert.ok(Object.isFrozen(approval)&&Object.isFrozen(approval.writer));
   await assert.rejects(admitPeer({...f,approval:structuredClone(approval)}));
   const narrow=await admitPeer({...f,approval});
   assert.equal(narrow.isCurrent(),true);
   assert.equal(narrow.isWriter(storeId),role==='writer');
   assert.equal(narrow.isWriter(sha('other')),false);
   await assert.rejects(admitPeer({...f,approval}));
   await assert.rejects(admitPeer({...f,approval:await checkAdmission(f)}));
   if(role==='client')f.current=false;else now=issuer.expiresAt;
   assert.equal(narrow.isAuthorized(),false);
   f.current=true;now=instant;
   assert.equal(narrow.isAuthorized(),false);
 }
});
