// A real Chromium SCM review with an ephemeral fixture maintainer. Keep all
// requests inside the pinned materialized worker and its disposable ledger.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {uploadPlan} from './agent-plan.mjs';
import {reviewSignal} from './successor-observations.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
import {operations} from './replay-inputs.mjs';
export async function runButton({slot,previous=[],subject,publicKeyRaw,author,edits,source,doc,call,staging,signal,review,checkpoint,bound,compact,directory,stable,reviewStage,packaged}){
 const context={view:'handoff',expectedSource:doc.manifest.sourceBlake3,includeUploads:true,
   edits,summary:'Review a Testnet model edit',operations};
 const {origin}=slot,errors=[],checks=[],attempts=[],stages=[],prepared=[],attachments=[],receipts=[];
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   let submission;
   const recording=packaged?(await import('./replay-observation.mjs')).observeSubmission(slot):null;
   const page=await browser.newPage({serviceWorkers:'block'});
   page.setDefaultTimeout(staging?900000:240000);
   page.on('pageerror',error=>errors.push(error.message.slice(0,110)));
   await recording?.sessionRec.attachPage(page,origin);
   const routeRequest=async route=>{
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
       if(bound&&action?.[0]==='stageReleaseArtifact'){
         const {artifactUuid}=(await res.clone().json()).result.structuredContent.data.stageReleaseArtifact;
         stages.push({artifactUuid,envelope:r.postDataJSON().params.arguments.variables.d});
       }
       if(action?.[0]==='submitGraphDelta'){
         const {payloadBase64}=r.postDataJSON().params.arguments.variables.d;
         console.log('Signed payload bytes',Buffer.from(payloadBase64,'base64').length);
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
         prepared.push({stagedArtifacts,codes,signal:operations.at(-1).payload,count:stagedArtifacts.length});
         console.log('Graph preparation',res.status,stagedArtifacts.length,codes);
       }
       if(r.postData()?.includes('"prism_verify_testnet"')){
         const result=(await res.clone().json()).result?.structuredContent;
         if(signal&&staging)reviewSignal(doc,JSON.parse(review.final),result);
         checks.push([result?.specVersion,result?.allPassed,result?.userAdmissible,result?.plantedDefectsCaught]);
       }
       await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
     }catch(e){errors.push(e.message.slice(0,90));await route.abort()}
   };
   await page.route('**/*',routeRequest);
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
   const writes=await uploadPlan(plan,context,source.graph.handoff,(name,args)=>call(name,args,draftKey,packaged?page:null));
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
     if(compact){
       assert.equal(stages.length,attempts.filter(op=>op==='stageReleaseArtifact').length);
       const index=stages.at(-1),head=stages.at(-2);
       const rows=reviewStage([head,...stages.slice(0,-2)]);
       const {bytes,parts}=stable.inventoryTransport(review.final,rows);
       assert.equal(parts.length,1);
       const transport={bytes,chunkIds:[index.artifactUuid],lookup:new Map(stages.map(r=>[r.artifactUuid,r]))};
       const compare=change=>stable.compactRows(review.final,rows,directory,{...transport,...change},'7.9.0');
       assert.deepEqual(compare({}),prepared[0].stagedArtifacts);
       assert.equal(prepared[0].count,12);
       const missing=new Map(transport.lookup);
       missing.delete(rows[1].artifactUuid);
       assert.throws(()=>compare({lookup:missing}),/Wrong ledger receipt/);
       const changed=JSON.parse(bytes);
       changed.artifactUuids.reverse();
       assert.throws(()=>compare({bytes:Buffer.from(JSON.stringify(changed))}),/Inventory UUID order/);
       console.log('Compact inventory',rows.length,bytes.length,'missing and reordered refused');
     }else assert.equal(attempts.filter(op=>op==='stageReleaseArtifact').length,prepared[0].count);
     assert.ok(prepared[0].count>0);
     if(signal){
       for(const field of fields)assert.equal(prepared[0].signal[field],true);
       assert.deepEqual(prepared[0].codes,[]);
       if(!checkpoint){
         assert.equal(result,'Submit draft failed: Refresh the proposal parent.');
         assert.equal(receipts.length,0);
         assert.ok(!attempts.includes('submitGraphDelta'));
       }else if(!compact){
         if(!bound)assert.equal(prepared[0].count,396);
         else assert.deepEqual(prepared[0].stagedArtifacts,reviewStage([stages.at(-1),...stages.slice(0,-1)]));
         assert.equal(result,'Submit draft failed: Payload >= 85 KB');
         assert.equal(attempts.filter(op=>op==='submitGraphDelta').length,1);
         await page.close();
         await slot.restart();
         const queue=(await call('execute_graphql',{query:'{ releaseProposals }',variables:{}})).data.releaseProposals;
         assert.deepEqual(queue,[]);
         const drafts=(await call('execute_graphql',{query:'query($dk:String){workspaceDrafts(draftKey:$dk)}',variables:{dk:draftKey}},draftKey)).data.workspaceDrafts;
         assert.equal(drafts.owner,subject);
         assert.ok(drafts.drafts.some(d=>d.draftId===plan.finish.arguments.draftId));
       }else{
         assert.match(result,/^Submitted /);
         assert.equal(attempts.filter(op=>op==='submitGraphDelta').length,1);
         assert.equal(receipts.length,1);
         const [receipt]=receipts;
         assert.equal(receipt.admitted,true);
         assert.equal(receipt.simdVerified,true);
         assert.match(receipt.candidateUuid,/^[a-f0-9]{80}$/);
         await recording?.sessionRec.flush();
         await page.close();
         await slot.restart();
         let cold;
         if(recording){
           cold=await browser.newPage({serviceWorkers:'block'});
           await recording.readbackRec.attachPage(cold,origin);
           await cold.route('**/*',routeRequest);
           await cold.goto(origin+'/mcp-manifest.json');
         }
         const queue=(await call('execute_graphql',{query:'{ releaseProposals }',variables:{}},undefined,cold)).data.releaseProposals;
         assert.ok(!previous.includes(receipt.candidateUuid));
         assert.deepEqual(queue.map(r=>r.candidateUuid).sort(),[...previous,receipt.candidateUuid].sort());
         const row=queue.find(r=>r.candidateUuid===receipt.candidateUuid);
         assert.equal(row.candidateUuid,receipt.candidateUuid);
         assert.equal(row.logIndex,receipt.rekorLogIndex);
         assert.equal(row.proposerUri,subject);
         assert.equal(row.status,'ready_to_sign');
         assert.equal(row.admission.admissible,true);
         for(const key of ['candidateRevision','targetVersion','releaseKappa'])assert.equal(row[key],receipt[key]);
         const drafts=(await call('execute_graphql',{query:'query($dk:String){workspaceDrafts(draftKey:$dk)}',variables:{dk:draftKey}},draftKey,cold)).data.workspaceDrafts;
         assert.equal(drafts.owner,subject);
         assert.equal(drafts.drafts.some(d=>d.draftId===plan.finish.arguments.draftId),false);
         if(recording)submission=await recording.verify('Chromium '+browser.version(),review.final,reviewStage,[stages.at(-2),...stages.slice(0,-2)]);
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
   return submission;
 }finally{await browser.close()}
}
