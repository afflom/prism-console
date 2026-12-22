import {reviewAdapters} from "./adapters.mjs";
import {inspectStaging} from './staging.mjs';
import {matchReview} from './subject.mjs';
import {observeStandards} from './standards.mjs';
import {origins} from './origins.mjs';
import {verifiedDependencies} from './preflight.mjs';
// Evaluate observations independently. No default counts, previous-release evidence or stored pass flags.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {review} from './observations.mjs';
import {check} from './check.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));
const expected=read('verifier/policy.json');
assert.deepEqual(verifiedDependencies,expected.dependencies);
const verified=check(fs.readFileSync('build/bundle.json','utf8'));
const reviewSubjectBlake3=matchReview(verified,read('build/receipt.json'));
const {kernelSha256,bundleSha256,bundleBlake3,source,ui}=verified;
assert.equal(bundleSha256,expected.seedSha256);
const report=key=>read('build/'+key+'-report.json');
const browser=report('browser'),run=report('testnet'),stage=report('stage'),slot=report('rollout');
for(const h of [run.kernelSha256,stage.kernel,slot.during.kernel])assert.equal(h,kernelSha256);
assert.equal(slot.during.bundle,bundleSha256);
assert.equal(slot.during.version,verified.version);
assert.deepEqual(slot.before,slot.after);
assert.equal(slot.before.version,'1.51.0');
assert.equal(browser.bundleBlake3,bundleBlake3);
assert.equal(browser.sourceBlake3,source);
assert.equal(browser.modelKappa,ui);
assert.equal(run.transitions.sourceBlake3,source);
assert.equal(run.transitions.parentRevision,expected.parent);
assert.equal(run.battery.ruleTableKappa,verified.ruleTable);
assert.equal(run.battery.specVersion,expected.version);
assert.equal(run.battery.admissionKernelVersion,expected.kernel);
assert.equal(run.emptyOperation.userAdmissible,false);
assert.ok(run.emptyOperation.userContradictions.some(c=>c.code==='EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN'));
const observations=review(verified,expected,await observeStandards(verified));
const adapters=reviewAdapters(read('build/bundle.json'));
assert.equal(adapters.bundleSha256,bundleSha256);
const signedChunks=inspectStaging(read('build/bundle.json'),stage,read('build/stage-envelope.json'));
const lineage=origins(read("build/bundle.json"),verified);
fs.writeFileSync("build/origins-report.json",JSON.stringify(lineage,null,2)+"\n");
const problems=[];
requireCheck(observations.privacy.embeddedCertificates===0&&observations.privacy.modelCertificates===0,'Anonymous build exposes identity certificate records');
requireCheck(!observations.profiles.failed.length&&!observations.profiles.missing.length,'Independent standards profiles incomplete or failed');
requireCheck(observations.interop.externalPeerVerified,'External OS grant, trust anchors and current namespace binding unverified');
requireCheck(observations.issuer.publisherVerified,'Publisher OpenID key custody, durable redemption and client binding unverified');
requireCheck(!verified.unresolved.libraryFunctions&&!verified.unresolved.handlerBodies,'Imported runtime definitions remain');
function requireCheck(ok,reason){if(!ok)problems.push(reason)}
const battery=run.battery,inventory=battery.plantedDefectInventory;
const defects=Array.from({length:52},(_,i)=>'D-'+(i+1));
requireCheck(battery.allPassed===true&&battery.plantedDefectsTotal===defects.length&&battery.plantedDefectsCaught===defects.length&&
 inventory.length===defects.length+1&&defects.every(id=>inventory.filter(r=>r.id===id&&r.caught===true).length===1)&&
 inventory.some(x=>x.id==='D-dynamic-rule-table'&&x.tested===0&&x.caught===0),'Defect inventory mismatch');
