import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {origin} from './publisher-resolver.mjs';

export async function observe(slot,env,pair,subject,recorder){
 const result=await holderSession(slot,env,pair,subject,recorder,false);
 if(process.argv.includes('--diagnostics')){
   const report=await holderSession(slot,env,pair,subject,recorder?.startDiagnostic(),true);
   if(result)result.diagnostic=report;
 }
 return result;
}

async function holderSession(slot,env,pair,subject,recorder,diagnostic){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   if(recorder)await recorder.attachPage(page,origin);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     const response=await slot.send(url.pathname+url.search,{method:req.method(),headers:req.headers(),body:req.postData()??undefined},env);
     return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   });
   await page.goto(origin+'/#home');
   // Install only this run's disposable holder in the empty browser context.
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
   },{jwk:pair.privateKey.export({format:'jwk'}),subject});
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('fixture-holder'));
   await page.locator('#noti-profile-btn').click();
   await page.locator('#pdrawer-nav-profile').click();
   const detail=page.locator('details:has(#prof-interop-btn)');
   if(!await detail.evaluate(n=>n.open))await detail.locator('summary').click();
   await page.locator('#prof-interop-btn').click();
   await page.waitForFunction(()=>document.getElementById('prof-interop-out').textContent.includes('samePrincipalInvariant'));
   const proof=JSON.parse(await page.locator('#prof-interop-out').textContent());
   assert.equal(proof.samePrincipalInvariant,true);
   assert.equal(proof.subject,subject);
   assert.deepEqual(errors,[]);
   console.log('Chromium verified holder');
   if(diagnostic){
     const report=await (await import('./slot-diagnostics.mjs')).diagnostics(page);
     assert.deepEqual(errors,[]);
     await recorder?.flush();
     return report;
   }
   if(recorder){
     await recorder.flush();
     const {verdict,samePrincipalInvariant,signedPeer}=proof;
     return {engine:"Chromium "+browser.version(),observed:{verdict,samePrincipalInvariant,signedPeer}};
   }
 }finally{await browser.close()}
}
