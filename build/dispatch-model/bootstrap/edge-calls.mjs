// Bind the two-argument edge adapters and event-stream clock from the workspace.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {changer} from './handoff-review.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
export function installEdgeCalls(source,lib,host){
 const calls=JSON.parse(readFileSync(new URL('../models/edge-calls.json',import.meta.url)));
 assert.ok(!Object.hasOwn(source.runtime,'edgeCalls'));
 const parts=lib.drivers.edgeHost;
 let text=parts[3];
 assert.ok(!text.includes('edgeCalls'));
 function replace(from,to){
   assert.equal(text.split(from).length,2,from);
   text=text.replace(from,()=>to);
 }
 for(const [role,name] of Object.entries(calls.exports)){
   const receiver=role==='claims'?'e.exports':'exp';
   replace('a.get('+receiver+'.'+name+'(a.alloc(', 'a.get('+receiver+'[edgeCalls.exports.'+role+'](a.alloc(');
 }
 replace('catch{stop();}},'+calls.streamKeepaliveMs+');c.signal','catch{stop();}},edgeCalls.streamKeepaliveMs);c.signal');
 const field={$get:[{$input:'runtime'},'edgeCalls']};
 changer(source,lib,host)('compiler.edgeHost',output=>{
   const tail=output.value.at(-1).$join;
   assert.deepEqual(tail.at(-1),{$at:[{$input:'pieces'},3]});
   const selection=output.checks.at(-1);
   assert.equal(selection.error,'INVALID_RELEASE_SELECTION');
   // Keep the eight-check limit. Both policies must match before emission.
   selection.unless={$all:[selection.unless,{$equal:[{$blake3:{$canonical:field}},host.blake3Hex(Buffer.from(canonical(calls)))]}]};
   tail.splice(-1,0,';const edgeCalls=',{$json:field});
 });
 source.runtime.edgeCalls=calls;
 parts[3]=text;
}
if(import.meta.main){
 const raw=readFileSync('build/selection-measurement-combined-short.json');
 assert.equal(sha(raw),'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600');
 const base=JSON.parse(raw),host=await loadHost(base.assets[edge].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installEdgeCalls(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError,result.structuredContent.code);
 assert.equal(result.structuredContent.releaseReady,false);
 const first=result.structuredContent.bundle;
 const rebuild=await boot(host,Buffer.from(first.wasmBase64,"base64"),assets);
 const second=await rebuild({action:"rebuild_workspace",context:{view:"bundle"}});
 assert.ok(!second.isError,second.structuredContent.code);
 const final=second.structuredContent.bundle;
 assert.ok(first.wasmBase64===final.wasmBase64);
 assert.ok(final.assets[edge].bodyText.includes("const edgeCalls="+JSON.stringify(source.runtime.edgeCalls)));
 const child=pack(final);
 assert.ok(child.length<8388608);
 console.log(sha(child),child.length);
 writeFileSync('build/edge-calls.json',child);
}
