// Signed namespace, local and peer projections against the measured worker.
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
import {observe} from './slot-peer-browser.mjs';
import {createHash} from 'node:crypto';
const combined=process.argv.includes('--directory-transaction');
const transaction=combined||process.argv.includes('--handoff-transaction');
assert.ok(!combined||!process.argv.includes('--handoff-transaction'));
const observationsModel=transaction||process.argv.includes('--identity-observations');
assert.ok(!transaction||!process.argv.includes('--identity-observations'));
const address=process.argv.includes('--peer-address');
const shared=process.argv.includes('--peer-rules');
const edited=process.argv.includes('--edited');
const isolated=process.argv.indexOf('--isolated');
const progress=process.argv.includes('--progress')?(await import('./progress-browser.mjs')).progressProbe():null;
assert.ok([observationsModel,address,shared||edited,isolated!==-1,progress].filter(Boolean).length<=1);
function standardImage(){
 if(observationsModel){
   const raw=readFileSync(combined?'build/directory-transaction.json':transaction?'build/handoff-transaction.json':'build/identity-observations.json');
   assert.equal(createHash('sha256').update(raw).digest('hex'),combined?'36d258102b6cb78fac81789c71d91123a20e347165e0b262fd0b9528622da9de':transaction?'1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354');
   return JSON.parse(raw);
 }
 if(address){
   const raw=readFileSync('build/peer-address.json');
   assert.equal(createHash('sha256').update(raw).digest('hex'),'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65');
   return JSON.parse(raw);
 }
 if(shared){
   const raw=readFileSync(edited?'build/peer-rules-edited.json':'build/peer-rules.json');
   assert.equal(createHash('sha256').update(raw).digest('hex'),edited?'d114e694c3ab7218b310921caf3d6e196382dad5fc99f1b09c7af1cf5c64b821':'d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb');
   return JSON.parse(raw);
 }
 if(progress){
   const raw=readFileSync('build/progress-browser.json');
   assert.equal(createHash('sha256').update(raw).digest('hex'),'70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266');
   return JSON.parse(raw);
 }
 const raw=readFileSync(edited?'build/identity-browser-edited.json':'build/identity-browser.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),edited?'51a392e35584b2e0ba03c81766ea4a8cc902026c143263b912a543637ef259c4':'398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449');
 return JSON.parse(raw);
}
const workspace=isolated===-1?null:await import('./isolated-identity.mjs');
const image=workspace?workspace.isolatedIdentity(process.argv[isolated+1]):standardImage();
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'test');
const {audience,route,maxAgeSeconds,observations,decisions,holderQuery,accountQuery,resourceQuery,namespace,local,profileView}=JSON.parse(image.assets[sourcePath].bodyText).runtime.interop;
kernel.publisherDirectory=fixtureDirectory();
kernel.compiled=await host.compileKernel(kernel.wasmBytes);
if(workspace)await workspace.withLedger(kernel,exercise);
else await exercise();

