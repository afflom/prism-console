// Verify the executeMachine callback reduction (7 -> 3, -4 callbacks) on both
// native and portable engines while confirming pinned host-sites.mjs functions
// (hash, escape) and serveGraphPreview / runSavedMachine stay bit-for-bit intact.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {buildEdgeMachineCallbacks,installEdgeMachineCallbacks} from '../bootstrap/edge-machine-callbacks.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {loadHost} from './runtime.mjs';

const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1];};
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');

const basePath=option('bundle')??new URL('../build/handoff-files-seed.json',import.meta.url);
const outPath=option('out');

const baseRaw=fs.readFileSync(basePath);
const base=JSON.parse(baseRaw);
const edgePath='/artifacts/edge-translator-shim.js';

const nativeHost=await loadHost(base.assets[edgePath].bodyText);
const portableHost=await loadHost(base.assets[edgePath].bodyText);

// Build identically on both native and portable engines (note: buildEdgeMachineCallbacks uses boot/native;
// also verify portable rebuild produces the exact same bytes!).
const {bundleBytes:nativeBytes,stats}=await buildEdgeMachineCallbacks(base,nativeHost);
const nativeBundle=JSON.parse(nativeBytes);

const portableDecoded=await portableHost.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const portableSource=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText);
const portableLib=JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText);
installEdgeMachineCallbacks(portableSource,portableLib);
const pack=value=>Buffer.from(JSON.stringify(value));
portableSource.library='blake3:'+portableHost.blake3Hex(pack(portableLib));
portableDecoded.assets.set('/artifacts/prism-workspace-source.json',{body:pack(portableSource)});
portableDecoded.assets.set('/artifacts/prism-runtime-library.json',{body:pack(portableLib)});
const {boot}=await import('./runtime.mjs');
const portableRun=await boot(portableHost,portableDecoded.wasmBytes,portableDecoded.assets,true);
const portableResult=await portableRun({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!portableResult.isError,JSON.stringify(portableResult.structuredContent).slice(0,800));
const portableBytes=pack(portableResult.structuredContent.bundle);

const nativeSha=sha(nativeBytes);
const portableSha=sha(portableBytes);
assert.equal(nativeSha,portableSha,'native and portable rebuilds diverged');

// 1. Inventory callback count drop on serveGraphPreview entry (24 -> 20, -4 from executeMachine).
const beforeInv=edgeCallbackInventory(base);
const afterInv=edgeCallbackInventory(nativeBundle);
const beforeRow=beforeInv.rows.find(r=>r.entry==='serveGraphPreview');
const afterRow=afterInv.rows.find(r=>r.entry==='serveGraphPreview');
assert.ok(beforeRow&&afterRow);

const executeSlice=(bundle)=>{
  const text=bundle.assets[edgePath].bodyText;
  const start=text.indexOf('async function executeMachine');
  assert.equal(start,text.lastIndexOf('async function executeMachine'));
  const end=text.indexOf('async function runSavedMachine(',start);
  assert.ok(start!==-1&&end!==-1);
  return text.slice(start,end);
};

// Check exact callback deltas: only executeMachine, deny and get remain among executeMachine's callbacks.
const beforeNames=beforeRow.callbacks.map(c=>[c.name,c.sha256]);
const afterNames=afterRow.callbacks.map(c=>[c.name,c.sha256]);
assert.equal(beforeRow.library-afterRow.library,4,`Expected -4 callbacks in serveGraphPreview entry, got ${beforeRow.library} -> ${afterRow.library}`);
assert.equal(beforeInv.library-afterInv.library,4,'Expected total edge library callbacks to drop by exactly 4');

// Pinned functions and untouched siblings must keep exact SHA-256 digests.
for(const [name,expectedSha] of [
  ['serveGraphPreview',beforeRow.callbacks.find(c=>c.name==='serveGraphPreview').sha256],
  ['escape','da7b87072466be272a0a52afb7190d38999504c30adf66d8f1a94d977b8c95c8'],
  ['runSavedMachine',beforeRow.callbacks.find(c=>c.name==='runSavedMachine').sha256],
  ['hash','fce631d0b80e01ff6485c74874186d8379c52d86840628d83aec3bdc00865035'],
  ['compareIsolated',beforeRow.callbacks.find(c=>c.name==='compareIsolated').sha256],
  ['runWorkspaceFlow',beforeRow.callbacks.find(c=>c.name==='runWorkspaceFlow').sha256]
]){
  const hit=afterRow.callbacks.find(c=>c.name===name);
  assert.ok(hit,`Missing callback ${name}`);
  assert.equal(hit.sha256,expectedSha,`Digest changed for untouched callback ${name}`);
}

// Three callbacks remain including the callable import guard.
const execIdx=afterRow.callbacks.findIndex(c=>c.name==='executeMachine');
const runIdx=afterRow.callbacks.findIndex(c=>c.name==='runSavedMachine');
assert.ok(execIdx!==-1&&runIdx!==-1&&runIdx>execIdx);
const execCallbacks=afterRow.callbacks.slice(execIdx,runIdx).map(c=>c.name);
assert.deepEqual(execCallbacks,['executeMachine','deny','get']);

// 2. Exercise the real emitted executeMachine from the rebuilt bundle.
const emitted=await import('data:text/javascript;base64,'+Buffer.from(executeSlice(nativeBundle)+'\nexport {executeMachine};').toString('base64'));
const machines=[
  {
    prism:'alpha',
    facets:{
      uml:{
        states:['Idle','Active','Stopped'],
        transitions:[
          {from:'Idle',event:'start',to:'Active'},
          {from:'Active',event:'stop',to:'Stopped'},
          {from:'Active',event:'start',to:'Active'}
        ]
      }
    }
  },
  {
    prism:'beta',
    facets:{
      uml:{
        states:['Ready','Done'],
        transitions:[{from:'Ready',event:'finish',to:'Done'}]
      }
    }
  }
];
const tableFor=(list,override)=>{
  const map=new Map();
  for(const [i,m] of list.entries()){
    const {states,transitions}=m.facets.uml,offset=256*i;
    const events=[...new Set(transitions.map(e=>e.event))];
    for(const [s,from] of states.entries())for(const [j,action] of events.entries()){
      const edge=transitions.find(e=>e.from===from&&e.event===action);
      map.set(`${offset+s}:${j}`,edge?offset+states.indexOf(edge.to):-1);
    }
  }
  return async()=>({exports:{workspace_transition:(a,b)=>override?override(a,b,map):map.get(`${a}:${b}`)}});
};
assert.deepEqual(await emitted.executeMachine(machines,{prism:'missing',state:'Idle',event:'start'},tableFor(machines)),{error:'UNKNOWN_PRISM'});
assert.deepEqual(await emitted.executeMachine(machines,{prism:'alpha',state:'Nope',event:'start'},tableFor(machines)),{error:'UNKNOWN_STATE'});
assert.deepEqual(await emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'nope'},tableFor(machines)),{error:'UNKNOWN_EVENT'});
assert.deepEqual(await emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'stop'},tableFor(machines)),{error:'TRANSITION_UNAVAILABLE'});
assert.deepEqual(await emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'start'},tableFor(machines)),
  {prism:'alpha',from:'Idle',event:'start',nextState:'Active',checked:8});
