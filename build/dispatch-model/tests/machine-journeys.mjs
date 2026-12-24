import {discoveryStep} from './publisher-capture.mjs';
// Replay every machine journey of the candidate through fresh MCP sessions.
// One worker process per journey and engine holds the candidate kernel. The
// parent is the MCP client: it derives the inventory through the protocol,
// sends JSON-RPC over the candidate's /mcp route and records each journey ID
// on its own. Fixture run only: disposable Ed25519 keys, in-memory ledger
// fixture, no network and no publisher claim. common-package.mjs also passes
// an isolated signed gateway session factory, keeping raw data in memory.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const sha=v=>createHash('sha256').update(v).digest('hex');
const origin='https://prism.uor.foundation';

if(process.argv[2]==='--worker'){
 // The session worker. It answers HTTP requests against a cold kernel and
 // keeps the ledger fixture, so a cold restart inside one journey still
 // finds the records that journey wrote.
 const [file,first]=process.argv.slice(3);
 const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
 const {capturedPosts}=await import('./fixtures.mjs');
 const fixtureFetch=globalThis.fetch;
 let outbound=0,kernel,host,engine,cold=0,directory=[],previous=null;
 globalThis.fetch=(...a)=>{outbound++;return fixtureFetch(...a)};
 const raw=fs.readFileSync(file),doc=JSON.parse(raw);
 async function start(next){
  if(!['native','portable'].includes(next))throw Error('Unsupported execution engine');
  host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// cold '+process.pid+'.'+(++cold));
  kernel=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
  kernel.compiled=next==='portable'?{parsed:host.parseWasmPortable(kernel.wasmBytes)}:{mod:await WebAssembly.compile(kernel.wasmBytes)};
  if(next==='native'?!kernel.compiled.mod||kernel.compiled.parsed:!kernel.compiled.parsed||kernel.compiled.mod)throw Error('Unexpected engine fallback');
  kernel.publisherDirectory=fixtureDirectory(...directory);
  engine=next;
 }
 process.on('message',async m=>{
  try{
   if(m.directory){directory=m.directory;await start(first);
    return process.send({id:m.id,ready:true,engine,pid:process.pid,cold,bundleSha256:sha(raw),kernelSha256:doc.manifest.sha256});}
   if(m.restart){await start(m.restart);return process.send({id:m.id,ready:true,engine,pid:process.pid,cold});}
   if(m.ledger)return process.send({id:m.id,posts:capturedPosts.map(post=>{
    const data=Buffer.from(Buffer.from(post.spec.content.envelope.payload,'base64').toString(),'base64');
    return {recordSha256:sha(data),leaks:m.ledger.filter(marker=>data.includes(marker)).length};
   })});
   if(m.replay)return process.send({...previous,id:m.id});
   const url=new URL(m.url);
   if(url.origin!==origin)throw Error('Wrong origin');
   const res=await host.runKernelRequest(kernel,null,new Request(url,{method:m.method,headers:m.headers,body:m.body}),url);
   previous={engine,cold,status:res.status,text:await res.text(),outbound,writes:capturedPosts.length};
   process.send({...previous,id:m.id});
  }catch(e){process.send({id:m.id,error:String(e?.message??e)})}
 });
}else if(process.argv[1]===fileURLToPath(import.meta.url))await runMachine();

export async function runMachine(signed,installed){
const origin=signed?.environment.origin??'https://prism.uor.foundation';
const flag=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1]};
const file=signed?'publisher-testnet.json':flag('--bundle')??'build/handoff-files-child.json';
const only=flag('--only')?.split(',')??null,engines=flag('--engine')?.split(',')??['native','portable'];
const withBrowser=!process.argv.includes('--mcp-only');
const bytes=signed?Buffer.from(installed):fs.readFileSync(file),bundleSha256=sha(bytes);
if(signed)assert.equal(bundleSha256,signed.imageSha256,'Machine bytes differ from verified package');
const bundle=JSON.parse(bytes);
const asset=path=>bundle.assets[path].bodyText;
const canon=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
// A run may be split into parts that the verifier joins. Parts of one run
// share --run and take disjoint request and session numbers from --base.
const part=flag('--part'),base=Number(flag('--base')??0);
const runId=flag('--run')??randomBytes(8).toString('hex');
assert.ok(/^[0-9a-f]{16}$/.test(runId)&&Number.isSafeInteger(base)&&base>=0);

