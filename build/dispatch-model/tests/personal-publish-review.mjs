// J-27 personal namespace publication review (PR #22): save a sealed private
// draft over MCP, recover and publish it in the local hosted console, read and
// compile through a fresh process, and exercise target/key/account refusals.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {
  J27_ID,
  J27_STEPS,
  sha256Hex,
  marker,
  assertDraftReceipt,
  assertPublished,
  assertOnePersonalCommit,
  assertSystemUnchanged,
  assertRedacted,
} from '../verifier/personal-publish.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
assert.equal(sha256Hex(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const nativeCompiled=await host.compileKernel(decoded.wasmBytes);
const makeKernel=(portable=false)=>({
  publisherDirectory:fixtureDirectory(),
  ...decoded,
  compiled:portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:nativeCompiled,
  chunkManifest:new Map(),
  trustedKeys:new Set(),
});
const mainKernel=makeKernel(false);

const makeSigner=subject=>{
  const pair=crypto.generateKeyPairSync('ed25519');
  const pub=pair.publicKey.export({format:'jwk'}).x;
  const jwk=pair.privateKey.export({format:'jwk'});
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return {
    subject,pair,pub,jwk,
    bearer:'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),pair.privateKey).toString('base64url'),
  };
};
const owner=makeSigner('uor://p22owner');
const other=makeSigner('uor://p22other');
const draftKeyFor=signer=>{
  const signature=crypto.sign(null,Buffer.from('uor.draft-box-key.v1:'+signer.subject),signer.pair.privateKey);
  return crypto.createHash('sha256').update(signature).digest('base64url');
};
const draftKey=draftKeyFor(owner);

let requestId=1;
const makeTransport=kernel=>{
  const call=async(path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request('https://prism.uor.foundation'+path,init);
    const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();
    let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const rpc=(method,params={},headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:requestId++,method,params});
  const mcp=(name,args,headers={})=>rpc('tools/call',{name,arguments:args},headers);
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  return {call,rpc,mcp,gql};
};
const transport=makeTransport(mainKernel);

async function enroll(transport,signer,handle){
  const prep=await transport.gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
    {h:handle,pk:signer.pub});
  const pe=prep.sc?.data?.prepareAccountEnrollmentStatement;
  assert.ok(pe?.paeBase64,'missing enrollment statement');
  const envelope={
    payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),signer.pair.privateKey).toString('base64'),
    publicKeyRaw:signer.pub,
  };
  const reply=await transport.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
  assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc).slice(0,300));
}
await enroll(transport,owner,'p22owner');
await enroll(transport,other,'p22other');

const readWorkspace=async(tr=transport)=>{
  const reply=await tr.gql('{ workspace { version revision } }');
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,200));
  return reply.sc.data.workspace;
};
const uiModel=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
const journey27=uiModel.userJourneys.find(journey=>journey.id===J27_ID);
assert.ok(journey27,'missing J-27 journey in UI model');
assert.deepEqual(journey27.steps,J27_STEPS);
assert.deepEqual(journey27.execution,{type:'personal.readback.v1',receipt:'publication',checks:['reload','private','system']});
const initialSystem=await readWorkspace();
assert.equal(initialSystem.version,'1.52.0');

const prism='p22demo';
const uri=owner.subject+'/prisms/'+prism;
const model={
  prism,
  uri,
  title:'P22 Personal Prism',
  operator:uri+'/operator',
  version:'0.2.0',
  facets:{
    humanStakeholder:{goal:'Keep a private personal model'},
    machineStakeholder:{goal:'Compile and execute deterministic state'},
    concerns:[{id:'p22-private',title:'Owner-private namespace'}],
    threats:[{id:'cross-user',control:'E2EE owner key and namespace isolation'}],
    opl:{objects:['Item'],processes:['Bind'],links:[{from:'Bind',to:'Item',label:'produces'}]},
    uml:{initialState:'Unbound',states:['Unbound','Bound'],transitions:[{from:'Unbound',to:'Bound',event:'bind'}]},
    authorization:{policy:'Owner custody and E2EE personal draft key'},
    aesthetics:{tokenSet:'w3c.dtcg-1.0'},
    desiredState:{version:'0.2.0',inSpec:true},
    health:{invariant:'orphans == 0'},
    api:{transport:'https://prism.uor.foundation/mcp',uri},
    standardsProfile:{implementationLevel:'full',conformanceStatus:'verified',
      catalogArtifact:'/artifacts/standards-catalog.json',
      standards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0'],
      referencedStandards:['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0']},
  },
};
const draftId='p22-v020';
const put=await transport.mcp('prism_workspace_draft',
  {action:'put',draftId,prismModel:model,summary:'Personal P22 publication'},
  {authorization:owner.bearer,'x-uor-draft-key':draftKey});
