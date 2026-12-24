// Eliminate the 4 unnecessary nested callbacks inside executeMachine
// (machines.find, transitions.some, transitions.map, transitions.find)
// without touching pinned host-sites.mjs / clock-effects-sites.json functions
// (serveGraphPreview, runSavedMachine, compareIsolated), verifier/protocol.mjs,
// or compiler.edgeHost bindings and checks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const LIBRARY='/artifacts/prism-runtime-library.json';

const OLD_EXECUTE_MACHINE=`async function executeMachine(machines,request,instantiate) {
  const {prism,state,event}=request;
  const target=machines.find(m=>m.prism===prism);
  if(!target)return {error:'UNKNOWN_PRISM'};
  const uml=target.facets.uml;
  if(!uml.states.includes(state))return {error:'UNKNOWN_STATE'};
  if(!uml.transitions.some(t=>t.event===event))return {error:'UNKNOWN_EVENT'};
  const deny=()=>{throw Error('Transition requested host access.')};
  const host=new Proxy(Object.create(null),{get:()=>deny});
  const {workspace_transition}= (await instantiate({uor_host:host})).exports;
  let checked=0,nextState;
  for(const [i,machine] of machines.entries()){
    const {states,transitions}=machine.facets.uml,offset=256*i;
    const events=[...new Set(transitions.map(e=>e.event))];
    for(const [s,from] of states.entries())for(const [j,action] of events.entries()){
      const edge=transitions.find(e=>e.from===from&&e.event===action);
      const expected=edge?offset+states.indexOf(edge.to):-1;
      const actual=workspace_transition(offset+s,j);
      if(actual!==expected)throw Error('Transition mismatch in '+machine.prism);
      if(machine===target&&state===from&&action===event&&actual!==-1)nextState=states[actual-offset];
      checked++;
    }
  }
  if(nextState===undefined)return {error:'TRANSITION_UNAVAILABLE'};
  return {prism,from:state,event,nextState,checked};
}`;

const NEW_EXECUTE_MACHINE=`async function executeMachine(machines,request,instantiate) {
  const {prism,state,event}=request;
  let target;
  for(const m of machines){if(m.prism===prism){target=m;break;}}
  if(!target)return {error:'UNKNOWN_PRISM'};
  const uml=target.facets.uml;
  if(!uml.states.includes(state))return {error:'UNKNOWN_STATE'};
  let hasEvent=false;
  for(const t of uml.transitions){if(t.event===event){hasEvent=true;break;}}
  if(!hasEvent)return {error:'UNKNOWN_EVENT'};
  const deny=()=>{throw Error('Transition requested host access.')};
  const host=new Proxy(Object.create(null),{get:()=>deny});
  const {workspace_transition}=(await instantiate({uor_host:host})).exports;
  let checked=0,nextState;
  for(const [i,machine] of machines.entries()){
    const {states,transitions}=machine.facets.uml,offset=256*i;
    const seen=new Set();
    for(const e of transitions)seen.add(e.event);
    const events=[...seen];
    for(const [s,from] of states.entries())for(const [j,action] of events.entries()){
      let edge;
      for(const e of transitions){if(e.from===from&&e.event===action){edge=e;break;}}
      const expected=edge?offset+states.indexOf(edge.to):-1;
      const actual=workspace_transition(offset+s,j);
      if(actual!==expected)throw Error('Transition mismatch in '+machine.prism);
      if(machine===target&&state===from&&action===event&&actual!==-1)nextState=states[actual-offset];
      checked++;
    }
  }
  if(nextState===undefined)return {error:'TRANSITION_UNAVAILABLE'};
  return {prism,from:state,event,nextState,checked};
}`;

export function installEdgeMachineCallbacks(source,lib){
  assert.ok(source&&lib?.drivers?.edgeHost,'Missing source or edgeHost driver');
  const pieces=lib.drivers.edgeHost;
  assert.ok(Array.isArray(pieces),'edgeHost must be an array of string pieces');
  // Accept exactly the original or reviewed lexical form. Link imports to
  // a callable that refuses invocation, since Wasm resolves them at link time.
  const matches=[];
  for(const [index,piece] of pieces.entries()){
    if(typeof piece!=='string')continue;
    for(const match of piece.matchAll(/async function executeMachine\(/g)){
      const start=match.index,end=piece.indexOf('async function runSavedMachine(',start);
      const old=piece.startsWith(OLD_EXECUTE_MACHINE,start)?OLD_EXECUTE_MACHINE:piece.slice(start,end);
      if(old===OLD_EXECUTE_MACHINE||end>start&&createHash('sha256').update(old).digest('hex')===
        '70ac213e98225c24a4a00ae1ae460899343928473b1fca5eb2bcb3751ad5b051')matches.push({index,old});
    }
  }
  assert.equal(matches.length,1,'Expected exactly 1 executeMachine match in edgeHost');
  const [{index:pieceIndex,old}]=matches;
  pieces[pieceIndex]=pieces[pieceIndex].replace(old,NEW_EXECUTE_MACHINE);
  assert.ok(!pieces[pieceIndex].includes('machines.find('));
  assert.ok(!pieces[pieceIndex].includes('uml.transitions.some('));
  assert.ok(!pieces[pieceIndex].includes('transitions.map('));
  assert.ok(!pieces[pieceIndex].includes('transitions.find('));
  return {
    pieceIndex,
    bytesBefore:old.length,
    bytesAfter:NEW_EXECUTE_MACHINE.length,
    byteDelta:NEW_EXECUTE_MACHINE.length-old.length
  };
}

export async function buildEdgeMachineCallbacks(parent,host){
  const {assets,wasmBytes}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
  const [source,lib]=[sourcePath,LIBRARY].map(p=>JSON.parse(parent.assets[p].bodyText));
  const stats=installEdgeMachineCallbacks(source,lib);
  const pack=value=>Buffer.from(JSON.stringify(value));
  source.library='blake3:'+host.blake3Hex(pack(lib));
  assets.set(sourcePath,{body:pack(source)});
  assets.set(LIBRARY,{body:pack(lib)});
  const run=await boot(host,wasmBytes,assets);
  const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,800));
  return {bundleBytes:pack(result.structuredContent.bundle),stats};
}

if(import.meta.main){
  const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1];};
  const inPath=option('bundle')??'build/handoff-files-seed.json';
  const outPath=option('out')??'build/edge-machine-callbacks.json';
  const raw=fs.readFileSync(inPath),parent=JSON.parse(raw);
  const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const {bundleBytes,stats}=await buildEdgeMachineCallbacks(parent,host);
  fs.writeFileSync(outPath,bundleBytes);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  console.log(JSON.stringify({outPath,bytes:bundleBytes.length,sha256:sha(bundleBytes),base:sha(raw),headroom:8388608-bundleBytes.length,...stats}));
  assert.ok(bundleBytes.length<8388608,`bundle exceeds 8MiB limit: ${bundleBytes.length}`);
}
