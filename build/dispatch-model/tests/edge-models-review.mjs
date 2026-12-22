import {probeEffects} from './edge-effect-probes.mjs';
// Review the model-derived edge routing, authorization and response policy for
// the current development distribution. Fixture run only: no publisher claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,fixtureDirectory} from './runtime.mjs';
import {parseWat,printWat} from '../verifier/wat.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {edgeInventory,edgeModule,summarizeGateway,summarizeResponseRoutes} from '../verifier/edge-decisions.mjs';
import {inspectGateway,services as gatewayServices} from '../verifier/gateway.mjs';
import {inspectResponses,services as responseServices,examples as responseExamples,initialize,readResponse} from '../verifier/response-routes.mjs';
import {responses} from '../verifier/response.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const read=path=>fs.readFileSync(new URL(path,import.meta.url));
const childBytes=read('../build/handoff-files-child.json');
const bundle=JSON.parse(childBytes);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const expectedSource=bundle.manifest.sourceBlake3;
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;

// 1. Inventory edge decisions against the emitted host interface.
const inventory=edgeInventory(bundle);
assert.equal(inventory.type,'prism.edge.decision-inventory.v1');
assert.equal(inventory.bundleSha256,sha(childBytes));
assert.equal(inventory.kernelSha256,bundle.manifest.sha256);
assert.equal(inventory.hostInterface.interfaceSha256,'528c59126408d485207f5fa957651ac90abf9a80ead9d25ec551e979ea20d507');
assert.equal(inventory.hostInterface.imports,31);
assert.equal(inventory.hostInterface.exports,18);
assert.equal(inventory.hostInterface.memoryPages,269);
assert.deepEqual(inventory.hostInterface.allowedDriverEffects,
  ['dom','window-navigator','local-storage','indexed-db','cache-storage','fetch','webcrypto','webassembly','worker','event-stream','timers','history-hash-routing','clipboard']);
assert.deepEqual({dom:inventory.hostInterface.edgeDriverEffects.dom,fetch:inventory.hostInterface.edgeDriverEffects.fetch,
  webcrypto:inventory.hostInterface.edgeDriverEffects.webcrypto,indexedDb:inventory.hostInterface.edgeDriverEffects['indexed-db'],
  timers:inventory.hostInterface.edgeDriverEffects.timers},
  {dom:16,fetch:4,webcrypto:18,indexedDb:3,timers:3});
assert.equal(inventory.module.path,edgeModule);
assert.equal(inventory.module.sha256,'c03fe71e49ee801c95d60dedfdb28c1537e7a7228a68ac4b803d4a214ddaf821');
assert.equal(inventory.module.callbacks,191);
assert.equal(inventory.module.library,190);
assert.equal(inventory.module.mixed,1);
assert.equal(inventory.module.entries.length,17);
const modelTargets=inventory.module.entries.filter(row=>row.category==='model-target');
assert.deepEqual(modelTargets.map(row=>row.entry).sort(),['DELEGATION_LEDGER_SUFFIX','ISSUER','INTEROP','PRIVATE_DIRECTORY',
  'execEffect','rekorPostJson','renderBootstrapAnchorHtml','runKernelRequest','serveGraphPreview','signDraftContent'].sort());
assert.equal(modelTargets.reduce((n,row)=>n+row.callbacks,0),135);
assert.equal(inventory.module.entries.reduce((n,row)=>n+row.callbacks,0),191);
assert.ok(inventory.decisions.count>=70);
assert.equal(inventory.decisions.count,Object.values(inventory.decisions.byPrefix).reduce((a,b)=>a+b,0));
assert.equal(new Set(inventory.decisions.services.map(row=>row.service)).size,inventory.decisions.count);
for(const name of ['request.route','edge.response','edge.authorize','gateway.request','gateway.discovery','mcp.dispatch','mcp.gateway','ingress.request','response.media','response.rules','oauth.session','access.effectiveRank','capability.verify','resource.resolve'])
  assert.ok(inventory.decisions.services.some(row=>row.service===name),name);
