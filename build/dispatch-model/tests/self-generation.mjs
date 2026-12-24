import {agentProcess} from './agent-process.mjs';
// Two compiler generations through one enrolled account. An agent process edits
// through MCP, a browser reopens the first revision and starts it, that running
// child compiles the second. The session file lets self-generation-review.mjs
// reopen the same ledger. This controller never contacts a publisher.
import assert from 'node:assert/strict';
import {execFile,fork} from 'node:child_process';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {replayPosts} from './self-generation-lineage.mjs';
import {fixtureScope} from '../verifier/self-generation.mjs';

const origin='https://prism.uor.foundation',endpoint=origin+'/mcp',name='self-generation';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=key=>'sha256:'+sha(key),short=id=>sha(id).slice(0,16);
const started=performance.now(),note=text=>console.log(Math.round((performance.now()-started)/1000)+'s',text);
const read=path=>fs.readFileSync(path);
const root='41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d';
// A trial starts at measured development bytes. It has no publisher or
// reviewed root, and must never overwrite the independent review inputs.
const trials=new Map([
 ['--combined-account-views',['combined-account-views','5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8']],
 ['--issuer-transport',['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536']]
]);
const trial=trials.get(process.argv[2]);
assert.equal(process.argv.length,trial?3:2);
const [stem,manager]=trial??['handoff-files-child','197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd'];
const raw=read('build/'+stem+'.json');assert.equal(sha(raw),manager);
const parent=JSON.parse(raw);

// A cold worker shares only the ledger with the one before it.
let workers=0;
async function worker(bundle){
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// worker '+ ++workers);
 const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const kernel={...decoded,compiled:await host.compileKernel(decoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set(),publisherDirectory:fixtureDirectory()};
 return {assets:decoded.assets,handle:request=>host.runKernelRequest(kernel,null,request,new URL(request.url))};
}
function identity(){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519'),raw=publicKey.export({format:'jwk'}).x;
 const token=claims=>{
   const payload='uor1.'+Buffer.from(JSON.stringify({...claims,publicKeyRaw:raw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   return payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
 };
 const approve=p=>({payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:raw,
   signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),privateKey).toString('base64')});
 return {raw,token,approve,jwk:privateKey.export({format:'jwk'}),sign:text=>sign(null,Buffer.from(text),privateKey)};
}
const owner=identity(),reviewer=identity(),account='uor://generation-owner';
// The browser derives the same key from the account's custody key.
const draftKey=createHash('sha256').update(owner.sign('uor.draft-box-key.v1:'+account)).digest('base64url');
let active=await worker(parent);
async function graphql(query,variables,signedIn=true){
 const response=await active.handle(new Request(endpoint,{method:'POST',headers:{'content-type':'application/json',
   ...signedIn?{authorization:'Bearer '+owner.token({sub:account})}:{}},
   body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})}));
 const {result,error}=await response.json();
 assert.ok(!error&&!result.isError&&!result.structuredContent.errors,JSON.stringify(error??result.structuredContent));
 return result.structuredContent.data;
}

