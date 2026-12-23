// Independently recalculate the public projections and saved revision from the
// pinned input. No account, session secret, or production ledger access is needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {identify} from './subject.mjs';

// This fixture edits only the title. Derive every changed artifact from
// the checked input and derive the review ID without trusting the browser.
const titleReviews=new Map();
function titleReview(candidate,inspection,model,component){
 const body=JSON.stringify(model),source=digest(body);
 const wasm=component??fs.readFileSync('build/machine.wasm');
 assert.equal(digest(wasm),candidate.manifest.machineComponent.blake3);
 const key=inspection.bundleSha256+'/'+source;
 if(titleReviews.has(key))return titleReviews.get(key);
 const child=titleDistribution(candidate,inspection.source,model);
 const checked=identify(JSON.stringify(child),wasm);
 titleReviews.set(key,checked);
 return checked;
}
// Recompute the shared source bindings without invoking the guest.
export function sourceDistribution(candidate,previousSource,model){
 const body=JSON.stringify(model),source=digest(body);
 const child=structuredClone(candidate);
 child.manifest.sourceBlake3=source;
 const update=(path,edit)=>{
   const asset=child.assets[path],doc=JSON.parse(asset.bodyText);
   edit(doc);asset.bodyText=JSON.stringify(doc);
 };
 child.assets['/artifacts/prism-workspace-source.json'].bodyText=body;
 for(const id of ['edge-kernel-manifest','uor-kernel-bundle-manifest'])
   update('/artifacts/'+id+'.json',d=>d.sourceBlake3=source);
 const worker=child.assets['/sw.js'];
 worker.bodyText=worker.bodyText.replaceAll(previousSource,source);
 update('/artifacts/prism-app-bundle-manifest.json',d=>d.entries['/sw.js']=digest(worker.bodyText));
 return {child,update};
}
// Project the saved title onto every dependent asset without using the guest.
export function titleDistribution(candidate,previousSource,model){
 const {child,update}=sourceDistribution(candidate,previousSource,model);
 const html=child.assets['/index.html'];
 assert.match(html.bodyText,/<title>Prism Console<\/title>/);
 html.bodyText=html.bodyText.replace('<title>Prism Console</title>','<title>'+model.title+'</title>');
 update('/manifest.webmanifest',d=>d.name=model.title);
 update('/artifacts/prism-app-bundle-manifest.json',d=>{
   for(const path of ['/index.html','/manifest.webmanifest'])d.entries[path]=digest(child.assets[path].bodyText);
 });
 return child;
}
import {blake3} from '@noble/hashes/blake3';
const canonical=v=>JSON.stringify(v,(_,item)=>item&&typeof item==='object'&&!Array.isArray(item)?
 Object.fromEntries(Object.keys(item).sort().map(k=>[k,item[k]])):item);
