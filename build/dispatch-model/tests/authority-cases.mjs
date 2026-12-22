import {canonical} from '../verifier/canonical.mjs';
import {blake3} from '@noble/hashes/blake3';
const digest=text=>'blake3:'+Buffer.from(blake3(Buffer.from(text))).toString('hex');
export function authorityCases(parentRevision){
 const records=[];
 const test=(name,args,want)=>records.push({name,args,want});
 const draft='prism_workspace_draft',compiler='prism_compile',patch='prism_reconcile_patch',inbox='prism_agent_message';
 const marker='blake3:'+'3'.repeat(64),sourceBlake3='blake3:'+'4'.repeat(64),recordUuid='a4'.repeat(40);
 const edits=[{op:'setTitle',value:'Document'}],expectedSource=marker;
 const checkpoint={type:'prism.workspace.edit.v1',parentRevision,baseSource:marker,resultSource:sourceBlake3,operations:edits};
 const contentText=canonical(checkpoint),checkpointBlake3=digest(contentText),draftId='edit-'+checkpointBlake3.slice(7);
 const reference=draftId+'@'+recordUuid;
 const save={action:'save_revision',expectedSource,edits,expectedCheckpoint:checkpointBlake3};
 const build={action:'build_revision',expectedSource,reference,view:'run',prism:'console',state:'Idle',event:'start'};
 const frame=(step,phase,name,input,next,reply={},writes=0)=>({step,state:{phase},plan:{invoke:{name,arguments:input},state:{phase:next}},reply,writes});
 const access=(fields,model,want,name=draft)=>test('agent.permit',[{name,arguments:fields},model],want);
 const contact=(fields,model,want)=>test('agent.revisionAccess',[fields,model],want);
 const deny={error:'WORKSPACE_CALL_DENIED'},badWrite={error:'WORKSPACE_WRITE_DENIED'},invalid={error:'INVALID_REVISION_REFERENCE'};
 const altered=(x,change)=>{const copy=structuredClone(x);change(copy,copy.plan.invoke.arguments,copy.plan.state);return copy};
 for(const uuid of [recordUuid,'e'.repeat(128),'7'.repeat(64),'D'.repeat(64),'g'.repeat(80),'f'.repeat(63),'f'.repeat(129),'π'.repeat(64)])
   test('syntax.revisionUuid',[uuid],Number(/^[0-9a-f]{64,128}$/.test(uuid)));
 const compile=frame(0,'start',compiler,{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}},'compiled');
 access(save,compile,{channel:'public'});
 for(const change of [f=>f.step++,f=>f.state.phase='retrieved',(f,t)=>t.context.edits[0].value='Other',(f,t)=>t.context.includeUploads=true,
   (f,t)=>t.context.expectedSource='foreign',(f,t)=>t.context.view='bundle',(f,t)=>t.action='assemble_kernel_bundle'])
   access(save,altered(compile,change),deny);
 const reply={baseSource:marker,sourceBlake3,releaseReady:false,checkpoint,checkpointBlake3};
 const path='/workspace/edit.json',meta={path,draftId,chunkIndex:0};
 const write=frame(1,'compiled',draft,{action:'put_artifact',...meta,chunkCount:1,visibility:'private',contentType:'application/json',contentText},'stored',reply);
 Object.assign(write.plan.state,{draftId,checkpointBlake3,sourceBlake3});
 access(save,write,{channel:'save'});
 contact(save,write,{channel:'save'});
 for(const change of [f=>f.step=0,f=>f.writes=1,f=>f.state.phase='checked',(f,t)=>t.chunkCount=2,(f,t)=>t.contentText+=' ',
   (f,t)=>t.visibility='public',(f,t)=>t.contentType='text/plain',(f,t)=>t.extra=true,
   f=>f.reply.releaseReady=true,f=>f.reply.checkpoint.resultSource='stale',f=>f.reply.checkpoint.parentRevision='old',
   (f,t,s)=>s.checkpointBlake3='old',(f,t,s)=>s.phase='retrieved']){
   const changed=altered(write,change);
   access(save,changed,badWrite);contact(save,changed,badWrite);
 }
 access({...save,action:'preview_revision'},write,badWrite);
 access({...save,expectedCheckpoint:'stale'},write,badWrite);
 for(const change of [(f,t)=>t.chunkIndex++, (f,t)=>t.path='/other', (f,t)=>t.draftId='edit-other'])access(save,altered(write,change),deny);
 const get={action:'get_artifact',...meta,recordUuid};
 const read=frame(0,'start',draft,get,'retrieved');
 Object.assign(read.plan.state,{reference});
 access(build,read,{channel:'open'});
 for(const change of [(f,t)=>t.recordUuid='a'.repeat(80),(f,t)=>t.other='surprise',f=>f.step++,(f,t,s)=>s.reference='mismatch'])
   access(build,altered(read,change),deny);
 access(build,altered(read,(f,t)=>t.recordUuid='g'.repeat(80)),invalid);
 const check=frame(2,'stored',draft,get,'checked',{draftId,recordUuid,rekorUuid:recordUuid,durable:true,sealed:true,stored:true},1);
 check.state=write.plan.state;check.plan.state.reference=reference;
 access(save,check,{channel:'open'});
 for(const change of [f=>f.reply.durable=false,f=>f.reply.rekorUuid='b'.repeat(80),f=>f.writes=0,f=>f.state.draftId='other'])access(save,altered(check,change),deny);
 const load=frame(1,'retrieved',compiler,{action:'rebuild_workspace',context:{view:'bundle',expectedSource,checkpoint,checkpointBlake3}},'compiled',
   {found:true,rekorUuid:recordUuid,draftId,blake3:checkpointBlake3});
 load.state.reference=reference;
 access(build,load,{channel:'public'});
 for(const change of [f=>f.reply.blake3='foreign',f=>f.reply.found=false,(f,t)=>t.context.checkpoint.operations[0].value='different',f=>f.state.reference='foreign'])
   access(build,altered(load,change),deny);
 const machine=frame(2,'compiled','workspace_transition',{prism:build.prism,state:'Idle',event:'start'},'executed',{...reply,bundle:{}});
 access(build,machine,{channel:'machine'});
 for(const change of [f=>f.step=0,(f,t)=>t.event='abort',(f,t)=>t.extra=1,(f,t,s)=>s.phase='executedFlow',f=>delete f.reply.bundle,
   f=>f.reply.checkpointBlake3='bad',f=>f.reply.baseSource='bad'])access(build,altered(machine,change),deny);
 const flow={action:'get',flowId:'r1'};
 const execute=frame(2,'compiled','workspace_flow',flow,'executedFlow',{...reply,bundle:{}});
 access({...build,view:'flow',flow},execute,{channel:'flow'});
 access({...build,view:'flow',flow:{...flow,flowId:'r2'}},execute,deny);
 const args={operations:[{op:'demo'}]};
 const author=frame(0,'start',patch,args,'authorized');
 access(args,author,{channel:'patch'},patch);access({operations:[]},author,deny,patch);
 const query='query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}';
 const evaluate=frame(1,'authorized','execute_graphql',{query,variables:{ops:args.operations,r:parentRevision}},'evaluated',
   {role:'operator',patchAuthorized:true,reconciled:true,activeRevision:parentRevision,deltaVerdict:{admissible:true}});
 access(args,evaluate,{channel:'public'},patch);
 for(const change of [f=>f.reply.role='contributor',f=>f.reply.reconciled=false,(f,t)=>t.variables.r='other',(f,t)=>t.query+=' ',f=>f.reply.deltaVerdict.admissible=false])
   access(args,altered(evaluate,change),deny,patch);
 const box={agentUri:'uor://owner',action:'inbox'},messages=frame(0,'start',inbox,{...box,action:'list'},'listed');
 access(box,messages,{channel:'inbox'},inbox);
 access({...box,agentUri:'uor://unrelated'},messages,deny,inbox);
 access(box,messages,deny,patch);
 return records;
}
