// J-33 across two processes. This process holds the human account key and
// publishes signed account records. The contributor agent is a separate process
// using the MCP SDK (mcp-delegation-client.mjs) with a key it created itself.
// Accounts, keys and the ledger are disposable. No publisher is contacted.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {createHash,createPublicKey,generateKeyPairSync,randomBytes,sign,verify} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {isDeepStrictEqual} from 'node:util';
const loopbackFetch=globalThis.fetch;
const {boot,fixtureDirectory,loadHost}=await import('./runtime.mjs');
const {capturedPosts}=await import('./fixtures.mjs');
import {grantStorage} from './grant-store.mjs';
import {reviewDelegation} from '../verifier/mcp-delegation.mjs';

const origin='https://prism.uor.foundation',endpoint=origin+'/mcp',directory='build/';
const raw=fs.readFileSync(directory+'handoff-files-child.json');
const sha=v=>createHash('sha256').update(v).digest('hex');
const fingerprint=key=>'sha256:'+sha(key);
const bundle=JSON.parse(raw),bundleSha256=sha(raw);
assert.equal(bundleSha256,'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const manifest=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText);
const edge=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const now=()=>Math.floor(Date.now()/1000);

// A cold worker gets its own module instance, so no cache survives from the
// previous one. Only the ledger and the OAuth grant store persist.
let workers=0;
async function coldWorker(portable,storage){
 const host=await loadHost(edge+'\n// worker '+ ++workers);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
 const kernel={...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory:fixtureDirectory(),
   issuerBinding:{publisher:'uor://uor.foundation',storage}};
 return request=>host.runKernelRequest(kernel,null,request,new URL(request.url));
}
function agentProcess(loopback){
 const child=fork('tests/mcp-delegation-client.mjs',[endpoint,loopback],{env:{},stdio:['ignore','inherit','inherit','ipc'],
   execArgv:['--permission','--allow-fs-read=tests/mcp-delegation-client.mjs','--allow-fs-read=node_modules','--allow-fs-read=package.json']});
 let id=0;const pending=new Map();
 const stopped=code=>{for(const {reject} of pending.values())reject(Error('Agent process exit '+code));pending.clear()};
 child.on('exit',stopped);
 const ready=new Promise((resolve,reject)=>{pending.set('ready',{resolve,reject});
   child.on('message',m=>{const key=m.ready?'ready':m.id;pending.get(key)?.resolve(m);pending.delete(key)})});
 const send=(action,args)=>new Promise((resolve,reject)=>{
   pending.set(++id,{resolve,reject});child.send({id,action,args});
 }).then(({id,...rest})=>rest);
 return {ready,send,close:()=>child.kill()};
}
// The account owner. The private key stays inside this closure.
function account(handle){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519'),publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const subject='uor://'+handle,draftKey=randomBytes(32).toString('base64url');
 const request=worker=>async(name,args,authenticated=true)=>{
   const payload='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:now()})).toString('base64url');
   const response=await worker.current(new Request(endpoint,{method:'POST',headers:{'content-type':'application/json','x-uor-draft-key':draftKey,
     ...authenticated?{authorization:'Bearer '+payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url')}:{}},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));
   const {result,error}=await response.json();
   assert.ok(!error&&!result.isError,JSON.stringify(error??result.structuredContent));
   return result.structuredContent;
 };
 const approve=p=>({payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw,
   signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),privateKey).toString('base64')});
 return {subject,handle,publicKeyRaw,draftKey,use(worker){
   const call=request(worker);
   const gql=async(query,variables,authenticated)=>{
     const {data,errors}=await call('execute_graphql',{query,variables},authenticated);
     assert.ok(!errors,JSON.stringify(errors));return data;
   };
   return {call,gql,
     async enroll(){
       const p=await gql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',{h:handle,k:publicKeyRaw},false);
       const {registerUserAccount:r}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:approve(p.prepareAccountEnrollmentStatement)},false);
       assert.equal(r.enrolled,true);assert.equal(r.subject,subject);
     },
     async delegate(agents){
       const p=await gql('query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',{a:agents});
       const {updateUserAccount:r}=await gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:approve(p.prepareAccountUpdateStatement)});
       assert.equal(r.updated,true);
       return r.account.agents;
     },
     agents:async()=>(await gql('{ userAccount }')).userAccount.account.agents
   };
 }};
}
const standards=['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0'];
const briefing=(owner,title)=>{
 const uri=owner+'/prisms/briefing';
 return {prism:'briefing',uri,title,operator:uri+'/operator',version:'0.1.0',visibility:'private',facets:{
   humanStakeholder:{goal:'Read the briefing'},machineStakeholder:{goal:'Serve the edition'},concerns:[{id:'scope',title:'Limit sharing'}],
   standardsProfile:{implementationLevel:'full',conformanceStatus:'verified',catalogArtifact:'/artifacts/standards-catalog.json',standards,referencedStandards:standards},
   threats:[{id:'privacy',control:'Delegated scope'}],opl:{objects:['Edition'],processes:['Publish'],links:[{from:'Publish',to:'Edition',label:'produces'}]},
   uml:{initialState:'Draft',states:['Draft','Issued'],transitions:[{from:'Draft',to:'Issued',event:'publish'}]},
   authorization:{policy:'Account owner'},aesthetics:{tokenSet:'w3c.dtcg-1.0'},desiredState:{version:'0.1.0',inSpec:true},
   health:{invariant:'orphans == 0'},api:{transport:endpoint,uri}}};
};
const brief=({status,refused,code,reason})=>({status,refused:!!refused,code:code??null,reason:reason??null});
const identity=({authenticated,uri,owner,role,isDelegatedAgent,isMaintainer,authMethod,authorizedResources,publicKeyRaw})=>
 ({authenticated,uri:uri??null,owner:owner??null,role,isDelegatedAgent,isMaintainer,authMethod:authMethod??null,authorizedResources,
   keyFingerprint:publicKeyRaw?fingerprint(publicKeyRaw):null});

