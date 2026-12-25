// node publisher/ledger/active/issuer.test.mjs BUILD
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {layoutDigest} from '../../foundation/partitions.mjs';
import {initialize} from '../../foundation/storage.mjs';
import {origin,sha} from '../account-bootstrap-test-log.mjs';
import {loggedRelease,consentBrowser} from './participant.test.mjs';
import {openIssuer} from './issuer.mjs';

test('unchanged 1.52.1 issuer shares one commissioned transaction store across independent hosts',async t=>{
 const build=process.argv[2];
 assert.ok(build&&process.argv.length===3,'Expected a verified build directory');
 assert.equal(loggedRelease(t,build),234);
 const raw=readFileSync(join(build,'independent-review/final-bundle.json'));
 assert.equal(sha(raw),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
 const {assets}=JSON.parse(raw);
 const translatorBytes=Buffer.from(assets['/artifacts/edge-translator-shim.js'].bodyText);
 assert.equal(sha(translatorBytes),'8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1');
 const {publisherHost}=await import('data:text/javascript;base64,'+translatorBytes.toString('base64'));
 const {ISSUER,PRIVATE_DIRECTORY}=publisherHost(null);
 const {publisher,type}=PRIVATE_DIRECTORY;
 const {authorityKappa}=JSON.parse(assets['/uor-signature.json'].bodyText).certificate;
 const root=mkdtempSync(join(tmpdir(),'prism-issuer-'));
 const opened=[];
 const stop=async()=>{for(const host of opened.splice(0))await host.close()};
 t.after(async()=>{try{await stop()}finally{rmSync(root,{recursive:true,force:true})}});
 const databasePath=join(root,'issuer.sqlite'),databaseId=initialize({databasePath});
 const databases=[{databasePath,databaseId}],layout={databases,pin:layoutDigest(ISSUER,databases)};
 const subject='uor://fixture-reviewer';
 let first,second,approved=true;
 const {publicKeyRaw,approve}=await consentBrowser(t,()=>first);
 // Only the isolated fixture controls the synthetic appointment and lease.
 function projection(sequence,revoked){
  const doc={type,publisher,issuedCertificates:[{certificate:{
   issuer:publisher,subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked
  }}]};
  const head={publisher,authorityKappa,grantContinuity:'prior-authorizations-excluded',
   bindingHead:'blake3:'+sha('fixture'),revision:sha('fixture'),logIndex:1,directorySha256:sha(JSON.stringify(doc)),
   receipt:{databaseId:sha('fixture-ledger'),sequence,digest:sha(String(sequence))}};
  return {doc,head};
 }
 const original=projection(1,false);
 let snapshot=original;
 const readDirectory={current:()=>snapshot.head,readDirectory:()=>snapshot.doc};
 const options={layout,translatorBytes,readDirectory,isCurrent:()=>approved};
 const start=async()=>{
  const service=await openIssuer(options);
  opened.push(service);
  assert.equal(service.origin,origin);
  return service;
 };
 await assert.rejects(openIssuer({...options,translatorBytes:Buffer.concat([translatorBytes,Buffer.from(' ')])}));
 await assert.rejects(openIssuer({...options,layout:{...layout,pin:'0'.repeat(64)}}));
 await assert.rejects(openIssuer({...options,isCurrent:()=>false}));
 await assert.rejects(openIssuer({...options,readDirectory:{...readDirectory,readDirectory:()=>({})}}));
 first=await start();
 second=await start();
 const get=path=>first.fetch(new Request(origin+path));
 assert.equal((await first.fetch(new Request('https://example.invalid/mcp'))).status,403);
 assert.equal((await first.fetch(new Request(origin+'/mcp',{headers:{host:'example.invalid'}}))).status,403);
 assert.equal((await (await get('/mcp-manifest.json')).json()).version,'1.52.1');
 const routes=ISSUER.grants.routes;
 assert.equal((await (await get(routes.metadata)).json()).issuer,origin);
 assert.ok(Array.isArray((await (await get(routes.keys)).json()).keys));
 assert.equal((await get(routes.identity+'authorize')).status,503);
 const consent=await approve();
 const {client_id,redirect_uris:[redirect_uri]}=JSON.parse(readFileSync(new URL('../../cloudflare/verification/oauth-client-test.json',import.meta.url)));
 const resource=origin+ISSUER.grants.resource;
 const issue=async(host,fields)=>{
  const response=await host.fetch(new Request(origin+ISSUER.grants.endpoint,{method:'POST',
   headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
   body:new URLSearchParams({client_id,resource,...fields})}));
  return {status:response.status,data:await response.json()};
 };
 const once=async op=>{
  const replies=await Promise.all([op(first),op(second)]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,400]);
  return replies.find(r=>r.status===200).data;
 };
 const call=(host,access,name='who_am_i')=>host.fetch(new Request(resource,{method:'POST',
  headers:{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+access},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}})}));
 async function tool(...args){
  const response=await call(...args);
  assert.equal(response.status,200);
  const {result}=await response.json();
  assert.ok(result?.structuredContent&&!result.isError);
  return result.structuredContent;
 }
 const redeem=host=>issue(host,{redirect_uri,grant_type:'authorization_code',...consent});
 const grant=await once(redeem);
 assert.equal((await tool(second,grant.access_token)).uri,subject);
 await stop();
 first=await start();
 second=await start();
 assert.equal((await redeem(first)).status,400);
 const rotate=host=>issue(host,{grant_type:'refresh_token',refresh_token:grant.refresh_token});
 const current=await once(rotate);
 await stop();
 first=await start();
 assert.equal((await rotate(first)).status,400);
 assert.equal((await call(first,grant.access_token)).status,401);
 assert.equal((await tool(first,current.access_token)).isMaintainer,true);
 const workspace=await tool(first,current.access_token,'get_workspace');
 assert.equal(workspace.version,'1.52.1');
 assert.equal(workspace.channel,'stable');
 assert.equal(workspace.policyPinMatches,true);
 snapshot=projection(2,true);
 assert.equal((await tool(first,current.access_token)).isMaintainer,false);
 approved=false;
 assert.equal((await call(first,current.access_token)).status,503);
 approved=true;
 assert.equal((await call(first,current.access_token)).status,503);
 await stop();
 snapshot=original;
 await assert.rejects(openIssuer(options));
 snapshot=projection(2,true);
 first=await start();
 assert.equal((await tool(first,current.access_token)).isMaintainer,false);
});
