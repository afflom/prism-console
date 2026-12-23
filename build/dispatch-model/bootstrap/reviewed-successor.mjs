// Apply after the modeled handoff review, before building the serving image.
// Keep replay of the original graph, revision, links and standards digest.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const helper=readFileSync(new URL('../src/reviewed-successor.js',import.meta.url),'utf8');
export function installReviewedSuccessor(library){
 const next=library.drivers.controller.slice();
 const change=(old,replacement)=>{
   const matches=next.flatMap((part,i)=>typeof part==='string'&&part.includes(old)?[i]:[]);
   assert.equal(matches.length,1,old);
   const [i]=matches;
   assert.equal(next[i].split(old).length,2,old);
   next[i]=next[i].replace(old,()=>replacement);
 };
 const ready="reviewStep('ready',{receipt,reply});";
 const standards="reviewStep('standards',{contract:c,standards,subject,catalog,covered:coversStandards(catalog,standards.verifications,c.verification)});";
 const telemetry='Object.assign(payload,project(standards,c.verified),project(receipt,c.release));';
 change(ready+'const catalog=JSON.parse(bundle.assets[c.catalog].bodyText).standards;'+standards+telemetry,
   `const attached=await attachSuccessor(release);
   requireMatch(sameRecord(current(),pinned)&&sameRecord(batch,operations),'Release changed during admission.');
   {
     const {standards,identity:subject,receipt,bundle}=attached;
     const catalog=JSON.parse(bundle.assets[c.catalog].bodyText).standards;
     ${standards}
     ${telemetry}
     Object.assign(release,{receipt,bundle});
     admittedSuccessors.add(receipt);
   }`);
 const fn='async function checkedGraphOperations(';
 change(fn,helper+'\n'+fn);
 // Record the pending stop before the call and the new identity only if
 // both the Testnet replay and the independent admission succeeded.
 const call='ops=await checkedGraphOperations(ops,release);';
 const prior='if(release)assemblyReadback(a,release);';
 assert.ok(next.some(p=>typeof p==='string'&&p.includes(prior)));
 change(call,call+prior);
 change('blocked:receipt.releaseReady!==true','blocked:!admittedSuccessors.has(receipt)');
 library.drivers.controller=next;
}
