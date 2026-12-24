import {verifyRecoveryPolicy} from './recovery-policy.mjs';
import {sharedEditorImages} from './proposal-decisions.mjs';
import {reviewedAs} from './unused-data.mjs';
import {expandPlans,verifyCompilerParts} from './compiler-parts.mjs';
import {verifyPlatformView} from './platform-view.mjs';
import {verifyBrowserChecks} from './browser-checks.mjs';
import {verifyProgressBrowser} from './progress-browser.mjs';
import {handlePart,verifyHandleBrowser} from './handle-browser.mjs';
import {identityPart,verifyIdentityBrowser} from './identity-browser.mjs';
import {successorInventory} from './served-successor.mjs';
import {accountControlPart,matchAccountHelpers} from './account-control.mjs';
import {editorStep,workspaceEditorPart,matchEditorHelpers} from './workspace-editor.mjs';
import {browsingPart,matchBrowsingHelpers} from './browsing.mjs';
import {probesPart,matchProbeHelpers} from './browser-probes.mjs';
import {readbackPart,matchReadbackHelpers} from './journey-readback.mjs';
import {accountSetupPart,matchSetupHelpers} from './account-setup.mjs';
import {interactionRulesPart,matchInteractionHelpers} from './interaction-rules.mjs';
import {verifyAuthorityHosts} from './authority-hosts.mjs';
import {verifyEdgeConsumer} from './release-selection.mjs';
import {opening,matchReleaseHelpers} from './release-selection.mjs';
import {reviewedEditorTransaction,reviewedRegistration,reviewedProbeImage,reviewedRuleImages,reviewedSuccessorImages,reviewPrimitiveSites,reviewHostSites,decisionRows} from './host-sites.mjs';
import {signingParts,reviewSigningHelpers} from './draft-signing.mjs';
import {surfaceParts,reviewSurfaceHelpers} from './surface-bindings.mjs';
import {handoffPart,matchHandoffHelpers} from './handoff-review.mjs';
import {matchSigningHelpers,signingJourneyPart} from './signing-journey.mjs';
import {accountProfilePart} from './account-profile.mjs';
// Versioned development runtime interface and callback inventory for a bundle.
// This is deliberately independent of any claim that the publisher has admitted
// the distribution. It records the exact interface bytes and the remaining
// non-model JavaScript functions for review under ADR 0057.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from './canonical.mjs';
import {reviewAdapters} from './adapters.mjs';
import {sections} from './driver-ports.mjs';
import {manifestProgram} from './manifest-rules.mjs';
import {emittedBoundary} from './emitted-boundary.mjs';
import {boundary,groups} from './runtime-boundary.mjs';
import {assemblerSha256} from './portable-assembler.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const readDoc=(bundle,path)=>JSON.parse(bundle.assets['/artifacts/'+path+'.json'].bodyText);
const isFunction=node=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type);

export const runtimeInterfaceType='prism.runtime.interface.v1';
export const runtimeInventoryType='prism.runtime.decision-inventory.v1';
export const adrReference='uor://uor/adrs/adr-0057-pure-kappa-total-stack-and-oauth-cimd-closure';

