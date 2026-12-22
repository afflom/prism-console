// The published series is derived from authenticated proposal fields.
// A draft key and private notes never enter the public review projection.
function changeKey(op){
  return JSON.stringify([op.prism,op.op,op.payload?.id??op.uri??null]);
}
function patchSeries(row){
  const op=row.operations?.[0];
  return JSON.stringify([row.proposerUri,row.targetVersion,op?.op,op?.prism,op?.payload?.id]);
}
function patchNumber(row,rows){
  return rows.filter(p=>patchSeries(p)===patchSeries(row)&&proposalLogIndex(p)<=proposalLogIndex(row)).length;
}
function reviewDecision(row,quorum){
  const approvers=new Set((row.approvals??[]).map(a=>a.approverUri).filter(Boolean));
  const blocked=row.admission?.eligible!==true||row.admission?.admissible!==true||
    !!row.admission?.contradictions?.length||!!row.blockers?.length;
  const ready=!blocked&&Number.isSafeInteger(quorum)&&quorum>0&&approvers.size>=quorum;
  return {count:approvers.size,blocked,promotable:ready&&row.status==='approved_ready_to_promote',
    promoted:row.status==='promoted'};
}
function changedTargets(draft,head,queue){
  const targets=new Set(draft.operations.map(changeKey)),seen=new Set(),conflicts=[];
  while(head!==draft.expectedRevision){
    if(seen.has(head))throw Error('Cyclic revision history.');
    seen.add(head);
    const rows=queue.filter(p=>p.status==='promoted'&&p.candidateRevision===head);
    if(rows.length!==1||!Array.isArray(rows[0].operations))throw Error('Reopen the draft against a known parent.');
    for(const op of rows[0].operations)if(targets.has(changeKey(op)))conflicts.push(op);
    head=rows[0].expectedRevision;
  }
  return conflicts;
}
function reviewRebase(draft,head,queue){
  if(!draft.expectedRevision||head===draft.expectedRevision)return;
  const conflicts=changedTargets(draft,head,queue);
  if(conflicts.length)throw Error('Conflicting edits. Save a resolved draft on the current parent: '+JSON.stringify(conflicts));
  if(!confirm('Rebase this draft from '+draft.expectedRevision+' to '+head+'?\n'+JSON.stringify(draft.operations,null,2)))
    throw Error('Rebase cancelled. Draft retained.');
}
let queueOffset=0,queueFilter='',queueRequest=0;
function proposalPage(rows,key,size){
  if(queueFilter!==key){queueOffset=0;queueFilter=key}
  queueOffset=Math.min(queueOffset,Math.floor(Math.max(0,rows.length-1)/size)*size);
  return rows.slice(queueOffset,queueOffset+size);
}
function queueControls(list){
  const nav=document.createElement('nav');
  nav.setAttribute('aria-label','Proposal pages');
  for(const [label,delta] of [['Previous',-1],['Next',1]]){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.disabled=delta<0?queueOffset===0:queueOffset+config.scmReview.pageSize>=filteredCount;
    button.addEventListener('click',async()=>{
      button.disabled=true;
      queueOffset+=delta*config.scmReview.pageSize;
      await loadPlatformData();
    });
    nav.append(button);
  }
  list.append(nav);
}
let filteredCount=0;
