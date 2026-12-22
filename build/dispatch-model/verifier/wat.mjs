import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {assemblerSha256,stdioAssembler} from './portable-assembler.mjs';
import {openWorkspaceAssembler} from './workspace-assembler.mjs';

const session=new AsyncLocalStorage();
let packaged;
function assembler(){
 const active=session.getStore();
 if(active)return active.assembler;
 if(!packaged){
   const compressed=readFileSync(new URL('./toolchain/wasm-tools.wasm.gz',import.meta.url));
   const wasm=gunzipSync(compressed,{maxOutputLength:16110868});
   if(createHash('sha256').update(wasm).digest('hex')!==assemblerSha256)throw Error('Unrecognized packaged assembler');
   packaged=stdioAssembler(new WebAssembly.Module(wasm));
 }
 return packaged;
}
export const parseWat=(text,limit)=>Buffer.from(assembler().parse(text,limit));
export const printWat=(bytes,limit)=>assembler().print(bytes,limit);
export async function withPrivateAssembler(draft,reference,review){
 const assembler=await openWorkspaceAssembler(draft,reference);
 return session.run({assembler,reference},review);
}
export function independentAssembler(){
 const reference=session.getStore()?.reference;
 return {tool:'wasm-tools',version:'1.258.0',target:'wasm32-wasip1',sha256:assemblerSha256,...(reference?{reference}:{})};
}