const temp=fs.mkdtempSync(join(tmpdir(),'prism-generation-')),keyFile=join(temp,'agent','identity.json');
fs.mkdirSync(join(temp,'agent'));
const seen=[];
const server=http.createServer(async(req,res)=>{
 try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const body=Buffer.concat(chunks);seen.push(JSON.stringify(req.headers)+body);
   const response=await active.handle(new Request(origin+req.url,{method:req.method,headers:req.headers,...body.length?{body}:{}}));
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){res.writeHead(500);res.end(String(error.message))}
});
await new Promise(ready=>server.listen(0,'127.0.0.1',ready));
// The permission model limits the agent to its own code, packages and key.
const agentFiles=['tests/self-generation-agent.mjs','tests/chunk-policy-authoring.mjs','node_modules','package.json'];
async function agent(phase,intent){
 const config={endpoint,loopback:'http://127.0.0.1:'+server.address().port,keyFile,draftKey};
 const reads=new Set([...agentFiles.map(f=>resolve(f)),fs.realpathSync('node_modules'),join(temp,'agent')]);
 const {stdout}=await agentProcess(['--permission',...[...reads].map(f=>'--allow-fs-read='+f),
   '--allow-fs-write='+join(temp,'agent'),resolve(agentFiles[0])], join(temp,'agent'), config, phase, intent);
 return JSON.parse(stdout);
}
const expectedSource=parent.manifest.sourceBlake3;
let browser;
try{
 // The owner enrolls, then delegates two keys that were created elsewhere.
 const enroll=await graphql('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',{h:account.slice(6),k:owner.raw},false);
 const {registerUserAccount}=await graphql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:owner.approve(enroll.prepareAccountEnrollmentStatement)},false);
 assert.equal(registerUserAccount.enrolled,true);
 const {publicKeyRaw}=await agent('key');
 const agents=[['compiler',publicKeyRaw],['reviewer',reviewer.raw]].map(([agentAlias,agentPublicKeyRaw])=>({agentAlias,agentPublicKeyRaw,role:'contributor',revoked:false}));
 const update=await graphql('query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',{a:agents});
 const {updateUserAccount}=await graphql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:owner.approve(update.prepareAccountUpdateStatement)});
 assert.equal(updateUserAccount.updated,true);
 note('Enrolled the account, the agent and the reviewer');

 // The owner records how the installed manager descends from the reviewed root.
 // That needs its own compiler, so it runs beside the agent's first session.
 const archiving=trial?null:new Promise((done,fail)=>{
   const child=fork('tests/self-generation-lineage.mjs',{execArgv:['--max-old-space-size=2400']});
   child.once('message',done);child.once('error',fail);child.once('exit',code=>code&&fail(Error('Lineage process exit '+code)));
   child.send({root,jwk:owner.jwk,account,draftKey,endpoint});
 });
 archiving?.catch(()=>{});
 const first=await agent('author',{expectedSource,record:{source:'compiler.record.BuildLineage',name:'CompilerIdentity',columns:['sourceBlake3','kernelSha256']}});
 note('Agent saved the first revision');

 // Sign in again on a cold worker, in a browser that has never held a draft.
 active=await worker(parent);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 let generated;
 await page.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url());
   if(url.origin!==origin)return route.abort();
   if(r.method()==='POST'||parent.manifest.dynamicPaths.includes(url.pathname)){
     const response=await active.handle(new Request(url,{method:r.method(),headers:r.headers(),...r.postData()?{body:r.postData()}:{}}));
     const body=await response.text();
     if(body.includes('"wasmBase64"')){const {bundle}=JSON.parse(body).result.structuredContent;if(bundle)generated=JSON.stringify(bundle);}
     return route.fulfill({status:response.status,contentType:'application/json',body});
   }
   const asset=active.assets.get(url.pathname==='/'?'/index.html':url.pathname);
   return route.fulfill(asset?{contentType:asset.contentType,body:Buffer.from(asset.body)}:{status:404,body:'{}'});
 });
 await page.goto(origin+'/#compiler');
 await page.evaluate(async({jwk,raw,subject})=>{
   const {d,...pub}=jwk,algorithm='Ed25519';
   const keyPair={privateKey:await crypto.subtle.importKey('jwk',jwk,algorithm,false,['sign']),publicKey:await crypto.subtle.importKey('jwk',pub,algorithm,true,['verify'])};
   const db=await new Promise((done,fail)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>done(open.result);open.onerror=fail});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.put({keyPair,publicKeyRaw:raw},'vault:'+raw);keys.put([raw],'vault-index');
   keys.put({certificate:{subject,publicKey:{raw}}},'vault-issuance:'+raw);
   await new Promise((done,fail)=>{tx.oncomplete=done;tx.onerror=fail});db.close();
 },{jwk:owner.jwk,raw:owner.raw,subject:account});
 await page.reload();
 await page.waitForFunction(who=>document.getElementById('noti-custody-text').textContent.includes(who),account.slice(6),{timeout:20000});
 await page.locator('#workspace-editor summary').click();
 const field=id=>page.locator('#workspace-'+id),output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
 const go=async(action,expected)=>{
   await field(action).click();
   await page.waitForFunction(()=>!document.getElementById('workspace-status').textContent.includes('Checking'),null,{timeout:300000});
   assert.match(await field('status').textContent(),expected);
   note('Browser '+action);
 };
 await field('draft').fill(first.reference);
 await go('restore',/^Restored/);
 const reopened=await output();
 assert.deepEqual(reopened.operations,first.edits);
 const firstChild=generated;
 assert.ok(firstChild,'The browser received no generated child');
 await field('net-name').fill(name);
 await go('net-refresh',/named Testnets/);
 for(const [event,state] of [['provision','Provisioned'],['start','Running']]){
   await field('net-event').selectOption(event);
   await go('net-apply',new RegExp(name+' · '+state));
 }
 const select=async()=>(await output()).instances.find(row=>row.name===name);
 const selected=await select();
 assert.equal(selected.selected.reference,first.reference);

 // The agent signs in again as a new process and builds on the running child.
 active=await worker(parent);
 const second=await agent('extend',{expectedSource,name,reference:first.reference,
   record:{source:'compiler.record.CompilerIdentity',name:'KernelIdentity',columns:['kernelSha256']}});
 note('Running child compiled the second revision');

 // The page still holds the head it started. Sign in again before reading.
 await page.evaluate(()=>sessionStorage.clear());await page.reload();
 await page.locator('#workspace-editor summary').click();
 await field('net-name').fill(name);await go('net-refresh',/named Testnets/);
 const readback=await select();
 await go('net-run',new RegExp('^Ran '+name));
 const graphical=await output();
 assert.deepEqual(errors,[]);
 const version=browser.version();await browser.close();browser=undefined;

 if(trial){
   const traffic=seen.join('\n');
   assert.ok(![owner.jwk.d,owner.raw,manager,root].some(value=>traffic.includes(value)));
   assert.deepEqual(fs.readdirSync(join(temp,'agent')),['identity.json']);
   assert.equal(first.identity.isDelegatedAgent,true);
   assert.equal(first.identity.role,'contributor');
   assert.deepEqual(first.identity,second.identity);
   assert.equal(first.sealed,true);
   assert.deepEqual(second.parentRefusals,['STALE_PROJECTION_TARGET','INVALID_PROJECTION_PATH','STALE_PROJECTION_TARGET']);
   assert.equal(second.builtOn.instance,selected.selected.instance);
   assert.equal(second.upgraded.instance,second.successor.bundleBlake3);
   assert.equal(second.recovered.instance,second.builtOn.instance);
   assert.equal(second.recovered.head,readback.head);
   assert.equal(graphical.instance,second.recovered.instance);
   assert.equal(graphical.subject.kernelSha256,second.builtOn.kernelSha256);
   assert.equal(second.staleHead,'TESTNET_HEAD_CHANGED');
   assert.equal(second.builtOn.head,selected.head);
   assert.equal(reopened.bundle,second.builtOn.instance);
   assert.equal(reopened.kernel,second.builtOn.kernelSha256);
   assert.equal(second.upgraded.kernelSha256,second.successor.kernelSha256);
   assert.notEqual(second.successor.kernelSha256,second.builtOn.kernelSha256);
   assert.equal(second.recovered.kernelSha256,second.builtOn.kernelSha256);
   assert.equal(new Set([selected.head,second.upgraded.head,second.recovered.head]).size,3);
   assert.equal(readback.state,'Running');
   assert.equal(graphical.head,readback.head);
   console.log('Disposable trial only',JSON.stringify({manager,firstBundle:sha(firstChild),
     firstKernel:second.builtOn.kernelSha256,secondBundleBlake3:second.successor.bundleBlake3,
     secondKernel:second.successor.kernelSha256,staleHead:second.staleHead,releaseReady:false}));
 }else{
   const {lineage,posts}=await archiving;
   assert.equal(lineage.installation,manager);
   await replayPosts(posts);
   assert.deepEqual(fs.readdirSync(join(temp,'agent')),['identity.json']);
   // Disposable reviewer credentials and the sealed ledger, for the next stage.
   fs.writeFileSync('build/self-generation-session.json',JSON.stringify({root,manager,name,endpoint,draftKey,reviewer:reviewer.jwk,
     lineage:lineage.reference,first:first.reference,second:second.reference,head:second.recovered.head,firstChild:sha(firstChild),posts:capturedPosts}));

   // Name each edit and bind its full body by digest.
   const brief=({value,...edit})=>({...edit,...typeof value==='number'?{value}:value.name?{name:value.name,source:value.source}:{},sha256:sha(JSON.stringify({...edit,value}))});
   const traffic=seen.join('\n'),view=({reference,identity,edits,...rest})=>({reference:reference.slice(0,16),edits:edits.map(brief),...rest});
   const heads=({head,...rest})=>({head:short(head),...rest});
   const report={type:'prism.self-generation.journey.v1',environment:'fixture',root,manager,node:process.version,browser:'Chrome '+version,
     scope:fixtureScope,
     identities:{account:fingerprint(owner.raw),agent:fingerprint(publicKeyRaw),reviewer:fingerprint(reviewer.raw),role:first.identity,again:second.identity},
     agent:{processes:3,readableFiles:agentFiles,requests:seen.length,ownerKeySeen:traffic.includes(owner.jwk.d)||traffic.includes(owner.raw),
       trustedPinsSeen:[root,manager].some(pin=>traffic.includes(pin))},
     first:{...view(first),parent:manager,bundleSha256:sha(firstChild),reopened:{bundle:reopened.bundle,kernel:reopened.kernel}},
     second:{...view(second),builtOn:heads(second.builtOn),upgraded:heads(second.upgraded),recovered:heads(second.recovered)},
     testnet:{name,started:heads({head:selected.head,state:selected.state,instance:selected.selected.instance}),
       readback:heads({head:readback.head,state:readback.state,instance:readback.selected.instance}),
       graphicalRun:heads({head:graphical.head,instance:graphical.instance,kernelSha256:graphical.subject.kernelSha256,startup:graphical.startup.nextState})},
     ledgerEntries:capturedPosts.length,releaseReady:false};
   fs.writeFileSync('build/self-generation-journey.json',JSON.stringify(report,null,2)+'\n');
   note('Two generations recorded');
 }
}finally{
 await browser?.close();server.close();server.closeAllConnections();fs.rmSync(temp,{recursive:true,force:true});
}
