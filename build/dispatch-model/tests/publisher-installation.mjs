import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dirname,relative,sep} from 'node:path';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {bindSlotPackage,installationRequest,verifyInstallation,verifyModeledInstallation} from '../verifier/publisher-installation.mjs';
import {observePublisherLedger} from '../verifier/publisher-ledger.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
// Use the same reviewed inputs as the browser recorder. A modeled run must
// never fall back to the historical operator image or derive its own pins.
const [receipt,pin]=process.argv.slice(2);
const raw=receipt==='--model'?null:readFileSync('build/publisher-testnet.json');
if(receipt==='--model'){
 try{
   const [input,output]=process.argv.slice(3);
   assert.ok(input&&output&&process.argv.length===5);
   const root=realpathSync(new URL('../../../',import.meta.url));
   const outside=path=>{
     const rel=relative(root,realpathSync(path));
     return rel==='..'||rel.startsWith('..'+sep);
   };
   assert.ok(outside(input)&&outside(dirname(output)));
   const {PRISM_TESTNET_MODEL,PRISM_TESTNET_IMAGE,PRISM_MODEL_PIN,PRISM_IMAGE_PIN,
     PRISM_REQUEST_PIN,PRISM_RECEIPT_PIN}=process.env;
   const pins={modelSha256:PRISM_MODEL_PIN,imageSha256:PRISM_IMAGE_PIN,requestSha256:PRISM_REQUEST_PIN};
   for(const pin of [...Object.values(pins),PRISM_RECEIPT_PIN])assert.match(pin,/^[a-f0-9]{64}$/);
   const verified=verifyModeledInstallation(readFileSync(PRISM_TESTNET_IMAGE),
     readFileSync(PRISM_TESTNET_MODEL),pins,readFileSync(input),PRISM_RECEIPT_PIN);
   const packaging=['PRISM_PACKAGE_DIR','PRISM_PACKAGE_PIN','PRISM_SLOT_PIN'];
   const result=packaging.some(k=>Object.hasOwn(process.env,k))?
     bindSlotPackage(verified,pins.requestSha256,process.env):verified;
   writeFileSync(output,canonical(result),{mode:0o600,flag:'wx'});
 }catch{
   // Do not include raw assertion diffs, local paths or private receipt data.
   console.error('Modeled installation refused. Check the private receipt, reviewed inputs and new output path.');
   process.exitCode=1;
 }
}else if(receipt){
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
