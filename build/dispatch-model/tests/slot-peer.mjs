import {generateKeyPairSync,randomBytes,sign,verify,createPublicKey,createHash} from 'node:crypto';
import {fork} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {fixtureDirectory} from './runtime.mjs';
import {slotProbe} from './slot-probe.mjs';
import {origin,publisherResolver} from './publisher-resolver.mjs';
const at=process.argv.indexOf('--capture');
const combined=process.argv.includes('--issuer');
const reviewed=process.argv.includes('--reviewed-origin');
const bound=reviewed||process.argv.includes('--bound-issuer');
if(bound)assert.ok(combined);
const signing=process.argv.includes('--signing-machine');
if(signing)assert.ok(combined);
const persistence=process.argv.includes('--persistence');
if(persistence)assert.ok(combined&&process.argv.includes('--onboarding'));
const grants=process.argv.includes('--grants');
if(grants)assert.ok(combined&&process.argv.includes('--onboarding'));
const personal=process.argv.includes('--personal');
if(personal)assert.ok(combined&&process.argv.includes('--onboarding'));
const queue=process.argv.includes('--queue');
if(queue)assert.ok(process.argv.includes('--studio'));
if(process.argv.includes('--studio'))assert.ok(combined&&process.argv.includes('--onboarding'));
if(combined)assert.ok(at>0&&process.argv.includes('--shell')&&process.argv.includes('--profile-fix'));
const built=combined?await (await import('./issuer-peer.mjs')).buildIssuerPeer(process.argv[2],process.argv[at+1],grants,signing,bound,reviewed):null;
const root=built?.root??process.argv[2],read=name=>readFileSync(join(root,name));
const raw=read('publisher-testnet.json'),model=JSON.parse(read('publisher-installation-request.json'));
const pair=generateKeyPairSync('ed25519'),subject='uor://fixture-holder',key=pair.publicKey.export({format:'jwk'}).x;
const env={PRISM_DIRECTORY:fixtureDirectory({subject,publicKey:{raw:key},role:'contributor'})};
const authorization={...model.authorization,key:{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture'}};
const dir=mkdtempSync(join(tmpdir(),'peer-'));
const variant=process.argv.includes('--profile-fix')?'profile-fix':'peer';
const resolver=await publisherResolver(raw,async()=>{throw Error('External request')},false,undefined,false,undefined,reviewed?'issuer-reviewed':bound?'issuer-bound':signing?'issuer-signing':built?'issuer-peer':variant);
const probe=await slotProbe(root,dir,origin,raw,built?{issuer:true,...built}:process.argv.includes('--shell')?'shell':process.argv.includes('--media')?'media':variant);
const uris={namespace:'uor://uor/prisms/namespace-identity',local:'uor://prism/prisms/user',peer:'uor://test-peer/prisms/user'};
const start=role=>new Promise((resolve,reject)=>{
 const child=fork('tests/cross-os-identity-endpoint.mjs',[role,uris[role]],{stdio:['ignore','ignore','inherit','ipc']});
 child.once('error',reject);
 child.once('message',({port,key})=>resolve({role,uri:uris[role],port,key,child,
   tell:message=>new Promise(done=>{child.once('message',done);child.send(message)})}));
});
const ends=Object.fromEntries((await Promise.all(Object.keys(uris).map(start))).map(end=>[end.role,end]));
const peer={publisher:model.publisher};
const matrix=[];
try{

const packaging=process.argv.includes('--shell')?{
 packageManifestSha256:probe.evidence.manifestSha256,
 requestSha256:createHash('sha256').update(read('publisher-installation-request.json')).digest('hex')
}:{};
const replay=at<0?null:(await import(resolve(process.argv[at+1],'tests/peer-replay.mjs'))).peerReplay(raw,origin,probe.ledgerSha256,packaging);
const results=[];
 if(bound)await (await import('./issuer-discovery.mjs')).checkFallback(raw,dir,origin);
 for(const [role,end] of Object.entries(ends)){
   peer[role]={uri:end.uri,key:end.key,port:end.port};
   await end.tell({grant:{subject,key}});
 }
 for(const binding of [undefined,peer,peer]){
   const slot=probe.connection(authorization,binding);
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const bearer='Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
   async function exercise(scenario,status){
     const nonce=randomBytes(32).toString('base64url');
     const headers={'content-type':'application/json'};
     if(scenario!=='anonymous')headers.authorization=bearer;
     const response=await slot.send(model.interop.route,{method:'POST',headers,body:JSON.stringify({nonce})},env);
     const result=await response.json();
     console.log(scenario,response.status,result.verdict,result.error);
     assert.equal(response.status,status,scenario);
     if(status===200){
       assert.equal(result.verdict,'verified');
       assert.equal(result.statements.length,4);
       const holder=createHash('sha256').update(JSON.stringify([nonce,result.challenge,subject,key])).digest('hex');
       for(const [i,{payload,signature}] of result.statements.entries()){
         const authority=peer[model.interop.observations[i]];
         assert.equal(payload[1],origin);
         assert.equal(payload[3],authority.uri);
         assert.equal(payload[4],i);
         assert.equal(payload[7],holder);
         const pub=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:authority.key}});
         assert.ok(verify(null,Buffer.from(JSON.stringify(payload)),pub,Buffer.from(signature,'base64url')));
       }
     }else assert.ok(!result.statements);
     matrix.push({scenario,status});
   }
   try{
     if(built){
       const get=async path=>{
         const r=await slot.send(path,{method:'GET'},env);
         assert.equal(r.status,200);
         assert.equal(r.headers.get('x-prism-ledger'),probe.ledgerSha256);
         return r.json();
       };
       const discovery=await get('/.well-known/openid-configuration');
       assert.deepEqual(discovery,JSON.parse(JSON.parse(raw).assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.issuer.discovery);
       assert.equal(discovery.jwks_uri,origin+'/oauth/identity/jwks.json');
       assert.deepEqual(await get(model.openid.jwksPath),{keys:model.openid.keys});
       assert.deepEqual(await get('/.well-known/jwks.json'),JSON.parse(JSON.parse(raw).assets['/.well-known/jwks.json'].bodyText));
     }
     await exercise('anonymous',401);
     if(!binding){
       await exercise('unbound',503);
       if(process.argv.includes('--shell')){
         const assets=JSON.parse(raw).assets;
         for(const path of ['/','/index.html','/manager-app.js','/brand-theme.css','/manifest.webmanifest','/favicon.ico','/catalog/uor-foundation.json']){
           const reply=await slot.send(path,{method:'GET'},env);
           assert.equal(reply.status,200);
           assert.equal(reply.headers.get('cache-control'),'public, max-age=0');
           assert.equal(reply.headers.has('set-cookie'),false);
           assert.equal(reply.headers.has('vary'),false);
           assert.ok(Buffer.from(await reply.arrayBuffer()).equals(Buffer.from(assets[path==='/'?'/index.html':path].bodyText)));
         }
         for(const [path,headers] of [['/sw.js',{}],['/mcp-manifest.json',{}],['/?preview=1',{}],
           ['/',{cookie:'fixture=1'}],['/manager-app.js',{authorization:'Bearer fixture'}]]){
           const reply=await slot.send(path,{method:'GET',headers},env);
           assert.notEqual(reply.headers.get('cache-control'),'public, max-age=0');
         }
         for(const path of ['/artifacts/uorc-rule-table-v1.json','/artifacts/console-ui-model.json']){
           const r=await slot.send(path,{method:'GET'},env);
           assert.equal(r.headers.get('x-prism-ledger'),probe.ledgerSha256);
           assert.equal(r.headers.get('cache-control'),'no-cache');
           assert.ok(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(assets[path].bodyText)));
         }
         console.log('Verified seven public shell bodies and five cache exclusions');
       }
       if(process.argv.includes('--media')){
         const path='/media/layers.mp3';
         const expected=Buffer.from(JSON.parse(raw).assets[path].bodyBase64,'base64');
         for(const method of ['GET','HEAD']){
           const r=await slot.send(path,{method},env);
           assert.equal(r.status,200);
           assert.equal(r.headers.get('content-type'),'audio/mpeg');
           assert.equal(r.headers.get('x-prism-ledger'),probe.ledgerSha256);
           assert.equal(r.headers.get('content-length'),String(expected.length));
           assert.ok(Buffer.from(await r.arrayBuffer()).equals(method==='HEAD'?Buffer.alloc(0):expected));
         }
         assert.equal((await slot.send(path,{method:'POST'},env)).status,405);
         assert.equal((await slot.send(path+'.unknown',{method:'GET'},env)).status,404);
       }
       const gql=async(query,variables)=>{
         const r=await slot.send('/mcp',{method:'POST',headers:{'content-type':'application/json'},
           body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})},env);
         return (await r.json()).result.structuredContent.data;
       };
       const {prepareAccountEnrollmentStatement:prep}=await gql(
         'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'fixture-holder',pk:key});
       const d={payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,publicKeyRaw:key,
         signatureBase64:sign(null,Buffer.from(prep.paeBase64,'base64'),pair.privateKey).toString('base64')};
       const {registerUserAccount:account}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
       assert.equal(account.enrolled,true);
       assert.equal(account.subject,subject);
       continue;
     }
     await exercise('verified',200);
     if(process.argv.includes('--browser')){
       const {observe}=await import('./slot-peer-browser.mjs');
       results.push(await observe(slot,env,pair,subject,replay?.start()));
     }
     for(const fault of ['key','expired','signer','revoked']){
       await ends.peer.tell({fault});
       await exercise(fault,403);
     }
     await ends.peer.tell({fault:null});
   }finally{await slot.close()}
 }
 if(process.argv.includes('--diagnostics')){
   assert.ok(replay);
   assert.equal(results.length,2);
   assert.ok(results.every(result=>result.diagnostic?.baseline.length===14));
 }
 replay?.finish(results);
 assert.equal(probe.writes(),1);
 if(process.argv.includes("--onboarding")){
   assert.ok(replay);
   const {onboardingBridge}=await import("./slot-onboarding-bridge.mjs");
   const captured=await onboardingBridge(process.argv[at+1],raw,replay.installation,()=>probe.connection(authorization,peer),env);
   const studio=process.argv.includes('--studio');
   const beforeStudio=process.argv.includes('--assistants')?9:process.argv.includes('--custody')?5:3;
   assert.equal(probe.writes(),beforeStudio+(studio?2:0)+(personal?8:0)+(grants?2:0)+(persistence?4:0));
   const review=replay.combine(captured,{studio,queue,personal,grants,persistence});
   for(const [key,value] of Object.entries(packaging))assert.equal(review.environment[key],value);
   console.log(review.observed,review.incomplete.length);
   writeFileSync(built?join(process.argv[2],'onboarding.json'):variant==='peer'?'build/peer-onboarding.json':'build/profile-onboarding.json',JSON.stringify({scope:"Disposable peer slot and loopback bridge only",publisherVerified:false,review},null,2)+"\n");
 }
 if(built)await (await import('./issuer-peer.mjs')).consentAfterReplay(built,probe,raw);
 assert.deepEqual(resolver.unknown,[]);
 writeFileSync(built?join(process.argv[2],'projections.json'):variant==='peer'?'build/slot-peer-projections.json':'build/profile-peer-projections.json',JSON.stringify({scope:'Disposable signed authorities only',image:model.imageSha256,
   ...probe.evidence,matrix,browserChecks:process.argv.includes('--browser')?2:0,ledgerWrites:probe.writes(),publisherVerified:false},null,2)+'\n');
}finally{
 for(const end of Object.values(ends))end.child.kill();
 rmSync(dir,{recursive:true,force:true});
}
