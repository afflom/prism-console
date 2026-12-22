// Authenticated readbacks are separate from anonymous, stateless probes.
async function observeJourney(journey,target) {
  if(journey.execution?.type==='delegation.readback.v1')return observeDelegation(journey);
  if(journey.execution?.type==='scm.readback.v1')return observeHandoff(journey,target);
  if(journey.execution?.type==='personal.readback.v1')return observePersonal(journey,target);
  if(journey.execution?.type==='account.readback.v1')return observeAccount(journey);
  if(journey.execution?.type==='release.preview.v1')return observeReview(journey,target,confirmedReview);
  const {id,steps,execution}=journey;
  const evidence={steps:[]};
  let at='definition';
  const check=(ok,label)=>{if(!ok)throw Error(label)};
  const post=async(path,body)=>{
    const result=await fetch(path,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
      headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(body),
      signal:AbortSignal.timeout(10000)});
    check(result.status===200,'HTTP '+result.status);
    return result.json();
  };
  let sequence=0;
  const call=async(name,args,negative=false)=>{
    const n=++sequence;
    const response=await post('/mcp',{jsonrpc:'2.0',id:n,method:'tools/call',params:{name,arguments:args}});
    const r=response.result;
    check(response.jsonrpc==='2.0'&&response.id===n&&!response.error&&r?.structuredContent&&
      (negative?r.isError===true:r.isError===undefined||r.isError===false),'MCP result mismatch');
    return r.structuredContent;
  };
  let args,direct;
  const operations={
    '/graphql':async()=>{
      args={query:'{ workspace { version revision } }',variables:{}};
      direct=await post('/graphql',args);
      check(!direct.errors&&sameRecord(direct.data?.workspace,target),'Unexpected workspace');
      return direct;
    },
    execute_graphql:async()=>{
      const answer=await call('execute_graphql',args);
      check(sameRecord(direct,answer),'Transport results differ');
      return answer;
    },
    prism_flow_run:async()=>{
      const {flowId,chain,waitMs}=execution;
      const run=(params,negative)=>call('prism_flow_run',{flowId,...params},negative);
      const [first,last]=chain;
      const initial=await run({action:'create',steps:[{id:first},{id:last,requires:[first]}]});
      const sent=await run({action:'advance',flowState:initial,event:{type:'dispatch_ready'}});
      check(sent.flowId===flowId&&sent.specVersion===target.version&&sent.transitionApplied===true&&sent.refused===false&&
        sameRecord(sent.dispatchedStepIds,[first])&&sent.steps?.length===2&&sent.steps[0].id===first&&
        sent.steps[0].state==='Dispatched'&&sent.steps[1].id===last&&sent.steps[1].state==='Queued'&&
        sameRecord(sent.blockedByBarrier,[{stepId:last,waitingFor:first,code:'CAUSAL_BARRIER_UNSATISFIED'}]),'Dispatch barrier failed');
      const {checkpointKappa,emissionReceipt,cloudEvent,...state}=sent;
      check(checkpointKappa===releaseDigest(UOR_TE.encode(canonJsonStr(state)))&&
        emissionReceipt?.outputBlake3===checkpointKappa&&emissionReceipt.sourceModelKappa===checkpointKappa,'Invalid checkpoint');
      // Serialize before waiting. No implicit flow or cached result may replace this input.
      const checkpoint=JSON.stringify(sent),start=performance.now();
      await new Promise(resolve=>setTimeout(resolve,waitMs));
      const elapsedMs=Math.floor(performance.now()-start);
      check(elapsedMs>3000,'Cache interval not exceeded');
      const restored=await run({action:'get',flowState:JSON.parse(checkpoint)});
      check(sameRecord(sent,restored),'Checkpoint changed');
      const invalid=await run({action:'get',flowState:{...sent,credits:sent.credits-1}},true);
      check(invalid.code==='FLOW_CHECKPOINT_SEAL_MISMATCH','Changed checkpoint accepted');
      return {sent,elapsedMs,restored,tamper:invalid.code};
    }
  };
  try{
    check(execution.type==='workspace.continuity.v1'&&sameRecord(steps,Object.keys(operations))&&
      /^[a-z][a-z0-9-]{0,47}$/.test(execution.flowId)&&Array.isArray(execution.chain)&&
      execution.chain.length===2&&new Set(execution.chain).size===2&&
      execution.chain.every(name=>typeof name==='string'&&/^[a-z][a-z0-9-]{0,47}$/.test(name))&&
      Number.isSafeInteger(execution.waitMs)&&execution.waitMs>=3100&&execution.waitMs<=10000,'Invalid journey policy');
    for(const step of steps){
      at=step;
      const value=await operations[step]();
      evidence.steps.push({step,value});
    }
    return {id,pass:true,detail:'Workspace responses match and the checkpoint survived cache expiry.',evidence};
  }catch(error){
    return {id,pass:false,detail:at+' · '+error.message,evidence};
  }
}
function summarizeJourneys(model,results,cp){
  const expected=model.userJourneys.map(j=>j.id),inventory=new Set(expected);
  const counts=new Map();
  for(const row of results)counts.set(row.id,(counts.get(row.id)||0)+1);
  const missingJourneys=expected.filter(id=>!counts.has(id));
  const duplicateJourneys=[...counts.keys()].filter(id=>counts.get(id)>1);
  const unexpectedJourneys=[...counts.keys()].filter(id=>!inventory.has(id));
  const passed=results.filter(row=>inventory.has(row.id)&&counts.get(row.id)===1&&row.pass===true).length;
  const total=expected.length;
  const allPassed=total>0&&total===inventory.size&&passed===total&&
    !missingJourneys.length&&!duplicateJourneys.length&&!unexpectedJourneys.length;
  return {type:'uor.testnet.attestation.v1',version:config.consoleVersion,expectedJourneys:total,
    executedJourneys:[...inventory].filter(id=>counts.has(id)).length,modelKappa:model.modelKappa,
    sourceBlake3:cp.source,bundleBlake3:cp.bundleBlake3,missingJourneys,duplicateJourneys,unexpectedJourneys,
    passed,total,allPassed,results};
}

