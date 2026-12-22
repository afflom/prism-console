// Foundation membership review (PR #14): governed organization/role changes
// across sibling namespaces, a second maintainer session in the hosted console,
// self-promotion refusals, delegated-session revocation and fresh readback of a
// revoked publisher-directory grant. Runs against an isolated fixture ledger.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {
  ORGANIZATION_STEWARD,
  FOUNDING_HUMAN_STEWARD,
  ROLE_RANK,
  sha256Hex,
  keyFingerprint,
  subjectDigest,
  displaySubject,
  assertOrganizations,
  assertRoleBindings,
  redactBindings,
  assertAuthorityMatrix,
  assertRedacted,
} from '../verifier/foundation-membership.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
assert.equal(sha256Hex(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const nativeCompiled=await host.compileKernel(decoded.wasmBytes);
const parsedPortable=host.parseWasmPortable(decoded.wasmBytes);
const makeKernel=(publisherDirectory,portable=false)=>({
  publisherDirectory,
  ...decoded,
  compiled:portable?{parsed:parsedPortable}:nativeCompiled,
  chunkManifest:new Map(),
  trustedKeys:new Set(),
});
const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const makeAgentBearer=(publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};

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
  const rawRpc=(method,params={},headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:requestId++,method,params});
  const mcp=(name,args,headers={})=>rawRpc('tools/call',{name,arguments:args},headers);
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  const tools=async(headers={})=>{
    const reply=await rawRpc('tools/list',{},headers);
    assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
    assert.equal(reply.json?.error,undefined,JSON.stringify(reply.json).slice(0,300));
    return (reply.result?.tools||[]).map(tool=>tool.name);
  };
  return {call,rawRpc,mcp,gql,tools};
};

const makeSigner=(subject,role)=>{
  const pair=crypto.generateKeyPairSync('ed25519');
  const pub=pair.publicKey.export({format:'jwk'}).x;
  const jwk=pair.privateKey.export({format:'jwk'});
  return {
    subject,role,pair,pub,jwk,
    bearer:makeBearer(subject,pub,pair.privateKey),
    cert:{subject,publicKey:{raw:pub},role},
  };
};
const afflom=makeSigner('uor://afflom','maintainer');
const second=makeSigner('uor://second','maintainer');
const member=makeSigner('uor://member','contributor');
const third=makeSigner('uor://third','contributor');
const contributor=makeSigner('uor://contrib','contributor');
const outsider=makeSigner('uor://outsider','contributor');
const allSigners=[afflom,second,member,third,contributor,outsider];
const directory=fixtureDirectory(...allSigners.map(signer=>signer.cert));

async function enroll(transport,signer,handle){
  const prep=await transport.gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
    {h:handle,pk:signer.pub});
  assert.equal(prep.status,200,JSON.stringify(prep.json).slice(0,300));
  const pe=prep.sc?.data?.prepareAccountEnrollmentStatement;
  assert.ok(pe?.paeBase64,'missing enrollment statement for '+handle);
  const envelope={
    payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),signer.pair.privateKey).toString('base64'),
    publicKeyRaw:signer.pub,
  };
  const reply=await transport.gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
  assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc).slice(0,400));
  return reply.sc.data.registerUserAccount;
}

async function updateAccount(transport,signer,args){
  const names=Object.keys(args);
  const variables=Object.fromEntries(names.map(name=>[name,args[name]]));
  const query='query('+names.map(name=>'$'+name+':JSON').join(',')+'){prepareAccountUpdateStatement('+
    names.map(name=>name+':$'+name).join(',')+')}';
  const prepared=await transport.gql(query,variables,{authorization:signer.bearer});
  const pe=prepared.sc?.data?.prepareAccountUpdateStatement;
  assert.ok(pe?.paeBase64,JSON.stringify(prepared.sc).slice(0,400));
  const envelope={
    payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),signer.pair.privateKey).toString('base64'),
    publicKeyRaw:signer.pub,
  };
  const reply=await transport.gql('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:envelope},{authorization:signer.bearer});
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
  assert.equal(testnet.allPassed,true);
  assert.equal(testnet.userAdmissible,true);
  assert.deepEqual(testnet.userContradictions,[]);
  return telemetryOperations(operations,testnet);
};
const prepareStatement=async(transport,actor,operations,summary,expectedRevision)=>{
  const ops=await verifiedOperations(transport,operations);
  const revision=expectedRevision??(await transport.gql('{ workspace { revision } }',{}, {authorization:actor.bearer})).sc.data.workspace.revision;
  const reply=await transport.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:revision,s:summary,o:ops},{authorization:actor.bearer});
  return {reply,ops};
};

async function submitGovernedChange(transport,actor,operations,summary){
  const ws=(await transport.gql('{ workspace { revision } }',{}, {authorization:actor.bearer})).sc.data.workspace;
  const {reply,ops}=await prepareStatement(transport,actor,operations,summary,ws.revision);
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,400));
  const prepared=reply.sc?.data?.prepareGraphDeltaStatement;
  assert.ok(prepared?.paeBase64,JSON.stringify(reply.sc).slice(0,400));
  const statement=JSON.parse(Buffer.from(prepared.payloadBase64,'base64'));
  assert.deepEqual(statement.predicate.operations,ops);
  assert.equal(statement.predicate.expectedRevision,ws.revision);
  const envelope={
    payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
    signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),actor.pair.privateKey).toString('base64'),
    publicKeyRaw:actor.pub,
  };
  const submitted=await transport.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:envelope},{authorization:actor.bearer});
  assert.equal(submitted.status,200,JSON.stringify(submitted.json).slice(0,400));
  const receipt=submitted.sc?.data?.submitGraphDelta;
  assert.equal(receipt?.admitted,true);
  assert.equal(receipt?.status,'ready_to_sign');
  return {prepared,receipt,statement};
}

