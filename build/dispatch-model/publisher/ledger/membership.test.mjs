// Offline only. Expose the closure solely in this test copy. No credentials,
// signed records or new identities are created here.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost} from '../../tests/runtime.mjs';
import {membershipHost} from '../../tests/membership-image.mjs';
import {released,fixture} from '../../tests/ledger-activation.mjs';
import {ledgerGenesis} from '../../verifier/ledger-genesis.mjs';
import {installMembership} from './membership.mjs';

const source=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'utf8');
assert.equal(createHash('sha256').update(source).digest('hex'),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const generated=installMembership(source);
const probe=generated.replace('return {PRIVATE_DIRECTORY,','return {currentMembership,PRIVATE_DIRECTORY,');
const {currentMembership}= (await loadHost(probe)).publisherHost(null);
const refused=/LEDGER_AUTHORITY_UNAVAILABLE/;
function replay(change=()=>{}){
 // The existing candidate test vector exercises only anonymous public replay.
 let current=fixture(),caller;
 const readActivation=ledgerGenesis({readActivation:()=>current});
 const queries=[];
 const invalidate=()=>{current=released};
 const invoke=async({publisherDirectory,tool,args})=>{
   assert.equal(tool,'execute_graphql');
   queries.push(args.query);
   caller??=await membershipHost(publisherDirectory);
   const response=await caller(args,tool);
   change({response,invalidate,queries});
   return response;
 };
 return {readActivation,invoke,invalidate,queries};
}

test('projection stays private to publisherHost and uses portable helpers',async()=>{
 assert.equal((await loadHost(generated)).publisherHost(null).currentMembership,undefined);
 const code=generated.slice(generated.indexOf('async function currentMembership('),generated.indexOf('async function serveEntry(n,r){'));
 assert.doesNotMatch(code,/node:|readFileSync|createHash|Buffer\.|\beval\(|new Function|\bfetch\(/);
 assert.throws(()=>installMembership(generated));
 assert.throws(()=>installMembership(''));
});
test('1.52 has no reviewer and must never dispatch unauthorized replay',async()=>{
 const api=replay();
 api.invalidate();
 await assert.rejects(currentMembership(api),refused);
 assert.equal(api.queries.length,0);
});
test('guest public replay returns only pinned signers without a caller privilege',async()=>{
 const api=replay();
 const result=await currentMembership(api);
 assert.equal(result.certificate,null);
 assert.deepEqual(result.publisherDirectory.issuedCertificates,api.readActivation().issuedCertificates);
 assert.deepEqual(api.queries,['{ whoAmI }','{ workspace { uri revision channel } pureKappaLedger releaseProposals }',
   '{ workspace { uri revision channel } pureKappaLedger releaseProposals }']);
 result.assertCurrent();
 api.invalidate();
 assert.throws(result.assertCurrent,refused);
});
test('an activation change, missing replay evidence or failing guest never becomes a role',async()=>{
 await assert.rejects(currentMembership(replay(({invalidate})=>invalidate())),refused);
 await assert.rejects(currentMembership(replay(({response})=>{
   delete response.structuredContent.data.pureKappaLedger;
 })),refused);
 await assert.rejects(currentMembership(replay(({response,queries})=>{
   if(queries.length===3)delete response.structuredContent.data.releaseProposals;
 })),refused);
 await assert.rejects(currentMembership({...replay(),invoke:async()=>{throw Error('guest failure')}}),refused);
});
