// Verify each restricted MCP result by deriving its full transport from the
// original seed and the ordered review inputs. No descendant files needed.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const integrated=process.argv.includes('--integrated');
const audit=integrated||process.argv.includes('--audit');
const workspace=audit||process.argv.includes('--workspace');
const publication=workspace||process.argv.includes('--publication');
const {edits,bootstrap,steps}=await import(integrated?'./integrated-inputs.mjs':audit?'./audit-inputs.mjs':workspace?'./workspace-inputs.mjs':publication?'./publication-inputs.mjs':'./sequence.mjs');
const start=integrated?24:audit?16:workspace?24:publication?19:24;
const prefix=integrated?'build/integrated':audit?'build/audit':workspace?'build/workspace':publication?'build/publication':'build/combined';
import {expectedBundle} from '../verifier/authoring.mjs';
import {rebuild} from '../verifier/kernel.mjs';
const read=p=>readFileSync(p,'utf8');
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const seed=read(prefix+(workspace?'-seed.json':'.json'));
assert.equal(sha(seed),bootstrap);
const {assets,manifest}=JSON.parse(seed);
const asset=n=>JSON.parse(assets['/artifacts/'+n+'.json'].bodyText);
const machines=asset('console-ui-model').builtInPrisms;
const vectors=JSON.parse(assets['/simd-lowering-manifest.json'].bodyText);
const caps=asset('runtime-capabilities');
const logs=read(prefix+(publication?'-loop.log':'.log')).trim().split('\n');
assert.equal(logs.length,workspace?steps.length+1:edits.length+2);
assert.equal(logs.pop(),'Cold replay matched');
const results=[];
for(const [n,line] of logs.entries()){
 const i=workspace?steps[n]:n;
 const [index,name,hash,wasm]=line.split(' ');
 assert.equal(index,String(i));
 assert.equal(name,i?edits[i-1].value.contract:'bootstrap');
 const assemble=(kernel,source)=>{
   source=structuredClone(source);
   const selector=source.graph.contextSchema.properties.edits.items.properties.service;
   assert.deepEqual(selector,{type:"string"});
   selector.enum=Object.keys(source.runtime.services);
   assert.equal(kernel.functions.filter(f=>!f.derive).length,start-i);
   let bytes;
   const b=rebuild(kernel,machines,source.graph.transport.partBytes,wasm,caps,vectors,source.graph.identityKeys,manifest.admissionKernelVersion,source,x=>bytes=x,audit?'audit':workspace?'workspace':publication?'publication':false);
   assert.equal(b.recordChecks,4950);
   assert.equal(b.transitionCases,81);
   return bytes;
 };
 if(!i)assemble(asset('prism-runtime-library').kernel,asset('prism-workspace-source'));
 const expected=i?expectedBundle(seed,edits.slice(0,i).map(e=>e.value),assemble):JSON.parse(seed);
 assert.equal(expected.manifest.sha256,wasm);
 assert.equal(sha(JSON.stringify(expected)),hash);
 results.push({step:i,name,bundle:hash,kernel:wasm,inherited:start-i,assets:Object.keys(expected.assets).length,records:4950,transitions:81});
 console.log(name,hash);
}
if(publication)assert.equal(results.at(-1).bundle,sha(read(prefix+'-child.json')));
else assert.equal(results.at(-1).bundle,JSON.parse(read('build/authoring-review.json')).revisions[1].bundle);
writeFileSync(prefix+'-review.json',JSON.stringify({scope:'Offline development. No publisher activity.',results},null,2)+'\n');