const digest=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const record=/^[a-f0-9]{80}$/;
const hash=/^blake3:[a-f0-9]{64}$/;
export function contracts(machine,ui,account) {
 assert.equal(machine.contracts.length,ui.builtInPrisms.length);
 assert.ok(Number.isInteger(machine.contractRequests)&&machine.contractRequests>=0);
 for(const [i,p] of ui.builtInPrisms.entries()){
  const {prism,version,title,uri,operator,standards,intentContract}=p;
  const doc={type:'prism.contract.v1',prism,version,title,uri,operator,standards,intentContract};
  if(prism==='prism-user')doc.identity={contract:uri,projection:'uor://uor/prisms/namespace-identity',decision:'adr-0021-cross-os-user-interoperability'};
  assert.deepEqual(machine.contracts[i],{...doc,kappa:digest(canonical(doc))});
 }
 const user=machine.contracts.find(c=>c.uri==='uor://prism/prisms/user');
 assert.equal(account.id,'J-14-cross-os-user-interop');
 assert.deepEqual(account.steps,ui.userJourneys.find(j=>j.id===account.id).steps);
 assert.deepEqual(account.proof,{kernelIdentityPrism:user.identity.projection,identityPrismResolved:true,
   localUserContractResolved:true,signedPeer:'uor://test-peer/prisms/user',peerUserContractResolved:true,contractKappa:user.kappa,authenticated:true,accountVerified:true,
   profileProjectionVerified:true,samePrincipalInvariant:true});
}
export function reviewHandoff(report,candidate,inspected,ui,drawer,component){
 assert.equal(report.bundleSha256,inspected.bundleSha256);
 const ids=['J-26-durable-rekor-draft-scm-handoff','J-29-zero-host-web-agent-release-handoff'];
 assert.deepEqual(report.observations.map(x=>x.id),ids);
 const [graph,release]=report.observations;
 for(const row of report.observations){
  assert.equal(row.parent,inspected.parent);
  const steps=ui.userJourneys.find(j=>j.id===row.id).steps;
  assert.deepEqual(row.steps,row===graph?steps:steps.slice(0,-1));
 }
 assert.match(graph.initial,/^[a-f0-9]{64}$/);assert.notEqual(graph.initial,inspected.parent);
 assert.match(graph.receipt,record);assert.match(graph.queued,record);assert.notEqual(graph.receipt,graph.queued);
 assert.equal(graph.dismissed,true);
 assert.equal(graph.operations.length,1);assert.equal(graph.operations[0].op,'upsert_concern');
 const {batteryRevision,...witness}=graph.witness;
 assert.match(batteryRevision,hash);
 assert.deepEqual(witness,{prism:'testnet',severity:'INFO',specVersion:inspected.version,
   admissionKernelVersion:candidate.manifest.admissionKernelVersion,allPassed:true,userAdmissible:true,userContradictions:[],
   orphans:0,plantedDefectsCaught:52,plantedDefectsTotal:52,ruleTableKappa:inspected.ruleTable,ruleTableRankCount:42,closureGates:22,operationsKappa:digest(canonical(graph.operations))});
 const model=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {operations,source,bundle,kernel}=release.edit;
 let edited=candidate,checked;
 if(drawer){
   assert.deepEqual(operations,[{op:'defineProjection',value:inspected.bundleSha256==='24e54f036996e8dfd7cad41c0f773c0643c4dd45eafcca320bd0c54565d1da45'?'prism-studio':'prism-testnet',control:'drawer.core'}]);
   edited=drawer.bundle;checked=drawer.inspection;
   assert.equal(source,digest(edited.assets['/artifacts/prism-workspace-source.json'].bodyText));
   assert.equal(source,checked.source);
   assert.equal(bundle,digest(JSON.stringify(edited)));
   assert.equal(report.replay.observation.reviewSubjectBlake3,checked.reviewSubjectBlake3);
 }else{
   assert.deepEqual(operations,[{op:'setTitle',value:'SCM Δ'}]);
   model.title=operations[0].value;
   assert.equal(source,digest(JSON.stringify(model)));
   checked=titleReview(candidate,inspected,model,component);
 }
 assert.equal(bundle,checked.reviewSubject.bundleBlake3);
 assert.notEqual(checked.reviewSubjectBlake3,inspected.reviewSubjectBlake3);
 assert.match(bundle,hash);assert.notEqual(bundle,inspected.bundleBlake3);
 assert.equal(kernel,inspected.kernelSha256);
 const revision=canonical({type:'prism.workspace.edit.v1',operations,baseSource:inspected.source,parentRevision:inspected.parent,resultSource:source});
 assert.deepEqual(release.manifest.map(f=>f.path),['/workspace/edit.json','/artifacts/console-ui-model.json','/manager-app.js']);
 const uuids=[];
 for(const file of release.manifest){
   const asset=file.path==='/workspace/edit.json'?{bodyText:revision,contentType:'application/json'}:edited.assets[file.path];
   const body=Buffer.from(asset.bodyText);
   assert.equal(file.rawBytes,body.length);assert.equal(file.contentType,asset.contentType);
   assert.equal(file.blake3,digest(body));assert.equal(file.chunkCount,file.chunks.length);
   let pos=0;
   for(const [i,c] of file.chunks.entries()){
     assert.equal(c.chunkIndex,i);assert.match(c.recordUuid,record);uuids.push(c.recordUuid);
     const to=Math.min(body.length,pos+model.graph.handoff.chunkBytes);
     let end=to;
     while(end>pos&&end<body.length&&(body[end]&192)===128)end--;
     assert.ok(end>pos&&end-pos<=38500);
     assert.equal(c.rawBytes,end-pos);assert.equal(c.blake3,digest(body.subarray(pos,end)));
     pos=end;
   }
   assert.equal(pos,body.length);
 }
 assert.equal(uuids.length,new Set(uuids).size);assert.deepEqual(uuids,release.records);
 assert.equal(release.posts,uuids.length+1);assert.equal(release.assets,inspected.assets);
 assert.deepEqual(release.review.split('\n'),[
   'Reproduced '+uuids.length+' encrypted parts · '+inspected.assets+' generated assets',
   'Model edits · '+operations[0].op,'Review · '+checked.reviewSubjectBlake3,'Parent · '+inspected.parent,'Bundle · '+bundle,'Kernel · '+kernel,
   'Independent verification pending. No release assets staged.']);
 assert.equal(release.refusal,'Review stopped · Part digest mismatch /manager-app.js #0');
 assert.equal(release.hold,'Submit draft failed: Independent verification pending. No assets were staged.');
 assert.match(release.scope,/^Partial/);
 const definitions=[['graph',['draft','revision','queue','dismiss']],['release',['manifest','rebuild','stage','submit']]];
 for(const [i,[receipt,checks]] of definitions.entries()){
   assert.deepEqual(ui.userJourneys.find(j=>j.id===ids[i]).execution,{type:'scm.readback.v1',receipt,checks});
 }
 assert.deepEqual(report.diagnostics,[
   {id:ids[0],pass:true,detail:'SCM handoff confirmed.',evidence:{steps:[
     {step:'draft',private:true,durable:true},{step:'revision',parentMatches:true,rebased:true},
     {step:'queue',sameOperations:true},{step:'dismiss',absent:true}]}},
   {id:ids[1],pass:false,detail:'Independent verification pending. No assets were staged.',evidence:{steps:[
     {step:'manifest',files:release.manifest.length,parts:uuids.length},{step:'rebuild',matched:true}]}}
 ]);
 return ids;
}

