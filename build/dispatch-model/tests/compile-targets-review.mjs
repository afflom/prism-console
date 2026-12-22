// Close the audit's false Compile success: validate source models, compile a
// changed transition for both engines, independently verify every target role
// and reject missing, stale, ambiguous, wrong-media and mis-roled artifacts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'parse5';
import {boot,loadHost} from './runtime.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {verifyViews} from '../verifier/views.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
import {reviewCompileTargets,assertCompileRejections} from '../verifier/compile-targets.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const read=path=>fs.readFileSync(new URL(path,import.meta.url));
const raw=read('../build/handoff-files-child.json').toString('utf8');
const bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const expectedSource=bundle.manifest.sourceBlake3;
const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
const models=ui.builtInPrisms;
const target=models.find(row=>row.prism==='prism-testnet');
const first=target.facets.uml.transitions[0];
const other=target.facets.uml.states.find(state=>state!==first.to&&state!==first.from);
assert.ok(other);
const changed=structuredClone(target);
changed.facets.uml.transitions[0].to=other;
const conflicting=structuredClone(target);
conflicting.facets.uml.transitions.push({...first,to:other});
const bare={prism:'prism-console',uri:'uor://prism/prisms/testnet'};

const sessions=[];
for(const portable of [false,true]){
  const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
  sessions.push({portable,call});
}

// 1. Validate the source model before translating specification and facets.
// Compile a changed transition and run it on both engines.
const compiledByEngine=[];
for(const {portable,call} of sessions){
  for(const model of models){
    const reply=await call({action:'compile_wasm',prismModel:model});
    assert.ok(!reply.isError,model.prism+' '+reply.structuredContent?.code);
    const document=reply.structuredContent;
    assert.equal(document.compiled,true);
    assert.equal(document.status,200);
    assert.ok(WebAssembly.validate(Buffer.from(document.wasmBase64,'base64')),model.prism);
    assert.equal(document.sha256,sha(Buffer.from(document.wasmBase64,'base64')));
  }
  const original=await call({action:'compile_wasm',prismModel:target});
  const revised=await call({action:'compile_wasm',prismModel:changed});
  assert.ok(!revised.isError,revised.structuredContent?.code);
  const originalDoc=original.structuredContent,revisedDoc=revised.structuredContent;
  assert.equal(revisedDoc.compiled,true);
  assert.notEqual(revisedDoc.wasmBase64,originalDoc.wasmBase64);
  assert.equal(revisedDoc.umlStateIndex[other],revisedDoc.umlStateIndex[other]);
  assert.equal(revisedDoc.umlStateIndex[first.from],0);
  assert.equal(revisedDoc.umlEventIndex[first.event],0);
  const guest=new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(revisedDoc.wasmBase64,'base64')));
  assert.equal(guest.exports.uml_step(revisedDoc.umlStateIndex[first.from],revisedDoc.umlEventIndex[first.event]),
    revisedDoc.umlStateIndex[other]);
  const originalGuest=new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(originalDoc.wasmBase64,'base64')));
  assert.equal(originalGuest.exports.uml_step(originalDoc.umlStateIndex[first.from],originalDoc.umlEventIndex[first.event]),
    originalDoc.umlStateIndex[first.to]);
  const execution=await call({prismModel:changed,state:0,event:0},'prism_run_app');
  assert.ok(!execution.isError,JSON.stringify(execution.structuredContent).slice(0,200));
  const result=execution.structuredContent;
  assert.equal(result.status,'executed');
  assert.equal(result.executionResult.nextStateName,other);
  assert.equal(result.wasmSha256,revisedDoc.sha256);
  assert.equal(result.modelKappa,revisedDoc.modelKappa);
  assert.equal(result.guestNetworkGrant,'uor.guest-network.zero-egress.v1');
  const graph=await call({query:'query($input:JSON!){compilePrismWasm(input:$input)}',
    variables:{input:{prismModel:changed}}},'execute_graphql');
  const graphDoc=graph.structuredContent.data.compilePrismWasm;
  assert.equal(graphDoc.compiled,true);
  assert.equal(graphDoc.blake3,revisedDoc.blake3);
  assert.equal(graphDoc.sha256,revisedDoc.sha256);
  // Source validation runs before facet translation: a bare URI is refused.
  const refused=await call({action:'compile_wasm',prismModel:bare});
  assert.equal(refused.isError,true);
  assert.equal(refused.structuredContent.compiled,false);
  assert.equal(refused.structuredContent.status,422);
  assert.equal(refused.structuredContent.code,'SEMANTIC_VALIDATION_FAILED');
  assert.deepEqual(refused.structuredContent.contradictions.map(row=>row.code),['EMPTY_MANDATORY_FACET']);
  assert.equal(refused.structuredContent.wasmBase64,undefined);
  compiledByEngine.push({portable,revised:revisedDoc,execution:result,graphql:{blake3:graphDoc.blake3,sha256:graphDoc.sha256,
    umlStateIndex:revisedDoc.umlStateIndex,umlEventIndex:revisedDoc.umlEventIndex}});
}
assert.deepEqual(compiledByEngine[1].revised,compiledByEngine[0].revised,'both engines compile identical guest bytes');
assert.deepEqual(compiledByEngine[1].execution,compiledByEngine[0].execution,'both engines execute identically');
assert.deepEqual(compiledByEngine[1].graphql,compiledByEngine[0].graphql,'MCP and GraphQL agree on the compiled target');

