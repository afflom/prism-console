import {reviewHostedDelegation} from '../verifier/mcp-delegation.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {verifyReceipt} from '../verifier/publisher-receipt.mjs';
import {hostedDelegation,retainedConfiguration} from './mcp-delegation-hosted.mjs';
const {withDisposableWorkspace}=await import(resolve(process.argv[2],'tests/disposable-workspace.mjs'));
async function exercise(slot,enrollmentReport){
 const {pins,image,receipt,origin,request}=slot;
 const installed=verifyReceipt({image,receipt,request:Buffer.from(canonical(request)),
   receiptSha256:slot.installed.receiptSha256,ledgerSha256:pins.ledgerSha256});
 assert.equal(installed.requestSha256,pins.requestSha256);
 for(const field of ['origin','clientId','resource','redirectUri']){
   const changed=structuredClone(request);
   changed.authorization[field]='https://other.test';
   const data=Buffer.from(canonical(changed));
   const sha=x=>createHash('sha256').update(x).digest('hex');
   const replacement=Buffer.from(canonical({...JSON.parse(receipt),requestSha256:sha(data)}));
   assert.throws(()=>verifyReceipt({image,receipt:replacement,request:data,
     receiptSha256:sha(replacement),ledgerSha256:pins.ledgerSha256}));
 }
 let report=enrollmentReport;
 if(!report){
 const {enrollmentJourney}=await import(resolve(process.argv[3],'tests/enrollment-hosted.mjs'));
 const run=await enrollmentJourney({origin,identity:installed.ledger,memberProfile:slot.memberProfile,restart:()=>slot.restart()});
 console.log("Retained click profile");
 const {enrollmentPackage}=await import(resolve(process.argv[3],'verifier/enrollment-journey.mjs'));
 report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
   environment:{origin:slot.model.origin,...enrollmentPackage(slot.installed),candidateSha256:pins.imageSha256,
     receiptSha256:installed.receiptSha256,ledger:run.ledger,responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
   api:run.api,browser:run.browser};
 }
 const file=name=>resolve(slot.exportDirectory,name);
 const files={bridge:process.argv[2],enrollment:process.argv[3],installation:file('installation.json'),
   package:slot.packageDirectory,model:slot.modelPath,'authorization-key':file('public.json'),
   'member-report':file('enrollment.json'),'member-profile':slot.memberProfile,evidence:file('evidence')};
 writeFileSync(files['authorization-key'],canonical(slot.authorizationKey));
 writeFileSync(files['member-report'],canonical(report));
 const data=JSON.parse(readFileSync(files.installation));
 data.recovery.restarted.ledgerSha256='1'.repeat(64);
 writeFileSync(file('wrong.json'),canonical(data));
 await assert.rejects(retainedConfiguration(name=>name==='installation'?file('wrong.json'):files[name],origin),/Unrelated recovery/);
 const options=await retainedConfiguration(name=>files[name],origin);
 const {browser}=options;
 console.log("Reopened profile and verified identity");
 await assert.rejects(hostedDelegation({...options,base:'https://other.test',scope:'publisher-testnet'}),/Wrong installation origin/);
 await assert.rejects(hostedDelegation({...options,base:installed.origin,scope:'publisher-testnet',
   installed:{...installed,authorization:undefined}}),/Missing reviewed authorization/);

 try{
 const report=JSON.parse(await hostedDelegation({...options,browser}));
 const owner=report.result.accountAfterRevocation.whoAmI;
 assert.equal(owner.isMaintainer,!!enrollmentReport);
 if(enrollmentReport)for(const mutate of [
   r=>r.accountAfterRevocation.whoAmI.isDelegatedAgent=true,
   r=>r.accountAfterRevocation.whoAmI.keyFingerprint=r.agentKey,
   r=>r.ownerAuthority.accountKey=r.agentKey,
   r=>r.ownerAuthority.isMaintainer=false,
   r=>r.ownerAuthority.role='member',
   r=>delete r.ownerAuthority
 ]){
   const altered=structuredClone(report);
   mutate(altered.result);
   assert.throws(()=>reviewHostedDelegation(altered,installed,'local-rehearsal'));
 }
 const reason=browser.review(report).reason;
 assert.equal(reason,'Disposable SDK checks passed. Publisher run required.');
 console.log(reason);
 console.log('Disposable SDK delegation verified',report.environment.responsesChecked,'ledger headers');
 }finally{await browser.close()}
}
if(process.argv[4]){
 const {withApprovedMember}=await import(resolve(process.argv[2],'tests/on-demand-member.mjs'));
 await withApprovedMember(resolve(process.argv[3]),resolve(process.argv[4]),undefined,exercise);
}else await withDisposableWorkspace(exercise);
