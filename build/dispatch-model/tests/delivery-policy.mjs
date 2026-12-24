import assert from 'node:assert/strict';
import {previewDelivery} from '../verifier/delivery-policy.mjs';

// Only the witness and the rule evaluation come from the actual engines.
// Synthetic controller observations exercise routing, never confer approval.
export async function exerciseDelivery(call,image,suite,operations,report){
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
 const inputs={behavior:'preserved',delegation:'in-scope',evidence:'current',
   verification:'independent',rollout:'bounded'};
 const route=(candidate=next,observations=inputs,ops=operations,proof=report)=>
   previewDelivery(call,suite,base,candidate,ops,proof,observations);
 assert.equal(await route(),'operator-review');
 for(const field of Object.keys(inputs)){
   const missing={...inputs};
   delete missing[field];
   assert.equal(await route(next,missing),'hold',field);
 }
 const refused={expired:{delegation:'expired'},scope:{delegation:'wrong-resource'},
   replay:{evidence:'stale-parent'},differentImage:{evidence:'wrong-candidate'},
   self:{verification:'author'},unbounded:{rollout:'global'},unknown:{behavior:'unknown'},
   mistyped:{verification:['independent']},spoof:{delegation:null,admissible:true}};
 for(const [name,overrides] of Object.entries(refused))
   assert.equal(await route(next,{...inputs,...overrides}),'hold',name);
 assert.equal(await route(next,inputs,[...operations,...operations]),'hold');
 assert.equal(await route(next,inputs,operations,{...report,allPassed:false}),'hold');
 for(const version of [base.version,'1.51.99','1.52.01','1.52.1-beta',null])
   assert.equal(await route({...next,version}),'hold');
 const changes={
   api:s=>s.models['/mcp-manifest.json'].graphqlSchema+='\n# changed',
   journey:s=>s.models['/artifacts/console-ui-model.json'].userJourneys=[],
   consent:s=>s.models['/artifacts/oauth-protocol-model.json'].tokenPolicy={},
   defaults:s=>s.runtime.workspaceProtocol.defaults={},
   rules:s=>s.models['/artifacts/uorc-rule-table-v1.json'].kappa='different',
   authority:s=>s.runtime.services['access.operatorPatch'].output=true,
   kernel:s=>s.models['/artifacts/edge-kernel-manifest.json'].abi={},
   minor:s=>stamp(s,'1.53.0'),major:s=>stamp(s,'2.0.0')
 };
 for(const [name,change] of Object.entries(changes)){
   const candidate=structuredClone(next);
   change(candidate);
   assert.equal(await route(candidate),'maintainer-review',name);
   assert.equal(await route(candidate,inputs,operations,{}),'hold',name);
 }
 assert.equal(await route(next,{...inputs,behavior:'changed'}),'maintainer-review');
 await assert.rejects(route({...next,version:'1.52.2'}),/Inconsistent release stamp/);
 await assert.rejects(previewDelivery(async()=>({isError:true}),suite,base,next,operations,report,inputs),
   /No delivery verdict/);
 delete next.models['/mcp-manifest.json'];
 await assert.rejects(route(),/Missing model/);
 return {preflightOnly:true,operator:'preserved patch',maintainer:Object.keys(changes),
   hold:Object.keys(refused)};
}
