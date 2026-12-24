// Disposable signed gateway. Reopen the pinned package for every session.
// Read effects directly from its private ledger and never persist raw entries.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {reviewPublisherMachine} from '../verifier/publisher-machine.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function signedSessions(installation,database,reopen,{retained=false}={}){
 const {origin,ledger,requestSha256,packageManifestSha256,slotSha256,imageSha256}=installation;
 const environment={origin,ledger,requestSha256,packageManifestSha256,slotSha256};
 return {imageSha256,environment,async review(bytes,raw){
   const reviewed=await reviewPublisherMachine(bytes,raw,{installation,jwksSha256:installation.jwksSha256,captureSha256:sha(raw)});
   console.log('Disposable signed gateway review',sha(reviewed.result));
   return reviewed;
 },async open(first){
   let gateway,engine,previous,directory,cold=0,outbound=0;
   const db=new DatabaseSync(database,{readOnly:true});
   const prior=db.prepare('SELECT coalesce(max(n),-1) AS n FROM entries').get().n;
   const entries=()=>db.prepare('SELECT n,body FROM entries WHERE n>? ORDER BY n').all(prior);
   async function start(next){
     assert.ok(['native','portable'].includes(next));
     const compile=WebAssembly.compile;
     try{
       if(next==='portable')WebAssembly.compile=undefined;
       gateway=retained?await reopen():await reopen((await import('./runtime.mjs')).fixtureDirectory(...directory));
     }finally{WebAssembly.compile=compile}
     engine=next;
     return {engine,cold:++cold,pid:process.pid,bundleSha256:imageSha256};
   }
   return {close:()=>db.close(),async ask(m){
     if(m.directory){directory=m.directory;return start(first)}
     if(m.restart)return start(m.restart);
     if(m.ledger)return {posts:entries().map(({n,body})=>{
       const record=Buffer.from(Buffer.from(JSON.parse(body).spec.content.envelope.payload,'base64').toString(),'base64');
       return {logIndex:n,recordSha256:sha(record),leaks:m.ledger.filter(marker=>record.includes(marker)).length};
     })};
     if(m.replay)return previous;
     const req=new Request(m.url,{method:m.method,headers:m.headers,body:m.body,redirect:'error'});
     const url=new URL(req.url);
     assert.equal(url.origin,origin);
     const fetch=globalThis.fetch;
     try{
       globalThis.fetch=()=>{outbound++;throw Error('External request during isolated replay')};
       const res=await gateway.fetch(req);
       assert.ok(!res.redirected&&(!res.url||res.url===req.url));
       const trace={origin:url.origin,imageSha256:res.headers.get('x-prism-installation'),ledgerSha256:res.headers.get('x-prism-ledger')};
       assert.equal(trace.imageSha256,imageSha256,'Installation header '+url.pathname+' '+res.status);
       assert.equal(trace.ledgerSha256,ledger.ledgerSha256,'Ledger header '+url.pathname+' '+res.status);
       return previous={engine,cold,trace,status:res.status,text:await res.text(),outbound,writes:entries().length};
     }finally{globalThis.fetch=fetch}
   }};
 }};
}
