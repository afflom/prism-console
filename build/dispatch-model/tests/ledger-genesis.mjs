import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ledgerGenesis} from '../verifier/ledger-genesis.mjs';
import {sha,snapshot,released,unavailable,key,rows,fixture} from './ledger-activation.mjs';

test('activated 1.52 unredacted genesis has no scoped replay authority',()=>{
 assert.deepEqual(JSON.parse(snapshot).roleBindings,[]);
 const read=ledgerGenesis({readActivation:()=>released});
 assert.deepEqual(read(),unavailable);
 assert.deepEqual(read({roleBindings:rows()}),unavailable);
 assert.deepEqual(ledgerGenesis({readActivation:()=>{throw Error()}})(),unavailable);
});
test('a complete activation resolves only explicit key-bound roles and guards changed heads',()=>{
 let current=fixture(s=>s.pureKappaGenesis.replayRoleBindings.push(...rows('uor://other',key(8),'contributor')));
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
   s=>{s.roleBindings=rows();delete s.pureKappaGenesis.replayRoleBindings},
   s=>{s.pureKappaGenesis.type='other'},
   s=>{delete s.pureKappaGenesis},
   s=>s.pureKappaGenesis.replayRoleBindings.pop(),s=>s.pureKappaGenesis.replayRoleBindings.push(s.pureKappaGenesis.replayRoleBindings[0]),
   s=>s.pureKappaGenesis.replayRoleBindings.forEach(row=>{delete row.publicKeyRaw}),
   s=>s.pureKappaGenesis.replayRoleBindings[0].publicKeyRaw=key(2),s=>s.pureKappaGenesis.replayRoleBindings[0].role='contributor',
   s=>s.pureKappaGenesis.replayRoleBindings[0].revoked=true,s=>s.pureKappaGenesis.replayRoleBindings[0].role='operator',
   s=>s.pureKappaGenesis.replayRoleBindings.push(...rows('uor://other')),s=>s.pureKappaGenesis.replayRoleBindings=rows('uor://uor.foundation'),
   (s,c)=>s.pureKappaGenesis.replayRoleBindings=rows('uor://example',c.certificate.publicKey.raw),
   s=>s.pureKappaGenesis.replayRoleBindings=rows('uor://example',key(8),'contributor'),
   s=>s.organizations[0].steward='uor://other',s=>s.workspace.channel='candidate',
   s=>s.workspace.policyPinMatches=false,s=>s.workspace.revision=sha('different'),
   (_,c)=>c.certificate.expiresAt='2000-01-01',(_,c)=>c.certificate.publicKey.raw=key(4),
   (_,c,h)=>h.predicate.version='1.52.0'
 ])assert.deepEqual(ledgerGenesis({readActivation:()=>fixture(change)})(),unavailable);
});
