// Persistent #10 custody in two separate Chromium processes. The generated
// onboarding sample is removed before the independent SDK key is enrolled.
import assert from 'node:assert/strict';
import {lstatSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {account} from './mcp-delegation-journey.mjs';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,writeReviewIndex,sha} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
const id='J-33-onboarding-assistant-connect';
export async function assistantBrowser(slot,member){
 const profile=slot.memberProfile,stat=lstatSync(profile);
 assert.ok(isAbsolute(profile)&&stat.isDirectory()&&stat.uid===process.getuid()&&!(stat.mode&0o077));
 let context,alice,authorization,publicKeyRaw,version;
 const retained=()=>({authorization,publicKeyRaw});
 const {image:bundleBytes,installed:installation}=slot;
 const {ledger}=installation;
 const origin=slot.origin;
 if(!slot.disposable)assert.equal(origin,installation.origin);
 const spec=journeySpec(bundleBytes,id),subject=captureSubject(installation);
 const records=[],files=new Map();
 const save=value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);
   return {hash,bytes};
 };
 const store={writeCanonical:save,writeNamed:(_,v)=>save(v)};
 let page,rec,attached,reconnected,revoked;
 const by=key=>page.locator('#'+key);
 async function open(){
   authorization=null;
   context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM,
     serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
   version=context.browser().version();
   // A restored tab may already be on the same document. Its hash
   // navigation would leave the recorder's init script uninstalled.
   const restored=context.pages();
   page=await context.newPage();
   for(const prior of restored)await prior.close();
   page.setDefaultTimeout(40000);
   rec=slot.disposable&&slot.identityReplay?slot.identityReplay.start():createSessionRecorder({bundleBytes,ledger});
   records.push(rec);
   await rec.attachPage(page,origin);
   await context.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     if(url.pathname==='/mcp')authorization=req.headers().authorization??authorization;
     const response=await route.fetch({maxRedirects:0});
     if(['/mcp','/graphql'].includes(url.pathname)&&response.headers()['x-prism-ledger']!==ledger.ledgerSha256){
       authorization=null;
       return route.abort();
     }
     await route.fulfill({response});
   });
   await page.goto(origin+'/#home');
   await page.waitForFunction(h=>document.getElementById('noti-custody-text').textContent.includes(h),member.handle);
   await page.goto(origin+'/#account');
   await page.waitForFunction(()=>document.getElementById('acct-agents-list'));
   await page.waitForRequest(req=>new URL(req.url()).pathname==='/mcp'&&!!req.headers().authorization,
     {timeout:5000}).catch(()=>{});
   assert.ok(authorization,'No signed-in member');
   const response=await context.request.post(origin+'/mcp',{maxRedirects:0,headers:{authorization},
     data:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}}});
   assert.equal(response.headers()['x-prism-ledger'],ledger.ledgerSha256);
   const identity=(await response.json()).result.structuredContent;
   assert.equal(identity.uri,'uor://'+member.handle);
   assert.equal(identity.authenticated,true);
   publicKeyRaw=identity.publicKeyRaw;
   assert.equal('sha256:'+sha(Buffer.from(publicKeyRaw,'base64url')),member.keyFingerprint);
   alice??=account(member.handle,retained);
 }
 async function remove(alias){
   await page.goto(origin+'/#account');
   const list=by('acct-agents-list');
   await list.getByText(new RegExp(alias)).first().waitFor();
   const button=list.getByRole('button',{name:'Revoke'});
   await button.click();
   await button.waitFor({state:'detached'});
 }
 function digest(grant){
   const {agentAlias,agentPublicKeyRaw,role}=grant;
   return sha(canonical({agentAlias,agentPublicKeyRaw,role,owner:alice.subject}));
 }
 async function read(grant,owner){
   const {userAgents}=await owner.gql('{ userAgents }');
   const entry=userAgents.agents.find(a=>a.agentAlias===grant.agentAlias);
   assert.equal(entry.agentPublicKeyRaw,grant.agentPublicKeyRaw);
   assert.ok(!entry.revoked);
   return digest(entry);
 }
 try{await open()}catch(error){await context?.close();throw error}
 return {
   alice,
   engine:"Chromium "+version,
   async closeAfterReads(){
     try{
       await page.waitForLoadState("networkidle");
       await rec.flush();
     }finally{await context.close()}
   },
   async observeDisposableIdentity(route){
     assert.ok(slot.disposable&&/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/.test(origin));
     await page.goto(origin+'/#home');
     await by('noti-profile-btn').click();
     await by('pdrawer-nav-profile').click();
     const details=page.locator('details:has(#prof-interop-btn)');
     if(!await details.evaluate(n=>n.open))await details.locator('summary').click();
     const response=page.waitForResponse(r=>r.url()===origin+route&&r.request().method()==='POST');
     await by('prof-interop-btn').click();
     assert.equal((await response).headers()['x-prism-ledger'],ledger.ledgerSha256);
     await page.waitForFunction(()=>document.getElementById('prof-interop-out').textContent.includes('samePrincipalInvariant'));
     const proof=JSON.parse(await by('prof-interop-out').textContent());
     await rec.flush();
     return proof;
   },
   // Keep both tabs open on the same empty roster until their own clicks.
   // The parent runner checks the signed account through a separate client.
   async registerFromTwoTabs(first,second,owner){
     assert.ok(slot.disposable&&/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/.test(origin));
     const stale=await context.newPage();
     stale.setDefaultTimeout(40000);
     await stale.goto(origin+'/#home');
     await stale.waitForFunction(h=>document.getElementById('noti-custody-text').textContent.includes(h),member.handle);
     for(const [tab,grant] of [[page,first],[stale,second]]){
       await tab.goto(origin+'/#onboarding');
       await tab.locator('#onb-tab-4').click();
       await tab.locator('#onb-agent-alias-input').fill(grant.agentAlias);
       await tab.locator('#onb-agent-pk-input').fill(grant.agentPublicKeyRaw);
       await tab.waitForLoadState('networkidle');
     }
     assert.equal((await owner.agents()).length,0);
     const submit=async(tab,grant)=>{
       await tab.locator('#onb-register-agent-btn').click();
       await tab.locator('#onb-agents-list').getByText(grant.agentAlias,{exact:false}).first().waitFor();
       await read(grant,owner);
     };
     await submit(page,first);
     assert.ok(!(await stale.locator('#onb-agents-list').innerText()).includes(first.agentAlias));
     await submit(stale,second);
     await rec.flush();
     return owner.agents();
   },
   // Only a newly created loopback test profile may share its synthetic
   // workspace encryption key. The member's signing key stays in Chromium.
   async connectDisposableDrafts(agent){
     assert.ok(slot.disposable&&/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/.test(origin));
     const query=page.waitForRequest(req=>req.url()===origin+'/mcp'&&req.method()==='POST'&&
       req.headers()['x-uor-draft-key']&&req.postData()?.includes('workspaceDrafts'));
     await page.goto(origin+'/#scm');
     await by('scm-drafts-refresh-btn').click();
     const key=(await query).headers()['x-uor-draft-key'];
     assert.ok(key&&key.length===43);
     await agent.send('connect',{key});
   },
   async register(grant,owner){
     await page.goto(origin+'/#onboarding');
     await by('onb-tab-4').click();
     await by('onb-copy-mcp-btn').click();
     await page.waitForFunction(async url=>await navigator.clipboard.readText()===url,origin+'/mcp');
     await by('onb-agent-alias-input').fill('sample');
     const download=page.waitForEvent('download');
     await by('onb-gen-agent-btn').click();
     await (await download).delete();
     await by('onb-agents-list').getByText(/sample/).first().waitFor();
     await remove('sample');
     await page.goto(origin+'/#onboarding');
     await by('onb-tab-4').click();
     await by('onb-agent-alias-input').fill(grant.agentAlias);
     await by('onb-agent-pk-input').fill(grant.agentPublicKeyRaw);
     await by('onb-register-agent-btn').click();
     await by('onb-agents-list').getByText(/helper/).first().waitFor();
     attached=await read(grant,owner);
     await by('onb-finish-btn').click();
     await rec.flush();
     assert.ok(rec.evidenceForStep('userAgents'));
   },
   async reconnect(grant,owner){
     await rec.flush();
     await page.context().close();
     await open();
     await page.goto(origin+'/#account');
     await by('acct-agents-list').getByText(/helper/).first().waitFor();
     reconnected=await read(grant,owner);
     assert.equal(reconnected,attached);
   },
   async revoke(grant){await remove(grant.agentAlias)},
   async revoked(entry){
     assert.equal(entry.revoked,true);
     revoked=digest(entry);
     assert.equal(revoked,attached);
     await rec.flush();
   },
   async close(){await context.close()},
   review(report){
     const r=report.result;
     const facts={owner:sha(r.account),agent:sha(r.agent),other:sha(r.otherAccount),
       delegation:attached,reconnectedDelegation:reconnected,revokedDelegation:revoked,
       ownerAllowed:r.allowed.edit.status===200&&r.allowed.ownerReadback.exact,
       crossUserDenied:r.unrelated.writeDraft.status===403,revokedDenied:r.revoked.reconnected.edit.status===401,
       assistant:slot.disposable?'disposable-sdk':'live'};
     const [sessionRec,readbackRec]=records;
     function check(facts,storeOverride=store){
       const {row}=sealJourneyObservation({store:storeOverride,subject,spec,sessionRec,readbackRec,facts,observed:{facts}});
       const {bytes:indexBytes,reviewPin}=writeReviewIndex({store:storeOverride,subject,engine:'Chromium '+version,rows:[row]});
       const result=reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:key=>files.get(key)});
       if(slot.disposable)assert.ok(result.incomplete.includes(id));
       return {...result.outcomes.find(o=>o.id===id),reviewPin};
     }
     for(const change of [{crossUserDenied:false},{revokedDenied:false},{reconnectedDelegation:sha('other')}]){
       assert.equal(check({...facts,...change}).reason,'Receipt, action or clean-session verification failed');
     }
     const outcome=check(facts);
     if(slot.store){
       assert.equal(outcome.status,slot.disposable?'incomplete':'observed');
       // Only the successful observation leaves memory.
       const saved=check(facts,{
         writeCanonical(value){const result=slot.store.writeCanonical(value);files.set(result.hash,result.bytes);return result},
         writeNamed:(name,value)=>slot.store.writeNamed(name,value)
       });
       assert.equal(saved.status,outcome.status);
       return saved;
     }
     return outcome;
   }
 };
}