for(const name of ['request.route','mcp.gateway','rpc.success','http.sessionHeaders'])
  assert.ok(inventory.decisions.editable.includes(name),name);
for(const name of ['ingress.request','response.media','response.rules','edge.response','edge.authorize'])
  assert.ok(inventory.decisions.services.find(row=>row.service===name).layoutPinned,name);
assert.equal(inventory.examples.gateway.count,72);
assert.equal(inventory.examples.response.count,54);
assert.ok(inventory.examples.gateway.cases.some(row=>row.rpcMethod==='resources/read'&&row.hasDirectory));
assert.ok(inventory.examples.gateway.cases.some(row=>row.readerRole==='maintainer'));
assert.ok(inventory.examples.response.cases.some(row=>row.hasAppArgs&&row.hasDelta));

// Execute the independent gateway and response examples on both engines.
const exportNames=[...gatewayServices,...responseServices,'edge.response'];
const wat=printWat(Buffer.from(bundle.wasmBase64,'base64'),18<<20);
const exportsText=exportNames.map(name=>{
  const slot=kernel.functions.findIndex(row=>row.service===name);
  assert.ok(slot>=0,'Unknown edge service '+name);
  return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
}).join('\n');
const injected=parseWat(wat.slice(0,wat.lastIndexOf(')'))+exportsText+')',18<<20);
const engineReports=[];
for(const portable of [false,true]){
  const env=host.createHostEnv();
  const instance=await host.instantiateKernel(portable?{parsed:host.parseWasmPortable(injected)}:await host.compileKernel(injected),env.imports);
  env.attach(instance);
  const memory=instance.exports.memory,store=x=>env.alloc(x),get=x=>env.get(x),lookup=name=>instance.exports[name];
  assert.equal(memory.buffer.byteLength,inventory.hostInterface.memoryPages*65536);
  const gatewayChecks=inspectGateway(memory,store,get,lookup);
  const responseChecks=inspectResponses(memory,store,get,lookup);
  const gateway=summarizeGateway(memory,store,get,lookup);
  const routes=summarizeResponseRoutes(memory,store,get,lookup,initialize,readResponse,responseExamples);
  const scope=responses({invoke:input=>env.get(instance.exports['edge.response'](env.alloc(input))),memory,store,get});
  assert.equal(gatewayChecks,72);
  assert.equal(responseChecks,54);
  assert.equal(gateway.cases,72);
  assert.equal(routes.cases,54);
  assert.equal(scope.length,48);
  assert.deepEqual(gateway.statuses,{200:28,400:3,401:1,403:1,404:6,null:33});
  assert.deepEqual(gateway.codes,{'-32602':3,'-32002':1,'-32003':1,'-32004':3,'-32601':2,'-32001':1});
  assert.deepEqual(routes.statuses,{200:45,403:1,404:2,406:1,null:5});
  assert.deepEqual(routes.codes,{not_found:2,UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN:1,UNSUPPORTED_MEDIA_TYPE:1});
  assert.deepEqual(routes.routes,{0:50,1:1,2:1,3:1,4:1});
  assert.deepEqual(routes.modes,{0:49,38:1,64:4});
  assert.deepEqual(routes.strict,{0:52,1:2});
  engineReports.push({engine:portable?'portable':'native',gateway,responseRoutes:routes,scopeCases:scope.length,
    gatewayChecks,responseChecks});
}
assert.deepEqual({...engineReports[1],engine:'native'},engineReports[0]);

