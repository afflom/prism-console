import {protocolSeed} from './protocol.mjs';
import {sealedSeed} from './sealed.mjs';
import {statementSeed,cutSeed} from './browser-release.mjs';
import {routeSeed} from './routes.mjs';
import {interfaceSeed} from './interfaces.mjs';
import {policySeed,reviewPolicy,resolvePolicy} from './policy.mjs';
import {recoverySeed,authorizedEdits} from './recovery.mjs';
import {resolveRecords} from './upload-records.mjs';
import {installed as uploadSeed,reviewRecords} from './upload-records.mjs';
import {installed as relationSeed,reviewBindings,resolveRelations} from './relations.mjs';
import {resolveActions} from './actions.mjs';
import {workerParts} from './worker.mjs';
import {sections,edgePieces} from './driver-ports.mjs';
import {verifyViews} from './views.mjs';
import {identify} from './subject.mjs';
import {assembleComponent,componentPath} from './component.mjs';
// Separate process and implementation. No imports from the candidate or its translator.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import {parse as program} from 'acorn';
import postcss from 'postcss';
import {blake3} from '@noble/hashes/blake3';
import {verifyInteractions} from './interactions.mjs';
import {rebuild} from './kernel.mjs';
const sha=v=>createHash('sha256').update(v).digest('hex');
const b3=v=>'blake3:'+Buffer.from(blake3(Buffer.from(v))).toString('hex');
const canonical=v=>JSON.stringify(v,(_,x)=>x && typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const pathFor=k=>'/artifacts/'+k+'.json';
const sorted=a=>[...a].sort();
const exact=(rows,list)=>{assert.equal(new Set(rows).size,rows.length);assert.deepEqual(sorted(rows),sorted(list))};
const trust=JSON.parse(fs.readFileSync(new URL('./policy.json',import.meta.url)));
import {expectedBundle,transportFromModels} from './authoring.mjs';
import {linkedPins,verifyLinked,targets,modelProviders} from './linked.mjs';
export function check(raw){return inspect(raw,trust)}
export function checkProjection(seed,raw,spec){
 assert.equal(sha(seed),trust.seedSha256);
 return inspectProjection(seed,raw,spec,false);
}
// A separate development root. An edited child can never nominate a new
// seed, change the release policy, or claim its own evidence as verified.
export function checkWorkspace(seed,raw,spec){
 if(sha(seed)==='56d47ab2c47230960619c82725c51b00c4ae77a5844843059c75d62b21b668e2'){
   assert.deepEqual(spec.map(e=>e.contract),['expression.planning.v1']);
   const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
   return inspectProjection(seed,raw,spec,{profile:'plan-trial',edits});
 }
 const integrated=sha(seed)==='b8b8e16a2293c0add5fa88bd4e167e8d65e4a1f9abaead9a88f11384b748a3c4';
 if(!integrated)assert.equal(sha(seed),'42cc0f4c7f3bf0f9b87bdd1163df25f485641ac092c0f363047bbdaba5030900');
 assert.deepEqual(spec.map(x=>x.contract),['guest.exports.v1','span.table.v1','record.fields.v1','observer.arguments.v1',
  'expression.dispatch.v1','catalog.media.v1','application.render.v1','verification.subjects.v1',...(integrated?['audit.rules.v1']:[])]);
 return inspectProjection(seed,raw,spec,integrated?'audit':'workspace');
}
function inspectProjection(seed,raw,spec,profile){
 const expected=expectedBundle(seed,spec,Buffer.from(JSON.parse(raw).wasmBase64,'base64'));
 return inspectExpected(raw,expected,profile);
}
// A single pinned development migration. Only the two reviewed model
// declarations and their bindings can change in the original source.
export function checkLinked(parent,raw){
 assert.equal(sha(parent),'5adf614006a406f6aec91ed8aa290743cc578f14d4c33a8879c7507af4064606');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 const catalog='compiler.intrinsicCatalog',resolver='compiler.intrinsicBindings';
 verifyLinked(lib.kernel,offered);
 // Revert only the symbolic calls and extra port contracts. All previous
 // action and expression instructions must otherwise remain byte-identical.
 const unlinked=structuredClone(offered[catalog]);
 const ports=unlinked.output.$let[1].$with[0].$data.ports;
 for(const tag of Object.keys(targets))delete ports['link.'+tag];
 const observed=new Set();let calls=0;
 function strip(node){
   if(!node||typeof node!=='object')return;
   if(Array.isArray(node)&&typeof node[0]==='string'&&node[0].startsWith('link.')){
     node[0]=node[0].slice(5);assert.ok(Object.hasOwn(targets,node[0]));observed.add(node[0]);calls++;
   }
   Object.values(node).forEach(strip);
 }
 strip(unlinked);
 assert.equal(observed.size,21);assert.equal(calls,28);
 assert.ok(JSON.stringify(unlinked)===JSON.stringify(prior[catalog]),'Unexpected catalog change');
 for(const [service,pin] of [[catalog,linkedPins.catalog],[resolver,linkedPins.resolver]]){
   prior[service]=offered[service];
   lib.kernel.functions.find(f=>f.service===service).layouts=[pin];
 }
 const expected=transportFromModels(base,source,lib,Object.keys(prior).at(-1),[],Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'linked-trial',edits});
}
export function checkDiagnosticModel(parent,raw){
 assert.equal(sha(parent),'7ea5b845bd9cb0f41363a4a7bf86aaddf9855f928c57c9787c604a07b170d9af');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 verifyLinked(lib.kernel,offered,true);
 const catalog='compiler.intrinsicCatalog',emitter='compiler.emitAction';
 const {body}=prior[catalog].actions.actions.diagnose;
 assert.equal(body[3][0],'forDiagnostic');
 body[3][0]='markers';
 assert.ok(JSON.stringify(offered[catalog])===JSON.stringify(prior[catalog]),'Unexpected diagnosis action');
 assert.equal(b3(canonical(offered[emitter])),'blake3:'+linkedPins.emitter);
 prior[emitter]=offered[emitter];
 lib.kernel.functions[459].dependencies.push('compiler.validKey');
 lib.kernel.functions[459].layouts=[linkedPins.emitter];
 lib.kernel.functions[496].layouts=[linkedPins.diagnosticCatalog];
 const expected=transportFromModels(base,source,lib,Object.keys(prior).at(-1),[],Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'diagnostic-trial',edits});
}
function inspectExpected(raw,expected,profile){
 assert.ok(JSON.stringify(expected)===raw,'Projection bundle drift');
 const outputs=Object.fromEntries(Object.entries(expected.assets).map(([p,a])=>[p,sha(a.bodyText??Buffer.from(a.bodyBase64,'base64'))]));
 // The expected envelope binds the submitted Wasm. inspect independently
 // reassembles those bytes from the reviewed source before issuing a report.
 return inspect(raw,{...trust,outputs,source:expected.manifest.sourceBlake3,library:b3(expected.assets[pathFor('prism-runtime-library')].bodyText)},profile);
}
function inspect(raw,trust,profile=false){
 const b=JSON.parse(raw),a=b.assets;
 assert.ok(JSON.stringify(b)===raw,'Noncanonical transport or repeated key');
 assert.deepEqual(Object.keys(b),['manifest','assets','chunkManifest','wasmBase64']);
 assert.deepEqual(b.chunkManifest,{});
 exact(Object.keys(a),Object.keys(trust.paths));
 for(const [path,mime] of Object.entries(trust.paths)){
  assert.equal(a[path].contentType,mime,path);
  if(mime==='audio/mpeg'){
   assert.deepEqual(Object.keys(a[path]),['contentType','bodyBase64']);
   const bytes=Buffer.from(a[path].bodyBase64,'base64');
   assert.equal(bytes.toString('base64'),a[path].bodyBase64);
   assert.ok(bytes.length>0);
   continue;
  }
  assert.ok(typeof a[path].bodyText==='string'&&a[path].bodyText.length>0,path);
  assert.deepEqual(Object.keys(a[path]),['contentType','bodyText']);
 }
 const text=p=>a[p].bodyText??Buffer.from(a[p].bodyBase64,"base64"),doc=p=>JSON.parse(text(p)),asset=k=>doc(pathFor(k));
 const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const sourceID=b3(text(pathFor('prism-workspace-source')));
 assert.equal(source.parentRevision,trust.parent);
 assert.equal(source.version,trust.version);
 assert.equal(source.library,b3(text(pathFor('prism-runtime-library'))));
 assert.equal(source.library,trust.library);
 assert.equal(sourceID,trust.source);
 const wasm=Buffer.from(b.wasmBase64,'base64');
 assert.equal(wasm.toString('base64'),b.wasmBase64);
 // The historical release is already required for cold rollback. Compare in
 // memory and never print identity strings or include them in a report.
 const historicalDirectory=fs.readFileSync(new URL('../work/live_proposals.json',import.meta.url));
 assert.equal(sha(historicalDirectory),'e5c8eff46f8396f30f0f5ce34f5080df046d9f677b92ab79bad7b22677dfa3dc');
 const privateNames=new Set(JSON.parse(historicalDirectory).issuedCertificates.flatMap(({certificate:c})=>
   [c.subject,...c.attestedClaims.map(claim=>claim.subject)]));
 for(const value of privateNames){
   assert.ok(!raw.includes(value)&&!wasm.includes(value),'Historical identity found in public candidate');
 }

 const ui=asset('console-ui-model'),manifest=doc('/mcp-manifest.json'),rules=asset('uorc-rule-table-v1'),catalog=asset('standards-catalog'),caps=asset('runtime-capabilities');
 const selector=source.graph.contextSchema.properties.edits.items.properties.service;
 assert.deepEqual(selector,{type:'string'});
 selector.enum=Object.keys(source.runtime.services);
 const models=source.models;
 const directory={type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',binding:'PRISM_DIRECTORY',path:'/proposals.json',issuers:['uor://uor.foundation','uor://uor'],roles:['maintainer','contributor'],grants:{type:'uor.capability-grant.v1',named:'verified-subject',wildcard:'stream'}};
 assert.deepEqual(source.runtime.directory,directory);
 assert.ok(!Object.hasOwn(models,directory.path)&&!Object.hasOwn(a,directory.path));
 assert.ok(!JSON.stringify(source).includes('"issuedCertificates":'));
 const issuer=source.runtime.issuer;
 assert.deepEqual(issuer,{binding:'PRISM_OPENID',publisher:directory.publisher,requestSeconds:300,codeSeconds:60,sessionSeconds:300,discovery:{"issuer":"https://prism.uor.foundation","authorization_endpoint":"https://prism.uor.foundation/oauth/identity/authorize","token_endpoint":"https://prism.uor.foundation/oauth/identity/token","userinfo_endpoint":"https://prism.uor.foundation/oauth/identity/userinfo","jwks_uri":"https://prism.uor.foundation/.well-known/jwks.json","scopes_supported":["openid"],"subject_types_supported":["public"],"response_types_supported":["code"],"response_modes_supported":["query"],"grant_types_supported":["authorization_code"],"token_endpoint_auth_methods_supported":["none"],"id_token_signing_alg_values_supported":["RS256","EdDSA"],"code_challenge_methods_supported":["S256"],"claims_supported":["iss","sub","aud","iat","exp","nonce","auth_time"],"request_parameter_supported":false,"request_uri_parameter_supported":false,"claims_parameter_supported":false}});
 assert.deepEqual(source.runtime.interop,{"type":"prism.identity.projection.v1","publisher":"uor://uor.foundation","binding":"PRISM_IDENTITY_PEER","route":"/oauth/identity/projections","audience":"https://prism.uor.foundation","namespace":"uor://uor/prisms/namespace-identity","local":"uor://prism/prisms/user","maxAgeSeconds":30,"observations":["namespace","local","peer","namespace"]});
 assert.equal(lib.drivers.edgeHost.length,4);
 const blocks=sections(source,lib.drivers);
 assert.equal(sha(text('/artifacts/edge-translator-shim.js')),sha(edgePieces(lib.drivers,source.runtime,blocks).map(([,value])=>value).join('')));
 for(const name of ['stateWrites','eventInputs','rowEffects','browserBindings']){
   assert.equal(lib.drivers.controller.filter(x=>x==='@prism:'+name+'@').length,1);
   assert.equal(text('/manager-app.js').split(blocks[name]).length,2);
 }
 assert.deepEqual(source.runtime.services['compiler.driverModule'].output.$let[0][1].$data.host.map(x=>x.name).sort(),lib.kernel.imports.map(x=>x[0]).sort());

 const inventorySource=models['/mcp-snapshot.json'],summaries=inventorySource.prismSummaries;
 assert.ok(!Object.hasOwn(inventorySource,'prisms'));
 const names=summaries.map(s=>s.prism);
 assert.deepEqual(names,doc('/simd-lowering-manifest.json').prisms);
 assert.deepEqual(names,catalog.prisms.map(p=>p.prism));
 assert.ok(names.length&&new Set(names).size===names.length);
 const facets=manifest.graphqlSchema.mandatoryFacets;
 assert.equal(facets.length,12);assert.equal(new Set(facets).size,12);
 for(const [i,row] of summaries.entries()){
   const profile=catalog.prisms[i];
   assert.equal(row.uri,'uor://uor/prisms/'+row.prism);
   assert.equal(profile.uri,row.uri);
   assert.equal(row.operator,row.uri+'/operator');
   assert.equal(row.admissionSpecVersion,source.version);
   assert.equal(typeof row.complete,'boolean');assert.equal(typeof row.inSpec,'boolean');
   assert.ok(Number.isInteger(row.facetBitmask)&&row.facetBitmask>=0&&row.facetBitmask<4096);
   for(const [bit,name] of facets.entries())if(row.facetBitmask&(1<<bit)){
     const ids=profile.facets[name];
     assert.ok(Array.isArray(ids)&&ids.length&&ids.every(id=>trust.standards.includes(id)));
   }
   if(row.complete)assert.equal(row.facetBitmask,4095);
   if(row.inSpec)assert.equal(row.complete,true);
 }
 const published=doc('/mcp-snapshot.json');
 assert.deepEqual(published.prismSummaries,summaries);
 assert.deepEqual(published.prisms,Object.fromEntries(summaries.map(row=>[row.prism,row])));
 const catalogPath='/catalog/uor-foundation.json',feed=structuredClone(models[catalogPath]);
 const mediaPaths=[];
 for(const object of feed.items.flatMap(row=>row.embeds||[]).filter(row=>row.recording)){
   const {path,bodyBase64,encodingFormat}=object.recording;
   assert.match(path,/^\/media\/[a-zA-Z0-9-]+\.mp3$/);
   assert.equal(encodingFormat,'audio/mpeg');assert.equal(a[path].contentType,encodingFormat);
   if(Object.hasOwn(object.recording,'bodyBase64')){
    assert.ok(!Object.hasOwn(object.recording,'bytes')&&!Object.hasOwn(object.recording,'contentDigest'));
    assert.equal(a[path].bodyBase64,bodyBase64);
   }else{
    const raw=text(path);
    assert.equal(object.recording.bytes,raw.length);
    assert.equal(object.recording.contentDigest,b3(raw));
    assert.equal(a[path].bodyBase64,Buffer.from(raw).toString('base64'));
   }
   mediaPaths.push(path);
   delete object.recording;
   object.contentUrl='https://prism.uor.foundation'+path;
   object.encodingFormat=encodingFormat;
   object.contentDigest=b3(text(path));
 }
 assert.ok(!Object.hasOwn(feed,'totalItems'));
 feed.totalItems=feed.items.length;
 const seal=row=>{
   assert.ok(!Object.hasOwn(row,'kappa')&&!Object.hasOwn(row,'softwareVersion'));
   if(row['@type']==='PrismApp')row.softwareVersion=source.version;
   row.kappa=b3(canonical(row));
 };
 for(const item of feed.items){
   for(const child of item.embeds??[])seal(child);
   seal(item);
 }
 exact(mediaPaths,Object.keys(a).filter(k=>a[k].contentType==='audio/mpeg'));
 assert.deepEqual(doc(catalogPath),feed);
 const {modelKappa,...original}=ui;
 assert.ok(canonical(original)===canonical(models[pathFor('console-ui-model')]),'UI model substitution');
 const snapshot=doc('/mcp-snapshot.json');
 for(const view of [snapshot,snapshot.workspace,snapshot.admissionController,manifest])assert.equal(view.revision,source.parentRevision);
 for(const name of ['admission-observer-model','flow-control-model','edge-wasm-host-model']){
   const service=asset(name);
   assert.equal(service.specVersion,trust.version);
   assert.equal(service.admissionKernelVersion,trust.kernel);
 }
 for(const {path,property} of source.graph.discovery.documents){
   assert.ok(!Object.hasOwn(models,path));
   assert.deepEqual(doc(path),asset('oauth-protocol-model')[property]);
 }
 for(const [doc,key] of [[asset('oauth-protocol-model'),'modelKappa'],[asset('flow-control-model'),'modelKappa'],[asset('admission-observer-model'),'modelKappa'],[rules,'kappa'],[asset('edge-wasm-host-model'),'modelKappa'],[asset('uor-patterns-model'),'modelKappa'],[ui,'modelKappa'],[caps,'modelKappa'],[catalog,'kappa'],[asset('agent-operating-context'),'kappa']]){
   const {[key]:id,...rest}=doc;assert.equal(id,b3(canonical(rest)),key);
 }
 exact(ui.userJourneys.map(x=>x.id),trust.browser);
 exact(manifest.machineJourneys,trust.machine);
 const context=asset('agent-operating-context');
 for(const key of ['prismCount','allPrismsInSpec'])assert.ok(!Object.hasOwn(models[pathFor('agent-operating-context')],key));
 assert.equal(context.prismCount,summaries.length);
 assert.equal(catalog.prismCount,summaries.length);
 assert.equal(context.allPrismsInSpec,summaries.every(row=>row.inSpec===true));
 assert.deepEqual(context.machineJourneys,manifest.machineJourneys);
 assert.deepEqual(context.workspaceGraph,source.graph);
 assert.equal(context.layers.agentProfile,'anonymous');
 exact(manifest.tools.map(x=>x.name),trust.tools);
 exact(catalog.standards.map(x=>x.id),trust.standards);
 assert.equal(catalog.standardCount,trust.standards.length);
 const {kappa:catalogID,...catalogContent}=catalog;
 assert.equal(catalogID,b3(canonical(catalogContent)));
 const publicCatalog=structuredClone(asset('prism-workspace-source').models[pathFor('standards-catalog')]);
 publicCatalog.standardCount=trust.standards.length;
 const embedded=publicCatalog.standards.filter(r=>r.validatorKind==='w3c-wasm-portable-no-sign-ext');
 assert.equal(embedded.length,1);
 embedded[0].validatorIntegrity='sha256:'+sha(wasm);
 assert.deepEqual(catalogContent,publicCatalog);
 assert.equal(rules.ranks.length,42);
 assert.equal(rules.kappa,b.manifest.ruleTableKappa);
 const drafts=manifest.tools.filter(x=>x.name==='prism_workspace_draft');
 assert.equal(drafts.length,1);
 const saved=drafts[0].inputSchema.properties;
 assert.deepEqual(saved.edits,{...source.graph.contextSchema.properties.edits,minItems:1});
 assert.ok(!Object.hasOwn(models['/mcp-manifest.json'].tools.find(x=>x.name==='prism_workspace_draft').inputSchema.properties,'edits'));
 assert.ok(saved.view.enum.includes('flow'));
 assert.deepEqual(saved.flow.properties.event,manifest.tools.find(t=>t.name==='prism_flow_run').inputSchema.properties.event);
 const compiler=manifest.tools.find(x=>x.name==='prism_compile');
 assert.ok(compiler.inputSchema.properties.action.enum.includes('rebuild_workspace'));
 assert.deepEqual(compiler.inputSchema.then.properties.context,source.graph.contextSchema);
 assert.equal(rules.patternRegistryKappa,asset('uor-patterns-model').modelKappa);
 assert.equal(b.manifest.modelKappa,asset('edge-wasm-host-model').modelKappa);
 assert.equal(asset('uor-kernel-bundle-manifest').ruleTableKappa,rules.kappa);
 const app=asset('prism-app-bundle-manifest');
 assert.equal(app.modelKappa,modelKappa);
 exact(Object.keys(app.entries),['/index.html','/manifest.webmanifest','/manager-app.js','/brand-theme.css','/sw.js']);
 for(const [p,h] of Object.entries(app.entries))assert.equal(h,b3(text(p)),p);
 assert.deepEqual(b.manifest,asset('edge-kernel-manifest'));
 for(const row of [b.manifest,asset('uor-kernel-bundle-manifest')]){
   assert.equal(row.sha256,sha(wasm));assert.equal(row.blake3,b3(wasm));assert.equal(row.bytes,wasm.length);
   assert.equal(row.sourceBlake3,sourceID);assert.equal(row.admissionSource,pathFor('prism-workspace-source'));
   assert.equal(row.admissionKernelVersion,trust.kernel);
 }
 const vectors=doc('/simd-lowering-manifest.json');
 assert.equal(vectors.sha256,sha(wasm));
 assert.equal(lib.kernel.functions.filter(f=>f.derive==='vector').length,5);
 resolveActions(lib.kernel,source.runtime.services);
 const built=rebuild(lib.kernel,ui.builtInPrisms,source.graph.transport.partBytes,wasm,caps,vectors,source.graph.identityKeys,trust.kernel,source,undefined,profile);
 const component=assembleComponent(lib.kernel,source,wasm);
 assert.ok(!Object.hasOwn(a,componentPath));
 assert.deepEqual(b.manifest.machineComponent,{path:componentPath,command:source.graph.component.command,
    blake3:b3(component),kernelSha256:sha(wasm),bytes:component.length});
 built.componentSha256=sha(component);
 built.views=verifyViews(b);
 const nodes=new Map(),controls=[];
 function walk(n){
   const attrs=Object.fromEntries((n.attrs||[]).map(o=>[o.name,o.value]));
   if(attrs.id){
     assert.ok(!nodes.has(attrs.id),'Duplicate ID '+attrs.id);
     nodes.set(attrs.id,n);
     if(attrs['data-uor-opm']){
        controls.push(attrs.id);
        for(const key of ['opm','uml','prism','pattern','mcp','journey','role']){
          const expected=ui.elementBindings[attrs.id][key];
          assert.ok(expected);assert.equal(attrs['data-uor-'+key],expected,attrs.id+' '+key);
        }
     }
   }
   for(const child of n.childNodes||[])walk(child);
 }
 walk(parse(text('/index.html')));
 if(profile?.factor?.recovery){
   const id='workspace-recovery';
   exact(controls,[...trust.controls,id]);
   assert.equal(nodes.get(id).tagName,'input');
   assert.deepEqual(ui.elementBindings[id],{...ui.elementBindings['workspace-operations'],opm:'ResumeUpload->PrivateReceipt'});
   assert.equal(ui.elementBindings[id].role,'maintainer');
   assert.equal(ui.elementBindings[id].mcp,'prism_workspace_draft');
 }else exact(controls,trust.controls);
 const config=JSON.parse(nodes.get('uor-model').childNodes[0].value);
 const cases=source.runtime.services['testnet.inventory'].output.$cases;
 assert.equal(cases.length,52);
 assert.deepEqual(config.testnet,{cases:cases.length,definitions:b3(JSON.stringify(cases.map(c=>b3(canonical(c))))),
   ruleTableKappa:rules.kappa,ranks:rules.ranks.length,closureGates:asset('agent-operating-context').closureGates,kernelVersion:trust.kernel});
 assert.equal(config.modelKappa,modelKappa);assert.equal(config.releaseMeta.kernelSha256,sha(wasm));
 assert.equal(doc('/manifest.webmanifest').name,source.title);
 const js=text('/manager-app.js'),sw=text('/sw.js');
 assert.equal(sw,'/* Source Model Kappa: '+modelKappa+' */\n'+workerParts(ui.serviceWorker,sourceID,blocks.worker).join(''));
 assert.ok(!lib.drivers.cache);assert.ok(sw.includes(sourceID));
 for(const script of [js,sw]){
   program(script,{sourceType:'module',ecmaVersion:'latest'});
   assert.ok(script.includes(modelKappa));
 }
 assert.ok(sw.includes("self.addEventListener('fetch'")&&!/self\.addEventListener\(['"]fetch/.test(js));
 exact(controls,Object.keys(ui.elementBindings));
 const eventGraph=verifyInteractions(js,ui,nodes,lib);
 const css=postcss.parse(text('/brand-theme.css'));
 assert.equal(css.nodes.filter(n=>n.type!=='comment').length,ui.stylesheet.length);
 for(const [path,h] of Object.entries(trust.outputs))assert.equal(sha(text(path)),h,path);
 const pending=['standards-conformance-witness','capability-conformance-transcript'];
 for(const name of pending){
   const proof=asset(name);
   assert.equal(proof.type,'uor.verification-pending.v1');
   assert.equal(proof.allPassed,false);assert.equal(proof.kernelSha256,sha(wasm));
 }
 const unresolved=lib.kernel.functions.filter(f=>!f.derive||f.fragments||f.body).length;
 const declared=source.models['/artifacts/runtime-capabilities.json'];
 assert.ok(!Object.hasOwn(source.models['/artifacts/uorc-rule-table-v1.json'],'inPrismRuntimeComplete'));
 assert.equal(typeof caps.inPrismRuntimeComplete,'boolean');
 assert.equal(typeof caps.graphicalAuthoringOnly,'boolean');
 assert.equal(caps.inPrismRuntimeComplete,declared.inPrismRuntimeComplete);
 assert.equal(caps.graphicalAuthoringOnly,declared.graphicalAuthoringOnly);
 assert.equal(rules.inPrismRuntimeComplete,caps.inPrismRuntimeComplete);
 if(unresolved||Object.keys(lib.handlers||{}).length){
   assert.equal(caps.inPrismRuntimeComplete,false);
   assert.equal(caps.graphicalAuthoringOnly,false);
 }
 return {...identify(raw,component),type:'prism.independent.candidate-inspection.v1',parent:source.parentRevision,version:source.version,
   bundleSha256:sha(raw),bundleBlake3:b3(raw),source:sourceID,library:source.library,kernelSha256:sha(wasm),
   ruleTable:rules.kappa,ui:modelKappa,structuralChecksPassed:true,assets:Object.keys(a).length,
   built,eventGraph,controls:controls.length,interactions:ui.interactions.length,
   inventories:{browser:trust.browser.length,machine:trust.machine.length,standards:trust.standards.length},
   unresolved:{libraryFunctions:unresolved,legacyFunctions:lib.kernel.functions.slice(0,434).filter(f=>!f.derive||f.fragments).length,compilerFunctions:lib.kernel.functions.slice(434).filter(f=>!f.derive||f.fragments).length,handlerBodies:Object.keys(lib.handlers||{}).length,
       runtimeComplete:caps.inPrismRuntimeComplete,graphicalAuthoringOnly:caps.graphicalAuthoringOnly},
   releaseReady:false,missingEvidence:[...pending,'independent user and machine journey observations','publisher directory binding verification','publisher activation and rollback']};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=check(fs.readFileSync(process.argv.find((a,i)=>i>=2&&!a.startsWith('--'))||'build/bundle.json','utf8'));
 console.log(JSON.stringify(report,null,2));
 if(!report.releaseReady&&!process.argv.includes('--candidate'))process.exitCode=2;
}

export function checkModelValues(parent,raw){
 assert.equal(sha(parent),'1e2bd152ac9263009e9005980b82188e65a5d955732930051d140fa2254a1b5c');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 verifyLinked(lib.kernel,offered,true,true);
 const input=prior['compiler.modelInput'].output;
 const selected={$input:'selection'},kind={$get:[selected,'kind']};
 const choose=(type,v,other)=>({$branch:[{$equal:[kind,type]},{kind:'document',value:{$json:v}},other]});
 const readSource=key=>({$observe:[key,{$input:'source'}]});
 input.value={$let:[['selection',input.value],
   choose('context',readSource('context'),choose('contracts',readSource('contracts'),
     choose('exports',readSource('exports'),choose('document',{$get:[selected,'value']},selected))))]};
 const cases=prior['compiler.intrinsicCatalog'].output.$let[1].$with[0].$data.operators.$model.body[2];
 for(const key of ['context','contracts','exports'])delete cases[key];
 cases.document=['json_parse',['bindingText','value']];
 const fn=lib.kernel.functions[490];
 fn.observers=modelProviders(lib.kernel);
 fn.layouts=[linkedPins.valuesInput];
 lib.kernel.functions[496].layouts=[linkedPins.valuesCatalog];
 const expected=transportFromModels(base,source,lib,Object.keys(prior).at(-1),[],Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'values-trial',edits});
}

import {componentPin,writerPin,writerPorts} from './assembly-rules.mjs';
export const checkWriter=(parent,raw)=>checkAssembly(parent,raw,'writer-trial');
export const checkComponents=(parent,raw)=>checkAssembly(parent,raw,'components-trial');
function checkAssembly(parent,raw,profile){
 assert.equal(sha(parent),'34171b671ec23bb95fe2a353a8ff1d7531bf0c768728675e72bc62f855414fa8');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 const last=Object.keys(prior).at(-1),added=[],catalog='compiler.intrinsicCatalog';
 const pin=profile==='components-trial'?componentPin:writerPin;
 const ports=writerPorts(offered[catalog],offered,profile);
 if(profile==='components-trial'){
   assert.deepEqual(lib.kernel.functions.flatMap((f,i)=>f.body?.split('\n').includes('call 560')?[i]:[]),[528]);
   assert.ok(!lib.kernel.exports.some(([,kind,id])=>kind===0&&id===560));
 }
 for(const {slot,type,port,definition} of ports){
   assert.ok(lib.kernel.functions[slot].body&&!Object.hasOwn(prior,port.service));
   if(slot===594){
     assert.equal(lib.kernel.functions[slot].type,18);
     assert.deepEqual(lib.kernel.functions.flatMap((f,i)=>f.body?.split('\n').includes('call 625')?[i]:[]),[534]);
     assert.ok(!lib.kernel.exports.some(([,kind,id])=>kind===0&&id===625));
     assert.deepEqual(lib.kernel.types[type],[['i32','i32','i32'],['i32']]);
   }else assert.equal(lib.kernel.functions[slot].type,type);
   assert.deepEqual(offered[port.service],definition);
   prior[port.service]=definition;
   lib.kernel.functions[slot]={type,derive:'projection',...port};
   added.push(port.service);
   if(port.action!=='return')prior[catalog].actions.actions[port.action]=offered[catalog].actions.actions[port.action];
 }
 assert.equal(b3(canonical(prior[catalog])),'blake3:'+pin);
 lib.kernel.functions[496].layouts=[pin];
 const expected=transportFromModels(base,source,lib,last,added,Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile,edits});
}

import {corePins,corePort,binaryLinks} from './core.mjs';
export function checkCore(parent,raw){
 assert.equal(sha(parent),'90e53683bd25cfba3017db523250ca295441ca7e117d9321c19c110242144987');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 const last=Object.keys(prior).at(-1),catalog='compiler.intrinsicCatalog',resolver='compiler.intrinsicBindings';
 const {definition,port,slot,type}=corePort(lib.kernel,offered);
 assert.ok(lib.kernel.functions[slot].body);
 assert.equal(lib.kernel.functions[slot].type,type);
 assert.equal(lib.kernel.imports.length,31);
 const declared=prior[resolver].output.bindings[0][1].$data;
 const table=prior[catalog].output.$let[1].$with[0].$data.ports;
 for(const [member,id] of Object.entries(binaryLinks)){
   const f=lib.kernel.functions[id-31],key='link.'+member;
   assert.deepEqual([f.derive,f.name],['span',member]);
   assert.ok(!declared[key]&&!table[key]);
   declared[key]=table[key]={origin:'generated',derive:'span',field:'name',member,signature:lib.kernel.types[f.type]};
 }
 prior[catalog].actions.actions[port.action]=offered[catalog].actions.actions[port.action];
 prior[port.service]=definition;
 lib.kernel.functions[slot]={type,derive:'projection',...port};
 lib.kernel.functions[496].layouts=[corePins.catalog];
 lib.kernel.functions[497].layouts=[corePins.resolver];
 verifyLinked(lib.kernel,prior,true,true,'core-trial');
 const expected=transportFromModels(base,source,lib,last,[port.service],Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'core-trial',edits});
}

import {evaluatorPins,evaluatorPort} from './core.mjs';
export function checkEvaluator(parent,raw){
 assert.equal(sha(parent),'40e57bacf0fb0fb3ca2d22a89e7deb3faa22753a3af07982167cdd11be743f2a');
 const base=JSON.parse(parent),child=JSON.parse(raw);
 const read=(b,n)=>JSON.parse(b.assets[pathFor('prism-'+n)].bodyText);
 const source=read(base,'workspace-source'),lib=read(base,'runtime-library');
 const prior=source.runtime.services,offered=read(child,'workspace-source').runtime.services;
 const last=Object.keys(prior).at(-1),catalog='compiler.intrinsicCatalog';
 const {definition,port,slot,type}=evaluatorPort(lib.kernel,offered);
 assert.ok(lib.kernel.functions[slot].body);
 prior[catalog].actions.actions[port.action]=offered[catalog].actions.actions[port.action];
 prior[port.service]=definition;
 lib.kernel.functions[slot]={type,derive:'projection',...port};
 lib.kernel.functions[496].layouts=[evaluatorPins.catalog];
 verifyLinked(lib.kernel,prior,true,true,'evaluator-trial');
 const expected=transportFromModels(base,source,lib,last,[port.service],Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'evaluator-trial',edits});
}
// Offline development installation. Its exact transport and model inputs are
// frozen separately from the authority used for production admission.
export function checkFactorSeed(raw){
 assert.equal(sha(raw),'bc2f28619e68a5ad4014500b51c0b098eb3b3840be5b21f79d46b37992c9ca61');
 const seed=JSON.parse(raw);
 assert.equal(sha(seed.assets[pathFor('prism-workspace-source')].bodyText),'5f224f137aa16818d22e76d22894400076496ad651b58dba0173fa05fb5a5a93');
 assert.equal(sha(seed.assets[pathFor('prism-runtime-library')].bodyText),'01a79189582f8f0ba3fee035db4b6ccfda1ed1f28779574b09c1354b9face836');
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
   {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,seed,{profile:'evaluator-trial',edits,factor:{edits:[],originals:{}}});
}
import {installFactor} from './factor.mjs';
export function checkFactorChild(seed,raw,intents){
 return checkFactored(seed,raw,intents,false);
}
export function checkColumnContracts(seed,raw,intents){
 return checkFactored(seed,raw,intents,true);
}
function checkFactored(seed,raw,intents,columns){
 assert.equal(sha(seed),'bc2f28619e68a5ad4014500b51c0b098eb3b3840be5b21f79d46b37992c9ca61');
 const base=JSON.parse(seed),child=JSON.parse(raw);
 const source=JSON.parse(base.assets[pathFor('prism-workspace-source')].bodyText);
 const lib=JSON.parse(base.assets[pathFor('prism-runtime-library')].bodyText);
 const last=Object.keys(source.runtime.services).at(-1);
 const originals={},applied=[],added=[];
 for(const intent of intents){
   assert.deepEqual(intent,{op:'defineProjection',value:intent.value});
   const {source:service}=intent.value;
   assert.ok(!Object.hasOwn(originals,service));
   originals[service]=source.runtime.services[service];
   added.push(installFactor(source,lib,intent.value));applied.push(intent.value);
 }
 if(columns){
   // Reconstruct the shared schema and its three projections from the pinned
   // parent. Preserve all enumerated choices, lengths and closed properties.
   const affected=['record.fields.v1','observer.arguments.v1','expression.dispatch.v1','catalog.media.v1',
     'application.render.v1','verification.subjects.v1','audit.rules.v1','expression.planning.v1'];
   const update=edits=>{
     const variants=edits.items.allOf[2].then.properties.value.oneOf;
     for(const key of affected){
       const [v,...extra]=variants.filter(x=>x.properties.contract.const===key);
       assert.equal(extra.length,0);
       const field=v.properties.columns;
       assert.deepEqual(field,{type:'array',enum:field.enum});
       assert.ok(field.enum.every(row=>row.length&&row.every(x=>typeof x==='string')));
       field.items={type:'string'};
     }
   };
   update(source.graph.contextSchema.properties.edits);
   const manifest=base.assets['/mcp-manifest.json'],context=base.assets[pathFor('agent-operating-context')];
   const m=JSON.parse(manifest.bodyText),c=JSON.parse(context.bodyText);
   const schema=name=>m.tools.find(t=>t.name===name).inputSchema;
   update(schema('prism_compile').then.properties.context.properties.edits);
   update(schema('prism_workspace_draft').properties.edits);
   update(c.workspaceGraph.contextSchema.properties.edits);
   manifest.bodyText=JSON.stringify(m);context.bodyText=JSON.stringify(c);
 }
 const expected=transportFromModels(base,source,lib,last,added,Buffer.from(child.wasmBase64,'base64'));
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 return inspectExpected(raw,expected,{profile:'evaluator-trial',edits,factor:{edits:applied,originals}});
}