// Responsibility-level review decisions. Every entry is still reported with
// its measured function counts; entries marked modelTarget carry application
// decisions that must move out of inherited JavaScript into editable models.
const classifications={
 '/manager-app.js':{
  cfgEl:{category:'generic-host',moveTo:null,note:'reads the served model configuration document'},
  UOR_TE:{category:'generic-host',moveTo:null,note:'UTF-8 and digest encoding primitives'},
  el:{category:'generic-display',moveTo:null,note:'DOM and byte accessor helpers'},
  openCustodyDb:{category:'generic-storage',moveTo:null,note:'browser custody database adapter'},
  ROLES:{category:'model-target',moveTo:'profile and delegation models (#10, #13, #14)',note:'local profile and preference policy'},
  buildBearer:{category:'generic-crypto',moveTo:null,note:'bearer statement assembly'},
  mcpCall:{category:'generic-transport',moveTo:null,note:'JSON-RPC transport'},
  pushNotification:{category:'generic-display',moveTo:null,note:'notification rendering'},
  renderHome:{category:'model-target',moveTo:'home and workspace view model (#2)',note:'home screen view and state selection'},
  APP_STREAM_TYPES:{category:'model-target',moveTo:'media and discovery models (#2, #3)',note:'media and discovery policy constants'},
  renderBrowserSurface:{category:'model-target',moveTo:'application render and receipt models (#2, #23)',note:'application surface selection and rendering'},
  ensureLocalCustodyKey:{category:'model-target',moveTo:'release and account statement models (#4, #10)',note:'release, namespace and signature workflow decisions'},
  loadPlatformData:{category:'model-target',moveTo:'platform discovery and schema models (#2, #5)',note:'platform discovery and schema editor decisions'},
  rebuildWorkspace:{category:'model-target',moveTo:'compiler authoring models (#5, #6)',note:'workspace edit compilation entry point'},
  requireMatch:{category:'model-target',moveTo:'release handoff models (#4, #29, #30)',note:'staging and handoff acceptance checks'},
  runCrossOsUserInteropCheck:{category:'model-target',moveTo:'identity projection models (#21)',note:'cross-OS identity projection decisions'},
  delegationResults:{category:'model-target',moveTo:'delegation and membership models (#13, #14)',note:'delegated account and grant results'},
  measureContrast:{category:'generic-display',moveTo:null,note:'contrast diagnostic measurement'},
  localPasskey:{category:'generic-crypto',moveTo:'passkey ceremony contract (#12)',note:'passkey operations'},
  recordAccountAction:{category:'model-target',moveTo:'journey observation models (#27)',note:'journey observation and handoff recording'},
  browserSamples:{category:'model-target',moveTo:'Testnet result models (#26)',note:'browser probes and Testnet fixtures'},
  roleLabel:{category:'model-target',moveTo:'interaction and row-action models (#2, #24)',note:'interaction routing and row action labels'},
  verifyEmissionBeforeRender:{category:'model-target',moveTo:'emission and flow models (#24, #26)',note:'surface emission and flow verification'}
 },
 '/artifacts/edge-translator-shim.js':{
  IPNS_FALLBACK:{category:'generic-host',moveTo:null,note:'edge configuration constants'},
  cancelBody:{category:'generic-transport',moveTo:null,note:'network timeout body'},
  B3_IV:{category:'generic-crypto',moveTo:null,note:'encoding and integrity constants'},
  parseWasmPortable:{category:'generic-host',moveTo:null,note:'portable Wasm interpreter host'},
  queryDohTxt:{category:'generic-transport',moveTo:null,note:'DNS, IPNS and content retrieval'},
  compileKernel:{category:'generic-host',moveTo:'engine selection policy (#1, #6)',note:'engine selection'},
  rekorPostJson:{category:'model-target',moveTo:'ledger verification models (#4, #29)',note:'ledger and bundle verification decisions'},
  DELEGATION_LEDGER_SUFFIX:{category:'model-target',moveTo:'release selection models (#4, #30)',note:'release selection and retrieval'},
  createHostEnv:{category:'generic-host',moveTo:null,note:'host import bindings'},
  PRIVATE_DIRECTORY:{category:'model-target',moveTo:'publisher directory and grant models (#9, #14)',note:'publisher directory and grants'},
  ISSUER:{category:'model-target',moveTo:'issuer and consent models (#9, #12)',note:'identity provider and consent decisions'},
  signDraftContent:{category:'model-target',moveTo:'release statement models (#4, #29)',note:'private draft signing decisions'},
  INTEROP:{category:'model-target',moveTo:'identity projection models (#21)',note:'identity projections'},
  execEffect:{category:'model-target',moveTo:'edge effect dispatch models (#3, #24)',note:'effect dispatch'},
  serveGraphPreview:{category:'model-target',moveTo:'graph, machine and flow models (#2, #16)',note:'graph, machine and flow execution'},
  runKernelRequest:{category:'model-target',moveTo:'edge request and response models (#3)',note:'kernel request handling'},
  renderBootstrapAnchorHtml:{category:'model-target',moveTo:'bootstrap render model (#2)',note:'bootstrap rendering'}
 }
};

