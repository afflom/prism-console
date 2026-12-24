// The J-23 client is the only permissible journey change on the reviewed slot.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkInventory} from '../verifier/browser-inventory-review.mjs';
import {createHash} from 'node:crypto';
import {selectedOrigin,providerSelection,combinedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
const policy=JSON.parse(readFileSync('verifier/policy.json'));
const args=process.argv.slice(2);
const reviewed=args[0]==='--combined-enrollment'?combinedEnrollmentBrowser:providerSelection(args);
if(reviewed)assert.equal(args.length,args[0]==='--candidate'?2:1);
const {projectionPath,seedPath,candidate,projected}=reviewed??selectedOrigin(args);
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