// The development compiler may install only named, side-effect-free counts
// and combinations. Both ancestors are independently pinned.
import {installMeasure} from './measure.mjs';
export function measureProfile(predecessor,measures){
 let originals;
 if(predecessor!==undefined){
   assert.equal(sha(predecessor),'bc2f28619e68a5ad4014500b51c0b098eb3b3840be5b21f79d46b37992c9ca61');
   originals=JSON.parse(JSON.parse(predecessor).assets[pathFor('prism-workspace-source')].bodyText).runtime.services;
 }
 const edits=[{contract:'extract.read.v1',name:'EncodedAsset',field:'bodyBase64'},
    {contract:'extract.read.v1',name:'TextAsset',field:'bodyText'}];
 const factor={edits:[
    {contract:'factor.record.v1',name:'DraftArguments',source:'compiler.privateRequest',columns:['arguments']},
    {contract:'factor.record.v1',name:'BuildLineage',source:'compiler.reviewSubject',columns:['sourceBlake3','kernelSha256','version']}
 ],originals,measures};
 return {profile:'evaluator-trial',edits,factor};
}
export function checkMeasures(predecessor,seed,raw,intents){
 assert.equal(sha(seed),'4c83e1344da8f2e7188202ba4210bb1139251b35a0397fb9e01dd26cbd51273c');
 const base=JSON.parse(seed);
 const profile=measureProfile(predecessor,intents);
 if(!intents.length)return inspectExpected(raw,base,profile);
 const source=JSON.parse(base.assets[pathFor('prism-workspace-source')].bodyText);
 const lib=JSON.parse(base.assets[pathFor('prism-runtime-library')].bodyText);
 const last=Object.keys(source.runtime.services).at(-1);
 const added=intents.map(intent=>installMeasure(source,lib,intent));
 const expected=transportFromModels(base,source,lib,last,added,Buffer.from(JSON.parse(raw).wasmBase64,'base64'));
 return inspectExpected(raw,expected,profile);
}

