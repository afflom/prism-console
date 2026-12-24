import {combinedBrowser} from '../verifier/combined-origin.mjs';
import {effectLedgers} from '../verifier/effect-ledgers.mjs';
// Replay the two unmodified fetch entry points against a disconnected DNS
// and transparency-log fixture. Active records model resolver inputs only.
// This does not convert a staged proposal into an approved release.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {bundleChunks} from '../verifier/publisher-head.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
import {recoverParent,parent} from '../verifier/publisher-parent.mjs';
import {verifyStagingClosure} from '../verifier/publisher-rehearsal.mjs';

import {pinnedImage} from '../verifier/publisher-images.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
const b64=b=>Buffer.from(b).toString('base64');
const edgePath='/artifacts/edge-translator-shim.js';
const manifestPath='/mcp-manifest.json';
export const origin='https://bridge.test';
export const edgeCallsPin='281b14b7f36527ae53a9737c75474b9814e4ae62bd5d2b107a8ac44ee6fb2972';
export const reviewPin='574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660';
export const ownedPin='6fc8df340d263315602d705caa52de1ba2618f455c1f6cd355df10cd88ad0bbe';
export const studioPin='433e8309da1c320265002606b6fb496717f14c7e93772fe8032abb9d8a9e4706';
export const controlPin='122632bf5cd65e6da4338ff88c6a1accc119af42e59992e76079a449e075320d';