// Read the queue anew even when the visitor opened Testnet without visiting SCM.
// A visible preview alone is insufficient evidence of approval and confirmation.
async function observeReview(journey,target,receipt){
  const {execution:plan,steps,id}=journey;
  const evidence={steps:[]};
  const check=(ok,reason)=>{if(!ok)throw Error(reason)};
  try{
    check(sameRecord(steps,['/?candidate=preview','#scm','submitReleaseSignature','waitForCausalWrite','preparePromotionStatement'])&&
      sameRecord(plan.checks,['queue','preview','approval','promotion'])&&
      sameRecord(plan.admission,['eligible','admissible','predecessorOk'])&&
      sameRecord(plan.states,['ready_to_sign','approved_ready_to_promote'])&&plan.confirm===plan.states[1],'Invalid review policy');
    const read={cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)};
    const reply=await fetch('/graphql',{...read,method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({query:'{ releaseProposals }'})});
    check(reply.status===200,'Queue unavailable');
    const content=await reply.json(),queue=content.data?.releaseProposals;
    check(!content.errors&&Array.isArray(queue),'Queue unavailable');
    const candidates=queue.filter(item=>item&&plan.states.includes(item.status)&&
      plan.admission.every(flag=>item.admission?.[flag]===true)&&item.expectedRevision===target.revision&&
      /^[a-f0-9]{80}$/.test(item.candidateUuid)&&/^[a-f0-9]{64}$/.test(item.candidateRevision)&&
      /^blake3:[a-f0-9]{64}$/.test(item.releaseKappa)&&Array.isArray(item.operations)&&item.operations.length);
    if(!candidates.length)return {id,pass:false,detail:'No pending candidate to preview'};
    const chosen=candidates.find(row=>row.candidateUuid===receipt?.candidateUuid)||
      candidates.sort((a,b)=>Number(b.logIndex)-Number(a.logIndex))[0];
    const {candidateUuid,releaseKappa,candidateRevision:revision,targetVersion,operations}=chosen;
    check(queue.filter(p=>p?.candidateUuid===candidateUuid).length===1,'Ambiguous proposal');
    evidence.steps.push({step:plan.checks[0],candidateUuid,revision,releaseKappa,status:chosen.status});
    const preview=await fetch('/?candidate='+candidateUuid,read);
    check(preview.status===200&&preview.headers.get('x-uor-candidate-uuid')===candidateUuid&&
      preview.headers.get('x-uor-candidate-revision')===revision&&preview.headers.get('cache-control')==='private, no-store','Unconfirmed preview');
    evidence.steps.push({step:plan.checks[1],status:preview.status,revision});
    check(receipt&&chosen.status===plan.confirm&&receipt.candidateUuid===candidateUuid&&receipt.releaseKappa===releaseKappa&&
      Array.isArray(chosen.approvals)&&chosen.approvals.filter(a=>a.approvalUuid===receipt.approvalUuid&&
        a.logIndex===receipt.logIndex).length===1,'Approval not confirmed in this session');
    evidence.steps.push({step:plan.checks[2],approvalUuid:receipt.approvalUuid,logIndex:receipt.logIndex});
    check(receipt.parent===target.revision&&receipt.target===revision&&receipt.targetVersion===targetVersion&&
      receipt.operations===releaseDigest(UOR_TE.encode(canonJsonStr(operations))),'Promotion confirmation changed');
    evidence.steps.push({step:plan.checks[3],parent:receipt.parent,target:revision,targetVersion,operations:receipt.operations});
    return {id,pass:true,detail:'Preview and causal approval confirmed.',evidence};
  }catch(error){return {id,pass:false,detail:error.message,evidence}}
}
