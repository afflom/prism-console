// Cross-verifier J-32 comparison between #12 (prism.provider-link.hosted.v1)
// and #27 (prism.provider-recovery.v1) using disposable inputs only.
// Optional flags:
//   --provider-link <path/to/verifier/provider-link.mjs>
//   --isolated <path/to/docs/evidence/provider-link-hosted.json>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
import {providerJourney,checkProviderRecovery,sealProviderEvent,projectProviderLinkReport} from '../verifier/provider-recovery.mjs';

const option=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1];};
const providerLinkPath=option('provider-link');
const isolatedPath=option('isolated');

const short=label=>'sha256:'+sha(Buffer.from('j32-compare:'+label)).slice(0,16);
const full=label=>sha(Buffer.from('j32-compare:'+label));
const imageSha256=full('image');
const slotSha256=full('slot');
const installationSha256=full('installation');
const ledgerSha256=full('ledger');
const linkedSession=full('linked-session');
const initialBrowser=full('browser-a');
const recoveryBrowser=full('browser-b');
const freshBrowser=full('browser-c');
const freshSession=full('fresh-session');
const initialAttempt=full('attempt-1');
const freshAttempt=full('attempt-2');
const initialProof=full('proof-1');
const freshProof=full('proof-2');
const issuer='https://accounts.google.com';
const revokedReason='Google account link was revoked or is not verified';

const subject={
  imageSha256,
  slotSha256,
  ledger:{
    publisher:'uor://uor.foundation',
    installationSha256,
    ledgerSha256
  }
};
const record={
  type:'prism.browser.observation.v1',
  id:providerJourney,
  subject,
  session:{id:initialBrowser},
  facts:{
    provider:'Google',
    tokenSource:'live',
    issuerVerified:true,
    audienceVerified:true,
    subjectVerified:true,
    nonceVerified:true,
    unprovedEmailIsContactOnly:true,
    linkedSession,
    revokedSession:linkedSession,
    afterUnlink:401
  }
};
const receipt=sha(Buffer.from(canonical(record)));

const owner=short('owner'),providerSubject=short('google-subject'),contact=short('contact'),verifiedEmail=short('verified-email');
const baseEvent={ledgerHeader:ledgerSha256,issuer,providerSubject,owner};
const linkedEvent={...baseEvent,session:linkedSession,attempt:initialAttempt,proof:initialProof};
const denied={status:401,reason:revokedReason};

function makeReport(overrides={}){
  const events=[
    sealProviderEvent({...linkedEvent,action:'provider-login',browser:initialBrowser,status:200}),
    sealProviderEvent({...baseEvent,action:'recover',browser:recoveryBrowser,verified:1,unverifiedContact:contact,providerLinked:true}),
    sealProviderEvent({...baseEvent,action:'unlink',browser:recoveryBrowser,verified:0,unverifiedContact:contact,providerLinked:false,ownerAuthenticated:true}),
    sealProviderEvent({...linkedEvent,action:'existing-mcp',browser:initialBrowser,...denied}),
    sealProviderEvent({...baseEvent,action:'fresh-login',browser:freshBrowser,session:freshSession,attempt:freshAttempt,proof:freshProof,...denied})
  ];
  return {
    type:'prism.provider-link.hosted.v1',
    scope:'publisher-testnet',
    journey:providerJourney,
    issuer,
    environment:{
      mode:'supplied-origin',
      candidateSha256:imageSha256,
      ledger:{
        kind:'publisher-testnet',
        publisher:'uor://uor.foundation',
        installationSha256,
        ledgerSha256
      },
      responsesChecked:33,
      responsesOffLedger:0
    },
    facts:{
      provider:'Google',
      tokenSource:'live',
      issuerVerified:true,
      audienceVerified:true,
      subjectVerified:true,
      nonceVerified:true,
      unprovedEmailIsContactOnly:true,
      separateBrowserRecovery:true,
      verifiedIdentitiesBeforeUnlink:1,
      contactIdentitiesBeforeUnlink:1,
      identitiesLinkedBeforeUnlink:true,
      verifiedIdentitiesAfterUnlink:0,
      contactIdentitiesAfterUnlink:1,
      identitiesLinkedAfterUnlink:false,
      ownerKeyStillAuthenticated:true,
      linkedSession,
      revokedSession:linkedSession,
      afterUnlink:401,
      freshProviderProofDistinct:true,
      freshProviderLoginStatus:401,
      existingMcpProviderStatus:401
    },
    owner,
    providerSubject,
    contact,
    verifiedEmail,
    events,
    redaction:'Disposable synthetic J-32 comparison; no credentials or raw identities.',
    ...overrides
  };
}

