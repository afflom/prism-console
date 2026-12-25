import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {offline,evidence,client_id,redirect_uri} from '../foundation/verification/offline.mjs';
import {initialize} from '../foundation/storage.mjs';
import {openPartitions,layoutDigest} from '../foundation/partitions.mjs';
import {fixture,rows} from '../../tests/ledger-activation.mjs';
import {assemble} from './assemble.mjs';
import {exposeGenesisFixture} from './genesis.test.mjs';

test('ledger-backed OAuth survives restart and rotates once through the assembled translator',async t=>{
 offline(t);
 const subject='uor://fixture-reviewer';
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const source=exposeGenesisFixture(assemble());
 const next=fixture(s=>{
   assert.deepEqual(s.roleBindings,[]);
   s.pureKappaGenesis.replayRoleBindings=rows(subject,publicKeyRaw);
 });
 const directory=mkdtempSync(join(tmpdir(),'prism-ledger-oauth-'));
 let host,db,generation=0;
 t.after(async()=>{try{await db?.close()}finally{rmSync(directory,{recursive:true,force:true})}});
 const databases=[0,1].map(i=>{
   const databasePath=join(directory,i+'.sqlite');
   return {databasePath,databaseId:initialize({databasePath})};
 });
 const load=async()=>{
   // A fresh module namespace drops all kernel and module state on restart.
   const bytes=Buffer.from(source+'\n// restart '+generation++).toString('base64');
   return (await import('data:text/javascript;base64,'+bytes)).publisherHost(null);
 };
 host=await load();
 const issuer=host.ISSUER,origin=issuer.discovery.issuer,resource=origin+'/mcp';
 const pin=layoutDigest(issuer,databases);
 const service={fetch:request=>host.serveEntry(request,{
   [issuer.binding]:{publisher:issuer.publisher,storage:db.storage}
 })};
 const start=async()=>{
   db=await openPartitions({issuer:host.ISSUER,databases,pin});
   const initial=await service.fetch(new Request(origin+'/graphql',{method:'POST',
     headers:{'content-type':'application/json'},body:JSON.stringify({query:'{ whoAmI }'})}));
   assert.equal(initial.status,503);
   const base=host.activeKernel();
   assert.equal(host.observed(base),true);
   assert.equal(host.activateGenesis(next,0,base).compiled,base.compiled);
 };
 const restart=async()=>{await db.close();host=await load();await start()};
 await start();
 const json=async(path,body,token)=>{
   const response=await service.fetch(new Request(origin+path,{method:'POST',headers:{
     'content-type':'application/json',accept:'application/json',authorization:'Bearer '+token
   },body:JSON.stringify(body)}));
   const text=await response.text();
   return {status:response.status,data:response.status===200?JSON.parse(text):null};
 };
 const call=(token,name,args={})=>json('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},token);
 const tool=async(...args)=>{
   const {status,data}=await call(...args);
   assert.equal(status,200);
   assert.equal(data.id,1);
   assert.ok(data.result?.structuredContent&&!data.result.isError,'Tool unavailable: '+args[1]);
   return data.result.structuredContent;
 };
 const signed=(prefix,claims)=>{
   const encoded=Buffer.from(JSON.stringify(claims)).toString('base64url');
   return prefix+encoded+'.'+sign(null,Buffer.from('uor1.'+encoded),privateKey).toString('base64url');
 };
 const iat=Math.floor(Date.now()/1000);
 const proof=signed('uor1.',{aud:resource,publicKeyRaw,iat});
 const enrolled=await json('/graphql',{query:'{ whoAmI }'},proof);
 assert.equal(enrolled.status,200);
 assert.equal(enrolled.data.data.whoAmI.uri,subject);
 assert.equal(enrolled.data.data.whoAmI.isMaintainer,true);

 const scope='uor:read uor:mutate uor:publish uor:admin';
 const verifier=randomBytes(45).toString('base64url');
 const code_challenge=createHash('sha256').update(verifier).digest('base64url');
 const consent=redirect_uri=>service.fetch(new Request(origin+'/oauth/authorize?'+new URLSearchParams({
   client_id,redirect_uri,response_type:'code',scope,resource,code_challenge,
   code_challenge_method:'S256',state:randomBytes(24).toString('hex')
 }),{headers:{accept:'text/html'}}));
 const page=await consent(redirect_uri);
 assert.equal(page.status,200);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.ok((await page.text()).includes('Authorize access'));
 assert.equal((await consent('https://example.invalid/callback')).status,400);

 // Simulate browser approval with a disposable enrolled key.
 const code=signed('uor_code1.',{client_id,redirect_uri,scope,publicKeyRaw,sub:subject,
   iat,exp:iat+86400,refresh_exp:iat+2592000,jti:randomBytes(16).toString('hex'),
   aud:resource,pkce_s256:code_challenge});
 const token=async(fields)=>{
   const response=await service.fetch(new Request(origin+'/oauth/token',{method:'POST',
     headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
     body:new URLSearchParams({client_id,resource,...fields})}));
   return {status:response.status,data:await response.json()};
 };
 const redeem=()=>token({redirect_uri,grant_type:'authorization_code',code,code_verifier:verifier});
 const redemptions=await Promise.all([redeem(),redeem()]);
 assert.deepEqual(redemptions.map(r=>r.status).sort(),[200,400]);
 const first=redemptions.find(r=>r.status===200);
 await restart();
 assert.equal((await redeem()).status,400);
 const identity=await tool(first.data.access_token,'who_am_i');
 assert.equal(identity.uri,subject);
 assert.equal(identity.isMaintainer,true);
 const refresh=()=>token({grant_type:'refresh_token',refresh_token:first.data.refresh_token});
 const rotations=await Promise.all([refresh(),refresh()]);
 assert.deepEqual(rotations.map(x=>x.status).sort(),[200,400]);
 const current=rotations.find(x=>x.status===200).data.access_token;
 await restart();
 assert.equal((await refresh()).status,400);
 assert.equal((await call(first.data.access_token,'who_am_i')).status,401);
 assert.equal((await tool(current,'who_am_i')).uri,subject);
 const workspace=await tool(current,'get_workspace');
 for(const [field,value] of Object.entries({...evidence.parent,version:next.head.predicate.version}))assert.equal(workspace[field],value,field);
 assert.equal(workspace.version,'1.52.1');
 assert.equal(workspace.channel,'stable');
 assert.equal(workspace.policyPinMatches,true);
 assert.equal(JSON.stringify(workspace).includes(publicKeyRaw),false);

 // The session survives storage reopen. Its earlier role must not carry
 // across a change in approved reviewers.
 host.activateGenesis(fixture(),0,host.activeKernel());
 const after=await json("/graphql",{query:"{ whoAmI }"},proof),session=await call(current,"who_am_i");
 assert.equal(after.status,200);
 assert.equal(after.data.data.whoAmI.isMaintainer,false);
 assert.equal(session.status,200);
 assert.equal(session.data.result.structuredContent.isMaintainer,false);
});
