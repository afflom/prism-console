// Independent frame and statement construction from bytes. No calls into the
// projection evaluator, adapters or the candidate's serialization routines.
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
export function unsignedLength(value){
 const bytes=[];
 do {
   const payload=value%128;
   value=Math.floor(value/128);
   bytes.push(value?128+payload:payload);
 }while(value);
 return Buffer.from(bytes);
}
const sha=s=>createHash('sha256').update(s).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
export function stagedBytes(path,contentType,source,width,first=0,declared=0,controllerVersion='7.9.0'){
 const totalBytes=source.length,n=Math.max(1,Math.ceil(totalBytes/width)),chunkCount=declared||n;
 const admissionKernelVersion='7.9.0';
 const rtKappa=digest('uor://uor/prisms/admission-controller@'+controllerVersion);
 const chunks=Array.from({length:n},(_,i)=>{
   const chunkIndex=i+first;
   const raw=source.subarray(i*width,(i+1)*width);
   const rawBytes=raw.length,b3=digest(raw);
   const size=unsignedLength(rawBytes);
   const framed=Buffer.concat([Buffer.from([85,79,82,67,3,0]),size,size,raw]);
   const uorcChunkBase64=Buffer.concat([framed,blake3(framed)]).toString('base64');
   const tagSha256=sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+b3);
   const emissionTagSha256=sha(['uor-emission-v1',b3,contentType,b3,'encodeUorcStage'].join(':'));
   const emissionReceipt={type:'uor.emission-receipt.v1',origin:'graphql-api',
     emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',admissionKernelVersion,specVersion:'1.52.0',
     graphqlOp:'encodeUorcStage',mediaType:contentType,sourceModelKappa:b3,outputBlake3:b3,target:path,emissionTagSha256};
   const admissionSealSha256=sha(['uor-admitted-stage-v1',path,b3,tagSha256,emissionTagSha256,rtKappa].join(':'));
   const predicate={type:'uor.uorc.staged-chunk.v1',path,chunkIndex,chunkCount,blake3:b3,rawBytes,codec:'uorc.edge.v1',
     uorcChunkBase64,emissionReceipt,rtKappa,admissionSealSha256};
   const statement=Buffer.from(JSON.stringify({_type:'https://in-toto.io/Statement/v1',subject:[{name:path,digest:{sha256:tagSha256}}],
     predicateType:'https://uor.foundation/predicates/staged-uorc-chunk/v1',predicate}));
   const prefix=Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+statement.length+' ');
   return {path,contentType,chunkIndex,chunkCount,rawBytes,blake3:b3,tagSha256,uorcChunkBase64,emissionReceipt,rtKappa,
     admissionSealSha256,payloadBase64:statement.toString('base64'),dssePaeBase64:Buffer.concat([prefix,statement]).toString('base64')};
 });
 return {encoded:true,admissionKernelVersion,rtKappa,path,contentType,totalBytes,chunkCount,chunks};
}
