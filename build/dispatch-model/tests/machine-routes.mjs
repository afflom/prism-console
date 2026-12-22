import {expectedBundle,development,expectedSource} from './probe-subject.mjs';
// Candidate-specific journey proposals. Each named step drives a bounded public
// request against the isolated edge. No account, authorizing header or real ledger.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(bytes);
const bundleSha256=sha(bytes);
assert.equal(bundleSha256,expectedBundle);
const edge=edgeProbe(bundleSha256),url=origin+'/mcp';
const document=path=>JSON.parse(bundle.assets[path].bodyText);
const model=document('/artifacts/console-ui-model.json').builtInPrisms.find(p=>p.prism==='prism-testnet');
const edited=structuredClone(model);edited.facets.uml.transitions[0].to='OfflineReady';
const malformed=structuredClone(model);delete malformed.facets.machineStakeholder;
const args={expectedSource,edits:[{op:'setTitle',value:'Independent Testnet'}]};
const route={expectedSource,edits:[{op:'setRoute',control:'home-open-explorer-btn',value:'testnet'}]};
const raw='x'.repeat(1023)+'🧭Ω',flowId='mcp-review',steps=[{id:'one'},{id:'two'}];
const path='/index.html',accept='image/svg+xml',prismModel=model;
const sandbox={prismModel,state:0,event:'summon'};
let id=0;
const calls=[];
async function tool(name,params={},http=200){
 const method=name.startsWith('_')?'prism'+name:name;
 const body={jsonrpc:'2.0',id:++id,method:'tools/call',params:{name:method,arguments:params}};
 const response=await edge.fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();
 assert.equal(response.status,http,method+' '+response.status);
 assert.equal(data.id,id);assert.equal(data.jsonrpc,'2.0');
 calls.push([method,http,Boolean(data.result?.isError||data.error)]);
 return data.result?.structuredContent??data.error;
}
const rebuild=(view,rest={})=>tool('_compile',{action:'rebuild_workspace',context:{view,...rest}});
const verify=async o=>{const r=await tool('_flow_verify',o);return [r.verified,r.contradictions.map(c=>c.code)]};
const run=a=>tool('_flow_run',{flowId,...a});
const compile=(action,contentText)=>tool('_compile',{action,contentText,maxChunkBytes:1024});
const block=r=>[r.totalBytes,r.chunks.map(c=>[c.index,c.offset,c.bytes,c.blake3,c.tagSha256])];
const refused=async steps=>{const r=await run({action:'create',steps});return [r.refused,r.code,r.contradictions?.map(c=>c.code)]};
const policy=async value=>{
 const r=await rebuild('edit',{expectedSource,edits:[{op:'setFlowPolicy',field:'initialCredits',value}]});
 return r.code??r.checkpoint.operations[0].value;
};
const media=async contentText=>{
 const r=await tool('_verify_emission',{receipt:surface.emissionReceipt,contentText});
 return [r.verified,r.outputBlake3??null];
};
const role=async (file,text)=>{
 const r=await tool('_assemble_bundle',{artifacts:[{path:file,contentText:text}]});
 return [r.assembled,r.contradictions.map(c=>c.code)];
};
const closure=async stagedArtifacts=>{
 const r=await tool('_verify_countersign_closure',{candidateUuid:'absent',stagedArtifacts});
 return [r.verified,r.candidateBound,r.allClosed];
};
let surface,flow,queued,dispatched,preview,oauth,edit,transfer;
async function perform(step){
 let r;
 switch(step){
 case 'identity.public':return tool('who_am_i');
 case 'storage.denied':return (await tool('_agent_storage',{action:'list'},401)).code;
 case 'messages.denied':return (await tool('_agent_message',{action:'list'},401)).code;
 case 'workspace.head':case 'namespace.head':
   r=await tool(step==='workspace.head'?'get_workspace':'resolve_namespace');
   return [r.uri,r.revision,r.components];
 case 'context.counts':r=await tool('_compile',{action:'project_context'});return [r.prismCount,r.toolCount,r.standardCount];
 case 'containers.list':return (await tool('list_containers')).containers.map(p=>p.prism);
 case 'release.list':r=await tool('list_release_proposals');return [r.revision,r.version];
 case 'causal.absent':r=await tool('_verify_causal_state',{proposalUuid:'absent'});return [r.proposalUuid,r.found,r.confirmed,r.revision];
 case 'oauth.metadata':case 'oauth.documents':
   if(step==='oauth.metadata'){
     oauth=await tool('_compile',{action:'project_oauth'});
     return [oauth['oauth-authorization-server'].issuer,oauth['openid-configuration'].token_endpoint,oauth['oauth-protected-resource'].resource];
   }
   return Promise.all(['/oauth-authorization-server.json','/.well-known/openid-configuration','/oauth-protected-resource.json'].map(async (path,i)=>{
     const doc=await (await edge.fetch(origin+path)).json();return doc[['issuer','token_endpoint','resource'][i]];
   }));
 case 'keys.project':return (await tool('_compile',{action:'project_oauth'})).jwks;
 case 'keys.fetch':return (await edge.fetch(origin+'/.well-known/jwks.json')).json();
 case 'grant.empty':return (await tool('_issue_capability_grant',{resources:[],issuerPublicKeyRaw:'test'})).error;
 case 'grant.private':return (await tool('_workspace_draft',{action:'get_artifact',draftId:'private',path:'/workspace/edit.json'},401)).code;
 case 'revision.badReference':return (await tool('_workspace_draft',{action:'open_revision',expectedSource,reference:'wrong'})).code;
 case 'revision.noCredentials':return (await tool('_workspace_draft',{action:'open_revision',expectedSource,reference:'edit-'+expectedSource.slice(7)+'@'+'a'.repeat(80)})).code;
 case 'compiler.inspect':r=await tool('_compile',{action:'inspect'});return [r.compiled,r.specVersion,r.admissionKernelVersion,r.runtimeTools];
 case 'compiler.graph':r=await rebuild('graph');return [r.sourceBlake3,r.graph.nodes.map(n=>n.id),r.releaseReady];
 case 'model.validate':case 'model.bare':case 'model.invalid':
   r=await tool('_model_graph',{action:'validate_completeness',...step==='model.bare'?{prism:model.prism}:{prismModel:step==='model.validate'?model:malformed}});
   return [r.ok,r.templateGenerated,r.facetBitmask,r.contradictions.map(c=>c.code)];
 case 'model.delta':r=await tool('_model_graph',{action:'to_graph_delta',prismModel});return r.graphDeltaOperations.map(op=>[op.op,op.uri,Object.keys(op.facets).sort()]);
 case 'machine.compile':r=await tool('_compile',{action:'compile_wasm',prismModel});return [r.modelKappa,r.sha256,sha(Buffer.from(r.wasmBase64,'base64'))];
 case 'machine.execute':case 'machine.fork':case 'machine.compare':
   r=await tool('_run_app',{...sandbox,prismModel:step==='machine.fork'?edited:model});
   return [r.modelKappa,r.wasmSha256,r.executionResult.nextStateName,r.guestNetworkGrant];
 case 'media.html':r=await tool('_render_media',{prismModel,accept:'text/html; charset=utf-8'});return [r.status,r.bodyText.slice(0,15),r.bodyText.includes(model.title)];
 case 'media.unsupported':r=await tool('_render_media',{prismModel,accept:'application/x-unknown'});return [r.status,r.refused,r.code];
 case 'surface.svg':surface=await tool('_emit_surface',{prismModel,accept});return [surface.status,surface.mediaType,surface.bodyText,surface.emissionReceipt];
 case 'surface.verify':return media(surface.bodyText);
 case 'surface.tamper':return media(surface.bodyText+'!');
 case 'preview.media':case 'preview.shell':
   r=await tool('_preview_candidate',{prismModel,requests:[step==='preview.media'?{path:'/surface',accept}:{path:'/manager-app.js',accept:'text/javascript; charset=utf-8'}]});
   return [r.previewed,r.results[0].status,r.results[0].code??null];
 case 'artifact.first':case 'artifact.next':
   r=await tool('_inspect_artifact',{path,offset:step==='artifact.first'?0:12,limit:12});return [r.offset,r.returnedBytes,r.content,r.blake3];
 case 'artifact.absent':return (await tool('_inspect_artifact',{path:'/missing.json'})).error;
 case 'digest.unicode':return block(await compile('digest','Prism Ω'));
 case 'partition.unicode':return block(await compile('chunk_plan','Prism Ω'));
 case 'chunk.split':return block(await compile('chunk',raw));
 case 'chunk.stage':
   r=await tool('_encode_uorc_stage',{path:'/sample.txt',contentType:'text/plain',contentText:raw,maxChunkBytes:1024});
   return [r.totalBytes,r.chunks?.map(c=>[c.chunkIndex,c.rawBytes,c.blake3,c.tagSha256])];
 case 'bundle.invalid':return role(path,'Prism');
 case 'bundle.role':return role('/manager-app.js',bundle.assets['/sw.js'].bodyText);
 case 'closure.absent':return closure([]);
 case 'closure.claim':return closure([{artifactUuid:'absent',path}]);
 case 'rules.accept':case 'rules.reject':
   r=await tool('_compile',{action:'eval_rule',ruleExpr:{op:'eq',path:'allowed',value:true},context:{allowed:step==='rules.accept'}});
   return [r.compiled,r.admissible];
 case 'admission.empty':case 'release.empty':
   r=await tool(step==='admission.empty'?'_mutate':'_prepare_release_delta',{operations:[]});
   return [r.admissible??r.prepared,r.contradictions.map(c=>c.code),Object.hasOwn(r,'paeBase64')];
 case 'flow.create':flow=await run({action:'create',steps});return flow;
 case 'flow.inspect':r=await run({action:'get',flowState:flow});assert.deepEqual(r,flow);return [r.flowId,r.state,r.checkpointKappa];
 case 'flow.seal':return verify({flowRun:flow});
 case 'flow.noInput':return verify({});
 case 'flow.unsealed':return verify({flowRun:{}});
 case 'flow.malformed':return verify({flowRun:'wrong'});
 case 'flow.self':return refused([{id:'a',requires:['a']}]);
 case 'flow.dangling':return refused([{id:'a',requires:['b']}]);
 case 'flow.cycle':return refused([{id:'a',requires:['b']},{id:'b',requires:['a']}]);
 case 'flow.queue':queued=await run({action:'create',steps,initialCredits:1});return [queued.credits,queued.totalSteps];
 case 'flow.dispatch':dispatched=await run({action:'advance',flowState:queued,event:{type:'dispatch_ready'}});return [dispatched.credits,dispatched.dispatchedStepIds];
 case 'flow.altered':return (await run({action:'get',flowState:{...dispatched,credits:77}})).code;
 case 'transition.run':r=await rebuild('run',{prism:model.prism,state:'Idle',event:'summon'});return [r.nextState,r.executedBy];
 case 'transition.suite':r=await rebuild('testnet');return [r.total,r.failed,r.cases.find(c=>c.prism===model.prism&&c.state==='Idle'&&c.event==='summon')];
 case 'edit.preview':preview=await tool('_workspace_draft',{action:'preview_revision',...args});return preview.checkpointBlake3;
 case 'edit.direct':edit=await rebuild('edit',args);return [edit.checkpointBlake3,edit.checkpoint];
 case 'edit.stale':return (await rebuild('edit',{...args,expectedSource:'stale'})).code;
 case 'edit.route':r=await rebuild('edit',route);return [r.sourceBlake3,r.checkpointBlake3,r.checkpoint];
 case 'edit.handoff':
   transfer=await rebuild('handoff',{...route,summary:'Review route',operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review',summary:'Route edit',pattern:'pat.independent-verifier-evidence-closure'}}]});
   return [transfer.sourceBlake3,transfer.checkpointBlake3,transfer.releaseReady,transfer.uploadCount,transfer.uploads?.length,transfer.finish?.arguments?.visibility,transfer.finish?.arguments?.candidateRevision];
 case 'projection.unknown':case 'projection.denied':
   return (await rebuild('edit',{expectedSource,edits:[{op:'setProjection',service:step==='projection.unknown'?'missing':'http.json',value:{$context:'session'}}]})).code;
 case 'policy.minimum':return policy(1);
 case 'policy.zero':return policy(0);
 case 'policy.excess':return policy(129);
 case 'standards.verify':r=await tool('_verify_standards',{});return [r.allPassed,r.contradictions?.map(c=>c.code)];
 case 'standards.inventory':r=await tool('_compile',{action:'project_context'});return [r.standardCount,r.ranks,r.closureGates];
 case 'rebuild.receipt':r=await rebuild('receipt');return [r.kernel.sha256,r.bundleBlake3,r.releaseReady];
 case 'rebuild.component':r=await rebuild('component');return [sha(Buffer.from(r.componentBase64,'base64')),r.bundleBlake3,r.releaseReady];
 default:throw Error('No isolated step '+step);
 }
}
try{
 const context=await tool('resolve_resource',{uri:'uor://uor/context/agent-operating-context'});
 const contracts=context.workspaceGraph.machineContracts.slice(14);
 const observations=[];
 for(const {id,steps} of contracts){
   const evidence=[];
   for(const step of steps){
     if(process.env.PRISM_TRACE)console.log(id,step);
     const start=calls.length;
     const value=await perform(step);
     assert.notEqual(value,undefined,step);
     evidence.push({step,calls:calls.slice(start),value});
   }
   observations.push({id,steps,evidence});
 }
 const report={bundleSha256,scope:'Proposed assignments with isolated public MCP and discovery requests. No publisher authorization.',observations};
 fs.writeFileSync('build/routes-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(observations.length,'proposed machine journeys,',calls.length,'MCP requests');
}finally{edge.close()}
if(development){
 const {reviewRoutes}=await import('../verifier/machine-routes.mjs');
 const read=name=>JSON.parse(fs.readFileSync('build/'+name+'.json'));
 const result=reviewRoutes(read('routes-report'),bundle,read('independent-report'));
 assert.equal(result.ids.length,34);
 console.log('Matched independent expectations for',result.ids.length,'machine routes');
}
