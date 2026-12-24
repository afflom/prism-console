import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {declaredDigest} from './measurement-images.mjs';
import {boot,loadHost} from './runtime.mjs';
import {clientFixtureSha256,reviewCapabilityVectors} from '../verifier/capability-vectors.mjs';
const workspace=process.argv.includes('--workspace');
const profile=['driver-instructions','proposal-review','testnet-workflow','testnet-policy','testnet-selection','testnet-receipts','range-operators','operator-authoring','standards-records','testnet-console','page-authoring','form-contract','rebind','named-routes','protocol','sealed','cuts','route','interface'].find(name=>process.argv.includes('--'+name+'-seed'));
const read=p=>fs.readFileSync(p),raw=read(profile?'build/'+profile+'-seed.json':'build/bundle.json'),bundle=JSON.parse(raw);
const reviewed=workspace?JSON.parse(read('build/workspace-review.json')):null;
if(workspace)assert.equal(createHash('sha256').update(raw).digest('hex'),reviewed.reviewedChild);
if(profile){
 const {interfaceSeed}=await import('../verifier/interfaces.mjs');
 assert.equal(createHash('sha256').update(raw).digest('hex'),['rebind','form-contract','page-authoring','testnet-console','standards-records','driver-instructions','proposal-review','testnet-workflow','testnet-policy','testnet-selection','testnet-receipts','range-operators','operator-authoring'].includes(profile)?(await import('./'+profile+'-inputs.mjs')).installation:profile==='named-routes'?(await import('./named-routes-inputs.mjs')).bootstrap:profile==='protocol'?(await import('../verifier/protocol.mjs')).protocolSeed:profile==='sealed'?(await import('../verifier/sealed.mjs')).sealedSeed:profile==='cuts'?(await import('../verifier/browser-release.mjs')).cutSeed:profile==='route'?(await import('../verifier/routes.mjs')).routeSeed:interfaceSeed);
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const client=JSON.parse(read('tests/chatgpt-client.json')),previous=globalThis.fetch;
const engines=[];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const declared=declaredDigest(sha(raw));
let metadata,requests=[];
globalThis.fetch=async url=>{
 requests.push(String(url));
 assert.equal(String(url),client.client_id);
 return Response.json(metadata??{},{status:metadata?200:404});
};
const ids=['client.document','client.loopback','client.secret','resource.origin','issuer.binding','runtime.accepted','runtime.externalRejected','media.accepted','media.noRefusalRejected','manifest.coverage','observer.coverage'];
try{
 for(const portable of [false,true]){
  const cases=[];
  engines.push({engine:portable?'portable':'native',cases});
  const assets=new Map(d.assets);
  const call=await boot(host,d.wasmBytes,assets,portable);
  for(const [label,doc,extra] of [
   ['client fixture',client,[]],['missing',null,['client.document']],['identifier',{...client,client_id:'https://another.example/client.json'},['client.document']],
   ['secret',{...client,client_secret:'forbidden'},['client.document']],['issuer',client,['issuer.binding']]
  ]){
   metadata=doc;requests=[];
   if(label==='issuer'){
     const path='/artifacts/oauth-protocol-model.json',old=assets.get(path);
     const changed=JSON.parse(bundle.assets[path].bodyText);
     changed.authorizationServerMetadata.issuer='https://another.example';
     const text=JSON.stringify(changed);assets.set(path,{...old,bodyText:text,body:Buffer.from(text)});
   }
   const result=(await call({},'prism_replay_vectors')).structuredContent;
   const failed=result.checks.filter(x=>!x.pass).map(x=>x.id).sort();
   assert.deepEqual(result.checks.map(x=>x.id),ids);
   if(declared)assert.deepEqual(failed,[...extra].sort(),label);
   else if(workspace)assert.deepEqual(failed.filter(id=>id!=='runtime.accepted'),[...extra].sort(),label);
   else assert.deepEqual(failed,[...extra,'runtime.accepted'].sort(),label);
   assert.equal(result.replayedChecksPassed,ids.length-failed.length);
   assert.equal(result.allPassed,failed.length===0,'Overall result differs from the named checks');
   assert.equal(result.externalCimdFetched,!!doc);
   const graph=(await call({query:'query { replayPrismVectors }',variables:{}},'execute_graphql')).structuredContent;
   assert.deepEqual(graph.data.replayPrismVectors,result);
   assert.deepEqual(requests,[client.client_id,client.client_id]);
   const summarize=r=>({checks:r.checks.map(x=>[x.id,x.pass]),allPassed:r.allPassed,passed:r.replayedChecksPassed,fetched:r.externalCimdFetched});
   cases.push({label,mcp:summarize(result),graphql:summarize(graph.data.replayPrismVectors)});
  }
  console.log(portable?'Portable':'Native',cases[0].mcp.passed,'of',ids.length,'checks passed over MCP and GraphQL');
 }
}finally{globalThis.fetch=previous}
assert.deepEqual(engines[0].cases,engines[1].cases);
const report={bundleSha256:sha(raw),kernelSha256:sha(d.wasmBytes),clientSha256:sha(read('tests/chatgpt-client.json')),
 scope:'Isolated metadata fixture and candidate vectors',engines};
if(workspace||declared){
 const subject=workspace?{bundleSha256:reviewed.reviewedChild,kernelSha256:reviewed.kernel}
   :{bundleSha256:sha(raw),kernelSha256:sha(d.wasmBytes)};
 const replay=reviewCapabilityVectors(report,subject,clientFixtureSha256);
 if(declared)assert.deepEqual(replay.failed,[]);
}
fs.writeFileSync(profile?'build/'+profile+'-capability.json':'build/capability-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Bundle SHA-256',report.bundleSha256);
