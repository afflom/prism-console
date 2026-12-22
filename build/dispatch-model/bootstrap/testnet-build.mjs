// Run a successor compilation in the reviewed, running Testnet's own Wasm.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {commandInstallation} from '../verifier/testnet-commands.mjs';
const {source,rules,change,finish}=await installation('testnet-commands','testnet-build',commandInstallation,[602,824]);
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch});
const args=input('args'),state=input('state'),reply=input('reply'),edits=get(args,'edits'),head=get(args,'draftState','head');
const hasEdits={$some:{from:{$keys:args},as:'key',where:eq(input('key'),'edits')}},receipt=get(state,'receipt'),selected=get(state,'selection');
const planner=rules['agent.workspace'].output.$first[0].$when[1].$let.at(-1).$first;
const permit=rules['agent.namedRunPermit'].output.$let.at(-1).$first;
const start=planner[0].$when[1].$branch[0],independentStart=permit[0].$when[1].$branch[0].$all[2];
assert.deepEqual(start,independentStart);
for(const preflight of [start,independentStart]){
 const keys=preflight.$all.at(-1).$every.where.$any;
 keys.push(eq(input('key'),'edits'));
 preflight.$all.push(branch(hasEdits,{$all:[
   eq({$type:edits},'array'),{$greater:[{$length:edits},0]},{$atLeast:[32,{$length:edits}]},
   eq({$type:head},'text'),{$greater:[{$length:head},0]},eq(head,get(args,'expectedRevision')),
   eq({$type:get(args,'draftState','owner')},'text')
 ]},true));
}
const plan=planner[4].$when[1].$branch[1];
const checked=permit[4].$when[1].$branch[0].$all.at(-1).$equal[1].$canonical;
assert.deepEqual(plan,checked);
for(const action of [plan,checked]){
 const context={view:'bundle',expectedSource:get(receipt,'sourceBlake3'),edits};
 action.invoke.arguments=branch(hasEdits,{successor:{name:'prism_compile',arguments:{action:'rebuild_workspace',context}}},action.invoke.arguments);
}
const candidate=get(reply,'successor','candidate');
const valid={$all:[eq(get(candidate,'generated'),true),eq(get(candidate,'releaseReady'),false),
 eq(get(candidate,'baseSource'),get(receipt,'sourceBlake3')),eq(get(candidate,'parentRevision'),get(receipt,'parentRevision')),
 eq(get(candidate,'checkpoint','baseSource'),get(receipt,'sourceBlake3')),eq(get(candidate,'checkpoint','resultSource'),get(candidate,'sourceBlake3')),
 eq(get(candidate,'reviewSubject','bundleBlake3'),get(candidate,'bundleBlake3')),eq(get(candidate,'kernel','sha256'),get(candidate,'reviewSubject','kernelSha256'))]};
const done=planner[5].$when;
done[1]=branch(hasEdits,branch(valid,{result:{type:'prism.testnet.workspace-build.v1',name:get(args,'draftId'),
 owner:get(selected,'owner'),head:get(selected,'head'),reference:get(selected,'reference'),compiler:receipt,
 successor:candidate,releaseReady:false}},{error:'TESTNET_BUILD_MISMATCH'}),done[1]);
// Bind repeated frame and request reads once across the workflow. Every phase
// receives the same immutable request and frame for this planning step.
const workflow=rules['agent.workspace'],bindings=[];
function bind(value,name){
 const match=JSON.stringify(value),replacement=input(name);
 function rewrite(node){
  if(JSON.stringify(node)===match)return replacement;
  if(!node||typeof node!=='object'||node.$data!==undefined)return node;
  if(Array.isArray(node))return node.map(rewrite);
  return Object.fromEntries(Object.entries(node).map(([key,v])=>[key,rewrite(v)]));
 }
 workflow.output=rewrite(workflow.output);
 bindings.push([name,value]);
}
bind(get(input('request'),'arguments'),'requestArgs');
bind(get(input('requestArgs'),'action'),'requestAction');
bind(get(input('request'),'name'),'requestTool');
bind(get(input('frame'),'reply'),'frameReply');
bind(get(input('frame'),'state'),'frameState');
workflow.output={$let:[...bindings,workflow.output]};
const schema=source.models['/mcp-manifest.json'].tools.find(x=>x.name==='prism_workspace_draft').inputSchema;
schema.properties.kind.description+=' To compile edits inside a running Testnet, pass run_testnet with edits, expectedRevision and draftState {owner,head}. Both heads must identify the reviewed selection. The response contains the compiler identity and successor build. This operation reads the registry.';
schema.allOf.push({if:{required:['action','edits'],properties:{action:{const:'run_testnet'}}},
 then:{required:['draftState','expectedRevision'],properties:{edits:{minItems:1,maxItems:32}}}});
const ui=source.models['/artifacts/console-ui-model.json'],control='workspace-net-build';
function addButton(nodes){
 for(const [index,node] of nodes.entries()){
   if(node.attributes?.id==='workspace-net-run'){
     nodes.splice(index+1,0,{...node,attributes:{...node.attributes,id:control},control,children:['Build previewed edits on Testnet']});return true;
   }
   if(node.children&&addButton(node.children))return true;
 }
}
assert.ok(addButton(ui.document));
ui.elementBindings[control]={...ui.elementBindings['workspace-net-run'],mcp:'prism_workspace_draft'};
const run=ui.interactions.find(row=>row.target==='workspace-net-run');
ui.interactions.push({...run,target:control,parameters:{action:'net-build'}});
const marker=' const expectedSource=await pin();\n let result;';
change(marker,` if(action==='net-build'){
   const reviewed=snapshot&&find(snapshot),preview=editor.preview;
   if(!reviewed||snapshot.owner!==registry.owner||reviewed.head!==current?.head)throw Error('Refresh and review the named Testnet before building.');
   if(!preview||preview.form!==form||!preview.edits?.length)throw Error('Preview the edits to build on this Testnet.');
   const result=await draft({action:'run_testnet',draftId:name,expectedSource:await pin(),expectedRevision:reviewed.head,
     draftState:{owner:registry.owner,head:reviewed.head},edits:preview.edits});
   if(result.type!=='prism.testnet.workspace-build.v1'||result.releaseReady!==false||result.name!==name||
     result.head!==reviewed.head||result.owner!==registry.owner||result.compiler.bundleBlake3!==reviewed.selected?.instance||
     result.successor.baseSource!==result.compiler.sourceBlake3)throw Error('Named Testnet build differs from the reviewed selection.');
   show({name,head:result.head,compiler:result.compiler.bundleBlake3,successor:result.successor.bundleBlake3,
     kernel:result.successor.kernel.sha256,checkpoint:result.successor.checkpointBlake3,releaseReady:false});
   status.textContent='Built on '+name+' · '+result.successor.bundleBlake3.slice(7,23);return;
 }
`+marker);
await finish('Named Testnet build differs from the reviewed selection.');