async function prepareApproval(transport,actor,candidateUuid){
  const prep=await transport.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:actor.bearer});
  assert.equal(prep.status,200,JSON.stringify(prep.json).slice(0,300));
  const approval=prep.sc?.data?.prepareReleaseApprovalStatement;
  assert.ok(approval?.paeBase64);
  const statement=JSON.parse(Buffer.from(approval.payloadBase64,'base64'));
  assert.equal(statement.predicateType,'https://uor.foundation/predicates/release-approval/v1');
  assert.equal(statement.predicate.candidateUuid,candidateUuid);
  return approval;
}
const signStatement=(prepared,actor)=>({
  payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),actor.pair.privateKey).toString('base64'),
  publicKeyRaw:actor.pub,
});
async function submitApproval(transport,actor,candidateUuid){
  const approval=await prepareApproval(transport,actor,candidateUuid);
  const reply=await transport.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
    {p:candidateUuid,d:signStatement(approval,actor)},{authorization:actor.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  const receipt=reply.sc?.data?.submitReleaseSignature;
  assert.equal(receipt?.approved,true);
  assert.equal(receipt?.candidateUuid,candidateUuid);
  assert.equal(receipt?.approverUri,actor.subject);
  assert.equal(receipt?.readyToPromote,true);
  return {approval,receipt};
}
async function promote(transport,actor,candidateUuid){
  const prep=await transport.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:actor.bearer});
  assert.equal(prep.status,200,JSON.stringify(prep.json).slice(0,300));
  const promotion=prep.sc?.data?.preparePromotionStatement;
  assert.ok(promotion?.paeBase64);
  const statement=JSON.parse(Buffer.from(promotion.payloadBase64,'base64'));
  assert.equal(statement.predicateType,'https://uor.foundation/predicates/channel-promotion/v1');
  assert.equal(statement.predicate.candidateUuid,candidateUuid);
  const reply=await transport.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
    {p:candidateUuid,d:signStatement(promotion,actor)},{authorization:actor.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  const receipt=reply.sc?.data?.deployApprovedRelease;
  assert.equal(receipt?.promoted,true);
  assert.equal(receipt?.candidateUuid,undefined);
  assert.equal(receipt?.channel,'stable');
  return {promotion,receipt};
}
const assertApprovalRequired=async(transport,actor,candidateUuid)=>{
  const reply=await transport.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',
    {p:candidateUuid},{authorization:actor.bearer});
  assert.ok(!reply.sc?.data?.preparePromotionStatement?.paeBase64);
  assert.match(JSON.stringify(reply.json??reply.sc),/Approval required/);
  return reply;
};

