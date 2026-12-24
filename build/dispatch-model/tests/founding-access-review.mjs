// PR #46 review: ordinary enrolled account -> publisher-directory maintainer
// approval -> governed role bindings across sibling namespaces and parts,
// hosted console approval, enrollment of another member, delegated MCP agent
// contribution and refusal boundaries. Default uses a fixture. With --retained
// the publisher is a new disposable on-demand installation.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import {fork} from 'node:child_process';
import {chromium} from 'playwright';
const network=globalThis.fetch;
const {fixtureDirectory,loadHost}=await import('./runtime.mjs');
const retained=process.argv[2]==='--retained';
import {
  ORGANIZATION_STEWARD,
  FOUNDING_HUMAN_STEWARD,
  ROLE_RANK,
  sha256Hex,
  keyFingerprint,
  subjectDigest,
  assertOrganizations,
  assertRoleBindings,
  redactBindings,
  assertRedacted,
} from '../verifier/foundation-membership.mjs';
import {
  SUPPORTED_PROCESS,
  REQUIRED_GOVERNABLE_RESOURCES,
  addMaintainerCertificate,
  createDirectoryApprovalReceipt,
  verifyDirectoryApprovalReceipt,
  reviewFoundingAccess,
  blake3Hex,
} from '../verifier/founding-access.mjs';

const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const deterministicEd25519=seedText=>{
  const seed=crypto.createHash('sha256').update(seedText).digest();
  const privateKey=crypto.createPrivateKey({key:Buffer.concat([
    Buffer.from('302e020100300506032b657004220420','hex'),seed,
  ]),format:'der',type:'pkcs8'});
  const publicKey=crypto.createPublicKey(privateKey);
  return {publicKey,privateKey};
};
const makeSigner=subject=>{
  const pair=retained?crypto.generateKeyPairSync('ed25519'):deterministicEd25519('prism-founding-access-fixture:'+subject);
  const pub=pair.publicKey.export({format:'jwk'}).x;
  return {subject,pub,pair,jwk:pair.privateKey.export({format:'jwk'}),
    bearer:makeBearer(subject,pub,pair.privateKey),
    cert:{subject,publicKey:{raw:pub}}};
};
const afflom=makeSigner('uor://afflom');
afflom.cert.role='maintainer';
const directoryBefore=fixtureDirectory(afflom.cert);
if(retained){
 globalThis.fetch=(url,init)=>{assert.equal(new URL(url).hostname,'127.0.0.1');return network(url,init)};
 const {retainedAccess}=await import('./retained-access.mjs');
 await retainedAccess(directoryBefore,exercise);
}else await exercise();

async function exercise(live){
const {capturedPosts}=live??await import('./fixtures.mjs');
const site=live?.origin??'https://prism.uor.foundation';
const raw=live?.image??fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
const bundleSha256=sha256Hex(raw);
if(!live)assert.equal(bundleSha256,'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const nativeCompiled=await host.compileKernel(decoded.wasmBytes);
const parsedPortable=host.parseWasmPortable(decoded.wasmBytes);
const kernelSha256=sha256Hex(decoded.wasmBytes);
const bundleManifest=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText);
const operationVocabulary=bundleManifest.graphqlSchema?.operationVocabulary??[];
assert.ok(operationVocabulary.length>10);
assert.equal(operationVocabulary.some(row=>/director|certificate/i.test(String(row?.op??row))),false,
  'unexpected in-Prism directory operation in the fixture candidate');
const toolNames=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText).tools.map(tool=>tool.name);
assert.equal(toolNames.some(name=>/director|certificate/i.test(name)),false);

const makeKernel=(directory,portable=false)=>({
  publisherDirectory:directory,...decoded,
  compiled:portable?{parsed:parsedPortable}:nativeCompiled,
  chunkManifest:new Map(),trustedKeys:new Set(),
});
let requestId=1;
const makeTransport=(kernelHost,kernel)=>{
  const call=async(path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request(site+path,init);
    const response=live&&kernelHost===host?await live.checked(request):await kernelHost.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const rawRpc=(method,params={},headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:requestId++,method,params});
  const mcp=(name,args,headers={})=>rawRpc('tools/call',{name,arguments:args},headers);
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  return {call,rawRpc,mcp,gql};
};
const owner=live?.owner??makeSigner('uor://founding-member');
const other=makeSigner('uor://other-member');
assert.equal(directoryBefore.issuedCertificates.some(entry=>entry.certificate.publicKey.raw===owner.pub),false,
  'new account must not start with a directory certificate');
assert.equal(directoryBefore.issuedCertificates.some(entry=>entry.certificate.publicKey.raw===owner.pub&&entry.certificate.role==='maintainer'),false,
  'new account must not start with a maintainer role');

