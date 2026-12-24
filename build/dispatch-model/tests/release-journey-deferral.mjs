// Disposable synthetic regression for release-specific 1.52 deferred browser
// journey scope (#34#issuecomment-8033464498). Uses synthetic reports and
// disposable Ed25519 keys only; no live evidence or release signature exists.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {assembleComponent} from '../verifier/component.mjs';
import {payloadType,signingBytes,statementFor} from '../verifier/evidence-review.mjs';
import {releaseBinding,verifyReleaseSignature} from '../verifier/release-evidence.mjs';
import {resolveHandoffDeferral} from '../verifier/release-evidence-handoff.mjs';
import {
  checkJourneyShape,
  createJourneyDeferral,
  deferredProviderJourneys,
  journeyDigests,
  requireJourneys,
  validateJourneyDeferral,
  validateJourneyDeferralScope,
} from '../verifier/release-journeys.mjs';
import {identify} from '../verifier/subject.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const encode=obj=>Buffer.from(canonical(obj));

const raw=readFileSync('build/consent-inventory.json');
const imageSha256=sha(raw);
assert.equal(imageSha256,'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e');
const candidate=JSON.parse(raw);
const doc=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
const source=doc('prism-workspace-source');
const graph=doc('console-ui-model').userJourneys;
const contracts=source.graph.machineContracts;
const machineIds=JSON.parse(candidate.assets['/mcp-manifest.json'].bodyText).machineJourneys;
const shared=graph.filter(r=>machineIds.includes(r.id));
const expectedMachine=[...contracts,...shared].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
const component=assembleComponent(doc('prism-runtime-library').kernel,source,Buffer.from(candidate.wasmBase64,'base64'));
const identified=identify(raw.toString('utf8'),component);
const context={candidate,identified,assembly:{reviewedChild:imageSha256},catalog:doc('standards-catalog')};

const publisher=identified.reviewSubject.publisher;
const reviewer='uor://maintainer-fixture';
const pair=generateKeyPairSync('ed25519');
const publicKeyRaw=pair.publicKey.export({format:'jwk'}).x;
const directory={
  type:'prism.publisher.directory.v1',
  publisher,
  issuedCertificates:[{
    certificate:{
      subject:reviewer,issuer:publisher,role:'maintainer',revoked:false,
      publicKey:{raw:publicKeyRaw},
    },
  }],
};
const ledger={
  kind:'publisher-testnet',
  publisher,
  installationSha256:'a'.repeat(64),
  ledgerSha256:'b'.repeat(64),
};
const deferredSet=new Set(deferredProviderJourneys);
assert.deepEqual([...deferredProviderJourneys],[
  'J-28-multi-account-oidc-and-chatgpt-mcp-auth',
  'J-32-onboarding-oidc-link-and-verify',
  'J-33-onboarding-assistant-connect',
]);
assert.ok(!deferredSet.has('J-28-personal-prism-app-launch'),'J-28-personal-prism-app-launch must remain required');

const makeBrowserReport=()=>{
  const outcomes=graph.map(j=>{
    if(deferredSet.has(j.id)){
      return {
        id:j.id,
        postcondition:j.postcondition,
        steps:j.steps.map(control=>({control,observed:false})),
        status:'incomplete',
        sessionPassed:false,
        reason:'Deferred to Prism follow-up',
      };
    }
    return {
      id:j.id,
      postcondition:j.postcondition,
      steps:j.steps.map(control=>({control,observed:true})),
      status:'observed',
      sessionPassed:true,
      receipt:sha('receipt:'+j.id),
    };
  });
  const observed=outcomes.filter(r=>r.status==='observed').map(r=>r.id);
  const incomplete=outcomes.filter(r=>r.status==='incomplete').map(r=>r.id);
  return {
    bundleSha256:imageSha256,
    expected:graph.map(j=>j.id),
    outcomes,
    observed,
    sessionPassed:observed,
    incomplete,
    releaseReady:false,
    environment:{ledger:{...ledger}},
  };
};

const makeMachineReport=()=>({
  candidate:{sha256:imageSha256,kernelSha256:candidate.manifest.sha256},
  scope:'publisher-testnet',
  environment:{ledger:{...ledger}},
  inventory:{expected:expectedMachine.map(r=>r.id)},
  journeys:expectedMachine.map(r=>{
    const outcomeSha256=sha('machine:'+r.id);
    return {
      id:r.id,
      source:r.id==='MJ-38'?'userJourneys':'workspaceGraph.machineContracts',
      steps:r.steps,
      enginesAgree:true,
      outcomeSha256,
      native:{requests:2,outcomeSha256},
      portable:{requests:2,outcomeSha256},
    };
  }),
});

