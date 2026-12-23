// Run the existing compiler agent with no checkout access. The loopback
// transport forwards requests to the packaged worker on its own ledger.
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {account} from './mcp-delegation-journey.mjs';
import {agentProcess} from './agent-process.mjs';
import {resetReview,withDisposableWorkspace} from './disposable-workspace.mjs';

assert.equal(process.argv.length,2);
process.env.PRISM_DISPOSABLE_IMAGE_SHA256??=resetReview;
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,resetReview);
await withDisposableWorkspace(async room=>{
 const keyDir=mkdtempSync(join(tmpdir(),'compiler-agent-'));
 try{
  const endpoint=room.model.origin+'/mcp',expectedLedger=room.pins.ledgerSha256;
  const name='team-compiler',expectedSource=JSON.parse(room.image).manifest.sourceBlake3;
  const member=account('model-author');
  const owner=member.use({authorization:{resource:endpoint},async current(request){
    assert.equal(request.url,endpoint);
    const response=await room.fetch(request);
    assert.equal(response.headers.get('x-prism-ledger'),expectedLedger);
    return response;
  }});
  await owner.enroll();
  const script=resolve('tests/self-generation-agent.mjs');
  const access=[script,resolve('tests/chunk-policy-inputs.mjs'),resolve('package.json'),
    resolve('node_modules'),realpathSync('node_modules'),keyDir];
  const args=['--permission',...new Set(access.map(p=>'--allow-fs-read='+p)),'--allow-fs-write='+keyDir,script];
  const config={endpoint,expectedLedger,loopback:room.origin,keyFile:join(keyDir,'agent.json'),draftKey:member.draftKey};
  const run=async(phase,intent)=>{
   const {stdout}=await agentProcess(args,keyDir,config,phase,intent);
   return JSON.parse(stdout);
  };
  const {publicKeyRaw}=await run('key');
  assert.ok(publicKeyRaw&&publicKeyRaw!==member.publicKeyRaw);
  const grant={agentAlias:'compiler',agentPublicKeyRaw:publicKeyRaw,role:'contributor',revoked:false};
  await owner.delegate([grant]);
  function checkAgent(result){
   assert.equal(result.publicKeyRaw,publicKeyRaw);
   assert.deepEqual(result.identity,{uri:member.subject+'/agents/compiler',owner:member.subject,role:'contributor',isDelegatedAgent:true});
   assert.equal(result.session.ledgerSha256,expectedLedger);
   assert.ok(result.session.responses>1);
  }
  console.log('Enrolled owner and delegated a separate contributor');
  const first=await run('author',{expectedSource,record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',
    columns:['sourceBlake3','kernelSha256']}});
  checkAgent(first);
  assert.equal(first.sealed,true);
  console.log('Sealed private compiler revision');
  await room.restart();
  const draft=args=>owner.call('prism_workspace_draft',args);
  const reference=first.reference;
  const opened=await draft({action:'open_revision',reference,expectedSource});
  assert.deepEqual(opened.checkpoint.operations,first.edits);
  assert.equal(opened.checkpointBlake3,first.checkpointBlake3);
  const built=await draft({action:'build_revision',reference,expectedSource});
  assert.equal(built.generated,true);
  assert.equal(built.releaseReady,false);
  assert.equal(built.checkpointBlake3,first.checkpointBlake3);
  const instance=built.bundleBlake3;
  const event=async(expectedRevision,event,fields={})=>(await draft({action:'put',visibility:'private',
   kind:'testnet-instance-event.v1',draftId:name,expectedRevision,operations:[{event,...fields}]})).rekorUuid;
  const provisioned=await event('new','provision',{reference,instance});
  const started=await event(provisioned,'start');
  console.log('Started first generated compiler',instance);
  const second=await run('extend',{expectedSource,name,reference,
   record:{source:'compiler.record.CompilerIdentity',name:'KernelIdentity',columns:['kernelSha256']}});
  checkAgent(second);
  const {builtOn,successor,upgraded,recovered}=second;
  assert.deepEqual([builtOn.head,builtOn.instance],[started,instance]);
  assert.equal(second.parentRefusals.length,3);
  for(const code of second.parentRefusals)assert.ok(['STALE_PROJECTION_TARGET','INVALID_PROJECTION_PATH'].includes(code));
  assert.notEqual(first.reference,second.reference);
  assert.notEqual(successor.kernelSha256,builtOn.kernelSha256);
  assert.deepEqual([upgraded.instance,upgraded.kernelSha256,upgraded.releaseReady],[successor.bundleBlake3,successor.kernelSha256,false]);
  assert.equal(second.staleHead,'TESTNET_HEAD_CHANGED');
  assert.deepEqual([recovered.instance,recovered.kernelSha256,recovered.releaseReady],[instance,builtOn.kernelSha256,false]);
  assert.equal(new Set([started,upgraded.head,recovered.head]).size,3);
  await room.restart();
  const {instances}=await draft({action:'list',kind:'testnet-instances'});
  const row=instances.find(i=>i.name===name);
  assert.deepEqual([row.head,row.state,row.selected.reference],[recovered.head,'Running',reference]);
  const stopped=await event(row.head,'stop');
  await event(stopped,'retire');
  console.log('Child compiled successor, stale selection refused, rollback persisted',successor.bundleBlake3);
 }finally{rmSync(keyDir,{recursive:true,force:true})}
});