// Disposable identities. Only public keys reach the worker's fixture directory.
function identity(subject,role){
 if(signed?.identity)return signed.identity(subject,role);
 const {publicKey,privateKey}=generateKeyPairSync('ed25519'),raw=publicKey.export({format:'jwk'}).x;
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:raw,...(signed?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return {subject,role,keySha256:sha(raw).slice(0,16),certificate:{subject,publicKey:{raw},...role==='maintainer'?{role}:{}},
  authorization:'Bearer '+msg+'.'+sign(null,Buffer.from(msg),privateKey).toString('base64url')};
}
const operatorUri='uor://afflom/agents/antigravity';
const subjects={anonymous:{subject:'anonymous',role:'anonymous'},operator:identity(operatorUri,'maintainer'),
 owner:identity('uor://afflom','maintainer'),foreign:identity('uor://bob','contributor')};
const directory=[subjects.operator,subjects.owner,subjects.foreign].map(s=>s.certificate);
const secrets=[subjects.operator,subjects.owner,subjects.foreign].map(s=>s.authorization);

// Every request of the run has its own number. A response that does not echo
// the number of the request just sent is refused as stale.
let seq=base,ordinal=base;
const self=fileURLToPath(import.meta.url);
function fixtureSession(engine){
 const child=fork(self,['--worker',file,engine],{execArgv:['--max-old-space-size=1900'],stdio:['ignore','ignore','pipe','ipc'],env:{}});
 let log='',wire=0,stopped=null;
 const pending=new Map();
 child.stderr.on('data',v=>{log=(log+v).slice(-1500)});
 child.on('exit',code=>{stopped='Worker exit '+code+' '+log;for(const p of pending.values())p.reject(Error(stopped));pending.clear()});
 child.on('message',m=>{const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(m.error)):p.resolve(m)});
 const ask=message=>new Promise((resolve,reject)=>{
  if(stopped)return reject(Error(stopped));
  const id=++wire;pending.set(id,{resolve,reject});child.send({...message,id});
 });
 return {ask,close:()=>child.kill()};
}
async function open(engine){
 const {ask,close}=signed?await signed.open(engine):fixtureSession(engine);
 const ready=await ask({directory});
 assert.equal(ready.bundleSha256,bundleSha256,'Worker read other bytes');
 assert.equal(ready.engine,engine);
 const s={engine,calls:[],used:new Set(),session:{ordinal:++ordinal,pid:ready.pid,engine,kernelSha256:signed?bundle.manifest.sha256:ready.kernelSha256,restarts:[]},last:null,
  async http(kind,method,path,headers={},body,as='anonymous',replay=false){
   const r=await ask({url:origin+path,method,headers,body,replay});
   assert.equal(r.engine,s.engine,'Execution engine mismatch');
   s.last=r;s.used.add(as);
   return r;
  },
  async rpc(method,params,{as='anonymous',headers={},http=200,notify=false,replay=false}={}){
   const id=++seq,request={jsonrpc:'2.0',...notify?{}:{id},method,params};
   const auth=subjects[as].authorization;
   const r=await s.http('rpc','POST','/mcp',{'content-type':'application/json',accept:'application/json, text/event-stream',
    ...s.version?{'mcp-protocol-version':s.version}:{},...auth?{authorization:auth}:{},...headers},JSON.stringify(request),as,replay);
   const body=r.text?JSON.parse(r.text):null;
   const call={...r.trace,seq:id,kind:'rpc',method,...method==='tools/call'?{tool:params.name}:{},as,http:r.status,
    error:Boolean(body?.result?.isError||body?.error),echo:notify?null:body?.id??null};
   s.calls.push(call);
   if(!notify&&body?.id!==id)throw Error('Stale response: request '+id+' answered as '+body?.id);
   if(http!==null)assert.equal(r.status,http,method+' '+(params?.name??'')+' '+r.status+' '+r.text.slice(0,300));
   return body;
  },
  async t(name,args={},opts={}){
   const body=await s.rpc('tools/call',{name:name.startsWith('_')?'prism'+name:name,arguments:args},opts);
   return body.result?.structuredContent??body.error??body.result;
  },
  async get(path,headers={}){
   const r=await s.http('get','GET',path,headers);
   s.calls.push({...r.trace,seq:++seq,kind:'get',method:'GET '+path,as:'anonymous',http:r.status,error:r.status>=400,echo:null});
   return r;
  },
  async handshake(){
   s.version=undefined;
   const body=await s.rpc('initialize',{protocolVersion:manifest?.initialize.protocolVersion??'2025-11-25',capabilities:{},clientInfo:{name:'machine-journeys',version:'1.0.0'}});
   s.version=body.result.protocolVersion;
   await s.rpc('notifications/initialized',{},{notify:true,http:202});
   return body.result;
  },
  async restart(next=s.engine){
   const r=await ask({restart:next});
   s.engine=next;s.session.restarts.push({engine:next,cold:r.cold});
   await s.handshake();
  },
  ledger:()=>ask({ledger:[...secrets,...s.markers??[]]}),
  close
 };
 const hello=await s.handshake();
 Object.assign(s.session,{protocolVersion:hello.protocolVersion,server:hello.serverInfo});
 return s;
}

// The expected inventory, read through the published protocol in a session of
// its own: the operating context resource, the user-interface model and the
// manifest the server publishes.
let manifest=null;
const inventorySession=await open('native');
let contracts,inventory;
try{
 const s=inventorySession;
 manifest=JSON.parse((await s.get('/mcp-manifest.json')).text);
 const context=await s.t('resolve_resource',{uri:'uor://uor/context/agent-operating-context'});
 const ui=JSON.parse((await s.get('/artifacts/console-ui-model.json')).text);
 const shared=ui.userJourneys.filter(j=>manifest.machineJourneys.includes(j.id));
 contracts=[...context.workspaceGraph.machineContracts.map(({id,steps,adr,assignment})=>({id,steps,adr,assignment,source:'workspaceGraph.machineContracts'})),
  ...shared.map(({id,steps,execution})=>({id,steps,execution,source:'userJourneys'}))].sort((a,b)=>a.id<b.id?-1:1);
 assert.equal(new Set(contracts.map(c=>c.id)).size,contracts.length,'Duplicate journey ID in the published inventory');
 assert.deepEqual(contracts.map(c=>c.id),manifest.machineJourneys.toSorted(),'Published inventories disagree');
 inventory={session:s.session,calls:s.calls,manifest:manifest.machineJourneys,contracts};
}finally{inventorySession.close()}