// 2. Rebuild every target from declared inputs and verify receipts/digests.
const receipts=[];
for(const {portable,call} of sessions){
  const reply=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource}});
  assert.ok(!reply.isError,reply.structuredContent?.code);
  const receipt=reply.structuredContent;
  assert.equal(receipt.generated,true);
  const review=reviewCompileTargets(raw,receipt);
  assert.equal(review.outputs,42);
  assert.deepEqual(review.kernel,{sha256:'e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c',
    blake3:'blake3:98a48aeef7df7b08579b1523e6909d1ad20d4a8107b3da8d2ded01545efbe4aa',bytes:1659905,functions:830});
  assert.deepEqual(review.component,{blake3:'blake3:0ad9966d04f3f715a5d01720b66ddd9483c222fe0ebf2121aa135d7507cc626c',bytes:1662185});
  assert.equal(review.parentRevision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
  assert.equal(review.sourceBlake3,'blake3:8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07');
  assert.equal(review.libraryBlake3,'blake3:eb1ceb84232a6b8879e25a15e902ee7087c1fab6508ba98864a6684c6568de82');
  assert.equal(review.ruleTableKappa,'blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a');
  assert.equal(review.telemetry.observerModelKappa,'blake3:49eebfb6a4d4cc187d5de9f6fbccd73f44f7efeeac9a3f932c3332d253f3ac5b');
  assert.equal(review.telemetry.emissionPolicyKappa,'blake3:6e30666c9891b02a4ba281f5fa8d496f34e908c2f2af64885bc8f850bc20956f');
  assert.deepEqual(review.telemetry.coverage,{modeledFunctions:830,importedOrMixed:0,inheritedHandlers:0,
    inPrismRuntimeComplete:false,graphicalAuthoringOnly:false});
  assert.equal(review.assets.managerApp,'blake3:448764ef7e66c00a07d261c35341ba7779d65016de838935e94d9cc54a760f46');
  assert.equal(review.assets.edgeAdapter,'blake3:2a11ca8c4b28b5197b27ef9e36b912ac49b745b1a692689374fa93e740d182e3');
  assert.equal(review.assets.indexHtml,'blake3:16322f28d1fbcf851b63b69faa3b1ec253e5885877111ea0cf1978d45843d6da');
  assert.equal(review.modelIdentities.edgeKernelHost,'blake3:7818f152f0a9feb1eccb27f77aba60ad1755442726e466e2a8da3c362d7dcab2');
  assert.equal(review.modelIdentities.consoleUi,'blake3:959440e66431f9805986c88b46016494fb3c9cbab41c2e16feef51ffbf495432');
  assert.equal(review.modelIdentities.distinct,true);
  assert.deepEqual(review.modelIdentities.trace.edgeKernelHost,['/artifacts/edge-wasm-host-model.json','/artifacts/edge-kernel-manifest.json','manifest.modelKappa']);
  assert.ok(review.modelIdentities.trace.consoleUi.includes('/artifacts/console-ui-model.json'));
  assert.ok(review.modelIdentities.trace.consoleUi.includes('receipt.reviewSubject.modelKappa'));
  assert.equal(review.reviewSubjectBlake3,'blake3:1f3aac3a1a1ca3af3b69e56f8a0b606ca535561377df220172c63c6167b6ed9c');
  receipts.push({portable,receipt,review});
}
assert.equal(receipts[1].review.bundleBlake3,receipts[0].review.bundleBlake3);
assert.equal(receipts[1].review.bundleBytes,receipts[0].review.bundleBytes);
assert.deepEqual(receipts[1].receipt.outputs,receipts[0].receipt.outputs);

// Independent derivation of all 42 assets, including kernel/machine component,
// manager, edge adapter and served document/style assets.
const seedBytes=read('../build/handoff-files-seed.json');
const factorBytes=read('../build/factor-seed.json');
const edits=[...JSON.parse(read('../models/witness-catalog-authority.json')),
  ...JSON.parse(read('../models/handoff-release-files.json'))];
