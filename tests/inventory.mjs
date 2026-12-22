// Change only the declared summary and rebuild via the resident compiler.
// Temporary exports expose the support function without modifying its body.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
const bytes=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(bytes);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const contextPath='/artifacts/agent-operating-context.json',path='/mcp-snapshot.json',binding='/artifacts/prism-runtime-library.json';
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
async function compile(change){
 const next=structuredClone(source),models=next.models;
 const snap=models[path],profile=models['/artifacts/standards-catalog.json'].prisms[0];
 change(snap,snap.prismSummaries[0],profile,models['/mcp-manifest.json'].graphqlSchema.mandatoryFacets,models[contextPath]);
 const assets=new Map(base.assets);assets.set(sourcePath,{body:Buffer.from(JSON.stringify(next))});
 const call=await boot(host,base.wasmBytes,assets);
 return call({action:'rebuild_workspace',context:{view:'bundle'}});
}
const bad='INVALID_PRISM_INVENTORY',mismatch='PRISM_INVENTORY_MISMATCH',conflict='INCONSISTENT_PRISM_SUMMARY';
const rejected=[];
for(const [reason,edit] of [
 [bad,s=>s.prisms={}],[bad,s=>s.prismSummaries.pop()],[bad,s=>s.prismSummaries=[]],
 [mismatch,s=>s.prismSummaries[1]=s.prismSummaries[0]],[mismatch,(_,r)=>r.uri='wrong'],
 [mismatch,(_,r)=>r.admissionSpecVersion='1.51.0'],[mismatch,(_,r)=>r.operator='wrong'],
 [conflict,(_,r)=>r.facetBitmask=0],[conflict,(_,r)=>r.complete=false],
 [conflict,(_,r)=>delete r.inSpec],[conflict,(_,r,p)=>delete p.facets.uml],
 ['STALE_PRISM_SUMMARY',(_,r,p,f,c)=>c.prismCount=12],
 ['STALE_PRISM_SUMMARY',(_,r,p,f,c)=>c.allPrismsInSpec=true],
 ['UNKNOWN_PRISM_STANDARD',(_,r,p)=>p.facets.api=['unlisted.standard']],
 ['INVALID_PRISM_FACETS',(_,r,p,names)=>names[1]=names[0]]
]){
 const result=await compile(edit);
 assert.equal(result.isError,true,reason);
 assert.deepEqual(result.structuredContent,{generated:false,code:reason});
 rejected.push(reason);
}
const edited=await compile((_,row)=>Object.assign(row,{complete:false,inSpec:false,facetBitmask:0}));
assert.ok(!edited.isError,edited.structuredContent.code);
const child=edited.structuredContent.bundle;
assert.notEqual(child.manifest.sha256,bundle.manifest.sha256);
const runs=[];
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:12<<20});
for(const b of [bundle,child]){
 const {kernel}=JSON.parse(b.assets[binding].bodyText);
 const pos=kernel.functions.findIndex(x=>x.service==='inventory.populate');
 assert.ok(pos>=0);
 const wat=convert('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const instrument=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "probe" (func '+(pos+kernel.imports.length)+')))');
 const published=JSON.parse(b.assets[path].bodyText);
 const context=JSON.parse(b.assets[contextPath].bodyText);
 const {prismCount,allPrismsInSpec,uri}=context;
 const decoded=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
 assert.equal(prismCount,published.prismSummaries.length);
 assert.equal(allPrismsInSpec,b===bundle);
 assert.deepEqual(published.prisms,Object.fromEntries(published.prismSummaries.map(r=>[r.prism,r])));
 for(const engine of ['native','portable']){
   const call=await boot(host,decoded.wasmBytes,decoded.assets,engine==='portable');
   const resolved=(await call({uri},'resolve_resource')).structuredContent;
   const plane=(await call({action:'synthesize_control_plane'})).structuredContent;
   const synthesized=JSON.parse(plane.artifacts[contextPath].contentText);
   assert.deepEqual(resolved,context);
   assert.deepEqual(synthesized,context);
   const h=host.createHostEnv(),module=engine==='portable'?{parsed:host.parseWasmPortable(instrument)}:await host.compileKernel(instrument);
   const instance=await host.instantiateKernel(module,h.imports);h.attach(instance);
   const response={prisms:{}};
   const changed=instance.exports.probe(h.alloc(response));
   assert.equal(changed,1);assert.deepEqual(response.prisms,published.prisms);
   const retained={prisms:{partial:{complete:false}}};
   for(const data of [response,retained,{},{prisms:null},{prisms:[]}]){
     const before=structuredClone(data);
     assert.equal(instance.exports.probe(h.alloc(data)),0);assert.deepEqual(data,before);
   }
   runs.push({engine,changed,contextDigests:[context.kappa,resolved.kappa,synthesized.kappa],prismCount,allPrismsInSpec,entries:Object.keys(response.prisms).length,first:response.prisms['access-control']});
 }
}
const report={bundleSha256:createHash('sha256').update(bytes).digest('hex'),childKernel:child.manifest.sha256,
 childSource:child.manifest.sourceBlake3,rejected,runs};
fs.writeFileSync('build/inventory-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Both engines preserved the incomplete inventory fork and left existing entries untouched. Rejected',rejected.length,'inconsistent inventories.');
