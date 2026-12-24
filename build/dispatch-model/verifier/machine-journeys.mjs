import {checkPositions,comparisonEvidence} from './machine-positions.mjs';
// Independent review of a machine-journey replay report. It shares no code
// with the runner: it derives the expected inventory from the candidate bytes,
// holds its own statement of what each step may call and return, recomputes
// the sealed effects, and refuses a report with a named reason.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {blake3} from '@noble/hashes/blake3';

const sha=v=>createHash('sha256').update(v).digest('hex');
const b3=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export class Refusal extends Error{
 constructor(reason,detail){super(reason+': '+detail);this.reason=reason;this.detail=detail}
}
const refuse=(reason,detail)=>{throw new Refusal(reason,detail)};
const engines=['native','portable'];

// The reviewed inventory is the list in verifier/policy.json. A candidate may
// differ from it only by a change recorded here, with who reviewed it.
// Entry shape: {id, change:'add'|'remove'|'steps', reviewer, reference}.
export const reviewedChanges=[];

const declaredInputs=new Set([
 'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90',
 '07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416',
 'ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501',
 'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909',
 'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6',
 'd5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01'
]);
export function inventory(bundle){
 const doc=path=>JSON.parse(bundle.assets[path].bodyText);
 const manifest=doc('/mcp-manifest.json'),model=doc('/artifacts/prism-workspace-source.json');
 const context=doc('/artifacts/agent-operating-context.json'),ui=doc('/artifacts/console-ui-model.json');
 const graph=model.graph.machineContracts;
 if(canon(context.workspaceGraph.machineContracts)!==canon(graph))refuse('inventory-disagreement','operating context and workspace source list different contracts');
 const shared=ui.userJourneys.filter(j=>manifest.machineJourneys.includes(j.id));
 const contracts=[...graph.map(({id,steps,adr,assignment})=>({id,steps,adr,assignment,source:'workspaceGraph.machineContracts'})),
  ...shared.map(({id,steps,execution})=>({id,steps,execution,source:'userJourneys'}))].sort((a,b)=>a.id<b.id?-1:1);
 const ids=contracts.map(c=>c.id);
 if(new Set(ids).size!==ids.length)refuse('inventory-disagreement','a journey ID is declared twice');
 if(canon(ids)!==canon(manifest.machineJourneys.toSorted()))refuse('inventory-disagreement','manifest lists '+manifest.machineJourneys.length+' IDs, the models declare '+ids.length);
 return {ids,contracts,manifest,model,context,ui,counts:{manifest:manifest.machineJourneys.length,graph:graph.length,shared:shared.length}};
}

export function reviewInventory(found,policy,changes=reviewedChanges){
 const allowed=change=>new Set(changes.filter(c=>c.change===change&&c.reviewer&&c.reference).map(c=>c.id));
 const added=allowed('add'),removed=allowed('remove'),restated=allowed('steps');
 for(const id of policy.machine)if(!found.ids.includes(id)&&!removed.has(id))refuse('unreviewed-removal',id+' is in the reviewed inventory and not in the candidate');
 for(const id of found.ids)if(!policy.machine.includes(id)&&!added.has(id))refuse('unreviewed-addition',id+' is in the candidate and not in the reviewed inventory');
 for(const {id,steps} of found.contracts){
  if(added.has(id)||restated.has(id))continue;
  if(canon(steps)!==canon(Object.keys(expected[id]?.[1]??{})))refuse('unreviewed-change',id+' declares steps other than the reviewed ones');
 }
 return {expected:found.ids,reviewedChanges:changes};
}

