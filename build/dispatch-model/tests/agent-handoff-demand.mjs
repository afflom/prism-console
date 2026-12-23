// Disposable contributor SDK -> private SCM. No publisher connection.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {checkPlan,uploadPlan} from './agent-plan.mjs';
import {agentProcess} from './mcp-delegation-journey.mjs';
import {installation} from './mcp-delegation-hosted.mjs';
import {assistantBrowser} from './delegation-browser.mjs';
import {captureDraftReadback} from './handoff-demand.mjs';

const root=resolve(process.argv[2]);
const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
await withApprovedMember(root,root,root,async(slot,enrollment,approval)=>{
 const {origin,image,installed,memberProfile}=slot;
 const {ledgerSha256}=installed.ledger;
 assert.match(origin,/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/);
 assert.equal(approval.after.session.effectiveRoleRead.role,'maintainer');
 assert.equal(slot.imageSha256,enrollment.environment.candidateSha256);
 assert.deepEqual(installed.ledger,enrollment.environment.ledger);
 const member=enrollment.browser.find(b=>b.finish==='click');
 const worker=installation(origin,ledgerSha256);
 const browser=await assistantBrowser({image,origin,memberProfile,installed,disposable:true},member);
 const agent=agentProcess(origin,slot.model.origin+'/mcp',ledgerSha256);
 let plan,checked;
 try{
   await agent.ready;
   const {publicKeyRaw}=await agent.send('key');
   assert.ok(publicKeyRaw&&publicKeyRaw!==browser.alice.publicKeyRaw);
   const owner=browser.alice.use(worker);
   const grant={agentAlias:'helper',agentPublicKeyRaw:publicKeyRaw,role:'contributor',revoked:false};
   await browser.register(grant,owner);
   await slot.restart();
   await browser.reconnect(grant,owner);
   await browser.connectDisposableDrafts(agent);
   async function call(name,args={}){
     const res=await agent.send('call',{name,args});
     assert.ok(res.status===200&&!res.isError&&res.value,name+' '+res.status+' '+(res.value?.code??res.code??'refused'));
     return res.value;
   }
   const who=await call('who_am_i');
   assert.equal(who.owner,browser.alice.subject);
   assert.equal(who.isDelegatedAgent,true);
   assert.equal(who.role,'contributor');
   assert.equal(who.isMaintainer,false);
   assert.equal(who.uri,browser.alice.subject+'/agents/'+grant.agentAlias);
   assert.equal(who.publicKeyRaw,publicKeyRaw);
   console.log('Delegated SDK connected');
   const context={view:'handoff',expectedSource:JSON.parse(image).manifest.sourceBlake3,includeUploads:true,
     edits:[{op:'setTitle',value:'SCM Δ'}],summary:'Review a Testnet model edit',
     operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]};
   plan=await call('prism_compile',{action:'rebuild_workspace',context});
   const policy=JSON.parse(JSON.parse(image).assets['/artifacts/prism-workspace-source.json'].bodyText).graph.handoff;
   const header=plan.finish.arguments;
   checkPlan(plan,context,policy);
   const changes=[
     p=>p.uploads.pop(),p=>p.uploads.reverse(),p=>p.uploads[0].name='execute_graphql',
     p=>p.uploads[0].arguments.visibility='public',p=>p.uploads[0].arguments.owner='uor://other',
     p=>p.uploads[0].arguments.contentBase64='AAAA',p=>p.finish.arguments.operations=[],
     p=>p.finish.arguments.artifactManifest.pop(),p=>p.finish.arguments.artifactManifest[0].chunks[0].recordUuid='x',
     p=>p.finish.arguments.visibility='public',p=>p.binding.kernelSha256='0'.repeat(64),
     p=>p.releaseReady=true
   ];
   for(const change of changes){
     const altered=structuredClone(plan);
     change(altered);
     assert.throws(()=>checkPlan(altered,context,policy),assert.AssertionError);
   }
   const writes=await uploadPlan(plan,context,policy,call);
   assert.equal(writes,plan.uploadCount+1);
   console.log('Agent saved',writes,'private records.',changes.length,'altered plans rejected.');
   await browser.revoke(grant);
   const revoked=(await owner.agents()).find(a=>a.agentAlias===grant.agentAlias);
   await browser.revoked(revoked);
   await slot.restart();
   const denied=await agent.send('call',{name:plan.finish.name,args:header});
   assert.equal(denied.status,401);
   const seen=await agent.send('ledger');
   assert.equal(seen.offLedger,false);
   checked=seen.checked;
   assert.ok(checked>=writes+3);
   assert.ok(worker.seen.checked>0);
   assert.equal(worker.seen.off,0);
 }finally{agent.close();await browser.close()}
 console.log('Agent responses',checked);
 const reopened=await captureDraftReadback(slot,root,plan);
 assert.equal(reopened.imageSha256,slot.imageSha256);
 assert.deepEqual(reopened.ledger,installed.ledger);
 assert.equal(reopened.parts,plan.uploadCount);
 const {observeRetainedMemberSession}=await import(resolve(root,'tests/enrollment-hosted.mjs'));
 const {observeMemberSession}=await import(resolve(root,'verifier/founding-access.mjs'));
 const {readback,session}=await observeRetainedMemberSession({origin,profile:memberProfile,identity:installed.ledger,
   expectedHandle:member.handle,expectedKeyFingerprint:member.keyFingerprint,observeSession:observeMemberSession});
 assert.equal(readback.responsesOffLedger,0);
 assert.ok(readback.responsesChecked>0);
 assert.equal(readback.ledgerSha256,ledgerSha256);
 assert.deepEqual(session.effectiveRoleRead,approval.after.session.effectiveRoleRead);
 console.log('Maintainer rechecked',readback.responsesChecked,'responses. No staging or submission.');
});
