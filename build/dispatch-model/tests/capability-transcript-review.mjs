// PR #33 review: enumerate all 11 capability checks from the exact candidate
// protocol model, execute positive and negative cases on native and portable
// engines over MCP and GraphQL, prove every advertised OAuth/MCP capability,
// issue a bound Rank 27 transcript, and reject missing/duplicate/invented/
// stale/substituted evidence including the real hosted observation.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
import {
  sha256,blake3Digest,digestRecord,
  extractProtocolChecks,extractPermittedMcpMethods,deriveAdvertisedCapabilities,
  capabilitySubject,reviewCapabilityReport,buildCapabilityTranscript,
  verifyCapabilityTranscript,reviewHostedObservation,rank27Contradictions,
} from '../verifier/capability-transcript.mjs';

const subjects={
 'installed-successor':'821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9',
 'handoff-files-child':'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd',
 'routed-headers':'6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9',
 'successor-policy':'9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a',
 'authority-parts':'91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2',
 'identity-observations':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354',
 'directory-transaction':'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de',
 'transaction-editor':'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e',
 'issuer-requests':'493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e',
 'issuer-registration':'d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56',
 'issuer-browser-checks':'5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757',
 'live-version':'4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba',
 'live-continuity':'f56572cc5832b59025a2b8aa775ba4114bddc4f30558223336acc49a60ae38a6',
 'edge-response':'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e',
 'catalog-locals':'6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4',
 'combined-live':'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 'combined-account-views':'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 'issuer-transport':'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',
 'json-headers':'d0642aacef920c2a114235d15f6934acc8d3c6435942f8497bdeef6456c3d93a',
 'peer-address':'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65',
 'owner-fixed':'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef',
 'authority-trust':'a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1',
 'authority-trust-edited':'42b75873b792c08750132b6bf424d5aa6d3808e81e62055de86d236d61a5ed41',
 'publisher-studio-ownership':'0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d',
 'compact-browser':'5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d',
 'short-scopes':'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584',
 'lexical':'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc',
 'measurement-combined':'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547',
 'selection-measurement-combined-short':'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600',
 'edge-calls':'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408',
 'combined-handoff':'1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b',
 'publisher-combined-view':'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703'
};
const image=process.argv[2]??'handoff-files-child';
const privateLedger=['publisher-studio-ownership','installed-successor'].includes(image);
assert.ok(Object.hasOwn(subjects,image)&&process.argv.length<=(privateLedger?4:3),'Unknown capability review image');
const prefix=image==='handoff-files-child'?'':image+'-';
const raw=fs.readFileSync(new URL('../build/'+image+'.json',import.meta.url));
const bundle=JSON.parse(raw);
assert.equal(sha256(raw),subjects[image]);
const definitions=extractProtocolChecks(bundle);
const advertised=deriveAdvertisedCapabilities(bundle);
const subject=capabilitySubject(bundle,raw);
const clientMeta=JSON.parse(fs.readFileSync(new URL('./chatgpt-client.json',import.meta.url),'utf8'));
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