const browserObj=makeBrowserReport();
const machineObj=makeMachineReport();
const reports={browser:encode(browserObj),machine:encode(machineObj)};
const signed=journeyDigests(reports);
const followUp='PRISM-1.52-followup-provider-checks';
const capabilityReport={fixture:true};

// 1) Default strict path (no deferral) MUST STILL refuse 34/37.
assert.throws(
  ()=>checkJourneyShape(candidate,imageSha256,reports,signed,ledger),
  /Incomplete journey J-28-multi-account-oidc-and-chatgpt-mcp-auth/,
);
assert.throws(
  ()=>requireJourneys(candidate,imageSha256,reports,signed,ledger),
  /Incomplete journey J-28-multi-account-oidc-and-chatgpt-mcp-auth/,
);
const plainBinding=releaseBinding(context,{directory,reviewer,publicKey:pair.publicKey,capabilityReport,journeyReports:reports});
assert.equal(Object.hasOwn(plainBinding,'deferredJourneys'),false,'Default releaseBinding must stay unchanged');

// 2) Positive deferred path: validates 34/37 + 49/49 and binds deferral into DSSE statement.
const deferral=createJourneyDeferral({candidate,imageSha256,reviewer,journeyReports:reports,followUp});
checkJourneyShape(candidate,imageSha256,reports,signed,ledger,deferral);
const deferredBinding=releaseBinding(context,{
  directory,reviewer,publicKey:pair.publicKey,capabilityReport,journeyReports:reports,deferral,
});
assert.deepEqual(deferredBinding.deferredJourneys,deferral);

const files={
  standards:Buffer.from('{}'),
  capabilities:Buffer.from('{}'),
  issuance:Buffer.from('{}'),
  proof:Buffer.from('{}'),
  provenance:Buffer.from('{}'),
};
const finalBytes=raw;
const statement=statementFor(context,raw,files,finalBytes,deferredBinding);
const signStatement=stmt=>{
  const payload=Buffer.from(canonical(stmt));
  return {
    payloadType,
    publicKeyRaw,
    payloadBase64:payload.toString('base64'),
    signatureBase64:sign(null,signingBytes(payload),pair.privateKey).toString('base64'),
  };
};
const envelope=signStatement(statement);
const trust={directory,reviewer,publicKey:pair.publicKey,capabilityReport,journeyReports:reports,deferral};
const verifiedSig=verifyReleaseSignature(context,raw,trust,{files,final:finalBytes,envelope});
assert.deepEqual(verifiedSig.binding.deferredJourneys,deferral);
assert.equal(verifiedSig.signer.length,64);

// 3) Negative controls (22+ refusals).
const refused=[];
const mustFail=(name,fn,pattern)=>{
  assert.throws(fn,pattern??assert.AssertionError,name);
  refused.push(name);
};
const checkMutated=(name,mutateB,mutateM,mutateD,pattern)=>{
  const b=structuredClone(browserObj);
  const m=structuredClone(machineObj);
  const d=structuredClone(deferral);
  let led=structuredClone(ledger);
  if(mutateB)mutateB(b);
  if(mutateM)mutateM(m);
  if(mutateD)mutateD(d,b,m);
  const pairBuf={browser:encode(b),machine:encode(m)};
  const digests=journeyDigests(pairBuf);
  if(!mutateD){
    d.browserReportSha256=sha(pairBuf.browser);
    d.machineReportSha256=sha(pairBuf.machine);
  }
  mustFail(name,()=>checkJourneyShape(candidate,imageSha256,pairBuf,digests,led,d),pattern);
};

// Non-deferred browser journeys cannot be marked incomplete.
for(const requiredId of [
  'J-24-race-free-causal-consistency-and-preview',
  'J-28-personal-prism-app-launch',
  'J-29-zero-host-web-agent-release-handoff',
  'J-30-guided-onboarding-account-creation',
]){
  checkMutated('incomplete-'+requiredId,b=>{
    const row=b.outcomes.find(r=>r.id===requiredId);
    row.status='incomplete';
    row.sessionPassed=false;
    row.steps.forEach(s=>s.observed=false);
    delete row.receipt;
    b.observed=b.observed.filter(id=>id!==requiredId);
    b.sessionPassed=b.sessionPassed.filter(id=>id!==requiredId);
    b.incomplete.push(requiredId);
  });
}

