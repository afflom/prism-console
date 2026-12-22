// Read exactly the sealed part named by the immutable receipt. This module
// runs in the browser and the independent Node reviewer.
const receipt=/^[a-f0-9]{64,128}$/;
export async function readPrivatePart(call,{draftId,path,chunkIndex,chunkCount,recordUuid,contentType='application/json'},limit){
 if(typeof recordUuid!=='string'||!receipt.test(recordUuid))throw Error('Invalid private part receipt');
 const row=await call({action:'get_artifact',draftId,path,chunkIndex,recordUuid});
 if(row?.found!==true||row.durable!==true||row.sealed!==true||row.visibility!=='private'||
    row.contentType!==contentType||row.draftId!==draftId||row.path!==path||row.chunkIndex!==chunkIndex||
    row.chunkCount!==chunkCount||row.rekorUuid!==recordUuid)throw Error('Private part differs from its receipt');
 const encoded=row.contentBase64;
 if(typeof encoded!=='string'||encoded.length>4*Math.ceil(limit/3))throw Error('Invalid private part size');
 const binary=atob(encoded);
 if(binary.length===0||binary.length>limit||btoa(binary)!==encoded)throw Error('Invalid private part encoding');
 return Uint8Array.from(binary,ch=>ch.charCodeAt(0));
}
