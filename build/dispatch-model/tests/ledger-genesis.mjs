// Unsigned local projection checks. The synthetic resolver models an approved
// future activation only. No request or arbitrary fetched snapshot is trusted.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ledgerGenesis} from '../verifier/ledger-genesis.mjs';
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
 genesis.roleBindings=rows();
 change(genesis,cert,head);
 return {head,assets:assetMap(JSON.stringify(genesis),JSON.stringify(cert))};
}
test('activated 1.52 unredacted genesis has no scoped replay authority',()=>{
 assert.deepEqual(JSON.parse(snapshot).roleBindings,[]);
 const read=ledgerGenesis({readActivation:()=>released});
 assert.deepEqual(read(),unavailable);
 assert.deepEqual(read({roleBindings:rows()}),unavailable);
 assert.deepEqual(ledgerGenesis({readActivation:()=>{throw Error()}})(),unavailable);
});
test('a complete activation resolves only explicit key-bound roles and guards changed heads',()=>{
 let current=fixture(s=>s.roleBindings.push(...rows('uor://other',key(8),'contributor')));
 const read=ledgerGenesis({readActivation:()=>current});
 const result=read();
 assert.equal(result.available,true);
 assert.deepEqual(result.issuedCertificates.map(x=>x.certificate.role),['maintainer','contributor']);
 result.assertCurrent();
 current=fixture();
 assert.throws(result.assertCurrent,/LEDGER_AUTHORITY_UNAVAILABLE/);
 let n=0;
 assert.deepEqual(ledgerGenesis({readActivation:()=>n++?released:current})(),unavailable);
});
test('refuses incomplete, duplicate, ambiguous, expired or unscoped genesis evidence',()=>{
 for(const change of [
   s=>s.roleBindings.pop(),s=>s.roleBindings.push(s.roleBindings[0]),
   s=>s.roleBindings.forEach(row=>{delete row.publicKeyRaw}),
   s=>s.roleBindings[0].publicKeyRaw=key(2),s=>s.roleBindings[0].role='contributor',
   s=>s.roleBindings[0].revoked=true,s=>s.roleBindings[0].role='operator',
   s=>s.roleBindings.push(...rows('uor://other')),s=>s.roleBindings=rows('uor://uor.foundation'),
   (s,c)=>s.roleBindings=rows('uor://example',c.certificate.publicKey.raw),
   s=>s.roleBindings=rows('uor://example',key(8),'contributor'),
   s=>s.organizations[0].steward='uor://other',s=>s.workspace.channel='candidate',
   s=>s.workspace.policyPinMatches=false,s=>s.workspace.revision=sha('different'),
   (_,c)=>c.certificate.expiresAt='2000-01-01',(_,c)=>c.certificate.publicKey.raw=key(4),
   (_,c,h)=>h.predicate.version='1.52.0'
 ])assert.deepEqual(ledgerGenesis({readActivation:()=>fixture(change)})(),unavailable);
});
