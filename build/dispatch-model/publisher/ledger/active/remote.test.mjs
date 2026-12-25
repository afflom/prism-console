// node publisher/ledger/active/remote.test.mjs BUILD
// Exercise the private participant package only inside a new network
// namespace. Two Chromium contexts, one host. Signaling and publisher
// approvals are fixture capabilities, not a deployed rendezvous service.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const [build,isolated]=process.argv.slice(2);
assert.ok(build&&process.argv.length<=4,'Expected a verified build directory');
if(!isolated){
 const directory=mkdtempSync(join(tmpdir(),'prism-private-rtc-'));
 // No fallback to the host network. The dummy link permits ICE enumeration
 // but has no peer, uplink, multicast resolver or forwarding service.
 const setup=['ip link set lo up','ip link add ledger0 type dummy',
  'ip addr add 192.0.2.1/32 dev ledger0','ip link set ledger0 up',
  'ip route add default dev ledger0','exec "$@"'].join('; ');
 try{
  execFileSync('unshare',['--user','--map-root-user','--net','--','/bin/sh','-ec',
   setup,'peer-fixture',process.execPath,process.argv[1],build,directory],
   {timeout:55000,stdio:['ignore','inherit','inherit']});
 }finally{rmSync(directory,{recursive:true,force:true})}
}else{
 assert.notEqual(readlinkSync('/proc/self/ns/net'),readlinkSync('/proc/'+process.ppid+'/ns/net'));
 const {test}=await import('node:test');
 test('approved RTC writer serves fresh 1.52.1 issuers across browser restarts',{timeout:44000},run);
}

