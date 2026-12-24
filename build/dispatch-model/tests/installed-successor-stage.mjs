// Replay only on a newly provisioned disposable installation. Use the
// installed partitioner and verify ledger writes, including across restart.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,verify,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {stagedBytes} from '../verifier/uorc.mjs';
import {withDisposableWorkspace} from './disposable-workspace.mjs';

export function stageInstalledChild(raw){
 return stageUntilRefusal(raw,'821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9',97);
}

// A separate probe of the unsigned measurement, never a substitute for
// the independently installed and signed child in installed-successor-check.
export function stageIssuerTransport(raw){
 return stageUntilRefusal(raw,'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',96);
}
export function stageCombinedAccountViews(raw){
 return stageUntilRefusal(raw,'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',96);
}
export function stageCombinedLive(raw){
 return stageUntilRefusal(raw,'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',96);
}

export async function stageSharedBrowser(raw){
 const installation='b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6';
 const prior=process.env.PRISM_DISPOSABLE_IMAGE_SHA256;
 assert.equal(prior??installation,installation,'Unexpected shared browser installation');
 process.env.PRISM_DISPOSABLE_IMAGE_SHA256=installation;
 try{
   return await stageUntilRefusal(raw,'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb',97,installation);
 }finally{
   if(prior===undefined)delete process.env.PRISM_DISPOSABLE_IMAGE_SHA256;
   else process.env.PRISM_DISPOSABLE_IMAGE_SHA256=prior;
 }
}

async function stageUntilRefusal(raw,pin,expectedWrites,expectedInstallation){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const subject='uor://test-review/agents/staging',publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const certificate={issuer:'uor://uor.foundation',subject,publicKey:{raw:publicKeyRaw},role:'maintainer',revoked:false};
 const candidate=JSON.parse(raw);
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 await withDisposableWorkspace(async slot=>{
   const {image,installed,workspace}=slot;
   if(expectedInstallation){
     assert.equal(installed.imageSha256,expectedInstallation);
     assert.equal(createHash('sha256').update(image).digest('hex'),expectedInstallation);
   }
   const text=JSON.parse(image).assets['/manager-app.js'].bodyText;
   const plan=JSON.parse(text.match(/^const partitionPlan=(.*);$/m)[1]);
   const parts=Function('partitionPlan',text.slice(text.indexOf('function stageParts('),
     text.indexOf('async function runCrossOsUserInteropCheck'))+'\nreturn stageParts;')(plan);
   const db=new DatabaseSync(join(workspace,'ledger.sqlite'),{readOnly:true});
   const count=()=>db.prepare('SELECT COUNT(*) AS n FROM entries').get().n;
   let id=0;
   async function call(name,args){
     const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
     const msg='uor1.'+claim;
     const authorization='Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url');
     const response=await slot.fetch(new Request(installed.origin+'/mcp',{method:'POST',
       headers:{authorization,'content-type':'application/json',accept:'application/json, text/event-stream'},
       body:JSON.stringify({jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}})}));
     assert.equal(response.status,200);
     assert.equal(response.headers.get('x-prism-installation'),installed.imageSha256);
     assert.equal(response.headers.get('x-prism-ledger'),installed.ledger.ledgerSha256);
     const rpc=await response.json();
     assert.equal(rpc.id,id);
     assert.ok(rpc.result,'Missing '+name+' result');
     return rpc.result.structuredContent??rpc.result;
   }
   try{
     const initial=count();
     const route=await slot.fetch(new Request(installed.origin+'/reviewed-successor',{method:'POST'}));
     assert.equal(route.status,404);
     let written=0;
     for(const [path,asset] of Object.entries(candidate.assets)){
       const bytes=asset.bodyBase64?Buffer.from(asset.bodyBase64,'base64'):Buffer.from(asset.bodyText);
       const chunks=parts(path,bytes,plan.limit);
       assert.ok(Buffer.concat(chunks).equals(bytes));
       for(const [chunkIndex,part] of chunks.entries()){
         const stage=await call('prism_encode_uorc_stage',{path,contentType:asset.contentType,
           chunkIndex,chunkCount:chunks.length,contentBase64:part.toString('base64')});
         assert.equal(stage.chunks?.length,1);
         const chunk=stage.chunks[0],pae=Buffer.from(chunk.dssePaeBase64,'base64');
         const [expected]=stagedBytes(path,asset.contentType,part,38000,chunkIndex,chunks.length).chunks;
         assert.ok(expected.payloadBase64===chunk.payloadBase64&&expected.dssePaeBase64===chunk.dssePaeBase64,
           'Partition signing input differs from independently encoded artifact');
         const sig=sign(null,pae,privateKey);
         assert.ok(verify(null,pae,publicKey,sig));
         const d={payloadType:'application/vnd.in-toto+json',payloadBase64:chunk.payloadBase64,
           publicKeyRaw,signatureBase64:sig.toString('base64')};
         const result=await call('execute_graphql',{query:'mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',variables:{d}});
         const error=result.errors?.[0]?.message??result.code;
         if(error){
           console.log('First refusal',path,chunkIndex,part.length,written,error.slice(0,150));
           assert.equal(path,'/artifacts/runtime-capabilities.json');
           assert.equal(chunkIndex,0);
           assert.equal(written,expectedWrites);
           assert.equal(chunks.length,1);
           assert.equal(expected.blake3,'blake3:d7f0f1c5624833e00d7d7697c4a6c7d09a07616c65aad0eb91847f712f2b89a1');
           assert.equal(expected.tagSha256,'82db547edf374f50f773d4a12b6e3e7049567275a6a2e018e937a9e4b8c8bb2e');
           assert.equal(expected.emissionReceipt.admissionKernelVersion,'7.9.0');
           assert.equal(part.length,4205);
           assert.match(error,/HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN.*Rank 30/);
           assert.equal(count(),initial+written);
           return;
         }
         assert.ok(result.data?.stageReleaseArtifact);
         assert.equal(count(),initial+(++written));
         if(written===1){
           await slot.restart();
           assert.equal(count(),initial+1);
         }
       }
       console.log('Staged',path,chunks.length,written);
     }
     assert.fail('Expected the installed worker to refuse the runtime declaration');
   }finally{db.close()}
 },undefined,[{certificate}]);
}
