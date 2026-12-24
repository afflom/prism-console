import {pathToFileURL} from 'node:url';
// Test the combined translator against explicit decisions, independent of
// any earlier worker. The only network is the in-memory ledger fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import {caches,releaseLedgers} from './release-ledgers.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js';
async function fixture(image){
 const host=await loadHost(image.assets[edge].bodyText+'\nexport {resolveEdgeKernel,'+caches.join(',')+'};');
 const {entry,types,tag,wasm,parties,observe,frame}=releaseLedgers(host.blake3Hex);
 const b3=x=>'blake3:'+host.blake3Hex(x);
 const raw=k=>parties[k].raw;
 const w={ledger:new Map(),documents:new Map(),names:new Map(),dns:{authKeys:[raw('maintainer')]},visits:[[0,false]],faults:[]};
 let id=0;
 function put(hash,index,who,type,payload,fault){
   const uuid=(++id).toString(16).padStart(64,'0');
   const row={...entry(who,type,payload,fault),logIndex:index};
   w.ledger.set(hash,[...w.ledger.get(hash)??[],[uuid,row]]);
   return uuid;
 }
 function bundle(number){
   const bytes=wasm(number),manifest={number,kernelArtifact:'edge.wasm',sha256:sha(bytes)};
   return {manifest,wasmBase64:bytes.toString('base64'),assets:{}};
 }
 function head(number,who='maintainer',version='1.2.3',mode='whole'){
   const pkg=bundle(number),kernelSha256=pkg.manifest.sha256;
   const payload={version,kernelSha256};
   if(mode.startsWith('parts')){
     const bytes=Buffer.from(JSON.stringify(pkg));
     payload.kernelBundleBlake3=b3(bytes);
     payload.kernelChunks=[bytes.subarray(0,40),bytes.subarray(40)].map((part,i)=>{
       const hash=sha('part'+i);
       put(hash,i,i&&mode==='parts-other'?'stranger':who,types.chunk,{uorcChunkBase64:frame(part).toString('base64')});
       return {tagSha256:hash,blake3:i&&mode==='parts-mismatch'?b3(bytes):b3(part)};
     });
   }else{
     put(tag('#uor-edge-kernel-blob-v1:'+kernelSha256),number,who,types.release,mode==='mismatch'?bundle(99):pkg);
   }
   put(tag('#uor-edge-kernel-head-v1'),number,who,types.head,payload,mode==='bad'?'signature':null);
 }
 const grant=(index,role='operator',issuer='maintainer',revoke=false,fault)=>
   put(tag('#uor-agent-delegations-v1'),index,issuer,revoke?types.revoke:types.grant,{role,agentPublicKeyRaw:raw('operator')},fault);
 const fallback=()=>put(tag('#uor-edge-kernel-v1'),30,'maintainer',types.release,bundle(30));
 function directory(...rows){
   w.names.set('k51certs','/ipfs/certs');
   w.documents.set('/ipfs/site/genesis-header.json',{certIpns:'k51certs'});
   w.documents.set('/ipfs/certs/proposals.json',fixtureDirectory(...rows.map(row=>({
     issuer:'uor://uor',role:'maintainer',subject:'uor://certified.example',publicKey:{raw:raw('certified')},...row
   }))));
 }
 function site(digest){
   const {manifest}=bundle(40);
   if(digest!=='correct')manifest.sha256=digest;
   w.documents.set('/ipfs/site/edge-kernel-manifest.json',manifest);
   w.documents.set('/ipfs/site/edge.wasm',wasm(40));
 }
 async function expect(label,numbers){
   const {outcomes,log}=await observe(host,w);
   assert.deepEqual(outcomes.map(o=>o?.error??o?.manifest?.number??null),numbers,label);
   return log;
 }
 return {w,head,grant,fallback,site,directory,expect};
}
export async function checkRefresh(image,seconds){
 const {w,head,expect}=await fixture(image);
 const at=seconds*1000;
 head(1);
 w.visits=[[0,false],[at-1,false],[at,false],[2*at,true]];
 let changed=false;
 w.answer=(i,kind)=>{
   if(i>0&&!changed&&kind==='index/retrieve'){head(2);changed=true}
 };
 const log=await expect('refresh and offline retention at '+seconds,[1,1,2,2]);
 const segments=log.join('\n').split('visit');
 assert.equal(segments[2].trim(),'');
 assert.match(segments[3],/POST/);
 assert.match(segments[4],/POST/);
}
async function check(image){
 let cases=0;
 for(const [version,want] of [['1.2.4',2],['v1.2.5',2],['1.2.3',1],['1.2.2',1],['1.3.4',1],['2.2.4',1],['1.2.x',1],['1.2',1]]){
   const {head,grant,expect}=await fixture(image);
   head(2,'operator',version);head(1);grant(1);
   await expect(version,[want]);cases++;
 }
 for(const kind of ['missing','contributor','untrusted','revoked','restored','empty','partial','no baseline']){
   const {w,head,grant,expect}=await fixture(image);
   if(kind!=='no baseline')head(1);
   head(2,'operator','1.2.4');
   if(kind==='contributor')grant(1,'contributor');
   if(kind==='untrusted')grant(1,'operator','stranger');
   if(kind==='no baseline')grant(1);
   let dropped=false;
   if(['revoked','restored','empty','partial'].includes(kind)){
     // Put the newest grant first in the restored case to force log ordering.
     if(kind==='restored')grant(30);
     grant(1);
     if(kind==='partial')for(let i=2;i<=10;i++)grant(i);
     const lastId=grant(20,'operator','maintainer',true,kind==='empty'?'empty':null);
     if(kind==='partial')w.answer=(_,kind,q)=>{
       if(kind==='entries/retrieve'&&q.entryUUIDs.includes(lastId)){
         dropped=q.entryUUIDs.length===1;
         return Response.json([]);
       }
     };
   }
   await expect(kind,[kind==='no baseline'?null:kind==='restored'?2:1]);
   if(kind==='partial')assert.ok(dropped,'missing batch must be requested separately');
   cases++;
 }
 for(const mode of ['whole','bad','mismatch','parts','parts-other','parts-mismatch']){
   const {head,fallback,site,expect}=await fixture(image);
   head(1,'maintainer','1.2.3',mode);fallback();site('correct');
   await expect(mode,[['whole','parts'].includes(mode)?1:30]);cases++;
 }
 for(const digest of ['correct',undefined,'0'.repeat(64)]){
   const {site,expect}=await fixture(image);
   site(digest);await expect('site '+digest,[digest==='correct'?40:null]);cases++;
 }
 for(const kind of ['current','DNS','contributor','revoked','duplicate']){
   const {w,directory,head,expect}=await fixture(image);
   if(kind!=='DNS')w.dns.authKeys=[];
   const row=kind==='contributor'?{role:'contributor',attestedClaims:[{role:'maintainer'}]}:{revoked:kind==='revoked'};
   directory(...kind==='duplicate'?[row,{revoked:true}]:[row]);
   head(3,'certified');
   await expect(kind,[kind==='current'?3:null]);cases++;
 }
 await checkRefresh(image,300);
 console.log(cases,'signed ledger and site cases plus 300s refresh');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const bytes=readFileSync('build/transaction-editor.json');
 assert.equal(sha(bytes),'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
 const image=JSON.parse(bytes);
 await check(image);
 const compile=WebAssembly.compile;
 try{WebAssembly.compile=undefined;await check(image)}finally{WebAssembly.compile=compile}
}