const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const originalAssets=new Map([...decoded.assets].map(([path,value])=>[path,{...value,body:value.body?Buffer.from(value.body):value.body}]));
const resetAssets=assets=>{
  assets.clear();
  for(const [path,value] of originalAssets)assets.set(path,{...value,body:value.body?Buffer.from(value.body):value.body});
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
// Use the publisher storage implementation on private-ledger images. Each
// engine gets a fresh database, even when the translator is shared.
const ledgers=new Map();
if(privateLedger){
  const storage=process.argv[3]?pathToFileURL(resolve(process.argv[3],'publisher/storage.mjs')):
    new URL('../publisher/storage.mjs',import.meta.url);
  const {initialize,openStorage}=await import(storage);
  const dir=fs.mkdtempSync(join(tmpdir(),'prism-capabilities-'));
  const cleanup=()=>fs.rmSync(dir,{recursive:true,force:true});
  process.once('exit',cleanup);
  for(const engine of ['native','portable']){
    const path=join(dir,engine+'.sqlite'),ledgerId=sha256(image+'-'+engine);
    initialize(path,ledgerId);
    const db=openStorage(path,ledgerId);
    const entry={calls:0,close:db.close,binding:{ledgerId,workspaceLedger:{async fetch(request){
      assert.equal(request.headers.get('x-prism-ledger'),ledgerId);
      const response=await db.service.fetch(request);
      assert.equal(response.headers.get('x-prism-ledger'),ledgerId);
      entry.calls++;
      return response;
    }}}};
    ledgers.set(engine,entry);
  }
}
const kernels={};
for(const engine of ['native','portable']){
  const assets=new Map();
  resetAssets(assets);
  const compiled=engine==='portable'?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  kernels[engine]={assets,compiled,kernel:{
    ...ledgers.get(engine)?.binding,
    publisherDirectory:fixtureDirectory(),compiled,assets,chunkManifest:new Map(),trustedKeys:new Set(),
    issuerBinding:{publisher:'uor://uor.foundation',storage:createStorage()},
  }};
}
const origin=image==='installed-successor'?'https://bridge.test':'https://prism.uor.foundation';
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
const runtimeComplete=assets=>mutateDoc(assets,'/artifacts/runtime-capabilities.json',doc=>{
  doc.inPrismRuntimeComplete=true;doc.graphicalAuthoringOnly=true;
});
const replayCases=[
  {label:'client fixture',kind:'positive',expectedFailed:['runtime.accepted'],client:'fixture'},
  {label:'completed runtime declaration (fixture)',kind:'fixture-positive',expectedFailed:[],client:'fixture',mutate:runtimeComplete},
  {label:'missing client metadata',kind:'negative',expectedFailed:['client.document','runtime.accepted'],client:'missing'},
  {label:'invalid client identifier',kind:'negative',expectedFailed:['client.document','runtime.accepted'],client:'identifier'},
  {label:'client secret refusal',kind:'negative',expectedFailed:['client.document','runtime.accepted'],client:'secret'},
  {label:'issuer binding mismatch',kind:'negative',expectedFailed:['issuer.binding','runtime.accepted'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/oauth-protocol-model.json',d=>{d.authorizationServerMetadata.issuer='https://another.example';})},
  {label:'missing protocol model',kind:'negative',expectedFailed:['issuer.binding','runtime.accepted'],client:'fixture',
    mutate:a=>setAsset(a,'/artifacts/oauth-protocol-model.json',null)},
  {label:'runtime external dependency not rejected',kind:'negative',expectedFailed:['runtime.accepted','runtime.externalRejected'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/uorc-rule-table-v1.json',d=>{d.ranks=d.ranks.filter(row=>row.rank!==30);})},
  {label:'media model invalid',kind:'negative',expectedFailed:['runtime.accepted','media.accepted'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/prism-media-projections.json',d=>{d.deterministicModelCompilation=false;})},
  {label:'media refusal removed',kind:'negative',expectedFailed:['runtime.accepted','media.noRefusalRejected'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/uorc-rule-table-v1.json',d=>{d.ranks=d.ranks.filter(row=>row.rank!==31);})},
  {label:'missing media model',kind:'negative',expectedFailed:['runtime.accepted','media.accepted','media.noRefusalRejected'],client:'fixture',
    mutate:a=>setAsset(a,'/artifacts/prism-media-projections.json',null)},
  {label:'manifest coverage shrink',kind:'negative',expectedFailed:['runtime.accepted','manifest.coverage'],client:'fixture',
    mutate:a=>mutateDoc(a,'/mcp-manifest.json',d=>{d.tools=d.tools.slice(0,5);d.machineJourneys=d.machineJourneys.slice(0,5);})},
  {label:'missing manifest',kind:'negative',expectedFailed:['runtime.accepted','manifest.coverage'],client:'fixture',
    mutate:a=>setAsset(a,'/mcp-manifest.json',null)},
  {label:'observer coverage shrink',kind:'negative',expectedFailed:['runtime.accepted','observer.coverage'],client:'fixture',
    mutate:a=>mutateDoc(a,'/artifacts/admission-observer-model.json',d=>{d.prisms=d.prisms.slice(0,2);})},
  {label:'missing observer model',kind:'negative',expectedFailed:['runtime.accepted','observer.coverage'],client:'fixture',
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
      assert.deepEqual(metadataRequests,[clientMeta.client_id,clientMeta.client_id]);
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

// 2. Observe advertised protocol capabilities, OAuth lifecycle, discovery and
// MCP capabilities on both engines.
const fixtureKey=crypto.generateKeyPairSync('ed25519');
const publicKeyRaw=fixtureKey.publicKey.export({format:'jwk'}).x;
const clockSec=[0,3601,86401,2592001];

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
        assert.equal(reply.status,status,profile+' '+name+' returned '+reply.status+' '+JSON.stringify(reply.json).slice(0,240));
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
  const manifest=JSON.parse(bundle.assets['/manifest.webmanifest'].bodyText);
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
  assert.equal(reply.sc.checks.length,11);assert.equal(reply.sc.replayedChecksPassed,10);
  assert.equal(reply.sc.checks.find(row=>row.id==='runtime.accepted').pass,false);
  servedClient={id:clientMeta.client_id,doc:null};
  const replayBad=await tool(engine,'prism_replay_vectors',{});
  assert.equal(replayBad.sc.externalCimdFetched,false);
  assert.equal(replayBad.sc.checks.find(row=>row.id==='client.document').pass,false);
  servedClient={id:clientMeta.client_id,doc:clientMeta};
  record('prism_replay_vectors','client fixture replay 11 checks 10 passed (runtime.accepted false on candidate); missing client metadata refused client.document');
  reply=await tool(engine,'prism_compile',{action:'inspect'});
  assert.equal(reply.sc.compiled,true);assert.equal(reply.sc.specVersion,subject.version);
  assert.equal(reply.sc.admissionKernelVersion,subject.kernelVersion);assert.equal(reply.sc.runtimeTools,33);
  const compileBad=await tool(engine,'prism_compile',{action:'rebuild_workspace',context:{view:'graph',expectedSource:'stale'}});
  assert.equal(compileBad.sc.code,'STALE_WORKSPACE');assert.equal(compileBad.sc.generated,false);
  record('prism_compile','inspect 200 spec 1.52.0 kernel 7.9.0 33 tools; stale rebuild refused STALE_WORKSPACE');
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
    assert.equal(replay.structuredContent.checks.length,11);
    return {server,tools:tools.length,resources:resources.length,prompts:prompts.length,
      readBytes:Buffer.byteLength(read.contents[0].text),
      replayPassed:replay.structuredContent.replayedChecksPassed,replayChecks:replay.structuredContent.checks.length};
  }finally{await sdk.close().catch(()=>{});}
}

const protocolEngines={};
for(const engine of ['native','portable']){
  const oauth=await oauthLifecycle(engine);
  const negatives=await oauthProtocolNegatives(engine);
  const discovery=await discoveryObservations(engine);
  const mcpMethods=await mcpProtocolObservations(engine);
  const tools=await capabilityToolObservations(engine);
  const extras=await mediaExtras(engine);
  const sdk=await sdkObservation(engine);
  protocolEngines[engine]={oauth,negatives,discovery,mcpMethods,tools,extras,sdk};
}
assert.deepEqual(protocolEngines.native,protocolEngines.portable,'native and portable protocol observations disagree');

function buildProtocolObservations(observed){
  const {oauth,negatives,discovery,mcpMethods,tools,extras}=observed;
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
      :'external ChatGPT CIMD profile accepted 200 and redeemed; unsupported authentication 400',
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
    if(check.id==='runtime.accepted'){
      negativeEvidence='candidate incomplete runtime declaration fails rank 30/32; completed in-memory declaration passes on both engines';
    }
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
const completedMatrix=buildMatrix('completed runtime declaration (fixture)',protocolEngines.native.negatives);
assert.deepEqual(candidateMatrix.find(row=>row.id==='runtime.accepted').positivePassed,false);
assert.deepEqual(completedMatrix.find(row=>row.id==='runtime.accepted').positivePassed,true);
const advertisedInventory=Object.fromEntries(Object.entries(advertised.groups).map(([group,list])=>[group,list.length]));
const reportBase={
  type:'prism.capability-transcript.review.v1',
  scope:'Isolated candidate engines with fixture client metadata and isolated publisher storage; real hosted read-only observation recorded separately',
  bundleSha256:subject.bundleSha256,kernelSha256:subject.kernelSha256,clientSha256:subject.clientSha256,
  checkDefinitionsDigest:definitions.definitionsDigest,ruleTableKappa:subject.ruleTableKappa,
  engines:replayEngines,protocolObservations,advertisedInventory,
};
const candidateReport={...reportBase,runtimeResolved:false,checkMatrix:candidateMatrix};
const completeReport={...reportBase,runtimeResolved:true,checkMatrix:completedMatrix};
const candidateReview=reviewCapabilityReport(candidateReport,subject,definitions,advertised);
assert.deepEqual(candidateReview.failed,['runtime.accepted']);
assert.equal(candidateReview.runtimeAccepted,false);
const completeReview=reviewCapabilityReport(completeReport,subject,definitions,advertised);
assert.deepEqual(completeReview.failed,[]);
assert.equal(completeReview.runtimeAccepted,true);

const transcriptContext={subject,definitions,advertised,protocolObservations};
const candidateTranscript=buildCapabilityTranscript({...transcriptContext,checkMatrix:candidateMatrix});
const candidateText=JSON.stringify(candidateTranscript);
const candidateVerification=verifyCapabilityTranscript(candidateTranscript,{
  ...transcriptContext,checkMatrix:candidateMatrix,allChecksPassed:false,
});
const completedTranscript=buildCapabilityTranscript({...transcriptContext,checkMatrix:completedMatrix});
const completedVerification=verifyCapabilityTranscript(completedTranscript,{
  ...transcriptContext,checkMatrix:completedMatrix,allChecksPassed:true,
});
assert.equal(candidateVerification.allChecksPassed,false);
assert.equal(completedVerification.allChecksPassed,true);
verifyCapabilityTranscript(candidateText,{...transcriptContext,checkMatrix:candidateMatrix,
  allChecksPassed:false,expectedDigest:candidateVerification.digest});

// 4. Check the candidate's own Rank 27/28 document validation and reject
// missing, duplicate, invented, stale and substituted transcript cases.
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
const completeAudit=await assembleAudit('native',JSON.stringify(completedTranscript));
assert.equal(completeAudit.admissionPassed,true);
assert.deepEqual(completeAudit.rank27,[]);

const rejected=[];
async function expectReject(name,fn,pattern){
  let failed=false;
  try{await fn();}
  catch(error){
    failed=true;
    assert.match(error.message,pattern,name+' unexpected error: '+error.message);
  }
  assert.equal(failed,true,name+' was not refused');
  rejected.push(name);
}
const verify=doc=>verifyCapabilityTranscript(doc,{...transcriptContext,checkMatrix:candidateMatrix,allChecksPassed:false});
await expectReject('missing advertised capability',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.advertisedCapabilities.grantTypesVerified=changed.advertisedCapabilities.grantTypesVerified.slice(1);
  return verify(changed);
},/missing capability/);
await expectReject('duplicate advertised capability',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.advertisedCapabilities.grantTypesVerified.push({...changed.advertisedCapabilities.grantTypesVerified[0]});
  return verify(changed);
},/duplicate capability/);
await expectReject('invented advertised capability',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.advertisedCapabilities.mcpMethodsVerified.push({capability:'invented_write',positivePassed:true,negativePassed:true});
  return verify(changed);
},/invented capability/);
await expectReject('missing capability check',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.capabilityChecks=changed.capabilityChecks.filter(row=>row.id!=='runtime.accepted');
  return verify(changed);
},/missing capability: runtime\.accepted/);
await expectReject('duplicate capability check',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.capabilityChecks.push({...changed.capabilityChecks.find(row=>row.id==='runtime.accepted')});
  return verify(changed);
},/duplicate capability/);
await expectReject('invented capability check',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.capabilityChecks.push({id:'invented.check',definitionDigest:'blake3:'+'0'.repeat(64),
    positivePassed:true,negativePassed:true,negativeEvidence:'invented'});
  return verify(changed);
},/invented capability/);
await expectReject('stale kernel',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.kernelSha256='0'.repeat(64);
  return verify(changed);
},/stale kernel/);
const historicalTranscript=JSON.parse(fs.readFileSync(new URL('../../../work/new_capability-conformance-transcript.json',import.meta.url),'utf8'));
await expectReject('historical stale-kernel transcript',()=>verifyCapabilityTranscript(historicalTranscript,{
  ...transcriptContext,checkMatrix:candidateMatrix,allChecksPassed:false,
}),/stale kernel/);
await expectReject('substituted transcript digest',()=>verifyCapabilityTranscript(candidateText,{
  ...transcriptContext,checkMatrix:candidateMatrix,allChecksPassed:false,
  expectedDigest:digestRecord(Buffer.from('{"substituted":true}')),
}),/substituted transcript/);
await expectReject('substituted transcript observation',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.negativeTestsPassed=99;
  return verify(changed);
},/negative rejection count differs/);
await expectReject('mock verification flag',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.selfCimdOnly=true;
  return verify(changed);
},/mock or toy/);
await expectReject('tampered check definition digest',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.capabilityChecks[0].definitionDigest='blake3:'+'1'.repeat(64);
  return verify(changed);
},/check definition digest differs/);
await expectReject('missing advertised group',()=>{
  const changed=structuredClone(candidateTranscript);
  delete changed.advertisedCapabilities.scopesVerified;
  return verify(changed);
},/advertised capability groups differ/);
await expectReject('forged positive capability observation',()=>{
  const changed=structuredClone(candidateTranscript);
  changed.capabilityChecks.find(row=>row.id==='runtime.accepted').positivePassed=true;
  return verify(changed);
},/transcript positive observation differs/);

