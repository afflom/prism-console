// Exercise the first upgrade with the archived kernel AND translator.
// The archive contains its own directory. Only the second pass replaces
// this asset with disposable accounts so the queue can be read.
import assert from 'node:assert/strict';
import {publisherResolver} from './publisher-resolver.mjs';
export async function parentIntake(raw,directory,authorization,candidate){
 const certs=directory.issuedCertificates.map(({certificate})=>({certificate:{
   ...certificate,attestedClaims:[{role:'maintainer',issuer:'uor://uor'}]}}));
 for(const mode of ['archive','fixture-directory']){
   const authenticated=mode==='fixture-directory';
   const unexpected=[];
   const ledger=async url=>{
     const path=new URL(url).pathname;
     if(path==='/api/v1/index/retrieve')return Response.json([]);
     unexpected.push(path);
     throw Error('Unexpected receipt read or write');
   };
   const fixture=await publisherResolver(raw,ledger,false,certs,mode);
   const send=await fixture.open('parent');
   let id=0;
   async function call(name,args,status=200){
     const msg={jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}};
     const response=await send('/mcp',{method:'POST',headers:{'content-type':'application/json',authorization},body:JSON.stringify(msg)});
     assert.equal(response.status,status);
     const body=await response.json();
     return body.result?.structuredContent??body.error;
   }
   const who=await call('who_am_i',{});
   assert.equal(who.authenticated,authenticated);
   if(authenticated)assert.equal(who.role,'maintainer');
   const queue=()=>call('execute_graphql',{query:'query { workspace { version revision } releaseProposals { candidateUuid targetVersion status logIndex } }'},authenticated?200:401);
   const before=await queue();
   if(authenticated){
     assert.equal(before.data.workspace.version,'1.51.0');
     assert.deepEqual(before.data.releaseProposals,[]);
   }else assert.equal(before.code,-32001);
   const submit=await call('execute_graphql',{query:'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',variables:{d:candidate}});
   assert.match(submit.errors[0].message,/ADMISSION_REJECTED \[OUT_OF_BAND_STAGING_FORBIDDEN\].*admissionSealSha256 .*Rank 36/);
   assert.deepEqual(await queue(),before);
   assert.equal(fixture.directoryReads,0);
   assert.deepEqual(fixture.unknown,[]);
   assert.deepEqual(unexpected,[]);
   console.log(mode,'Rank 36 seal refusal',authenticated?'empty queue unchanged':'queue unauthorized');
 }
}