// 1. Verify the same 5 events satisfy both #12 (when supplied) and #27 via projection.
const shared=makeReport();
let crossChecked=false;
if(providerLinkPath){
  const mod=await import(pathToFileURL(providerLinkPath).href);
  assert.equal(mod.checkProviderLinkReport(shared),true,'#12 checkProviderLinkReport rejected shared report');
  crossChecked=true;
}
const projected=projectProviderLinkReport(shared,record,receipt);
checkProviderRecovery(projected,record,receipt);
// Confirm original sealed #12 event traces, distinct IDs, 401s, and ledger binding are preserved verbatim.
assert.deepEqual(projected.events.map(e=>e.trace),shared.events.map(e=>e.trace));
assert.equal(projected.events[3].status,401);
assert.equal(projected.events[4].status,401);
assert.ok(projected.events.every(e=>e.ledgerHeader===ledgerSha256));
assert.match(projected.owner,/^[0-9a-f]{64}$/);
assert.match(projected.providerSubject,/^[0-9a-f]{64}$/);
assert.match(projected.contact,/^[0-9a-f]{64}$/);
// Domain-binding: changing receipt must produce distinct opaque fingerprints.
const altProjected=projectProviderLinkReport(shared,record,full('other-receipt'));
assert.notEqual(altProjected.owner,projected.owner);
assert.notEqual(altProjected.providerSubject,projected.providerSubject);
assert.notEqual(altProjected.contact,projected.contact);

// 2. Confirm isolated local #12 report (4e5455e2 shape + actual file when --isolated supplied)
//    cannot count as a hosted #27 receipt even after relabeling.
const isolatedLedger=full('isolated-in-memory-ledger');
const isolatedFixture={
  ...structuredClone(shared),
  scope:'isolated-local-live-provider',
  environment:{
    mode:'local-http-server',
    candidateSha256:imageSha256,
    ledger:{kind:'local-in-memory',ledgerSha256:isolatedLedger},
    responsesChecked:33,
    responsesOffLedger:0,
    tokeninfoRequests:4
  },
  events:shared.events.map(e=>sealProviderEvent({...e,ledgerHeader:isolatedLedger}))
};
const isolatedSamples=[isolatedFixture];
if(isolatedPath){
  const actual=JSON.parse(fs.readFileSync(isolatedPath,'utf8'));
  if(providerLinkPath){
    const mod=await import(pathToFileURL(providerLinkPath).href);
    assert.equal(mod.checkProviderLinkReport(actual),true,'actual isolated report should pass #12 isolated check');
  }
  isolatedSamples.push(actual);
}
let isolatedRefused=0;
for(const sample of isolatedSamples){
  assert.throws(()=>checkProviderRecovery(sample,record,receipt));
  isolatedRefused++;
  assert.throws(()=>projectProviderLinkReport(sample,record,receipt));
  isolatedRefused++;
  const relabeledScope={...structuredClone(sample),scope:'publisher-testnet'};
  assert.throws(()=>projectProviderLinkReport(relabeledScope,record,receipt));
  isolatedRefused++;
  const relabeledFull=structuredClone(sample);
  relabeledFull.scope='publisher-testnet';
  relabeledFull.environment={
    mode:'supplied-origin',
    candidateSha256:imageSha256,
    ledger:{kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256,ledgerSha256},
    responsesChecked:sample.environment.responsesChecked,
    responsesOffLedger:0
  };
  assert.throws(()=>projectProviderLinkReport(relabeledFull,record,receipt));
  isolatedRefused++;
}

// 3. Negative mutations over the shared 5-event report (re-sealing where testing semantics).
const reseal=r=>{r.events=r.events.map(sealProviderEvent);return r;};
const mutations=[
  r=>{r.scope='isolated-live-provider';},
  r=>{r.environment.mode='local-http-server';},
  r=>{r.environment.ledger.kind='isolated-ledger';},
  r=>{r.environment.ledger.publisher='uor://other';},
  r=>{r.environment.ledger.ledgerSha256=full('other-ledger');},
  r=>{r.environment.ledger.installationSha256=full('other-install');},
  r=>{r.environment.ledger.installationSha256=r.environment.ledger.ledgerSha256;},
  r=>{r.environment.candidateSha256=full('other-image');},
  r=>{r.environment.responsesOffLedger=1;},
  r=>{r.facts.tokenSource='fixture';},
  r=>{r.facts.linkedSession=full('other-session');},
  r=>{r.facts.afterUnlink=200;},
  r=>{r.events[0].trace=full('broken-trace');},
  r=>{r.providerSubject=r.owner;r.events.forEach(e=>{e.providerSubject=r.owner;});reseal(r);},
  r=>{r.contact=r.verifiedEmail;r.events[1].unverifiedContact=r.verifiedEmail;r.events[2].unverifiedContact=r.verifiedEmail;reseal(r);},
  r=>{r.events[4].proof=r.events[0].proof;reseal(r);},
  r=>{r.events[4].session=r.events[0].session;reseal(r);},
  r=>{r.events[4].attempt=r.events[0].attempt;reseal(r);},
  r=>{r.events[4].browser=r.events[1].browser;reseal(r);},
  r=>{r.events[4].ledgerHeader=full('other-ledger');reseal(r);},
  r=>{r.events[4].status=200;reseal(r);},
  r=>{r.events[4].reason='expired';reseal(r);},
  r=>{r.events[3].status=200;reseal(r);},
  r=>{r.events[2].ownerAuthenticated=false;reseal(r);},
  r=>{r.events.pop();},
  r=>{r.redaction='contains email user@example.org';},
  r=>{r.redaction='contains Bearer secret';},
  r=>{r.redaction='contains eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.sig';}
];
let refused=0;
for(const mutate of mutations){
  const copy=structuredClone(shared);
  mutate(copy);
  assert.throws(()=>projectProviderLinkReport(copy,record,receipt));
  refused++;
}
// Direct checkProviderRecovery must reject raw short #12 report.
assert.throws(()=>checkProviderRecovery(shared,record,receipt));

