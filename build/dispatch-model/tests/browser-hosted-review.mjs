// Disconnected controls only. Never persist a positive publisher report.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {browserSteps} from '../verifier/browser-steps.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {composeBrowserReviews,sha,reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {fixtureDirectory,boot,loadHost} from './runtime.mjs';
const [bridge,stable]=process.argv.slice(2);
const {verifyInstallation,installationRequest}=await import(resolve(bridge,'verifier/publisher-installation.mjs'));
const {inventory,stageInputs}=await import(resolve(stable,'verifier/stable-release.mjs'));
const raw=readFileSync(resolve(bridge,'build/publisher-testnet.json'));
const request=installationRequest(raw);
const ledgerSha256=sha('fixture');
const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:request.publisher,
 scope:request.scope,status:'installed',requestSha256:sha(canonical(request)),bundleSha256:sha(raw),
 entryPointSha256:request.entryPointSha256,ledgerSha256,slotSha256:sha('slot'),recoveryReportSha256:sha('report')}));
const installation=verifyInstallation(raw,receipt,sha(receipt));
const {imageSha256,slotSha256,ledger}=installation;
const subject={imageSha256,slotSha256,ledger};
const b3=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');
const uuid=x=>'3f28651b144fe93c'+sha(x);
const bundle=JSON.parse(raw),wasm=Buffer.from(bundle.wasmBase64,'base64');
// #38's offline stage preparation with a disposable directory.
const keys=[0,1,2].map(()=>generateKeyPairSync('ed25519'));
const certs=keys.map(({publicKey},i)=>({subject:'uor://fixture'+i,role:'maintainer',publicKey:{raw:publicKey.export({format:'jwk'}).x}}));
const directory=fixtureDirectory(...certs);
function signed(data,i=0){
 const payload=Buffer.from(data),payloadType='application/vnd.in-toto+json';
 const pae=Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+payload.length+' '),payload]);
 return {payloadType,payloadBase64:payload.toString('base64'),publicKeyRaw:certs[i].publicKey.raw,
   signatureBase64:sign(null,pae,keys[i].privateKey).toString('base64')};
}
const receipts=[],kc=[],paths=['kernel-head.json'];
for(const part of stageInputs(raw)){
 paths.push(part.path);
 receipts.push({artifactUuid:uuid(part.payloadBase64),envelope:signed(Buffer.from(part.payloadBase64,'base64'))});
 if(part.path==='/kernel/uor-kernel-bundle.json')kc.push({blake3:part.blake3,tagSha256:part.tagSha256});
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,sha(wasm),0,new Set(),'fixture');
const run=await boot(host,decoded.wasmBytes,decoded.assets,false,directory);
const claim='uor1.'+Buffer.from(JSON.stringify({sub:certs[0].subject,publicKeyRaw:certs[0].publicKey.raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),keys[0].privateKey).toString('base64url');
const query='mutation($ks:String!,$kb:String!,$kbb:String!,$b:Int!,$kc:JSON!,$rt:JSON!,$bt:String!,$model:String!,$compression:String!){prepareKernelHead(kernelSha256:$ks,kernelBlake3:$kb,kernelBundleBlake3:$kbb,bytes:$b,kernelChunks:$kc,requiredChunkTags:$rt,blobTagSha256:$bt,modelKappa:$model,compressionModelKappa:$compression)}';
const headModels=({manifest})=>({model:manifest.modelKappa,compression:manifest.compressionModelKappa});
const variables={...headModels(bundle),ks:sha(wasm),kb:b3(wasm),kbb:b3(raw),b:wasm.length,kc,rt:kc.map(x=>x.tagSha256),
 bt:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+sha(wasm))};
const result=await run({query,variables},'execute_graphql','tools/call',{authorization});
assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,140));
const head=result.structuredContent.data.prepareKernelHead;
receipts.unshift({artifactUuid:uuid(head.payloadBase64),envelope:signed(Buffer.from(head.payloadBase64,'base64'))});
const files=new Map();
function save(record){
 const bytes=Buffer.from(canonical(record)),hash=sha(bytes);
 files.set(hash,bytes);
 return hash;
}
const graph=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
const facts={
 'J-24':{previewStatus:200,dhtFallback:false,channel:'isolated-testnet',promoted:imageSha256,
   served:imageSha256,write:sha('write'),causalRead:sha('write'),stableChanged:false},
 'J-28-multi':{client:'ChatGPT',provider:'live',first:sha('one'),second:sha('two'),
   bearerSubjects:[sha('one'),sha('two')],summariesDrift:0},
 'J-29':{staging:save(receipts),head:sha(canonical(JSON.parse(Buffer.from(head.payloadBase64,'base64')).predicate)),
   parts:receipts.length-1,rebuilt:imageSha256,source:'browser',agent:'web',graphSubmitted:true},
 'J-32':{provider:'Google',tokenSource:'live',issuerVerified:true,audienceVerified:true,subjectVerified:true,
   nonceVerified:true,unprovedEmailIsContactOnly:true,linkedSession:sha('link'),revokedSession:sha('link'),afterUnlink:401},
 'J-33':{owner:sha('owner'),agent:sha('agent'),other:sha('other'),delegation:sha('grant'),
   reconnectedDelegation:sha('grant'),revokedDelegation:sha('grant'),ownerAllowed:true,crossUserDenied:true,
   revokedDenied:true,assistant:'live'}
};
const specs=browserSteps(bundle,graph);
const catalog=JSON.parse(bundle.assets['/catalog/uor-foundation.json'].bodyText);
const embeds=catalog.items.find(i=>i.embeds?.some(e=>e['@type']==='PrismApp')).embeds;
const media=embeds.find(e=>e['@type']==='AudioObject'),app=embeds.find(e=>e['@type']==='PrismApp');
const uri='uor://uor/context/agent-operating-context';
const uiModel=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const ruleTable=JSON.parse(bundle.assets['/artifacts/uorc-rule-table-v1.json'].bodyText);
const decision=(...codes)=>({kernelSha256:bundle.manifest.sha256,headRevision:JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision,
 simdVerified:true,admissible:!codes.length,codes});
