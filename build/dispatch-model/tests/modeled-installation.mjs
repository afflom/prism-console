// Disposable receipts exercise the reader, without any publisher authority.
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
import {modeledRequest,verifyModeledInstallation,verifyInstallation,peerRequest} from '../verifier/publisher-installation.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(canonical(x));
const model=readFileSync('tests/review-origin.json'),raw=readFileSync('build/review-slot.json');
const pins={modelSha256:'8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
 imageSha256:'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998',
 requestSha256:'4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672'};
const other=readFileSync('build/isolated-peer.json'),bridge=readFileSync('tests/bridge-origin.json');
const request=modeledRequest(raw,model,pins);
assert.equal(sha(pack(request)),pins.requestSha256);
assert.equal(request.authorization.origin,'https://review.test');
function receipt(r){
 return pack({type:'prism.publisher.installation.v1',publisher:r.publisher,scope:r.scope,status:'installed',
   requestSha256:sha(pack(r)),bundleSha256:r.imageSha256,entryPointSha256:r.entryPointSha256,
   ledgerSha256:sha('ledger'),slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')});
}
const valid=receipt(request),foreign=receipt(peerRequest(other));
const check=(proof,p=pins)=>verifyModeledInstallation(raw,model,p,proof,sha(proof));
assert.equal(check(valid).imageSha256,pins.imageSha256);
assert.equal(check(valid).origin,'https://review.test');
assert.throws(()=>check(foreign),/Receipt differs/);
assert.throws(()=>check(valid,{...pins,requestSha256:sha('wrong')}),/Wrong reviewed request/);
assert.throws(()=>verifyModeledInstallation(raw,model,pins,valid,sha('stale')),/Unauthenticated/);
assert.throws(()=>verifyInstallation(raw,valid,sha(valid)));
assert.throws(()=>modeledRequest(raw,bridge,{...pins,modelSha256:sha(bridge)}),assert.AssertionError);
assert.throws(()=>modeledRequest(other,model,{...pins,imageSha256:sha(other)}),assert.AssertionError);
assert.throws(()=>readTestnetOrigin(bridge,pins.modelSha256),/Unreviewed/);
for(const mutate of [
 m=>m.peerAudience='https://bridge.test',m=>m.client.client_uri='https://bridge.test',
 m=>m.client.client_id='https://bridge.test/oauth/client-metadata.json',
 m=>m.client.redirect_uris.push('https://bridge.test/oauth/callback'),
 m=>m.client.client_secret='forbidden',m=>m.origin='http://review.test'
]){
 const changed=JSON.parse(model);
 mutate(changed);
 const bytes=pack(changed);
 assert.throws(()=>readTestnetOrigin(bytes,sha(bytes)),assert.AssertionError);
}
const stable=Buffer.from(model.toString().replaceAll('review.test','prism.uor.foundation'));
assert.throws(()=>readTestnetOrigin(stable,sha(stable)),/isolated HTTPS/);
console.log('Two origins, 14 refusals. Local receipt controls only.');

// The operator command consumes an independently supplied receipt digest.
// Only the temporary fixture below computes that digest from its own bytes.
const dir=mkdtempSync(join(tmpdir(),'modeled-receipt-'));
try{
 const input=join(dir,'receipt.json'),output=join(dir,'verified.json');
 writeFileSync(input,valid,{mode:0o600});
 const env={PRISM_TESTNET_MODEL:'tests/review-origin.json',PRISM_TESTNET_IMAGE:'build/review-slot.json',
   PRISM_MODEL_PIN:pins.modelSha256,PRISM_IMAGE_PIN:pins.imageSha256,PRISM_REQUEST_PIN:pins.requestSha256,
   PRISM_RECEIPT_PIN:sha(valid)};
 function invoke(change={},destination=output){
   const result=spawnSync(process.execPath,['tests/publisher-installation.mjs','--model',input,destination],
     {env:{...env,...change},encoding:'utf8'});
   assert.ifError(result.error);
   assert.equal(result.stdout,'');
   assert.ok(!result.stderr.includes(dir)&&!result.stderr.includes(sha(valid)));
   return result.status;
 }
 for(const key of Object.keys(env)){
   assert.equal(invoke({[key]:undefined}),1,key);
   assert.ok(!existsSync(output));
 }
 for(const key of ['PRISM_RECEIPT_PIN','PRISM_MODEL_PIN','PRISM_IMAGE_PIN','PRISM_REQUEST_PIN']){
   assert.equal(invoke({[key]:sha('wrong')}),1,key);
   assert.ok(!existsSync(output));
 }
 assert.equal(invoke({},'build/forbidden-verified.json'),1);
 assert.equal(invoke(),0);
 assert.ok(readFileSync(output).equals(pack(check(valid))));
 assert.equal(statSync(output).mode&0o077,0);
 assert.equal(invoke(),1);
 assert.ok(readFileSync(output).equals(pack(check(valid))));
 console.log('Private installation output verified. Missing inputs, changed pins, in-tree output and overwrite refused.');
}finally{rmSync(dir,{recursive:true,force:true})}
