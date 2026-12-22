import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {transportFromModels} from '../verifier/authoring.mjs';
import {checkFactorSeed} from '../verifier/check.mjs';
import {installFactor} from '../verifier/factor.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {bootstrap,edits} from './factor-inputs.mjs';
import {edits as readers} from './read-inputs.mjs';
const raw=readFileSync('build/factor-seed.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),bootstrap);
const seed=checkFactorSeed(raw);
assert.deepEqual([seed.assets,seed.releaseReady,seed.built.functions],[42,false,805]);
let doc=JSON.parse(raw);
const results=[{bundle:bootstrap,kernel:doc.manifest.sha256,functions:805}];
const log=readFileSync('build/factor-loop.log','utf8').trim().split('\n');
const asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const originals={},applied=[];
for(const [index,{value}] of edits.entries()){
 const [label,bundle,kernel]=log[index].split(' ');
 assert.equal(label,'Child');
 const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const last=Object.keys(source.runtime.services).at(-1);
 originals[value.source]=source.runtime.services[value.source];
 applied.push(value);
 const added=installFactor(source,lib,value);
 doc=transportFromModels(doc,source,lib,last,[added],(k,s)=>{
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   const report=rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
     asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
     s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,
     {profile:'evaluator-trial',edits:readers.map(e=>e.value),factor:{edits:applied,originals}});
   assert.deepEqual([report.recordChecks,report.transitionCases,report.functions],[4953,81,806+index]);
   assert.ok(k.functions.every(f=>f.derive&&!f.fragments&&!f.body));
   return bytes;
 });
 assert.equal(sha(JSON.stringify(doc)),bundle);
 results.push({bundle,kernel,functions:806+index,added});
 console.log('Rebuilt',added,bundle);
}
assert.equal(log[2],'Restored '+results.at(-1).bundle+' '+results.at(-1).kernel);
assert.equal(log[3],'Rejected 16 invalid or stale requests');
writeFileSync('build/factor-review.json',JSON.stringify({scope:'Pinned offline installation and two independently rebuilt children',results,releaseReady:false},null,2)+'\n');
writeFileSync('build/factor-child.json',JSON.stringify(doc));
