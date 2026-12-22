import {assemblerSha256,loadFrozenAssembler} from './portable-assembler.mjs';
import {readPrivatePart} from './private-part-read.mjs';

export const assemblerArchive=Object.freeze({
 draftId:'assembler-'+assemblerSha256,
 path:'/toolchain/wasm-tools.wasm.gz',
 indexPath:'/toolchain/assembler.json',
 partBytes:32000
});
const gzipLimit=4*1024*1024;
const wasmLength=16110868;

export async function openWorkspaceAssembler(draft,reference){
 const {draftId,path,indexPath,partBytes}=assemblerArchive;
 const [name,recordUuid,...rest]=String(reference).split('@');
 if(name!==draftId||!recordUuid||rest.length)throw Error('Unexpected frozen assembler reference');
 const indexBytes=await readPrivatePart(draft,{draftId,path:indexPath,recordUuid,chunkIndex:0,chunkCount:1},partBytes);
 const index=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(indexBytes));
 if(index.type!=='prism.review.assembler.v1'||index.wasmSha256!==assemblerSha256||
    !Number.isSafeInteger(index.compressedBytes)||index.compressedBytes<1||index.compressedBytes>gzipLimit||
    !Array.isArray(index.parts)||index.parts.length!==Math.ceil(index.compressedBytes/partBytes)||
    new Set(index.parts).size!==index.parts.length)throw Error('Invalid frozen assembler index');
 const compressed=new Uint8Array(index.compressedBytes);
 for(const [chunkIndex,id] of index.parts.entries()){
   const offset=chunkIndex*partBytes;
   const bytes=await readPrivatePart(draft,{draftId,path,chunkIndex,chunkCount:index.parts.length,recordUuid:id,contentType:'application/gzip'},partBytes);
   if(bytes.length!==Math.min(partBytes,compressed.length-offset))throw Error('Incomplete frozen assembler part');
   compressed.set(bytes,offset);
 }
 const output=new Uint8Array(wasmLength);
 const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 let count=0;
 try{
   for(;;){
     const {done,value}=await reader.read();if(done)break;
     if(count+value.length>output.length){await reader.cancel();throw Error('Frozen assembler exceeds its declared size');}
     output.set(value,count);count+=value.length;
   }
 }finally{reader.releaseLock();}
 if(count!==wasmLength)throw Error('Incomplete frozen assembler');
 return loadFrozenAssembler(output);
}