let coldCount=0;
async function coldRuntime(directory,portable){
  const coldHost=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\n// founding-access cold worker '+ ++coldCount);
  const coldDecoded=await coldHost.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const compiled=portable?{parsed:coldHost.parseWasmPortable(coldDecoded.wasmBytes)}:await coldHost.compileKernel(coldDecoded.wasmBytes);
  const kernel={...live?.isolated,publisherDirectory:directory,...coldDecoded,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
  return {host:coldHost,kernel,decoded:coldDecoded,portable,transport:makeTransport(coldHost,kernel)};
}

const signEnvelope=async(prepared,signer)=>({
  payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
  signatureBase64:signer.sign?await signer.sign(prepared.paeBase64):crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),signer.pair.privateKey).toString('base64'),
  publicKeyRaw:signer.pub,
});
async function enroll(transport,signer,handle){
  const prep=await transport.gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
    {h:handle,pk:signer.pub});
  assert.equal(prep.status,200,JSON.stringify(prep.json).slice(0,300));
  const pe=prep.sc?.data?.prepareAccountEnrollmentStatement;
  assert.ok(pe?.paeBase64,'missing enrollment statement for '+handle);
  const reply=await transport.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:await signEnvelope(pe,signer)});
  assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc).slice(0,400));
  return reply.sc.data.registerUserAccount;
}
async function updateAccount(transport,signer,args){
  const names=Object.keys(args),variables=Object.fromEntries(names.map(name=>[name,args[name]]));
  const query='query('+names.map(name=>'$'+name+':JSON').join(',')+'){prepareAccountUpdateStatement('+
    names.map(name=>name+':$'+name).join(',')+')}';
  const prepared=await transport.gql(query,variables,{authorization:signer.bearer});
  const pe=prepared.sc?.data?.prepareAccountUpdateStatement;
  assert.ok(pe?.paeBase64,JSON.stringify(prepared.sc).slice(0,400));
  const reply=await transport.gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:await signEnvelope(pe,signer)},{authorization:signer.bearer});
  assert.equal(reply.sc?.data?.updateUserAccount?.updated,true,JSON.stringify(reply.sc).slice(0,400));
  return reply.sc.data.updateUserAccount;
}
const telemetryOperations=(operations,testnet)=>{
  const payload={prism:'testnet',severity:'INFO'};
  for(const key of ['specVersion','admissionKernelVersion','allPassed','userAdmissible','userContradictions','orphans',
    'plantedDefectsCaught','plantedDefectsTotal','batteryRevision','ruleTableKappa','ruleTableRankCount','closureGates','operationsKappa'])
    payload[key]=testnet[key];
  return [...operations,{op:'record_otel_signal',prism:'otel',payload}];
};
const verifiedOperations=async(transport,operations)=>{
  const testnet=(await transport.mcp('prism_verify_testnet',{operations})).sc;
  assert.equal(testnet.allPassed,true,JSON.stringify(testnet).slice(0,300));
  return telemetryOperations(operations,testnet);
};
async function prepareGraphDelta(transport,actor,operations,summary,expectedRevision){
  const ops=await verifiedOperations(transport,operations);
  const revision=expectedRevision??(await transport.gql('{ workspace { revision } }',{}, {authorization:actor.bearer})).sc.data.workspace.revision;
  const reply=await transport.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:revision,s:summary,o:ops},{authorization:actor.bearer});
  return {reply,ops,revision};
}
async function submitGovernedChange(transport,actor,operations,summary){
  const ws=(await transport.gql('{ workspace { revision } }',{}, {authorization:actor.bearer})).sc.data.workspace;
  const {reply,ops}=await prepareGraphDelta(transport,actor,operations,summary,ws.revision);
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,400));
  const prepared=reply.sc?.data?.prepareGraphDeltaStatement;
  assert.ok(prepared?.paeBase64,JSON.stringify(reply.sc).slice(0,400));
  const statement=JSON.parse(Buffer.from(prepared.payloadBase64,'base64'));
  assert.deepEqual(statement.predicate.operations,ops);
  assert.equal(statement.predicate.expectedRevision,ws.revision);
  const submitted=await transport.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:await signEnvelope(prepared,actor)},{authorization:actor.bearer});
  assert.equal(submitted.status,200,JSON.stringify(submitted.json).slice(0,400));
  const receipt=submitted.sc?.data?.submitGraphDelta;
  assert.equal(receipt?.admitted,true);assert.equal(receipt?.status,'ready_to_sign');
  return {prepared,receipt,statement};
}
const readWhoAmI=async(transport,signer)=>{
  const reply=await transport.gql('{ whoAmI }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.whoAmI;
};
const readRoleBindings=async(transport,signer)=>{
  const reply=await transport.gql('{ roleBindings }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.roleBindings;
};
const readOrganizations=async(transport,bearer)=>{
  const reply=await transport.gql('{ organizations }',{},bearer?{authorization:bearer}:{});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.organizations;
};
const readWorkspace=async(transport,signer)=>{
  const reply=await transport.gql('{ workspace { version revision } }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.workspace;
};
const readProposals=async(transport,signer)=>{
  const reply=await transport.gql('{ releaseProposals }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.releaseProposals;
};
const assertApprovalRequired=async(transport,actor,candidateUuid)=>{
  const reply=await transport.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:actor.bearer});
  assert.ok(!reply.sc?.data?.preparePromotionStatement?.paeBase64);
  assert.match(JSON.stringify(reply.json??reply.sc),/Approval required/);
  return reply;
};
const redactBindingRows=rows=>redactBindings(rows.map(row=>({id:row.id,subject:row.subject,resourceUri:row.resourceUri,role:row.role})))
  .map(row=>({subjectDigest:row.subject,resourceUri:row.resourceUri,role:row.role}))
  .sort((a,b)=>(a.subjectDigest+'@'+a.resourceUri).localeCompare(b.subjectDigest+'@'+b.resourceUri));

// ---------------------------------------------------------------------------
// 1. Fresh account through Prism with its own key, no directory certificate.
// ---------------------------------------------------------------------------
const transport1=makeTransport(host,makeKernel(directoryBefore,false));
if(!live)await enroll(transport1,afflom,'afflom');
const memberRead=live&&(await transport1.gql('{ userAccount }',{}, {authorization:owner.bearer})).sc.data.userAccount;
const ownerEnrollment=live?{...memberRead.account,onboardingProgress:memberRead.onboardingProgress}:await enroll(transport1,owner,'founding-member');
const otherEnrollment=await enroll(transport1,other,'other-member');
assert.equal(ownerEnrollment.role,'member');
assert.equal(otherEnrollment.role,'member');
const initialOwner=await readWhoAmI(transport1,owner);
assert.equal(initialOwner.authenticated,true);
assert.equal(initialOwner.role,'member');
assert.equal(initialOwner.isMaintainer,false);
assert.equal(initialOwner.isDelegatedAgent,false);
assert.deepEqual(initialOwner.authorizedResources,[owner.subject+'/*']);
assert.equal((initialOwner.roleBindings??[]).length,0);
const initialRoles=await readRoleBindings(transport1,owner);
assert.deepEqual(initialRoles,[]);
const initialWorkspace=await readWorkspace(transport1,afflom);
assert.equal(initialWorkspace.version,'1.52.0');

// Self-promotion attempt: prepare may serialize, signing/submission is refused.
const writesBeforeSelf=capturedPosts.length;
const selfPromotionPrep=await prepareGraphDelta(transport1,owner,[
  {op:'upsert_role_binding',subject:owner.subject,resourceUri:'uor://uor.foundation',role:'maintainer'},
],'Initial self-promotion attempt');
assert.equal(selfPromotionPrep.reply.status,200);
const selfPrepared=selfPromotionPrep.reply.sc?.data?.prepareGraphDeltaStatement;
assert.ok(selfPrepared?.paeBase64);
const selfSubmit=await transport1.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
  {d:await signEnvelope(selfPrepared,owner)},{authorization:owner.bearer});
assert.equal(selfSubmit.status,401);
assert.equal(selfSubmit.json.error.code,-32001);
assert.equal(selfSubmit.json.error.message,'Unissued or revoked UOR Prism ID');
const selfPromotionAttempt={
  prepareStatus:selfPromotionPrep.reply.status,submitStatus:selfSubmit.status,code:selfSubmit.json.error.code,
  message:selfSubmit.json.error.message,refused:true,admitted:false,
  ledgerWrites:capturedPosts.length-writesBeforeSelf,
  workspaceUnchanged:JSON.stringify(await readWorkspace(transport1,afflom))===JSON.stringify(initialWorkspace),
};
assert.equal(selfPromotionAttempt.ledgerWrites,0);
assert.equal(selfPromotionAttempt.workspaceUnchanged,true);

// Release approval attempt before directory approval.
// Try to approve the exact proposal the same account reviews after reopening.
const r1Operations=[
  {op:'upsert_organization',uri:'uor://uor.foundation',name:'UOR Foundation',steward:ORGANIZATION_STEWARD,title:'UOR Foundation'},
  {op:'upsert_organization',uri:'uor://uor',name:'UOR',steward:ORGANIZATION_STEWARD,title:'UOR'},
  {op:'upsert_organization',uri:'uor://prism',name:'Prism',steward:ORGANIZATION_STEWARD,title:'Prism'},
  {op:'upsert_role_binding',subject:FOUNDING_HUMAN_STEWARD,resourceUri:'uor://uor.foundation',role:'steward'},
  {op:'upsert_role_binding',subject:FOUNDING_HUMAN_STEWARD,resourceUri:'uor://uor.foundation/prisms/scm',role:'steward'},
  {op:'upsert_role_binding',subject:FOUNDING_HUMAN_STEWARD,resourceUri:'uor://uor',role:'steward'},
  {op:'upsert_role_binding',subject:FOUNDING_HUMAN_STEWARD,resourceUri:'uor://prism',role:'steward'},
  ...REQUIRED_GOVERNABLE_RESOURCES.map(resourceUri=>({op:'upsert_role_binding',subject:owner.subject,resourceUri,role:'maintainer'})),
];
const r1=await submitGovernedChange(transport1,afflom,r1Operations,'Founding stewardship and maintainer bindings');
const approvalWritesBefore=capturedPosts.length;
const approvalPrepInitial=await transport1.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
  {p:r1.receipt.candidateUuid},{authorization:owner.bearer});
assert.equal(approvalPrepInitial.status,200);
const prepInitial=approvalPrepInitial.sc?.data?.prepareReleaseApprovalStatement;
assert.ok(prepInitial?.paeBase64);
const approvalSubmitInitial=await transport1.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
  {p:r1.receipt.candidateUuid,d:await signEnvelope(prepInitial,owner)},{authorization:owner.bearer});
assert.equal(approvalSubmitInitial.status,401);
assert.equal(approvalSubmitInitial.json.error.code,-32001);
assert.equal(approvalSubmitInitial.json.error.message,'Unissued or revoked UOR Prism ID');
const proposalsAfterInitial=await readProposals(transport1,afflom);
const initialProposal=proposalsAfterInitial.find(row=>row.candidateUuid===r1.receipt.candidateUuid);
assert.equal(initialProposal.status,'ready_to_sign');
const initialReleaseApprovalAttempt={
  prepareStatus:approvalPrepInitial.status,submitStatus:approvalSubmitInitial.status,
  code:approvalSubmitInitial.json.error.code,message:approvalSubmitInitial.json.error.message,
  refused:true,approved:false,proposalStatus:initialProposal.status,
  ledgerWrites:capturedPosts.length-approvalWritesBefore,
};
assert.equal(initialReleaseApprovalAttempt.ledgerWrites,0);

// ---------------------------------------------------------------------------
// 2. Authorized founding steward directory approval, same subject/key.
// ---------------------------------------------------------------------------
const actualCertificate={subject:owner.subject,publicKey:{raw:owner.pub},role:'maintainer'};
const directoryAfter=addMaintainerCertificate(directoryBefore,actualCertificate);
const promoted=await live?.approve();
if(live)assert.deepEqual(promoted.directory,directoryAfter);
const receiptData=live?{receipt:promoted.receipt,digest:promoted.receipt.digest}:createDirectoryApprovalReceipt({
  bundleSha256,subject:owner.subject,publicKeyRaw:owner.pub,
  approverSubject:FOUNDING_HUMAN_STEWARD,approverKeyFingerprint:keyFingerprint(afflom.pub),
  approverPrivateKey:afflom.pair.privateKey,sequence:1,
});
const receiptVerification=live?promoted.receipt:verifyDirectoryApprovalReceipt({
  ...receiptData,approverPublicKeyRaw:afflom.pub,bundleSha256,
});
assert.equal(receiptVerification.signatureVerified,true);
assert.deepEqual(receiptVerification.digest,receiptData.digest);

