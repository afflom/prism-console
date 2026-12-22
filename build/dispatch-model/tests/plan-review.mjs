// From one pinned seed and explicit high-level author choices, reproduce
// both possible direct descendants and compare the full transport bytes.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {bootstrap,choices} from './plan-inputs.mjs';
import {edits as readers} from './read-inputs.mjs';
import {expectedBundle} from '../verifier/authoring.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {planProjection,verifyAuxiliaries} from '../verifier/plan.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/plan-seed.json','utf8'),seed=JSON.parse(raw);
assert.equal(sha(raw),bootstrap);
const log=readFileSync('build/plan-loop.log','utf8').trim().split('\n');
assert.equal(log.length,5);
assert.equal(log[0],'Nine refused changes '+bootstrap);
assert.equal(log[4],'Reverse edit restored the exact child');
const [child,revision]=[1,3].map(n=>log[n].split(' '));
assert.equal(log[2],'Cold rebuild matched '+child[1]);
assert.equal(sha(readFileSync('build/plan-child.json')),child[1]);
const asset=n=>JSON.parse(seed.assets['/artifacts/'+n+'.json'].bodyText);
const results=[];
for(const [index,[name,bundle,wasm]] of [['seed',bootstrap,seed.manifest.sha256],child,revision].entries()){
 const edit=index?choices[2-index].value:null;
 const assemble=(kernel,source)=>{
   const resolved=structuredClone(source);
   const selector=resolved.graph.contextSchema.properties.edits.items.properties.service;
   assert.deepEqual(selector,{type:'string'});selector.enum=Object.keys(resolved.runtime.services);
   let bytes;
   const report=rebuild(kernel,asset('console-ui-model').builtInPrisms,source.graph.transport.partBytes,wasm,
    asset('runtime-capabilities'),JSON.parse(seed.assets['/simd-lowering-manifest.json'].bodyText),
    source.graph.identityKeys,seed.manifest.admissionKernelVersion,resolved,x=>bytes=x,{profile:'plan-trial',edits:readers.map(e=>e.value)});
   assert.deepEqual([report.recordChecks,report.transitionCases,report.functions],[4950,81,804]);
   assert.equal(kernel.functions.filter(f=>!f.derive).length,index?14:15);
   return bytes;
 };
 if(!index)assemble(asset('prism-runtime-library').kernel,asset('prism-workspace-source'));
 const expected=index?expectedBundle(raw,edit,assemble):seed;
 assert.equal(Object.keys(expected.assets).length,42);
 if(index===1){
   const actual=JSON.parse(readFileSync('build/plan-child.json'));
   for(const key in expected.assets)assert.equal(sha(JSON.stringify(expected.assets[key])),sha(JSON.stringify(actual.assets[key])),key);
 }
 assert.equal(sha(JSON.stringify(expected)),bundle,'Transport disagreement at '+name);
 results.push({name,bundle,kernel:wasm,assets:42,records:4950,transitions:81,inherited:index?14:15});
 console.log(name,bundle);
}
const model=asset('prism-workspace-source'),library=asset('prism-runtime-library');
const {runtime}=model;
for(const change of [{columns:['schema']},{columns:['schema','compiler.publish']},{authority:true},{slot:455}])
 assert.throws(()=>planProjection({...choices[1].value,...change},runtime));
const template=runtime.projectionContracts[choices[1].value.contract];
template.binding.observers.apply.target=479;
assert.throws(()=>planProjection(choices[1].value,runtime));
library.kernel.functions[802].dependencies.push('compiler.publish');
assert.throws(()=>verifyAuxiliaries({},library.kernel,runtime.services));
writeFileSync('build/plan-review.json',JSON.stringify({scope:'Offline development only',results,rejectedSubstitutions:6,releaseReady:false},null,2)+'\n');