// Deferred journeys cannot be swapped, dropped, extended, or misrepresented as passing.
checkMutated('swap-j33-for-j29',b=>{
  const j33=b.outcomes.find(r=>r.id==='J-33-onboarding-assistant-connect');
  j33.status='observed';j33.sessionPassed=true;j33.steps.forEach(s=>s.observed=true);j33.receipt=sha('r');
  const j29=b.outcomes.find(r=>r.id==='J-29-zero-host-web-agent-release-handoff');
  j29.status='incomplete';j29.sessionPassed=false;j29.steps.forEach(s=>s.observed=false);delete j29.receipt;
  b.incomplete=['J-28-multi-account-oidc-and-chatgpt-mcp-auth','J-32-onboarding-oidc-link-and-verify','J-29-zero-host-web-agent-release-handoff'];
  b.observed=b.outcomes.filter(r=>r.status==='observed').map(r=>r.id);
  b.sessionPassed=b.observed;
});
checkMutated('drop-deferred-id',null,null,d=>{d.deferred=d.deferred.slice(0,2)},/Unexpected deferred/);
checkMutated('add-fourth-deferred-id',null,null,d=>{d.deferred.push('J-29-zero-host-web-agent-release-handoff')},/Unexpected deferred/);
checkMutated('deferred-marked-observed',b=>{
  const row=b.outcomes.find(r=>r.id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth');
  row.status='observed';
},null,null,/must stay incomplete/);
checkMutated('deferred-sessionPassed-true',b=>{
  const row=b.outcomes.find(r=>r.id==='J-32-onboarding-oidc-link-and-verify');
  row.sessionPassed=true;
},null,null,/sessionPassed/);
checkMutated('deferred-step-observed',b=>{
  const row=b.outcomes.find(r=>r.id==='J-33-onboarding-assistant-connect');
  row.steps[0].observed=true;
},null,null,/steps must stay unobserved/);
checkMutated('deferred-has-receipt',b=>{
  const row=b.outcomes.find(r=>r.id==='J-33-onboarding-assistant-connect');
  row.receipt='c'.repeat(64);
},null,null,/must not carry a receipt/);
checkMutated('releaseReady-true-refused',b=>{b.releaseReady=true},null,null,/releaseReady:true/);

// Digest, version, parent, reviewer, followUp, and extra-field bindings.
checkMutated('bad-browser-digest',null,null,d=>{d.browserReportSha256='0'.repeat(64)},/browserReportSha256/);
checkMutated('bad-machine-digest',null,null,d=>{d.machineReportSha256='0'.repeat(64)},/machineReportSha256/);
checkMutated('wrong-imageSha256',null,null,d=>{d.imageSha256='0'.repeat(64)},/imageSha256/);
checkMutated('wrong-parentRevision',null,null,d=>{d.parentRevision='0'.repeat(64)},/parentRevision/);
checkMutated('wrong-version',null,null,d=>{d.version='1.51.0'},/version mismatch/);
checkMutated('empty-followUp',null,null,d=>{d.followUp='   '},/Empty deferral followUp/);
checkMutated('extra-deferral-field',null,null,d=>{d.extra=true},/Unexpected journey deferral fields/);

mustFail('wrong-reviewer-in-binding',()=>releaseBinding(context,{
  directory,reviewer,publicKey:pair.publicKey,capabilityReport,journeyReports:reports,
  deferral:{...deferral,reviewer:'uor://other-maintainer'},
}),/reviewer mismatch/);
mustFail('validate-wrong-reviewer',()=>validateJourneyDeferral({...deferral,reviewer:'uor://other'},{
  candidate,imageSha256,reviewer,journeyReports:reports,
}),/reviewer mismatch/);

// Ledger, machine scope, and 48/49 machine journey refusals still apply.
checkMutated('fixture-ledger',b=>{b.environment.ledger.kind='fixture'},m=>{m.environment.ledger.kind='fixture'});
checkMutated('missing-machine-journey',null,m=>{m.journeys.pop()});

// Signed DSSE statement tampering: omitting or altering deferredJourneys fails signature check.
const unsignedPlainEnvelope=signStatement(statementFor(context,raw,files,finalBytes,plainBinding));
mustFail('signed-without-deferral-refused',()=>verifyReleaseSignature(context,raw,trust,{
  files,final:finalBytes,envelope:unsignedPlainEnvelope,
}),/Signed review differs/);
const alteredBinding={...deferredBinding,deferredJourneys:{...deferral,followUp:'other-followup'}};
const alteredEnvelope=signStatement(statementFor(context,raw,files,finalBytes,alteredBinding));
mustFail('signed-different-followup-refused',()=>verifyReleaseSignature(context,raw,trust,{
  files,final:finalBytes,envelope:alteredEnvelope,
}),/Signed review differs/);

// 4) Handoff scope ergonomics (deriving deferral from the same verified replay).
const deferralScope={
  type:'prism.release-journey-deferral-scope.v1',
  version:'1.52.0',
  deferred:[...deferredProviderJourneys],
  followUp,
};
validateJourneyDeferralScope(deferralScope,{candidate});
const derivedFromScope=resolveHandoffDeferral({
  config:{deferralScope},candidate,imageSha256,reviewer,journeyReports:reports,
});
assert.deepEqual(derivedFromScope,deferral);
const syntheticIndexPin=sha('browser-review-index-not-report');
assert.notEqual(derivedFromScope.browserReportSha256,syntheticIndexPin,'Report digest is distinct from index pin');
assert.equal(derivedFromScope.browserReportSha256,sha(reports.browser));
assert.equal(derivedFromScope.machineReportSha256,sha(reports.machine));

const deferralBytes=encode(deferral);
const deferredPayload=encode(statement);
const plainPayload=encode(statementFor(context,raw,files,finalBytes,plainBinding));
assert.deepEqual(resolveHandoffDeferral({
  config:{deferralScope},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:deferredPayload,deferralBytes},
}),deferral);
assert.deepEqual(resolveHandoffDeferral({
  config:{deferral},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:deferredPayload,deferralBytes},
}),deferral);
assert.equal(resolveHandoffDeferral({
  config:{},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:plainPayload},
}),undefined);

