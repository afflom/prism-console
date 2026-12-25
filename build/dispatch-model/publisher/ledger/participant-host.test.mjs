// Local release replay. No browser, network, signing keys or approved account.
// Test the public request boundary separately from the guest session machine.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {initialize} from '../foundation/storage.mjs';
import {layoutDigest,openPartitions} from '../foundation/partitions.mjs';
import {offline} from '../foundation/verification/offline.mjs';
import {participantPackage} from './participant-package.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const decode=s=>Buffer.from(s,'base64');
async function unpack(translator,head){
 const rows=readFileSync(new URL('../cloudflare/verification/public-log.json',import.meta.url));
 assert.equal(sha(rows),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const entries=Object.values(JSON.parse(rows)).map(r=>JSON.parse(decode(r.attestation.data)));
 const parts=new Map(entries.map(e=>[e.subject[0].digest.sha256,e.predicate]));
 // Only this decoder has test exports. Serve the original packaged module.
 const decoder=translator+'\nexport {uorcEdgeDecode,decodeKernelBundle};';
 const api=await import('data:text/javascript;base64,'+Buffer.from(decoder).toString('base64'));
 const bundle=JSON.parse(Buffer.concat(JSON.parse(head).predicate.kernelChunks.map(({tagSha256})=>
   Buffer.from(api.uorcEdgeDecode(new Uint8Array(decode(parts.get(tagSha256).uorcChunkBase64)))))));
 return (await api.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture')).wasmBytes;
}

test('the publisher routes HTTP grants exclusively to approved Prism participants',async t=>{
 const {head}=offline(t);
 const dir=mkdtempSync(join(tmpdir(),'prism-participant-')),dist=join(dir,'package');
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const files=participantPackage(dist),manifest=JSON.parse(files.get('participant.json'));
 for(const {path,sha256} of manifest.files)assert.equal(sha(files.get(path)),sha256);
 assert.equal(manifest.visibility,'private');
 assert.equal(sha(files.get('participant.json')),'9e9df86ab66871f41254fbdf6729f8ab6e904521ae92e6a04aea8849d347bcde');
 const load=name=>import(pathToFileURL(join(dist,name)).href);
 const {createParticipantHost}=await load(manifest.entry);
 const {publisherHost,createSessionProject}=await load('translator.mjs');
 const {authorizeLayout,serveWriter}=await load('device-channel.mjs');
 const {connectParticipant}=await load('device-runtime.mjs');
 const {ISSUER:issuer,applyDeviceGrant,transactGrant}=publisherHost(null);
 const wasm=await unpack(files.get('translator.mjs'),head);
 assert.equal(sha(wasm),manifest.requires.guestSha256);
 const project=await createSessionProject(wasm);
 const databasePath=join(dir,'grants.sqlite');
 const storeId=initialize({databasePath}),databases=[{databasePath,databaseId:storeId}];
 const pin=layoutDigest(issuer,databases),events=[];
 let authorized=true,current=true,db,host,fallback=0;
 const binding={storeIds:[storeId],pin,isCurrent:()=>current,isAuthorized:()=>authorized};
 const layout=await authorizeLayout({...binding,policy:JSON.parse(files.get('ledger-placement.json')),
   transition:JSON.parse(files.get('ledger-transition.json'))});
 const starts=[];
 const open=async()=>{
   db=await openPartitions({issuer,databases,pin});
   host=createParticipantHost({get [issuer.binding](){fallback++;return {publisher:issuer.publisher,storage:db.storage}}});
 };
 const close=async()=>{
   host?.close();
   for(const stop of starts.splice(0))stop();
   await db?.close();
 };
 t.after(close);
 const ports=()=>{
   const {port1,port2}=new MessageChannel();
   starts.push(serveWriter({layout,port:port1,device:{storeId,storage:db.storage},apply(storage,key,event){
     events.push({key,event});
     return applyDeviceGrant(storage,project,key,event);
   }}));
   return new Map([[storeId,port2]]);
 };
 const rpc={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}};
 // A structurally recognizable unsigned negative vector. No entry for this
 // handle may ever be accepted. 401 vs 503 distinguishes refusal and outage.
 const handle=Buffer.from(JSON.stringify({pkce_s256:'fixture'})).toString('base64url');
 const raw='uor1.'+handle+'.invalid.invalid.'+'a'.repeat(43);
 const probe=()=>host.fetch(new Request(host.origin+issuer.grants.resource,{method:'POST',
   headers:{'content-type':'application/json',authorization:'Bearer '+raw},body:JSON.stringify(rpc)}));
 const malformed=()=>host.fetch(new Request(host.origin+issuer.grants.endpoint,{method:'POST',
   headers:{'content-type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({grant_type:'refresh_token',refresh_token:'invalid'})}));
 const model=()=>host.fetch(new Request(host.origin+issuer.grants.routes.published));
 await open();
 assert.equal((await model()).status,200);
 assert.equal((await malformed()).status,400);
 assert.equal((await probe()).status,503);
 assert.equal((await host.fetch(new Request('https://example.invalid/'))).status,403);
 await assert.rejects(host.attach({...binding,pin:'f'.repeat(64)},ports()));
 const detach=await host.attach(binding,ports());
 assert.equal((await malformed()).status,400);
 await assert.rejects(host.attach(binding,ports()));
 assert.equal((await probe()).status,401);
 assert.deepEqual(events,[{key:issuer.grants.session.storage.session+sha(handle),
   event:{use:'present',presented:sha(raw)}}]);
 assert.equal(fallback,0);
 authorized=false;
 assert.equal((await probe()).status,503);
 authorized=true;
 assert.equal((await probe()).status,503);
 assert.equal(events.length,1);
 detach();
 const next=await host.attach(binding,ports());
 detach();
 assert.equal((await probe()).status,401);
 current=false;
 assert.equal((await probe()).status,503);
 current=true;
 next();
 assert.equal((await model()).status,200);
 assert.equal(fallback,0);

 // Synthetic machine inputs exercise durable acknowledgments without
 // constructing an authorization code, signing an actor or minting a token.
 const now=Math.floor(Date.now()/1000);
 const issue={use:'code',iat:now,exp:now+86400,refresh_exp:now+2592000,
   access:sha('access'),refresh:sha('refresh')};
 const connect=async()=>{
   const connection=await connectParticipant(binding,ports());
   starts.push(connection.close);
   return event=>transactGrant(connection,null,'synthetic',event);
 };
 const first=await connect();
 const writes=await Promise.all([first(issue),first(issue)]);
 assert.equal(writes.filter(Boolean).length,1);
 await close();
 await open();
 assert.equal((await probe()).status,503);
 await host.attach(binding,ports());
 assert.equal((await probe()).status,401);
 const second=await connect();
 assert.equal(await second(issue),null);
 const present=presented=>second({use:'present',presented});
 assert.deepEqual(await present(issue.access),{active:true});
 const rotate={...issue,use:'rotate',presented:issue.refresh,access:sha('next'),refresh:sha('later')};
 assert.equal((await Promise.all([second(rotate),second(rotate)])).filter(Boolean).length,1);
 assert.equal(await present(issue.access),null);
 assert.deepEqual(await present(rotate.access),{active:true});
 assert.equal(fallback,0);
 host.close();
 assert.equal((await model()).status,503);
 const discovery=createParticipantHost();
 try{
   const request=()=>new Request(discovery.origin+issuer.grants.routes.metadata);
   const response=await discovery.fetch(request());
   assert.equal(response.status,200);
   assert.equal((await response.json()).issuer,discovery.origin);
 }finally{discovery.close()}
});

test('the measured 1.52 guest assembles and verifies the HTTP participant assets',async t=>{
 const {membershipHost}=await import('../../tests/membership-image.mjs');
 const {stagedBytes}=await import('../../verifier/uorc.mjs');
 const files=participantPackage(),call=await membershipHost();
 // 1.52 requires individual ordered frames for artifacts above 96 KiB.
 const bytes=files.get('translator.mjs'),path='/artifacts/ledger-device/translator.mjs';
 const contentType='text/javascript',maxChunkBytes=38000,chunkCount=Math.ceil(bytes.length/maxChunkBytes);
 const frames=[];
 for(let chunkIndex=0;chunkIndex<chunkCount;chunkIndex++){
   const part=bytes.subarray(chunkIndex*maxChunkBytes,(chunkIndex+1)*maxChunkBytes);
   const {structuredContent:result}=await call({path,contentType,maxChunkBytes,chunkCount,chunkIndex,
     contentBase64:part.toString('base64')},'prism_encode_uorc_stage');
   assert.deepEqual(result,stagedBytes(path,contentType,part,maxChunkBytes,chunkIndex,chunkCount));
   const [frame]=result.chunks;
   const contentText=part.toString();
   assert.deepEqual(Buffer.from(contentText),part);
   const {structuredContent:proof}=await call({receipt:frame.emissionReceipt,contentText},'prism_verify_emission');
   assert.equal(proof.verified,true);
   frames.push(frame);
 }
 assert.deepEqual(frames,stagedBytes(path,contentType,bytes,maxChunkBytes).chunks);
 files.delete('translator.mjs');
 const artifacts=Array.from(files,([name,bytes])=>{
   const contentType=name.endsWith('.json')?'application/json':'text/javascript';
   return {path:'/artifacts/ledger-device/'+name,contentType,mediaType:contentType,contentText:bytes.toString()};
 });
 const {structuredContent:payload}=await call({artifacts},'prism_assemble_bundle');
 assert.equal(payload.assembled,true,JSON.stringify(payload.contradictions));
 assert.equal(payload.admissionPassed,true);
 assert.deepEqual(payload.contradictions,[]);
 const expected=artifacts.flatMap(a=>stagedBytes(a.path,a.contentType,Buffer.from(a.contentText),46000).chunks);
 assert.deepEqual(payload.chunks,expected);
 assert.deepEqual(payload.requiredChunkTags,expected.map(c=>c.tagSha256));
 const {structuredContent:proof}=await call({receipt:payload.emissionReceipt,
   contentText:JSON.stringify(payload.requiredChunkTags)},'prism_verify_emission');
 assert.equal(proof.verified,true);
 assert.equal(proof.computedContentBlake3,payload.emissionReceipt.outputBlake3);
 assert.equal(proof.computedSeal,payload.emissionReceipt.emissionTagSha256);
 assert.equal(proof.computedSeal,'c91ee2b561206ca17d6b0014497acc8c5410e82a6ebd27f75ce4d871bcefffd0');
 t.diagnostic(JSON.stringify({manifest:sha(files.get('participant.json')),frames:frames.length,chunks:expected.length,seal:proof.computedSeal}));
});
