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
export function check(raw){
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
 assert.ok(text('/artifacts/edge-translator-shim.js')===[lib.drivers.edgeHost[0],JSON.stringify(directory),lib.drivers.edgeHost[1],JSON.stringify(issuer),lib.drivers.edgeHost[2],JSON.stringify(source.runtime.interop),lib.drivers.edgeHost[3]].join(""));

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
   assert.equal(a[path].bodyBase64,bodyBase64);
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
 const built=rebuild(lib.kernel,ui.builtInPrisms,source.graph.transport.partBytes,wasm,caps,vectors,source.graph.identityKeys,trust.kernel,source);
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
 exact(controls,trust.controls);
 const config=JSON.parse(nodes.get('uor-model').childNodes[0].value);
 const cases=source.runtime.services['testnet.inventory'].output.$cases;
 assert.equal(cases.length,52);
 assert.deepEqual(config.testnet,{cases:cases.length,definitions:b3(JSON.stringify(cases.map(c=>b3(canonical(c))))),
   ruleTableKappa:rules.kappa,ranks:rules.ranks.length,closureGates:asset('agent-operating-context').closureGates,kernelVersion:trust.kernel});
 assert.equal(config.modelKappa,modelKappa);assert.equal(config.releaseMeta.kernelSha256,sha(wasm));
 assert.equal(doc('/manifest.webmanifest').name,source.title);
 const js=text('/manager-app.js'),sw=text('/sw.js');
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