assert.equal(put.status,200,JSON.stringify(put.json).slice(0,300));
const draftReceipt=put.sc;
assertDraftReceipt(draftReceipt,owner.subject);
assert.equal(draftReceipt.prismModel.visibility,undefined);
const modelKappa=draftReceipt.modelKappa;

// Browser: recover the durable draft in Chromium, check the private default,
// sign it with the owner's key, and publish to the owner's namespace.
const browserPath=['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath();
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
let consoleSummary;
let preparedFromConsole=null;
let publishedFromConsole=null;
try{
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  page.setDefaultTimeout(14000);
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  await page.route('**/*',route=>route.fulfill({status:200,contentType:'text/html',body:'<html><body>fixture seed</body></html>'}));
  await page.goto('https://prism.uor.foundation/seed');
  await page.evaluate(async({x,d,subject})=>{
    const publicKey=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x},{name:'Ed25519'},true,['verify']);
    const privateKey=await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x,d},{name:'Ed25519'},false,['sign']);
    const keyPair={publicKey,privateKey};
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('uor-identity-custody-v1',1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('keys'))request.result.createObjectStore('keys')};
      request.onsuccess=()=>resolve(request.result);request.onerror=reject;
    });
    const tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
    store.put({publicKeyRaw:x,keyPair},'vault:'+x);
    store.put([x],'vault-index');
    store.put({certificate:{subject,publicKey:{raw:x}}},'vault-issuance:'+x);
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
    db.close();
  },{x:owner.jwk.x,d:owner.jwk.d,subject:owner.subject});
  await page.unroute('**/*');
  const events=[];
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    const manifest=bundle.manifest;
    const dynamic=!['GET','HEAD'].includes(request.method())||
      manifest.dynamicPaths.includes(url.pathname)||
      manifest.dynamicPrefixes.some(prefix=>url.pathname.startsWith(prefix))||
      (manifest.previewParam&&url.searchParams.has(manifest.previewParam));
    if(dynamic){
      const init={method:request.method(),headers:request.headers()};
      const postData=request.postData();
      if(postData!==null)init.body=postData;
      const response=await host.runKernelRequest(mainKernel,null,new Request(url,init),url);
      const text=await response.text();
      if(url.pathname==='/mcp'&&request.method()==='POST'){
        const body=request.postDataJSON();
        const query=body?.params?.arguments?.query||'';
        const data=JSON.parse(text)?.result?.structuredContent?.data;
        if(data?.prepareNamespaceCommitStatement)preparedFromConsole=data.prepareNamespaceCommitStatement;
        if(data?.publishNamespaceCommit)publishedFromConsole=data.publishNamespaceCommit;
        const operation=/prepareNamespaceCommitStatement|publishNamespaceCommit|workspaceDrafts|namespacePrisms|submitGraphDelta/.exec(query)?.[0];
        if(operation)events.push({operation,status:response.status,returned:Object.keys(data||{})});
      }
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:text});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  await page.goto('https://prism.uor.foundation/#scm');
  await page.waitForFunction(sub=>document.querySelector('#noti-custody-text')?.textContent.includes(sub),owner.subject);
  await page.locator('#scm-scope-personal-btn').click();
  await page.locator('#scm-personal-refresh-btn').click();
  const draftCard=page.locator('#scm-personal-drafts-list article').filter({hasText:draftId});
  await draftCard.waitFor({state:'visible'});
  assert.equal(await draftCard.locator('select').inputValue(),'private');
  await draftCard.getByRole('button',{name:/Sign & Publish/}).click();
  await page.waitForFunction(()=>/Published|Publish failed/.test(document.querySelector('#scm-personal-status')?.textContent));
  const statusText=await page.locator('#scm-personal-status').textContent();
  assert.match(statusText,/Published/);
  assert.ok(!events.some(event=>event.operation==='submitGraphDelta'));
  assert.ok(events.some(event=>event.operation==='prepareNamespaceCommitStatement'&&event.status===200));
  assert.ok(events.some(event=>event.operation==='publishNamespaceCommit'&&event.status===200));
  assert.ok(preparedFromConsole?.sealed===true);
  assert.equal(preparedFromConsole.visibility,'private');
  assert.equal(preparedFromConsole.namespace,owner.subject);
  assert.equal(preparedFromConsole.uri,uri);
  assert.equal(preparedFromConsole.modelKappa,modelKappa);
  assert.equal(preparedFromConsole.parentRevision,'genesis:'+owner.subject);
  assertPublished(publishedFromConsole,{subject:owner.subject,uri,modelKappa});
  assert.equal(publishedFromConsole.commitRevision,preparedFromConsole.commitRevision);
  assert.deepEqual(pageErrors,[]);
  const redactStatus=statusText.replaceAll(owner.subject,'<owner-subject>').replaceAll(uri,'<owner-prism>');
  consoleSummary={
    engine:'Chromium local hosted console',
    draftId,
    draftCardDefaultVisibility:'private',
    draftCardText:'E2EE Sealed · logIndex '+String(draftReceipt.rekorLogIndex)+' · '+(draftId)+' -> <owner-subject>',
    signStatus:redactStatus,
    events:events.map(event=>({operation:event.operation,status:event.status})),
    prepareSealed:preparedFromConsole.sealed,
    prepareVisibility:preparedFromConsole.visibility,
    publishReceiptPublished:publishedFromConsole.published,
    pageErrors,
  };
}finally{
  await browser.close();
}
assert.ok(preparedFromConsole&&publishedFromConsole);
const modelKappaPublished=publishedFromConsole.modelKappa;
const commitRevision=publishedFromConsole.commitRevision;
assert.equal(modelKappaPublished,modelKappa);
const systemAfterBrowser=await readWorkspace();
assertSystemUnchanged(initialSystem,systemAfterBrowser);