async function exercise(){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const key=publicKey.export({format:'jwk'}).x,subject='uor://fixture-holder';
 function send(path,data,headers={}){
  const url=new URL(path,audience);
  return host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)}),url);
 }
 async function ask(query,variables){
  const r=await send('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}});
  const {data,errors}=(await r.json()).result.structuredContent;
  assert.ok(!errors,JSON.stringify(errors));
  return data;
 }
 const {prepareAccountEnrollmentStatement:p}=await ask('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:'fixture-holder',pk:key});
 const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
  signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),privateKey).toString('base64')};
 const {registerUserAccount}=await ask('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
 assert.equal(registerUserAccount.enrolled,true);
 assert.equal(maxAgeSeconds,edited?15:30);
 const {binding,calls}=testAuthorities({subject,key,lifetime:maxAgeSeconds});
 kernel.identityPeer=binding;
 let change,page,observation,requests=0;
 const slot={async send(path,init){
  const url=new URL(path,audience);
  const asset=kernel.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(init.method==='GET'&&asset)return new Response(asset.body,{headers:{'content-type':asset.contentType}});
  if(url.pathname===route)requests++;
  const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
  if(progress&&url.pathname==='/mcp'&&init.method==='POST')return progress.response(response);
  // Alter one real observation as delivered to the browser, never the ledger.
  if(observation&&url.pathname==='/mcp'&&init.method==='POST'){
   const {name,arguments:args}=JSON.parse(init.body).params??{};
   if(name==='execute_graphql'&&args?.query===observation.query&&args.variables?.u===observation.uri){
    const body=await response.json();
    observation.apply(body.result.structuredContent.data);
    observation.count++;
    return Response.json(body,{status:response.status});
   }
  }
  if(url.pathname!==route||!change)return response;
  assert.ok(response.ok);
  const result=await response.json();
  change(result);
  return Response.json(result);
 }};
 const cases={
  nonce:r=>r.nonce='other',
  principal:r=>r.principal='0'.repeat(64),
  revision:r=>r.revision='0'.repeat(64),
  future:r=>r.verifiedAt+=120,
  partial:r=>r.statements.pop(),
  challenge:r=>r.statements[3].payload[6]='other',
  namespace:r=>r.statements[0].payload[2]=r.peer,
  audience:r=>r.statements[1].payload[1]='https://other.example',
  local:r=>r.statements[1].payload[3]=r.peer,
  revisionChange:r=>r.statements[3].payload[8]='0'.repeat(64),
  statementType:r=>r.statements[1].payload[0]='invalid',
  step:r=>r.statements[1].payload[4]='1',
  statementNonce:r=>r.statements[2].payload[5]='other',
  statementPrincipal:r=>r.statements[2].payload[7]='0'.repeat(64),
  notYetValid:r=>r.statements[2].payload[10]=r.verifiedAt+1,
  sequence:r=>r.statements.reverse(),
  inactive:r=>r.statements[2].payload[9]='revoked',
  signature:r=>r.statements[2].signature='',
  expired:r=>r.statements[2].payload[11]=r.verifiedAt,
  duration:r=>r.statements[2].payload[11]++,
  reflected:r=>r.peer=r.statements[2].payload[3]='uor://prism/user'
 };
 const profile=subject+'/'+profileView;
 const localCases=decisions?[
  ['unauthenticated',holderQuery,undefined,d=>d.whoAmI.authenticated=false,'incomplete'],
  ['untyped authority',holderQuery,undefined,d=>d.whoAmI.authenticated='true','incomplete'],
  ['account key',accountQuery,undefined,d=>d.userAccount.account.publicKeyRaw='other','failed'],
  ['account subject',accountQuery,undefined,d=>d.userAccount.account.subject='uor://other','failed'],
  ['account revoked',accountQuery,undefined,d=>d.userAccount.account.revoked=true,'failed'],
  ['profile key',resourceQuery,profile,d=>d.resolveResource.publicKeyRaw='other','failed'],
  ['profile subject',resourceQuery,profile,d=>d.resolveResource.subject='uor://other','failed'],
  ['profile uri',resourceQuery,profile,d=>d.resolveResource.uri=local,'failed'],
  ['profile revoked',resourceQuery,profile,d=>d.resolveResource.revoked=true,'failed'],
  ['namespace',resourceQuery,namespace,d=>d.resolveResource.inSpec=false,'incomplete'],
  ['local digest',resourceQuery,local,d=>d.resolveResource.kappa='invalid','incomplete'],
  ['scalar views with matching digest',resourceQuery,local,d=>{
   d.resolveResource.intentContract.views=profileView;
   const {kappa,...contract}=d.resolveResource;
   d.resolveResource.kappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(contract)))).toString('hex');
  },'incomplete']
 ]:[];
 const recorder={
  async attachPage(p,origin){
    if(isolated!==-1)assert.equal(origin,audience);
    page=p;page.setDefaultTimeout(15000);
  },
  async flush(){
    assert.deepEqual(calls,observations);
    async function check(name,expected){
      await page.locator('#prof-interop-out').evaluate(n=>n.textContent='');
      await page.locator('#prof-interop-btn').click();
      await page.waitForFunction(()=>document.getElementById('prof-interop-out').textContent.includes('samePrincipalInvariant'));
      const result=JSON.parse(await page.locator('#prof-interop-out').textContent());
      assert.equal(result.verdict,expected,name);
      assert.equal(result.samePrincipalInvariant,expected==='verified',name);
      if(expected!=='verified')assert.equal(result.signedPeer,null,name);
    }
    if(decisions){
      const before=requests;
      for(const [name,query,uri,apply,expected] of localCases){
        observation={query,uri,apply,count:0};
        await check(name,expected);
        assert.equal(observation.count,1,name);
        assert.equal(requests,before,name);
        observation=null;
      }
      await check('valid after local changes','verified');
      assert.equal(requests,before+1);
    }
    for(const [name,mutate] of Object.entries(cases)){
      change=mutate;
      await check(name,'failed');
    }
    change=null;
    for(const [fault,status] of [['revoked-2','failed'],['unavailable','incomplete'],[null,'verified']]){
      binding.fault=fault;
      await check(fault,status);
    }
    if(progress)await progress.check(page);
  }
 };
 await observe(slot,{}, {privateKey,publicKey},subject,recorder);
 console.log('Chromium suppressed peer requests for',localCases.length,'local changes, refused',Object.keys(cases).length,'receipt substitutions and handled revocation, unavailability and recovery');
}
