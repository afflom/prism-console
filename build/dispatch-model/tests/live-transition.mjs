// Replay the archived responses from the connected 1.51.0 compiler and sandbox.
// This covers one supplied Prism. It cannot attest deployment of an edge kernel.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import fs from 'node:fs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const digest=data=>'blake3:'+Buffer.from(blake3(Buffer.from(data))).toString('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const bytes=fs.readFileSync('build/live-transition.json');
assert.equal(sha(bytes),'0d1feed0de463ae49e68dad4518291790f8271ce4530e8f12e9c8da1b4f76d59');
const captures=JSON.parse(bytes);
assert.equal(captures.length,2);
const bundle=JSON.parse(fs.readFileSync('build/bundle.json'));
const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const original=source.models['/artifacts/console-ui-model.json'].builtInPrisms.find(p=>p.prism==='prism-testnet');
const edited=structuredClone(original);
edited.facets.uml.transitions.find(t=>t.event==='summon').to='OfflineReady';
assert.notEqual(captures[0].compile.sha256,captures[1].compile.sha256);
let cases=0;
for(const [i,{model,compile,run}] of captures.entries()){
 assert.deepEqual(model,i?edited:original);
 const {states,transitions,initialState}=model.facets.uml;
 const events=[...new Set(transitions.map(t=>t.event))];
 const index=rows=>Object.fromEntries(rows.map((v,i)=>[v,i]));
 const wasm=Buffer.from(compile.wasmBase64,'base64'),kappa=digest(canonical(model));
 assert.equal(compile.wasmBase64,compile.bodyBase64);
 assert.equal(compile.compiled,true);assert.equal(run.status,'executed');
 assert.equal(run.guestNetworkGrant,'uor.guest-network.zero-egress.v1');
 assert.equal(run.runtime,'uor-containers-wasm-sandbox');
 for(const record of [compile,run]){
   assert.equal(record.modelKappa,kappa);
   assert.equal(record.uri,model.uri);
   assert.equal(record.specVersion,'1.51.0');
   assert.equal(record.admissionKernelVersion,'7.8.0');
   assert.deepEqual(record.umlStateIndex,index(states));
   assert.deepEqual(record.umlEventIndex,index(events));
   assert.equal(record.portableOpcodesOnly,true);
 }
 assert.equal(compile.sha256,sha(wasm));assert.equal(run.wasmSha256,sha(wasm));
 assert.equal(compile.blake3,digest(wasm));assert.equal(run.wasmBlake3,digest(wasm));
 assert.equal(compile.bytes,wasm.length);assert.equal(run.wasmBytes,wasm.length);
 assert.deepEqual(run.emissionReceipt,compile.emissionReceipt);
 const receipt=run.emissionReceipt;
 assert.equal(receipt.sourceModelKappa,kappa);assert.equal(receipt.outputBlake3,digest(wasm));
 assert.equal(receipt.target,model.uri);assert.equal(receipt.graphqlOp,'compilePrismWasm');
 assert.equal(receipt.emissionTagSha256,sha(['uor-emission-v1',kappa,'application/wasm',digest(wasm),receipt.graphqlOp].join(':')));
 const mod=new WebAssembly.Module(wasm);
 assert.deepEqual(WebAssembly.Module.imports(mod),[]);
 const instance=new WebAssembly.Instance(mod).exports;
 assert.equal(instance.uml_initial_state(),states.indexOf(initialState));
 assert.equal(instance.uml_state_count(),states.length);
 for(const [s,from] of states.entries())for(const [e,event] of events.entries()){
   const expected=states.indexOf(transitions.find(t=>t.from===from&&t.event===event)?.to);
   assert.equal(instance.uml_step(s,e),expected);
   cases++;
 }
 const result=run.executionResult;
 assert.equal(result.state,states.indexOf(initialState));
 assert.equal(result.event,events.indexOf('summon'));
 assert.equal(result.nextState,instance.uml_step(result.state,result.event));
 assert.equal(result.nextStateName,states[result.nextState]);
}
console.log('Replayed two connected Prism Testnet models with',cases,'state and event checks. Both compile and execution receipts agreed.');