// Retry the same signed publication statement: the namespace must retain one
// commit and one container at the same revision.
const paeBase64=preparedFromConsole.dssePaeBase64??preparedFromConsole.paeBase64;
assert.ok(paeBase64);
const retryEnvelope={
  payloadType:preparedFromConsole.payloadType,
  payloadBase64:preparedFromConsole.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(paeBase64,'base64'),owner.pair.privateKey).toString('base64'),
  publicKeyRaw:owner.pub,
};
const retry=await transport.gql('mutation($d:JSON!,$ns:String,$did:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns,draftId:$did)}',
  {d:retryEnvelope,ns:owner.subject,did:draftId},
  {authorization:owner.bearer,'x-uor-draft-key':draftKey});
assert.equal(retry.status,200,JSON.stringify(retry.json).slice(0,300));
const retryReceipt=retry.sc.data.publishNamespaceCommit;
assertPublished(retryReceipt,{subject:owner.subject,uri,modelKappa});
assert.equal(retryReceipt.commitRevision,commitRevision);
const ownerHeaders={authorization:owner.bearer,'x-uor-draft-key':draftKey};
const indexAfterRetry=await transport.gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:owner.subject},ownerHeaders);
assert.equal(indexAfterRetry.status,200);
const personalWorkspaceAfterRetry=await transport.mcp('get_workspace',{namespace:owner.subject},ownerHeaders);
assert.equal(personalWorkspaceAfterRetry.status,200);
assertOnePersonalCommit(indexAfterRetry.sc.data.namespacePrisms,personalWorkspaceAfterRetry.sc,{
  subject:owner.subject,uri,revision:commitRevision,
});
const systemAfterRetry=await readWorkspace();
assertSystemUnchanged(initialSystem,systemAfterRetry);

