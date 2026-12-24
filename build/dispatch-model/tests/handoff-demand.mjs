// Verify the first four J-29 steps on a disposable installation. A retained
// member uploads from Chromium and reopens SCM across a worker restart.
// An agent session can supply its saved plan and check the pending-evidence refusal.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {createSessionRecorder,journeySpec,sha,assertRedacted} from '../verifier/browser-capture.mjs';
export async function captureDraftReadback(slot,root,agentPlan,checkPending=false){
 const {loadHostedDocument,waitForRestoredCustody,ensureEditorOpen}=await import(resolve(root,'tests/named-hosted.mjs'));
 const {origin,memberProfile,image:bundleBytes,installed:installation}=slot;
 const spec=journeySpec(bundleBytes,'J-29-zero-host-web-agent-release-handoff');
 const ctx=await chromium.launchPersistentContext(memberProfile,{executablePath:process.env.CHROMIUM,serviceWorkers:'block',viewport:{width:1400,height:900}});
 try{
   const rec=createSessionRecorder({bundleBytes,ledger:installation.ledger});
   const page=await ctx.newPage();
   page.setDefaultTimeout(180000);
   await rec.attachPage(page,origin);
   await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   let header,edit;
   if(agentPlan){
     header=agentPlan.finish.arguments;
     edit={bundle:agentPlan.bundleBlake3,kernel:agentPlan.binding.kernelSha256};
     assert.ok(edit.bundle&&edit.kernel);
   }else{
     page.on('request',r=>{
       if(r.url()!==origin+'/mcp'||r.method()!=='POST')return;
       const p=r.postDataJSON()?.params;
       if(p?.name==='prism_workspace_draft'&&p.arguments?.action==='put')header=p.arguments;
     });
     await loadHostedDocument(page,origin,false);
     await waitForRestoredCustody(page);
     await ensureEditorOpen(page);
     const field=id=>page.locator('#workspace-'+id);
     const action=async(id,expected)=>{
       await field(id).click();
       await page.waitForFunction(()=>!/^Checking|^Saving encrypted/.test(document.getElementById('workspace-status').textContent));
       const result=await field('status').textContent();
       console.log(id,expected.test(result));
       assert.match(result,expected);
     };
     await field('value').fill('SCM Δ');
     await action('preview',/^Previewed/);
     edit=JSON.parse(await page.locator('#comp-output').textContent());
     await field('summary').fill('Review a Testnet model edit');
     await field('operations').fill(JSON.stringify([{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]));
     await action('handoff',/^Review the changes/);
     await action('handoff',/^Saved SCM draft/);
   }
   assert.ok(header?.artifactManifest);
   assert.equal(header.releaseKappa,edit.bundle);
   await rec.flush();
   assert.equal(rec.evidenceForStep('workspaceDraftArtifact'),null);
   await slot.restart();
   if(agentPlan)await loadHostedDocument(page,origin,false);
   await page.goto(origin+'/#scm');
   await page.reload();
   await waitForRestoredCustody(page);
   await page.locator('#scm-drafts-refresh-btn').click();
   const card=page.locator('#scm-drafts-panel .card').filter({hasText:header.draftId});
   const review=card.getByRole('button',{name:'Review build'});
   await review.click();
   await page.waitForFunction(()=>[...document.querySelectorAll('#scm-drafts-panel button')].some(b=>b.textContent==='Review build'&&!b.disabled));
   const output=await card.locator(':scope > pre').textContent();
   assert.match(output,/^Reproduced/);
   assert.ok(output.includes(edit.bundle)&&output.includes(edit.kernel));
   if(agentPlan)assert.ok(output.includes(agentPlan.reviewSubjectBlake3),'Different browser review subject');
   await rec.flush();
   assert.equal(rec.responsesOffLedger,0);
   assert.equal(rec.pageErrors.length,0);
   const [upload,put,list,read,submit]=spec.steps;
   assert.equal(submit,'submitGraphDelta');
   if(agentPlan)for(const key of [upload,put])assert.equal(rec.evidenceForStep(key,spec.id),null);
   for(const key of agentPlan?[list,read]:[upload,put,list,read])assert.equal(rec.evidenceForStep(key,spec.id)?.ok,true,key);
   assert.equal(rec.evidenceForStep(submit),null);
   const proof=rec.evidenceForStep(read,spec.id);
   const files=header.artifactManifest;
   assert.equal(proof.summary.via,'prism_workspace_draft(get_artifact)');
   assert.equal(proof.summary.files,files.length);
   assert.equal(proof.summary.parts,files.reduce((sum,f)=>sum+f.chunks.length,0));
   assert.equal(proof.summary.manifestSha256,sha(canonical(files)));
   assertRedacted(canonical(proof),[header.draftId,...files.flatMap(f=>f.chunks.map(c=>c.recordUuid))]);
   if(checkPending){
     assert.ok(agentPlan&&/^http:\/\/127[.]0[.]0[.]1:[0-9]+$/.test(origin));
     assert.equal(sha(bundleBytes),'23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294');
     // Observe the actual button on the disposable ledger only. A request
     // to stage even one record or submit the graph fails this control.
     const writes=[],checks=[];
     page.on('response',response=>{
       if(response.request().postData()?.includes('"prism_verify_testnet"')){
         checks.push(response.json().then(({result})=>{
           const {specVersion,allPassed,userAdmissible}=result?.structuredContent??{};
           return {specVersion,allPassed,userAdmissible};
         }));
       }
     });
     page.on('request',request=>{
       const operation=request.postData()?.match(/stageReleaseArtifact|submitGraphDelta|countersignReleaseArtifact/);
       if(operation)writes.push(operation[0]);
     });
     await page.locator('#scm-drafts-status').evaluate((node,expected)=>{
       const observer=new MutationObserver(records=>{
         for(const record of records)for(const added of record.addedNodes){
           const message=added.textContent;
           if(message.startsWith('Submit draft failed: ')||message.startsWith('Submitted ')){
             window.pendingReviewRefused=message==='Submit draft failed: '+expected;
             observer.disconnect();
           }
         }
       });
       observer.observe(node,{childList:true});
     },checkPending==='checkpoint'?'Testnet rejected the graph or returned incomplete evidence.':
        'Independent verification pending. No assets were staged.');
     await card.getByRole('button',{name:'Sign & Submit to SCM'}).click();
     await page.waitForFunction(()=>typeof window.pendingReviewRefused==='boolean');
     assert.equal(await page.evaluate(()=>window.pendingReviewRefused),true);
     await rec.flush();
     assert.deepEqual(writes,[]);
     assert.equal(rec.evidenceForStep(submit),null);
     assert.equal(rec.responsesOffLedger,0);
     assert.equal(rec.pageErrors.length,0);
     assert.ok(checks.length>0);
     console.log('J-29',checkPending==='checkpoint'?'Testnet evidence refused':'Independent verification pending',
       await Promise.all(checks),'No staging or graph submission requests.');
   }
   console.log('J-29 private readback',files.length,'files,',proof.summary.parts,'parts,',
     rec.ledgerHeaders.length,'ledger responses. No submission observed.');
   assert.ok(rec.ledgerHeaders.length>0);
   for(const ledger of rec.ledgerHeaders)assert.equal(ledger,installation.ledger.ledgerSha256);
   return {imageSha256:sha(bundleBytes),ledger:installation.ledger,checked:rec.ledgerHeaders.length,
     files:files.length,parts:proof.summary.parts};
 }finally{await ctx.close()}
}
if(process.argv[1]===import.meta.filename){
 const root=resolve(process.argv[2]);
 const {withApprovedMember}=await import(resolve(root,'tests/on-demand-member.mjs'));
 await withApprovedMember(root,root,root,slot=>captureDraftReadback(slot,root));
}