const readOrganizations=async(transport,bearer)=>{
  const reply=await transport.gql('{ organizations }',{},bearer?{authorization:bearer}:{});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.organizations;
};
const readRoleBindings=async(transport,signer)=>{
  const reply=await transport.gql('{ roleBindings }',{}, {authorization:signer.bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.roleBindings;
};
const readWhoAmI=async(transport,bearer)=>{
  const reply=await transport.gql('{ whoAmI }',{}, {authorization:bearer});
  assert.equal(reply.status,200,JSON.stringify(reply.json).slice(0,300));
  return reply.sc.data.whoAmI;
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

const expectedOrganizationNames={
  'uor://uor.foundation':{name:'UOR Foundation',title:'UOR Foundation'},
  'uor://uor':{name:'UOR',title:'UOR'},
  'uor://prism':{name:'Prism',title:'Prism'},
};
const expectedBindings={
  afflom:[
    {resourceUri:'uor://uor.foundation',role:'steward'},
    {resourceUri:'uor://uor.foundation/prisms/scm',role:'steward'},
  ],
  second:[
    {resourceUri:'uor://uor.foundation',role:'maintainer'},
    {resourceUri:'uor://uor',role:'maintainer'},
    {resourceUri:'uor://prism',role:'maintainer'},
  ],
  member:[{resourceUri:'uor://uor',role:'viewer'}],
  third:[
    {resourceUri:'uor://uor.foundation',role:'contributor'},
    {resourceUri:'uor://prism',role:'operator'},
    {resourceUri:'uor://uor/prisms/patterns',role:'operator'},
    {resourceUri:'uor://prism/prisms/shell',role:'viewer'},
  ],
  contributor:[],
  outsider:[],
};

const mainKernel=makeKernel(directory,false);
const transport=makeTransport(mainKernel);
// Self-enroll the fixture identities in the account ledger before they use
// delegated agent features. Directory certificates are the private authority
// binding for direct maintainer/contributor roles.
for(const [signer,handle] of [
  [afflom,'afflom'],[second,'second'],[member,'member'],[third,'third'],
  [contributor,'contrib'],[outsider,'outsider'],
])await enroll(transport,signer,handle);

const initialWorkspace=await readWorkspace(transport,afflom);
assert.equal(initialWorkspace.version,'1.52.0');
const initialOrganizations=await readOrganizations(transport);
assertOrganizations(initialOrganizations,await readOrganizations(transport,afflom.bearer));

// ---------------------------------------------------------------------------
// Release R1: founding organizational stewardship and sibling role bindings.
// Proposed by uor://afflom, reviewed, approved and promoted by the second
// maintainer through the hosted console (#scm) in Chromium.
// ---------------------------------------------------------------------------
const r1Operations=[
  {op:'upsert_organization',uri:'uor://uor.foundation',name:'UOR Foundation',steward:ORGANIZATION_STEWARD,title:'UOR Foundation'},
  {op:'upsert_organization',uri:'uor://uor',name:'UOR',steward:ORGANIZATION_STEWARD,title:'UOR'},
  {op:'upsert_organization',uri:'uor://prism',name:'Prism',steward:ORGANIZATION_STEWARD,title:'Prism'},
  {op:'upsert_role_binding',subject:'uor://afflom',resourceUri:'uor://uor.foundation',role:'steward'},
  {op:'upsert_role_binding',subject:'uor://afflom',resourceUri:'uor://uor.foundation/prisms/scm',role:'maintainer'},
  {op:'upsert_role_binding',subject:'uor://second',resourceUri:'uor://uor.foundation',role:'maintainer'},
  {op:'upsert_role_binding',subject:'uor://second',resourceUri:'uor://uor',role:'maintainer'},
  {op:'upsert_role_binding',subject:'uor://second',resourceUri:'uor://prism',role:'maintainer'},
  {op:'upsert_role_binding',subject:'uor://member',resourceUri:'uor://uor',role:'operator'},
];
const r1=await submitGovernedChange(transport,afflom,r1Operations,'Founding stewardship and sibling role bindings');
await assertApprovalRequired(transport,second,r1.receipt.candidateUuid);

const browserPath=['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath();
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox']});
let consoleSummary;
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
  },{x:second.jwk.x,d:second.jwk.d,subject:'uor://second'});
  await page.unroute('**/*');
  const consoleEvents=[];
  let approvalReceipt=null,promotionReceipt=null;
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    const manifest=bundle.manifest;
    const dynamic=!['GET','HEAD'].includes(request.method())||
      manifest.dynamicPaths.includes(url.pathname)||
      manifest.dynamicPrefixes.some(prefix=>url.pathname.startsWith(prefix))||
      (manifest.previewParam&&url.searchParams.has(manifest.previewParam));
    if(dynamic){
      const requestInit={method:request.method(),headers:request.headers()};
      const postData=request.postData();
      if(postData!==null)requestInit.body=postData;
      const response=await host.runKernelRequest(mainKernel,null,new Request(url,requestInit),url);
      const text=await response.text();
      if(url.pathname==='/mcp'&&request.method()==='POST'){
        const body=request.postDataJSON();
        const query=body?.params?.arguments?.query||'';
        const receipt=JSON.parse(text)?.result?.structuredContent?.data;
        if(receipt?.submitReleaseSignature)approvalReceipt=receipt.submitReleaseSignature;
        if(receipt?.deployApprovedRelease)promotionReceipt=receipt.deployApprovedRelease;
        const op=/releaseSigningPayloads|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement|deployApprovedRelease/.exec(query)?.[0];
        if(op)consoleEvents.push({op,status:response.status,query});
      }
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:text});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const previewUrl='https://prism.uor.foundation/?candidate='+r1.receipt.candidateUuid+'#scm';
  const previewResponse=await page.goto(previewUrl);
  assert.equal(previewResponse.status(),200);
  const previewHeaders=await previewResponse.allHeaders();
  assert.equal(previewHeaders['x-uor-candidate-revision'],r1.receipt.candidateRevision);
  assert.equal(previewHeaders['cache-control'],'private, no-store');
  await page.waitForFunction(()=>document.querySelector('#noti-custody-text')?.textContent.includes('uor://second'));
  await page.locator('#graph-preview pre').waitFor({state:'visible'});
  const preview=JSON.parse(await page.locator('#graph-preview pre').textContent());
  assert.deepEqual(preview.operations.slice(0,r1Operations.length),r1Operations);
  assert.equal(preview.operations.at(-1).op,'record_otel_signal');
  assert.equal(preview.parent,initialWorkspace.revision);
  assert.equal(preview.releaseKappa,r1.receipt.releaseKappa);
  assert.equal(preview.revision,r1.receipt.candidateRevision);
  await page.waitForFunction(id=>document.getElementById('scm-proposals-list').innerText.includes(id),r1.receipt.candidateUuid);
  const queueBefore=await page.locator('#scm-proposals-list').innerText();
  assert.match(queueBefore,/quorum=0\/1/);
  assert.match(queueBefore,/ops=10/);
  await page.locator('#scm-sign-top-btn').click();
  await page.waitForFunction(()=>document.getElementById('scm-sign-status')?.textContent.includes('Promoted v1.53.0'));
  const signStatus=await page.locator('#scm-sign-status').textContent();
  assert.match(signStatus,/Promoted v1\.53\.0/);
  assert.equal(approvalReceipt?.approved,true);
  assert.equal(approvalReceipt?.approverUri,'uor://second');
  assert.equal(promotionReceipt?.promoted,true);
  assert.equal(promotionReceipt?.targetVersion,'1.53.0');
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
    approvalApproverUri:displaySubject(approvalReceipt.approverUri,[FOUNDING_HUMAN_STEWARD]),
    promotionTargetVersion:promotionReceipt.targetVersion,
    pageErrors,
  };
}finally{
  await browser.close();
}

const afterR1Workspace=await readWorkspace(transport,second);
assert.equal(afterR1Workspace.version,'1.53.0');
assert.notEqual(afterR1Workspace.revision,initialWorkspace.revision);
const publicOrgsR1=await readOrganizations(transport);
const authOrgsR1=await readOrganizations(transport,second.bearer);
assertOrganizations(publicOrgsR1,authOrgsR1,expectedOrganizationNames);
const r1WhoAmI=await readWhoAmI(transport,second.bearer);
assert.equal(r1WhoAmI.isMaintainer,true);
assert.equal(r1WhoAmI.role,'maintainer');
const r1Controls=await readRoleBindings(transport,second);
assert.deepEqual(redactBindings(r1Controls),redactBindings([
  {id:'uor://second@uor://uor.foundation',subject:'uor://second',resourceUri:'uor://uor.foundation',role:'maintainer'},
  {id:'uor://second@uor://uor',subject:'uor://second',resourceUri:'uor://uor',role:'maintainer'},
  {id:'uor://second@uor://prism',subject:'uor://second',resourceUri:'uor://prism',role:'maintainer'},
]));
const proposalsAfterR1=await readProposals(transport,second);
const r1Proposal=proposalsAfterR1.find(row=>row.candidateUuid===r1.receipt.candidateUuid);
assert.equal(r1Proposal.status,'promoted');
assert.equal(r1Proposal.proposerUri,'uor://afflom');
assert.deepEqual(r1Proposal.operations.slice(0,r1Operations.length),r1Operations);