// What each reviewed step may send. A token is a tool name ("_x" is
// "prism_x"), "#method" for another JSON-RPC method, "GET" for a plain
// request, "WEB" for the Chromium page, "R" for a cold restart handshake.
// "@o" and "@f" name the operator and the foreign identity, ":NNN" an HTTP
// status other than 200, "!" an error result.
const D='_workspace_draft';
const expected={
 'MJ-01':['operator',{'compile.inspect':'_compile@o','compile.digest':'_compile@o'}],
 'MJ-02':['operator',{'verify_testnet.valid':'_verify_testnet@o','verify_testnet.empty':'_verify_testnet@o'}],
 'MJ-03':['operator foreign',{'reconcile_patch.accept':'_reconcile_patch@o','reconcile_patch.invalid':'_reconcile_patch@o','reconcile_patch.personal':'_reconcile_patch@o','reconcile_patch.contributor':'_reconcile_patch@f:403!'}],
 'MJ-04':['operator foreign',{'agent_storage.list':'_agent_storage@o','agent_storage.foreign':'_agent_storage@f:403!'}],
 'MJ-05':['operator',{'agent_storage.put':'_agent_storage@o','agent_storage.delete':'_agent_storage@o'}],
 'MJ-06':['operator foreign',{'agent_message.inbox':'_agent_message@o','agent_message.foreign':'_agent_message@f:403!'}],
 'MJ-07':['operator',{'agent_message.send':'_agent_message@o','agent_message.invalid':'_agent_message@o'}],
 'MJ-08':['operator',{'run_app.bind':'_run_app@o','run_app.unknown':'_run_app@o'}],
 'MJ-09':['anonymous operator foreign',{preview_revision:D,save_revision:`${D}! ${D}@o! ${D}@o! ${D}@o! ${D}@o! ${D}@o`,
  open_revision:`${D}@f! ${D}@o! R ${D}@o`,'save_revision.child':`${D}@o ${D}@o!`,'open_revision.portable':`R ${D}@o`}],
 'MJ-10':['anonymous operator',{'build_revision.receipt':`${D}@o R ${D}@o`,'build_revision.artifact':`${D}@o`,'build_revision.handoff':`${D}@o`}],
 'MJ-11':['anonymous',{'identity.public':'who_am_i','storage.denied':'_agent_storage:401!','messages.denied':'_agent_message:401!'}],
 'MJ-12':['anonymous',{'workspace.head':'get_workspace','namespace.head':'resolve_namespace'}],
 'MJ-13':['anonymous',{'context.counts':'_compile','containers.list':'list_containers'}],
 'MJ-14':['anonymous',{'release.list':'list_release_proposals','causal.absent':'_verify_causal_state'}],
 'MJ-15':['anonymous',{'initialize.supported':'#initialize #initialize #initialize','initialize.unknown':'#initialize'}],
 'MJ-16':['anonymous operator',{'tools.schemas':'#tools/list@o','operations.items':'_verify_testnet'}],
 'MJ-17':['anonymous operator',{'tools.list':'#tools/list #tools/list@o','prompts.list':null,'resources.list':'#resources/list',
  'templates.list':'#resources/templates/list #resources/read','resources.read':null}],
 'MJ-18':['anonymous',{'mcp.get':'GET:405!','notifications.initialized':'#notifications/initialized:202','discovery.local':'#tools/list #prompts/list #resources/list #resources/templates/list'}],
 'MJ-19':['anonymous',{'oauth.metadata':'_compile','oauth.documents':'GET GET GET'}],
 'MJ-20':['anonymous',{'keys.project':'_compile','keys.fetch':'GET'}],
 'MJ-21':['anonymous',{'grant.empty':'_issue_capability_grant!','grant.private':D+':401!'}],
 'MJ-22':['anonymous',{'revision.badReference':D+'!','revision.noCredentials':D+'!'}],
 'MJ-23':['anonymous',{'compiler.inspect':'_compile','compiler.graph':'_compile'}],
 'MJ-24':['anonymous',{'model.validate':'_model_graph','model.bare':'_model_graph'}],
 'MJ-25':['anonymous',{'model.invalid':'_model_graph','model.delta':'_model_graph'}],
 'MJ-26':['anonymous',{'machine.compile':'_compile','machine.execute':'_run_app'}],
 'MJ-27':['anonymous',{'machine.fork':'_run_app','machine.compare':'_run_app'}],
 'MJ-28':['anonymous',{'media.html':'_render_media','media.unsupported':'_render_media!'}],
 'MJ-29':['anonymous',{'surface.svg':'_emit_surface','surface.verify':'_verify_emission','surface.tamper':'_verify_emission'}],
 'MJ-30':['anonymous',{'preview.media':'_preview_candidate','preview.shell':'_preview_candidate'}],
 'MJ-31':['anonymous',{'artifact.first':'_inspect_artifact','artifact.next':'_inspect_artifact','artifact.absent':'_inspect_artifact!'}],
 'MJ-32':['anonymous',{'digest.unicode':'_compile','partition.unicode':'_compile'}],
 'MJ-33':['anonymous',{'chunk.split':'_compile','chunk.stage':'_encode_uorc_stage'}],
 'MJ-34':['anonymous',{'bundle.invalid':'_assemble_bundle','bundle.role':'_assemble_bundle'}],
 'MJ-35':['anonymous',{'closure.absent':'_verify_countersign_closure','closure.claim':'_verify_countersign_closure'}],
 'MJ-36':['anonymous',{'rules.accept':'_compile','rules.reject':'_compile'}],
 'MJ-37':['anonymous',{'admission.empty':'_mutate!','release.empty':'_prepare_release_delta'}],
 'MJ-38':['anonymous',{'/graphql':'WEB',execute_graphql:'execute_graphql',prism_flow_run:'_flow_run _flow_run R _flow_run _flow_run!'}],
 'MJ-39':['anonymous',{'flow.create':'_flow_run','flow.inspect':'_flow_run','flow.seal':'_flow_verify'}],
 'MJ-40':['anonymous',{'flow.noInput':'_flow_verify','flow.unsealed':'_flow_verify','flow.malformed':'_flow_verify'}],
 'MJ-41':['anonymous',{'flow.self':'_flow_run!','flow.dangling':'_flow_run!','flow.cycle':'_flow_run!'}],
 'MJ-42':['anonymous',{'flow.queue':'_flow_run','flow.dispatch':'_flow_run','flow.altered':'_flow_run!'}],
 'MJ-43':['anonymous',{'transition.run':'_compile','transition.suite':'_compile'}],
 'MJ-44':['anonymous',{'edit.preview':D,'edit.direct':'_compile','edit.stale':'_compile!'}],
 'MJ-45':['anonymous',{'edit.route':'_compile','edit.handoff':'_compile'}],
 'MJ-46':['anonymous',{'projection.unknown':'_compile!','projection.denied':'_compile!'}],
 'MJ-47':['anonymous',{'policy.minimum':'_compile','policy.zero':'_compile!','policy.excess':'_compile!'}],
 'MJ-48':['anonymous',{'standards.verify':'_verify_standards','standards.inventory':'_compile'}],
 'MJ-49':['anonymous',{'rebuild.receipt':'_compile','rebuild.component':'_compile'}]
};
const writes={'MJ-09':2,'MJ-10':1};
const subjectUri={anonymous:'anonymous',operator:'uor://afflom/agents/antigravity',foreign:'uor://bob'};
const who={o:'operator',f:'foreign'};
function token(text){
 const m=/^(#|_)?([^@:!]+)(?:@([of]))?(?::(\d+))?(!)?$/.exec(text);
 const [,lead,name,as,http,error]=m;
 if(name==='GET')return {kind:'get',http:Number(http??200),error:Boolean(error),as:'anonymous'};
 if(name==='WEB')return {kind:'browser',method:'POST /graphql',http:200,error:false,as:'anonymous'};
 return {kind:'rpc',...lead==='#'?{method:name}:{method:'tools/call',tool:(lead==='_'?'prism_':'')+name},as:who[as]??'anonymous',http:Number(http??200),error:Boolean(error)};
}
const tokens=text=>text.split(' ').flatMap(t=>t==='R'?['#initialize','#notifications/initialized:202']:[t]).map(token);
const same=(call,want)=>call.kind===want.kind&&call.http===want.http&&call.error===want.error&&call.as===want.as&&
 (want.kind==='get'||call.method===want.method)&&(want.tool===undefined||call.tool===want.tool);

// Recompute what the candidate bytes fix. An assertion that fails here means
// the recorded outcome is not the outcome these bytes produce.
export function outcomes(id,v,c){
 const {bundle,manifest,model,ui,policy}=c,kernel=bundle.manifest.admissionKernelVersion,version=manifest.version;
 const rule=bundle.manifest.ruleTableKappa,parent=model.parentRevision,empty=['EMPTY_GRAPH_DELTA','EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'];
 const agent=subjectUri.operator,testnet=ui.builtInPrisms.find(p=>p.prism==='prism-testnet');
 const seal='FLOW_CHECKPOINT_SEAL_MISMATCH',role='ARTIFACT_ROLE_MISMATCH_FORBIDDEN',html=bundle.assets['/index.html'].bodyText;
 const sealed=flow=>{const {checkpointKappa,emissionReceipt,...body}=flow;assert.equal(checkpointKappa,b3(canon(body)));return body};
 const edit=(operations,apply)=>{
  const next=structuredClone(model);apply(next);
  const record={type:'prism.workspace.edit.v1',baseSource:bundle.manifest.sourceBlake3,parentRevision:parent,operations,resultSource:b3(JSON.stringify(next))};
  return [b3(canon(record)),record];
 };
 const parts=text=>{
  const bytes=Buffer.from(text),rows=[];
  for(let offset=0;offset<bytes.length;offset+=1024)rows.push([rows.length,offset,Math.min(1024,bytes.length-offset),b3(bytes.subarray(offset,offset+1024))]);
  return [bytes.length,rows];
 };
 const plain=([total,rows])=>[total,rows.map(r=>r.slice(0,4))];
 // The declared runtime clears both authoring findings. The unsigned input
 // must still refuse its pending standards witness on each engine.
 if(id==='MJ-48'&&!c.publisher&&declaredInputs.has(sha(JSON.stringify(bundle)))){
  const code='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
  assert.deepEqual(v[0],[false,[code,code]]);
  assert.deepEqual(v[1],[policy.standards.length,42,22]);
  return;
 }
 switch(id){
 case 'MJ-01':assert.deepEqual(v,[[version,kernel,manifest.tools.length],[b3('Machine ∆'),Buffer.byteLength('Machine ∆')]]);break;
 case 'MJ-02':assert.deepEqual(v.map(r=>[r[0],r[2],r[3],r[4]]),[[rule,true,true,[]],[rule,false,false,empty]]);assert.ok(v[0][1]>0&&v[0][1]===v[1][1]);break;
 case 'MJ-03':assert.deepEqual(v.slice(0,3).map(r=>[r[0],r[1],r[2],r[3],r[4],r[5]]),[[],[empty[1]],['CROSS_NAMESPACE_CONFLATION_FORBIDDEN']].map(code=>
   [!code.length,!code.length,!code.length,parent,bundle.manifest.sha256,code]));assert.deepEqual(v[3],[403,'OPERATOR_ROLE_REQUIRED_PATCH']);break;
 case 'MJ-04':assert.deepEqual(v,[['AgentStorage',agent+'/storage',{}],[403,'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN']]);break;
 case 'MJ-05':{const payload={uri:agent+'/storage/test',key:'test',agentUri:agent};
  assert.deepEqual(v,[[true,true,{op:'put_agent_storage',payload:{...payload,value:'abc'}}],[true,true,{op:'delete_agent_storage',payload}]]);break;}
 case 'MJ-06':assert.deepEqual(v,[['AgentInbox',agent+'/inbox',[]],[403,'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN']]);break;
 case 'MJ-07':assert.deepEqual(v,['uor://bob',''].map(to=>[!!to,{op:'send_agent_message',payload:{from:agent,to,subject:'hello',body:{text:'ok'}}}]));break;
 case 'MJ-08':assert.deepEqual(v.map(r=>[r[0],r[1],r[2],r[4].nextState,r[4].nextStateName??null]),[['uor-containers-wasm-sandbox','uor.guest-network.zero-egress.v1',true,1,'Bound'],
   ['uor-containers-wasm-sandbox','uor.guest-network.zero-egress.v1',true,-1,null]]);assert.equal(v[0][3],v[1][3]);break;
 case 'MJ-09':{
  const [preview,save,open,child,replay]=v;
  const first=edit([{op:'setTitle',value:'Agent console'}],m=>{m.title='Agent console'});
  const second=edit([{op:'setTitle',value:'Agent console'},{op:'setTitle',value:'Second edit'}],m=>{m.title='Second edit'});
  assert.deepEqual(preview,{sourceBlake3:first[1].resultSource,checkpointBlake3:first[0],checkpoint:first[1]});
  assert.deepEqual(save.refusals,['AUTHENTICATION_REQUIRED','INVALID_DRAFT_KEY','STALE_WORKSPACE','REVISION_CONFLICT','REVISION_REQUEST_INVALID']);
  const stored=(record,n)=>({sourceBlake3:record[1].resultSource,checkpointBlake3:record[0],parentRevision:parent,baseSource:bundle.manifest.sourceBlake3,
   stored:true,sealed:true,durable:true,releaseReady:false,operationCount:n,rekorLogIndex:c.publisher?c.logIndices[n-1]:4455999999+n});
  assert.deepEqual(save.saved,stored(first,1));
  assert.deepEqual(open,{refusals:['REVISION_UNAVAILABLE','REVISION_UNAVAILABLE'],checkpoint:first[1]});
  assert.deepEqual(child,{child:stored(second,2),refusals:['REVISION_UNAVAILABLE']});
  assert.deepEqual(replay,{engine:'portable',checkpoint:second[1]});break;}
 case 'MJ-10':{
  const [receipt,artifact,handoff]=v,first=edit([{op:'setTitle',value:'Agent console'}],m=>{m.title='Agent console'});
  const page=Buffer.from(html.replace('<title>Prism Console</title>','<title>Agent console</title>'));
  assert.match(receipt[1],/^blake3:[0-9a-f]{64}$/);
  assert.deepEqual(receipt,[first[1].resultSource,receipt[1],false]);
  assert.deepEqual(artifact,[receipt[1],0,b3(page),page.subarray(0,model.graph.transport.partBytes).toString('base64')]);
  assert.deepEqual(handoff.slice(0,4),[receipt[1],[],model.graph.handoff.visibility,model.graph.handoff.files.map(f=>f.path)]);
  assert.equal(handoff[4].length,1);break;}
 case 'MJ-11':assert.deepEqual(v,[{authenticated:false,role:'anonymous',isMaintainer:false,isDelegatedAgent:false,authorizedResources:[]},-32001,-32001]);break;
 case 'MJ-12':assert.equal(v[0][1],parent);assert.equal(v[1][1],parent);assert.equal(v[0][0],v[1][0]);assert.deepEqual(v[0][2],v[1][2].map(p=>p.prism));break;
 case 'MJ-13':assert.deepEqual(v[0],[v[1].length,manifest.tools.length,policy.standards.length]);break;
 case 'MJ-14':assert.deepEqual(v,[[parent,version],['absent',false,false,parent]]);break;
 case 'MJ-15':{const server=manifest.initialize.serverInfo,latest=manifest.initialize.protocolVersion;
  assert.deepEqual(v,[Object.fromEntries(['2024-11-05','2025-06-18',latest].map(p=>[p,[p,server]])),{'0000-00-00':[latest,server]}]);break;}
 case 'MJ-16':assert.deepEqual(v[0],manifest.tools.map(t=>[t.name,sha(canon(t.inputSchema))]));
  assert.deepEqual(v[1].rows,manifest.tools.filter(t=>t.inputSchema.properties.operations).map(t=>[t.name,'array','object']));
  assert.deepEqual(v[1].malformed.slice(1),[false,false]);break;
 case 'MJ-17':{
  const [tools,prompts,resources,templates,read]=v,rank=n=>manifest.tools.filter(t=>t.minRoleRank<=n).map(t=>t.name);
  assert.deepEqual(tools.anonymous,rank(0));assert.deepEqual(tools.operator,rank(4));
  assert.deepEqual(prompts.rows,manifest.prompts.map(p=>[p.name,p.messages.length,prompts.rows.find(r=>r[0]===p.name)?.[2]]));
  assert.deepEqual(prompts.absent,[400,-32602]);
  assert.deepEqual(resources,manifest.resources.map(r=>r.uri));
  assert.deepEqual(templates.templates,manifest.resourceTemplates.map(r=>r.uriTemplate));
  assert.deepEqual(read.rows.map(r=>r[0]),resources);
  for(const [uri,status,body] of read.rows)assert.ok(status===200?/^[0-9a-f]{64}$/.test(body):status===404&&body===-32002,uri);
  assert.equal(read.rows.find(r=>r[0]===c.context.uri)[2],sha(JSON.stringify(c.context)));
  assert.equal(read.tool,sha(canon(c.context)));assert.deepEqual(read.absent,[404,-32002]);break;}
 case 'MJ-18':assert.deepEqual(v,[405,[202,''],0]);break;
 case 'MJ-19':{if(c.publisher){assert.deepEqual(v,[c.publisher.metadata,c.publisher.servedMetadata??c.publisher.metadata]);break;}const base='https://prism.uor.foundation',d=[base,base+'/oauth/token',base+'/mcp'];assert.deepEqual(v,[d,d]);break;}
 case 'MJ-20':{
  const keys=c.publisher?.jwks??JSON.parse(bundle.assets['/.well-known/jwks.json'].bodyText);
  if(c.publisher?.issuerKeysSha256){
   const issuer=v[1]?.issuer;
   assert.deepEqual(v,[keys,{namespace:keys,issuer}]);
   assert.deepEqual(issuer?.keys?.map(key=>key.alg),['RS256','EdDSA']);
   assert.equal(sha(canon(issuer)),c.publisher.issuerKeysSha256,'Unreviewed issuer keys');
  }else assert.deepEqual(v,[keys,keys]);
  break;
 }
 case 'MJ-21':assert.deepEqual(v,['issuer, issuerPublicKeyRaw, and non-empty resources array required',-32001]);break;
 case 'MJ-22':assert.deepEqual(v,['INVALID_REVISION_REFERENCE','AUTHENTICATION_REQUIRED']);break;
 case 'MJ-23':assert.deepEqual(v[0],[true,version,kernel,manifest.tools.length]);assert.equal(v[1][0],bundle.manifest.sourceBlake3);assert.equal(v[1][2],false);
  assert.deepEqual(v[1][1].slice(0,model.graph.nodes.length),model.graph.nodes.map(n=>n.id));assert.equal(new Set(v[1][1]).size,v[1][1].length);break;
 case 'MJ-24':assert.deepEqual(v,[[true,false,4095,[]],[false,false,0,['VALIDATION_INPUT_MISSING','EMPTY_MANDATORY_FACET']]]);break;
 case 'MJ-25':assert.deepEqual(v,[[false,false,4093,['EMPTY_MANDATORY_FACET']],[['create_prism',testnet.uri,Object.keys(testnet.facets).sort()]]]);break;
 case 'MJ-26':assert.equal(v[0][0],b3(canon(testnet)));assert.equal(v[0][1],v[0][2]);assert.deepEqual(v[1],[v[0][0],v[0][1],'Active','uor.guest-network.zero-egress.v1']);break;
 case 'MJ-27':{const fork=structuredClone(testnet);fork.facets.uml.transitions[0].to='OfflineReady';
  assert.deepEqual([v[0][0],v[0][2]],[b3(canon(fork)),'OfflineReady']);assert.deepEqual([v[1][0],v[1][2]],[b3(canon(testnet)),'Active']);assert.notEqual(v[0][1],v[1][1]);break;}
 case 'MJ-28':assert.deepEqual(v,[[200,'<!DOCTYPE html>',true],[406,true,'UNSUPPORTED_MEDIA_TYPE']]);break;
 case 'MJ-29':{
  const [status,mime,svg,receipt]=v[0],digest=b3(svg),kappa=b3(canon(testnet));
  assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.deepEqual([status,mime],[200,'image/svg+xml']);
  assert.deepEqual(receipt,{type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:'https://prism.uor.foundation/mcp#execute_graphql',admissionKernelVersion:kernel,
   specVersion:version,graphqlOp:'prism_emit_surface',mediaType:mime,sourceModelKappa:kappa,outputBlake3:digest,target:testnet.uri,
   emissionTagSha256:sha(['uor-emission-v1',kappa,mime,digest,'prism_emit_surface'].join(':'))});
  assert.deepEqual(v.slice(1),[[true,digest],[false,digest]]);break;}
 case 'MJ-30':assert.deepEqual(v,[[true,200,null],[false,422,role]]);break;
 case 'MJ-31':assert.deepEqual(v,[...[0,12].map(n=>[n,12,html.slice(n,n+12),b3(html)]),'ARTIFACT_NOT_FOUND']);break;
 case 'MJ-32':assert.deepEqual(v.map(plain),[parts('Prism Ω'),parts('Prism Ω')]);assert.deepEqual(v[0],v[1]);break;
 case 'MJ-33':{const split=parts('x'.repeat(1023)+'🧭Ω');assert.deepEqual(plain(v[0]),split);
  assert.deepEqual(v[1],[v[0][0],v[0][1].map(([index,,...rest])=>[index,...rest])]);break;}
 case 'MJ-34':assert.deepEqual(v,[[false,[role]],[false,[role]]]);break;
 case 'MJ-35':assert.deepEqual(v,[[false,false,false],[false,false,false]]);break;
 case 'MJ-36':assert.deepEqual(v,[[true,true],[true,false]]);break;
 case 'MJ-37':assert.deepEqual(v,[[false,empty,false],[false,empty,false]]);break;
 case 'MJ-38':{
  const [http,mcp,run]=v,contract=ui.userJourneys.find(j=>j.id===id).execution;
  assert.deepEqual(http,{data:{workspace:{version,revision:parent}}});assert.deepEqual(mcp,http);
  assert.deepEqual(run.sent,run.restored);assert.equal(run.tamper,seal);assert.equal(run.waited,true);
  const state=sealed(run.sent);
  assert.deepEqual([state.flowId,state.state,state.dispatchedStepIds,state.confirmedCount],[contract.flowId,'Dispatched',[contract.chain[0]],0]);
  assert.deepEqual(state.blockedByBarrier,[{stepId:contract.chain[1],waitingFor:contract.chain[0],code:'CAUSAL_BARRIER_UNSATISFIED'}]);break;}
 case 'MJ-39':{const body=sealed(v[0]);assert.deepEqual([body.flowId,body.state,body.totalSteps],['mcp-review','Queued',2]);
  assert.deepEqual(v.slice(1),[['mcp-review','Queued',v[0].checkpointKappa],[true,[]]]);break;}
 case 'MJ-40':{const none=[false,['FLOW_VERIFICATION_INPUT_REQUIRED']];assert.deepEqual(v,[none,[false,[seal]],none]);break;}
 case 'MJ-41':assert.deepEqual(v,['FLOW_SELF_DEPENDENCY','FLOW_DANGLING_STEP_DEPENDENCY','FLOW_DEPENDENCY_CYCLE'].map(code=>[true,'FLOW_SEMANTIC_VALIDATION_FAILED',[code]]));break;
 case 'MJ-42':assert.deepEqual(v,[[1,2],[1,['one']],seal]);break;
 case 'MJ-43':{const edge=ui.builtInPrisms.indexOf(testnet)*256+testnet.facets.uml.states.indexOf('Active');
  assert.deepEqual(v[0],['Active','workspace_transition']);assert.equal(v[1][1],0);assert.ok(v[1][0]>0);
  assert.deepEqual(v[1][2],{prism:testnet.prism,state:'Idle',event:'summon',expected:edge,observed:edge,pass:true});break;}
 case 'MJ-44':{const title=edit([{op:'setTitle',value:'Independent Testnet'}],m=>{m.title='Independent Testnet'});assert.deepEqual(v,[title[0],title,'STALE_WORKSPACE']);break;}
 case 'MJ-45':{const control='home-open-explorer-btn';
  const route=edit([{op:'setRoute',control,value:'testnet'}],m=>{
   m.models['/artifacts/console-ui-model.json'].interactions.find(r=>r.target===control&&['navigate','leaveDrawer'].includes(r.operation)).parameters.route='testnet'});
  const next=route[1].resultSource;
  assert.deepEqual(v[0],[next,...route]);assert.deepEqual([v[1][0],v[1][1],v[1][2],v[1][4],v[1][5],v[1][6]],[next,route[0],false,0,'private',next]);assert.ok(v[1][3]>0);break;}
 case 'MJ-46':assert.deepEqual(v,['UNKNOWN_RUNTIME_SERVICE','UNDECLARED_RUNTIME_CONTEXT']);break;
 case 'MJ-47':assert.deepEqual(v,[1,'INVALID_FLOW_POLICY_VALUE','INVALID_FLOW_POLICY_VALUE']);break;
 case 'MJ-48':if(c.publisher){assert.deepEqual(v[0],c.publisher.standards);assert.equal(v[1][0],policy.standards.length);break;}assert.equal(v[0][0],false);{const u='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';assert.deepEqual(v[0][1],[u,u,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);}assert.equal(v[1][0],policy.standards.length);break;
 case 'MJ-49':assert.equal(v[0][0],bundle.manifest.sha256);assert.match(v[0][1],/^blake3:[0-9a-f]{64}$/);assert.equal(v[1][1],v[0][1]);
  assert.deepEqual([v[0][2],v[1][2]],[false,false]);assert.match(v[1][0],/^[0-9a-f]{64}$/);break;
 default:refuse('unreviewed-addition',id+' has no reviewed outcome statement');
 }
}

const sharedActions=['identity','workspace','resource','account','admission','flow.create'];
// Differences between the page's direct /graphql request and execute_graphql
// that this fixture shows. They are recorded as observed, not explained and
// not approved. Any other difference, or one of these changing, is refused.
export const recordedDifferences=[
 {action:'account',subjects:['operator','foreign'],browser:401,mcp:200},
 {action:'admission',subjects:['anonymous','operator','foreign'],browser:502,mcp:200}
];

export function review(report,bytes,policy,changes=reviewedChanges,publisher=null){
 const bundle=JSON.parse(bytes),digest=sha(bytes);
 if(report.type!=='prism.machine-journeys.replay.v1')refuse('unknown-report','type '+report.type);
 if(report.partial!==false)refuse('omission','the report says it is partial');
 if(report.bundleSha256!==digest)refuse('stale-response','the report is for bytes '+String(report.bundleSha256).slice(0,12)+', the candidate is '+digest.slice(0,12));
 const found=inventory(bundle);
 reviewInventory(found,policy,changes);
 if(canon(report.inventory.contracts)!==canon(found.contracts))refuse('inventory-disagreement','the inventory read through the protocol differs from the candidate bytes');
 const c={bundle,policy,publisher,...found};
 const seen=new Map(),sessions=new Set(report.inventory.sessions??[report.inventory.session.ordinal]),numbers=new Set();
 const take=(calls,where)=>{
  let last=0;
  for(const call of calls){
   if(numbers.has(call.seq))refuse('duplicate-observation','request '+call.seq+' is recorded twice ('+where+')');
   if(call.seq<=last)refuse('stale-response','request '+call.seq+' is out of order ('+where+')');
   numbers.add(last=call.seq);
   if(call.kind==='rpc'&&!call.method.startsWith('notifications/')&&call.echo!==call.seq)refuse('stale-response','request '+call.seq+' was answered as '+call.echo+' ('+where+')');
  }
 };
 for(const calls of report.inventory.parts??[report.inventory.calls])take(calls,'inventory');
 for(const row of report.observations){
  const where=row.id+' '+row.engine;
  if(!found.ids.includes(row.id))refuse('unexpected-observation',where);
  if(!engines.includes(row.engine))refuse('unexpected-observation',where);
  if(row.runId!==report.runId||row.bundleSha256!==digest)refuse('stale-response',where+' belongs to another run or other bytes');
  if(seen.has(where))refuse('duplicate-observation',where+' is recorded twice');
  seen.set(where,row);
  if(sessions.has(row.session.ordinal))refuse('reused-session',where+' did not run in a session of its own');
  sessions.add(row.session.ordinal);
  if(row.session.engine!==row.engine||row.session.protocolVersion!==found.manifest.initialize.protocolVersion||canon(row.session.server)!==canon(found.manifest.initialize.serverInfo))
   refuse('reused-session',where+' has no handshake with this candidate on this engine');
  take([...row.handshake,...row.evidence.flatMap(e=>e.calls)],where);
 }
 for(const id of found.ids)for(const engine of engines)if(!seen.has(id+' '+engine))refuse('omission',id+' has no observation on '+engine);
 if(publisher)checkPositions(report.observations);
 const results=[];
 for(const id of found.ids){
  const contract=found.contracts.find(x=>x.id===id),[people,steps]=expected[id];
  const rows=engines.map(engine=>seen.get(id+' '+engine));
  for(const row of rows){
   const where=id+' '+row.engine;
   if(canon(row.steps)!==canon(contract.steps)||canon(row.evidence.map(e=>e.step))!==canon(contract.steps))refuse('omission',where+' does not record every declared step');
   if(canon(row.subjects)!==canon(people.split(' ').map(k=>subjectUri[k]).sort()))refuse('unexpected-call',where+' ran as '+row.subjects.join(', '));
   for(const e of row.evidence){
    let want=steps[e.step];
    if(id==='MJ-20'&&e.step==='keys.fetch'&&publisher?.issuerKeysSha256)want='GET GET';
    if(want===null){
     const [,prompts,,,read]=row.evidence.map(x=>x.value);
     want=e.step==='prompts.list'?['#prompts/list',...prompts.rows.map(()=>'#prompts/get'),'#prompts/get:400!'].join(' ')
      :[...read.rows.map(r=>'#resources/read'+(r[1]===200?'':':'+r[1]+'!')),'#resources/read:404!','resolve_resource'].join(' ');
    }
    const list=tokens(want);
    if(e.calls.length!==list.length||!e.calls.every((call,i)=>same(call,list[i])))refuse('unexpected-call',where+' '+e.step+' sent '+e.calls.map(x=>(x.tool??x.method)+':'+x.http).join(' '));
   }
   if(row.outcomeSha256!==sha(canon(row.evidence.map(e=>[e.step,e.value]))))refuse('altered-effect',where+' outcome differs from its recorded digest');
   try{outcomes(id,row.evidence.map(e=>e.value),publisher?{...c,logIndices:row.effects.logIndices}:c)}
   catch(error){if(error instanceof assert.AssertionError)refuse('altered-effect',where+' is not the outcome of these bytes: '+(process.env.PRISM_TRACE?error.message:error.message.split('\n')[0]));throw error}
   const count=writes[id]??0;
   if(row.effects.ledgerWrites!==count||row.effects.records.length!==count||new Set(row.effects.records).size!==count)
    refuse('altered-effect',where+' recorded '+row.effects.ledgerWrites+' ledger writes, the reviewed effect is '+count);
  }
  const hashes=rows.map(row=>publisher&&id==='MJ-09'?sha(canon(comparisonEvidence(row))):row.outcomeSha256);
  if(hashes[0]!==hashes[1])refuse('engine-divergence',id+' differs between native and portable');
  results.push({id,steps:contract.steps,source:contract.source,outcomeSha256:hashes[0],rows});
 }
 const wanted=engines.flatMap(engine=>Object.keys(subjectUri).flatMap(as=>sharedActions.map(action=>engine+' '+subjectUri[as]+' '+action)));
 const compared=new Map();
 for(const row of report.comparisons){
  const key=row.engine+' '+row.subject+' '+row.action;
  if(compared.has(key))refuse('duplicate-observation','shared action '+key+' is recorded twice');
  if(row.runId!==report.runId||row.bundleSha256!==digest)refuse('stale-response','shared action '+key+' belongs to another run or other bytes');
  compared.set(key,row);take(row.calls,'shared '+key);
  const known=!publisher&&recordedDifferences.find(d=>d.action===row.action&&d.subjects.some(k=>subjectUri[k]===row.subject));
  const agree=row.browser.status===row.mcp.status&&row.browser.sha256===row.mcp.sha256;
  if(known?row.browser.status!==known.browser||row.mcp.status!==known.mcp||row.equal!==false:!agree||row.equal!==true)refuse('browser-mcp-divergence',key);
  if(row.tool&&row.tool.equal!==true)refuse('browser-mcp-divergence',key+' and tool '+row.tool.name);
 }
 for(const key of wanted)if(!compared.has(key))refuse('omission','shared action '+key+' has no comparison');
 for(const key of compared.keys())if(!wanted.includes(key))refuse('unexpected-observation','shared action '+key);
 for(const as of Object.values(subjectUri))for(const action of sharedActions){
  const [a,b]=engines.map(engine=>compared.get(engine+' '+as+' '+action));
  if(a.browser.sha256!==b.browser.sha256&&action!=='identity')refuse('engine-divergence','shared action '+as+' '+action);
 }
 // Coverage of the published surface by the journeys and the sweep.
 const calls=[...report.observations.flatMap(r=>r.evidence.flatMap(e=>e.calls)),...report.comparisons.flatMap(r=>r.calls),...report.sweep.flatMap(r=>r.calls)];
 for(const row of report.sweep)take(row.calls,'sweep '+row.tool);
 const called=new Set(calls.filter(x=>x.tool).map(x=>x.tool));
 const idle=found.manifest.tools.map(t=>t.name).filter(name=>!called.has(name));
 if(idle.length)refuse('omission','no request reached '+idle.join(', '));
 const statuses=new Set(calls.map(x=>x.http));
 for(const status of [401,403])if(!statuses.has(status))refuse('omission','no '+status+' authorization outcome is recorded');
 return {ids:found.ids,engines,counts:found.counts,results,requests:numbers.size,sessions:sessions.size,
  coverage:{tools:called.size,of:found.manifest.tools.length,resources:found.manifest.resources.length,prompts:found.manifest.prompts.length,
   statuses:[...statuses].sort(),refusals:calls.filter(x=>x.error).length}};
}

// Planted faults. Each alters a copy of an accepted report, or of the
// candidate inventory, and must be refused for the stated reason.
export function negatives(report,bytes,policy){
 const digestOf=row=>{row.outcomeSha256=sha(canon(row.evidence.map(e=>[e.step,e.value])))};
 const pick=(r,id,engine)=>r.observations.find(o=>o.id===id&&o.engine===engine);
 const bundle=()=>JSON.parse(bytes);
 const without=id=>{
  const b=bundle(),edit=(path,fn)=>{const d=JSON.parse(b.assets[path].bodyText);fn(d);b.assets[path].bodyText=JSON.stringify(d)};
  edit('/mcp-manifest.json',d=>{d.machineJourneys=d.machineJourneys.filter(x=>x!==id)});
  edit('/artifacts/prism-workspace-source.json',d=>{d.graph.machineContracts=d.graph.machineContracts.filter(x=>x.id!==id)});
  edit('/artifacts/agent-operating-context.json',d=>{d.workspaceGraph.machineContracts=d.workspaceGraph.machineContracts.filter(x=>x.id!==id)});
  return b;
 };
 const cases=[
  ['unreviewed removal','unreviewed-removal','MJ-17 removed from the manifest and both models; its observations removed too',()=>{
   const b=without('MJ-17'),raw=Buffer.from(JSON.stringify(b)),r=structuredClone(report);
   r.bundleSha256=sha(raw);r.observations=r.observations.filter(o=>o.id!=='MJ-17');
   for(const o of r.observations)o.bundleSha256=r.bundleSha256;
   for(const o of r.comparisons)o.bundleSha256=r.bundleSha256;
   r.inventory.contracts=r.inventory.contracts.filter(x=>x.id!=='MJ-17');
   review(r,raw,policy)}],
  ['unreviewed addition','unreviewed-addition','MJ-50 added to the candidate inventory without a review record',()=>{
   const found=inventory(bundle());found.ids.push('MJ-50');found.contracts.push({id:'MJ-50',steps:['x']});reviewInventory(found,policy)}],
  ['unreviewed step change','unreviewed-change','MJ-31 loses its refusal step',()=>{
   const found=inventory(bundle());found.contracts.find(x=>x.id==='MJ-31').steps.pop();reviewInventory(found,policy)}],
  ['manifest omits a declared journey','inventory-disagreement','MJ-22 removed from the manifest only',()=>{
   const b=bundle(),d=JSON.parse(b.assets['/mcp-manifest.json'].bodyText);d.machineJourneys=d.machineJourneys.filter(x=>x!=='MJ-22');
   b.assets['/mcp-manifest.json'].bodyText=JSON.stringify(d);inventory(b)}],
  ['omitted observation','omission','MJ-23 portable row removed',r=>{r.observations=r.observations.filter(o=>!(o.id==='MJ-23'&&o.engine==='portable'))}],
  ['omitted journey','omission','MJ-31 removed on both engines',r=>{r.observations=r.observations.filter(o=>o.id!=='MJ-31')}],
  ['omitted step','omission','MJ-42 native without its last step',r=>{pick(r,'MJ-42','native').evidence.pop()}],
  ['omitted shared action','omission','one browser comparison removed',r=>{r.comparisons.pop()}],
  ['stale response, wrong answer','stale-response','MJ-12 native: a response echoes an earlier request number',r=>{pick(r,'MJ-12','native').evidence[1].calls[0].echo-=1}],
  ['stale response, earlier run','stale-response','MJ-12 portable row carries another run ID',r=>{pick(r,'MJ-12','portable').runId='0'.repeat(16)}],
  ['stale response, other bytes','stale-response','MJ-12 portable row is bound to another bundle digest',r=>{pick(r,'MJ-12','portable').bundleSha256='0'.repeat(64)}],
  ['duplicate observation','duplicate-observation','MJ-05 native row appended a second time',r=>{r.observations.push(structuredClone(pick(r,'MJ-05','native')))}],
  ['duplicate observation under another engine','duplicate-observation','MJ-05 portable evidence replaced by the native requests',r=>{
   pick(r,'MJ-05','portable').evidence=structuredClone(pick(r,'MJ-05','native').evidence)}],
  ['one session for two journeys','reused-session','MJ-06 native claims the session of MJ-05 native',r=>{pick(r,'MJ-06','native').session=structuredClone(pick(r,'MJ-05','native').session)}],
  ['altered effect','altered-effect','MJ-42 native: dispatched step changed, digest left as recorded',r=>{pick(r,'MJ-42','native').evidence[1].value[1]=['two']}],
  ['altered effect, digest recomputed','altered-effect','MJ-39 on both engines: flow credits raised and the digests recomputed',r=>{
   for(const engine of engines){const row=pick(r,'MJ-39',engine);row.evidence[0].value.credits+=1;digestOf(row)}}],
  ['altered ledger effect','altered-effect','MJ-09 native reports one ledger write in place of two',r=>{const e=pick(r,'MJ-09','native').effects;e.ledgerWrites=1;e.records.pop()}],
  ['altered refusal','altered-effect','MJ-09 portable: a refused save recorded as another code, digest recomputed',r=>{
   const row=pick(r,'MJ-09','portable');row.evidence[1].value.refusals[2]='REVISION_CONFLICT';digestOf(row)}],
  ['denied request recorded as allowed','unexpected-call','MJ-04 native: the foreign read recorded as 200',r=>{
   const call=pick(r,'MJ-04','native').evidence[1].calls[0];call.http=200;call.error=false}],
  ['engine divergence','engine-divergence','MJ-16 portable: malformed-operation probe flipped, digest recomputed',r=>{
   const row=pick(r,'MJ-16','portable');row.evidence[1].value.malformed[0]=!row.evidence[1].value.malformed[0];digestOf(row)}],
  ['browser and MCP differ','browser-mcp-divergence','first shared action: MCP digest changed',r=>{r.comparisons[0].mcp.sha256='0'.repeat(64)}],
  ['unknown journey','unexpected-observation','a row for MJ-99',r=>{const row=structuredClone(pick(r,'MJ-01','native'));row.id='MJ-99';r.observations.push(row)}],
  ['partial run','omission','report marked partial',r=>{r.partial=true}]
 ];
 if(declaredInputs.has(sha(bytes))){
  for(const [label,result] of [
   ['false standards success',[true,[]]],
   ['stale runtime refusal',[false,['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
    'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']]]
  ])cases.push([label,'altered-effect','MJ-48 native with recomputed digest',r=>{
   const row=pick(r,'MJ-48','native');row.evidence[0].value=result;digestOf(row);
  }]);
 }
 const out=[];
 for(const [name,reason,detail,plant] of cases){
  let got=null,message=null;
  try{
   if(plant.length){const r=structuredClone(report);plant(r);review(r,bytes,policy)}else plant();
  }catch(error){if(!(error instanceof Refusal))throw error;got=error.reason;message=error.detail}
  assert.equal(got,reason,name+' was '+(got?'refused as '+got+' ('+message+')':'accepted'));
  out.push({case:name,planted:detail,refusedAs:got,detail:message});
 }
 // The reviewed path: the same removal is accepted once a review record names it.
 const b=without('MJ-17'),record=[{id:'MJ-17',change:'remove',reviewer:'fixture reviewer',reference:'planted record, this run only'}];
 const accepted=reviewInventory(inventory(b),policy,record);
 assert.equal(accepted.expected.length,policy.machine.length-1);
 out.push({case:'reviewed removal',planted:'MJ-17 removed with a review record naming reviewer and reference',refusedAs:null,detail:'accepted, '+accepted.expected.length+' IDs expected'});
 return out;
}

// Join the parts of one split run into one report. A part from another run or
// other bytes is stale; a part given twice is a duplicate; a missing part
// shows as an omission when the joined report is reviewed.
export function join(parts){
 if(!parts.length)refuse('omission','no part to join');
 const [first]=parts,names=new Set();
 const out={...first,part:null,partial:false,observations:[],comparisons:[],sweep:[],live:{},
  inventory:{contracts:first.inventory.contracts,manifest:first.inventory.manifest,sessions:[],parts:[]},parts:[]};
 for(const p of parts){
  if(!p.part)refuse('unknown-report','a joined record has no part name');
  if(names.has(p.part))refuse('duplicate-observation','part '+p.part+' is given twice');
  names.add(p.part);
  if(p.runId!==first.runId||p.bundleSha256!==first.bundleSha256)refuse('stale-response','part '+p.part+' belongs to another run or other bytes');
  if(canon(p.inventory.contracts)!==canon(first.inventory.contracts))refuse('inventory-disagreement','part '+p.part+' read another inventory');
  out.observations.push(...p.observations);out.comparisons.push(...p.comparisons);out.sweep.push(...p.sweep);Object.assign(out.live,p.live);
  out.inventory.sessions.push(p.inventory.session.ordinal);out.inventory.parts.push(p.inventory.calls);
  out.browser??=p.browser;
  out.parts.push({part:p.part,observations:p.observations.length,comparisons:p.comparisons.length,sweep:p.sweep.length});
 }
 if(new Set(out.inventory.sessions).size!==parts.length)refuse('reused-session','two parts share an inventory session');
 return out;
}

export function summarize(report,verdict,refused){
 const brief=(row,outcomeSha256)=>({session:row.session.ordinal,process:row.session.pid,restarts:row.session.restarts.map(r=>r.engine),requests:row.evidence.reduce((n,e)=>n+e.calls.length,0),
  refusals:row.evidence.reduce((n,e)=>n+e.calls.filter(x=>x.error).length,0),ledgerWrites:row.effects.ledgerWrites,outcomeSha256,...(row.effects.logIndices?{rawOutcomeSha256:row.outcomeSha256,logIndices:row.effects.logIndices}:{}),ms:row.ms});
 return {type:'prism.machine-journeys.evidence.v1',scope:report.scope,candidate:{path:report.bundle,sha256:report.bundleSha256,kernelSha256:report.kernelSha256,version:report.version},
  runId:report.runId,parts:report.parts??null,engines:report.engines,browser:report.browser,subjects:report.subjects,
  inventory:{expected:verdict.ids,sources:verdict.counts,reviewedBaseline:'verifier/policy.json machine',reviewedChanges},
  totals:{journeys:verdict.ids.length,observations:report.observations.length,sessions:verdict.sessions,requests:verdict.requests,coverage:verdict.coverage},
  journeys:verdict.results.map(({id,steps,source,outcomeSha256,rows})=>({id,source,steps,subjects:rows[0].subjects,enginesAgree:true,outcomeSha256,native:brief(rows[0],outcomeSha256),portable:brief(rows[1],outcomeSha256)})),
  recordedDifferences:report.scope==='publisher-testnet'?[]:recordedDifferences,
  sharedActions:report.comparisons.map(({action,engine,subject,browser,mcp,equal,tool,code})=>({action,engine,subject,browserStatus:browser.status,mcpStatus:mcp.status,code,sha256:browser.sha256,equal,tool:tool?{name:tool.name,equal:tool.equal}:null})),
  sweep:report.sweep.map(({tool,engine,http,error,sha256})=>({tool,engine,http,error,sha256})),
  live:report.live,negativeCases:refused};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 // node verifier/machine-journeys.mjs [--parts build/machine-journeys] [--report file] [--bundle file] [--write]
 const flag=(name,value)=>{const i=process.argv.indexOf(name);return i<0?value:process.argv[i+1]};
 const load=file=>JSON.parse(fs.readFileSync(file));
 const dir=flag('--parts',null),policy=load('verifier/policy.json');
 try{
  const parts=dir?fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(f=>load(dir+'/'+f)):null;
  const report=parts?join(parts):load(flag('--report','build/machine-journeys-report.json'));
  const bytes=fs.readFileSync(flag('--bundle',report.bundle));
  const verdict=review(report,bytes,policy);
  console.log('Accepted',verdict.ids.length,'journey IDs on',verdict.engines.join(' and ')+',',verdict.requests,'requests in',verdict.sessions,'sessions');
  const refused=negatives(report,bytes,policy);
  if(parts){
   for(const [name,reason,plant] of [['part given twice','duplicate-observation',()=>join([...parts,parts[0]])],
    ['part from an earlier run','stale-response',()=>join([parts[0],{...parts[1],runId:'0'.repeat(16)},...parts.slice(2)])],
    ['part for other bytes','stale-response',()=>join([parts[0],{...parts[1],bundleSha256:'0'.repeat(64)},...parts.slice(2)])],
    ['part missing','omission',()=>review(join(parts.slice(1)),bytes,policy)]]){
    let got=null,message=null;
    try{plant()}catch(error){if(!(error instanceof Refusal))throw error;got=error.reason;message=error.detail}
    assert.equal(got,reason,name+' was '+(got?'refused as '+got:'accepted'));
    refused.push({case:name,planted:name,refusedAs:got,detail:message});
   }
  }
  console.log(refused.length,'planted faults handled as stated');
  if(process.argv.includes('--write')){
   fs.writeFileSync(new URL('../../../docs/evidence/machine-journeys.json',import.meta.url),JSON.stringify(summarize(report,verdict,refused),null,1)+'\n');
   console.log('Wrote docs/evidence/machine-journeys.json');
  }
 }catch(error){
  if(!(error instanceof Refusal))throw error;
  console.error('Refused:',error.message);process.exit(1);
 }
}
