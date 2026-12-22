// Bind graphical Testnet commands to the same private registry as MCP.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const parent='47164d62ed6fca1406dbb0529332130e7b5ab08e229f2e14d71e5b119db6ab65';
const {source,rules,links,change,finish}=await installation('testnet-registry','testnet-console',parent,[640]);
const ui=source.models['/artifacts/console-ui-model.json'];
const manifest=source.models['/mcp-manifest.json'];
const draftSchema=manifest.tools.find(t=>t.name==='prism_workspace_draft').inputSchema;
const revisionEvents=['provision','upgrade'],stateEvents=['rollback','start','stop','retire'];
// A caller using raw MCP receives the same private command contract as a form
// client. Reject a public or malformed command before the generic draft write.
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal});
const all=(...$all)=>({$all}),either=(...$any)=>({$any}),size=$length=>({$length});
const branch=(...$branch)=>({$branch}),args=input('args'),event=input('event'),op=get(event,'event');
const isOneOf=values=>either(...values.map(value=>eq(op,value)));
const previous=get(args,'expectedRevision'),reference=get(event,'reference');
const id={$split:[reference,'@',0]},uuid={$split:[reference,'@',1]};
const isUuid=value=>({$project:['syntax.revisionUuid',value]});
const validReference=all(eq({$type:reference},'text'),{$prefix:[id,'edit-']},eq(size(id),69),isUuid(uuid),
  {$validDigest:['blake3',{$join:['blake3:',{$slice:[id,5,69]}]}]},eq(reference,{$join:[id,'@',uuid]}));
const valid={$let:[['event',{$item:[get(args,'operations'),0]}],all(
  eq(get(args,'visibility'),'private'),{$not:{$present:get(args,'prismModel')}},
  eq({$type:get(args,'operations')},'array'),eq(size(get(args,'operations')),1),eq({$type:event},'object'),
  branch(eq(op,'provision'),eq(previous,'new'),isUuid(previous)),
  branch(isOneOf(revisionEvents),all(eq(size({$keys:event}),3),validReference,{$validDigest:['blake3',get(event,'instance')]}),
    all(isOneOf(stateEvents),eq(size({$keys:event}),1)))
)]};
const document=rules['draft.document'];
links[640].dependencies.push('syntax.revisionUuid');
document.output=branch(all(eq(get(args,'kind'),'testnet-instance-event.v1'),{$not:valid}),
  {$project:['mcp.error',{code:'INVALID_PRIVATE_TESTNET_COMMAND',error:'A private Testnet command and its expected head are required.'}]},
  document.output);
const commandShape=(events,fields)=>({type:'object',additionalProperties:false,
  properties:{event:{enum:events},...fields},required:['event',...Object.keys(fields)]});
