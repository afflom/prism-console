// The exact public HTTP translator and private participant run in one offline
// harness. Only the disposable writer opens SQLite. No browser or live grant.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {offline,evidence,client_id,redirect_uri} from '../foundation/verification/offline.mjs';
import {initialize} from '../foundation/storage.mjs';
import {openPartitions,layoutDigest} from '../foundation/partitions.mjs';
import {assembleDevice} from './device-emission.mjs';
import {devicePackage} from './device-package.mjs';
import {assembleConsent} from './device-consent.mjs';
import {participantPackage} from './participant-package.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=file=>readFileSync(new URL(file,import.meta.url));
// Only the fixture unpacker has decoder internals. The actual requests and
// guest session projector use the packaged module with no added exports.
async function guest(){
 const source=read('../cloudflare/worker/shim52.mjs');
 assert.equal(hash(source),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
 const decoder=source+'\nexport {uorcEdgeDecode,decodeKernelBundle};';
 const mod=await import('data:text/javascript;base64,'+Buffer.from(decoder).toString('base64'));
 const log=read('../cloudflare/verification/public-log.json');
 assert.equal(hash(log),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const decode=s=>Buffer.from(s,'base64');
 const entries=Object.values(JSON.parse(log)).map(r=>JSON.parse(decode(r.attestation.data)));
 const heads=entries.filter(e=>e.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&e.predicate.version==='1.52.0');
 assert.equal(heads.length,1);
 const parts=new Map(entries.map(e=>[e.subject[0].digest.sha256,e.predicate]));
 const bundle=JSON.parse(Buffer.concat(heads[0].predicate.kernelChunks.map(({tagSha256})=>
  Buffer.from(mod.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64)))))));
 const {wasmBytes}=await mod.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 assert.equal(hash(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
 return wasmBytes;
}

for(const packagedHost of [false,true])test(
 (packagedHost?'packaged participant HTTP host':'public translator')+
 ' routes OAuth and MCP through a private writer across restart, revocation and disconnect',async t=>{
 offline(t);
 const wasm=await guest(),source=packagedHost?assembleConsent(assembleDevice()):assembleDevice();
 const directory=mkdtempSync(join(tmpdir(),'prism-device-oauth-'));
 let db,participant,stop,service,pin,detach,epoch=0,revoked=false;
 const close=async()=>{participant?.close();stop?.();await db?.close()};
 t.after(async()=>{try{await close()}finally{rmSync(directory,{recursive:true,force:true})}});
 const databasePath=join(directory,'grants.sqlite');
 const storeId=initialize({databasePath}),databases=[{databasePath,databaseId:storeId}];
 const subject='uor://fixture-reviewer';
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const events=[];
 async function start(){
   // Reload a new copy of every participant module, retaining only the
   // commissioned store and its independent layout pin.
   const path=join(directory,'package-'+(++epoch));
   const files=packagedHost?participantPackage(path):devicePackage(path);
   const manifest=JSON.parse(readFileSync(join(path,'participant.json')));
   for(const {path:name,sha256} of manifest.files)
     assert.equal(hash(readFileSync(join(path,name))),sha256);
   assert.equal(files.get('translator.mjs').toString(),source);
   const load=name=>import(pathToFileURL(join(path,name)).href);
   const module=await load('translator.mjs');
   const {ISSUER:issuer,PRIVATE_DIRECTORY,applyDeviceGrant}=module.publisherHost(null);
   const entry=await load(manifest.entry);
   const {authorizeLayout,serveWriter}=await load('device-channel.mjs');
   const project=await module.createSessionProject(wasm);
   if(epoch===1)pin=layoutDigest(issuer,databases);
   db=await openPartitions({issuer,databases,pin});
   const binding={storeIds:[storeId],pin,isCurrent:()=>true,isAuthorized:()=>true};
   const layout=await authorizeLayout({...binding,policy:JSON.parse(files.get('ledger-placement.json')),
     transition:JSON.parse(files.get('ledger-transition.json'))});
   const {port1,port2}=new MessageChannel();
   stop=serveWriter({layout,port:port1,device:{storeId,storage:db.storage},
     apply(storage,id,event){
       events.push(event.use);
       return applyDeviceGrant(storage,project,id,event);
     }});
   const {type,publisher}=PRIVATE_DIRECTORY;
   const bindings={
     get [PRIVATE_DIRECTORY.binding](){
       return JSON.stringify({type,publisher,issuedCertificates:[{certificate:{
         issuer:publisher,subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked
       }}]});
     }
   };
   const ports=new Map([[storeId,port2]]);
   if(packagedHost){
     // Only the actual package entry owns issuer binding and HTTP routing.
     for(const name of ['createParticipantHost','commissionParticipant','openWriter','devicePort'])
       assert.equal(typeof entry[name],'function');
     service=participant=entry.createParticipantHost(bindings);
     detach=await service.attach(binding,ports);
   }else{
     participant=await entry.connectParticipant(binding,ports);
     assert.deepEqual(Object.keys(participant.issuerBinding).sort(),['ledger','publisher']);
     service={origin:issuer.discovery.issuer,fetch:request=>module.default.fetch(request,{
       ...bindings,[issuer.binding]:participant.issuerBinding
     })};
   }
 }
 const restart=async()=>{await close();await start()};
 await start();
 const origin=service.origin,resource=origin+'/mcp';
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
 const html=await page.text();
 assert.ok(html.includes('Authorize access'));
 if(packagedHost)assert.ok(html.includes('Unlock the selected Prism account'));
 assert.equal((await consent('https://example.invalid/callback')).status,400);

 // Simulate browser approval with a disposable reviewer key.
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
 const fresh=rotations.find(x=>x.status===200).data;
 const current=fresh.access_token;
 await restart();
 assert.equal((await refresh()).status,400);
 assert.equal((await call(first.data.access_token,'who_am_i')).status,401);
 const currentActor=await tool(current,'who_am_i');
 assert.equal(currentActor.uri,subject);
 assert.equal(currentActor.isMaintainer,true);
 const site=await tool(current,'get_workspace');
 for(const [field,value] of Object.entries(evidence.parent))assert.equal(site[field],value,field);
 assert.equal(site.policyPinMatches,true);
 assert.equal(events.filter(x=>x==='code').length,3);
 assert.equal(events.filter(x=>x==='rotate').length,3);
 assert.ok(events.includes('present'));
 // A hard disconnect must refuse an otherwise valid presentation and
 // unspent refresh. Never substitute a different writer or retry in public.
 const count=events.length;
 const rotateCurrent=()=>token({grant_type:'refresh_token',refresh_token:fresh.refresh_token});
 if(packagedHost)detach();else stop();
 const [unavailable,lost]=await Promise.all([call(current,'who_am_i'),rotateCurrent()]);
 assert.equal(unavailable.status,503);
 assert.equal(lost.status,503);
 assert.equal(lost.data.error,'temporarily_unavailable');
 assert.equal(events.length,count);
 await restart();
 assert.equal((await tool(current,'who_am_i')).isMaintainer,true);

 // A durable grant does not retain the former appointment. On a fresh
 // lookup the guest may still recognize the session but must deny its role.
 revoked=true;
 const after=await tool(current,'who_am_i');
 assert.equal(after.isMaintainer,false);
 assert.equal((await json('/graphql',{query:'{ whoAmI }'},proof)).data.data.whoAmI.isMaintainer,false);
 await restart();
 assert.equal((await tool(current,'who_am_i')).isMaintainer,false);
 const rotatedAfterRevocation=await rotateCurrent();
 t.diagnostic('Refresh after appointment removal HTTP '+rotatedAfterRevocation.status);
 if(rotatedAfterRevocation.status===200){
   const result=await tool(rotatedAfterRevocation.data.access_token,'who_am_i');
   assert.equal(result.isMaintainer,false);
 }else assert.ok([400,401].includes(rotatedAfterRevocation.status));
});
