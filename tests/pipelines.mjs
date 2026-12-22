import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json','utf8'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {runKernelRequest}=host;
const bootKernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
bootKernel.compiled=await host.compileKernel(bootKernel.wasmBytes);
const sha256Hex=buf=>crypto.createHash('sha256').update(buf).digest('hex');
import {capturedPosts} from './fixtures.mjs';
const {privateKey:affPriv}=crypto.generateKeyPairSync('ed25519'),{privateKey:bobPriv}=crypto.generateKeyPairSync('ed25519');
const raw=key=>crypto.createPublicKey(key).export({format:'jwk'}).x;
const bobPubRaw=raw(bobPriv),affPubRaw=raw(affPriv);
const opPrivKey=crypto.generateKeyPairSync('ed25519').privateKey,opPubRaw=raw(opPrivKey),opSub='uor://afflom/agents/antigravity';
bootKernel.publisherDirectory=fixtureDirectory({subject:opSub,publicKey:{raw:opPubRaw},role:'maintainer'},{subject:'uor://afflom',publicKey:{raw:affPubRaw},role:'maintainer'},{subject:'uor://bob',publicKey:{raw:bobPubRaw}});

const makeBearerFor = (sub, pub, priv, extra = {}) => {
  const cl = Buffer.from(JSON.stringify({ sub, publicKeyRaw: pub, iat: Math.floor(Date.now() / 1000), ...extra })).toString("base64url");
  const msg = "uor1." + cl;
  return "Bearer " + msg + "." + crypto.sign(null, Buffer.from(msg), priv).toString("base64url");
};

