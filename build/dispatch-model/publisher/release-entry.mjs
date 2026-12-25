// Publisher entry for the first 1.51.0 -> 1.52.0 cutover. The trusted
// snapshot selects at most one temporary signing action (evidence review OR
// release signing, never both) alongside the pinned 1.51.0 archive route.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openCutover} from './cutover.mjs';
import {withEvidenceSigning} from './evidence-signing-route.mjs';
import {withReleaseSigning} from './signing-route.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';

const archivePin='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
const evidencePayloadType='application/vnd.in-toto+json';
const evidencePredicateType='https://uor.foundation/predicates/prism-evidence-review/v1';
const publicEvidencePlanKeys=[
  'finalBundleSha256',
  'paeSha256',
  'parentRevision',
  'payloadType',
  'predicateType',
  'publicKeyRaw',
  'publisher',
  'reviewSubjectBlake3',
  'reviewedBundleSha256',
  'reviewer',
  'statementBytes',
  'statementSha256',
  'type',
];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const isHex64=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const isKeyRaw=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const empty=status=>new Response(null,{status,headers:{'cache-control':'no-store'}});

// Call once with the bytes from signing-plan and its independently reviewed
// digest. Keep the returned binding private to the publisher's snapshot.
const plans=new WeakMap();
export function bindSigningPlan(bytes,signingPlanSha256){
 const copy=Buffer.from(new Uint8Array(bytes));
 if(digest(copy)!==signingPlanSha256)throw Error('Unexpected signing plan digest');
 const plan=JSON.parse(copy);
 if(plan.type!=='prism.release-signing-plan.v1'||plan.parent?.version!=='1.51.0'||plan.version!=='1.52.0')
   throw Error('Unexpected signing plan transition');
 const binding=Object.freeze({signingPlanSha256});
 plans.set(binding,copy);
 return binding;
}

// Call once with the public-commitment bytes from evidenceSigningPlan and its
// independently reviewed digest. Never include private statement.json or
// request.pae bytes here; the maintainer selects them locally in-browser.
const evidencePlans=new WeakMap();
export function bindEvidenceSigningPlan(bytes,evidencePlanSha256){
 const copy=Buffer.from(new Uint8Array(bytes));
 if(digest(copy)!==evidencePlanSha256)throw Error('Unexpected evidence signing plan digest');
 const plan=JSON.parse(copy);
 if(!plan||typeof plan!=='object'||Array.isArray(plan)||plan.type!=='prism.evidence-signing-plan.v1')
   throw Error('Unexpected evidence signing plan');
 const keys=Object.keys(plan).sort();
 if(keys.length!==publicEvidencePlanKeys.length||keys.some((k,i)=>k!==publicEvidencePlanKeys[i]))
   throw Error('Evidence signing plan may contain only public commitment fields');
 if(plan.payloadType!==evidencePayloadType||plan.predicateType!==evidencePredicateType)
   throw Error('Unexpected evidence signing plan type');
 if(!isKeyRaw(plan.publicKeyRaw)||!Number.isInteger(plan.statementBytes)||plan.statementBytes<=0)
   throw Error('Invalid evidence signing plan key or size');
 for(const field of ['parentRevision','reviewedBundleSha256','finalBundleSha256','statementSha256','paeSha256']){
   if(!isHex64(plan[field]))throw Error('Invalid evidence signing plan digest: '+field);
 }
 const binding=Object.freeze({evidencePlanSha256});
 evidencePlans.set(binding,copy);
 return binding;
}

export function openReleasePublisher({origin,snapshot,onServed}){
 const entry=openCutover({origin,snapshot,selectServingBytes,onServed});
 const routes=new WeakMap();
 function current(){
   const {policy,signing,evidenceSigning,archive}=snapshot();
   if(policy.route.mode!=='archive')return;
   if(signing===undefined&&evidenceSigning===undefined)return;
   if(signing!==undefined&&evidenceSigning!==undefined)
     throw Error('Cannot select release signing and evidence signing together');
   if(signing!==undefined){
     if(!plans.has(signing)||policy.route.archiveSha256!==archivePin||digest(archive)!==archivePin)
       throw Error('Inconsistent signing installation');
     return {kind:'release',binding:signing};
   }
   if(!evidencePlans.has(evidenceSigning)||policy.route.archiveSha256!==archivePin||digest(archive)!==archivePin)
     throw Error('Inconsistent evidence signing installation');
   return {kind:'evidence',binding:evidenceSigning};
 }
 return {async fetch(request){
   const url=new URL(request.url);
   if(url.origin!==origin)return empty(403);
   const releaseResource=url.pathname.startsWith('/release-signing/');
   const evidenceResource=url.pathname.startsWith('/evidence-signing/');
   const index=request.method==='GET'&&['/','/index.html'].includes(url.pathname);
   // Never route MCP, authorization or proposed content through a signer.
   if(!releaseResource&&!evidenceResource&&!index)return entry.fetch(request);
   try{
     const active=current();
     if((releaseResource&&active?.kind!=='release')||(evidenceResource&&active?.kind!=='evidence'))
       return empty(404);
     if(active&&!routes.has(active.binding)){
       routes.set(active.binding,active.kind==='release'
         ?withReleaseSigning({origin,fetch:req=>entry.fetch(req),
           plan:plans.get(active.binding),action:readFileSync(new URL('./signing-action.mjs',import.meta.url))})
         :withEvidenceSigning({origin,fetch:req=>entry.fetch(req),
           plan:evidencePlans.get(active.binding),action:readFileSync(new URL('./evidence-signing-action.mjs',import.meta.url))}));
     }
     const serve=active?await routes.get(active.binding):req=>entry.fetch(req);
     const response=await serve(request);
     // An activation, cancellation or replacement can race an async read.
     const after=current();
     if(after?.kind!==active?.kind||after?.binding!==active?.binding)return empty(503);
     if(active&&index&&response.headers.get('x-prism-installation')!==archivePin)return empty(503);
     return response;
   }catch{return empty(503)}
 }};
}