// Contributor/operator/self-promotion boundaries after R1.
const snapshotMember=await readWhoAmI(transport,member.bearer);
assert.equal(snapshotMember.role,'contributor');
assert.equal(snapshotMember.isMaintainer,false);
assertRoleBindings(snapshotMember,await readRoleBindings(transport,member),[
  {resourceUri:'uor://uor',role:'operator'},
]);
const contributorProposal=await prepareStatement(transport,contributor,[
  {op:'upsert_concern',prism:'otel',payload:{id:'contributor-proposal',summary:'Contributor proposal',pattern:'pat.semantic-graph-closure'}},
],'contributor proposal');
assert.equal(contributorProposal.reply.status,200);
assert.ok(contributorProposal.reply.sc?.data?.prepareGraphDeltaStatement?.paeBase64);

const contributorSelfPromotion=await prepareStatement(transport,contributor,[
  {op:'upsert_role_binding',subject:'uor://contrib',resourceUri:'uor://uor.foundation',role:'operator'},
],'contributor self-promotion');
assert.equal(contributorSelfPromotion.reply.status,403);
assert.equal(contributorSelfPromotion.reply.json.error.code,-32003);
assert.equal(contributorSelfPromotion.reply.json.error.message,'RESOURCE_SCOPE_UNAUTHORIZED: uor://uor.foundation');
const memberSelfPromotion=await prepareStatement(transport,member,[
  {op:'upsert_role_binding',subject:'uor://member',resourceUri:'uor://uor',role:'maintainer'},
],'member self-promotion');
assert.equal(memberSelfPromotion.reply.status,403);
assert.equal(memberSelfPromotion.reply.json.error.code,-32003);
assert.equal(memberSelfPromotion.reply.json.error.message,'RESOURCE_SCOPE_UNAUTHORIZED: uor://uor');

// ---------------------------------------------------------------------------
// Release R2: the second maintainer enrolls uor://third as a member across
// sibling namespaces and parts, changes a role on a sibling part, and removes
// uor://member's operator authority through a governed release approved by the
// founding human steward.
// ---------------------------------------------------------------------------
const r2Operations=[
  {op:'upsert_role_binding',subject:'uor://third',resourceUri:'uor://uor.foundation',role:'contributor'},
  {op:'upsert_role_binding',subject:'uor://third',resourceUri:'uor://prism',role:'operator'},
  {op:'upsert_role_binding',subject:'uor://third',resourceUri:'uor://uor/prisms/patterns',role:'operator'},
  {op:'upsert_role_binding',subject:'uor://third',resourceUri:'uor://prism/prisms/shell',role:'viewer'},
  {op:'upsert_role_binding',subject:'uor://member',resourceUri:'uor://uor',role:'viewer'},
  {op:'upsert_role_binding',subject:'uor://afflom',resourceUri:'uor://uor.foundation/prisms/scm',role:'steward'},
];
const r2=await submitGovernedChange(transport,second,r2Operations,'Enroll third member and update sibling roles');
await assertApprovalRequired(transport,second,r2.receipt.candidateUuid);
const approvalRefusals=[];
for(const [label,signer] of [['contributor',contributor],['member',member],['third',third]]){
  const reply=await transport.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
    {p:r2.receipt.candidateUuid},{authorization:signer.bearer});
  assert.equal(reply.status,403);
  assert.equal(reply.json.error.code,-32003);
  assert.equal(reply.json.error.message,'Authority required');
  approvalRefusals.push({identity:subjectDigest(signer.subject),status:reply.status,message:reply.json.error.message});
}
const r2Approval=await submitApproval(transport,afflom,r2.receipt.candidateUuid);
assert.equal(r2Approval.receipt.approverUri,'uor://afflom');
const blockedAfterApproval=await transport.gql('query($p:String!){preparePromotionStatement(proposal:$p)}',
  {p:r2.receipt.candidateUuid},{authorization:afflom.bearer});
assert.equal(blockedAfterApproval.status,200,JSON.stringify(blockedAfterApproval.json).slice(0,300));
assert.ok(blockedAfterApproval.sc?.data?.preparePromotionStatement?.paeBase64);
const r2Promotion=await promote(transport,afflom,r2.receipt.candidateUuid);
assert.equal(r2Promotion.receipt.targetVersion,'1.54.0');

const afterR2Workspace=await readWorkspace(transport,afflom);
assert.equal(afterR2Workspace.version,'1.54.0');
assert.notEqual(afterR2Workspace.revision,afterR1Workspace.revision);
const publicOrgsR2=await readOrganizations(transport);
const authenticatedOrgViews={};
for(const signer of allSigners){
  const rows=await readOrganizations(transport,signer.bearer);
  assertOrganizations(publicOrgsR2,rows,expectedOrganizationNames);
  authenticatedOrgViews[subjectDigest(signer.subject)]=rows.map(row=>({uri:row.uri,steward:row.steward,name:row.name,title:row.title}));
}
const anonymousRoleBindings=await transport.gql('{ roleBindings }');
assert.equal(anonymousRoleBindings.status,401);
assert.equal(anonymousRoleBindings.json.error.code,-32001);

const bindingReadback={};
for(const [key,signer] of [['afflom',afflom],['second',second],['member',member],['third',third],['contributor',contributor],['outsider',outsider]]){
  const identity=await readWhoAmI(transport,signer.bearer);
  const rows=await readRoleBindings(transport,signer);
  const normalized=assertRoleBindings(identity,rows,expectedBindings[key]);
  bindingReadback[key]=redactBindings(normalized);
}
const afterR2Proposals=await readProposals(transport,afflom);
assert.equal(afterR2Proposals.find(row=>row.candidateUuid===r1.receipt.candidateUuid).status,'promoted');
const r2Proposal=afterR2Proposals.find(row=>row.candidateUuid===r2.receipt.candidateUuid);
assert.equal(r2Proposal.status,'promoted');
assert.equal(r2Proposal.proposerUri,'uor://second');
assert.deepEqual(r2Proposal.operations.slice(0,r2Operations.length),r2Operations);