// 3. Prove malformed and unauthorized requests fail before effects.
const kernelEntry={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set()};
const guarded=await loadHost(probeEffects(bundle.assets[edgeModule].bodyText));
await assert.rejects(guarded.execEffect({op:'cache_set',key:'probe',value:1},null),/Unexpected write: DATA_CACHE.set/);
assert.deepEqual(guarded.writeAttempts.splice(0),['DATA_CACHE.set']);
let externalFetches=0;
const priorFetch=globalThis.fetch;
globalThis.fetch=async()=>{externalFetches++;throw Error('External fetch forbidden in edge review')};
const failureReports=[];
try{
  const send=async(method,path,body,rawBody)=>{
    const url=new URL('https://prism.uor.foundation'+path);
    const headers=body||rawBody?{'content-type':'application/json'}:{};
    const request=new Request(url,{method,headers,body:rawBody??(body?JSON.stringify(body):undefined)});
    const response=await guarded.runKernelRequest(kernelEntry,null,request,url);
    const text=await response.text();
    let data=null;try{data=JSON.parse(text)}catch{}
    return {status:response.status,data,text};
  };
  for(const [label,method,path,body,rawBody,status,code] of [
    ['malformed JSON-RPC','POST','/mcp',null,'{',400,-32700],
    ['missing resource URI','POST','/mcp',{jsonrpc:'2.0',id:7,method:'resources/read',params:{}},null,400,-32602],
    ['unknown method','POST','/mcp',{jsonrpc:'2.0',id:8,method:'unknown/method',params:{}},null,404,-32601],
    ['unknown tool','POST','/mcp',{jsonrpc:'2.0',id:9,method:'tools/call',params:{name:'unknown_tool',arguments:{}}},null,404,-32601],
    ['unauthorized mutation','POST','/mcp',{jsonrpc:'2.0',id:10,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'mutation { publishIpnsRecord }',variables:{}}}},null,401,-32001],
    ['anonymous private resource','POST','/mcp',{jsonrpc:'2.0',id:11,method:'resources/read',params:{uri:'uor://sample/agents/other/storage'}},null,401,-32001],
    ['missing resource','POST','/mcp',{jsonrpc:'2.0',id:12,method:'resources/read',params:{uri:'file'}},null,404,-32002],
    ['malformed subscribe','POST','/mcp',{jsonrpc:'2.0',id:13,method:'resources/subscribe',params:{}},null,400,-32602]
  ]){
    const result=await send(method,path,body,rawBody);
    assert.deepEqual(guarded.writeAttempts,[],label+' caused a write or signing attempt');
    assert.equal(externalFetches,0,label+' caused a network request');
    assert.equal(result.status,status,label);
    assert.equal(result.data?.error?.code,code,label);
    failureReports.push({label,status,code});
  }
  assert.equal(externalFetches,0,'malformed and unauthorized requests must perform no external fetch');
}finally{globalThis.fetch=priorFetch}