// Reconstruct the driver blocks from the reviewed installation and only the
// typed edits supplied to the reviewer. No emitted JS from a child is trusted.
import {installDecisions} from './decisions.mjs';
import {replaySeed} from './replay.mjs';
export function deriveDecisions(seed,edits){
 assert.equal(sha(seed),'9b3cdd70d759a54309e1bc211f95b428d22ec65d962b9a9eaae8069cbf8f555d');
 return deriveDrawer(seed,edits);
}
export function deriveReplay(seed,edits){
 assert.equal(sha(seed),replaySeed);
 return deriveDrawer(seed,edits);
}
function deriveDrawer(seed,edits,history=[]){
 const base=JSON.parse(seed),read=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const source=read('prism-workspace-source'),lib=read('prism-runtime-library');
 const before=sections(source,lib.drivers).browserBindings;
 installDecisions(lib,edits,history);
 const after=sections(source,lib.drivers).browserBindings;
 const browser=base.assets['/manager-app.js'];
 assert.equal(browser.bodyText.split(before).length,2);
 browser.bodyText=browser.bodyText.replace(before,()=>after);
 const app=read('prism-app-bundle-manifest');
 app.entries['/manager-app.js']=b3(browser.bodyText);
 base.assets[pathFor('prism-app-bundle-manifest')].bodyText=JSON.stringify(app);
 return transportFromModels(base,source,lib,Object.keys(source.runtime.services).at(-1),[],Buffer.from(base.wasmBase64,'base64'));
}
export function checkDecisions(predecessor,seed,raw,edits){
 return inspectExpected(raw,deriveDecisions(seed,edits),decisionProfile(predecessor,edits));
}
export function checkReplay(predecessor,seed,raw,edits){
 const profile=decisionProfile(predecessor,edits);
 profile.factor.replay=true;
 return inspectExpected(raw,deriveReplay(seed,edits),profile);
}
function decisionProfile(predecessor,edits){
 const previous=['services:Build compiler','dependencies:Links compiler','sum:Volume Build Links','maximum:Larger Build Links','arguments:Slots compiler']
   .map(s=>{const [key,value]=s.split(':');return {op:'defineProjection',value,control:'measure.'+key}});
 const profile=measureProfile(predecessor,previous);
 profile.factor.decisions=edits;
 return profile;
}

