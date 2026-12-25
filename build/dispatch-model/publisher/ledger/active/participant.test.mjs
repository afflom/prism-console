// node publisher/ledger/active/participant.test.mjs BUILD
// No deployment or external requests. Local consent in a disposable browser,
// throwaway signed public release fixture and a persistent private test writer.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {initialize} from '../../foundation/storage.mjs';
import {layoutDigest,openPartitions} from '../../foundation/partitions.mjs';
import {testLog,origin,sha,decode} from '../account-bootstrap-test-log.mjs';
import {assembleRuntime} from './runtime.mjs';

const client=readFileSync(new URL('../../cloudflare/verification/oauth-client-test.json',import.meta.url));
assert.equal(sha(client),'091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd');
const {client_id,redirect_uris:[redirect_uri]}=JSON.parse(client),resource=origin+'/mcp';
export function loggedRelease(t,build){
 const bytes=readFileSync(join(build,'edge-kernel-rekor-statement.json'));
 assert.equal(sha(bytes),'6497bd6005dae1a9f508d68d1d301ed83c32b4405cc6b502aefe64fb709646b0');
 const pkg=JSON.parse(bytes),log=testLog(t,pkg);
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const keyid=publicKey.export({format:'jwk'}).x;
 const pem=Buffer.from(publicKey.export({format:'pem',type:'spki'})).toString('base64');
 log.allow(keyid);
 for(const entry of [...pkg.chunkStatements,pkg]){
  const {payloadType,payloadBase64,paeBase64}=entry;
  const sig=sign(null,decode(paeBase64),privateKey).toString('base64');
  const envelope={payloadType,payload:Buffer.from(payloadBase64).toString('base64'),signatures:[{keyid,publicKey:pem,sig}]};
  const content={envelope,hash:{algorithm:'sha256',value:sha(JSON.stringify(envelope))},
   payloadHash:{algorithm:'sha256',value:sha(decode(payloadBase64))}};
  log.state.allowFiles=true;
  log.state.allowHead=entry===pkg;
  log.put({kind:'intoto',apiVersion:'0.0.2',spec:{content}});
 }
 const offline=globalThis.fetch;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const req=new Request(input,options);
  if(req.url===client_id&&req.method==='GET')return Response.json(JSON.parse(client));
  return offline(req);
 });
 return log.writes.length;
}