const wrongKeyCertificate=addMaintainerCertificate(directoryBefore,{
  subject:owner.subject,publicKey:{raw:other.pub},role:'maintainer',
});
const wrongKeyWho=await readWhoAmI(
  live?(await coldRuntime(wrongKeyCertificate,false)).transport:makeTransport(host,makeKernel(wrongKeyCertificate,false)),owner);
assert.equal(wrongKeyWho.authenticated,true);
assert.equal(wrongKeyWho.role,'member');
assert.equal(wrongKeyWho.isMaintainer,false);

const approvalNative=await coldRuntime(directoryAfter,false);
const approvalPortable=await coldRuntime(directoryAfter,true);
const approvalWhoNative=await readWhoAmI(approvalNative.transport,owner);
const approvalWhoPortable=await readWhoAmI(approvalPortable.transport,owner);
const coldState=who=>({
  authenticated:who.authenticated,role:who.role,isMaintainer:who.isMaintainer,
  subjectDigest:subjectDigest(who.uri),keyFingerprint:keyFingerprint(who.publicKeyRaw),
  roleBindings:(who.roleBindings??[]).map(row=>({resourceUri:row.resourceUri,role:row.role})),
});
assert.equal(coldState(approvalWhoNative).role,'maintainer');
assert.equal(coldState(approvalWhoNative).isMaintainer,true);
assert.equal(coldState(approvalWhoNative).subjectDigest,subjectDigest(owner.subject));
assert.equal(coldState(approvalWhoNative).keyFingerprint,keyFingerprint(owner.pub));
assert.deepEqual(coldState(approvalWhoNative),coldState(approvalWhoPortable));

const t2=live?transport1:approvalNative.transport;
const kernel2=approvalNative.kernel;
const host2=live?{runKernelRequest:(_k,_c,req)=>live.checked(req)}:approvalNative.host;

// ---------------------------------------------------------------------------
// 3. R1 role bindings + approval and promotion in the local hosted console.
// ---------------------------------------------------------------------------
await assertApprovalRequired(t2,owner,r1.receipt.candidateUuid);

// Browser console: seed the same enrolled owner key and approve/promote R1.
const browserPath=process.env.CHROMIUM??['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath();
if(live)await live.closeProfile();
const browser=live?await chromium.launchPersistentContext(live.memberProfile,{serviceWorkers:'block',executablePath:browserPath}):await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
let consoleSummary,consolePreviewHeaders=null,consoleApprovalReceipt=null,consolePromotionReceipt=null;
try{
  const page=await browser.newPage({viewport:{width:1400,height:900}});
  page.setDefaultTimeout(14000);
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  if(!live){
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
  }
  const consoleEvents=[];
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==site)return route.abort();
    const manifest=bundle.manifest;
    const dynamic=!['GET','HEAD'].includes(request.method())||
      manifest.dynamicPaths.includes(url.pathname)||
      manifest.dynamicPrefixes.some(prefix=>url.pathname.startsWith(prefix))||
      (manifest.previewParam&&url.searchParams.has(manifest.previewParam));
    if(dynamic){
      const requestInit={method:request.method(),headers:request.headers()};
      const postData=request.postData();
      if(postData!==null)requestInit.body=postData;
      const response=await host2.runKernelRequest(kernel2,null,new Request(url,requestInit),url);
      const text=await response.text();
      if(url.pathname==='/mcp'&&request.method()==='POST'){
        const body=request.postDataJSON();
        const query=body?.params?.arguments?.query||'';
        const receipt=JSON.parse(text)?.result?.structuredContent?.data;
        if(receipt?.submitReleaseSignature)consoleApprovalReceipt=receipt.submitReleaseSignature;
        if(receipt?.deployApprovedRelease)consolePromotionReceipt=receipt.deployApprovedRelease;
        const op=/releaseSigningPayloads|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement|deployApprovedRelease/.exec(query)?.[0];
        if(op)consoleEvents.push({op,status:response.status});
      }
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:text});
    }
    const asset=approvalNative.decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const previewUrl=site+'/?candidate='+r1.receipt.candidateUuid+'#scm';
  if(live){
    const candidate=new URL(previewUrl);
    const preview=await live.checked(new Request(candidate));
    assert.equal(preview.status,200);
    const cold=await approvalNative.transport.call(candidate.pathname+candidate.search,'GET');
    assert.equal(cold.status,200);
    assert.equal(sha256Hex(await preview.text()),sha256Hex(cold.text));
    for(const [url,method] of [[candidate,'POST'],[previewUrl.split('#')[0]+'&candidate=bad','GET'],[site+'/?candidate=bad','GET']]){
      const denied=await live.checked(new Request(url,{method}));
      assert.equal(denied.status,503);
    }
  }
  const previewResponse=await page.goto(previewUrl);
  assert.equal(previewResponse.status(),200);
  const previewHeaders=await previewResponse.allHeaders();
  consolePreviewHeaders=previewHeaders;
  assert.equal(previewHeaders['x-uor-candidate-revision'],r1.receipt.candidateRevision);
  assert.equal(previewHeaders['cache-control'],'private, no-store');
  await page.waitForFunction(subject=>document.querySelector('#noti-custody-text')?.textContent.includes(subject),owner.subject);
  await page.locator('#graph-preview pre').waitFor({state:'visible'});
  const preview=JSON.parse(await page.locator('#graph-preview pre').textContent());
  assert.deepEqual(preview.operations.slice(0,r1Operations.length),r1Operations);
  assert.equal(preview.operations.length,r1Operations.length+1);
  assert.equal(preview.operations.at(-1).op,'record_otel_signal');
  assert.equal(preview.parent,initialWorkspace.revision);
  assert.equal(preview.releaseKappa,r1.receipt.releaseKappa);
  assert.equal(preview.revision,r1.receipt.candidateRevision);
  await page.waitForFunction(id=>document.getElementById('scm-proposals-list').innerText.includes(id),r1.receipt.candidateUuid);
  const queueBefore=await page.locator('#scm-proposals-list').innerText();
  assert.match(queueBefore,/quorum=0\/1/);
  assert.match(queueBefore,new RegExp('ops='+(r1Operations.length+1)));
  await page.locator('#scm-sign-top-btn').click();
  await page.waitForFunction(()=>document.getElementById('scm-sign-status')?.textContent.includes('Promoted v1.53.0'));
  const signStatus=await page.locator('#scm-sign-status').textContent();
  assert.equal(consoleApprovalReceipt?.approved,true);
  assert.equal(consoleApprovalReceipt?.approverUri,owner.subject);
  assert.equal(consolePromotionReceipt?.promoted,true);
  assert.equal(consolePromotionReceipt?.targetVersion,'1.53.0');
  assert.deepEqual(consoleEvents.map(event=>event.op),[
    'releaseSigningPayloads','prepareReleaseApprovalStatement','submitReleaseSignature',
    'preparePromotionStatement','deployApprovedRelease',
  ]);
  assert.ok(consoleEvents.every(event=>event.status===200));
  assert.deepEqual(pageErrors,[]);
  consoleSummary={
    engine:'Chromium local hosted console',
    candidateUuid:r1.receipt.candidateUuid,
    previewOperationCount:preview.operations.length,
    previewHeaderMatched:true,
    queueBefore:'quorum=0/1',
    signStatus,
    events:consoleEvents.map(event=>event.op),
    approverSubjectDigest:subjectDigest(consoleApprovalReceipt.approverUri),
    pageErrors,
  };
}finally{await browser.close();}
if(live)await live.reopen();

