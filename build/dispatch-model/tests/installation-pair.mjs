// Disposable field comparisons, never a receipt from an operator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {installationRequest,rehearsalRequest,checkReceiptFields,verifyInstallation} from '../verifier/publisher-installation.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(canonical(x));
const inputs=[
 [process.argv[2]??'slot',installationRequest,'5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594'],
 ['rehearsal574',rehearsalRequest,'e7f782475d9f8d0c964a6755aad2b30deff25492a910557baa3eeaa5e468eb90']
].map(([dir,describe,requestSha256])=>{
 const read=file=>readFileSync('build/'+dir+'/'+file+'.json');
 const image=read('publisher-testnet'),request=describe(image);
 assert.ok(pack(request).equals(read('publisher-installation-request')));
 assert.equal(sha(pack(request)),requestSha256);
 const sample={type:'prism.publisher.installation.v1',publisher:request.publisher,
   scope:request.scope,status:'installed',requestSha256,bundleSha256:request.imageSha256,
   entryPointSha256:request.entryPointSha256,ledgerSha256:sha('private'),
   slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')};
 return {request,image,sample};
});
for(const [a,b] of [inputs,[...inputs].reverse()]){
 const check=value=>checkReceiptFields(a.request,pack(value),sha(pack(value)));
 assert.equal(check(a.sample),undefined);
 for(const key of ['requestSha256','bundleSha256','entryPointSha256']){
   assert.throws(()=>check({...a.sample,[key]:b.sample[key]}),/Receipt differs/);
 }
 assert.throws(()=>check(b.sample),/Receipt differs/);
 assert.throws(()=>verifyInstallation(a.image,pack(b.sample),sha(pack(b.sample))));
}
// Even a self-consistent fixture for the rehearsal image is outside the
// operator pin, regardless of the receipt digest supplied by the caller.
const review=inputs[1];
assert.throws(()=>verifyInstallation(review.image,pack(review.sample),sha(pack(review.sample))));
console.log('Two package comparisons, eight field refusals, three installation refusals');