// Portable cold worker reconstructs the same governed records from the same
// fixture ledger.
const portableTransport=makeTransport(makeKernel(directory,true));
const portableWorkspace=await readWorkspace(portableTransport,second);
assert.deepEqual(portableWorkspace,afterR2Workspace);
const portableOrgs=await readOrganizations(portableTransport);
assert.deepEqual(portableOrgs,publicOrgsR2);
const portableOrgsAuth=await readOrganizations(portableTransport,third.bearer);
assert.deepEqual(portableOrgsAuth,publicOrgsR2);
for(const [key,signer,expected] of [
  ['second',second,expectedBindings.second],
  ['third',third,expectedBindings.third],
  ['member',member,expectedBindings.member],
]){
  const identity=await readWhoAmI(portableTransport,signer.bearer);
  const rows=await readRoleBindings(portableTransport,signer);
  assertRoleBindings(identity,rows,expected);
}
const portableProposals=await readProposals(portableTransport,second);
assert.equal(portableProposals.find(row=>row.candidateUuid===r1.receipt.candidateUuid).status,'promoted');
assert.equal(portableProposals.find(row=>row.candidateUuid===r2.receipt.candidateUuid).status,'promoted');

const thirdAfterR2=await readWhoAmI(transport,third.bearer);
assert.equal(thirdAfterR2.role,'contributor');
assert.equal(thirdAfterR2.isMaintainer,false);
const thirdSelfPromotion=await prepareStatement(transport,third,[
  {op:'upsert_role_binding',subject:'uor://third',resourceUri:'uor://prism',role:'maintainer'},
],'third self-promotion');
assert.equal(thirdSelfPromotion.reply.status,403);
assert.equal(thirdSelfPromotion.reply.json.error.code,-32003);
assert.equal(thirdSelfPromotion.reply.json.error.message,'RESOURCE_SCOPE_UNAUTHORIZED: uor://prism');

// A pending governed candidate lets the scoped delegated operator attempt an
// approval without changing the live workspace.
const pendingProbe=await submitGovernedChange(transport,afflom,[
  {op:'upsert_concern',prism:'otel',payload:{id:'operator-approval-probe',summary:'Operator approval probe',pattern:'pat.semantic-graph-closure'}},
],'Pending operator approval probe');
assert.equal(pendingProbe.receipt.status,'ready_to_sign');

// ---------------------------------------------------------------------------
// Distinguishable delegated operator, private-resource isolation and removal
// propagation to the delegated session.
// ---------------------------------------------------------------------------
await updateAccount(transport,member,{profile:{visibility:'private',bio:'fixture member private bio'}});
await updateAccount(transport,outsider,{profile:{visibility:'private',bio:'fixture outsider private bio'}});
const agentPair=crypto.generateKeyPairSync('ed25519');
const agentPub=agentPair.publicKey.export({format:'jwk'}).x;
const agentBearer=makeAgentBearer(agentPub,agentPair.privateKey);
const memberAccount=(await transport.gql('{ userAccount }',{}, {authorization:member.bearer})).sc.data.userAccount.account;
const addedAgent=await updateAccount(transport,member,{agents:[...(memberAccount.agents||[]),{
  agentAlias:'helper',agentPublicKeyRaw:agentPub,role:'operator',revoked:false,addedAt:'2026-01-01T00:00:00.000Z',
}]});
assert.ok(addedAgent.account.agents.some(agent=>agent.agentAlias==='helper'&&agent.role==='operator'&&!agent.revoked));
const agentIdentity=await readWhoAmI(transport,agentBearer);
assert.equal(agentIdentity.authenticated,true);
assert.equal(agentIdentity.uri,'uor://member/agents/helper');
assert.equal(agentIdentity.role,'operator');
assert.equal(agentIdentity.isDelegatedAgent,true);
assert.equal(agentIdentity.isMaintainer,false);
assert.equal(agentIdentity.owner,'uor://member');
assert.deepEqual(agentIdentity.authorizedResources,['uor://member/*']);
const contributorReadMember=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://member/profile'},{authorization:contributor.bearer});
assert.equal(contributorReadMember.status,403);
assert.match(contributorReadMember.json.error.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
const agentReadOwn=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://member/profile'},{authorization:agentBearer});
assert.equal(agentReadOwn.status,200);
assert.equal(agentReadOwn.sc.data.resolveResource.visibility,'private');
const agentReadUnrelated=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://outsider/profile'},{authorization:agentBearer});
assert.equal(agentReadUnrelated.status,403);
assert.equal(agentReadUnrelated.json.error.code,-32003);
assert.match(agentReadUnrelated.json.error.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
const agentPrepare=await (async()=>{
  const ops=await verifiedOperations(transport,[
    {op:'upsert_concern',prism:'otel',payload:{id:'agent-scope-probe',summary:'Agent scope probe',pattern:'pat.semantic-graph-closure'}},
  ]);
  return transport.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:afterR2Workspace.revision,s:'operator agent ordinary proposal',o:ops},{authorization:agentBearer});
})();
assert.equal(agentPrepare.status,200,JSON.stringify(agentPrepare.json).slice(0,400));
assert.ok(agentPrepare.sc?.data?.prepareGraphDeltaStatement?.paeBase64);
const agentApproval=await transport.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
  {p:pendingProbe.receipt.candidateUuid},{authorization:agentBearer});
