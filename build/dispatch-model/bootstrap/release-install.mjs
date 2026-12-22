// Shared offline installer. Only the selected service layouts are resealed.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
export async function installation(from,to,expected,slots,parentFile=from+'-seed.json'){
 const raw=readFileSync('build/'+parentFile);
 assert.equal(sha(raw),expected);
 const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
 const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const rules=source.runtime.services,links=lib.kernel.functions;
 const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));

 for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
 const controller=lib.drivers.controller;
 function change(before,after){
  assert.equal(controller[4].split(before).length,2,before);
  controller[4]=controller[4].replace(before,()=>after);
 }
 async function finish(marker,bindConsumers,inheritedPaths=[]){
  function bind(indices){
   for(const n of indices){
    assert.ok(slots.includes(n));
    const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
   }
  }
  bind(slots);
  // Bootstrap new model inputs before compiling their consumers.
  const compilerInputs=bindConsumers?modelInputs():undefined;
  if(bindConsumers)bind(bindConsumers());
  if(process.argv.includes('--pins'))process.exit(0);
  function modelInputs(){
   const bytes=pack(lib);
   source.library='blake3:'+host.blake3Hex(bytes);
   return new Map([[sourcePath,{body:pack(source)}],[library,{body:bytes}]]);
  }
  const inputs=modelInputs();
  async function build(doc,assets=inputs){
   const installed=new Map(assets);
   for(const path of inheritedPaths){
    const {bodyBase64,contentType}=doc.assets[path];
    assert.equal(typeof bodyBase64,'string');
    installed.set(path,{body:Buffer.from(bodyBase64,'base64'),contentType});
   }
   const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),installed);
   const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
   if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
   const {bundle,releaseReady}=response.structuredContent;
   assert.equal(releaseReady,false);
   assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(assets.get(sourcePath).body));
   assert.equal(sha(bundle.assets[library].bodyText),sha(assets.get(library).body));
   console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
   return bundle;
  }
  const compiler=compilerInputs?await build(parent,compilerInputs):parent;
  if(process.argv.includes('--compile')){
   await (await import('../tests/decision-compile.mjs')).compile(compiler,source,lib.kernel,slots);
   process.exit(process.exitCode??0);
  }
  if(compilerInputs)globalThis.gc?.();
  const first=await build(compiler);
  globalThis.gc?.();
  const seed=await build(first);
  assert.equal(first.manifest.sha256,seed.manifest.sha256);
  if(compilerInputs)assert.equal(sha(pack(first)),sha(pack(seed)));
  assert.ok(seed.assets['/manager-app.js'].bodyText.includes('const reviewProtocol={'));
  assert.ok(seed.assets['/manager-app.js'].bodyText.includes(marker));
  assert.ok(pack(seed).length<8388608);
  const runtime=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'fixture');
  const installed=await boot(host,runtime.wasmBytes,runtime.assets);
  const audit=(await installed({},'prism_verify_standards')).structuredContent;
  const pending='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
  assert.deepEqual(audit.contradictions.map(x=>x.code),[pending,pending,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
  writeFileSync('build/'+to+'-seed.json',pack(seed));
 }
 return {source,controller,edge:lib.drivers.edgeHost,rules,links,change,finish};
}
