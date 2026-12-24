// Signed namespace, local and peer projections against the measured worker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const image=JSON.parse(readFileSync('build/bundle.json'));
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'test');
const {audience,route,maxAgeSeconds,observations}=JSON.parse(image.assets[sourcePath].bodyText).runtime.interop;
kernel.publisherDirectory=fixtureDirectory();
kernel.compiled=await host.compileKernel(kernel.wasmBytes);
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x,subject='uor://fixture-holder';
function send(path,data,headers={}){
 const url=new URL(path,audience);
 return host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)}),url);
}
async function ask(query,variables){
 const r=await send('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}});
 const {data,errors}=(await r.json()).result.structuredContent;
 assert.ok(!errors,JSON.stringify(errors));
 return data;
}
const {prepareAccountEnrollmentStatement:p}=await ask('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'fixture-holder',pk:key});
const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
 signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),privateKey).toString('base64')};
const {registerUserAccount}=await ask('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
assert.equal(registerUserAccount.enrolled,true);
const failures=[];
for(const [i] of observations.entries()){
 for(const name of ['revoked','different','bad-signature','absent'])failures.push([name+'-'+i,i+1]);
}
for(const fault of ['expired','ttl','stale','wrong-namespace','reflection','wrong-origin','unavailable'])failures.push([fault,3]);
failures.push(['future',2],['changed',4],['wrong-step',4],['moved',4]);
const cases=[[15],[16],[30],[31],...failures.map(([fault,count])=>[maxAgeSeconds,fault,count])];
for(const portable of [false,true]){
 if(portable)kernel.compiled={parsed:host.parseWasmPortable(kernel.wasmBytes)};
 for(const [lifetime,fault,count] of cases){
   const {binding,calls}=testAuthorities({subject,key,lifetime});
   binding.fault=fault;
   kernel.identityPeer=binding;
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
   const r=await send(route,{nonce:randomBytes(32).toString('base64url')},{authorization});
   const expected=fault==='unavailable'?503:fault||lifetime>maxAgeSeconds?403:200;
   assert.equal(r.status,expected,JSON.stringify({lifetime,fault,calls}));
   if(fault)assert.deepEqual(calls,observations.slice(0,count),fault);
   if(!r.ok){
     const result=await r.json();
     assert.equal(result.verdict,expected===503?'incomplete':'failed');
     assert.equal(result.statements,undefined);
   }
   if(r.ok){
     assert.equal((await r.json()).verdict,'verified');
     assert.deepEqual(calls,['namespace','local','peer','namespace']);
   }
 }
 console.log(portable?'portable':'native','max age',maxAgeSeconds,'checked four lifetimes and',failures.length,'projection failures');
}
