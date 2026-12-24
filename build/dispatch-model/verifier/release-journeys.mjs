// Inputs are the reviewer's own reports after raw replay, never candidate
// telemetry. Bind exact bytes, including environment and refusal details.
import {compareJourneyInstallations,requirePublisherReplay} from './publisher-machine.mjs';
import {checkJourneyLedgers} from './publisher-ledger.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const policy=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));

export const deferredProviderJourneys=Object.freeze([
 'J-28-multi-account-oidc-and-chatgpt-mcp-auth',
 'J-32-onboarding-oidc-link-and-verify',
 'J-33-onboarding-assistant-connect',
]);
const deferralScopeKeys=Object.freeze([
 'deferred',
 'followUp',
 'type',
 'version',
]);
const deferralKeys=Object.freeze([
 'browserReportSha256',
 'deferred',
 'followUp',
 'imageSha256',
 'machineReportSha256',
 'parentRevision',
 'reviewer',
 'type',
 'version',
]);
const hex64=(value,label)=>{
 assert.equal(typeof value,'string','Missing '+label);
 assert.match(value,/^[a-f0-9]{64}$/,'Invalid '+label);
 return value;
};
const nonEmpty=(value,label)=>{
 assert.equal(typeof value,'string','Missing '+label);
 assert.ok(value.trim().length>0,'Empty '+label);
 return value;
};

export function validateJourneyDeferralScope(scope,{candidate}){
 assert.ok(scope&&typeof scope==='object'&&!Array.isArray(scope),'Missing journey deferral scope');
 assert.deepEqual(Object.keys(scope).sort(),deferralScopeKeys,'Unexpected journey deferral scope fields');
 assert.equal(scope.type,'prism.release-journey-deferral-scope.v1','Unexpected journey deferral scope type');
 assert.ok(candidate?.assets,'Missing candidate bundle');
 const source=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(source.version,'1.52.0','Deferral only applies to 1.52.0');
 assert.equal(scope.version,source.version,'Deferral scope version mismatch');
 assert.deepEqual(scope.deferred,[...deferredProviderJourneys],'Unexpected deferred browser journeys');
 nonEmpty(scope.followUp,'deferralScope followUp');
 return scope;
}

// journeyReports.browser must be canonical reviewHostedBrowser output bytes
// (not a browser review index pin); journeyReports.machine must be canonical
// reviewPublisherMachine output bytes.
export function createJourneyDeferral({candidate,imageSha256,reviewer,journeyReports,followUp}){
 assert.ok(candidate?.manifest&&candidate?.assets,'Missing candidate bundle');
 const source=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.ok(journeyReports&&Buffer.isBuffer(journeyReports.browser)&&Buffer.isBuffer(journeyReports.machine),
   'Missing journey replay reports');
 const deferral={
   type:'prism.release-journey-deferral.v1',
   version:source.version,
   parentRevision:hex64(source.parentRevision,'parentRevision'),
   imageSha256:hex64(imageSha256,'imageSha256'),
   reviewer:nonEmpty(reviewer,'reviewer'),
   browserReportSha256:sha(journeyReports.browser),
   machineReportSha256:sha(journeyReports.machine),
   deferred:[...deferredProviderJourneys],
   followUp:nonEmpty(followUp,'followUp'),
 };
 return validateJourneyDeferral(deferral,{candidate,imageSha256,reviewer,journeyReports});
}

export function validateJourneyDeferral(deferral,{candidate,imageSha256,reviewer,journeyReports}){
 assert.ok(deferral&&typeof deferral==='object'&&!Array.isArray(deferral),'Missing journey deferral');
 assert.deepEqual(Object.keys(deferral).sort(),deferralKeys,'Unexpected journey deferral fields');
 assert.equal(deferral.type,'prism.release-journey-deferral.v1','Unexpected journey deferral type');
 const source=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(source.version,'1.52.0','Deferral only applies to 1.52.0');
 assert.equal(deferral.version,source.version,'Deferral version mismatch');
 assert.equal(hex64(deferral.parentRevision,'deferral parentRevision'),hex64(source.parentRevision,'parentRevision'),
   'Deferral parentRevision mismatch');
 assert.equal(hex64(deferral.imageSha256,'deferral imageSha256'),hex64(imageSha256,'imageSha256'),
   'Deferral imageSha256 mismatch');
 nonEmpty(deferral.reviewer,'deferral reviewer');
 if(reviewer!==undefined)assert.equal(deferral.reviewer,reviewer,'Deferral reviewer mismatch');
 assert.ok(journeyReports&&Buffer.isBuffer(journeyReports.browser)&&Buffer.isBuffer(journeyReports.machine),
   'Missing journey replay reports');
 assert.equal(hex64(deferral.browserReportSha256,'browserReportSha256'),sha(journeyReports.browser),
   'Deferral browserReportSha256 mismatch');
 assert.equal(hex64(deferral.machineReportSha256,'machineReportSha256'),sha(journeyReports.machine),
   'Deferral machineReportSha256 mismatch');
 assert.deepEqual(deferral.deferred,[...deferredProviderJourneys],'Unexpected deferred browser journeys');
 nonEmpty(deferral.followUp,'deferral followUp');
 return deferral;
}

