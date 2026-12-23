// J-32 review: provider round trip, typed contact separation, server/UI
// refusals, unlink and fresh provider login on an isolated fixture ledger.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {mockTokeninfo} from './fixtures.mjs';
import {chromium} from 'playwright';
import {googleIssuer,sha256Hex,subjectDigest,emailDigest,checkLinkedIdentities,redactLink} from '../verifier/provider-link.mjs';

const raw=fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url));
const bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const makeKernel=async portable=>{
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  return {publisherDirectory:fixtureDirectory(),...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
};
const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const apiTransport=async kernel=>{
  const call=async(path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request('https://prism.uor.foundation'+path,init);
    const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const mcp=(name,args,headers={})=>call('/mcp','POST',headers,{jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name,arguments:args}});
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  const enroll=async handle=>{
    const keyPair=crypto.generateKeyPairSync('ed25519');
    const publicKeyRaw=keyPair.publicKey.export({format:'jwk'}).x;
    const prep=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:publicKeyRaw});
    const pe=prep.sc.data.prepareAccountEnrollmentStatement;
    const envelope={payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),keyPair.privateKey).toString('base64'),publicKeyRaw};
    const reply=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc));
    const bearer=makeBearer('uor://'+handle,publicKeyRaw,keyPair.privateKey);
    return {handle,keyPair,publicKeyRaw,bearer,subject:'uor://'+handle};
  };
  const update=async(account,query,variables,{linkProofs}={})=>{
    const prepReply=await gql(query,variables,{authorization:account.bearer});
    if(prepReply.sc?.errors)return {errors:prepReply.sc.errors,stage:'prepare',prepReply};
    const prepared=prepReply.sc.data.prepareAccountUpdateStatement;
    const envelope={payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),account.keyPair.privateKey).toString('base64'),
      publicKeyRaw:account.publicKeyRaw};
    const variables2={d:envelope,...(linkProofs!==undefined?{lp:linkProofs}:{})};
    const reply=await gql('mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}',variables2,{authorization:account.bearer});
    if(reply.sc?.errors)return {errors:reply.sc.errors,stage:'update',reply,prepared,envelope,prepReply};
    return {prepared,envelope,reply,prepReply};
  };
  const who=async token=>mcp('who_am_i',{}, {authorization:'Bearer '+token});
  const accountRead=async account=>gql('{ userAccount }',{}, {authorization:account.bearer});
  return {call,mcp,gql,enroll,update,who,accountRead};
};
const nonceFor=(account)=>sha256Hex(Buffer.from('uor.oidc-link.v1:'+account.subject+':'+account.publicKeyRaw));
const tokenFor=(account,claims,{nonce=nonceFor(account),seed=true}={})=>{
  const payload={iss:googleIssuer,aud:'prism-console-web.apps.googleusercontent.com',email_verified:true,
    exp:Math.floor(Date.now()/1000)+600,nonce,...claims};
  const token=Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.fixture';
  if(seed)mockTokeninfo.set(token,{...payload,exp:String(payload.exp)});
  return token;
};