const effectMatchers=[
 ['dom',/\bdocument\./g],
 ['window-navigator',/\b(window|navigator)\./g],
 ['local-storage',/\blocalStorage\./g],
 ['indexed-db',/\b(indexedDB|openCustodyDb)\b/g],
 ['cache-storage',/\bcaches\./g],
 ['fetch',/\bfetch\(/g],
 ['webcrypto',/\bcrypto\.subtle\./g],
 ['webassembly',/\bWebAssembly\./g],
 ['worker',/\bnew Worker\b/g],
 ['event-stream',/\bEventSource\b/g],
 ['timers',/\b(setTimeout|setInterval|requestAnimationFrame)\b/g],
 ['history-hash-routing',/\b(location\.hash|history\.)\b/g],
 ['clipboard',/\bnavigator\.clipboard\b/g]
];

function functionName(node,parent){
 if(node.id?.name)return node.id.name;
 if(parent?.type==='VariableDeclarator'&&parent.id?.name)return parent.id.name;
 if(parent?.type==='Property')return String(parent.key?.name??parent.key?.value??'(anonymous)');
 if(parent?.type==='AssignmentExpression')return String(parent.left?.property?.name??parent.left?.name??'(anonymous)');
 return '(anonymous)';
}

function modelRanges(bundle,path){
 const doc=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const lib=doc('prism-runtime-library'),source=doc('prism-workspace-source');
 const parts=sections(source,lib.drivers);
 if(path==='/manager-app.js')
   return [parts.stateWrites,parts.eventInputs,parts.rowEffects,parts.browserBindings+manifestProgram(source),...surfaceParts(source,lib.drivers),...handoffPart(source,lib.drivers),...identityPart(source,lib.drivers),...handlePart(source,lib.drivers),...signingJourneyPart(source,lib.drivers),...accountProfilePart(source,lib.drivers),...accountControlPart(source,lib.drivers),...workspaceEditorPart(source,lib.drivers),...interactionRulesPart(source,lib.drivers),...accountSetupPart(source,lib.drivers),...browsingPart(source,lib.drivers),...probesPart(source,lib.drivers),...readbackPart(source,lib.drivers)]
     .map(piece=>{const start=piece&&bundle.assets[path].bodyText.indexOf(piece);assert.ok(start>=0);return [start,start+piece.length]});
 const startHost=bundle.assets[path].bodyText.indexOf(parts.host);
 const hostParts=[parts.host];
 return [parts.host,parts.issuerBindings,...signingParts(source.runtime,lib.drivers)].map(piece=>{const start=bundle.assets[path].bodyText.indexOf(piece);assert.ok(start>=0);return [start,start+piece.length]});
}

function walkFunctions(node,parent,visit){
 if(!node||typeof node!=='object')return;
 if(isFunction(node))visit(node,parent);
 for(const child of Object.values(node)){
   if(Array.isArray(child)){for(const item of child)if(item?.type)walkFunctions(item,node,visit)}
   else if(child?.type)walkFunctions(child,node,visit);
 }
}

export function classifyCallbacks(bundle){
 const bnd=boundary(bundle);
 const modules=[];
 let totalFunctions=0,library=0,mixed=0,model=0;
 for(const [path,markers] of Object.entries(groups)){
   const text=bundle.assets[path].bodyText;
   const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   if(path==='/artifacts/edge-translator-shim.js'){
     verifyAuthorityHosts(bundle,tree,text);
     verifyRecoveryPolicy(readDoc(bundle,'prism-workspace-source').runtime,tree,text);
   }
   let custodyCommit=false;
   if(path==='/manager-app.js'){
     const source=readDoc(bundle,'prism-workspace-source');
     verifyCompilerParts(source,readDoc(bundle,'prism-runtime-library'));
     verifyIdentityBrowser(tree,text,source.runtime.interop);
     custodyCommit=verifyHandleBrowser(tree,text);
     verifyProgressBrowser(source,tree,text);
     verifyBrowserChecks(bundle,source,tree,text);
     verifyPlatformView(bundle,source,tree,text);
   }
   const handoff=path==='/manager-app.js'?readDoc(bundle,'prism-workspace-source').runtime.handoffReview:null;
   const projected=Boolean(handoff?.successor);
   const policy=path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').graph?.authoring?.releasePolicy;
   const inventory=path==='/manager-app.js'&&successorInventory(tree,text,projected,Boolean(handoff?.steps?.commit),
     Boolean(policy?.version),Boolean(policy?.review),Boolean(policy?.decision),Boolean(policy?.decision)&&sharedEditorImages.includes(sha(JSON.stringify(bundle))));
   const served=Boolean(inventory);
   if(projected)assert.ok(served,'Missing successor consumer');
   const ranges=modelRanges(bundle,path);
   const inModel=node=>ranges.some(([a,b])=>node.start>=a&&node.end<=b);
   const overlapsModel=node=>ranges.some(([a,b])=>node.start<b&&node.end>a);
   const starts=markers.map(([entry])=>opening(bundle,entry));
   const rows=[];
   let current=null,index=0;
   for(const statement of tree.body){
     const root=statement.declaration??statement;
     const key=root.id?.name??root.declarations?.[0]?.id?.name;
     if(key&&key===starts[index]){
       const [entry,role]=markers[index];
       const classification=classifications[path]?.[entry];
       assert.ok(classification,'Unclassified module entry '+path+' '+entry);
       current={entry,role,line:statement.loc.start.line,classification,library:0,mixed:0,model:0,callbacks:[]};
       rows.push(current);
       index++;
     }
     if(!current)continue;
     const row=current;
     walkFunctions(statement,null,(node,parent)=>{
       const name=functionName(node,parent);
       const inside=inModel(node),overlap=overlapsModel(node);
       const kind=inside?'model':overlap?'mixed':'library';
       if(name==='wireEvents'||inside){row.model++;return;}
       if(kind==='mixed')row.mixed++;else row.library++;
       row.callbacks.push({name,kind,line:node.loc.start.line,column:node.loc.start.column,
         bytes:Buffer.byteLength(text.slice(node.start,node.end)),sha256:sha(text.slice(node.start,node.end))});
     });
   }
   assert.equal(index,markers.length,path);
   // Independent replay in tests/custody-commit.mjs covers the five
   // IndexedDB adapters only, on the measured images. The writers
   // and selection logic stay in their application groups.
   if(custodyCommit&&![reviewedEditorTransaction,reviewedRegistration,reviewedProbeImage,...reviewedRuleImages,...reviewedSuccessorImages,
     'cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e'
   ].includes(reviewedAs(sha(JSON.stringify(bundle)))))rows.find(r=>r.entry==='openCustodyDb').classification={
     category:'model-target',moveTo:'account key storage (#10)',note:'atomic vault storage pending independent review'
   };
   if(path==='/manager-app.js'&&rows.at(-1).entry==='verifyEmissionBeforeRender'&&
      JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText).configuration.surfaceClient?.bindings){
     const row=rows.at(-1);
     row.classification=reviewSurfaceHelpers(row,text,tree);
   }
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.handoffReview)matchHandoffHelpers(rows.find(row=>row.entry==='requireMatch'),bundle,served);
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.accountControl)matchAccountHelpers(rows.find(row=>row.entry==='delegationResults'),tree,readDoc(bundle,'prism-workspace-source').runtime.accountControl);
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.workspaceEditor)matchEditorHelpers(rows.find(row=>row.entry==='rebuildWorkspace'),tree,readDoc(bundle,'prism-workspace-source').runtime.workspaceEditor.later?5:readDoc(bundle,'prism-workspace-source').runtime.accountSetup?.flows?4:readDoc(bundle,'prism-workspace-source').runtime.signingJourney?.flows?3:editorStep(readDoc(bundle,'prism-workspace-source').runtime.workspaceEditor));
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.accountSetup)matchSetupHelpers(tree,text);
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.browsing){
     const {browsing,services}=readDoc(bundle,'prism-workspace-source').runtime;
     matchBrowsingHelpers(tree,text,browsing,services['compiler.driverModule']);
   }
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.browserProbes)matchProbeHelpers(tree,text);
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.journeyReadback)matchReadbackHelpers(tree,text,readDoc(bundle,'prism-workspace-source').runtime.journeyReadback);
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.interactionRules){
     const {interactionRules,services}=readDoc(bundle,'prism-workspace-source').runtime;
     matchInteractionHelpers(rows.find(row=>row.entry==='roleLabel'),interactionRules,services['compiler.driverModule']);
   }
   if(path==='/manager-app.js'&&readDoc(bundle,'prism-workspace-source').runtime.signingJourney)matchSigningHelpers(rows.find(row=>row.entry==='ensureLocalCustodyKey'),tree,served,inventory.variant,sha(JSON.stringify(bundle)),Boolean(readDoc(bundle,'prism-workspace-source').runtime.signingJourney.flows));
   if(path==='/artifacts/edge-translator-shim.js'&&readDoc(bundle,'prism-workspace-source').runtime.draftSigning){reviewSigningHelpers(rows,tree);reviewHostSites(rows,tree,readDoc(bundle,'prism-workspace-source').runtime.edgeDisplay,readDoc(bundle,'prism-workspace-source').runtime.issuer);}
   if(path==='/artifacts/edge-translator-shim.js'&&readDoc(bundle,'prism-workspace-source').runtime.releaseSelection)matchReleaseHelpers(rows,tree,readDoc(bundle,'prism-workspace-source').runtime);
   if(path==='/artifacts/edge-translator-shim.js')verifyEdgeConsumer(readDoc(bundle,'prism-workspace-source').runtime,rows,tree,text);
   reviewPrimitiveSites(bundle,path,rows,tree);
   for(const [rowIndex,row] of rows.entries()){
     const expected=bnd.modules.find(m=>m.path===path).rows[rowIndex];
     assert.equal(row.library,expected.library,path+' '+row.entry+' library callbacks');
     assert.equal(row.mixed,expected.mixed,path+' '+row.entry+' mixed callbacks');
   }
   modules.push({path,sha256:sha(text),rows});
   totalFunctions+=rows.reduce((n,r)=>n+r.library+r.mixed,0);
   library+=rows.reduce((n,r)=>n+r.library,0);
   mixed+=rows.reduce((n,r)=>n+r.mixed,0);
   model+=rows.reduce((n,r)=>n+r.model,0);
 }
 return {type:runtimeInventoryType,modules,totals:{libraryAndMixed:library+mixed,library,mixed,modelDerived:model,reported:totalFunctions}};
}

