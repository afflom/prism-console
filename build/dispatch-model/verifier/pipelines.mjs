// The ADRs define groups. The candidate proposes the subdivisions below.
// Check the actual observations independently before reporting scoped coverage.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const hash=input=>'blake3:'+Buffer.from(blake3(Buffer.from(input))).toString('hex');
const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export function reviewPipelines(report,machine,candidate,inspection){
 const {bundleSha256,version,ruleTable,parent,kernelSha256,source}=inspection;
 assert.equal(report.bundleSha256,bundleSha256);
 const doc=p=>JSON.parse(candidate.assets[p].bodyText);
 const model=doc('/artifacts/prism-workspace-source.json');
 const context=doc('/artifacts/agent-operating-context.json'),manifest=doc('/mcp-manifest.json');
 const adrs=doc('/mcp-snapshot.json').adrs;
 const groups=['adr-0030-in-prism-agent-pipelines-pods-and-mj01-mj10','adr-0042-mcp-protocol-schema-and-fast-path-closure'];
 for(const adr of groups)assert.equal(adrs[adr].id,adr);
 const required=[
  'compile.inspect compile.digest','verify_testnet.valid verify_testnet.empty',
  'reconcile_patch.accept reconcile_patch.invalid reconcile_patch.personal reconcile_patch.contributor',
  'agent_storage.list agent_storage.foreign','agent_storage.put agent_storage.delete',
  'agent_message.inbox agent_message.foreign','agent_message.send agent_message.invalid','run_app.bind run_app.unknown',
  'preview_revision save_revision open_revision save_revision.child open_revision.portable',
  'build_revision.receipt build_revision.artifact build_revision.handoff','initialize.supported initialize.unknown',
  'tools.schemas operations.items','tools.list prompts.list resources.list templates.list resources.read','mcp.get notifications.initialized discovery.local'
 ].map((s,i)=>({id:'MJ-'+String(i<10?i+1:i+5).padStart(2,'0'),adr:groups[Number(i>=10)],assignment:'proposed',steps:s.split(' ')}));
 assert.deepEqual(model.graph.machineContracts.slice(0,required.length),required);
 assert.deepEqual(context.workspaceGraph.machineContracts,model.graph.machineContracts);
 const ids=required.map(c=>c.id);
 assert.ok(ids.every(id=>manifest.machineJourneys.includes(id)));
 assert.deepEqual(report.observations.map(({id,steps})=>({id,steps})),required.slice(0,10).map(({id,steps})=>({id,steps})));
 const {versions,schemas,operations,lists,get,notification,outboundCount}=machine;
 const details=[{versions},{schemas,operations},{lists,read:context.uri},{get,notification,outboundCount}];
 assert.deepEqual(machine.observations,required.slice(10).map(({id,steps},i)=>({id,steps,...details[i]})));
 const [compiler,tests,patch,storage,changes,inbox,messages,runs,revision,build]=report.observations.map(r=>r.evidence);
 assert.deepEqual(compiler,[version,candidate.manifest.admissionKernelVersion,manifest.tools.length,hash('Machine ∆'),Buffer.byteLength('Machine ∆','utf8')]);
 const empty='EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN';
 assert.deepEqual(tests,[[ruleTable,52,true,true,[]],[ruleTable,52,false,false,['EMPTY_GRAPH_DELTA',empty]]]);
 const verdict=code=>[!code,!code,!code,parent,kernelSha256,code?[code]:[]];
 assert.deepEqual(patch,[verdict(),verdict(empty),verdict('CROSS_NAMESPACE_CONFLATION_FORBIDDEN'),[false,false,null],[403,'OPERATOR_ROLE_REQUIRED_PATCH']]);
 const agentUri='uor://afflom/agents/antigravity',denied=[403,'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN'];
 assert.deepEqual(storage,['AgentStorage',agentUri+'/storage',{},denied]);
 const payload={uri:agentUri+'/storage/test',key:'test',agentUri};
 assert.deepEqual(changes,[[true,true,{op:'put_agent_storage',payload:{...payload,value:'abc'}}],[true,true,{op:'delete_agent_storage',payload}]]);
 assert.deepEqual(inbox,['AgentInbox',agentUri+'/inbox',[],denied]);
 assert.deepEqual(messages,['uor://bob',''].map(to=>[!!to,{op:'send_agent_message',payload:{from:agentUri,to,subject:'hello',body:{text:'ok'}}}]));
 const guest=['uor-containers-wasm-sandbox','uor.guest-network.zero-egress.v1',true,'c915bcb253246d40ed82994f525ed1a9d4315bbffb70adeed26472b16cd27258'];
 assert.deepEqual(runs,[[...guest,{state:0,event:0,nextState:1,nextStateName:'Bound',x:0,y:0,kappaEval:1}],
  [...guest,{state:0,event:-1,nextState:-1,x:0,y:-1,kappaEval:-1}]]);
 assert.equal(revision.before,0);
 assert.deepEqual(revision.bad,['AUTHENTICATION_REQUIRED','INVALID_DRAFT_KEY','STALE_WORKSPACE','REVISION_CONFLICT',
  'REVISION_REQUEST_INVALID','REVISION_UNAVAILABLE','REVISION_UNAVAILABLE','REVISION_UNAVAILABLE']);
 assert.deepEqual(revision.indices,[4456000000,4456000001]);
 assert.equal(revision.records.length,2);assert.notEqual(...revision.records);
 const edits=[];
 for(const [i,value] of ['Agent console','Second edit'].entries()){
   const uuid=revision.records[i];assert.match(uuid,/^3f28651b144fe93c[a-f0-9]{64}$/);
   model.title=value;edits.push({op:'setTitle',value});
   const sourceBlake3=hash(JSON.stringify(model));
   const checkpoint={type:'prism.workspace.edit.v1',parentRevision:parent,baseSource:source,operations:edits,resultSource:sourceBlake3};
   const checkpointBlake3=hash(canon(checkpoint));
   assert.deepEqual(i?revision.replayed:revision.opened,checkpoint);
   assert.deepEqual(i?revision.child:revision.saved,{sourceBlake3,checkpointBlake3,parentRevision:parent,baseSource:source,
    reference:'edit-'+checkpointBlake3.slice(7)+'@'+uuid,stored:true,sealed:true,durable:true,releaseReady:false,operationCount:i+1,
    rekorLogIndex:revision.indices[i]});
 }
 const html=Buffer.from(candidate.assets['/index.html'].bodyText.replace('<title>Prism Console</title>','<title>Agent console</title>'));
 const target=build.bundles[0];assert.match(target,/^blake3:[0-9a-f]{64}$/);assert.notEqual(target,inspection.bundleBlake3);
 assert.deepEqual(build,{source:revision.saved.sourceBlake3,bundles:Array(3).fill(target),
  part:html.subarray(0,model.graph.transport.partBytes).toString('base64'),index:0,artifact:hash(html),visibility:'private',
  files:['/workspace/edit.json','/artifacts/console-ui-model.json','/manager-app.js'],writes:2,ready:false});
 return {ids,groups};
}