const namespace=bundle.assets['/.well-known/jwks.json'].bodyText;
const workspace=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
function promoted(baseRevision,id){
 const operations=[{op:'upsert_concern',prism:'otel',payload:{id,summary:'Independent graph edit'}}];
 return {status:'promoted',expectedRevision:baseRevision,operations,
   candidateRevision:sha(canonical({baseRevision,operations}))};
}
const firstPromotion=promoted(workspace.parentRevision,'first');
const secondPromotion=promoted(firstPromotion.candidateRevision,'second');
const results={
 'J-27-capability-grant-and-stream-sharing':{wildcard:'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN',
   versions:[true,false,false,false,false],proofs:[{result:'AgentInbox',statuses:[200,403,200,403,403,403,403]},
     {result:'Issued',statuses:[200,403,200,403,200,200,403]}]},
 'J-27-namespace-sovereign-personal-scm':{workspace:workspace.parentRevision,visibility:'private',sealed:true,
   published:true,ownerMatches:true,systemWrites:0},
 'J-28-personal-prism-app-launch':{pinned:true,verified:true,sandbox:'',nextState:'Bound',matches:true},
 'J-21':{catalog:catalog.items.flatMap(row=>[...row.embeds||[],row]).map(item=>item.kappa),privateReload:true,
   issuer:'https://accounts.google.com',focus:'acct-oidc-email',operation:{op:'upsert_concern',prism:'console-ui',
   payload:{id:'schema-driven-check',pattern:'pat.schema-generated-forms',summary:'Isolated persistence observation'}}},
 'J-13':{baseline:uiModel.userJourneys.map(j=>j.id).filter(id=>/^J-(0[1-9]|1[0-4])-/.test(id)).sort(),
   registered:uiModel.interactions.length,blocked:[],drift:[],orphans:0,attempts:[],fullSuite:false,
   warning:'Testnet did not qualify this workspace. No patch was proposed.',
   samples:uiModel.contrastChecks.map(({mode,bg,fg})=>({mode,bg,fg,ratio:9,minimum:fg==='inkPrimary'?7:4.5}))},
 'J-10':{installed:catalog.items.find(x=>x.route==='#scm').name,emptyRefused:true,signRequests:0,
   orders:[['second','first'],['first','second'],['first'],[],['first','second']]},
 'J-12':{kernel:bundle.manifest.sha256,admissible:true,simd:true,op:'upsert_concern',options:16,
   signed:true,admitted:true,status:'ready_to_sign'},
 'J-25':{jwks:JSON.parse(namespace),etag:'"'+b3(Buffer.from(namespace))+'"',ranks:ruleTable.ranks.length,
   ruleTable:bundle.manifest.ruleTableKappa,source:bundle.manifest.sourceBlake3,defects:52,total:52,
   causal:{causalBypassActive:true,cacheEvicted:true,workspaceVersion:workspace.version,revision:workspace.parentRevision,
     proposalUuid:'0'.repeat(80),found:false,currentLogIndex:0,confirmed:false}},
 'J-26-durable-rekor-draft-scm-handoff':{initial:workspace.parentRevision,
   parent:secondPromotion.candidateRevision,promotions:[firstPromotion,secondPromotion],
   draftReceiptSha256:sha('draft receipt'),queuedReceiptSha256:sha('proposal receipt'),checks:[
     {step:'draft',private:true,durable:true},{step:'revision',parentMatches:true,rebased:true},
     {step:'queue',sameOperations:true},{step:'dismiss',absent:true}]},
 'J-26-zero-trust-user-isolation-and-threat-model':{anonymous:[401,401,401],cross:[403,403],
   routes:[{path:'/proposals.json',status:401,disclosed:0},{path:'/mcp-snapshot.json',status:200,disclosed:0}],
   rebuilt:sha(raw),identityLinks:0,inModel:0},
 'J-23':{auth:JSON.parse(bundle.assets['/oauth-authorization-server.json'].bodyText),
   client:JSON.parse(bundle.assets['/oauth/client-metadata.json'].bodyText),
   registration:410,authorization:400,token:400,error:'invalid_request',
   grants:[[400,'invalid_request'],[400,'unsupported_grant_type']],rejected:decision('DEPRECATED_OAUTH_DCR_FORBIDDEN')},
 'J-20':{rules:ruleTable.kappa,ui:uiModel.modelKappa,ranks:ruleTable.ranks.filter(r=>r.rank>=13&&r.rank<=19).map(r=>[r.rank,r.violationId]),
   intents:uiModel.builtInPrisms.map(b=>[b.prism,b.intentContract])},
 'J-22':{rules:ruleTable.kappa,decisions:[decision(),decision('CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN'),decision('IMPERATIVE_CODE_MUTATION_FORBIDDEN'),decision()]},
 'J-02':{uri,kappa:JSON.parse(bundle.assets['/artifacts/agent-operating-context.json'].bodyText).kappa},
 'J-04':{discovered:app.uri,via:catalog.title,subscriptions:1},
 'J-05':{app:app.uri,pinned:[true,false],url:media.contentUrl,contentDigest:media.contentDigest,title:media.name,duration:24,paused:true},
 'J-06':{motion:'reduced',muted:[true,false],measures:['light','dark'].map(theme=>({theme,
   pairs:['canvas','surface','glass','muted'].flatMap(bg=>['1','2','accent','ok','warn'].map(fg=>({bg,fg,ratio:5}))) }))},
 'J-08':{role:'contributor',before:401,delegated:200,reopened:200,revoked:401},
 'J-16':{role:'contributor',before:401,delegated:200,reopened:200,revoked:401,
   vaultPreserved:true,exported:['exportedAt','profile','publicKeyRaw','subject'],sameOwner:true},
 'J-07':{algorithm:'Ed25519',reloaded:['handle','orgs','contacts'],visibility:'private',keyMatches:true},
 'J-17':{slots:['noti-profile-img','prof-avatar-img','pdrawer-avatar-img'],width:160,height:160,visibility:'private',format:'data:image/webp'},
 'J-09':{paths:['/','/brand-theme.css','/catalog/uor-foundation.json','/favicon.ico','/index.html','/manager-app.js','/manifest.webmanifest'],
   views:['home','settings'].map(name=>({name,controls:1,status:200,worker:true})),after:{stores:['unrelated-cache'],prefs:'retained'}},
 'J-11':{bundle:b3(raw),source:bundle.manifest.sourceBlake3,clipboard:b3(Buffer.from('receipt'))},
 'J-18':{uri,target:'uor://uor/patterns/anti/imperative-logic',defaultJson:false,sourceMatches:true},
 'J-01':{focus:'main-content',visiblePanel:'prism-home-panel',notification:'closed',consoleErrors:0,developerClutter:0},
 'J-03':{before:5,filtered:1,contained:20,restored:true},
 'J-15':{theme:'dark',dnd:true,reloaded:true},
 'J-19':{routes:['profile','settings'],duplicateLaunchers:0},
 'MJ-38':{parity:true,workspace:sha('workspace'),checkpoint:sha('first'),resumed:sha('first'),
   elapsedMs:3100,tamper:'FLOW_CHECKPOINT_SEAL_MISMATCH',verified:true},
 'J-14':{verdict:'verified',samePrincipalInvariant:true,signedPeer:'uor://test-peer/prisms/user'},
 'J-30':{canonicalSubjectDigest:sha('fixture'),handleClaimed:true,duplicateHandleCode:'HANDLE_ALREADY_CLAIMED',duplicateAuthDenied:true},
 'J-31':{published:true,ownerMatches:true,snapshotMatches:true,anonymousStatus:403}
};
function stepProof(id,session,control){
 const common={type:'prism.browser.step-evidence.v1',id,session,control};
 const spec=specs.get(control);
 const base={...common,...spec};
 if(id.startsWith('J-28-multi-')&&spec.kind==='request'){
   const proof={...base,operation:control,ledgerSha256,httpStatus:200,ok:true,
     requestDigest:sha(control),responseDigest:sha(id+control)};
   if(control==='/oauth/authorize#ksel')return {...proof,method:'GET',selector:'ksel',visible:true};
   const rows=JSON.parse(bundle.assets['/mcp-snapshot.json'].bodyText).prismSummaries;
   proof.pairs=['one','two'].map((name,i)=>({subjectSha256:sha(name),
     identityResponse:sha(i?id+'/mcp#who_am_i':'first identity'),
     summaryResponse:sha(i?id+'/mcp#prismSummaries':'first summary'),summariesSha256:sha(canonical(rows))}));
   if(control==='/mcp#who_am_i')return {...proof,method:'POST',via:'who_am_i',authenticated:true,subjectSha256:sha('two')};
   return {...proof,method:'POST',via:'execute_graphql',authenticated:true,summariesSha256:sha(canonical(rows))};
 }
 if(id==='J-26-zero-trust-user-isolation-and-threat-model'&&spec.kind==='request'){
   const ok=control==='/mcp-snapshot.json';
   return {...base,operation:control,ledgerSha256,httpStatus:ok?200:401,ok,method:spec.path==='/mcp'?'POST':'GET',
     requestDigest:sha(control),responseDigest:sha(id+control)};
 }
 if(id.startsWith('J-25-')||id.startsWith('J-27-capability'))return {...base,operation:control,ledgerSha256,httpStatus:200,ok:true,
   method:control.startsWith('/mcp#')?'POST':'GET',requestDigest:sha(control),
   responseDigest:control.startsWith('/mcp#')?sha(id+control):sha(bundle.assets[spec.path].bodyText)};
 if(id.startsWith('J-23-')&&['/oauth/authorize','/oauth/token'].includes(control))
   return {...base,operation:control,ledgerSha256,httpStatus:400,ok:false,method:control==='/oauth/token'?'POST':'GET',
     requestDigest:sha(control),responseDigest:sha(id+control)};
 switch(spec.kind){
 case 'control':return {...base,event:'click',nonEmpty:false};
 case 'render':return {...base,visible:true};
 case 'fragment':return {...base,fragment:control};
 case 'model':return {...base,httpStatus:200};
 default:return {...base,operation:control,ledgerSha256,httpStatus:200,ok:true,
   method:'GET',requestDigest:sha(control),responseDigest:sha(id+control),summary:{}};
 }
}
function row({id,steps,postcondition},detail={},sessions={},patch={}){
 const observed={result:sha(id),facts:detail,...(results[id]??results[id.slice(0,4)]),...patch};
 function session(label){
   const key=sessions[label]??sha(id+label);
   return {id:key,clean:true,ledgerHeaders:[ledgerSha256],passed:true,
     trace:save({id,subject,session:key,postcondition,observed})};
 }
 const first=session('initial');
 const cold=session('cold');
 if(id.startsWith('J-28-multi-')){
   cold.steps=steps.filter(control=>control.startsWith('/mcp#')).map(control=>({control,observed:true,
     trace:save({id,subject,session:cold.id,control,observed:true,evidence:save(stepProof(id,cold.id,control))})}));
 }
 const record={type:'prism.browser.observation.v1',subject,id,postcondition,facts:detail,
   session:first,readback:cold,steps:steps.map(control=>({control,observed:true,
     trace:save({id,subject,session:first.id,control,observed:true,evidence:save(stepProof(id,first.id,control))})}))};
 return {id,expectedOutcome:sha(canonical({id,postcondition,observed})),receipt:save(record)};
}
const rows=graph.map(g=>row(g,facts[Object.keys(facts).find(k=>g.id.startsWith(k))]));
const index={type:'prism.browser.review.v1',subject,engine:'Chromium 1.2.3.4',rows};
function review(input,overrides={}){
 const indexBytes=Buffer.from(canonical(input));
 return reviewHostedBrowser({bytes:raw,installation,indexBytes,reviewPin:sha(indexBytes),
  load:key=>files.get(key),reviewStage:r=>inventory(raw,r,directory),...overrides});
}
const full=review(index);
assert.deepEqual(full.incomplete,[]);
assert.equal(full.observed.length,37);
assert.ok(full.releaseReady);
assert.equal(review({...index,rows:[]}).incomplete.length,37);
const truncated=rows.filter(r=>!Object.keys(facts).some(k=>r.id.startsWith(k)));
assert.equal(review({...index,rows:truncated}).observed.length,32);
let refused=0;
// Pin fresh, internally consistent traces under a reused browser context.
// Isolated verification must pass each one. Joint review rejects both.
for(const left of ['initial','cold'])for(const right of ['initial','cold']){
 const shared=sha('shared');
 const first=row(graph[0],{}, {[left]:shared});
 const second=row(graph[1],{}, {[right]:shared});
 for(const item of [first,second]){
   assert.deepEqual(review({...index,rows:[item]}).observed,[item.id]);
 }
 for(const pair of [[first,second],[second,first]]){
   const combined=review({...index,rows:[...pair,rows[2]]});
   assert.deepEqual(combined.observed,[rows[2].id]);
   for(const outcome of combined.outcomes.slice(0,2)){
     assert.equal(outcome.reason,'Browser session shared across journeys');
     assert.ok(outcome.steps.every(step=>!step.observed));
     assert.equal(outcome.sessionPassed,false);
   }
   refused++;
 }
}
for(const test of [
 ()=>review(index,{reviewPin:sha('other')}),
 ()=>review(index,{installation:{...installation,imageSha256:sha('other')}}),
 ()=>review(index,{installation:{...installation,slotSha256:sha('other')}}),
 ()=>review(index,{installation:{...installation,receiptSha256:sha('other')}}),
 ()=>review({...index,rows:[...rows,rows[0]]}),
 ()=>review({...index,rows:[{...rows[0],id:'unknown'}]}),
 ()=>review({...index,subject:{...subject,ledger:'fixture'}})
]){assert.throws(test);refused++}
function incomplete(r){
 const report=review({...index,rows:[r]});
 assert.deepEqual(report.observed,[]);
 assert.equal(report.releaseReady,false);
 refused++;
}
for(const change of [
 r=>r.readback.id=r.session.id,r=>r.readback.trace=r.session.trace,r=>r.session.clean=false,
 r=>r.readback.passed=false,r=>r.session.ledgerHeaders=[],r=>r.readback.ledgerHeaders.push(sha('other')),
 r=>r.steps.pop(),r=>r.steps[0].observed=false,r=>r.steps[0].trace=sha('missing'),
 r=>r.subject.imageSha256=sha('another'),r=>r.subject.slotSha256=sha('another'),
 r=>r.postcondition='always succeeds',r=>r.id=rows[1].id
]){
 const record=JSON.parse(files.get(rows[0].receipt));
 change(record);incomplete({...rows[0],receipt:save(record)});
}
const multi=rows.find(row=>row.id.startsWith('J-28-multi-'));
for(const change of [
 r=>delete r.readback.steps,r=>r.readback.steps.pop(),
 r=>r.readback.steps=r.steps.slice(-2),r=>r.readback.steps.reverse(),
 r=>r.readback.steps[0].observed=false
]){
 const record=JSON.parse(files.get(multi.receipt));
 change(record);
 incomplete({...multi,receipt:save(record)});
}
// Rehash both traces and the outer review after contradicting the pass flag.
for(const [key,expected] of Object.entries(results)){
 const spec=graph.find(g=>g.id.startsWith(key));
 for(const field of Object.keys(expected)){
   const bad=typeof expected[field]==='boolean'?!expected[field]:field==='anonymousStatus'?200:expected[field]===''?'altered':'';
   incomplete(row(spec,{}, {},{[field]:bad}));
 }
}
for(const patch of [{kernelSha256:sha('other')},{admissible:true},{headRevision:sha('other')},{simdVerified:false},{codes:[]}]){
 const decisions=structuredClone(results['J-22'].decisions);
 Object.assign(decisions[1],patch);
 incomplete(row(graph.find(g=>g.id.startsWith('J-22')),{}, {},{decisions}));
}
for(const patch of [{versions:[true,true,false,false,false]},{patchRule:{operation:'versionAllows',policy:['same','same','greater']}}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-27-capability')),{}, {},patch));
{
 const spec=graph.find(g=>g.id.startsWith('J-26-durable'));
 const handoff=results[spec.id];
 const foreign=promoted(sha('other workspace'),'other');
 for(const patch of [{parent:sha('another workspace')},{initial:handoff.parent},
   {promotions:[]},{promotions:[secondPromotion]},{promotions:[firstPromotion]},
   {promotions:[secondPromotion,firstPromotion]},{promotions:[firstPromotion,firstPromotion]},
   {promotions:[firstPromotion,{...secondPromotion,operations:firstPromotion.operations}]},
   {promotions:[firstPromotion,{...secondPromotion,status:'ready_to_sign'}]},
   {promotions:[firstPromotion,{...secondPromotion,privateDraft:'unexpected'}]},
   {initial:foreign.expectedRevision,parent:foreign.candidateRevision,promotions:[foreign]},
   {draftReceiptSha256:handoff.queuedReceiptSha256},{queuedReceiptSha256:null},{checks:[]}]){
   incomplete(row(spec,{}, {},patch));
 }
 for(const [i,check] of handoff.checks.entries()){
   for(const key of Object.keys(check).filter(key=>key!=='step')){
     const checks=structuredClone(handoff.checks);
     checks[i][key]=false;
     incomplete(row(spec,{}, {},{checks}));
   }
 }
}
for(let i=0;i<14;i++){
 const spec=graph.find(g=>g.id.startsWith('J-27-capability'));
 const proofs=structuredClone(results[spec.id].proofs);
 const statuses=proofs[Math.floor(i/7)].statuses;
 statuses[i%7]=statuses[i%7]===200?403:200;
 incomplete(row(spec,{}, {},{proofs}));
}
for(const patch of [{workspace:sha('other')},{visibility:'public'},{sealed:false},{published:false},{ownerMatches:false},{systemWrites:1}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-27-namespace')),{}, {},patch));
for(const patch of [{pinned:false},{verified:false},{sandbox:'allow-scripts'},{nextState:'Unbound'},{matches:false}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-28-personal')),{}, {},patch));
for(const patch of [{catalog:results['J-21'].catalog.slice(1)},{issuer:'http://localhost'},
 {operation:{...results['J-21'].operation,op:'delete'}}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-21')),{}, {},patch));
for(const patch of [{ratio:1},{ratio:22},{minimum:1},{mode:'other'},{fg:'other'},{bg:'other'}]){
 const samples=structuredClone(results['J-13'].samples);
 Object.assign(samples[0],patch);
 incomplete(row(graph.find(g=>g.id.startsWith('J-13')),{}, {},{samples}));
}
for(const patch of [{installed:'other'},{orders:[]},{emptyRefused:false},{signRequests:1}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-10')),{}, {},patch));
for(const patch of [{kernel:sha('other')},{admissible:false},{simd:false},{op:'other'},{options:15},
 {signed:false},{admitted:false},{status:'superseded'}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-12')),{}, {},patch));
for(const patch of [{etag:null},{jwks:{keys:[]}},{ranks:0},{defects:51},{total:53},{source:sha('other')},
 {ruleTable:sha('other')},{causal:{...results['J-25'].causal,found:true}}])
 incomplete(row(graph.find(g=>g.id.startsWith('J-25')),{}, {},patch));
for(const patch of [{controls:0},{status:404},{worker:false},{name:'home'}]){
 const views=structuredClone(results['J-09'].views);
 Object.assign(views[1],patch);
 incomplete(row(graph.find(g=>g.id.startsWith('J-09')),{}, {},{views}));
}
for(const patch of [{ratio:4.49},{ratio:21.01},{bg:'missing'},{fg:'1'}]){
 const measures=structuredClone(results['J-06'].measures);
 Object.assign(measures[1].pairs.at(-1),patch);
 incomplete(row(graph.find(g=>g.id.startsWith('J-06')),{}, {},{measures}));
}
for(const [control,patches] of [
 ['#account#acct-oidc-link-btn',[{fragment:'#scm'},{element:'other'},{kind:'fragment'}]],
 ['/oauth/authorize#ksel',[{selector:'other'},{visible:false},{httpStatus:302},{method:'POST'}]],
 ['/mcp#who_am_i',[{pairs:[]},{subjectSha256:sha('one')},{responseDigest:sha('wrong')},{via:'execute_graphql'},{authenticated:false},{method:'GET'},{ok:false}]],
 ['/mcp#prismSummaries',[{pairs:null},{responseDigest:sha('wrong')},{via:'prismSummaries'},{authenticated:false},{summariesSha256:sha('stale')}]],
 ['skip-to-main',[{tag:'button'},{event:'input'}]],
 ['acct-vault-list',[{kind:'control',tag:'button',event:'click',nonEmpty:false},{visible:false}]],
 ['uorc-rule-table-v1',[{responseDigest:sha('stale')},{path:'/index.html'}]],
 ['#scm',[{fragment:'#account'}]],
 ['/mcp#roleBindings',[{httpStatus:200,ok:true},{httpStatus:403},{ok:true},{method:'GET'}]],
 ['/proposals.json',[{httpStatus:200,ok:true},{httpStatus:403},{ok:true},{method:'POST'}]],
 ['/oauth/authorize',[{httpStatus:200,ok:true},{httpStatus:403},{ok:true},{method:'POST'}]],
 ['/oauth/token',[{httpStatus:200,ok:true},{httpStatus:500},{ok:true},{method:'GET'}]],
 ['/.well-known/oauth-authorization-server',[{kind:'control',event:'click',tag:'button',nonEmpty:false},{path:'/oauth/token'}]],
 ['onb-create-account-btn',[{event:'unknown'},{tag:'unknown'},{kind:'operation'}]],
 ['whoAmI',[{operation:'other'},{ledgerSha256:sha('other')},{ok:false},{httpStatus:403},{responseDigest:''}]]
]){
 const r=rows[graph.findIndex(j=>j.steps.includes(control))];
 const record=JSON.parse(files.get(r.receipt));
 const step=record.steps.find(x=>x.control===control);
 const trace=JSON.parse(files.get(step.trace));
 const ev=JSON.parse(files.get(trace.evidence));
 for(const patch of [null,{type:'other'},{id:'unrelated'},{session:record.readback.id},{control:'other'},...patches]){
   const evidence=patch?save({...ev,...patch}):sha('absent');
   step.trace=save({...trace,evidence});
   incomplete({...r,receipt:save(record)});
 }
}
for(const patch of [{parity:false},{workspace:'bad'},{resumed:sha('else')},{elapsedMs:3000},{tamper:'ok'},{verified:false}])
 incomplete(row(graph.find(g=>g.id==='MJ-38'),{},{},patch));
incomplete({...rows[0],expectedOutcome:sha('another')});
incomplete({...rows[0],receipt:rows[1].receipt});
for(const [key,patch] of [
 ['J-24',{channel:'stable'}],['J-24',{causalRead:sha('other')}],['J-24',{dhtFallback:true}],
 ['J-28-multi',{first:sha('substitute'),bearerSubjects:[sha('substitute'),sha('two')]}],['J-28-multi',{client:'simulated'}],['J-28-multi',{second:sha('one')}],
 ['J-29',{staging:save(receipts.slice(0,-1))}],['J-29',{head:sha('other')}],
 ['J-32',{tokenSource:'fixture'}],['J-32',{afterUnlink:200}],['J-32',{nonceVerified:false}],
 ['J-33',{reconnectedDelegation:sha('other')}],['J-33',{crossUserDenied:false}],['J-33',{revokedDenied:false}]
])incomplete(row(graph.find(g=>g.id.startsWith(key)),{...facts[key],...patch}));
import {providerInputs} from './provider-recovery-inputs.mjs';
const provider=rows.find(r=>r.id.startsWith('J-32-'));
const proof=providerInputs(JSON.parse(files.get(provider.receipt)),provider.receipt);
const paired={...provider,providerReview:save(proof)};
const outcome=r=>review({...index,rows:[r]}).outcomes.find(x=>x.id===provider.id);
assert.equal(outcome(provider).providerRecoverySha256,undefined);
assert.equal(outcome(paired).providerRecoverySha256,paired.providerReview);
// Disjoint, independently pinned reviews keep their own trace stores.
function part(list,header={}){
 const indexBytes=Buffer.from(canonical({...index,...header,rows:list}));
 return {indexBytes,reviewPin:sha(indexBytes),load:h=>files.get(h)};
}
const context={bytes:raw,installation,reviewStage:r=>inventory(raw,r,directory)};
const j30=rows.find(r=>r.id.startsWith('J-30-'));
assert.ok(j30);
const draft=part([j30]),google=part([paired]);
const pairInputs=composeBrowserReviews(context,[google,draft]);
const partial=reviewHostedBrowser({...context,...pairInputs});
assert.deepEqual(partial.observed,[j30.id,paired.id]);
assert.equal(partial.incomplete.length,35);
assert.equal(partial.releaseReady,false);
assert.equal(partial.outcomes.find(r=>r.id===paired.id).providerRecoverySha256,paired.providerReview);
assert.equal(composeBrowserReviews(context,[draft,google]).reviewPin,pairInputs.reviewPin);
const split=list=>[part(list.filter((_,i)=>i%2)),part(list.filter((_,i)=>!(i%2)))];
const joined=composeBrowserReviews(context,split(rows));
assert.deepEqual(reviewHostedBrowser({...context,...joined}),full);
const noncanonical=Buffer.concat([google.indexBytes,Buffer.from(' ')]);
for(const invalid of [
 {...google,reviewPin:undefined},{...google,reviewPin:draft.reviewPin},
 {...google,indexBytes:noncanonical,reviewPin:sha(noncanonical)},
 draft,part([]),part([paired],{engine:'Chromium 1.2.3.5'}),
 ...[{slotSha256:sha('different')},{imageSha256:sha('other')},{origin:'https://other.invalid'},
   {ledger:{...ledger,ledgerSha256:sha('other')}}].map(change=>part([paired],{subject:{...subject,...change}})),
 {...google,load:()=>undefined},part([{...paired,providerReview:j30.receipt}])
])assert.throws(()=>composeBrowserReviews(context,[draft,invalid]),assert.AssertionError);
const shared=sha('across captures');
assert.throws(()=>composeBrowserReviews(context,[
 part([row(graph[0],{},{initial:shared})]),part([row(graph[1],{},{cold:shared})])
]),/Conflicting browser observations/);
const previous=refused;
for(const change of [
 p=>p.events.pop(),p=>p.events.splice(3,1),p=>p.events.reverse(),
 p=>p.journeyReceipt=sha('other journey'),p=>p.subject.slotSha256=sha('other slot'),
 p=>p.events[1].browser=p.events[0].browser,p=>p.events[1].verified=0,
 p=>p.events[2].unverifiedContact=sha('changed'),p=>p.events[2].providerLinked=true,
 p=>p.events[2].ownerAuthenticated=false,p=>p.events[3].status=200,
 p=>p.events[3].session=sha('unrelated'),p=>p.events[4].status=200,
 p=>p.events[4].session=p.events[3].session,p=>p.events[4].browser=p.events[1].browser,
 p=>p.events[4].proof=p.events[0].proof,p=>p.events[4].attempt=p.events[0].attempt,
 p=>p.events[4].providerSubject=sha('other provider subject'),
 p=>p.events[4].issuer='other',p=>p.events[4].owner=sha('other account'),
 p=>p.events[4].ledgerHeader=sha('other ledger'),p=>p.events[4].reason='expired',
 p=>p.events[4].trace=p.events[3].trace,p=>p.events[4].extra='unexpected'
]){
 const changed=structuredClone(proof);
 change(changed);
 incomplete({...provider,providerReview:save(changed)});
}

// Distinct independently-replayed successor for J-29 while keeping installation binding on `raw`.
const pair=process.argv.indexOf('--release-pair');
const integration=pair<0?null:await import(resolve(process.argv[pair+1],'tests/browser-successor-pair.mjs'));
async function successor(){
 if(integration)return integration.replaySuccessor(raw,run,resolve(process.argv[pair+2]));
 const successorBundle=structuredClone(bundle);
 successorBundle.assets['/brand-theme.css'].bodyText+='\n/* independent-successor-check */\n';
 return Buffer.from(canonical(successorBundle),'utf8');
}
const successorRaw=await successor();
assert.notEqual(sha(successorRaw),sha(raw));
const succReceipts=[],succKc=[];
for(const part of stageInputs(successorRaw)){
 succReceipts.push({artifactUuid:uuid(part.payloadBase64),envelope:signed(Buffer.from(part.payloadBase64,'base64'))});
 if(part.path==='/kernel/uor-kernel-bundle.json')succKc.push({blake3:part.blake3,tagSha256:part.tagSha256});
}
const nextBundle=JSON.parse(successorRaw),nextWasm=Buffer.from(nextBundle.wasmBase64,'base64');
const succHeadResult=await run({query,variables:{...headModels(nextBundle),ks:sha(nextWasm),kb:b3(nextWasm),b:nextWasm.length,
  bt:sha('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:'+sha(nextWasm)),
  kbb:b3(successorRaw),kc:succKc,rt:succKc.map(x=>x.tagSha256)}},
  'execute_graphql','tools/call',{authorization});
assert.ok(!succHeadResult.isError,JSON.stringify(succHeadResult.structuredContent).slice(0,140));
const succHead=succHeadResult.structuredContent.data.prepareKernelHead;
succReceipts.unshift({artifactUuid:uuid(succHead.payloadBase64),envelope:signed(Buffer.from(succHead.payloadBase64,'base64'))});
const succHeadSha=sha(canonical(JSON.parse(Buffer.from(succHead.payloadBase64,'base64')).predicate));
const j29Graph=graph.find(g=>g.id.startsWith('J-29'));
const succFacts={staging:save(succReceipts),head:succHeadSha,parts:succReceipts.length-1,
  rebuilt:sha(successorRaw),source:'browser',agent:'web',graphSubmitted:true};
const succRow=row(j29Graph,succFacts);
const succRows=rows.map(r=>r.id===j29Graph.id?succRow:r);
const succIndex={...index,rows:succRows};
const succReview=(input,overrides={})=>review(input,{
  successorBytes:successorRaw,
  reviewStage:r=>inventory(successorRaw,r,directory),
  ...overrides,
});
// 1. Independently replayed successor passes 37/37 and retains installation binding.
assert.equal(inventory(successorRaw,succReceipts,directory).length,succReceipts.length);
const succFull=succReview(succIndex);
assert.equal(succFull.observed.length,37);
assert.deepEqual(succFull.incomplete,[]);
assert.equal(succFull.releaseReady,true);
assert.equal(succFull.bundleSha256,sha(raw));
assert.equal(succFull.environment.ledger.installationSha256,installation.receiptSha256);
const succContext={...context,successorBytes:successorRaw,reviewStage:r=>inventory(successorRaw,r,directory)};
const succJoined=composeBrowserReviews(succContext,split(succRows));
assert.deepEqual(reviewHostedBrowser({...succContext,...succJoined}),succFull);
assert.throws(()=>composeBrowserReviews(context,[draft,part([succRow])]),/Unverified source observation/);
const rejected=[];
let successorRefused=0;
const succIncomplete=(input,overrides={})=>{
  const out=succReview(input,overrides);
  assert.equal(out.observed.length,36);
  assert.deepEqual(out.incomplete,[j29Graph.id]);
  assert.equal(out.releaseReady,false);
  rejected.push(out);
  successorRefused++;
};
// 2. Installed digest claimed as rebuilt when reviewing successor.
succIncomplete({...succIndex,rows:rows.map(r=>r.id===j29Graph.id?row(j29Graph,{...succFacts,rebuilt:sha(raw)}):r)});
// 3. Browser-claimed arbitrary digest.
succIncomplete({...succIndex,rows:rows.map(r=>r.id===j29Graph.id?row(j29Graph,{...succFacts,rebuilt:sha('browser-claimed')}):r)});
// 4. Dropped receipt from successor staging.
succIncomplete({...succIndex,rows:rows.map(r=>r.id===j29Graph.id?row(j29Graph,{...succFacts,staging:save(succReceipts.slice(0,-1))}):r)});
// 5. Installation's receipts paired with successor bundle.
succIncomplete({...succIndex,rows:rows.map(r=>r.id===j29Graph.id?row(j29Graph,{...succFacts,staging:facts['J-29'].staging,head:facts['J-29'].head,parts:facts['J-29'].parts}):r)});
// 6. Omitting successorBytes when J-29 stages successorRaw reproduces & refuses old mismatch.
const withoutSuccessor=review(succIndex);
assert.equal(withoutSuccessor.observed.length,36);
assert.deepEqual(withoutSuccessor.incomplete,[j29Graph.id]);
assert.equal(withoutSuccessor.releaseReady,false);
successorRefused++;
// 7. Substituting installation.imageSha256 with successorRaw digest throws.
assert.throws(()=>succReview(succIndex,{installation:{...installation,imageSha256:sha(successorRaw)}}));
successorRefused++;

if(integration)integration.checkPair(raw,successorRaw,installation.ledger,full,succFull,[...rejected,withoutSuccessor],succReceipts.length);
console.log({scope:'Synthetic controls only',stagedParts:receipts.length-1,successorParts:succReceipts.length-1,refused:refused+successorRefused,providerChanges:refused-previous,successorRefused});