const agentApprovalPrep=agentApproval.sc?.data?.prepareReleaseApprovalStatement;
assert.ok(agentApprovalPrep?.paeBase64);
const agentApprovalEnvelope={
  payloadType:agentApprovalPrep.payloadType,payloadBase64:agentApprovalPrep.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(agentApprovalPrep.paeBase64,'base64'),agentPair.privateKey).toString('base64'),
  publicKeyRaw:agentPub,
};
const agentApprovalSubmit=await transport.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
  {p:pendingProbe.receipt.candidateUuid,d:agentApprovalEnvelope},{authorization:agentBearer});
assert.equal(agentApprovalSubmit.status,401);
assert.equal(agentApprovalSubmit.json.error.code,-32001);
assert.equal(agentApprovalSubmit.json.error.message,'Unissued or revoked UOR Prism ID');
const agentSelfPromotion=await (async()=>{
  const ops=await verifiedOperations(transport,[
    {op:'upsert_role_binding',subject:agentIdentity.uri,resourceUri:'uor://uor',role:'maintainer'},
  ]);
  return transport.gql('query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
    {r:afterR2Workspace.revision,s:'operator agent self-promotion',o:ops},{authorization:agentBearer});
})();
// A delegated agent cannot sign/submit a privileged role-binding release;
// the role assignment remains a maintainer-approved governed change.
assert.equal(agentSelfPromotion.status,200,JSON.stringify(agentSelfPromotion.json).slice(0,300));
const aspg=agentSelfPromotion.sc?.data?.prepareGraphDeltaStatement;
assert.ok(aspg?.paeBase64);
const asenv={payloadType:aspg.payloadType,payloadBase64:aspg.payloadBase64,
  signatureBase64:crypto.sign(null,Buffer.from(aspg.paeBase64,'base64'),agentPair.privateKey).toString('base64'),publicKeyRaw:agentPub};
