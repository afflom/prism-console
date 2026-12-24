// Independent delta checks for the combined stage, namespace, account and
// readback build. Called by tests/namespace-page.mjs --cutover.
import {reviewedReadbackFlows} from '../verifier/host-sites.mjs';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';

const model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const changed=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(key=>!isDeepStrictEqual(a[key],b[key])).sort();

export function checkComposition(parent,child){
 const prior=parent.source,next=child.source,expected=structuredClone(prior),r=expected.runtime;
 assert.equal(r.accountControl.type,'prism.account.control.v5');
 r.accountControl={...r.accountControl,type:'prism.account.control.v7',...model('account-flows-session')};
 r.browsing.stage.plan=model('stage-plan');
 r.signingJourney.personal=model('namespace-page');
 Object.assign(r.journeyReadback,model('readback-flows'));
 // The runtime verifier checks each guard against its own compiled rules.
 const guards=s=>s.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 const before=guards(expected),after=guards(next);
 assert.deepEqual(changed(before,after),['10','11','3','8']);
 for(const i of [3,8,10,11])before[i]=after[i];
 assert.notEqual(expected.library,next.library);
 expected.library=next.library;
 assert.ok(isDeepStrictEqual(expected,next),'Unexpected source change');
 assert.deepEqual(changed(parent.drivers,child.drivers),['controller']);
 const page='/manager-app.js';
 const statements=({bundle,body})=>{
  const text=bundle.assets[page].bodyText;
  return body.map(n=>[n.id?.name??n.declarations?.[0].id.name??'',text.slice(n.start,n.end)]);
 };
 const old=statements(parent),now=statements(child);
 const names=['browse','openPersonalAppStage','stepPersonalAppEvent','signing','refreshPersonalNamespacePrisms',
  'accounts','accountPut','accountVal','accountAct','accountSync','accountRun','readback','recordAccountAction',
  'readbackReport','observeAccount','checkPersonalStatement','recordPersonalCommit','stageAction','observePersonal',
  'proposalHead','checkedParent','requireCurrentReview','assemblyReadback','inspectHandoff','finishGraphHandoff',
  'observeHandoff','observeJourney','observeContinuity','summarizeJourneys','observeReview',
  'readbackPut','readbackVal','readbackAct','readbackSync','readbackRun'];
 const declarations=rows=>Object.fromEntries(rows.filter(([key])=>key));
 assert.deepEqual(changed(declarations(old),declarations(now)),names.sort());
 const priorListener="document.addEventListener('change',event=>{const control=event.target;if(accounts.audience.includes(control.id))pendingAudience.set(control,privateIdentity());});";
 const currentListener="document.addEventListener(accounts.audienceEvent.type,event=>accountSync(accounts.audienceEvent.flow,{control:event.target}));";
 const retained=(rows,listener)=>{
  assert.equal(rows.filter(([,text])=>text===listener).length,1);
  return rows.filter(([key])=>!names.includes(key)).map(([,text])=>text===listener?'audience':text);
 };
 assert.ok(isDeepStrictEqual(retained(old,priorListener),retained(now,currentListener)),'Unrelated controller change');
}

export function checkRetained(parent,child){
 const removed=new Set(['accountSync','accountRun','readbackReport','checkPersonalStatement',
  'requireCurrentReview','observeContinuity','summarizeJourneys','observeReview']);
 const kept=parent.approved.filter(([,entry,name,,site])=>
  !removed.has(site.owner)&&!(entry==='renderBrowserSurface'&&name==='run'&&site.owner==='stepPersonalAppEvent'));
 assert.equal(kept.length,parent.approved.length-16);
 const added=reviewedReadbackFlows.map(([entry,name,hash,category,[owner]])=>
  ['/manager-app.js',entry,name,hash,{owner,category}]);
 const key=site=>JSON.stringify(site);
 const keys=new Set(added.map(key));
 assert.equal(added.length,22);
 assert.equal(keys.size,22);
 assert.deepEqual(child.approved.filter(site=>!keys.has(key(site))),kept);
 assert.deepEqual(child.approved.map(key).filter(k=>keys.has(k)).sort(),[...keys].sort());
 assert.equal(child.open,parent.open-15-added.length);
}