const workspaceR1=await readWorkspace(t2,owner);
assert.equal(workspaceR1.version,'1.53.0');
assert.equal(workspaceR1.revision,consolePreviewHeaders?.['x-uor-candidate-revision']);
const proposalsR1=await readProposals(t2,afflom);
const r1Proposal=proposalsR1.find(row=>row.candidateUuid===r1.receipt.candidateUuid);
assert.equal(r1Proposal.status,'promoted');
assert.equal(r1Proposal.proposerUri,FOUNDING_HUMAN_STEWARD);
assert.deepEqual(r1Proposal.operations.slice(0,r1Operations.length),r1Operations);
const orgsPublicR1=await readOrganizations(t2);
const orgsAuthR1=await readOrganizations(t2,owner.bearer);
for(const signer of [afflom,owner,other]){
  assert.deepEqual(await readOrganizations(t2,signer.bearer),orgsPublicR1,'authenticated organizations differ from public for a session');
}
assertOrganizations(orgsPublicR1,orgsAuthR1,{
  'uor://uor.foundation':{name:'UOR Foundation',title:'UOR Foundation'},
  'uor://uor':{name:'UOR',title:'UOR'},
  'uor://prism':{name:'Prism',title:'Prism'},
});
const ownerAfterR1=await readWhoAmI(t2,owner);
assert.equal(ownerAfterR1.role,'maintainer');
assert.equal(ownerAfterR1.isMaintainer,true);
assert.equal(subjectDigest(ownerAfterR1.uri),subjectDigest(owner.subject));
assert.equal(keyFingerprint(ownerAfterR1.publicKeyRaw),keyFingerprint(owner.pub));
const ownerRoleBindingsR1=await readRoleBindings(t2,owner);
assertRoleBindings(ownerAfterR1,ownerRoleBindingsR1,
  REQUIRED_GOVERNABLE_RESOURCES.map(resourceUri=>({resourceUri,role:'maintainer'})));
const redactedOwnerBindings=redactBindingRows(ownerRoleBindingsR1);
if(live&&process.argv[4]==='--founders'){
 const {founderRights}=await import('./founder-rights.mjs');
 return founderRights({live,t2,owner,afflom,other,submitGovernedChange,assertApprovalRequired,
  readWhoAmI,readRoleBindings,readOrganizations,readWorkspace,signEnvelope});
}

const r1ColdNative=await coldRuntime(directoryAfter,false);
const r1ColdPortable=await coldRuntime(directoryAfter,true);
async function readColdOrganizations(cold){
  const pub=await readOrganizations(cold.transport);
  for(const signer of [owner,other]){
    const auth=await readOrganizations(cold.transport,signer.bearer);
    assert.deepEqual(auth,pub,'cold authenticated organization query differs from public record');
  }
  assertOrganizations(pub,await readOrganizations(cold.transport,owner.bearer),{
    'uor://uor.foundation':{name:'UOR Foundation',title:'UOR Foundation'},
    'uor://uor':{name:'UOR',title:'UOR'},
    'uor://prism':{name:'Prism',title:'Prism'},
  });
  return true;
}
async function r1ColdState(cold){
  const who=await readWhoAmI(cold.transport,owner);
  const bindings=await readRoleBindings(cold.transport,owner);
  const workspace=await readWorkspace(cold.transport,owner);
  assertRoleBindings(who,bindings,REQUIRED_GOVERNABLE_RESOURCES.map(resourceUri=>({resourceUri,role:'maintainer'})));
  return {
    role:who.role,isMaintainer:who.isMaintainer,
    subjectDigest:subjectDigest(who.uri),keyFingerprint:keyFingerprint(who.publicKeyRaw),
    roleBindings:redactBindingRows(bindings),version:workspace.version,
    organizationsAgree:await readColdOrganizations(cold),
  };
}
const r1Cold={native:await r1ColdState(r1ColdNative),portable:await r1ColdState(r1ColdPortable)};
assert.deepEqual(r1Cold.native,r1Cold.portable);

// ---------------------------------------------------------------------------
// 4. R2: new maintainer enrolls another member; quorum review by steward.
// ---------------------------------------------------------------------------
await updateAccount(t2,other,{profile:{visibility:'private',bio:'Fixture private member profile'}});
const r2Operations=[
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://uor.foundation',role:'contributor'},
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://uor',role:'contributor'},
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://prism',role:'operator'},
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://uor/prisms/patterns',role:'operator'},
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://prism/prisms/shell',role:'viewer'},
];
const r2=await submitGovernedChange(t2,owner,r2Operations,'Enroll another member across foundation namespaces');
const r2BeforeApproval=await t2.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
  {p:r2.receipt.candidateUuid},{authorization:owner.bearer});
assert.ok(!r2BeforeApproval.sc?.data?.preparePromotionStatement?.paeBase64);
assert.match(JSON.stringify(r2BeforeApproval.json??r2BeforeApproval.sc),/Approval required/);
const r2ApprovalPrep=await t2.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
  {p:r2.receipt.candidateUuid},{authorization:afflom.bearer});
assert.equal(r2ApprovalPrep.status,200,JSON.stringify(r2ApprovalPrep.json).slice(0,300));
const r2ApprovalPrepared=r2ApprovalPrep.sc?.data?.prepareReleaseApprovalStatement;
assert.ok(r2ApprovalPrepared?.paeBase64);
const r2ApprovalSubmit=await t2.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
  {p:r2.receipt.candidateUuid,d:await signEnvelope(r2ApprovalPrepared,afflom)},{authorization:afflom.bearer});
assert.equal(r2ApprovalSubmit.status,200,JSON.stringify(r2ApprovalSubmit.json).slice(0,300));
const r2ApprovalReceipt=r2ApprovalSubmit.sc?.data?.submitReleaseSignature;
assert.equal(r2ApprovalReceipt.approved,true);
assert.equal(r2ApprovalReceipt.approverUri,FOUNDING_HUMAN_STEWARD);
assert.equal(r2ApprovalReceipt.readyToPromote,true);
const r2PromotionPrep=await t2.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
  {p:r2.receipt.candidateUuid},{authorization:owner.bearer});
assert.equal(r2PromotionPrep.status,200,JSON.stringify(r2PromotionPrep.json).slice(0,300));
const r2PromotionPrepared=r2PromotionPrep.sc?.data?.preparePromotionStatement;
assert.ok(r2PromotionPrepared?.paeBase64);
const r2PromotionSubmit=await t2.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
  {p:r2.receipt.candidateUuid,d:await signEnvelope(r2PromotionPrepared,owner)},{authorization:owner.bearer});
assert.equal(r2PromotionSubmit.status,200,JSON.stringify(r2PromotionSubmit.json).slice(0,300));
const r2PromotionReceipt=r2PromotionSubmit.sc?.data?.deployApprovedRelease;
assert.equal(r2PromotionReceipt.promoted,true);
assert.equal(r2PromotionReceipt.targetVersion,'1.54.0');
const workspaceR2=await readWorkspace(t2,owner);
assert.equal(workspaceR2.version,'1.54.0');
const proposalsR2=await readProposals(t2,afflom);
const r2Proposal=proposalsR2.find(row=>row.candidateUuid===r2.receipt.candidateUuid);
assert.equal(r2Proposal.status,'promoted');
assert.equal(r2Proposal.proposerUri,owner.subject);
const otherAfterR2=await readWhoAmI(t2,other);
assert.equal(otherAfterR2.role,'member');
assert.equal(otherAfterR2.isMaintainer,false);
const otherBindings=await readRoleBindings(t2,other);
assert.deepEqual(otherBindings.map(row=>({subject:row.subject,resourceUri:row.resourceUri,role:row.role})).sort((a,b)=>a.resourceUri.localeCompare(b.resourceUri)),
  r2Operations.map(row=>({subject:other.subject,resourceUri:row.resourceUri,role:row.role})).sort((a,b)=>a.resourceUri.localeCompare(b.resourceUri)));
const redactedOtherBindings=redactBindingRows(otherBindings);

// The member reviews the current workspace before preparing a change.
const fresh=await readWorkspace(t2,other);
assert.equal(fresh.revision,workspaceR2.revision);
// On the retained ledger the ordinary member exhausts the kernel effect
// budget preparing this query. Have the maintainer prepare the unsigned
// operation. Only the member signs and submits it, using their own session.
const otherSelfPrep=await prepareGraphDelta(t2,live?owner:other,[
  {op:'upsert_role_binding',subject:other.subject,resourceUri:'uor://uor.foundation',role:'maintainer'},
],'Other member self-promotion',fresh.revision);
assert.equal(otherSelfPrep.reply.status,200);
const otherSelfPrepared=otherSelfPrep.reply.sc?.data?.prepareGraphDeltaStatement;
assert.ok(otherSelfPrepared?.paeBase64);
const challenge=Buffer.from(otherSelfPrepared.payloadBase64,'base64').toString();
assert.ok(!challenge.includes(owner.subject)&&!challenge.includes(owner.pub));
assert.equal(JSON.parse(challenge).predicate.expectedRevision,fresh.revision);
assert.deepEqual(JSON.parse(challenge).predicate.operations,otherSelfPrep.ops);
const otherSelfWritesBefore=capturedPosts.length;
const otherSelfSubmit=await t2.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
  {d:await signEnvelope(otherSelfPrepared,other)},{authorization:other.bearer});
