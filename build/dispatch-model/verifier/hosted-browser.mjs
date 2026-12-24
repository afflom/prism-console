import {verifyAdmissionObservation} from './admission.mjs';
import {blake3} from '@noble/hashes/blake3';
import {checkedOrigin,packageEvidence} from './browser-installation.mjs';
// Replay independently reviewed redacted browser records. The receipt pin
// and the review index pin are supplied outside the browser and its reports.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {browserSteps} from './browser-steps.mjs';
import {canonical} from './canonical.mjs';
import {checkInventory,compareOutcomes} from './browser-inventory-review.mjs';
import {publisherLedger,observePublisherLedger} from './publisher-ledger.mjs';
import {providerJourney,checkProviderRecovery} from './provider-recovery.mjs';
const policy=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)));
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function digest(value){
 assert.ok(typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&!/^0+$/.test(value));
 return value;
}
function open(bytes,pin){
 assert.ok(Buffer.isBuffer(bytes)&&sha(bytes)===digest(pin));
 const value=JSON.parse(bytes);
 assert.ok(bytes.equals(Buffer.from(canonical(value))));
 return value;
}
function same(a,b){assert.ok(canonical(a)===canonical(b))}
function distinct(...values){assert.equal(new Set(values.map(digest)).size,values.length)}
// Both browser sessions must return this same queue history under the
// independent review pin. Recompute revisions from the promoted operations,
// using the same candidate formula as release-statements.mjs.
export function reviewDraftRebase(root,{initial,parent,promotions}){
 distinct(initial,parent);
 assert.equal(initial,root);
 assert.ok(Array.isArray(promotions)&&promotions.length>0);
 let baseRevision=root;
 const seen=new Set([root]);
 for(const link of promotions){
   const {operations,candidateRevision}=link;
   assert.ok(Array.isArray(operations)&&operations.length>0);
   // Keep private draft IDs and other queue fields out of the observation.
   assert.deepEqual(link,{status:'promoted',expectedRevision:baseRevision,candidateRevision,operations});
   assert.equal(candidateRevision,sha(canonical({baseRevision,operations})));
   assert.ok(!seen.has(candidateRevision));
   seen.add(candidateRevision);
   baseRevision=candidateRevision;
 }
 assert.equal(parent,baseRevision);
}
function verifyOutcome(id,observed,bundle,bytes,installation){
 const model=name=>JSON.parse(bundle.assets[name].bodyText);
 const catalog=()=>model('/catalog/uor-foundation.json');
 const hash=value=>'blake3:'+Buffer.from(blake3(value)).toString('hex');
 switch(id){
 case 'J-01-cold-home-boot':
   assert.equal(observed.focus,'main-content');
   assert.equal(observed.visiblePanel,'prism-home-panel');
   assert.equal(observed.notification,'closed');
   assert.equal(observed.consoleErrors,0);
   assert.equal(observed.developerClutter,0);
   break;
 case 'J-02-address-bar-resolve':
   assert.equal(observed.uri,'uor://uor/context/agent-operating-context');
   assert.match(observed.kappa,/^blake3:[a-f0-9]{64}$/);
   assert.equal(observed.kappa,model('/artifacts/agent-operating-context.json').kappa);
   break;
 case 'J-18-semantic-browser-rendering':
   assert.equal(observed.uri,'uor://uor/context/agent-operating-context');
   assert.match(observed.target,/^uor:\/\/[^\s]+$/);
   assert.notEqual(observed.target,observed.uri);
   assert.equal(observed.defaultJson,false);
   assert.equal(observed.sourceMatches,true);
   break;
 case 'J-04-explorer-zero-default-discovery':
 case 'J-05-install-and-pin-favorites': {
   const c=catalog();
   const embeds=c.items.find(i=>i.embeds?.some(e=>e['@type']==='PrismApp')).embeds;
   const app=embeds.find(e=>e['@type']==='PrismApp');
   if(id.startsWith('J-04')){
     assert.equal(observed.discovered,app.uri);
     assert.equal(observed.via,c.title);
     assert.equal(observed.subscriptions,1);
   }else{
     const audio=embeds.find(e=>e['@type']==='AudioObject');
     assert.equal(observed.app,app.uri);
     assert.deepEqual(observed.pinned,[true,false]);
     assert.equal(observed.url,audio.contentUrl);
     assert.equal(observed.contentDigest,audio.contentDigest);
     assert.equal(observed.title,audio.name);
     assert.ok(Number.isFinite(observed.duration)&&observed.duration>20);
     assert.equal(observed.paused,true);
   }
   break;
 }
 case 'J-06-media-playback-light-dark-a11y':
   assert.equal(observed.motion,'reduced');
   assert.deepEqual(observed.muted,[true,false]);
   assert.deepEqual(observed.measures.map(m=>m.theme),['light','dark']);
   for(const {pairs} of observed.measures){
     assert.deepEqual(pairs.map(p=>[p.bg,p.fg]),['canvas','surface','glass','muted'].flatMap(bg=>
       ['1','2','accent','ok','warn'].map(fg=>[bg,fg])));
     for(const {ratio} of pairs)assert.ok(Number.isFinite(ratio)&&ratio>=4.5&&ratio<=21);
   }
   break;
 case 'J-26-durable-rekor-draft-scm-handoff':{
   reviewDraftRebase(model('/artifacts/prism-workspace-source.json').parentRevision,observed);
   distinct(observed.draftReceiptSha256,observed.queuedReceiptSha256);
   assert.deepEqual(observed.checks,[
     {step:'draft',private:true,durable:true},{step:'revision',parentMatches:true,rebased:true},
     {step:'queue',sameOperations:true},{step:'dismiss',absent:true}
   ]);
   break;
 }
 case 'J-26-zero-trust-user-isolation-and-threat-model':
   assert.deepEqual(observed.anonymous,[401,401,401]);
   assert.deepEqual(observed.cross,[403,403]);
   assert.deepEqual(observed.routes,[{path:'/proposals.json',status:401,disclosed:0},{path:'/mcp-snapshot.json',status:200,disclosed:0}]);
   assert.equal(observed.rebuilt,sha(bytes));
   assert.equal(observed.identityLinks,0);
   assert.equal(observed.inModel,0);
   break;
 case 'J-27-capability-grant-and-stream-sharing':
   assert.equal(observed.wildcard,'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN');
   assert.deepEqual(observed.versions,[true,false,false,false,false]);
   if(model('/artifacts/prism-workspace-source.json').runtime.releaseSelection){
     const selection=model('/artifacts/prism-workspace-source.json').runtime.releaseSelection;
     const operators=selection.signers.filter(row=>row.keys==='operator');
     assert.deepEqual(operators,[{keys:'operator',version:['same','same','greater']}]);
     assert.deepEqual(observed.patchRule,{operation:'versionAllows',policy:operators[0].version});
   }else assert.equal(observed.patchRule,undefined);
   assert.deepEqual(observed.proofs,[
     {result:'AgentInbox',statuses:[200,403,200,403,403,403,403]},
     {result:'Issued',statuses:[200,403,200,403,200,200,403]}
   ]);
   break;
 case 'J-27-namespace-sovereign-personal-scm':
   assert.equal(observed.workspace,model('/artifacts/prism-workspace-source.json').parentRevision);
   assert.equal(observed.visibility,'private');
   assert.equal(observed.sealed,true);
   assert.equal(observed.published,true);
   assert.equal(observed.ownerMatches,true);
   assert.equal(observed.systemWrites,0);
   break;
 case 'J-28-personal-prism-app-launch':
   assert.equal(observed.pinned,true);
   assert.equal(observed.verified,true);
   assert.equal(observed.sandbox,'');
   assert.equal(observed.nextState,'Bound');
   assert.equal(observed.matches,true);
   break;
 case 'J-21-hoare-triple-persistence-and-protocol-closure':{
   const feed=catalog();
   assert.equal(feed.totalItems,feed.items.length);
   const kappas=feed.items.flatMap(row=>[...row.embeds||[],row]).map(({kappa,...item})=>{
     assert.equal(kappa,hash(Buffer.from(canonical(item))));
     return kappa;
   });
   assert.ok(kappas.length);
   assert.deepEqual(observed.catalog,kappas);
   assert.deepEqual(observed.operation,{op:'upsert_concern',prism:'console-ui',payload:{
     id:'schema-driven-check',pattern:'pat.schema-generated-forms',summary:'Isolated persistence observation'}});
   assert.equal(observed.issuer,'https://accounts.google.com');
   assert.equal(observed.focus,'acct-oidc-email');
   assert.equal(observed.privateReload,true);
   break;
 }
 case 'J-13-in-prism-testnet-j01-j14':{
   const ui=model('/artifacts/console-ui-model.json');
   const baseline=ui.userJourneys.map(j=>j.id).filter(id=>/^J-(0[1-9]|1[0-4])-/.test(id)).sort();
   assert.equal(baseline.length,14);
   assert.deepEqual(observed.baseline,baseline);
   assert.equal(observed.registered,ui.interactions.length);
   assert.deepEqual(observed.blocked,[]);
   assert.deepEqual(observed.drift,[]);
   assert.equal(observed.orphans,0);
   assert.equal(observed.samples.length,40);
   assert.equal(ui.contrastChecks.length,40);
   for(const [i,{mode,bg,fg,ratio,minimum}] of observed.samples.entries()){
     const check=ui.contrastChecks[i];
     assert.deepEqual([mode,bg,fg],[check.mode,check.bg,check.fg]);
     assert.equal(minimum,fg==='inkPrimary'?7:4.5);
     assert.ok(Number.isFinite(ratio)&&ratio>=minimum&&ratio<=21);
   }
   assert.equal(observed.fullSuite,false);
   assert.equal(observed.warning,'Testnet did not qualify this workspace. No patch was proposed.');
   assert.deepEqual(observed.attempts,[]);
   break;
 }
 case 'J-10-install-scm-stakeholder-app':
   assert.equal(observed.installed,catalog().items.find(x=>x.route==='#scm').name);
   assert.deepEqual(observed.orders,[['second','first'],['first','second'],['first'],[],['first','second']]);
   assert.equal(observed.emptyRefused,true);
   assert.equal(observed.signRequests,0);
   break;
 case 'J-12-schema-generated-forms':
   assert.equal(observed.kernel,bundle.manifest.sha256);
   assert.equal(observed.admissible,true);
   assert.equal(observed.simd,true);
   assert.equal(observed.op,'upsert_concern');
   assert.equal(observed.options,16);
   assert.equal(observed.signed,true);
   assert.equal(observed.admitted,true);
   assert.equal(observed.status,'ready_to_sign');
   break;
 case 'J-25-self-hosted-mcp-runtime-and-jwks':
 case 'J-23-mcp-oauth-cimd-compliance':
 case 'J-20-admission-stub-and-component-intent':
 case 'J-22-wasm-admission-planted-defect-rejection':
   verifyAdmissionObservation(id.slice(0,4),observed,bundle,installation);
   break;
 case 'J-07-profile-custody-onboarding':
   assert.equal(observed.algorithm,'Ed25519');
   assert.deepEqual(observed.reloaded,['handle','orgs','contacts']);
   assert.equal(observed.visibility,'private');
   assert.equal(observed.keyMatches,true);
   break;
 case 'J-17-profile-photo-and-humane-ux':
   assert.deepEqual(observed.slots,['noti-profile-img','prof-avatar-img','pdrawer-avatar-img']);
   assert.equal(observed.width,160);
   assert.equal(observed.height,160);
   assert.equal(observed.visibility,'private');
   assert.equal(observed.format,'data:image/webp');
   break;
 case 'J-08-agent-delegation-settings':
 case 'J-16-account-custody-and-assistants':
   assert.equal(observed.role,'contributor');
   assert.equal(observed.before,401);
   assert.equal(observed.delegated,200);
   assert.equal(observed.reopened,200);
   assert.equal(observed.revoked,401);
   if(id.startsWith('J-16')){
     assert.equal(observed.vaultPreserved,true);
     assert.equal(observed.sameOwner,true);
     assert.deepEqual(observed.exported,['exportedAt','profile','publicKeyRaw','subject']);
   }
   break;
 case 'J-09-pwa-offline-sovereignty':
   assert.deepEqual(observed.paths,['/','/brand-theme.css','/catalog/uor-foundation.json','/favicon.ico',
     '/index.html','/manager-app.js','/manifest.webmanifest']);
   assert.deepEqual(observed.views.map(v=>v.name),['home','settings']);
   for(const view of observed.views){
     assert.ok(Number.isSafeInteger(view.controls)&&view.controls>0);
     assert.equal(view.status,200);
     assert.equal(view.worker,true);
   }
   assert.deepEqual(observed.after,{stores:['unrelated-cache'],prefs:'retained'});
   break;
 case 'J-11-in-prism-compiler':
   assert.equal(observed.bundle,hash(bytes));
   assert.equal(observed.source,bundle.manifest.sourceBlake3);
   assert.match(observed.clipboard,/^blake3:[0-9a-f]{64}$/);
   break;
 case 'J-03-hiding-app-drawer':
   assert.ok(Number.isSafeInteger(observed.before)&&Number.isSafeInteger(observed.filtered));
   assert.ok(observed.filtered>0&&observed.filtered<observed.before);
   assert.equal(observed.contained,20);
   assert.equal(observed.restored,true);
   break;
 case 'J-15-profile-drawer-quick-controls':
   assert.equal(observed.theme,'dark');
   assert.equal(observed.dnd,true);
   assert.equal(observed.reloaded,true);
   break;
 case 'J-19-no-redundant-launcher-chrome':
   assert.deepEqual(observed.routes,['profile','settings']);
   assert.equal(observed.duplicateLaunchers,0);
   break;
 case 'MJ-38':
   assert.equal(observed.parity,true);
   digest(observed.workspace);
   assert.equal(digest(observed.checkpoint),digest(observed.resumed));
   assert.ok(Number.isSafeInteger(observed.elapsedMs)&&observed.elapsedMs>3000);
   assert.equal(observed.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
   assert.equal(observed.verified,true);
   break;
 case 'J-14-cross-os-user-interop':
   assert.equal(observed.verdict,'verified');
   assert.equal(observed.samePrincipalInvariant,true);
   assert.match(observed.signedPeer,/^uor:\/\/[^/\s]+\/prisms\/user$/);
   assert.notEqual(observed.signedPeer,'uor://prism/prisms/user');
   break;
 case 'J-30-guided-onboarding-account-creation':
   digest(observed.canonicalSubjectDigest);
   assert.equal(observed.handleClaimed,true);
   assert.equal(observed.duplicateHandleCode,'HANDLE_ALREADY_CLAIMED');
   assert.equal(observed.duplicateAuthDenied,true);
   break;
 case 'J-31-onboarding-profile-publish':
   assert.equal(observed.published,true);
   assert.equal(observed.ownerMatches,true);
   assert.equal(observed.snapshotMatches,true);
   assert.equal(observed.anonymousStatus,403);
   break;
 }
}

function checkStep(e,id,session,control,ledger,spec,bundle,namespace){
 assert.equal(e.type,'prism.browser.step-evidence.v1');
 assert.equal(e.id,id);
 assert.equal(e.session,session);
 assert.equal(e.control,control);
 assert.equal(e.kind,spec.kind);
 if(e.kind==='control'){
   assert.equal(e.tag,spec.tag);
   if(spec.element){
     assert.equal(e.element,spec.element);
     assert.equal(e.fragment,spec.fragment);
   }
   const activation=['button','a'].includes(e.tag);
   assert.ok((activation?['click','keydown']:['click','input','change','keydown']).includes(e.event));
   assert.equal(typeof e.nonEmpty,'boolean');
 }else if(e.kind==='render'){
   assert.equal(e.tag,spec.tag);
   assert.equal(e.visible,true);
 }else if(e.kind==='fragment'){
   assert.equal(e.fragment,control);
 }else if(e.kind==='model'){
   assert.equal(e.path,spec.path);
   assert.equal(e.responseDigest,spec.responseDigest);
   assert.equal(e.httpStatus,200);
 }else{
   assert.equal(e.operation,control);
   assert.equal(e.ledgerSha256,ledger.ledgerSha256);
   digest(e.requestDigest);
   digest(e.responseDigest);
   if(id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth'){
     assert.equal(e.kind,'request');
     assert.equal(e.path,spec.path);
     assert.equal(e.httpStatus,200);
     assert.equal(e.ok,true);
     if(control==='/oauth/authorize#ksel'){
       assert.equal(e.method,'GET');
       assert.equal(e.visible,true);
       assert.equal(e.selector,'ksel');
     }else{
       assert.equal(e.method,'POST');
       assert.equal(e.authenticated,true);
       if(control==='/mcp#who_am_i')assert.equal(e.via,'who_am_i');
       else{
         assert.equal(control,'/mcp#prismSummaries');
         assert.equal(e.via,'execute_graphql');
         const rows=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText).prismSummaries;
         assert.ok(Array.isArray(rows)&&rows.length&&!canonical(rows).includes('1.34.0'));
         assert.equal(e.summariesSha256,sha(canonical(rows)));
       }
     }
     return;
   }
   if(id==='J-25-self-hosted-mcp-runtime-and-jwks'||id==='J-27-capability-grant-and-stream-sharing'){
     assert.equal(e.kind,'request');
     assert.equal(e.path,spec.path);
     assert.equal(e.method,spec.path==='/mcp'?'POST':'GET');
     assert.equal(e.httpStatus,200);
     assert.equal(e.ok,true);
     if(e.method==='GET'){
       const body=namespace&&spec.path==='/.well-known/jwks.json'?namespace:bundle.assets[spec.path].bodyText;
       assert.equal(e.responseDigest,sha(body));
     }
     return;
   }
   if(id==='J-26-zero-trust-user-isolation-and-threat-model'){
     const status=control==='/mcp-snapshot.json'?200:401;
     assert.equal(e.kind,'request');
     assert.equal(e.path,spec.path);
     assert.equal(e.method,spec.path==='/mcp'?'POST':'GET');
     assert.equal(e.httpStatus,status);
     assert.equal(e.ok,status===200);
     return;
   }
   // These two requests deliberately use invalid inputs. A success is a failure.
   if(id==='J-23-mcp-oauth-cimd-compliance'&&['/oauth/authorize','/oauth/token'].includes(control)){
     assert.equal(e.kind,'request');
     assert.equal(e.path,control);
     assert.equal(e.method,control==='/oauth/token'?'POST':'GET');
     assert.equal(e.ok,false);
     assert.equal(e.httpStatus,400);
     return;
   }
   assert.equal(e.ok,true);
   if(e.kind==='request'){
     assert.equal(e.path,spec.path);
     assert.ok(['GET','POST'].includes(e.method));
     assert.ok(Number.isInteger(e.httpStatus)&&e.httpStatus>=200&&e.httpStatus<400);
   }else assert.equal(e.httpStatus,200);
 }
}