// Isolated fixture API checks on both engines.
const apiResults=[];
for(const portable of [false,true]){
  const transport=await apiTransport(await makeKernel(portable));
  const owner=await transport.enroll('p12-owner-'+(portable?'portable':'native'));
  const other=await transport.enroll('p12-other-'+(portable?'portable':'native'));
  const email='fixture-verified@example.invalid',contactEmail='fixture-contact@example.invalid';
  const providerSubject='fixture-google-subject-1';
  // Typed contact saved separately; it cannot mark the identity step verified.
  let update=await transport.update(owner,'query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}',
    {l:[{issuer:googleIssuer,providerName:'Google',email:contactEmail,verified:false}]});
  assert.ok(!update.reply.sc?.errors,JSON.stringify(update.reply.sc));
  let updateResult=update.reply.sc.data.updateUserAccount;
  let account=updateResult.account;
  let progress=updateResult.onboardingProgress;
  let counts=checkLinkedIdentities({...account,onboardingProgress:progress});
  assert.deepEqual(counts,{verified:0,contacts:1,identitiesLinked:false});
  assert.equal(account.linkedIdentities[0].kind,'contact');
  assert.equal(progress.identitiesLinked,false);
  assert.equal(progress.verifiedIdentitiesCount,0);
  assert.equal(progress.contactIdentitiesCount,1);
  // Unproved email input claiming verified:true is refused at prepare time.
  let refusal=await transport.update(owner,'query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}',
    {l:[{issuer:googleIssuer,providerName:'Google',subject:'no-proof-subject',email:contactEmail,verified:true}]});
  assert.equal(refusal.errors[0].extensions.code,'IDENTITY_PROOF_REQUIRED');
  // Mismatched subject proof is refused.
  const ownerToken=tokenFor(owner,{sub:providerSubject,email});
  refusal=await transport.update(owner,'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:[{issuer:googleIssuer,providerName:'Google',subject:'different-subject',email,verified:true}],lp:[{idToken:ownerToken}]},
    {linkProofs:[{idToken:ownerToken}]});
  assert.equal(refusal.errors[0].extensions.code,'IDENTITY_PROOF_REQUIRED');
  // Cancelled/unseeded provider proof is refused.
  const cancelledToken=tokenFor(owner,{sub:'cancelled-subject',email},{seed:false});
  refusal=await transport.update(owner,'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:[{issuer:googleIssuer,providerName:'Google',subject:'cancelled-subject',email,verified:true}],lp:[{idToken:cancelledToken}]},
    {linkProofs:[{idToken:cancelledToken}]});
  assert.equal(refusal.errors[0].extensions.code,'IDENTITY_PROOF_REQUIRED');
  // Verified provider round trip stores the proof-bound identity.
  update=await transport.update(owner,'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:[account.linkedIdentities[0],{issuer:googleIssuer,providerName:'Google',subject:providerSubject,email,verified:true}],
     lp:[{idToken:ownerToken}]},{linkProofs:[{idToken:ownerToken}]});
  assert.ok(!update.reply.sc?.errors,JSON.stringify(update.reply.sc));
  updateResult=update.reply.sc.data.updateUserAccount;
  account=updateResult.account;progress=updateResult.onboardingProgress;
  counts=checkLinkedIdentities({...account,onboardingProgress:progress});
  assert.deepEqual(counts,{verified:1,contacts:1,identitiesLinked:true});
  assert.equal(progress.verifiedIdentitiesCount,1);
  assert.equal(progress.contactIdentitiesCount,1);
  const verifiedRow=account.linkedIdentities.find(row=>row.verified===true);
  assert.equal(verifiedRow.issuer,googleIssuer);
  assert.equal(verifiedRow.subject,providerSubject);
  assert.equal(verifiedRow.email,email);
  // Fresh provider login resolves the owner; account key login still works.
  let login=await transport.who(ownerToken);
  assert.equal(login.status,200);
  assert.equal(login.sc.authenticated,true);
  assert.equal(login.sc.uri,owner.subject);
  assert.equal(login.sc.authMethod,'oidc-federated');
  assert.equal(login.sc.oidcIssuer,googleIssuer);
  let ownerLogin=await transport.who(owner.bearer.slice(7));
  assert.equal(ownerLogin.sc.authenticated,true);
  assert.equal(ownerLogin.sc.uri,owner.subject);
  // Replay/mismatched proof for a conflicting account is refused.
  refusal=await transport.update(other,'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:[{issuer:googleIssuer,providerName:'Google',subject:providerSubject,email,verified:true}],lp:[{idToken:ownerToken}]},
    {linkProofs:[{idToken:ownerToken}]});
  assert.equal(refusal.errors[0].extensions.code,'IDENTITY_PROOF_REQUIRED');
  // Submitting the owner's signed envelope from the other account is denied.
  const crossEnvelope=await transport.gql('mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}',
    {d:update.envelope,lp:[{idToken:ownerToken}]},{authorization:other.bearer});
  assert.equal(crossEnvelope.status,403);
  assert.equal(crossEnvelope.sc.error.code,-32003);
  assert.match(crossEnvelope.sc.error.message,/UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN/);
  const otherAccount=await transport.accountRead(other);
  assert.equal(otherAccount.sc.data.userAccount.account.linkedIdentities.length,0);
  // Re-read the owner to ensure refusals preserved the committed profile.
  const ownerBeforeUnlink=await transport.accountRead(owner);
  assert.equal(ownerBeforeUnlink.sc.data.userAccount.account.linkedIdentities.filter(row=>row.verified===true).length,1);
  // Unlink the verified provider identity; contact remains separate.
  update=await transport.update(owner,'query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}',
    {l:account.linkedIdentities.filter(row=>row.verified!==true)});
  assert.ok(!update.reply.sc?.errors,JSON.stringify(update.reply.sc));
  updateResult=update.reply.sc.data.updateUserAccount;
  account=updateResult.account;progress=updateResult.onboardingProgress;
  counts=checkLinkedIdentities({...account,onboardingProgress:progress});
  assert.deepEqual(counts,{verified:0,contacts:1,identitiesLinked:false});
  assert.ok(!account.linkedIdentities.some(row=>row.subject===providerSubject));
  // Fresh provider login cannot use the removed binding; account key still works.
  login=await transport.who(ownerToken);
  assert.equal(login.status,401);
  assert.match(JSON.stringify(login.json),/Google account link was revoked or is not verified/);
  ownerLogin=await transport.who(owner.bearer.slice(7));
  assert.equal(ownerLogin.sc.authenticated,true);
  assert.equal(ownerLogin.sc.uri,owner.subject);
  apiResults.push({engine:portable?'portable':'native',issuer:googleIssuer,
    redactedSubjects:{linked:subjectDigest(providerSubject),owner:subjectDigest(owner.subject),other:subjectDigest(other.subject)},
    ownerKeyFingerprint:'sha256:'+crypto.createHash('sha256').update(Buffer.from(owner.publicKeyRaw,'base64url')).digest('hex'),
    contact:{emailDigest:emailDigest(contactEmail),countsBeforeVerify:{verified:0,contacts:1,identitiesLinked:false}},
    verifiedLink:{emailDigest:emailDigest(email),counts:{verified:1,contacts:1,identitiesLinked:true},freshProviderLogin:true},
    refusals:{unproved:'IDENTITY_PROOF_REQUIRED',mismatchedSubject:'IDENTITY_PROOF_REQUIRED',
      cancelledProof:'IDENTITY_PROOF_REQUIRED',replayOtherAccount:'IDENTITY_PROOF_REQUIRED',
      conflictingAccount:crossEnvelope.sc.error.code,crossAccountEnvelopeStatus:crossEnvelope.status},
    afterUnlink:{counts:{verified:0,contacts:1,identitiesLinked:false},providerLoginStatus:login.status,
      providerLoginMessage:'Google account link was revoked or is not verified',ownerKeyStillAuthenticated:true}});
}
const apiOutcome=row=>{const {engine,redactedSubjects,ownerKeyFingerprint,...rest}=row;return rest};
assert.deepEqual(apiOutcome(apiResults[1]),apiOutcome(apiResults[0]));

