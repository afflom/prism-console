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
 console.log('Isolated J-32 preflight and 12 refusals passed without provider credentials');
}finally{db.close();rmSync(folder,{recursive:true,force:true})}