// Rank 27/28 document rules also reject the key malformed fields.
async function auditMutation(label,mutate,code){
  const changed=structuredClone(candidateTranscript);
  mutate(changed);
  const result=await assembleAudit('native',JSON.stringify(changed));
  assert.equal(result.admissionPassed,false,label);
  assert.ok(result.contradictions.some(issue=>issue.code===code),label+' expected '+code+' got '+JSON.stringify(result.contradictions));
  rejected.push('rank27 '+label);
}
await auditMutation('missing advertised map',doc=>{delete doc.advertisedCapabilities;},'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN');
await auditMutation('negative vector absent',doc=>{doc.advertisedCapabilities.grantTypesVerified[0].negativePassed=false;},'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN');
await auditMutation('self-CIMD only',doc=>{doc.selfCimdOnly=true;},'MOCK_OR_TOY_VERIFICATION_FORBIDDEN');
await auditMutation('zero clock only',doc=>{doc.zeroClockOnly=true;},'MOCK_OR_TOY_VERIFICATION_FORBIDDEN');
await auditMutation('missing negative test count',doc=>{doc.negativeTestsPassed=0;},'MOCK_OR_TOY_VERIFICATION_FORBIDDEN');
await auditMutation('portable parity failed',doc=>{doc.dualVmParity.portablePassed=false;},'MOCK_OR_TOY_VERIFICATION_FORBIDDEN');

