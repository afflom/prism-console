import assert from 'node:assert/strict';
import {test} from 'node:test';
import {offline} from '../foundation/verification/offline.mjs';
import {disposableIssuer} from '../../tests/disposable-issuer.mjs';
import {fixture,key} from '../../tests/ledger-activation.mjs';
import {assemble} from './assemble.mjs';
import {exposeGenesisFixture} from './genesis.test.mjs';

test('OIDC reads verified activation anonymously and never elevates the caller',async t=>{
 offline(t);
 const source=exposeGenesisFixture(assemble());
 const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const host=module.publisherHost(null);
 const {publisher,binding,discovery:d,exchange,grants}=host.ISSUER;
 const {model,keys}=await disposableIssuer();
 const {clients}=model.openid;
 const transaction=t.mock.fn(()=>assert.fail('read-only identity checks must not use a grant'));
 const issuer={publisher,clients,keys,storage:{transaction}};
 const env={[binding]:issuer};
 const authorize=new URL(d.authorization_endpoint);
 const {client_id,redirect_uri}=clients[0];
 authorize.search=new URLSearchParams({client_id,redirect_uri,response_type:'code',
   scope:'openid',code_challenge_method:'S256',code_challenge:key(8)});
 const get=(url,bindings,headers={})=>host.serveEntry(new Request(url,{headers}),bindings);
 const unavailable=async response=>{
   assert.equal(response.status,exchange.request.unavailableStatus);
   assert.equal((await response.json()).error,exchange.request.unavailableError);
 };
 // No issuer supplied by request headers. The actual signed 1.52 activation
 // also lacks reviewer authority even with an otherwise valid issuer.
 await unavailable(await get(authorize,{},{[binding]:'spoof'}));
 await unavailable(await get(authorize,env));
 const actual=host.activeKernel();
 assert.ok(host.observed(actual));
 const successor=host.activateGenesis(fixture(),0,actual);
 assert.equal(successor.compiled,actual.compiled);
 await unavailable(await get(authorize,{}));
 await unavailable(await get(authorize,{[binding]:{...issuer,publisher:'uor://example'}}));
 await unavailable(await get(authorize,{...env,[host.PRIVATE_DIRECTORY.binding]:'invalid'}));

 // Observe the requests read by the original guest, without changing their
 // contents. A userinfo bearer is never a credential for public replay.
 const reads=[],text=Request.prototype.text;
 t.mock.method(Request.prototype,'text',function(...args){
   if(this.url===new URL(grants.resource,d.issuer).href)reads.push(this.headers.has('authorization'));
   return text.apply(this,args);
 });
 const metadata=await get(new URL(grants.routes.metadata,d.issuer),env);
 assert.equal(metadata.status,200);
 assert.deepEqual(await metadata.json(),d);
 const consent=await get(authorize,env);
 assert.equal(consent.status,200);
 const html=await consent.text();
 assert.ok(html.includes(client_id)&&html.includes(redirect_uri));
 assert.ok(!html.includes(key(7))&&!html.includes('uor://example'));
 const before=reads.length;
 const info=await get(d.userinfo_endpoint,env,{authorization:'Bearer invalid.identity.fixture'});
 assert.equal(info.status,401);
 assert.equal((await info.json()).error,'invalid_token');
 assert.ok(reads.length>before);
 assert.ok(reads.every(present=>!present));
 const me=await host.serveEntry(new Request(new URL('/graphql',d.issuer),{
   method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'{ whoAmI }'})
 }),env);
 assert.equal(me.status,200);
 const {data:{whoAmI}}=await me.json();
 assert.equal(whoAmI.authenticated,false);
 assert.equal(whoAmI.isMaintainer,false);
 host.activateGenesis(fixture(),301000,successor);
 await unavailable(await get(authorize,env));
 assert.equal(transaction.mock.callCount(),0);
});
