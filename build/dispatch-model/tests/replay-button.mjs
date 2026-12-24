// A real Chromium SCM review with an ephemeral fixture maintainer. Keep all
// requests inside the pinned materialized worker and its disposable ledger.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {uploadPlan} from './agent-plan.mjs';
import {reviewSignal} from './successor-observations.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
import {operations} from './replay-inputs.mjs';
export async function runButton({slot,subject,publicKeyRaw,author,edits,source,doc,call,staging,signal,review,checkpoint}){
 const context={view:'handoff',expectedSource:doc.manifest.sourceBlake3,includeUploads:true,
   edits,summary:'Review a Testnet model edit',operations};
 const {origin}=slot,errors=[],checks=[],attempts=[],prepared=[],attachments=[],receipts=[];
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(staging?900000:240000);
   page.on('pageerror',error=>errors.push(error.message.slice(0,110)));
   await page.route('**/*',async route=>{
     const r=route.request();
     if(new URL(r.url()).origin!==origin)return route.abort();
     try{
       const request=new Request(r.url(),{method:r.method(),headers:r.headers(),body:r.postDataBuffer()});
       const action=r.postData()?.match(/stageReleaseArtifact|submitGraphDelta|countersignReleaseArtifact/);
       if(action){
         attempts.push(action[0]);
         if(attempts.length===1||attempts.length%25===0)console.log('Write request',attempts.length,action[0]);
       }
       const res=await slot.fetch(request);
       if(action?.[0]==='submitGraphDelta'){
         receipts.push((await res.clone().json()).result?.structuredContent?.data?.submitGraphDelta);
       }
       if(new URL(r.url()).pathname==='/reviewed-successor'){
         const reply=await res.clone().json();
         attachments.push(res.status);
         assert.equal(reply.finalBundleSha256,sha(review.final));
         console.log('Attachment HTTP',res.status,reply.finalBundleSha256);
       }
       if(r.postData()?.includes('prepareGraphDeltaStatement')){
         const answer=await res.clone().json();
         const verdict=answer.result?.structuredContent;
         const codes=verdict?.contradictions?.map(c=>c.code)??[];
         const {operations,stagedArtifacts}=r.postDataJSON().params.arguments.variables;
         prepared.push({codes,signal:operations.at(-1).payload,count:stagedArtifacts.length});
         console.log('Graph preparation',res.status,stagedArtifacts.length,codes);
       }
       if(r.postData()?.includes('"prism_verify_testnet"')){
         const result=(await res.clone().json()).result?.structuredContent;
         if(signal&&staging)reviewSignal(doc,JSON.parse(review.final),result);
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
   if(!staging)assert.equal(result,'Submit draft failed: Independent verification pending. No assets were staged.');
   assert.ok(checks.length);
   for(const check of checks)assert.deepEqual(check,['1.52.0',true,true,52]);
   if(staging){
     assert.deepEqual(attachments,[200]);
     assert.equal(prepared.length,1);
     const fields=['capabilityBijectionVerified','antiMockVerified','observerPatternActive'];
     assert.equal(attempts.filter(op=>op==='stageReleaseArtifact').length,prepared[0].count);
     assert.ok(prepared[0].count>0);
     if(signal){
       for(const field of fields)assert.equal(prepared[0].signal[field],true);
       assert.deepEqual(prepared[0].codes,[]);
       if(!checkpoint){
         assert.equal(result,'Submit draft failed: Refresh the proposal parent.');
         assert.equal(receipts.length,0);
         assert.ok(!attempts.includes('submitGraphDelta'));
       }else{
         assert.match(result,/^Submitted /);
         assert.equal(attempts.filter(op=>op==='submitGraphDelta').length,1);
         assert.equal(receipts.length,1);
         const [receipt]=receipts;
         assert.equal(receipt.admitted,true);
         assert.equal(receipt.simdVerified,true);
         assert.match(receipt.candidateUuid,/^[a-f0-9]{80}$/);
         await page.close();
         await slot.restart();
         const queue=(await call('execute_graphql',{query:'{ releaseProposals }',variables:{}})).data.releaseProposals;
         assert.equal(queue.length,1);
         const [row]=queue;
         assert.equal(row.candidateUuid,receipt.candidateUuid);
         assert.equal(row.logIndex,receipt.rekorLogIndex);
         assert.equal(row.proposerUri,subject);
         assert.equal(row.status,'ready_to_sign');
         assert.equal(row.admission.admissible,true);
         for(const key of ['candidateRevision','targetVersion','releaseKappa'])assert.equal(row[key],receipt[key]);
         const drafts=(await call('execute_graphql',{query:'query($dk:String){workspaceDrafts(draftKey:$dk)}',variables:{dk:draftKey}},draftKey)).data.workspaceDrafts;
         assert.equal(drafts.owner,subject);
         assert.equal(drafts.drafts.some(d=>d.draftId===plan.finish.arguments.draftId),false);
         console.log('Cold queue matched receipt and draft dismissal',row.status);
       }
     }else{
       assert.equal(prepared[0].count,395);
       assert.deepEqual(prepared[0].codes,['UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN']);
       assert.match(result,/prepareGraphDeltaStatement refused/);
       for(const field of fields)assert.equal(Object.hasOwn(prepared[0].signal,field),false);
       assert.ok(!attempts.includes('submitGraphDelta'));
     }
     assert.ok(!attempts.includes('countersignReleaseArtifact'));
   }else assert.deepEqual(attempts,[]);
   assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