const agentSelfSubmit=await transport.gql('mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:asenv},{authorization:agentBearer});
assert.equal(agentSelfSubmit.status,401);
assert.equal(agentSelfSubmit.json.error.code,-32001);
assert.equal(agentSelfSubmit.json.error.message,'Unissued or revoked UOR Prism ID');

const memberLatest=(await transport.gql('{ userAccount }',{}, {authorization:member.bearer})).sc.data.userAccount.account;
const revokedAgent=await updateAccount(transport,member,{
  agents:memberLatest.agents.map(agent=>agent.agentPublicKeyRaw===agentPub?{...agent,revoked:true}:agent),
});
assert.ok(revokedAgent.account.agents.some(agent=>agent.agentPublicKeyRaw===agentPub&&agent.revoked===true));
const agentAfterRevoke=await readWhoAmI(transport,agentBearer);
assert.equal(agentAfterRevoke.authenticated,false);
assert.equal(agentAfterRevoke.role,'anonymous');
const agentUserAgentsAfter=await transport.gql('{ userAgents }',{}, {authorization:agentBearer});
assert.equal(agentUserAgentsAfter.status,401);
const agentOwnAfter=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://member/profile'},{authorization:agentBearer});
assert.equal(agentOwnAfter.status,401);
const memberStillOwn=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://member/profile'},{authorization:member.bearer});
assert.equal(memberStillOwn.status,200);
assert.equal(memberStillOwn.sc.data.resolveResource.visibility,'private');
const memberReadsOutsider=await transport.gql('query($u:String!){resolveResource(uri:$u)}',{u:'uor://outsider/profile'},{authorization:member.bearer});
assert.equal(memberReadsOutsider.status,403);
assert.match(memberReadsOutsider.json.error.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);

// ---------------------------------------------------------------------------
// Fresh readback of revoked publisher-directory grants and the revoked
// delegated session on both cold engines.
// ---------------------------------------------------------------------------
const memberBeforeRevoke=await readWhoAmI(transport,member.bearer);
assert.equal(memberBeforeRevoke.role,'contributor');
const memberPrepareBefore=await prepareStatement(transport,member,[
  {op:'upsert_concern',prism:'otel',payload:{id:'member-prepare-before-revoke',summary:'Member prepare before revoke',pattern:'pat.semantic-graph-closure'}},
],'member prepare before revoke');
assert.equal(memberPrepareBefore.reply.status,200);

const revokedMemberDirectory=fixtureDirectory(
  afflom.cert,second.cert,{...member.cert,revoked:true},third.cert,contributor.cert,outsider.cert,
);
const revokedMemberResults={};
for(const portable of [false,true]){
  const fresh=makeTransport(makeKernel(revokedMemberDirectory,portable));
  const label=portable?'portable':'native';
  const who=await readWhoAmI(fresh,member.bearer);
  assert.equal(who.authenticated,true);
  assert.equal(who.role,'member');
  assert.equal(who.isMaintainer,false);
  assert.equal(who.authorizedResources.length,1);
  const workspaceNow=await readWorkspace(fresh,afflom);
  assert.equal(workspaceNow.version,'1.54.0');
  assert.equal(workspaceNow.revision,afterR2Workspace.revision);
  const publicRows=await readOrganizations(fresh);
  const authRows=await readOrganizations(fresh,afflom.bearer);
  assertOrganizations(publicRows,authRows,expectedOrganizationNames);
  const memberBindings=await readRoleBindings(fresh,member);
  assert.ok(memberBindings.some(row=>row.resourceUri==='uor://uor'&&row.role==='viewer'));
  // Delegated-session revocation is also durable across a cold worker.
  const agentWho=await readWhoAmI(fresh,agentBearer);
  assert.equal(agentWho.authenticated,false);
  const agentDenied=await fresh.gql('{ userAgents }',{}, {authorization:agentBearer});
  assert.equal(agentDenied.status,401);
  revokedMemberResults[label]={
    revokedGrantSubject:subjectDigest('uor://member'),
    resolvedRoleBefore:'contributor',
    resolvedRoleAfter:who.role,
    isMaintainer:who.isMaintainer,
    authenticated:who.authenticated,
    personalScopeAfter:who.authorizedResources.length===1,
    workspaceVersion:workspaceNow.version,
    organizationsAgree:true,
    roleBindingStillRecorded:memberBindings.map(row=>({resourceUri:row.resourceUri,role:row.role})),
    delegatedSessionAfterRevocation:{authenticated:agentWho.authenticated,userAgentsStatus:agentDenied.status},
  };
}
assert.deepEqual(revokedMemberResults.portable,revokedMemberResults.native);

// Revoking a maintainer's directory grant is read back in a fresh cold worker:
// the identity loses maintainer authority, the governed approvals it signed are
// no longer effective, and a new candidate cannot be approved by that identity.
const revokedMaintainerDirectory=fixtureDirectory(
  afflom.cert,{...second.cert,revoked:true},member.cert,third.cert,contributor.cert,outsider.cert,
);
const revokedMaintainerNative=makeTransport(makeKernel(revokedMaintainerDirectory,false));
const revokedMaintainerCandidate=await submitGovernedChange(revokedMaintainerNative,afflom,[
  {op:'upsert_concern',prism:'otel',payload:{id:'revoked-maintainer-probe',summary:'Revoked maintainer approval probe',pattern:'pat.semantic-graph-closure'}},
],'Revoked maintainer approval probe');
assert.equal(revokedMaintainerCandidate.receipt.status,'ready_to_sign');
const revokedMaintainerResults={};
for(const portable of [false,true]){
  const fresh=makeTransport(makeKernel(revokedMaintainerDirectory,portable));
  const label=portable?'portable':'native';
  const who=await readWhoAmI(fresh,second.bearer);
  assert.equal(who.authenticated,true);
  assert.equal(who.role,'member');
  assert.equal(who.isMaintainer,false);
  assert.equal(who.authorizedResources.length,1);
  const workspaceNow=await readWorkspace(fresh,afflom);
  assert.equal(workspaceNow.version,'1.52.0');
  assert.equal(workspaceNow.revision,initialWorkspace.revision);
  const publicRows=await readOrganizations(fresh);
  const authRows=await readOrganizations(fresh,afflom.bearer);
  assertOrganizations(publicRows,authRows);
  assert.equal(publicRows.find(row=>row.uri==='uor://uor.foundation').name,'uor.foundation');
  assert.equal(publicRows.find(row=>row.uri==='uor://uor.foundation').title,undefined);
  const bindings=await readRoleBindings(fresh,second);
  assert.deepEqual(bindings,[]);
  const approvalPrep=await fresh.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',
    {p:revokedMaintainerCandidate.receipt.candidateUuid},{authorization:second.bearer});
  let approvalAttempt;
  if(approvalPrep.sc?.data?.prepareReleaseApprovalStatement?.paeBase64){
    const prep=approvalPrep.sc.data.prepareReleaseApprovalStatement;
    const env={payloadType:prep.payloadType,payloadBase64:prep.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prep.paeBase64,'base64'),second.pair.privateKey).toString('base64'),
      publicKeyRaw:second.pub};
    approvalAttempt=await fresh.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
      {p:revokedMaintainerCandidate.receipt.candidateUuid,d:env},{authorization:second.bearer});
  }else approvalAttempt=approvalPrep;
  assert.equal(approvalAttempt.status,401);
  assert.equal(approvalAttempt.json.error.code,-32001);
  assert.equal(approvalAttempt.json.error.message,'Unissued or revoked UOR Prism ID');
  revokedMaintainerResults[label]={
    revokedGrantSubject:subjectDigest('uor://second'),
    resolvedRoleAfter:who.role,
    isMaintainer:who.isMaintainer,
    authenticated:who.authenticated,
    personalScopeAfter:who.authorizedResources.length===1,
    workspaceVersion:workspaceNow.version,
    organizationRecordRevertedToInitial:publicRows.find(row=>row.uri==='uor://uor.foundation').name,
    roleBindingsVisible:bindings.length,
    approvalAttempt:{status:approvalAttempt.status,message:approvalAttempt.json.error.message},
  };
}
assert.deepEqual(revokedMaintainerResults.portable,revokedMaintainerResults.native);

const authorityMatrix=assertAuthorityMatrix([
  {
    role:'contributor',rank:ROLE_RANK.contributor,
    directoryAuthority:'publisher directory certificate role contributor; no governed role binding',
    canSubmit:true,canApprove:false,canAssignPrivilegedRole:false,privilegedSelfPromotionBlocked:true,
    observed:'ordinary graph proposal prepared (200); approval refused (403 Authority required); self-promotion to operator refused (403 RESOURCE_SCOPE_UNAUTHORIZED); unrelated private profile refused (403)',
  },
  {
    role:'operator',rank:ROLE_RANK.operator,
    directoryAuthority:'delegated account agent role operator scoped to the owner personal namespace',
    canSubmit:true,canApprove:false,canAssignPrivilegedRole:false,privilegedSelfPromotionBlocked:true,
    observed:'delegated agent role operator scoped to owner; ordinary proposal prepared (200); approval signature refused (401 Unissued or revoked UOR Prism ID); privileged self-promotion assignment cannot be submitted (401 Unissued or revoked UOR Prism ID); reads owner private profile (200); unrelated private profile refused (403 UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN); revocation returns anonymous identity and 401 private reads',
  },
  {
    role:'maintainer',rank:ROLE_RANK.maintainer,
    directoryAuthority:'publisher directory certificate role maintainer; governed maintainer bindings across all three sibling namespaces',
    canSubmit:true,canApprove:true,canAssignPrivilegedRole:true,privilegedSelfPromotionBlocked:false,
    observed:'reviews/approves/promotes R1 in hosted console and proposes R2; R1/R2 approvals and promotions succeed; role changes committed through governed releases; no higher role exists for self-promotion',
  },
  {
    role:'steward',rank:ROLE_RANK.steward,
    directoryAuthority:'organization steward uor://uor.foundation with human steward uor://afflom role binding; shares top rank with maintainer in access.roleRank',
    canSubmit:true,canApprove:true,canAssignPrivilegedRole:true,privilegedSelfPromotionBlocked:false,
    organizationSteward:ORGANIZATION_STEWARD,humanSteward:FOUNDING_HUMAN_STEWARD,
    observed:'organization records for uor://uor.foundation, uor://uor and uor://prism name uor://uor.foundation steward; uor://afflom holds steward binding on uor://uor.foundation and its scm part and approves R2',
  },
]);

