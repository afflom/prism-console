// Inspect the private draft writer without dispatching any returned effects.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost} from './runtime.mjs';
import {inspectSeals,readDraft} from '../verifier/draft-seal.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const entries=['draft.seal','draft.write'].map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);
 return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const binary=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+entries.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 let clock=1700000000,reads=0;
 env.imports.uor_host.now_sec=()=>{reads++;return clock};
 const compiled=portable?{parsed:host.parseWasmPortable(binary)}:await host.compileKernel(binary);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const {memory}=instance.exports,words=new DataView(memory.buffer);
 const seal=(key,doc)=>env.get(instance.exports['draft.seal'](env.alloc(key),env.alloc(doc)));
 assert.equal(inspectSeals(seal),17);
 assert.equal(reads,9);
 const doc={draftId:'example',visibility:'private',title:'a title',steps:[{data:'one'}]};
 const first=seal('local test',doc);
 ++clock;
 const next=seal('local test',doc);
 readDraft(next,'local test',doc,clock);
 assert.notEqual(first.nonceHex,next.nonceHex);
 const snapshot=structuredClone(next);
 seal('local test',{title:'another document'});
 assert.deepEqual(next,snapshot);
 for(const [key,title] of [['','empty'],['Ω'.repeat(115),'invalid key length'],['test','x'.repeat(73645)]]){
   words.setInt32(1462280,env.alloc(key),true);
   words.setInt32(1462356,env.alloc('uor://fixture'),true);
   const state=[1462436,1462384,1462364];
   for(const offset of state)words.setInt32(offset,0,true);
   const effect=env.get(instance.exports['draft.write'](env.alloc('cache'),env.alloc({...doc,title}),0));
   assert.equal(effect.op,'respond');assert.equal(effect.ops,undefined);
   const detail=JSON.parse(effect.body).result.structuredContent;
   assert.equal(detail.error,key?'DRAFT_PAYLOAD_TOO_LARGE':'DRAFT_E2EE_KEY_REQUIRED');
   for(const offset of state)assert.equal(words.getInt32(offset,true),0);
 }
 console.log(portable?'Portable':'Native','verified 17 envelopes and refusals, clock change and three write refusals with no storage effect');
}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
