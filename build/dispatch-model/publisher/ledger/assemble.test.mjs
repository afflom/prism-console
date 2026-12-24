import assert from 'node:assert/strict';
import {test} from 'node:test';
import {offline,evidence} from '../foundation/verification/offline.mjs';
import {generateKeyPairSync,sign} from 'node:crypto';
import {fixture,rows} from '../../tests/ledger-activation.mjs';
import {assemble} from './assemble.mjs';
import {exposeGenesisFixture} from './genesis.test.mjs';

test('assembled translator routes real guest calls through active replay authority only',async t=>{
 const source=assemble();
 assert.equal(assemble(),source);
 assert.doesNotMatch(source,/activateGenesis|exposeGenesisFixture|uor:\/\/example/);
 const module=await import('data:text/javascript;base64,'+Buffer.from(exposeGenesisFixture(source)).toString('base64'));
 const replay=offline(t),host=module.publisherHost(null);
 const origin=host.ISSUER.discovery.issuer;
 async function post(path,body,env={}){
   const req=new Request(origin+path,{method:'POST',body:JSON.stringify(body),
     headers:{accept:'application/json','content-type':'application/json'}});
   const res=await host.serveEntry(req,env);
   return {status:res.status,data:await res.json()};
 }
 const who=(env,suffix='')=>post('/graphql'+suffix,{query:'{ whoAmI }'},env);
 const workspace=env=>post('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
   params:{name:'get_workspace',arguments:{}}},env);
 const down={status:503,data:{error:'PUBLISHER_DIRECTORY_UNAVAILABLE'}};
 const anonymous=async(env)=>{
   const reply=await who(env);
   assert.equal(reply.status,200,JSON.stringify(reply.data));
   assert.equal(reply.data.data.whoAmI.authenticated,false);
   assert.ok(!reply.data.errors?.length);
   const view=await workspace(env);
   assert.equal(view.status,200);
   assert.ok(!view.data.error&&!view.data.result.isError);
   const site=view.data.result.structuredContent;
   assert.equal(site.revision,evidence.parent.revision);
   assert.equal(site.channel,evidence.parent.channel);
   assert.equal(site.policyPinMatches,true);
 };
 const tools=await post('/mcp',{jsonrpc:'2.0',id:2,method:'tools/list'});
 assert.equal(tools.status,200);
 assert.ok(tools.data.result.tools.some(t=>t.name==='get_workspace'));
 assert.deepEqual(await who(),down);
 assert.deepEqual(await workspace(),down);
 assert.ok(replay.lookups()>=2);

 // Only the activation assets change. The measured WASM instance, signed
 // ledger replay and the actual serveEntry routing stay intact.
 const actual=host.activeKernel();
 assert.equal(host.observed(actual),true);
 const successor=host.activateGenesis(fixture(),0,actual);
 assert.equal(successor.compiled,actual.compiled);
 const before=replay.lookups();
 await anonymous();
 assert.ok(replay.lookups()>before+2,'expected independent guest replay reads');
 assert.deepEqual(await who({},'?candidate=test'),down);
 assert.deepEqual(await who({},'?bootstrap=1'),down);
 const {binding,type,publisher}=host.PRIVATE_DIRECTORY;
 assert.deepEqual(await who({[binding]:'invalid'}),down);
 const {issuedCertificates}=await host.resolveLedgerGenesis(successor,new URL('/mcp',origin));
 host.activateGenesis(fixture(),301000,successor);
 assert.deepEqual(await who(),down);
 assert.deepEqual(await workspace(),down);
 await anonymous({[binding]:JSON.stringify({type,publisher,issuedCertificates})});
});

test('only a matching disposable reviewer authenticates, without changing roleBindings',async t=>{
 offline(t);
 const module=await import('data:text/javascript;base64,'+Buffer.from(exposeGenesisFixture(assemble())).toString('base64'));
 const host=module.publisherHost(null),origin=host.ISSUER.discovery.issuer;
 const subject='uor://fixture-reviewer';
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const proof='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const authorization='Bearer '+proof+'.'+sign(null,Buffer.from(proof),privateKey).toString('base64url');
 const read=(headers={})=>host.serveEntry(new Request(origin+'/graphql',{method:'POST',
   headers:{'content-type':'application/json',...headers},body:JSON.stringify({query:'{ whoAmI }'})}),{});
 assert.equal((await read({authorization})).status,503);
 const base=host.activeKernel();
 const next=fixture(s=>{
   assert.deepEqual(s.roleBindings,[]);
   s.pureKappaGenesis.replayRoleBindings=rows(subject,publicKeyRaw);
 });
 const active=host.activateGenesis(next,0,base);
 const res=await read({authorization});
 assert.equal(res.status,200);
 const actor=(await res.json()).data.whoAmI;
 assert.equal(actor.authenticated,true);
 assert.equal(actor.uri,subject);
 assert.equal(actor.isMaintainer,true);
 assert.equal((await (await read()).json()).data.whoAmI.authenticated,false);
 host.activateGenesis(fixture(s=>{
   delete s.pureKappaGenesis.replayRoleBindings;
   s.roleBindings=rows(subject,publicKeyRaw);
 }),0,active);
 assert.equal((await read({authorization})).status,503);
});