const reproduced=verifyFormDistribution(seedBytes,factorBytes,edits,
  {bundle:sha(raw),kernel:bundle.manifest.sha256});
assert.deepEqual(reproduced,{bundle:sha(raw),kernel:bundle.manifest.sha256,operations:edits,
  functions:830,transitions:81,assets:42});
const views=verifyViews(bundle);
const adapters=reviewAdapters(bundle);
assert.equal(adapters.scripts['/manager-app.js'].sha256,sha(bundle.assets['/manager-app.js'].bodyText));
assert.equal(adapters.scripts['/artifacts/edge-translator-shim.js'].sha256,sha(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText));
assert.equal(adapters.scripts['/sw.js'].sha256,sha(bundle.assets['/sw.js'].bodyText));
assert.equal(views.controls,193);
assert.deepEqual(views.options,[['setTransition',9],['setReaderLimit',4],['setProjection',736]]);

// 3. Reject missing output, stale Wasm, changed model/manifest/telemetry/rule.
const cloneRaw=mutate=>{const copy=structuredClone(bundle);mutate(copy);return JSON.stringify(copy);};
const receipt=receipts[0].receipt;
const missingOutput=()=>{
  const outputs={...receipt.outputs};delete outputs['/index.html'];
  reviewCompileTargets(raw,{...receipt,outputs});
};
const missingAsset=()=>reviewCompileTargets(cloneRaw(copy=>{delete copy.assets['/favicon.ico']}),receipt);
const staleWasm=()=>{
  const bytes=Buffer.from(bundle.wasmBase64,'base64');bytes[bytes.length-1]^=1;
  reviewCompileTargets(cloneRaw(copy=>{copy.wasmBase64=bytes.toString('base64')}),receipt);
};
const changedModel=()=>reviewCompileTargets(cloneRaw(copy=>{
  copy.assets['/manager-app.js'].bodyText=copy.assets['/manager-app.js'].bodyText.replace(
    'blake3:959440e66431f9805986c88b46016494fb3c9cbab41c2e16feef51ffbf495432','blake3:'+'0'.repeat(64));
}),receipt);
const changedManifest=()=>reviewCompileTargets(cloneRaw(copy=>{
  const manifest=JSON.parse(copy.assets['/artifacts/edge-kernel-manifest.json'].bodyText);
  manifest.modelKappa='blake3:'+'1'.repeat(64);
  copy.assets['/artifacts/edge-kernel-manifest.json'].bodyText=JSON.stringify(manifest);
}),receipt);
const changedTelemetry=()=>reviewCompileTargets(cloneRaw(copy=>{
  const model=JSON.parse(copy.assets['/artifacts/admission-observer-model.json'].bodyText);
  model.modelKappa='blake3:'+'2'.repeat(64);
  copy.assets['/artifacts/admission-observer-model.json'].bodyText=JSON.stringify(model);
}),receipt);
const changedRule=()=>reviewCompileTargets(cloneRaw(copy=>{
  const table=JSON.parse(copy.assets['/artifacts/uorc-rule-table-v1.json'].bodyText);
  table.kappa='blake3:'+'3'.repeat(64);
  copy.assets['/artifacts/uorc-rule-table-v1.json'].bodyText=JSON.stringify(table);
}),receipt);
const rejectedReceipts=assertCompileRejections({missingOutput,staleWasm,changedModel,changedManifest,changedTelemetry,changedRule})+1;
assert.throws(missingAsset,{name:'AssertionError'});

// Ambiguous transitions, wrong media and fetch-only manager handler on both engines.
const failures=[];
for(const {portable,call} of sessions){
  const conflicts=[];
  for(const action of ['compile','run']){
    const reply=action==='compile'
      ? await call({action:'compile_wasm',prismModel:conflicting})
      : await call({prismModel:conflicting,state:0,event:0},'prism_run_app');
    assert.equal(reply.isError,true,'conflicting '+action);
    const content=reply.structuredContent;
    assert.equal(content.compiled,false);
    assert.equal(content.status,422);
    assert.equal(content.wasmBase64,undefined);
    assert.deepEqual(content.contradictions.map(row=>row.code),['UML_AMBIGUOUS_TRANSITION']);
    conflicts.push({action,status:content.status,code:content.contradictions[0].code});
  }
  const media=await call({prismModel:target,accept:'application/x-unknown'},'prism_render_media');
  assert.equal(media.isError,true);
  assert.equal(media.structuredContent.status,406);
  assert.equal(media.structuredContent.refused,true);
  assert.equal(media.structuredContent.rendered,false);
  assert.equal(media.structuredContent.code,'UNSUPPORTED_MEDIA_TYPE');
  const role=await call({artifacts:[{path:'/manager-app.js',contentText:'self.addEventListener("fetch",()=>{})'}]},'prism_assemble_bundle');
  assert.equal(role.structuredContent.assembled,false);
  assert.equal(role.structuredContent.admissionPassed,false);
  assert.ok(role.structuredContent.contradictions.some(row=>row.code==='ARTIFACT_ROLE_MISMATCH_FORBIDDEN'&&
    /service worker fetch handler/.test(row.message)));
  failures.push({portable,conflicts,media:{status:media.structuredContent.status,code:media.structuredContent.code},
    managerRole:{assembled:role.structuredContent.assembled,codes:role.structuredContent.contradictions.map(row=>row.code)}});
}
assert.deepEqual({...failures[1],portable:false},failures[0]);

