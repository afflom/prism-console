// The contributor child on a cold worker and the fixture ledger, for the J-33
// journey. Importing this replaces fetch, so no request leaves the process.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
export {capturedPosts} from './fixtures.mjs';

export const imageFile='build/handoff-files-child.json';
const raw=fs.readFileSync(imageFile);
const sha=v=>createHash('sha256').update(v).digest('hex');
const bundle=JSON.parse(raw);
export const bundleSha256=sha(raw);
assert.equal(bundleSha256,'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
export const manifest=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText);
const edge=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;

// A cold worker gets its own module instance, so no cache survives from the
// previous one. Only the ledger and the OAuth grant store persist.
let workers=0;
export async function coldWorker(portable,storage){
 const host=await loadHost(edge+'\n// worker '+ ++workers);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
 const kernel={...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory:fixtureDirectory(),
   issuerBinding:{publisher:'uor://uor.foundation',storage}};
 return request=>host.runKernelRequest(kernel,null,request,new URL(request.url));
}