function reachableServices(bundle,roots){
 const source=readDoc(bundle,'prism-workspace-source');
 const lib=readDoc(bundle,'prism-runtime-library');
 const rules=source.runtime.services,names=new Set(Object.keys(rules));
 const fnByName=new Map(lib.kernel.functions.flatMap((f,i)=>f.service?[[f.service,{...f,slot:i}]]:[]));
 const closure=[];
 for(const root of roots){
   const seen=new Set([root]),queue=[root];
   while(queue.length){
     const name=queue.pop(),fn=fnByName.get(name);
     const edges=new Set(fn?.dependencies??[]);
     const text=JSON.stringify(rules[name]??null);
     for(const match of text.matchAll(/compiler\.[A-Za-z0-9_]+/g))if(names.has(match[0]))edges.add(match[0]);
     for(const edge of edges)if(!seen.has(edge)){seen.add(edge);queue.push(edge)}
   }
   const reachable=[...seen].filter(name=>fnByName.has(name)).sort();
   closure.push({root,count:reachable.length,services:reachable.map(name=>{
     const fn=fnByName.get(name);
     return {service:name,slot:fn.slot,derive:fn.derive??null,action:fn.action??null,dependencies:fn.dependencies??[]};
   })});
 }
 return closure;
}

export function runtimeInterface(bundle){
 const bnd=emittedBoundary(bundle);
 const lib=readDoc(bundle,'prism-runtime-library');
 const source=readDoc(bundle,'prism-workspace-source');
 const caps=JSON.parse(bundle.assets['/artifacts/runtime-capabilities.json'].bodyText);
 const k=lib.kernel;
 const catalog=source.runtime.services['compiler.intrinsicCatalog'];
 const actions=catalog.actions?.actions??{};
 const interpreterSlot=k.functions.findIndex(f=>f.service==='compiler.expandPlan');
 assert.ok(interpreterSlot>=0,'Missing frozen interpreter compiler.expandPlan');
 const interpreterAction=actions.expandPlan;
 assert.ok(interpreterAction?.sealed,'Interpreter action is not sealed');
 const interpreterFn=k.functions[interpreterSlot];
 // Named parts are compared as they read when written out.
 const written=body=>body&&expandPlans(body,interpreterAction.terms??{});
 const tags=new Set();
 (function visit(node){
   if(Array.isArray(node)){
     if(typeof node[0]==='string')tags.add(node[0]);
     for(const child of node.slice(1))visit(child);
   }else if(node&&typeof node==='object')for(const child of Object.values(node))visit(child);
 })(written(interpreterAction.body));
 const interpreter={
   service:'compiler.expandPlan',action:'expandPlan',slot:interpreterSlot,
   type:interpreterFn.type,kinds:interpreterAction.kinds,sealed:true,
   dictionaryEntries:Object.keys(interpreterAction.dictionary??{}).length,
   locals:interpreterAction.locals??[],vocabulary:[...tags].sort(),
   bodySha256:sha(canonical(written(interpreterAction.body))),
   layout:interpreterFn.layouts?.[0]??null,
   passthrough:false,closedVocabulary:true
 };
 const sealed=[];
 for(const [tag,action] of Object.entries(actions)){
   if(!action.sealed)continue;
   const service=action.service??'compiler.'+tag;
   let slot=k.functions.findIndex(f=>f.service===service);
   if(slot<0)slot=k.functions.findIndex(f=>f.action===tag);
   const fn=slot>=0?k.functions[slot]:null;
   sealed.push({tag,service:service,kinds:action.kinds??fn?.kinds??null,slot:slot>=0?slot:null,
     type:fn?.type??null,action:fn?.action??tag,sealed:true,
     bodySha256:sha(canonical(written(action.body)??action.exact??null)),
     layout:fn?.layouts?.[0]??null});
 }
 sealed.sort((a,b)=>String(a.service).localeCompare(String(b.service)));
 const sealedServices=new Set(sealed.map(s=>s.service));
 const writer=sealed.filter(s=>s.service!=='compiler.expandPlan'&&s.service!=='workspace.apply');
 const data=k.data.map(([offset,raw])=>{const bytes=Buffer.from(raw,'latin1');return {offset,bytes:bytes.length,sha256:sha(bytes)}});
 const cells=k.contextCells;
 const cellTypes={};
 for(const [type] of Object.values(cells))cellTypes[type]=(cellTypes[type]??0)+1;
 const memory={
   ...bnd.layout,
   cellCount:Object.keys(cells).length,cellTypeCounts:cellTypes,
   contextCellsSha256:sha(canonical(cells)),
   template:{pages:k.pages,globals:k.globals,dataSegments:data,dataSha256:sha(canonical(k.data)),
     interfaceSha256:bnd.templateInterfaceSha256}
 };
 const effectSummary={};
 for(const [path] of Object.entries(groups)){
   const text=bundle.assets[path].bodyText;
   effectSummary[path]=Object.fromEntries(effectMatchers.map(([name,pattern])=>[name,(text.match(pattern)??[]).length]));
 }
 const driverEffects={
   allowed:effectMatchers.map(([name])=>name),
   byModule:effectSummary,
   scope:'Fixed host drivers may read DOM/config, use browser storage/caches, fetch according to the served policy, sign with WebCrypto, run the frozen Wasm assembler and render displays. Kernel imports must remain pure and must not perform network, storage or time effects other than the declared now_sec import.'
 };
 const abi=bnd.abi;
 const accepted=[
   {kind:'interpreter',id:interpreter.service,slot:interpreter.slot,kinds:interpreter.kinds,sealed:true,bodySha256:interpreter.bodySha256,layout:interpreter.layout},
   ...sealed.filter(row=>row.service!=='compiler.expandPlan').map(row=>({kind:'sealed-action',id:row.service,tag:row.tag,kinds:row.kinds,slot:row.slot,sealed:true,bodySha256:row.bodySha256,layout:row.layout})),
   {kind:'assembly-helper',id:'compiler.componentWat',profile:'wasi:cli/run@0.2.0',source:'verifier/component-wat.mjs'},
   {kind:'independent-assembler',id:'wasm-tools@1.258.0',target:'wasm32-wasip1',sha256:assemblerSha256},
   {kind:'host-interface',id:'uor_host',imports:abi.imports.length,exports:abi.exports.length,interfaceSha256:bnd.interfaceSha256}
 ];
 const interfaceDoc={
   type:runtimeInterfaceType,version:'1.0.0',adrReference,
   adrSummary:{rule:'ADR 0057 requires total-stack closure and frozen-evaluator asset synthesis. It does not enumerate these implementation pins.',
     recordKappa:'blake3:7f45efb013922a965a1274015c836c44e43f608d4b9c0724e9a65d72f5210eda'},
   publisherApproval:'unconfirmed',
   interfaceSha256:bnd.interfaceSha256,
   interpreter,writer,sealedActions:sealed,memory,
   imports:abi.imports.map((row,index)=>({index,module:row.module,name:row.name,signature:row.signature})),
   exports:abi.exports.map((row,index)=>({index,name:row.name,...('memoryPages' in row?{kind:'memory',pages:row.memoryPages}:{kind:'function',signature:row.signature})})),
   driverEffects,
   proposedImplementations:accepted,
   outsideProposedBoundary:{
     javascriptLibraryOrMixedFunctions:bnd.libraryOrMixed,
     nonSealedActions:Object.entries(actions).filter(([,a])=>!a.sealed).map(([tag,a])=>a.service??'compiler.'+tag).sort(),
     inheritedWasmFunctions:bnd.inherited.map(row=>({slot:row.slot,sha256:row.sha256})),
     note:'These JavaScript callbacks and non-sealed model rules are outside the proposed frozen interpreter; application decisions among them remain migration targets.'
   },
   publisherDeclaration:{
     inPrismRuntimeComplete:caps.inPrismRuntimeComplete===true,
     graphicalAuthoringOnly:caps.graphicalAuthoringOnly===true,
     ruleEvaluatorVersion:caps.ruleEvaluatorVersion??null,
     adrReference:caps.adrReference??null,
     claim:'Development specification only; no publisher admission is asserted.'
   }
 };
 return {interfaceSha256:bnd.interfaceSha256,interface:interfaceDoc,boundary:bnd,
   generated:bnd.generated,inherited:bnd.inherited.length,sealedServices:[...sealedServices].sort()};
}

