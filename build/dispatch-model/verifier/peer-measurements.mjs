// Check the complete IDs, not numeric prefixes shared by unrelated rows.
// Replay the raw attestation in memory. Only a public summary leaves the test.
import assert from 'node:assert/strict';
import {reviewBrowserProbes} from './browser-probes.mjs';

export function reviewPeerRun(ui,inspection,subject,{suite,calls},revoked,personal=false,approval=null,live=null){
 const replay=reviewBrowserProbes(ui,suite,inspection);
 const ids=ui.userJourneys.map(j=>j.id);
 const rows=new Map(suite.results.map(row=>[row.id,row]));
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(rows.size,suite.results.length);
 assert.equal(suite.expectedJourneys,ids.length);
 assert.equal(suite.total,ids.length);
 assert.equal(suite.executedJourneys,rows.size);
 assert.ok(suite.results.every(row=>ids.includes(row.id)&&typeof row.pass==='boolean'));
 assert.deepEqual(suite.duplicateJourneys,[]);
 assert.deepEqual(suite.unexpectedJourneys,[]);
 const failed=suite.results.filter(row=>!row.pass).map(row=>row.id);
 const missing=ids.filter(id=>!rows.has(id));
 assert.deepEqual(suite.missingJourneys,missing);
 assert.equal(suite.passed,rows.size-failed.length);
 assert.equal(suite.allPassed,!failed.length&&!missing.length);
 const authorities=calls.map(c=>c.role);
 assert.ok(calls.every(c=>c.status===200));
 assert.deepEqual(authorities,revoked?['namespace','local','peer']:['namespace','local','peer','namespace']);
 const identity=rows.get('J-14-cross-os-user-interop');
 const diagnostic=rows.get('J-13-in-prism-testnet-j01-j14');
 assert.equal(replay.passed,revoked?25:26);
 assert.equal(identity.pass,!revoked);
 if(!revoked)assert.ok(identity.detail===subject,'J-14 principal mismatch');
 assert.equal(identity.evidence.values.samePrincipal,!revoked);
 assert.equal(diagnostic.pass,!revoked);
 assert.deepEqual(diagnostic.evidence.blocked,revoked?[identity.id]:[]);
 const common=[{step:'reload',priorPage:true},{step:'account',holderMatches:true}];
 const enrollment=rows.get('J-30-guided-onboarding-account-creation');
 const profile=rows.get('J-31-onboarding-profile-publish');
 assert.ok(enrollment.pass&&profile.pass);
 assert.deepEqual(enrollment.evidence.steps,[...common,{step:'claimed',code:'HANDLE_ALREADY_CLAIMED'},
   {step:'sameKey',authenticated:true,unchanged:true}]);
 assert.deepEqual(profile.evidence.steps,[...common,{step:'published',snapshotMatches:true,ownerMatches:true},
   {step:'visibility',anonymousStatus:403}]);
 const assistant=rows.get('J-33-onboarding-assistant-connect');
 assert.equal(assistant.pass,true);
 assert.deepEqual(assistant.evidence.steps,[{step:'register',role:'contributor'},{step:'authorized',ownList:true},
   {step:'isolation',status:403},{step:'revoked',status:401,inactive:true}]);
 const checked=[enrollment,profile,assistant];
 if(live){
   const handoff=rows.get('J-26-durable-rekor-draft-scm-handoff');
   assert.ok(handoff?.pass);
   assert.deepEqual(handoff.evidence.steps,[{step:'draft',private:true,durable:true},
     {step:'revision',parentMatches:true,rebased:true},{step:'queue',sameOperations:true},{step:'dismiss',absent:true}]);
   checked.push(handoff);
   const continuity=rows.get('MJ-38');
   assert.ok(continuity?.pass);
   const trace=continuity.evidence.steps;
   assert.deepEqual(trace.map(x=>x.step),['/graphql','execute_graphql','prism_flow_run']);
   const [direct,mcp,run]=trace.map(x=>x.value);
   assert.equal(live.version,'1.53.0');
   assert.deepEqual(direct,{data:{workspace:live}});
   assert.deepEqual(mcp,direct);
   assert.equal(run.sent.specVersion,inspection.version);
   assert.equal(run.sent.flowId,'journey-38');
   assert.ok(run.elapsedMs>3000);
   assert.deepEqual(run.sent,run.restored);
   assert.equal(run.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
 }
 if(personal){
   const publication=rows.get('J-27-namespace-sovereign-personal-scm');
   const launch=rows.get('J-28-personal-prism-app-launch');
   assert.ok(publication?.pass&&launch?.pass);
   assert.deepEqual(publication.evidence.steps,[{step:'reload',priorPage:true},{step:'private',sameCommit:true,sealed:true},
     {step:'system',sameRevision:true}]);
   assert.deepEqual(launch.evidence.steps,[{step:'pin',pinned:true},{step:'media',sandboxed:true,receiptVerified:true},
     {step:'transition',sameModule:true,sameTransition:true}]);
   checked.push(publication,launch);
 }
 if(approval){
   const row=rows.get('J-24-race-free-causal-consistency-and-preview');
   assert.equal(row?.pass,true);
   assert.deepEqual(row.evidence.steps,approval);
   checked.push(row);
 }
 const steps=Object.fromEntries(checked.map(r=>[r.id,r.evidence.steps]));
 return {...replay,observed:[...rows.keys()],steps,total:ids.length,executed:rows.size,journeysPassed:suite.passed,allPassed:suite.allPassed,
   identity:identity.pass,diagnostic:diagnostic.pass,authorities,failed,missing};
}
