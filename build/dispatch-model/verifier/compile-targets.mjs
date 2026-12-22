// Independent validation of the compiler receipt and every executable target
// role. Accepts the raw distribution and the receipt returned by the compiler;
// never trusts a candidate digest without recomputing it from bytes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {assembleComponent} from './component.mjs';
import {identify} from './subject.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const b3=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
const assetBytes=item=>item.bodyText!==undefined?Buffer.from(item.bodyText,'utf8'):Buffer.from(item.bodyBase64,'base64');
const modelKappa=doc=>{const copy=structuredClone(doc);delete copy.modelKappa;return b3(canonical(copy));};

export function reviewCompileTargets(raw,receipt){
 assert.equal(typeof raw,'string');
 const bundle=JSON.parse(raw);
 assert.deepEqual(Object.keys(bundle),['manifest','assets','chunkManifest','wasmBase64']);
 assert.equal(JSON.stringify(bundle),raw);
 const assets=bundle.assets;
 const text=path=>assets[path]?.bodyText;
 const doc=path=>JSON.parse(text(path));
 const sourceText=text('/artifacts/prism-workspace-source.json');
 const libraryText=text('/artifacts/prism-runtime-library.json');
 const source=JSON.parse(sourceText);
 const library=JSON.parse(libraryText);
 const wasm=Buffer.from(bundle.wasmBase64,'base64');
 assert.equal(wasm.toString('base64'),bundle.wasmBase64);

 // Byte digests, outputs and receipt identity.
 assert.equal(receipt.generated,true);
 assert.equal(receipt.bundleBytes,Buffer.byteLength(raw));
 assert.equal(receipt.bundleBlake3,b3(raw));
 assert.equal(receipt.sourceBlake3,b3(sourceText));
 assert.equal(receipt.libraryBlake3,b3(libraryText));
 assert.equal(receipt.sourceBlake3,bundle.manifest.sourceBlake3);
 assert.equal(receipt.libraryBlake3,source.library);
 assert.equal(receipt.parentRevision,source.parentRevision);
 assert.equal(receipt.releaseReady,false);
 const outputs=Object.fromEntries(Object.entries(assets).map(([path,item])=>[path,b3(assetBytes(item))]));
 assert.deepEqual(receipt.outputs,outputs,'receipt outputs must match every asset byte');
 // Sanity: the receipt has exactly the expected output paths.
 assert.deepEqual(Object.keys(receipt.outputs).sort(),Object.keys(assets).sort());

 // Kernel target: validate, hash, and check the manifest and rule table.
 assert.ok(WebAssembly.validate(wasm),'kernel must be valid WebAssembly');
 assert.equal(sha(wasm),bundle.manifest.sha256);
 assert.equal(b3(wasm),bundle.manifest.blake3);
 assert.equal(wasm.length,bundle.manifest.bytes);
 assert.equal(receipt.kernel.sha256,sha(wasm));
 assert.equal(receipt.kernel.blake3,b3(wasm));
 assert.equal(receipt.kernel.bytes,wasm.length);
 assert.equal(receipt.kernel.sourceBlake3,receipt.sourceBlake3);
 assert.equal(receipt.kernel.admissionKernelVersion,bundle.manifest.admissionKernelVersion);
 const ruleTable=doc('/artifacts/uorc-rule-table-v1.json');
 const ruleKappa=b3(canonical(Object.fromEntries(Object.entries(ruleTable).filter(([key])=>key!=='kappa'))));
 assert.equal(ruleTable.kappa,ruleKappa);
 assert.equal(bundle.manifest.ruleTableKappa,ruleTable.kappa);
 assert.equal(receipt.kernel.ruleTableKappa,ruleTable.kappa);
 const patterns=doc('/artifacts/uor-patterns-model.json');
 assert.equal(patterns.modelKappa,modelKappa(patterns));
 assert.equal(receipt.kernel.patternRegistryKappa,patterns.modelKappa);
 const kernelManifest=doc('/artifacts/uor-kernel-bundle-manifest.json');
 assert.equal(kernelManifest.patternRegistryKappa,patterns.modelKappa);
 const compression=doc('/artifacts/uor-compression-model.json');
 assert.equal(compression.modelKappa,modelKappa(compression));
 assert.equal(bundle.manifest.compressionModelKappa,compression.modelKappa);

 // Component target: assemble independently from the kernel and models.
 const component=assembleComponent(library.kernel,source,wasm);
 assert.equal(receipt.machineComponent.blake3,b3(component));
 assert.equal(receipt.machineComponent.bytes,component.length);
 assert.equal(receipt.machineComponent.kernelSha256,sha(wasm));
 assert.equal(bundle.manifest.machineComponent.blake3,b3(component));
 assert.equal(bundle.manifest.machineComponent.bytes,component.length);
 assert.equal(bundle.manifest.machineComponent.kernelSha256,sha(wasm));

 // Model identities and their references. The edge kernel host model and the
 // console UI model are distinct roots; each has a consistent trace.
 const ui=doc('/artifacts/console-ui-model.json');
 const edge=doc('/artifacts/edge-wasm-host-model.json');
 const app=doc('/artifacts/prism-app-bundle-manifest.json');
 const edgeManifest=doc('/artifacts/edge-kernel-manifest.json');
 const uiKappa=modelKappa(ui),edgeKappa=modelKappa(edge);
 assert.equal(ui.modelKappa,uiKappa);
 assert.equal(edge.modelKappa,edgeKappa);
 assert.equal(bundle.manifest.modelKappa,edgeKappa);
 assert.equal(edgeManifest.modelKappa,edgeKappa);
 assert.equal(app.modelKappa,uiKappa);
 assert.equal(receipt.app.modelKappa,uiKappa);
 assert.equal(receipt.reviewSubject.modelKappa,uiKappa);
 assert.notEqual(uiKappa,edgeKappa,'the two model identities must remain distinct');
 assert.ok(text('/manager-app.js').startsWith('/* Source Model Kappa: '+uiKappa));
 assert.ok(text('/sw.js').startsWith('/* Source Model Kappa: '+uiKappa));
 assert.ok(text('/brand-theme.css').startsWith('/* Source Model Kappa: '+uiKappa));
 assert.ok(text('/index.html').includes('Source Model Kappa: '+uiKappa));
 for(const name of ['oauth-protocol-model','admission-observer-model','prism-media-projections','emission-policy','flow-control-model']){
   const model=doc('/artifacts/'+name+'.json');
   assert.equal(model.modelKappa,modelKappa(model),name+' modelKappa');
 }
 assert.equal(receipt.kernel.otelClosedLoop,true);

 // Manifest and served asset digests.
 assert.deepEqual(edgeManifest,bundle.manifest);
 for(const key of ['type','layer','authority','specVersion','admissionKernelVersion','kernelArtifact','ruleTableKappa','sha256','blake3','bytes','sourceBlake3','admissionSource'])
   assert.equal(kernelManifest[key],receipt.kernel[key],'kernel manifest '+key);
 for(const path of ['/index.html','/manager-app.js','/brand-theme.css','/sw.js','/manifest.webmanifest']){
   assert.equal(app.entries[path],b3(Buffer.from(text(path),'utf8')),'app entry '+path);
 }
 assert.deepEqual(Object.keys(app.entries).sort(),['/brand-theme.css','/index.html','/manager-app.js','/manifest.webmanifest','/sw.js']);

 // Telemetry and runtime coverage.
 const observer=doc('/artifacts/admission-observer-model.json');
 assert.equal(observer.modelKappa,modelKappa(observer));
 assert.equal(observer.specVersion,source.version);
 assert.equal(observer.admissionKernelVersion,bundle.manifest.admissionKernelVersion);
 const emission=doc('/artifacts/emission-policy.json');
 assert.equal(emission.modelKappa,modelKappa(emission));
 assert.equal(emission.specVersion,source.version);
 assert.equal(emission.admissionKernelVersion,bundle.manifest.admissionKernelVersion);
 const modeled=library.kernel.functions.filter(row=>row.derive).length;
 const inherited=library.kernel.functions.filter(row=>!row.derive||row.body||row.fragments).length;
 const coverage={modeledFunctions:modeled,importedOrMixed:inherited,inheritedHandlers:Object.keys(library.handlers??{}).length,
   inPrismRuntimeComplete:false,graphicalAuthoringOnly:false};
 assert.deepEqual(receipt.runtimeCoverage,coverage);
 assert.equal(modeled,library.kernel.functions.length);

 // Release subject and parent lineage.
 const identified=identify(raw,component);
 assert.deepEqual(receipt.reviewSubject,identified.reviewSubject);
 assert.equal(receipt.reviewSubjectBlake3,identified.reviewSubjectBlake3);
 assert.equal(receipt.reviewSubject.outputBlake3,undefined);
 assert.deepEqual(receipt.reviewSubject.evidence,['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json']);

 return {type:'prism.compile-targets.review.v1',
   bundleSha256:sha(Buffer.from(raw)),bundleBlake3:receipt.bundleBlake3,bundleBytes:receipt.bundleBytes,
   parentRevision:receipt.parentRevision,sourceBlake3:receipt.sourceBlake3,libraryBlake3:receipt.libraryBlake3,
   kernel:{sha256:sha(wasm),blake3:b3(wasm),bytes:wasm.length,functions:library.kernel.functions.length},
   component:{blake3:b3(component),bytes:component.length},
   modelIdentities:{edgeKernelHost:edgeKappa,consoleUi:uiKappa,distinct:uiKappa!==edgeKappa,
     trace:{edgeKernelHost:['/artifacts/edge-wasm-host-model.json','/artifacts/edge-kernel-manifest.json','manifest.modelKappa'],
       consoleUi:['/artifacts/console-ui-model.json','/artifacts/prism-app-bundle-manifest.json','/manager-app.js','/sw.js','/brand-theme.css','/index.html','receipt.app.modelKappa','receipt.reviewSubject.modelKappa']}},
   ruleTableKappa:ruleTable.kappa,telemetry:{observerModelKappa:observer.modelKappa,emissionPolicyKappa:emission.modelKappa,coverage},
   outputs:Object.keys(outputs).length,
   assets:{managerApp:b3(Buffer.from(text('/manager-app.js'),'utf8')),edgeAdapter:b3(Buffer.from(text('/artifacts/edge-translator-shim.js'),'utf8')),indexHtml:b3(Buffer.from(text('/index.html'),'utf8'))},
   reviewSubjectBlake3:receipt.reviewSubjectBlake3};
}

export function assertCompileRejections({missingOutput,staleWasm,changedModel,changedManifest,changedTelemetry,changedRule}){
 for(const [name,run] of Object.entries({missingOutput,staleWasm,changedModel,changedManifest,changedTelemetry,changedRule})){
   assert.throws(run,{name:'AssertionError'},name);
 }
 return Object.keys({missingOutput,staleWasm,changedModel,changedManifest,changedTelemetry,changedRule}).length;
}
