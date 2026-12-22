// Review operates on copies. The only compiler input from a release draft is a
// checkpoint of model edits. Uploaded outputs serve as comparison specimens.
const releaseDigest=bytes=>'blake3:'+uorBlake3Hex(bytes);
function sameRecord(a,b){return canonJsonStr(a)===canonJsonStr(b)}
function requireMatch(ok,why){if(!ok)throw Error(why)}
function draftFiles(manifest){
  const entries=new Map();
  requireMatch(Array.isArray(manifest)&&manifest.length>0,'Missing revision manifest.');
  for(const row of manifest){
    requireMatch(typeof row?.path==='string' && !entries.has(row.path),'Repeated or absent file path.');
    entries.set(row.path,row);
  }
  return entries;
}
async function saveHandoff(preview,summary,operations,status){
  const {baseSource:expectedSource,checkpoint,checkpointBlake3}=preview;
  const plan=await workspaceRequest({view:'handoff',expectedSource,checkpoint,checkpointBlake3,summary,operations,includeUploads:true});
  const header=plan.finish?.arguments;
  requireMatch(header?.visibility==='private'&&plan.finish.name==='prism_workspace_draft'&&header.action==='put'&&
    header.bundleRebuild===true&&header.expectedRevision===checkpoint.parentRevision&&header.candidateRevision===checkpoint.resultSource&&
    sameRecord(header.operations,operations)&&header.summary===summary&&header.releaseKappa===plan.bundleBlake3&&
    plan.uploadCount===plan.uploads?.length&&plan.uploadCount>0,'Private handoff receipt mismatch.');
  const files=draftFiles(header.artifactManifest);
  const tasks=plan.uploads;
  for(const {name,arguments:a} of tasks){
    const file=files.get(a.path),chunk=file?.chunks?.[a.chunkIndex],bytes=b64d(a.contentBase64);
    requireMatch(name==='prism_workspace_draft'&&a.action==='put_artifact'&&a.draftId===header.draftId&&
      a.visibility==='private'&&a.contentType===file?.contentType&&a.chunkCount===file.chunkCount&&
      bytes.length===chunk?.rawBytes&&bytes.length<=38500&&releaseDigest(bytes)===chunk.blake3,'Unexpected private upload.');
  }
  for(const [index,call] of tasks.entries()){
    status.textContent='Saving encrypted file parts · '+(index+1)+' of '+tasks.length;
    const a=call.arguments,r=await draftRequest(call);
    const part=files.get(a.path).chunks[a.chunkIndex];
    requireMatch(!part.recordUuid&&r.stored===true&&r.sealed===true&&r.durable===true&&r.blake3===part.blake3&&
      r.path===a.path&&r.chunkIndex===part.chunkIndex&&r.chunkCount===a.chunkCount&&r.rawBytes===part.rawBytes&&
      /^[a-f0-9]{64,128}$/.test(r.rekorUuid),'Private part receipt mismatch.');
    part.recordUuid=r.rekorUuid;
  }
  for(const file of files.values())requireMatch(file.chunks.every(c=>c.recordUuid),'Incomplete upload.');
  const saved=await draftRequest(plan.finish);
  requireMatch(saved.draftId===header.draftId&&saved.stored===true&&saved.sealed===true&&saved.durable===true&&saved.targetLayer==='system'&&saved.rekorUuid,'Private manifest was not confirmed.');
  return {id:header.draftId,count:plan.uploadCount,bundle:plan.bundleBlake3,record:saved.rekorUuid};
}
async function loadHandoffFile(draft,file,key){
  const {path,contentType,rawBytes,chunkCount,chunks}=file;
  requireMatch(Number.isSafeInteger(rawBytes)&&rawBytes>0&&rawBytes<=8388608&&Array.isArray(chunks)&&chunks.length===chunkCount&&
    chunkCount>0&&chunkCount<=8192,'Invalid file extent.');
  const bytes=new Uint8Array(rawBytes);
  let pos=0;
  for(const [ci,chunk] of chunks.entries()){
    requireMatch(chunk.chunkIndex===ci&&Number.isSafeInteger(chunk.rawBytes)&&chunk.rawBytes>0&&chunk.rawBytes<=38500&&
      pos+chunk.rawBytes<=rawBytes,'Invalid part inventory.');
    const pinned=chunk.recordUuid;
    const advertised=draft.stagedDraftArtifacts?.find(x=>x.path===path)?.chunks?.find(c=>c.chunkIndex===ci);
    let row;
    if(advertised?.rekorUuid===pinned || !pinned){
      const res=await gql('query($d:String!,$p:String!,$ci:Int){workspaceDraftArtifact(draftId:$d,path:$p,chunkIndex:$ci)}',
        {d:draft.draftId,p:path,ci},{requireAuth:true,headers:{'x-uor-draft-key':key}});
      row=res?.workspaceDraftArtifact;
    }
    if(pinned&&row?.rekorUuid!==pinned){
      row=await draftRequest({name:'prism_workspace_draft',arguments:{action:'get_artifact',draftId:draft.draftId,path,chunkIndex:ci,recordUuid:pinned}});
    }
    requireMatch(row?.found===true&&row.draftId===draft.draftId&&row.path===path&&row.chunkIndex===ci&&
       row.chunkCount===chunkCount&&row.contentType===contentType&&row.rawBytes===chunk.rawBytes&&row.blake3===chunk.blake3&&
       (!pinned||row.rekorUuid===pinned),'Missing or changed part '+path+' #'+ci);
    const part=b64d(row.contentBase64);
    requireMatch(part.length===chunk.rawBytes&&releaseDigest(part)===chunk.blake3,'Part digest mismatch '+path+' #'+ci);
    bytes.set(part,pos);pos+=part.length;
  }
  requireMatch(pos===bytes.length&&releaseDigest(bytes)===file.blake3,'File digest mismatch '+path);
  return bytes;
}
async function reviewHandoff(draft,progress){
  requireMatch(draft?.bundleRebuild===true&&draft.kind==='prism.workspace.handoff.v1'&&draft.targetLayer==='system'&&
    draft.durable===true&&draft.sealed===true&&draft.visibility==='private'&&!draft.synthesizedArtifacts?.length,
    'Rebuild from a sealed compiler revision. Direct release overlays are disabled.');
  const key=await deriveDraftKey();
  requireMatch(key,'Unlock the draft owner account.');
  const ws=(await gql('{ workspace { version revision } }')).workspace;
  const graph=await workspaceRequest({view:'graph'});
  requireMatch(ws?.revision===graph.parentRevision&&draft.expectedRevision===graph.parentRevision&&graph.parentRevision,'The base revision changed. Rebuild and review the model edits.');
  const policy=graph.graph.handoff;
  const files=draftFiles(draft.artifactManifest);
  requireMatch(files.size===policy.files.length&&policy.files.every(f=>files.has(f.path)),'Unexpected or missing model file.');
  const seen=new Set();
  for(const row of draft.stagedDraftArtifacts||[]){
    requireMatch(files.has(row.path)&&!seen.has(row.path),'Unbound or repeated draft artifact.');
    seen.add(row.path);
  }
  const revision=files.get(policy.files.find(f=>f.role==='revision').path);
  progress('Reading the encrypted revision…');
  const raw=await loadHandoffFile(draft,revision,key);
  const checkpoint=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
  const context={expectedSource:graph.sourceBlake3,checkpoint,checkpointBlake3:releaseDigest(raw)};
  progress('Replaying model edits in the resident compiler…');
  const plan=await workspaceRequest({...context,view:'handoff',operations:draft.operations,summary:draft.summary});
  const expected=plan.finish.arguments;
  for(const k of ['draftId','releaseKappa','expectedRevision','candidateRevision','targetVersion','kind','visibility','bundleRebuild']){
    requireMatch(expected[k]===draft[k],'Revision binding mismatch · '+k);
  }
  const manifest=structuredClone(draft.artifactManifest);
  for(const file of manifest)for(const part of file.chunks)delete part.recordUuid;
  requireMatch(sameRecord(manifest,expected.artifactManifest),'The uploaded files disagree with the model.');
  const {bundle,receipt}=await rebuildWorkspace(context);
  requireMatch(receipt.bundleBlake3===plan.bundleBlake3&&receipt.parentRevision===ws.revision&&
    receipt.sourceBlake3===draft.candidateRevision&&receipt.kernel.sha256===plan.binding.kernelSha256,'The rebuilt candidate changed.');
  requireMatch(receipt.reviewSubjectBlake3===plan.binding.reviewSubjectBlake3&&
    sameRecord(plan.reviewSubject,receipt.reviewSubject),'The review subject changed.');
  for(const file of files.values()){
    if(file===revision)continue;
    progress('Comparing '+file.path+' · '+file.chunkCount+' parts');
    const bytes=await loadHandoffFile(draft,file,key);
    const asset=bundle.assets[file.path];
    const generated=asset.bodyBase64?b64d(asset.bodyBase64):UOR_TE.encode(asset.bodyText);
    requireMatch(file.contentType===asset.contentType&&receipt.outputs[file.path]===file.blake3&&
      generated.length===bytes.length&&generated.every((v,i)=>v===bytes[i]),'Reproduction failed for '+file.path);
  }
  return {bundle,receipt,plan,checkpoint};
}
async function displayHandoff(draft,button,output){
  if(button.disabled)return;
  button.disabled=true;
  const show=message=>{output.textContent=message};
  try{
    const {receipt,plan,checkpoint}=await reviewHandoff(draft,show);
    show(['Reproduced '+plan.uploadCount+' encrypted parts · '+Object.keys(receipt.outputs).length+' generated assets',
      'Model edits · '+checkpoint.operations.map(op=>op.op+(op.service?' '+op.service:'')).join(', '),
      'Review · '+receipt.reviewSubjectBlake3,'Parent · '+receipt.parentRevision,'Bundle · '+receipt.bundleBlake3,'Kernel · '+receipt.kernel.sha256,
      receipt.releaseReady===true?'Independent approval available for review.':'Independent verification pending. No release assets staged.'].join('\n'));
  }catch(error){show('Review stopped · '+error.message)}
  finally{button.disabled=false}
}