export function runtimeReview(bundle){
 const iface=runtimeInterface(bundle);
 const callbacks=classifyCallbacks(bundle);
 const closure=reachableServices(bundle,['compiler.programStep','compiler.emitAction','compiler.publish']);
 const targetRows=callbacks.modules.flatMap(module=>decisionRows(module.rows).filter(row=>row.classification.category==='model-target')
   .map(row=>({path:module.path,entry:row.entry,role:row.role,library:row.library,mixed:row.mixed,moveTo:row.classification.moveTo,note:row.classification.note})));
 const genericRows=callbacks.modules.flatMap(module=>decisionRows(module.rows).filter(row=>row.classification.category!=='model-target')
   .map(row=>({path:module.path,entry:row.entry,role:row.role,library:row.library,mixed:row.mixed,category:row.classification.category})));
 const reachableInherited=iface.boundary.inherited.filter(row=>closure.some(entry=>entry.services.some(service=>service.slot===row.slot)));
 return {
   type:'prism.runtime.review.v1',
   bundleSha256:sha(JSON.stringify(bundle)),
   kernelSha256:sha(Buffer.from(bundle.wasmBase64,'base64')),
   interfaceSha256:iface.interfaceSha256,
   interface:iface.interface,
   boundary:iface.boundary,
   callbacks,
   closure,
   reachableInherited,
   decisions:{modelTargets:targetRows,generic:genericRows,
     counts:{modelTargets:targetRows.length,generic:genericRows.length,
       modelTargetCallbacks:targetRows.reduce((n,r)=>n+r.library+r.mixed,0),
       genericCallbacks:genericRows.reduce((n,r)=>n+r.library+r.mixed,0)}}
 };
}
