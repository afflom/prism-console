import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createPublicKey} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assets,rows,guestFixtures} from './inputs.mjs';
const dir=process.argv[2];
assert.ok(dir,'Usage: node publisher/recovery/checks.mjs OUTPUT_DIRECTORY');
const sha=b=>createHash('sha256').update(b).digest('hex');
const model=JSON.parse(readFileSync(new URL('routes.json',import.meta.url)));
const origin=model.origin;
const index=new Map(),heads=[];
const decode=b=>JSON.parse(Buffer.from(b,'base64'));
for(const [id,row] of Object.entries(rows)){
 const e=decode(row.attestation.data);
 for(const part of e.subject)index.set(part.digest.sha256,[id]);
 if(e.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&e.predicate.version==='1.52.0')heads.push(row);
}
assert.equal(heads.length,1);
const tag=sha('uor://uor/containers#pure-kappa-ledger-v1');
const pending='3f28651b144fe93c'+tag;
index.set(tag,[pending]);
const sig=decode(heads[0].body).spec.content.envelope.signatures[0];
const pub=createPublicKey(Buffer.from(sig.publicKey,'base64')).export({format:'jwk'});
const unknown=new Set(),missing=new Set();
const mapping=guestFixtures();
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init),url=new URL(req.url);
 if(['https://dns.google','https://cloudflare-dns.com'].includes(url.origin)){
   const name=url.searchParams.get('name');
   return Response.json({Answer:name==='_uor.prism.uor.foundation'?[{data:'v=uor1; auth=ed25519:'+pub.x}]:[]});
 }
 if(url.origin==='https://rekor.sigstore.dev'&&req.method==='POST'){
   const body=await req.json();
   if(url.pathname==='/api/v1/index/retrieve')return Response.json(index.get(body.hash.slice(7))??[]);
   if(url.pathname==='/api/v1/log/entries/retrieve')return Response.json(body.entryUUIDs.filter(id=>id!==pending).map(id=>({[id]:rows[id]})));
 }
 if(url.origin==='https://delegated-ipfs.dev')return new Response(null,{status:404});
 if(['ipfs.filebase.io','ipfs.orbitor.dev','dweb.link','ipfs.io'].includes(url.hostname)){
   const path=url.pathname.replace(/^\/ipns\/[^/]+/,'');
   if(assets[path])return new Response(assets[path].bodyText,{headers:{'content-type':assets[path].contentType}});
   if(Object.values(mapping).includes(path)){
     missing.add(path);
     return new Response(null,{status:404});
   }
 }
 unknown.add(url.hostname);throw Error('Unexpected upstream');
};
const text=file=>readFileSync(join(dir,file),'utf8');
assert.equal(sha(text('original-host.mjs')),model.sources.host.sha256);
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const request=(path,init)=>new Request(origin+path,init);
assert.equal(Object.keys(mapping).length,11);
assert.equal(Object.values(mapping).filter(path=>assets[path]).length,7);
const original=await import(pathToFileURL(resolve(dir,'original-host.mjs')));
for(const name of ['recovery.mjs','recovery-candidate.js']){
 const {default:host}=await import(name.endsWith('.js')?data(text(name)):pathToFileURL(resolve(dir,name)));
 const get=path=>host.fetch(request(path),{});
 const meta=await get('/recovery/release.json');
 assert.equal(meta.status,200);
 const report=await meta.json();
 assert.deepEqual(report,JSON.parse(text('release.json')));
 assert.equal(report.signedTranslator,false);
 for(const r of report.documents){
   const result=await get(r.path);
   assert.equal(result.status,200,r.path);
   const body=await result.text();
   assert.equal(sha(body),r.sha256);
   if(r.path===model.page){
     assert.equal(sha(body),'134cddb659a977834489448fa42df7e8cf19ba96710ab96ef671cdaac6fdb1af');
     for(const [,code] of body.matchAll(/<(?:script|style)>([\s\S]*?)<\/(?:script|style)>/g))
       assert.ok(result.headers.get('content-security-policy').includes(createHash('sha256').update(code).digest('base64')));
   }else{
     const doc=JSON.parse(assets[model.sources[r.source].path].bodyText);
     assert.deepEqual(JSON.parse(body),r.pointer?r.pointer.slice(1).split('/').reduce((o,key)=>o[key],doc):doc);
   }
 }
 const rpc=(method,params,handler=host)=>handler.fetch(request('/mcp',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),{});
 for(const [uri,path] of Object.entries(mapping)){
   const response=await rpc('resources/read',{uri});
   if(!assets[path]){
     const prior=await rpc('resources/read',{uri},original.default);
     assert.equal(response.status,prior.status);
     assert.equal(await response.text(),await prior.text());
     continue;
   }
   assert.equal(response.status,200);
   const reply=await response.json();
   assert.deepEqual(JSON.parse(reply.result.contents[0].text),JSON.parse(assets[path].bodyText));
 }
 assert.equal((await rpc('resources/read',{uri:'uor://uor/adrs'})).status,503);
 assert.equal((await rpc('tools/call',{name:'get_workspace',arguments:{}})).status,503);
 assert.equal((await rpc('tools/call',{name:'resolve_resource',arguments:{uri:'uor://uor/adrs'}})).status,503);
 console.log(name,report.documents.length+1,'verified recovery paths, 7 exact public MCP resources, 4 unchanged unavailable documents, 3 preserved 503s');
}
assert.deepEqual([...unknown],[]);
assert.deepEqual(missing,new Set(Object.values(mapping).filter(path=>!assets[path])));
// Exercise byte drift and pass-through using a narrow instrumented boundary.
const wrapper=text('recovery.mjs');
let seen=[],bad='';
const aliases=new Map(Object.values(model.sources).map(v=>[origin+v.path,v.path]));
globalThis.fetch=async(...args)=>{
 seen.push(args);
 const path=aliases.get(args[0].url);
 if(!path)return new Response(null,{status:404});
 if(bad==='missing')throw Error('Offline');
 return new Response(assets[path].bodyText+(bad===path?' ':''));
};
const {default:stub}=await import(data(wrapper.replace("import host from './original-host.mjs';","const host={fetch:globalThis.fetch};")));
const env=Object.freeze({test:true});
for(const p of ['/mcp','/graphql','/oauth/token','/recovery?query=1','/recovery/not-a-route','/mcp-snapshot.json','/recovery']){
 const requestArg=request(p,p==='/recovery'?{method:'POST'}:{});
 seen=[];
 await stub.fetch(requestArg,env);
 assert.equal(seen.length,1);
 assert.equal(seen[0][0],requestArg);assert.equal(seen[0][1],env);
}
for(const changed of [...aliases.values(),'missing']){
 bad=changed;seen=[];
 const result=await stub.fetch(request('/recovery',{headers:{'x-test-marker':'never-forward'}}),env);
 assert.equal(result.status,503);
 assert.equal((await result.json()).error,bad==='missing'?'RECOVERY_SOURCE_UNAVAILABLE':'RECOVERY_RELEASE_CHANGED');
 for(const [req,empty] of seen){
   assert.equal(req.method,'GET');assert.deepEqual([...req.headers],[]);assert.deepEqual(empty,{});
 }
}
console.log('Preserved seven passthroughs. Refused three digest changes and missing sources. No request data forwarded.');
