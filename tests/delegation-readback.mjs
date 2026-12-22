import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const code=fs.readFileSync('src/delegation-journey.js','utf8').trim();
assert.ok(bundle.assets['/manager-app.js'].bodyText.includes(code));
const [identity,assistant]=ui.userJourneys.filter(j=>j.execution?.type==='delegation.readback.v1');
const policy=ui.interactionFlows.testTemporaryAssistant.steps[1].args[0];
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const profile={subject:'uor://test',publicKeyRaw:'test-key'},issuer='https://accounts.google.com';
const contact={issuer,email:'same@example.test',verified:false,kind:'contact'};
const selected={issuer,email:contact.email,verified:true,subject:'first'};
const sibling={...selected,subject:'second'};
const json=x=>JSON.parse(JSON.stringify(x));
const token='test-proof';
function fixture(){
 const account={...profile,agents:[],linkedIdentities:[contact,selected,sibling]};
 const f={owner:'test-owner',account,edits:0,calls:0,input:{value:token},expires:600};
 const state={issuance:{certificate:{subject:profile.subject}},custody:{publicKeyRaw:profile.publicKeyRaw}};
 const env={
   state,crypto:webcrypto,UOR_TE:new TextEncoder(),AbortSignal,b64u:b=>Buffer.from(b).toString('base64url'),
   privateIdentity:()=>f.owner,requireMatch:(ok,msg)=>assert.ok(ok,msg),sameRecord:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
   el:()=>f.input,pushNotification:()=>{},accountMarker:digest,decodeJwtPayloadUnsafe:()=>({exp:Date.now()/1000+f.expires}),
   gql:async q=>{
     assert.equal(q,'{ userAccount }');
     return {userAccount:{found:true,account:json(account)}};
   },
   commitAccountUpdate:async patch=>{
     f.edits++;
     if(f.rejectAt===f.edits)throw Error('Rejected update');
     Object.assign(account,json(patch));
     if(f.loseSibling)account.linkedIdentities=[];
     return {account:json(account),updated:true};
   },
   fetch:async(path,request)=>{
     assert.equal(path,'/mcp');assert.equal(request.cache,'no-store');assert.equal(request.redirect,'error');
     assert.equal(request.credentials,'omit');assert.match(request.headers.authorization,/^Bearer /);
     const {id,params}=JSON.parse(request.body),{query}=params.arguments;
     assert.equal(params.name,'execute_graphql');assert.ok(!query.includes('mutation'));
     if(++f.calls===f.networkFailure)throw Error('Offline');
     const agent=account.agents[0];
     const status=f.overrides?.[f.calls]??(agent?(agent.revoked?401:query.includes('namespacePrisms')?403:200):account.linkedIdentities.some(x=>x.subject==='first')?200:401);
     const result={structuredContent:{data:{
       whoAmI:{uri:f.wrongActor?'other':profile.subject+(agent?'/agents/'+agent.agentAlias:''),authenticated:true},
       userAgents:{agents:f.hideAgents?[]:account.agents}}}};
     const error={code:status===403?-32003:-32001};
     return {status,json:async()=>({jsonrpc:'2.0',id:f.wrongId?'other':id,...status===200?{result}:{error}})};
   }
 };
 const api=vm.runInNewContext(code+'\n;({observeDelegation,testTemporaryAssistant,markContact,markLinked,unlinkOidcIdentity})',env);
 f.assistant=()=>api.testTemporaryAssistant(policy);
 f.check=journey=>api.observeDelegation(journey);
 f.unlink=async()=>{
   if(!f.noContact)api.markContact({account:{linkedIdentities:[contact]},onboardingProgress:{identitiesLinked:false}},issuer,contact.email);
   api.markLinked({account,onboardingProgress:{identitiesLinked:true}},selected,token);
   await api.unlinkOidcIdentity(selected,'field');
 };
 return f;
}
const correct=fixture();
await correct.unlink();assert.equal(correct.input.value,'');assert.deepEqual(correct.account.linkedIdentities,[contact,sibling]);
assert.equal((await correct.check(identity)).pass,true);
await correct.assistant();assert.equal((await correct.check(assistant)).pass,true);
assert.deepEqual(correct.account.linkedIdentities,[contact,sibling]);
assert.ok(correct.account.agents[0].revoked);
let rejected=0;
for(const mode of [{noContact:true},{wrongActor:true},{wrongId:true},{expires:-1},{input:{value:'unrelated'}},
 {networkFailure:1},{networkFailure:2},{overrides:{1:401}},{overrides:{2:200}},{overrides:{2:403}}]){
 const f=Object.assign(fixture(),mode);
 await f.unlink();assert.notEqual((await f.check(identity))?.pass,true);
 assert.deepEqual(f.account.linkedIdentities,[contact,sibling]);rejected++;
}
for(const change of [f=>f.account.linkedIdentities.push(selected),f=>f.loseSibling=true,f=>f.owner=null]){
 const f=fixture();change(f);await assert.rejects(f.unlink());assert.notEqual((await f.check(identity))?.pass,true);rejected++;
}
for(const mode of [{wrongId:true},{wrongActor:true},{hideAgents:true},{networkFailure:1},{networkFailure:2},{networkFailure:3},
 {rejectAt:1},{rejectAt:2},{overrides:{1:401}},{overrides:{2:200}},{overrides:{2:401}},{overrides:{3:200}},{overrides:{3:403}}]){
 const f=Object.assign(fixture(),mode);
 await assert.rejects(f.assistant(),mode.rejectAt===2?/Revocation unconfirmed/:/incomplete/);
 if(mode.rejectAt!==2)assert.ok(!f.account.agents.some(a=>!a.revoked));
 assert.notEqual((await f.check(assistant))?.pass,true);rejected++;
}
for(const change of [f=>f.owner='changed',f=>f.account.publicKeyRaw='other',f=>f.account.revoked=true]){
 const f=fixture();await f.unlink();await f.assistant();change(f);
 for(const journey of [identity,assistant]){assert.notEqual((await f.check(journey))?.pass,true);rejected++}
}
console.log('Delegation checks rejected '+rejected+' invalid sessions, proofs and acknowledgments.');