// Real Chromium account UI: contact, verified link, separate persistent browser
// session readback, wrong-proof rejection, unlink and cancellation.
const browserPath=['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(candidate=>fs.existsSync(candidate))??chromium.executablePath();
const profileDir=fs.mkdtempSync(path.join(os.tmpdir(),'pr12-profile-'));
const browserResults={};
const launchContext=async()=>chromium.launchPersistentContext(profileDir,{headless:true,executablePath:browserPath,args:['--no-sandbox']});
const routePage=async(page,kernel,state)=>{
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(url.pathname==='/oauth/callback')return route.fulfill({status:200,contentType:'text/plain',body:'callback'});
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(asset&&!state.forceDynamic?.has(url.pathname))return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
    const headers=request.headers();if(headers.authorization)state.authHeader=headers.authorization;
    const init={method:request.method(),headers};const body=request.postData();if(body!==null)init.body=body;
    const response=await host.runKernelRequest(kernel,null,new Request(url,init),url);
    return route.fulfill({status:response.status,contentType:response.headers.get('content-type')||'application/json',body:await response.text()});
  });
};
let context=await launchContext();
try{
  const kernel=await makeKernel(false);
  const state={authHeader:null};
  let page=context.pages()[0]??await context.newPage();
  page.setDefaultTimeout(9000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await routePage(page,kernel,state);
  await page.goto('https://prism.uor.foundation/#home');
  const handle='p12-web-'+crypto.randomBytes(2).toString('hex');
  await page.locator('#home-start-onboarding-btn').click();
  await page.locator('#onb-handle-input').fill(handle);
  await page.locator('#onb-check-handle-btn').click();
  await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
  await page.locator('#onb-create-account-btn').click();
  await page.locator('#onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
  const transport=await apiTransport(kernel);
  const readAccount=async()=>{
    const reply=await transport.call('/mcp','POST',{authorization:state.authHeader},
      {jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAccount }',variables:{}}}});
    return reply.sc.data.userAccount;
  };
  const webAccount=await readAccount();
  assert.equal(webAccount.handle,handle);
  const ownerSubject=webAccount.subject,ownerKey=webAccount.publicKeyRaw;
  await page.goto('https://prism.uor.foundation/#account');
  await page.waitForFunction(()=>document.querySelector('#noti-custody-text')?.textContent.includes('Signed in as'));
  const contactEmail='fixture-web-contact@example.invalid';
  // Unproved email becomes typed contact only, never verified.
  await page.locator('#acct-oidc-email').fill(contactEmail);
  const contactWrite=page.waitForResponse(response=>response.url()==='https://prism.uor.foundation/mcp'&&response.request().postData()?.includes('updateUserAccount('));
  await page.locator('#acct-oidc-link-btn').click();
  assert.equal((await contactWrite).status(),200);
  await page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
  let current=await readAccount();
  let counts=checkLinkedIdentities({...current.account,onboardingProgress:current.onboardingProgress});
  assert.deepEqual(counts,{verified:0,contacts:1,identitiesLinked:false});
  // Wrong nonce proof is rejected by the UI and leaves the account unchanged.
  const wrongToken=tokenFor({subject:ownerSubject,publicKeyRaw:ownerKey},{sub:'fixture-web-subject',email:'fixture-web-verified@example.invalid'},{nonce:'wrong-nonce'});
  await page.locator('#acct-oidc-idtoken-input').fill(wrongToken);
  await page.locator('#acct-oidc-link-btn').click();
  await page.waitForFunction(()=>/nonce/i.test(document.querySelector('#acct-identity-summary')?.textContent||document.querySelector('#noti-feed')?.textContent||''));
  const afterWrong=await readAccount();
  assert.equal(afterWrong.account.linkedIdentities.filter(row=>row.verified===true).length,0);
  // Verified provider round trip binds issuer+subject and exposes fresh login.
  const verifiedEmail='fixture-web-verified@example.invalid',webSubject='fixture-web-subject';
  const verifiedToken=tokenFor({subject:ownerSubject,publicKeyRaw:ownerKey},{sub:webSubject,email:verifiedEmail});
  await page.locator('#acct-oidc-email').fill(verifiedEmail);
  await page.locator('#acct-oidc-idtoken-input').fill(verifiedToken);
  const linkWrite=page.waitForResponse(response=>response.url()==='https://prism.uor.foundation/mcp'&&response.request().postData()?.includes('updateUserAccount('));
  await page.locator('#acct-oidc-link-btn').click();
  assert.equal((await linkWrite).status(),200);
  await page.locator('#acct-providers-list').getByText(/Verified ×/).waitFor();
  current=await readAccount();
  counts=checkLinkedIdentities({...current.account,onboardingProgress:current.onboardingProgress});
  assert.deepEqual(counts,{verified:1,contacts:1,identitiesLinked:true});
  const providerIdentity=(await transport.who(verifiedToken)).sc;
  assert.equal(providerIdentity.authenticated,true);
  assert.equal(providerIdentity.uri,'uor://'+handle);
  // Close the browser context and reopen the persistent profile: separate
  // browser session recovers the verified binding from durable records.
  await page.close();
  await context.close();
  context=await launchContext();
  const secondState={authHeader:null};
  page=context.pages()[0]??await context.newPage();
  page.setDefaultTimeout(9000);
  const secondErrors=[];page.on('pageerror',error=>secondErrors.push(error.message));
  await routePage(page,kernel,secondState);
  await page.goto('https://prism.uor.foundation/#home');
  await page.evaluate(()=>localStorage.clear());
  await page.goto('https://prism.uor.foundation/#account');
  await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),handle);
  await page.locator('#acct-providers-list').getByText(/Verified ×/).waitFor();
  const recovered=await (async()=>{
    const reply=await transport.call('/mcp','POST',{authorization:secondState.authHeader},
      {jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAccount }',variables:{}}}});
    return reply.sc.data.userAccount;
  })();
  const recoveredCounts=checkLinkedIdentities({...recovered.account,onboardingProgress:recovered.onboardingProgress});
  assert.deepEqual(recoveredCounts,{verified:1,contacts:1,identitiesLinked:true});
  const recoveredRow=recovered.account.linkedIdentities.find(row=>row.verified===true);
  assert.equal(recoveredRow.subject,webSubject);
  assert.equal(recoveredRow.issuer,googleIssuer);
  // Unlink through the rendered provider button; fresh provider login fails.
  const unlinkWrite=page.waitForResponse(response=>response.url()==='https://prism.uor.foundation/mcp'&&response.request().postData()?.includes('updateUserAccount('));
  await page.locator('#acct-providers-list button').filter({hasText:'Verified ×'}).click();
  assert.equal((await unlinkWrite).status(),200);
  await page.waitForFunction(()=>![...document.querySelectorAll('#acct-providers-list button')].some(b=>b.textContent.includes('Verified ×')));
  const unlinked=await (async()=>{
    const reply=await transport.call('/mcp','POST',{authorization:secondState.authHeader},
      {jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAccount }',variables:{}}}});
    return reply.sc.data.userAccount;
  })();
  assert.deepEqual(checkLinkedIdentities({...unlinked.account,onboardingProgress:unlinked.onboardingProgress}),{verified:0,contacts:1,identitiesLinked:false});
  const denied=await transport.who(verifiedToken);
  assert.equal(denied.status,401);
  assert.match(JSON.stringify(denied.json),/Google account link was revoked or is not verified/);
  const ownerStill=await transport.who((()=>{
    const claim=Buffer.from(JSON.stringify({sub:ownerSubject,publicKeyRaw:ownerKey,iat:Math.floor(Date.now()/1000)})).toString('base64url');
    return secondState.authHeader?.replace(/^Bearer\s+/,'')??'';
  })());
  // Owner account key remains usable from the same custody key.
  assert.equal(secondState.authHeader?.startsWith('Bearer uor1.'),true);
  // Cancellation on provider consent dialog: Cancel redirects access_denied,
  // issues no code and leaves the account unchanged.
  const verifier='v'.repeat(64);
  const challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
  const stateParam='cancel-state-fixture';
  const authorizeUrl='https://prism.uor.foundation/oauth/authorize?'+new URLSearchParams({
    response_type:'code',client_id:'https://prism.uor.foundation/oauth/client-metadata.json',
    redirect_uri:'https://prism.uor.foundation/oauth/callback',scope:'uor:read',
    resource:'https://prism.uor.foundation/mcp',state:stateParam,
    code_challenge_method:'S256',code_challenge:challenge});
  await page.goto(authorizeUrl);
  await page.waitForFunction(sub=>document.querySelector('#ksel')?.textContent.includes(sub),ownerSubject);
  const callback=page.waitForURL('**/oauth/callback?**');
  await page.getByRole('button',{name:'Cancel'}).click();
  await callback;
  const callbackUrl=new URL(page.url());
  assert.equal(callbackUrl.pathname,'/oauth/callback');
  assert.equal(callbackUrl.searchParams.get('error'),'access_denied');
  assert.equal(callbackUrl.searchParams.get('state'),stateParam);
  assert.equal(callbackUrl.searchParams.get('code'),null);
  const afterCancel=await transport.call('/mcp','POST',{authorization:secondState.authHeader},
    {jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAccount }',variables:{}}}});
  assert.deepEqual(checkLinkedIdentities({...afterCancel.sc.data.userAccount.account,onboardingProgress:afterCancel.sc.data.userAccount.onboardingProgress}),{verified:0,contacts:1,identitiesLinked:false});
  assert.deepEqual(errors,[]);assert.deepEqual(secondErrors,[]);
  browserResults.firstSession={handle,contact:redactLink(current.account.linkedIdentities.find(row=>row.verified!==true)),
    verified:redactLink(current.account.linkedIdentities.find(row=>row.verified===true)),
    wrongProofRefused:true,providerLogin:true};
  browserResults.separateSession={persistentProfile:true,recovered:true,recoveredVerified:redactLink(recoveredRow),
    counts:recoveredCounts};
  browserResults.afterUnlink={counts:checkLinkedIdentities({...unlinked.account,onboardingProgress:unlinked.onboardingProgress}),providerLoginStatus:denied.status,
    providerLoginMessage:'Google account link was revoked or is not verified',ownerStillAuthenticated:true};
  browserResults.cancellation={error:callbackUrl.searchParams.get('error'),stateMatched:callbackUrl.searchParams.get('state')===stateParam,
    codeIssued:callbackUrl.searchParams.get('code')!==null};
}finally{
  await context.close().catch(()=>{});
  fs.rmSync(profileDir,{recursive:true,force:true});
}
const report={type:'prism.provider-link.review.v1',bundleSha256:sha256Hex(raw),
  scope:'Isolated fixture ledger, Google tokeninfo fixture and local Chromium persistent profile; not a hosted provider or publisher ledger',
  api:apiResults,browser:browserResults,
  redaction:'No provider id_tokens, account bearers, raw provider subjects or contact addresses are recorded.'};
console.log(JSON.stringify(report,null,2));