const callKernel = async (path, method, headers = {}, body = null) => {
  const req = new Request(`https://prism.uor.foundation${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    ...(body != null ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
  const resp = await runKernelRequest(bootKernel, null, req, new URL(req.url));
  const txt = await resp.text();
  let j = null;
  try { j = JSON.parse(txt); } catch {}
  return { status: resp.status, text: txt, json: j, result: j?.result, sc: j?.result?.structuredContent ?? j };
};

const mcpCall = (name, argumentsObj, headers = {}) =>
  callKernel("/mcp", "POST", headers, { jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: argumentsObj } });


// Valid 12-facet personal Prism fixture
const hdModel = {
  prism: "hyperdimensional-observation",
  title: "Hyperdimensional Observation",
  uri: "uor://afflom/prisms/hyperdimensional-observation",
  operator: "uor://afflom/prisms/hyperdimensional-observation/operator",
  version: "0.2.0",
  visibility: "private",
  facets: {
    humanStakeholder: { goal: "Observe high-dimensional concept spaces" },
    machineStakeholder: { goal: "Deterministic portable WASM state machine" },
    concerns: [{ id: "hdc-fidelity", title: "Maintain superposition fidelity" }],
    threats: [{ id: "cross-ns", control: "Private E2EE namespace isolation" }],
    opl: { objects: ["Vector"], processes: ["Bind"], links: [{ from: "Bind", to: "Vector", label: "produces" }] },
    uml: { initialState: "Unbound", states: ["Unbound", "Bound"], transitions: [{ from: "Unbound", to: "Bound", event: "bind" }] },
    authorization: { policy: "Private owner custody + E2EE draft key" },
    aesthetics: { tokenSet: "w3c.dtcg-1.0", lightCanvas: "oklch(0.972 0.007 84)", darkCanvas: "oklch(0.135 0.010 258)" },
    desiredState: { version: "0.2.0", inSpec: true },
    health: { invariant: "orphans == 0" },
    api: { transport: "https://prism.uor.foundation/mcp", uri: "uor://afflom/prisms/hyperdimensional-observation" },
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
  },
};
  const opBearer = makeBearerFor(opSub, opPubRaw, opPrivKey);
  const bobBearer = makeBearerFor("uor://bob", bobPubRaw, bobPriv);
const valid={op:'upsert_concern',prism:'console-ui',payload:{id:'journey',summary:'In-Prism machine journey',pattern:'pat.in-prism-agent-pipelines-and-pods'}};
// Exercise the candidate in isolation. Only disposable keys and the fixture ledger are used.
const bundleSha256=sha256Hex(fs.readFileSync('build/bundle.json'));
const rows=[],authorization=opBearer;
const observe=(id,steps,evidence)=>rows.push({id,steps,evidence});
const invoke=async(name,args,token=authorization)=>{
 const r=await mcpCall('prism_'+name,args,{authorization:token});
 assert.equal(r.status,200);assert.ok(!r.result?.isError);return r.sc;
};
const denied=async(name,args)=>{
 const r=await mcpCall('prism_'+name,args,{authorization:bobBearer});
 assert.equal(r.status,403);return [r.status,r.sc.error.message.split(':')[0]];
};
const inspected=await invoke('compile',{action:'inspect'}),digest=await invoke('compile',{action:'digest',contentText:'Machine ∆'});
observe('MJ-01',['compile.inspect','compile.digest'],[inspected.specVersion,inspected.admissionKernelVersion,inspected.runtimeTools,digest.blake3,digest.totalBytes]);
const witnesses=[];
for(const operations of [[valid],[]]){
 const d=await invoke('verify_testnet',{operations});
 witnesses.push([d.ruleTableKappa,d.plantedDefectsCaught,d.allPassed,d.userAdmissible,d.userContradictions.map(x=>x.code)]);
}
observe('MJ-02',['verify_testnet.valid','verify_testnet.empty'],witnesses);
const checks=[];
const storage={op:'put_agent_storage',payload:{agentUri:opSub,key:'test',value:'good',uri:opSub+'/storage/test'}};
for(const operations of [[valid],[{op:'upsert_concern',prism:'console-ui'}],[storage],[]]){
 const p=await invoke('reconcile_patch',{operations,summary:'Review patch'});
 const v=p.deltaVerdict;
 if(!operations.length){assert.equal(p.reconciled,false);assert.equal(p.patchAuthorized,false);checks.push([false,false,v?.admissible??null]);continue}
 checks.push([p.reconciled,p.patchAuthorized,v.admissible,v.headRevision,v.kernelSha256,v.contradictions.map(x=>x.code)]);
}
checks.push(await denied('reconcile_patch',{operations:[valid]}));
observe('MJ-03',['reconcile_patch.accept','reconcile_patch.invalid','reconcile_patch.personal','reconcile_patch.contributor'],checks);
const agentUri=opSub,read={action:'list',agentUri},inbox={action:'inbox',agentUri};
const pod=await invoke('agent_storage',read);
observe('MJ-04',['agent_storage.list','agent_storage.foreign'],[pod.kind,pod.uri,pod.entries,await denied('agent_storage',read)]);
const mutations=[];
for(const action of ['put','delete']){
 const r=await invoke('agent_storage',{agentUri,action,key:'test',...action==='put'?{value:'abc'}:{}});
 mutations.push([r.prepared,r.admissible,r.operation]);
}
observe('MJ-05',['agent_storage.put','agent_storage.delete'],mutations);
const messages=await invoke('agent_message',inbox);
assert.deepEqual(messages,await invoke('agent_message',read));
observe('MJ-06',['agent_message.inbox','agent_message.foreign'],[messages.kind,messages.uri,messages.messages,await denied('agent_message',inbox)]);
const sends=[];
for(const to of ['uor://bob','']){
 const r=await invoke('agent_message',{action:'send',agentUri,to,subject:'hello',body:{text:'ok'}});
 sends.push([r.admissible,r.operation]);
}
observe('MJ-07',['agent_message.send','agent_message.invalid'],sends);
const executions=[];
for(const event of ['bind','absent']){
 const r=await invoke('run_app',{prismModel:hdModel,state:0,event});
 executions.push([r.runtime,r.guestNetworkGrant,r.portableOpcodesOnly,r.wasmSha256,r.executionResult]);
}
observe('MJ-08',['run_app.bind','run_app.unknown'],executions);
const key=crypto.randomBytes(32).toString('base64url'),h={authorization,'x-uor-draft-key':key};
const expectedSource=bundle.manifest.sourceBlake3;
let generation=0;
const transport=async(portable)=>{
 const cold=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// cold '+(++generation));
 const k=await cold.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 return boot(cold,k.wasmBytes,k.assets,portable,bootKernel.publisherDirectory);
};
let call=await transport(false);
const draft=async(action,fields={},headers=h,code=null)=>{
 const result=await call({action,expectedSource,...fields},'prism_workspace_draft','tools/call',headers);
 const data=result.structuredContent;
 assert.equal(result.isError===true,!!code,action+' '+data?.code);
 if(code){assert.equal(data.code,code);assert.ok(!data.checkpoint&&!data.contentBase64);return data.code}
 return data;
};
const title='Agent console',delta={edits:[{op:'setTitle',value:title}]};
const preview=await draft('preview_revision',delta,{});
const bad=[];
for(const [extra,headers,code] of [[{},{},"AUTHENTICATION_REQUIRED"],[{}, {...h,'x-uor-draft-key':'x'},'INVALID_DRAFT_KEY'],
 [{expectedSource:preview.sourceBlake3},h,'STALE_WORKSPACE'],[{expectedCheckpoint:preview.sourceBlake3},h,'REVISION_CONFLICT'],
 [{visibility:'public'},h,'REVISION_REQUEST_INVALID']])bad.push(await draft('save_revision',{...delta,...extra},headers,code));
const before=capturedPosts.length;
assert.equal(before,0);
const saved=await draft('save_revision',{...delta,expectedCheckpoint:preview.checkpointBlake3});
const {reference}=saved;
for(const headers of [{...h,authorization:bobBearer},{...h,'x-uor-draft-key':crypto.randomBytes(32).toString('base64url')}])
 bad.push(await draft('open_revision',{reference},headers,'REVISION_UNAVAILABLE'));
call=await transport(false);
const opened=await draft('open_revision',{reference});
assert.deepEqual(opened.checkpoint,preview.checkpoint);
const child=await draft('save_revision',{reference,edits:[{op:'setTitle',value:'Second edit'}]});
const swapped=reference.split('@')[0]+'@'+child.reference.split('@')[1];
bad.push(await draft('open_revision',{reference:swapped},h,'REVISION_UNAVAILABLE'));
call=await transport(true);
const replay=await draft('open_revision',{reference:child.reference});
assert.deepEqual(replay.checkpoint.operations.slice(0,1),opened.checkpoint.operations);
const indices=[];
for(const {reference} of [saved,child]){
 const [draftId,recordUuid]=reference.split('@');
 const data=await call({action:'get_artifact',path:'/workspace/edit.json',draftId,recordUuid,chunkIndex:0},'prism_workspace_draft','tools/call',h);
 indices.push(data.structuredContent.rekorLogIndex);
}
const records=capturedPosts.map(post=>{
 const data=Buffer.from(Buffer.from(post.spec.content.envelope.payload,'base64').toString(),'base64');
 assert.ok(!data.includes(title)&&!data.includes('Second edit')&&!data.includes(key)&&!data.includes(authorization));
 return '3f28651b144fe93c'+sha256Hex(data);
});
observe('MJ-09',['preview_revision','save_revision','open_revision','save_revision.child','open_revision.portable'],
 {before,saved,child,indices,records,bad,opened:opened.checkpoint,replayed:replay.checkpoint});
call=await transport(false);
const receipt=await draft('build_revision',{reference});
const artifact=await draft('build_revision',{reference,view:'artifact',path:'/index.html',index:0});
const handoff=await draft('build_revision',{reference,view:'handoff',operations:[valid],summary:'Review patch'});
const part=Buffer.from(artifact.contentBase64,'base64');
assert.deepEqual(handoff.uploads,[]);
assert.deepEqual(handoff.finish.arguments.operations,[valid]);
assert.equal(capturedPosts.length,2);
observe('MJ-10',['build_revision.receipt','build_revision.artifact','build_revision.handoff'],
 {source:receipt.sourceBlake3,bundles:[receipt,artifact,handoff].map(r=>r.bundleBlake3),
  part:part.toString('base64'),index:artifact.index,artifact:artifact.artifactBlake3,
  visibility:handoff.finish.arguments.visibility,files:handoff.finish.arguments.artifactManifest.map(x=>x.path),
  writes:capturedPosts.length,ready:receipt.releaseReady});
const report={bundleSha256,scope:'Proposed ADR 30 subdivisions. Disposable credentials and simulated ledger. Storage and messaging mutations are prepared only.',observations:rows};
fs.writeFileSync('build/pipelines-report.json',JSON.stringify(report,null,2));
console.log('Agent pipelines checked with disposable identities, two encrypted writes and cold native and portable replay.');
// Recreate the four graphical choices in a single MCP request, under a separate
// disposable identity. All subsequent executions take only a pinned reference.
const edits=[{op:'setTitle',value:'Private console'},
 {op:'setProjection',service:'resource.label',path:['$firstText',4],value:'Untitled resource'},
 {op:'setProjection',service:'testnet.inventory',path:['$cases',0,'label'],value:'Rank 1 imperative content'},
 {op:'setTransition',prism:'prism-compiler',from:'Idle',event:'summon',value:'OfflineReady'}];
const machine=await draft('save_revision',{edits});
const run={reference:machine.reference,view:'run',prism:'prism-compiler',state:'Idle',event:'summon'};
const rejected=[];
for(const [fields,headers,code] of [
 [{},{},'AUTHENTICATION_REQUIRED'],[{}, {...h,authorization:bobBearer},'REVISION_UNAVAILABLE'],
 [{bundle:{}},h,'REVISION_REQUEST_INVALID'],[{checkpoint:{}},h,'REVISION_REQUEST_INVALID'],
 [{state:undefined},h,'REVISION_REQUEST_INVALID'],[{prism:42},h,'REVISION_REQUEST_INVALID'],
 [{event:''},h,'REVISION_REQUEST_INVALID'],[{expectedSource:machine.sourceBlake3},h,'REVISION_CONTENT_MISMATCH'],
 [{event:'not-a-command'},h,'UNKNOWN_EVENT'],[{prism:'prism-absent'},h,'UNKNOWN_PRISM'],
 [{state:'Absent'},h,'UNKNOWN_STATE'],[{event:'resume'},h,'TRANSITION_UNAVAILABLE']
])rejected.push(await draft('build_revision',{...run,...fields},headers,code));
const runs=[];
for(const portable of [false,true]){
 call=await transport(portable);
 const r=await draft('build_revision',run);
 assert.equal(r.transition.nextState,'OfflineReady');
 assert.ok(!JSON.stringify(r).includes(key)&&!JSON.stringify(r).includes(authorization));
 runs.push({engine:portable?'portable':'native',receipt:r});
}
assert.deepEqual(runs[0].receipt,runs[1].receipt);
const original=await call({action:'rebuild_workspace',context:{view:'run',prism:run.prism,state:run.state,event:run.event}});
assert.equal(original.structuredContent.nextState,'Active');
assert.equal(capturedPosts.length,3);
const evidence={bundleSha256,runs,rejected,machine,writes:capturedPosts.length-2,parent:original.structuredContent.nextState};
fs.writeFileSync('build/runner-report.json',JSON.stringify(evidence,null,2)+'\n');
console.log('An agent saved a four-edit revision. Both cold engines executed it by reference. Twelve invalid runs were refused.');
// Durable private flow changes are rebuilt for every request, without caching
// flow values or reusing a kernel from the last request.
call=await transport(false);
const prior=capturedPosts.length;
const policyEdits=[{op:'setFlowPolicy',field:'initialCredits',value:2}];
const stored=await draft('save_revision',{edits:policyEdits});
const policyReference=stored.reference,flowId='private-probe';
const savedPolicy=await draft('open_revision',{reference:policyReference});
assert.deepEqual(savedPolicy.checkpoint.operations,policyEdits);
const create={action:'create',flowId,steps:[{id:'a'},{id:'b'},{id:'c'}]};
const play=(flow,code,ref=policyReference,headers=h)=>draft('build_revision',{reference:ref,view:'flow',flow},headers,code);
const traces=[];
for(const portable of [false,true]){
 call=await transport(portable);
 const start=await play(create);
 assert.equal(start.flow.credits,2);
 call=await transport(!portable);
 const resumed=await play({action:'get',flowId,flowState:start.flow});
 assert.deepEqual(resumed,start);
 const step=await play({action:'advance',flowId,flowState:start.flow,event:{type:'dispatch_ready'}});
 assert.deepEqual(step.flow.dispatchedStepIds,['a','b']);
 traces.push({engine:portable?'portable':'native',start,resumed,step});
}
call=await transport(false);
const get={action:'get',flowId,flowState:traces[0].step.flow};
const mismatch='FLOW_REVISION_CHECKPOINT_MISMATCH';
const refusals=[];
for(const args of [
 [get,mismatch,reference],[{...get,flowId:'other'},mismatch],
 [{...get,flowState:{...get.flowState,credits:8}},mismatch],
 [create,'AUTHENTICATION_REQUIRED',policyReference,{}],
 [create,'REVISION_UNAVAILABLE',policyReference,{...h,authorization:bobBearer}],
 [{...create,steps:[{id:'a',requires:['a']}]},'FLOW_SEMANTIC_VALIDATION_FAILED'],
 [{...create,initialCredits:-1},'INVALID_FLOW_REQUEST'],[{...create,action:'invalid'},'INVALID_FLOW_REQUEST'],
 [{...get,event:{}},'INVALID_FLOW_REQUEST']
])refusals.push(await play(...args));
const writes=capturedPosts.length-prior;
assert.equal(writes,1);
const proof={bundleSha256,stored,checkpoint:savedPolicy.checkpoint,traces,refusals,writes};
assert.ok(!JSON.stringify(proof).includes(key)&&!JSON.stringify(proof).includes(authorization));
fs.writeFileSync('build/private-flow-report.json',JSON.stringify(proof,null,2)+'\n');
console.log('Both engines resumed a private flow across cold starts and rejected unrelated revisions.');