// 5. Check the recorded real hosted operations and the publisher Rank 27 result.
const hosted=JSON.parse(fs.readFileSync(new URL('../../../docs/evidence/capability-hosted-observation.json',import.meta.url),'utf8'));
const hostedReview=reviewHostedObservation(hosted,subject,advertised);
assert.equal(hostedReview.staleKernel,true);
assert.equal(hostedReview.canSubstituteCandidateTranscript,false);
assert.equal(hostedReview.publisherRank27.code,'UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN');
assert.match(hostedReview.publisherRank27.message,/Rank 27/);
assert.equal(hostedReview.issuedTranscriptAdmissionPassed,true);
const scmReview=JSON.parse(fs.readFileSync(new URL('../build/prism-1.52.0-scm-review.json',import.meta.url),'utf8'));
const recordedRank27=scmReview.hostedArtifactCheck.contradictions.find(issue=>issue.code==='UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN');
assert.ok(recordedRank27&&/Rank 27/.test(recordedRank27.message));
await expectReject('hosted replay summary substituted',()=>{
  return verifyCapabilityTranscript(hosted.mcp.replay.summary,{...transcriptContext,checkMatrix:candidateMatrix,allChecksPassed:false});
},/stale kernel or spec version/);

const result={
  type:'prism.capability-transcript.review.v1',
  scope:candidateReport.scope,
  candidate:{bundleSha256:subject.bundleSha256,kernelSha256:subject.kernelSha256,
    version:subject.version,kernelVersion:subject.kernelVersion,
    ruleTableKappa:subject.ruleTableKappa,ruleEvaluatorVersion:subject.ruleEvaluatorVersion,
    ruleTableEvaluatorVersion:subject.ruleTableEvaluatorVersion,
    modelKappa:subject.modelKappa,sourceBlake3:subject.sourceBlake3,
    checkDefinitionsDigest:definitions.definitionsDigest,
    checkDefinitionDigests:Object.fromEntries(definitions.checks.map(row=>[row.id,row.ruleDigest])),
    checkCount:definitions.ids.length},
  report:candidateReport,
  review:candidateReview,
  completedRuntimeFixture:{scope:'In-memory fixture only; default candidate declaration remains incomplete',review:completeReview,
    transcriptDigest:completedVerification.digest,allChecksPassed:completedVerification.allChecksPassed},
  transcript:{digest:candidateVerification.digest,canonicalDigest:candidateVerification.canonicalDigest,
    allChecksPassed:candidateVerification.allChecksPassed,
    file:'build/'+prefix+'capability-conformance-transcript.json'},
  rank27:{engine:'native+portable',assembled:auditNative.assembled,admissionPassed:auditNative.admissionPassed,
    contradictions:auditNative.contradictions,rank27Contradictions:auditNative.rank27},
  hosted:{review:hostedReview,recordedScmContradiction:recordedRank27,
    capturedObservation:'docs/evidence/capability-hosted-observation.json'},
  rejected,
};
for(const [engine,ledger] of ledgers){
  await ledger.close();
  assert.ok(ledger.calls>0,engine+' did not exercise its private ledger');
  console.log(engine,'private ledger replies',ledger.calls);
}
fs.writeFileSync(new URL('../build/'+prefix+'capability-conformance-transcript.json',import.meta.url),candidateText);
fs.writeFileSync(new URL('../build/'+prefix+'capability-transcript-report.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log('Capability transcript review passed: 11 checks on both engines, '+
  Object.values(advertisedInventory).reduce((total,count)=>total+count,0)+' advertised capabilities, '+
  rejected.length+' mutations refused, Rank 27 transcript '+candidateVerification.digest.blake3.slice(0,23)+'…');
console.log('Candidate runtime.accepted remains blocked on #8; the in-memory complete-runtime fixture passes 11/11.');
