// Lower the named-run workflow and its independent effect permit into Prism.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/testnet-policy-inputs.mjs';
const slots=[602,629];
const {source,rules,links,edge,controller,change,finish}=await installation('testnet-policy','testnet-workflow',parent,slots);
const get=(...$get)=>({$get}),i=$input=>({$input}),eq=(...$equal)=>({$equal}),all=(...$all)=>({$all});
const branch=(...$branch)=>({$branch}),letIn=(...$let)=>({$let}),project=(...$project)=>({$project});
const same=(a,b)=>eq({$canonical:a},{$canonical:b}),opt=$optional=>({$optional});
const args=i('args'),frame=i('frame'),state=i('state'),reply=i('reply'),phase=get(state,'phase');
const selected=get(state,'selection'),reference=get(selected,'reference'),owner=get(selected,'owner'),head=get(selected,'head');
const name=get(args,'draftId'),sourcePin=get(args,'expectedSource'),draft='prism_workspace_draft',run='run_testnet';
const request=i('request'),argumentsOfRequest=get(request,'arguments');
const activated=all(eq(get(request,'name'),draft),eq(get(argumentsOfRequest,'action'),run));
const valid=all({$validDigest:['blake3',sourcePin]},eq({$type:name},'text'),{$greater:[{$length:name},0]},
 {$every:{from:{$keys:args},as:'key',where:{$any:['action','draftId','expectedSource','expectedRevision','draftState'].map(k=>eq(i('key'),k))}}});
const tool=(name,args)=>({name,arguments:args});
const select=(cursor,snapshot)=>tool(draft,{action:'list',kind:'testnet-run-selection',draftId:name,expectedRevision:cursor,draftState:snapshot});
const open=tool(draft,{action:'get_artifact',draftId:{$split:[get(reply,'reference'),'@',0]},recordUuid:{$split:[get(reply,'reference'),'@',1]},chunkIndex:0,path:'/workspace/edit.json'});
const recover=project('agent.read',{action:'build_revision',view:'bundle',expectedSource:sourcePin,reference},{state:{phase:'read',reference},reply});
const recovered=i('recovered'),checkpoint=get(recovered,'invoke','arguments','context','checkpointBlake3');
const okSelection=all(eq(get(reply,'type'),'prism.testnet.run-selection.v1'),eq(get(reply,'name'),name),
 {$validDigest:['blake3',get(reply,'instance')]},eq({$type:get(reply,'reference')},'text'));
const receipt=structuredClone(rules['agent.testRevision'].output.$branch[2].$branch[1].$branch[1].state.receipt);
const validBuild=all(eq(get(reply,'generated'),true),eq(get(reply,'releaseReady'),false),
 eq(get(reply,'baseSource'),sourcePin),eq(get(reply,'bundleBlake3'),get(selected,'instance')),
 eq(get(reply,'parentRevision'),{$model:'parentRevision'}),eq(get(reply,'checkpointBlake3'),get(state,'checkpointBlake3')),
 eq(get(reply,'reviewSubjectBlake3'),{$join:['blake3:',{$blake3:{$canonical:get(reply,'reviewSubject')}}]}));
const calls=tool('prism_verify_testnet',{graph:tool('prism_verify_testnet',{}),standards:tool('prism_verify_standards',{}),
 startup:tool('prism_compile',{action:'rebuild_workspace',context:{view:'run',prism:'prism-testnet',state:'Idle',event:'summon'}})});