requireCheck(run.transitions.cases.length===verified.built.transitionCases&&run.transitions.cases.every(x=>x.pass===true&&x.observed===x.expected),'Transition mismatch');
const rows=browser.results;
const missing=expected.browser.filter(id=>!rows.some(r=>r.id===id));
const failed=rows.filter(r=>r.pass!==true).map(r=>r.id);
const repeated=rows.filter((r,i)=>rows.findIndex(s=>s.id===r.id)!==i).map(r=>r.id);
const extra=rows.filter(r=>!expected.browser.includes(r.id)).map(r=>r.id);
requireCheck(![missing,failed,repeated,extra].some(a=>a.length)&&browser.allPassed===true,'Browser diagnostics incomplete or failed');
// Preserve separate records for built-in diagnostics and externally exercised steps.
const consoleModel=JSON.parse(JSON.parse(fs.readFileSync('build/bundle.json')).assets['/artifacts/console-ui-model.json'].bodyText);
const probes=observations.journeyProbes;
const nav=report('navigation').observations,accounts=report('onboarding').observations;
assert.ok(probes.proposedAssignments.every(id=>probes.machine.includes(id)));
const journeyEvidence=id=>{
 const diagnostic=report('diagnostics');
 if(id===diagnostic.id)return {source:'diagnostics-report.json',scope:'Chromium observed the failed prerequisite, control replacement, low contrast and patch refusal',steps:diagnostic.steps};
 const grants=report('grants');
 if(id===grants.id)return {source:'grants-report.json',scope:grants.scope,steps:grants.steps};
 const preview=report("preview");
 if(id===preview.id)return {source:"preview-report.json",scope:preview.scope,steps:preview.steps,reviewDiagnostic:preview.diagnostic.row};
 const queue=report('queue');
 if(id===queue.id)return {source:'queue-report.json',scope:queue.scope,steps:queue.steps};
 const studio=report('studio');
 if(id===studio.id)return {source:'studio-report.json',scope:studio.scope,steps:studio.steps};
 const isolation=report('isolation');
 if(id===isolation.id)return {source:'isolation-report.json',steps:isolation.steps,scope:'Independent anonymous and cross-account requests plus anonymous model inspection',embeddedCertificates:isolation.identityLinks};
 const persistence=report("persistence");
 const record=persistence.observations.find(x=>x.id===id);
 if(record)return {source:"persistence-report.json",steps:record.steps,scope:persistence.scope};
 const profile=report('profile').observations.find(x=>x.id===id);
 if(profile)return {source:'profile-report.json',steps:profile.steps,scope:'Chromium, disposable account and local ledger simulation'};
 const offline=report('offline');
 if(id===offline.id)return {source:'offline-report.json',steps:offline.steps,scope:'Chromium with installed service worker and network disabled'};
 const admission=report('admission').observations.find(x=>x.id===id);
 if(admission)return {source:'admission-report.json',steps:admission.steps,scope:'Independent Chromium HTTP requests to the isolated kernel with simulated ledger'};
 const handoff=report('handoff').observations.find(x=>x.id===id);
 if(handoff)return {source:'handoff-report.json',steps:handoff.steps,scope:handoff.scope,handoffDiagnostic:report("handoff").diagnostics.find(x=>x.id===id)};
 const personal=report('personal').observations.find(x=>x.id===id);
 if(personal)return {source:'personal-report.json',steps:personal.steps,scope:personal.scope,personalDiagnostic:report('personal').diagnostic.readbacks.find(x=>x.id===id)};
 const browserTrace=nav.find(x=>x.id===id),account=accounts.find(x=>x.id===id);
 if(browserTrace)return {source:'navigation-report.json',steps:browserTrace.steps,scope:'isolated Chromium'};
 if(account)return {source:'onboarding-report.json',checks:account.checks,scope:account.scope||'isolated Chromium and ledger',
   delegationDiagnostic:report('delegation').readbacks.find(x=>x.id===id)};
 for(const name of ['machine','pipelines','routes']){
   const test=report(name),row=test.observations.find(x=>x.id===id);
   if(row)return {source:name+'-report.json',steps:row.steps,assignment:'proposed',scope:test.scope};
 }
 if(id==='MJ-38')return {source:'flow-report.json',scope:'cold worker and simulated causal witness'};
 return null;
};
const enrolled=report('member');
const enrolledRows=new Map(enrolled.results);
const journeys={proposedAssignments:probes.proposedAssignments,parent:verified.parent,bundleSha256,source,scope:'Observed probes are scoped and unsigned. A registered ID or a diagnostic result alone does not prove journey execution.',
 browser:consoleModel.userJourneys.map(({id,steps,postcondition})=>({
   id,steps,postcondition,diagnostic:rows.find(r=>r.id===id)??null,
   enrolledDiagnostic:enrolledRows.has(id)?{source:'member-report.json',pass:enrolledRows.get(id),scope:enrolled.scope}:null,
   probe:journeyEvidence(id)
 })),
 machine:expected.machine.map(id=>({id,probe:journeyEvidence(id)}))};
for(const suite of ['browser','machine']){
 const inventory=journeys[suite];
 assert.deepEqual(inventory.filter(row=>row.probe).map(row=>row.id).sort(),probes[suite].toSorted());
 const absent=inventory.filter(row=>!row.probe).map(row=>row.id);
 journeys[suite+'WithoutProbe']=absent;
 requireCheck(absent.length===0,absent.length+' '+suite+' journeys lack an independent probe');
}
fs.writeFileSync('build/journeys-report.json',JSON.stringify(journeys,null,2)+'\n');
requireCheck(stage.attempted===verified.assets&&stage.failures.length===0,'Asset admission incomplete or rejected');
requireCheck(run.standards.allPassed===true&&run.standards.contradictions?.length===0,'Standards verification rejected');
requireCheck(verified.unresolved.runtimeComplete===true&&verified.unresolved.graphicalAuthoringOnly===true,'Runtime behavior still supplied by imported code');
for(const requirement of verified.missingEvidence)problems.push('Missing '+requirement);
const summary={reviewSubjectBlake3,reviewSubject:verified.reviewSubject,origins:lineage.summary,observations,parent:verified.parent,bundleSha256,bundleBlake3,kernelSha256,source,scope:'Offline candidate review with simulated ledger and provider',problems,
 browser:{expected:expected.browser.length,reported:rows.length,positive:rows.filter(x=>x.pass===true).length,failed,missing,repeated,extra},
 machineInventory:expected.machine.length,standardsInventory:expected.standards.length,
 admission:stage,signedChunks,adapters,standardsRejections:run.standards.contradictions,releaseReady:problems.length===0&&verified.releaseReady===true};
fs.writeFileSync('build/release-report.json',JSON.stringify(summary,null,2)+'\n');
console.log(summary.releaseReady?'Passed':'HOLD',summary.bundleBlake3);
for(const p of problems)console.log(' - '+p);
if(!summary.releaseReady)process.exitCode=2;