// Refusals: unrelated account, wrong draft key, and wrong publication target.
const wrongKey=crypto.randomBytes(32).toString('base64url');
const denials={};
{
  const index=await transport.gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:owner.subject},
    {authorization:owner.bearer,'x-uor-draft-key':wrongKey});
  assert.equal(index.status,200);
  assert.equal(index.sc.data.namespacePrisms.count,0);
  assert.deepEqual(index.sc.data.namespacePrisms.containers,[]);
  assert.ok(!JSON.stringify(index.sc).includes(prism));
  const resolve=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:uri},
    {authorization:owner.bearer,'x-uor-draft-key':wrongKey});
  assert.equal(resolve.status,403);
  assert.equal(resolve.json.error.code,-32003);
  const run=await transport.mcp('prism_run_app',{uri,state:0,event:'bind'},
    {authorization:owner.bearer,'x-uor-draft-key':wrongKey});
  assert.equal(run.status,403);
  assert.equal(run.json.error.code,-32003);
  const noKey=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:uri},{authorization:owner.bearer});
  assert.match(JSON.stringify(noKey.sc??noKey.json),/PRIVATE_NAMESPACE_KEY_REQUIRED/);
  const prepareNoKey=await transport.gql('query($ns:String,$pm:JSON){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm)}',
    {ns:owner.subject,pm:model},{authorization:owner.bearer});
  assert.match(JSON.stringify(prepareNoKey.sc??prepareNoKey.json),/PRIVATE_NAMESPACE_KEY_REQUIRED/);
  denials.wrongDraftKey={
    sealedIndexCount:index.sc.data.namespacePrisms.count,
    resolveStatus:resolve.status,
    resolveMessage:resolve.json.error.message,
    runStatus:run.status,
    missingKeyCode:'PRIVATE_NAMESPACE_KEY_REQUIRED',
  };
}
{
  const index=await transport.gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:owner.subject},
    {authorization:other.bearer,'x-uor-draft-key':draftKey});
  assert.equal(index.status,403);
  assert.equal(index.json.error.code,-32003);
  assert.match(index.json.error.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  const resolve=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:uri},
    {authorization:other.bearer,'x-uor-draft-key':draftKey});
  assert.equal(resolve.status,403);
  const run=await transport.mcp('prism_run_app',{uri,state:0,event:'bind'},
    {authorization:other.bearer,'x-uor-draft-key':draftKey});
  assert.equal(run.status,403);
  const publishOther=await transport.gql('mutation($d:JSON!,$ns:String,$did:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns,draftId:$did)}',
    {d:retryEnvelope,ns:owner.subject,did:draftId},
    {authorization:other.bearer,'x-uor-draft-key':draftKey});
  assert.equal(publishOther.status,403);
  assert.equal(publishOther.json.error.code,-32003);
  assert.match(publishOther.json.error.message,/caller does not own target personal namespace/);
  denials.unrelatedAccount={
    indexStatus:index.status,
    resolveStatus:resolve.status,
    runStatus:run.status,
    publishStatus:publishOther.status,
    publishMessage:publishOther.json.error.message,
  };
}
{
  const prepareOther=await transport.gql('query($ns:String,$pm:JSON,$dk:String){prepareNamespaceCommitStatement(namespace:$ns,prismModel:$pm,draftKey:$dk)}',
    {ns:other.subject,pm:model,dk:draftKey},
    {authorization:owner.bearer,'x-uor-draft-key':draftKey});
  assert.equal(prepareOther.status,403);
  assert.equal(prepareOther.json.error.code,-32003);
  assert.match(prepareOther.json.error.message,/only the personal namespace steward can commit to this namespace/);
  const statement=JSON.parse(Buffer.from(preparedFromConsole.payloadBase64,'base64'));
  statement.predicate.namespace=other.subject;
  const tamperedPayload=Buffer.from(JSON.stringify(statement));
  const tamperedPae=Buffer.concat([
    Buffer.from('DSSEv1 28 application/vnd.in-toto+json '+tamperedPayload.length+' '),
    tamperedPayload,
  ]);
  const forgedEnvelope={
    payloadType:'application/vnd.in-toto+json',
    payloadBase64:tamperedPayload.toString('base64'),
    signatureBase64:crypto.sign(null,tamperedPae,owner.pair.privateKey).toString('base64'),
    publicKeyRaw:owner.pub,
  };
  const forged=await transport.gql('mutation($d:JSON!,$ns:String,$did:String){publishNamespaceCommit(dsseEnvelope:$d,namespace:$ns,draftId:$did)}',
    {d:forgedEnvelope,ns:owner.subject,did:draftId},
    {authorization:owner.bearer,'x-uor-draft-key':draftKey});
  assert.equal(forged.status,403);
  assert.equal(forged.json.error.code,-32003);
  assert.match(forged.json.error.message,/caller does not own target personal namespace/);
  denials.wrongPublicationTarget={
    prepareStatus:prepareOther.status,
    prepareMessage:prepareOther.json.error.message,
    forgedPublishStatus:forged.status,
    forgedPublishMessage:forged.json.error.message,
  };
}
const indexAfterDenials=await transport.gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:owner.subject},ownerHeaders);
assertOnePersonalCommit(indexAfterDenials.sc.data.namespacePrisms,
  (await transport.mcp('get_workspace',{namespace:owner.subject},ownerHeaders)).sc,
  {subject:owner.subject,uri,revision:commitRevision});

