// Independent offline reconstruction of the split writer development profile.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rebuild} from '../verifier/kernel.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {resolveActions} from '../verifier/actions.mjs';
import {blake3} from '@noble/hashes/blake3';
const sha=v=>createHash('sha256').update(v).digest('hex');
const key=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const raw=fs.readFileSync('build/assembly-trial.json');
assert.equal(sha(raw),'fb97fc8f89cfed2cb9b5745035409a458feaf0c0aa4ec4e91bf595fc7a3a69f9');
const b=JSON.parse(raw),wasm=Buffer.from(b.wasmBase64,'base64');
const read=n=>b.assets['/artifacts/'+n+'.json'].bodyText;
const model=n=>JSON.parse(read(n));
const source=model('prism-workspace-source'),{kernel}=model('prism-runtime-library');
assert.equal(key(read('prism-workspace-source')),b.manifest.sourceBlake3);
assert.equal(key(read('prism-runtime-library')),source.library);
assert.equal(sha(wasm),b.manifest.sha256);
assert.equal(key(wasm),b.manifest.blake3);
const selector=source.graph.contextSchema.properties.edits.items.properties.service;
assert.deepEqual(selector,{type:'string'});
selector.enum=Object.keys(source.runtime.services);
const caps=model('runtime-capabilities');
for(const field of ['graphicalAuthoringOnly','inPrismRuntimeComplete'])assert.equal(caps[field],false);
for(const n of ['standards-conformance-witness','capability-conformance-transcript']){
 const witness=model(n);assert.equal(witness.type,'uor.verification-pending.v1');
 assert.equal(witness.allPassed,false);assert.equal(witness.kernelSha256,sha(wasm));
}
const vectors=JSON.parse(b.assets['/simd-lowering-manifest.json'].bodyText);
resolveActions(kernel,source.runtime.services);
const built=rebuild(kernel,model('console-ui-model').builtInPrisms,source.graph.transport.partBytes,wasm,caps,vectors,source.graph.identityKeys,'7.9.0',source,undefined,true);
const component=assembleComponent(kernel,source,wasm);
assert.equal(key(component),b.manifest.machineComponent.blake3);
assert.equal(built.transitionCases,81);
assert.equal(built.recordChecks,4950);
console.log('Independent split writer',sha(raw),sha(wasm),built.recordChecks,built.transitionCases);