// Bind account and persistence observations to independently reconstructed
// assets. The provider responses come from an isolated test fixture.
export function reviewPersistence(report,candidate,inspection,ui){
 const feed=JSON.parse(candidate.assets['/catalog/uor-foundation.json'].bodyText);
 const snapshot=JSON.parse(candidate.assets['/mcp-snapshot.json'].bodyText);
 const summaries=snapshot.prismSummaries;
 assert.ok(summaries.length>0);
 assert.deepEqual(Object.keys(snapshot.prisms).sort(),summaries.map(s=>s.prism).sort());
 for(const row of summaries){
   assert.deepEqual(row,snapshot.prisms[row.prism]);
   assert.equal(row.admissionSpecVersion,inspection.version);
 }
 const catalog=[];
 assert.equal(feed.totalItems,feed.items.length);
 for(const row of feed.items){
   for(const {kappa,...entry} of [...(row.embeds??[]),row]){
     assert.equal(kappa,digest(canonical(entry)));
     if(entry['@type']==='PrismApp')assert.equal(entry.softwareVersion,inspection.version);
     catalog.push([entry.id,kappa]);
   }
 }
 const ids=['J-21-hoare-triple-persistence-and-protocol-closure','J-28-multi-account-oidc-and-chatgpt-mcp-auth'];
 const [profile,login]=ids.map(id=>({id,steps:ui.userJourneys.find(j=>j.id===id).steps}));
 const operation={op:'upsert_concern',prism:'console-ui',payload:{id:'schema-driven-check',pattern:'pat.schema-generated-forms',summary:'Isolated persistence observation'}};
 const responses=Array.from({length:2},()=>({authenticated:true,sameSubject:true,summaries:digest(canonical(summaries))}));
 assert.deepEqual(report,{bundleSha256:inspection.bundleSha256,scope:'Isolated Chromium, simulated ledger and Google tokeninfo, Prism OAuth client',
   observations:[{...profile,operation,catalog,issuer:'https://accounts.google.com',afterReload:true},
     {...login,responses,selectorMatched:true,verifiedLinks:2,exchangeChecks:{
       denied:'access_denied',callbackState:true,draftKeyIncluded:false,statuses:[200,400,200,400,401,200],rotated:true,accountMatches:true}}]});
 return ids;
}