draftSchema.allOf.push({
  if:{required:['kind'],properties:{kind:{const:'testnet-instance-event.v1'}}},
  then:{required:['action','visibility','draftId','expectedRevision','operations'],properties:{
    action:{const:'put'},visibility:{const:'private'},draftId:{type:'string',minLength:1},
    expectedRevision:{type:'string',pattern:'^(new|[a-f0-9]{64,128})$'},
    operations:{type:'array',minItems:1,maxItems:1,items:{oneOf:[
      commandShape(revisionEvents,{instance:{type:'string',pattern:'^blake3:[a-f0-9]{64}$'},
        reference:{type:'string',pattern:'^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$'}}),commandShape(stateEvents,{})]}}
  }}
});
const prefix='workspace-net-',field=(id,element,attrs,children=[])=>({
  element,attributes:{id:prefix+id,...attrs},control:prefix+id,...(element==='input'?{void:true}:{children})
});
const options=[...revisionEvents,...stateEvents].map(event=>({
  element:'option',attributes:{value:event,...(revisionEvents.includes(event)?{'data-revision':'required'}:{})},
  children:[event.charAt(0).toUpperCase()+event.slice(1)]
}));
const buttons=[['refresh','Refresh Testnets'],['apply','Apply Testnet change'],['run','Run named Testnet']];
const controls=[
  {element:'label',attributes:{},children:['Testnet name',field('name','input',{type:'text',autocomplete:'off'})]},
  {element:'label',attributes:{},children:['Testnet action',field('event','select',{},options)]},
  ...buttons.map(([id,text])=>field(id,'button',{type:'button',class:'btn-secondary'},[text]))
];
function insert(nodes){
  for(const node of nodes){
    if(node.attributes?.id==='workspace-testnet-instance'){nodes.splice(nodes.indexOf(node),0,...controls);return true}
    if(node.children&&insert(node.children))return true;
  }
}
assert.ok(insert(ui.document));
for(const id of ['name','event',...buttons.map(([id])=>id)]){
  ui.elementBindings[prefix+id]={...ui.elementBindings['testnet-run-btn'],
    role:ui.elementBindings['workspace-draft'].role,uml:id==='run'?'TestnetOpen->Verified':'TestnetOpen->TestnetOpen',
    mcp:id==='run'?'prism_verify_testnet':'prism_workspace_draft',opm:'ManageTestnet->InstanceRegistry'};
}
for(const [id] of buttons)ui.interactions.push({target:prefix+id,event:'click',operation:'workspace',parameters:{action:'net-'+id}});
const marker="const expectedSource=await pin();\nif(action==='inspectTestnet'){";
change(marker,`if(action.startsWith('net-')){
 const draft=args=>draftRequest({name:'prism_workspace_draft',arguments:args});
 const refresh=async()=>{
   const registry=await draft({action:'list',kind:'testnet-instances'});
   if(registry.type!=='prism.testnet.registry.v1'||!Array.isArray(registry.instances))throw Error('Incomplete Testnet registry.');
   return registry;
 };
 const name=el('workspace-net-name').value.trim(),snapshot=editor.testnetRegistry;
 const registry=await refresh(),find=view=>view?.instances.find(row=>row.name===name);
 editor.testnetRegistry=registry;
 const show=view=>txt('comp-output',JSON.stringify(view,null,2));
 if(action==='net-refresh'){show(registry);status.textContent=registry.instances.length+' named Testnets';return;}
 if(!name)throw Error('Enter a Testnet name.');
 const current=find(registry);
 const check=async reference=>{
   const expectedSource=await pin();
   const saved=await draft({action:'open_revision',reference,expectedSource});
   if(saved.reference!==reference||!saved.checkpoint)throw Error('Private checkpoint could not be reopened.');
   const {checkpoint,checkpointBlake3}=saved;
   const receipt=await workspaceRequest({view:'bundle',expectedSource,checkpoint,checkpointBlake3});
   return {expectedSource,checkpoint,checkpointBlake3,sourceBlake3:receipt.sourceBlake3,kernelSha256:receipt.kernel.sha256,
     reviewSubjectBlake3:receipt.reviewSubjectBlake3,bundleBlake3:receipt.bundleBlake3};
 };
 if(action==='net-apply'){
   if(!snapshot||snapshot.owner!==registry.owner||find(snapshot)?.head!==current?.head){
     show(registry);throw Error('Registry refreshed. Review the current head before applying the change.');
   }
   const option=el('workspace-net-event').selectedOptions[0],command={event:option.value};
   if(option.hasAttribute('data-revision')){
     const reference=draftId.trim();
     if(!reference.includes('@'))throw Error('Save a private revision or enter its full reference.');
     const revision=await check(reference);
     Object.assign(command,{instance:revision.bundleBlake3,reference});
   }
   const receipt=await draft({action:'put',draftId:name,visibility:'private',kind:'testnet-instance-event.v1',
     expectedRevision:current?.head??'new',operations:[command]});
   const updated=await refresh(),head=find(updated);
   editor.testnetRegistry=updated;
   show(updated);
   if(head?.rejected.includes(receipt.rekorUuid))throw Error('The registry rejected this transition.');
   status.textContent=head?.head===receipt.rekorUuid?name+' · '+head.state:'Command recorded. Refresh to inspect its ledger status.';
   return;
 }
 if(current?.state!=='Running')throw Error('Start this named Testnet before running it.');
 const revision=await check(current.selected.reference),instance=current.selected.instance;
 if(revision.bundleBlake3!==instance)throw Error('Reopened revision differs from the registered Testnet.');
 const answer=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:{instance,revision}},{requireAuth:true});
 const result=answer?.structuredContent;
 if(answer?.isError||result?.instance!==instance||result.subject?.kernelSha256!==revision.kernelSha256||
 result.type!=='prism.testnet.instance-observation.v1'||result.releaseReady!==false)throw Error('Named Testnet execution failed verification.');
 show({name,head:current.head,...result});status.textContent='Ran '+name+' · '+result.startup.nextState;
 return;
}
`+marker);
await finish('Named Testnet execution failed verification.');