// Derive the governed flow-policy trial from a pinned parent and typed intent.
// No candidate-supplied graph, caller layout, kernel or output participates.
export function deriveContracts(seed,edits,assemble,forms=false){
 assert.equal(sha(seed),forms?'4a0f7619ddc14926af29ae5bdc022890e622e9f4c2b4126aa6d0de7373a7470b':'5a356d22e582ecfab07875a8bec155a9e6d0a288d09fcd8ebe2e9693b1d34c20');
 const base=JSON.parse(seed),read=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const source=read('prism-workspace-source'),lib=read('prism-runtime-library');
 const {contracts,fields}=source.graph.authoring;
 assert.deepEqual(contracts,{});
 const file=pathFor('flow-control-model'),policy=source.models[file].backpressurePolicy;
 const flag=k=>'setFlowPolicy/'+k;
 const limits=['minCredits','initialCredits','maxCredits'];
 for(const edit of edits){
   const {op,control,value}=edit;
   assert.deepEqual(edit,{op,control,value});
   assert.match(control,/^[A-Za-z]{1,32}$/);
   assert.ok(!['prototype','constructor'].includes(control));
   if(op==='defineContract'){
     assert.ok(!Object.hasOwn(contracts,control)&&Object.keys(contracts).length<16);
     assert.ok(Array.isArray(value)&&value.length>0&&value.length<=4&&new Set(value).size===value.length);
     for(const key of value){
       const field=limits.find(k=>flag(k)===key);
       assert.ok(field,'Requires separate review for other field types');
       assert.equal(fields[key].type,'integer');
       assert.deepEqual(fields[key].edit,{op:'setFlowPolicy',field});
     }
     contracts[control]={type:'integer',targets:value};
   }else{
     assert.equal(op,'applyContract');assert.ok(Object.hasOwn(contracts,control));
     assert.ok(Number.isInteger(value)&&value>=1&&value<=128);
     for(const key of contracts[control].targets){
       policy[key.slice(flag('').length)]=value;
       assert.ok(policy.minCredits<=policy.initialCredits&&policy.initialCredits<=policy.maxCredits);
     }
   }
 }
 const context=read('agent-operating-context');
 context.workspaceGraph.authoring=source.graph.authoring;
 base.assets[pathFor('agent-operating-context')].bodyText=JSON.stringify(context);
 const flow=read('flow-control-model');delete flow.modelKappa;
 flow.backpressurePolicy=policy;
 flow.modelKappa=b3(canonical(flow));
 base.assets[file].bodyText=JSON.stringify(flow);
 return transportFromModels(base,source,lib,Object.keys(source.runtime.services).at(-1),[],assemble??Buffer.from(base.wasmBase64,'base64'));
}
export function contractProfile(predecessor,forms=false){
 const profile=decisionProfile(predecessor,[{op:'defineProjection',value:'prism-testnet',control:'drawer.core'}]);
 profile.factor.replay=true;profile.factor.contracts=true;
 if(forms)profile.factor.forms=true;
 return profile;
}
export function checkContracts(predecessor,seed,raw,edits,forms=false){
 const bytes=Buffer.from(JSON.parse(raw).wasmBase64,'base64');
 return inspectExpected(raw,deriveContracts(seed,edits,bytes,forms),contractProfile(predecessor,forms));
}

