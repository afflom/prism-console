// Run: node publisher/ledger/active/assistant.test.mjs BUILD
// The unmodified translator and UI run against an isolated test release.
// All account writes stay in the in-memory test ledger. No OAuth grant store.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,sign,generateKeyPairSync} from 'node:crypto';
import {loggedRelease} from './participant.test.mjs';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {origin,logOrigin,sha,decode} from '../account-bootstrap-test-log.mjs';
import {fixtureFetch,capturedPosts} from '../../../tests/fixtures.mjs';

const build=process.argv[2];
assert.ok(build&&process.argv.length===3,'Expected a verified build directory');
function release(t){
 assert.equal(loggedRelease(t,build),234);
 const offline=globalThis.fetch;
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const req=new Request(input,options),u=new URL(req.url);
  if(u.origin!==logOrigin||req.method!=='POST')return offline(req);
  const body=await req.text();
  const account=await fixtureFetch(req.url,{method:'POST',body});
  if(u.pathname==='/api/v1/log/entries')return account;
  const published=await (await offline(req.url,{method:req.method,body})).json();
  return Response.json([...await account.json(),...published]);
 });
}

const endpoint=origin+'/mcp';
// Same twelve-facet private draft as tests/mcp-delegation.mjs.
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

test('1.52.1 onboarding assistant signs delegated MCP calls and loses access on revocation',async t=>{
 release(t);
 const raw=readFileSync(join(build,'independent-review/final-bundle.json'));
 assert.equal(sha(raw),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
 const {assets}=JSON.parse(raw);
 const translator=assets['/artifacts/edge-translator-shim.js'].bodyText;
 assert.equal(sha(translator),'8919b0bbbae929f566d500fa9f062e96c5f77b7685511d1f8df7c364adb640b1');
 const moduleUrl='data:text/javascript;base64,'+Buffer.from(translator).toString('base64');
 async function start(id){
  const {publisherHost}=await import(moduleUrl+'#'+id);
  const {PRIVATE_DIRECTORY,serveEntry}=publisherHost(null);
  const {type,publisher,binding}=PRIVATE_DIRECTORY;
  const bindings={[binding]:JSON.stringify({type,publisher,issuedCertificates:[]})};
  return req=>serveEntry(req,bindings);
 }
 let serve=await start('first');
 const browser=await chromium.launch({args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
 const page=await ctx.newPage();
 page.setDefaultTimeout(8000);
 const delegated=[],unexpected=[],errors=[],foreign=[];
 const account=n=>JSON.parse(decode(decode(capturedPosts[n].spec.content.envelope.payload).toString())).predicate;
 page.on('pageerror',e=>errors.push(e.name));
 const call=async(authorization,name,args={},headers={})=>{
  const resp=await serve(new Request(origin+'/mcp',{method:'POST',
   headers:{'content-type':'application/json',...authorization?{authorization}:{},...headers},
   body:JSON.stringify({jsonrpc:'2.0',id:73,method:'tools/call',params:{name,arguments:args}})}));
  const {result,error}=await resp.json();
  return {status:resp.status,value:result?.structuredContent,reason:error?.message};
 };
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin!==origin){unexpected.push(url.hostname);return route.abort()}
  const file=assets[path==='/'?'/index.html':path];
  if(req.method()==='GET'&&file)return route.fulfill({contentType:file.contentType,
    body:file.bodyText??decode(file.bodyBase64)});
  if(req.method()!=='POST'||!['/graphql','/mcp'].includes(path)){unexpected.push(path);return route.abort()}
  const query=req.postDataJSON()?.params?.arguments?.query??'';
  const auth=req.headers().authorization;
  const isAgent=query.includes('whoAmI userAgents')&&capturedPosts.length>1&&
   JSON.parse(decode(auth.split('.')[1])).publicKeyRaw===account(1).agents[0].agentPublicKeyRaw;
  if(isAgent){
   // Observe the temporary account's actual read scope on both sides of
   // revocation. The built-in UI signs a fresh query in each phase.
   if(delegated.length===1)serve=await start('reopened');
   const who=await call(auth,'who_am_i');
   const site=await call(auth,'get_workspace');
   const own=await call(auth,'get_workspace',{namespace:'uor://fixture-assistant'});
   const foundation=await call(auth,'get_workspace',{namespace:'uor://uor.foundation'});
   delegated.push({who,site,own,foundation});
  }
  const response=await serve(new Request(req.url(),{method:'POST',headers:req.headers(),body:req.postData()}));
  const body=await response.text();

  if(query.includes('namespacePrisms(namespace:$ns)'))foreign.push(response.status);
  if(isAgent)delegated.at(-1).status=response.status;
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body});
 });
 await page.goto(origin+'/#onboarding');
 await page.fill('#onb-handle-input','fixture-assistant');
 await page.fill('#onb-display-name-input','Fixture');
 await page.click('#onb-create-account-btn');
 await page.waitForFunction(()=>!document.querySelector('#onb-panel-2').hidden);
 await page.click('#onb-tab-4');
 await page.click('#onb-test-agent-btn');
 await page.waitForFunction(()=>document.querySelector('#onb-agent-out').textContent.includes('Assistant read confirmed'));
 assert.equal(await page.locator('#onb-agent-out').textContent(),'Assistant read confirmed, unrelated namespace denied and revocation verified.');
 assert.equal(capturedPosts.length,3);
 assert.equal(account(0).subject,'uor://fixture-assistant');
 assert.equal(account(1).agents[0].revoked,false);
 assert.equal(account(2).agents[0].revoked,true);
 assert.equal(account(2).agents[0].agentPublicKeyRaw,account(1).agents[0].agentPublicKeyRaw);
 assert.deepEqual(foreign,[403]);
 assert.equal(delegated.length,2);
 const [allowed,revoked]=delegated;
 assert.equal(allowed.status,200);
 assert.equal(allowed.who.value.authenticated,true);
 assert.equal(allowed.who.value.isDelegatedAgent,true);
 assert.equal(allowed.who.value.owner,'uor://fixture-assistant');
 assert.equal(allowed.who.value.role,'contributor');
 assert.equal(allowed.own.status,200);
 assert.equal(allowed.own.value.uri,'uor://fixture-assistant');
 assert.equal(allowed.own.value.channel,'personal');
 assert.equal(allowed.who.value.uri,allowed.own.value.uri+'/agents/'+account(1).agents[0].agentAlias);
 assert.deepEqual(allowed.who.value.authorizedResources,['uor://fixture-assistant/*']);
 for(const r of [allowed.site,allowed.foundation]){
  assert.equal(r.status,401);
  assert.equal(r.reason,'Unissued or revoked UOR Prism ID');
 }
 assert.equal(revoked.status,401);
 assert.equal(revoked.who.value.authenticated,false);
 assert.equal(revoked.own.status,401);
 const site=await call(null,'get_workspace');
 assert.equal(site.status,200);
 assert.equal(site.value.version,'1.52.1');
 assert.equal(site.value.channel,'stable');
 assert.equal(site.value.uri,'uor://uor/containers');
 assert.equal(site.value.revision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
 assert.equal(site.value.policyPinMatches,true);
 // Separate registration. The external test client supplies only its public
 // signing key to the browser and retains its own disposable draft key.
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 await page.fill('#onb-agent-alias-input','fixture-editor');
 await page.fill('#onb-agent-pk-input',publicKeyRaw);
 await page.click('#onb-register-agent-btn');
 await page.waitForFunction(()=>document.querySelector('#onb-agent-pk-input').value==='');
 assert.equal(account(3).agents.find(a=>a.agentAlias==='fixture-editor').agentPublicKeyRaw,publicKeyRaw);
 const draftKey=randomBytes(32).toString('base64url');
 const agent=(name,args)=>{
  const text='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw,aud:endpoint,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const auth='Bearer '+text+'.'+sign(null,Buffer.from(text),privateKey).toString('base64url');
  return call(auth,name,args,name==='prism_workspace_draft'?{'x-uor-draft-key':draftKey}:{});
 };
 const editor=await agent('who_am_i');
 assert.equal(editor.value.uri,'uor://fixture-assistant/agents/fixture-editor');
 assert.equal(editor.value.role,'contributor');
 const model=briefing('uor://fixture-assistant','Fixture edit');
 const put=await agent('prism_workspace_draft',{action:'put',draftId:'briefing',prismModel:model});
 assert.equal(put.status,200);
 serve=await start('readback');
 const get=await agent('prism_workspace_draft',{action:'get',draftId:'briefing'});
 assert.equal(get.status,200);
 assert.equal(get.value.durable,true);
 assert.equal(capturedPosts.length,5);
 const {facetBitmask,modelKappa,...readback}=get.value.prismModel;
 assert.equal(facetBitmask,4095);
 assert.deepEqual(readback,model);
 t.diagnostic('Contributor read and private draft edit confirmed in personal workspace. Foundation and unscoped access refused (401). Public stable workspace read separately.');
 // The first-party reader owns a separate nonextractable key. The console
 // receives only the public part and issues the real enrollment and withdrawal.
 const pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
 assert.equal(pair.privateKey.extractable,false);
 const rawKey=(await crypto.subtle.exportKey('jwk',pair.publicKey)).x;
 const owner=account(0).subject,alias='fixture-reader';
 await page.fill('#onb-agent-alias-input',alias);
 await page.fill('#onb-agent-pk-input',rawKey);
 await page.click('#onb-register-agent-btn');
 await page.waitForFunction(()=>document.querySelector('#onb-agent-pk-input').value==='');
 const approved=account(5).agents.find(a=>a.agentAlias===alias);
 assert.equal(approved.agentPublicKeyRaw,rawKey);
 assert.equal(approved.revoked,false);
 const offline=globalThis.fetch,observed=[];
 let session=null;
 t.mock.method(globalThis,'fetch',async(input,init)=>{
  const request=new Request(input,init);
  if(request.url!==endpoint)return offline(request);
  assert.equal(request.credentials,'omit');
  assert.equal(request.redirect,'error');
  assert.equal(request.method,'POST');
  assert.ok(request.headers.get('authorization')?.startsWith('Bearer uor1.'));
  assert.ok(!request.headers.has('x-uor-draft-key'));
  assert.equal(request.headers.get('mcp-protocol-version'),'2025-11-25');
  const {method,params,id}=await request.clone().json();
  assert.ok(request.headers.get('mcp-session-id')===(method==='initialize'?null:session));
  if(method==='initialize'||method==='notifications/initialized'){
   if(method==='initialize'){
    assert.equal(id,1);
    assert.equal(params.protocolVersion,'2025-11-25');
    assert.deepEqual(params.capabilities,{});
   }else{
    assert.equal(id,undefined);
    assert.equal(observed.at(-1),'initialize');
   }
   observed.push(method);
   const result=await serve(request);
   if(method==='initialize'){
    session=result.headers.get('mcp-session-id');
    assert.ok(session);
   }
   return result;
  }
  assert.equal(method,'tools/call');
  assert.ok(['who_am_i','get_workspace'].includes(params.name));
  if(params.name==='get_workspace')assert.equal(params.arguments.namespace,owner);
  observed.push(params.name);
  return serve(request);
 });
 const {agentModule}=await import('./agent-package.mjs');
 const moduleBytes=agentModule(raw);
 const {connectAgent}=await import('data:text/javascript;base64,'+moduleBytes.toString('base64'));
 await assert.rejects(connectAgent({...pair,owner:'uor://fixture-unrelated'}));
 assert.deepEqual(observed,['initialize','notifications/initialized','who_am_i']);
 const reader=await connectAgent({...pair,owner});
 assert.deepEqual(observed.slice(3),['initialize','notifications/initialized','who_am_i','get_workspace']);
 const actor=await reader.whoAmI();
 assert.equal(actor.uri,owner+'/agents/'+alias);
 assert.equal(actor.owner,owner);
 assert.equal(actor.isDelegatedAgent,true);
 assert.equal(actor.isMaintainer,false);
 assert.equal(actor.publicKeyRaw,rawKey);
 assert.deepEqual(actor.authorizedResources,[owner+'/*']);
 serve=await start('reader');
 const personal=await reader.getWorkspace();
 assert.equal(personal.uri,owner);
 assert.equal(personal.channel,'personal');
 assert.ok(observed.includes('get_workspace'));
 assert.equal(capturedPosts.length,6);
 const firstSession=session;
 const second=await connectAgent({...pair,owner});
 const atClose=observed.length;
 second.close();
 await assert.rejects(second.whoAmI());
 assert.equal(observed.length,atClose);
 session=firstSession;
 await page.goto(origin+'/#account');
 const row=page.locator('#acct-agents-list .assistant-row').filter({hasText:alias});
 await row.getByRole('button',{name:'Revoke'}).click();
 await row.waitFor({state:'hidden'});
 const withdrawn=account(6).agents.find(a=>a.agentAlias===alias);
 assert.equal(withdrawn.agentPublicKeyRaw,rawKey);
 assert.equal(withdrawn.revoked,true);
 assert.equal(account(6).agents.find(a=>a.agentAlias==='fixture-editor').revoked,false);
 serve=await start('withdrawn');
 const before=observed.length;
 await assert.rejects(reader.getWorkspace());
 assert.deepEqual(observed.slice(before),['who_am_i']);
 await assert.rejects(reader.whoAmI());
 assert.equal(observed.length,before+1);
 reader.close();
 await assert.rejects(connectAgent({...pair,owner}));
 assert.equal(capturedPosts.length,7);
 t.diagnostic('Nonextractable MCP reader verified personal scope, rejected another owner and stopped after console withdrawal.');
 assert.deepEqual(errors,[]);
 assert.deepEqual(unexpected,[]);
});
