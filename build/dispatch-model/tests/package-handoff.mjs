// Local controls only. All packages share the exact same request.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync,statSync,cpSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bindSlotPackage,verifyModeledInstallation} from '../verifier/publisher-installation.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const [base,media,shell,grants]=process.argv.slice(2);
const pins={imageSha256:'c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e',
 modelSha256:'ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8',
 requestSha256:'c8f6ec0e899e4ca1c87d7e86b87e54603d0280c9fd9bcbb68d30fea17d4b8658'};
const manifests=['f6774b79c800f5dc77e6d4db448997f9e94b823633f5d3cdc801c02235a271e0',
 '95223921313a975092d6ef535afe76bde06728fddb6643d16b5a4fbd51a7910c',
 '37e57298135489b6f280532594e572b278a15ffb91adfd3c22f0173db4d5aa5a'];
const image=join(shell,'publisher-testnet.json'),model='tests/peer-origin.json';
const request=JSON.parse(readFileSync(join(shell,'publisher-installation-request.json')));
const proof=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:request.publisher,scope:request.scope,
 status:'installed',requestSha256:pins.requestSha256,bundleSha256:pins.imageSha256,entryPointSha256:request.entryPointSha256,
 ledgerSha256:sha('ledger'),slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')}));
const installed=verifyModeledInstallation(readFileSync(image),readFileSync(model),pins,proof,sha(proof));
const env={PRISM_PACKAGE_DIR:shell,PRISM_PACKAGE_PIN:manifests[2],PRISM_SLOT_PIN:installed.slotSha256};
const check=change=>bindSlotPackage(installed,pins.requestSha256,{...env,...change});
const variants=[base,media,shell];
if(grants){
 variants.push(grants);
 manifests.push('d3955852a00bd084fe27829ad5ae474a69c019d0d6f77cc4c11eaa4616c199be');
}
for(const [i,path] of variants.entries())for(const [j,pin] of manifests.entries()){
 const run=()=>check({PRISM_PACKAGE_DIR:path,PRISM_PACKAGE_PIN:pin});
 if(i===j)assert.deepEqual(run(),{...installed,requestSha256:pins.requestSha256,packageManifestSha256:pin});
 else assert.throws(run,/Wrong package variant/);
}
const dir=mkdtempSync(join(tmpdir(),'package-control-'));
try{
 const altered=join(dir,'changed');
 cpSync(shell,altered,{recursive:true});
 appendFileSync(join(altered,'pinned.mjs'),' ');
 assert.throws(()=>check({PRISM_PACKAGE_DIR:altered}),/differ/);
 const input=join(dir,'receipt.json'),output=join(dir,'checked.json');
 writeFileSync(input,proof);
 function invoke(change){
   const result=spawnSync(process.execPath,['tests/publisher-installation.mjs','--model',input,output],{encoding:'utf8',
     env:{PRISM_REQUEST_PIN:pins.requestSha256,PRISM_MODEL_PIN:pins.modelSha256,PRISM_IMAGE_PIN:pins.imageSha256,
       PRISM_TESTNET_IMAGE:image,PRISM_TESTNET_MODEL:model,PRISM_RECEIPT_PIN:sha(proof),...env,...change}});
   assert.equal(result.stdout,'');
   assert.ok(!result.stderr.includes(dir));
   return result.status;
 }
 for(const change of [{PRISM_PACKAGE_DIR:base},{PRISM_PACKAGE_DIR:media},{PRISM_SLOT_PIN:sha('other')},
   {PRISM_PACKAGE_DIR:altered},...Object.keys(env).map(k=>({[k]:undefined}))]){
   assert.equal(invoke(change),1);assert.ok(!existsSync(output));
 }
 assert.equal(invoke({}),0);
 assert.equal(statSync(output).mode&0o077,0);
 assert.equal(readFileSync(output,'utf8'),canonical(check({})));
 assert.equal(invoke({}),1);
 console.log(variants.length+' matched variants, '+variants.length*(variants.length-1)+' cross-pairs, changed bytes and eight CLI refusals. Fixture only.');
}finally{rmSync(dir,{recursive:true,force:true})}
