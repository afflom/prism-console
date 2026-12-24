// Shared 1.52 public release replay. Every unrecognized request fails locally.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const evidence=JSON.parse(readFileSync(new URL('./verification.json',import.meta.url)));
const fixture=path=>fileURLToPath(new URL('../../cloudflare/'+path,import.meta.url));
const checked=(path,sha)=>{
 const bytes=readFileSync(fixture(path));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
 return JSON.parse(bytes);
};
const client=checked('verification/oauth-client-test.json','091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd');
const {client_id,redirect_uris:[redirect_uri]}=client;
const decode=base64=>JSON.parse(Buffer.from(base64,'base64'));

// Only the two identical, independently pinned public model bodies are used
// from the archived bundle. The host, kernel and rule table come from 1.52.
const releaseAssets=JSON.parse(readFileSync(new URL('../../../build/bundle.json',import.meta.url))).assets;
const publicModels=new Map();
for(const [name,digest] of [
 ['oauth-protocol-model','204835af3b191414eeccb5d11d335fe025d4f625b2e18c3d1246f59feab51c2a'],
 ['admission-observer-model','2fdfbcff905c16e8ceea3951ac420c3bd7e1b79e61af201feaecbef12512142e']
]){
 const path='/artifacts/'+name+'.json';
 const text=releaseAssets[path].bodyText;
 assert.equal(createHash('sha256').update(text).digest('hex'),digest);
 publicModels.set(path,text);
}
function offline(t){
 assert.equal(evidence.logSha256,'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const rows=checked('verification/public-log.json',evidence.logSha256);
 const index=new Map(),heads=[],unexpected=[];
 for(const [id,row] of Object.entries(rows)){
   const entry=decode(row.attestation.data);
   for(const part of entry.subject)index.set(part.digest.sha256,[id]);
   if(entry.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&
      entry.predicate.version==='1.52.0')heads.push(row);
 }
 assert.equal(heads.length,1);
 // The private directory is consulted only on a populated ledger lookup.
 // Supply a disposable index entry with pending retrieval, no real accounts.
 const tag=createHash('sha256').update(evidence.parent.uri+'#pure-kappa-ledger-v1').digest('hex');
 const synthetic='3f28651b144fe93c'+tag;
 assert.ok(!index.has(tag));
 index.set(tag,[synthetic]);
 let lookupCount=0;
 const signatures=decode(heads[0].body).spec.content.envelope.signatures;
 assert.equal(signatures.length,1);
 const key=createPublicKey(Buffer.from(signatures[0].publicKey,'base64')).export({format:'jwk'});
 assert.equal(key.crv,'Ed25519');
 t.mock.method(globalThis,'fetch',async(input,options)=>{
   const request=new Request(input,options),url=new URL(request.url);
   if(url.href===client_id&&request.method==='GET')return Response.json(client);
   if(['https://dns.google','https://cloudflare-dns.com'].includes(url.origin)){
     const name=url.searchParams.get('name');
     return Response.json({Answer:name==='_uor.prism.uor.foundation'?[{data:'v=uor1; auth=ed25519:'+key.x}]:[]});
   }
   if(url.origin==='https://rekor.sigstore.dev'&&request.method==='POST'){
     const body=await request.json();
     if(url.pathname==='/api/v1/index/retrieve'){
       if(body.hash==='sha256:'+tag)lookupCount++;
       return Response.json(index.get(body.hash.slice(7))||[]);
     }
     if(url.pathname==='/api/v1/log/entries/retrieve')
       return Response.json(body.entryUUIDs.filter(id=>id!==synthetic).map(id=>({[id]:rows[id]})));
   }
   if(url.origin==='https://delegated-ipfs.dev'&&request.method==='GET')return new Response(null,{status:404});
   if(request.method==='GET'&&['ipfs.filebase.io','ipfs.orbitor.dev','dweb.link','ipfs.io'].includes(url.hostname)){
     const path=url.pathname.replace(/^\/ipns\/[^/]+/,'');
     if(publicModels.has(path))return new Response(publicModels.get(path),{headers:{'content-type':'application/json'}});
   }
   unexpected.push(url.hostname);
   throw Error('External fetch forbidden');
 });
 t.after(()=>assert.deepEqual(unexpected,[]));
 return {head:Buffer.from(heads[0].attestation.data,'base64'),lookups:()=>lookupCount};
}

export {offline,fixture,evidence,client_id,redirect_uri,publicModels};
