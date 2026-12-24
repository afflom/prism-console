// A real Chromium SCM review with an ephemeral fixture maintainer. Keep all
// requests inside the pinned materialized worker and its disposable ledger.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {uploadPlan} from './agent-plan.mjs';
import {operations} from './replay-inputs.mjs';
export async function runButton({slot,subject,publicKeyRaw,author,edits,source,doc,call}){
 const context={view:'handoff',expectedSource:doc.manifest.sourceBlake3,includeUploads:true,
   edits,summary:'Review a Testnet model edit',operations};
 const {origin}=slot,errors=[],checks=[],attempts=[];
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(240000);
   page.on('pageerror',error=>errors.push(error.message.slice(0,110)));
   await page.route('**/*',async route=>{
     const r=route.request();
     if(new URL(r.url()).origin!==origin)return route.abort();
     try{
       const request=new Request(r.url(),{method:r.method(),headers:r.headers(),body:r.postDataBuffer()});
       const action=r.postData()?.match(/stageReleaseArtifact|submitGraphDelta|countersignReleaseArtifact/);
       if(action)attempts.push(action[0]);
       const res=await slot.fetch(request);
       if(r.postData()?.includes('"prism_verify_testnet"')){
         const result=(await res.clone().json()).result?.structuredContent;
         checks.push([result?.specVersion,result?.allPassed,result?.userAdmissible,result?.plantedDefectsCaught]);
       }
       await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
     }catch(e){errors.push(e.message.slice(0,90));await route.abort()}
   });
   await page.goto(origin+'/#scm');
   await page.evaluate(async({subject,publicKeyRaw,publicJwk,privateJwk})=>{
     const keyPair={publicKey:await crypto.subtle.importKey('jwk',publicJwk,'Ed25519',true,['verify']),
       privateKey:await crypto.subtle.importKey('jwk',privateJwk,'Ed25519',false,['sign'])};
     const db=await new Promise((ok,fail)=>{
       const r=indexedDB.open('uor-identity-custody-v1',1);
       r.onsuccess=()=>ok(r.result);r.onerror=fail;
     });
     const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
     keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
     keys.put([publicKeyRaw],'vault-index');
     keys.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
     await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail});db.close();
   },{subject,publicKeyRaw,publicJwk:author.publicKey.export({format:'jwk'}),privateJwk:author.privateKey.export({format:'jwk'})});
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('fixture-reviewer'),null,{timeout:15000});
   const query=page.waitForRequest(r=>r.url()===origin+'/mcp'&&r.headers()['x-uor-draft-key']&&r.postData()?.includes('workspaceDrafts'),{timeout:15000});
   await page.locator('#scm-drafts-refresh-btn').click();
   const draftKey=(await query).headers()['x-uor-draft-key'];
   assert.ok(draftKey&&draftKey.length===43);
   const plan=await call('prism_compile',{action:'rebuild_workspace',context});
   const writes=await uploadPlan(plan,context,source.graph.handoff,(name,args)=>call(name,args,draftKey));
   assert.equal(writes,plan.uploadCount+1);
   console.log('Private records',writes);
   await slot.restart();
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('fixture-reviewer'),null,{timeout:15000});
   await page.locator('#scm-drafts-refresh-btn').click();
   const card=page.locator('#scm-drafts-panel .card').filter({hasText:plan.finish.arguments.draftId});
   await card.getByRole('button',{name:'Review build'}).click();
   await page.waitForFunction(()=>[...document.querySelectorAll('#scm-drafts-panel button')].some(b=>b.textContent==='Review build'&&!b.disabled));
   const output=await card.locator(':scope > pre').textContent();
   assert.match(output.slice(0,100),/^Reproduced/);
   assert.ok(output.includes(plan.binding.bundleBlake3));
   console.log('Chromium reproduced draft');
   await page.locator('#scm-drafts-status').evaluate(node=>{
     new MutationObserver(records=>{
       for(const record of records)for(const added of record.addedNodes){
         if(/^(Submit draft failed: |Submitted )/.test(added.textContent))window.submitResult=added.textContent;
       }
     }).observe(node,{childList:true});
   });
   await card.getByRole('button',{name:'Sign & Submit to SCM'}).click();
   await page.waitForFunction(()=>window.submitResult);
   const result=await page.evaluate(()=>window.submitResult);
   console.log('SCM',result.slice(0,130),checks,attempts.length);
   assert.equal(result,'Submit draft failed: Independent verification pending. No assets were staged.');
   assert.ok(checks.length);
   for(const check of checks)assert.deepEqual(check,['1.52.0',true,true,52]);
   assert.deepEqual(attempts,[]);
   assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
