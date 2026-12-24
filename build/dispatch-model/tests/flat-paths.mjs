// The flat-paths step writes nested lookups as one. Prove that nothing else
// changed: the compiled kernel is the same, byte for byte, and so is every
// asset that does not hold the source or a digest of it.
//   node tests/flat-paths.mjs [before] [after]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parent,child} from '../bootstrap/flat-paths.mjs';
import {flatten,spread,compared} from '../bootstrap/flat-paths.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),[before=parent,after=child]=process.argv.slice(2);
const [a,b]=[before,after].map(name=>{const raw=fs.readFileSync('build/'+name+'.json');return {raw,...JSON.parse(raw)}}),sourcePath='/artifacts/prism-workspace-source.json',libraryPath='/artifacts/prism-runtime-library.json';
assert.equal(a.wasmBase64,b.wasmBase64);
const [s,t]=[a,b].map(x=>JSON.parse(x.assets[sourcePath].bodyText)),[k,l]=[a,b].map(x=>JSON.parse(x.assets[libraryPath].bodyText));
// Only services differ, and each reads the same path in every place.
let changed=0,lookups=0;
assert.deepEqual(Object.keys(t.runtime.services),Object.keys(s.runtime.services));
for(const [name,rule] of Object.entries(s.runtime.services)){
 const now=t.runtime.services[name];
 if(JSON.stringify(now)===JSON.stringify(rule))continue;
 assert.ok(!compared.includes(name));const {output,count}=flatten(rule);
 assert.equal(JSON.stringify(now),JSON.stringify(output));assert.equal(JSON.stringify(spread(now)),JSON.stringify(spread(rule)));assert.equal(flatten(now).count,0);
 changed++;lookups+=count;
}
t.runtime.services=s.runtime.services;assert.notEqual(t.library,s.library);t.library=s.library;assert.equal(JSON.stringify(t),JSON.stringify(s));
// In the library, only the digests of those services.
let digests=0;l.kernel.functions.forEach((f,i)=>{const was=k.kernel.functions[i];if(JSON.stringify(f)!==JSON.stringify(was)){assert.deepEqual({...f,layouts:0},{...was,layouts:0});digests++;f.layouts=was.layouts}});
assert.equal(JSON.stringify(l),JSON.stringify(k));
// Everything else holds a digest of the source, or is the same.
const other=Object.keys(b.assets).filter(p=>JSON.stringify(a.assets[p])!==JSON.stringify(b.assets[p]));
assert.deepEqual(Object.keys(b.assets),Object.keys(a.assets));
assert.deepEqual(other.sort(),['/artifacts/edge-kernel-manifest.json',libraryPath,sourcePath,'/artifacts/prism-app-bundle-manifest.json','/artifacts/uor-kernel-bundle-manifest.json','/sw.js'].sort());
const plain=text=>text.replace(/[0-9a-f]{64}/g,'#').replace(/[0-9a-f]{16,}/g,'#').replace(/"(size|bytes|length|byteLength|bundleBytes)":\d+/g,'"$1":#');
for(const p of other)if(![sourcePath,libraryPath].includes(p))assert.equal(plain(b.assets[p].bodyText),plain(a.assets[p].bodyText),p);
const counts=x=>{const {counts}=runtimeReview(x).decisions;return counts};
assert.deepEqual(counts({manifest:b.manifest,assets:b.assets,chunkManifest:b.chunkManifest,wasmBase64:b.wasmBase64}),counts({manifest:a.manifest,assets:a.assets,chunkManifest:a.chunkManifest,wasmBase64:a.wasmBase64}));
console.log(sha(a.raw).slice(0,8),'to',sha(b.raw).slice(0,8)+':',lookups,'lookups in',changed,'services,',digests,'digests,',a.raw.length-b.raw.length,'bytes. The kernel is the same.');
