// Reconstruct every consumer, link, function, component, manifest and asset
// from the pinned seed and two typed requests. Ignore the candidate's layouts.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {seed,edits} from './read-inputs.mjs';
import {installReads,deriveReads,verifyReads} from '../verifier/read-service.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {rebuild} from '../verifier/kernel.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/read-seed.json');
assert.equal(sha(raw),seed);
const ref=JSON.parse(raw),asset=n=>JSON.parse(ref.assets['/artifacts/'+n+'.json'].bodyText);
const readNames=edits.map(e=>e.value);
const rows=process.argv.includes('--seed')?['0 '+seed+' '+ref.manifest.sha256]:readFileSync('build/read-loop.log','utf8').trim().split('\n');
if(rows.length!==1)assert.equal(rows.pop(),'Two new readers, 11 refused edits, cold reproduction matched');
if(!process.argv.includes('--seed'))assert.equal(rows.length,3);
const results=[];
for(const [n,line] of rows.entries()){
 const [step,hash,wasm]=line.split(' ');assert.equal(+step,n);
 const specs=readNames.slice(0,n);
 const src=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const prev=Object.keys(src.runtime.services).at(-1);
 const added=installReads(src,lib,specs);
 const assemble=(kernel,source)=>{
   const resolved=structuredClone(source);
   const selector=resolved.graph.contextSchema.properties.edits.items.properties.service;
   assert.deepEqual(selector,{type:'string'});selector.enum=Object.keys(resolved.runtime.services);
   let bytes;
   const report=rebuild(kernel,asset('console-ui-model').builtInPrisms,source.graph.transport.partBytes,wasm,
     asset('runtime-capabilities'),JSON.parse(ref.assets['/simd-lowering-manifest.json'].bodyText),
     source.graph.identityKeys,ref.manifest.admissionKernelVersion,resolved,x=>bytes=x,{profile:'read-trial',edits:specs});
   assert.deepEqual([report.recordChecks,report.transitionCases,report.functions],[4950,81,800+n]);
   return bytes;
 };
 if(!n)assemble(lib.kernel,src);
 const expected=n?transportFromModels(JSON.parse(raw),src,lib,prev,added,assemble):ref;
 const attributes=Object.keys(expected.assets);assert.equal(attributes.length,42);
 if(n===2){
   const final=JSON.parse(readFileSync('build/read-child.json'));
   assert.equal(sha(JSON.stringify(final)),hash);
   for(const path of attributes)assert.equal(sha(JSON.stringify(expected.assets[path])),sha(JSON.stringify(final.assets[path])),path);
 }
 assert.equal(sha(JSON.stringify(expected)),hash,'Unexpected bundle at step '+n);
 results.push({step:n,bundle:hash,kernel:wasm,added,assets:42,records:4950,transitions:81});
 console.log(n,hash,added);
}
if(!process.argv.includes('--seed')){
 const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 installReads(source,lib,readNames);
 const check=(k,s)=>verifyReads({'compiler:compiler.assetBody':{}},k,s,readNames);
 const k=lib.kernel,s=source.runtime.services;
 check(k,s);
 for(const apply of [
    (k,s)=>s['compiler.reader.EncodedAsset'].output.$get[1]='bodyText',
    k=>k.functions[563].dependencies.reverse(),
    k=>k.functions[800].context.push('account'),
    k=>k.functions[801].dependencies.push('compiler.publish'),
    k=>k.functions[800].layouts=k.functions[801].layouts,
    (k,s)=>s['compiler.assetBody'].output.$branch.reverse()
 ]){
   const kernel=structuredClone(k),services=structuredClone(s);
   apply(kernel,services);assert.throws(()=>check(kernel,services),{code:'ERR_ASSERTION'});
 }
 assert.throws(()=>deriveReads([{...readNames[0],slot:448}]),{code:'ERR_ASSERTION'});
 writeFileSync('build/read-review.json',JSON.stringify({scope:'Independent offline development trial only',results,
   rejectedSubstitutions:7,releaseReady:false},null,2)+'\n');
}