export async function consentBrowser(t,getService){
 const browser=await chromium.launch({args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
 const page=await ctx.newPage();
 page.setDefaultTimeout(9000);
 const receive=new URL(redirect_uri);
 let callback,unexpected=0;
 t.after(()=>assert.equal(unexpected,0));
 await ctx.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.href===origin+'/fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
  if(url.origin===receive.origin&&url.pathname===receive.pathname&&request.method()==='GET'){
   callback=url.searchParams;
   return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Callback</title>'});
  }
  if(url.origin===origin&&((request.method()==='GET'&&url.pathname==='/oauth/authorize')||
    (request.method()==='POST'&&url.pathname==='/graphql'&&request.postDataJSON().query.includes('whoAmI')))){
   const reply=await getService().fetch(new Request(url,{method:request.method(),headers:request.headers(),body:request.postData()}));
   return route.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:await reply.text()});
  }
  unexpected++;
  return route.abort();
 });
 await page.goto(origin+'/fixture');
 const publicKeyRaw=await page.evaluate(async()=>{
  const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
  const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
  await new Promise((resolve,reject)=>{
   const open=indexedDB.open('uor-identity-custody-v1',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('keys');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
    store.add({publicKeyRaw,keyPair},'vault:'+publicKeyRaw);
    store.add([publicKeyRaw],'vault-index');
    store.add(publicKeyRaw,'active-key-id');
    tx.oncomplete=()=>{db.close();resolve()};
    tx.onabort=()=>reject(tx.error);
   };
  });
  return publicKeyRaw;
 });
 return {publicKeyRaw,async approve(){
  const verifier=randomBytes(45).toString('base64url'),state=randomBytes(24).toString('hex');
  const query=new URLSearchParams({client_id,redirect_uri,response_type:'code',resource,state,scope:'uor:read',
    code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
  const response=await page.goto(origin+'/oauth/authorize?'+query);
  assert.equal(response.status(),200);
  assert.match(response.headers()['content-security-policy'],/frame-ancestors 'none'/);
  await page.waitForFunction(()=>document.querySelector('#ok')?.disabled===false);
  assert.equal(await page.locator('#ksel option').count(),1);
  assert.equal(callback,undefined);
  await page.locator('#ok').click();
  await page.waitForFunction(()=>document.title==='Callback');
  assert.ok(callback.get('state')===state&&callback.get('code')?.startsWith('uor_code1.'));
  return {code:callback.get('code'),code_verifier:verifier};
 }};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)test('1.52.1 consent via private participant persists code and rotation across cold starts',async t=>{
 const build=process.argv[2];
 assert.ok(build&&process.argv.length===3,'Expected a verified build directory');
 assert.equal(loggedRelease(t,build),234);
 const device=process.env.PRISM_ISSUER_DEVICE_TEST==='1';
 const assemble=(device||process.env.PRISM_INGRESS_TEST==='1')?(await import('./issuer-package.mjs')).issuerPackage:assembleRuntime;
 const files=assemble(readFileSync(join(build,'independent-review/final-bundle.json')));
 const manifest=JSON.parse(files.get('participant.json'));
 assert.equal(manifest.entry,'participant.mjs');
 const dir=mkdtempSync(join(tmpdir(),'prism-private-participant-'));
 const edge=process.env.PRISM_EDGE_TEST==='1';
 const ingress=edge&&process.env.PRISM_INGRESS_TEST==='1';
 if(device){
  assert.ok(!edge&&process.env.PRISM_CIRCUIT_TEST!=='1');
  assert.equal(manifest.issuer.exposesLedger,false);
  t.diagnostic('Issuer and grant writer in one browser with private MessageChannel ports');
 }
 const circuit=device||edge||process.env.PRISM_CIRCUIT_TEST==='1';
 if(ingress)t.diagnostic('Issuer request channel over Noise to the combined browser participant');
 else if(edge)t.diagnostic('Edge runtime with independent connections to a persistent browser writer');
 else if(circuit&&!device)t.diagnostic('PRISM_CIRCUIT_TEST=1: browser circuit mode active (isolated Chromium durable writer replaces local SQLite; WebSocket + local fixtures only)');
 const peer = {};
 let db,writer,service,pin,revoked=false,writerApproved=true;
 const shutdown=async()=>{await service?.close();await writer?.close();await db?.close()};
 t.after(async()=>{try{await shutdown()}finally{rmSync(dir,{recursive:true,force:true})}});
 const databasePath=join(dir,'grants.sqlite');
 const storeId=circuit?sha('fixture-circuit-partition'):initialize({databasePath}),databases=[{databasePath,databaseId:storeId}];
 const subject='uor://fixture-reviewer';
 const account=await consentBrowser(t,()=>service);
 async function start(){
  const dist=mkdtempSync(join(dir,'runtime-'));
  for(const [name,value]of files)writeFileSync(join(dist,name),value,{flag:'wx',mode:0o600});
  for(const {path,sha256} of manifest.files)assert.equal(sha(readFileSync(join(dist,path))),sha256);
  const load=name=>import(pathToFileURL(join(dist,name)).href);
  const {publisherHost}=await load('translator.mjs');
  const {ISSUER:issuer,PRIVATE_DIRECTORY}=publisherHost(null);
  const {privateWriterPort,openParticipant}=await load(manifest.entry);
  const first=!pin;
  pin??=layoutDigest(issuer,databases);
  const binding={storeIds:[storeId],pin,isCurrent:()=>true,isAuthorized:()=>true,isWriter:id=>writerApproved&&id===storeId};
  if(circuit&&!edge&&!device){
   const {browserCircuit}=await import('./circuit/browser-circuit.mjs');
   writer=await browserCircuit({files,dir,storeId,pin,first,current:()=>writerApproved});
  }else if(!edge&&!device){
   db=await openPartitions({issuer,databases,pin});
   const args={binding,storeId,storage:db.storage,wasmBytes:files.get('session.wasm')};
   if(first){
    await assert.rejects(privateWriterPort({...args,binding:{...binding,isWriter:()=>false}}));
    await assert.rejects(privateWriterPort({...args,binding:{...binding,pin:'0'.repeat(64)}}));
   }
   writer=await privateWriterPort(args);
  }
  const {type,publisher}=PRIVATE_DIRECTORY;
  const bindings={get [PRIVATE_DIRECTORY.binding](){
   return JSON.stringify({type,publisher,issuedCertificates:[{certificate:{
    issuer:publisher,subject,publicKey:{raw:account.publicKeyRaw},role:'maintainer',revoked
   }}]});
  }};
  service=ingress?await (await import('./circuit/ingress-fixture.mjs')).ingressFixture({peer,files,dir,storeId,pin,first,current:()=>writerApproved,bindings}):
    device?await (await import('./circuit/device-fixture.mjs')).deviceFixture({files,dir,storeId,pin,first,current:()=>writerApproved,bindings}):
    edge?await (await import('./circuit/edge-fixture.mjs')).edgeFixture({files,dir,storeId,pin,first,current:()=>writerApproved,bindings}):await openParticipant({bindings,binding,ports:new Map([[storeId,writer.port]])});
  assert.equal(service.origin,origin);
  const manifestResp=await service.fetch(new Request(origin+'/mcp-manifest.json'));
  assert.equal((await manifestResp.json()).version,'1.52.1');
 }
 const restart=async()=>{await shutdown();await start()};
 await start();
 const consent=await account.approve();
 const token=async fields=>{
  const response=await service.fetch(new Request(origin+'/oauth/token',{method:'POST',
    headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
    body:new URLSearchParams({client_id,resource,...fields})}));
  return {status:response.status,data:await response.json()};
 };
 const call=(access,name)=>service.fetch(new Request(resource,{method:'POST',
  headers:{'content-type':'application/json',accept:'application/json',authorization:'Bearer '+access},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}})}));
 const tool=async(access,name='who_am_i')=>{
  const response=await call(access,name);
  assert.equal(response.status,200);
  const {result,id}=await response.json();
  assert.equal(id,1);
  assert.ok(result?.structuredContent&&!result.isError,'Tool unavailable: '+name);
  return result.structuredContent;
 };
 const once=async issue=>{
  const replies=await Promise.all([issue(),issue()]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,400]);
  return replies.find(r=>r.status===200).data;
 };
 const redeem=()=>token({redirect_uri,grant_type:'authorization_code',...consent});
 const first=await once(redeem);
 await restart();
 assert.equal((await redeem()).status,400);
 const identity=await tool(first.access_token);
 assert.equal(identity.uri,subject);
 assert.equal(identity.isMaintainer,true);
 const refresh=()=>token({grant_type:'refresh_token',refresh_token:first.refresh_token});
 const fresh=await once(refresh),current=fresh.access_token;
 await restart();
 assert.equal((await refresh()).status,400);
 assert.equal((await call(first.access_token,'who_am_i')).status,401);
 assert.equal((await tool(current)).isMaintainer,true);
 const site=await tool(current,'get_workspace');
 assert.equal(site.version,'1.52.1');
 assert.equal(site.uri,'uor://uor/containers');
 assert.equal(site.channel,'stable');
 assert.equal(site.revision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
 assert.equal(site.policyPinMatches,true);
 const rotateCurrent=()=>token({grant_type:'refresh_token',refresh_token:fresh.refresh_token});
 await service.disconnect();
 assert.equal((await call(current,'who_am_i')).status,503);
 assert.equal((await rotateCurrent()).status,503);
 await restart();
 assert.equal((await tool(current)).isMaintainer,true);
 writerApproved=false;
 assert.equal((await call(current,'who_am_i')).status,503);
 writerApproved=true;
 assert.equal((await call(current,'who_am_i')).status,503);
 await restart();
 assert.equal((await tool(current)).isMaintainer,true);
 revoked=true;
 assert.equal((await tool(current)).isMaintainer,false);
 await restart();
 assert.equal((await tool(current)).isMaintainer,false);
 const after=await rotateCurrent();
 t.diagnostic('Refresh after appointment revocation HTTP '+after.status);
 if(after.status===200)assert.equal((await tool(after.data.access_token)).isMaintainer,false);
 else assert.ok([400,401].includes(after.status));
});
