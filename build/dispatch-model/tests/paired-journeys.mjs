// Check the two redacted summaries after their independent raw-report reviews.
// Agreement between summaries alone cannot authorize a release.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {inventory,reviewInventory,recordedDifferences} from '../verifier/machine-journeys.mjs';
import {checkInventory,compareOutcomes} from '../verifier/browser-inventory-review.mjs';
import {input,summaryName as previousName,reviewedChild} from './migration-inputs.mjs';

const bytes=readFileSync(input);
assert.equal(createHash('sha256').update(bytes).digest('hex'),reviewedChild);
const bundle=JSON.parse(bytes),found=inventory(bundle);
const policy=JSON.parse(readFileSync('verifier/policy.json'));
reviewInventory(found,policy);
const graph=found.ui.userJourneys;
checkInventory(graph,policy.browser);
const summaryName=input==='build/unsigned.json'?'declared':previousName;
assert.ok(summaryName,'No paired run for this image');
const report=key=>JSON.parse(readFileSync('../../docs/evidence/'+key+'-'+summaryName+'.json'));
const browser=report('browser'),machine=report('machine');
function check(b,m){
 assert.equal(b.bundleSha256,reviewedChild);
 assert.equal(m.candidate.sha256,reviewedChild);
 assert.equal(m.candidate.kernelSha256,bundle.manifest.sha256);
 assert.deepEqual(b.expected,policy.browser);
 assert.deepEqual(m.inventory.expected,found.ids);
 assert.deepEqual(m.journeys.map(row=>row.id),found.ids);
 for(const [i,row] of m.journeys.entries()){
  assert.deepEqual(row.steps,found.contracts[i].steps);
  assert.equal(row.source,found.contracts[i].source);
  assert.match(row.outcomeSha256,/^[a-f0-9]{64}$/);
  assert.equal(row.native.outcomeSha256,row.outcomeSha256);
  assert.equal(row.portable.outcomeSha256,row.outcomeSha256);
  assert.equal(row.enginesAgree,true);
 }
 compareOutcomes(graph,b.outcomes);
 for(const status of ['observed','incomplete']){
  assert.deepEqual(b[status],b.outcomes.filter(r=>r.status===status).map(r=>r.id));
 }
 assert.equal(b.observed.length+b.incomplete.length,graph.length);
 const overlap=b.expected.filter(id=>found.ids.includes(id));
 assert.deepEqual(overlap,['MJ-38']);
 const flow=b.outcomes.find(row=>row.id==='MJ-38');
 assert.equal(flow.status,'observed');
 assert.deepEqual(flow.steps.map(x=>x.control),m.journeys.find(r=>r.id==='MJ-38').steps);
 assert.deepEqual(m.recordedDifferences,recordedDifferences);
 assert.equal(m.sharedActions.length,36);
 assert.equal(m.sharedActions.filter(r=>!r.equal).length,10);
 assert.equal(b.releaseReady,false);
 return new Set([...b.expected,...found.ids]).size;
}
console.log(check(browser,machine),'unique IDs, incomplete:',browser.incomplete.length);
for(const alter of [
 (b,m)=>m.candidate.sha256='0'.repeat(64),
 (b,m)=>m.journeys.pop(),
 (b,m)=>m.journeys.find(r=>r.id==='MJ-38').steps.reverse(),
 (b,m)=>m.journeys[0].portable.outcomeSha256='0'.repeat(64),
 b=>b.incomplete.pop(),
 (b,m)=>m.recordedDifferences.pop()
]){
 const [b,m]=structuredClone([browser,machine]);
 alter(b,m);
 assert.throws(()=>check(b,m),assert.AssertionError);
}
console.log('Six inconsistent summary pairs refused');

// Historical fixture reports are useful diagnostics. They may never be
// promoted by overwriting the browser environment after the fact.
import {checkJourneyLedgers,observePublisherLedger} from '../verifier/publisher-ledger.mjs';
const trusted={kind:'publisher-testnet',publisher:'uor://uor.foundation',
 installationSha256:'1'.repeat(64),ledgerSha256:'2'.repeat(64)};
const observed=observePublisherLedger(trusted,new Headers({'x-prism-ledger':trusted.ledgerSha256}));
assert.throws(()=>observePublisherLedger(trusted,new Headers()),/Worker ledger/);
assert.throws(()=>observePublisherLedger(trusted,new Headers({'x-prism-ledger':'3'.repeat(64)})),/Worker ledger/);
assert.throws(()=>checkJourneyLedgers({environment:{ledger:observed}},machine,trusted),/Machine run/);
console.log('Unidentified, mismatched and fixture ledger observations refused');
