// Check exact, pinned migration images without treating a bootstrap as an
// independent reproduction from a publisher workspace.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
import {identify} from '../verifier/subject.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {checkTranscript,projectWitness} from '../verifier/release-evidence.mjs';
import {runAdmission} from '../verifier/evidence-review.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=name=>readFileSync('build/'+name+'.json');
const pins={
 'routed-headers':'6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9',
 'successor-policy':'9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a',
 'authority-parts':'91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2',
 'identity-observations':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354',
 'directory-transaction':'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de',
 'transaction-editor':'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e',
 'issuer-requests':'493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e',
 'issuer-registration':'d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56',
 'issuer-browser-checks':'5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757',
 'live-version':'4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba',
 'live-continuity':'f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6',
 'edge-response':'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e',
 'catalog-locals':'6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4',
 'combined-live':'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 'combined-account-views':'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 'issuer-transport':'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',
 'json-headers':'d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a',
 'peer-address':'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65',
 'owner-fixed':'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef',
 'authority-trust':'a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1',
 'authority-trust-edited':'42b75873b792c08750132b6bf424d5aa6d3808e81e62055de86d236d61a5ed41',
 'publisher-studio-ownership':'0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d',
 'compact-browser':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d',
 'short-scopes':'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584',
 'lexical':'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc',
 'measurement-combined':'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547',
 'selection-measurement-combined-short':'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600',
 'edge-calls':'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408',
 'combined-handoff':'1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',
 'publisher-combined-view':'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703'
};
const image=process.argv[2];
assert.ok(Object.hasOwn(pins,image));
const raw=read(image),candidate=JSON.parse(raw);
assert.equal(sha(raw),pins[image]);
const doc=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const component=assembleComponent(doc('prism-runtime-library').kernel,doc('prism-workspace-source'),Buffer.from(candidate.wasmBase64,'base64'));
const identified=identify(raw.toString(),component);
assert.equal(identified.reviewSubject.kernelSha256,candidate.manifest.sha256);
const context={candidate,identified,catalog:doc('standards-catalog')};
const previous=JSON.parse(readFileSync('../../docs/evidence/standards-report.json'));
assert.throws(()=>projectWitness(context,previous),/another review subject/);
const capacity=measureEvidenceCapacity(candidate);
const admission=await runAdmission(candidate,identified.reviewSubject);
assert.deepEqual(admission.evaluations.filter(r=>!r.admissible).map(r=>r.rank),[28,30,32]);
const review=JSON.parse(read(image+'-capability-transcript-report'));
const body=read(image+'-capability-conformance-transcript').toString();
const capability=checkTranscript(context,raw,review.report,body);
assert.deepEqual(capability.failed,['runtime.accepted']);
assert.equal(capability.allChecksPassed,false);
const original=JSON.parse(read('capability-transcript-report'));
assert.throws(()=>checkTranscript(context,raw,original.report,body),/another bundle/);
const result={scope:'Local migration image with pending evidence. No publisher attestation or independent workspace reconstruction.',
 image,sha256:sha(raw),identified,capacity,admission,capability,checks:review.candidate.checkCount,
 refused:review.rejected.length,previousReportsRejected:['standards','capabilities'],releaseReady:false};
writeFileSync('build/'+image+'-review.json',JSON.stringify(result,null,2)+'\n');
console.log(image,capability);
