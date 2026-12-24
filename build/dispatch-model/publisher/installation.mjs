// Private handoff. Only the configured operator's public key is trusted.
// The receipt stays byte-compatible with existing hosted consumers.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {verifyCommonInstallation,verifyModeledInstallation,bindSlotPackage} from '../verifier/publisher-installation.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=x=>Buffer.from(canonical(x));
const publisher='uor://uor.foundation';
const parent='4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01';
function statement(pins,receipt){
 return bytes({type:'prism.publisher.testnet-installation.v1',publisher,scope:'isolated-testnet',
   changeStable:false,pins,receiptSha256:sha(receipt)});
}
export function verifyHandoff({packageDirectory,modelBytes,authorizationKey,oauthKeys},pins,{receipt,recovery,signature}){
 const key=createPublicKey({key:authorizationKey,format:'jwk'});
 assert.equal(key.asymmetricKeyType,'ed25519');
 const raw=Buffer.from(signature,'base64url');
 assert.equal(raw.toString('base64url'),signature);
 assert.ok(verify(null,statement(pins,receipt),key,raw),'Unauthenticated installation');
 const image=readFileSync(join(packageDirectory,'publisher-testnet.json'));
 const request=JSON.parse(readFileSync(join(packageDirectory,'publisher-installation-request.json')));
 const archive=readFileSync(join(packageDirectory,'recovery-1.51.0.json'));
 const shared=Object.hasOwn(request,'oauthJwksSha256');
 assert.equal(shared,oauthKeys!==undefined,'Wrong authorization binding mode');
 const reviewed={...pins,modelSha256:request.modelSha256};
 const proof=shared?verifyCommonInstallation(image,modelBytes,oauthKeys,reviewed,receipt,sha(receipt),archive):
   verifyModeledInstallation(image,modelBytes,reviewed,receipt,sha(receipt),archive);
 assert.equal(proof.recoveryReportSha256,sha(recovery),'Unrelated recovery report');
 assert.equal(proof.ledger.ledgerSha256,pins.ledgerSha256);
 assert.equal(proof.origin,pins.origin);
 const {interrupted,restored,restarted}=JSON.parse(recovery);
 assert.ok(bytes({type:'prism.publisher.testnet-recovery.v1',interrupted,restored,restarted}).equals(recovery));
 assert.deepEqual(interrupted,pins);
 assert.deepEqual(restarted,pins);
 assert.deepEqual(restored,{imageSha256:parent,bytes:archive.length});
 return bindSlotPackage(proof,pins.requestSha256,{PRISM_SLOT_PIN:pins.slotSha256,
   PRISM_PACKAGE_DIR:packageDirectory,PRISM_PACKAGE_PIN:pins.packageManifestSha256});
}
export async function issueHandoff(config,pins,recovered,restarted){
 const recovery=bytes({type:'prism.publisher.testnet-recovery.v1',...recovered,restarted});
 const {entryPointSha256}=JSON.parse(readFileSync(join(config.packageDirectory,'publisher-installation-request.json')));
 const {requestSha256,imageSha256,ledgerSha256,slotSha256}=pins;
 const receipt=bytes({type:'prism.publisher.installation.v1',publisher,scope:'isolated-testnet',
   status:'installed',requestSha256,bundleSha256:imageSha256,entryPointSha256,ledgerSha256,slotSha256,
   recoveryReportSha256:sha(recovery)});
 const signature=await config.authorize(statement(pins,receipt));
 const handoff={receipt,recovery,signature};
 const installed=verifyHandoff(config,pins,handoff);
 return {...handoff,installed};
}
