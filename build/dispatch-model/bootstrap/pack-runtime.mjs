// Compact only complete JS bodies between generated model boundaries.
// Check the syntax trees again after the compiler inserts the generated code.
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {compactEdge,equivalent} from './compact-edge.mjs';
import {library} from './studio-types.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
export async function packRuntime(parent){
 const edge='/artifacts/edge-translator-shim.js',controller='/manager-app.js';
 const body=path=>parent.assets[path].bodyText;
 const host=await loadHost(body(edge));
 const lib=JSON.parse(body(library)),source=JSON.parse(body(sourcePath));
 const parts=lib.drivers.controller;
 for(const i of [2,4,6,14,16]){
   const part=parts[i];
   const start=i<=6?part.indexOf('*/')+2:0;
   const end=i<6?part.lastIndexOf('/* Source Model Kappa: '):part.length;
   assert.ok((i>6||start>1)&&end>start);
   const [text]=compactEdge([part.slice(start,end)],true);
   parts[i]=part.slice(0,start)+text+part.slice(end);
 }
 lib.drivers.edgeHost=compactEdge(lib.drivers.edgeHost,true);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 const {assets,wasmBytes}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const compile=await boot(host,wasmBytes,assets);
 const response=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!response.isError,response.structuredContent.code);
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 for(const path of [controller,edge])equivalent(body(path),bundle.assets[path].bodyText);
 return bundle;
}
