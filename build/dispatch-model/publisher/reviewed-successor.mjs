// Only the operator supplies the signed review, directory and installation.
// The browser can select a pre-verified successor, never supply a verdict.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {verifiedRelease} from '../verifier/release-evidence-handoff.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function reviewedSuccessor({config,pin,sealed,envelope},directory){
 const result=await verifiedRelease(config,pin,sealed,envelope);
 const {raw,review,identified,materialized}=result;
 assert.deepEqual(result.directory,directory,'Changed reviewer directory');
 assert.equal(review.signatureVerified,true);
 assert.equal(review.bundleSha256,pin);
 assert.equal(review.finalBundleSha256,sha(raw));
 assert.equal(review.reviewSubjectBlake3,identified.reviewSubjectBlake3);
 assert.equal(review.finalReviewSubjectBlake3,materialized.reviewSubjectBlake3);
 assert.deepEqual(review.capabilities.failed,[]);
 const admission=review.finalAdmission;
 assert.equal(admission.allPassed,true);
 assert.deepEqual(admission.contradictions,[]);
 assert.ok(admission.evaluations.length&&admission.evaluations.every(x=>x.admissible===true));
 const {assets}=JSON.parse(raw);
 const {parentRevision,evidence}=identified.reviewSubject;
 assert.equal(materialized.reviewSubject.parentRevision,parentRevision);
 const lookup={parentRevision,reviewSubjectBlake3:review.reviewSubjectBlake3,bundleSha256:pin};
 const body=JSON.stringify({...lookup,finalBundleSha256:sha(raw),finalReviewSubjectBlake3:review.finalReviewSubjectBlake3,
   documents:evidence.map(path=>assets[path].bodyText),standards:{verifications:review.witnessInputs.verifications,
     verifiedCount:admission.verifiedCount,independent:review.signatureVerified,allPassed:admission.allPassed,
     failedChecks:admission.contradictions.length,contradictions:admission.contradictions}});
 const active=structuredClone(directory);
 return async function serve(request,{origin,slot,ledgerSha256,directory}){
   const deny=status=>new Response(null,{status,headers:{'cache-control':'no-store'}});
   if(!isDeepStrictEqual(active,directory))return deny(409);
   if(!await successorAccess(request,{origin,slot,ledgerSha256}))return deny(403);
   if(await request.text()!==JSON.stringify(lookup))return deny(409);
   return new Response(body,{headers:{'content-type':'application/json','cache-control':'no-store','x-prism-ledger':ledgerSha256}});
 };
}

// Authentication alone never selects evidence. Test against the same slot
// and ledger as the pending rebuild, including after a directory change.
export async function successorAccess(request,{origin,slot,ledgerSha256}){
   if(new URL(request.url).origin!==origin||request.method!=='POST'||request.headers.get('origin')!==origin||
      request.headers.get('content-type')!=='application/json'||!request.headers.has('authorization'))return false;
   const auth=await slot.fetch(new Request(origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json',authorization:request.headers.get('authorization')},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})}));
   if(!auth.ok||auth.headers.get('x-prism-ledger')!==ledgerSha256)return false;
   const {result}=await auth.json(),actor=result?.structuredContent;
   if(result?.isError||actor?.authenticated!==true||actor.isMaintainer!==true)return false;
   return true;
}
