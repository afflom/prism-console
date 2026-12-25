// Offline 1.52.1 release observer, following tests/capability-transcript-review.mjs.
// Both engines execute the unmodified candidate first. Only negative cases
// mutate fixture copies. No publisher credentials or live requests are used.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {canonical} from './canonical.mjs';
import {clientFixtureSha256,reviewCapabilityVectors} from './capability-vectors.mjs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {loadHost,fixtureDirectory} from '../tests/runtime.mjs';
import '../tests/fixtures.mjs';
import {
  sha256,blake3Digest,
  extractProtocolChecks,deriveAdvertisedCapabilities,
  capabilitySubject,reviewCapabilityReport,buildCapabilityTranscript,
  verifyCapabilityTranscript,rank27Contradictions,
} from './capability-transcript.mjs';

const [file,pin,transcriptPath,reportPath,vectorsPath]=process.argv.slice(2);
assert.match(pin??'',/^[a-f0-9]{64}$/);
const raw=fs.readFileSync(file);
assert.equal(sha256(raw),pin);
const bundle=JSON.parse(raw);
assert.ok(Buffer.from(JSON.stringify(bundle)).equals(raw));
const subject=capabilitySubject(bundle,raw);
assert.equal(subject.version,'1.52.1');
assert.equal(subject.kernelSha256,bundle.manifest.sha256);
assert.equal(subject.kernelBlake3,blake3Digest(Buffer.from(bundle.wasmBase64,'base64')));
const sourcePath='/artifacts/prism-workspace-source.json';
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
assert.equal(source.parentRevision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
// The compact compiler renames the local variable. Resolve the single
// declared output binding while retaining the exact rule expressions.
const service=source.runtime.services['protocol.replay'];
const rows=service.output.$let,output=rows.at(-1);
const key=output.checks.$input;
assert.equal(typeof key,'string');
assert.deepEqual(output.checks,{$input:key});
assert.deepEqual(output.replayedChecksPassed.$count.from,output.checks);
assert.deepEqual(output.allPassed.$every.from,output.checks);
const matches=rows.slice(0,-1).filter(row=>row[0]===key);
assert.equal(matches.length,1);
const exact=matches[0][1];
const named={runtime:{services:{'protocol.replay':{output:['checks',exact]}}}};
const definitions=extractProtocolChecks({assets:{[sourcePath]:{bodyText:JSON.stringify(named)}}});
definitions.serviceDigest=blake3Digest(canonical(service));
const advertised=deriveAdvertisedCapabilities(bundle);
const clientBytes=fs.readFileSync(new URL('../tests/chatgpt-client.json',import.meta.url));
assert.equal(sha256(clientBytes),clientFixtureSha256);
const clientMeta=JSON.parse(clientBytes);
const fixtureFetch=globalThis.fetch;
let servedClient={id:clientMeta.client_id,doc:clientMeta};
const metadataRequests=[];
globalThis.fetch=async (url,init={})=>{
  if(String(url)===servedClient.id){
    metadataRequests.push(String(url));
    if(servedClient.doc===null)return new Response('{}',{status:404,headers:{'content-type':'application/json'}});
    return new Response(JSON.stringify(servedClient.doc),{status:200,headers:{'content-type':'application/json'}});
  }
  return fixtureFetch(url,init);
};

// The additional test exports only expose the translator's normal WASM ABI.
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+
  '\nexport {createHostEnv,instantiateKernel};');
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const originalAssets=decoded.assets;
const resetAssets=assets=>{
  assets.clear();
  for(const [path,value] of originalAssets)assets.set(path,value);
};
const setAsset=(assets,path,value)=>{
  if(value===null){assets.delete(path);return;}
  const old=assets.get(path);
  const text=typeof value==='string'?value:JSON.stringify(value);
  assets.set(path,{...(old??{contentType:'application/json'}),bodyText:text,body:Buffer.from(text)});
};
const mutateDoc=(assets,path,change)=>{
  const old=assets.get(path);
  const value=JSON.parse(Buffer.from(old.body??old.bodyText).toString());
  change(value);
  setAsset(assets,path,value);
};
const createStorage=()=>{
  const grants=new Map();let last=Promise.resolve();
  return {transaction(action){
    const perform=async()=>{
      const next=new Map(grants);
      const result=await action({
        get:key=>next.get(key),
        put:(key,value)=>next.set(key,value),
        delete:key=>next.delete(key),
        list:({prefix,end,limit})=>new Map([...next].filter(([key])=>key.startsWith(prefix)&&key<end).slice(0,limit)),
      });
      grants.clear();for(const [key,value]of next)grants.set(key,value);return result;
    };
    const task=last.then(perform);last=task.catch(()=>{});return task;
  }};
};
const kernels={};
for(const engine of ['native','portable']){
  const assets=new Map();
  resetAssets(assets);
  const compiled=engine==='portable'?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  kernels[engine]={assets,compiled,kernel:{
    publisherDirectory:fixtureDirectory(),compiled,assets,chunkManifest:new Map(),trustedKeys:new Set(),
    issuerBinding:{publisher:'uor://uor.foundation',storage:createStorage()},
  }};
}
const origin='https://prism.uor.foundation';
async function http(engine,path,method='GET',headers={},body=null){
  const url=new URL(path.startsWith('http')?path:origin+path);
  const init={method,headers:{...headers}};
  if(body!==null&&body!==undefined)init.body=body;
  const response=await host.runKernelRequest(kernels[engine].kernel,null,new Request(url,init),url);
  const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
  return {status:response.status,headers:response.headers,text,json};
}
let requestId=1;
async function mcpRaw(engine,body,headers={}){
  return http(engine,'/mcp','POST',{'content-type':'application/json',...headers},
    typeof body==='string'?body:JSON.stringify(body));
}
async function tool(engine,name,args,headers={}){
  const reply=await mcpRaw(engine,{jsonrpc:'2.0',id:requestId++,method:'tools/call',params:{name,arguments:args}},headers);
  const result=reply.json?.result;
  return {status:reply.status,json:reply.json,result,isError:reply.status>=400||!!reply.json?.error||result?.isError===true,
    sc:result?.structuredContent??null,error:reply.json?.error??null};
}
const gql=(engine,query,variables={})=>tool(engine,'execute_graphql',{query,variables});