function verifyFacts(id,f,subject,load,reviewStage,expectedRebuilt=subject.imageSha256){
 switch(id){
 case 'J-24-race-free-causal-consistency-and-preview':
   same(f,{previewStatus:200,dhtFallback:false,channel:'isolated-testnet',promoted:subject.imageSha256,
     served:subject.imageSha256,write:digest(f.write),causalRead:f.write,stableChanged:false});
   break;
 case 'J-28-multi-account-oidc-and-chatgpt-mcp-auth':
   distinct(f.first,f.second);
   same(f,{client:'ChatGPT',provider:'live',first:f.first,second:f.second,
     bearerSubjects:[f.first,f.second],summariesDrift:0});
   break;
 case 'J-29-zero-host-web-agent-release-handoff': {
   const receipts=open(load(digest(f.staging)),f.staging);
   const rows=reviewStage(receipts);
   assert.ok(rows.length>1&&rows[0].kind==='kernel-head');
   same(f,{staging:f.staging,head:rows[0].predicateSha256,parts:rows.length-1,
     rebuilt:expectedRebuilt,source:'browser',agent:'web',graphSubmitted:true});
   break;
 }
 case 'J-32-onboarding-oidc-link-and-verify':
   same(f,{provider:'Google',tokenSource:'live',issuerVerified:true,audienceVerified:true,
     subjectVerified:true,nonceVerified:true,unprovedEmailIsContactOnly:true,
     linkedSession:digest(f.linkedSession),revokedSession:f.linkedSession,afterUnlink:401});
   break;
 case 'J-33-onboarding-assistant-connect':
   assert.ok(['live','disposable-sdk'].includes(f.assistant));
   distinct(f.owner,f.agent,f.other);
   same(f,{owner:f.owner,agent:f.agent,other:f.other,delegation:digest(f.delegation),
     reconnectedDelegation:f.delegation,revokedDelegation:f.delegation,ownerAllowed:true,
     crossUserDenied:true,revokedDenied:true,assistant:f.assistant});
   break;
 default: same(f,{});
 }
}

