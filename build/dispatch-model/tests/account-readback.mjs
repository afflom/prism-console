// Exercise the emitted read-only account observer with a verifier-owned transport.
// The isolated Chromium run tests the complete UI and kernel separately.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const config=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const code=fs.readFileSync('src/account-journey.js','utf8').trim();
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(code));
const plans=config.userJourneys.filter(j=>j.execution?.type==='account.readback.v1');
assert.equal(plans.length,2);
const canon=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const handle='readback-probe',owner='uor://'+handle,publicKeyRaw='test-holder',bio='a';
async function run(index,alter=()=>{}){
 const state={custody:{publicKeyRaw},issuance:{certificate:{subject:owner}}};
 const calls=[],writes=[],records=new Map();
 const profile={visibility:'private',bio},principal={handle,subject:owner,publicKeyRaw};
 const account={...principal,profile},projection={...principal,...profile,uri:owner+'/profile'};
 const result={found:true,...principal,account};
 const sample={state,plan:structuredClone(plans[index]),projection,
   owner:{authenticated:true,uri:owner,publicKeyRaw},first:result,second:structuredClone(result),
   availability:{valid:true,available:false,handle,canonicalUri:owner,code:'HANDLE_ALREADY_CLAIMED'},
   status:403,anon:{jsonrpc:'2.0',id:31,error:{code:-32003,message:'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: user profile is private'}}};
 const launch=()=>vm.runInNewContext(code+'\n;({recordAccountAction,observeAccount})',{
   state,crypto:{randomUUID},config,AbortSignal,UOR_TE:new TextEncoder(),canonJsonStr:canon,releaseDigest:digest,
   sameRecord:(a,b)=>canon(a)===canon(b),
   sessionStorage:{getItem:k=>records.get(k),setItem:(k,v)=>{records.set(k,v);writes.push(k)},removeItem:k=>records.delete(k)},
   gql:async(q,args,opts)=>{
     calls.push([q,args,opts]);
     if(sample.switchAt===calls.length)state.custody.publicKeyRaw='other';
     if(q==='{ whoAmI }')return {whoAmI:sample.owner};
     if(q==='{ userAccount }')return {userAccount:calls.length===1?sample.first:sample.second};
     if(q.includes('checkHandleAvailability'))return {checkHandleAvailability:sample.availability};
     if(q.includes('resolveResource'))return {resolveResource:sample.projection};
     throw Error('unexpected');
   },
   fetch:async(url,options)=>{calls.push([url,options]);return {status:sample.status,json:async()=>sample.anon}}
 });
 const page=launch();
 const kind=sample.plan.execution.receipt;
 page.recordAccountAction(kind,{enrolled:true,updated:true,account,...principal,rekorUuid:'a'.repeat(80),rekorLogIndex:4456000002});
 const slot='prism.testnet.account.v1.'+kind;
 sample.marker=JSON.parse(records.get(slot));alter(sample);
 records.set(slot,JSON.stringify(sample.marker));
 const row=await (sample.same?page:launch()).observeAccount(sample.plan);
 assert.deepEqual(writes,[slot]);
 for(const [query,options,auth]of calls){
   if(query==='/mcp'){
     assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
     assert.deepEqual(Object.keys(options.headers).sort(),['accept','content-type']);
     const req=JSON.parse(options.body);
     assert.deepEqual(req,{jsonrpc:'2.0',id:31,method:'tools/call',params:{name:'execute_graphql',arguments:{
       query:'query($u:String!){resolveResource(uri:$u)}',variables:{u:owner+'/profile'}}}});
   }else{
     assert.ok(query.startsWith('query(')||['{ whoAmI }','{ userAccount }'].includes(query));
     if(!query.includes('checkHandleAvailability'))assert.equal(auth.requireAuth,true);
   }
 }
 for(const value of [owner,handle,publicKeyRaw])assert.ok(!JSON.stringify(row).includes(value));
 return [row?.pass,calls.length];
}
let faults=0;
for(const index of [0,1]){
 assert.deepEqual(await run(index),[true,index?3:4]);
 const cases=[
   [0,x=>x.same=true],[0,x=>x.marker.identity='other'],[0,x=>x.marker.version='stale'],[0,x=>x.state.sessionLocked=true],
   [0,x=>x.plan.execution.checks.pop()],[1,x=>x.first.found=false],[1,x=>x.first.account.revoked=true],
   [1,x=>x.first.publicKeyRaw='unrelated'],[1,x=>x.switchAt=1],[2,x=>x.switchAt=2],
   ...index?[[1,x=>x.marker.snapshot='other'],[2,x=>x.projection.bio='changed'],[2,x=>x.projection.visibility='everyone'],
     [3,x=>x.anon.result={profile:x.projection}],[3,x=>x.anon.error.message='Access unavailable'],
     [3,x=>x.anon.id++],[3,x=>x.status=200],[3,x=>x.status=503]]:
     [[2,x=>x.availability.code='OVERLOADED'],[2,x=>x.availability.available=true],[2,x=>x.availability.canonicalUri='elsewhere'],
       [3,x=>x.second.account.publicKeyRaw='other'],[4,x=>x.owner.authenticated=false],[4,x=>x.owner.uri='other']]
 ];
 for(const [expected,alter]of cases){
   const [passed,n]=await run(index,alter);
   assert.notEqual(passed,true,String(alter));
   assert.equal(n,expected,String(alter));faults++;
 }
}
console.log('Account readback stopped on '+faults+' invalid session, ledger, projection and visibility states.');
