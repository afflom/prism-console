// Independent replay of the two operator checkpoints. The caller supplies
// the reviewed installation models. No candidate declarations are consulted.
import assert from 'node:assert/strict';
import {installFactor,recordBindingReview} from './factor.mjs';
import {replayChunkPolicy} from './chunk-policy.mjs';

const artifact='/artifacts/prism-workspace-source.json';
const records=[
 ['BuildLineage','CompilerIdentity',['sourceBlake3','kernelSha256']],
 ['CompilerIdentity','KernelIdentity',['kernelSha256']]
];
export function combinedDrafts(source,library,operations){
 assert.ok(Array.isArray(operations)&&[0,2,4].includes(operations.length),'Incomplete operator checkpoint');
 const src=structuredClone(source),lib=structuredClone(library);
 const rules=src.runtime.services,rows=lib.kernel.functions;
 const last=Object.keys(rules).at(-1),added=[],recordChanges=[];
 for(let i=0;i<operations.length;i+=2){
   const [parent,name,columns]=records[i/2];
   const intent={contract:'factor.record.v1',source:'compiler.record.'+parent,name,columns};
   assert.deepEqual(operations[i],{op:'defineProjection',value:intent});
   const ports=rows.filter(r=>r.service===intent.source);
   assert.equal(ports.length,1);
   recordChanges.push({intent,original:rules[intent.source],port:structuredClone(ports[0]),index:rows.length});
   added.push(installFactor(src,lib,intent));
   const edit=operations[i+1];
   assert.equal(edit.op,'setProjection');
   assert.equal(Object.hasOwn(edit,'path'),i===2);
   replayChunkPolicy(src,lib,edit);
   // The generic policy permits other artifacts and limits. These two
   // checkpoints cover only the source asset at the stated widths.
   const width=rules['compiler.chunks'].output.$branch[1].$let[1];
   assert.equal(width[0],'width');
   assert.deepEqual(width[1].$let[0],['policy',{artifacts:{[artifact]:i===0?32768:24576}}]);
 }
 return {src,lib,last,added,recordChanges,recordBindings:recordChanges.map(recordBindingReview)};
}