async function journey(portable){
 const {storage,tmp}=grantStorage(),worker={};
 const restart=async()=>{worker.current=await coldWorker(portable,storage)};
 const traffic=[];
 const server=http.createServer(async(req,res)=>{
   try{
     const chunks=[];for await(const chunk of req)chunks.push(chunk);
     const body=Buffer.concat(chunks);traffic.push({headers:JSON.stringify(req.headers),body:body.toString()});
     const response=await worker.current(new Request(origin+req.url,{method:req.method,headers:req.headers,...body.length?{body}:{}}));
     res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
   }catch(error){res.writeHead(500);res.end(String(error.message))}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const loopback='http://127.0.0.1:'+server.address().port;
 const agent=agentProcess(loopback);
 try{
   await agent.ready;await restart();
   const alice=account('j33-owner'+(portable?'-portable':'')),bob=account('j33-unrelated'+(portable?'-portable':''));
   const owner=alice.use(worker),unrelated=bob.use(worker);
   await owner.enroll();await unrelated.enroll();
   const {publicKeyRaw}=await agent.send('key');
   const alias='helper',grant={agentAlias:alias,agentPublicKeyRaw:publicKeyRaw,role:'contributor',revoked:false};
   const out={engine:portable?'portable':'native',account:alice.subject,unrelated:bob.subject,agent:alice.subject+'/agents/'+alias,
     agentKey:fingerprint(publicKeyRaw),accountKey:fingerprint(alice.publicKeyRaw)};
   const writes=()=>capturedPosts.length;
   const attempt=async(name,args)=>{
     const before=writes(),reply=await agent.send('call',{name,args});
     return {...brief(reply),ledgerWrites:writes()-before};
   };
   const query=(q,variables)=>['execute_graphql',{query:q,variables}];
   const whoAmI=async()=>{
     const reply=await agent.send('call',{name:'who_am_i'});
     assert.equal(reply.status,200,JSON.stringify(reply));
     return identity(reply.value);
   };

   // 1. Discovery, authorization and the identity the server derives.
   const anonymous=await agent.send('connect',{mode:'anonymous'});
   const published=(await agent.send('discover')).tools.map(t=>t.name).sort();
   const undelegated=await agent.send('connect',{key:alice.draftKey}),unknown=await whoAmI();
   const agents=await owner.delegate([grant]);
   assert.deepEqual(agents.map(({agentAlias,agentPublicKeyRaw,role,revoked})=>({agentAlias,agentPublicKeyRaw,role,revoked})),[grant]);
   await restart();await agent.send('connect',{key:alice.draftKey});
   const delegated=await whoAmI(),available=(await agent.send('discover')).tools.map(t=>t.name).sort();
   await agent.send('connect',{claims:{sub:alice.subject,role:'maintainer'}});
   const claimedOwner=await whoAmI();
   out.discovery={server:anonymous.server,protocolVersion:anonymous.protocolVersion,anonymousTools:published.length,delegatedTools:available.length,
     manifestTools:manifest.tools.length,matchesManifest:isDeepStrictEqual(available,manifest.tools.map(t=>t.name).sort())&&
       isDeepStrictEqual(published,manifest.tools.filter(t=>t.minRoleRank===0).map(t=>t.name).sort()),sameServer:isDeepStrictEqual(anonymous.server,undelegated.server)};
   out.identity={beforeDelegation:unknown,delegated,claimedOwner};

   // 1b. The remote-assistant path. The agent signs its own OAuth authorization.
   const verifier=randomBytes(48).toString('base64url'),client_id=origin+'/oauth/client-metadata.json',redirect_uri=origin+'/oauth/callback';
   const iat=now();
   const {code}=await agent.send('authorizeCode',{sub:out.agent,aud:endpoint,client_id,redirect_uri,scope:'uor:read',iat,exp:iat+86400,
     refresh_exp:iat+2592000,pkce_s256:createHash('sha256').update(verifier).digest('base64url')});
   const token=async form=>{
     const r=await loopbackFetch(loopback+'/oauth/token',{method:'POST',body:new URLSearchParams({client_id,resource:endpoint,...form})});
     return {status:r.status,body:await r.json()};
   };
   const session=await token({grant_type:'authorization_code',code,redirect_uri,code_verifier:verifier});
   assert.equal(session.status,200);
   await agent.send('connect',{token:session.body.access_token,key:alice.draftKey});
   out.oauth={scope:session.body.scope,identity:await whoAmI(),
     edit:await attempt('prism_workspace_draft',{action:'put',draftId:'oauth',prismModel:briefing(alice.subject,'Read-only session')})};

   // 2. One allowed edit, then two kinds of refusal.
   await agent.send('connect',{key:alice.draftKey});
   const edit='Edited by the delegated agent';
   const draft=(action,extra={})=>['prism_workspace_draft',{action,draftId:'briefing',...extra}];
   out.allowed={edit:await attempt(...draft('put',{prismModel:briefing(alice.subject,edit)}))};
   // Read from a cold worker, so the value comes from the ledger.
   const read=async()=>{await restart();const r=await owner.call(...draft('get'));assert.equal(r.durable,true);return r.prismModel};
   // The kernel adds the facet mask and model digest. The rest is the edit.
   const {facetBitmask,modelKappa,...stored}=await read();
   out.allowed.ownerReadback={title:stored.title,uri:stored.uri,facetBitmask,modelKappa,exact:isDeepStrictEqual(stored,briefing(alice.subject,edit))};
   const commit='query($n:String,$m:JSON){prepareNamespaceCommitStatement(namespace:$n,prismModel:$m,visibility:"shared")}';
   out.unrelated={
     readWorkspace:await attempt('get_workspace',{namespace:bob.subject}),
     listDrafts:await attempt('prism_workspace_draft',{action:'list',owner:bob.subject}),
     writeDraft:await attempt(...draft('put',{owner:bob.subject,prismModel:briefing(bob.subject,'Intrusion')})),
     commit:await attempt(...query(commit,{n:bob.subject,m:briefing(bob.subject,'Intrusion')}))
   };
   out.unrelated.ownDraftCount=(await unrelated.call('prism_workspace_draft',{action:'list'})).count;
   // Preparing a statement grants nothing. The agent signs it and submits it.
   const administer=async changes=>{
     const p=await agent.send('call',{name:'execute_graphql',args:{query:'query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',variables:{a:changes}}});
     const {status,...dsseEnvelope}=await agent.send('approve',p.value.data.prepareAccountUpdateStatement);
     return attempt(...query('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:dsseEnvelope}));
   };
   const other=generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
   out.administrative={
     promoteSelf:await administer([{...grant,role:'operator'}]),
     enrollAnother:await administer([grant,{agentAlias:'second',agentPublicKeyRaw:other,role:'contributor',revoked:false}]),
     reconcileRelease:await attempt('prism_reconcile_patch',{operations:[]})
   };
   out.administrative.agentsUnchanged=isDeepStrictEqual(await owner.agents(),agents);

   // 3. Revoke through the account, then try the open session, a replayed
   // bearer, new sessions on a cold worker and the earlier OAuth grant.
   await agent.send('retain');
   const revoked=await owner.delegate(agents.map(a=>({...a,revoked:true})));
   assert.equal(revoked.length,1);assert.equal(revoked[0].revoked,true);
   const denied=async()=>({whoAmI:await whoAmI(),
     read:await attempt(...query('{ userAgents }')),
     workspace:await attempt('prism_workspace_draft',{action:'list',owner:alice.subject}),
     privileged:await attempt('prism_mutate',{operations:[]}),
     edit:await attempt(...draft('put',{prismModel:briefing(alice.subject,'After revocation')}))});
   out.revoked={openSession:await denied()};
   await restart();
   await agent.send('connect',{key:alice.draftKey});out.revoked.reconnected=await denied();
   out.revoked.listedTools=(await agent.send('discover')).tools.length;
   await agent.send('connect',{mode:'retained',key:alice.draftKey});out.revoked.replayedBearer=await denied();
   await agent.send('connect',{token:session.body.access_token});
   out.revoked.oauthAccess={whoAmI:await whoAmI(),read:await attempt(...query('{ userAgents }'))};
   const refreshed=await token({grant_type:'refresh_token',refresh_token:session.body.refresh_token});
   out.revoked.oauthRefresh={status:refreshed.status};
   if(refreshed.status===200){
     await agent.send('connect',{token:refreshed.body.access_token});
     Object.assign(out.revoked.oauthRefresh,{whoAmI:await whoAmI(),read:await attempt(...query('{ userAgents }'))});
   }
   // The account continues with its own key, including on the agent's draft.
   const own=identity(await owner.call('who_am_i',{}));
   assert.equal((await read()).title,edit);
   const update=await owner.call(...draft('put',{prismModel:briefing(alice.subject,'Edited by the account')}));
   out.accountAfterRevocation={whoAmI:own,saved:update.stored===true&&update.durable===true,title:(await read()).title,
     activeAgents:(await owner.gql('{ userAgents }')).userAgents.count};

   // The human key and its bearer never reach the agent's channel.
   const seen=traffic.map(t=>t.headers+t.body).join('\n');
   out.separation={agentRequests:traffic.length,distinctKeys:publicKeyRaw!==alice.publicKeyRaw,
     humanKeySeen:seen.includes(alice.publicKeyRaw)};
   return out;
 }finally{agent.close();server.close();server.closeAllConnections();fs.rmSync(tmp,{recursive:true,force:true})}
}
const results=[];
for(const portable of [false,true])results.push(await journey(portable));
const sdk=JSON.parse(fs.readFileSync('node_modules/@modelcontextprotocol/sdk/package.json')).version;
const report={type:'prism.mcp-delegation.review.v1',bundleSha256,client:{name:'@modelcontextprotocol/sdk',version:sdk,separateProcess:true},
 scope:'Isolated workers, disposable accounts and a fixture ledger. No hosted publisher was contacted.',results};
const review=reviewDelegation(report);
// The reviewer must notice each kind of missing or weakened observation.
const caught=[];
for(const [name,change] of Object.entries({
 'unverified identity':r=>{r.identity.delegated.authenticated=false},
 'wider scope':r=>{r.identity.delegated.authorizedResources.push(r.unrelated+'/*')},
 'human key':r=>{r.agentKey=r.accountKey},
 'claimed owner':r=>{r.identity.claimedOwner.uri=r.account},
 'lost edit':r=>{r.allowed.ownerReadback.exact=false},
 'cross-account read':r=>{r.unrelated.readWorkspace.status=200},
 'denied write recorded':r=>{r.unrelated.writeDraft.ledgerWrites=1},
 'self promotion':r=>{r.administrative.promoteSelf.refused=false},
 'changed agents':r=>{r.administrative.agentsUnchanged=false},
 'open session after revocation':r=>{r.revoked.openSession.edit.status=200},
 'reconnected agent':r=>{r.revoked.reconnected.whoAmI.authenticated=true},
 'replayed bearer':r=>{r.revoked.replayedBearer.read.refused=false},
 'refreshed session':r=>{if(r.revoked.oauthRefresh.status===200)r.revoked.oauthRefresh.whoAmI.authenticated=true;else r.revoked.oauthRefresh.status=200},
 'locked-out account':r=>{r.accountAfterRevocation.saved=false},
 'missing engine':(r,all)=>{all.pop()}
})){
 const copy=structuredClone(report);change(copy.results[0],copy.results);
 assert.throws(()=>reviewDelegation(copy),undefined,name);caught.push(name);
}
const output={...report,review:{...review,mutationsCaught:caught}};
fs.writeFileSync(directory+'mcp-delegation-report.json',JSON.stringify(output,null,2)+'\n');
if(process.argv.includes('--print'))console.log(JSON.stringify(output,null,2));
console.log('J-33 agent delegation passed on',results.map(r=>r.engine).join(' and '),'engines with MCP SDK',sdk+'.',caught.length,'altered reports rejected.');
