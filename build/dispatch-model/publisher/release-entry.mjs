// Publisher entry for the first 1.51.0 -> 1.52.0 cutover. The trusted
// snapshot selects the temporary signing plan and the route together.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openCutover} from './cutover.mjs';
import {withReleaseSigning} from './signing-route.mjs';
import {selectServingBytes} from '../verifier/serving-gate.mjs';

const archivePin='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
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

export function openReleasePublisher({origin,snapshot,onServed}){
 const entry=openCutover({origin,snapshot,selectServingBytes,onServed});
 const routes=new WeakMap();
 function current(){
   const {policy,signing,archive}=snapshot();
   if(policy.route.mode!=='archive'||signing===undefined)return;
   if(!plans.has(signing)||policy.route.archiveSha256!==archivePin||digest(archive)!==archivePin)
     throw Error('Inconsistent signing installation');
   return signing;
 }
 return {async fetch(request){
   const url=new URL(request.url);
   if(url.origin!==origin)return empty(403);
   const resource=url.pathname.startsWith('/release-signing/');
   const index=request.method==='GET'&&['/','/index.html'].includes(url.pathname);
   // Never route MCP, authorization or proposed content through a signer.
   if(!resource&&!index)return entry.fetch(request);
   try{
     const binding=current();
     if(!binding&&resource)return empty(404);
     if(binding&&!routes.has(binding)){
       routes.set(binding,withReleaseSigning({origin,fetch:req=>entry.fetch(req),
         plan:plans.get(binding),action:readFileSync(new URL('./signing-action.mjs',import.meta.url))}));
     }
     const serve=binding?await routes.get(binding):req=>entry.fetch(req);
     const response=await serve(request);
     // An activation, cancellation or replacement can race an async read.
     if(binding!==current())return empty(503);
     if(binding&&index&&response.headers.get('x-prism-installation')!==archivePin)return empty(503);
     return response;
   }catch{return empty(503)}
 }};
}