// 2. Change a route and response policy through a model revision and observe
// the same decision through HTTP and MCP.
const call=await boot(host,decoded.wasmBytes,decoded.assets);
const originalRoot=await (async()=>{
  const url=new URL('https://prism.uor.foundation/');const r=await host.runKernelRequest(kernelEntry,null,new Request(url),url);return {status:r.status,statusOptions:null,text:await r.text()};
})();
assert.equal(originalRoot.status,200);
assert.ok(originalRoot.text.includes('<!doctype html>')||originalRoot.text.includes('<html'),'baseline root serves HTML');
const originalOptions=await (async()=>{
  const url=new URL('https://prism.uor.foundation/manager-app.js');const r=await host.runKernelRequest(kernelEntry,null,new Request(url,{method:'OPTIONS'}),url);return r.status;
})();
assert.equal(originalOptions,204);
const originalMcp=await (async()=>{
  const url=new URL('https://prism.uor.foundation/mcp');
  const body={jsonrpc:'2.0',id:501,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'query { consoleSchema }',variables:{}}}};
  const r=await host.runKernelRequest(kernelEntry,null,new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),url);
  return {status:r.status,data:await r.json()};
})();
assert.equal(originalMcp.status,200);
const edits=[
  {op:'setRoute',control:'home-open-explorer-btn',value:'testnet'},
  {op:'setProjection',service:'request.route',path:['$branch',1,'effect','status'],value:200},
  {op:'setProjection',service:'request.route',path:['$branch',2,'$branch',2,'$branch',2,'$branch',2,'$branch',2,'effect','path','$branch',1],value:'/mcp-manifest.json'},
  {op:'setProjection',service:'mcp.gateway',path:['status'],value:201}
];
const revisedReply=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
assert.ok(!revisedReply.isError,revisedReply.structuredContent?.code);
const receipt=revisedReply.structuredContent;
assert.equal(receipt.generated,true);
assert.deepEqual(receipt.checkpoint.operations,edits);
const revised=receipt.bundle;
assert.ok(revised);
assert.notEqual(revised.manifest.sourceBlake3,expectedSource);
const revisedDecoded=await host.decodeKernelBundle(revised,null,revised.manifest.sha256,0,new Set(),'fixture');
const revisedKernel={publisherDirectory:fixtureDirectory(),...revisedDecoded,compiled:await host.compileKernel(revisedDecoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set()};
const httpRequest=async(method,path,body,rawBody)=>{
  const url=new URL('https://prism.uor.foundation'+path),headers=body||rawBody?{'content-type':'application/json'}:{};
  const r=await host.runKernelRequest(revisedKernel,null,new Request(url,{method,headers,body:rawBody??(body?JSON.stringify(body):undefined)}),url);
  return {status:r.status,text:await r.text(),headers:Object.fromEntries(r.headers)};
};
const httpRoot=await httpRequest('GET','/');
assert.equal(httpRoot.status,200);
assert.equal(httpRoot.text,revised.assets['/mcp-manifest.json'].bodyText);
const httpOptions=await httpRequest('OPTIONS','/manager-app.js');
assert.equal(httpOptions.status,200,'changed edge response policy observed over HTTP');
const httpManager=await httpRequest('GET','/manager-app.js');
assert.equal(httpManager.status,200);
assert.equal(httpManager.text,revised.assets['/manager-app.js'].bodyText);
const revisedUi=JSON.parse(revised.assets['/artifacts/console-ui-model.json'].bodyText);
assert.deepEqual(revisedUi.interactions.find(row=>row.target==='home-open-explorer-btn'),
  {target:'home-open-explorer-btn',event:'click',operation:'navigate',parameters:{route:'testnet'}});
assert.ok(httpManager.text.includes('"target":"home-open-explorer-btn","event":"click","operation":"navigate","parameters":{"route":"testnet"}'));
const mcpTool=async(body)=>{
  const url=new URL('https://prism.uor.foundation/mcp');
  const r=await host.runKernelRequest(revisedKernel,null,new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),url);
  const text=await r.text();return {status:r.status,text,data:JSON.parse(text)};
};
const revisedMcp=await mcpTool({jsonrpc:'2.0',id:502,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'query { consoleSchema }',variables:{}}}});
assert.equal(revisedMcp.status,201,'changed MCP response policy observed over MCP');
assert.deepEqual(revisedMcp.data.result.structuredContent.data,originalMcp.data.result.structuredContent.data);
const callRevised=await boot(host,revisedDecoded.wasmBytes,revisedDecoded.assets);
const manifestViaMcp=await callRevised({path:'/mcp-manifest.json'},'prism_inspect_artifact');
assert.equal(manifestViaMcp.structuredContent.content,httpRoot.text,'MCP read equals HTTP routed asset');
const managerViaMcp=await callRevised({path:'/manager-app.js'},'prism_inspect_artifact');
assert.equal(managerViaMcp.structuredContent.content,httpManager.text,'MCP read equals HTTP served controller with revised route');
const modelViaMcp=await callRevised({action:'rebuild_workspace',context:{view:'model'}});
assert.equal(modelViaMcp.structuredContent.runtime.services['request.route'].output.$branch[1].effect.status,200);
assert.equal(modelViaMcp.structuredContent.runtime.services['request.route'].output.$branch[2].$branch[2].$branch[2].$branch[2].$branch[2].effect.path.$branch[1],'/mcp-manifest.json');
assert.equal(modelViaMcp.structuredContent.runtime.services['mcp.gateway'].output.status,201);
assert.deepEqual(modelViaMcp.structuredContent.interactions.find(row=>row.target==='home-open-explorer-btn').parameters,{route:'testnet'});