console.log(JSON.stringify({
  scope:'Disposable synthetic J-32 cross-verifier comparison only; no live sign-in or hosted credit.',
  crossCheckedWithProviderLinkMjs:crossChecked,
  actualIsolatedFileChecked:Boolean(isolatedPath),
  eventsCompared:projected.events.length,
  isolatedRefused,
  mutationsRefused:refused
},null,2));

// Intercept every request. Exercise the same capture code as the hosted
// runner without saving a positive report or contacting a provider.
if(option('browser-image')){
 const {chromium}=await import('playwright');
 const {providerBrowser}=await import('./provider-browser.mjs');
 const bytes=fs.readFileSync(option('browser-image'));
 const origin='https://capture.test';
 const report=structuredClone(shared);
 report.environment.candidateSha256=sha(bytes);
 const installation={origin,imageSha256:sha(bytes),slotSha256,receiptSha256:installationSha256,ledger:report.environment.ledger};
 const capture=providerBrowser({installation,origin,bytes});
 assert.throws(()=>providerBrowser({installation,origin:'https://other.test',bytes}));
 assert.throws(()=>providerBrowser({installation,origin,bytes:Buffer.from('{}')}));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const open=async id=>{
     const page=await browser.newPage({serviceWorkers:'block'});
     await capture.attach(page,id);
     await page.route('**/*',route=>{
       const mcp=new URL(route.request().url()).pathname==='/mcp';
       const body=mcp?JSON.stringify({result:{structuredContent:{data:{updateUserAccount:true}}}}):
         `<button id="onb-tab-3">Providers</button><button id="onb-prov-google-btn">Google</button>
         <input id="onb-oidc-email-input"><button id="onb-link-oidc-btn">Save</button>
         <div id="onb-linked-list"></div><button id="acct-oidc-link-btn">Link</button>
         <script>for(const id of ['onb-link-oidc-btn','acct-oidc-link-btn']){
           document.getElementById(id).onclick=async()=>{
             await fetch('/mcp',{method:'POST',body:JSON.stringify({query:'mutation { updateUserAccount(input:{}) }'})});
             document.getElementById('onb-linked-list').textContent='Contact (unverified)';
           };
         }</script>`;
       return route.fulfill({body,contentType:mcp?'application/json':'text/html',headers:{'x-prism-ledger':ledgerSha256}});
     });
     await page.goto(origin+'/#account');
     await page.evaluate(()=>fetch('/mcp',{method:'POST'}).then(r=>r.text()));
     return page;
   };
   const first=await open(initialBrowser);
   await assert.rejects(capture.attach(first,full('duplicate')),/Reused/);
   await capture.contact(first,'contact@example.test');
   await open(recoveryBrowser);
   await open(freshBrowser);
   const saved=new Map();
   const writeCanonical=value=>{
     const data=Buffer.from(canonical(value)),hash=sha(data);
     assert.ok(!data.toString().includes('contact@example.test'));
     saved.set(hash,value);
     return {hash,bytes:data};
   };
   const store={writeCanonical,writeNamed:(_,value)=>writeCanonical(value)};
   await assert.rejects(capture.finish(report,store),/Missing required journey step evidence/);
   await first.locator('#acct-oidc-link-btn').click();
   const mismatch=structuredClone(report);
   mismatch.events[1].browser=mismatch.events[2].browser=full('unrelated');
   await assert.rejects(capture.finish(reseal(mismatch),store));
   assert.equal(saved.size,0);
   const pin=await capture.finish(report,store);
   const [row]=saved.get(pin).rows;
   assert.equal(saved.get(row.receipt).steps.length,6);
   assert.equal(saved.get(row.providerReview).events.length,5);
   console.log('Intercepted J-32 capture passed with six graph steps and five recovery events');
 }finally{await browser.close()}
}