// Independently derive private review builds on the clean form installation.
// Only the drawer assignment may be changed by these test intents.
export function reviewReceiptBuild(predecessor,seed,edits){
 assert.equal(sha(seed),'24e54f036996e8dfd7cad41c0f773c0643c4dd45eafcca320bd0c54565d1da45');
 const profile=contractProfile(predecessor,true);
 profile.factor.receipts=true;
 const prior=profile.factor.decisions;
 const bundle=deriveDrawer(seed,edits,prior);
 profile.factor.decisions=[...prior,...edits];
 const raw=JSON.stringify(bundle);
 if(!edits.length)assert.ok(raw===seed,'Installation drift');
 return {raw,report:inspectExpected(raw,bundle,profile)};
}

// The reviewer supplies intent independently. A draft cannot select an
// implementation, invent new effects or change an installed guard.
import {installed,resolveRules,manifestProgram} from './manifest-rules.mjs';
export function manifestProfile(prior,relations=false){
 const profile=contractProfile(prior,true);
 if(relations==='policy'){Object.assign(profile.factor,{policy:true,rangeRows:true});relations='recovery'}
 profile.factor.receipts=true;
 profile.factor.manifest=true;
 if(relations)profile.factor.relations=true;
 if(relations==='records'||relations==='recovery')Object.assign(profile.factor,{parts:true,records:true});
 if(relations==='recovery')profile.factor.recovery=true;
 return profile;
}
export function deriveManifest(seed,edits,assemble,relations=false){
 const policy=relations==='policy',recovery=policy||relations==='recovery',records=recovery||relations==='records';
 assert.equal(sha(seed),policy?policySeed:recovery?recoverySeed:records?uploadSeed:relations?relationSeed:installed);
 const base=JSON.parse(seed),read=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const src=read('prism-workspace-source'),lib=read('prism-runtime-library');
 const prior=relations?resolveRules([
   {op:'defineContract',control:'PartSequence',value:['manifest/order','manifest/size']},
   {op:'defineContract',control:'FileIntegrity',value:['manifest/total','manifest/digest']}
 ]):{};
 if(records)Object.assign(prior,reviewBindings(relationSeed,[
   {op:'defineContract',control:'LibraryAgreement',value:['plan.libraryBlake3','receipt.libraryBlake3']},
   {op:'defineContract',control:'ParentSource',value:['plan.baseSource','checkpoint.baseSource']}
 ]));
 if(recovery){
   if(!policy)authorizedEdits(sha(seed),edits);
   Object.assign(prior,reviewRecords(uploadSeed,[
    {op:'defineContract',control:'PartReceipt',value:['upload/path','upload/chunkIndex','upload/rawBytes','upload/blake3']},
    {op:'defineContract',control:'DraftTarget',value:['upload/contentType','upload/chunkCount','upload/draftId','upload/targetVersion']}
   ],prior));
 }
 if(policy)Object.assign(prior,resolveRecords([
   {op:'defineContract',control:'PartPosition',value:['upload/path','upload/chunkCount','upload/chunkIndex']},
   {op:'defineContract',control:'PartVersion',value:['upload/blake3','upload/targetVersion']}
 ],prior));
 assert.deepEqual(src.graph.authoring.contracts,prior);
 const next=policy?reviewPolicy(sha(seed),edits,prior):recovery?resolveRecords(edits,prior):records?reviewRecords(sha(seed),edits,prior):relations?{...prior,...reviewBindings(sha(seed),edits)}:resolveRules(edits);
 return renderReviewedContracts(base,src,lib,next,assemble);
}
function renderReviewedContracts(base,src,lib,contracts,assemble){
 const read=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const before=manifestProgram(src);
 const old=src.graph.authoring.fields['ceiling/chunkCount']&&sections(src,lib.drivers);
 src.graph.authoring.contracts=contracts;
 if(old){
   const updated=sections(src,lib.drivers);
   for(const [name,path] of [['browserBindings','/manager-app.js'],['issuerBindings','/artifacts/edge-translator-shim.js']]){
     const asset=base.assets[path];
     assert.equal(asset.bodyText.split(old[name]).length,2);
     asset.bodyText=asset.bodyText.replace(old[name],()=>updated[name]);
   }
 }
 const browser=base.assets['/manager-app.js'];
 assert.ok(before&&browser.bodyText.split(before).length===2);
 browser.bodyText=browser.bodyText.replace(before,()=>manifestProgram(src));
 const app=read('prism-app-bundle-manifest');
 app.entries['/manager-app.js']=b3(browser.bodyText);
 base.assets[pathFor('prism-app-bundle-manifest')].bodyText=JSON.stringify(app);
 const context=read('agent-operating-context');
 context.workspaceGraph.authoring=src.graph.authoring;
 base.assets[pathFor('agent-operating-context')].bodyText=JSON.stringify(context);
 return transportFromModels(base,src,lib,Object.keys(src.runtime.services).at(-1),[],assemble);
}
// Read expected edits from the reviewer's input, never the generated asset.
// This checks technical equivalence. It grants no release or publisher authority.
export function inspectPrivatePolicy(prior,seed,raw,intent){
 assert.equal(sha(seed),policySeed);
 const {edits}=intent;
 assert.deepEqual(intent,{base:policySeed,edits});
 assert.ok(Array.isArray(edits)&&edits.length>0&&edits.length<=16);
 const base=JSON.parse(seed);
 const read=name=>JSON.parse(base.assets[pathFor(name)].bodyText);
 const src=read('prism-workspace-source'),lib=read('prism-runtime-library');
 const contracts=resolvePolicy(src.graph.authoring.contracts,edits);
 const expected=renderReviewedContracts(base,src,lib,contracts,Buffer.from(JSON.parse(raw).wasmBase64,'base64'));
 const report=inspectExpected(raw,expected,manifestProfile(prior,'policy'));
 assert.equal(report.releaseReady,false);
 return {bundle:report.bundleSha256,subject:report.reviewSubjectBlake3,assets:report.assets,
    byteIdentical:report.built.byteIdentical,authorized:false,releaseReady:false};
}
export function checkManifest(prior,seed,raw,edits,relations=false){
 const expected=deriveManifest(seed,edits,Buffer.from(JSON.parse(raw).wasmBase64,'base64'),relations);
 return inspectExpected(raw,expected,manifestProfile(prior,relations));
}

