import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import {clientFixtureSha256,reviewCapabilityVectors} from '../verifier/capability-vectors.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const clientFile=new URL('./chatgpt-client.json',import.meta.url);
export async function replayCapabilityReport(raw){
 const bundle=JSON.parse(raw);
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const client=JSON.parse(readFileSync(clientFile));
 const ids=['client.document','client.loopback','client.secret','resource.origin','issuer.binding',
   'runtime.accepted','runtime.externalRejected','media.accepted','media.noRefusalRejected','manifest.coverage','observer.coverage'];
 const engines=[],previous=globalThis.fetch;
 let metadata,requests=[];
 globalThis.fetch=async url=>{
   requests.push(String(url));
   assert.equal(String(url),client.client_id);
   return Response.json(metadata??{},{status:metadata?200:404});
 };
 try{
   for(const portable of [false,true]){
     const cases=[];
     engines.push({engine:portable?'portable':'native',cases});
     const assets=new Map(decoded.assets);
     const call=await boot(host,decoded.wasmBytes,assets,portable);
     for(const [label,doc,extra] of [
       ['client fixture',client,[]],
       ['missing',null,['client.document']],
       ['identifier',{...client,client_id:'https://another.example/client.json'},['client.document']],
       ['secret',{...client,client_secret:'forbidden'},['client.document']],
       ['issuer',client,['issuer.binding']],
     ]){
       metadata=doc;requests=[];
       if(label==='issuer'){
         const path='/artifacts/oauth-protocol-model.json',old=assets.get(path);
         const changed=JSON.parse(bundle.assets[path].bodyText);
         changed.authorizationServerMetadata.issuer='https://another.example';
         const text=JSON.stringify(changed);
         assets.set(path,{...old,bodyText:text,body:Buffer.from(text)});
       }
       const result=(await call({},'prism_replay_vectors')).structuredContent;
       const failed=result.checks.filter(x=>!x.pass).map(x=>x.id).sort();
       assert.deepEqual(result.checks.map(x=>x.id),ids);
       assert.deepEqual(failed,[...extra].sort(),label);
       assert.equal(result.allPassed,failed.length===0);
       const graph=(await call({query:'query { replayPrismVectors }',variables:{}},'execute_graphql')).structuredContent;
       assert.deepEqual(graph.data.replayPrismVectors,result);
       assert.deepEqual(requests,[client.client_id,client.client_id]);
       const summarize=r=>({checks:r.checks.map(x=>[x.id,x.pass]),allPassed:r.allPassed,passed:r.replayedChecksPassed,fetched:r.externalCimdFetched});
       cases.push({label,mcp:summarize(result),graphql:summarize(graph.data.replayPrismVectors)});
     }
   }
 }finally{globalThis.fetch=previous}
 assert.deepEqual(engines[0].cases,engines[1].cases);
 const report={bundleSha256:sha(raw),kernelSha256:sha(decoded.wasmBytes),clientSha256:sha(readFileSync(clientFile)),
   scope:'Isolated metadata fixture and candidate vectors',engines};
 reviewCapabilityVectors(report,{bundleSha256:sha(raw),kernelSha256:sha(decoded.wasmBytes)},clientFixtureSha256);
 return report;
}
