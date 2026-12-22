// Freeze and independently review the runtime evaluator, writer, memory layout,
// host interface and remaining JavaScript callback inventory for the current
// development distribution. This test does not claim publisher admission.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {blake3} from '@noble/hashes/blake3';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {loadFrozenAssembler,assemblerSha256} from '../verifier/portable-assembler.mjs';
import {runtimeInterface,runtimeReview,classifyCallbacks} from '../verifier/runtime-interface.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const b3=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
const read=path=>fs.readFileSync(new URL(path,import.meta.url));
const seedBytes=read('../build/handoff-files-seed.json');
const factorBytes=read('../build/factor-seed.json');
const childBytes=read('../build/handoff-files-child.json');
const bundle=JSON.parse(childBytes);
const doc=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
const source=doc('prism-workspace-source');
const lib=doc('prism-runtime-library');
const wasm=Buffer.from(bundle.wasmBase64,'base64');

// 1. Recount the versioned interface and classify every remaining callback.
const review=runtimeReview(bundle);
const iface=review.interface;
assert.equal(iface.type,'prism.runtime.interface.v1');
assert.equal(iface.interfaceSha256,review.boundary.interfaceSha256);
assert.equal(review.boundary.interfaceSha256,'528c59126408d485207f5fa957651ac90abf9a80ead9d25ec551e979ea20d507');
assert.equal(iface.imports.length,31,'import recount');
assert.equal(iface.exports.length,18,'export recount');
assert.deepEqual(iface,JSON.parse(read('../../../docs/evidence/runtime-interface.v1.json')));
assert.equal(iface.publisherApproval,'unconfirmed');
assert.equal(iface.memory.pages,269);
assert.equal(iface.exports.find(row=>row.name==='memory').pages,269);
assert.equal(iface.memory.template.pages,242);
assert.equal(iface.memory.dataSegmentCount,5680);
const moduleBytes=new WebAssembly.Module(wasm);
const stub=()=>{throw Error('Unexpected host call during initialization')};
const imports=Object.fromEntries(WebAssembly.Module.imports(moduleBytes).map(row=>[row.name,stub]));
const initial=new WebAssembly.Instance(moduleBytes,{uor_host:imports}).exports.memory.buffer;
assert.equal(initial.byteLength,iface.memory.bytes);
assert.equal(sha(Buffer.from(initial)),iface.memory.linearMemorySha256);
assert.deepEqual(iface.memory.globals,[65536,1048576,2097152,0]);
assert.equal(iface.memory.cellCount,148);
assert.equal(iface.memory.template.dataSegments.length,9);
assert.equal(review.boundary.generated,830);
assert.equal(review.boundary.inherited.length,0,'no inherited Wasm function bodies remain');
assert.equal(review.boundary.libraryOrMixed,757);
assert.equal(review.callbacks.totals.library,754);
assert.equal(review.callbacks.totals.mixed,3);
assert.equal(review.callbacks.totals.libraryAndMixed,757);
const classified=review.callbacks.modules.flatMap(module=>module.rows.map(row=>({path:module.path,entry:row.entry,
  role:row.role,classification:row.classification,callbacks:row.callbacks.length,library:row.library,mixed:row.mixed})));
assert.equal(classified.length,40);
assert.ok(classified.every(row=>row.classification&&['generic-host','generic-display','generic-storage','generic-crypto','generic-transport','model-target'].includes(row.classification.category)));
assert.equal(classified.filter(row=>row.classification.category==='model-target').length,24);
assert.equal(review.decisions.counts.modelTargetCallbacks,610);
assert.equal(review.decisions.counts.genericCallbacks,147);
const byRoot=Object.fromEntries(review.closure.map(entry=>[entry.root,entry]));
assert.deepEqual(Object.keys(byRoot).sort(),['compiler.emitAction','compiler.programStep','compiler.publish']);
assert.equal(byRoot['compiler.programStep'].count,2);
assert.equal(byRoot['compiler.emitAction'].count,29);
assert.equal(byRoot['compiler.publish'].count,20);
assert.ok(byRoot['compiler.publish'].services.some(row=>row.service==='compiler.handoff'),'follows referenced service edges');
assert.equal(review.reachableInherited.length,0,'no inherited Wasm function is reachable from the three compiler entry points');

// 2. Record the exact interpreter, writer, memory and ADR 0057 implementations.
const interpreter=iface.interpreter;
assert.deepEqual([interpreter.service,interpreter.action,interpreter.slot,interpreter.kinds,interpreter.sealed],
  ['compiler.expandPlan','expandPlan',455,'ppvp',true]);
assert.equal(interpreter.closedVocabulary,true);
assert.equal(interpreter.passthrough,false);
assert.equal(interpreter.vocabulary.length,42);
assert.equal(interpreter.layout,'346cf3f85cdbb4a155f66d00acc26337244a2d0accf8203a48a55e2680af1b8c');
assert.equal(interpreter.bodySha256,'3a77406c75c630957df91d529e4142fac0ce6af2b91f2cfd0cda7f8cccdd2c3e');
const proposedIds=iface.proposedImplementations.map(row=>row.kind+':'+row.id);
for(const id of ['interpreter:compiler.expandPlan','sealed-action:compiler.assembleImage',
  'sealed-action:compiler.writeTypes','sealed-action:compiler.decimalHigh',
  'sealed-action:compiler.signedOperand','sealed-action:compiler.nextField','sealed-action:compiler.componentSection',
  'sealed-action:workspace.apply',
  'sealed-action:compiler.findOctet','sealed-action:compiler.validateText',
  'sealed-action:compiler.countOperand','sealed-action:compiler.hexOperand',
  'independent-assembler:wasm-tools@1.258.0','host-interface:uor_host'])assert.ok(proposedIds.includes(id),id);