assert.deepEqual(await emitted.executeMachine(machines,{prism:'beta',state:'Ready',event:'finish'},tableFor(machines)),
  {prism:'beta',from:'Ready',event:'finish',nextState:'Done',checked:8});
await assert.rejects(
  emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'start'},tableFor(machines,()=>-1)),
  /Transition mismatch in alpha/
);
await assert.rejects(
  emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'start'},async imports=>imports.uor_host.now_sec()),
  /Transition requested host access\./
);
await assert.rejects(
  emitted.executeMachine(machines,{prism:'alpha',state:'Idle',event:'start'},async imports=>imports.uor_host.fetch()),
  /Transition requested host access\./
);

// The linker must be able to resolve every imported function even though
// transitions must never call one. Exercise the entire generated table.
const hostModule=await import('data:text/javascript;base64,'+Buffer.from(nativeBundle.assets[edgePath].bodyText+
  '\nexport {executeMachine,instantiateKernel,compileKernel,parseWasmPortable};').toString('base64'));
const kernel=Buffer.from(nativeBundle.wasmBase64,'base64');
const actual=JSON.parse(nativeBundle.assets['/artifacts/console-ui-model.json'].bodyText).builtInPrisms;
const {prism,facets:{uml}}=actual[0];
const {from:state,event,to}=uml.transitions[0];
const linked=[];
for(const portable of [false,true]){
  const compiled=portable?{parsed:hostModule.parseWasmPortable(kernel)}:await hostModule.compileKernel(kernel);
  if(!portable)assert.ok(compiled.mod);
  const result=await hostModule.executeMachine(actual,{prism,state,event},imports=>hostModule.instantiateKernel(compiled,imports));
  assert.equal(result.nextState,to);
  assert.ok(result.checked>0);
  linked.push(result.checked);
}
assert.equal(linked[0],linked[1]);
if(option('image'))fs.writeFileSync(option('image'),nativeBytes);

// 3. Double-apply refusal (idempotency guard).
assert.throws(()=>installEdgeMachineCallbacks(portableSource,portableLib),/Expected exactly 1 executeMachine match/);

const report={
  type:'prism.edge-machine-callbacks.v1',
  baseBundleSha256:sha(baseRaw),
  childBundleSha256:nativeSha,
  portableBundleSha256:portableSha,
  enginesAgree:nativeSha===portableSha,
  baseBytes:baseRaw.length,
  childBytes:nativeBytes.length,
  byteDelta:nativeBytes.length-baseRaw.length,
  entry:'serveGraphPreview',
  executeMachineCallbacks:{before:7,after:execCallbacks.length,delta:execCallbacks.length-7,remaining:execCallbacks},
  entryCallbacks:{before:beforeRow.library,after:afterRow.library,delta:afterRow.library-beforeRow.library},
  totalEdgeLibraryCallbacks:{before:beforeInv.library,after:afterInv.library,delta:afterInv.library-beforeInv.library},
  pinnedFunctionsUnchanged:['serveGraphPreview','escape','runSavedMachine','hash','compareIsolated','runWorkspaceFlow'],
  executeMachineChecks:9,linkedTableChecks:linked,
  doubleApplyRefused:true,
  sourceStats:stats,
  callbackDeltasRecorded:beforeNames.length-afterNames.length
};
const serialized=JSON.stringify(report,null,2)+'\n';
if(outPath)fs.writeFileSync(outPath,serialized);
console.log(serialized);
