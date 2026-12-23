// In-memory checks for the redacted J-32 hosted report verifier. This is not
// live provider evidence and writes no report.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {googleIssuer,sealProviderEvent,checkProviderLinkReport} from '../verifier/provider-link.mjs';

const h=label=>crypto.createHash('sha256').update('j32-review synthetic '+label).digest('hex');
const d16=label=>'sha256:'+h(label).slice(0,16);
const ledger=h('ledger'),owner=d16('owner'),providerSubject=d16('provider subject');
const contact=d16('contact'),verifiedEmail=d16('verified email');
const proofA=h('proof A'),proofB=h('proof B'),attemptA=h('attempt A'),attemptB=h('attempt B');
const browserA=h('browser A'),browserB=h('browser B'),browserC=h('browser C');
const sessionA=h('linked session'),sessionB=h('fresh session');
const base={ledgerHeader:ledger,issuer:googleIssuer,providerSubject,owner};
const initial={...base,session:sessionA,attempt:attemptA,proof:proofA};
const denied={status:401,reason:'Google account link was revoked or is not verified'};
const control={
  type:'prism.provider-link.hosted.v1',scope:'isolated-local-live-provider',
  journey:'J-32-onboarding-oidc-link-and-verify',issuer:googleIssuer,
  environment:{mode:'local-http-server',candidateSha256:h('candidate'),
    ledger:{kind:'local-in-memory',ledgerSha256:ledger},
    responsesChecked:12,responsesOffLedger:0,tokeninfoRequests:2},
  facts:{provider:'Google',tokenSource:'live',issuerVerified:true,audienceVerified:true,
    subjectVerified:true,nonceVerified:true,unprovedEmailIsContactOnly:true,separateBrowserRecovery:true,
    verifiedIdentitiesBeforeUnlink:1,contactIdentitiesBeforeUnlink:1,identitiesLinkedBeforeUnlink:true,
    verifiedIdentitiesAfterUnlink:0,contactIdentitiesAfterUnlink:1,identitiesLinkedAfterUnlink:false,
    ownerKeyStillAuthenticated:true,linkedSession:sessionA,revokedSession:sessionA,afterUnlink:401,
    freshProviderProofDistinct:true,freshProviderLoginStatus:401,existingMcpProviderStatus:401},
  owner,providerSubject,contact,verifiedEmail,
  events:[
    sealProviderEvent({...initial,action:'provider-login',browser:browserA,status:200}),
    sealProviderEvent({...base,action:'recover',browser:browserB,verified:1,
      unverifiedContact:contact,providerLinked:true}),
    sealProviderEvent({...base,action:'unlink',browser:browserB,verified:0,
      unverifiedContact:contact,providerLinked:false,ownerAuthenticated:true}),
    sealProviderEvent({...initial,action:'existing-mcp',browser:browserA,...denied}),
    sealProviderEvent({...base,action:'fresh-login',browser:browserC,session:sessionB,
      attempt:attemptB,proof:proofB,...denied})
  ],
  redaction:'No provider tokens, bearer tokens, raw provider subjects, email addresses or personal contact data are recorded.'
};
assert.equal(checkProviderLinkReport(control),true);
const reseal=(report,index,mutate)=>{
  const event={...report.events[index]};
  mutate(event);
  report.events[index]=sealProviderEvent(event);
};
const faults={
  staleTrace:r=>{r.events[4].trace=h('other trace');},
  rawTokenLeak:r=>{r.redaction='Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ4In0.sig';},
  emailLeak:r=>{r.redaction='person@example.test';},
  tokenSourceFixture:r=>{r.facts.tokenSource='fixture';},
  offLedgerResponse:r=>{r.environment.responsesOffLedger=1;},
  noLiveTokeninfo:r=>{r.environment.tokeninfoRequests=0;},
  reusedFreshProof:r=>reseal(r,4,event=>{event.proof=proofA;}),
  reusedFreshSession:r=>reseal(r,4,event=>{event.session=sessionA;}),
  reusedFreshBrowser:r=>reseal(r,4,event=>{event.browser=browserB;}),
  freshProofSucceeded:r=>reseal(r,4,event=>{event.status=200;}),
  existingProofSucceeded:r=>reseal(r,3,event=>{event.status=200;}),
  reasonChanged:r=>reseal(r,4,event=>{event.reason='expired';}),
  unlinkOwnerLost:r=>reseal(r,2,event=>{event.ownerAuthenticated=false;}),
  unlinkContactChanged:r=>reseal(r,2,event=>{event.unverifiedContact=d16('other contact');}),
  eventLedgerChanged:r=>reseal(r,1,event=>{event.ledgerHeader=h('other ledger');}),
  missingEvent:r=>{r.events.pop();},
  extraEventField:r=>reseal(r,1,event=>{event.extra=true;}),
  wrongOwner:r=>{r.owner=d16('other owner');for(const event of r.events)event.owner=r.owner;},
  wrongScope:r=>{r.scope='publisher-testnet';}
};
for(const [name,mutate] of Object.entries(faults)){
  const changed=structuredClone(control);
  mutate(changed);
  assert.throws(()=>checkProviderLinkReport(changed),undefined,'hosted report fault not refused: '+name);
}
console.log('Synthetic J-32 hosted report accepted; '+Object.keys(faults).length+' altered report controls refused.');
