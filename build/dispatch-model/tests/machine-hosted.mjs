// Compare the publisher's separately compiled application to the reviewed UML.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import {replayTransition} from '../verifier/machine-authoring.mjs';
import {installation} from './machine-authoring-inputs.mjs';
const read=name=>JSON.parse(readFileSync('build/machine-authoring-'+name+'.json'));
const seed=read('seed'),{installationReceipt,revisions}=read('review');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(JSON.stringify(seed)),installation);
assert.equal(installationReceipt.bundle,installation);
const ui=JSON.parse(seed.assets['/artifacts/console-ui-model.json'].bodyText);
for(const operation of revisions.at(-1).operations)replayTransition(ui,operation);
const model=ui.builtInPrisms.find(row=>row.prism==='prism-testnet');
const hosted=read('hosted'),bytes=Buffer.from(hosted.wasmBase64,'base64');
const digest=b=>'blake3:'+Buffer.from(blake3(b)).toString('hex');
assert.equal(sha(bytes),hosted.sha256);
assert.equal(digest(Buffer.from(canonical(model))),hosted.modelKappa);
const module=new WebAssembly.Module(bytes);
assert.deepEqual(WebAssembly.Module.imports(module),[]);
const {exports:vm}=new WebAssembly.Instance(module);
const {states,initialState,transitions}=model.facets.uml;
const events=[...new Set(transitions.map(t=>t.event))];
const indices=names=>Object.fromEntries(names.map((name,i)=>[name,i]));
assert.deepEqual(indices(states),hosted.umlStateIndex);
assert.deepEqual(indices(events),hosted.umlEventIndex);
assert.equal(vm.uml_state_count(),states.length);
assert.equal(vm.uml_initial_state(),states.indexOf(initialState));
for(const [i,state] of states.entries())for(const [j,event] of events.entries()){
 const transition=transitions.find(t=>t.from===state&&t.event===event);
 assert.equal(vm.uml_step(i,j),transition?states.indexOf(transition.to):-1,state+' '+event);
}
console.log('Hosted Prism',hosted.specVersion,'application',hosted.sha256,'matched',states.length*events.length,'state/event pairs.');
