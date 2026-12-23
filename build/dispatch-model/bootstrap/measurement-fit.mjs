import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compactBrowser} from './compact-browser.mjs';
import {helpers} from '../verifier/handoff-review.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync(process.argv[2]);
const selection=process.argv.includes('--selection');
const prefix=selection?'build/selection-measurement':'build/measurement';
if(selection)assert.ok(process.argv.includes('--preserve-helpers'));
assert.equal(hash(raw),selection?'2045fbd46b69acd53e040ddacc61a280ba2f89dde4bfe6ce65bcd784acb87d20':'9be5f4e2f9d6a18726a7908887a902a3e613a2209e8e32c57a38011675f5e5ec');
const doc=JSON.parse(raw),host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const library='/artifacts/prism-runtime-library.json',app='/manager-app.js';
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
// Preserve the exact independently reviewed surface helper declarations.
const preserve=process.argv.includes('--preserve-helpers');
const slots=[8,10,12,14,16,18,19],pieces=lib.drivers.controller;
assert.ok(pieces[21].includes('function graphValue'));
if(!preserve)slots.push(21);
const {compact,reverse}=compactBrowser(doc.assets[app].bodyText,pieces,helpers.map(([n])=>n),slots);
const ast=(text,onToken)=>hash(JSON.stringify(parse(text,{ecmaVersion:'latest',sourceType:'module',onToken}),
 (key,value)=>key==='start'||key==='end'?undefined:typeof value==='bigint'?String(value):value));
const tokens=[],before=ast(compact,tokens);
let after=compact;
for(const slot of slots){
 const part=pieces[slot],offset=compact.indexOf(part);
 assert.ok(offset>=0&&compact.lastIndexOf(part)===offset);
 let out='',at=offset;
 for(let j=1;j<tokens.length;j++){
   const left=tokens[j-1].end,right=tokens[j].start;
   if(left<offset||right>offset+part.length||left>=right)continue;
   if(!/^\s+$/.test(compact.slice(left,right)))continue;
   if(!/[(){};,=?:\[\]]/.test(compact[left-1]+compact[right]))continue;
   out+=compact.slice(at,left);
   at=right;
 }
 pieces[slot]=out+compact.slice(at,offset+part.length);
 after=after.replace(part,()=>pieces[slot]);
}
assert.equal(ast(after),before);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,255));
const child=r.structuredContent.bundle;
assert.ok(child.assets[app].bodyText===after);
console.log(hash(pack(child)),measureEvidenceCapacity(child),Object.keys(reverse));
writeFileSync(preserve?prefix+'-preserved.json':prefix+'-fit.json',pack(child));
if(preserve){
 const {installStudioOperation}=await import('./studio-operation.mjs');
 installStudioOperation(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const rebuild=await boot(host,wasmBytes,assets);
 const result=await rebuild({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError,result.structuredContent.code);
 const combined=result.structuredContent.bundle;
 console.log(hash(pack(combined)),measureEvidenceCapacity(combined));
 writeFileSync(prefix+'-combined.json',pack(combined));
}