// A private SDK comparison can check these two byte strings before a
// signed inventory exists. It cannot establish graph submission.
export function handoffDigests({bytes,successorBytes,installation}){
 const imageSha256=sha(bytes);
 assert.equal(installation.imageSha256,imageSha256);
 const expectedRebuilt=successorBytes==null?imageSha256:(assert.ok(Buffer.isBuffer(successorBytes),'Expected successor bundle Buffer'),sha(successorBytes));
 return {imageSha256,expectedRebuilt};
}

export function reviewHostedBrowser({bytes,successorBytes=null,installation,indexBytes,reviewPin,load,reviewStage}){
 const ledger=publisherLedger(installation.ledger);
 const {imageSha256,expectedRebuilt}=handoffDigests({bytes,successorBytes,installation});
 assert.equal(installation.receiptSha256,ledger.installationSha256);
 const subject={imageSha256,slotSha256:digest(installation.slotSha256),ledger,...packageEvidence(installation),...(installation.origin===undefined?{}:{origin:checkedOrigin(installation.origin)})};
 const bundle=JSON.parse(bytes);
 const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
 checkInventory(graph,policy.browser,bytes);
 const specs=browserSteps(bundle,graph);
 const index=open(indexBytes,reviewPin);
 same(index.subject,subject);
 assert.equal(index.type,'prism.browser.review.v1');
 assert.equal(typeof index.engine,"string");
 assert.match(index.engine,/^Chromium \d+(\.\d+){3}$/);
 assert.ok(Array.isArray(index.rows));
 const rows=new Map(index.rows.map(r=>[r.id,r]));
 assert.equal(rows.size,index.rows.length);
 for(const id of rows.keys())assert.ok(policy.browser.includes(id));
 const sessions=new Map();
 const outcomes=graph.map(({id,steps,postcondition})=>{
   const result={id,postcondition,steps:steps.map(control=>({control,observed:false})),
     status:'incomplete',sessionPassed:false};
   const review=rows.get(id);
   if(!review)return {...result,reason:'Missing independent review'};
   try{
     const receipt=digest(review.receipt);
     const record=open(load(receipt),receipt);
     same(record.subject,subject);
     assert.equal(record.id,id);
     assert.equal(record.type,'prism.browser.observation.v1');
     assert.equal(record.postcondition,postcondition);
     const {session,readback}=record;
     const namespaces=new Map();
     distinct(session.id,readback.id);
     for(const run of [session,readback]){
       assert.equal(run.clean,true);
       assert.ok(Array.isArray(run.ledgerHeaders)&&run.ledgerHeaders.length>0);
       for(const value of run.ledgerHeaders)
         observePublisherLedger(ledger,new Headers({'x-prism-ledger':digest(value)}));
       const proof=open(load(digest(run.trace)),run.trace);
       const observed=proof.observed;
       assert.ok(observed&&typeof observed==='object'&&!Array.isArray(observed)&&Object.keys(observed).length);
       same(proof,{id,subject,session:run.id,postcondition,observed});
       verifyOutcome(id,observed,bundle,bytes,installation);
       if(id.startsWith('J-25-')&&installation.oauthJwksSha256)namespaces.set(run.id,observed.jwksText);
       same(observed.facts??{},record.facts);
       assert.equal(sha(canonical({id,postcondition,observed})),digest(review.expectedOutcome));
       assert.equal(run.passed,true);
     }
     same(record.steps.map(step=>step.control),steps);
     distinct(session.trace,readback.trace,...record.steps.map(s=>s.trace));
     function verifySteps(run,captures){
       let accountPairs;
       for(const step of captures){
         const proof=open(load(step.trace),step.trace);
         same(proof,{id,subject,session:run.id,control:step.control,observed:true,evidence:digest(proof.evidence)});
         const action=open(load(proof.evidence),proof.evidence);
         checkStep(action,id,run.id,step.control,ledger,specs.get(step.control),bundle,namespaces.get(run.id));
         if(id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth'&&step.control.startsWith('/mcp#')){
           const {pairs}=action;
           same(pairs.map(p=>p.subjectSha256),[record.facts.first,record.facts.second]);
           distinct(...pairs.map(p=>p.identityResponse));
           const expected=sha(canonical(JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText).prismSummaries));
           for(const pair of pairs){
             digest(pair.summaryResponse);
             assert.equal(pair.summariesSha256,expected);
           }
           if(step.control==='/mcp#who_am_i'){
             assert.equal(action.subjectSha256,record.facts.second);
             assert.equal(action.responseDigest,pairs[1].identityResponse);
             accountPairs=pairs;
           }else{
             same(pairs,accountPairs);
             assert.equal(action.responseDigest,pairs[1].summaryResponse);
           }
         }
         assert.equal(step.observed,true);
       }
     }
     verifySteps(session,record.steps);
     if(id==='J-28-multi-account-oidc-and-chatgpt-mcp-auth'){
       same(readback.steps.map(step=>step.control),['/mcp#who_am_i','/mcp#prismSummaries']);
       verifySteps(readback,readback.steps);
     }
     verifyFacts(id,record.facts,subject,load,reviewStage,expectedRebuilt);
     // J-32 requires revocation of the existing session. A separately
     // reviewed fresh login and pre-unlink recovery can also support #12.
     let provider={};
     if(id===providerJourney&&Object.hasOwn(review,'providerReview')){
       const pin=digest(review.providerReview);
       checkProviderRecovery(open(load(pin),pin),record,receipt);
       provider={providerRecoverySha256:pin};
     }
     for(const run of [session,readback]){
       if(!sessions.has(run.id))sessions.set(run.id,new Set());
       sessions.get(run.id).add(id);
     }
     if(id==='J-33-onboarding-assistant-connect'&&record.facts.assistant==='disposable-sdk'){
       return {...result,reason:'Disposable SDK checks passed. Publisher run required.'};
     }
     return {...result,...provider,status:'observed',steps:steps.map(control=>({control,observed:true})),receipt,sessionPassed:true};
   }catch{
     // A private receipt or a provider error can contain personal information.
     return {...result,reason:'Receipt, action or clean-session verification failed'};
   }
 });
 // No order preference. A reused context invalidates every affected
 // journey, even with separately hashed traces for each control.
 const conflicts=new Set();
 for(const owners of sessions.values())if(owners.size>1)for(const id of owners)conflicts.add(id);
 for(const [i,row] of outcomes.entries())if(conflicts.has(row.id)){
   outcomes[i]={id:row.id,postcondition:row.postcondition,status:'incomplete',sessionPassed:false,
     reason:'Browser session shared across journeys',steps:row.steps.map(({control})=>({control,observed:false}))};
 }
 compareOutcomes(graph,outcomes);
 const observed=outcomes.filter(r=>r.status==='observed').map(r=>r.id);
 const incomplete=outcomes.filter(r=>r.status!=='observed').map(r=>r.id);
 return {bundleSha256:imageSha256,environment:{engine:index.engine,ledger,slotSha256:subject.slotSha256,...packageEvidence(installation),...(installation.origin===undefined?{}:{origin:checkedOrigin(installation.origin)})},
   reviewSha256:reviewPin,expected:policy.browser,baseline:policy.browser.slice(0,28),additional:policy.browser.slice(28),
   observed,incomplete,sessionPassed:observed,outcomes,releaseReady:incomplete.length===0};
}

