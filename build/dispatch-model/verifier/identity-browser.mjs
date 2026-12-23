import {handleBranch} from './handle-browser.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
export const marker='@prism:identityPolicy@';
export const projection={$get:[{$input:'root'},'runtime','interop']};
const sha=text=>createHash('sha256').update(text).digest('hex');
export function identityBranch(runtime,next){
 if(!JSON.stringify(runtime.services['compiler.assetDocuments']).includes('"identityPolicy"'))return next;
 return {$branch:[{$equal:[{$input:'piece'},marker]},{$json:{$get:[{$input:'ui'},'identityPolicy']}},handleBranch(runtime,next)]};
}
export function identityPart(source,drivers){
 const {runtime}=source;
 const parts=drivers.controller;
 const found=[];
 (function visit(x){
   if(!x||typeof x!=='object')return;
   if(Object.hasOwn(x,'identityPolicy'))found.push(x.identityPolicy);
   Object.values(x).forEach(visit);
 })(runtime.services['compiler.assetDocuments']);
 if(!found.length&&!parts.some(p=>p===marker||typeof p==='string'&&p.includes('identityReceipt(')))return [];
 assert.deepEqual(found,[projection],'Identity policy must come from runtime.interop');
 assert.equal(parts.filter(p=>p===marker).length,1,'Missing or repeated identity policy');
 const i=parts.indexOf(marker);
 assert.ok(parts[i-1].endsWith('const identityPolicy=')&&parts[i+1].startsWith(';async function runCrossOsUserInteropCheck('));
 const model=runtime.interop;
 assert.ok(Number.isSafeInteger(model.maxAgeSeconds)&&model.maxAgeSeconds>=1&&model.maxAgeSeconds<=30);
 assert.equal(sha(canonical({...model,maxAgeSeconds:30})),'9e0b46b32c427f618e5005c1498bb276e4f82e284c89e97f3c5631bac9f00682','Unreviewed identity policy');
 return [JSON.stringify(model)];
}
export function verifyIdentityBrowser(tree,text){
 if(!text.includes('identityReceipt(')&&!text.includes('const identityPolicy='))return;
 for(const [name,digest] of [
   ['runCrossOsUserInteropCheck','ce7b74246d56c2335c238aa76a626cb5afa22c68a38063da6cd959ecac1044f4'],
   ['identityReceipt','2095b2b7e0f188fdb259970f2ae7eb99f00504ce45b1a9d9e9d36164ba83fb46']
 ]){
   const nodes=tree.body.filter(n=>n.id?.name===name);
   assert.equal(nodes.length,1,'Missing identity consumer '+name);
   assert.equal(sha(text.slice(nodes[0].start,nodes[0].end)),digest,'Changed identity consumer '+name);
 }
}