// One additional development root, restricted to a capacity test. Use the
// previous reviewed models as the reference for every unaffected field.
export function reviewContextParts(predecessor,parent,seed,full,kernel){
 assert.equal(sha(parent),'125c8e2888d69f82bcb5a4e9b814a9c7f145a93d332ce79824fd6b1530435f61');
 assert.equal(sha(seed),'fba564ab5297e647c757b522438a5369fa0b2edcd822d0ba10e465980c2beb67');
 const base=JSON.parse(seed),prior=JSON.parse(parent);
 const asset=(n,d=base)=>JSON.parse(d.assets[pathFor(n)].bodyText);
 const src=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const old=asset('prism-workspace-source',prior),oldLib=asset('prism-runtime-library',prior);
 for(const [slot,name] of [[153,'resource.resolve'],[466,'compiler.planeDocument'],[490,'compiler.modelInput']]){
   assert.equal(lib.kernel.functions[slot].service,name);
   old.runtime.services[name]=src.runtime.services[name];
   oldLib.kernel.functions[slot].layouts=lib.kernel.functions[slot].layouts;
 }
 old.library=src.library;
 assert.ok(JSON.stringify(old)===JSON.stringify(src),'Unrelated model changes');
 assert.ok(JSON.stringify(oldLib)===JSON.stringify(lib),'Unrelated library changes');
 for(const p of ['/artifacts/agent-operating-context.json','/manager-app.js','/mcp-manifest.json'])
    assert.equal(sha(base.assets[p].bodyText),sha(prior.assets[p].bodyText));
 const profile=manifestProfile(predecessor,true);
 profile.factor.parts=true;
 if(!full)return inspectExpected(seed,base,profile);
 const edits=[
   ['Parent','plan.parentRevision','receipt.parentRevision'],['NextSource','plan.sourceBlake3','checkpoint.resultSource'],
   ['Base','binding.baseSource','plan.baseSource'],['Draft','header.candidateRevision','checkpoint.resultSource'],
   ['Program','binding.libraryBlake3','plan.libraryBlake3'],['Release','header.releaseKappa','plan.bundleBlake3'],
   ['Checkpoint','binding.checkpointBlake3','preview.checkpointBlake3'],['Subject','binding.reviewSubjectBlake3','plan.reviewSubjectBlake3'],
   ['Version','header.targetVersion','binding.targetVersion'],['Description','header.summary','binding.summary'],
   ['Kind','header.kind','policy.type'],['Expected','binding.parentRevision','header.expectedRevision']
 ].map(([control,...value])=>({op:'defineContract',control,value}));
 const reviewed=resolveRelations(edits,src.graph.authoring.contracts);
 const expected=renderReviewedContracts(base,src,lib,reviewed,(k,s)=>{
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
    asset('runtime-capabilities'),JSON.parse(base.assets['/simd-lowering-manifest.json'].bodyText),
    s.graph.identityKeys,base.manifest.admissionKernelVersion,resolved,x=>bytes=x,profile);
   assert.ok(bytes);return bytes;
 });
 return inspectExpected(JSON.stringify(expected),expected,profile);
}

