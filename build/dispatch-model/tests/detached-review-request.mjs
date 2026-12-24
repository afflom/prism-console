// Synthetic keys only. No release request is generated.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {authenticateReview,payloadType,signingBytes} from '../verifier/evidence-review.mjs';
import {verifiedRelease} from '../verifier/release-evidence-handoff.mjs';

const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const statement={fixture:'π'},payload=Buffer.from(JSON.stringify(statement));
const request=Buffer.concat([Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+payload.length+' '),payload]);
assert.deepEqual(request,signingBytes(payload));
const signature=data=>sign(null,data,privateKey).toString('base64');
const envelope={payloadType,publicKeyRaw:publicKey.export({format:'jwk'}).x,
 payloadBase64:payload.toString('base64'),signatureBase64:signature(request)};
const check=patch=>authenticateReview({...envelope,...patch},statement,publicKey);
assert.match(check({}),/^[a-f0-9]{64}$/);
assert.throws(()=>check({signatureBase64:signature(payload)}),/Invalid review signature/);
assert.throws(()=>check({publicKeyRaw:'other'}),/Reviewer differs/);
assert.throws(()=>check({payloadBase64:request.toString('base64')}),/Signed review differs/);
const dir=mkdtempSync(join(tmpdir(),'review-framing-'));
try{
 writeFileSync(join(dir,'statement.json'),payload);
 writeFileSync(join(dir,'request.pae'),Buffer.concat([request,Buffer.from('\n')]));
 await assert.rejects(verifiedRelease({},'unused',dir,'unused'),/Different DSSE signing request/);
}finally{rmSync(dir,{recursive:true})}
console.log('Detached envelope verified, four invalid inputs refused');
