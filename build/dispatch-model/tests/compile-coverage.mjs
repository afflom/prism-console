// Compare both engines with an independent coverage calculation. The
// counterfactual source below stays in memory and cannot produce a verdict.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {checkObservations,compileCoverage} from '../verifier/compile-coverage.mjs';
import {reviewCompileTargets} from '../verifier/compile-targets.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const raw=readFileSync('build/combined-live.json','utf8'),image=JSON.parse(raw);
const hash=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const pin='6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be';
assert.equal(hash(raw),pin);
const read=path=>JSON.parse(image.assets[path].bodyText);
const source=read(sourcePath),library=read('/artifacts/prism-runtime-library.json');
const path='/artifacts/runtime-capabilities.json',rule='/artifacts/uorc-rule-table-v1.json';
const caps=read(path),table=read(rule);
const baseline={modeledFunctions:832,importedOrMixed:0,inheritedHandlers:0,inPrismRuntimeComplete:false,graphicalAuthoringOnly:false};
const check=(s=source,l=library,c=caps,t=table,r=baseline)=>compileCoverage(raw,s,l,c,t,r);
assert.deepEqual(check(),baseline);
for(const [k,v] of Object.entries(baseline)){
 assert.throws(()=>check(source,library,caps,table,{...baseline,[k]:typeof v==='boolean'?!v:v+1}),/Inconsistent runtime coverage/);
}
for(const key of ['inPrismRuntimeComplete','graphicalAuthoringOnly']){
 const changed=structuredClone(source);
 changed.models[path][key]=true;
 assert.throws(()=>check(changed),/Stale/);
 for(const value of [null,0,'false',undefined]){
   changed.models[path][key]=value;
   assert.throws(()=>check(changed),assert.AssertionError);
 }
 assert.throws(()=>check(source,library,{...caps,[key]:true}),/Stale runtime capabilities/);
}
assert.throws(()=>check(source,library,caps,{...table,inPrismRuntimeComplete:true}),/Stale rule table/);
for(const change of [{derive:''},{body:[]},{fragments:[]}]){
 const functions=library.kernel.functions.slice();
 functions[0]={...functions[0],...change};
 assert.throws(()=>check(source,{...library,kernel:{functions}}),/Inconsistent runtime coverage/);
}
const pins={bindings:'426a385547bf6200cf7ce248b8ade5832eadd87a13d28b8b05e9557cfa968df4',
 fields:'adca68eb95419fbdde6ab64da787eca2d7a2c44d6de8d2b72cdde7400712b9f5',
 isolation:'a1db5fa31e6ea0d472dc694ccd3a3a71a07f25008ad3c8fb1bcbb95f43e3f35a'};
const reports={};
for(const name of Object.keys(pins))reports[name]=readFileSync('../../docs/evidence/authority-runtime/review-'+pin+'-'+name+'.json');
checkObservations(raw,source,{reports,pins});
for(const name of Object.keys(pins)){
 assert.throws(()=>checkObservations(raw,source,{reports,pins:{...pins,[name]:null}}),/Missing or unreviewed/);
 const changed=JSON.parse(reports[name]);
 if(name==='isolation')changed[1].denied.pop();
 else changed.controls.pop();
 const bytes=Buffer.from(JSON.stringify(changed));
 assert.throws(()=>checkObservations(raw,source,{reports:{...reports,[name]:bytes},pins:{...pins,[name]:hash(bytes)}}),assert.AssertionError);
}
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const base=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
for(const claimed of [false,true]){
 const input=structuredClone(source);
 if(claimed){
   const model=input.models[path];
   model.inPrismRuntimeComplete=model.graphicalAuthoringOnly=true;
   delete model.modelKappa;
   model.modelKappa=digest(canonical(model));
 }
 const body=Buffer.from(JSON.stringify(input));
 const assets=new Map(base.assets);
 assets.set(sourcePath,{...assets.get(sourcePath),body});
 for(const portable of [false,true]){
   const call=await boot(host,base.wasmBytes,assets,portable);
   const result=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:digest(body)}});
   assert.ok(!result.isError,result.structuredContent?.code);
   const receipt=result.structuredContent;
   assert.deepEqual(receipt.runtimeCoverage,{...baseline,inPrismRuntimeComplete:claimed,graphicalAuthoringOnly:claimed});
   const bytes=JSON.stringify(receipt.bundle);
   if(claimed){
     assert.throws(()=>reviewCompileTargets(bytes,receipt),/Unreviewed application callbacks/);
   }else{
     assert.ok(bytes===raw);
     assert.deepEqual(reviewCompileTargets(bytes,receipt).telemetry.coverage,baseline);
   }
   console.log(portable?'portable':'native',claimed?'unsupported claim refused':'coverage matched');
 }
}
