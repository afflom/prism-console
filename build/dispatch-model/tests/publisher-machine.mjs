import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {inventory,outcomes,review} from '../verifier/machine-journeys.mjs';
import {replayAdmission,publisherExpectations,reviewPublisherMachine,verifyPublisherTrace,requirePublisherReplay} from '../verifier/publisher-machine.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const [image,dir]=process.argv.slice(2);
const policy=JSON.parse(readFileSync('verifier/policy.json'));
const bytes=readFileSync(image),bundle=JSON.parse(bytes);
assert.equal(sha(bytes),'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998');
const origin='https://review.test',keyPin='57382a43306e94289b2a6918f229bcde296eb03b6e565eda3aace1a428ce498b';
const found=inventory(bundle);
const actual=await replayAdmission(bytes);
const publisher=publisherExpectations(bundle,origin,keyPin,actual);
const context={bundle,policy,...found,publisher};
const {metadata,jwks,standards}=publisher;
const reject=fn=>assert.throws(fn,assert.AssertionError);
assert.equal(standards[0],false);
assert.equal(standards[1].length,4);
outcomes('MJ-19',[metadata,metadata],context);
outcomes('MJ-20',[jwks,jwks],context);
reject(()=>publisherExpectations(bundle,'https://bridge.test',keyPin,actual));
reject(()=>publisherExpectations(bundle,origin,sha('unrelated'),actual));
for(const i of [0,1]){
 const docs=structuredClone([metadata,metadata]),keys=structuredClone([jwks,jwks]);
 docs[i]=structuredClone(metadata);
 docs[i][1].issuer='https://prism.uor.foundation';
 keys[i]={keys:jwks.keys.slice(1)};
 reject(()=>outcomes('MJ-19',docs,context));
 reject(()=>outcomes('MJ-20',keys,context));
}
// Historical refusal, runtime corrected with evidence pending, and all
// passed. Only the first is the observed verdict for this distribution.
for(const count of [4,2,0]){
 const admission={...actual,allPassed:count===0,contradictions:actual.contradictions.slice(0,count)};
 const expected=publisherExpectations(bundle,origin,keyPin,admission);
 const c={...context,publisher:expected},totals=[policy.standards.length,42,22];
 outcomes('MJ-48',[expected.standards,totals],c);
 reject(()=>outcomes('MJ-48',[[!admission.allPassed,expected.standards[1]],totals],c));
 if(count!==4)reject(()=>outcomes('MJ-48',[standards,totals],c));
}
const base=readFileSync(join(dir,'runtime-integration.json'));
const report=JSON.parse(readFileSync(join(dir,'machine-journeys-report.json')));
assert.equal(review(report,base,policy).ids.length,49);
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('fixture'),ledgerSha256:sha('ledger')};
report.scope='publisher-testnet';
report.environment={ledger,origin};
const raw=Buffer.from(JSON.stringify(report));
await assert.rejects(reviewPublisherMachine(base,raw,{installation:{origin,jwksSha256:keyPin,imageSha256:sha(base),ledger,receiptSha256:ledger.installationSha256},
  jwksSha256:keyPin,captureSha256:sha(raw)}),/ledger header/);
reject(()=>requirePublisherReplay({captureSha256:sha(raw)},raw));
const calls=[...(report.inventory.parts??[report.inventory.calls]).flat(),
 ...report.observations.flatMap(r=>[...r.handshake,...r.evidence.flatMap(e=>e.calls)]),
 ...report.comparisons.flatMap(r=>r.calls),...report.sweep.flatMap(r=>r.calls)];
for(const call of calls)Object.assign(call,{ledgerSha256:ledger.ledgerSha256,origin});
verifyPublisherTrace(report,ledger,origin);
const discovery=report.observations.find(r=>r.id==='MJ-19').evidence[1].calls[1];
for(const change of [{http:503},{method:'GET /other'},{ledgerSha256:sha('stale')},{origin:'https://bridge.test'}]){
 const old={...discovery};
 Object.assign(discovery,change);
 reject(()=>verifyPublisherTrace(report,ledger,origin));
 Object.assign(discovery,old);
}
console.log('49 historical journeys, isolated metadata and JWKS, three admission stages. No hosted claim.');
