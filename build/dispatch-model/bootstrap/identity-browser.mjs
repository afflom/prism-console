// Project the worker's validated runtime.interop directly into the browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
const helper=readFileSync(new URL('../src/identity-receipt.js',import.meta.url),'utf8');
const marker='@prism:identityPolicy@';
export function installIdentityBrowser(source,lib,host){
 const change=(name,apply)=>{
   const service=source.runtime.services[name];
   const slot=lib.kernel.functions.find(f=>f.service===name);
   const hash=()=>host.blake3Hex(Buffer.from(canonical(service)));
   assert.deepEqual(slot.layouts,[hash()]);
   apply(service.output);
   slot.layouts=[hash()];
 };
 function insert(root,match){
   let count=0;
   function visit(x){
     if(!x||typeof x!=='object')return;
     if(match(x)){count++;return}
     for(const v of Object.values(x))visit(v);
   }
   visit(root);
   assert.equal(count,1);
 }
 change('compiler.assetDocuments',output=>insert(output,x=>{
   if(!x.formSelection||!x.partitionPlan||!x.handoffReview)return false;
   x.identityPolicy={$get:[{$input:'root'},'runtime','interop']};
   return true;
 }));
 change('compiler.controller',output=>insert(output.value,x=>{
   const branch=x.$branch;
   if(branch?.[0]?.$equal?.[1]!=='@prism:handoffReview@')return false;
   branch[2]={$branch:[{$equal:[{$input:'piece'},marker]},{$json:{$get:[{$input:'ui'},'identityPolicy']}},branch[2]]};
   return true;
 }));
 const parts=lib.drivers.controller,head='async function runCrossOsUserInteropCheck()';
 const i=parts.findIndex(x=>typeof x==='string'&&x.includes(head));
 assert.ok(i>=0&&!parts.includes(marker));
 const [before,tail]=parts[i].split(head);
 const end=tail.indexOf('return l;}');
 assert.ok(end>=0);
 let body=head+tail.slice(0,end+10);
 const policy=source.runtime.interop;
 for(const key of ['namespace','local','route']){
   const match="'"+policy[key]+"'";
   assert.ok(body.includes(match));
   body=body.replaceAll(match,'identityPolicy.'+key);
 }
 const start=body.indexOf('if(receipt.nonce===nonce'),stop=body.indexOf('{signedPeer=receipt.peer;',start);
 assert.ok(start>0&&stop>start);
 body=body.slice(0,start)+'if(identityReceipt(receipt,nonce,hash))'+body.slice(stop);
 assert.ok(body.includes('c.subject===a&&c.uri==='));
 body=body.replace('c.subject===a&&c.uri===','c.subject===a&&!c.revoked&&c.uri===');
 parts.splice(i,1,before+'const identityPolicy=',marker,';'+body+helper+tail.slice(end+10));
}
