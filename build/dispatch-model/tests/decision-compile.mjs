import {execFileSync} from 'node:child_process';
import {loadHost} from './runtime.mjs';
import assert from 'node:assert/strict';
// Fast validation of modified compiler services using the preceding kernel.
export async function compile(parent,source,kernel,slots){
 const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const env=host.createHostEnv(),op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
 const wat=op('print',Buffer.from(parent.wasmBase64,'base64')).toString();
 const id=name=>kernel.functions.findIndex(f=>f.service==='compiler.'+name)+kernel.imports.length;
 const exports={catalog:id('intrinsicCatalog'),projections:529,links:528,compile:id('compileService')};
 const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+Object.entries(exports).map(([key,n])=>'(export "'+key+'" (func '+n+'))').join('')+')');
 const mod=await host.compileKernel(bytes),instance=await host.instantiateKernel(mod,env.imports);
 env.attach(instance);
 const run=(name,...args)=>env.get(instance.exports[name](...args.map(env.alloc)));
 const outcome=(name,...args)=>{
   const place=880000;
   instance.exports[name](place,...args.map(env.alloc));
   const view=new DataView(instance.exports.memory.buffer);
   assert.equal(view.getUint32(place,true),0,name);
   return env.get(view.getUint32(place+4,true));
 };
 const rt=source.runtime,intrinsic=run('catalog',rt),actions=rt.services['compiler.intrinsicCatalog'].actions;
 const symbols=outcome('projections',kernel,rt.services),links=outcome('links',kernel,intrinsic.ports);
 const targets=Object.fromEntries(kernel.functions.flatMap((f,n)=>f.service?[[f.service,n+31]]:[]));
 const frame={widths:kernel.functions[14].widths,source,data:structuredClone(kernel.data),literals:{},pages:kernel.pages,used:0,symbols,cells:kernel.contextCells,forms:intrinsic.operators,actions:actions.actions,state:actions.state,targets,inputs:intrinsic.adapterInputs,results:intrinsic.adapterResults,required:intrinsic.requiredField,traversal:intrinsic.traversal,each:intrinsic.each,links};
 for(const n of slots){
   const fn=structuredClone(kernel.functions[n]);
   const result=run('compile',frame,fn,31+n);
   console.log(n,fn.service,result?.error??'compiled');
   if(result.error)process.exitCode=1;
 }
}