assert.equal(otherSelfSubmit.status,401);
assert.equal(otherSelfSubmit.json.error.code,-32001);
assert.equal(otherSelfSubmit.json.error.message,'Unissued or revoked UOR Prism ID');
const otherSelfPromotionAttempt={
  prepareStatus:otherSelfPrep.reply.status,submitStatus:otherSelfSubmit.status,
  code:otherSelfSubmit.json.error.code,message:otherSelfSubmit.json.error.message,
  refused:true,admitted:false,ledgerWrites:capturedPosts.length-otherSelfWritesBefore,
  workspaceUnchanged:JSON.stringify(await readWorkspace(t2,owner))===JSON.stringify(workspaceR2),
};
assert.equal(otherSelfPromotionAttempt.ledgerWrites,0);
assert.equal(otherSelfPromotionAttempt.workspaceUnchanged,true);

// Another member cannot approve a pending proposal or promote themselves.
const pendingProbe=await submitGovernedChange(t2,afflom,[
  {op:'upsert_concern',prism:'otel',payload:{id:'founding-access-pending-probe',summary:'Pending member approval probe',pattern:'pat.semantic-graph-closure'}},
],'Pending member approval probe');
const otherApprovalWritesBefore=capturedPosts.length;
const otherApprovalPrep=await t2.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
  {p:pendingProbe.receipt.candidateUuid},{authorization:other.bearer});
let otherApprovalAttempt;
if(otherApprovalPrep.sc?.data?.prepareReleaseApprovalStatement?.paeBase64){
  const prepared=otherApprovalPrep.sc.data.prepareReleaseApprovalStatement;
  const submitted=await t2.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
    {p:pendingProbe.receipt.candidateUuid,d:await signEnvelope(prepared,other)},{authorization:other.bearer});
  assert.equal(submitted.status,401);
  assert.equal(submitted.json.error.code,-32001);
  otherApprovalAttempt={prepareStatus:otherApprovalPrep.status,submitStatus:submitted.status,status:submitted.status,
    code:submitted.json.error.code,message:submitted.json.error.message,refused:true,approved:false,
    ledgerWrites:capturedPosts.length-otherApprovalWritesBefore};
}else{
  const error=otherApprovalPrep.json?.error??otherApprovalPrep.sc?.code??{};
  assert.ok([400,403].includes(otherApprovalPrep.status),JSON.stringify(otherApprovalPrep.json).slice(0,300));
  otherApprovalAttempt={prepareStatus:otherApprovalPrep.status,status:otherApprovalPrep.status,
    code:error.code??null,message:error.message??'Inadmissible',refused:true,approved:false,
    ledgerWrites:capturedPosts.length-otherApprovalWritesBefore};
}
assert.equal(otherApprovalAttempt.ledgerWrites,0);
const r2ColdNative=await coldRuntime(directoryAfter,false);
const r2ColdPortable=await coldRuntime(directoryAfter,true);
async function r2ColdState(cold){
  const ownerWho=await readWhoAmI(cold.transport,owner);
  const ownerBindings=await readRoleBindings(cold.transport,owner);
  assertRoleBindings(ownerWho,ownerBindings,REQUIRED_GOVERNABLE_RESOURCES.map(resourceUri=>({resourceUri,role:'maintainer'})));
  const memberWho=await readWhoAmI(cold.transport,other);
  const memberBindings=await readRoleBindings(cold.transport,other);
  assert.deepEqual(memberBindings.map(row=>({subject:row.subject,resourceUri:row.resourceUri,role:row.role})).sort((a,b)=>a.resourceUri.localeCompare(b.resourceUri)),
    r2Operations.map(row=>({subject:other.subject,resourceUri:row.resourceUri,role:row.role})).sort((a,b)=>a.resourceUri.localeCompare(b.resourceUri)));
  const workspace=await readWorkspace(cold.transport,owner);
  const proposals=await readProposals(cold.transport,afflom);
  assert.equal(proposals.find(row=>row.candidateUuid===r1.receipt.candidateUuid).status,'promoted');
  assert.equal(proposals.find(row=>row.candidateUuid===r2.receipt.candidateUuid).status,'promoted');
  return {
    ownerRole:ownerWho.role,ownerIsMaintainer:ownerWho.isMaintainer,
    ownerSubjectDigest:subjectDigest(ownerWho.uri),ownerKeyFingerprint:keyFingerprint(ownerWho.publicKeyRaw),
    ownerRoleBindings:redactBindingRows(ownerBindings),
    memberSubjectDigest:subjectDigest(memberWho.uri),memberKeyFingerprint:keyFingerprint(memberWho.publicKeyRaw),
    memberRole:memberWho.role,memberIsMaintainer:memberWho.isMaintainer,
    memberRoleBindings:redactBindingRows(memberBindings),
    version:workspace.version,revision:workspace.revision,
    organizationsPublicMatchesAuthenticated:await readColdOrganizations(cold),
  };
}
const r2Cold={native:await r2ColdState(r2ColdNative),portable:await r2ColdState(r2ColdPortable)};
assert.deepEqual(r2Cold.native,r2Cold.portable);

