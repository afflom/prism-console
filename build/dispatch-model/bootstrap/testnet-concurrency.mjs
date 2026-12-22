import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=x=>Buffer.from(JSON.stringify(x));
// Reuse the release verifier for named builds. A matching manifest alone
// cannot establish that the browser received the reviewed successor.
const controller=lib.drivers.controller;
function replace(before,after){
  const pieces=controller.filter(s=>typeof s==='string'&&s.includes(before));
  assert.equal(pieces.length,1,before);
  assert.equal(pieces[0].split(before).length,2,before);
  controller[controller.indexOf(pieces[0])]=pieces[0].replace(before,()=>after);
}
replace('const{bundle,...receipt}=evidence;',`return validateWorkspaceEvidence(evidence);
}
async function validateWorkspaceEvidence(evidence){
const{bundle,...receipt}=evidence;`);
replace("if(action==='net-build'){",`const reconfirm=async result=>{
  const fresh=await refresh(result.head);
  const latest=find(fresh);
  if(fresh.owner!==registry.owner||latest?.head!==result.head||latest.state!=='Running'||
     latest.selected?.reference!==result.reference||latest.selected?.instance!==current?.selected?.instance)
    throw Error('The Testnet head changed. Review it before continuing.');
};
if(action==='net-build'){`);
replace('show({name,head:result.head,compiler:',`await validateWorkspaceEvidence(result.successor);
   await reconfirm(result);
   show({name,head:result.head,compiler:`);
replace("show(result);status.textContent='Ran '+name",`await reconfirm(result);
 show(result);status.textContent='Ran '+name`);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/testnet-concurrency.json',bundle);
console.log(sha(bundle),bundle.length);