assert.equal(iface.writer.length,10);
for(const row of iface.writer)assert.equal(row.sealed,true);
const assemblerEntry=iface.proposedImplementations.find(row=>row.kind==='independent-assembler');
assert.equal(assemblerEntry.sha256,assemblerSha256);
const gunzipped=gunzipSync(read('../verifier/toolchain/wasm-tools.wasm.gz'),{maxOutputLength:16110868});
assert.equal(sha(gunzipped),assemblerSha256);
assert.ok(iface.driverEffects.allowed.includes('dom')&&iface.driverEffects.allowed.includes('fetch'));
assert.ok(iface.driverEffects.byModule['/manager-app.js'].dom>0);
assert.equal(iface.publisherDeclaration.inPrismRuntimeComplete,false);
assert.equal(iface.publisherDeclaration.graphicalAuthoringOnly,false);
assert.equal(iface.adrReference,'uor://uor/adrs/adr-0057-pure-kappa-total-stack-and-oauth-cimd-closure');

// 3. Independent reviewer reproduces the kernel and component, and detects a
// changed import, memory/layout value or assembler binary.
const edits=[...JSON.parse(read('../models/witness-catalog-authority.json')),
  ...JSON.parse(read('../models/handoff-release-files.json'))];
const reproduced=verifyFormDistribution(seedBytes,factorBytes,edits,
  {bundle:sha(childBytes),kernel:bundle.manifest.sha256});
assert.deepEqual(reproduced,{bundle:sha(childBytes),kernel:bundle.manifest.sha256,operations:edits,
  functions:830,transitions:81,assets:42});
assert.equal(sha(wasm),bundle.manifest.sha256);
assert.equal(b3(wasm),bundle.manifest.blake3);
assert.equal(wasm.length,bundle.manifest.bytes);
const component=assembleComponent(lib.kernel,source,wasm);
assert.equal(b3(component),bundle.manifest.machineComponent.blake3);
assert.equal(component.length,bundle.manifest.machineComponent.bytes);
assert.equal(bundle.manifest.machineComponent.kernelSha256,sha(wasm));

const changedImport=structuredClone(lib);
changedImport.kernel.imports[0][0]='str_to_mem_changed';
assert.throws(()=>runtimeInterface({...bundle,assets:{...bundle.assets,
  '/artifacts/prism-runtime-library.json':{...bundle.assets['/artifacts/prism-runtime-library.json'],bodyText:JSON.stringify(changedImport)}}}),/Import mismatch/);
const changedImportComponent=assembleComponent(changedImport.kernel,source,wasm);
assert.notEqual(b3(changedImportComponent),bundle.manifest.machineComponent.blake3,'changed import changes component bytes');

const changedLayout=structuredClone(source);
changedLayout.graph.transport.partBytes++;
const changedLayoutComponent=assembleComponent(lib.kernel,changedLayout,wasm);
assert.notEqual(b3(changedLayoutComponent),bundle.manifest.machineComponent.blake3,'changed transport layout changes component bytes');
const shiftedCells=structuredClone(lib);
const cellKey=Object.keys(shiftedCells.kernel.contextCells)[0];
shiftedCells.kernel.contextCells[cellKey][1]++;
const shiftedBundle={...bundle,assets:{...bundle.assets,
  '/artifacts/prism-runtime-library.json':{...bundle.assets['/artifacts/prism-runtime-library.json'],bodyText:JSON.stringify(shiftedCells)}}};
assert.notEqual(runtimeInterface(shiftedBundle).interface.memory.contextCellsSha256,iface.memory.contextCellsSha256,
  'changed memory cell layout changes interface digest');
const changedGlobals=structuredClone(lib);
changedGlobals.kernel.globals[0]+=16;
const changedGlobalsBundle={...bundle,assets:{...bundle.assets,
  '/artifacts/prism-runtime-library.json':{...bundle.assets['/artifacts/prism-runtime-library.json'],bodyText:JSON.stringify(changedGlobals)}}};
assert.throws(()=>runtimeInterface(changedGlobalsBundle),/Global layout mismatch/);

await assert.rejects(()=>loadFrozenAssembler(new Uint8Array([0,97,115,109,1,0,0,0])),
  /Unrecognized independent assembler/,'changed assembler binary is rejected');

const callback=classifyCallbacks(bundle);
assert.deepEqual(callback.modules.map(module=>module.path),['/manager-app.js','/artifacts/edge-translator-shim.js']);
assert.deepEqual(callback.modules.map(module=>[module.path,module.rows.reduce((n,r)=>n+r.library,0),module.rows.reduce((n,r)=>n+r.mixed,0)]),
  [['/manager-app.js',564,2],['/artifacts/edge-translator-shim.js',190,1]]);

const report={type:'prism.runtime.boundary-review.v1',
  bundleSha256:sha(childBytes),kernelSha256:sha(wasm),interfaceSha256:iface.interfaceSha256,
  component:{blake3:b3(component),bytes:component.length},
  imports:iface.imports.length,exports:iface.exports.length,generated:review.boundary.generated,
  inherited:review.boundary.inherited.length,callbacks:review.callbacks.totals,
  closure:Object.fromEntries(Object.entries(byRoot).map(([root,entry])=>[root,entry.count])),
  decisions:review.decisions.counts,sealedImplementations:iface.sealedActions.length,
  negatives:['changed-import','changed-transport-layout','changed-context-cell','changed-global-layout','changed-assembler'],
  environment:'fixture: handoff-files-child (197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd); not a publisher run'};
console.log(JSON.stringify(report,null,2));
