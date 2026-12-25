// Offline, unsigned transport and refusal checks. No public ledger calls.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createEnrollmentReader} from '../verifier/authority-enrollment.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const b64=value=>Buffer.from(value).toString('base64');
const subject='uor://enrollment-sample',key='A'.repeat(43);
const head={logIndex:13,revision:sha('sample')};
const checkpoint={logID:sha('sample-log'),rootSha256:sha('sample-root'),treeSize:30};
const predicate={type:'uor.user-account.v1',publicKeyRaw:key,subject};
const payload=JSON.stringify({predicateType:'https://uor.foundation/predicates/user-account/v1',predicate});
const payloadHash={algorithm:'sha256',value:sha(payload)};
const wire={kind:'intoto',apiVersion:'0.0.2',spec:{content:{payloadHash,envelope:{
 payloadType:'application/vnd.in-toto+json',payload:b64(b64(payload)),signatures:[{keyid:key,sig:b64('unsigned')}]
}}}};
const ownerHash='sha256:'+sha('uor-account-handle-v1:enrollment-sample');
const keyHash='sha256:'+sha('uor-account-pubkey-v1:'+key);
const ids=Array.from({length:11},(_,n)=>sha('sample-'+n));
function sample({amend=()=>{},alter=()=>{},entries=()=>{},keyIndex=ids}={}){
 const now=Math.floor(Date.now()/1000),trace=[];
 const ledger={
   current(uri){
     assert.equal(uri,subject);
     const grant={subject,head,checkpoint,issuedAt:now-1,expiresAt:now+20,human:true,active:true,accountSha256:sha(payload)};
     amend(grant);
     return grant;
   },
   async retrieve(effect,point){
     const params=JSON.parse(effect.body);
     trace.push({effect,point});
     const body=params.hash?(params.hash===ownerHash?ids:keyIndex):
       params.entryUUIDs.map(id=>({[id]:{logID:point.logID,logIndex:ids.indexOf(id),body:b64(JSON.stringify(wire)),
         attestation:{data:b64(payload)}}}));
     if(!params.hash)entries(body);
     const bodyText=JSON.stringify(body);
     const reply={status:200,bodyText,receipt:{complete:true,checkpoint:point,
       requestSha256:sha(canonical(effect)),bodySha256:sha(bodyText)}};
     alter(reply);
     return reply;
   }
 };
 return {trace,read:createEnrollmentReader({ledger})};
}
const refused=promise=>assert.rejects(promise,{message:'Enrollment evidence unavailable'});
test('emits exact 1.52 ledger reads in batches, reconciles two indexes and refuses unsigned history',async()=>{
 const {read,trace}=sample();
 await refused(read(subject,head));
 const index='/api/v1/index/retrieve',records='/api/v1/log/entries/retrieve';
 const effect=(path,body)=>({op:'fetch',method:'POST',url:'https://rekor.sigstore.dev'+path,
   headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.deepEqual(trace.map(x=>x.effect),[effect(index,{hash:ownerHash}),effect(records,{entryUUIDs:ids.slice(0,10)}),
    effect(records,{entryUUIDs:ids.slice(10)}),effect(index,{hash:keyHash})]);
 assert.ok(trace.every(x=>canonical(x.point)===canonical(checkpoint)));
});
test('refuses stale, incomplete or unrelated issuer observations before reading the ledger',async()=>{
 for(const patch of [{human:false},{human:'true'},{active:false},{expiresAt:1},{issuedAt:9e12},
   {subject:'uor://other'},{head:{...head,logIndex:4}},{accountSha256:null},{checkpoint:{...checkpoint,treeSize:0}}]){
   const {read,trace}=sample({amend:g=>Object.assign(g,patch)});
   await refused(read(subject,head));
   assert.equal(trace.length,0);
 }
 const {read,trace}=sample();
 await refused(read('uor://uor.foundation',head));
 assert.equal(trace.length,0);
});
test('incomplete, stale and mismatched ledger receipts never start hydration',async()=>{
 for(const alter of [r=>r.receipt.complete=false,r=>r.receipt.requestSha256=sha('other'),
   r=>r.receipt.bodySha256='invalid',r=>r.receipt.checkpoint={...checkpoint,treeSize:1},r=>r.status=503]){
   const {read,trace}=sample({alter});
   await refused(read(subject,head));
   assert.equal(trace.length,1);
 }
});
test('rejects incomplete pages, duplicate entries, wrong roots and mismatched account evidence',async()=>{
 for(const entries of [a=>a.pop(),a=>a.push(a[0]),a=>a[0][ids[0]].logID=sha('other'),
   a=>a[0][ids[0]].logIndex=1,a=>a[0][ids[0]].logIndex=checkpoint.treeSize,
   a=>a[0][ids[0]].attestation.data=b64('{}')]){
   const {read,trace}=sample({entries});
   await refused(read(subject,head));
   assert.equal(trace.length,2);
 }
 const {read,trace}=sample({amend:g=>g.accountSha256=sha('unrelated')});
 await refused(read(subject,head));
 assert.equal(trace.length,3);
});
test('a key-only observation outside the complete owner set is independently retrieved and refused',async()=>{
 const {read,trace}=sample({keyIndex:[...ids,sha('unknown')]});
 await refused(read(subject,head));
 assert.equal(trace.length,5);
 assert.deepEqual(JSON.parse(trace[4].effect.body),{entryUUIDs:[sha('unknown')]});
});

// Reproduce the exact enrollment subset from the public checkout. The whole
// workspace differs from the deployed image. This checks fragment equality,
// not the provenance of the deployed workspace or the release signature.
test('enrollment wire operations are the checked-in 1.52 UOR model fragments',()=>{
 const read=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
 const copy=read('authority-enrollment');
 const checkWorkspace=(workspace,version)=>{
   assert.equal(copy.version,'1.52.0');
   assert.equal(workspace.version,version);
   const {accountHandle,accountKey}=workspace.graph.identityKeys;
   assert.deepEqual(copy.identityKeys,{accountHandle,accountKey});
   const source=workspace.runtime.services;
   const names=['ledger.find','ledger.retrieveEntries','key.accountHandle','key.accountKey','text.digest'];
   assert.deepEqual(copy.services,Object.fromEntries(names.map(name=>[name,source[name]])));
   const [limits,emit]=source['ledger.intoto'].output.$let[2].$when;
   const {apiVersion,kind,spec}=emit.$let[1];
   assert.deepEqual(copy['ledger.intoto'],{apiVersion,kind,payloadType:spec.content.envelope.payloadType,
     maxBytes:limits.$all[1].$atLeast[0]});
   const {rows,by}=source['account.latest'].output;
   const [predicate,,account]=rows.$map.select.$let[3].$when[0].$all;
   assert.deepEqual(copy['account.latest'],{predicateType:predicate.$equal[1],type:account.$equal[1],by});
 };
 checkWorkspace(read('workspace'),'1.52.0');
 if(process.env.PRISM_PUBLIC_MODEL_FILE){
   const bytes=readFileSync(process.env.PRISM_PUBLIC_MODEL_FILE);
   assert.equal(sha(bytes),'4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad');
   checkWorkspace(JSON.parse(bytes),'1.52.0');
 }
 if(process.env.PRISM_APPROVED_1521_BUNDLE){
   const image=readFileSync(process.env.PRISM_APPROVED_1521_BUNDLE);
   assert.equal(sha(image),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
   const bytes=Buffer.from(JSON.parse(image).assets['/artifacts/prism-workspace-source.json'].bodyText);
   assert.equal(sha(bytes),'601bf180734f1782635050ba0dedeaf07da0d7fff1276c07ebea88ba3b1af45b');
   checkWorkspace(JSON.parse(bytes),'1.52.1');
 }
});