// 3b. Compare the regenerated edge adapter with the independent derivation.
const adapters=reviewAdapters(bundle);
assert.equal(adapters.scripts[edgeModule].sha256,sha(bundle.assets[edgeModule].bodyText));
assert.equal(adapters.scripts[edgeModule].sha256,inventory.adapter.sha256);
assert.ok(adapters.scripts[edgeModule].sources.library>0&&adapters.scripts[edgeModule].sources.driverModel>0);
const baseEdits=[...JSON.parse(read('../models/witness-catalog-authority.json')),
  ...JSON.parse(read('../models/handoff-release-files.json'))];
const reproduced=verifyFormDistribution(read('../build/handoff-files-seed.json'),read('../build/factor-seed.json'),
  baseEdits,{bundle:sha(childBytes),kernel:bundle.manifest.sha256});
assert.deepEqual(reproduced,{bundle:sha(childBytes),kernel:bundle.manifest.sha256,operations:baseEdits,
  functions:830,transitions:81,assets:42});
const mutations=[
  ['appended edge byte',bundle=>{bundle.assets[edgeModule].bodyText+=' '}],
  ['reordered edge host pieces',bundle=>{
    const lib=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
    lib.drivers.edgeHost.reverse();bundle.assets['/artifacts/prism-runtime-library.json'].bodyText=JSON.stringify(lib);
  }],
  ['changed UI route model',bundle=>{
    const ui=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
    ui.interactions.find(row=>row.target==='home-open-explorer-btn').parameters.route='settings';
    bundle.assets['/artifacts/console-ui-model.json'].bodyText=JSON.stringify(ui);
  }]
];
for(const [name,mutate] of mutations){
  const copy=structuredClone(bundle);mutate(copy);
  assert.throws(()=>reviewAdapters(copy),{code:'ERR_ASSERTION'},name);
}

const report={type:'prism.edge.review.v1',bundleSha256:sha(childBytes),sourceBlake3:expectedSource,
  interfaceSha256:inventory.hostInterface.interfaceSha256,module:{sha256:inventory.module.sha256,
    callbacks:inventory.module.callbacks,entries:inventory.module.entries.length,modelTargets:modelTargets.length},
  decisions:{count:inventory.decisions.count,byPrefix:inventory.decisions.byPrefix,pinned:inventory.decisions.pinned},
  engines:engineReports.map(row=>({engine:row.engine,gatewayChecks:row.gatewayChecks,responseChecks:row.responseChecks,
    gatewayStatuses:row.gateway.statuses,responseStatuses:row.responseRoutes.statuses,scopeCases:row.scopeCases})),
  failures:failureReports.map(row=>({label:row.label,status:row.status,code:row.code})),
  revision:{edits,sourceBlake3:revised.manifest.sourceBlake3,kernelSha256:revised.manifest.sha256,
    http:{rootStatus:httpRoot.status,optionsStatus:httpOptions.status,managerStatus:httpManager.status,rootBytes:Buffer.byteLength(httpRoot.text)},
    mcp:{toolStatus:revisedMcp.status,manifestMatchesHttp:true,managerMatchesHttp:true},
    modelReadback:{routeStatus:200,mcpStatus:201,uiRoute:'testnet'}},
  independent:{functions:reproduced.functions,assets:reproduced.assets,adapterMutationsRejected:mutations.length},
  environment:'fixture: handoff-files-child (197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd); not a publisher run'};
console.log(JSON.stringify(report,null,2));
