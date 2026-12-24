// Apply after the modeled handoff review, before building the serving image.
// Keep replay of the original graph, revision, links and standards digest.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const helper=readFileSync(new URL('../src/reviewed-successor.js',import.meta.url),'utf8');
export function installReviewedSuccessor(library,{signingJourney=false}={}){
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
   `const attached=await attachSuccessor(release,replayLedgers.get(answer));
   requireMatch(sameRecord(current(),pinned)&&sameRecord(batch,operations),'Release changed during admission.');
   {
     const {standards,identity:subject,receipt,bundle}=attached;
     const catalog=JSON.parse(bundle.assets[c.catalog].bodyText).standards;
     ${standards}
     ${telemetry}
     Object.assign(release,{receipt,bundle});
     admittedSuccessors.set(receipt,canonJsonStr(receipt));
   }`);
 const fn='async function checkedGraphOperations(';
 change(fn,helper+'\n'+fn);
 // Record the pending stop before the call and the new identity only if
 // both the Testnet replay and the independent admission succeeded.
 const call=signingJourney?'g=await checkedGraphOperations(g,e);':'ops=await checkedGraphOperations(ops,release);';
 const prior=signingJourney?'if(e)assemblyReadback(a,e);':'if(release)assemblyReadback(a,release);';
 assert.ok(next.some(p=>typeof p==='string'&&p.includes(prior)));
 change(call,call+prior);
 const receipt=signingJourney?'c':'receipt';
 change('blocked:'+receipt+'.releaseReady!==true','blocked:!admittedReceipt('+receipt+')');
 const response=signingJourney?'e':'res';
 const end='return a?.result;}async function gqlFull(';
 change(end,"if(a?.result&&typeof a.result==='object')replayLedgers.set(a.result,"+response+".headers.get('x-prism-ledger'));"+end);
 // Keep the original object for the identity check. Keep a separate deep
 // snapshot for all fields, including changes during the head read.
 change('receipt?.releaseReady===true&&receipt.parentRevision','admittedReceipt(receipt)&&receipt.parentRevision');
 change('const expected=await compare(reply,snapshot);',
   'const original=review.receipt;const expected=await compare(reply,{...snapshot,receipt:original});');
 change('check(snapshot.signer&&same(snapshot,current())&&same(snapshot,review)',
   "const latest=current();check(original===undefined||(admittedReceipt(original)&&original===review.receipt&&original===latest.receipt),'Release receipt changed.');check(snapshot.signer&&same(snapshot,latest)&&same(snapshot,review)");
 library.drivers.controller=next;
}
