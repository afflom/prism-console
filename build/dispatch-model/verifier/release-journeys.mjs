// Inputs are the reviewer's own reports after raw replay, never candidate
// telemetry. Bind exact bytes, including environment and refusal details.
import {compareJourneyInstallations,requirePublisherReplay} from './publisher-machine.mjs';
import {checkJourneyLedgers} from './publisher-ledger.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const policy=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));
export function journeyDigests(reports){
 if(!reports)return null; // diagnostic statements only
 return Object.fromEntries(['browser','machine'].map(name=>{
   assert.ok(Buffer.isBuffer(reports[name]),'Missing '+name+' replay');
   return [name,sha(reports[name])];
 }));
}
export function requireJourneys(candidate,digest,reports,signed,authenticatedLedger,machineProof){
 checkJourneyShape(candidate,digest,reports,signed,authenticatedLedger);
 requirePublisherReplay(machineProof,reports.machine);
}
export function checkJourneyShape(candidate,digest,reports,signed,authenticatedLedger){
 assert.ok(signed,'Missing independent journey reviews');
 assert.deepEqual(journeyDigests(reports),signed,'Journey review changed');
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
 for(const [i,row] of b.outcomes.entries()){
   assert.deepEqual(row.steps.map(s=>s.control),graph[i].steps);
   assert.equal(row.postcondition,graph[i].postcondition);
   assert.equal(row.status,'observed','Incomplete journey '+row.id);
   assert.equal(row.sessionPassed,true);
   assert.ok(row.steps.every(s=>s.observed===true));
   assert.match(row.receipt,/^[a-f0-9]{64}$/);
 }
 assert.deepEqual(b.incomplete,[]);
 assert.deepEqual(b.observed.toSorted(),policy.browser.toSorted());
 assert.deepEqual(b.sessionPassed.toSorted(),policy.browser.toSorted());
 assert.equal(b.releaseReady,true);
 checkJourneyLedgers(b,m,authenticatedLedger);
 compareJourneyInstallations(b.environment,m.environment);
}
