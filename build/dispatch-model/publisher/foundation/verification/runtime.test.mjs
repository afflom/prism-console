// Offline replay of the published host against the real Foundation SQLite adapter.
// Only upstream public services are fixtures. No network or live identities.
import {checkPublisher,observeBindings} from '../../../tests/publisher-readiness.mjs';
import {test} from 'node:test';
import {request as httpRequest} from 'node:http';
import {listen} from '../serve.mjs';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
// Reviewed UOR requirements only. Evaluate them without preparing, signing,
// submitting or activating a proposal.
const evidence=JSON.parse(readFileSync(new URL('./verification.json',import.meta.url)));
assert.equal(evidence.operationsFile,'operations.json');
const bytes=readFileSync(new URL('./operations.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),evidence.operationsSha256);
const operations=JSON.parse(bytes);
const forbidden=structuredClone(operations);
forbidden.find(change=>change.prism==='access-control').payload.bad='function() {}'; // D-1


const fixture=path=>fileURLToPath(new URL('../../cloudflare/'+path,import.meta.url));
const checked=(path,sha)=>{
 const bytes=readFileSync(fixture(path));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
 return JSON.parse(bytes);
};
const origin='https://prism.uor.foundation',resource=origin+'/mcp';
const client=checked('verification/oauth-client-test.json','091b4939e4344d7c288a2a4b56e7bd418ecf2c5bc5ec1ee9c197fb0e659535cd');
const {client_id,redirect_uris:[redirect_uri]}=client;
const decode=base64=>JSON.parse(Buffer.from(base64,'base64'));

// Only the two identical, independently pinned public model bodies are used
// from the archived bundle. The host, kernel and rule table come from 1.52.
const releaseAssets=JSON.parse(readFileSync(new URL('../../../build/bundle.json',import.meta.url))).assets;
const publicModels=new Map();
for(const [name,digest] of [
 ['oauth-protocol-model','204835af3b191414eeccb5d11d335fe025d4f625b2e18c3d1246f59feab51c2a'],
 ['admission-observer-model','2fdfbcff905c16e8ceea3951ac420c3bd7e1b79e61af201feaecbef12512142e']
]){
 const path='/artifacts/'+name+'.json';
 const text=releaseAssets[path].bodyText;
 assert.equal(createHash('sha256').update(text).digest('hex'),digest);
 publicModels.set(path,text);
}
function offline(t){
 assert.equal(evidence.logSha256,'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const rows=checked('verification/public-log.json',evidence.logSha256);
 const index=new Map(),heads=[],unexpected=[];
 for(const [id,row] of Object.entries(rows)){
   const entry=decode(row.attestation.data);
   for(const part of entry.subject)index.set(part.digest.sha256,[id]);
   if(entry.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&
      entry.predicate.version==='1.52.0')heads.push(row);
 }
 assert.equal(heads.length,1);
 // The private directory is consulted only on a populated ledger lookup.
 // Supply a disposable index entry with pending retrieval, no real accounts.
 const tag=createHash('sha256').update(evidence.parent.uri+'#pure-kappa-ledger-v1').digest('hex');
 const synthetic='3f28651b144fe93c'+tag;
 assert.ok(!index.has(tag));
 index.set(tag,[synthetic]);
 let lookupCount=0;
 const signatures=decode(heads[0].body).spec.content.envelope.signatures;
 assert.equal(signatures.length,1);
 const key=createPublicKey(Buffer.from(signatures[0].publicKey,'base64')).export({format:'jwk'});
 assert.equal(key.crv,'Ed25519');
 t.mock.method(globalThis,'fetch',async(input,options)=>{
   const request=new Request(input,options),url=new URL(request.url);
   if(url.href===client_id&&request.method==='GET')return Response.json(client);
   if(['https://dns.google','https://cloudflare-dns.com'].includes(url.origin)){
     const name=url.searchParams.get('name');
     return Response.json({Answer:name==='_uor.prism.uor.foundation'?[{data:'v=uor1; auth=ed25519:'+key.x}]:[]});
   }
   if(url.origin==='https://rekor.sigstore.dev'&&request.method==='POST'){
     const body=await request.json();
     if(url.pathname==='/api/v1/index/retrieve'){
       if(body.hash==='sha256:'+tag)lookupCount++;
       return Response.json(index.get(body.hash.slice(7))||[]);
     }
     if(url.pathname==='/api/v1/log/entries/retrieve')
       return Response.json(body.entryUUIDs.filter(id=>id!==synthetic).map(id=>({[id]:rows[id]})));
   }
   if(url.origin==='https://delegated-ipfs.dev'&&request.method==='GET')return new Response(null,{status:404});
   if(request.method==='GET'&&['ipfs.filebase.io','ipfs.orbitor.dev','dweb.link','ipfs.io'].includes(url.hostname)){
     const path=url.pathname.replace(/^\/ipns\/[^/]+/,'');
     if(publicModels.has(path))return new Response(publicModels.get(path),{headers:{'content-type':'application/json'}});
   }
   unexpected.push(url.hostname);
   throw Error('External fetch forbidden');
 });
 t.after(()=>assert.deepEqual(unexpected,[]));
 return {head:Buffer.from(heads[0].attestation.data,'base64'),lookups:()=>lookupCount};
}

// This goes through the actual HTTP adapter. Record input at the release
// boundary to detect a transport dropping capability or draft headers.
const markers={'x-uor-test-extension':'future-field','mcp-session-id':'session-fixture','x-uor-capability':'capability-fixture',
 'x-uor-draft-key':'draft-fixture','x-uor-emission-tag':'receipt-fixture'};
async function overSocket(runtime,socketPath){
 const expected=['accept','authorization','content-type','mcp-session-id',
   'x-uor-capability','x-uor-draft-key','x-uor-emission-tag','x-uor-test-extension'];
 const observed=new Set();
 const close=await listen({origin:runtime.origin,close:()=>runtime.close(),fetch(request){
   for(const name of expected){
     const value=request.headers.get(name);
     if(value&&(!Object.hasOwn(markers,name)||value===markers[name]))observed.add(name);
   }
   return runtime.fetch(request);
 }},socketPath);
 async function fetch(request){
   const url=new URL(request.url);
   assert.equal(url.origin,origin);
   const headers={...Object.fromEntries(request.headers),host:url.host};
   const body=request.body?Buffer.from(await request.arrayBuffer()):null;
   return new Promise((resolve,reject)=>{
     const req=httpRequest({socketPath,agent:false,path:url.pathname+url.search,
       method:request.method,headers},res=>{
       const chunks=[];
       res.on('data',b=>chunks.push(b));
       res.once('error',reject);
       res.once('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
     });
     req.once('error',reject);
     req.end(body);
   });
 }
 return {fetch,close,check:()=>assert.deepEqual([...observed].sort(),expected)};
}

for(const wire of [false,true])test('signed 1.52 host and SQLite grants via '+(wire?'Unix HTTP':'direct fetch'),async t=>{
 const ledger=offline(t);
 const {initialize,openRuntime}=await import('../runtime.mjs');
 const dir=mkdtempSync(join(tmpdir(),'prism-foundation-'));
 let service;
 t.after(async()=>{try{await service?.close()}finally{rmSync(dir,{recursive:true,force:true})}});
 const databasePath=join(dir,'grants.sqlite'),directoryPath=join(dir,'directory.json');
 const hostPath=fixture('worker/shim52.mjs'),databaseId=initialize({databasePath});
 const start=async()=>{
   const runtime=await openRuntime({databasePath,directoryPath,hostPath,databaseId});
   if(!wire)return runtime;
   try{return await overSocket(runtime,join(dir,'prism.sock'))}
   catch(e){await runtime.close();throw e}
 };
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 const publisher='uor://uor.foundation',subject='uor://fixture-owner';
 const writeDirectory=revoked=>writeFileSync(directoryPath,JSON.stringify({
   type:'prism.publisher.directory.v1',publisher,issuedCertificates:[{certificate:{
     subject,issuer:publisher,role:'maintainer',revoked,publicKey:{raw:publicKeyRaw}
   }}]
 }),{mode:0o600});
 writeDirectory(false);
 service=await start();
 const json=async(path,body,token,handler=service)=>{
   const response=await handler.fetch(new Request(origin+path,{method:'POST',headers:{
     'content-type':'application/json',accept:'application/json',authorization:'Bearer '+token
   },body:JSON.stringify(body)}));
   const text=await response.text();
   return {status:response.status,data:response.status===200?JSON.parse(text):null};
 };
 const call=(token,name,args={})=>json('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},token);
 const tool=async(...args)=>{
   const {status,data}=await call(...args);
   assert.equal(status,200);
   assert.equal(data.id,1);
   assert.ok(data.result?.structuredContent&&!data.result.isError,'Tool unavailable: '+args[1]);
   return data.result.structuredContent;
 };
 const signed=(prefix,claims)=>{
   const encoded=Buffer.from(JSON.stringify(claims)).toString('base64url');
   return prefix+encoded+'.'+sign(null,Buffer.from('uor1.'+encoded),privateKey).toString('base64url');
 };
 const iat=Math.floor(Date.now()/1000);
 const proof=signed('uor1.',{aud:resource,publicKeyRaw,iat});
 const lookup=handler=>json('/graphql',{query:'{ whoAmI }'},proof,handler);
 const enrolled=await lookup();
 assert.equal(enrolled.status,200);
 assert.equal(enrolled.data.data.whoAmI.uri,subject);
 assert.equal(enrolled.data.data.whoAmI.isMaintainer,true);

 const scope='uor:read uor:mutate uor:publish uor:admin';
 const verifier=randomBytes(45).toString('base64url');
 const code_challenge=createHash('sha256').update(verifier).digest('base64url');
 const consent=redirect_uri=>service.fetch(new Request(origin+'/oauth/authorize?'+new URLSearchParams({
   client_id,redirect_uri,response_type:'code',scope,resource,code_challenge,
   code_challenge_method:'S256',state:randomBytes(24).toString('hex')
 }),{headers:{accept:'text/html'}}));
 const page=await consent(redirect_uri);
 assert.equal(page.status,200);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.ok((await page.text()).includes('Authorize access'));
 assert.equal((await consent('https://example.invalid/callback')).status,400);

 // Simulate browser approval with a disposable enrolled key.
 const code=signed('uor_code1.',{client_id,redirect_uri,scope,publicKeyRaw,sub:subject,
   iat,exp:iat+86400,refresh_exp:iat+2592000,jti:randomBytes(16).toString('hex'),
   aud:resource,pkce_s256:code_challenge});
 const token=async(fields,handler=service)=>{
   const response=await handler.fetch(new Request(origin+'/oauth/token',{method:'POST',
     headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},
     body:new URLSearchParams({client_id,resource,...fields})}));
   return {status:response.status,data:await response.json()};
 };
 const redeem=handler=>token({redirect_uri,grant_type:'authorization_code',code,code_verifier:verifier},handler);
 const redemptions=await Promise.all([redeem(),redeem()]);
 assert.deepEqual(redemptions.map(r=>r.status).sort(),[200,400]);
 const first=redemptions.find(r=>r.status===200);
 assert.equal(first.status,200);
 await service.close();
 service=await start();
 const replay=await redeem();
 assert.equal(replay.status,400);
 const session=await call(first.data.access_token,'who_am_i');
 const identity=await tool(first.data.access_token,'who_am_i');
 assert.equal(identity.uri,subject);
 assert.equal(identity.isMaintainer,true);
 const refresh=()=>token({grant_type:'refresh_token',refresh_token:first.data.refresh_token});
 const rotations=await Promise.all([refresh(),refresh()]);
 assert.deepEqual(rotations.map(x=>x.status).sort(),[200,400]);
 const current=rotations.find(x=>x.status===200).data.access_token;
 const replaced=await call(first.data.access_token,'who_am_i');
 assert.equal(replaced.status,401);
 const rotated=await call(current,'who_am_i');
 assert.equal((await tool(current,'who_am_i')).uri,subject);
 const workspace=await tool(current,'get_workspace');
 for(const [field,value] of Object.entries(evidence.parent))assert.equal(workspace[field],value,field);
 assert.equal(workspace.version,'1.52.0');
 assert.equal(workspace.channel,'stable');
 assert.equal(JSON.stringify(workspace).includes(publicKeyRaw),false);
 t.diagnostic('Consent, authenticated workspace, restart replay denial and concurrent single-winner rotation passed.');

 // Query the authenticated machine interface. No fixture fills in an MCP result.
 const resolve=uri=>tool(current,'resolve_resource',{uri});
 const context=await resolve('uor://uor/context/agent-operating-context');
 const registry=await resolve('uor://uor/adrs');
 const delegation='adr-0009-semver-rbac-operator-delegation';
 assert.equal(workspace.policyPinMatches,true);
 assert.equal(context.specVersion,workspace.version);
 assert.equal(Object.keys(registry.adrs).length,context.adrCount);
 assert.ok(context.adrIndex.includes(delegation));
 assert.equal(registry.adrs[delegation].kappa,'blake3:9b370db56724bbefcbfd4a8046b335c8eb9fbe287d4435d28cdf0fbcf745302a');
 assert.deepEqual(context.semverGovernance,{majorMinorRole:'maintainer',patchRole:'operator',patchRequiresAdmission:true});

 // The 1.52 tool resolver does not cover every advertised MCP resource.
 // Read the full protocol and observer documents via the standard resource method.
 const readResource=async(uri,path)=>{
   const result=await json('/mcp',{jsonrpc:'2.0',id:2,method:'resources/read',params:{uri}},current);
   assert.equal(result.status,200);
   const content=result.data.result.contents;
   assert.equal(content.length,1);
   assert.equal(content[0].uri,uri);
   assert.equal(content[0].mimeType,'application/json');
   const doc=JSON.parse(content[0].text);
   assert.deepEqual(doc,JSON.parse(publicModels.get(path)));
   return doc;
 };
 const oauth=await readResource('uor://uor/protocol/oauth-model','/artifacts/oauth-protocol-model.json');
 const observer=await readResource('uor://uor/admission/observer-model','/artifacts/admission-observer-model.json');
 const publicJson=async path=>{
   const res=await service.fetch(new Request(origin+path));
   assert.equal(res.status,200);
   return res.json();
 };
 const discovery=await publicJson('/.well-known/oauth-authorization-server');
 for(const [name,expected] of Object.entries({
   'openid-configuration':oauth.openidConfiguration,'jwks.json':oauth.jwks,
   'oauth-authorization-server':oauth.authorizationServerMetadata,
   'oauth-protected-resource':oauth.protectedResourceMetadata
 }))assert.deepEqual(await publicJson('/.well-known/'+name),expected);
 for(const name of ['access-control','namespace-identity','release-authority','container-scm','distribution']){
   const entry=observer.prisms.find(row=>row.prism===name);
   const prism=await resolve(entry.cloudEventSource);
   assert.equal(prism.uri,entry.cloudEventSource);
   assert.equal(prism.operator,entry.operatorUri);
   assert.equal(prism.admissionSpecVersion,observer.specVersion);
   assert.equal(prism.inSpec,true);
 }
 const rules=await publicJson('/artifacts/uorc-rule-table-v1.json');
 assert.equal(rules.ranks.length,context.ranks);
 assert.equal(rules.ranks[0].antiPatternUri,context.firstAntiPattern);
 assert.equal(rules.admissionKernelVersion,observer.admissionKernelVersion);
 assert.equal(rules.admissionKernelVersion,context.admissionKernelVersion);
 t.diagnostic('Verified UOR context, ADR delegation, five Prism operators, protocol discovery and observer model.');

 // An MCP grant is audience-bound. Evaluate GraphQL through the MCP tool.
 assert.equal((await json('/graphql',{query:'{ whoAmI }'},current)).status,403);
 const evaluate=async(delta,expected)=>{
   const witness=await tool(current,'prism_verify_testnet',{operations:delta});
   for(const [field,value] of Object.entries(expected.prism_verify_testnet))
     assert.deepEqual(field==='eventId'?witness.cloudEvent.id:witness[field],value,field);
   const evaluated=await tool(current,'execute_graphql',{
     query:'query($ops:JSON!,$head:String!){evaluateGraphDelta(operations:$ops,expectedRevision:$head)}',
     variables:{ops:delta,head:workspace.revision}
   });
   const verdict=evaluated.data.evaluateGraphDelta;
   assert.equal(verdict.headRevision,workspace.revision);
   for(const [key,value] of Object.entries(expected.evaluateGraphDelta))
     assert.deepEqual(verdict[key],value,key);
   return witness;
 };
 const report=await evaluate(operations,evidence.accepted);
 assert.equal(report.ruleTableKappa,rules.kappa);
 assert.equal(report.ruleTableRankCount,context.ranks);
 assert.equal(report.closureGates,context.closureGates);
 assert.equal(report.admissionKernelVersion,'7.9.0');
 assert.equal(report.batteryRevision,'blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec');
 assert.equal(report.ruleTableKappa,'blake3:bbb63d4a87e2ca89a47057a697eb550c36d93e2b832bfd68da18652457f9633d');
 assert.equal(report.operationsKappa,evidence.accepted.prism_verify_testnet.operationsKappa);
 assert.equal(report.userOperationsEvaluated,true);
 assert.equal(report.userAdmissible,true);
 assert.equal(report.allPassed,true);
 assert.equal(report.plantedDefectsTotal,52);
 assert.equal(report.plantedDefectsCaught,52);
 const cases=report.plantedDefectInventory.slice(0,-1);
 assert.deepEqual(cases.map(row=>row.id),Array.from({length:52},(_,n)=>'D-'+(n+1)));
 assert.ok(cases.every(row=>row.caught===true));
 assert.deepEqual(report.plantedDefectInventory.at(-1),{id:'D-dynamic-rule-table',tested:0,caught:0});
 const invalid=await evaluate(forbidden,evidence.negative);
 assert.notEqual(invalid.operationsKappa,report.operationsKappa);
 assert.ok(invalid.userContradictions.some(issue=>issue.code==='IMPERATIVE_CODE_MUTATION_FORBIDDEN'));
 assert.equal(invalid.userAdmissible,false);
 assert.equal(invalid.allPassed,false);
 t.diagnostic(JSON.stringify({total:report.plantedDefectsTotal,caught:report.plantedDefectsCaught,
   admitted:report.userAdmissible,allPassed:report.allPassed,misses:report.plantedDefectInventory?.filter(x=>x.caught===false).map(x=>x.id)}));

 // Keep a separate healthy control for evaluating evidence after revocation.
 const controlPath=join(dir,'control.json');
 writeFileSync(controlPath,readFileSync(directoryPath),{mode:0o600});
 const control=await openRuntime({databasePath,directoryPath:controlPath,hostPath,databaseId});
 t.after(()=>control.close());
 const operator=(await resolve('uor://uor/prisms/access-control')).operator;

 // Measure the unmodified release with no private bindings, then with a
 // directory alone. Both are different from an unhealthy database.
 const {default:raw,publisherHost}=await import(hostPath);
 const {PRIVATE_DIRECTORY,ISSUER,INTEROP}=publisherHost(null);
 const declarations=[PRIVATE_DIRECTORY.binding,ISSUER.binding,INTEROP.binding];
 const anonymous=()=>new Request(origin+'/graphql',{method:'POST',
   headers:{'content-type':'application/json'},body:JSON.stringify({query:'{ whoAmI }'})});
 const before=ledger.lookups();
 const missing=await raw.fetch(anonymous(),{});
 assert.equal(missing.status,503);
 assert.equal((await missing.json()).error,'PUBLISHER_DIRECTORY_UNAVAILABLE');
 assert.ok(ledger.lookups()>before,'Missing-directory check skipped the populated ledger');
 const directory=JSON.parse(readFileSync(directoryPath));
 const env={[PRIVATE_DIRECTORY.binding]:directory};
 const requestedBindings=await observeBindings(raw,anonymous(),env);
 const extraBinding=await observeBindings(raw,anonymous(),env,true);
 const identityOnly={fetch:req=>raw.fetch(req,env)};
 const withoutTransactions={account:await lookup(identityOnly),
   redemptions:[await redeem(identityOnly),await redeem(identityOnly)]};
 assert.ok(withoutTransactions.redemptions.every(r=>r.data.error==='temporarily_unavailable'));
 assert.equal(withoutTransactions.account.data.data.whoAmI.uri,subject);
 assert.deepEqual(withoutTransactions.redemptions.map(r=>r.status),[503,503]);

 // A fresh empty database instead of the retained one accepts an old code.
 // Only the disposable fixture is forked. Never reset the control store.
 const lost=join(dir,'lost.sqlite');
 const wrong=await openRuntime({hostPath,directoryPath,databasePath:lost,databaseId:initialize({databasePath:lost})});
 let reset;
 try{reset=await redeem(wrong)}finally{await wrong.close()}
 assert.equal(reset.status,200);
 writeDirectory(true);
 assert.equal((await lookup()).data.data.whoAmI.isMaintainer,false);
 const revoked=await tool(current,'who_am_i');
 assert.equal(revoked.isMaintainer,false);
 writeFileSync(directoryPath,'{');
 assert.equal((await lookup()).status,503);
 unlinkSync(directoryPath);
 const unavailable=await call(current,'who_am_i');
 assert.equal(unavailable.status,503);
 const publicPage=await service.fetch(new Request(origin+'/mcp-manifest.json',{headers:markers}));
 if(wire)service.check();
 assert.equal(publicPage.status,200);
 assert.equal((await publicPage.json()).version,'1.52.0');
 assert.equal((await consent(redirect_uri)).status,503);
 const evaluateRule=async args=>{
   const result=await json('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
     params:{name:'prism_compile',arguments:args}},current,control);
   assert.equal(result.status,200);
   assert.ok(!result.data.result.isError);
   return result.data.result.structuredContent;
 };
 const readiness=await checkPublisher(evaluateRule,{
   declarations,requestedBindings,
   publisher:directory.publisher,observer:operator,operations:bytes,workspace,head:ledger.head,host:readFileSync(hostPath),
   witness:report,lookupCount:ledger.lookups(),account:enrolled,subject,publicKeyRaw,oauth,discovery,
   redemptions,replay,session,rotations,replaced,rotated,revoked,unavailable
 },{missing,withoutTransactions,reset,extraBinding,otherOperations:Buffer.from(JSON.stringify(forbidden))});
 t.diagnostic(JSON.stringify(readiness));
 t.diagnostic('Revocation and unavailable directory fail closed while the public manifest stays readable.');
});
