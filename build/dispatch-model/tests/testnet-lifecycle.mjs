import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const model=JSON.parse(readFileSync('models/testnet-instance.json'));
const hosted=JSON.parse(readFileSync('build/testnet-lifecycle-hosted.json'));
const bytes=readFileSync('build/testnet-lifecycle.wasm');
assert.equal(model.modelKappa,hosted.modelKappa);
assert.equal(createHash('sha256').update(bytes).digest('hex'),hosted.wasmSha256);
const mod=await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(mod),[]);
const {exports:wasm}=await WebAssembly.instantiate(mod);
const {states,transitions}=model.facets.uml;
assert.equal(wasm.uml_state_count(),states.length);
const events=[...new Set(transitions.map(t=>t.event))];
let valid=0,refused=0;
for(const [state,from] of states.entries()){
 for(const [eventIndex,event] of events.entries()){
   const matches=transitions.filter(t=>t.from===from&&t.event===event);
   assert.ok(matches.length<=1);
   const expected=matches.length?states.indexOf(matches[0].to):-1;
   assert.equal(wasm.uml_step(state,eventIndex),expected,from+' '+event);
   if(expected>=0)valid++;else refused++;
 }
}
assert.equal(valid,transitions.length);
writeFileSync('build/testnet-lifecycle-independent.json',JSON.stringify({wasmSha256:hosted.wasmSha256,
 modelKappa:model.modelKappa,states:states.length,events:events.length,valid,refused,imports:0},null,2)+'\n');

