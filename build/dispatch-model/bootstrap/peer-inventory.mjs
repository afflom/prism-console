import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const raw=readFileSync('build/inventory-browser.json');
assert.equal(sha(raw),'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));
// The publisher instance uses its isolated origin as the peer audience.
// The browser must require the identical audience for every statement.
const parts=lib.drivers.controller;
const i=parts.indexOf('@prism:identityPolicy@');
assert.ok(i>0&&parts[i-1].endsWith('const identityPolicy='));
assert.equal(parts.lastIndexOf(parts[i]),i);
assert.ok(parts[i+1].startsWith(';async function runCrossOsUserInteropCheck()'));
parts[i-1]+='{...';
parts[i+1]=',audience:location.origin}'+parts[i+1];
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(library,{body:pack(lib)});
assets.set(sourcePath,{body:pack(source)});
const call=await boot(host,wasmBytes,assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle,bytes=pack(child);
const app=child.assets['/manager-app.js'].bodyText;
parse(app,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(app.includes('function successorObservations(')&&app.includes(JSON.stringify(source.graph.authoring.releasePolicy.decision.checkpoint)));
assert.ok(bytes.length<8388608);
assert.ok(app.includes('inlineInventory'));
assert.ok(app.includes(',audience:location.origin}'));
assert.equal(sha(bytes),'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9');
console.log(sha(bytes),bytes.length,child.manifest.sha256,child.manifest.sourceBlake3);
writeFileSync('build/peer-inventory.json',bytes);
