// Inspect a selected development Testnet using its immutable bundle identity.
// Strict cross-version replay and publication retain their original entry points.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/page-authoring-inputs.mjs';
const {source,rules,change,edge,finish}=await installation('page-authoring','testnet-instances',parent,[816,817]);
const i=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal});
const all=(...$all)=>({$all}),either=(...$any)=>({$any}),branch=(...$branch)=>({$branch});
const args=i('args'),frame=i('frame'),reply=get(frame,'reply'),record=get(frame,'state','receipt');
const instance=get(args,'instance'),provided={$present:instance},revision=get(args,'revision');
const count={$length:{$keys:args}},ops=get(args,'operations');
const noDelta=all(provided,either(eq(count,2),all(eq({$type:ops},'array'),eq({$length:ops},0))));
function allowInstance(valid){
 const constraints=valid.$all.splice(-4);
 assert.deepEqual(constraints[0],eq({$type:ops},'array'));
 valid.$all.push(either(noDelta,all(...constraints)));
 assert.deepEqual(valid.$all[1],eq(count,2));
 valid.$all[1]=either(all({$not:provided},eq(count,2)),all(either(eq(count,3),eq(count,2)),eq(instance,get(revision,'bundleBlake3'))));
}
const service=rules['agent.testRevision'].output.$branch;
allowInstance(service[1].$branch[0]);
allowInstance(rules['agent.testPermit'].output.$branch[0].$all[1]);
// Boot the selected instance's Testnet state machine. The reference has its
// own compiled transitions even when it reads the candidate's document model.
const observe=service[2].$branch[1].$branch[1].invoke;
const startup={name:'prism_compile',arguments:{action:'rebuild_workspace',context:{view:'run',prism:'prism-testnet',state:'Idle',event:'summon'}}};
const original=JSON.stringify(observe);
const graphCall=observe.arguments.graph;
const withStartup=branch(provided,{name:observe.name,arguments:{...observe.arguments,
 graph:{name:graphCall.name,arguments:branch(noDelta,{},graphCall.arguments)},startup}},observe);
const permit=rules['agent.testPermit'];
const serialized=JSON.stringify(permit.output),parts=serialized.split(original);
assert.equal(parts.length,2);
permit.output=JSON.parse(parts.join(JSON.stringify(withStartup)));
service[2].$branch[1].$branch[1].invoke=withStartup;
const seen=service[2].$branch[2].$branch;
assert.equal(seen[0].$equal[1],'observed');
const graph=get(reply,'graph','candidate'),standards=get(reply,'standards','candidate');
const startupResult=get(reply,'startup','candidate');
const check=all(eq(get(startupResult,'prism'),'prism-testnet'),eq(get(startupResult,'event'),'summon'),branch(noDelta,eq(get(graph,'userOperationsEvaluated'),false),all(eq(get(graph,'userOperationsEvaluated'),true),eq(get(graph,'operationsKappa'),
 {$join:['blake3:',{$blake3:{$canonical:ops}}]}))),
 eq(get(standards,'kernelSha256'),get(record,'kernelSha256')),
 eq(get(standards,'consoleUiModelKappa'),get(record,'modelKappa')),
 eq(get(graph,'ruleTableKappa'),get(record,'ruleTableKappa')));
const report={type:'prism.testnet.instance-observation.v1',instance,subject:record,releaseReady:false,
 inputSource:'publisher-workspace-snapshot',graph,standards,startup:startupResult};
seen[1]=branch(provided,branch(check,{result:report},{error:'TESTNET_INSTANCE_MISMATCH'}),seen[1]);
const tool=source.models['/mcp-manifest.json'].tools.find(x=>x.name==='prism_verify_testnet');
tool.description+=' Set instance to revision.bundleBlake3 to inspect that isolated Testnet using a read-only publisher workspace snapshot.';
tool.inputSchema.properties.instance={type:'string',pattern:'^blake3:[0-9a-f]{64}$'};
tool.inputSchema.if={required:['revision'],not:{required:['instance']}};
tool.inputSchema.allOf=[...(tool.inputSchema.allOf??[]),{if:{required:['instance']},then:{required:['revision'],properties:{operations:{...tool.inputSchema.properties.operations,maxItems:128}}}}];
const ui=source.models['/artifacts/console-ui-model.json'];
const button='workspace-testnet-instance',action='inspectTestnet';
function addButton(nodes){
 for(const node of nodes){
   if(node.attributes?.id==='workspace-handoff'){
     nodes.splice(nodes.indexOf(node),0,{element:'button',attributes:{id:button,type:'button',class:'btn-secondary'},
       children:['Run this Testnet'],control:button});return true;
   }
   if(node.children&&addButton(node.children))return true;
 }
}
assert.ok(addButton(ui.document));
ui.elementBindings[button]={...ui.elementBindings['workspace-handoff'],opm:'RunTestnet->InstanceObservation',
 prism:'uor://prism/prisms/testnet',operator:'uor://prism/prisms/testnet/operator',mcp:'prism_verify_testnet'};
