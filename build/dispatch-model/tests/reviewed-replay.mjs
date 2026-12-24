import {providerImages} from '../verifier/combined-origin.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost,fixtureDirectory,sourcePath} from './runtime.mjs';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewTeamOrigin} from '../verifier/team-origin.mjs';
const [path,modelSha256,file,imageSha256,requestSha256,...args]=process.argv.slice(2);
const team=args[0]==='--team';
assert.ok(team?args.length===4:args.length===0,'Expected optional --team SEED SEED_SHA256 REQUEST');
const model=readFileSync(path),bytes=readFileSync(file);
const {origin,client,openid}=readTestnetOrigin(model,modelSha256);
const spec=modeledRequest(bytes,model,{modelSha256,imageSha256});
assert.equal(createHash('sha256').update(canonical(spec)).digest('hex'),requestSha256);
const bundle=JSON.parse(bytes),oauth='/artifacts/oauth-protocol-model.json';
if(team){
 const [,seed,pin,request]=args;
 reviewTeamOrigin(readFileSync(seed),pin,model,modelSha256,bundle,spec,readFileSync(request));
}
// The expected outcome is pinned to the installation independently of
// the returned replay counts or the declaration carried by the image.
const accepted=providerImages.some(p=>p.projected===imageSha256&&p.runtimeAccepted===true);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const fallback=JSON.parse(bundle.assets[oauth].bodyText);
const runtime=JSON.parse(bundle.assets[sourcePath].bodyText).runtime;
assert.equal(fallback.authorizationServerMetadata.issuer,origin);
assert.equal(fallback.openidConfiguration.issuer,origin);
if(openid){
 assert.equal(runtime.issuer.discovery.issuer,origin);
 assert.equal(runtime.issuer.discovery.jwks_uri,origin+openid.jwksPath);
 assert.notEqual(fallback.openidConfiguration.jwks_uri,runtime.issuer.discovery.jwks_uri);
}
const metadata=JSON.parse(readFileSync('tests/chatgpt-client.json'));
globalThis.fetch=async url=>{
 assert.equal(String(url),metadata.client_id);
 return Response.json(metadata);
};
for(const portable of [false,true]){
 const assets=new Map(decoded.assets);
 const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
 const kernel={compiled,assets,publisherDirectory:fixtureDirectory(),trustedKeys:new Set(),chunkManifest:new Map()};
 const send=(path,init)=>{
   const url=new URL(path,origin);
   return host.runKernelRequest(kernel,null,new Request(url,init),url);
 };
 async function call(name,args){
   const res=await send('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name,arguments:args}})});
   const data=await res.json();
   assert.ok(data.result?.structuredContent,JSON.stringify(data).slice(0,180));
   return data.result.structuredContent;
 }
 for(const site of [origin,'https://prism.uor.foundation','https://another.example']){
   const changed=structuredClone(fallback);
   changed.authorizationServerMetadata.issuer=site;
   const bodyText=JSON.stringify(changed);
   assets.set(oauth,{...decoded.assets.get(oauth),bodyText,body:Buffer.from(bodyText)});
   const result=await call('prism_replay_vectors',{});
   const graph=await call('execute_graphql',{query:'query { replayPrismVectors }',variables:{}});
   assert.deepEqual(graph.data.replayPrismVectors,result);
   assert.deepEqual(result.checks.map(c=>c.id),['client.document','client.loopback','client.secret','resource.origin',
     'issuer.binding','runtime.accepted','runtime.externalRejected','media.accepted','media.noRefusalRejected',
     'manifest.coverage','observer.coverage']);
   const failures=[];
   if(site!==origin)failures.push('issuer.binding');
   if(!accepted)failures.push('runtime.accepted');
   assert.equal(result.replayedChecksPassed,11-failures.length);
   assert.equal(result.allPassed,failures.length===0);
   assert.deepEqual(result.checks.filter(c=>!c.pass).map(c=>c.id),failures);
 }
 assets.set(oauth,decoded.assets.get(oauth));
 if(team){
   const res=await send('/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:18,method:'tools/list',params:{}})});
   assert.equal(res.status,200);
   const {result}=await res.json();
   const actions=name=>result.tools.find(tool=>tool.name===name).inputSchema.properties.action.enum;
   assert.ok(actions('prism_compile').includes('rebuild_workspace'));
   for(const action of ['save_revision','open_revision','build_revision','preview_revision','run_testnet'])
     assert.ok(actions('prism_workspace_draft').includes(action),action);
   const expectedSource=bundle.manifest.sourceBlake3;
   const g=await call('prism_compile',{action:'rebuild_workspace',context:{view:'graph',expectedSource}});
   assert.equal(g.baseSource,expectedSource);
   assert.equal(g.libraryBlake3,JSON.parse(bundle.assets[sourcePath].bodyText).library);
   assert.equal(g.releaseReady,false);
   assert.ok(g.graph);
   console.log(portable?'portable':'native','MCP compiler opened the reviewed source',g.baseSource);
 }
 for(const resource of [origin+'/mcp',origin+'/mcp/','https://prism.uor.foundation/mcp','https://another.example/mcp']){
   const query=new URLSearchParams({client_id:client.client_id,response_type:'code',code_challenge_method:'S256',
     code_challenge:createHash('sha256').update('x'.repeat(45)).digest('base64url'),scope:'uor:read',resource,redirect_uri:client.redirect_uris[0]});
   const res=await send('/oauth/authorize?'+query,{headers:{accept:'application/json'}});
   if(new URL(resource).origin===origin)assert.equal(res.status,200);
   else {assert.equal(res.status,400);assert.equal((await res.json()).error,'invalid_target');}
 }
 console.log(portable?'portable':'native',openid?'bound':'fallback','MCP and GraphQL replay agree, two wrong issuers and two wrong resources refused');
}