// Fresh process: load a new bundle/host, replay the captured fixture ledger
// posts into a new isolated Rekor fixture, then decrypt, resolve and compile
// the published model as the owner. Run the fresh process on both engines.
const runtimeUrl=new URL('./runtime.mjs',import.meta.url).href;
const fixturesUrl=new URL('./fixtures.mjs',import.meta.url).href;
const bundlePath=fileURLToPath(new URL('../build/handoff-files-child.json',import.meta.url));
const buildDir=fileURLToPath(new URL('..',import.meta.url));
const childCode=`
import fs from 'node:fs';
const payload=JSON.parse(fs.readFileSync(0,'utf8'));
const {loadHost,fixtureDirectory}=await import(payload.runtimeUrl);
await import(payload.fixturesUrl);
for(const body of payload.posts){
  const reply=await globalThis.fetch('https://rekor.sigstore.dev/api/v1/log/entries',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(reply.status!==201&&reply.status!==409)throw Error('fixture replay failed '+reply.status);
}
const bundle=JSON.parse(fs.readFileSync(payload.bundlePath));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,
  compiled:payload.portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes),
  chunkManifest:new Map(),trustedKeys:new Set()};
let seq=1;
const call=async(path,method,headers={},body=null)=>{
  const init={method,headers:{'content-type':'application/json',...headers}};
  if(body!==null&&body!==undefined)init.body=JSON.stringify(body);
  const url=new URL('https://prism.uor.foundation'+path);
  const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
  const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
  return {status:response.status,json,result:json?.result,sc:json?.result?.structuredContent??json};
};
const rpc=(method,params={},headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:seq++,method,params});
const mcp=(name,args,headers={})=>rpc('tools/call',{name,arguments:args},headers);
const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
const ownerHeaders={authorization:payload.authorization,'x-uor-draft-key':payload.draftKey};
const index=await gql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:payload.subject},ownerHeaders);
const resolved=await gql('query($u:String!){resolveResource(uri:$u)}',{u:payload.uri},ownerHeaders);
const row=resolved.sc?.data?.resolveResource;
const compiled=await mcp('prism_compile',{action:'compile_wasm',prismModel:row?.prismModel},ownerHeaders);
const compileSc=compiled.sc;
const workspace=await gql('{ workspace { version revision } }');
const personal=await mcp('get_workspace',{namespace:payload.subject},ownerHeaders);
const p=personal.sc;
console.log(JSON.stringify({
  engine:payload.portable?'portable':'native',
  indexStatus:index.status,
  index:{namespace:index.sc?.data?.namespacePrisms?.namespace,count:index.sc?.data?.namespacePrisms?.count,
    revision:index.sc?.data?.namespacePrisms?.revision,containers:index.sc?.data?.namespacePrisms?.containers?.map(r=>({
      uri:r.uri,version:r.version,revision:r.revision,visibility:r.visibility,sealed:r.sealed,
      modelKappa:r.modelKappa,rekorUuid:r.rekorUuid,rekorLogIndex:r.rekorLogIndex}))},
  resolvedStatus:resolved.status,
  resolved:{uri:row?.uri,namespace:row?.namespace,layer:row?.layer,visibility:row?.visibility,sealed:row?.sealed,
    modelKappa:row?.modelKappa,revision:row?.revision,title:row?.title,hasPrismModel:Boolean(row?.prismModel),
    modelUri:row?.prismModel?.uri,modelVisibility:row?.prismModel?.visibility??null},
  compiledStatus:compiled.status,
  compiled:{compiled:compileSc?.compiled,conforms:compileSc?.conforms,wasmSha256:compileSc?.sha256,
    wasmBytes:compileSc?.bytes??null,blake3:compileSc?.blake3??null,hasBody:Boolean(compileSc?.wasmBase64??compileSc?.bodyBase64)},
  system:workspace.sc?.data?.workspace,
  personal:{status:personal.status,revision:p?.revision,version:p?.version,commitCount:p?.commitCount,
    components:p?.components,prismKeys:Object.keys(p?.prisms||{})},
}));
`;
const posts=structuredClone(capturedPosts);
assert.ok(posts.length>0);
const freshResults=[];
for(const portable of [false,true]){
  const child=spawnSync(process.execPath,['--max-old-space-size=1900','--input-type=module','-e',childCode],{
    cwd:buildDir,
    input:JSON.stringify({posts,runtimeUrl,fixturesUrl,bundlePath,portable,subject:owner.subject,
      uri,draftKey,authorization:owner.bearer}),
    encoding:'utf8',
    maxBuffer:32*1024*1024,
  });
  assert.equal(child.status,0,'fresh '+ (portable?'portable':'native') +' process failed: '+String(child.stderr).slice(-1200));
  const line=String(child.stdout).trim().split('\n').filter(Boolean).at(-1);
  const result=JSON.parse(line);
  assert.equal(result.indexStatus,200);
  assert.equal(result.index.namespace,owner.subject);
  assert.equal(result.index.count,1);
  assert.equal(result.index.revision,commitRevision);
  assert.equal(result.index.containers.length,1);
  assert.equal(result.index.containers[0].uri,uri);
  assert.equal(result.index.containers[0].revision,commitRevision);
  assert.equal(result.index.containers[0].visibility,'private');
  assert.equal(result.index.containers[0].sealed,true);
  assert.equal(result.index.containers[0].modelKappa,modelKappa);
  assert.equal(result.resolvedStatus,200);
  assert.equal(result.resolved.uri,uri);
  assert.equal(result.resolved.namespace,owner.subject);
  assert.equal(result.resolved.layer,'personal');
  assert.equal(result.resolved.visibility,'private');
  assert.equal(result.resolved.sealed,true);
  assert.equal(result.resolved.modelKappa,modelKappa);
  assert.equal(result.resolved.revision,commitRevision);
  assert.equal(result.resolved.hasPrismModel,true);
  assert.equal(result.resolved.modelUri,uri);
  assert.equal(result.compiledStatus,200);
  assert.equal(result.compiled.compiled,true);
  assert.equal(result.compiled.conforms,true);
  assert.match(result.compiled.wasmSha256,/^[0-9a-f]{64}$/);
  assert.equal(result.system.version,initialSystem.version);
  assert.equal(result.system.revision,initialSystem.revision);
  assert.equal(result.personal.status,200);
  assert.equal(result.personal.revision,commitRevision);
  assert.equal(result.personal.version,'0.2.0');
  assert.equal(result.personal.commitCount,1);
  assert.deepEqual(result.personal.components,[prism]);
  assert.deepEqual(result.personal.prismKeys,[prism]);
  freshResults.push(result);
}
assert.deepEqual({...freshResults[1],engine:'native'},{...freshResults[0],engine:'native'});