async function run(t){
 const {chromium}=await import('playwright');
 const {peerPackage}=await import('./peer-package.mjs');
 const {loggedRelease,consentBrowser}=await import('./participant.test.mjs');
 const {origin,logOrigin,sha}=await import('../account-bootstrap-test-log.mjs');
 assert.equal(loggedRelease(t,build),234);
 const files=peerPackage(readFileSync(join(build,'independent-review/final-bundle.json')));
 const manifest=JSON.parse(files.get('participant.json'));
 for(const {path,sha256} of manifest.files)assert.equal(sha(files.get(path)),sha256);
 const policy=JSON.parse(files.get(manifest.policy)),{session,expiry,width}=policy.storage;
 const storeId=sha('fixture-device'),pin=sha(JSON.stringify([
  policy.selection,policy.publisher,session,expiry,width,[storeId]
 ]));
 const subject='uor://fixture-reviewer',resource=origin+'/mcp';
 const {client_id,redirect_uris:[redirect_uri]}=JSON.parse(readFileSync(
  new URL('../../cloudflare/verification/oauth-client-test.json',import.meta.url)));
 let writer,client,unexpected=0,offer,answer;
 const close=async()=>{
  await Promise.all([writer,client].filter(Boolean).map(p=>p.context().close()));
  writer=client=undefined;
 };
 t.after(async()=>{await close();assert.equal(unexpected,0)});
 const launch=async role=>{
  const ctx=await chromium.launchPersistentContext(join(isolated,role),{headless:true,serviceWorkers:'block',
   args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
    '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
  try{
   await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname.slice(1);
    if(url.origin===origin&&req.method()==='GET'){
     if(!path)return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">'});
     if(files.has(path))return route.fulfill({body:files.get(path),contentType:
       path.endsWith('.json')?'application/json':path.endsWith('.wasm')?'application/wasm':'text/javascript'});
    }
    unexpected++;
    return route.abort();
   });
   const page=await ctx.newPage();
   await page.goto(origin+'/');
   if(role==='writer'){
    const driver=await ctx.newCDPSession(page);
    await driver.send('Browser.grantPermissions',{origin,permissions:['durableStorage']});
   }else{
    await page.exposeFunction('fixtureRead',async(url,method,body)=>{
     const target=new URL(url);
     if(!((method==='GET'&&(url===client_id||['https://dns.google','https://cloudflare-dns.com',
      'https://delegated-ipfs.dev','https://ipfs.filebase.io','https://ipfs.orbitor.dev','https://dweb.link','https://ipfs.io'].includes(target.origin)))||
       (target.origin===logOrigin&&method==='POST'&&target.pathname.endsWith('/retrieve')))){
      unexpected++;throw Error('Unexpected offline operation');
     }
     const reply=await fetch(url,{method,body:body??undefined});
     return {body:await reply.text(),status:reply.status};
    });
    await page.evaluate(()=>{
     window.fetch=async(input,init)=>{
      const req=new Request(input,init);
      const {body,status}=await fixtureRead(req.url,req.method,req.body?await req.text():null);
      return new Response(body,{status});
     };
    });
   }
   // Only complete offer/answer descriptions pass through the ephemeral
   // signaler. No participant receives authority from the exchange itself.
   await page.exposeFunction('exchange',description=>{
    if(role==='writer'){
     if(description===null)return offer.promise;
     if(description?.type==='answer'){answer.resolve(description);return null}
    }else if(description?.type==='offer'){
     offer.resolve(description);
     return answer.promise;
    }
    throw Error('Unexpected signal');
   });
   return page;
  }catch(error){await ctx.close();throw error}
 };
 const service={async fetch(req){
  const answer=await client.evaluate(async({url,method,headers,body})=>{
   const response=await instance.fetch(new Request(url,{method,headers,body}));
   return {body:await response.text(),status:response.status,headers:Object.fromEntries(response.headers)};
  },{url:req.url,method:req.method,headers:Object.fromEntries(req.headers),body:req.body?await req.text():null});
  return new Response(answer.body,{status:answer.status,headers:answer.headers});
 }};
 const user=await consentBrowser(t,()=>service);
 const noReplica=async()=>assert.equal(await client.evaluate(async()=>(await indexedDB.databases()).length),0);
 async function connect(initial=false){
  offer=Promise.withResolvers();answer=Promise.withResolvers();
  writer=await launch('writer');
  client=await launch('client');
  await noReplica();
  const fingerprint=page=>page.evaluate(async()=>{
   window.identity=await RTCPeerConnection.generateCertificate({name:'ECDSA',namedCurve:'P-256'});
   return identity.getFingerprints().find(r=>r.algorithm==='sha-256').value.toUpperCase();
  });
  const issuedAt=Math.floor(Date.now()/1000);
  const appointment={publisher:policy.publisher,endpoint:resource,pin,storeId,issuedAt,expiresAt:issuedAt+60,
    client:{subject:'uor://fixture-client',fingerprint:await fingerprint(client)},
    writer:{subject:'uor://fixture-writer',fingerprint:await fingerprint(writer)}};
  const begin=(page,role)=>page.evaluate(async({role,appointment,subject,raw,entry,initial})=>{
   const {storeId,pin}=appointment;
   const {commissionParticipant,openWriter,openParticipant}=await import('/'+entry);
   const {openPeerWriter,connectPeer}=await import('/peer.mjs');
   window.peerApproved=true;
   const binding={pin,storeIds:[storeId],isCurrent:()=>true,isAuthorized:()=>true,
    isWriter:id=>role==='writer'&&id===storeId,
    isFirstUse:id=>initial&&id===storeId,
    currentPeer:(id,side)=>peerApproved&&storeId===id&&side===role?appointment:null};
   const transport={certificate:identity,exchange:desc=>exchange(desc),isCurrent:()=>true};
   if(role==='writer'){
    if(initial)await commissionParticipant(binding,storeId);
    const wasmBytes=new Uint8Array(await (await fetch('/session.wasm')).arrayBuffer());
    window.peer=await openPeerWriter({binding,storeId,transport,writer:bound=>openWriter(bound,storeId,wasmBytes)});
   }else{
    const {PRIVATE_DIRECTORY}= (await import('/translator.mjs')).publisherHost(null);
    const {type,publisher}=PRIVATE_DIRECTORY;
    window.revoked=false;
    const bindings={get [PRIVATE_DIRECTORY.binding](){return {type,publisher,issuedCertificates:[
     {certificate:{issuer:publisher,subject,role:'maintainer',publicKey:{raw},revoked}}]}}};
    window.peer=await connectPeer({binding,storeId,transport});
    window.instance=await openParticipant({bindings,binding:peer.binding,ports:new Map([[storeId,peer.port]])});
   }
  },{role,appointment,subject,raw:role==='client'?user.publicKeyRaw:undefined,initial,entry:manifest.entry});
  await Promise.all([begin(writer,'writer'),begin(client,'client')]);
 }
 await connect(true);
 const consent=await user.approve();
 const issue=async fields=>{
  const res=await service.fetch(new Request(origin+'/oauth/token',{method:'POST',
   headers:{'content-type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_id,resource,...fields})}));
  return {status:res.status,data:await res.json()};
 };
 const redeem=()=>issue({grant_type:'authorization_code',redirect_uri,...consent});
 const call=(access,name='who_am_i')=>service.fetch(new Request(resource,{method:'POST',
   headers:{authorization:'Bearer '+access,'content-type':'application/json',accept:'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:{}}})}));
 async function tool(...args){
  const res=await call(...args);
  assert.equal(res.status,200);
  const {result}=await res.json();
  assert.ok(result?.structuredContent&&!result.isError);
  return result.structuredContent;
 }
 const grant=await redeem();
 assert.equal(grant.status,200);
 assert.equal((await tool(grant.data.access_token)).uri,subject);
 const workspace=await tool(grant.data.access_token,'get_workspace');
 assert.equal(workspace.version,'1.52.1');
 assert.equal(workspace.policyPinMatches,true);
 const rotate=token=>issue({grant_type:'refresh_token',refresh_token:token});
 await writer.evaluate(()=>peer.close());
 assert.equal((await call(grant.data.access_token)).status,503);
 assert.equal((await rotate(grant.data.refresh_token)).status,503);
 await noReplica();
 await close();
 await connect();
 assert.equal((await redeem()).status,400);
 assert.equal((await tool(grant.data.access_token)).isMaintainer,true);
 const fresh=await rotate(grant.data.refresh_token);
 assert.equal(fresh.status,200);
 assert.equal((await call(grant.data.access_token)).status,401);
 assert.equal((await rotate(grant.data.refresh_token)).status,400);
 await client.evaluate(()=>{window.revoked=true});
 assert.equal((await tool(fresh.data.access_token)).isMaintainer,false);
 await writer.evaluate(()=>{window.peerApproved=false});
 assert.equal((await call(fresh.data.access_token)).status,503);
 await writer.evaluate(()=>{window.peerApproved=true});
 assert.equal((await rotate(fresh.data.refresh_token)).status,503);
 await noReplica();
 t.diagnostic('Local RTC only. Browser restart, one durable writer, no replica, stale grant and role denial confirmed');
}
