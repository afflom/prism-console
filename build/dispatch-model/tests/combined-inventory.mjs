import {enrollmentBrowser,combinedEnrollmentBrowser,sharedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
// The J-23 client is the only permissible journey change on the reviewed slot.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkInventory,signingReview} from '../verifier/browser-inventory-review.mjs';
import {createHash} from 'node:crypto';
import {selectedOrigin} from '../verifier/combined-origin.mjs';
const policy=JSON.parse(readFileSync('verifier/policy.json'));
const {projectionPath,seedPath,candidate,projected}=process.argv.length===3&&process.argv[2]==='--shared-enrollment'?sharedEnrollmentBrowser:process.argv.length===3&&process.argv[2]==="--combined-enrollment"?combinedEnrollmentBrowser:process.argv.length===3&&process.argv[2]==='--enrollment'?enrollmentBrowser:process.argv.length===3&&process.argv[2]==='--reader-signing'?{
 seedPath:'build/reader-signing.json',projectionPath:'build/publisher-signing-review.json',
 candidate:'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0',projected:signingReview
}:selectedOrigin(process.argv.slice(2));
const bytes=readFileSync(projectionPath),base=readFileSync(seedPath);
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(base),candidate);
assert.equal(sha(bytes),projected);
const graph=b=>JSON.parse(JSON.parse(b).assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
const current=graph(bytes),prior=graph(base);
checkInventory(current,policy.browser,bytes);
checkInventory(prior,policy.browser,base);
assert.deepEqual(current,graph(bytes));
for(const [rows,image] of [[current,undefined],[current,base],[prior,bytes],[current,Buffer.concat([bytes,Buffer.from(' ')])]])
 assert.throws(()=>checkInventory(rows,policy.browser,image),assert.AssertionError);
for(const change of [rows=>rows.pop(),rows=>rows.reverse(),rows=>rows[0].postcondition='changed',
 rows=>rows.find(r=>r.id.startsWith('J-23-')).probe.checks[0][2]='https://other.test/oauth/client-metadata.json']){
 const altered=structuredClone(current);
 change(altered);
 assert.throws(()=>checkInventory(altered,policy.browser,bytes),assert.AssertionError);
}
console.log('Both inventories verified, eight mismatches refused');
