import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {installationRequest,verifyInstallation} from '../verifier/publisher-installation.mjs';
import {observePublisherLedger} from '../verifier/publisher-ledger.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync('build/publisher-testnet.json');
const [receipt,pin]=process.argv.slice(2);
if(receipt){
 const result=verifyInstallation(raw,readFileSync(receipt),pin);
 console.log(JSON.stringify(result,null,2));
}else{
 const request=installationRequest(raw);
 const requestSha256=sha(canonical(request));
 assert.equal(request.partCount,220);
 assert.equal(request.entryPointSha256,'2f5f35a132d5deceea694e2474ed9d9c47a2478442f851c49931ef132c5e4611');
 writeFileSync('build/publisher-installation-request.json',canonical(request));
 // Disposable observation only. No test receipt is saved or promoted.
 const sample={type:'prism.publisher.installation.v1',publisher:request.publisher,
   scope:'isolated-testnet',status:'installed',requestSha256,bundleSha256:request.imageSha256,
   entryPointSha256:request.entryPointSha256,ledgerSha256:sha('private'),
   slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')};
 const bytes=Buffer.from(canonical(sample)),pin=sha(bytes);
 const result=verifyInstallation(raw,bytes,pin);
 assert.equal(result.ledger.installationSha256,pin);
 assert.equal(result.imageSha256,sha(raw));
 if(process.env.PRISM_REVIEW_VERIFIER){
   const {installationReceipt}=await import(process.env.PRISM_REVIEW_VERIFIER);
   assert.deepEqual(installationReceipt(result.ledger,bytes),{
     installationSha256:pin,ledgerSha256:sample.ledgerSha256,
     bundleSha256:result.imageSha256,entryPointSha256:request.entryPointSha256
   });
   assert.throws(()=>installationReceipt(result.ledger,Buffer.from(canonical({...sample,bundleSha256:sha('other')}))));
   console.log('Shared receipt accepted by independent review and altered bytes refused');
 }
 const observe=id=>observePublisherLedger(result.ledger,new Headers({'x-prism-ledger':id}));
 assert.deepEqual(observe(sample.ledgerSha256),result.ledger);
 assert.throws(()=>observe(sha('different')));
 assert.throws(()=>verifyInstallation(raw,bytes,request.imageSha256));
 assert.throws(()=>verifyInstallation(Buffer.from('{}'),bytes,pin));
 const altered=[
   {publisher:'other'},{scope:'stable'},{status:'staged'},{bundleSha256:request.recovery.imageSha256},
   {entryPointSha256:request.recovery.entryPointSha256},{requestSha256:sha('other')},
   {slotSha256:undefined},{ledgerSha256:sample.slotSha256},{ledgerSha256:request.imageSha256},
   {recoveryReportSha256:'0'.repeat(64)},{bindingValue:'unexpected'},{type:'other'}
 ];
 for(const changes of altered){
   const body=Buffer.from(canonical({...sample,...changes}));
   assert.throws(()=>verifyInstallation(raw,body,sha(body)));
 }
 const substituted=Buffer.from(canonical({...sample,ledgerSha256:sha('other')}));
 assert.throws(()=>verifyInstallation(raw,substituted,pin));
 console.log({requestSha256,refused:altered.length+4});
}