// Driver inputs taken from the candidate.
const uiModel=JSON.parse(asset('/artifacts/console-ui-model.json'));
const model=uiModel.builtInPrisms.find(p=>p.prism==='prism-testnet');
const edited=structuredClone(model);edited.facets.uml.transitions[0].to='OfflineReady';
const malformed=structuredClone(model);delete malformed.facets.machineStakeholder;
const expectedSource=bundle.manifest.sourceBlake3;
const titleEdit={expectedSource,edits:[{op:'setTitle',value:'Independent Testnet'}]};
const routeEdit={expectedSource,edits:[{op:'setRoute',control:'home-open-explorer-btn',value:'testnet'}]};
const long='x'.repeat(1023)+'🧭Ω',accept='image/svg+xml',indexPath='/index.html';
const valid={op:'upsert_concern',prism:'console-ui',payload:{id:'journey',summary:'In-Prism machine journey',pattern:'pat.in-prism-agent-pipelines-and-pods'}};
const contextUri='uor://uor/context/agent-operating-context';
const personal={prism:'hyperdimensional-observation',title:'Hyperdimensional Observation',uri:'uor://afflom/prisms/hyperdimensional-observation',
 operator:'uor://afflom/prisms/hyperdimensional-observation/operator',version:'0.2.0',visibility:'private',facets:{
  humanStakeholder:{goal:'Observe high-dimensional concept spaces'},machineStakeholder:{goal:'Deterministic portable WASM state machine'},
  concerns:[{id:'hdc-fidelity',title:'Maintain superposition fidelity'}],threats:[{id:'cross-ns',control:'Private E2EE namespace isolation'}],
  opl:{objects:['Vector'],processes:['Bind'],links:[{from:'Bind',to:'Vector',label:'produces'}]},
  uml:{initialState:'Unbound',states:['Unbound','Bound'],transitions:[{from:'Unbound',to:'Bound',event:'bind'}]},
  authorization:{policy:'Private owner custody + E2EE draft key'},
  aesthetics:{tokenSet:'w3c.dtcg-1.0',lightCanvas:'oklch(0.972 0.007 84)',darkCanvas:'oklch(0.135 0.010 258)'},
  desiredState:{version:'0.2.0',inSpec:true},health:{invariant:'orphans == 0'},
  api:{transport:'https://prism.uor.foundation/mcp',uri:'uor://afflom/prisms/hyperdimensional-observation'},
  standardsProfile:{implementationLevel:'full',conformanceStatus:'verified',catalogArtifact:'/artifacts/standards-catalog.json',
   standards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0'],referencedStandards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0']}}};
const op={as:'operator'};
const codes=r=>r.contradictions?.map(c=>c.code)??null;
const block=r=>[r.totalBytes,r.chunks.map(c=>[c.index,c.offset,c.bytes,c.blake3,c.tagSha256])];
const saved=r=>({sourceBlake3:r.sourceBlake3,checkpointBlake3:r.checkpointBlake3,parentRevision:r.parentRevision,baseSource:r.baseSource,
 stored:r.stored,sealed:r.sealed,durable:r.durable,releaseReady:r.releaseReady,operationCount:r.operationCount,rekorLogIndex:r.rekorLogIndex});

// A private draft request. A refusal returns only its code.
async function draft(s,action,fields,opts,refusal=false){
 const body=await s.rpc('tools/call',{name:'prism_workspace_draft',arguments:{action,expectedSource,...fields}},opts);
 const data=body.result.structuredContent;
 assert.equal(body.result.isError===true,refusal,action+' '+data?.code);
 if(!refusal)return data;
 assert.ok(!data.checkpoint&&!data.contentBase64,'A refusal carried content');
 return data.code;
}
const denied=async(s,name,args)=>{
 const body=await s.rpc('tools/call',{name:'prism_'+name,arguments:args},{as:'foreign',http:403});
 return [403,body.error.message.split(':')[0]];
};