export function journeyDigests(reports){
 if(!reports)return null; // diagnostic statements only
 return Object.fromEntries(['browser','machine'].map(name=>{
   assert.ok(Buffer.isBuffer(reports[name]),'Missing '+name+' replay');
   return [name,sha(reports[name])];
 }));
}
export function requireJourneys(candidate,digest,reports,signed,authenticatedLedger,machineProof,deferral){
 checkJourneyShape(candidate,digest,reports,signed,authenticatedLedger,deferral);
 requirePublisherReplay(machineProof,reports.machine);
}
export function checkJourneyShape(candidate,digest,reports,signed,authenticatedLedger,deferral){
 assert.ok(signed,'Missing independent journey reviews');
 assert.deepEqual(journeyDigests(reports),signed,'Journey review changed');
 if(deferral!==undefined)validateJourneyDeferral(deferral,{candidate,imageSha256:digest,journeyReports:reports});
 const b=JSON.parse(reports.browser),m=JSON.parse(reports.machine);
 const doc=name=>JSON.parse(candidate.assets['/artifacts/'+name+'.json'].bodyText);
 const graph=doc('console-ui-model').userJourneys;
 const contracts=doc('prism-workspace-source').graph.machineContracts;
 const machine=JSON.parse(candidate.assets['/mcp-manifest.json'].bodyText).machineJourneys;
 assert.equal(b.bundleSha256,digest);
 assert.equal(m.candidate.sha256,digest);
 assert.equal(m.candidate.kernelSha256,candidate.manifest.sha256);
 const ids=rows=>rows.map(r=>r.id);
 assert.deepEqual(machine,policy.machine);
 assert.deepEqual(ids(graph),policy.browser);
 assert.deepEqual(b.expected,policy.browser);
 assert.deepEqual(ids(b.outcomes),policy.browser);
 const shared=graph.filter(r=>machine.includes(r.id));
 assert.deepEqual(ids(shared),['MJ-38']);
 const expected=[...contracts,...shared].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 assert.deepEqual(ids(expected),machine.toSorted());
 assert.deepEqual(m.inventory.expected,ids(expected));
 assert.deepEqual(ids(m.journeys),ids(expected));
 for(const [i,row] of m.journeys.entries()){
   assert.deepEqual(row.steps,expected[i].steps);
   assert.equal(row.source,row.id==='MJ-38'?'userJourneys':'workspaceGraph.machineContracts');
   assert.equal(row.enginesAgree,true);
   assert.match(row.outcomeSha256,/^[a-f0-9]{64}$/);
   for(const engine of [row.native,row.portable]){
     assert.ok(Number.isSafeInteger(engine.requests)&&engine.requests>0);
     assert.equal(engine.outcomeSha256,row.outcomeSha256);
   }
 }
 const deferred=deferral===undefined?new Set():new Set(deferredProviderJourneys);
 for(const [i,row] of b.outcomes.entries()){
   assert.deepEqual(row.steps.map(s=>s.control),graph[i].steps);
   assert.equal(row.postcondition,graph[i].postcondition);
   if(deferred.has(row.id)){
     assert.equal(row.status,'incomplete','Deferred journey must stay incomplete '+row.id);
     assert.equal(row.sessionPassed,false,'Deferred journey cannot claim sessionPassed '+row.id);
     assert.ok(row.steps.every(s=>s.observed===false),'Deferred journey steps must stay unobserved '+row.id);
     assert.equal(row.receipt,undefined,'Deferred journey must not carry a receipt '+row.id);
   }else{
     assert.equal(row.status,'observed','Incomplete journey '+row.id);
     assert.equal(row.sessionPassed,true);
     assert.ok(row.steps.every(s=>s.observed===true));
     assert.match(row.receipt,/^[a-f0-9]{64}$/);
   }
 }
 if(deferral===undefined){
   assert.deepEqual(b.incomplete,[]);
   assert.deepEqual(b.observed.toSorted(),policy.browser.toSorted());
   assert.deepEqual(b.sessionPassed.toSorted(),policy.browser.toSorted());
   assert.equal(b.releaseReady,true);
 }else{
   const expectedObserved=policy.browser.filter(id=>!deferred.has(id)).toSorted();
   assert.deepEqual(b.incomplete.toSorted(),[...deferredProviderJourneys]);
   assert.deepEqual(b.observed.toSorted(),expectedObserved);
   assert.deepEqual(b.sessionPassed.toSorted(),expectedObserved);
   assert.equal(b.releaseReady,false,'Deferred review cannot report releaseReady:true');
 }
 checkJourneyLedgers(b,m,authenticatedLedger);
 compareJourneyInstallations(b.environment,m.environment);
}
