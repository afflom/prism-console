// Called only after replay of the original checkpoint, graph and Testnet.
// The installed publisher authenticates the reviewer and replays admission.
// Never treat a draft field or the rebuild's releaseReady flag as that result.
const admittedSuccessors=new WeakMap(),replayLedgers=new WeakMap();
function admittedReceipt(receipt){
 return admittedSuccessors.has(receipt)&&admittedSuccessors.get(receipt)===canonJsonStr(receipt);
}
async function attachSuccessor(release,ledger){
 const {receipt:r,bundle}=release,s=r.reviewSubject;
 const text=value=>UOR_TE.encode(value),hash=value=>releaseDigest(text(canonJsonStr(value)));
 const check=value=>requireMatch(value,'Independent verification pending. No assets were staged.');
 const before=JSON.stringify(bundle),bytes=text(before);
 check(r.releaseReady===false&&s.parentRevision===r.parentRevision&&s.kernelSha256===r.kernel.sha256&&
   s.bundleBlake3===r.bundleBlake3&&releaseDigest(bytes)===s.bundleBlake3&&hash(r.outputs)===s.outputsBlake3&&hash(s)===r.reviewSubjectBlake3);
 const lookup={parentRevision:r.parentRevision,reviewSubjectBlake3:r.reviewSubjectBlake3,bundleSha256:await uorSha256Hex(bytes)};
 const response=await fetch('/reviewed-successor',{method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{authorization:await buildBearer(),'content-type':'application/json'},body:JSON.stringify(lookup)});
 check(typeof ledger==='string'&&/^[0-9a-f]{64}$/.test(ledger)&&response.headers.get('x-prism-ledger')===ledger);
 check(response.ok&&response.headers.get('content-type')==='application/json');
 const result=await response.json(),outputs={...r.outputs},next=JSON.parse(before);
 check(Object.keys(lookup).every(k=>result[k]===lookup[k])&&Array.isArray(result.documents)&&result.documents.length===2&&
   sameRecord(s.evidence,['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json']));
 for(const [i,path] of s.evidence.entries()){
   const item=next.assets[path],body=result.documents[i];
   check(item&&typeof item.bodyText==='string'&&typeof body==='string');
   let doc,pending;
   try{doc=JSON.parse(body);pending=JSON.parse(item.bodyText)}catch{check(false)}
   check(doc&&pending);
   if(!i){
     const observed=result.standards;
     check(observed?.independent===true&&['verifications','allPassed','verifiedCount','failedChecks'].every(k=>sameRecord(observed[k],doc[k]))&&
       sameRecord(observed.contradictions,doc.contradictions??[]));
   }
   check(JSON.stringify(doc)===body&&pending.type==='uor.verification-pending.v1'&&
     doc.kernelSha256===s.kernelSha256&&!(doc.contradictions??[]).length&&
     (i===0?doc.type==='uor.standards-conformance-witness.v1'&&doc.allPassed===true:
       doc.type==='uor.capability-conformance-transcript.v1'&&doc.allChecksPassed===true&&doc.negativeTestsFailed===0));
   item.bodyText=body;
   outputs[path]=releaseDigest(text(body));
 }
 const final=text(JSON.stringify(next));
 check(final.length<8388608&&await uorSha256Hex(final)===result.finalBundleSha256);
 const subject={...s,bundleBlake3:releaseDigest(final),outputsBlake3:hash(outputs)};
 const id=hash(subject);
 check(id===result.finalReviewSubjectBlake3&&id!==lookup.reviewSubjectBlake3&&
   JSON.stringify(bundle)===before&&hash(r.reviewSubject)===lookup.reviewSubjectBlake3);
 const receipt={...r,outputs,bundleBlake3:subject.bundleBlake3,bundleBytes:final.length,reviewSubject:subject,reviewSubjectBlake3:id};
 const identity={bundleBlake3:subject.bundleBlake3,sourceBlake3:s.sourceBlake3,kernelSha256:s.kernelSha256,reviewSubjectBlake3:id};
 return {bundle:next,receipt,identity,standards:{...result.standards,...identity}};
}
