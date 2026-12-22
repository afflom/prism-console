import {reviewBrowserProbes} from './browser-probes.mjs';
import assert from 'node:assert/strict';

// Compare with the independently sampled J-06 color pairs, not the model's stored ratios.
export function reviewDiagnostics(report,browser,nav,ui,inspection){
 reviewBrowserProbes(ui,browser,inspection);
 const id='J-13-in-prism-testnet-j01-j14';
 const journey=ui.userJourneys.find(j=>j.id===id);
 assert.equal(report.id,id);
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.equal(browser.bundleBlake3,inspection.bundleBlake3);
 assert.equal(browser.sourceBlake3,inspection.source);
 assert.equal(browser.modelKappa,inspection.ui);
 assert.deepEqual(report.steps,['testnet-run-btn','testnet-ratchet-btn']);
 assert.deepEqual(report.steps,journey.steps);
 assert.deepEqual(report.requests,[]);
 assert.deepEqual(report.settings,['light','standard']);
 assert.equal(report.warning,'Testnet did not qualify this workspace. No patch was proposed.');
 assert.equal(browser.allPassed,false);
 const expected=ui.userJourneys.map(j=>j.id);
 const observed=browser.results.map(r=>r.id);
 assert.equal(new Set(expected).size,expected.length);
 assert.equal(new Set(observed).size,observed.length);
 assert.ok(observed.every(id=>expected.includes(id)));
 assert.equal(browser.total,expected.length);
 assert.equal(browser.expectedJourneys,expected.length);
 assert.equal(browser.executedJourneys,observed.length);
 assert.deepEqual(browser.missingJourneys,expected.filter(id=>!observed.includes(id)));
 assert.deepEqual(browser.duplicateJourneys,[]);
 assert.deepEqual(browser.unexpectedJourneys,[]);
 assert.ok(browser.results.every(row=>typeof row.pass==='boolean'));
 assert.equal(browser.allPassed,browser.missingJourneys.length===0&&browser.results.every(r=>r.pass));
 assert.equal(browser.passed,browser.results.filter(r=>r.pass===true).length);
 assert.equal(report.summary,browser.passed+'/'+browser.total+' FAIL');
 const prerequisites=ui.userJourneys.filter(j=>/^J-(0[1-9]|1[0-2]|14)-/.test(j.id)).map(j=>j.id);
 assert.equal(prerequisites.length,13);
 assert.deepEqual(journey.diagnostic.requires,prerequisites);
 const blocked=prerequisites.filter(key=>{
   const observed=browser.results.filter(r=>r.id===key);
   return observed.length!==1||observed[0].pass!==true;
 });
 assert.deepEqual(blocked,['J-14-cross-os-user-interop']);
 assert.deepEqual(browser.results.filter(r=>r.id===id),[report.row]);
 const {measures}=nav.observations.find(o=>o.id.startsWith('J-06-')).evidence;
 const inks={'1':'inkPrimary','2':'inkSecondary',accent:'inkAccent',ok:'inkVerified',warn:'inkWarn'};
 const surfaces={canvas:'canvas',surface:'surface',muted:'surfaceMuted',glass:'surfaceGlass'};
 const samples=measures.flatMap(({theme:mode,pairs})=>pairs.map(({bg,fg,ratio})=>({
    mode,fg:inks[fg],bg:surfaces[bg],minimum:fg==='1'?7:4.5,ratio
 })));
 assert.equal(samples.length,40);
 assert.ok(samples.every(s=>s.ratio>=s.minimum));
 assert.deepEqual(samples.map(({mode,fg,bg})=>({mode,fg,bg})),ui.contrastChecks.map(({mode,fg,bg})=>({mode,fg,bg})));
 const expectedRow=(drift,rejected,colors)=>({id,pass:false,detail:JSON.stringify({blocked,rejected}),
   evidence:{blocked,registered:ui.interactions.length,drift,samples:colors,orphans:0}});
 assert.deepEqual(report.row,expectedRow([],[],samples));
 const changed=report.altered.evidence.samples;
 for(const [index,sample]of samples.entries()){
   const actual=changed[index];
   if(sample.fg==='inkPrimary'){
     assert.equal(actual.minimum,7);
     assert.ok(actual.ratio>=1&&actual.ratio<sample.minimum);
     if(sample.bg==='canvas')assert.equal(actual.ratio,1);
     assert.deepEqual({...actual,ratio:sample.ratio},sample);
   }else assert.deepEqual(actual,sample);
 }
 assert.equal(changed.length,samples.length);
 assert.deepEqual(report.altered,expectedRow(['comp-copy-btn.click'],['registeredInteractions','contrastChecks'],changed));
 return id;
}

// Preserve the anonymous failure. Only the enrolled browser can clear J-14,
// which in turn clears J-13 when every rendered measurement is still valid.
export function reviewMember(member,anonymous,onboarding,inspection,ui){
 const {results,...summary}=anonymous;
 const diagnostic=results.find(r=>r.id.startsWith('J-13-'));
 const principal=onboarding.observations[0];
 assert.equal(principal.id,'J-14-cross-os-user-interop');
 assert.equal(principal.proof.samePrincipalInvariant,true);
 const cleared=[diagnostic.id,principal.id];
 const observed=results.map(({id,pass})=>[id,cleared.includes(id)||pass]);
 const accountIds=['J-30-guided-onboarding-account-creation','J-31-onboarding-profile-publish'];
 const readbacks=accountIds.map((id,index)=>{
   assert.ok(summary.missingJourneys.includes(id));
   const first=[{step:'reload',priorPage:true},{step:'account',holderMatches:true}];
   const steps=first.concat(index?[{step:'published',snapshotMatches:true,ownerMatches:true},{step:'visibility',anonymousStatus:403}]:
     [{step:'claimed',code:'HANDLE_ALREADY_CLAIMED'},{step:'sameKey',authenticated:true,unchanged:true}]);
   assert.deepEqual(ui.userJourneys.find(j=>j.id===id).execution,{type:'account.readback.v1',
     receipt:index?'profile':'enrollment',checks:steps.map(row=>row.step)});
   return {id,pass:true,detail:'Account readback confirmed.',evidence:{steps}};
 });
 const missing=summary.missingJourneys.filter(id=>!accountIds.includes(id));
 observed.splice(observed.findIndex(([id])=>id===diagnostic.id),0,...accountIds.map(id=>[id,true]));
 const passed=observed.filter(([,ok])=>ok).length;
 assert.equal(passed,anonymous.passed+4);
 assert.deepEqual(observed.filter(([,ok])=>!ok),[['J-24-race-free-causal-consistency-and-preview',false]]);
 const preview={id:'J-24-race-free-causal-consistency-and-preview',pass:false,detail:'No pending candidate to preview'};
 const row={id:diagnostic.id,pass:true,detail:JSON.stringify({blocked:[],rejected:[]}),evidence:{...diagnostic.evidence,blocked:[]}};
 assert.deepEqual(member,{scope:'Isolated Chromium with a disposable enrolled key and simulated ledger',
   bundleSha256:inspection.bundleSha256,identity:principal.proof,readbacks,summary:{...summary,passed,executedJourneys:observed.length,missingJourneys:missing},
   results:observed,diagnostic:row,preview});
 return {scope:member.scope,passed,total:summary.total,cleared,readbacks:accountIds,failed:[preview.id],missing,allPassed:false};
}
