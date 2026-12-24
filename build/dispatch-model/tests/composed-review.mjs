import {compositionSites} from '../verifier/readback-composition.mjs';
// Compare the emitted program and review inventory against each exact parent.
import {orderDigests,orderHelpers} from '../verifier/browsing.mjs';
import assert from 'node:assert/strict';
import {reviewedDispatch} from '../verifier/worker-dispatch.mjs';
import {reviewedEdgeIdentity} from '../verifier/edge-identity.mjs';
import {reviewedAccountSetup} from '../verifier/account-setup-review.mjs';
import {reviewedAccountDisplay,reviewedAccountTransport} from '../verifier/account-control-review.mjs';
import {reviewedSigningHelpers} from '../verifier/signing-helpers-review.mjs';
import {reviewedInteractionHelpers} from '../verifier/interaction-helpers-review.mjs';
import {reviewedProbeHelpers} from '../verifier/probe-helpers-review.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {reviewedOwners} from '../verifier/reviewed-owners.mjs';
import {helpers as readbackHelpers,replaced} from '../verifier/journey-readback.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {readerDisplaySites,primitiveReviewSnapshot,reviewPrimitiveSites} from '../verifier/host-sites.mjs';
import {releaseModelPart} from '../verifier/release-selection.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';

function load(stem,pin){
 const bytes=readFileSync('build/'+stem+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const bundle=JSON.parse(bytes);
 const {callbacks,decisions,boundary}=runtimeReview(bundle);
 return {bundle,callbacks,decisions,boundary};
}
function moduleReview(review,path){
 const text=review.bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const {rows}=review.callbacks.modules.find(m=>m.path===path);
 const nodes=new Map();
 for(const row of tree.body){
   const node=row.declaration??row;
   const name=node.id?.name??node.declarations?.[0]?.id?.name;
   if(name)nodes.set(name,node);
 }
 const owner=name=>{
   const node=nodes.get(name);
   assert.ok(node,name);
   return text.slice(node.start,node.end);
 };
 return {tree,rows,owner};
}
const authority=load('authority-text','d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548');
const editor=load('observed-editor','9bea3a7a8d4649511762bc1c4c8df4518e9d71463a8c33a17127897ba6fe9773');
const checked=process.argv[2]==='--issuer-browser-checks';
const transport=process.argv[2]==='--account-transport';
const dispatched=(row,c)=>!!paged&&[...reviewedDispatch,...reviewedEdgeIdentity,...reviewedAccountSetup,...reviewedAccountDisplay,...(hasTransport?reviewedAccountTransport:[]),...reviewedSigningHelpers,...reviewedInteractionHelpers,...reviewedProbeHelpers].some(([entry,name,sha256])=>entry===row.entry&&name===c.name&&sha256===c.sha256);
// The issuer step on the account views, and on their query transport.
const joinedReader=process.argv[2]==='--ordered-readback';
const paged={
 '--ordered-readback':['ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67','latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90'],
 '--issuer-pages':['issuer-pages','61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec','combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8'],'--issuer-transport':['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d'],'--browsing-order':['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4','issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536'],'--journey-readback':['journey-readback','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0','issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536']}[process.argv[2]],observed=joinedReader||process.argv[2]==='--journey-readback',reordered=process.argv[2]==='--browsing-order';
const hasTransport=!!paged&&process.argv[2]!=='--issuer-pages';
const hasOrder=joinedReader||reordered;
const views=transport||process.argv[2]==='--combined-account-views';
const probed=views||!!paged||process.argv[2]==='--browser-probes',answered=probed||process.argv[2]==='--combined-response',live=answered||process.argv[2]==='--combined-live',browsed=process.argv[2]==='--browsing-paths',ruled=live||browsed||process.argv[2]==='--combined-paths';
const registration=ruled||checked||process.argv[2]==='--issuer-registration';
assert.equal(process.argv.length,registration?3:2);
const composed=paged?load(...paged.slice(0,2)):transport?load('account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d'):
 views?load('combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8'):probed?load('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708'):answered?load('combined-response','515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e'):live?load('combined-live','6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be'):browsed?load('browsing-paths','a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7'):ruled?load('combined-paths','352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8'):checked?load('issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757'):registration?load('issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56'):load('transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
const directory=load('directory-transaction','36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de');
const issuerParent=paged&&load(...paged.slice(2));
const orderReview={browseFlow:2,browseRecord:4,browseSource:1,browseMake:1,renderValNode:3};
if(reordered){
 // The worker is the same, and so is each browser function that has a review.
 const prior=issuerParent,path='/manager-app.js',worker='/artifacts/edge-translator-shim.js';
 assert.ok(composed.bundle.assets[worker].bodyText===prior.bundle.assets[worker].bodyText);
 const declarations=review=>new Map(moduleReview(review,path).tree.body.map(n=>[(n.declaration??n).id?.name??(n.declaration??n).declarations?.[0].id.name,review.bundle.assets[path].bodyText.slice(n.start,n.end)]));
 const old=declarations(prior),now=declarations(composed);
 assert.deepEqual([...old.keys()].filter(name=>!now.has(name)),[]);
 assert.deepEqual([...now].filter(([name,text])=>old.get(name)!==text).map(([name])=>name).sort(),['browse',...orderHelpers].sort());
 const approved=review=>moduleReview(review,path).rows.flatMap(row=>row.callbacks.flatMap(c=>c.reviewed?[[row.entry,c.name,c.sha256,c.reviewed]]:[]));
 assert.deepEqual(approved(composed).filter(([,,,r])=>r.owner!=='renderBrowserSurface'&&!Object.hasOwn(orderReview,r.owner)),approved(prior));
}
if(paged&&!reordered&&!observed)assert.equal(composed.bundle.assets['/manager-app.js'].bodyText,issuerParent.bundle.assets['/manager-app.js'].bodyText,'Changed browser module');
if(views){
 const parent=transport?load('combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8'):
   load('browser-probes','b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708');
 const path='/manager-app.js',worker='/artifacts/edge-translator-shim.js';
 assert.ok(composed.bundle.assets[worker].bodyText===parent.bundle.assets[worker].bodyText);
 const declarations=review=>{
   const text=review.bundle.assets[path].bodyText;
   return moduleReview(review,path).tree.body.map(n=>[n.id?.name??n.declarations?.[0].id.name,text.slice(n.start,n.end)]);
 };
 const old=declarations(parent),now=declarations(composed);
 assert.equal(old.length,363);
 assert.deepEqual(now.map(([name])=>name),old.map(([name])=>name));
 assert.deepEqual(now.flatMap(([name,text],i)=>old[i][1]===text?[]:[name]),
   transport?['accounts','delegatedQuery']:['accounts','setOnboardingStep','renderOnboardingWizard','renderProfileFields','handleAvatarFile','renderAccountView']);
 // Compare each existing approval and explicitly exclude all changed callbacks.
 for(const p of [path,worker]){
   const prior=moduleReview(parent,p),current=moduleReview(composed,p);
   const approved=group=>group.rows.flatMap(row=>row.callbacks.flatMap((c,i)=>c.reviewed?[[row.entry,i,c.name,c.sha256,c.reviewed]]:[]));
   assert.deepEqual(approved(current),approved(prior));
   if(p===path){
     const account=group=>group.rows.find(r=>r.entry==='delegationResults').callbacks;
     const changed=account(current).filter((c,i)=>c.sha256!==account(prior)[i].sha256);
     assert.equal(changed.length,transport?1:14);
     assert.ok(changed.every(c=>!c.reviewed));
   }
 }
}
const composition=(row,c)=>observed&&compositionSites.some(([entry,name,hash])=>
 row.entry===entry&&c.name===name&&c.sha256===hash);
const readerReview={readbackRule:2,readbackShape:2,readbackRow:2,readbackText:1,readbackStep:1,readbackPick:2,
 readbackSlot:1,readbackAsk:1,readbackInit:1,readbackSend:1,readbackCall:1};
if(observed){
 // The readback step changes only its own declarations. Every approval stays
 // where it was, except that of the digest helper in checkPersonalStatement.
 const parent=issuerParent;
 const path='/manager-app.js',worker='/artifacts/edge-translator-shim.js';
 assert.ok(composed.bundle.assets[worker].bodyText===parent.bundle.assets[worker].bodyText);
 const declarations=review=>{
   const text=review.bundle.assets[path].bodyText;
   return moduleReview(review,path).tree.body.map(n=>[(n.declaration??n).id?.name??n.declarations?.[0].id.name,text.slice(n.start,n.end)]);
 };
 const own=new Set(['readback',...replaced,...readbackHelpers.map(([name])=>name)]);
 const kept=review=>declarations(review).filter(([name])=>!own.has(name));
 assert.deepEqual(kept(composed),kept(parent));
 assert.equal(declarations(parent).length-kept(parent).length,replaced.length);
 assert.equal(declarations(composed).length-kept(composed).length,readbackHelpers.length+1);
 for(const p of [path,worker]){
   const approved=review=>moduleReview(review,p).rows.flatMap(row=>row.callbacks.flatMap(c=>c.reviewed&&!composition(row,c)&&!Object.hasOwn(readerReview,c.reviewed.owner)&&c.reviewed.owner!=='checkPersonalStatement'?[[row.entry,c.name,c.sha256,c.reviewed]]:[]));
   assert.deepEqual(approved(composed),approved(parent));
 }
}
if(probed){
 const before=load('combined-response','515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e');
 const path='/manager-app.js';
 const account=report=>report.boundary.modules.find(m=>m.path===path).rows.find(r=>r.entry==='recordAccountAction');
 if(!observed)assert.equal(account(composed).sha256,account(before).sha256,'Account boundary changed with the probes');
 const sample=moduleReview(composed,path).rows.find(r=>r.entry==='browserSamples');
 assert.equal(sample.callbacks[0].name,'probePick');
 for(const name of ['probeGraph','probeFetch','probePort','browserSamples','probeProject','runInPrismTestnet'])
   assert.ok(sample.callbacks.some(c=>c.name===name),name);
}
const displayed=live?moduleReview(load('browsing-paths','a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7'),'/manager-app.js'):null;
const platform=live?load('platform-view','3780ce3fddf01949da52b0421f7dfea365b0260e894184184cd4a9aea7c4550f'):null;
// The live steps change these holders of small byte helpers. The helpers are the
// same, and the holders are those of the separate live image.
const parentImage=answered?load('edge-response','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e'):live?load('live-preview','b3b26e96cd3c2b9e2891da4d0884badab4801b357f88341d7a477e2915be7552'):null;
const rebased=live?['releaseReview','runKernelRequest','serveGraphPreview']:[];
const identity=ruled?load('combined-identity','dd5a7da11113b10f7fb1863f952471017bb55dcc7d68b790ca1dcb774309525c'):null;
const {bundle,decisions}=composed;
const edge='/artifacts/edge-translator-shim.js';
// These owners changed on the combined image. tests/graph-operations-review.mjs
// runs them, and verifier/served-successor.mjs pins their bodies.
const renewed=['checkedGraphOperations','attachSuccessor','admittedReceipt'];
// The response step changes the caller of esc on the offline page.
const excluded=[...renewed,'runCrossOsUserInteropCheck',...answered?['renderBootstrapAnchorHtml']:[],...observed?['checkPersonalStatement']:[]];
let renewedSites=0;
const key=({name,sha256,reviewed})=>[name,sha256,reviewed.owner,reviewed.category].join('/');
for(const path of ['/manager-app.js',edge]){
 const {rows,tree,owner}=moduleReview(composed,path);
 const original=moduleReview(authority,path);
 const alternate=path===edge?null:moduleReview(editor,path);
 const expected=[],actual=[],bare=structuredClone(rows),sites=[];
 for(const row of bare){
   if(observed&&path==='/manager-app.js'&&row.entry==='recordAccountAction'){
     for(const [,name,sha256,category,[holder]] of compositionSites){
       expected.push(key({name,sha256,reviewed:{owner:holder,category}}));
     }
     for(const [name,count] of Object.entries(readerReview)){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(createHash('sha256').update(owner(name)).digest('hex'),new Map(readbackHelpers).get(name));
       const {start,end}=tree.body.find(n=>n.id?.name===name).loc;
       const hits=row.callbacks.filter(c=>{
         const offset=loc=>c.line-loc.line||c.column-loc.column;
         return offset(start)>=0&&offset(end)<0;
       });
       assert.equal(hits.length,count,name);
       const category=name==='readbackSlot'?'generic-storage':name==='readbackText'?'generic-display':
         ['readbackAsk','readbackInit','readbackSend','readbackCall'].includes(name)?'generic-transport':'generic-interpreter';
       for(const c of hits)expected.push(key({...c,reviewed:{owner:name,category}}));
     }
   }
   if(hasOrder&&path==='/manager-app.js'){
     if(row.entry==='renderBrowserSurface'){
       for(const [,name,sha256,category,[holder]] of readerDisplaySites)
        expected.push(key({name,sha256,reviewed:{owner:holder,category}}));
     }
     for(const [name,count] of Object.entries(orderReview)){
       if(row.entry!==(name==='renderValNode'?'APP_STREAM_TYPES':'renderHome'))continue;
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(createHash('sha256').update(owner(name)).digest('hex'),orderDigests[name]);
       const {start,end}=tree.body.find(n=>n.id?.name===name).loc;
       const hits=row.callbacks.filter(c=>{
         const offset=loc=>c.line-loc.line||c.column-loc.column;
         return offset(start)>=0&&offset(end)<0;
       });
       assert.equal(hits.length,count,name);
       const category=['browseMake','renderValNode'].includes(name)?'generic-display':'generic-interpreter';
       for(const c of hits)expected.push(key({...c,reviewed:{owner:name,category}}));
     }
   }
   const isDirectory=row.entry==='PRIVATE_DIRECTORY';
   const prior=isDirectory?moduleReview(directory,path):row.entry==='rebuildWorkspace'?alternate:original;
   const old=prior.rows.find(r=>r.entry===row.entry);
   assert.ok(old,row.entry);
   if(['rekorPostJson','DELEGATION_LEDGER_SUFFIX'].includes(row.entry)){
     const categories={
       'generic-transport':['rekorPostJson','rekorFetchSortedEntries','resolveChunkedAsset'],
       'generic-crypto':['verifyRekorEnvelope'],
       'generic-encoding':['decodeKernelBundle','recordSigner'],
       'generic-interpreter':['verifyAndDecodeKernelEntry','versionAllows','firstVerified','statementFits',
         'resolveDelegatedOperatorKeys','resolveEdgeKernel']
     };
     assert.equal(old.callbacks.length,row.entry==='rekorPostJson'?11:23);
     let name,category;
     for(const c of old.callbacks){
       const found=Object.keys(categories).find(k=>categories[k].includes(c.name));
       if(found){
         name=c.name;category=found;
         assert.equal(owner(name),prior.owner(name),name);
       }
       assert.ok(name&&!c.reviewed);
       expected.push(key({...c,reviewed:{owner:name,category}}));
     }
   }
   if(isDirectory){
     const names=['DirectoryUnavailable','directoryValue','directoryMatches','directoryFields','readDirectory','directoryEffect','acceptsGrantee'];
     assert.equal(old.callbacks.length,names.length);
     const kept=reviewedOwners(bundle);
     for(const name of names)assert.ok(kept.includes(name),name);
     for(const [i,name] of names.entries()){
       assert.equal(owner(name),prior.owner(name),name);
       const callback=old.callbacks[i];
       assert.ok(!callback.reviewed);
       const category=['DirectoryUnavailable','directoryEffect'].includes(name)?'generic-host':'generic-interpreter';
       expected.push(key({...callback,reviewed:{owner:name,category}}));
     }
   }
   if(live&&(['renderHome','APP_STREAM_TYPES'].includes(row.entry)||probed&&row.entry==='renderBrowserSurface')){
     const names={
       renderHome:['renderDrawer','closeDrawer',...probed?['renderHome','renderDockPinned','mkDrawerCard']:[]],
       APP_STREAM_TYPES:['syncMediaSession','renderExplorer','extractUorUris','mkUorBtn','browseVisit','browseLinks','browseCards',
         ...probed?['browseSpecs','renderMediaStage']:[]],
       renderBrowserSurface:['browseState']
     }[row.entry];
     const group=displayed.rows.find(r=>r.entry===row.entry);
     let count=0;
     for(const name of names){
       assert.ok(reviewedOwners(bundle).includes(name),name);
       assert.equal(owner(name),displayed.owner(name),name);
       const node=displayed.tree.body.find(n=>n.id?.name===name);
       const start=group.callbacks.findIndex(c=>c.name===name);
       assert.ok(start>=0,name);
       for(const c of group.callbacks.slice(start)){
         if(c.line>node.loc.end.line||c.line===node.loc.end.line&&c.column>=node.loc.end.column)break;
         assert.ok(!c.reviewed);
         expected.push(key({...c,reviewed:{owner:name,category:'generic-display'}}));
         count++;
       }
     }
     assert.equal(count,{renderHome:probed?16:6,APP_STREAM_TYPES:probed?23:14,renderBrowserSurface:2}[row.entry]);
   }
   if((browsed||live)&&row.entry==='renderHome'){
     const owners={
       'generic-display':['browseText','browseNode','browseView'],
       'generic-interpreter':['browseIs','browseStep','browseFirst'],
       'generic-storage':['browseStore']
     };
     const kept=reviewedOwners(bundle);
     const callbacks=row.callbacks.filter(c=>c.reviewed);
     assert.equal(callbacks.length,hasOrder?33:probed?25:live?15:9);
     for(const [category,names] of Object.entries(owners))for(const name of names){
       assert.ok(kept.includes(name));
       const node=tree.body.find(n=>n.id?.name===name);
       const first=row.callbacks.findIndex(c=>c.name===name);
       assert.ok(first>=0);
       const group=row.callbacks.slice(first,first+(name==='browseView'?3:1));
       for(const c of group){
         assert.ok(c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column);
         expected.push(key({...c,reviewed:{owner:name,category}}));
       }
     }
   }
   if(ruled&&row.entry===(path===edge?'INTEROP':'runCrossOsUserInteropCheck')){
     const initial=moduleReview(identity,path),group=initial.rows.find(r=>r.entry===row.entry);
     let total=0;
     for(const name of [path===edge?'exchangeFacts':'identityFacts','peerAddress','elsewhere','spelled']){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(owner(name),initial.owner(name),name);
       const node=initial.tree.body.find(n=>n.id?.name===name);
       const index=group.callbacks.findIndex(c=>c.name===name);
       assert.ok(index>=0);
       for(const c of group.callbacks.slice(index)){
         if(c.line>node.loc.end.line||c.line===node.loc.end.line&&c.column>=node.loc.end.column)break;
         assert.ok(!c.reviewed);
         expected.push(key({...c,reviewed:{owner:name,category:'generic-interpreter'}}));
         total++;
       }
     }
     assert.equal(total,6);
   }
   if(row.entry==='ensureLocalCustodyKey'){
     // Independent of the inventory pin, match each emitted function in
     // the earlier image, including all of its nested function sites.
     const categories={
       'generic-interpreter':['journeyIs','journeyStep'],
       'generic-display':['journeyText','journeyView','journeyStatus',...live?['proposalPage','cmpSemver']:[]],
       'generic-transport':['journeyAsk','journeyWrite','draftOptions','waitForCausalWrite'],
       'generic-crypto':['signedEnvelope']
     };
     let count=0;
     for(const [category,names] of Object.entries(categories))for(const name of names){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(owner(name),prior.owner(name),name);
       const index=old.callbacks.findIndex(c=>c.name===name);
       assert.ok(index>=0);
       const node=prior.tree.body.find(n=>n.id?.name===name);
       for(const c of old.callbacks.slice(index)){
         if(c.line>node.loc.end.line||c.line===node.loc.end.line&&c.column>=node.loc.end.column)break;
         assert.ok(!c.reviewed);
         expected.push(key({...c,reviewed:{owner:name,category}}));
         count++;
       }
     }
     assert.equal(count,live?24:20);
   }
   if(ruled&&path===edge&&row.entry==='serveGraphPreview'){
     // Check the preview owner against its live parent and each nested helper against the original.
     const initial=moduleReview(identity,path);
     const group=initial.rows.find(g=>g.entry===row.entry);
     for(const [i,name,kind] of [...answered?[]:[[1,'serveGraphPreview','transport'],[3,'serveGraphPreview','display']],
       [5,'executeMachine','host'],[6,'executeMachine','host'],[9,'runSavedMachine','encoding'],
       [10,'runSavedMachine','host'],[17,'runWorkspaceFlow','transport'],[18,'runWorkspaceFlow','transport']]){
       const source=rebased.includes(name)?moduleReview(parentImage,path):initial;
       assert.equal(owner(name),source.owner(name),name);
       assert.equal(row.callbacks[i].sha256,group.callbacks[i].sha256,name);
       assert.equal(row.callbacks[i].name,group.callbacks[i].name,name);
       expected.push(key({...group.callbacks[i],reviewed:{owner:name,category:'generic-'+kind}}));
     }
   }
   if(paged&&path===edge){
     // tests/worker-dispatch-review.mjs and tests/edge-identity-review.mjs review
     // these. Each stands alone in its function. On pre-issuer parents, --issuer-pages
     // changed the five enclosing ISSUER holders for reviewedEdgeIdentity.
     const source=moduleReview(issuerParent,path);
     for(const [entry,name,sha256,category,[holder]] of [...reviewedDispatch,...reviewedEdgeIdentity].filter(r=>r[0]===row.entry)){
       const place=t=>holder==='default'?t.body.find(n=>n.type==='ExportDefaultDeclaration'):t.body.find(n=>n.id?.name===holder);
       const node=place(tree),before=place(source.tree);
       const issuerChanged=!(reordered||observed)&&entry==='ISSUER'&&reviewedEdgeIdentity.some(r=>r[0]===entry&&r[1]===name&&r[2]===sha256);
       if(issuerChanged)assert.notEqual(bundle.assets[path].bodyText.slice(node.start,node.end),issuerParent.bundle.assets[path].bodyText.slice(before.start,before.end),holder);
       else assert.equal(bundle.assets[path].bodyText.slice(node.start,node.end),issuerParent.bundle.assets[path].bodyText.slice(before.start,before.end),holder);
       const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===sha256&&
         (c.line>node.loc.start.line||c.line===node.loc.start.line&&c.column>=node.loc.start.column)&&
         (c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column));
       assert.equal(hits.length,1,entry+' '+name);
       expected.push(key({...hits[0],reviewed:{owner:holder,category}}));
     }
   }
   if(paged&&path==='/manager-app.js'){
     // tests/account-setup-review.mjs, tests/account-control-review.mjs,
     // tests/signing-helpers-review.mjs, tests/interaction-helpers-review.mjs
     // and tests/probe-helpers-review.mjs review these shared adapters. Each
     // enclosing holder is byte-identical between composed and issuerParent.
     const source=moduleReview(issuerParent,path);
     for(const [entry,name,sha256,category,[holder]] of [...reviewedAccountSetup,...reviewedAccountDisplay,...(hasTransport?reviewedAccountTransport:[]),...reviewedSigningHelpers,...reviewedInteractionHelpers,...reviewedProbeHelpers].filter(r=>r[0]===row.entry)){
       const place=t=>{
         const matches=t.body.map(n=>n.declaration??n).filter(n=>
           (n.id?.name??n.declarations?.[0].id.name)===holder);
         assert.equal(matches.length,1,holder);
         return matches[0];
       };
       const node=place(tree),before=place(source.tree);
       assert.equal(bundle.assets[path].bodyText.slice(node.start,node.end),issuerParent.bundle.assets[path].bodyText.slice(before.start,before.end),holder);
       const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===sha256&&
         (c.line>node.loc.start.line||c.line===node.loc.start.line&&c.column>=node.loc.start.column)&&
         (c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column));
       assert.equal(hits.length,1,entry+' '+name);
       expected.push(key({...hits[0],reviewed:{owner:holder,category}}));
     }
   }
   if(live&&row.entry==='loadPlatformData'){
     // The same three functions as in the separate platform view image, where
     // the whole group is made of them. The field parsers keep their label.
     const view=moduleReview(platform,path),group=view.rows.find(r=>r.entry===row.entry);
     for(const name of ['loadPlatformData','loadSchemaStudio','renderStudioFields']){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(owner(name),view.owner(name),name);
       const node=view.tree.body.map(n=>n.declaration??n).find(n=>n.id?.name===name),inside=c=>
         (c.line>node.loc.start.line||c.line===node.loc.start.line&&c.column>=node.loc.start.column)&&
         (c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column);
       for(const c of group.callbacks.filter(inside)){
         const parser=old.callbacks.find(o=>o.reviewed?.category==='generic-json'&&o.name===c.name&&(o.sha256===c.sha256||c.name==='parseTypedValue'));
         expected.push(key({...c,reviewed:parser?.reviewed??{owner:name,category:'generic-interpreter'}}));
       }
     }
     for(const c of old.callbacks)delete c.reviewed;
   }
   if(live&&row.entry==='delegationResults'){
     assert.equal(row.callbacks.length,59);
     const names=['accountIs','accountStep','accountText','accountView','accountView','accountView','accountList','accountList'];
     for(const [i,name] of names.entries()){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(owner(name),prior.owner(name),name);
       const category=i<2?'generic-interpreter':'generic-display';
       expected.push(key({...old.callbacks[i],reviewed:{owner:name,category}}));
     }
   }
   if(paged&&row.entry==='ISSUER'){
     // tests/issuer-review.mjs reviews these. They are the same as before this step.
     const source=moduleReview(reordered||observed
       ?load('account-transport','d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d')
       :issuerParent,path);
     const group=source.rows.find(r=>r.entry===row.entry);
     const before=group.callbacks.filter(c=>['browserConsent','runConsentDialog'].includes(c.reviewed?.owner));
     assert.equal(before.length,12);
     expected.push(...before.map(key));
     for(const [name,category] of [['issuerText','generic-display'],['issuerKeys','generic-crypto'],
       ['browserConsent','generic-storage'],['runConsentDialog','generic-storage']]){
       assert.ok(reviewedOwners(bundle).includes(name));
       const node=tree.body.find(n=>n.id?.name===name);
       const page=name.endsWith('Consent')||name==='runConsentDialog';
       if(page)assert.notEqual(owner(name),source.owner(name));
       const hits=row.callbacks.filter(c=>(!page||c.name==='onupgradeneeded')&&
         (c.line>node.loc.start.line||c.line===node.loc.start.line&&c.column>=node.loc.start.column)&&
         (c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column));
       assert.deepEqual(hits.map(c=>c.name),page?['onupgradeneeded']:[name,'(anonymous)']);
       for(const c of hits)expected.push(key({...c,reviewed:{owner:name,category}}));
     }
     let total=0;
     for(const name of ['issuerClient','issuerForm','issuerUserInfo','finishGrant']){
       assert.ok(reviewedOwners(bundle).includes(name));
       assert.equal(owner(name),source.owner(name),name);
       const node=source.tree.body.find(n=>n.id?.name===name);
       for(const c of group.callbacks){
         if(c.line<node.loc.start.line||c.line===node.loc.start.line&&c.column<node.loc.start.column||
           c.line>node.loc.end.line||c.line===node.loc.end.line&&c.column>=node.loc.end.column)continue;
         assert.ok(!c.reviewed);
         expected.push(key({...c,reviewed:{owner:name,category:name==='finishGrant'?'generic-crypto':'generic-interpreter'}}));total++;
       }
     }
     assert.equal(total,9);
   }
   if(probed&&row.entry==='browserSamples'){
     assert.equal(row.callbacks.length,64);
     // Check each adapter independently of the verifier's object property lookup.
     for(const [i,name,count,category] of [
       [4,'graph',1,'transport'],[6,'read',1,'transport'],[7,'status',1,'transport'],
       [8,'answer',1,'transport'],[9,'reply',2,'transport'],
       [12,'state',1,'interpreter'],[13,'setting',1,'interpreter'],[14,'model',1,'interpreter'],
       [15,'style',2,'host'],[17,'offers',1,'host'],[18,'worker',1,'host'],
       [20,'written',3,'host'],[32,'stored',1,'storage'],
       [26,'attribute',1,'host'],[27,'present',1,'host'],[28,'count',1,'host'],[29,'each',3,'host']
     ]){
       assert.equal(row.callbacks[i].name,name);
       for(const c of row.callbacks.slice(i,i+count))
         expected.push(key({...c,reviewed:{owner:'probeSources.'+name,category:'generic-'+category}}));
     }
     for(const [name,count] of Object.entries({probePick:2,probeFetch:1,probeGraph:1,probePort:4,browserSamples:2,probeProject:2,evaluateBrowserProbe:3})){
       assert.ok(reviewedOwners(bundle).includes(name));
       const node=tree.body.find(n=>n.id?.name===name);
       const callbacks=row.callbacks.filter(c=>
         (c.line>node.loc.start.line||c.line===node.loc.start.line&&c.column>=node.loc.start.column)&&
         (c.line<node.loc.end.line||c.line===node.loc.end.line&&c.column<node.loc.end.column));
       assert.equal(callbacks.length,count,name);
       const category=['probeGraph','probeFetch'].includes(name)?'generic-transport':'generic-interpreter';
       for(const c of callbacks)expected.push(key({...c,reviewed:{owner:name,category}}));
     }
   }
   if(row.entry==='execEffect'){
     // One dispatcher, reviewed in tests/effect-dispatch-review.mjs.
     assert.equal(row.callbacks.length,1);
     assert.ok(reviewedOwners(bundle).includes('execEffect'));
     expected.push(key({...row.callbacks[0],reviewed:{owner:'execEffect',category:'generic-interpreter'}}));
   }
   for(const c of old.callbacks){
     if(!c.reviewed||excluded.includes(c.reviewed.owner))continue;
     if(paged&&['browserConsent','runConsentDialog'].includes(c.reviewed.owner))continue;
     const name=c.reviewed.owner;
     assert.equal(owner(name),(rebased.includes(name)?moduleReview(parentImage,path):prior).owner(name),name);
     if(rebased.includes(name))assert.notEqual(owner(name),prior.owner(name),name);
     expected.push(key(c));
   }
   for(const [index,c] of row.callbacks.entries()){
     if(!c.reviewed)continue;
     if(renewed.includes(c.reviewed.owner)){assert.equal(row.entry,'requireMatch');renewedSites++}
     else{actual.push(key(c));assert.ok(dispatched(row,c)||composition(row,c)||!excluded.includes(c.reviewed.owner))}
     if(path===edge&&!dispatched(row,c)&&['renderPublisherView','renderBootstrapAnchorHtml'].includes(c.reviewed.owner))continue;
     if(!paged&&['browserConsent','runConsentDialog'].includes(c.reviewed.owner))continue;
     sites.push([row.entry,index]);
     delete c.reviewed;
   }
 }
 assert.deepEqual(actual.sort(),expected.sort(),path);
 const browserSites=joinedReader?412:observed?391:reordered?378:hasTransport?357:paged?356:probed?243:live?184:browsed?141:ruled?132:126;
 const workerSites=paged?125:answered?70:ruled?72:58;
 assert.equal(sites.length,path===edge?workerSites:browserSites);
 const check=primitiveReviewSnapshot(bundle);
 const fixed=structuredClone(bare);
 check(path,fixed,tree);
 assert.deepEqual(fixed,rows);
 const again=structuredClone(bare);
 reviewPrimitiveSites(bundle,path,again,tree);
 assert.deepEqual(again,rows);
 if(path===edge){
   const reviewed=list=>list.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(key));
   assert.deepEqual(reviewed(edgeCallbackInventory(bundle).rows),reviewed(rows));
 }
 // Relocating a callback while preserving its bytes invalidates the review.
 for(const [entry,index] of sites){
   if((observed&&entry==='recordAccountAction')||['browserSamples','renderHome','APP_STREAM_TYPES','renderBrowserSurface'].includes(entry)){
     const changed=structuredClone(bare);
     changed.find(row=>row.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),new RegExp('Unreviewed host helper '+entry));
   }
   if(paged&&entry==='ISSUER'&&['issuerText','issuerKeys','browserConsent','runConsentDialog'].includes(
     rows.find(r=>r.entry===entry).callbacks[index].reviewed.owner)){
     const changed=structuredClone(bare);
     changed.find(r=>r.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),/Unreviewed host helper ISSUER/);
   }
   if(ruled&&entry==='serveGraphPreview'){
     const changed=structuredClone(bare);
     changed.find(row=>row.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),/Unreviewed host helper serveGraphPreview/);
   }
   if(paged&&['runKernelRequest','renderBootstrapAnchorHtml','INTEROP','ISSUER','runCrossOsUserInteropCheck','roleLabel'].includes(entry)&&dispatched({entry},rows.find(r=>r.entry===entry).callbacks[index])){
     const changed=structuredClone(bare);
     changed.find(row=>row.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),new RegExp('Unreviewed host helper '+entry));
   }
   if(entry==='delegationResults'){
     const changed=structuredClone(bare);
     changed.find(row=>row.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),/Unreviewed host helper delegationResults/);
   }
   if(entry==='ensureLocalCustodyKey'){
     const changed=structuredClone(bare);
     changed.find(row=>row.entry===entry).callbacks[index].sha256='0'.repeat(64);
     assert.throws(()=>check(path,changed,tree),dispatched({entry},rows.find(r=>r.entry===entry).callbacks[index])?/Unreviewed host helper ensureLocalCustodyKey/:/Changed signing adapter inventory/);
   }
   const moved=structuredClone(bare);
   moved.find(row=>row.entry===entry).callbacks[index].line=0;
   assert.throws(()=>check(path,moved,tree),assert.AssertionError,entry);
 }
 console.log(path,sites.length,'verified and the same number of moved sites refused');
}
// A field becoming editable by mistake must fail the independent verifier,
// even if the generated worker and its source are changed in concert.
const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const model=runtime.releaseSelection;
assert.equal(model.refreshSeconds,300);
const project=releaseSelection=>releaseModelPart({...runtime,releaseSelection});
for(const refreshSeconds of [60,120,300])project({...model,refreshSeconds});
for(const refreshSeconds of [59,301,'120',null,60.5])
 assert.throws(()=>project({...model,refreshSeconds}),/Release refresh out of range/);
