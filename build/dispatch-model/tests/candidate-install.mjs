// Exercise exact candidate files in dedicated offline workers. The outbound
// fetch capability is scoped to one disposable SQLite ledger per worker.
import assert from 'node:assert/strict';
import {Worker,isMainThread,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {privateInventory} from './inventory-storage.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {openMaterialized} from '../publisher/materialized.mjs';
const files={
 'declared-runtime':'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909',
 'declared-runtime-measured':'497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb'
};
const sha=x=>createHash('sha256').update(x).digest('hex');
const origin='https://review.test';
async function exercise(name,db){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),files[name]);
 const image=JSON.parse(raw),edge=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
 await assert.rejects(openMaterialized(image,edge,sha(raw)),/Export 'workspaceLedger' is not defined/);
 const host=await loadHost(edge+'\nexport {ISSUER,INTEROP,verifyRekorEnvelope};');
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const subject='uor://test-review/agents/install',publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const publisherDirectory=fixtureDirectory({subject,role:'maintainer',publicKey:{raw:publicKeyRaw}});
 const keys={
   RS256:await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']),
   EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
 };
 const clients=['RS256','EdDSA'].map(algorithm=>({client_id:'test-'+algorithm,redirect_uri:'https://client.test/'+algorithm,algorithm}));
 const issuerBinding={publisher:host.ISSUER.publisher,clients,keys,get storage(){return db.storage}};
 let requests=0;
 globalThis.fetch=async(url,init)=>{
   const u=new URL(url);
   if(u.href!=='https://rekor.sigstore.dev'+u.pathname||!u.pathname.startsWith('/api/v1/'))return db.deny();
   requests++;
   return db.direct(url,init);
 };
 async function start(site){
   const decoded=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'publisher');
   assert.equal(decoded.assets.size,42);
   const compiled=await host.compileKernel(decoded.wasmBytes);
   const kernel={...decoded,compiled,manifest:image.manifest,publisherDirectory,issuerBinding};
   return (path,init={})=>{
     const url=new URL(path,site);
     assert.equal(url.origin,site);
     return host.runKernelRequest(kernel,'',new Request(url,init),url);
   };
 }
 let serve=await start(origin);
 async function rpc(name,args={}){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
   const res=await serve('/mcp',{method:'POST',headers:{authorization,'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
   assert.equal(res.status,200);
   const {result,error}=await res.json();
   assert.ok(result&&!result.isError,error?.message??result?.structuredContent?.code);
   return result.structuredContent;
 }
 const workspace=await rpc('get_workspace');
 assert.equal(workspace.version,'1.52.0');
 assert.ok(requests>0);
 const path='/genesis-header.json';
 const [chunk]=(await rpc('prism_encode_uorc_stage',{path,contentType:'application/json',contentBase64:Buffer.from(image.assets[path].bodyText).toString('base64'),chunkIndex:0,chunkCount:1,maxChunkBytes:38000})).chunks;
 const d={payloadType:'application/vnd.in-toto+json',payloadBase64:chunk.payloadBase64,publicKeyRaw,
   signatureBase64:sign(null,Buffer.from(chunk.dssePaeBase64??chunk.paeBase64,'base64'),privateKey).toString('base64')};
 const result=await rpc('execute_graphql',{query:'mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',variables:{d}});
 assert.equal(result.data?.stageReleaseArtifact?.artifactUuid,'3f28651b144fe93c'+sha(Buffer.from(d.payloadBase64,'base64')));
 assert.equal(db.writes(),1);
 await db.reopen();
 serve=await start(origin);
 assert.equal((await rpc('get_workspace')).revision,workspace.revision);
 const id=result.data.stageReleaseArtifact.artifactUuid;
 const read=async store=>(await store.direct('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
   {method:'POST',body:JSON.stringify({entryUUIDs:[id]})})).json();
 const rows=await read(db);
 assert.equal(rows.length,1);
 const entry=rows[0][id];
 assert.ok(entry.attestation.data===d.payloadBase64);
 const statement=await host.verifyRekorEnvelope(entry,new Set([publicKeyRaw]),true,()=>assert.fail());
 assert.equal(statement.predicate.path,path);
 const other=privateInventory();
 try{assert.deepEqual(await read(other),[])}finally{await other.close()}
 const metadata='/.well-known/openid-configuration';
 const discovery=await serve(metadata);
 assert.equal(discovery.status,503);
 const issuer=host.ISSUER.discovery.issuer;
 assert.equal(issuer,'https://prism.uor.foundation');
 assert.equal(host.INTEROP.audience,issuer);
 // Only the incoming Request URL changes. The worker has no network fetch.
 const localControl=await start(issuer);
 const positive=await localControl(metadata);
 assert.equal(positive.status,200);
 assert.equal((await positive.json()).issuer,issuer);
 console.log(name,'one signed record survived restart, independent ledger empty, ledger calls',requests,
   'private discovery',discovery.status,'in-process issuer control',positive.status);
}
if(isMainThread){
 for(const name of Object.keys(files))await new Promise((resolve,reject)=>{
   const worker=new Worker(new URL(import.meta.url),{workerData:name});
   worker.once('error',reject);
   worker.once('exit',code=>code?reject(Error('Worker exit '+code)):resolve());
 });
}else{
 const db=privateInventory();
 try{await exercise(workerData,db)}finally{await db.close()}
}