const redactText=text=>String(text).replaceAll(owner.subject,'uor://<owner-subject>').replaceAll(uri,'uor://<owner-subject>/prisms/'+prism);
const redactFresh=result=>({
  engine:result.engine,
  index:{namespace:'uor://<owner-subject>',count:result.index.count,revision:result.index.revision,
    container:{uri:redactText(result.index.containers[0].uri),revision:result.index.containers[0].revision,
      visibility:result.index.containers[0].visibility,sealed:result.index.containers[0].sealed,
      modelKappa:result.index.containers[0].modelKappa}},
  resolved:{uri:redactText(result.resolved.uri),namespace:'uor://<owner-subject>',layer:result.resolved.layer,
    visibility:result.resolved.visibility,sealed:result.resolved.sealed,modelKappa:result.resolved.modelKappa,
    revision:result.resolved.revision,hasPrismModel:result.resolved.hasPrismModel,
    modelUri:redactText(result.resolved.modelUri)},
  compiled:{compiled:result.compiled.compiled,conforms:result.compiled.conforms,wasmSha256:result.compiled.wasmSha256,wasmBytes:result.compiled.wasmBytes,blake3:result.compiled.blake3},
  system:result.system,
  personal:{revision:result.personal.revision,version:result.personal.version,
    commitCount:result.personal.commitCount,components:result.personal.components},
});
const report={
  type:'prism.personal-publish.review.v1',
  bundleSha256:sha256Hex(raw),
  scope:'Isolated fixture account/Rekor ledger with local Chromium hosted console and fresh Node/Wasm reading processes; not a hosted publisher ledger.',
  identity:{
    subjectMarker:marker(owner.subject),
    otherAccountMarker:marker(other.subject),
    keyFingerprint:marker(owner.pub),
  },
  draft:{
    id:draftId,
    stored:draftReceipt.stored,durable:draftReceipt.durable,sealed:draftReceipt.sealed,
    owner:marker(draftReceipt.owner),targetNamespaceMarker:marker(draftReceipt.targetNamespace),
    targetLayer:draftReceipt.targetLayer,defaultVisibility:draftReceipt.defaultVisibility,
    modelKappa,rekorLogIndex:draftReceipt.rekorLogIndex,
    modelOmittedVisibility:!Object.hasOwn(model,'visibility'),
  },
  uiModel:{journey:J27_ID,steps:J27_STEPS},
  browser:consoleSummary,
  publication:{
    published:publishedFromConsole.published,
    namespaceMarker:marker(publishedFromConsole.namespace),
    uri:redactText(publishedFromConsole.uri),
    version:publishedFromConsole.version,
    parentRevision:redactText(publishedFromConsole.parentRevision),
    commitRevision,
    modelKappa,
    visibility:publishedFromConsole.visibility,
    sealed:publishedFromConsole.sealed,
    rekorUuid:publishedFromConsole.rekorUuid,
    rekorLogIndex:publishedFromConsole.rekorLogIndex,
    emissionReceipt:{sourceModelKappa:publishedFromConsole.emissionReceipt.sourceModelKappa,
      target:redactText(publishedFromConsole.emissionReceipt.target),
      graphqlOp:publishedFromConsole.emissionReceipt.graphqlOp},
  },
  systemWorkspace:{before:initialSystem,afterBrowser:systemAfterBrowser,afterRetry:systemAfterRetry,unchanged:true},
  retry:{
    published:retryReceipt.published,
    sameCommitRevision:retryReceipt.commitRevision===commitRevision,
    namespaceCount:indexAfterRetry.sc.data.namespacePrisms.count,
    commitCount:personalWorkspaceAfterRetry.sc.commitCount,
  },
  refusals:denials,
  freshProcesses:freshResults.map(redactFresh),
  limits:[
    'Fixture account ledger, Rekor entries and namespace state are isolated; captured fixture posts were replayed into the fresh processes.',
    'The hosted console was exercised in local Chromium through bundle route interception, not the public deployment.',
    'Retry creates another fixture Rekor log entry for the same signed statement, while the personal namespace retains commitCount 1, container count 1 and the same commit revision.',
  ],
};
const reportText=JSON.stringify(report,null,2)+'\n';
assertRedacted(reportText);
fs.writeFileSync(new URL('../build/personal-publish-report.json',import.meta.url),reportText);
console.log('J-27 personal publish review passed: sealed default-private draft, hosted console sign/publish, fresh-process decrypt/resolve/compile, unchanged system revision, refusals and one-commit retry.');
