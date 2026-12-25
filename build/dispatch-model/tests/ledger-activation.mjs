// Unsigned local projection checks. The synthetic resolver models an approved
// future activation only. No request or arbitrary fetched snapshot is trusted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {membershipOperations} from '../verifier/membership-policy.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
const log=readFileSync(new URL('../publisher/cloudflare/verification/public-log.json',import.meta.url));
assert.equal(sha(log),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
const heads=Object.values(JSON.parse(log)).map(row=>JSON.parse(Buffer.from(row.attestation.data,'base64')))
 .filter(h=>h.predicateType.endsWith('/edge-kernel-head/v1')&&h.predicate.version==='1.52.0');
assert.equal(heads.length,1);
const bytes=JSON.parse(readFileSync(new URL('../build/bundle.json',import.meta.url))).assets;
const snapshot=bytes['/mcp-snapshot.json'].bodyText,identity=bytes['/uor-signature.json'].bodyText;
assert.equal(sha(snapshot),'352d277f3a18c7354b8a7201b82832b3194eeda366e6fc3853d27c6715ad12e8');
const assetMap=(body,cert)=>new Map([['/mcp-snapshot.json',{body:Buffer.from(body)}],
 ['/uor-signature.json',{body:Buffer.from(cert)}]]);
const released={head:heads[0],assets:assetMap(snapshot,identity)};
const unavailable={available:false,error:'LEDGER_AUTHORITY_UNAVAILABLE'};
const key=n=>Buffer.alloc(32,n).toString('base64url');
const rows=(subject='uor://example',publicKeyRaw=key(7),role='maintainer')=>
 membershipOperations({subject,publicKeyRaw,role}).map(({op,...binding})=>binding);
function fixture(change=()=>{}){
 const genesis=JSON.parse(snapshot),cert=JSON.parse(identity),head=structuredClone(heads[0]);
 genesis.version=genesis.workspace.version=head.predicate.version='1.52.1';
 genesis.pureKappaGenesis.replayRoleBindings=rows();
 change(genesis,cert,head);
 return {head,assets:assetMap(JSON.stringify(genesis),JSON.stringify(cert))};
}

// Expose test vectors only. The activation resolver in the real release is
// responsible for authenticating every head and all of its asset bytes.
export {sha,snapshot,released,unavailable,key,rows,fixture};
