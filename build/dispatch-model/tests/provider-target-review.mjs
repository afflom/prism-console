import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {openMaterialized} from '../publisher/materialized.mjs';
import {initialize,openStorage} from '../publisher/storage.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {reviewPins} from './measurement-images.mjs';
import {providerTarget} from './provider-target.mjs';
const origin='https://bridge.test',ledger=randomBytes(32).toString('hex');
const candidate=reviewPins['common-signal'],bytes=readFileSync('build/common-signal.json');
const folder=mkdtempSync(join(tmpdir(),'j32-target-')),file=join(folder,'ledger');
initialize(file,ledger);
const db=openStorage(file,ledger);
try{
 const image=JSON.parse(bytes);
 const worker=await openMaterialized(image,image.assets['/artifacts/edge-translator-shim.js'].bodyText,candidate,
   {origin,peerAudience:origin,ledgerId:ledger,workspaceLedger:db.service,jwksPath:'/oauth/identity/jwks.json'});
 const env={PRISM_DIRECTORY:fixtureDirectory(),PRISM_LEDGER_ID:ledger,PRISM_WORKSPACE_LEDGER:db.service};
 const replies=[];
 const send=async(url,init)=>{
   assert.equal(init.redirect,'error');
   assert.equal(init.credentials,'omit');
   const reply=await worker.fetch(new Request(url,init),env);
   replies.push(reply.clone());
   return reply;
 };
 const target={origin,ledger,candidate,bytes,send};
 await providerTarget(target);
 assert.equal(replies.length,3);
 for(const change of [{origin:'https://prism.uor.foundation'},{origin:origin+'/'},{origin:'http://bridge.test'},{candidate:ledger}]){
   await assert.rejects(providerTarget({...target,...change}));
   assert.equal(replies.length,3);
 }
 for(const [n,change] of [[0,'body'],[0,'x-prism-installation'],[1,'x-prism-ledger'],[1,'x-prism-installation'],
   [2,'x-prism-installation'],[2,'x-prism-ledger'],[2,'disabled'],[2,'authenticated']]){
   let index=0;
   await assert.rejects(providerTarget({...target,send:async()=>{
     const reply=replies[index].clone();
     if(index++!==n)return reply;
     if(change==='body')return new Response('other',{headers:reply.headers});
     if(change==='disabled')return new Response(null,{status:503,headers:reply.headers});
     if(change==='authenticated')return Response.json({result:{structuredContent:{authenticated:true}}},{headers:reply.headers});
     reply.headers.delete(change);
     return reply;
   }}),assert.AssertionError);
   assert.equal(index,n+1);
 }
 const readStatic=method=>worker.fetch(new Request(origin+'/mcp-manifest.json',{method}),env);
 for(const method of ['GET','HEAD']){
   const response=await readStatic(method);
   assert.equal(response.status,200);
   assert.equal(response.headers.get('x-prism-installation'),candidate);
   assert.equal(response.headers.get('x-prism-ledger'),ledger);
   assert.equal(await response.text(),method==='HEAD'?'':image.assets['/mcp-manifest.json'].bodyText);
 }
 const sendLedger=db.service.fetch;
 try{
   const headers={'x-prism-ledger':ledger};
   for(const fail of [()=>Response.json({ledgerSha256:candidate},{headers}),()=>new Response(null,{status:503,headers})]){
     db.service.fetch=fail;
     const response=await readStatic('GET');
     assert.equal(response.status,503);
     assert.equal(response.headers.get('x-prism-ledger'),null);
     assert.equal(await response.text(),'');
   }
 }finally{db.service.fetch=sendLedger}
 console.log('Static GET and HEAD bound to the selected ledger, wrong and unavailable ledger refused');
 console.log('Isolated J-32 preflight and 12 refusals passed without provider credentials');
}finally{db.close();rmSync(folder,{recursive:true,force:true})}