// ---------------------------------------------------------------------------
// 5. Separate delegated MCP agent, contribution compile, and grant boundary.
// ---------------------------------------------------------------------------
const agentPairKey=await (async()=>{
  const server=http.createServer(async(req,res)=>{
    try{
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const body=Buffer.concat(chunks);
      traffic.push({headers:JSON.stringify(req.headers),body:body.toString()});
      const response=await host2.runKernelRequest(kernel2,null,
        new Request(site+req.url,{method:req.method,headers:req.headers,...body.length?{body}:{}}),
        new URL(site+req.url));
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch(error){console.error('Agent transport fault',error.name);res.writeHead(500);res.end('Unavailable')}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,loopback:'http://127.0.0.1:'+server.address().port};
})();
const traffic=[];
const agentChild=fork('tests/mcp-delegation-client.mjs',[live?.endpoint??'https://prism.uor.foundation/mcp',agentPairKey.loopback,...(live?[live.isolated.ledgerId]:[])],{
  env:{},stdio:['ignore','inherit','inherit','ipc'],
  execArgv:['--permission','--allow-fs-read=tests/mcp-delegation-client.mjs','--allow-fs-read=node_modules','--allow-fs-read='+fs.realpathSync('node_modules'),'--allow-fs-read=package.json'],
});
let agentSequence=0;
const agentPending=new Map();
const agentExit=code=>{for(const {reject} of agentPending.values())reject(Error('Agent process exit '+code));agentPending.clear()};
agentChild.on('exit',agentExit);
const agentReady=new Promise((resolve,reject)=>{
  agentPending.set('ready',{resolve,reject});
  agentChild.on('message',message=>{
    const key=message.ready?'ready':message.id;
    agentPending.get(key)?.resolve(message);agentPending.delete(key);
  });
});
const agentSend=(action,args)=>new Promise((resolve,reject)=>{
  agentPending.set(++agentSequence,{resolve,reject});
  agentChild.send({id:agentSequence,action,args});
}).then(({id,...rest})=>rest);
try{
  await agentReady;
  const agentKey=await agentSend('key');
  const agentPub=agentKey.publicKeyRaw;
  const ownerAccount=(await t2.gql('{ userAccount }',{}, {authorization:owner.bearer})).sc.data.userAccount.account;
  const agentGrant={agentAlias:'builder',agentPublicKeyRaw:agentPub,role:'contributor',revoked:false};
  const ownerAgents=[...(ownerAccount.agents||[]),agentGrant];
  const updated=await updateAccount(t2,owner,{agents:ownerAgents});
  assert.ok(updated.account.agents.some(agent=>agent.agentAlias==='builder'&&agent.agentPublicKeyRaw===agentPub&&agent.role==='contributor'&&!agent.revoked));
  await agentSend('connect',{});
  const agentIdentityReply=await agentSend('call',{name:'who_am_i',args:{}});
  assert.equal(agentIdentityReply.isError,false,JSON.stringify(agentIdentityReply));
  const agentIdentity=agentIdentityReply.value;
  assert.equal(agentIdentity.authenticated,true);
  assert.equal(agentIdentity.isDelegatedAgent,true);
  assert.equal(agentIdentity.role,'contributor');
  assert.equal(agentIdentity.isMaintainer,false);
  assert.equal(agentIdentity.owner,owner.subject);
  assert.deepEqual(agentIdentity.authorizedResources,[owner.subject+'/*']);
  assert.equal(keyFingerprint(agentIdentity.publicKeyRaw),keyFingerprint(agentPub));
  assert.notEqual(keyFingerprint(agentIdentity.publicKeyRaw),keyFingerprint(owner.pub));

  const contributionUri=owner.subject+'/prisms/founding-contribution';
  const standards=['iso.19450','omg.uml-2.5','w3c.wasm-core-1.0'];
  const contributionModel={
    prism:'founding-contribution',uri:contributionUri,title:'Founding Contribution',
    operator:contributionUri+'/operator',version:'0.1.0',visibility:'private',
    facets:{
      humanStakeholder:{goal:'Demonstrate a new maintainer contribution'},
      machineStakeholder:{goal:'Compile the contribution deterministically'},
      concerns:[{id:'scope',title:'Keep contribution bounded'}],
      standardsProfile:{implementationLevel:'full',conformanceStatus:'verified',catalogArtifact:'/artifacts/standards-catalog.json',
        standards,referencedStandards:standards},
      threats:[{id:'privacy',control:'Delegated agent scope'}],
      opl:{objects:['Contribution'],processes:['Compile'],links:[{from:'Compile',to:'Contribution',label:'produces'}]},
      uml:{initialState:'Draft',states:['Draft','Compiled'],transitions:[{from:'Draft',to:'Compiled',event:'compile'}]},
      authorization:{policy:'Account owner'},aesthetics:{tokenSet:'w3c.dtcg-1.0'},
      desiredState:{version:'0.1.0',inSpec:true},health:{invariant:'orphans == 0'},
      api:{transport:'https://prism.uor.foundation/mcp',uri:contributionUri},
    },
  };
  const compileReply=await agentSend('call',{name:'prism_compile',args:{action:'compile_wasm',prismModel:contributionModel}});
  assert.equal(compileReply.isError,false,JSON.stringify(compileReply).slice(0,400));
  const contribution=compileReply.value;
  assert.equal(contribution.compiled,true);
  assert.equal(contribution.conforms,true);
  assert.equal(contribution.portableOpcodesOnly,true);
  assert.equal(contribution.zeroForbiddenOpcodes,true);
  assert.equal(contribution.emissionReceipt.type,'uor.emission-receipt.v1');
  assert.equal(contribution.bytes,Buffer.from(contribution.bodyBase64,'base64').length);
  assert.equal(contribution.sha256,sha256Hex(Buffer.from(contribution.bodyBase64,'base64')));
  assert.equal(contribution.blake3,blake3Hex(Buffer.from(contribution.bodyBase64,'base64')));

  const attempt=async(name,args,writes=true)=>{
    const before=capturedPosts.length;
    const reply=await agentSend('call',{name,args});
    const value=reply.value;
    const error=value?.error??value?.errors?.[0]??null;
    return {
      status:reply.status??null,
      refused:!!reply.refused||reply.isError===true||!!error,
      isError:reply.isError===true,code:reply.code??error?.code??value?.code??null,
      message:reply.reason??reply.message??error?.message??value?.message??null,
      value,ledgerWrites:writes?capturedPosts.length-before:0,
    };
  };

  // Agent attempts to approve a separate pending change.
  const proposalsBeforeAgent=await readProposals(t2,afflom);
  const pendingStatusBefore=proposalsBeforeAgent.find(row=>row.candidateUuid===pendingProbe.receipt.candidateUuid).status;
  const approvePrep=await attempt('execute_graphql',{query:'query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
    variables:{p:pendingProbe.receipt.candidateUuid}});
  assert.equal(approvePrep.refused,false,JSON.stringify(approvePrep).slice(0,400));
  const agentApprovalPrep=approvePrep.value.data.prepareReleaseApprovalStatement;
  assert.ok(agentApprovalPrep?.paeBase64);
  const agentApprovalEnvelope=await agentSend('approve',agentApprovalPrep);
  const approvalWritesBeforeAgent=capturedPosts.length;
  const agentApprovalAttempt=await attempt('execute_graphql',{
    query:'mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
    variables:{p:pendingProbe.receipt.candidateUuid,d:agentApprovalEnvelope},
  },false);
  assert.equal(agentApprovalAttempt.status,401);
  assert.equal(agentApprovalAttempt.code,-32001);
  assert.equal(agentApprovalAttempt.message,'Unissued or revoked UOR Prism ID');
  assert.equal(agentApprovalAttempt.refused,true);
  assert.equal(capturedPosts.length-approvalWritesBeforeAgent,0);
  const proposalsAfterAgent=await readProposals(t2,afflom);
  assert.equal(proposalsAfterAgent.find(row=>row.candidateUuid===pendingProbe.receipt.candidateUuid).status,pendingStatusBefore);
  const agentApprovalRefusal={
    prepareStatus:200,submitStatus:agentApprovalAttempt.status,code:agentApprovalAttempt.code,
    message:agentApprovalAttempt.message,refused:true,approved:false,proposalStatus:pendingStatusBefore,
    ledgerWrites:capturedPosts.length-approvalWritesBeforeAgent,
  };

  // Agent attempts an account update that raises its own role or adds an agent.
  const adminPrep=await attempt('execute_graphql',{
    query:'query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',
    variables:{a:[{...agentGrant,role:'operator'}]},
  });
  assert.equal(adminPrep.refused,false,JSON.stringify(adminPrep).slice(0,400));
  const adminPrepared=adminPrep.value.data.prepareAccountUpdateStatement;
  assert.ok(adminPrepared?.paeBase64);
  const adminEnvelope=await agentSend('approve',adminPrepared);
  const adminWritesBefore=capturedPosts.length;
  const adminAttempt=await attempt('execute_graphql',{
    query:'mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',
    variables:{d:adminEnvelope},
  },false);
  assert.equal(adminAttempt.status,403);
  assert.equal(adminAttempt.code,-32003);
  assert.match(adminAttempt.message,/^UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  assert.equal(adminAttempt.refused,true);
  assert.equal(capturedPosts.length-adminWritesBefore,0);
  const ownerAccountAfterAdmin=(await t2.gql('{ userAccount }',{}, {authorization:owner.bearer})).sc.data.userAccount.account;
  assert.deepEqual(ownerAccountAfterAdmin.agents.map(({agentAlias,role,revoked})=>({agentAlias,role,revoked})),
    [{agentAlias:'builder',role:'contributor',revoked:false}]);
  const adminRefusal={
    prepareStatus:200,submitStatus:adminAttempt.status,code:adminAttempt.code,message:adminAttempt.message,
    refused:true,updated:false,agentsUnchanged:true,ledgerWrites:capturedPosts.length-adminWritesBefore,
  };

  // Agent attempts a privileged role-binding change in the workspace.
  const currentForAgent=await readWorkspace(t2,owner);
  const roleOps=await verifiedOperations(t2,[
    {op:'upsert_role_binding',subject:owner.subject,resourceUri:'uor://uor.foundation',role:'maintainer'},
  ]);
  const graphArgs={
    query:'query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    variables:{r:currentForAgent.revision,s:'Delegated agent privileged role probe',o:roleOps},
  };
  const graphPrep=live?await (async()=>{
    const prepared=await t2.gql(graphArgs.query,graphArgs.variables,{authorization:owner.bearer});
    assert.equal(prepared.status,200);
    const statement=JSON.parse(Buffer.from(prepared.sc.data.prepareGraphDeltaStatement.payloadBase64,'base64'));
    assert.deepEqual(statement.predicate.operations,roleOps);
    assert.equal(statement.predicate.expectedRevision,currentForAgent.revision);
    return {status:prepared.status,value:prepared.sc};
  })():await attempt('execute_graphql',graphArgs);
  let agentRoleRefusal;
  if(graphPrep.refused){
    agentRoleRefusal={prepareStatus:graphPrep.status,status:graphPrep.status,code:graphPrep.code,message:graphPrep.message,
      refused:true,admitted:false,workspaceUnchanged:true,ledgerWrites:graphPrep.ledgerWrites};
  }else{
    const prepared=graphPrep.value.data.prepareGraphDeltaStatement;
    assert.ok(prepared?.paeBase64);
    const envelope=await agentSend('approve',prepared);
    const roleWritesBefore=capturedPosts.length;
    const submitted=await attempt('execute_graphql',{
      query:'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',
      variables:{d:envelope},
    },false);
    assert.ok([401,403].includes(submitted.status),JSON.stringify(submitted).slice(0,400));
    assert.equal(submitted.refused,true);
    assert.equal(capturedPosts.length-roleWritesBefore,0);
    agentRoleRefusal={
      prepareStatus:graphPrep.status,submitStatus:submitted.status,status:submitted.status,
      code:submitted.code,message:submitted.message,refused:true,admitted:false,
      workspaceUnchanged:JSON.stringify(await readWorkspace(t2,owner))===JSON.stringify(currentForAgent),
      ledgerWrites:capturedPosts.length-roleWritesBefore,
    };
  }
  assert.equal(agentRoleRefusal.workspaceUnchanged,true);

  // Agent cannot read the other member's private profile or workspace.
  const unrelatedProfile=await attempt('execute_graphql',{
    query:'query($u:String!){resolveResource(uri:$u)}',
    variables:{u:other.subject+'/profile'},
  },false);
  assert.equal(unrelatedProfile.status,403);
  assert.equal(unrelatedProfile.code,-32003);
  assert.match(unrelatedProfile.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  const unrelatedWorkspace=await attempt('get_workspace',{namespace:other.subject},false);
  assert.equal(unrelatedWorkspace.status,403);
  assert.equal(unrelatedWorkspace.refused,true);

  const ownerWhoFinal=await readWhoAmI(t2,owner);
  const ownerBindingsFinal=await readRoleBindings(t2,owner);
  const ownerAccountFinal=(await t2.gql('{ userAccount }',{}, {authorization:owner.bearer})).sc.data.userAccount.account;
  const agentWhoFinal=(await agentSend('call',{name:'who_am_i',args:{}})).value;
  assert.equal(agentWhoFinal.role,'contributor');
  assert.equal(agentWhoFinal.isMaintainer,false);
  if(live&&process.argv[4]==='--revision'){
    const {foundingRevision}=await import('./founding-revision.mjs');
    await foundingRevision({send:agentSend,restart:live.restart,identity:agentIdentity,expectedSource:bundle.manifest.sourceBlake3});
  }
  const trafficText=traffic.map(entry=>entry.headers+'\n'+entry.body).join('\n');
  const humanKeySeen=trafficText.includes(owner.pub)||trafficText.includes(owner.bearer.slice('Bearer '.length));
  assert.equal(humanKeySeen,false);
  const sdkVersion=JSON.parse(fs.readFileSync('node_modules/@modelcontextprotocol/sdk/package.json')).version;
  const agentReport={
    separateProcess:true,sdkPackage:'@modelcontextprotocol/sdk',sdkVersion,
    ownerSubjectDigest:subjectDigest(owner.subject),ownerKeyFingerprint:keyFingerprint(owner.pub),
    agentSubjectDigest:subjectDigest(agentIdentity.uri),agentKeyFingerprint:keyFingerprint(agentPub),
    grant:{agentAlias:'builder',role:'contributor',revoked:false},
    identity:{
      authenticated:agentIdentity.authenticated,role:agentIdentity.role,isDelegatedAgent:agentIdentity.isDelegatedAgent,
      isMaintainer:agentIdentity.isMaintainer,ownerSubjectDigest:subjectDigest(agentIdentity.owner),
      ownerMatchesFreshAccount:subjectDigest(agentIdentity.owner)===subjectDigest(owner.subject),
      keyFingerprint:keyFingerprint(agentIdentity.publicKeyRaw),
      humanKeyDifferent:keyFingerprint(agentIdentity.publicKeyRaw)!==keyFingerprint(owner.pub),
      authorizedResourceCount:agentIdentity.authorizedResources.length,
      personalOwnerScopeOnly:agentIdentity.authorizedResources.length===1&&
        agentIdentity.authorizedResources[0]===owner.subject+'/*',
    },
    humanKeySeparation:{agentRequests:traffic.length,humanKeySeen:false,humanSigningKeyShared:false,humanKeyOwnerOnly:true},
    contribution:{
      tool:'prism_compile',action:'compile_wasm',allowed:true,compiled:contribution.compiled,
      conforms:contribution.conforms,portableOpcodesOnly:contribution.portableOpcodesOnly,
      zeroForbiddenOpcodes:contribution.zeroForbiddenOpcodes,bytes:contribution.bytes,
      blake3:contribution.blake3,sha256:contribution.sha256,modelKappa:contribution.modelKappa,
      emissionReceiptType:contribution.emissionReceipt.type,
    },
    refusals:{
      releaseApproval:agentApprovalRefusal,
      adminAccountUpdate:adminRefusal,
      privilegedRoleBinding:agentRoleRefusal,
      unrelatedPrivateProfile:{status:unrelatedProfile.status,code:unrelatedProfile.code,message:unrelatedProfile.message,
        refused:true,ledgerWrites:0},
      unrelatedWorkspace:{status:unrelatedWorkspace.status,refused:true,ledgerWrites:0},
    },
    ownerStillHasAuthority:{
      role:ownerWhoFinal.role,isMaintainer:ownerWhoFinal.isMaintainer,
      activeAgents:(ownerAccountFinal.agents??[]).length,
      keyFingerprint:keyFingerprint(ownerWhoFinal.publicKeyRaw),
      agentStillListed:(ownerAccountFinal.agents??[]).some(agent=>agent.agentAlias==='builder'&&agent.agentPublicKeyRaw===agentPub&&!agent.revoked),
    },
  };
  assert.equal(ownerBindingsFinal.length,REQUIRED_GOVERNABLE_RESOURCES.length);
  assert.equal(r2Cold.native.organizationsPublicMatchesAuthenticated,true);

  const organizations=orgsPublicR1.map(row=>({uri:row.uri,name:row.name,title:row.title,steward:row.steward,visibility:row.visibility}));
  const report={
    type:'prism.founding-access.review.v1',
    bundleSha256,kernelSha256,
    version:decoded.source?.version??JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).version,
    kernelVersion:bundle.manifest.admissionKernelVersion,
    scope:'Isolated fixture publisher directory, fixture account/Rekor ledger and local Chromium hosted console; no hosted installation, production enrollment or stable promotion is claimed.',
    installation:{
      bundleSha256,kernelSha256,slotMode:'isolated fixture publisher slot',hostedInstallation:false,
      publisherBridgeHandoff:{owner:'afflom (#35)',note:'publisher installation digest and private ledger receipt verification retained by afflom; this run is the enrollment and steward workflow rehearsal'},
    },
    supportedProcess:{
      ...SUPPORTED_PROCESS,
      inPrismDirectoryWriteOperation:false,
      directoryOperationAbsent:true,
      operationVocabularyCount:operationVocabulary.length,
    },
    freshAccount:{
      subjectDigest:subjectDigest(owner.subject),keyFingerprint:keyFingerprint(owner.pub),
      enrolled:true,enrollmentRole:ownerEnrollment.role,
      onboardingState:ownerEnrollment.onboardingProgress.state,
      initialPermissions:{
        authenticated:initialOwner.authenticated,role:initialOwner.role,isMaintainer:initialOwner.isMaintainer,
        isDelegatedAgent:initialOwner.isDelegatedAgent,authorizedResourceCount:initialOwner.authorizedResources.length,
        personalScopeOnly:initialOwner.authorizedResources.length===1&&initialOwner.authorizedResources[0]===owner.subject+'/*',
        roleBindings:redactBindingRows(initialRoles),directoryCertificate:false,
        canApproveRelease:false,canAssignPrivilegedRole:false,
      },
      selfPromotionAttempt,
      initialReleaseApprovalAttempt,
    },
    directoryApproval:{
      role:'maintainer',issuer:ORGANIZATION_STEWARD,
      subjectDigest:subjectDigest(owner.subject),keyFingerprint:keyFingerprint(owner.pub),
      sameSubjectAndKeyPreserved:subjectDigest(owner.subject)===subjectDigest(ownerAfterR1.uri)&&
        keyFingerprint(owner.pub)===keyFingerprint(ownerAfterR1.publicKeyRaw),
      wrongKeyCertificate:{
        subjectDigest:subjectDigest(owner.subject),keyFingerprint:keyFingerprint(other.pub),
        authenticated:wrongKeyWho.authenticated,role:wrongKeyWho.role,isMaintainer:wrongKeyWho.isMaintainer,
      },
      receipt:{
        ...receiptData.receipt,
        digest:receiptData.digest,signatureVerified:receiptVerification.signatureVerified,
      },
      coldReadback:{native:coldState(approvalWhoNative),portable:coldState(approvalWhoPortable)},
    },
    governedRights:{
      r1:{
        summary:r1.statement.predicate.summary,
        targetVersion:r1.receipt.targetVersion,proposedBy:FOUNDING_HUMAN_STEWARD,
        operationsCount:r1Operations.length,candidateUuid:r1.receipt.candidateUuid,
        releaseKappa:r1.receipt.releaseKappa,candidateRevision:r1.receipt.candidateRevision,
        approvedBy:{subjectDigest:subjectDigest(owner.subject),role:'maintainer',via:'Chromium local hosted console'},
        approvalUuid:consoleApprovalReceipt.approvalUuid,promotionUuid:consolePromotionReceipt.promotionUuid,
        console:consoleSummary,promotedVersion:workspaceR1.version,promotedRevision:workspaceR1.revision,
        governedRecords:{
          organizations,publicEqualsAuthenticatedForAllSessions:true,
          ownerRoleBindings:redactedOwnerBindings,
        },
        ownerEffective:{
          role:ownerAfterR1.role,isMaintainer:ownerAfterR1.isMaintainer,sameSubjectAndKey:true,
          keyFingerprint:keyFingerprint(ownerAfterR1.publicKeyRaw),
          canMaintainReleases:true,canEnrollMembers:true,hostedConsoleAccess:true,
          resourceScopes:REQUIRED_GOVERNABLE_RESOURCES,
        },
        coldReadback:r1Cold,
      },
      r2:{
        summary:r2.statement.predicate.summary,targetVersion:r2.receipt.targetVersion,
        proposedBy:{subjectDigest:subjectDigest(owner.subject),role:'maintainer'},
        approvedBy:FOUNDING_HUMAN_STEWARD,approvedByOtherMaintainer:true,
        approvalUuid:r2ApprovalReceipt.approvalUuid,
        promotionBy:{subjectDigest:subjectDigest(owner.subject),role:'maintainer'},
        promotionUuid:r2PromotionReceipt.promotionUuid,
        promotionBeforeApproval:{message:'Approval required'},
        promotedVersion:workspaceR2.version,promotedRevision:workspaceR2.revision,
        operationsCount:r2Operations.length,candidateUuid:r2.receipt.candidateUuid,
        releaseKappa:r2.receipt.releaseKappa,
        enrolledMember:{
          subjectDigest:subjectDigest(other.subject),keyFingerprint:keyFingerprint(other.pub),
          role:otherAfterR2.role,isMaintainer:otherAfterR2.isMaintainer,
          roleBindings:redactedOtherBindings,
          approvalAttempt:otherApprovalAttempt,
          selfPromotionAttempt:otherSelfPromotionAttempt,
        },
        coldReadback:r2Cold,
      },
    },
    delegatedAgent:agentReport,
    limits:[
      'Publisher directory, account/Rekor ledger and local Chromium hosted console are isolated fixtures; no hosted publisher installation, production enrollment or stable promotion is claimed.',
      'afflom retains the #35 publisher installation digest and private ledger receipt verification; no hosted Testnet receipt or x-prism-ledger header observation is claimed in this fixture run.',
      'The directory transition is an explicit publisher-operator/steward handoff to the private PRISM_DIRECTORY binding; the served candidate exposes no in-Prism operation that writes directory certificates.',
      'Only redacted account/key fingerprints, governed role records and digests are recorded; raw directory contents, credentials, private references and personal information are excluded.',
    ],
  };
  if(live)return live.finish(report);
  const summary=reviewFoundingAccess(report);
  const reportText=JSON.stringify(report,null,2)+'\n';
  assertRedacted(reportText);
  assert.equal(reportText.includes('issuedCertificates'),false);
  assert.equal(reportText.includes('uor://founding-member'),false);
  assert.equal(reportText.includes('uor://other-member'),false);

  const faultRejected=[];
  const assertFault=async(name,mutate)=>{
    const copy=structuredClone(report);
    mutate(copy);
    let failed=false;
    try{reviewFoundingAccess(copy);}catch{failed=true;}
    assert.equal(failed,true,'fault not refused: '+name);
    faultRejected.push(name);
  };
  await assertFault('preassigned maintainer at start',r=>{r.freshAccount.initialPermissions.isMaintainer=true;});
  await assertFault('initial self-promotion succeeded',r=>{r.freshAccount.selfPromotionAttempt.admitted=true;});
  await assertFault('initial approval succeeded',r=>{r.freshAccount.initialReleaseApprovalAttempt.approved=true;});
  await assertFault('approval receipt unsigned',r=>{r.directoryApproval.receipt.signatureVerified=false;});
  await assertFault('approval changed key',r=>{r.directoryApproval.keyFingerprint='sha256:'+'0'.repeat(64);});
  await assertFault('wrong-key cert accepted',r=>{r.directoryApproval.wrongKeyCertificate.isMaintainer=true;});
  await assertFault('approval cold readback differs',r=>{r.directoryApproval.coldReadback.portable.role='member';});
  await assertFault('R1 approver not the new maintainer',r=>{r.governedRights.r1.approvedBy.subjectDigest=subjectDigest('uor://afflom');});
  await assertFault('R1 console missing promotion',r=>{r.governedRights.r1.console.events.pop();});
  await assertFault('R1 page error present',r=>{r.governedRights.r1.console.pageErrors.push('boom');});
  await assertFault('R1 role binding missing part',r=>{r.governedRights.r1.governedRecords.ownerRoleBindings.pop();});
  await assertFault('R1 cold readback differs',r=>{r.governedRights.r1.coldReadback.portable.version='1.52.0';});
  await assertFault('R2 promoted before approval',r=>{r.governedRights.r2.promotionBeforeApproval.message='';});
  await assertFault('R2 approved by proposer only',r=>{r.governedRights.r2.approvedByOtherMaintainer=false;});
  await assertFault('enrolled member became maintainer',r=>{r.governedRights.r2.enrolledMember.isMaintainer=true;});
  await assertFault('enrolled member approval succeeded',r=>{r.governedRights.r2.enrolledMember.approvalAttempt.approved=true;});
  await assertFault('enrolled member self-promotion admitted',r=>{r.governedRights.r2.enrolledMember.selfPromotionAttempt.admitted=true;});
  await assertFault('enrolled member cold readback differs',r=>{r.governedRights.r2.coldReadback.portable.memberRole='maintainer';});
  await assertFault('agent not separate process',r=>{r.delegatedAgent.separateProcess=false;});
  await assertFault('agent inherited maintainer',r=>{r.delegatedAgent.identity.isMaintainer=true;});
  await assertFault('human key shared',r=>{r.delegatedAgent.humanKeySeparation.humanKeySeen=true;});
  await assertFault('agent contribution failed',r=>{r.delegatedAgent.contribution.compiled=false;});
  await assertFault('agent approved release',r=>{r.delegatedAgent.refusals.releaseApproval.approved=true;});
  await assertFault('agent updated account',r=>{r.delegatedAgent.refusals.adminAccountUpdate.updated=true;});
  await assertFault('agent read unrelated profile',r=>{r.delegatedAgent.refusals.unrelatedPrivateProfile.status=200;});
  await assertFault('owner lost authority',r=>{r.delegatedAgent.ownerStillHasAuthority.isMaintainer=false;});
  await assertFault('private directory leaked',r=>{r.scope+=' issuedCertificates';});
  await assertFault('raw fixture subject leaked',r=>{r.scope+=' uor://founding-member';});
  await assertFault('limits removed',r=>{r.limits=[];});

  const output={
    type:'prism.founding-access.review.v1',
    scope:report.scope,
    bundleSha256,kernelSha256,
    summary,
    report,
    rejectedFaults:faultRejected,
    limits:report.limits,
  };
  fs.writeFileSync(new URL('../build/founding-access-report.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
  console.log('Founding access review passed: '+summary.freshInitialRole+' -> '+summary.approvedRole+', '+
    summary.r1Version+'/'+summary.r2Version+' governed releases, delegated '+summary.agentRole+' agent compiled '+
    summary.agentContributionBytes+'-byte contribution, '+faultRejected.length+' faults refused.');
}finally{
  agentChild.kill();
  await new Promise(resolve=>{agentPairKey.server.close(resolve);agentPairKey.server.closeAllConnections()});
}

}