// Only the verifier supplies Testnet observations. Bind them to the exact reviewed operations.
async function checkedGraphOperations(operations,release) {
  requireMatch(Array.isArray(operations)&&operations.length>0&&!operations.some(o=>o?.op==='record_otel_signal'&&
    (o.prism==='testnet'||o.payload?.prism==='testnet')),'Remove supplied Testnet telemetry.');
  const subject=release?{bundleBlake3:release.receipt.bundleBlake3,sourceBlake3:release.receipt.sourceBlake3,
    kernelSha256:release.receipt.kernel.sha256,reviewSubjectBlake3:release.receipt.reviewSubjectBlake3}:{};
  const reply=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:{operations,...subject}},{requireAuth:true});
  const t=reply?.structuredContent;
  const inventory=t?.plantedDefectInventory,policy=config.testnet;
  const count=policy?.cases,extension=inventory?.[count];
  const digest=v=>releaseDigest(UOR_TE.encode(canonJsonStr(v)));
  requireMatch(!reply?.isError&&t?.allPassed===true&&t.userOperationsEvaluated===true&&t.userAdmissible===true&&
    Array.isArray(t.userContradictions)&&!t.userContradictions.length&&t.orphans===0&&
    t.operationsKappa===digest(operations)&&Number.isSafeInteger(count)&&count>0&&
    t.ruleTableKappa===policy.ruleTableKappa&&t.ruleTableRankCount===policy.ranks&&
    t.specVersion===config.releaseMeta.specVersion&&t.admissionKernelVersion===policy.kernelVersion&&
    t.closureGates===policy.closureGates&&t.plantedDefectsCaught===count&&t.plantedDefectsTotal===count&&
    Array.isArray(inventory)&&inventory.length===count+1&&inventory.slice(0,count).every((r,i)=>
        r?.id==='D-'+(i+1)&&r.caught===true&&/^blake3:[a-f0-9]{64}$/.test(r.caseKappa))&&
    extension?.id==='D-dynamic-rule-table'&&extension.tested===0&&extension.caught===0&&
    policy.definitions===digest(inventory.slice(0,count).map(row=>row.caseKappa))&&
    t.batteryRevision===digest(inventory)&&t.cloudEvent?.data?.batteryRevision===t.batteryRevision&&
    t.cloudEvent.data.allPassed===true,'Testnet rejected the graph or returned incomplete evidence.');
  const payload={prism:'testnet',severity:'INFO'};
  for(const name of ['specVersion','admissionKernelVersion','allPassed','userAdmissible','userContradictions','orphans',
    'plantedDefectsCaught','plantedDefectsTotal','batteryRevision','ruleTableKappa','ruleTableRankCount','closureGates','operationsKappa'])
    payload[name]=t[name];
  if(release){
    const {receipt:r,bundle,plan}=release;
    requireMatch(r.releaseReady===true,'Independent verification pending. No assets were staged.');

    requireMatch(Object.keys(subject).every(k=>t[k]===subject[k])&&t.ruleTableKappa===plan.binding.ruleTableKappa&&
      t.specVersion===plan.binding.targetVersion,'Testnet did not verify this exact bundle.');
    const standards=await mcpCall('tools/call',{name:'prism_verify_standards',arguments:subject},{requireAuth:true});
    const s=standards?.structuredContent;
    const ids=JSON.parse(bundle.assets['/artifacts/standards-catalog.json'].bodyText).standards.map(row=>row.id);
    requireMatch(!standards?.isError&&s?.allPassed===true&&s.failedChecks===0&&s.independent===true&&
      Object.keys(subject).every(k=>s[k]===subject[k])&&Array.isArray(s.contradictions)&&s.contradictions.length===0&&
      ids.length>0&&ids.length===new Set(ids).size&&s.verifiedCount===ids.length&&Array.isArray(s.verifications)&&
      s.verifications.length===ids.length&&ids.every(id=>s.verifications.some(row=>row.id===id&&row.allPassed===true&&
      row.failedChecks===0&&Number.isSafeInteger(row.passedChecks)&&row.passedChecks>0)),'Independent standards evidence is missing or incomplete.');
    Object.assign(payload,{standardsVerified:s.allPassed,standardsVerifiedCount:s.verifiedCount,
      standardsFailed:s.failedChecks,kernelSha256:r.kernel.sha256,kernelBundleBlake3:r.bundleBlake3});
  }
  return [...operations,{op:'record_otel_signal',prism:'otel',payload}];
}
function preparedStatement(prep){
  const payload=b64d(prep.payloadBase64);
  const type=prep.payloadType;
  requireMatch(type==='application/vnd.in-toto+json','Unexpected statement type.');
  const head=UOR_TE.encode('DSSEv1 '+UOR_TE.encode(type).length+' '+type+' '+payload.length+' ');
  const actual=b64d(prep.paeBase64||prep.dssePaeBase64);
  requireMatch(actual.length===head.length+payload.length&&head.every((v,i)=>v===actual[i])&&
    payload.every((v,i)=>v===actual[head.length+i]),'Statement signing bytes changed.');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(payload));
}

