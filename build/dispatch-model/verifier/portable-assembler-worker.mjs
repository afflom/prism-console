import {stdioAssembler} from './portable-assembler.mjs';

self.onmessage=({data:{module,method,args}})=>{
 try{
   const assembler=stdioAssembler(module);
   if(!Object.hasOwn(assembler,method))throw Error('Unknown assembler operation');
   const result=assembler[method](...args);
   self.postMessage({result},result instanceof Uint8Array?[result.buffer]:[]);
 }catch(error){self.postMessage({error:error.message});}
};
