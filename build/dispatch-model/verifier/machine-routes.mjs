// Verify just the proposed public paths. Keep publisher acceptance separate.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const sha=b=>createHash('sha256').update(b).digest('hex');
const b3=b=>'blake3:'+Buffer.from(blake3(Buffer.from(b))).toString('hex');
const canon=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function partitions(text){
 const bytes=Buffer.from(text),parts=[];
 for(let offset=0;offset<bytes.length;offset+=1024){
   const slice=bytes.subarray(offset,offset+1024),d=b3(slice);
   parts.push([parts.length,offset,slice.length,d,sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:'+d)]);
 }
 return [bytes.length,parts];
}
export function reviewRoutes(report,bundle,inspection,files=null){
 return evaluateRoutes(report,bundle,inspection,files,null);
}
// Diagnostic only. Keep assertion failures visible while checking later steps.
export function diagnoseRoutes(report,bundle,inspection,files){
 const failedSteps=[];
 const trace=evaluateRoutes(report,bundle,inspection,files,failedSteps);
 return {...trace,failedSteps,releaseReady:false};
}
function evaluateRoutes(report,bundle,inspection,files,failedSteps){
 if(files)assert.equal(sha(files.component),inspection.built.componentSha256);
 const doc=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=doc('/artifacts/prism-workspace-source.json'),manifest=doc('/mcp-manifest.json');
 const contracts=model.graph.machineContracts.slice(14);
 assert.equal(sha(JSON.stringify(contracts)),'602a9abe92d6dc45a8a24a45bd2c022c5f850cd5878d4ef99afd00fc58f4e1a4');
 const records=doc('/mcp-snapshot.json'),rows=records.prismSummaries;
 const ids=contracts.map(c=>c.id);
 const proposed=model.graph.machineContracts.map(c=>c.id);
 assert.deepEqual([...proposed,'MJ-38'].sort(),manifest.machineJourneys);
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(report.scope,'Proposed assignments with isolated public MCP and discovery requests. No publisher authorization.');
 assert.deepEqual(report.observations.map(({id,steps})=>({id,steps})),contracts.map(({id,steps})=>({id,steps})));
 const byName=new Map();
 for(const {id,steps,adr,assignment} of contracts){
   assert.equal(assignment,'proposed');assert.equal(records.adrs[adr].id,adr);
   const {evidence}=report.observations.find(x=>x.id===id);
   assert.deepEqual(evidence.map(e=>e.step),steps);
   for(const e of evidence){assert.ok(!byName.has(e.step));byName.set(e.step,e.value)}
 }
 const get=k=>byName.get(k),names=rows.map(p=>p.prism);
 const {version,source,parent,bundleBlake3,kernelSha256}=inspection;
 const kernel=bundle.manifest.admissionKernelVersion;
 const base='https://prism.uor.foundation',uri='uor://uor/containers';
 const discovery=[base,base+'/oauth/token',base+'/mcp'],keys=doc('/.well-known/jwks.json');
 const toolCount=manifest.tools.length;
 const failed=new Set('storage.denied messages.denied grant.empty grant.private revision.badReference revision.noCredentials media.unsupported artifact.absent admission.empty flow.self flow.dangling flow.cycle flow.altered edit.stale projection.unknown projection.denied policy.zero policy.excess'.split(' '));
 const anonymous=new Set(['storage.denied','messages.denied','grant.private']);
 let position=0,calls=1;
 function expect(id,methods,...expected){
   const row=report.observations[position++];
   assert.equal(row.id,'MJ-'+id);
   const names=methods.split(' ');
   assert.equal(expected.length,names.length);assert.equal(row.steps.length,names.length);
   for(const [i,name] of names.entries()){
     const step=row.steps[i],method=name.startsWith('_')?'prism'+name:name;
     const actual=name==='GET'?[]:[[method,anonymous.has(step)?401:200,failed.has(step)]];
     calls+=actual.length;
     const reference={step,calls:actual,value:expected[i]};
     if(failedSteps){
       try{assert.deepEqual(row.evidence[i],reference,step)}
       catch(error){
         if(!(error instanceof assert.AssertionError))throw error;
         failedSteps.push({id:row.id,step,expected:reference,actual:row.evidence[i]});
       }
     }else assert.deepEqual(row.evidence[i],reference,step);
   }
 }
 expect(11,'who_am_i _agent_storage _agent_message',{authenticated:false,role:'anonymous',isDelegatedAgent:false,isMaintainer:false,authorizedResources:[]},-32001,-32001);
 expect(12,'get_workspace resolve_namespace',[uri,parent,names],[uri,parent,rows]);
 expect(13,'_compile list_containers',[names.length,toolCount,inspection.inventories.standards],names);
 expect(14,'list_release_proposals _verify_causal_state',[parent,version],['absent',false,false,parent]);
 expect(19,'_compile GET',discovery,discovery);
 expect(20,'_compile GET',keys,keys);
 expect(21,'_issue_capability_grant _workspace_draft','issuer, issuerPublicKeyRaw, and non-empty resources array required',-32001);
 expect(22,'_workspace_draft _workspace_draft','INVALID_REVISION_REFERENCE','AUTHENTICATION_REQUIRED');
 // Named calculations extend the graph at inspection time. Derive the
 // names and order from the independently reconstructed compiler catalog.
 const nodes=model.graph.nodes.map(n=>n.id);
 const definitions=model.runtime.services['compiler.measurements']?.output??{};
 for(const [name,term] of Object.entries(definitions)){
   const service='compiler.measure.'+name;
   assert.ok(Object.hasOwn(model.runtime.services,service));
   assert.deepEqual(term,{$project:[service,{$input:'ports'}]});
   nodes.push('measure.'+name);
 }
 assert.equal(new Set(nodes).size,nodes.length);
 expect(23,'_compile _compile',[true,version,kernel,toolCount],[source,nodes,false]);
 const ui=doc('/artifacts/console-ui-model.json'),test=ui.builtInPrisms.find(p=>p.prism==='prism-testnet');
 expect(24,'_model_graph _model_graph',[true,false,4095,[]],[false,false,0,['VALIDATION_INPUT_MISSING','EMPTY_MANDATORY_FACET']]);
 expect(25,'_model_graph _model_graph',[false,false,4093,['EMPTY_MANDATORY_FACET']],[['create_prism',test.uri,Object.keys(test.facets).sort()]]);
 const captures=files?.captures??fs.readFileSync('build/live-transition.json');
 assert.equal(sha(captures),'0d1feed0de463ae49e68dad4518291790f8271ce4530e8f12e9c8da1b4f76d59');
 const [active,fork]=JSON.parse(captures).map(({model,compile,run})=>[b3(canon(model)),sha(Buffer.from(compile.wasmBase64,'base64')),run.executionResult.nextStateName,run.guestNetworkGrant]);
 expect(26,'_compile _run_app',[active[0],active[1],active[1]],active);
 expect(27,'_run_app _run_app',fork,active);
 expect(28,'_render_media _render_media',[200,'<!DOCTYPE html>',true],[406,true,'UNSUPPORTED_MEDIA_TYPE']);
 const svg=get('surface.svg')[2],digest=b3(svg),operation='prism_emit_surface',mime='image/svg+xml';
 assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
 const receipt={type:'uor.emission-receipt.v1',origin:'graphql-api',emittedVia:base+'/mcp#execute_graphql',
    admissionKernelVersion:kernel,specVersion:version,graphqlOp:operation,mediaType:mime,sourceModelKappa:active[0],outputBlake3:digest,target:test.uri,
    emissionTagSha256:sha(['uor-emission-v1',active[0],mime,digest,operation].join(':'))};
 expect(29,'_emit_surface _verify_emission _verify_emission',[200,mime,svg,receipt],[true,digest],[false,digest]);
 const role='ARTIFACT_ROLE_MISMATCH_FORBIDDEN';
 expect(30,'_preview_candidate _preview_candidate',[true,200,null],[false,422,role]);
 const html=bundle.assets['/index.html'].bodyText;
 expect(31,'_inspect_artifact _inspect_artifact _inspect_artifact',...[0,12].map(n=>[n,12,html.slice(n,n+12),b3(html)]),'ARTIFACT_NOT_FOUND');
 const sample=partitions('Prism Ω'),split=partitions('x'.repeat(1023)+'🧭Ω');
 expect(32,'_compile _compile',sample,sample);
 expect(33,'_compile _encode_uorc_stage',split,[split[0],split[1].map(([index,,...rest])=>[index,...rest])]);
 expect(34,'_assemble_bundle _assemble_bundle',[false,[role]],[false,[role]]);
 expect(35,'_verify_countersign_closure _verify_countersign_closure',[false,false,false],[false,false,false]);
 expect(36,'_compile _compile',[true,true],[true,false]);
 const empty=[false,['EMPTY_GRAPH_DELTA','EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'],false];
 expect(37,'_mutate _prepare_release_delta',empty,empty);
 const created=get('flow.create');
 const {checkpointKappa,emissionReceipt,...body}=created;
 assert.equal(b3(canon(body)),checkpointKappa);
 assert.equal(checkpointKappa,'blake3:defe73136fe1c13e47780fd537c998678bc895bbb2aded40a0a25bd5a0faa95e');
 assert.deepEqual(emissionReceipt,{...receipt,graphqlOp:'createFlowRun',mediaType:'application/json',sourceModelKappa:checkpointKappa,outputBlake3:checkpointKappa,target:'uor://uor/runtime/flow-control',
    emissionTagSha256:sha(['uor-emission-v1',checkpointKappa,'application/json',checkpointKappa,'createFlowRun'].join(':'))});
 expect(39,'_flow_run _flow_run _flow_verify',created,['mcp-review','Queued',checkpointKappa],[true,[]]);
 const invalid=[false,['FLOW_VERIFICATION_INPUT_REQUIRED']],seal='FLOW_CHECKPOINT_SEAL_MISMATCH';
 expect(40,'_flow_verify _flow_verify _flow_verify',invalid,[false,[seal]],invalid);
 expect(41,'_flow_run _flow_run _flow_run',...['FLOW_SELF_DEPENDENCY','FLOW_DANGLING_STEP_DEPENDENCY','FLOW_DEPENDENCY_CYCLE'].map(c=>[true,'FLOW_SEMANTIC_VALIDATION_FAILED',[c]]));
 expect(42,'_flow_run _flow_run _flow_run',[1,2],[1,['one']],seal);
 const edge=ui.builtInPrisms.indexOf(test)*256+test.facets.uml.states.indexOf('Active');
 expect(43,'_compile _compile',['Active','workspace_transition'],[inspection.built.transitionCases,0,{prism:test.prism,state:'Idle',event:'summon',expected:edge,observed:edge,pass:true}]);
 const change=(operation,apply)=>{
   const next=structuredClone(model);apply(next);
   const record={type:'prism.workspace.edit.v1',baseSource:source,parentRevision:parent,operations:[operation],resultSource:b3(JSON.stringify(next))};
   return [b3(canon(record)),record];
 };
 const title=change({op:'setTitle',value:'Independent Testnet'},m=>m.title='Independent Testnet');
 const control='home-open-explorer-btn';
 const route=change({op:'setRoute',control,value:'testnet'},m=>{
    m.models['/artifacts/console-ui-model.json'].interactions.find(r=>r.target===control&&['navigate','leaveDrawer'].includes(r.operation)).parameters.route='testnet';
 });
 expect(44,'_workspace_draft _compile _compile',title[0],title,'STALE_WORKSPACE');
 const next=route[1].resultSource;
 // A larger controller can add parts without changing the release policy.
 // Route edits replace a single ASCII route and fixed-width digest strings.
 const editedUI=structuredClone(ui);
 editedUI.interactions.find(row=>row.target===control&&row.operation==='navigate').parameters.route='testnet';
 const width=model.graph.handoff.chunkBytes;
 assert.ok(Number.isInteger(width)&&width>=1024&&width<=38500);
 const partCount=text=>{
   const data=Buffer.from(text);
   let count=0;
   for(let start=0;start<data.length;count++){
     let end=Math.min(start+width,data.length);
     while(end<data.length&&(data[end]&192)===128)end--;
     assert.ok(end>start);start=end;
   }
   return count;
 };
 const uploads=[canon(route[1]),JSON.stringify(editedUI),bundle.assets['/manager-app.js'].bodyText]
   .reduce((count,text)=>count+partCount(text),0);
 expect(45,'_compile _compile',[next,...route],[next,route[0],false,uploads,0,'private',next]);
 expect(46,'_compile _compile','UNKNOWN_RUNTIME_SERVICE','UNDECLARED_RUNTIME_CONTEXT');
 expect(47,'_compile _compile _compile',1,'INVALID_FLOW_POLICY_VALUE','INVALID_FLOW_POLICY_VALUE');
 const unverified='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
 expect(48,'_verify_standards _compile',[false,[unverified,unverified,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']],[inspection.inventories.standards,42,22]);
 expect(49,'_compile _compile',[kernelSha256,bundleBlake3,false],[sha(files?.component??fs.readFileSync('build/machine.wasm')),bundleBlake3,false]);
 assert.equal(position,ids.length);
 return {calls,ids};
}