// Reconstruct the new range representation only from the reviewed parent.
// The draft supplies neither rows nor operand addresses to the reviewer.
export function checkRangeRows(predecessor,parent,raw){
 assert.equal(sha(parent),'b39056e0a860806fc2c1b7d55427e190e3cdf3c89508b01b3604cda21af70d5e');
 const base=JSON.parse(parent),asset=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const name='compiler.rangePlan',service=source.runtime.services[name];
 let count=0,reads=0;
 const convert=(key,v)=>{
   if(key==='rows'){
     return v.map(r=>{
       const tuple=[r.op,r.args||[]];
       if(r.value!==undefined)tuple.push(r.value);
       const full={op:tuple[0]};
       if(tuple[1].length)full.args=tuple[1];
       if(tuple.length===3)full.value=tuple[2];
       assert.deepEqual(full,r);
       count++;return tuple;
     });
   }
   if(v?.$get?.[0]?.$input==='node'){
     const index={op:0,args:1,value:2}[v.$get[1]];
     assert.ok(Number.isInteger(index));reads++;
     return {$item:[v.$get[0],index]};
   }
   return v;
 };
 const rule=source.runtime.services[name]=JSON.parse(JSON.stringify(service,convert));
 assert.deepEqual([count,reads],[5161,55]);
 const slot=lib.kernel.functions[510];assert.equal(slot.service,name);
 slot.layouts=[b3(canonical(rule)).slice(7)];
 const bytes=Buffer.from(JSON.parse(raw).wasmBase64,'base64');
 const expected=transportFromModels(base,source,lib,Object.keys(source.runtime.services).at(-1),[],bytes);
 const profile=manifestProfile(predecessor,'recovery');profile.factor.rangeRows=true;
 return inspectExpected(raw,expected,profile);
}

