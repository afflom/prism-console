// Disposable SDK client with two fresh Chromium contexts. The generated
// onboarding sample is removed before the independent SDK key is enrolled.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,writeReviewIndex,sha} from '../verifier/browser-capture.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
const id='J-33-onboarding-assistant-connect';
export async function assistantBrowser(slot,alice,privateKey){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 const {image:bundleBytes,installed:installation}=slot;
 const {origin,ledger}=installation;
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
   const context=await browser.newContext({serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
   page=await context.newPage();
   page.setDefaultTimeout(15000);
   rec=createSessionRecorder({bundleBytes,ledger});
   records.push(rec);
   await rec.attachPage(page,origin);
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     const response=await slot.fetch(new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}));
     await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   });
   await page.goto(origin+'/#home');
   await page.evaluate(async ({jwk,subject})=>{
     const publicKeyRaw=jwk.x;
     const keyPair={privateKey:await crypto.subtle.importKey('jwk',jwk,'Ed25519',false,['sign']),
       publicKey:await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:jwk.x},'Ed25519',true,['verify'])};
     const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('uor-identity-custody-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=reject});
     const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
     keys.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
     keys.put([publicKeyRaw],'vault-index');
     keys.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
     await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
     db.close();
   },{jwk:privateKey.export({format:'jwk'}),subject:alice.subject});
   await page.reload();
   await page.waitForFunction(h=>document.getElementById('noti-custody-text').textContent.includes(h),alice.handle);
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
 return {
   async register(grant,owner){
     await open();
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
   async close(){await browser.close()},
   review(report){
     const r=report.result;
     const facts={owner:sha(r.account),agent:sha(r.agent),other:sha(r.otherAccount),
       delegation:attached,reconnectedDelegation:reconnected,revokedDelegation:revoked,
       ownerAllowed:r.allowed.edit.status===200&&r.allowed.ownerReadback.exact,
       crossUserDenied:r.unrelated.writeDraft.status===403,revokedDenied:r.revoked.reconnected.edit.status===401,
       assistant:'disposable-sdk'};
     const [sessionRec,readbackRec]=records;
     function check(facts){
       const {row}=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,facts,observed:{facts}});
       const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject,engine:'Chromium '+browser.version(),rows:[row]});
       const result=reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin,load:key=>files.get(key)});
       assert.ok(result.incomplete.includes(id));
       return result.outcomes.find(o=>o.id===id);
     }
     for(const change of [{crossUserDenied:false},{revokedDenied:false},{reconnectedDelegation:sha('other')}]){
       assert.equal(check({...facts,...change}).reason,'Receipt, action or clean-session verification failed');
     }
     return check(facts);
   }
 };
}
