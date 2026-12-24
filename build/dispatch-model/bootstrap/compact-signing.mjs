import assert from 'node:assert/strict';
const paths=['standards-catalog','standards-conformance-witness','runtime-capabilities','prism-media-projections','oauth-protocol-model',
 'capability-conformance-transcript','admission-observer-model','emission-policy','flow-control-model'].map(name=>'/artifacts/'+name+'.json');
paths.push('/kernel/uor-kernel-bundle.json');
const path='/artifacts/release-inventory.json';
function inlineInventory(rows,index){
 const selected=PATHS.map(p=>rows.find(row=>row.path===p));
 if(selected.some(row=>!row))throw Error('Incomplete release inventory');
 return [rows[0],index,...selected];
}
export function compactSigning(source,lib){
 const {flows}=source.runtime.signingJourney;
 const parts=lib.drivers.controller;
 function replace(i,from,to){
   const segments=parts[i].split(from);
   assert.equal(segments.length,2,from);
   parts[i]=segments.join(to);
 }
 // Keep the complete staging receipts for the independent release review.
 flows.stageRelease.push(
   {let:{inventory:'made'},do:['sha256',['encoded',['canon','inventory']]],as:'inventorySha'},
   {let:{path:"'"+path,contentType:"'application/json",made:'=[]',
     bytes:['encoded',['canon',{type:"'uor.release.staged-inventory.v1",kernelSha256:'kernel.sha256',
       kernelBundleBlake3:'receipt.bundleBlake3',inventorySha256:'inventorySha',artifactUuids:['pluck','inventory',"'artifactUuid"]}]]},
    do:'stageAsset',as:'indexAsset'},
   {let:{made:['inlineInventory','inventory','made']}}
 );
 flows.submitting.find(x=>x.let?.intent).let.intent.inventory=['or','inventory','=null'];
 replace(12,"case'pieces':","case'inlineInventory':if(b.length!==1)throw Error('Invalid inventory size');return inlineInventory(a,b[0]);case'pieces':");
 replace(26,'function releaseReview(',inlineInventory.toString().replace('PATHS',JSON.stringify(paths))+'function releaseReview(');
 replace(26,'function checkOperations(vars,purpose,receipt)','async function checkOperations(vars,purpose,receipt,inventory)');
 replace(26,'checkOperations(vars,purpose,review.receipt);','await checkOperations(vars,purpose,review.receipt,review.inventory);');
 replace(26,'const staged=vars[policy.decision.artifacts];',`const inline=vars[policy.decision.artifacts],staged=inventory||inline;
 if(inventory){
 const index=inline[1],ids=inventory.map(r=>r.artifactUuid);
 check(index.path==='${path}'&&index.kind===policy.staging.part&&new Set(ids).size===ids.length&&!ids.includes(index.artifactUuid)&&
 same(inline,inlineInventory(inventory,index))&&index.blake3===digest(canonical({type:'uor.release.staged-inventory.v1',
 kernelSha256:inventory[0].sha256,kernelBundleBlake3:receipt.bundleBlake3,inventorySha256:await sha(canonical(inventory)),artifactUuids:ids})),errors.receipt);
 }`);
}