// Review a typed operation graph against an independently supplied intent.
// The subject remains offline and carries no approval to publish.
import {composeSeed,installCompositions} from './compose.mjs';
const releaseSeeds=new Map([['protocol',protocolSeed],['sealed',sealedSeed],['cuts',cutSeed],['statements',statementSeed]]);
export function compositionProfile(prior,edits,scoped=false){
 const profile=manifestProfile(prior,'policy');
 profile.factor.compose=edits;
 if(releaseSeeds.has(scoped))profile.factor.statementChecks=scoped;
 if(scoped)profile.factor.interfaces=profile.factor.statementChecks?'route':scoped;
 return profile;
}
export function deriveComposition(seed,intent,assemble,scoped=false){
 const approved=releaseSeeds.get(scoped)??(scoped==='route'?routeSeed:scoped?interfaceSeed:composeSeed);
 assert.equal(sha(seed),approved);
 assert.deepEqual(intent,{base:approved,edits:intent.edits});
 const base=JSON.parse(seed),read=n=>JSON.parse(base.assets[pathFor(n)].bodyText);
 const src=read('prism-workspace-source'),lib=read('prism-runtime-library');
 const last=Object.keys(src.runtime.services).at(-1);
 if(releaseSeeds.has(scoped))scoped='route';
 const added=installCompositions(src,lib,intent.edits,scoped);
 return transportFromModels(base,src,lib,last,added,assemble,scoped==='route');
}
export function inspectComposition(prior,seed,raw,intent,scoped=false){
 const expected=deriveComposition(seed,intent,Buffer.from(JSON.parse(raw).wasmBase64,'base64'),scoped);
 const report=inspectExpected(raw,expected,compositionProfile(prior,intent.edits,scoped));
 assert.equal(report.releaseReady,false);
 return report;
}