const report={
  type:'prism.foundation-membership.review.v1',
  bundleSha256:sha256Hex(raw),
  scope:'Isolated fixture publisher directory, fixture Rekor ledger and local Chromium hosted console; not a hosted publisher directory, production release or publisher-signed deployment.',
  identities:{
    organizationSteward:ORGANIZATION_STEWARD,
    foundingHumanSteward:FOUNDING_HUMAN_STEWARD,
    maintainerSessions:[
      {session:'A',subject:'uor://afflom',directoryRole:'maintainer',keyFingerprint:keyFingerprint(afflom.pub),
        proposedRelease:'R1',approvedRelease:'R2'},
      {session:'B',subject:displaySubject('uor://second'),directoryRole:'maintainer',keyFingerprint:keyFingerprint(second.pub),
        approvedRelease:'R1',proposedRelease:'R2'},
    ],
    members:Object.fromEntries([
      ['member',member],['third',third],['contributor',contributor],['outsider',outsider],
    ].map(([key,signer])=>[key,{subject:subjectDigest(signer.subject),keyFingerprint:keyFingerprint(signer.pub),directoryRole:signer.role}])),
  },
  workspaces:{
    initial:initialWorkspace,
    afterR1:afterR1Workspace,
    afterR2:afterR2Workspace,
    portableAfterR2:portableWorkspace,
  },
  governedReleases:{
    R1:{candidateUuid:r1.receipt.candidateUuid,releaseKappa:r1.receipt.releaseKappa,targetVersion:r1.receipt.targetVersion,
      proposedBy:'uor://afflom',operationCount:r1Operations.length,approvedBy:displaySubject('uor://second'),
      status:r1Proposal.status,console:consoleSummary},
    R2:{candidateUuid:r2.receipt.candidateUuid,releaseKappa:r2.receipt.releaseKappa,targetVersion:r2.receipt.targetVersion,
      proposedBy:displaySubject('uor://second'),operationCount:r2Operations.length,approvedBy:'uor://afflom',
      approvalUuid:r2Approval.receipt.approvalUuid,promotionUuid:r2Promotion.receipt.promotionUuid,status:r2Proposal.status},
  },
  organizations:{public:publicOrgsR2.map(row=>({uri:row.uri,name:row.name,title:row.title,steward:row.steward,visibility:row.visibility})),
    publicEqualsAuthenticatedForAllSessions:true,portableMatches:true},
  roleBindingsAfterR2:bindingReadback,
  refusals:{
    contributorSelfPromotion:{status:contributorSelfPromotion.reply.status,message:contributorSelfPromotion.reply.json.error.message},
    memberSelfPromotion:{status:memberSelfPromotion.reply.status,message:memberSelfPromotion.reply.json.error.message},
    thirdSelfPromotion:{status:thirdSelfPromotion.reply.status,message:thirdSelfPromotion.reply.json.error.message},
    nonMaintainerApprovals:approvalRefusals,
    operatorWorkspaceApproval:{prepareStatus:agentApproval.status,submitStatus:agentApprovalSubmit.status,submitMessage:agentApprovalSubmit.json.error.message},
    operatorSelfPromotion:{prepareStatus:agentSelfPromotion.status,submitStatus:agentSelfSubmit.status,message:agentSelfSubmit.json.error.message},
    promotionBeforeApproval:{required:'Approval required'},
  },
  delegatedSession:{
    agentSubject:displaySubject(agentIdentity.uri),
    agentKeyFingerprint:keyFingerprint(agentPub),
    role:agentIdentity.role,
    delegated:agentIdentity.isDelegatedAgent,
    ownerPrivateStatus:agentReadOwn.status,
    unrelatedPrivateStatus:agentReadUnrelated.status,
    contributorReadMemberPrivateStatus:contributorReadMember.status,
    afterRevocation:{
      authenticated:agentAfterRevoke.authenticated,
      role:agentAfterRevoke.role,
      privateReadStatus:agentOwnAfter.status,
      userAgentsStatus:agentUserAgentsAfter.status,
      ownerStillReadsOwnStatus:memberStillOwn.status,
      unrelatedStillWithheldStatus:memberReadsOutsider.status,
    },
  },
  revokedDirectoryGrants:{member:revokedMemberResults,maintainer:revokedMaintainerResults},
  authorityMatrix,
  limits:[
    'Publisher directory certificates and Rekor ledger are local fixtures; the account ledger and hosted console are isolated test state.',
    'The hosted console was exercised in local Chromium through bundle route interception, not on the public deployment.',
    'Role changes are governed upserts. Authority removal is exercised by a governed operator-to-viewer demotion, publisher-directory grant revocation and delegated-agent revocation; the model operation vocabulary retains the viewer binding record rather than deleting it.',
    'access.roleRank gives steward and maintainer the same top rank (4); their responsibilities are distinguished by organization steward/human steward records versus maintainer certificates and release approval.',
  ],
};
const text=JSON.stringify(report,null,2)+'\n';
assertRedacted(text);
fs.writeFileSync(new URL('../build/foundation-membership-report.json',import.meta.url),text);
console.log('Foundation membership review passed: two governed releases, hosted console approval, sibling namespace roles, refusals, delegated revocation and cold revoked-grant readback.');
