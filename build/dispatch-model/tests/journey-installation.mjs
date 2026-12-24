// This fixture tests installation identity only. An empty trace cannot
// establish any completed journey or independent machine replay.
import assert from 'node:assert/strict';
import {compareJourneyInstallations,verifyPublisherTrace} from '../verifier/publisher-machine.mjs';
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',
 installationSha256:'1'.repeat(64),ledgerSha256:'2'.repeat(64)};
const origin='https://review.test';
const pins={requestSha256:'3'.repeat(64),packageManifestSha256:'4'.repeat(64),slotSha256:'5'.repeat(64)};
const installation={ledger,origin,...pins};
const trace=environment=>({scope:'publisher-testnet',environment,inventory:{calls:[]},
 observations:[],comparisons:[],sweep:[]});
const verify=(env,source=installation)=>verifyPublisherTrace(trace(env),ledger,origin,source);
const machine=verify(structuredClone(installation));
const browser={...installation,engine:'fixture'};
assert.deepEqual(machine,installation);
compareJourneyInstallations(browser,machine);
const historical=verify({ledger,origin},{ledger,origin});
compareJourneyInstallations({ledger,origin,slotSha256:pins.slotSha256},historical);
assert.throws(()=>compareJourneyInstallations(browser,historical),/Journey packages differ/);
assert.throws(()=>compareJourneyInstallations(historical,machine),/Journey packages differ/);
assert.throws(()=>verify(historical),assert.AssertionError);
assert.throws(()=>verify(machine,historical),assert.AssertionError);
for(const key of ['origin',...Object.keys(pins)]){
 const different={...machine,[key]:key==='origin'?'https://other.test':'6'.repeat(64)};
 const omitted={...machine};
 delete omitted[key];
 for(const bad of [different,omitted]){
   assert.throws(()=>verify(bad),assert.AssertionError);
   assert.throws(()=>compareJourneyInstallations(bad,machine),assert.AssertionError);
   assert.throws(()=>compareJourneyInstallations(browser,bad),assert.AssertionError);
 }
 if(key!=='origin'){
   assert.throws(()=>verify(omitted,omitted),assert.AssertionError);
   const empty={...machine,[key]:'0'.repeat(64)};
   assert.throws(()=>verify(empty,empty),assert.AssertionError);
 }
}
console.log('Same installation accepted. Missing and mismatched origin, request, package and slot refused.');
