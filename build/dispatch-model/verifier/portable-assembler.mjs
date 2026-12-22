// The independent reviewer owns the tool pin. Candidate input consists only of
// WAT or Wasm on stdin. The WASI command has three in-memory descriptors.
import {componentWat} from './component-wat.mjs';
import WASI from './toolchain/browser-wasi-shim/wasi.js';
import {File,OpenFile} from './toolchain/browser-wasi-shim/fs_mem.js';

export const assemblerSha256='d026a5725b9ce99ac0c3a5540830f49ced20394d1972acc72f6c886472ca85e5';

class CommandOutput extends OpenFile{
 constructor(limit){super(new File([]));this.limit=limit;this.parts=[];this.length=0;}
 fd_write(data){
   if(this.length+data.length>this.limit)throw Error('Frozen assembler output exceeds limit');
   this.parts.push(data.slice());this.length+=data.length;
   return {ret:0,nwritten:data.length};
 }
 bytes(){
   const result=new Uint8Array(this.length);
   let offset=0;
   for(const part of this.parts){result.set(part,offset);offset+=part.length;}
   return result;
 }
}
export async function loadFrozenAssembler(bytes){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==assemblerSha256)throw Error('Unrecognized independent assembler');
 const module=await WebAssembly.compile(bytes);
 if(typeof document==='undefined')return stdioAssembler(module);
 // Large Wasm programs run on a worker, leaving graphical editing responsive.
 function run(method,args){
   const worker=new Worker(new URL('./portable-assembler-worker.mjs',import.meta.url),{type:'module'});
   return new Promise((resolve,reject)=>{
     worker.onmessage=({data})=>data.error===undefined?resolve(data.result):reject(Error(data.error));
     worker.onerror=event=>reject(Error(event.message));
     worker.onmessageerror=()=>reject(Error('Invalid assembler worker response'));
     worker.postMessage({module,method,args});
   }).finally(()=>worker.terminate());
 }
 return {parse:(...args)=>run('parse',args),print:(...args)=>run('print',args),component:(...args)=>run('component',args)};
}

export function stdioAssembler(module){
 const decoder=new TextDecoder('utf-8',{fatal:true});
 function run(action,input,limit){
   const stdout=new CommandOutput(limit),stderr=new CommandOutput(65536);
   const wasi=new WASI(['wasm-tools',action,'-'],[],[new OpenFile(new File(input)),stdout,stderr],{debug:false});
   const instance=new WebAssembly.Instance(module,{wasi_snapshot_preview1:wasi.wasiImport});
   const status=wasi.start(instance);
   if(status!==0)throw Error('wasm-tools '+action+' failed ('+status+'): '+decoder.decode(stderr.bytes()));
   return stdout.bytes();
 }
 const assembler={
   parse(wat,limit=8<<20){return run('parse',new TextEncoder().encode(wat),limit);},
   print(wasm,limit=16<<20){return decoder.decode(run('print',wasm,limit));},
   component(kernel,source,wasm){return assembler.parse(componentWat(kernel,source,wasm,assembler.print),2<<20);}
 };
 return assembler;
}
