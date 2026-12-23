import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {journeyDigests,requireJourneys} from '../verifier/release-journeys.mjs';
const [raw,browser,machine]=process.argv.slice(2).map(p=>readFileSync(p));
const bundle=JSON.parse(raw),sha=createHash('sha256').update(raw).digest('hex');
const reports={browser,machine},signed=journeyDigests(reports);
const verified={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:'a'.repeat(64),ledgerSha256:'b'.repeat(64)};
const check=(pair,expected=journeyDigests(pair))=>requireJourneys(bundle,sha,pair,expected,verified);
assert.throws(()=>check(null),/Missing independent/);
assert.throws(()=>check(reports),/Incomplete journey J-24/);
assert.throws(()=>check({...reports,browser:Buffer.concat([browser,Buffer.from(' ')])},signed),/review changed/);
const b=JSON.parse(browser),m=JSON.parse(machine);
assert.equal(b.incomplete.length,5);
console.log({sha,signed,missing:b.incomplete});
// Synthetic control to check the validator's positive path. No signature,
// persistence or use as review evidence.
const encode=x=>Buffer.from(JSON.stringify(x));
const pair=()=>({browser:encode(b),machine:encode(m)});
for(const r of b.outcomes.filter(r=>r.status==='incomplete')){
 r.status='observed';
 r.sessionPassed=true;
 r.steps.forEach(s=>s.observed=true);
 r.receipt='a'.repeat(64);
 delete r.reason;
}
b.incomplete=[];
b.observed=b.sessionPassed=b.expected;
b.releaseReady=true;
// Changing only the browser must never upgrade a fixture machine run.
b.environment.ledger={...verified};
assert.throws(()=>check(pair()),/Machine run/);
m.environment={ledger:{...verified}};
assert.throws(()=>check(pair()),/Machine run/);
m.scope='publisher-testnet';
assert.throws(()=>check(pair()),/Missing independent publisher machine replay/);
for(const mutate of [
 (x,y)=>y.candidate.sha256='0'.repeat(64),
 (x,y)=>delete y.environment,
 (x,y)=>delete y.environment.ledger,
 (x,y)=>y.environment.ledger='fixture',
 (x,y)=>y.environment.ledger.kind='fixture',
 (x,y)=>y.environment.ledger.ledgerSha256='c'.repeat(64),
 (x,y)=>y.environment.ledger.installationSha256='c'.repeat(64),
 (x,y)=>y.environment.ledger.publisher='uor://other',
 (x,y)=>y.environment.ledger.privateReference='forbidden',
 (x,y)=>x.environment.ledger.ledgerSha256=y.environment.ledger.ledgerSha256='d'.repeat(64),
 (x,y)=>y.journeys.pop(),
 (x,y)=>y.journeys[0].portable.outcomeSha256='0'.repeat(64),
 (x,y)=>y.journeys.find(r=>r.id==='MJ-38').steps.reverse(),
 x=>x.outcomes[0].steps[0].observed=false,
 x=>x.outcomes[0].postcondition+=' changed',
 x=>x.outcomes[0].receipt='',
 x=>x.outcomes[0].status='incomplete',
 x=>x.environment.ledger='different-ledger',
 x=>x.releaseReady=false
]){
 const [x,y]=structuredClone([b,m]);
 mutate(x,y);
 assert.throws(()=>check({browser:encode(x),machine:encode(y)}),assert.AssertionError);
}
console.log('Real incomplete pair refused, relabeled fixture refused, nineteen altered pairs refused');
