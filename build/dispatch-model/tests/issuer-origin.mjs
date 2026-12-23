// Check the isolated consent transcript against the independently
// reconstructed policy. The default production pin must still reject it.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reviewIssuer} from '../verifier/issuer.mjs';
const [bundle,report,origin]=process.argv.slice(2);
const raw=readFileSync(bundle),issuance=JSON.parse(readFileSync(report));
const inspected={bundleSha256:createHash('sha256').update(raw).digest('hex')};
const policy=JSON.parse(JSON.parse(raw).assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.issuer;
assert.equal(reviewIssuer(issuance,inspected,policy,origin).tokens,2);
assert.throws(()=>reviewIssuer(issuance,inspected,policy),/Unexpected issuer origin/);
for(const key of ['token_endpoint','authorization_endpoint','userinfo_endpoint','jwks_uri']){
 const changed=structuredClone(policy);
 changed.discovery[key]='https://other.invalid/'+key;
 assert.throws(()=>reviewIssuer({...issuance,discovery:changed.discovery},inspected,changed,origin));
}
const wrong='https://other.invalid';
const changed=structuredClone(policy);
for(const [key,url] of Object.entries(changed.discovery))
 if(typeof url==='string'&&url.startsWith(origin))changed.discovery[key]=wrong+url.slice(origin.length);
assert.throws(()=>reviewIssuer({...issuance,discovery:changed.discovery},inspected,changed,wrong));
console.log('Verified both consent receipts and refused six origin substitutions');
