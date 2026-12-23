// Tie a publisher review to one release. The certified reviewer signs a single
// statement over the release, the reviewer certificate, the installation receipt
// and the whole review record, so replacing any of them needs a new signature.
// `trusted` holds what the operator verified over an independent authenticated
// channel: {installation, receipt, directory, reviewer, observations}. The last
// is the evidence that workspace-revision.mjs reported for this release when the
// operator checked the signed reports again. The record can never
// supply it. A receipt digest or a worker header alone establishes nothing.
import assert from 'node:assert/strict';
import {createHash,createPublicKey} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {authenticateReview,payloadType,signingBytes} from './evidence-review.mjs';
import {observePublisherLedger,publisherLedger} from './publisher-ledger.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),hex=/^[a-f0-9]{64}$/;
export const receiptType='prism.publisher.installation.v1';
const sessionSteps=['lineage','deposit','prepare','save','reopen','successor'];

// Read the reviewer from the publisher directory, never from a submission.
export function reviewerCertificate(directory,subject){
 assert.equal(directory?.type,'prism.publisher.directory.v1');
 assert.equal(directory.publisher,'uor://uor.foundation','Another publisher issued the directory');
 assert.ok(typeof subject==='string'&&subject.length>0,'No reviewer was named');
 const issued=directory.issuedCertificates.map(row=>row.certificate),rows=issued.filter(c=>c.subject===subject);
 assert.equal(rows.length,1,'The directory must name one reviewer');
 const [certificate]=rows,raw=certificate.publicKey?.raw;
 assert.equal(certificate.issuer,directory.publisher,'Another issuer certified the reviewer');
 assert.equal(certificate.revoked,false,'Reviewer certificate is revoked');
 assert.equal(certificate.role,'maintainer','Only a maintainer can review a release');
 assert.match(String(raw),/^[A-Za-z0-9_-]{43}$/,'Reviewer certificate has no Ed25519 key');
 // Compare key bytes, because base64url can spell the same key in several ways.
 const bytes=text=>Buffer.from(String(text),'base64url').toString('hex');
 assert.equal(Buffer.from(raw,'base64url').toString('base64url'),raw,'Reviewer key is not in canonical form');
 assert.ok(!issued.some(c=>c!==certificate&&bytes(c.publicKey?.raw)===bytes(raw)),'Another subject has the reviewer key');
 const publicKey=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:raw}});
 return {subject,certificateSha256:sha(canonical(certificate)),keySha256:sha(raw),spkiSha256:sha(publicKey.export({type:'spki',format:'der'})),publicKey};
}
// Open the receipt that the authenticated identity names by digest. Further
// fields, such as a recovery reference, are allowed because the digest fixes them.
export function installationReceipt(identity,bytes){
 const {publisher,installationSha256,ledgerSha256}=publisherLedger(identity);
 assert.equal(sha(bytes),installationSha256,'The receipt is not the authenticated installation');
 const receipt=JSON.parse(bytes);
 assert.equal(receipt.type,receiptType);assert.equal(receipt.publisher,publisher,'Another publisher issued the receipt');
 assert.equal(receipt.ledgerSha256,ledgerSha256,'The receipt names another ledger');
 for(const field of ['bundleSha256','entryPointSha256'])assert.match(String(receipt[field]),hex,'The receipt has no '+field);
 return {installationSha256,ledgerSha256,bundleSha256:receipt.bundleSha256,entryPointSha256:receipt.entryPointSha256};
}
// Wrap the transport of one reviewer session. Each response must come from the
// authenticated ledger. The installed bundle comes from the reviewer's report.
export function observeSession(step,identity,transport){
 let responses=0,refused=false;
 return {
  async transport(...args){const response=await transport(...args);
   try{observePublisherLedger(identity,response.headers)}catch(error){refused=true;throw error}
   responses++;return response;
  },
  finish(installation){assert.equal(refused,false,'The session reached another ledger');assert.ok(responses>0,'The session observed no response');return {step,installation,ledgerSha256:publisherLedger(identity).ledgerSha256,responses}}
 };
}
// All six reviewer sessions must observe one ledger. The second generation is
// reviewed on the first, and every other session on the parent of the first.
export function reviewSessions(sessions,[one,two],ledgerSha256){
 assert.deepEqual(sessions?.map(s=>s.step),sessionSteps,'A review session has no installation observation');
 for(const {step,installation,ledgerSha256:observed,responses} of sessions){
  assert.equal(installation,step==='successor'?two.installation:one.installation,'Session used another installation: '+step);
  assert.equal(observed,ledgerSha256,'Session used another ledger: '+step);
  assert.ok(Number.isInteger(responses)&&responses>0,'Session observed no response: '+step);
 }
}
export function publisherStatement(record,trusted){
 assert.ok(trusted,'A publisher review needs independently trusted inputs');
 const {generations:[one,two],evidence:{reopened,signer},publisher}=record;
 const reviewer=reviewerCertificate(trusted.directory,trusted.reviewer),installed=installationReceipt(trusted.installation,trusted.receipt);
 // The signed observations, the installation and the parent of the second
 // generation must all be the same release.
 const release=reopened.bundleSha256;
 assert.equal(installed.bundleSha256,release,'The installation runs another release');
 // Serving the generated translator as an asset leaves the old one in charge.
 assert.equal(installed.entryPointSha256,new Map(one.assets).get('/artifacts/edge-translator-shim.js'),'The installation runs another entry point');
 assert.equal(one.bundleSha256,release);assert.equal(two.installation,release,'The second generation started from another installation');
 assert.deepEqual([signer.subject,signer.key,reopened.reviewerSpkiSha256],[reviewer.subject,'sha256:'+reviewer.keySha256,reviewer.spkiSha256],'The signed observations come from another reviewer');
 // A failed check must stay visible, and a pass must have been checked again.
 const observed=['scope','bundleSha256','reviewSubjectBlake3','standards','capabilities','signatureVerified','reviewerSpkiSha256','releaseReady'];
 for(const field of observed)assert.deepEqual(reopened[field],trusted.observations?.[field],'The record differs from the checked observations: '+field);
 const {checks,passed,failed,engines,transports}=reopened.capabilities;
 assert.ok(checks>0&&passed+failed.length===checks,'The capability counts disagree');
 assert.deepEqual([engines,transports],[['native','portable'],['MCP','GraphQL']]);
 reviewSessions(publisher?.sessions,[one,two],installed.ledgerSha256);
 // Cover everything in the record except this signature and the derived verdict.
 const {review:_,publisher:{envelope,...sessions},...rest}=record;
 return {reviewer,installed,statement:{_type:'https://in-toto.io/Statement/v1',
  subject:[{name:'reviewed-bundle.json',digest:{sha256:release}},{name:'independent-review.json',digest:{sha256:sha(canonical({...rest,publisher:sessions}))}}],
  predicateType:'https://uor.foundation/predicates/prism-publisher-review/v1',
  predicate:{publisher:trusted.directory.publisher,reviewSubjectBlake3:reopened.reviewSubjectBlake3,
   reviewer:{subject:reviewer.subject,certificateSha256:reviewer.certificateSha256},installation:installed}}};
}
export function preparePublisherReview(record,trusted){
 const payload=Buffer.from(canonical(publisherStatement(record,trusted).statement));
 return {payloadType,payloadBase64:payload.toString('base64'),dssePaeBase64:signingBytes(payload).toString('base64')};
}
export function checkPublisherReview(record,trusted){
 const {reviewer,installed,statement}=publisherStatement(record,trusted);
 assert.ok(record.publisher.envelope,'The publisher review is not signed');
 authenticateReview(record.publisher.envelope,statement,reviewer.publicKey);
 return {...installed,reviewer:reviewer.subject,certificateSha256:reviewer.certificateSha256,signatureVerified:true,
  capabilitiesFailed:record.evidence.reopened.capabilities.failed,releaseReady:false};
}
