// A fresh candidate worker. The verifier sends HTTP requests only. The edge host has no network.
import fs from 'node:fs';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {mockTokeninfo,probeLedger} from './fixtures.mjs';
import {createHash} from 'node:crypto';
const lifecycle=process.argv[6]==='lifecycle';
const profile=lifecycle?fs.readFileSync('tests/chatgpt-client.json','utf8'):null;
let outboundCount=0;
const simulatedFetch=globalThis.fetch;
globalThis.fetch=(...args)=>{outboundCount++;
 if(lifecycle&&String(args[0])===JSON.parse(profile).client_id&&args[1]?.method==='GET')return Promise.resolve(new Response(profile,{headers:{'content-type':'application/json'}}));
 return simulatedFetch(...args)};
const raw=fs.readFileSync('build/bundle.json');
if(createHash('sha256').update(raw).digest('hex')!==process.argv[2])throw Error('Changed candidate');
const doc=JSON.parse(raw);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
kernel.publisherDirectory=fixtureDirectory();
if(doc.assets['/artifacts/edge-translator-shim.js'].bodyText.includes('workspaceLedger('))Object.assign(kernel,probeLedger());
const engine=process.argv[5]??'native';
if(!['native','portable'].includes(engine))throw Error('Unsupported execution engine');
kernel.compiled=engine==="portable"?{parsed:host.parseWasmPortable(kernel.wasmBytes)}:{mod:await WebAssembly.compile(kernel.wasmBytes)};
if(engine==='native'?!kernel.compiled.mod||kernel.compiled.parsed:!kernel.compiled.parsed||kernel.compiled.mod)
 throw Error('Unexpected engine fallback');
// Deliberately isolated, serial storage for the browser journey. Separate
// cold-engine tests exercise persistent SQLite transactions.
const grants=new Map();
let last=Promise.resolve();
const issuerBinding={publisher:'uor://uor.foundation',storage:{transaction(action){
 const perform=async()=>{
   const next=new Map(grants);
   const result=await action({get:key=>next.get(key),put:(key,value)=>next.set(key,value),delete:key=>next.delete(key),
     list:({prefix,end,limit})=>new Map([...next].filter(([k])=>k.startsWith(prefix)&&k<end).slice(0,limit))});
   grants.clear();for(const [key,value]of next)grants.set(key,value);
   return result;
 };
 const task=last.then(perform);last=task.catch(()=>{});return task;
}}};
let authorities;
process.on('message',async ({id,url,method,headers,body,fixture,grant,peerFault,at,key})=>{
 if(lifecycle&&Number.isSafeInteger(at)&&!id){
   Date.now=()=>at*1000;
   kernel.publisherDirectory=fixtureDirectory({subject:'uor://conformance',publicKey:{raw:key}});
   return;
 }
 if(process.argv[4]==='peer-fixture'){
   if(grant){
     if(grant.maintainerFixture===true&&process.argv[3]==='provider-fixture'){
       kernel.publisherDirectory=fixtureDirectory({subject:grant.subject,publicKey:{raw:grant.key},role:'maintainer'},...grant.contributorFixture?[{subject:'uor://studio-reviewer',publicKey:{raw:grant.contributorFixture},role:'contributor'}]:[]);
     }
     authorities=testAuthorities(grant);
     kernel.identityPeer=authorities.binding;
     process.send({keys:authorities.keys});
     return;
   }
   if(peerFault){
     const b=authorities.binding;
     b.fault=peerFault;
     b.peer.key=peerFault==='duplicate'?b.local.key:authorities.keys.peer;
     kernel.identityPeer=peerFault==='missing'?undefined:b;
     return;
   }
 }
 if(fixture&&process.argv[3]==='provider-fixture'){
   mockTokeninfo.set(fixture.token,fixture.claims);
   return;
 }
 try{
  if(process.memoryUsage().heapUsed>256*1024*1024)globalThis.gc?.();
  const path=new URL(url);
  if(path.origin!==(process.argv[7]??'https://prism.uor.foundation'))throw Error('Wrong origin');
  const req=new Request(path,{method,headers,body});
  const bound=(lifecycle||process.argv[3]==='provider-fixture')&&['/oauth/token','/mcp'].includes(path.pathname);
  const res=await host.runKernelRequest(bound?{...kernel,issuerBinding}:kernel,null,req,path);
  process.send({id,engine,outboundCount,roles:authorities?.calls.splice(0),status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 }catch(e){process.send({id,error:e.message})}
});
