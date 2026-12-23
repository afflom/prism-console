// Independently exercise the installed guest projection and the emitted
// dispatcher. The in-memory export is for inspecting the existing slot only.
import {recoveryBinding} from '../verifier/recovery.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import {edgeProtocol} from '../verifier/protocol.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {exerciseExecEffect,loadEmittedExecEffect} from './effect-harness.mjs';
const combined=process.argv[2]==='--routed-headers';
assert.ok(process.argv.length===2||process.argv.length===3&&combined);
const raw=readFileSync(combined?'build/routed-headers.json':'build/effect-routes.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(raw),combined?'6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9':'34bf6d5663db1544fd6b5779ef0dc07166bf2b2baed0dae19b3800a8a034e31f');
const image=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const source=JSON.parse(image.assets[sourcePath].bodyText),{runtime}=source;
const {kernel,drivers}=JSON.parse(image.assets[library].bodyText);
const text=image.assets[edge].bodyText;
const policy=runtime.edgeEffectPolicy;
const matches=await exerciseExecEffect(text,policy);
assert.equal(matches.opsExercised,10);
const calls=[];
const {execEffect}=loadEmittedExecEffect(text,{
 PRIVATE_DIRECTORY:runtime.directory,
 directoryEffect:()=>{calls.push('private');return 'private'},
 fetchImmutable:async()=>{calls.push('asset');return null},
 resolveIpnsCid:async()=>'cid',
 TE:new TextEncoder(),
 verifyEd25519:async key=>{calls.push('signature');return key==='valid'},
 acceptsGrantee:async(e,k,c,a)=>{calls.push('grant');return a==='approved'}
});
const protectedPath=runtime.directory.path;
for(const op of ['fetch_cid','fetch_ipns']){
 for(const path of [protectedPath,protectedPath.slice(1)])assert.equal(await execEffect({op,path},'cid'),'private');
 assert.equal((await execEffect({op,path:protectedPath+'.other'},'cid')).ok,false);
}
assert.deepEqual(calls,['private','private','asset','private','private','asset']);
assert.deepEqual((await execEffect({op:'fetch_cid_batch',paths:[protectedPath]})).results,['private']);
// The shared lookup path must not cross publisher boundaries. An
// IPNS miss may not use the current CID's chunk manifest or fallback.
const events=[];
const lookup=loadEmittedExecEffect(text,{
 PRIVATE_DIRECTORY:runtime.directory,TD:new TextDecoder(),bytesToB64:b=>Buffer.from(b).toString('base64'),
 resolveChunkedAsset:async spec=>{events.push('chunk');return spec},
 resolveIpnsCid:async key=>{events.push(key);return 'other-cid'},
 fetchImmutable:async cid=>{events.push(cid);return null}
}).execEffect;
const chunk={body:Buffer.from('local'),contentType:'text/plain'};
const assets={assets:new Map(),chunkManifest:new Map([['/part',chunk]])};
assert.equal((await lookup({op:'fetch_cid',path:'part'},'local-cid',assets)).bodyText,'local');
assert.equal((await lookup({op:'fetch_ipns',ipns:'remote',path:'part'},'local-cid',assets)).status,502);
assert.deepEqual(events,['chunk','remote','other-cid']);
const prefix=policy.delegatedPrefix;
for(const [key,input,authorization,ok,checks] of [
 ['valid','plain',null,true,['signature']],
 ['bad',prefix+'token','approved',false,['signature']],
 ['valid',prefix+'token',null,false,['signature','grant']],
 ['valid',prefix+'token','approved',true,['signature','grant']]
]){
 calls.length=0;
 const result=await execEffect({op:'ed25519_verify',publicKeyRaw:key,text:input},null,null,authorization);
 assert.deepEqual(result,{ok});
 assert.deepEqual(calls,checks);
}
console.log('Ten operations, private lookups and signed grant routing passed');

const alter=[
 p=>delete p.routes,p=>p.routes.pop(),p=>p.routes[0].operations.pop(),
 p=>p.routes[0].match='prefix',p=>p.routes[0].operand[1]='publisher',
 p=>p.routes[1].field='url',p=>p.routes[1].action='directory',
 p=>p.routes[1].operations.push('fetch'),p=>p.routes.reverse(),
 p=>p.delegatedPrefix='untrusted',p=>p.fetch.retryAttempts=0
];
const policies=alter.map(change=>{
 const modified=structuredClone(policy);
 change(modified);
 const next={...runtime,edgeEffectPolicy:modified};
 assert.throws(()=>edgeProtocol(next),assert.AssertionError);
 return next;
});
const changed=structuredClone(runtime);
changed.services['compiler.edgeHost'].output.checks.at(-1).unless.$all.at(-1).$all.at(-1).$equal[1].$canonical.routes.pop();
assert.throws(()=>edgeProtocol(changed),/Changed effect route guard/);
const edited=structuredClone(policy);
edited.fetch.retryAttempts=3;
edited.fetch.timeoutMs=25000;
edited.cache.defaultTtlSec=7;
const service=kernel.functions.findIndex(f=>f.service==='compiler.edgeHost');
assert.ok(service>=0);
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:24<<20});
const wat=convert('print',Buffer.from(image.wasmBase64,'base64')).toString();
const probe=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "probe" (func '+(service+kernel.imports.length)+')))');
const host=await loadHost(text+'\nexport {createHostEnv,instantiateKernel};');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(probe)}:await host.compileKernel(probe);
 const instance=await host.instantiateKernel(mod,env.imports);
 env.attach(instance);
 const {memory}=instance.exports,frame=880000;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 const parts=env.alloc({...drivers,policies:recoveryBinding(source)});
 function project(model){
   view.setUint32(frame,0xffffffff,true);
   instance.exports.probe(frame,parts,env.alloc(model));
   return word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
 }
 for(const model of policies)assert.equal(project(model),'INVALID_RELEASE_SELECTION');
 for(const model of [runtime,{...runtime,edgeEffectPolicy:edited}]){
   const result=project(model);
   assert.ok(Array.isArray(result));
   const worker=result.join('');
   if(model===runtime)assert.equal(sha(worker),sha(text));
   assert.ok(worker.includes(edgeProtocol(model)));
   await exerciseExecEffect(worker,model.edgeEffectPolicy);
 }
 console.log(portable?'Portable':'Native',policies.length,'refusals and both policy projections passed');
}

// The consumer must agree in the emitted worker and the library. Changing
// both copies together must still be detected by the independent inventories.
const select=rows=>rows.find(row=>row.entry==='execEffect').callbacks;
const review=runtimeReview(image);
const rows=select(review.callbacks.modules.find(m=>m.path===edge).rows);
assert.deepEqual(rows,select(edgeCallbackInventory(image).rows));
assert.equal(rows.length,1);
assert.equal(rows[0].name,'execEffect');
for(const [before,after] of [
 ['action==="directory"','action==="missing"'],
 ['ok && action==="verifyGrant"','false && action==="verifyGrant"']
]){
 const swapped=structuredClone(image);
 const lib=JSON.parse(swapped.assets[library].bodyText);
 function change(value){
   assert.equal(value.split(before).length,2);
   return value.replace(before,after);
 }
 lib.drivers.edgeHost[3]=change(lib.drivers.edgeHost[3]);
 swapped.assets[library].bodyText=JSON.stringify(lib);
 swapped.assets[edge].bodyText=change(text);
 for(const inspect of [runtimeReview,edgeCallbackInventory])
   assert.throws(()=>inspect(swapped),/Changed effect route consumer/);
}
console.log('Both inventories rejected both substitutions',rows[0].sha256,review.decisions.counts);
