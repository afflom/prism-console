import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {controllerProjection} from './controller-projection.mjs';

export function installSuccessorPolicy(source,lib,host){
 const policy=JSON.parse(readFileSync(new URL('../models/successor-review.json',import.meta.url)));
 const model=source.runtime.handoffReview;
 assert.ok(!Object.hasOwn(model,'successor'));
 model.successor=policy;
 // The controller receives the projected object. Refuse changes to its
 // authorization destination or predicates before emitting the browser.
 const digest=host.blake3Hex(Buffer.from(canonical(policy)));
 controllerProjection(source,lib,host).change('compiler.controller',out=>{
   const checks=out.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
   checks.unshift({$equal:[{$blake3:{$canonical:{$get:[{$input:'ui'},'handoffReview','successor']}}},digest]});
 });
 const pieces=lib.drivers.controller;
 const i=pieces.indexOf('@prism:handoffReview@')+1;
 const edit=(start,end,body)=>{
   const code=pieces[i],a=code.indexOf(start),b=code.indexOf(end,a+start.length);
   assert.ok(i>0&&a>=0&&a===code.lastIndexOf(start)&&b>a,start);
   pieces[i]=code.slice(0,a)+body+code.slice(b);
 };
 edit('return admittedSuccessors.has(receipt)', '\n}',`return admittedSuccessors.has(receipt)&&handoffRule({stored:admittedSuccessors.get(receipt),current:canonJsonStr(receipt)},handoffModel.successor.receipt);`);
 edit('const check=value=>requireMatch(value,\'Independent verification pending.', ' const before=JSON.stringify(bundle)',`const policy=handoffModel.successor;
 const check=(condition,name,facts)=>{
   requireMatch(condition,policy.message);
   if(name)for(const rule of policy[name])requireMatch(handoffRule({...facts,policy},rule),policy.message);
 };
`);
 edit('check(r.releaseReady===false',' const lookup={parentRevision:r.parentRevision',`check(true,'before',{r,s,bundle:releaseDigest(bytes),outputs:hash(r.outputs),subject:hash(s)});
`);
 edit("const response=await fetch('/reviewed-successor'",' for(const [i,path] of s.evidence.entries()',`const response=await fetch(policy.endpoint,{...policy.transport,
   headers:{authorization:await buildBearer(),'content-type':policy.mime},body:JSON.stringify(lookup)});
 check(typeof ledger==='string'&&/^[0-9a-f]{64}$/.test(ledger),'reply',{ok:response.ok,ledger,received:response.headers.get(policy.ledgerHeader),type:response.headers.get('content-type')});
 const result=await response.json(),outputs={...r.outputs},next=JSON.parse(before);
 check(Array.isArray(result?.documents),'lookup',{s,result,lookup});
`);
 edit('check(doc&&pending);','   item.bodyText=body;',`check(doc&&pending&&JSON.stringify(doc)===body,'document',{doc,pending,s,conflicts:(doc.contradictions??[]).length});
   const observed=result.standards;
   check(true,i===0?'standards':'capabilities',{doc,observed});
   if(!i){
     for(const field of policy.standardsFields)check(sameRecord(observed[field],doc[field]));
     check(sameRecord(observed.contradictions,doc.contradictions??[]));
   }
`);
 edit('check(final.length<8388608',' const subject={...s,bundleBlake3:releaseDigest(final)', '');
 edit('check(id===result.finalReviewSubjectBlake3',' const receipt={...r,outputs,bundleBlake3:subject.bundleBlake3',`const digest=await uorSha256Hex(final);
 check(id!==lookup.reviewSubjectBlake3&&JSON.stringify(bundle)===before&&hash(r.reviewSubject)===lookup.reviewSubjectBlake3,
   'final',{bytes:final.length,hash:digest,id,result});
`);
}