let page=null,target=null;
async function fromPage(s,as,data){
 target=s;
 const auth=subjects[as].authorization;
 const r=await page.evaluate(async({headers,data})=>{
  const res=await fetch('/graphql',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
  return {status:res.status,body:await res.json()};
 },{headers:auth?{authorization:auth}:{},data});
 s.calls.push({...s.last.trace,seq:++seq,kind:'browser',method:'POST /graphql',as,http:r.status,error:Boolean(r.body?.error||r.body?.errors),echo:null});
 return r;
}
const graphql=async(s,as,data,http=200)=>{
 const body=await s.rpc('tools/call',{name:'execute_graphql',arguments:data},{as,http});
 return body.result?.structuredContent??{error:body.error};
};

async function perform(step,s,st,contract){
 let r;
 const rebuild=(view,rest={})=>s.t('_compile',{action:'rebuild_workspace',context:{view,...rest}});
 const verify=async o=>{r=await s.t('_flow_verify',o);return [r.verified,codes(r)]};
 const run=a=>s.t('_flow_run',{flowId:'mcp-review',...a});
 const compile=(action,contentText)=>s.t('_compile',{action,contentText,maxChunkBytes:1024});
 const refused=async steps=>{r=await run({action:'create',steps});return [r.refused,r.code,codes(r)]};
 const policy=async value=>{r=await rebuild('edit',{expectedSource,edits:[{op:'setFlowPolicy',field:'initialCredits',value}]});return r.code??r.checkpoint.operations[0].value};
 const media=async contentText=>{r=await s.t('_verify_emission',{receipt:st.surface.emissionReceipt,contentText});return [r.verified,r.outputBlake3??null]};
 const role=async(path,text)=>{r=await s.t('_assemble_bundle',{artifacts:[{path,contentText:text}]});return [r.assembled,codes(r)]};
 const closure=async stagedArtifacts=>{r=await s.t('_verify_countersign_closure',{candidateUuid:'absent',stagedArtifacts});return [r.verified,r.candidateBound,r.allClosed]};
 const list=async(method,key,as='anonymous')=>(await s.rpc(method,{},{as})).result[key];
 switch(step){
 // MJ-01 to MJ-10: an authenticated agent, with a second identity for refusals.
 case 'compile.inspect':r=await s.t('_compile',{action:'inspect'},op);return [r.specVersion,r.admissionKernelVersion,r.runtimeTools];
 case 'compile.digest':r=await s.t('_compile',{action:'digest',contentText:'Machine ∆'},op);return [r.blake3,r.totalBytes];
 case 'verify_testnet.valid':case 'verify_testnet.empty':
  r=await s.t('_verify_testnet',{operations:step.endsWith('valid')?[valid]:[]},op);
  return [r.ruleTableKappa,r.plantedDefectsCaught,r.allPassed,r.userAdmissible,r.userContradictions.map(x=>x.code)];
 case 'reconcile_patch.accept':case 'reconcile_patch.invalid':case 'reconcile_patch.personal':{
  const operations=[step.endsWith('accept')?valid:step.endsWith('invalid')?{op:'upsert_concern',prism:'console-ui'}:
   {op:'put_agent_storage',payload:{agentUri:operatorUri,key:'test',value:'good',uri:operatorUri+'/storage/test'}}];
  r=await s.t('_reconcile_patch',{operations,summary:'Review patch'},op);
  const v=r.deltaVerdict;return [r.reconciled,r.patchAuthorized,v.admissible,v.headRevision,v.kernelSha256,v.contradictions.map(x=>x.code)];}
 case 'reconcile_patch.contributor':return denied(s,'reconcile_patch',{operations:[valid]});
 case 'agent_storage.list':r=await s.t('_agent_storage',{action:'list',agentUri:operatorUri},op);return [r.kind,r.uri,r.entries];
 case 'agent_storage.foreign':return denied(s,'agent_storage',{action:'list',agentUri:operatorUri});
 case 'agent_storage.put':case 'agent_storage.delete':{
  const action=step.split('.')[1];
  r=await s.t('_agent_storage',{agentUri:operatorUri,action,key:'test',...action==='put'?{value:'abc'}:{}},op);
  return [r.prepared,r.admissible,r.operation];}
 case 'agent_message.inbox':r=await s.t('_agent_message',{action:'inbox',agentUri:operatorUri},op);return [r.kind,r.uri,r.messages];
 case 'agent_message.foreign':return denied(s,'agent_message',{action:'inbox',agentUri:operatorUri});
 case 'agent_message.send':case 'agent_message.invalid':
  r=await s.t('_agent_message',{action:'send',agentUri:operatorUri,to:step.endsWith('send')?'uor://bob':'',subject:'hello',body:{text:'ok'}},op);
  return [r.admissible,r.operation];
 case 'run_app.bind':case 'run_app.unknown':
  r=await s.t('_run_app',{prismModel:personal,state:0,event:step.endsWith('bind')?'bind':'absent'},op);
  return [r.runtime,r.guestNetworkGrant,r.portableOpcodesOnly,r.wasmSha256,r.executionResult];
 case 'preview_revision':
  st.key=randomBytes(32).toString('base64url');st.h={'x-uor-draft-key':st.key};
  st.delta={edits:[{op:'setTitle',value:'Agent console'}]};
  s.markers=['Agent console','Second edit',st.key];
  st.preview=await draft(s,'preview_revision',st.delta,{});
  return {sourceBlake3:st.preview.sourceBlake3,checkpointBlake3:st.preview.checkpointBlake3,checkpoint:st.preview.checkpoint};
 case 'save_revision':{
  const refusals=[];
  for(const [extra,opts] of [[{},{}],[{},{...op,headers:{'x-uor-draft-key':'x'}}],[{expectedSource:st.preview.sourceBlake3},{...op,headers:st.h}],
   [{expectedCheckpoint:st.preview.sourceBlake3},{...op,headers:st.h}],[{visibility:'public'},{...op,headers:st.h}]])
   refusals.push(await draft(s,'save_revision',{...st.delta,...extra},opts,true));
  assert.equal(s.last.writes,0,'A refused save wrote to the ledger');
  st.saved=await draft(s,'save_revision',{...st.delta,expectedCheckpoint:st.preview.checkpointBlake3},{...op,headers:st.h});
  return {refusals,saved:saved(st.saved)};}
 case 'open_revision':{
  const {reference}=st.saved,refusals=[];
  for(const opts of [{as:'foreign',headers:st.h},{...op,headers:{'x-uor-draft-key':randomBytes(32).toString('base64url')}}])
   refusals.push(await draft(s,'open_revision',{reference},opts,true));
  await s.restart();
  st.opened=await draft(s,'open_revision',{reference},{...op,headers:st.h});
  return {refusals,checkpoint:st.opened.checkpoint};}
 case 'save_revision.child':{
  const {reference}=st.saved;
  st.child=await draft(s,'save_revision',{reference,edits:[{op:'setTitle',value:'Second edit'}]},{...op,headers:st.h});
  const swapped=reference.split('@')[0]+'@'+st.child.reference.split('@')[1];
  return {child:saved(st.child),refusals:[await draft(s,'open_revision',{reference:swapped},{...op,headers:st.h},true)]};}
 case 'open_revision.portable':
  await s.restart('portable');
  return {engine:s.engine,checkpoint:(await draft(s,'open_revision',{reference:st.child.reference},{...op,headers:st.h})).checkpoint};
 case 'build_revision.receipt':{
  st.key=randomBytes(32).toString('base64url');st.h={'x-uor-draft-key':st.key};s.markers=['Agent console',st.key];
  st.saved=await draft(s,'save_revision',{edits:[{op:'setTitle',value:'Agent console'}]},{...op,headers:st.h});
  await s.restart();
  r=await draft(s,'build_revision',{reference:st.saved.reference},{...op,headers:st.h});
  return [r.sourceBlake3,r.bundleBlake3,r.releaseReady];}
 case 'build_revision.artifact':
  r=await draft(s,'build_revision',{reference:st.saved.reference,view:'artifact',path:indexPath,index:0},{...op,headers:st.h});
  return [r.bundleBlake3,r.index,r.artifactBlake3,r.contentBase64];
 case 'build_revision.handoff':
  r=await draft(s,'build_revision',{reference:st.saved.reference,view:'handoff',operations:[valid],summary:'Review patch'},{...op,headers:st.h});
  return [r.bundleBlake3,r.uploads,r.finish.arguments.visibility,r.finish.arguments.artifactManifest.map(x=>x.path),r.finish.arguments.operations];
 // MJ-15 to MJ-18: the protocol itself.
 case 'initialize.supported':case 'initialize.unknown':{
  const versions={};
  for(const protocolVersion of step.endsWith('unknown')?['0000-00-00']:['2024-11-05','2025-06-18','2025-11-25']){
   r=(await s.rpc('initialize',{protocolVersion,capabilities:{},clientInfo:{name:'machine-journeys',version:'1.0.0'}})).result;
   versions[protocolVersion]=[r.protocolVersion,r.serverInfo];
  }
  return versions;}
 case 'tools.schemas':
  st.tools=await list('tools/list','tools',op.as);
  for(const tool of st.tools)assert.ok(tool.inputSchema?.type==='object'&&tool.inputSchema.properties,tool.name);
  return st.tools.map(t=>[t.name,sha(canon(t.inputSchema))]);
 case 'operations.items':{
  const rows=st.tools.filter(t=>t.inputSchema.properties.operations).map(t=>[t.name,t.inputSchema.properties.operations.type,t.inputSchema.properties.operations.items?.type]);
  r=await s.rpc('tools/call',{name:'prism_verify_testnet',arguments:{operations:['invalid']}});
  return {rows,malformed:[Boolean(r.result?.isError||r.error),r.result?.structuredContent?.allPassed??null,r.result?.structuredContent?.userAdmissible??null]};}
 case 'tools.list':return {anonymous:(await list('tools/list','tools')).map(t=>t.name),operator:(await list('tools/list','tools','operator')).map(t=>t.name)};
 case 'prompts.list':{
  const rows=[];
  for(const p of await list('prompts/list','prompts')){
   r=(await s.rpc('prompts/get',{name:p.name,arguments:Object.fromEntries((p.arguments??[]).map(a=>[a.name,'adr-0042-mcp-protocol-schema-and-fast-path-closure']))})).result;
   rows.push([p.name,r.messages.length,sha(canon(r.messages))]);
  }
  r=await s.rpc('prompts/get',{name:'absent-prompt'},{http:null});
  return {rows,absent:[s.last.status,r.error?.code??null]};}
 case 'resources.list':st.resources=(await list('resources/list','resources')).map(x=>x.uri);return st.resources;
 case 'templates.list':{
  const templates=(await list('resources/templates/list','resourceTemplates')).map(x=>x.uriTemplate);
  const uri='uor://uor/adrs/adr-0042-mcp-protocol-schema-and-fast-path-closure';
  r=(await s.rpc('resources/read',{uri})).result;
  return {templates,instance:[r.contents[0].uri,sha(r.contents[0].text)]};}
 case 'resources.read':{
  const rows=[];
  for(const uri of st.resources){
   r=await s.rpc('resources/read',{uri},{http:null});
   if(r.error){rows.push([uri,s.last.status,r.error.code]);continue}
   assert.equal(r.result.contents.length,1);assert.equal(r.result.contents[0].uri,uri);
   rows.push([uri,s.last.status,sha(r.result.contents[0].text)]);
  }
  r=await s.rpc('resources/read',{uri:'uor://uor/absent'},{http:null});
  const absent=[s.last.status,r.error?.code??null];
  return {rows,tool:sha(canon(await s.t('resolve_resource',{uri:contextUri}))),absent};}
 case 'mcp.get':return (await s.get('/mcp',{accept:'text/event-stream'})).status;
 case 'notifications.initialized':await s.rpc('notifications/initialized',{},{notify:true,http:202});return [s.last.status,s.last.text];
 case 'discovery.local':
  for(const method of ['tools/list','prompts/list','resources/list','resources/templates/list'])await s.rpc(method,{});
  return s.last.outbound;
 // MJ-11 to MJ-14 and MJ-19 to MJ-49: public requests without an identity.
 case 'identity.public':return s.t('who_am_i');
 case 'storage.denied':return (await s.t('_agent_storage',{action:'list'},{http:401})).code;
 case 'messages.denied':return (await s.t('_agent_message',{action:'list'},{http:401})).code;
 case 'workspace.head':case 'namespace.head':
  r=await s.t(step==='workspace.head'?'get_workspace':'resolve_namespace');return [r.uri,r.revision,r.components];
 case 'context.counts':r=await s.t('_compile',{action:'project_context'});return [r.prismCount,r.toolCount,r.standardCount];
 case 'containers.list':return (await s.t('list_containers')).containers.map(p=>p.prism);
 case 'release.list':r=await s.t('list_release_proposals');return [r.revision,r.version];
 case 'causal.absent':r=await s.t('_verify_causal_state',{proposalUuid:'absent'});return [r.proposalUuid,r.found,r.confirmed,r.revision];
 case 'oauth.metadata':case 'oauth.documents':
   return discoveryStep(step,()=>s.t('_compile',{action:'project_oauth'}),async path=>JSON.parse((await s.get(path)).text),!!signed);
 case 'keys.project':return (await s.t('_compile',{action:'project_oauth'})).jwks;
 case 'keys.fetch':{
  const namespace=JSON.parse((await s.get('/.well-known/jwks.json')).text);
  return signed?{namespace,issuer:JSON.parse((await s.get('/oauth/identity/jwks.json')).text)}:namespace;}
 case 'grant.empty':return (await s.t('_issue_capability_grant',{resources:[],issuerPublicKeyRaw:'test'})).error;
 case 'grant.private':return (await s.t('_workspace_draft',{action:'get_artifact',draftId:'private',path:'/workspace/edit.json'},{http:401})).code;
 case 'revision.badReference':return (await s.t('_workspace_draft',{action:'open_revision',expectedSource,reference:'wrong'})).code;
 case 'revision.noCredentials':return (await s.t('_workspace_draft',{action:'open_revision',expectedSource,reference:'edit-'+expectedSource.slice(7)+'@'+'a'.repeat(80)})).code;
 case 'compiler.inspect':r=await s.t('_compile',{action:'inspect'});return [r.compiled,r.specVersion,r.admissionKernelVersion,r.runtimeTools];
 case 'compiler.graph':r=await rebuild('graph');return [r.sourceBlake3,r.graph.nodes.map(n=>n.id),r.releaseReady];
 case 'model.validate':case 'model.bare':case 'model.invalid':
  r=await s.t('_model_graph',{action:'validate_completeness',...step==='model.bare'?{prism:model.prism}:{prismModel:step==='model.validate'?model:malformed}});
  return [r.ok,r.templateGenerated,r.facetBitmask,codes(r)];
 case 'model.delta':r=await s.t('_model_graph',{action:'to_graph_delta',prismModel:model});return r.graphDeltaOperations.map(o=>[o.op,o.uri,Object.keys(o.facets).sort()]);
 case 'machine.compile':r=await s.t('_compile',{action:'compile_wasm',prismModel:model});return [r.modelKappa,r.sha256,sha(Buffer.from(r.wasmBase64,'base64'))];
 case 'machine.execute':case 'machine.fork':case 'machine.compare':
  r=await s.t('_run_app',{prismModel:step==='machine.fork'?edited:model,state:0,event:'summon'});
  return [r.modelKappa,r.wasmSha256,r.executionResult.nextStateName,r.guestNetworkGrant];
 case 'media.html':r=await s.t('_render_media',{prismModel:model,accept:'text/html; charset=utf-8'});return [r.status,r.bodyText.slice(0,15),r.bodyText.includes(model.title)];
 case 'media.unsupported':r=await s.t('_render_media',{prismModel:model,accept:'application/x-unknown'});return [r.status,r.refused,r.code];
 case 'surface.svg':st.surface=await s.t('_emit_surface',{prismModel:model,accept});return [st.surface.status,st.surface.mediaType,st.surface.bodyText,st.surface.emissionReceipt];
 case 'surface.verify':return media(st.surface.bodyText);
 case 'surface.tamper':return media(st.surface.bodyText+'!');
 case 'preview.media':case 'preview.shell':
  r=await s.t('_preview_candidate',{prismModel:model,requests:[step==='preview.media'?{path:'/surface',accept}:{path:'/manager-app.js',accept:'text/javascript; charset=utf-8'}]});
  return [r.previewed,r.results[0].status,r.results[0].code??null];
 case 'artifact.first':case 'artifact.next':
  r=await s.t('_inspect_artifact',{path:indexPath,offset:step==='artifact.first'?0:12,limit:12});return [r.offset,r.returnedBytes,r.content,r.blake3];
 case 'artifact.absent':return (await s.t('_inspect_artifact',{path:'/missing.json'})).error;
 case 'digest.unicode':return block(await compile('digest','Prism Ω'));
 case 'partition.unicode':return block(await compile('chunk_plan','Prism Ω'));
 case 'chunk.split':return block(await compile('chunk',long));
 case 'chunk.stage':r=await s.t('_encode_uorc_stage',{path:'/sample.txt',contentType:'text/plain',contentText:long,maxChunkBytes:1024});
  return [r.totalBytes,r.chunks?.map(c=>[c.chunkIndex,c.rawBytes,c.blake3,c.tagSha256])];
 case 'bundle.invalid':return role(indexPath,'Prism');
 case 'bundle.role':return role('/manager-app.js',asset('/sw.js'));
 case 'closure.absent':return closure([]);
 case 'closure.claim':return closure([{artifactUuid:'absent',path:indexPath}]);
 case 'rules.accept':case 'rules.reject':
  r=await s.t('_compile',{action:'eval_rule',ruleExpr:{op:'eq',path:'allowed',value:true},context:{allowed:step==='rules.accept'}});return [r.compiled,r.admissible];
 case 'admission.empty':case 'release.empty':
  r=await s.t(step==='admission.empty'?'_mutate':'_prepare_release_delta',{operations:[]});return [r.admissible??r.prepared,codes(r),Object.hasOwn(r,'paeBase64')];
 case 'flow.create':st.flow=await run({action:'create',steps:[{id:'one'},{id:'two'}]});return st.flow;
 case 'flow.inspect':r=await run({action:'get',flowState:st.flow});assert.deepEqual(r,st.flow);return [r.flowId,r.state,r.checkpointKappa];
 case 'flow.seal':return verify({flowRun:st.flow});
 case 'flow.noInput':return verify({});
 case 'flow.unsealed':return verify({flowRun:{}});
 case 'flow.malformed':return verify({flowRun:'wrong'});
 case 'flow.self':return refused([{id:'a',requires:['a']}]);
 case 'flow.dangling':return refused([{id:'a',requires:['b']}]);
 case 'flow.cycle':return refused([{id:'a',requires:['b']},{id:'b',requires:['a']}]);
 case 'flow.queue':st.queued=await run({action:'create',steps:[{id:'one'},{id:'two'}],initialCredits:1});return [st.queued.credits,st.queued.totalSteps];
 case 'flow.dispatch':st.dispatched=await run({action:'advance',flowState:st.queued,event:{type:'dispatch_ready'}});return [st.dispatched.credits,st.dispatched.dispatchedStepIds];
 case 'flow.altered':return (await run({action:'get',flowState:{...st.dispatched,credits:77}})).code;
 case 'transition.run':r=await rebuild('run',{prism:model.prism,state:'Idle',event:'summon'});return [r.nextState,r.executedBy];
 case 'transition.suite':r=await rebuild('testnet');return [r.total,r.failed,r.cases.find(c=>c.prism===model.prism&&c.state==='Idle'&&c.event==='summon')];
 case 'edit.preview':return (await s.t('_workspace_draft',{action:'preview_revision',...titleEdit})).checkpointBlake3;
 case 'edit.direct':r=await rebuild('edit',titleEdit);return [r.checkpointBlake3,r.checkpoint];
 case 'edit.stale':return (await rebuild('edit',{...titleEdit,expectedSource:'stale'})).code;
 case 'edit.route':r=await rebuild('edit',routeEdit);return [r.sourceBlake3,r.checkpointBlake3,r.checkpoint];
 case 'edit.handoff':
  r=await rebuild('handoff',{...routeEdit,summary:'Review route',operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review',summary:'Route edit',pattern:'pat.independent-verifier-evidence-closure'}}]});
  return [r.sourceBlake3,r.checkpointBlake3,r.releaseReady,r.uploadCount,r.uploads?.length,r.finish?.arguments?.visibility,r.finish?.arguments?.candidateRevision];
 case 'projection.unknown':case 'projection.denied':
  return (await rebuild('edit',{expectedSource,edits:[{op:'setProjection',service:step==='projection.unknown'?'missing':'http.json',value:{$context:'session'}}]})).code;
 case 'policy.minimum':return policy(1);
 case 'policy.zero':return policy(0);
 case 'policy.excess':return policy(129);
 case 'standards.verify':r=await s.t('_verify_standards',{});return [r.allPassed,codes(r)];
 case 'standards.inventory':r=await s.t('_compile',{action:'project_context'});return [r.standardCount,r.ranks,r.closureGates];
 case 'rebuild.receipt':r=await rebuild('receipt');return [r.kernel.sha256,r.bundleBlake3,r.releaseReady];
 case 'rebuild.component':r=await rebuild('component');return [sha(Buffer.from(r.componentBase64,'base64')),r.bundleBlake3,r.releaseReady];
 // MJ-38: the journey the browser and the machine inventories share.
 case '/graphql':st.query={query:'{ workspace { version revision } }',variables:{}};st.http=await fromPage(s,'anonymous',st.query);return st.http.body;
 case 'execute_graphql':return graphql(s,'anonymous',st.query);
 case 'prism_flow_run':{
  const {flowId,chain,waitMs}=contract.execution;
  const steps=chain.map((id,i)=>i?{id,requires:[chain[i-1]]}:{id});
  const created=await s.t('_flow_run',{action:'create',flowId,steps});
  const sent=await s.t('_flow_run',{action:'advance',flowId,flowState:created,event:{type:'dispatch_ready'}});
  const start=performance.now();
  await sleep(waitMs);
  await s.restart();
  const restored=await s.t('_flow_run',{action:'get',flowId,flowState:sent});
  st.elapsedMs=Math.floor(performance.now()-start);
  const tamper=(await s.t('_flow_run',{action:'get',flowId,flowState:{...sent,credits:sent.credits+1}})).code;
  return {sent,restored,tamper,waited:st.elapsedMs>=waitMs};}
 default:throw Error('No driver for step '+step);
 }
}

const run=only?contracts.filter(c=>only.includes(c.id)):contracts;
const observations=[],comparisons=[];
let browser=null,browserVersion=null;
if(withBrowser){
 const {chromium}=await import('playwright');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 browserVersion=browser.version();
 page=await browser.newPage({serviceWorkers:'block'});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>machine-journeys</title>'});
  if(url.pathname!=='/graphql'||req.method()!=='POST'||!target)return route.abort();
  const r=await target.http('browser','POST','/graphql',req.headers(),req.postData());
  return route.fulfill({status:r.status,contentType:'application/json',body:r.text});
 });
 await page.goto(origin);
}
try{
 for(const engine of engines)for(const contract of run){
  if(contract.id==='MJ-38'&&!withBrowser)continue;
  const s=await open(engine),st={},started=performance.now();
  try{
   const evidence=[];
   for(const step of contract.steps){
    const from=s.calls.length;
    if(process.env.PRISM_TRACE)console.log(engine,contract.id,step);
    const value=await perform(step,s,st,contract);
    assert.notEqual(value,undefined,step);
    evidence.push({step,calls:s.calls.slice(from),value:JSON.parse(JSON.stringify(value))});
   }
   const posts=(await s.ledger()).posts;
   assert.ok(posts.every(p=>p.leaks===0),'A ledger record holds a title, key or bearer in the clear');
   const row={id:contract.id,engine,runId,bundleSha256,subjects:[...new Set(evidence.flatMap(e=>e.calls.map(x=>subjects[x.as].subject)))].sort(),session:s.session,
    handshake:s.calls.filter(c=>!evidence.some(e=>e.calls.includes(c))),steps:contract.steps,evidence,
    effects:{...(signed?{logIndices:posts.map(p=>p.logIndex)}:{}),ledgerWrites:posts.length,records:posts.map(p=>p.recordSha256),outbound:s.last.outbound},
    outcomeSha256:sha(canon(evidence.map(e=>[e.step,e.value]))),ms:Math.round(performance.now()-started)};
   if(st.elapsedMs)row.elapsedMs=st.elapsedMs;
   observations.push(row);
   console.log(engine,contract.id,'ok',row.ms,'ms',row.outcomeSha256.slice(0,12));
  }finally{s.close()}
 }
 // Shared actions: the same GraphQL document sent by a Chromium page to
 // /graphql and by the MCP client to execute_graphql, and the MCP tool for
 // the same action where one exists.
 if(withBrowser&&(!only||process.argv.includes('--shared'))){
  const actions=[
   {action:'identity',data:{query:'{ whoAmI }',variables:{}},tool:['who_am_i',{}],field:'whoAmI'},
   {action:'workspace',data:{query:'{ workspace { version revision } }',variables:{}}},
   {action:'resource',data:{query:'query($u:String!){resolveResource(uri:$u)}',variables:{u:contextUri}},tool:['resolve_resource',{uri:contextUri}],field:'resolveResource'},
   {action:'account',data:{query:'{ userAccount }',variables:{}}},
   {action:'admission',data:{query:'query($o:JSON!){evaluateGraphDelta(operations:$o)}',variables:{o:[valid]}}},
   {action:'flow.create',data:{query:'mutation($flowId:String!,$steps:JSON!,$initialCredits:Int){createFlowRun(flowId:$flowId,steps:$steps,initialCredits:$initialCredits)}',
    variables:{flowId:'shared-action',steps:[{id:'first'},{id:'last',requires:['first']}],initialCredits:2}},
    tool:['prism_flow_run',{action:'create',flowId:'shared-action',steps:[{id:'first'},{id:'last',requires:['first']}],initialCredits:2}],field:'createFlowRun'}
  ];
  for(const engine of engines){
   const s=await open(engine);
   try{
    for(const as of ['anonymous','operator','foreign'])for(const {action,data,tool,field} of actions){
     const from=s.calls.length;
     const web=await fromPage(s,as,data);
     const body=await s.rpc('tools/call',{name:'execute_graphql',arguments:data},{as,http:null});
     const mcp=body.result?.structuredContent??{error:body.error};
     // An HTTP error body and a JSON-RPC error carry the same error object.
     if(web.body?.jsonrpc&&web.body.error)web.body={error:web.body.error};
     const row={action,engine,runId,bundleSha256,subject:subjects[as].subject,session:s.session.ordinal,
      browser:{status:web.status,error:Boolean(web.body.error||web.body.errors),sha256:sha(canon(web.body))},
      mcp:{status:s.calls.at(-1).http,error:s.calls.at(-1).error,sha256:sha(canon(mcp))},code:web.body.error?.code??web.body.error??null};
     row.equal=row.browser.sha256===row.mcp.sha256&&row.browser.status===row.mcp.status;
     if(tool&&web.status===200&&web.body.data){
      const direct=await s.t(...tool,{as});
      row.tool={name:tool[0],sha256:sha(canon(direct)),equal:canon(direct)===canon(web.body.data[field])};
     }
     if(process.env.PRISM_TRACE&&!row.equal)console.log(JSON.stringify(web.body).slice(0,500),'\n',JSON.stringify(mcp).slice(0,500));
     row.calls=s.calls.slice(from);
     comparisons.push(row);
     console.log(engine,'shared',action,row.subject,row.browser.status,row.mcp.status,row.equal,row.tool?.equal??'');
    }
   }finally{s.close()}
  }
 }
}finally{await browser?.close()}

// Tools no journey calls are still sent one request each, so the report can
// say what the whole published tool list answered.
const sweep=[],live={};
const journeyTools=new Set('execute_graphql who_am_i resolve_resource get_workspace list_release_proposals list_containers resolve_namespace prism_mutate prism_compile prism_verify_testnet prism_reconcile_patch prism_agent_storage prism_agent_message prism_run_app prism_verify_causal_state prism_inspect_artifact prism_issue_capability_grant prism_encode_uorc_stage prism_verify_standards prism_verify_countersign_closure prism_render_media prism_model_graph prism_workspace_draft prism_assemble_bundle prism_preview_candidate prism_emit_surface prism_verify_emission prism_flow_run prism_flow_verify prism_prepare_release_delta'.split(' '));
if(!only||process.argv.includes('--sweep')){
 const called=new Set([...observations.flatMap(r=>r.evidence.flatMap(e=>e.calls)),...comparisons.flatMap(r=>r.calls)].map(x=>x.tool));
 for(const engine of engines){
  const s=await open(engine);
  try{
   for(const {name} of manifest.tools)if(!called.has(name)&&!journeyTools.has(name)){
    const from=s.calls.length,body=await s.rpc('tools/call',{name,arguments:{}},{as:'operator',http:null});
    sweep.push({tool:name,engine,http:s.last.status,error:s.calls.at(-1).error,sha256:sha(canon(body.result?.structuredContent??body.error??null)),calls:s.calls.slice(from)});
   }
   // A live stale answer: the worker repeats its previous response to a new request.
   if(engine==='native'){
    await s.rpc('tools/list',{});
    const earlier=seq;
    await assert.rejects(s.rpc('tools/list',{},{replay:true}),/Stale response/);
    live.staleResponse={request:seq,answeredAs:earlier,refused:true};
   }
  }finally{s.close()}
 }
}

const report={type:'prism.machine-journeys.replay.v1',runId,part,bundle:file,bundleSha256,kernelSha256:bundle.manifest.sha256,version:manifest.version,
 ...(signed?{environment:signed.environment}:{}),
 scope:signed?'publisher-testnet':'Fixture run. One worker process per journey and engine, disposable Ed25519 identities, in-memory ledger fixture, no network, no publisher claim.',
 partial:Boolean(part||only)||!withBrowser||engines.length<2,
 engines:{native:'WebAssembly in V8 '+process.versions.v8+' (Node '+process.versions.node+')',
  portable:'parseWasmPortable from /artifacts/edge-translator-shim.js sha256 '+sha(asset('/artifacts/edge-translator-shim.js'))},
 browser:browserVersion,
 subjects:Object.fromEntries(Object.entries(subjects).map(([k,v])=>[k,{subject:v.subject,role:v.role,keySha256:v.keySha256??null}])),
 inventory,observations,comparisons,sweep,live};
assert.ok(!secrets.some(secret=>JSON.stringify(report).includes(secret)),'The report holds a bearer');
if(signed){
 if(report.partial)console.log('Partial disposable run',observations.length);
 else return signed.review(bytes,Buffer.from(JSON.stringify(report)));
 return;
}
if(part)fs.mkdirSync('build/machine-journeys',{recursive:true});
const output=part?'build/machine-journeys/'+part+'.json':'build/machine-journeys-report.json';
fs.writeFileSync(output,JSON.stringify(report,null,1)+'\n');
console.log(observations.length,'observations,',comparisons.length,'shared-action comparisons,',sweep.length,'sweep requests, report',output);

if(!report.partial){
 const {review,negatives,summarize}=await import('../verifier/machine-journeys.mjs');
 const policy=JSON.parse(fs.readFileSync('verifier/policy.json'));
 const verdict=review(report,bytes,policy);
 const refused=negatives(report,bytes,policy);
 const evidence=summarize(report,verdict,refused);
 const destination=bundleSha256==='197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd'
   ?new URL('../../../docs/evidence/machine-journeys.json',import.meta.url):'build/machine-evidence.json';
 fs.writeFileSync(destination,JSON.stringify(evidence,null,1)+'\n');
 console.log('Independent review accepted',verdict.ids.length,'journey IDs on',verdict.engines.join(' and '),'and refused',refused.filter(row=>row.refusedAs).length,'altered reports');
}
process.exit(0);
}
