import {selectedOrigin,providerSelection,operatorImages,combinedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
// Disposable contributor SDK -> private SCM. No publisher connection.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {operatorSuccessor,titleSuccessor,peerSuccessor,directorySuccessor} from '../verifier/agent-successor.mjs';
import {handoffDigests,sha} from '../verifier/hosted-browser.mjs';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {checkPlan,uploadPlan} from './agent-plan.mjs';
import {agentProcess} from './mcp-delegation-journey.mjs';
import {installation} from './mcp-delegation-hosted.mjs';
import {assistantBrowser} from './delegation-browser.mjs';
import {captureDraftReadback} from './handoff-demand.mjs';

const args=process.argv.slice(2);
const parentFile=args[0]==='--parent-checkpoint'?args.splice(0,2)[1]:null;
if(parentFile)assert.equal(args[0],'--candidate');
const peer=args[0]==='--peer-freshness';
const directory=args[0]==='--directory-controls';
const reviewed=args[0]==='--combined-enrollment'?combinedEnrollmentBrowser:providerSelection(args);
if(reviewed)assert.ok(operatorImages.includes(reviewed),'Missing independent successor review');
const operatorOrigin=reviewed??(['--issuer-transport','--shared-browser','--combined-browser'].includes(args[0])?selectedOrigin([args[0]]):null);
if(args[0]==='--candidate'){
 assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256??reviewed.projected,reviewed.projected,'Conflicting disposable image');
 process.env.PRISM_DISPOSABLE_IMAGE_SHA256=reviewed.projected;
 args.splice(0,2);
}else if(peer||directory||operatorOrigin)args.shift();
const replay=args.length===3;
assert.ok(replay||args.length===1,'Supply [--parent-checkpoint PROMOTED_JSON] [--candidate SEED_SHA256|--peer-freshness|--directory-controls|--issuer-transport|--shared-browser|--combined-browser|--reader-signing|--enrollment|--combined-enrollment|--shared-enrollment] BRIDGE [EVIDENCE STABLE]');
const root=resolve(args[0]);
const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
const checkpoint=parentFile?(await import('./handoff-checkpoint.mjs')).parentCheckpoint(parentFile):null;
async function exercise(slot,enrollment,approval){
 const checkVersion=checkpoint?await checkpoint.restore(slot):null;
 const {origin,image,installed,memberProfile}=slot;
 const {ledgerSha256}=installed.ledger;
 assert.match(origin,/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/);
 assert.equal(approval.after.session.effectiveRoleRead.role,'maintainer');
 assert.equal(slot.imageSha256,enrollment.environment.candidateSha256);
 assert.deepEqual(installed.ledger,enrollment.environment.ledger);
 const member=enrollment.browser.find(b=>b.finish==='click');
 const operator=operatorOrigin?await (await import('./operator-successor.mjs')).operatorDraft(root,slot,operatorOrigin):null;
 const worker=installation(origin,ledgerSha256);
 const browser=await assistantBrowser({image,origin,memberProfile,installed,disposable:true},member);
 const agent=agentProcess(origin,slot.model.origin+'/mcp',ledgerSha256);
 let plan,checked,successor;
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
     edits:operator?operator.edits:directory?[{op:'setStreamWildcard',value:0},{op:'setLegacyClaims',value:0}]:peer?[{op:'setPeerFreshness',value:15}]:[{op:'setTitle',value:'SCM Δ'}],summary:'Review a Testnet model edit',
     operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]};
   successor=operator?operatorSuccessor(image,context,operator.bytes):(directory?directorySuccessor:peer?peerSuccessor:titleSuccessor)(image,slot.imageSha256,context);
   const observed=await call('prism_compile',{action:'rebuild_workspace',
     context:{view:'bundle',expectedSource:context.expectedSource,edits:context.edits}});
   assert.equal(observed.releaseReady,false);
   const actual=Buffer.from(JSON.stringify(observed.bundle));
   const pair={bytes:image,successorBytes:successor.bytes,installation:slot};
   const comparePair=input=>assert.equal(handoffDigests(input).expectedRebuilt,sha(actual));
   comparePair(pair);
   assert.throws(()=>comparePair({...pair,bytes:actual}),assert.AssertionError);
   assert.throws(()=>comparePair({...pair,successorBytes:null}),assert.AssertionError);
   assert.ok(successor.bytes.equals(actual),'SDK distribution mismatch');
   console.log('Independent distribution matches SDK',successor.sha256,successor.bytes.length);
   plan=await call('prism_compile',{action:'rebuild_workspace',context});
   const policy=JSON.parse(JSON.parse(image).assets['/artifacts/prism-workspace-source.json'].bodyText).graph.handoff;
   const header=plan.finish.arguments;
   if(checkVersion)await checkVersion(plan);
   successor.compare(plan);
   const substitutions=[
     p=>p.reviewSubject.publisher='uor://other',p=>p.reviewSubjectBlake3='other',
     p=>p.outputs['/index.html']='other',p=>p.kernel.sha256='0'.repeat(64),
     p=>p.machineComponent.blake3='other',p=>p.checkpoint.resultSource='other',
     p=>p.binding.publisher='uor://other',p=>p.finish.arguments.draftId='other',
     p=>p.finish.arguments.artifactManifest[0].blake3='other',p=>p.bundleBytes++
   ];
   if(operator)substitutions.push(
     p=>p.checkpoint.operations.pop(),p=>p.checkpoint.operations.reverse(),
     p=>p.binding.kernelSha256=JSON.parse(image).manifest.sha256,
     p=>p.checkpoint.operations.at(-1).value=32768
   );
   if(directory)substitutions.push(
     p=>p.checkpoint.operations.reverse(),p=>p.checkpoint.operations.pop(),
     p=>p.checkpoint.operations[0].value=1,p=>p.checkpoint.operations[1].value=1,
     p=>p.outputs['/artifacts/edge-translator-shim.js']='other'
   );
   if(peer)substitutions.push(
     p=>p.checkpoint.operations[0].value=30,
     p=>p.outputs['/manager-app.js']='other',
     p=>p.outputs['/artifacts/edge-translator-shim.js']='other'
   );
   for(const change of substitutions){
     const wrong=structuredClone(plan);
     change(wrong);
     assert.throws(()=>successor.compare(wrong),assert.AssertionError);
   }
   console.log('Independent comparison rejected',substitutions.length,'substitutions');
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
 successor.compare(plan);
 const reopened=await captureDraftReadback(slot,root,plan,
   checkpoint?'checkpoint':successor.sha256==='98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1');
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
 console.log('Maintainer rechecked',readback.responsesChecked,'responses. No publisher writes.');
 if(replay){
   // Reuse the receiver and receipt verifier in their own process. A
   // partial inventory must propagate the independent CLI's failing status.
   const evidence=resolve(args[1]),stable=resolve(args[2]);
   const dir=mkdtempSync(resolve(tmpdir(),'prism-agent-successor-'));
   try{
     const file=resolve(dir,'bundle.json');
     writeFileSync(file,successor.bytes,{flag:'wx',mode:0o600});
     const check=spawnSync(process.execPath,[resolve(stable,'tests/parent-readback.mjs'),
       evidence,'--selected',file,successor.sha256],{cwd:evidence,stdio:'inherit'});
     if(check.error)throw check.error;
     assert.equal(check.signal,null);
     process.exitCode=check.status;
   }finally{rmSync(dir,{recursive:true,force:true})}
 }
}
await withApprovedMember(root,root,root,checkpoint?{
 issuedCertificates:checkpoint.issuedCertificates,
 async governance(slot,enrollment,approve){await exercise(slot,enrollment,await approve())}
}:exercise);