let refused=0;
function checkFields(value,path=[]){
 if(value!==null&&typeof value==='object'){
   for(const [name,child] of Object.entries(value))checkFields(child,[...path,name]);
   return;
 }
 if(path.join('.')==='refreshSeconds')return;
 const changed=structuredClone(model);
 const target=path.slice(0,-1).reduce((parent,key)=>parent[key],changed);
 target[path.at(-1)]=typeof value==='boolean'?!value:typeof value==='number'?value+1:value===null?0:value+'!';
 assert.throws(()=>project(changed),/Unreviewed release rules/,path.join('.'));
 refused++;
}
checkFields(model);
console.log(refused,'fixed release fields refused substitutions');
const counts=decisions.counts;
assert.equal(counts.modelTargetCallbacks+counts.genericCallbacks,composed.callbacks.totals.libraryAndMixed);
assert.equal(decisions.generic.find(r=>r.entry==='openCustodyDb').library,26);
const outstanding=entry=>decisions.modelTargets.find(r=>r.entry===entry).library;
assert.equal(outstanding('PRIVATE_DIRECTORY'),0);
assert.equal(outstanding('execEffect'),0);
assert.equal(outstanding('rebuildWorkspace'),57);
assert.equal(outstanding('ensureLocalCustodyKey'),paged?40:live?66:70);
assert.equal(outstanding('requireMatch'),0);
if(live)assert.equal(outstanding('loadPlatformData'),0);
console.log('Nonempty groups',decisions.modelTargets.filter(r=>r.library+r.mixed>0).length);
assert.equal(outstanding('rekorPostJson'),0);
assert.equal(outstanding('DELEGATION_LEDGER_SUFFIX'),0);
assert.equal(renewedSites,14);
console.log(counts);