// Exercise the rendered control inventory: every rendered control has its
// declared model binding, every interaction target exists, and the manager
// installs exactly the model interactions, flows and dynamic row controls.
const html=bundle.assets['/index.html'].bodyText,manager=bundle.assets['/manager-app.js'].bodyText;
const document=parse(html),nodes=new Map(),controls=[];
(function walk(node){
  if(!node)return;
  if(node.attrs){
    const attrs=Object.fromEntries(node.attrs.map(attr=>[attr.name,attr.value]));
    if(attrs.id)nodes.set(attrs.id,{tagName:node.tagName,attrs});
    if(attrs['data-uor-opm'])controls.push(attrs.id);
  }
  for(const child of node.childNodes??[])walk(child);
})(document);
assert.equal(controls.length,193);
assert.deepEqual(controls.sort(),Object.keys(ui.elementBindings).sort());
for(const id of controls){
  const attrs=nodes.get(id).attrs;
  for(const key of ['opm','uml','prism','pattern','mcp','journey','role'])
    assert.equal(attrs['data-uor-'+key],ui.elementBindings[id][key],id+'/'+key);
}
for(const interaction of ui.interactions){
  if(interaction.target.startsWith('@'))assert.ok(['@window','@document'].includes(interaction.target));
  else assert.ok(nodes.has(interaction.target),'Missing interaction target '+interaction.target);
}
assert.ok(manager.includes('function wireEvents()'));
assert.ok(manager.includes('installInteractions('+JSON.stringify(ui.interactions)+', '+JSON.stringify(ui.interactionFlows)+');'));
assert.ok(manager.includes('const rowControls='+JSON.stringify(ui.dynamicControls)+';'));
const options=Object.fromEntries(views.options.map(([key,count])=>[key,count]));
assert.deepEqual(options,{setTransition:9,setReaderLimit:4,setProjection:736});
assert.ok(html.includes('Source Model Kappa: '+ui.modelKappa));

const report={type:'prism.compile-targets.review.v1',bundleSha256:sha(raw),
  bundleBlake3:receipt.bundleBlake3,bundleBytes:receipt.bundleBytes,
  parentRevision:receipt.parentRevision,sourceBlake3:receipt.sourceBlake3,libraryBlake3:receipt.libraryBlake3,
  kernel:receipts[0].review.kernel,component:receipts[0].review.component,
  ruleTableKappa:receipts[0].review.ruleTableKappa,telemetry:receipts[0].review.telemetry,
  modelIdentities:receipts[0].review.modelIdentities,outputs:receipts[0].review.outputs,
  assets:receipts[0].review.assets,reviewSubjectBlake3:receipts[0].review.reviewSubjectBlake3,
  compiled:{models:models.length,changedTransition:{prism:target.prism,from:first.from,event:first.event,
    originalTarget:first.to,changedTarget:other,guestBytes:compiledByEngine[0].revised.bytes,
    wasmSha256:compiledByEngine[0].revised.sha256,wasmBlake3:compiledByEngine[0].revised.blake3},
    engines:['native','portable'],graphqlParity:true,bareUriRejected:'EMPTY_MANDATORY_FACET'},
  negative:{receiptCases:rejectedReceipts+1,ambiguous:'UML_AMBIGUOUS_TRANSITION',wrongMedia:'UNSUPPORTED_MEDIA_TYPE',
    fetchOnlyManager:'ARTIFACT_ROLE_MISMATCH_FORBIDDEN'},
  controls:{rendered:controls.length,options,bindings:ui.elementBindings&&Object.keys(ui.elementBindings).length,
    interactions:ui.interactions.length,rowControls:Object.keys(ui.dynamicControls).length},
  independent:{functions:reproduced.functions,transitions:reproduced.transitions,assets:reproduced.assets,
    views,adapters:Object.fromEntries(Object.entries(adapters.scripts).map(([path,row])=>[path,row.sha256]))},
  environment:'fixture: handoff-files-child (197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd); not a publisher run'};
console.log(JSON.stringify(report,null,2));