// Handoff scope negative controls.
mustFail('ambiguous-deferral-and-scope',()=>resolveHandoffDeferral({
  config:{deferral,deferralScope},candidate,imageSha256,reviewer,journeyReports:reports,
}),/Ambiguous journey deferral/);
for(const [name,patch,pattern] of [
  ['scope-wrong-type',{type:'other'},/scope type/],
  ['scope-wrong-version',{version:'1.51.0'},/version mismatch/],
  ['scope-drop-id',{deferred:deferredProviderJourneys.slice(0,2)},/Unexpected deferred/],
  ['scope-add-id',{deferred:[...deferredProviderJourneys,'J-29-zero-host-web-agent-release-handoff']},/Unexpected deferred/],
  ['scope-swap-id',{deferred:['J-28-personal-prism-app-launch',...deferredProviderJourneys.slice(1)]},/Unexpected deferred/],
  ['scope-empty-followup',{followUp:' '},/Empty deferralScope followUp/],
  ['scope-extra-field',{extra:1},/scope fields/],
]){
  mustFail(name,()=>validateJourneyDeferralScope({...deferralScope,...patch},{candidate}),pattern);
}
mustFail('verify-altered-deferral-file',()=>resolveHandoffDeferral({
  config:{deferralScope},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:deferredPayload,deferralBytes:encode({...deferral,followUp:'other'})},
}),/Different deferral\.json record/);
mustFail('verify-unexpected-deferral-file-full',()=>resolveHandoffDeferral({
  config:{},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:plainPayload,deferralBytes},
}),/Unexpected deferral\.json for full review/);
mustFail('verify-unexpected-deferredJourneys-full',()=>resolveHandoffDeferral({
  config:{},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:deferredPayload},
}),/Unexpected deferredJourneys in full review statement/);
mustFail('verify-statement-different-followup',()=>resolveHandoffDeferral({
  config:{deferralScope},candidate,imageSha256,reviewer,journeyReports:reports,
  submission:{payload:encode(statementFor(context,raw,files,finalBytes,alteredBinding)),deferralBytes},
}),/Submitted deferral record differs/);
const otherBrowserReports={browser:encode({...browserObj,incomplete:[...browserObj.incomplete].reverse()}),machine:reports.machine};
mustFail('verify-replayed-report-digest-mismatch',()=>resolveHandoffDeferral({
  config:{deferralScope},candidate,imageSha256,reviewer,journeyReports:otherBrowserReports,
  submission:{payload:deferredPayload,deferralBytes},
}),/browserReportSha256 mismatch/);

console.log(JSON.stringify({
  ok:true,
  imageSha256,
  default37Strict:true,
  deferredCount:deferredProviderJourneys.length,
  observedCount:browserObj.observed.length,
  releaseReady:false,
  refused:refused.length,
}));