// Keep only the public identifiers of a confirmed review in this page. Testnet
// cannot invoke signing, obtain the key or cause a promotion request.
let confirmedReview=null;
function checkedReviewStatement(prepared,candidate,kind){
  const {candidateUuid,releaseKappa,targetVersion,candidateRevision,expectedRevision}=candidate;
  const common={candidateUuid,releaseKappa,targetVersion};
  const approve=kind==='approval';
  const expected=approve?
    {...common,type:'uor.release.approval.v1',decision:'approved',candidateRevision}:
    {...common,type:'uor.channel.promotion.v1',channel:'stable',predecessorRevision:expectedRevision,targetRevision:candidateRevision};
  const statement=preparedStatement(prepared);
  const name=approve?'release-approval':'channel-promotion';
  requireMatch(statement?._type==='https://in-toto.io/Statement/v1'&&
    statement.predicateType==='https://uor.foundation/predicates/'+name+'/v1'&&sameRecord(statement.predicate,expected)&&
    statement.subject?.length===2&&statement.subject[0].name==='uor://uor/containers'&&
    statement.subject[1].name==='uor://uor/containers/'+kind+'/'+candidateUuid&&
    statement.subject.every(item=>/^[a-f0-9]{64}$/.test(item.digest?.sha256)),'Signing statement does not match this review.');
  return expected;
}