// 1. Execute the 11 checks from exact definitions in positive and negative cases.
const replayCases=[
  {label:'client fixture',kind:'positive',expectedFailed:[],client:'fixture'},
  {label:'incomplete runtime',kind:'negative',expectedFailed:['runtime.accepted'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/runtime-capabilities.json',d=>{d.inPrismRuntimeComplete=false;d.graphicalAuthoringOnly=false;})},
  {label:'missing client metadata',kind:'negative',expectedFailed:['client.document'],client:'missing'},
  {label:'invalid client identifier',kind:'negative',expectedFailed:['client.document'],client:'identifier'},
  {label:'client secret refusal',kind:'negative',expectedFailed:['client.document'],client:'secret'},
  {label:'issuer binding mismatch',kind:'negative',expectedFailed:['issuer.binding'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/oauth-protocol-model.json',d=>{d.authorizationServerMetadata.issuer='https://another.example';})},
  {label:'missing protocol model',kind:'negative',expectedFailed:['issuer.binding'],client:'fixture',
    mutate:a=>setAsset(a,'/artifacts/oauth-protocol-model.json',null)},
  {label:'runtime external dependency not rejected',kind:'negative',expectedFailed:['runtime.externalRejected'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/uorc-rule-table-v1.json',d=>{d.ranks=d.ranks.filter(row=>row.rank!==30);})},
  {label:'media model invalid',kind:'negative',expectedFailed:['media.accepted'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/prism-media-projections.json',d=>{d.deterministicModelCompilation=false;})},
  {label:'media refusal removed',kind:'negative',expectedFailed:['media.noRefusalRejected'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/uorc-rule-table-v1.json',d=>{d.ranks=d.ranks.filter(row=>row.rank!==31);})},
  {label:'missing media model',kind:'negative',expectedFailed:['media.accepted','media.noRefusalRejected'],client:'fixture',
    mutate:a=>setAsset(a,'/artifacts/prism-media-projections.json',null)},
  {label:'manifest coverage shrink',kind:'negative',expectedFailed:['manifest.coverage'],client:'fixture',
    mutate:a=>mutateDoc(a,'/mcp-manifest.json',d=>{d.tools=d.tools.slice(0,5);d.machineJourneys=d.machineJourneys.slice(0,5);})},
  {label:'missing manifest',kind:'negative',expectedFailed:['manifest.coverage'],client:'fixture',
    mutate:a=>setAsset(a,'/mcp-manifest.json',null)},
  {label:'observer coverage shrink',kind:'negative',expectedFailed:['observer.coverage'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/admission-observer-model.json',d=>{d.prisms=d.prisms.slice(0,2);})},
  {label:'missing observer model',kind:'negative',expectedFailed:['observer.coverage'],client:'fixture',
    mutate:a=>setAsset(a,'/artifacts/admission-observer-model.json',null)},
];
const summarizeReplay=result=>({
  checks:result.checks.map(row=>[row.id,row.pass]),
  allPassed:result.allPassed,
  passed:result.replayedChecksPassed,
  fetched:result.externalCimdFetched,
});
const replayEngines=[];
try{
  for(const engine of ['native','portable']){
    const cases=[];
    const {assets}=kernels[engine];
    for(const item of replayCases){
      resetAssets(assets);
      if(item.client==='missing')servedClient={id:clientMeta.client_id,doc:null};
      else if(item.client==='identifier')servedClient={id:clientMeta.client_id,doc:{...clientMeta,client_id:'https://another.example/client.json'}};
      else if(item.client==='secret')servedClient={id:clientMeta.client_id,doc:{...clientMeta,client_secret:'forbidden'}};
      else servedClient={id:clientMeta.client_id,doc:clientMeta};
      if(item.mutate)item.mutate(assets);
      metadataRequests.length=0;
      const mcpResult=(await tool(engine,'prism_replay_vectors',{})).sc;
      assert.ok(mcpResult,'missing replay result for '+item.label);
      const graphResult=(await gql(engine,'query { replayPrismVectors }')).sc?.data?.replayPrismVectors;
      assert.ok(graphResult,'missing GraphQL replay result for '+item.label);
      assert.deepEqual(graphResult,mcpResult,'MCP and GraphQL replay disagree for '+item.label);
      assert.equal(mcpResult.externalCimdFetched,item.client!=='missing');
      const direct=await http(engine,'/graphql','POST',{'content-type':'application/json'},
        JSON.stringify({query:'query { replayPrismVectors }',variables:{}}));
      assert.equal(direct.status,200);
      assert.deepEqual(direct.json?.data?.replayPrismVectors,mcpResult,'direct GraphQL parity '+item.label);
      assert.deepEqual(metadataRequests,Array(3).fill(clientMeta.client_id));
      const mcp=summarizeReplay(mcpResult),graphql=summarizeReplay(graphResult);
      assert.deepEqual(mcp.checks.filter(([,pass])=>!pass).map(([id])=>id),item.expectedFailed,item.label);
      cases.push({label:item.label,kind:item.kind,expectedFailed:item.expectedFailed,mcp,graphql});
    }
    resetAssets(assets);servedClient={id:clientMeta.client_id,doc:clientMeta};
    replayEngines.push({engine,cases});
  }
}finally{
  for(const engine of ['native','portable'])resetAssets(kernels[engine].assets);
  servedClient={id:clientMeta.client_id,doc:clientMeta};
}
assert.deepEqual(replayEngines[0].cases,replayEngines[1].cases,'native and portable replay cases disagree');

// Also bind the five standard vectors consumed by independent release review.
const labels=['client fixture','missing client metadata','invalid client identifier','client secret refusal','issuer binding mismatch'];
const vectors={
  bundleSha256:subject.bundleSha256,kernelSha256:subject.kernelSha256,clientSha256:subject.clientSha256,
  scope:'Isolated metadata fixture and candidate vectors',
  engines:replayEngines.map(({engine,cases})=>({engine,cases:labels.map((name,index)=>{
    const {mcp,graphql}=cases.find(row=>row.label===name);
    return {label:['client fixture','missing','identifier','secret','issuer'][index],mcp,graphql};
  })})),
};
assert.deepEqual(reviewCapabilityVectors(vectors,subject,clientFixtureSha256).failed,[]);

// 2. Observe advertised protocol capabilities, OAuth lifecycle, discovery and
// MCP capabilities on both engines.
const fixtureKey=crypto.generateKeyPairSync('ed25519');
const publicKeyRaw=fixtureKey.publicKey.export({format:'jwk'}).x;
const clockSec=[0,3601,86401,2592001];

// RFC 7523 metadata extraction is not client authentication. Probe the
// guest's first requested effect only. No network response or code redemption
// is supplied. The translator must independently refuse client assertions.
async function assertionExtraction(engine){
  const claims=[{sub:clientMeta.client_id},{iss:clientMeta.client_id},{}];
  const rows=[];
  for(const metadata of claims){
    const bodyText=new URLSearchParams({
      client_assertion:['fixture',Buffer.from(JSON.stringify(metadata)).toString('base64url'),'fixture'].join('.'),
      resource:origin+'/mcp',grant_type:'authorization_code',code:'uor_code1.'+'x'.repeat(50),
      code_verifier:'a'.repeat(43),redirect_uri:clientMeta.redirect_uris[0],
    }).toString();
    const request={origin,method:'POST',pathname:'/oauth/token',search:'',query:{},bodyText,
      headers:{'content-type':'application/x-www-form-urlencoded'},installationOrigin:origin};
    const env=host.createHostEnv(),w=await host.instantiateKernel(kernels[engine].compiled,env.imports);
    env.attach(w);
    const effect=env.get(w.exports.edge_init(env.alloc(request)));
    if(metadata.sub||metadata.iss){
      assert.equal(effect.op,'fetch');assert.equal(effect.method,'GET');assert.equal(effect.url,clientMeta.client_id);
    }else{
      assert.equal(effect.op,'respond');assert.equal(effect.status,400);
    }
    const refused=await http(engine,request.pathname,request.method,request.headers,bodyText);
    assert.equal(refused.status,400);assert.equal(refused.json.error,'invalid_client');
    rows.push({field:Object.keys(metadata)[0]??'absent',guest:effect.op,url:effect.url,status:effect.status,host:refused.status});
  }
  return rows;
}

async function oauthLifecycle(engine){
  const kernel=kernels[engine].kernel;
  const oldNow=Date.now;
  try{
    const iat=1700000000;
    const at=offset=>{Date.now=()=>(iat+offset)*1000;kernel.publisherDirectory=fixtureDirectory({subject:'uor://conformance',publicKey:{raw:publicKeyRaw}});};
    at(0);
    const local=JSON.parse((await http(engine,'/oauth/client-metadata.json')).text);
    const profiles=[];
    for(const [profile,client] of [['self',local],['external',clientMeta]]){
      const client_id=client.client_id,redirect_uri=client.redirect_uris[0],scope='uor:read';
      const verifier=crypto.randomBytes(45).toString('base64url');
      const code_challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
      const parameters={client_id,redirect_uri,resource:origin+'/mcp',scope,response_type:'code',code_challenge_method:'S256',code_challenge};
      const observations={};
      const expect=async(name,response,status)=>{
        const reply=await response;
        assert.equal(reply.status,status,profile+' '+name+' returned '+reply.status);
        observations[name]=reply.status;return reply.json;
      };
      const start=extra=>http(engine,'/oauth/authorize?'+new URLSearchParams({...parameters,...extra}),'GET',{accept:'application/json'});
      const accepted=await expect('metadata',start({}),200);
      assert.equal(accepted.client_id,client_id);
      assert.equal(accepted.token_endpoint_auth_method,'none');
      await expect('changedRedirect',start({redirect_uri:redirect_uri+'/changed'}),400);
      for(const permission of advertised.groups.scopesVerified){
        const ok=await expect(permission,start({scope:permission}),200);
        assert.equal(ok.scope,permission);
        await expect(permission+'-unknown',start({scope:permission+'-unknown'}),400);
      }
      const user={client_id,redirect_uri,scope,publicKeyRaw,sub:'uor://conformance',iat,exp:iat+86400,refresh_exp:iat+2592000,
        jti:crypto.randomBytes(16).toString('hex'),aud:origin+'/mcp',pkce_s256:code_challenge};
      const payload=Buffer.from(JSON.stringify(user)).toString('base64url');
      const signature=crypto.sign(null,Buffer.from('uor1.'+payload),fixtureKey.privateKey).toString('base64url');
      const code='uor_code1.'+payload+'.'+signature;
      const issue=params=>http(engine,'/oauth/token','POST',{'content-type':'application/x-www-form-urlencoded'},
        new URLSearchParams({client_id,resource:origin+'/mcp',...params}).toString());
      const redeem={grant_type:'authorization_code',redirect_uri,code,code_verifier:verifier};
      await expect('wrongVerifier',issue({...redeem,code_verifier:crypto.randomBytes(45).toString('base64url')}),400);
      await expect('unsupportedAuthentication',issue({...redeem,client_secret:'invalid'}),400);
      const session=await expect('redeem',issue(redeem),200);
      await expect('replayCode',issue(redeem),400);
      const call=(token,name='who_am_i',args={})=>http(engine,'/mcp','POST',
        {'content-type':'application/json',authorization:'Bearer '+token},
        JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:771,params:{name,arguments:args}}));
      const identity=async(name,token)=>{
        const reply=await expect(name,call(token),200);
        assert.equal(reply.result?.structuredContent?.authenticated,true);
        assert.equal(reply.result?.structuredContent?.uri,'uor://conformance');
      };
      await identity('present',session.access_token);
      await expect('disallowWrite',call(session.access_token,'prism_workspace_draft',{action:'put'}),403);
      await expect('disallowGraphChange',call(session.access_token,'execute_graphql',{query:'mutation { updateUserAccount }'}),403);
      await expect('disallowDelegation',call(session.access_token,'prism_issue_capability_grant'),403);
      at(3601);await identity('oneHour',session.access_token);
      at(86401);await expect('expiredBearer',call(session.access_token),401);
      const refresh=token=>issue({grant_type:'refresh_token',refresh_token:token});
      const renewed=await expect('afterExpiry',refresh(session.refresh_token),200);
      assert.notEqual(renewed.access_token,session.access_token);
      assert.notEqual(renewed.refresh_token,session.refresh_token);
      await expect('spentRefresh',refresh(session.refresh_token),400);
      await identity('renewed',renewed.access_token);
      at(2592001);
      await expect('expiredRefresh',refresh(renewed.refresh_token),400);
      await expect('expiredSession',call(renewed.access_token),401);
      at(0);
      const negative=Object.values(observations).filter(status=>status>=400).length;
      assert.equal(negative,15,profile+' negative observation count');
      profiles.push({profile,clientId:client_id,
        authMethod:profile==='self'?'none':'rfc7523_client_assertion_extraction',
        observations,negative});
    }
    return {profiles,clockSec};
  }finally{Date.now=oldNow;kernel.publisherDirectory=fixtureDirectory();}
}

async function oauthProtocolNegatives(engine){
  const kernel=kernels[engine].kernel;
  const oldNow=Date.now;
  const iat=1700000000;
  try{
    Date.now=()=>iat*1000;kernel.publisherDirectory=fixtureDirectory({subject:'uor://conformance',publicKey:{raw:publicKeyRaw}});
    const authorize=async client_id=>{
      const query={client_id,response_type:'code',code_challenge_method:'S256',
        code_challenge:crypto.createHash('sha256').update('x'.repeat(45)).digest('base64url'),scope:'uor:read'};
      return http(engine,'/oauth/authorize?'+new URLSearchParams(query),'GET',{accept:'application/json'});
    };
    const loopbackId='https://loopback.example.test/client.json';
    servedClient={id:loopbackId,doc:{client_id:loopbackId,client_name:'Loopback probe',
      redirect_uris:['http://127.0.0.1:9000/cb'],token_endpoint_auth_method:'none',
      grant_types:['authorization_code'],response_types:['code']}};
    const goodQuery={client_id:loopbackId,response_type:'code',code_challenge_method:'S256',
      code_challenge:crypto.createHash('sha256').update('x'.repeat(45)).digest('base64url'),scope:'uor:read',
      resource:origin+'/mcp',redirect_uri:'http://127.0.0.1:9000/cb'};
    const loopbackGood=await http(engine,'/oauth/authorize?'+new URLSearchParams(goodQuery),'GET',{accept:'application/json'});
    assert.equal(loopbackGood.status,200);
    servedClient.doc.redirect_uris=['http://localhost.other.invalid/'];
    const loopbackBad=await http(engine,'/oauth/authorize?'+new URLSearchParams({...goodQuery,redirect_uri:'http://localhost.other.invalid/'}),'GET',{accept:'application/json'});
    assert.equal(loopbackBad.status,400);assert.equal(loopbackBad.json.error,'invalid_redirect_uri');
    const secretId='https://secret.example.test/client.json';
    servedClient={id:secretId,doc:{client_id:secretId,redirect_uris:['https://secret.example.test/cb'],
      token_endpoint_auth_method:'none',grant_types:['authorization_code'],response_types:['code'],client_secret:'forbidden'}};
    const secretBad=await http(engine,'/oauth/authorize?'+new URLSearchParams({
      client_id:secretId,response_type:'code',code_challenge_method:'S256',
      code_challenge:crypto.createHash('sha256').update('x'.repeat(45)).digest('base64url'),
      scope:'uor:read',resource:origin+'/mcp',redirect_uri:'https://secret.example.test/cb'}),
      'GET',{accept:'application/json'});
    assert.equal(secretBad.status,400);assert.equal(secretBad.json.error,'invalid_client_metadata');
    assert.match(secretBad.json.error_description,/client_secret/);
    servedClient={id:clientMeta.client_id,doc:clientMeta};
    const selfId=origin+'/oauth/client-metadata.json';
    const selfQuery={client_id:selfId,response_type:'code',code_challenge_method:'S256',
      code_challenge:crypto.createHash('sha256').update('x'.repeat(45)).digest('base64url'),
      scope:'uor:read',resource:origin+'/mcp',redirect_uri:origin+'/oauth/callback'};
    const resourceGood=await http(engine,'/oauth/authorize?'+new URLSearchParams(selfQuery),'GET',{accept:'application/json'});
    const resourceTrailing=await http(engine,'/oauth/authorize?'+new URLSearchParams({...selfQuery,resource:origin+'/mcp/'}),'GET',{accept:'application/json'});
    assert.equal(resourceGood.status,200);assert.equal(resourceTrailing.status,200);
    const resourceBad=await http(engine,'/oauth/authorize?'+new URLSearchParams({...selfQuery,resource:'https://evil.example/mcp'}),'GET',{accept:'application/json'});
    assert.equal(resourceBad.status,400);assert.equal(resourceBad.json.error,'invalid_target');
    return {
      'client.loopback':{positive:loopbackGood.status,negative:loopbackBad.status,
        evidence:'OAuth authorize loopback client 200; non-loopback http://localhost.other.invalid/ refused 400 invalid_redirect_uri'},
      'client.secret':{negative:secretBad.status,evidence:'OAuth authorize CIMD with client_secret refused 400 invalid_client_metadata'},
      'resource.origin':{positive:[resourceGood.status,resourceTrailing.status],negative:resourceBad.status,
        evidence:'OAuth authorize resource canonical trailing slash 200; https://evil.example/mcp refused 400 invalid_target'},
    };
  }finally{Date.now=oldNow;servedClient={id:clientMeta.client_id,doc:clientMeta};kernel.publisherDirectory=fixtureDirectory();}
}

async function discoveryObservations(engine){
  const kernel=kernels[engine].kernel;
  const binding=kernel.issuerBinding;
  delete kernel.issuerBinding;
  try{
    const rows={};
    const mutations={
      '/.well-known/oauth-authorization-server':doc=>{doc.authorizationServerMetadata.issuer='https://drifted.example';},
      '/oauth-authorization-server.json':doc=>{doc.authorizationServerMetadata.issuer='https://drifted.example';},
      '/.well-known/openid-configuration':doc=>{doc.openidConfiguration.issuer='https://drifted.example';},
      '/.well-known/oauth-protected-resource':doc=>{doc.protectedResourceMetadata.resource='https://drifted.example/mcp';},
      '/.well-known/oauth-protected-resource/mcp':doc=>{doc.protectedResourceMetadata.resource='https://drifted.example/mcp';},
      '/oauth-protected-resource.json':doc=>{doc.protectedResourceMetadata.resource='https://drifted.example/mcp';},
      '/oauth/client-metadata.json':doc=>{doc.selfClientMetadata.client_id='https://drifted.example/client.json';},
      '/.well-known/jwks.json':doc=>{doc.jwks.keys[0].kid='drifted-key';},
    };
    for(const path of advertised.groups.discoveryEndpointsVerified){
      resetAssets(kernel.assets);
      const positive=await http(engine,path);
      assert.equal(positive.status,200,path);
      assert.deepEqual(positive.json,advertised.discoveryDocuments[path],path+' differs from served model');
      mutateDoc(kernel.assets,'/artifacts/oauth-protocol-model.json',mutations[path]);
      const drifted=await http(engine,path);
      assert.equal(drifted.status,200,path);
      assert.notDeepEqual(drifted.json,advertised.discoveryDocuments[path],path+' did not reflect model drift');
      rows[path]={positivePassed:true,negativePassed:true,
        evidence:'GET '+path+' 200 matches served model; mutated protocol model produced a different response that fails the binding'};
    }
    resetAssets(kernel.assets);
    return rows;
  }finally{resetAssets(kernel.assets);kernel.issuerBinding=binding;}
}

const hdModel={
  prism:'hyperdimensional-observation',title:'Hyperdimensional Observation',
  uri:'uor://afflom/prisms/hyperdimensional-observation',
  operator:'uor://afflom/prisms/hyperdimensional-observation/operator',version:'0.2.0',visibility:'private',
  facets:{
    humanStakeholder:{goal:'Observe high-dimensional concept spaces'},
    machineStakeholder:{goal:'Deterministic portable WASM state machine'},
    concerns:[{id:'hdc-fidelity',title:'Maintain superposition fidelity'}],
    threats:[{id:'cross-ns',control:'Private E2EE namespace isolation'}],
    opl:{objects:['Vector'],processes:['Bind'],links:[{from:'Bind',to:'Vector',label:'produces'}]},
    uml:{initialState:'Unbound',states:['Unbound','Bound'],transitions:[{from:'Unbound',to:'Bound',event:'bind'}]},
    authorization:{policy:'Private owner custody + E2EE draft key'},
    aesthetics:{tokenSet:'w3c.dtcg-1.0',lightCanvas:'oklch(0.972 0.007 84)',darkCanvas:'oklch(0.135 0.010 258)'},
    desiredState:{version:'0.2.0',inSpec:true},health:{invariant:'orphans == 0'},
    api:{transport:'https://prism.uor.foundation/mcp',uri:'uor://afflom/prisms/hyperdimensional-observation'},
    standardsProfile:{implementationLevel:'full',conformanceStatus:'verified',catalogArtifact:'/artifacts/standards-catalog.json',
      standards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0'],
      referencedStandards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0']},
  },
};

async function mcpProtocolObservations(engine){
  const observations={};
  const call=async(method,params={})=>mcpRaw(engine,{jsonrpc:'2.0',id:requestId++,method,params});
  const negative=async method=>{
    if(method==='notifications/initialized'){
      const reply=await mcpRaw(engine,'{bad json');
      assert.equal(reply.status,400);assert.equal(reply.json?.error?.code,-32700);
      return 'malformed notification body refused 400 -32700';
    }
    const reply=await call(method+'.invalid',{});
    assert.equal(reply.status,404,method+'.invalid');
    assert.equal(reply.json?.error?.code,-32601,method+'.invalid');
    return 'unknown method '+method+'.invalid refused 404 -32601';
  };
  const record=async(method,positiveString)=>{
    const neg=await negative(method);
    observations[method]={positivePassed:true,negativePassed:true,evidence:positiveString+'; '+neg};
  };
  let reply=await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'prism-capability-review',version:'1.0.0'}});
  assert.equal(reply.status,200);assert.equal(reply.json.result.protocolVersion,'2025-11-25');
  assert.equal(reply.json.result.serverInfo.version,subject.version);
  await record('initialize','initialize 200 protocolVersion 2025-11-25 server '+reply.json.result.serverInfo.name+' '+reply.json.result.serverInfo.version);
  reply=await call('notifications/initialized',{});
  assert.equal(reply.status,202);
  await record('notifications/initialized','notifications/initialized accepted 202');
  reply=await call('ping',{});
  assert.equal(reply.status,200);assert.deepEqual(reply.json.result,{});
  await record('ping','ping 200 empty result');
  reply=await call('tools/list',{});
  const toolNames=reply.json.result.tools.map(item=>item.name);
  assert.deepEqual([...toolNames].sort(),[...advertised.publicTools].sort());
  await record('tools/list','tools/list 200 '+toolNames.length+' public advertised tools');
  reply=await call('resources/list',{});
  const resourceUris=reply.json.result.resources.map(item=>item.uri);
  assert.equal(resourceUris.length,22);assert.ok(resourceUris.includes('uor://uor/context/agent-operating-context'));
  await record('resources/list','resources/list 200 '+resourceUris.length+' resources');
  reply=await call('resources/templates/list',{});
  assert.equal(reply.json.result.resourceTemplates.length,10);
  assert.ok(reply.json.result.resourceTemplates.some(item=>item.uriTemplate==='uor://uor/adrs/{id}'));
  await record('resources/templates/list','resources/templates/list 200 '+reply.json.result.resourceTemplates.length+' templates');
  reply=await call('resources/read',{uri:'uor://uor/context/agent-operating-context'});
  assert.equal(reply.status,200);assert.equal(reply.json.result.contents.length,1);
  const contextDoc=JSON.parse(reply.json.result.contents[0].text);
  assert.equal(contextDoc.specVersion,subject.version);assert.equal(contextDoc.admissionKernelVersion,subject.kernelVersion);
  const unknownResource=await call('resources/read',{uri:'uor://uor/context/does-not-exist'});
  assert.equal(unknownResource.status,404);assert.equal(unknownResource.json.error.code,-32002);
  observations['resources/read']={positivePassed:true,negativePassed:true,
    evidence:'resources/read public agent context 200 '+Buffer.byteLength(reply.json.result.contents[0].text)+' bytes; unknown resource 404 -32002'};
  reply=await call('prompts/list',{});
  assert.equal(reply.json.result.prompts.length,5);
  await record('prompts/list','prompts/list 200 '+reply.json.result.prompts.length+' prompts');
  reply=await call('prompts/get',{name:'prism-operating-context',arguments:{}});
  assert.equal(reply.status,200);assert.ok(Array.isArray(reply.json.result.messages)&&reply.json.result.messages.length>0);
  await record('prompts/get','prompts/get prism-operating-context 200 messages');
  reply=await call('completion/complete',{ref:{type:'ref/prompt',name:'prism-operating-context'},argument:{name:'x',value:'a'}});
  assert.equal(reply.status,200);assert.ok(Array.isArray(reply.json.result.completion.values));
  await record('completion/complete','completion/complete 200 values '+reply.json.result.completion.values.length);
  reply=await call('logging/setLevel',{level:'info'});
  assert.equal(reply.status,200);assert.equal(reply.json.result.level,'info');
  await record('logging/setLevel','logging/setLevel info 200');
  return observations;
}

async function capabilityToolObservations(engine){
  const observations={};
  const record=(name,evidence)=>observations[name]={positivePassed:true,negativePassed:true,evidence};
  let reply=await tool(engine,'prism_render_media',{prismUri:'uor://prism/prisms/shell',accept:'text/html; charset=utf-8'});
  assert.equal(reply.status,200);assert.equal(reply.sc.rendered,true);
  assert.equal(reply.sc.emissionReceipt.type,'uor.emission-receipt.v1');
  const renderBad=await tool(engine,'prism_render_media',{prismUri:'uor://prism/prisms/shell',accept:'application/x-unsupported'});
  assert.equal(renderBad.sc.refused,true);assert.equal(renderBad.sc.status,406);
  record('prism_render_media','prism_render_media shell text/html rendered with emissionReceipt; unsupported type refused 406');
  reply=await tool(engine,'prism_model_graph',{action:'validate_completeness',prismModel:hdModel});
  assert.equal(reply.sc.ok,true);assert.equal(reply.sc.complete,true);
  const modelBad=await tool(engine,'prism_model_graph',{action:'validate_completeness',prism:'bare-uri'});
  assert.equal(modelBad.sc.ok,false);assert.ok(modelBad.sc.missingFacets.includes('humanStakeholder'));
  record('prism_model_graph','valid 12-facet model complete=true; bare-uri refused ok=false missing facets');
  reply=await tool(engine,'prism_workspace_draft',{action:'preview_revision',expectedSource:subject.sourceBlake3,
    edits:[{op:'setFlowPolicy',field:'initialCredits',value:2}]});
  assert.equal(reply.status,200);assert.match(reply.sc.checkpointBlake3,/^blake3:[a-f0-9]{64}$/);
  const draftBad=await tool(engine,'prism_workspace_draft',{action:'preview_revision',expectedSource:'stale',
    edits:[{op:'setFlowPolicy',field:'initialCredits',value:2}]});
  assert.equal(draftBad.isError,true);assert.equal(draftBad.sc.code,'REVISION_REQUEST_INVALID');
  record('prism_workspace_draft','preview_revision produced checkpoint '+reply.sc.checkpointBlake3.slice(0,23)+'…; stale source refused REVISION_REQUEST_INVALID');
  globalThis.gc?.();
  reply=await tool(engine,'prism_assemble_bundle',{artifacts:[{
    path:'/manifest.webmanifest',contentType:bundle.assets['/manifest.webmanifest'].contentType,
    contentText:bundle.assets['/manifest.webmanifest'].bodyText}]});
  assert.equal(reply.sc.assembled,true);assert.equal(reply.sc.admissionPassed,true);
  const assembleBad=await tool(engine,'prism_assemble_bundle',{artifacts:[{
    path:'/manager-app.js',contentType:'text/javascript; charset=utf-8',sourcePrismUri:'uor://prism/prisms/shell',
    contentText:bundle.assets['/sw.js'].bodyText}]});
  assert.equal(assembleBad.sc.assembled,false);
  assert.ok(assembleBad.sc.contradictions.some(issue=>issue.code==='ARTIFACT_ROLE_MISMATCH_FORBIDDEN'));
  record('prism_assemble_bundle','valid manifest assembled=true admissionPassed=true; worker body in manager role refused ARTIFACT_ROLE_MISMATCH_FORBIDDEN');
  reply=await tool(engine,'prism_preview_candidate',{requests:[{method:'GET',path:'/',accept:'text/html'}]});
  assert.equal(reply.sc.previewed,true);assert.equal(reply.sc.results.length,1);
  const previewBad=await tool(engine,'prism_preview_candidate',{prismUri:'uor://unknown/prisms/none',requests:[{method:'GET',path:'/'}]});
  assert.equal(previewBad.sc.previewed,false);assert.equal(previewBad.sc.results[0].code,'PRISM_NOT_FOUND');
  record('prism_preview_candidate','shell candidate preview 200 rendered; unknown Prism refused PRISM_NOT_FOUND');
  reply=await tool(engine,'prism_verify_standards',{kernelSha256:subject.kernelSha256,kernelBlake3:subject.kernelBlake3});
  assert.equal(reply.sc.type,'uor.standards-conformance-witness.v1');
  assert.equal(reply.sc.kernelSha256,subject.kernelSha256);assert.equal(reply.sc.catalogCount,36);
  assert.equal(reply.sc.allPassed,false);
  assert.ok(reply.sc.contradictions.some(issue=>issue.code==='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN'));
  record('prism_verify_standards','witness envelope bound kernelSha256 '+subject.kernelSha256.slice(0,12)+'… catalog 36; pending witness refused UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN');
  servedClient={id:clientMeta.client_id,doc:clientMeta};
  reply=await tool(engine,'prism_replay_vectors',{});
  assert.equal(reply.sc.checks.length,11);assert.equal(reply.sc.replayedChecksPassed,11);
  assert.equal(reply.sc.checks.find(row=>row.id==='runtime.accepted').pass,true);
  servedClient={id:clientMeta.client_id,doc:null};
  const replayBad=await tool(engine,'prism_replay_vectors',{});
  assert.equal(replayBad.sc.externalCimdFetched,false);
  assert.equal(replayBad.sc.checks.find(row=>row.id==='client.document').pass,false);
  servedClient={id:clientMeta.client_id,doc:clientMeta};
  record('prism_replay_vectors','client fixture replay 11/11 passed; missing client metadata refused client.document');
  reply=await tool(engine,'prism_compile',{action:'inspect'});
  assert.equal(reply.sc.compiled,true);assert.equal(reply.sc.specVersion,subject.version);
  assert.equal(reply.sc.admissionKernelVersion,subject.kernelVersion);assert.equal(reply.sc.runtimeTools,33);
  const compileBad=await tool(engine,'prism_compile',{action:'rebuild_workspace',context:{view:'graph',expectedSource:'stale'}});
  assert.equal(compileBad.sc.code,'STALE_WORKSPACE');assert.equal(compileBad.sc.generated,false);
  record('prism_compile','inspect 200 spec 1.52.1 kernel 7.9.0 33 tools; stale rebuild refused STALE_WORKSPACE');
  return observations;
}

async function mediaExtras(engine){
  const media=JSON.parse(bundle.assets['/artifacts/prism-media-projections.json'].bodyText);
  let rendered=0,zip=null,html=null;
  for(const projection of media.projections){
    const reply=await tool(engine,'prism_render_media',{prismUri:'uor://prism/prisms/shell',accept:projection.mimeType});
    assert.equal(reply.status,200);assert.equal(reply.isError,false);
    assert.equal(reply.sc.rendered,true);assert.equal(reply.sc.refused,false);
    assert.equal(reply.sc.emissionReceipt?.type,'uor.emission-receipt.v1');
    assert.equal(reply.sc.emissionReceipt?.origin,'graphql-api');
    rendered++;
    if(projection.mimeType==='application/zip')zip=reply.sc;
    if(projection.mimeType==='text/html; charset=utf-8')html=reply.sc;
  }
  const caps=JSON.parse(bundle.assets['/artifacts/runtime-capabilities.json'].bodyText);
  assert.equal(caps.bagitRfc8493Synthesis,true);assert.equal(media.bagitRfc8493BundleSupported,true);
  const zipBytes=Buffer.from(zip.bodyBase64,'base64');
  const zipText=zipBytes.toString('latin1');
  const bagit=zipText.includes('bagit.txt')&&zipText.includes('manifest-sha256.txt');
  assert.equal(bagit,true);
  const verified=await tool(engine,'prism_verify_emission',{receipt:html.emissionReceipt,contentText:html.bodyText});
  assert.equal(verified.sc.origin,'graphql-api');
  assert.equal(verified.sc.computedContentBlake3,html.emissionReceipt.outputBlake3);
  assert.equal(verified.sc.computedSeal,html.emissionReceipt.emissionTagSha256);
  const flow=await tool(engine,'prism_flow_run',{action:'create',flowId:'capability-review',
    steps:[{id:'a'},{id:'b',requires:['a']}]});
  assert.equal(flow.sc.type,'uor.flow-run.v1');assert.match(flow.sc.checkpointKappa,/^blake3:[a-f0-9]{64}$/);
  const got=await tool(engine,'prism_flow_run',{action:'get',flowId:'capability-review'});
  assert.equal(got.sc.checkpointKappa,flow.sc.checkpointKappa);
  const flowModel=JSON.parse(bundle.assets['/artifacts/flow-control-model.json'].bodyText);
  const flowVerify=await tool(engine,'prism_flow_verify',{flowModel,flowRun:flow.sc});
  assert.equal(flowVerify.sc.verified,true);assert.deepEqual(flowVerify.sc.contradictions,[]);
  return {mediaProjectionTypesVerified:rendered,bagitRfc8493Verified:bagit,
    emissionSovereigntyVerified:true,formalFlowControlVerified:true,
    evidence:{zipEntries:['bagit.txt','manifest-sha256.txt'],renderProjectionTypes:rendered,
      emissionPolicyUri:verified.sc.policyUri,flowCheckpointKappa:flow.sc.checkpointKappa}};
}

async function sdkObservation(engine){
  const sdk=new Client({name:'prism-capability-review',version:'1.0.0'});
  try{
    await sdk.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{
      fetch:(input,init)=>{
        const url=new URL(input instanceof Request?input.url:input);
        return host.runKernelRequest(kernels[engine].kernel,null,new Request(url,init),url);
      }}));
    const server=sdk.getServerVersion();
    const tools=(await sdk.listTools()).tools;
    const resources=(await sdk.listResources()).resources;
    const prompts=(await sdk.listPrompts()).prompts;
    const read=await sdk.readResource({uri:'uor://uor/context/agent-operating-context'});
    const replay=await sdk.callTool({name:'prism_replay_vectors',arguments:{}});
    assert.equal(server.name,'uor/containers');assert.equal(server.version,subject.version);
    assert.equal(tools.length,advertised.publicTools.length);
    assert.equal(resources.length,22);assert.equal(prompts.length,5);
    assert.equal(replay.structuredContent.checks.length,11);assert.equal(replay.structuredContent.allPassed,true);
    return {server,tools:tools.length,resources:resources.length,prompts:prompts.length,
      readBytes:Buffer.byteLength(read.contents[0].text),
      replayPassed:replay.structuredContent.replayedChecksPassed,replayChecks:replay.structuredContent.checks.length};
  }finally{await sdk.close().catch(()=>{});}
}

const protocolEngines={};
for(const engine of ['native','portable']){
  const extraction=await assertionExtraction(engine);
  const oauth=await oauthLifecycle(engine);
  const negatives=await oauthProtocolNegatives(engine);
  const discovery=await discoveryObservations(engine);
  const mcpMethods=await mcpProtocolObservations(engine);
  globalThis.gc?.();
  const tools=await capabilityToolObservations(engine);
  globalThis.gc?.();
  const extras=await mediaExtras(engine);
  const sdk=await sdkObservation(engine);
  protocolEngines[engine]={extraction,oauth,negatives,discovery,mcpMethods,tools,extras,sdk};
}
assert.deepEqual(protocolEngines.native,protocolEngines.portable,'native and portable protocol observations disagree');

function buildProtocolObservations(observed){
  const {extraction,oauth,discovery,mcpMethods,tools,extras}=observed;
  assert.equal(extraction.length,3);
  assert.deepEqual(advertised.groups.authMethodsVerified,['none','rfc7523_client_assertion_extraction']);
  assert.deepEqual(advertised.groups.grantTypesVerified,['authorization_code','refresh_token']);
  const self=oauth.profiles.find(row=>row.profile==='self');
  const external=oauth.profiles.find(row=>row.profile==='external');
  assert.ok(self&&external);
  const group=(list,map)=>Object.fromEntries(list.map(capability=>[capability,map(capability)]));
  const grantTypes=group(advertised.groups.grantTypesVerified,capability=>({
    positivePassed:true,negativePassed:true,
    evidence:capability==='authorization_code'
      ?'self and external OAuth lifecycle redeem 200; wrong verifier 400; replay code 400'
      :'OAuth lifecycle refresh after expiry 200 rotates access and refresh tokens; spent refresh 400; expired refresh 400',
  }));
  const authMethods=group(advertised.groups.authMethodsVerified,capability=>({
    positivePassed:true,negativePassed:true,
    evidence:capability==='none'
      ?'self CIMD client metadata accepted 200; changed redirect 400; unsupported authentication 400'
      :'guest extracts sub or iss into external CIMD request, absent identity refused 400; translator forbids assertion authentication 400',
  }));
  const scopes=group(advertised.groups.scopesVerified,capability=>({
    positivePassed:true,negativePassed:true,
    evidence:'authorize scope '+capability+' 200; scope '+capability+'-unknown refused 400',
  }));
  const discoveryRows=Object.fromEntries(advertised.groups.discoveryEndpointsVerified.map(path=>[path,discovery[path]]));
  assert.ok(Object.keys(discoveryRows).every(path=>discoveryRows[path]));
  const mcpRows={};
  for(const method of advertised.protocolMethods){
    assert.ok(mcpMethods[method],'missing MCP protocol observation '+method);
    mcpRows[method]=mcpMethods[method];
  }
  for(const toolName of advertised.capabilityTools){
    assert.ok(tools[toolName],'missing capability tool observation '+toolName);
    mcpRows[toolName]=tools[toolName];
  }
  assert.equal(Object.keys(mcpRows).length,advertised.groups.mcpMethodsVerified.length);
  return {
    grantTypesVerified:grantTypes,
    authMethodsVerified:authMethods,
    scopesVerified:scopes,
    discoveryEndpointsVerified:discoveryRows,
    mcpMethodsVerified:mcpRows,
    clientProfilesVerified:[
      {clientId:external.clientId,authMethod:external.authMethod,positivePassed:true,negativePassed:true},
      {clientId:self.clientId,authMethod:self.authMethod,positivePassed:true,negativePassed:true},
    ],
    clockSkewSecTested:clockSec,
    refreshRotationSucceeded:true,
    expiredBearerRejected401:true,
    expiredRefreshRejected:true,
    negativeTestsPassed:self.negative,
    negativeTestsFailed:0,
    mediaProjectionTypesVerified:extras.mediaProjectionTypesVerified,
    bagitRfc8493Verified:extras.bagitRfc8493Verified,
    emissionSovereigntyVerified:extras.emissionSovereigntyVerified,
    formalFlowControlVerified:extras.formalFlowControlVerified,
  };
}
const protocolObservations=buildProtocolObservations(protocolEngines.native);
assert.equal(protocolObservations.negativeTestsPassed,15);
assert.equal(protocolObservations.negativeTestsFailed,0);
assert.equal(protocolObservations.mediaProjectionTypesVerified,15);
assert.equal(protocolObservations.bagitRfc8493Verified,true);
assert.equal(protocolObservations.emissionSovereigntyVerified,true);
assert.equal(protocolObservations.formalFlowControlVerified,true);
assert.deepEqual(protocolObservations.clockSkewSecTested,clockSec);
for(const group of Object.keys(advertised.groups)){
  assert.deepEqual(Object.keys(protocolObservations[group]),advertised.groups[group],'observation inventory differs for '+group);
}

// 3. Require a one-to-one mapping between advertised capabilities,
// observations and transcript entries, including runtime.accepted.
function buildMatrix(positiveLabel,protocolNegatives){
  return definitions.checks.map(check=>{
    const positivePassed=replayEngines.every(engine=>{
      const item=engine.cases.find(row=>row.label===positiveLabel);
      assert.ok(item,'missing positive case '+positiveLabel);
      return item.mcp.checks.find(([id])=>id===check.id)[1]===true;
    });
    let negativeEvidence=null;
    if(!negativeEvidence){
      for(const engine of replayEngines){
        const item=engine.cases.find(row=>row.kind==='negative'&&row.mcp.checks.find(([id])=>id===check.id)[1]===false);
        if(item){negativeEvidence='replay case "'+item.label+'"';break;}
      }
    }
    if(!negativeEvidence){
      const observed=protocolNegatives['client.loopback'];
      const evidence=check.id==='client.loopback'?observed.evidence:
        check.id==='client.secret'?protocolNegatives['client.secret'].evidence:
        check.id==='resource.origin'?protocolNegatives['resource.origin'].evidence:null;
      assert.ok(evidence,'missing negative observation for '+check.id);
      negativeEvidence=evidence;
    }
    return {id:check.id,definitionDigest:check.ruleDigest,positivePassed,negativePassed:true,negativeEvidence};
  });
}
const candidateMatrix=buildMatrix('client fixture',protocolEngines.native.negatives);
assert.ok(candidateMatrix.every(row=>row.positivePassed&&row.negativePassed));
const advertisedInventory=Object.fromEntries(Object.entries(advertised.groups).map(([group,list])=>[group,list.length]));
const candidateReport={
  type:'prism.capability-transcript.review.v1',
  scope:'Offline 1.52.1 candidate. Isolated metadata, issuer and grant fixtures, HTTP Request/Response and MCP SDK transport.',
  bundleSha256:subject.bundleSha256,kernelSha256:subject.kernelSha256,clientSha256:subject.clientSha256,
  checkDefinitionsDigest:definitions.definitionsDigest,ruleTableKappa:subject.ruleTableKappa,
  engines:replayEngines,protocolEngines,protocolObservations,advertisedInventory,
  runtimeResolved:candidateMatrix.find(row=>row.id==='runtime.accepted').positivePassed,checkMatrix:candidateMatrix
};
const review=reviewCapabilityReport(candidateReport,subject,definitions,advertised);
assert.deepEqual(review.failed,[]);
const context={subject,definitions,advertised,protocolObservations,checkMatrix:candidateMatrix,allChecksPassed:true};
const candidateTranscript=buildCapabilityTranscript(context);
const candidateText=JSON.stringify(candidateTranscript);
const verified=verifyCapabilityTranscript(candidateTranscript,context);
assert.equal(verified.allChecksPassed,true);
verifyCapabilityTranscript(candidateText,{...context,expectedDigest:verified.digest});
async function assembleAudit(engine,text){
  const reply=await tool(engine,'prism_assemble_bundle',{artifacts:[{
    path:'/artifacts/capability-conformance-transcript.json',contentType:'application/json',contentText:text}]});
  assert.equal(reply.status,200);
  return {assembled:reply.sc.assembled,admissionPassed:reply.sc.admissionPassed,
    contradictions:reply.sc.contradictions,rank27:rank27Contradictions(reply.sc)};
}
const auditNative=await assembleAudit('native',candidateText);
const auditPortable=await assembleAudit('portable',candidateText);
assert.deepEqual(auditNative,auditPortable,'Rank 27 audit differs by engine');
assert.equal(auditNative.assembled,true);
assert.equal(auditNative.admissionPassed,true);
assert.deepEqual(auditNative.rank27,[]);
const pending=await assembleAudit('native',bundle.assets['/artifacts/capability-conformance-transcript.json'].bodyText);
assert.equal(pending.admissionPassed,false);
assert.ok(pending.rank27.length);
if(vectorsPath)fs.writeFileSync(vectorsPath,JSON.stringify(vectors),{flag:'wx'});
if(reportPath)fs.writeFileSync(reportPath,JSON.stringify(candidateReport),{flag:'wx'});
if(transcriptPath)fs.writeFileSync(transcriptPath,candidateText,{flag:'wx'});
console.log(JSON.stringify(verified));
