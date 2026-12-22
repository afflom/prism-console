import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {parameters} from './replay-inputs.mjs';
import {buildInstallation} from '../verifier/testnet-build.mjs';
import {commandParent} from '../verifier/testnet-commands.mjs';

const workspace=process.argv.includes('--workspace');
const contention=process.argv.includes('--testnet-concurrency');
const lifecycle=contention||process.argv.includes('--lifecycle-model');
const commands=lifecycle||process.argv.includes('--testnet-commands');
const previousManager=lifecycle?buildInstallation:commandParent;
const workflow=commands||workspace||process.argv.includes('--testnet-workflow');
const selection=workflow||process.argv.includes('--testnet-selection');
const receipts=selection||process.argv.includes('--testnet-receipts');
const records=process.argv.includes('--standards-records'),graphical=receipts||records||process.argv.includes('--console');
const profile=contention?'testnet-concurrency':lifecycle?'testnet-lifecycle':commands?'testnet-commands':workspace?'testnet-registry':workflow?'testnet-workflow':selection?'testnet-selection':receipts?'testnet-receipts':records?'standards-records':graphical?'testnet-console':'testnet-registry';
const bytes=readFileSync(contention?'build/testnet-concurrency.json':workspace?'build/bundle.json':'build/'+profile+'-seed.json'),bundle=JSON.parse(bytes);
if(contention){
 const {guardProfile}=await import('./testnet-guard-profiles.mjs');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),guardProfile.installation);
}else if(workspace){
 const {expectedBundle,expectedSource}=await import('./probe-subject.mjs');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expectedBundle);
 assert.equal(bundle.manifest.sourceBlake3,expectedSource);
}else if(records||receipts)assert.equal(createHash('sha256').update(bytes).digest('hex'),(await import('./'+profile+'-inputs.mjs')).installation);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
function owner(name,role='contributor'){
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const raw=publicKey.export({format:'jwk'}).x,sub='uor://'+name;
  const claims={sub,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)};
  const message='uor1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
  return {certificate:{subject:sub,role,publicKey:{raw}},key:randomBytes(32).toString('base64url'),
    authorization:'Bearer '+message+'.'+sign(null,Buffer.from(message),privateKey).toString('base64url')};
}
const maintainer=owner('afflom','maintainer'),other=owner('atlas');
const directory=fixtureDirectory(maintainer.certificate,other.certificate);
async function session(identity,portable,environment=kernel,adapter=host){
  const run=await boot(adapter,environment.wasmBytes,environment.assets,portable,directory);
  return args=>run({draftKey:identity.key,...args},'prism_workspace_draft','tools/call',{authorization:identity.authorization});
}
const write=await session(maintainer,false),read=await session(maintainer,true),peer=await session(other,false);
const continuity=commands&&process.argv.includes('--compare-parent');
let previousWriter,comparedSnapshots=0;
if(continuity){
 const bytes=readFileSync(lifecycle?'build/testnet-build-seed.json':'build/app-compiler-child.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),previousManager);
 const parent=JSON.parse(bytes),adapter=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const installed=await adapter.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
 previousWriter=await session(maintainer,false,installed,adapter);
}
const list={action:'list',kind:'testnet-instances'};
const observedCommands=new Map();
const newCommands={provision:{to:'Provisioned',revision:true}};
function checkCommands(registry){
  assert.deepEqual(registry.newInstanceCommands,newCommands);
  for(const row of registry.instances){
    const transitions={Provisioned:{start:'Running',retire:'Retired'},Running:{stop:'Stopped'},Stopped:{start:'Running',retire:'Retired'}};
    const expected=Object.fromEntries(Object.entries(transitions[row.state]??{}).map(([event,to])=>[event,{to}]));
    if(row.state==='Unprovisioned')Object.assign(expected,newCommands);
    else if(row.state!=='Retired'){
      expected.upgrade={to:row.state,revision:true};
      if(row.history.length)expected.rollback={to:row.state,history:true};
    }
    assert.deepEqual(row.availableCommands,expected);
    observedCommands.set(row.state+(row.history.length?' with history':''),Object.keys(expected).sort());
  }
}
const heads=async(call=read,expectedRevision)=>{
  const r=await call(expectedRevision?{...list,expectedRevision}:list);
  assert.ok(!r.isError,JSON.stringify(r.structuredContent));
  assert.equal(r.structuredContent.type,'prism.testnet.registry.v1');
  if(commands)checkCommands(r.structuredContent);
  if(continuity&&call===read){
    const previous=await previousWriter(expectedRevision?{...list,expectedRevision}:list);
    assert.ok(!previous.isError);
    const {newInstanceCommands,instances,...fields}=r.structuredContent;
    const stripped=instances.map(({availableCommands,...row})=>row);
    assert.deepEqual(lifecycle?r.structuredContent:{...fields,instances:stripped},previous.structuredContent);
    comparedSnapshots++;
  }
  return Object.fromEntries(r.structuredContent.instances.map(row=>[row.name,row]));
};
const select=(draftId,extra={},client=read)=>client({action:'list',kind:'testnet-run-selection',draftId,...extra});
const reviewed=head=>({owner:maintainer.certificate.subject,head});
const digest=label=>createHash('sha256').update(label).digest('hex');
const ref=n=>({instance:'blake3:'+digest('bundle '+n),reference:'edit-'+digest('checkpoint '+n)+'@'+digest('entry '+n)});
const actual=process.argv.includes('--runtime'),expectedSource=bundle.manifest.sourceBlake3;
const call=await boot(host,kernel.wasmBytes,kernel.assets,false,directory);
const credentials={authorization:maintainer.authorization,'x-uor-draft-key':maintainer.key};
async function invoke(tool,args){
  const result=await call(args,tool,'tools/call',credentials);
  assert.ok(!result.isError,result.structuredContent.code);
  return result.structuredContent;
}
const compile=context=>invoke('prism_compile',{action:'rebuild_workspace',context:{...context,expectedSource}});
const builtKernels=new Map();
async function checkpoint(edits){
  const built=await compile({view:'bundle',edits});
  const saved=await invoke('prism_workspace_draft',{action:'save_revision',expectedSource,edits,expectedCheckpoint:built.checkpointBlake3});
  assert.equal(saved.sealed,true);
  builtKernels.set(built.bundleBlake3,built.kernel.sha256);
  return {instance:built.bundleBlake3,reference:saved.reference};
}
const old=actual?await checkpoint([{op:'setTitle',value:'Testnet registry workspace'}]):ref('a');
const latest=actual?await checkpoint([{op:'setTransition',prism:'prism-testnet',from:'Idle',event:'summon',value:'OfflineReady'}]):ref('b');
const executions=[];
async function execute(name,wantState){
  const registered=(await heads())[name];
  assert.equal(registered.state,'Running');
  const {instance,reference}=registered.selected;
  if(workflow){
    const engine=name==='beta'?'portable':'native',client=engine==='portable'?read:write;
    const writes=capturedPosts.length;
    const response=await client({action:'run_testnet',draftId:name,expectedSource,expectedRevision:registered.head,
      draftState:{owner:maintainer.certificate.subject,head:registered.head}});
    assert.ok(!response.isError,response.structuredContent.code);
    const r=response.structuredContent;
    assert.equal(r.type,'prism.testnet.instance-observation.v1');assert.equal(r.releaseReady,false);
    assert.equal(r.name,name);assert.equal(r.owner,maintainer.certificate.subject);assert.equal(r.head,registered.head);
    assert.equal(r.reference,reference);assert.equal(r.instance,instance);
    assert.equal(r.subject.kernelSha256,builtKernels.get(instance));
    assert.equal(r.startup.nextState,wantState);assert.equal(r.graph.plantedDefectsCaught,52);
    assert.equal(writes,capturedPosts.length);
    executions.push({name,head:r.head,instance,kernel:r.subject.kernelSha256,startup:r.startup.nextState,engine,entryPoint:'run_testnet'});
    return;
  }
  const restored=await invoke('prism_workspace_draft',{action:'open_revision',reference,expectedSource});
  const built=await compile({view:'bundle',checkpoint:restored.checkpoint,checkpointBlake3:restored.checkpointBlake3});
  assert.equal(built.bundleBlake3,instance);
  const {revision}=parameters(built);
  const run=await invoke('prism_verify_testnet',{revision,instance});
  assert.equal(run.instance,instance);assert.equal(run.startup.nextState,wantState);
  assert.equal(run.subject.kernelSha256,built.kernel.sha256);
  assert.equal(run.graph.plantedDefectsCaught,52);
  executions.push({name,head:registered.head,instance,kernel:run.subject.kernelSha256,startup:run.startup.nextState});
}
async function record(draftId,expectedRevision,event,subject={},caller=write){
  const r=await caller({action:'put',visibility:'private',kind:'testnet-instance-event.v1',draftId,
    expectedRevision,operations:[{event,...subject}]});
  assert.ok(!r.isError,r.structuredContent.code);
  assert.match(r.structuredContent.rekorUuid,/^[0-9a-f]{64,128}$/);
  return r.structuredContent.rekorUuid;
}
assert.deepEqual(await heads(),{});
if(workflow){
  const input={action:'run_testnet',draftId:'alpha',expectedSource};
  assert.equal((await write(input)).structuredContent.code,'TESTNET_NOT_RUNNING');
  assert.equal((await write({...input,expectedSource:'wrong'})).structuredContent.code,'INVALID_TESTNET_RUN');
  assert.equal((await write({...input,operations:[]})).structuredContent.code,'INVALID_TESTNET_RUN');
  const anon=await call({...input,draftKey:maintainer.key},'prism_workspace_draft');
  assert.equal(anon.structuredContent.code,'AUTHENTICATION_REQUIRED');
}
if(selection){
  for(const args of [{draftId:''},{draftState:{}},{draftState:{head:'new'}},{draftState:{...reviewed('new'),extra:1}}])
    assert.equal((await select('alpha',args)).structuredContent.code,'INVALID_TESTNET_SELECTION');
  assert.equal((await select('alpha')).structuredContent.code,'TESTNET_NOT_RUNNING');
}
if(graphical){
  const proposed={action:'put',kind:'testnet-instance-event.v1',draftId:'alpha',visibility:'private',
    expectedRevision:'new',operations:[{event:'provision',...old}]};
  const priorWrites=capturedPosts.length;
  for(const changes of [{visibility:'public'},{visibility:undefined},{operations:[{event:'start'}]},
    {operations:[{event:'provision',instance:old.instance}]},{expectedRevision:'bad'}]){
    const refused=await write({...proposed,...changes});
    assert.equal(refused.structuredContent.code,'INVALID_PRIVATE_TESTNET_COMMAND');
  }
  assert.equal(capturedPosts.length,priorWrites);
}
const first=await record('alpha','new','provision',old,previousWriter??write);
if(receipts){
  const listAfter=expectedRevision=>({...list,expectedRevision});
  const prior=globalThis.fetch;
  const hide=id=>async(url,init)=>{
    const response=await prior(url,init);
    if(!String(url).endsWith('/index/retrieve'))return response;
    return Response.json((await response.json()).filter(value=>value!==id));
  };
  try{
    globalThis.fetch=hide(first);
    assert.deepEqual(await heads(),{});
    assert.equal((await read(listAfter(first))).structuredContent.code,'TESTNET_INDEX_BEHIND');
  }finally{globalThis.fetch=prior}
  assert.equal((await heads(read,first)).alpha.head,first);
  assert.equal((await peer(listAfter(first))).structuredContent.code,'TESTNET_INDEX_BEHIND');
  assert.equal((await read(listAfter('new'))).structuredContent.code,'INVALID_TESTNET_CURSOR');
}
const second=await record('beta','new','provision',old);
let state=await heads();
assert.deepEqual(state.alpha.selected,old);assert.equal(state.beta.head,second);
if(selection)assert.equal((await select('alpha')).structuredContent.code,'TESTNET_NOT_RUNNING');
const start=await record('alpha',first,'start');
await record('beta',second,'start');
const transport=globalThis.fetch;
// Both writers reach the ledger before either receives a receipt.
const otherWriter=await session(maintainer,false);
const firstAtLedger=Promise.withResolvers(),secondAtLedger=Promise.withResolvers(),firstStored=Promise.withResolvers();
let pending=0;
globalThis.fetch=async(url,init)=>{
  if(!String(url).endsWith('/log/entries')||init?.method!=='POST')return transport(url,init);
  if(++pending===1){
    firstAtLedger.resolve();await secondAtLedger.promise;
    const receipt=await transport(url,init);firstStored.resolve();return receipt;
  }
  secondAtLedger.resolve();await firstStored.promise;return transport(url,init);
};
const upgradeCall=record('alpha',start,'upgrade',latest);
await Promise.race([firstAtLedger.promise,upgradeCall]);
const [upgrade,late]=await Promise.all([upgradeCall,record('alpha',start,'stop',{},otherWriter)]);
assert.equal(pending,2);
globalThis.fetch=transport;
if(!actual){
  // Ordinary drafts share the private index. Exercise histories beyond the
  // general inbox window, including a registry read spanning multiple batches.
  for(let n=0;n<65;n++){
    const result=await write({action:'put',visibility:'private',kind:'note',draftId:'note-'+n,operations:[{note:n}]});
    assert.ok(!result.isError,result.structuredContent.code);
  }
}
let incomplete=false,unavailable=false,omitUpgrade=receipts;
globalThis.fetch=async(url,init)=>{
  if(unavailable&&String(url).endsWith('/index/retrieve')&&
    JSON.parse(init.body).hash==='sha256:'+digest('uor-draft-sealed:v1:'+maintainer.key)){
    return new Response('[]',{status:503});
  }
  const out=await transport(url,init);
  if(omitUpgrade&&String(url).endsWith('/index/retrieve'))return Response.json((await out.json()).filter(id=>id!==upgrade));
  if(!String(url).endsWith('/log/entries/retrieve'))return out;
  const rows=await out.json();rows.reverse();
  if(incomplete)rows.pop();
  return Response.json(rows);
};
if(receipts){
  assert.deepEqual((await heads()).alpha.selected,old);
  const stale=await read({...list,expectedRevision:upgrade});
  assert.equal(stale.structuredContent.code,'TESTNET_INDEX_BEHIND');
  assert.equal(stale.structuredContent.instances,undefined);
  if(workflow)assert.equal((await read({action:'run_testnet',draftId:'alpha',expectedSource,expectedRevision:upgrade})).structuredContent.code,'TESTNET_INDEX_BEHIND');
  if(selection)assert.equal((await select('alpha',{expectedRevision:upgrade})).structuredContent.code,'TESTNET_INDEX_BEHIND');
  if(contention){
    const unaffected=await select('beta');
    assert.equal(unaffected.structuredContent.instance,old.instance);
    const cold=await session(maintainer,false);
    assert.equal((await cold({...list,expectedRevision:upgrade})).structuredContent.code,'TESTNET_INDEX_BEHIND');
  }
  omitUpgrade=false;
  if(contention){
    const cold=await session(maintainer,false);
    const retry=(await heads(cold,late)).alpha;
    assert.equal(retry.head,upgrade);assert.deepEqual(retry.rejected,[late]);
    assert.equal((await heads(cold,upgrade)).alpha.head,upgrade);
    for(const draftState of [{owner:other.certificate.subject,head:upgrade},{owner:maintainer.certificate.subject},{head:upgrade}]){
      const result=await select('alpha',{expectedRevision:upgrade,draftState},cold);
      assert.equal(result.structuredContent.code,draftState.owner&&draftState.head?'TESTNET_HEAD_CHANGED':'INVALID_TESTNET_SELECTION');
      assert.ok(!result.structuredContent.reference);
    }
  }
  assert.deepEqual((await heads(read,late)).alpha.rejected,[late]);
  assert.equal((await heads(read,upgrade)).alpha.head,upgrade);
  const note=await write({action:'put',visibility:'private',kind:'note',draftId:'cursor-note',operations:[{note:1}]});
  assert.ok(!note.isError);
  assert.equal((await read({...list,expectedRevision:note.structuredContent.rekorUuid})).structuredContent.code,'TESTNET_INDEX_BEHIND');
}
state=await heads();
assert.deepEqual(state.alpha.selected,latest);
assert.equal(state.alpha.state,'Running');assert.equal(state.alpha.head,upgrade);
assert.deepEqual(state.alpha.rejected,[late]);assert.deepEqual(state.beta.selected,old);
if(selection){
 const writes=capturedPosts.length;
 const live={type:'prism.testnet.run-selection.v1',owner:maintainer.certificate.subject,name:'alpha',head:upgrade,...latest};
 for(const caller of [read,write]){
   assert.deepEqual((await select('alpha',{expectedRevision:late,draftState:reviewed(upgrade)},caller)).structuredContent,live);
   for(const draftState of [reviewed(start),{owner:other.certificate.subject,head:upgrade}]){
     const refused=await select('alpha',{draftState},caller);
     assert.equal(refused.structuredContent.code,'TESTNET_HEAD_CHANGED');
     assert.equal(refused.structuredContent.reference,undefined);
   }
 }
 assert.equal((await select('alpha',{},peer)).structuredContent.code,'TESTNET_NOT_RUNNING');
 if(workflow){
   const args={action:'run_testnet',draftId:'alpha',expectedSource};
   assert.equal((await peer(args)).structuredContent.code,'TESTNET_NOT_RUNNING');
   assert.equal((await peer({...args,expectedRevision:upgrade})).structuredContent.code,'TESTNET_INDEX_BEHIND');
   assert.equal((await write({...args,draftState:reviewed(start)})).structuredContent.code,'TESTNET_HEAD_CHANGED');
 }
 assert.equal(capturedPosts.length,writes);
}
if(actual){await execute('alpha','OfflineReady');await execute('beta','Active')}
const back=await record('alpha',upgrade,'rollback');
state=await heads();assert.deepEqual(state.alpha.selected,old);assert.deepEqual(state.alpha.history,[]);
if(selection){
 const rolled=await select('alpha',{expectedRevision:back,draftState:reviewed(back)});
 assert.deepEqual(rolled.structuredContent,{type:'prism.testnet.run-selection.v1',owner:maintainer.certificate.subject,name:'alpha',head:back,...old});
}
if(actual)await execute('alpha','Active');
const stop=await record('alpha',back,'stop');
if(commands)assert.equal((await heads()).alpha.state,'Stopped');
const retired=await record('alpha',stop,'retire');
const retiredStart=await record('alpha',retired,'start');
state=await heads();
assert.equal(state.alpha.state,'Retired');assert.equal(state.alpha.head,retired);
assert.deepEqual(state.alpha.rejected,[late,retiredStart]);assert.equal(state.beta.state,'Running');
assert.deepEqual(await heads(peer),{});
await record('alpha','new','provision',latest,peer);assert.equal((await heads(peer)).alpha.state,'Provisioned');
assert.equal((await heads()).alpha.state,'Retired');
if(commands){
 const beta=state.beta;
 const same=await record('beta',beta.head,'upgrade',old);
 const empty=await record('beta',beta.head,'rollback');
 const refused=(await heads(read,empty)).beta;
 assert.deepEqual(refused,{...beta,rejected:[...beta.rejected,same,empty]});
}
if(!actual){
  const root=await record('gamma','new','provision',old);
  const middle=await record('gamma',root,'upgrade',latest);
  const tip=await record('gamma',middle,'upgrade',ref('c'));
  const firstBack=await record('gamma',tip,'rollback');
  const intermediate=(await heads()).gamma;
  assert.deepEqual(intermediate.selected,latest);assert.deepEqual(intermediate.history,[old]);
  const lastBack=await record('gamma',firstBack,'rollback');
  const empty=await record('gamma',lastBack,'rollback');
  const restored=(await heads()).gamma;
  assert.deepEqual(restored.selected,old);assert.deepEqual(restored.history,[]);
  assert.equal(restored.head,lastBack);assert.deepEqual(restored.rejected,[empty]);
}
if(selection)assert.equal((await select('alpha',{expectedRevision:retired})).structuredContent.code,'TESTNET_NOT_RUNNING');
incomplete=true;
assert.equal((await read(list)).structuredContent.code,'TESTNET_HISTORY_INCOMPLETE');
incomplete=false;unavailable=true;
assert.equal((await read(list)).structuredContent.code,'TESTNET_PRIVATE_INDEX_UNAVAILABLE');
globalThis.fetch=transport;
writeFileSync('build/'+profile+'-'+(actual?'runtime':'check')+'.json',JSON.stringify({
  bundle:createHash('sha256').update(bytes).digest('hex'),kernel:bundle.manifest.sha256,
  scope:'Authenticated fixture ledger, native writer and portable reader',runnableCheckpoints:actual,executions,
  ...(commands?{availableCommands:Object.fromEntries(observedCommands)}:{}),
  ...(continuity?{previousManager,comparedSnapshots}:{}),
  ledgerWrites:capturedPosts.length,afterRollback:state.alpha.selected,finalStates:{alpha:state.alpha.state,beta:state.beta.state},
  staleAndTerminalEventsRejected:state.alpha.rejected.length,otherOwnerIsolated:true,shuffledReadback:true,
  ...(contention?{orderedReceipts:[start,upgrade,late].map(id=>digest(id).slice(0,16)),
    winner:'upgrade',rejected:'stop',otherNameReadable:true,coldReceiptRetry:true}:{}),
  concurrentWriters:pending,otherOwnerRole:other.certificate.role,unrelatedPrivateEntries:actual?0:65,
  ...(graphical?{malformedOrPublicWritesRefused:5}:{}),...(!actual?{rollbackDepthChecked:2}:{}),
  ...(selection?{runSelectionOnBothEngines:true,staleHeadRefused:true,ownerMismatchRefused:true,readOnlySelection:true,rollbackSelectionVerified:true}:{}),
  ...(receipts?{staleEmptyIndexRefused:true,staleUpgradeIndexRefused:true,convergenceVerified:true,rejectedReceiptVisible:true,unrelatedReceiptRefused:true,foreignReceiptRefused:true}:{}),
  missingIndexRefused:true,missingRecordRefused:true
},null,2)+'\n');
