import {progressResponses,checkProgress} from './onboarding-progress.mjs';
import {expectedBundle} from './probe-subject.mjs';
import {reviewBrowserProbes} from '../verifier/browser-probes.mjs';
import {deviceCheck} from './passkey.mjs';
import {persistence} from './persistence.mjs';
import {isolation} from './isolation.mjs';
import {profile as profileJourneys} from './profile.mjs';
import {blake3} from '@noble/hashes/blake3';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash,randomUUID,generateKeyPairSync,sign} from 'node:crypto';
import {edgeProbe,origin as defaultOrigin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256,expectedBundle);
const sdkMeasurement=process.argv.includes('--measurement')&&process.env.PRISM_MEASURE_IMAGE==='declared-successor';
const sdkPeer=sdkMeasurement&&process.argv.includes('--modeled-peer');
const origin=sdkPeer?'https://review.test':defaultOrigin;
const progress=process.argv.includes('--progress')?progressResponses():null;
const delegationRun=process.argv.includes('--delegation');
const passkeyRun=process.argv.includes('--passkey');
const memberRun=process.argv.includes('--testnet');
const fullJourney=(process.argv.includes('--migration')||process.argv.includes('--replay'))&&!passkeyRun&&!memberRun&&!delegationRun;
const observed=new Set();
function recordOperations(data){
 if(fullJourney)for(const key of Object.keys(data??{}))if(data[key]!=null)observed.add(key);
}
const probe=edgeProbe(bundleSha256,!memberRun,true,'native',false,origin);
const browser=await chromium.launch({headless:true});
const errors=[],observations=[],transcript=[];
const handle='prism-'+randomUUID().slice(0,8),subject='uor://'+handle;
const secret='Private bio '+randomUUID();
let auth,account,receipt;
async function session(name){
 const page=await browser.newPage({serviceWorkers:'block'});
 page.setDefaultTimeout(6500);
 if(fullJourney&&name==='owner'){
   await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
   await page.exposeFunction('observedControl',id=>observed.add(id));
   await page.addInitScript(()=>{
     for(const event of ['click','input','change'])document.addEventListener(event,e=>{
       const id=e.target?.closest?.('button,input,select,textarea')?.id;
       if(id)void window.observedControl(id);
     },true);
   });
 }
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin)return route.abort();
  const dynamic=r.method()!=='GET'||doc.manifest.dynamicPaths.includes(u.pathname)||doc.manifest.dynamicPrefixes.some(p=>u.pathname.startsWith(p));
  if(u.pathname!=='/mcp'&&u.pathname!=='/graphql'&&dynamic){
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()??undefined});
    if(u.pathname==='/oauth/identity/projections'&&res.ok)receipt=await res.clone().json();
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
  }
  if(u.pathname==='/mcp'||u.pathname==='/graphql'){
    const body=r.postDataJSON();
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()});
    const text=await res.text();
    const a=JSON.parse(text),data=a.result?.structuredContent?.data;
    const query=body.params?.arguments?.query;
    if(name==='owner')recordOperations(data);
    transcript.push([query||body.params?.name||body.method,res.status,Object.keys(data||{})]);
    if(name==='owner'&&data?.registerUserAccount)account=structuredClone(data.registerUserAccount);
    if(name==='owner'&&r.headers().authorization&&data?.userAccount?.account?.subject===subject)auth=r.headers().authorization;
    if(progress&&name==='owner')return progress.fulfill(route,res.status,a);
    return route.fulfill({status:res.status,contentType:'application/json',body:text});
  }
  const a=doc.assets[u.pathname==='/'?'/index.html':u.pathname];
  return a?route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,"base64")}):route.fulfill({status:404,body:'{}'});
 });
 await page.goto(origin+'/#home');
 return page;
}
async function graphql(query,variables={},authorization){
 const r=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',...(authorization?{authorization}:{})},
 body:JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
 const body=await r.json();recordOperations(body.result?.structuredContent?.data);return {status:r.status,data:body.result?.structuredContent?.data,body};
}
async function run(){
 const page=await session('owner');
 const by=id=>page.locator('#'+id);
 await by('home-start-onboarding-btn').click();
 await by('onb-handle-input').fill(handle);
 await by('onb-check-handle-btn').click();
 await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
 await by('onb-create-account-btn').press('Enter');
 await by('onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
 assert.equal(account.subject,subject);
 assert.equal(account.onboardingProgress.completedSteps,1);
 if(progress){
   await checkProgress(page,progress,bundleSha256,async()=>(await graphql('{ userAccount }',{},auth)).data.userAccount);
   assert.deepEqual(errors,[]);return;
 }
 await page.reload();
 await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
 for(let i=0;!auth&&i<30;i++)await page.waitForTimeout(150);
 assert.ok(auth,'No authenticated account readback after reload');
 const who=(await graphql('{ whoAmI }',{},auth)).data.whoAmI;
 assert.equal(who.uri,subject);assert.equal(who.authenticated,true);
 const baseContext=JSON.parse(doc.assets['/artifacts/agent-operating-context.json'].bodyText);
 const resolveContext=async token=>(await graphql('query($u:String!){resolveResource(uri:$u)}',{u:baseContext.uri},token)).data.resolveResource;
 const memberContext=await resolveContext(auth);
 assert.equal(memberContext.layers.agentProfile,subject);
 assert.deepEqual(memberContext.machineJourneys,baseContext.machineJourneys);
 const {kappa,...definition}=memberContext;
 const canonical=JSON.stringify(definition,(_,x)=>x && typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 assert.equal(kappa,'blake3:'+Buffer.from(blake3(Buffer.from(canonical))).toString('hex'));
 assert.deepEqual(await resolveContext(),baseContext);
 const before=(await graphql('{ userAccount }',{},auth)).data.userAccount.account;
 assert.equal(before.subject,subject);
 const other=await session('other');
 await other.locator('#home-start-onboarding-btn').click();
 await other.locator('#onb-handle-input').fill(handle);
 await other.locator('#onb-create-account-btn').click();
 await other.waitForFunction(()=>/unavailable|already|taken|claimed|registered/i.test(document.querySelector('#onb-handle-status').textContent));
 const after=(await graphql('{ userAccount }',{},auth)).data.userAccount.account;
 assert.ok(before.publicKeyRaw);assert.equal(after.publicKeyRaw,before.publicKeyRaw);
 observations.push({id:'J-30-guided-onboarding-account-creation',checks:['fresh handle','keyboard enrollment','one completed step','whoAmI after reload','authenticated context digest','anonymous context restored','duplicate refused in another browser context','original public key retained']});
 await by('onb-tab-2').click();
 await by('onb-bio-input').fill(secret);
 await by('onb-visibility-select').selectOption('private');
 await by('onb-save-profile-btn').click();
 await page.waitForFunction(()=>/published/i.test(document.querySelector('#onb-profile-status').textContent));
 await page.evaluate(()=>localStorage.clear());
 await page.goto(origin+'/#profile');await page.reload();
 await page.waitForFunction(v=>document.querySelector('#prof-bio-input').value===v,secret);
 const profile=(await graphql('{ userAccount }',{},auth)).data.userAccount.account.profile;
 assert.equal(profile.bio,secret);assert.equal(profile.visibility,'private');
 const q='query($u:String!){resolveResource(uri:$u)}',vars={u:subject+'/profile'};
 const privateView=await graphql(q,vars,auth),publicView=await graphql(q,vars);
 assert.ok(JSON.stringify(privateView.data||{}).includes(secret),'Owner cannot resolve own profile');
 assert.ok(!JSON.stringify(publicView.body).includes(secret),'Private bio exposed');
 assert.ok([200,401,403,404].includes(publicView.status));
 observations.push({id:'J-31-onboarding-profile-publish',checks:['published private profile','reloaded after clearing local preferences','owner resolves profile','anonymous response excludes bio']});
 await page.goto(origin+'/#home');
 const steps=['noti-profile-btn','pdrawer-nav-profile','prof-interop-btn'];
 await by(steps[0]).click();await by(steps[1]).click();
 const detail=page.locator('details:has(#prof-interop-btn)');
 if(!await detail.evaluate(e=>e.open))await detail.locator('summary').click();
 if(passkeyRun&&(process.argv.includes("--workspace")||sdkMeasurement)&&process.argv.includes("--passkey-only")){
   // The stable relying-party check is a separate observer from J-14 on the modeled origin.
   await deviceCheck({page,by,detail,subject,before,bundleSha256});assert.deepEqual(errors,[]);return;
 }
 const compare=async()=>{
   await by('prof-interop-out').evaluate(e=>e.textContent='');
   await by(steps[2]).click();
   await page.waitForFunction(()=>document.querySelector('#prof-interop-out').textContent.includes('samePrincipalInvariant'));
   return JSON.parse(await by('prof-interop-out').textContent());
 };
 const missing=await compare();
 assert.equal(missing.samePrincipalInvariant,false);
 assert.equal(missing.localUserContractResolved,true);
 assert.equal(missing.signedPeer,null);
 probe.grant({subject,key:before.publicKeyRaw});
 const proof=await compare();

 assert.equal(proof.subject,subject);assert.equal(proof.publicKeyRaw,before.publicKeyRaw);
 const principal=privateView.data.resolveResource;
 assert.equal(principal.publicKeyRaw,before.publicKeyRaw);
 assert.equal(principal.subject,subject);
 assert.equal(proof.samePrincipalInvariant,true,JSON.stringify(proof).slice(0,500));
 assert.equal(proof.signedPeer,'uor://test-peer/prisms/user');
 if(memberRun)await verifyPeers(before.publicKeyRaw);
 const anonymous=await graphql(q,{u:'uor://prism/prisms/user'});
 const contract=anonymous.data.resolveResource;
 assert.equal(contract.kappa,proof.contractKappa);
 assert.ok(!JSON.stringify(contract).includes(subject));
 assert.ok(!JSON.stringify(contract).includes(before.publicKeyRaw));
 const {publicKeyRaw:profileKey,subject:accountSubject,...verifiedIdentity}=proof;
 observations.unshift({id:'J-14-cross-os-user-interop',steps,scope:'Signed namespace and two OS projections in isolated Chromium using disposable test authorities.',
   proof:verifiedIdentity,checks:['drawer profile navigation','enrolled key equals profile key','authenticated subject equals profile owner','anonymous user contract contains no owner data']});
 if(sdkPeer){
   // The SDK models a peer origin separately from the fixed WebAuthn relying party.
   await by('prof-passkey-register').click();
   await page.waitForFunction(()=>document.getElementById('prof-passkey-status').textContent==='Unsupported passkey policy.');
   assert.deepEqual(errors,[]);
   console.log('Signed peer verified on review.test. Passkey registration refused outside its relying party.');
   return;
 }
 if(passkeyRun){
   await deviceCheck({page,by,detail,subject,before,bundleSha256});assert.deepEqual(errors,[]);
 }else if(memberRun){
   await page.goto(origin+'/#testnet');
   await by('testnet-run-btn').click();
   await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:60000});
   const suite=JSON.parse(await by('testnet-output').textContent());
   const replay=reviewBrowserProbes(JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText),suite,JSON.parse(fs.readFileSync('build/independent-report.json')));
   assert.equal(replay.passed,26);console.log('Enrolled replay',replay);
   const identity=suite.results.find(r=>r.id===observations[0].id);
   assert.equal(identity.pass,true);assert.equal(identity.detail,subject);
   const diagnostic=suite.results.find(r=>r.id.startsWith('J-13-'));
   assert.equal(diagnostic.pass,true);
   const preview=suite.results.find(r=>r.id.startsWith('J-24-'));
   assert.equal(preview.pass,false);
   assert.equal(suite.allPassed,false);
   const {results,...summary}=suite;
   const report={scope:'Isolated Chromium with a disposable enrolled key and simulated ledger',bundleSha256,
     identity:verifiedIdentity,readbacks:results.filter(r=>/^J-3[01]-/.test(r.id)),summary,results:results.map(({id,pass})=>[id,pass]),diagnostic,preview};
   assert.equal(report.readbacks.length,2);
   assert.ok(report.readbacks.every(row=>row.pass));
   const marks=await page.evaluate(()=>Object.entries(sessionStorage).filter(([key])=>key.startsWith('prism.testnet.account.v1.')));
   assert.equal(marks.length,2);
   for(const [slot,text] of marks){
     const marker=JSON.parse(text);
     assert.equal(slot,'prism.testnet.account.v1.'+marker.kind);
     const fields=['identity','page','kind','version',...marker.kind==='profile'?['snapshot']:[]];
     assert.deepEqual(Object.keys(marker).sort(),fields.sort());
     for(const k of fields.filter(k=>!['kind','page'].includes(k)))assert.match(marker[k],/^blake3:[a-f0-9]{64}$/);
   }
   const serialized=JSON.stringify(report,null,2);
   for(const value of [handle,secret,before.publicKeyRaw,auth])assert.ok(!JSON.stringify(marks).includes(value));
   for(const value of [handle,secret,before.publicKeyRaw,auth])assert.ok(!serialized.includes(value));
   assert.deepEqual(errors,[]);
   fs.writeFileSync('build/member-report.json',serialized);
   console.log('Enrolled browser Testnet passed '+summary.passed+'/'+summary.total+' checks, including principal and prerequisite diagnostics. Preview unconfirmed.');
 }else{
 await page.goto(origin+'/#onboarding');await by('onb-tab-3').click();
 await by('onb-prov-google-btn').click();
 await by('onb-oidc-email-input').fill(delegationRun?'signed@example.test':'contact@example.test');
 await by('onb-link-oidc-btn').click();
 await by('onb-linked-list').getByText(/Contact .unverified/).waitFor();
 assert.equal((await graphql('{ userAccount }',{},auth)).data.userAccount.onboardingProgress.identitiesLinked,false);
 const nonce=createHash('sha256').update('uor.oidc-link.v1:'+subject+':'+before.publicKeyRaw).digest('hex');
 const claims={iss:'https://accounts.google.com',sub:'fixture-'+handle,aud:'prism-console-web.apps.googleusercontent.com',email:'signed@example.test',email_verified:true,exp:Math.floor(Date.now()/1000)+600,nonce};
 const tokenFor=payload=>Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.fixture';
 const token=tokenFor(claims);
 probe.seed({token,claims:{...claims,exp:String(claims.exp)}});
 await by('onb-oidc-idtoken-input').fill(tokenFor({...claims,nonce:'wrong'}));
 await by('onb-link-oidc-btn').click();
 await page.waitForFunction(()=>/nonce/i.test(document.querySelector('#onb-oidc-status').textContent));
 await by('onb-oidc-idtoken-input').fill(token);
 await by('onb-link-oidc-btn').click();
 const verified=by('onb-linked-list').getByText(/signed@example.test .*Verified/);
 await verified.waitFor();
 assert.equal((await graphql('{ whoAmI }',{},'Bearer '+token)).data.whoAmI.uri,subject);
 assert.equal((await resolveContext('Bearer '+token)).layers.agentProfile,subject);
 if(delegationRun)await by('onb-oidc-idtoken-input').fill(token);
 await verified.click();await verified.waitFor({state:'detached'});
 assert.equal((await graphql('{ whoAmI }',{},'Bearer '+token)).status,401);
 if(fullJourney){
   await page.goto(origin+'/#account');
   await by('acct-oidc-email').fill('second@example.test');
   await by('acct-oidc-link-btn').click();
   await by('acct-providers-list').getByText(/second@example.test/).waitFor();
   const linked=(await graphql('{ userAccount }',{},auth)).data.userAccount.account.linkedIdentities;
   assert.ok(linked.some(row=>row.email==='second@example.test'&&row.verified===false));
   await page.goto(origin+'/#onboarding');
 }
 observations.push({id:'J-32-onboarding-oidc-link-and-verify',scope:'Google tokeninfo fixture only',checks:['contact stays unverified','wrong nonce rejected','linked account authenticates','unlink invalidates next login']});
 await by('onb-tab-4').click();
 if(delegationRun){
   assert.equal(await by('onb-oidc-idtoken-input').inputValue(),'');
   const remaining=(await graphql('{ userAccount }',{},auth)).data.userAccount.account.linkedIdentities;
   assert.equal(remaining.length,1);assert.equal(remaining[0].verified,false);
   assert.equal(remaining[0].email,'signed@example.test');
   await by('onb-test-agent-btn').click();
   await page.waitForFunction(()=>{const result=document.getElementById('onb-agent-out').textContent;return result&&!result.startsWith('Testing')},null,{timeout:40000});
   const answer=await by('onb-agent-out').textContent();console.log('Assistant outcome',answer);
   assert.equal(answer,'Assistant read confirmed, unrelated namespace denied and revocation verified.');
   const after=(await graphql('{ userAccount }',{},auth)).data.userAccount.account.agents;
   assert.equal(after.length,1);assert.equal(after[0].revoked,true);
   await page.goto(origin+'/#testnet');
   await by('testnet-run-btn').click();
   await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:90000});
   const suite=JSON.parse(await by('testnet-output').textContent());
   const readbacks=suite.results.filter(x=>/^J-3[23]/.test(x.id));
   const report={bundleSha256,scope:'Disposable account with tokeninfo fixture and temporary Ed25519 contributor',
     readbacks,passed:suite.passed,total:suite.total,allPassed:suite.allPassed,missing:suite.missingJourneys,failed:suite.results.filter(r=>!r.pass).map(r=>r.id)};
   console.log('Delegation diagnostics',JSON.stringify(report));
   assert.equal(readbacks.length,2);assert.ok(readbacks.every(x=>x.pass));
   for(const secretValue of [handle,secret,before.publicKeyRaw,auth,token,after[0].agentAlias,after[0].agentPublicKeyRaw,claims.email])
     assert.ok(!JSON.stringify(report).includes(secretValue));
   assert.deepEqual(errors,[]);
   fs.writeFileSync('build/delegation-report.json',JSON.stringify(report,null,2));
 }else{
 if(fullJourney){
   await by('onb-copy-mcp-btn').click();
   await page.waitForFunction(async url=>(await navigator.clipboard.readText())===url,origin+'/mcp');
   await by('onb-agent-alias-input').fill('sample-helper');
   const download=page.waitForEvent('download');
   await by('onb-gen-agent-btn').click();
   const temporary=await download;
   assert.equal(temporary.suggestedFilename(),'prism-assistant-sample-helper.json');
   await temporary.delete();
   await by('onb-agents-list').getByText(/sample-helper/).waitFor();
   await page.goto(origin+'/#account');
   const remove=by('acct-agents-list').getByRole('button',{name:'Revoke'});
   await remove.click();await remove.waitFor({state:'detached'});
   await page.goto(origin+'/#onboarding');await by('onb-tab-4').click();
 }
 const agent=generateKeyPairSync('ed25519');
 const publicKeyRaw=agent.publicKey.export({format:'jwk'}).x;
 const assistantToken=()=>{
   const payload=Buffer.from(JSON.stringify({publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const message='uor1.'+payload;
   return 'Bearer '+message+'.'+sign(null,Buffer.from(message),agent.privateKey).toString('base64url');
 };
 await by('onb-agent-alias-input').fill('bookkeeper');
 await by('onb-agent-pk-input').fill(publicKeyRaw);
 await by('onb-register-agent-btn').click();
 await by('onb-agents-list').getByText(/bookkeeper/).waitFor();
 const delegated=await graphql('{ whoAmI userAgents }',{},assistantToken());
 assert.equal(delegated.data?.whoAmI?.uri,subject+'/agents/bookkeeper');
 assert.equal((await resolveContext(assistantToken())).layers.agentProfile,subject+'/agents/bookkeeper');
 assert.deepEqual(await resolveContext(),baseContext);
 assert.ok(delegated.data?.userAgents?.agents?.some(a=>a.agentPublicKeyRaw===publicKeyRaw));
 const forbidden=await graphql('query($ns:String!){namespacePrisms(namespace:$ns)}',{ns:'uor://unrelated'},assistantToken());
 assert.ok(forbidden.status===403||JSON.stringify(forbidden.body).includes('FORBIDDEN'),'Missing cross-namespace rejection '+forbidden.status);
 await page.goto(origin+'/#account');
 await isolation({origin,probe,graphql,doc,bundleSha256,assistantToken,subject,handle,secret,before,publicKeyRaw,forbidden});
 const revoke=by('acct-agents-list').getByRole('button',{name:'Revoke'});
 await revoke.click();
 await revoke.waitFor({state:'detached'});
 const revoked=await graphql('{ whoAmI userAgents }',{},assistantToken());
 assert.equal(revoked.status,401);
 observations.push({id:'J-33-onboarding-assistant-connect',checks:['registered assistant key','owner agent list read','unrelated namespace denied','fresh request denied after revocation']});
 await page.goto(origin+'/#onboarding');await by('onb-tab-4').click();
 await by('onb-finish-btn').press('Enter');await page.waitForURL('**/#home');
 await page.reload();assert.equal(new URL(page.url()).hash,'#home');
 assert.deepEqual(errors,[]);
 await profileJourneys({page,origin,doc,bundleSha256,by,graphql,auth,subject,before,handle});
 await persistence({page,origin,by,graphql,auth,probe,subject,handle,nonce,bundleSha256});
 assert.deepEqual(errors,[]);
 if(fullJourney){
   const journeys=JSON.parse(doc.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys;
   for(const row of observations.filter(r=>r.id.startsWith('J-3'))){
     const required=journeys.find(j=>j.id===row.id).steps;
     row.steps=required.filter(step=>observed.has(step));
     assert.deepEqual(row.steps,required,row.id);
   }
 }
 console.log('Onboarding checks passed',observations.map(o=>o.id));
 }
 }
}
try{await run();}catch(e){
 console.log('Observed requests',transcript.slice(-15),'page errors',errors);
 for(const p of browser.contexts().flatMap(c=>c.pages()))console.log(await p.locator('#onb-handle-status,#onb-profile-status').allTextContents());
 throw e;
}finally{
 if(!progress&&!memberRun&&!passkeyRun&&!delegationRun)fs.writeFileSync('build/onboarding-report.json',JSON.stringify({bundleSha256,scope:'Two Chromium contexts and isolated ledger and provider fixture',observations},null,2));
 await browser.close();probe.close();
}

async function verifyPeers(ownerKey){
 const body=JSON.stringify({nonce:receipt.nonce});
 const check=async (authorization=auth,data=body)=>{
   const res=await probe.fetch(origin+'/oauth/identity/projections',{method:'POST',
     headers:{'content-type':'application/json',authorization},body:data});
   assert.equal(res.headers.get('cache-control'),'private, no-store');
   return res;
 };
 const good=await check();
 assert.equal(good.status,200);
 const repeated=await good.json(),readers=probe.readers();
 assert.notEqual(receipt.challenge,repeated.challenge);
 assert.equal(repeated.principal,createHash('sha256').update(JSON.stringify([receipt.nonce,repeated.challenge,subject,beforeKey()])).digest('hex'));
 function beforeKey(){return ownerKey}
 const failures=[];
 for(const name of ['changed','expired','future','ttl','stale','wrong-namespace','reflection','wrong-origin','moved','wrong-step','unavailable','duplicate','missing',
     ...['revoked','different','absent','bad-signature'].flatMap(kind=>[0,1,2,3].map(i=>kind+'-'+i))]){
   probe.fault(name);
   const denial=await check();
   const status=['duplicate','missing'].includes(name)?503:403;
   assert.equal(denial.status,status,name);
   assert.deepEqual(await denial.json(),{error:'PROJECTION_UNVERIFIED'});
   failures.push([name,status]);
 }
 probe.fault('reset');
 assert.equal((await check('')).status,401);
 assert.equal((await check(auth,JSON.stringify({nonce:receipt.nonce,subject}))).status,400);
 const report={scope:'Isolated enrolled key, simulated ledger and three test authorities',bundleSha256,
   anchors:probe.anchors(),readers,receipt,repeated,failures,anonymous:401,subjectInjection:400,unconfigured:false};
 const saved=JSON.stringify(report,null,2);
 for(const value of [subject,secret,auth,beforeKey()])assert.ok(!saved.includes(value));
 fs.writeFileSync('build/interop-report.json',saved);
}
