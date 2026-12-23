// J-33 disposable stale-page comparison. No real publisher writes.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {installation} from './mcp-delegation-hosted.mjs';
import {assistantBrowser} from './delegation-browser.mjs';

const root=resolve(process.argv[2]);
const checks=process.argv[3]==='--browser-checks';
const original=process.argv[3]==='--original';
assert.equal(process.argv.length,original||checks?4:3);
const expected=checks?'63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49':original?'ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c':
 '2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520';
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,expected);
const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
await withApprovedMember(root,root,root,async(slot,enrollment,approval)=>{
 const {origin,image,installed,memberProfile}=slot;
 const {ledgerSha256}=installed.ledger;
 assert.equal(slot.imageSha256,expected);
 assert.equal(enrollment.environment.candidateSha256,expected);
 assert.deepEqual(enrollment.environment.ledger,installed.ledger);
 assert.equal(approval.after.session.effectiveRoleRead.role,'maintainer');
 const member=enrollment.browser.find(b=>b.finish==='click');
 const worker=installation(origin,ledgerSha256);
 const open=()=>assistantBrowser({image,origin,memberProfile,installed,disposable:true},member);
 const grants=['tabalpha','tabbeta'].map(agentAlias=>({agentAlias,agentPublicKeyRaw:
   generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x}));
 const check=rows=>{
   const list=original?grants.slice(1):grants;
   assert.deepEqual(rows.map(r=>r.agentAlias),list.map(r=>r.agentAlias));
   for(const [i,row] of rows.entries()){
     assert.ok(row.agentPublicKeyRaw===list[i].agentPublicKeyRaw);
     assert.equal(row.revoked,false);
   }
 };
 const browser=await open();
 let written;
 try{
   written=await browser.registerFromTwoTabs(...grants,browser.alice.use(worker));
   check(written);
 }finally{await browser.close()}
 await slot.restart();
 const after=await open();
 try{
   const rows=await after.alice.use(worker).agents();
   check(rows);
   assert.deepEqual(rows,written);
   assert.equal(worker.seen.off,0);
   assert.ok(worker.seen.checked>0);
   console.log(expected,rows.map(r=>r.agentAlias),worker.seen.checked,'independent reads after two registrations and restart');
 }finally{await after.close()}
});