export async function publisherResolver(raw,fixtureLedger,recovery,legacyCertificates,parentOnly=false,checkSlot,studio=false){
 const origin=studio?.fixtureIssuer||studio==='alternate'?'https://review.test':'https://bridge.test';
 const domain=new URL(origin).hostname;
 const reference=parentOnly==='fixture-directory'&&process.argv.includes('--parent-control')?controlPin:pinnedImage;
 const pins=new Map([['profile-fix','c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e'],['edge-calls',edgeCallsPin],['alternate','6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998'],[false,reference],[true,studioPin],['owned',ownedPin],['review',reviewPin],['peer','b8160a9262c1143399ca4800c1548e92aeb99275c10914ac459c1198bc8150aa'],['oauth','d404262ad19ae9902bb29e83da6165f1837590f7dd4567c43fb9511af1fe7d91']]);
 for(const [,label,,output] of effectLedgers)pins.set(label,output);
 pins.set('combined-browser-bound',combinedBrowser.projected);
 pins.set('issuer-bound','2b0322378581f74030ed89302dee1c676ede0bb971afc9bac57ddbb3ab59c211');
 pins.set('issuer-reviewed','dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6');
 pins.set('reviewed-fallback','a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385');
 pins.set('issuer-signing','3ebc4732dfd080c195132f09b1a5a8394e5e05e408f8d49721c895b996b1e0aa');
 pins.set('issuer-peer','9657c7658720a644db2f1d6f363b07c497b053e94a60f5ea814f88e307648ad6');
 if(studio?.receiverPin){
   assert.equal(parentOnly,'fixture-directory');
   assert.match(studio.receiverPin,/^[a-f0-9]{64}$/);
   pins.set(studio,studio.receiverPin);
 }
 if(studio?.fixtureIssuer) pins.set(studio,studio.fixtureIssuer);
 assert.ok(pins.has(studio),'Unknown Studio build');
 const closure=verifyStagingClosure({bundleBytes:raw,expectedBundleSha256:pins.get(studio),
   expectedAssetCount:42,expectedParentRevision:parent.revision});
 const bundle=JSON.parse(raw),archive=recoverParent(),previous=JSON.parse(archive);
 const live=Buffer.from(previous.assets[edgePath].bodyBase64,'base64');
 const successor=Buffer.from(bundle.assets[edgePath].bodyText);
 const ipns='isolated-resolver-fixture';
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const auth=publicKey.export({format:'jwk'}).x;
 const pem=b64(publicKey.export({type:'spki',format:'pem'}));
 const log=new Map(),index=new Map(),unknown=[];
 let reads=0,withheld,directoryReads=0;
 const snapshot=bundle.assets['/mcp-snapshot.json'];
 const {proposalIpns}=JSON.parse(snapshot.bodyText??Buffer.from(snapshot.bodyBase64,'base64'));
 const directory=previous.assets['/proposals.json'];
 const proposals=legacyCertificates?JSON.stringify({issuedCertificates:legacyCertificates}):
   directory.bodyText??Buffer.from(directory.bodyBase64,'base64');
 const readIpns=recovery||legacyCertificates;
 function record(tag,name,kind,predicate){
   const bytes=Buffer.from(JSON.stringify({_type:'https://in-toto.io/Statement/v1',
     subject:[{name,digest:{sha256:tag}}],predicateType:'https://uor.foundation/predicates/'+kind+'/v1',predicate}));
   const prefix=Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+bytes.length+' ');
   const sig=b64(sign(null,Buffer.concat([prefix,bytes]),privateKey));
   const id=sha(bytes);
   log.set(id,{logIndex:log.size+1,attestation:{data:b64(bytes)},
     body:b64(JSON.stringify({spec:{content:{envelope:{signatures:[{publicKey:pem,sig}]}}}}))});
   const hash='sha256:'+tag;
   index.set(hash,[...(index.get(hash)||[]),id]);
 }
 // No forwarding. Unrelated revision and account reads use tests/fixtures.mjs.
 globalThis.fetch=async (url,init={})=>{
   const u=new URL(url);
   if(u.origin==='https://dns.google'&&u.pathname==='/resolve'){
     const name=u.searchParams.get('name');
     if(name==='_uor.'+domain)return Response.json({Answer:[{data:'v=uor1;ipns='+ipns+';auth=ed25519:'+auth}]});
     if(name==='_dnslink.'+domain)return Response.json({Answer:[]});
   }
   // The old entry point reads its certificate directory over IPNS. Serve
   // only the selected fixture here, never a request header or private service.
   if(readIpns&&u.href==='https://delegated-ipfs.dev/routing/v1/ipns/'+proposalIpns)return new Response(null,{status:404});
   if(readIpns&&u.href==='https://ipfs.filebase.io/ipns/'+proposalIpns+'/proposals.json'){
     directoryReads++;
     return new Response(proposals,{headers:{'content-type':'application/json'}});
   }
   // The archived translator uses a single-entry GET for closure reads.
   // Resolve the exact record from the same disposable log as batch reads.
   if(parentOnly==='fixture-directory'&&u.origin==='https://rekor.sigstore.dev'&&(init.method??'GET')==='GET'
     &&/^\/api\/v1\/log\/entries\/[a-f0-9]{80}$/.test(u.pathname)){
     const id=u.pathname.split('/').pop();
     const result=await fixtureLedger(u.origin+'/api/v1/log/entries/retrieve',
       {method:'POST',body:JSON.stringify({entryUUIDs:[id]})});
     const [row]=await result.json();
     if(row?.[id])return Response.json(row);
   }
   if(u.origin==='https://rekor.sigstore.dev'&&init.method==='POST'){
     reads++;
     if(u.pathname==='/api/v1/index/retrieve'){
       const {hash}=JSON.parse(init.body);
       if(hash==="sha256:"+sha(ipns+"#uor-agent-delegations-v1"))return Response.json([]);
       if(hash===withheld)return Response.json([]);
       const ids=index.get(hash);
       if(ids)return Response.json(ids);
     }
     if(u.pathname==='/api/v1/log/entries/retrieve'){
       const ids=JSON.parse(init.body).entryUUIDs;
       if(ids.every(id=>log.has(id)))return Response.json(ids.map(id=>({[id]:log.get(id)})));
     }
     return fixtureLedger(url,init);
   }
   unknown.push(u.origin+u.pathname);
   return new Response(null,{status:404});
 };
 const headTag=sha(ipns+'#uor-edge-kernel-head-v1');
 function image(bytes,doc,version){
   const path='/kernel/uor-kernel-bundle.json';
   const chunks=version===parent.version?stagedBytes(path,'application/json',bytes,38500).chunks:bundleChunks(bytes);
   // Keep the fixture authority and head isolated. The successor's ordered
   // references are already bound to the reviewed SCM tags.
   const kernelChunks=chunks.map(c=>({tagSha256:version===parent.version?
     sha(ipns+'#uorc-chunk-v1:'+c.blake3):c.tagSha256,blake3:c.blake3}));
   const kernelSha256=doc.manifest.sha256;
   const head={version,kernelSha256,kernelBundleBlake3:digest(bytes),kernelChunks};
   return {count:chunks.length,orderedReferencesSha256:sha(canonical(kernelChunks)),last:'sha256:'+kernelChunks.at(-1).tagSha256,
     add(){for(const c of chunks){
       const {chunkIndex,chunkCount,blake3,uorcChunkBase64}=c;
       record(kernelChunks[chunkIndex].tagSha256,path,'uorc-chunk',{path,chunkIndex,chunkCount,blake3,uorcChunkBase64});
     }},
     select(sequence,kind='edge-kernel-head'){
       record(headTag,'uor://uor/containers/edge-kernel-head/'+kernelSha256,kind,{...head,sequence});
     }};
 }
 async function start(edge,portable=false){
   const tmp=mkdtempSync(join(tmpdir(),'prism-resolver-'));
   const path=join(tmp,'translator.mjs');
   let worker;
   try{
     writeFileSync(path,edge);
     worker=(await import(pathToFileURL(path))).default;
   }finally{rmSync(tmp,{recursive:true,force:true})}
   const send=(path,init={},bindings={})=>worker.fetch(new Request(new URL(path,origin),init),bindings);
   const wasm=globalThis.WebAssembly;
   let res;
   try{
     // The worker probes compile. Node's HTTP parser still needs instantiate.
     if(portable)globalThis.WebAssembly=Object.create(wasm,{compile:{value:undefined}});
     res=await send(manifestPath);
   }finally{globalThis.WebAssembly=wasm}
   assert.equal(res.status,200,JSON.stringify(unknown.slice(0,3)));
   assert.equal(res.headers.get('x-uor-genesis-substrate'),'dns-uor+rekor+uorc');
   return {send,manifest:Buffer.from(await res.arrayBuffer())};
 }
 const child=image(raw,bundle,'1.52.0');
 const parentManifest=Buffer.from(previous.assets[manifestPath].bodyBase64,'base64');
 const childManifest=Buffer.from(bundle.assets[manifestPath].bodyText);
 const summary={publisher:'uor://uor.foundation',parentRevision:parent.revision,bundleSha256:sha(raw),
   kernelSha256:bundle.manifest.sha256,assets:Object.keys(bundle.assets).length,chunks:child.count,orderedReferencesSha256:child.orderedReferencesSha256,
   inventoryDigest:closure.inventoryDigest,parentTranslator:sha(live),candidateTranslator:sha(successor)};
 let rollback;
 if(parentOnly){
   assert.ok(!recovery&&['archive','fixture-directory'].includes(parentOnly));
   let bytes=archive;
   if(parentOnly==='fixture-directory'){
     assert.ok(legacyCertificates);
     previous.assets['/proposals.json']={contentType:'application/json',bodyText:proposals};
     bytes=Buffer.from(JSON.stringify(previous));
   }
   const baseline=image(bytes,previous,parent.version);
   baseline.add();baseline.select(1);
 }else if(recovery){
   const baseline=image(archive,previous,parent.version);
   baseline.add();baseline.select(1);
   assert.ok((await start(live)).manifest.equals(parentManifest));
   await checkSlot?.('parent');
   child.add();child.select(2,'staged-edge-kernel-head');
   assert.ok((await start(live)).manifest.equals(parentManifest));
   await checkSlot?.('staged');
   withheld=child.last;child.select(3);
   assert.ok((await start(live)).manifest.equals(parentManifest));
   await checkSlot?.('missing');
   withheld=undefined;
   await checkSlot?.('active');
   rollback=async()=>{
     baseline.select(4);
     assert.ok((await start(live)).manifest.equals(parentManifest));
     await checkSlot?.('restored');
     assert.deepEqual(unknown,[]);
     assert.equal(directoryReads,1);
     return {legacyDirectoryReads:directoryReads,stagedRetainsParent:true,missingChunkRetainsParent:true,restoredParent:true};
   };
 }else{child.add();child.select(1)}
 async function open(engine){
   const {send,manifest}=await start(engine==='parent'?live:successor,engine==='portable');
   assert.ok(manifest.equals(parentOnly?parentManifest:childManifest));
   return send;
 }
 return {summary,open,rollback,unknown,get directoryReads(){return directoryReads},get reads(){return reads}};
}
