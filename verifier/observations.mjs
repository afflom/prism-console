import {reviewViews} from './views.mjs';
import {reviewReader} from "./reader.mjs";
import {reviewInterop} from './interop.mjs';
import {reviewIssuer,issuerMutations} from './issuer.mjs';
import {reviewPersonal} from "./personal.mjs";
import {reviewPasskey} from './passkey.mjs';
import {reviewArtifacts} from './artifacts.mjs';
import {reviewRoutes} from './machine-routes.mjs';
import {reviewSubjects} from './subject-evidence.mjs';
import {reviewRollout} from './rollout.mjs';
import {reviewInventory} from './inventory.mjs';
import {reviewPrivateFlow} from './private-flow.mjs';
import {reviewEngine} from './flow-engine.mjs';
import {reviewContinuity,reviewFlowEdit} from './continuity.mjs';
import {reviewComponent} from './component.mjs';
import {reviewSpans} from './span-evidence.mjs';
import {reviewRunner} from './runner.mjs';
import {reviewDiagram} from './diagram.mjs';
import {reviewLanguages} from './language-evidence.mjs';
import {reviewPipelines} from './pipelines.mjs';
import {reviewBattery,reviewGates} from './battery.mjs';
import {reviewDocuments} from './documents.mjs';
import {reviewMember,reviewDiagnostics} from './diagnostics.mjs';
import {reviewStudio,reviewQueue,reviewPreview} from "./studio.mjs";
import {admission} from './admission.mjs';
import {contracts,reviewHandoff,reviewPersistence} from './handoff.mjs';
import {reviewNavigation} from './navigation.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const hash=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const sha=v=>createHash('sha256').update(v).digest('hex');
const read=key=>JSON.parse(fs.readFileSync('build/'+key+'-report.json'));
export function review(inspected,expected,liveStandards,reports={}){
 const candidate=JSON.parse(fs.readFileSync('build/bundle.json'));
 assert.equal(sha(JSON.stringify(candidate)),inspected.bundleSha256);
 const source=path=>path==='/artifacts/prism-machine.wasm'?fs.readFileSync('build/machine.wasm'):candidate.assets[path].bodyText;
 const offlineSlot=reviewRollout(reports.rollout??read('rollout'),candidate,inspected);
 const claims=reports['runtime-claims']??read('runtime-claims');
 const {libraryFunctions,handlerBodies,runtimeComplete,graphicalAuthoringOnly}=inspected.unresolved;
 const coverage={modeledFunctions:inspected.built.functions-libraryFunctions,importedOrMixed:libraryFunctions,
   inheritedHandlers:handlerBodies,inPrismRuntimeComplete:runtimeComplete,graphicalAuthoringOnly};
 const rejected=['DUPLICATE_RUNTIME_CLAIM','DUPLICATE_RUNTIME_CLAIM','RUNTIME_CLAIM_REQUIRED','RUNTIME_CLAIM_REQUIRED',
   'UNSUPPORTED_RUNTIME_CLAIM','UNSUPPORTED_RUNTIME_CLAIM','UNSUPPORTED_RUNTIME_CLAIM'];
 assert.deepEqual(claims,{bundleSha256:inspected.bundleSha256,results:['native','portable'].map(engine=>({engine,coverage,rejected}))});
 assert.deepEqual(JSON.parse(fs.readFileSync('build/receipt.json')).runtimeCoverage,coverage);
 const nav=reviewNavigation(reports.navigation??read('navigation'),inspected,candidate);
 const machine=reports.machine??read('machine');
 const discovery=JSON.parse(source('/mcp-manifest.json'));
 const adr=JSON.parse(source('/mcp-snapshot.json')).adrs['adr-0042-mcp-protocol-schema-and-fast-path-closure'];
 assert.equal(machine.bundleSha256,inspected.bundleSha256);
 assert.equal(machine.adr,adr.id);assert.equal(machine.adrKappa,adr.kappa);
 assert.equal(machine.schemas,discovery.tools.length);
 assert.deepEqual(machine.operations,discovery.tools.filter(t=>t.inputSchema.properties.operations).map(t=>t.name));
 assert.deepEqual(machine.versions,{'2024-11-05':'2024-11-05','2025-06-18':'2025-06-18','0000-00-00':'2025-11-25','2025-11-25':'2025-11-25'});
 assert.equal(machine.get,405);assert.equal(machine.notification,202);assert.equal(machine.outboundCount,0);
 assert.deepEqual(machine.lists,{tools:29,prompts:5,resources:22,resourceTemplates:10});
 assert.equal(machine.context,JSON.parse(source('/artifacts/agent-operating-context.json')).kappa);
 const catalog=JSON.parse(source('/artifacts/standards-catalog.json'));
 const ui=JSON.parse(source('/artifacts/console-ui-model.json'));
 const battery=reviewBattery(reports.battery??read('battery'),reports.testnet??read('testnet'),candidate,inspected,expected);
 const gates=reviewGates(reports.gates??read('gates'),inspected,battery,expected);
 assert.equal((reports.studio??read('studio')).testnet.payload.batteryRevision,battery.batteryRevision);
 assert.equal((reports.handoff??read('handoff')).observations[0].witness.batteryRevision,battery.batteryRevision);
 const diagnostic=reviewDiagnostics(reports.diagnostics??read('diagnostics'),reports.browser??read('browser'),reports.navigation??read('navigation'),ui,inspected);
 const proof=reports.passkey??read("passkey"),passkey=reviewPasskey(proof,inspected);
 const issuance=reports.issuer??read('issuer');
 const issuer=reviewIssuer(issuance,inspected,JSON.parse(source('/artifacts/prism-workspace-source.json')).runtime.issuer);
 const standards=reports.standards??read('standards');
 assert.ok(liveStandards&&liveStandards.records.length===expected.standards.length,'Independent standards execution required');
 assert.deepEqual(standards,liveStandards,'Stored standards observations differ from a fresh execution');
 for(const k of ['bundleSha256','kernelSha256','source','ui','parent'])assert.equal(standards[k],inspected[k],k);
 assert.deepEqual(standards.dependencies,expected.dependencies);
 assert.equal(standards.dependencies.lockSha256,standards.toolchainLock);
 assert.equal(standards.dependencies.manifestSha256,sha(fs.readFileSync('package.json')));
 assert.equal(standards.toolchainLock,sha(fs.readFileSync('package-lock.json')));
 assert.equal(standards.catalog,catalog.kappa);
 assert.deepEqual(standards.records.map(r=>r.standardId).sort(),expected.standards.toSorted());
 const passed=[],failed=[],missing=[];
 for(const r of standards.records){
   const ref=catalog.standards.find(x=>x.id===r.standardId);
   assert.equal(r.validatorRef+'@'+r.validatorVersion,ref.validatorPackage);
   assert.equal(r.validatorIntegrity,ref.validatorIntegrity);
   assert.equal(r.validatorKind,ref.validatorKind);
   const content=r.artifactPath==='/prism-edge-kernel.wasm'?Buffer.from(candidate.wasmBase64,'base64'):source(r.artifactPath);
   assert.equal(r.artifactKappa,hash(content));
   if(r.standardId==='openid.oidc-core-1.0'){
     assert.equal(r.status,'profile-passed');
     assert.equal(r.artifactPath,'/artifacts/edge-translator-shim.js');
     const changed=issuerMutations(),cases=[issuance];
     for(const mutate of Object.values(changed)){const copy=structuredClone(issuance);mutate(copy);cases.push(copy)}
     assert.deepEqual(r.tests.map(t=>t.name),['candidate',...Object.keys(changed)]);
     assert.deepEqual(r.tests.map(t=>t.dataDigest),cases.map(v=>hash(JSON.stringify(v))));
   }
   if(r.standardId==='w3c.webauthn-2'){
     assert.equal(r.status,'profile-passed');
     assert.equal(r.artifactPath,'/manager-app.js');
     const replay=structuredClone(proof),invalid=structuredClone(proof);
     replay.events[2]=replay.events[1];invalid.events[1].signature='AA';
     assert.deepEqual(r.tests.map(t=>t.dataDigest),[proof,replay,invalid].map(v=>hash(JSON.stringify(v))));
     assert.deepEqual(r.tests.map(t=>t.name),['candidate','replayed assertion','invalid signature']);
   }
   if(r.standardId==='slsa.v1'){
     const evidence=JSON.parse(fs.readFileSync('build/reproduction-provenance.json'));
     assert.equal(r.tests[0].dataDigest,hash(JSON.stringify(evidence)));
     assert.deepEqual(evidence.subject,[['bundle.json',inspected.bundleSha256],['kernel.wasm',inspected.kernelSha256],
       ['machine.wasm',inspected.built.componentSha256]].map(([name,sha256])=>({name,digest:{sha256}})));
   }
   if(r.standardId==='wasi.p2'){
     assert.equal(r.artifactPath,'/artifacts/prism-machine.wasm');
     assert.equal(sha(content),inspected.built.componentSha256);
     assert.equal(r.tests[0].dataDigest,r.artifactKappa);
     assert.equal(r.tests[1].dataDigest,hash(Buffer.from(candidate.wasmBase64,'base64')));
   }
   if(r.status==='unverified'){
     assert.ok(r.reason&&r.tests.length===0);
     missing.push(r.standardId);continue;
   }
   const count=r.standardId==='asd.ste100'?10:3;
   assert.deepEqual(r.tests.map(t=>t.expected),[true,...Array(count-1).fill(false)]);
   assert.equal(r.tests[0].name,'candidate');
   assert.equal(new Set(r.tests.map(t=>t.name)).size,count);
   assert.equal(new Set(r.tests.map(t=>t.dataDigest)).size,count);
   for(const t of r.tests){
     assert.match(t.dataDigest,/^blake3:[a-f0-9]{64}$/);
     assert.equal(t.passed,t.accepted===t.expected&&!t.detail);
   }
   const ok=r.tests.every(t=>t.passed===true);
   assert.equal(r.status,ok?'profile-passed':'failed');
   (ok?passed:failed).push(r.standardId);
 }
 const grants=standards.grants;
 assert.equal(grants.type,'prism.oauth.lifecycle.v1');
 assert.equal(grants.publisherVerified,false);
 assert.deepEqual(grants.clock,[0,3601,86401,2592001]);
 assert.equal(grants.metadataSha256,sha(fs.readFileSync('tests/chatgpt-client.json')));
 assert.deepEqual(grants.profiles.map(x=>x.clientId),['https://prism.uor.foundation/oauth/client-metadata.json','https://chatgpt.com/oauth/W62aSDE-VDno/client.json']);
 for(const row of grants.profiles){
   const expected=[['metadata',200],['changedRedirect',400],
     ...['uor:read','uor:mutate','uor:publish','uor:admin'].flatMap(scope=>[[scope,200],[scope+'-unknown',400]]),
     ['wrongVerifier',400],['unsupportedAuthentication',400],['redeem',200],['replayCode',400],['present',200],
     ['disallowWrite',403],['disallowGraphChange',403],['disallowDelegation',403],['oneHour',200],
     ['expiredBearer',401],['afterExpiry',200],['spentRefresh',400],['renewed',200],['expiredRefresh',400],['expiredSession',401]];
   assert.deepEqual(row.observations,expected);
 }
 const accepted=standards.records.flatMap(r=>r.tests).filter(t=>t.passed);
 const positive=accepted.filter(t=>t.expected).length;
 assert.deepEqual(standards.engines,['native','portable'].map(engine=>({
   engine,kernelSha256:inspected.kernelSha256,bundleSha256:inspected.bundleSha256,catalog:catalog.kappa,
   grantsDigest:hash(JSON.stringify(grants)),recordsDigest:hash(JSON.stringify(standards.records)),positive,negative:accepted.length-positive})));
 assert.deepEqual(passed,standards.passedProfiles);assert.deepEqual(failed,standards.failedProfiles);assert.deepEqual(missing,standards.unverified);
 const events=reports.interaction??read('interaction');
 assert.equal(events.expectedSource,inspected.source);
 assert.equal(events.observations.length,2);
 const [base,edited]=events.observations;
 assert.equal(base.source,inspected.source);assert.notEqual(edited.source,base.source);
 const bindings=ui.interactions.map(e=>e.target+'.'+e.event);
 assert.equal(new Set(bindings).size,bindings.length);
 for(const obs of events.observations)assert.deepEqual(obs.registered,bindings);
 assert.equal(base.shortcutDestination,'explorer');assert.equal(edited.shortcutDestination,'testnet');
 assert.equal(inspected.built.recordChecks,2467);
 const projections=reports.services??read('services');
 assert.equal(projections.bundleSha256,inspected.bundleSha256);
 assert.equal(projections.baseline,sha(fs.readFileSync('work/merged.wasm')));
 const spans=reviewSpans(reports.spans??read('spans'),inspected,projections.baseline);
 const definitions=JSON.parse(source('/artifacts/prism-workspace-source.json')).runtime.services;
 assert.deepEqual(projections.records.map(r=>r.service).sort(),Object.keys(definitions).sort());
 assert.equal(projections.records.length,inspected.built.projections);
 const languages=reviewLanguages(reports.languages??read('languages'),candidate,inspected,expected);
 const engine=reviewEngine(reports.engine??read('engine'),candidate,inspected,expected);
 const flowEdit=reviewFlowEdit(reports['flow-edit']??read('flow-edit'),candidate,inspected,expected);
 const browserEdit=reports.diagram??read('diagram');
 const privateFlow=reviewPrivateFlow(reports.privateFlow??read("private-flow"),browserEdit,candidate,inspected,expected);
 const views=reviewViews(reports.views??read('views'),candidate,inspected);
 const documents=reviewDocuments(reports.documents??read('documents'),candidate,inspected);
 const artifacts=reviewArtifacts(reports.artifacts??read('artifacts'),candidate,inspected);
 const verificationInputs=reviewSubjects(reports.subjects??read('subjects'),candidate,inspected,expected);
 const indexReview=reviewInventory(reports.inventory??read('inventory'),candidate,inspected,expected);
 const {readerEdit,...editDiscovery}=reports.discovery??read('discovery');
 const reader=reviewReader(reports.reader??read('reader'),readerEdit,candidate,inspected,expected);
 assert.deepEqual(editDiscovery,{bundleSha256:inspected.bundleSha256,services:Object.keys(definitions),
   fields:['initialCredits','minCredits','maxCredits','circuitBreakerFailureThreshold','defaultRetryAfterSec','deadlineBudgetMs'],
   preview:(reports.privateFlow??read('private-flow')).checkpoint,
   checkpointBlake3:(reports.privateFlow??read('private-flow')).stored.checkpointBlake3,
   invalid:'INVALID_FLOW_POLICY_VALUE',outbound:0});
 const diagram=reviewDiagram(browserEdit,candidate,inspected,expected);
 const component=reviewComponent(reports.component??read('component'),candidate,inspected,expected,diagram,browserEdit.shown.bundle);
 const runner=reviewRunner(reports.runner??read('runner'),browserEdit,inspected);
 assert.equal(projections.termChecks,1000);
 assert.equal(projections.byteChecks,inspected.built.lexicalRelations*256);
 assert.equal(projections.unicodeFrames,3);assert.equal(projections.rejectedEdits,187);
 assert.equal(projections.records.reduce((n,r)=>n+r.cases,0),7822);
 const refusals=['missing-standard','wrong-validator-version','wrong-validator-integrity','unknown-standard',
   'missing-failure-count','kernel-mismatch','stale-count','renamed-package','swapped-uri'];
 assert.deepEqual(projections.newContracts,refusals.map(k=>[k,'UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN']));
 const modified=JSON.parse(source('/artifacts/prism-workspace-source.json'));
 const failure={code:'REVIEW_TWO_CONCERNS',prism:'concerns',message:'At least two concerns are required.'};
 const service='facets.concerns';
 modified.runtime.services[service].output.push({require:{$atLeast:[{$length:{$input:'document'}},2]},failure});
 // The kernel canonicalizes only the edited projection before sealing the source.
 const contract=modified.runtime.services[service];
 contract.output=JSON.parse(JSON.stringify(contract.output,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
   ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x));
 assert.deepEqual(projections.rewrite,{service,sourceBlake3:hash(JSON.stringify(modified)),observations:[[],[failure],[]]});
 for(const row of projections.records)assert.ok(Number.isInteger(row.cases)&&row.cases>0);
 assert.deepEqual(Object.fromEntries(projections.records.filter(r=>r.changed.length).map(r=>[r.service,r.changed])),{
  'account.links':['reject malformed identity lists'],
  'delegation.verify':['reject incomplete delegation requests'],
  'draft.write':['refuse unsealed private draft writes'],
  'emission.stage':['seal chunks with the current controller'],
  'kernel.statement':['seal the current controller'],
  'account.statement':['apply the account progress model'],
  'account.authenticate':['require an exact bearer envelope'],
  'ledger.statement':['publisher authority policy'],'ledger.observations':['publisher authority policy'],
  'access.readable':['reject malformed owner identity'],
  'access.effectiveRank':['reject malformed authority records'],
  'access.reviewDecision':['reject malformed authority records'],
  'access.forbiddenOperation':['no contributor default for missing identity'],
  'admission.checkStageSeal':['controller identity follows the kernel version'],
  'oidc.checkLink':['canonical expiry and nonempty account binding'],
  'admission.script':['reject private namespaces and owner literals'],
  'admission.rankMarker':['boolean membership result'],
  'flow.dependencies':['distinguish invalid edges from cycles'],
  'syntax.version':['strict version grammar'],
  'value.truthy':['full-width numeric truth'],'value.equivalent':['full-width numeric equality'],
  'field.assignDefault':['removed default steward'],
  'authority.trustedIssuer':['publisher authority policy'],'authority.canMaintain':['publisher authority policy'],
  'facets.defaults':Array(14).fill('template makes no standards claim'),
  'oauth.client':['protocol model'],'admission.hasPayload':['object cardinality']
 });
 const personal=reports.personal??read('personal');
 const privateWorkspace=reviewPersonal(personal,ui,reports.delegation??read("delegation"),inspected,reports.studio??read("studio"));
 assert.equal(personal.bundleSha256,inspected.bundleSha256);
 const ids=['J-27-namespace-sovereign-personal-scm','J-28-personal-prism-app-launch'];
 assert.deepEqual(personal.observations.map(x=>x.id),ids);
 for(const p of personal.observations)assert.deepEqual(p.steps,ui.userJourneys.find(j=>j.id===p.id).steps);
 const [publish,launch]=personal.observations;
 assert.equal(publish.system.version,expected.version);assert.equal(publish.system.revision,expected.parent);
 assert.equal(publish.visibility,'private');assert.equal(publish.sealed,true);assert.equal(publish.version,'0.2.0');
 assert.match(publish.model,/^blake3:[0-9a-f]{64}$/);
 assert.equal(publish.model,launch.model);assert.equal(launch.media,launch.model);
 assert.equal(launch.receiptVerified,true);assert.match(launch.wasm,/^[a-f0-9]{64}$/);
 assert.deepEqual(launch.transition,['Unbound','bind','Bound']);
 const isolation=reports.isolation??read('isolation');
 assert.equal(isolation.bundleSha256,inspected.bundleSha256);
 assert.equal(isolation.id,'J-26-zero-trust-user-isolation-and-threat-model');
 assert.deepEqual(isolation.steps,ui.userJourneys.find(j=>j.id===isolation.id).steps);
 assert.equal(isolation.revision,inspected.source);
 assert.deepEqual(isolation.anonymous,[401,401,401]);
 assert.deepEqual(isolation.cross,[403,403]);
 assert.deepEqual(isolation.routes,[{path:'/proposals.json',status:401,disclosed:0},{path:'/mcp-snapshot.json',status:200,disclosed:0}]);
 const sharing=reports.grants??read('grants');
 const sharingId='J-27-capability-grant-and-stream-sharing';
 const grantSteps=['/mcp#prism_issue_capability_grant','/mcp#X-UOR-Capability','/artifacts/edge-translator-shim.js#semverIsPatch'];
 assert.deepEqual(ui.userJourneys.find(j=>j.id===sharingId).steps,grantSteps);
 assert.deepEqual(sharing,{
   id:sharingId,bundleSha256:inspected.bundleSha256,steps:grantSteps,
   scope:'Isolated MCP requests with disposable keys and simulated ledger',
   cases:['owner','beforeGrant','reader','otherResource','secondReader','anonymous','expired'],
   proofs:[
     {resource:'uor://stream-owner/agents/helper/inbox',grantee:'uor://reader',stream:null,
       statuses:[200,403,200,403,403,403,403],result:'AgentInbox'},
     {resource:'uor://stream-owner/prisms/briefing',grantee:'*',stream:'uor://stream-owner/streams/briefing',
       statuses:[200,403,200,403,200,200,403],result:'Issued'}
   ],
   boundaries:['uor://stream-owner/agents/helper/inbox','uor://stream-owner/prisms/briefing'].map(resource=>({
     resource,checks:[...Array(11).fill(403),200,200,200]})),
   wildcard:'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN',versions:[true,false,false,false,false]
 });
 const studio=reviewStudio(reports.studio??read('studio'),inspected,ui,expected);
 const queue=reviewQueue(reports.queue??read("queue"),reports.studio??read("studio"),candidate,ui);
 const preview=reviewPreview(reports.preview??read("preview"),reports.queue??read("queue"),reports.studio??read("studio"),ui,inspected);
 const directory=reports.directory??read('directory');
 const unavailable=[503,null,null,null],anonymous=[200,false,false,'anonymous'];
 const maintainer=[200,true,true,'maintainer'];
 assert.deepEqual(directory,{
   edgeBindings:[[200,'maintainer'],[503,null],[200,'contributor'],[200,'anonymous']],
   bundleSha256:inspected.bundleSha256,scope:'isolated',
   results:{missing:unavailable,malformed:unavailable,publisher:unavailable,issuer:unavailable,duplicate:unavailable,
     unknown:anonymous,revoked:anonymous,contributor:[200,true,false,'contributor'],maintainer,mismatch:maintainer},
   routes:['anonymous','contributor','maintainer'].map(role=>[role,401]),
   rebuilds:Array(3).fill(inspected.bundleSha256),
   rejected:['PRIVATE_DIRECTORY_IN_BUILD','PRIVATE_DIRECTORY_IN_BUILD','INVALID_DIRECTORY_POLICY']
 });
 const links=Object.keys(candidate.assets).filter(p=>p==='/proposals.json');
 const bindingsInSource=Object.keys(JSON.parse(source('/artifacts/prism-workspace-source.json')).models).filter(p=>p==='/proposals.json');
 assert.equal(isolation.identityLinks,links.length);
 assert.equal(isolation.inModel,bindingsInSource.length);
 const persistence=reviewPersistence(reports.persistence??read("persistence"),candidate,inspected,ui);
 const profiles=reports.profile??read('profile');
 const accountIds=['J-07-profile-custody-onboarding','J-08-agent-delegation-settings','J-16-account-custody-and-assistants','J-17-profile-photo-and-humane-ux'];
 assert.equal(profiles.bundleSha256,inspected.bundleSha256);
 assert.deepEqual(profiles.observations.map(o=>o.id),accountIds);
 for(const event of profiles.observations)assert.deepEqual(event.steps,ui.userJourneys.find(j=>j.id===event.id).steps);
 assert.deepEqual(profiles.observations.map(row=>row.evidence),[
   {algorithm:'Ed25519',reloaded:['handle','orgs','contacts'],visibility:'private'},
   {role:'contributor',agent:'fixture-helper',revokedStatus:401},
   {before:1,after:1,exported:['exportedAt','profile','publicKeyRaw','subject'],sameOwner:true},
   {slots:['noti-profile-img','prof-avatar-img','pdrawer-avatar-img'],width:160,height:160,visibility:'private',format:'data:image/webp'}
 ]);
 const offline=reports.offline??read('offline');
 assert.equal(offline.bundleSha256,inspected.bundleSha256);
 assert.equal(offline.id,'J-09-pwa-offline-sovereignty');
 assert.deepEqual(offline.steps,ui.userJourneys.find(j=>j.id===offline.id).steps);
 assert.deepEqual(offline.installed,{worker:'https://prism.uor.foundation/sw.js',name:'prism-console-shell-'+inspected.source,paths:ui.serviceWorker.shell.toSorted()});
 assert.deepEqual(offline.served.toSorted(),['/sw.js',...ui.serviceWorker.shell].sort());
 assert.deepEqual(offline.views.map(row=>row.name),['home','settings']);
 for(const v of offline.views){
   assert.equal(v.status,200);assert.equal(v.worker,true);assert.ok(Number.isInteger(v.controls)&&v.controls>0);
 }
 assert.deepEqual(offline.after,{stores:['unrelated-cache'],prefs:'retained'});
 const worker=reports.cache??read('cache');
 assert.equal(worker.bundleSha256,inspected.bundleSha256);
 assert.equal(worker.offline,ui.serviceWorker.shell.length);assert.equal(worker.bypassed,17);
 const onboarding=reports.onboarding??read('onboarding'),flow=reports.flow??read('flow');
 for(const r of [onboarding,flow])assert.equal(r.bundleSha256,inspected.bundleSha256);
 assert.equal(flow.id,'MJ-38');assert.equal(flow.workspace.revision,expected.parent);
 assert.equal(flow.workspace.version,expected.version);assert.ok(flow.elapsed>3000);
 assert.match(flow.checkpoint,/^blake3:[0-9a-f]{64}$/);
 assert.equal(flow.checkpoint,flow.resumed);assert.equal(flow.tamper,'FLOW_CHECKPOINT_SEAL_MISMATCH');
 assert.deepEqual(flow.dispatched,['first','last']);
 reviewContinuity(ui,reports.browser??read('browser'),flow,expected);
 const http=admission(reports.admission??read('admission'),candidate,inspected,ui);
 const synthesis=reports.plane??read('plane');
 assert.equal(synthesis.bundleSha256,inspected.bundleSha256);
 assert.deepEqual(synthesis.results.map(r=>r.engine),['native','portable']);
 const paths=JSON.parse(source('/artifacts/prism-workspace-source.json')).runtime.controlPlane.documents.map(d=>d.path);
 assert.equal(paths.length,7);assert.equal(new Set(paths).size,7);
 const records=paths.map(path=>{
   const text=source(path),doc=JSON.parse(text);
   const b3=hash(text),model=doc.modelKappa||doc.kappa||b3;
   return {path,bytes:Buffer.byteLength(text),b3,emissionTagSha256:sha(['uor-emission-v1',model,'application/json',b3,'synthesizeControlPlane'].join(':'))};
 });
 for(const result of synthesis.results){
   assert.deepEqual(result.records,records);
   assert.deepEqual(result.rejected,['targetVersion','kernelSha256','kernelBytes','kernelChunks','kernelBundleBlake3']);
 }
 const handoff=reviewHandoff(reports.handoff??read('handoff'),candidate,inspected,ui);
 const routes=reviewRoutes(reports.routes??read('routes'),candidate,inspected);
 const pipelines=reviewPipelines(reports.pipelines??read('pipelines'),machine,candidate,inspected);
 contracts(machine,ui,onboarding.observations[0]);
 const interop=reviewInterop(reports.interop??read('interop'),inspected);
 const enrolled=reviewMember(reports.member??read('member'),reports.browser??read('browser'),onboarding,inspected,ui);
 const observed=onboarding.observations.map(x=>x.id);
 assert.deepEqual(observed,expected.browser.filter(k=>/^J-(14|3[0-3])-/.test(k)));
 for(const o of onboarding.observations)assert.ok(o.checks.length>=4&&new Set(o.checks).size===o.checks.length);
 return {views,engines:standards.engines,grantProfiles:grants.profiles.map(x=>({client:x.clientId,checks:x.observations.length})),replayedProfiles:liveStandards.records.length,reader,interop,issuer,privateWorkspace,passkey,offlineSlot,worker,battery,gates,languages,engine,indexReview,verificationInputs,artifacts,documents,enrolled,discoveredServices:editDiscovery.services.length,privateFlow,flowEdit,diagram,runner,spans,coverage,component,privacy:{directoryScope:directory.scope,embeddedCertificates:links.length,modelCertificates:bindingsInSource.length},runtime:{synthesized:records.length,projections:projections.records.length,cases:projections.records.reduce((n,row)=>n+row.cases,0),unresolved:inspected.unresolved},profiles:{passed:passed.length,failed,missing},events:{registered:bindings.length,generations:2},
   journeyProbes:{browser:[...nav.ids,diagnostic,studio,queue,preview,sharingId,isolation.id,...accountIds,...persistence,offline.id,...http,...ids,...handoff,flow.id,...observed],machine:[flow.id,...pipelines.ids,...routes.ids],proposedAssignments:[...pipelines.ids,...routes.ids],publicRequests:routes.calls,groupChecks:pipelines.groups,scope:'Isolated fixture checks. Provider, storage, and publisher evidence remain outstanding.'}};
}
