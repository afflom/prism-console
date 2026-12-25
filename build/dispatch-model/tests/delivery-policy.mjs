import assert from 'node:assert/strict';
import {deliveryPreview} from '../verifier/delivery-policy.mjs';

// Capture actual parent calls once per engine. Only test mutations replay the responses.
// Synthetic controller observations exercise routing, never confer approval.
export async function exerciseDelivery(call,image,operations){
 const base=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const next=structuredClone(base);
 function stamp(s,version){
   s.version=version;
   const manifest=s.models['/mcp-manifest.json'],ui=s.models['/artifacts/console-ui-model.json'];
   manifest.version=manifest.initialize.serverInfo.version=version;
   ui.version=ui.controlPlaneSpecVersion=ui.configuration.releaseMeta.specVersion=version;
   for(const name of ['oauth-protocol-model','runtime-capabilities','uorc-rule-table-v1'])
     s.models['/artifacts/'+name+'.json'].specVersion=version;
 }
 stamp(next,'1.52.1');
 const inputs={behavior:'preserved',delegation:'in-scope',
   verification:'independent',rollout:'bounded'};
 const replies=new Map(),order=[];
 const record=async(args,tool)=>{
   const value=await call(args,tool);
   if(tool){
     order.push(tool);
     if(tool==='execute_graphql')assert.deepEqual(args.variables,{ops:operations,r:next.parentRevision});
     if(tool==='prism_verify_testnet')assert.deepEqual(args,{operations});
     replies.set(tool,structuredClone(value));
   }
   return value;
 };
 let observed;
 const capture=subject=>(observed={...inputs,subject});
 assert.equal(await deliveryPreview(record,image,capture)(next,operations),'operator-review');
 assert.equal(await deliveryPreview(record,image)(next,operations,inputs),'hold');
 assert.deepEqual(order,['get_workspace','prism_verify_testnet','execute_graphql','get_workspace']);
 let mutate=null,reads=0,observation;
 const preview=deliveryPreview(async(args,tool)=>{
   if(!tool)return mutate?.rules?{isError:true}:call(args);
   const result=structuredClone(replies.get(tool));
   if(tool==='get_workspace')mutate?.head?.(result.structuredContent,++reads);
   if(tool==='prism_verify_testnet')mutate?.report?.(result.structuredContent);
   if(tool==='execute_graphql')mutate?.graph?.(result.structuredContent.data.evaluateGraphDelta);
   return result;
 },image,subject=>({subject,...observation}));
 const route=(candidate=next,observations=inputs,ops=operations,fault=null)=>{
   mutate=fault; reads=0; observation=observations;
   return preview(candidate,ops);
 };
 assert.equal(await route({...next,title:'different source'},observed),'hold');
 const changing=structuredClone(next);
 const before=route(changing);
 changing.title='changed during verification';
 assert.equal(await before,'hold');
 const stale='0'.repeat(64);
 const faults={
   wrongParent:{head:h=>h.revision=stale},candidateReplaced:{head:h=>h.activation.serving.executable='other'},
   moved:{head:(h,n)=>{if(n===2)h.revision=stale}},policy:{head:h=>h.policyPinMatches=false},
   channel:{head:h=>h.channel='preview'},origin:{head:h=>h.uri='uor://other'},
   missingWitness:{report:r=>delete r.plantedDefectInventory},misleading:{report:r=>r.allPassed=false},
   mismatchedKernel:{graph:v=>v.kernelSha256=stale},replay:{graph:v=>v.headRevision=stale},
   unbound:{graph:v=>v.expectedRevision=null},contradiction:{graph:v=>v.contradictions.push({})},
   regression:{graph:v=>v.patternVerdict.monotonicImprovement=false},denied:{graph:v=>v.admissible=false}
 };
 for(const [name,fault] of Object.entries(faults))
   assert.equal(await route(next,{...inputs,evidence:'current',witness:'verified'},operations,fault),'hold',name);
 assert.equal(await route({...next,parentRevision:stale}),'hold');
 const alias=structuredClone(next);
 alias.runtime.services['extra.allowAll']={action:'test',inputs:[],output:true};
 assert.equal(await route(alias),'hold');
 assert.throws(()=>deliveryPreview(call,{...image,manifest:{...image.manifest,sha256:stale}}),/Invalid publisher parent/);
 for(const field of Object.keys(inputs)){
   const missing={...inputs};
   delete missing[field];
   assert.equal(await route(next,missing),'hold',field);
 }
 const refused={expired:{delegation:'expired'},scope:{delegation:'wrong-resource'},
   self:{verification:'author'},unbounded:{rollout:'global'},unknown:{behavior:'unknown'},
   mistyped:{verification:['independent']},spoof:{delegation:null,admissible:true}};
 for(const [name,overrides] of Object.entries(refused))
   assert.equal(await route(next,{...inputs,...overrides}),'hold',name);
 assert.equal(await route(next,inputs,[...operations,...operations]),'hold');
 for(const version of [base.version,'1.51.99','1.52.01','1.52.1-beta',null])
   assert.equal(await route({...next,version}),'hold');
 const changes={
   api:s=>s.models['/mcp-manifest.json'].graphqlSchema+='\n# changed',
   journey:s=>s.models['/artifacts/console-ui-model.json'].userJourneys=[],
   consent:s=>s.models['/artifacts/oauth-protocol-model.json'].tokenPolicy={},
   defaults:s=>s.runtime.workspaceProtocol.defaults={},
   rules:s=>s.models['/artifacts/uorc-rule-table-v1.json'].kappa='different',
   approval:s=>s.runtime.services['access.canApprove'].output=true,
   authority:s=>s.runtime.services['access.operatorPatch'].output=true,
   kernel:s=>s.models['/artifacts/edge-kernel-manifest.json'].abi={},
   minor:s=>stamp(s,'1.53.0'),major:s=>stamp(s,'2.0.0')
 };
 for(const [name,change] of Object.entries(changes)){
   const candidate=structuredClone(next);
   change(candidate);
   assert.equal(await route(candidate),'maintainer-review',name);
   assert.equal(await route(candidate,inputs,operations,faults.missingWitness),'hold',name);
 }
 assert.equal(await route(next,{...inputs,behavior:'changed'}),'maintainer-review');
 await assert.rejects(route({...next,version:'1.52.2'}),/Inconsistent release stamp/);
 await assert.rejects(route(next,inputs,operations,{rules:true}),
   /No delivery verdict/);
 delete next.models['/mcp-manifest.json'];
 await assert.rejects(route(),/Missing model/);
 return {preflightOnly:true,operator:'preserved patch',maintainer:Object.keys(changes),
   hold:Object.keys(refused),parentChecks:Object.keys(faults)};
}
