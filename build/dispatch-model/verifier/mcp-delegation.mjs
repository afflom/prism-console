// Check a J-33 report without running the journey. Every condition is stated
// here, so a report with a missing or weakened observation is refused.
import assert from 'node:assert/strict';
import {publisherLedger} from './publisher-ledger.mjs';
const anonymous=who=>{
 assert.equal(who.authenticated,false);assert.equal(who.role,'anonymous');
 assert.equal(who.uri,null);assert.deepEqual(who.authorizedResources,[]);
};
// `writes` is the ledger count expected of a refusal, or null when the caller
// cannot count entries.
function reviewScenarios(results,writes){
 const denied=(reply,...statuses)=>{
   assert.equal(reply.refused,true);assert.ok(statuses.includes(reply.status),'Unexpected status '+reply.status);
   assert.equal(reply.ledgerWrites,writes);
 };
 for(const r of results){
   const {discovery,identity,allowed,unrelated,administrative,revoked,accountAfterRevocation:own}=r;
   assert.equal(discovery.matchesManifest,true);assert.equal(discovery.sameServer,true);
   assert.equal(discovery.delegatedTools,discovery.manifestTools);assert.ok(discovery.anonymousTools<discovery.delegatedTools);
   assert.notEqual(r.agentKey,r.accountKey);
   assert.equal(r.separation.distinctKeys,true);assert.equal(r.separation.humanKeySeen,false);assert.ok(r.separation.agentRequests>0);
   anonymous(identity.beforeDelegation);
   // A bearer that names the account still resolves to the key that signed it.
   for(const who of [identity.delegated,identity.claimedOwner,r.oauth.identity]){
     assert.equal(who.authenticated,true);assert.equal(who.uri,r.agent);assert.equal(who.owner,r.account);
     assert.equal(who.role,'contributor');assert.equal(who.isDelegatedAgent,true);assert.equal(who.isMaintainer,false);
     assert.equal(who.keyFingerprint,r.agentKey);assert.deepEqual(who.authorizedResources,[r.account+'/*']);
   }
   assert.equal(r.oauth.scope,'uor:read');denied(r.oauth.edit,403);
   assert.equal(allowed.edit.refused,false);assert.equal(allowed.edit.status,200);assert.equal(allowed.edit.ledgerWrites,writes===null?null:1);
   assert.equal(allowed.ownerReadback.exact,true);assert.equal(allowed.ownerReadback.facetBitmask,4095);
   for(const key of ['readWorkspace','listDrafts','writeDraft','commit'])denied(unrelated[key],403);
   assert.equal(unrelated.ownDraftCount,0);
   for(const key of ['promoteSelf','enrollAnother','reconcileRelease'])denied(administrative[key],401,403);
   assert.equal(administrative.agentsUnchanged,true);
   for(const session of ['openSession','reconnected','replayedBearer']){
     const {whoAmI,...calls}=revoked[session];
     anonymous(whoAmI);assert.deepEqual(Object.keys(calls),['read','workspace','privileged','edit']);
     for(const reply of Object.values(calls))denied(reply,401);
   }
   // tools/list is a public catalogue. Any presented bearer selects the full
   // listing, so authority is judged by the refused calls above.
   assert.ok(revoked.listedTools>=discovery.anonymousTools);
   anonymous(revoked.oauthAccess.whoAmI);denied(revoked.oauthAccess.read,401);
   // A refresh may still rotate the grant. The rotated session has no authority.
   if(revoked.oauthRefresh.status===200){anonymous(revoked.oauthRefresh.whoAmI);denied(revoked.oauthRefresh.read,401)}
   else assert.ok([400,401].includes(revoked.oauthRefresh.status));
   assert.equal(own.whoAmI.uri,r.account);assert.equal(own.whoAmI.authenticated,true);
   assert.equal(own.whoAmI.keyFingerprint,r.accountKey);
   if(own.whoAmI.isMaintainer===true){
     assert.equal(own.whoAmI.role,'maintainer');
     assert.ok(own.whoAmI.isDelegatedAgent===undefined||own.whoAmI.isDelegatedAgent===false);
     assert.deepEqual(r.ownerAuthority,{role:'maintainer',isMaintainer:true,subject:r.account,
       accountRole:'member',accountKey:r.accountKey});
   }else{
     assert.equal(r.ownerAuthority,undefined);
     assert.equal(own.whoAmI.isDelegatedAgent,false);
   }
   assert.equal(own.saved,true);assert.equal(own.title,'Edited by the account');assert.equal(own.activeAgents,0);
 }
}
export function reviewDelegation(report){
 assert.equal(report.type,'prism.mcp-delegation.review.v1');
 assert.match(report.bundleSha256,/^[a-f0-9]{64}$/);assert.equal(report.client.separateProcess,true);
 assert.deepEqual(report.results.map(r=>r.engine),['native','portable']);
 reviewScenarios(report.results,0);
 return {engines:report.results.length,scenarios:3};
}

// A run over the network names the installation it was compared with. `installed`
// comes from verifier/publisher-receipt.mjs, never from the worker.
export function reviewHostedDelegation(report,installed,scope='publisher-testnet'){
 assert.equal(report.type,'prism.mcp-delegation.hosted.v1');
 assert.equal(report.scope,scope,'Not a '+scope+' observation');
 const {bundleSha256,ledger,responsesChecked,responsesOffLedger}=report.environment;
 assert.equal(bundleSha256,installed.imageSha256,'Report names another image');
 if(scope==='publisher-testnet')assert.deepEqual(publisherLedger(ledger),publisherLedger(installed.ledger),'Report names another installation');
 else assert.equal(ledger,undefined,'A rehearsal has no publisher ledger');
 assert.ok(responsesChecked>0&&responsesOffLedger===0,'A response was read off the ledger');
 assert.equal(report.client.separateProcess,true);
 assert.equal(report.result.engine,'network');
 reviewScenarios([report.result],null);
 // Entries cannot be counted from outside, so the refused drafts must be absent.
 assert.equal(report.result.accountAfterRevocation.draftCount,1);
 assert.ok(!/Bearer |uor1\.|uor_code1\.|uor_rt1\.|privateKey|"d":|signatureBase64|payloadBase64/.test(JSON.stringify(report)),'Report holds a credential');
 return {scenarios:3,scope};
}
