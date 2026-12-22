import {reviewPair} from './studio.mjs';
import assert from 'node:assert/strict';
export function reviewPersonal(report,ui,session,inspected,studio){
 const ids=['J-27-namespace-sovereign-personal-scm','J-28-personal-prism-app-launch'];
 const steps=[
   [{step:'reload',priorPage:true},{step:'private',sameCommit:true,sealed:true},{step:'system',sameRevision:true}],
   [{step:'pin',pinned:true},{step:'media',sandboxed:true,receiptVerified:true},{step:'transition',sameModule:true,sameTransition:true}]
 ];
 const readbacks=ids.map((id,i)=>{
   const journey=ui.userJourneys.find(j=>j.id===id);
   assert.deepEqual(journey.execution,{type:'personal.readback.v1',receipt:i?'launch':'publication',checks:steps[i].map(s=>s.step)});
   return {id,pass:true,detail:'Personal workspace readback confirmed.',evidence:{steps:steps[i]}};
 });
 const {diagnostic:{row:review}}=reviewPair(report.envelopes,studio,ui,inspected,'Independent publisher review',4456000014);
 const failed=[];
 const handoffId='J-26-durable-rekor-draft-scm-handoff',releaseId='J-29-zero-host-web-agent-release-handoff';
 const missing=[releaseId];
 const handoff={id:handoffId,pass:true,detail:'SCM handoff confirmed.',evidence:{steps:[
   {step:'draft',private:true,durable:true},{step:'revision',parentMatches:true,rebased:true},
   {step:'queue',sameOperations:true},{step:'dismiss',absent:true}]}};
 const total=ui.userJourneys.length,passed=total-missing.length-failed.length;
 const keys=['J-32-onboarding-oidc-link-and-verify','J-33-onboarding-assistant-connect'];
 const delegation=keys.map((id,i)=>{
   const steps=i?[{step:'register',role:'contributor'},{step:'authorized',ownList:true},{step:'isolation',status:403},{step:'revoked',status:401,inactive:true}]:
     [{step:'contact',verified:false},{step:'link',accountBound:true},{step:'session',authenticated:true},{step:'unlink',status:401,absent:true}];
   assert.deepEqual(ui.userJourneys.find(j=>j.id===id).execution,{type:'delegation.readback.v1',receipt:i?'assistant':'identity',checks:steps.map(x=>x.step)});
   return {id,pass:true,detail:'Delegation readback confirmed.',evidence:{steps}};
 });
 const request=(query,status,...returned)=>({query,status,authorized:true,returned});
 const who='{ whoAmI }',agents='{ whoAmI userAgents }';
 const checks=[request(who,200,'whoAmI'),request(who,401),request(agents,200,'whoAmI','userAgents'),
   request('query($ns:String!){namespacePrisms(namespace:$ns)}',403),request(agents,401)];
 assert.deepEqual(report.diagnostic,{handoff,review,blocked:1,readbacks,checks,delegation,namespaceReads:2,replayed:1,worker:'https://prism.uor.foundation/sw.js',
   passed,total,failed,missing,allPassed:false});
 assert.deepEqual(session,{scope:'Disposable account with tokeninfo fixture and temporary Ed25519 contributor',
   bundleSha256:inspected.bundleSha256,readbacks:delegation,passed:total-5,total,missing:[handoffId,...ids,releaseId],failed:[review.id],allPassed:false});
 return {confirmed:[review.id,handoff.id],deploymentIntercepted:true,readbacks:ids,delegation:keys,requests:checks.length,providerFixture:true,passed,total,missing,failed,allPassed:false};
}
