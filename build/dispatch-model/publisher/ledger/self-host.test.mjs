// Replay the signed 1.52 guest and public log without any network. Only
// the candidate activation and identities are synthetic, scoped to this test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {offline,evidence} from '../foundation/verification/offline.mjs';
import {fixture,rows,key} from '../../tests/ledger-activation.mjs';
import {disposableIssuer} from '../../tests/disposable-issuer.mjs';
import {assembleLedgerOnly} from './assemble.mjs';
import {exposeGenesisFixture} from './genesis.test.mjs';

function person(subject){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const raw=publicKey.export({format:'jwk'}).x;
 const message='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+message+'.'+sign(null,Buffer.from(message),privateKey).toString('base64url');
 return {subject,raw,authorization};
}
async function setup(t){
 const log=offline(t),source=assembleLedgerOnly();
 assert.equal(assembleLedgerOnly(),source);
 assert.doesNotMatch(source,/activateGenesis|exposeGenesisFixture/);
 const module=await import('data:text/javascript;base64,'+Buffer.from(exposeGenesisFixture(source)).toString('base64'));
 const host=module.publisherHost(null),origin=host.ISSUER.discovery.issuer;
 const reviewer=person('uor://fixture-reviewer'),former=person('uor://fixture-former');
 const {binding,type,publisher}=host.PRIVATE_DIRECTORY;
 const directory=JSON.stringify({type,publisher,issuedCertificates:[{certificate:{
   issuer:publisher,subject:former.subject,role:'maintainer',publicKey:{raw:former.raw},revoked:false
 }}]});
 assert.equal(host.readDirectory(directory).issuedCertificates.length,1);
 const conflicting={[binding]:directory};
 const poison=t.mock.fn(()=>{throw Error('Unexpected directory read')});
 const poisoned=env=>Object.defineProperty(env,binding,{get:poison});
 t.after(()=>assert.equal(poison.mock.callCount(),0));
 const activate=(age=0)=>{
   const current=host.activeKernel();
   assert.ok(host.observed(current));
   const next=fixture(s=>{
     assert.deepEqual(s.roleBindings,[]);
     s.pureKappaGenesis.replayRoleBindings=rows(reviewer.subject,reviewer.raw);
   });
   assert.equal(host.activateGenesis(next,age,current).compiled,current.compiled);
 };
 return {source,host,origin,log,reviewer,former,conflicting,poisoned,activate};
}

test('ledger-only GraphQL and MCP ignore conflicting environment authority and require fresh replay',async t=>{
 const {source,host,origin,log,reviewer,former,conflicting,poisoned,activate}=await setup(t);
 const poison=poisoned({});
 async function post(path,body,person,env){
   const res=await host.serveEntry(new Request(origin+path,{method:'POST',
     headers:{'content-type':'application/json',accept:'application/json',authorization:person.authorization},
     body:JSON.stringify(body)}),env);
   return {status:res.status,data:await res.json()};
 }
 const who=(actor,env)=>post('/graphql',{query:'{ whoAmI }'},actor,env);
 const tool=(actor,env,name,args={})=>post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
   params:{name,arguments:args}},actor,env);
 const down={status:503,data:{error:'PUBLISHER_DIRECTORY_UNAVAILABLE'}};
 // Exercise the production module export unchanged before the fixture path.
 const raw=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 for(const env of [poison,conflicting]){
   const response=await raw.default.fetch(new Request(origin+'/graphql',{method:'POST',
     headers:{'content-type':'application/json',authorization:former.authorization},
     body:JSON.stringify({query:'{ whoAmI }'})}),env);
   assert.equal(response.status,down.status);
   assert.deepEqual(await response.json(),down.data);
 }
 // The released activation is authentic but carries no authorized replay seed.
 assert.deepEqual(await who(former,poison),down);
 assert.deepEqual(await who(former,conflicting),down);
 assert.deepEqual(await tool(former,conflicting,'get_workspace'),down);
 const reads=log.lookups();
 activate();
 for(const env of [undefined,poison,conflicting]){
   const reply=await who(reviewer,env);
   assert.equal(reply.status,200);
   const actor=reply.data.data.whoAmI;
   assert.equal(actor.authenticated,true);
   assert.equal(actor.uri,reviewer.subject);
   assert.equal(actor.isMaintainer,true);
   const other=await who(former,env);
   assert.equal(other.status,200);
   assert.equal(other.data.data.whoAmI.authenticated,false);
   assert.equal(other.data.data.whoAmI.isMaintainer,false);
 }
 const call=async(name,args)=>{
   const reply=await tool(reviewer,conflicting,name,args);
   assert.equal(reply.status,200);
   assert.ok(!reply.data.error&&!reply.data.result.isError);
   return reply.data.result.structuredContent;
 };
 assert.equal((await call('who_am_i')).uri,reviewer.subject);
 const site=await call('get_workspace');
 assert.equal(site.channel,'stable');
 assert.equal(site.revision,evidence.parent.revision);
 assert.equal(site.policyPinMatches,true);
 const operations=JSON.parse(readFileSync(new URL('../../models/ledger-transition-delta.json',import.meta.url)));
 const delta=await call('prism_prepare_release_delta',{operations,parentRevision:site.revision,
   summary:'Model conditional grant ledger transitions',stagedArtifacts:[]});
 assert.equal(delta.prepared,true);
 assert.equal(delta.admissionPassed,true);
 assert.deepEqual(delta.contradictions,[]);
 assert.equal(delta.statement.predicate.parentRevision,site.revision);
 assert.deepEqual(delta.statement.predicate.operations,operations);
 assert.ok(log.lookups()>reads);
 activate(301000);
 assert.deepEqual(await who(former,conflicting),down);
 assert.deepEqual(await who(reviewer,poison),down);
 assert.deepEqual(await tool(former,conflicting,'get_workspace'),down);
});

test('an issuer consent request cannot substitute a directory for the active ledger',async t=>{
 const {host,conflicting,poisoned,activate}=await setup(t);
 const {binding,publisher,discovery,exchange}=host.ISSUER;
 const {model,keys}=await disposableIssuer();
 const {clients}=model.openid;
 const transaction=t.mock.fn(()=>assert.fail('Unexpected grant transaction'));
 const issuer={[binding]:{publisher,clients,keys,storage:{transaction}}};
 const poison=poisoned({...issuer}),conflict={...issuer,...conflicting};
 const {client_id,redirect_uri}=clients[0];
 const url=new URL(discovery.authorization_endpoint);
 url.search=new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:'openid',
   code_challenge_method:'S256',code_challenge:key(8)});
 const get=env=>host.serveEntry(new Request(url),env);
 const unavailable=async env=>{
   const reply=await get(env);
   assert.equal(reply.status,exchange.request.unavailableStatus);
   assert.equal((await reply.json()).error,exchange.request.unavailableError);
 };
 await unavailable(poison);
 await unavailable(conflict);
 activate();
 for(const env of [issuer,poison,conflict]){
   const reply=await get(env);
   assert.equal(reply.status,200);
   assert.ok((await reply.text()).includes(client_id));
 }
 activate(301000);
 await unavailable(conflict);
 assert.equal(transaction.mock.callCount(),0);
});
