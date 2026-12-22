import {loadHost,boot,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const digest=bytes=>'blake3:'+Buffer.from(blake3(Buffer.from(bytes))).toString('hex');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const raw=fs.readFileSync('build/bundle.json');
const doc=JSON.parse(raw);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const source=JSON.parse(doc.assets[sourcePath].bodyText);
const {documents}=source.runtime.controlPlane;
const expected=documents.map(x=>x.path);
assert.equal(expected.length,7);
const action='synthesize_control_plane';
const read=async(call,opts={})=>(await call({action,...opts})).structuredContent;
const results=[];
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
 const r=await read(call);
 assert.equal(r.synthesized,true);assert.equal(r.specVersion,source.version);
 assert.equal(r.ruleTableRankCount,42);assert.equal(r.standardCount,36);
 assert.equal(r.artifactCount,7);
 assert.deepEqual(Object.keys(r.artifacts),expected);
 const graphql=await call({query:'query { synthesizeControlPlane }',variables:{}},'execute_graphql');
 const projection=graphql.structuredContent?.data?.synthesizeControlPlane;
 assert.ok(projection?.artifacts,JSON.stringify(graphql.structuredContent).slice(0,155));
 const records=[];
 for(const {path,target} of documents){
   const item=r.artifacts[path];
   const {bodyText}=doc.assets[path];
   const b3=digest(bodyText);
   assert.equal(item.path,path);assert.equal(item.contentType,'application/json');
   assert.equal(item.bytes,Buffer.byteLength(bodyText));
   assert.equal(item.blake3,b3);
   assert.ok(item.contentText===bodyText,'Divergence at '+path);
   assert.ok(JSON.stringify(item.document)===bodyText);
   assert.equal(item.tagSha256,sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+b3));
   const key=item.document.modelKappa||item.document.kappa||b3;
   const emissionTagSha256=sha(['uor-emission-v1',key,'application/json',b3,'synthesizeControlPlane'].join(':'));
   const witness=item.emissionReceipt;
   assert.deepEqual(witness,{type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',
    admissionKernelVersion:doc.manifest.admissionKernelVersion,specVersion:source.version,graphqlOp:'synthesizeControlPlane',mediaType:'application/json',
    sourceModelKappa:key,outputBlake3:b3,target,emissionTagSha256});
   assert.deepEqual(projection.artifacts[path],item);
   records.push({path,bytes:item.bytes,b3,emissionTagSha256});
 }
 const rejected=[];
 for(const bad of [{targetVersion:'1.51.0'},{kernelSha256:'0'.repeat(64)},{kernelBytes:0},{kernelChunks:[]},{kernelBundleBlake3:'stale'}]){
   const error=await read(call,bad);
   assert.deepEqual(error,{synthesized:false,code:'REBUILD_WORKSPACE_REQUIRED'});
   rejected.push(Object.keys(bad)[0]);
 }
 results.push({engine:portable?'portable':'native',records,rejected});
}
assert.deepEqual(results[0].records,results[1].records);
assert.equal(capturedPosts.length,0);
fs.writeFileSync('build/plane-report.json',JSON.stringify({bundleSha256:sha(raw),results},null,2)+'\n');
console.log('7 control-plane documents, DSSE input tags and emission receipts agree on both engines and GraphQL. Rejected 5 stale or mixed revision inputs.');