// Private composition for disjoint captures from one installation. Each
// input needs its own independent review pin. Resolve traces in that input
// only, so another folder cannot supply evidence missing from its author.
export function composeBrowserReviews({bytes,installation,successorBytes,reviewStage},parts){
 assert.ok(Array.isArray(parts)&&parts.length>=2&&parts.length<=policy.browser.length);
 const context={bytes,installation,successorBytes,reviewStage};
 const files=new Map(),rows=new Map();
 let combined;
 for(const {indexBytes,reviewPin,load} of parts){
   const index=open(indexBytes,reviewPin);
   if(!combined)combined={type:index.type,subject:index.subject,engine:index.engine};
   same({type:index.type,subject:index.subject,engine:index.engine},combined);
   assert.ok(Array.isArray(index.rows)&&index.rows.length);
   for(const row of index.rows){
     assert.ok(!rows.has(row.id),'Overlapping browser reviews');
     rows.set(row.id,row);
   }
   const result=reviewHostedBrowser({...context,indexBytes,reviewPin,load:hash=>{
     const data=Buffer.from(load(hash));
     assert.ok(sha(data)===hash);
     files.set(hash,data);
     return data;
   }});
   assert.ok(result.observed.length===index.rows.length,'Unverified source observation');
 }
 // Canonical journey order makes the combined digest independent of input
 // order. Replay the union to detect sessions shared across different inputs.
 const indexBytes=Buffer.from(canonical({...combined,rows:policy.browser.filter(id=>rows.has(id)).map(id=>rows.get(id))}));
 const reviewPin=sha(indexBytes),load=hash=>Buffer.from(files.get(hash));
 const review=reviewHostedBrowser({...context,indexBytes,reviewPin,load});
 assert.ok(review.observed.length===rows.size,'Conflicting browser observations');
 return {indexBytes,reviewPin,load};
}
