// Local #10/#35/#46 integration only. Fresh holder and disposable steward.
// Never pass an existing member profile or a publisher credential here.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {createWorkspace,startWorkspace,recoverWorkspace} from '../publisher/on-demand.mjs';
import {modeledRequest,verifyModeledInstallation,bindSlotPackage} from '../verifier/publisher-installation.mjs';
const enrollment=resolve(process.argv[2]),founding=resolve(process.argv[3]);
const {enrollmentJourney,observeMemberAcrossRestart}=await import(join(enrollment,'tests/enrollment-hosted.mjs'));
const {checkHostedReport,enrollmentPackage,verifiedInstallation}=await import(join(enrollment,'verifier/enrollment-journey.mjs'));
const {observeMemberSession,prepareStewardApproval,reopenApprovedMember}=await import(join(founding,'verifier/founding-access.mjs'));
const {publisherResolver}=await import('./publisher-resolver.mjs');
const {fixtureDirectory}=await import('./runtime.mjs');
const {disposableIssuer}=await import('./issuer-peer.mjs');
const dir=mkdtempSync(join(tmpdir(),'private-member-'));
const sha=x=>createHash('sha256').update(x).digest('hex');
let running,server,failed;
try{
 const {model,keys}=await disposableIssuer();
 const workspace=join(dir,'workspace'),packageDirectory=join(dir,'package'),memberProfile=join(dir,'member');
 const modelBytes=Buffer.from(canonical(model)),path=join(dir,'model.json'),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const imagePath='build/replay-bound/visible.json',image=readFileSync(imagePath);
 const imageSha256='dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6';
 const request=modeledRequest(image,modelBytes,{modelSha256,imageSha256});
 const requestSha256=sha(canonical(request));
 const packageManifestSha256=execFileSync(process.execPath,['bootstrap/package-slot.mjs',packageDirectory,
   '--model-grants',path,modelSha256,imagePath,imageSha256,requestSha256],{encoding:'utf8'}).trim();
 const review={origin:model.origin,imageSha256,requestSha256,packageManifestSha256};
 const directory=fixtureDirectory();
 const resolver=await publisherResolver(image,async()=>{throw Error('External')},false,undefined,false,undefined,'issuer-reviewed');
 let active,restarts=0;
 const operator={review,packageDirectory,bindings:()=>({directory,openid:{keys}}),
   activate:p=>{active=p},resolveActive:()=>active,mount:()=>{},withdraw:()=>{active=null},
   restore:(_,bytes)=>assert.equal(sha(bytes),'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01')};
 const pins=createWorkspace(workspace,operator);
 const {ledgerSha256,slotSha256}=pins;
 running=await startWorkspace(workspace,operator);
 // Synthetic input to exercise the verifier only. Never persisted.
 const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:request.publisher,
   requestSha256,scope:'isolated-testnet',status:'installed',bundleSha256:imageSha256,
   entryPointSha256:request.entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256:sha('disposable')}));
 const proof=verifyModeledInstallation(image,modelBytes,{imageSha256,requestSha256,modelSha256},receipt,sha(receipt));
 const installation=verifiedInstallation(bindSlotPackage(proof,requestSha256,{
   PRISM_SLOT_PIN:slotSha256,PRISM_PACKAGE_DIR:packageDirectory,PRISM_PACKAGE_PIN:packageManifestSha256}));
 server=createServer(async(req,res)=>{
   try{
     assert.equal(req.headers.host,'127.0.0.1:'+server.address().port);
     const headers=new Headers(req.headers);
     for(const key of ['host','connection','content-length'])headers.delete(key);
     const chunks=[];for await(const c of req)chunks.push(c);
     const reply=await running.route.fetch(new Request(model.origin+req.url,{method:req.method,headers,
       body:chunks.length?Buffer.concat(chunks):undefined}));
     res.writeHead(reply.status,Object.fromEntries(reply.headers));
     res.end(Buffer.from(await reply.arrayBuffer()));
   }catch(e){failed=e;res.writeHead(500);res.end()}
 });
 mkdirSync(memberProfile,{mode:0o700});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const run=await enrollmentJourney({origin,identity:installation.ledger,memberProfile,
   restart:async()=>{await running.stop();running=await startWorkspace(workspace,operator);restarts++}});
 if(failed)throw failed;
 assert.equal(restarts,3);
 const member=run.browser.find(b=>b.finish==='click');
 const report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
   environment:{origin:model.origin,...enrollmentPackage(installation),candidateSha256:imageSha256,
     receiptSha256:sha(receipt),ledger:run.ledger,responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
   api:run.api,browser:run.browser};
 assert.equal(checkHostedReport(report,installation),true);
 const steward=generateKeyPairSync('ed25519'),stewardKey=steward.publicKey.export({format:'jwk'}).x;
 const verifiedPackage={...pins,receiptSha256:sha(receipt),kernelSha256:JSON.parse(image).manifest.sha256,
   entryPointSha256:request.entryPointSha256};
 const trust={verifiedPackage,installationSha256:sha(receipt),stewardKey,sequence:1,enrollment:report};
 let enrolledKey,approval;
 const observations=await observeMemberAcrossRestart({origin,profile:memberProfile,identity:installation.ledger,
   expectedHandle:member.handle,expectedKeyFingerprint:member.keyFingerprint,
   observeSession(account,who,enrolled){
     const checked=observeMemberSession(account,who,enrolled);
     enrolledKey??=who.publicKeyRaw;
     assert.equal(who.publicKeyRaw,enrolledKey);
     return checked;
   },
   async restart(){
     const change={installationBytes:receipt,directory,subject:'uor://'+member.handle,publicKeyRaw:enrolledKey};
     const payload=prepareStewardApproval(change,trust);
     const sig=sign(null,payload,steward.privateKey).toString('base64url');
     await assert.rejects(reopenApprovedMember(running.gateway,change,{...trust,sequence:2},sig),/Invalid steward signature/);
     running.gateway.assertCurrent(verifiedPackage,directory);
     approval=await reopenApprovedMember(running.gateway,change,trust,sig);
   }});
 assert.equal(approval.receipt.signatureVerified,true);
 const {before,after}=observations;
 assert.deepEqual(before.session.accountRead,after.session.accountRead);
 assert.equal(before.session.effectiveRoleRead.role,'member');
 assert.equal(after.session.effectiveRoleRead.role,'maintainer');
 assert.equal(before.readback.responsesOffLedger+after.readback.responsesOffLedger,0);
 assert.deepEqual(resolver.unknown,[]);
 if(failed)throw failed;
 await running.stop();
 await recoverWorkspace(workspace,operator,true);
 console.log('Disposable enrollment',run.responsesChecked,'responses,',restarts,'restarts, member transition',
   before.readback.responsesChecked+after.readback.responsesChecked,'checked, zero off ledger, retired');
}finally{
 server?.close();
 await running?.stop();
 rmSync(dir,{recursive:true,force:true});
}
