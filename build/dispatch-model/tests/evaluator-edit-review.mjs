import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {transportFromModels} from '../verifier/authoring.mjs';
import {planProjection} from '../verifier/plan.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {bootstrap,edits,restore} from './evaluator-inputs.mjs';
import {edits as readers} from './read-inputs.mjs';
const raw=readFileSync('build/evaluator-child.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),bootstrap);
const parent=JSON.parse(raw);
const log=readFileSync('build/evaluator-loop.log','utf8').trim().split('\n');
assert.equal(log.length,2);
const [label,bundle,kernel]=log[0].split(' ');
assert.equal(label,'Child');
assert.equal(log[1],'Restored '+bootstrap+' '+parent.manifest.sha256);
const asset=(doc,name)=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
function derive(doc,intent,wasm){
 const source=asset(doc,'prism-workspace-source'),lib=asset(doc,'prism-runtime-library');
 const {slot,definition,property,binding}=planProjection(intent.value,source.runtime);
 assert.equal(lib.kernel.functions[slot].service,binding.service);
 source.runtime.services[binding.service]=definition;source.runtime[property]=intent.value;
 lib.kernel.functions[slot]=binding;
 return transportFromModels(doc,source,lib,Object.keys(source.runtime.services).at(-1),[],wasm);
}
const results=[{bundle:bootstrap,kernel:parent.manifest.sha256}];
const expected=derive(parent,edits[0],(k,s)=>{
 const resolved=structuredClone(s);
 resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
 let bytes;
 const report=rebuild(k,asset(parent,'console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
    asset(parent,'runtime-capabilities'),JSON.parse(parent.assets['/simd-lowering-manifest.json'].bodyText),
    s.graph.identityKeys,parent.manifest.admissionKernelVersion,resolved,x=>bytes=x,{profile:'evaluator-trial',edits:readers.map(e=>e.value)});
 assert.deepEqual([report.recordChecks,report.transitionCases,report.functions],[4953,81,804]);
 assert.ok(k.functions.every(f=>f.derive&&!f.fragments&&!f.body));
 return bytes;
});
assert.equal(sha(JSON.stringify(expected)),bundle);
results.push({bundle,kernel});
const reverse=derive(expected,restore,Buffer.from(JSON.parse(raw).wasmBase64,'base64'));
assert.equal(sha(JSON.stringify(reverse)),bootstrap);
writeFileSync('build/evaluator-edit-review.json',JSON.stringify({scope:'Restricted offline model edit and reverse',results,releaseReady:false},null,2)+'\n');
console.log('Independent reconstruction matched the edit and reversal',bundle);