ui.interactions.push({target:button,event:'click',operation:'workspace',parameters:{action}});
const old="if(action==='handoff'){";
change(old,`if(action==='inspectTestnet'){
 const preview=editor.preview,branch=preview?.result??editor.prior;
 if(!branch?.checkpoint)throw Error('Preview or reopen the private revision to select a Testnet.');
 if(draftId.trim()&&draftId.trim()!==editor.reference)throw Error('Reopen the selected Testnet revision first.');
 if(preview&&preview.form!==form)throw Error('Preview the current changes before running their Testnet.');
 const checkpoint=branch.checkpoint,checkpointBlake3=branch.checkpointBlake3;
 const built=preview?.receipt??await workspaceRequest({view:'bundle',expectedSource,checkpoint,checkpointBlake3});
 const revision={expectedSource,checkpoint,checkpointBlake3,bundleBlake3:built.bundleBlake3,sourceBlake3:built.sourceBlake3,
   kernelSha256:built.kernel.sha256,reviewSubjectBlake3:built.reviewSubjectBlake3};
 const operations=JSON.parse(operationsText||'[]');
 if(!Array.isArray(operations))throw Error('Graph operations must be an array.');
 const answer=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:{instance:revision.bundleBlake3,revision,...(operations.length?{operations}:{})}},{requireAuth:true});
 const result=answer?.structuredContent;
 if(answer?.isError||result?.type!=='prism.testnet.instance-observation.v1'||result.instance!==revision.bundleBlake3||
 result.subject?.kernelSha256!==revision.kernelSha256||result.releaseReady!==false)throw Error('Testnet instance could not be verified.');
 txt('comp-output',JSON.stringify(result,null,2));
 status.textContent='Ran Testnet '+result.instance.slice(0,19)+' · '+result.graph.plantedDefectsCaught+'/'+result.graph.plantedDefectsTotal;
 return;
}
`+old);
// The installed directory reader supplies immutable public inputs once. Only
// the selected module executes the Testnet calls. It cannot issue network reads.
function adapt(before,after){
 assert.equal(edge[3].split(before).length,2,before);
 edge[3]=edge[3].replace(before,()=>after);
}
adapt('async function compareIsolated(kernel,receipt,calls){','async function compareIsolated(kernel,receipt,calls,isolated=false){');
adapt('for(const [label,params] of Object.entries(calls)){',
 'const snapshot=isolated?new Map():null;let ready=false;\n for(const [label,params] of Object.entries(calls)){');
adapt('const inspect=async(module,record)=>{','const inspect=async(module,record,query=params,localAssets=assets)=>{');
adapt("id:1,method:'tools/call',params})};","id:1,method:'tools/call',params:query})};");
adapt("const asset=assets.get(eff.path);","const asset=localAssets.get(eff.path);");
adapt('item.value=structuredClone(value);','item.value=structuredClone(value);if(snapshot)snapshot.set(key,item.value);');
adapt('const item=tape.shift();',`if(snapshot){
           if(!snapshot.has(key))throw Error('Testnet needs an unavailable publisher input');
           return structuredClone(snapshot.get(key));
         }
         const item=tape.shift();`);
adapt('const reference=await inspect(kernel.compiled,true);',`if(snapshot){
     if(!ready){await inspect(kernel.compiled,true,{name:'get_workspace',arguments:{}},kernel.assets);ready=true;}
     result[label]={candidate:await inspect(compiled,false)};
     continue;
   }
   const reference=await inspect(kernel.compiled,true);`);
adapt('compareIsolated(kernel,reply,input)','compareIsolated(kernel,reply,input,Object.hasOwn(fields,"instance"))');
await finish('Testnet instance could not be verified.');
