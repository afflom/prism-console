// The browser driver and the MCP adapter use the same review operation.
// Only the caller owns a signer. The prepared reply is never the review input.
export function releaseReview(protocol,testnet,io){
 const {candidate,namespace,suffix,envelope,policy}=protocol;
 const {canonical,sha,digest,base64,bytes}=io;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const same=(a,b)=>canonical(a)===canonical(b);
 const encode=x=>base64(bytes(x));
 function wire(prepared,statement){
   const text=JSON.stringify(statement),type=policy.payloadType;
   const pae='DSSEv1 '+bytes(type).length+' '+type+' '+bytes(text).length+' '+text;
   check(prepared.payloadType===type&&prepared.payloadBase64===encode(text)&&
     prepared.paeBase64===encode(pae)&&(!Object.hasOwn(prepared,'statement')||
       same(prepared.statement,statement)),'Prepared statement or signing bytes changed.');
 }
 function checkVersion(next,base){
   const parse=s=>{
     check(typeof s==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s),'Invalid version.');
     const parts=s.split('.').map(Number);
     check(parts.every(Number.isSafeInteger),'Invalid version.');
     return parts;
   };
   const a=parse(next),b=parse(base),i=a.findIndex((n,j)=>n!==b[j]);
   check(i>=0&&a[i]>b[i],'A successor version is required.');
 }
 function checkOperations(vars,purpose,receipt){
   const ops=vars.operations;
   check(Array.isArray(ops)&&ops.length>1,'Reviewed changes are required.');
   const {signal,telemetry}=testnet.contract,tail=ops.at(-1),changes=ops.slice(0,-1);
   check(!changes.some(o=>o?.op===signal.op&&(o.prism===signal.payload.prism||
     o.payload?.prism===signal.payload.prism)),'Duplicate Testnet result.');
   const payload={...signal.payload};
   for(const field of telemetry){
     const value=field==='operationsKappa'?digest(canonical(changes)):testnet.expected[field];
     check(value!==undefined,'Missing telemetry field.');
     payload[field]=value;
   }
   const staged=vars.stagedArtifacts;
   const {first,part,bundle,fields}=policy.staging;
   if(purpose.staging==='none'){
     check(receipt===undefined&&staged===undefined,'Graph changes cannot stage artifacts.');
   }else{
     check(purpose.staging==='verified'&&Array.isArray(staged)&&staged.length>1&&
       staged[0].kind===first&&staged.slice(1).every(r=>r.kind===part)&&
       staged.slice(1).some(r=>r.path===bundle)&&
       staged.every(r=>fields.every(k=>typeof r[k]==='string'&&r[k].length>0))&&
       new Set(staged.map(r=>r.artifactUuid)).size===staged.length,'Incomplete release artifacts.');
     check(receipt?.releaseReady===true&&receipt.parentRevision===vars.expectedRevision&&
       receipt.kernel?.sha256===staged[0].sha256&&receipt.kernel.blake3===staged[0].blake3&&
       receipt.bundleBlake3===tail.payload.kernelBundleBlake3&&
       Object.keys(receipt.outputs).length>0&&Object.keys(receipt.outputs).every(path=>staged.slice(1).some(r=>r.path===path))&&
       staged.slice(1).every(r=>r.path===bundle||Object.hasOwn(receipt.outputs,r.path)),'Release receipt mismatch.');
     check(tail.payload.standardsVerified===true&&tail.payload.standardsFailed===0&&
       Number.isSafeInteger(tail.payload.standardsVerifiedCount)&&tail.payload.standardsVerifiedCount>0&&
       tail.payload.kernelSha256===staged[0].sha256&&/^[a-f0-9]{64}$/.test(staged[0].sha256)&&
       /^blake3:[a-f0-9]{64}$/.test(tail.payload.kernelBundleBlake3),'Missing release evidence.');
     for(const field of [...Object.keys(testnet.contract.verified),...Object.keys(testnet.contract.release)])
       payload[field]=tail.payload[field];
   }
   check(same(tail,{...signal,payload}),'Testnet result differs from the reviewed operations.');
 }
 async function compare(prepared,review){
   const {route,kind,vars,version}=review;
   check(Object.hasOwn(policy.routes,route)&&policy.routes[route].includes(kind),'Unsupported proposal route.');
   const purpose=policy.purposes[kind];
   const {type,fields,baseVersion,defaultVersion,path,predicateType}=candidate;
   check(version===baseVersion&&/^[a-f0-9]{64}$/.test(vars.expectedRevision),'Refresh the proposal parent.');
   check(purpose.version==='default'?vars.targetVersion===undefined:
     purpose.version==='successor'&&typeof vars.targetVersion==='string','Version and release intent disagree.');
   const targetVersion=vars.targetVersion??defaultVersion;
   checkVersion(targetVersion,version);
   checkOperations(vars,purpose,review.receipt);
   const values={...vars,type,namespace,targetVersion},core={};
   for(const field of fields){
     if(field==='stagedArtifacts'&&purpose.staging==='none')continue;
     check(Object.hasOwn(values,field)&&values[field]!==undefined,'Missing proposal field.');
     core[field]=values[field];
   }
   const tag=await sha(namespace+suffix);
   core.candidateRevision=await sha(canonical({baseRevision:vars.expectedRevision,operations:vars.operations}));
   const releaseKappa=digest(canonical(core)),predicate={...core,releaseKappa};
   const subject=[{name:namespace,digest:{sha256:tag}},
     {name:namespace+path+releaseKappa,digest:{sha256:await sha(canonical(predicate))}}];
   check(prepared.admissible===true&&prepared.ledgerTag===tag&&
     policy.receipts.every(k=>prepared[k]===predicate[k]),'Proposal receipt changed.');
   wire(prepared,{_type:envelope,subject,predicateType,predicate});
   return predicate;
 }
 async function authorize(prepared,review,readHead,current,sign){
   const snapshot=structuredClone(review),reply=structuredClone(prepared);
   const expected=await compare(reply,snapshot);
   const head=await readHead();
   check(head?.revision===snapshot.vars.expectedRevision&&head.version===snapshot.version,'Stale proposal parent.');
   check(snapshot.signer&&same(snapshot,current())&&same(snapshot,review)&&same(reply,prepared),
     'Draft, prepared statement or signer changed.');
   return sign(reply.paeBase64,expected);
 }
 async function countersign(prepared,proposal,item){
   const rule=policy.artifacts[item.kind],p=prepared.statement?.predicate;
   check(Object.hasOwn(policy.artifacts,item.kind)&&p&&prepared.proposal===proposal.candidateUuid&&
     prepared.artifactUuid===item.artifactUuid&&prepared.kind===item.kind&&prepared.label===item.label&&
     prepared.productionTag===item.tagSha256&&proposal.stagedArtifacts?.some(r=>same(r,item)),
     'Artifact selection changed.');
   const head=item.kind===policy.staging.first;
   check(head?p.kernelSha256===item.sha256&&p.kernelBlake3===item.blake3&&p.version===proposal.targetVersion:
     p.blake3===item.blake3&&p.path===item.path,'Artifact content changed.');
   const tag=await sha(canonical(p));
   check(item.predicateSha256===tag,'Artifact predicate changed.');
   wire(prepared,{_type:envelope,subject:[{name:namespace,digest:{sha256:item.tagSha256}},
     {name:namespace+rule.path+p[rule.digest],digest:{sha256:tag}}],
     predicateType:'https://uor.foundation/predicates/'+rule.predicate+'/v1',predicate:p});
 }
 return {compare,authorize,wire,countersign};
}
