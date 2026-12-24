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
 // Projection adds executionMode. Compare every observation field before
 // returning the exact signed witness rows, including that projected field.
 const {verifications}=JSON.parse(assets[evidence[0]].bodyText);
 assert.deepEqual(verifications.map(({executionMode,...row})=>row),review.witnessInputs.verifications);
 const body=JSON.stringify({...lookup,finalBundleSha256:sha(raw),finalReviewSubjectBlake3:review.finalReviewSubjectBlake3,
   documents:evidence.map(path=>assets[path].bodyText),standards:{verifications,
     verifiedCount:admission.verifiedCount,independent:review.signatureVerified,allPassed:admission.allPassed,
     failedChecks:admission.contradictions.length,contradictions:admission.contradictions}});
 const active=structuredClone(directory);
 return async function serve(request,{origin,slot,ledgerSha256,directory}){
   const deny=status=>new Response(null,{status,headers:{'cache-control':'no-store'}});
   if(!isDeepStrictEqual(active,directory))return deny(409);
   if(!await successorAccess(request,{origin,slot,ledgerSha256,directory}))return deny(403);
   const expected=Buffer.from(JSON.stringify(lookup));
   if(!request.body)return deny(409);
   let offset=0;
   for await(const chunk of request.body){
     if(offset+chunk.length>expected.length||!expected.subarray(offset,offset+chunk.length).equals(chunk))return deny(409);
     offset+=chunk.length;
   }
   if(offset!==expected.length)return deny(409);
   return new Response(body,{headers:{'content-type':'application/json','cache-control':'no-store','x-prism-ledger':ledgerSha256}});
 };
}

// Authentication alone never selects evidence. Test against the same slot
// and ledger as the pending rebuild, including after a directory change.
export async function successorAccess(request,{origin,slot,ledgerSha256,directory}){
   if(new URL(request.url).origin!==origin||request.method!=='POST'||request.headers.get('origin')!==origin||
      request.headers.get('content-type')!=='application/json'||!request.headers.has('authorization'))return false;
   const auth=await slot.fetch(new Request(origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json',authorization:request.headers.get('authorization')},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI }'}}})}));
   if(!auth.ok||auth.headers.get('x-prism-ledger')!==ledgerSha256)return false;
   const {result}=await auth.json(),actor=result?.structuredContent?.data?.whoAmI;
   return !result?.isError&&directMaintainer(actor,directory);
}

export function directMaintainer(actor,directory){
 if(actor?.authenticated!==true||actor.isMaintainer!==true||actor.role!=='maintainer')return false;
 if(Object.hasOwn(actor,'isDelegatedAgent'))return actor.isDelegatedAgent===false;
 // The installed 1.52 certificate-only response omits the delegation flag.
 // Accept that shape only for the exact currently certified human key.
 if(!actor.publicKeyRaw||typeof actor.uri!=='string'||actor.uri.includes('/agents/'))return false;
 const matches=directory.issuedCertificates.filter(({certificate:c})=>c.publicKey.raw===actor.publicKeyRaw);
 if(matches.length!==1)return false;
 const [{certificate:c}]=matches;
 return c.subject===actor.uri&&c.issuer===directory.publisher&&c.role==='maintainer'&&c.revoked===false;
}
