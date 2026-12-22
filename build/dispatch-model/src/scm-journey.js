// Keep confirmations in this page only. Testnet never retries a signature or
// submits a graph. It observes the signed-in draft list and public queue.
const handoffActions=new Map();
function graphPredicate(pg,vars){
  const doc=preparedStatement(pg),p=doc.predicate,ns='uor://uor/containers';
  requireMatch(doc._type==='https://in-toto.io/Statement/v1'&&
    doc.predicateType==='https://uor.foundation/predicates/release-candidate/v1'&&
    p?.namespace===ns&&p.type==='uor.graph.delta-candidate.v1'&&
    typeof p.targetVersion==='string'&&p.targetVersion.length>0&&/^[a-f0-9]{64}$/.test(p.candidateRevision)&&
    /^blake3:[a-f0-9]{64}$/.test(p.releaseKappa)&&doc.subject?.length===2&&doc.subject[0].name===ns&&
    doc.subject[1].name===ns+'/release/'+p.releaseKappa&&doc.subject.every(row=>/^[a-f0-9]{64}$/.test(row.digest?.sha256))&&
    p.summary===vars.summary&&p.expectedRevision===vars.expectedRevision&&sameRecord(p.operations,vars.operations)&&
    sameRecord(p.stagedArtifacts||[],vars.stagedArtifacts||[]),'Prepared graph is unrelated to this draft.');
  return p;
}
function assemblyReadback(draft,release){
  const {receipt,plan}=release;
  const owner=privateIdentity();
  if(owner&&draft.durable&&draft.sealed)handoffActions.set('release',{owner,assembled:true,
    manifest:accountMarker(draft.artifactManifest),parts:plan.uploadCount,files:draft.artifactManifest.length,
    id:draft.draftId,kernel:receipt.kernel.sha256,bundle:receipt.bundleBlake3,source:receipt.sourceBlake3,blocked:receipt.releaseReady!==true});
}
function checkSubmitted(row,entry){
  const {statement,submitted,subject}=entry;
  return row?.candidateUuid===submitted.candidateUuid&&row.logIndex===submitted.rekorLogIndex&&
    row.proposerUri===subject&&['ready_to_sign','approved_ready_to_promote'].includes(row.status)&&
    row.admission?.eligible===true&&row.admission.admissible===true&&row.admission.predecessorOk===true&&
    ['expectedRevision','targetVersion','candidateRevision','releaseKappa','summary'].every(k=>row[k]===statement[k])&&
    sameRecord(statement.operations,row.operations);
}
async function inspectHandoff(entry,checkDismissal){
  const active=()=>entry.owner&&entry.owner===privateIdentity();
  const check=ok=>requireMatch(ok,'SCM submission or draft state changed. Inspect the queue before retrying.');
  check(active());
  const dk=entry.sealed?await deriveDraftKey():null;
  check(active()&&(!entry.sealed||dk));
  const options={requireAuth:true,headers:dk?{'x-uor-draft-key':dk}:{}};
  const result=await gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk},options);
  const list=result?.workspaceDrafts;
  check(active()&&list?.owner===entry.subject&&list.workspaceRevision===entry.statement.expectedRevision&&
    Array.isArray(list.drafts)&&list.count===list.drafts.length);
  const matches=list.drafts.filter(row=>row.draftId===entry.id);
  if(checkDismissal)check(!matches.length);
  else check(matches.length===1&&matches[0].rekorUuid===entry.record&&matches[0].durable===true&&
    matches[0].sealed===entry.sealed&&matches[0].owner===entry.subject);
  const rows=(await gql('{ releaseProposals }'))?.releaseProposals;
  check(active()&&Array.isArray(rows));
  const queue=rows.filter(p=>p?.candidateUuid===entry.submitted.candidateUuid);
  check(queue.length===1&&checkSubmitted(queue[0],entry));
  return {dk,options};
}
async function finishGraphHandoff(draft,statement,submitted,owner,release){
  const key=release?'release':'graph',subject=state.issuance?.certificate?.subject;
  const entry={id:draft.draftId,record:draft.rekorUuid,subject,owner,sealed:draft.sealed,
    initial:draft.expectedRevision,submitted,statement};
  requireMatch(owner&&privateIdentity()===owner&&draft.owner===subject&&draft.durable===true&&
    /^[0-9a-f]{80}$/.test(entry.record)&&submitted?.admitted===true&&submitted.simdVerified===true&&
    /^[a-f0-9]{80}$/.test(submitted.candidateUuid)&&submitted.candidateUuid!==entry.record&&
    Number.isSafeInteger(submitted.rekorLogIndex)&&submitted.rekorLogIndex>=0&&
    ['candidateRevision','releaseKappa','targetVersion'].every(k=>submitted[k]===statement[k]),
    'SCM receipt mismatch. Draft retained. Inspect the queue before retrying.');
  const {dk,options}=await inspectHandoff(entry,false);
  requireMatch(privateIdentity()===owner,'Account changed. Draft retained.');
  const result=await gql('mutation($id:String!,$dk:String){dismissWorkspaceDraft(draftId:$id,draftKey:$dk)}',
    {id:entry.id,dk},options);
  const ack=result?.dismissWorkspaceDraft;
  requireMatch(privateIdentity()===owner&&ack?.deleted===true&&ack.durable===true&&ack.draftId===entry.id&&
    /^[a-f0-9]{80}$/.test(ack.rekorUuid)&&![entry.record,submitted.candidateUuid].includes(ack.rekorUuid)&&
    Number.isSafeInteger(ack.rekorLogIndex)&&ack.rekorLogIndex>submitted.rekorLogIndex,
    'Submitted to SCM. Draft dismissal is unconfirmed. Inspect the queue before retrying.');
  handoffActions.set(key,{...release?handoffActions.get(key):{},...entry,dismissed:true});
}
async function observeHandoff(journey,target){
  const {id,execution:{receipt,checks}}=journey,evidence={steps:[]};
  const release=receipt==='release',entry=handoffActions.get(receipt);
  try{
    requireMatch((release||receipt==='graph')&&sameRecord(checks,release?
      ['manifest','rebuild','stage','submit']:['draft','revision','queue','dismiss']),'Invalid handoff definition');
    if(!entry||!entry.owner||entry.owner!==privateIdentity())return null;
    if(release){
      requireMatch(entry.assembled&&entry.parts>=entry.files&&entry.files>=2,'Incomplete assembly');
      evidence.steps.push({step:'manifest',files:entry.files,parts:entry.parts},{step:'rebuild',matched:true});
      if(entry.blocked)return {id,pass:false,detail:'Independent verification pending. No assets were staged.',evidence};
      const staged=entry.statement.stagedArtifacts;
      requireMatch(entry.dismissed&&Array.isArray(staged)&&staged.some(r=>r.path==='/kernel/uor-kernel-bundle.json'&&r.kind==='chunk')&&
        staged.filter(r=>r.kind==='kernel-head').length===1&&staged[0].sha256===entry.kernel&&
        staged.every(r=>/^[a-f0-9]{80}$/.test(r.artifactUuid))&&
        entry.statement.operations.at(-1)?.payload?.kernelBundleBlake3===entry.bundle,'Incomplete staging');
      evidence.steps.push({step:'stage',receiptMatched:true});
    }else{
      requireMatch(entry.sealed&&entry.dismissed&&entry.initial,'Incomplete draft');
      evidence.steps.push({step:'draft',private:true,durable:true});
      requireMatch(entry.statement.expectedRevision===target.revision,'Unexpected parent');
      evidence.steps.push({step:'revision',parentMatches:true,rebased:entry.initial!==target.revision});
    }
    await inspectHandoff(entry,true);
    requireMatch(entry===handoffActions.get(receipt),'Draft changed');
    if(release)evidence.steps.push({step:'submit',queued:true});
    else evidence.steps.push({step:'queue',sameOperations:true},{step:'dismiss',absent:true});
    return {id,pass:true,detail:'SCM handoff confirmed.',evidence};
  }catch{return {id,pass:false,detail:'SCM handoff incomplete.',evidence}}
}
