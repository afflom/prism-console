// Both the signing action and the cards consume this same ordered page.
function visibleProposals() {
  const filter=el('scm-validity-filter')?.value||'eligible';
  const order=el('scm-sort')?.value||'newest';
  const query=(el('scm-search')?.value||'').toLowerCase();
  const rows=state.lastProposals.filter(p=>{
    if(filter==='eligible'&&!actionableProposal(p))return false;
    if(filter==='promoted'&&p.status!=='promoted')return false;
    return !query||JSON.stringify(p).toLowerCase().includes(query);
  });
  return rows.sort((a,b)=>{
    if(order==='version_desc')return cmpSemver(b.targetVersion,a.targetVersion);
    const diff=Number(proposalLogIndex(a)||0)-Number(proposalLogIndex(b)||0);
    return order==='oldest'?diff:-diff;
  }).slice(0,12);
}
function actionableProposal(p){
  return !!p?.candidateUuid&&['ready_to_sign','approved_ready_to_promote'].includes(p.status)&&
    !!state.lastWorkspace?.revision&&p.expectedRevision===state.lastWorkspace.revision;
}
let renderedProposals=[];
function reviewedProposal(id){
  const rows=visibleProposals();
  if(!sameRecord(rows,renderedProposals))return null;
  return rows.find(p=>actionableProposal(p)&&(!id||p.candidateUuid===id))||null;
}
async function signReviewedRow(event,p){
  if(!event.isTrusted||!actionableProposal(p)||state.sessionLocked||event.currentTarget.disabled)return;
  const button=event.currentTarget;
  button.disabled=true;
  const signer=state.custody?.publicKeyRaw;
  try{
    await loadPlatformData();
    if(!signer||signer!==state.custody?.publicKeyRaw||state.sessionLocked||
      !sameRecord(p,reviewedProposal(p.candidateUuid)))throw Error('Queue changed. Review the proposal again.');
    await signAndPromoteProposal(p.candidateUuid);
  }catch(error){el('scm-sign-status').textContent=error.message}
  finally{button.disabled=false}
}
