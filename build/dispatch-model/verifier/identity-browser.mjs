import {handleBranch} from './handle-browser.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {setupFlowPin} from './setup-flows.mjs';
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
 if(parts[i-1].endsWith('const identityPolicy={...')){
   // Verify both fragments together. The expected audience is the local
   // page origin and must never come from the peer's signed response.
   assert.ok(parts[i+1].startsWith(',audience:location.origin};async function runCrossOsUserInteropCheck('));
   assert.equal(sha(JSON.stringify([parts[i-1],parts[i+1]])),
     '462152457725eed946a38a607e91bae5969c9d96f86c8fde9fd588f21ac5ff4c','Unreviewed peer controller');
 }else assert.ok(parts[i-1].endsWith('const identityPolicy=')&&parts[i+1].startsWith(';async function runCrossOsUserInteropCheck('));
 const model=runtime.interop;
 assert.ok(Number.isSafeInteger(model.maxAgeSeconds)&&model.maxAgeSeconds>=1&&model.maxAgeSeconds<=30);
 const expected=Object.hasOwn(model,'exchange')?
   '6e6bccf82d41d3bfd7d6c5cf46295d482ca08741dd60768e54359163db67a169':Object.hasOwn(model,'decisions')?
   '4b118d712f8499c1dba220703154a496750640c8bacb1da6701d5418fbb54cfe':Object.hasOwn(model,'peerAddress')?
   '7da74be016945e5521990539bad29156a63dd3101ce40519d98e25e9fbb41447':Object.hasOwn(model,'peerPattern')?
   'ca90d6eec90f47140698ab8f69cd0610b45c674fbc9169b0d4d27d571a87b065':'9e0b46b32c427f618e5005c1498bb276e4f82e284c89e97f3c5631bac9f00682';
 assert.equal(sha(canonical({...model,maxAgeSeconds:30})),expected,'Unreviewed identity policy');
 return [JSON.stringify(model)];
}
export function verifyIdentityBrowser(tree,text,model){
 if(!text.includes('identityReceipt(')&&!text.includes('const identityPolicy='))return;
 const address=Object.hasOwn(model??{},'peerAddress');
 const decisions=Object.hasOwn(model??{},'decisions');
 const exchange=Object.hasOwn(model??{},'exchange');
 const shared=address||Object.hasOwn(model??{},'peerPattern');
 // With the exchange as rows of a flow, the check of the answer is its last value.
 const flows=text.includes('function setupAct(');
 for(const [name,digest] of shared?[
   ...(exchange?[['spelled','3118cece788792ae751c09d7a64088055b459f8c1a5f028a5f7f1b4ec8e341df'],['elsewhere','8205f57ee40a96a82da5399629d225cdbeb5c9a92a01ab1b75c9355493aa3283']]:[]),
   ['runCrossOsUserInteropCheck',flows?setupFlowPin('runCrossOsUserInteropCheck'):exchange?'6e356a0d61ff55678084f06230b6940d428a67936171b1d3543c65a6622616c8':decisions?'4202ce3111f5079b66813c2e034711e0017db5bad93693fc1ab0df5db7654c1b':'1a5f91dc68ce30db801e31a593e13a96627bc51858425df7bcaef00608e04da7'],
   ...(address?[['peerAddress','a006107ac4aa64a3c07f43e05a7edd4565cd89e458c3cab258fba1c9347de5fb']]:[]),
   ...(decisions?[['identityFacts','c3e605624787262136860ebafd2baba7af325f176feee251d401f0fc0ce931f5']]:[]),
   ...(flows?[]:[['identityReceipt',exchange?'f86197b7c6c04c8fe386598737d7f9e9fec40f6ff3bc130707819ce0774a1e4c':decisions?'5b3f48dea000a462b95d56ccecccac33a3381681d2a567ee6736dcb6ab46a531':address?'f214d5ca891eec0d30e40915faf80ea2ba401b27e9d059b08717740458d00455':'804b2088ef0b4fb58dbf7045068bec21c95ae95fa8084abfd9c8cf0eab1509ea']])
 ]:[
   ['runCrossOsUserInteropCheck','ce7b74246d56c2335c238aa76a626cb5afa22c68a38063da6cd959ecac1044f4'],
   ['identityReceipt','2095b2b7e0f188fdb259970f2ae7eb99f00504ce45b1a9d9e9d36164ba83fb46']
 ]){
   const nodes=tree.body.filter(n=>n.id?.name===name);
   assert.equal(nodes.length,1,'Missing identity consumer '+name);
   assert.equal(sha(text.slice(nodes[0].start,nodes[0].end)),digest,'Changed identity consumer '+name);
 }
}
