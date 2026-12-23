// Repeat both generations on one engine, then compare what each generation
// executes. No ledger or saved bundle is involved, so the digests are
// independent of the journey.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {boot,loadHost} from './runtime.mjs';
import {asset,replaceWidth,reviseWidth} from './chunk-policy-inputs.mjs';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function runEngineComparison(bundleBytes,engine){
 assert.ok(['native','portable'].includes(engine),'Choose native or portable');
 const bytes=Buffer.isBuffer(bundleBytes)?bundleBytes:Buffer.from(bundleBytes);
 const parsed=JSON.parse(bytes);
 const host=await loadHost(parsed.assets['/artifacts/edge-translator-shim.js'].bodyText);
 async function machine(bundle){
   const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
   const call=await boot(host,wasmBytes,assets,engine==='portable');
   return {call,rebuild:(view,edits)=>call({action:'rebuild_workspace',context:{view,expectedSource:bundle.manifest.sourceBlake3,...edits?{edits}:{}}})};
 }
 const generate=async({rebuild},edits)=>{
   const {isError,structuredContent:r}=await rebuild('bundle',edits);
   assert.ok(!isError,r.code);assert.equal(r.releaseReady,false);
   return r.bundle;
 };
 const parent=await machine(parsed);
 const model=JSON.parse(parsed.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const first=[records[0],replaceWidth(model.runtime.services['compiler.chunks'])],second=[records[1],reviseWidth];
 const parentRefusals=[];
 for(const edits of [[second[0]],[second[1]],second]){
   const {isError,structuredContent}=await parent.rebuild('bundle',edits);
   assert.ok(isError);parentRefusals.push(structuredContent.code);
 }
 const child=await generate(parent,first),running=await machine(child);
 const grandchild=await generate(running,second);
 const contentText='Ω'.repeat(23005),generations=[];
 for(const [generation,machineAt,raw] of [['parent',parent,bytes],['first',running,JSON.stringify(child)],['second',await machine(grandchild),JSON.stringify(grandchild)]]){
   const widths=[];
   for(const [p,maxChunkBytes] of [[asset],['/index.html'],[asset,1024],[asset,60001]]){
     for(const action of ['chunk_plan','chunk']){
       const {structuredContent:r}=await machineAt.call({action,path:p,contentText,...maxChunkBytes?{maxChunkBytes}:{}});
       assert.equal(r.chunkCount,Math.ceil(46010/r.maxChunkBytes));
       assert.equal(r.chunks.reduce((n,c)=>n+c.bytes,0),46010);
       widths.push({action,path:p,requested:maxChunkBytes??null,used:r.maxChunkBytes,chunks:r.chunkCount});
     }
   }
   generations.push({generation,bundleSha256:sha(raw),kernelSha256:JSON.parse(raw).manifest.sha256,widths});
 }
 return {engine,parentRefusals,generations};
}

const isMain=Boolean(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url));
if(isMain){
 const engine=process.argv[2];
 assert.ok(['native','portable'].includes(engine),'Choose native or portable');
 const report=await runEngineComparison(readFileSync('build/handoff-files-child.json'),engine);
 writeFileSync('build/self-generation-'+engine+'.json',JSON.stringify(report,null,2)+'\n');
 console.log(engine,report.generations.map(g=>g.bundleSha256));
}