const steps=[
 ['start','privateRead',valid,select(opt(get(args,'expectedRevision')),opt(get(args,'draftState'))),{phase:'selected'},'INVALID_TESTNET_RUN'],
 ['selected','privateRead',okSelection,open,{phase:'recovery',selection:reply},'TESTNET_SELECTION_INVALID'],
 ['recovery','public',{$present:get(recovered,'invoke')},get(recovered,'invoke'),{phase:'built',selection:selected,checkpointBlake3:checkpoint},get(recovered,'error')],
 ['built','confirmSelection',validBuild,select(head,{owner,head}),{phase:'confirmed',selection:selected,receipt},'TESTNET_REVISION_MISMATCH'],
 ['confirmed','runSelection',same(reply,selected),calls,{phase:'observed',selection:selected,receipt:get(state,'receipt')},'TESTNET_HEAD_CHANGED']
];
// Selection replies supply the private reference. It is never caller-supplied.
const evaluate=project('agent.testRevision',{instance:get(selected,'instance'),revision:{}},{state:{phase:'observed',receipt:get(state,'receipt')},reply});
function workflow(permit){
 const permissions={
   privateRead:{channel:'open',requireReply:true},public:{channel:'public'},
   confirmSelection:{channel:'open',requireReply:true,retainReply:true},
   runSelection:{channel:'replay',useRetained:true,isolated:true}
 };
 const cases=steps.map(([at,channel,ready,invoke,next,error],n)=>{
   const plan={invoke,state:next};
   const decision=permit?branch(all(eq(get(frame,'writes'),0),eq(get(frame,'step'),n),ready,same(get(frame,'plan'),plan)),permissions[channel],{error:'WORKSPACE_CALL_DENIED'}):
      branch(ready,plan,{error});
   return {$when:[eq(phase,at),at==='recovery'?letIn(['recovered',recover],decision):decision]};
 });
 if(!permit)cases.push({$when:[eq(phase,'observed'),letIn(['observation',evaluate],
  branch({$present:get(i('observation'),'result')},{result:{$with:[get(i('observation'),'result'),{name,owner,head,reference}]}},i('observation')))]});
 cases.push({error:permit?'WORKSPACE_CALL_DENIED':'INVALID_TESTNET_RUN_STATE'});
 const locals=[['state',get(frame,'state')],['reply',get(frame,'reply')]];
 if(!permit)locals.unshift(['args',argumentsOfRequest]);
 return letIn(...locals,{$first:cases});
}
rules['agent.workspace'].output.$first.unshift({$when:[activated,workflow(false)]});
const authority='agent.namedRunPermit';
rules[authority]={action:'return',inputs:['args','frame'],output:workflow(true)};
const slot=links.length;
assert.equal(slot,824);
links.push({derive:'projection',type:2,service:authority,kinds:'vv',action:'return',context:[],dependencies:['agent.read'],layouts:[]});
slots.push(slot);
links[629].dependencies.push(authority);
rules['agent.permit'].output.$let.at(-1).$first.splice(1,0,{$when:[activated,project(authority,args,frame)]});

function replace(before,after){
 assert.equal(edge[3].split(before).length,2);
 edge[3]=edge[3].replace(before,()=>after);
}
replace("let state={phase:'start'},reply,writes=0;","let state={phase:'start'},reply,retained,writes=0;");
replace('try{reply=await compareIsolated(kernel,reply,input,Object.hasOwn(fields,"instance"))}',
 'try{reply=await compareIsolated(kernel,permission.useRetained?retained:reply,input,permission.isolated===true||Object.hasOwn(fields,"instance"));retained=undefined}');
replace("    const body=JSON.stringify({jsonrpc:policy.version", "    if(permission.retainReply===true)retained=reply;\n    const body=JSON.stringify({jsonrpc:policy.version");

replace("if(payload.result?.isError&&!route.recover)", "if(payload.result?.isError&&(!route.recover||permission.requireReply===true))");

const schema=source.models['/mcp-manifest.json'].tools.find(t=>t.name===draft).inputSchema;
schema.properties.action.enum.push(run);
schema.properties.kind.description+=' Use action run_testnet with draftId and expectedSource to recover, rebuild, recheck and run the named selection. expectedRevision and draftState have the same meaning as for selection.';
schema.allOf.push({if:{required:['action'],properties:{action:{const:run}}},then:{required:['draftId','expectedSource']}});
const start=controller[4].indexOf(' const resolveRun=async '),end=controller[4].indexOf('\n return;\n}',start);
assert.ok(start>=0&&end>start);
change(controller[4].slice(start,end),` const expectedSource=await pin();
 let result;
 try{
   result=await draft({action:'run_testnet',draftId:name,expectedSource,...(cursor?{expectedRevision:cursor}:{}),
     ...(snapshot?{draftState:{owner:snapshot.owner,head:find(snapshot)?.head??'new'}}:{})});
 }catch(error){
   if(error.message==='TESTNET_HEAD_CHANGED'){show(registry);throw Error('The Testnet head changed. Review it before running.');}
   if(error.message==='TESTNET_RUN_RULE_FAILED')throw Error('A Testnet run rule refused this selection.');
   if(error.message==='TESTNET_NOT_RUNNING')throw Error('Start this named Testnet before running it.');
   if(error.message==='TESTNET_INDEX_BEHIND')throw Error('The Testnet index has not reached the command receipt. Refresh to retry.');
   throw error;
 }
 if(result.type!=='prism.testnet.instance-observation.v1'||result.releaseReady!==false||result.name!==name||result.owner!==registry.owner)
   throw Error('Named Testnet execution failed verification.');
 show(result);status.textContent='Ran '+name+' · '+result.startup.nextState;`);
await finish("action:'run_testnet'");
