// Independent inverse comparison. Do not use the generator's expansion
// function or its shared rule constant to decide what changed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {verifyCompilerParts} from '../verifier/compiler-parts.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const service='compiler.intrinsicCatalog',library='/artifacts/prism-runtime-library.json';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
function read(name,hash){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),hash);
 const image=JSON.parse(bytes);
 const source=JSON.parse(image.assets[sourcePath].bodyText),lib=JSON.parse(image.assets[library].bodyText);
 const rule=source.runtime.services[service];
 return {image,source,lib,rule,actions:rule.actions.actions};
}
const old=read('platform-paths','7e0bf5e73702427a93435aae4759fdd83b49107b39a1d122d6fa2bd3a6080608');
const next=read('shared-plans','8c7abbdffd0fef0cfd49f37a7f9000f95d1e98ec7885947a65ed58a4769258e6');
const {terms}=next.actions.expandPlan;
const keys=Object.keys(terms);
assert.equal(keys.length,41);
const host=await loadHost(next.image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const pin=bytes=>host.blake3Hex(bytes);
const port=lib=>lib.kernel.functions.find(f=>f.service===service);
for(const {lib,source,rule} of [old,next]){
 assert.equal(source.library,'blake3:'+pin(pack(lib)));
 assert.deepEqual(port(lib).layouts,[pin(Buffer.from(canonical(rule)))]);
}
const forbidden=new Set([...Object.keys(old.actions.expandPlan.dictionary),
 ...old.lib.kernel.imports.map(([name])=>name),...old.lib.kernel.functions.flatMap(f=>[f.name,f.service])]);
const counts=new Map(keys.map(k=>[k,0]));
let depth=0;
function expand(x,path=[]){
 if(!x||typeof x!=='object')return x;
 if(!Array.isArray(x))return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,expand(v,path)]));
 if(!counts.has(x[0]))return x.map(v=>expand(v,path));
 assert.equal(x.length,1,'Arguments on a part');
 const key=x[0];
 assert.ok(!forbidden.has(key)&&!path.includes(key));
 counts.set(key,counts.get(key)+1);
 depth=Math.max(depth,path.length+1);
 return expand(terms[key],[...path,key]);
}
const actions=structuredClone(next.actions);
delete actions.expandPlan.terms;
for(const action of Object.values(actions)){
 for(const row of [action,...Object.values(action.variants??{})])if(row.body)row.body=expand(row.body);
}
assert.ok([...counts.values()].every(n=>n>0));
const plan=actions.expandPlan;
const link=plan.body.findIndex(step=>step[0]==='bind'&&step[1]==='link');
assert.ok(link>1);
// Derive the lookup from the original opcode table, using the same tag and
// plan pointer. The recursive call must forward all other arguments.
const kind=old.actions.expandPlan.body.find(step=>step[0]==='bind'&&step[1]==='kind');
const lookup=structuredClone(kind[2][1]);
assert.deepEqual(lookup[1][2],['literal','dictionary']);
lookup[1][2]=['literal','terms'];
const inserted=plan.body.splice(link-1,1)[0];
assert.deepEqual(inserted,['guard',['capture','row',lookup],
 ['sequence',['actionCall','compiler.expandPlan',['parameter',0],['parameter',1],['read','row'],['parameter',3]],['result',['unit']]]]);
assert.deepEqual(actions,old.actions);
console.log('Restored prior catalogue from 41 parts, maximum nesting',depth);
verifyCompilerParts(next.source,next.lib);
for(const key of keys){
 const altered=structuredClone(next.source);
 const changed=altered.runtime.services[service].actions.actions;
 // The interpreter reads a tag. The independent verifier must reject
 // any extra operand, even when it would not affect the runtime result.
 function extraOperand(node){
   if(!node||typeof node!=='object')return false;
   if(Array.isArray(node)&&node.length===1&&node[0]===key){
     node.push(['unit']);
     return true;
   }
   return Object.values(node).some(extraOperand);
 }
 assert.ok(extraOperand(changed));
 assert.throws(()=>verifyCompilerParts(altered,next.lib));
 const cycle=structuredClone(next.source);
 const cyclic=cycle.runtime.services[service].actions.actions.expandPlan.terms;
 cyclic[key]=['sequence',[key]];
 assert.throws(()=>verifyCompilerParts(cycle,next.lib),/Part inside itself/);
}
// Compile a second time with the same changed interpreter and all 41 parts
// expanded. No part lookup may change the emitted instruction stream.
plan.body.splice(link-1,0,inserted);
plan.terms={};
const kernel=await host.decodeKernelBundle(next.image,null,next.image.manifest.sha256,0,new Set(),'fixture');
next.rule.actions.actions=actions;
port(next.lib).layouts=[pin(Buffer.from(canonical(next.rule)))];
next.source.library='blake3:'+pin(pack(next.lib));
kernel.assets.set(library,{body:pack(next.lib)});
kernel.assets.set(sourcePath,{body:pack(next.source)});
const run=await boot(host,kernel.wasmBytes,kernel.assets,process.argv.includes('--portable'));
const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!reply.isError,reply.structuredContent.code);
const inline=reply.structuredContent.bundle;
assert.ok(inline.wasmBase64===next.image.wasmBase64,'Inlined program differs');
console.log('All 41 cycles and 41 extra operands refused. Inlined and named Wasm match',sha(Buffer.from(inline.wasmBase64,'base64')));
