// Signed namespace, local and peer projections against the measured worker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {testAuthorities} from './identity-peers.mjs';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
import {observe} from './slot-peer-browser.mjs';
import {createHash} from 'node:crypto';
const transaction=process.argv.includes('--handoff-transaction');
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
   const raw=readFileSync(transaction?'build/handoff-transaction.json':'build/identity-observations.json');
   assert.equal(createHash('sha256').update(raw).digest('hex'),transaction?'1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1':'99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354');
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
const {audience,route,maxAgeSeconds,observations}=JSON.parse(image.assets[sourcePath].bodyText).runtime.interop;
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
 let change,page;
 const slot={async send(path,init){
  const url=new URL(path,audience);
  const asset=kernel.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(init.method==='GET'&&asset)return new Response(asset.body,{headers:{'content-type':asset.contentType}});
  const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
  if(progress&&url.pathname==='/mcp'&&init.method==='POST')return progress.response(response);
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
  sequence:r=>r.statements.reverse(),
  inactive:r=>r.statements[2].payload[9]='revoked',
  signature:r=>r.statements[2].signature='',
  expired:r=>r.statements[2].payload[11]=r.verifiedAt,
  duration:r=>r.statements[2].payload[11]++,
  reflected:r=>r.peer=r.statements[2].payload[3]='uor://prism/user'
 };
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
 console.log('Chromium refused',Object.keys(cases).length,'receipt substitutions and handled revocation, unavailability and recovery');
}
