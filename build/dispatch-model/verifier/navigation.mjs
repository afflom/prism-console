import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
const hash=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
const traces={
 '01':'skip-to-main nav-home noti-toggle-btn noti-dismiss-btn',
 '02':'home-address-input home-address-submit browser-provenance-toggle browser-home-btn',
 '18':'home-address-input home-address-submit browser-view-reader browser-view-links browser-view-source browser-view-links',
 '03':'dock-drawer-toggle drawer-search-input drawer-search-input dock-drawer-toggle drawer-close-btn fav-btn-browser fav-btn-explorer',
 '04':'exp-source-input exp-add-source-btn exp-quick-uor-btn exp-cat-all exp-cat-apps exp-cat-media exp-cat-reading exp-cat-streams',
 '05':'exp-cat-apps dock-drawer-toggle drawer-pin-toggle drawer-close-btn dock-home-btn dock-drawer-toggle drawer-pin-toggle drawer-close-btn fav-btn-explorer exp-cat-media noti-toggle-btn noti-media-pause noti-dismiss-btn',
 '15':'noti-profile-btn pdrawer-dnd-toggle pdrawer-theme-dark pdrawer-nav-settings',
 '19':'prism-favorites-dock noti-profile-btn prism-profile-drawer pdrawer-nav-profile personal-subnav noti-profile-btn prism-profile-drawer pdrawer-nav-settings personal-subnav',
 '06':'set-dnd-btn set-theme-light set-theme-dark set-contrast-btn set-motion-btn set-mute-stream-btn fav-btn-explorer exp-cat-streams exp-quick-uor-btn noti-profile-btn pdrawer-ch-streams-toggle pdrawer-close-btn exp-quick-uor-btn',
 '11':'comp-run-btn comp-copy-btn'
};
export function reviewNavigation(nav,inspection,candidate){
 assert.equal(nav.bundleSha256,inspection.bundleSha256);
 assert.deepEqual(nav.errors,[]);
 const doc=p=>JSON.parse(candidate.assets[p].bodyText);
 const asset=name=>doc('/artifacts/'+name+'.json');
 const ui=asset('console-ui-model');
 const context=asset('agent-operating-context');
 const feed=doc('/catalog/uor-foundation.json');
 const entries=feed.items.flatMap(x=>x.embeds||[]);
 const app=entries.find(x=>x['@type']==='PrismApp').uri;
 const audio=entries.find(x=>x['@type']==='AudioObject');
 const ids=nav.observations.map(obs=>obs.id);
 const rows={};
 for(const [key,trace] of Object.entries(traces)){
   const model=ui.userJourneys.find(x=>x.id.startsWith('J-'+key+'-'));
   const result=nav.observations.find(row=>row.id===model.id);
   assert.deepEqual(result.steps,trace.split(' '),model.id);
   assert.ok(model.steps.every(step=>result.steps.includes(step)),model.id);
   rows[key]=result.evidence;
 }
 assert.equal(ids.length,Object.keys(traces).length);
 assert.deepEqual(rows['01'],{focus:'main-content',visiblePanel:'prism-home-panel',notification:'closed'});
 assert.deepEqual(rows['02'],{uri:context.uri,kappa:context.kappa});
 assert.deepEqual(rows['18'],{uri:context.uri,target:context.firstAntiPattern});
 // The reconstructed grouping table can move an installed tool into Core.
 // The anonymous installation has no home or personal launchers.
 const drawer=asset('prism-runtime-library').drivers?.drawer;
 const installed=['account','browser','explorer','profile','settings','compiler','studio','testnet'];
 const core=drawer?installed.filter(name=>drawer.cases.find(r=>r.match==='prism-'+name)?.result==='core'):installed.slice(0,5);
 assert.ok(core.includes('explorer'));
 assert.deepEqual(rows['03'],{before:core.length,filtered:1,contained:20});
 assert.deepEqual(rows['04'],{discovered:app,via:feed.title,subscriptions:1});
 const playback=rows['05'],{duration}=playback;
 assert.ok(Number.isFinite(duration)&&duration>20&&duration<26);
 assert.deepEqual(playback,{app,pinned:[true,false],url:audio.contentUrl,duration,title:audio.name,paused:true,contentDigest:audio.contentDigest});
 assert.deepEqual(rows['15'],{theme:'dark',dnd:true,reloaded:true});
 assert.deepEqual(rows['19'],{routes:['profile','settings'],duplicateLaunchers:0});
 const {measures,motion,muted}=rows['06'];
 assert.equal(motion,'reduced');assert.deepEqual(muted,[true,false]);
 assert.deepEqual(measures.map(x=>x.theme),['light','dark']);
 for(const {pairs} of measures){
   assert.deepEqual(pairs.map(x=>x.bg+'/'+x.fg),['canvas','surface','glass','muted'].flatMap(bg=>['1','2','accent','ok','warn'].map(fg=>bg+'/'+fg)));
   for(const {ratio} of pairs)assert.ok(Number.isFinite(ratio)&&ratio>=4.5&&ratio<=21);
 }
 const {bundleBlake3:bundle,source}=inspection;
 const {libraryFunctions,handlerBodies,runtimeComplete,graphicalAuthoringOnly}=inspection.unresolved;
 const runtimeCoverage={modeledFunctions:inspection.built.functions-libraryFunctions,importedOrMixed:libraryFunctions,
   inheritedHandlers:handlerBodies,inPrismRuntimeComplete:runtimeComplete,graphicalAuthoringOnly};
 const report={status:'Generated and checked in this browser. Independent release checks pending.',
   source,kernelFunctions:inspection.built.functions,runtimeCoverage,bundleBytes:Buffer.byteLength(JSON.stringify(candidate)),bundleBlake3:bundle,
   outputCount:inspection.assets,uorKernelBundle:asset('uor-kernel-bundle-manifest'),prismAppBundle:asset('prism-app-bundle-manifest')};
 assert.deepEqual(rows['11'],{bundle,source,clipboard:hash(JSON.stringify(report,null,2))});
 return {ids,playback};
}
