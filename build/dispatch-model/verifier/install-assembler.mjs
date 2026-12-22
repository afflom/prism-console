// The index is committed after all private parts are durably recorded.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {assemblerArchive} from './workspace-assembler.mjs';
import {assemblerSha256} from './portable-assembler.mjs';
import {putPrivatePart} from './workspace-parts.mjs';

export async function storeWorkspaceAssembler(draft){
 const compressed=readFileSync(new URL('./toolchain/wasm-tools.wasm.gz',import.meta.url));
 const uncompressed=gunzipSync(compressed,{maxOutputLength:16110868});
 assert.equal(createHash('sha256').update(uncompressed).digest('hex'),assemblerSha256);
 const {draftId,path,indexPath,partBytes}=assemblerArchive;
 const chunkCount=Math.ceil(compressed.length/partBytes),parts=[];
 for(let chunkIndex=0;chunkIndex<chunkCount;chunkIndex++){
   const bytes=compressed.subarray(chunkIndex*partBytes,(chunkIndex+1)*partBytes);
   parts.push(await putPrivatePart(draft,{draftId,path,chunkIndex,chunkCount,contentType:'application/gzip'},bytes));
 }
 const index={type:'prism.review.assembler.v1',wasmSha256:assemblerSha256,compressedBytes:compressed.length,parts};
 const id=await putPrivatePart(draft,{draftId,path:indexPath,chunkIndex:0,chunkCount:1},Buffer.from(JSON.stringify(index)));
 return {reference:draftId+'@'+id,wasmSha256:assemblerSha256,parts:chunkCount};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const {withWorkspaceSession}=await import('./workspace-evidence.mjs');
 const url=new URL(process.env.PRISM_MCP_URL),token=process.env.PRISM_ACCESS_TOKEN,key=process.env.PRISM_DRAFT_KEY;
 assert.ok(url.protocol==='https:'&&!url.username&&!url.password&&token&&key,'Provide a private HTTPS workspace and its credentials');
 console.log(JSON.stringify(await withWorkspaceSession(url,token,key,fetch,storeWorkspaceAssembler)));
}
