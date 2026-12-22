import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {loadHost,boot} from './runtime.mjs';

export async function observeLimit(doc,reader,restored){
 const {bundle,checkpoint,checkpointBlake3,bundleBlake3}=restored;
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const hash=x=>'blake3:'+host.blake3Hex(Buffer.from(JSON.stringify(x)));
 assert.equal(hash(bundle),bundleBlake3);
 assert.equal(bundleBlake3,reader.shown.bundle);
 assert.equal(bundle.manifest.sha256,reader.shown.kernel);
 const results=[];
 for(const current of [doc,bundle]){
   const base=await host.decodeKernelBundle(current,null,current.manifest.sha256,0,new Set(),'test');
   const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:12<<20});
   const code=convert('print',base.wasmBytes).toString();
   const offset=WebAssembly.Module.imports(new WebAssembly.Module(base.wasmBytes)).length;
   const slots=JSON.parse(fs.readFileSync('bootstrap/spans.json'));
   const index=Number(Object.keys(slots).find(k=>slots[k].name==='patchAdvance'))+offset;
   const tapped=convert('parse',code.slice(0,code.lastIndexOf(')'))+'(export "observe" (func '+index+')))');
   for(const engine of ['native','portable']){
     const portable=engine==='portable';
     const call=await boot(host,base.wasmBytes,base.assets,portable);
     const r=await call({action:'rebuild_workspace',context:{view:'model'}});
     const {sourceBlake3,runtime}=r.structuredContent,limit=runtime.spans.releaseVersion.maxDigits;
     const h=host.createHostEnv(),compiled=portable?{parsed:host.parseWasmPortable(tapped)}:await host.compileKernel(tapped);
     const instance=await host.instantiateKernel(compiled,h.imports);h.attach(instance);
     const versions=['1.2.1','1.2.10','1.2.99','1.2.100','1.2.100000000','1.2.1000000000','1.2.01','1.3.1'];
     const values=versions.map(s=>instance.exports.observe(h.alloc('1.2.0'),h.alloc(s)));
     assert.deepEqual(values,[1,1,1,+(current===doc),+(current===doc),0,0,0]);
     results.push({engine,sourceBlake3,limit,versions,values});
   }
 }
 const bundleSha256=createHash('sha256').update(JSON.stringify(doc)).digest('hex');
 fs.writeFileSync('build/reader-report.json',JSON.stringify({bundleSha256,...reader,checkpoint,checkpointBlake3,results},null,2)+'\n');
 console.log('Reopened the graphical reader edit and executed 32 version comparisons across two kernels and two engines.');
}
