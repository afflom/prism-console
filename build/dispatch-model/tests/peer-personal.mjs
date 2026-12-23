// Use the enrolled holder in the same tab and the same in-memory native
// worker. Keep credentials, decrypted draft and receipt bodies in memory.
import assert from 'node:assert/strict';
import {reviewDraftRebase} from '../verifier/hosted-browser.mjs';
import {createHash} from 'node:crypto';
import {personalFixture} from './personal-fixture.mjs';

export function peerPersonal(promotion,storage){
 let graph,proposal,dismissed,queue,draftReceipt;
 let draftKey,authorization,prepared,published,receipt,rendered,executed;
 function observe(req,reply){
   const headers=req.headers();
   if(headers['x-uor-draft-key']&&headers.authorization){
     draftKey=headers['x-uor-draft-key'];
     authorization=headers.authorization;
   }
   const value=reply.result?.structuredContent,data=value?.data;
   if(data?.prepareGraphDeltaStatement)graph=req.postDataJSON().params.arguments.variables;
   if(data?.releaseProposals)queue=data.releaseProposals;
   if(data?.submitGraphDelta)proposal=data.submitGraphDelta;
   if(data?.dismissWorkspaceDraft)dismissed=data.dismissWorkspaceDraft;
   if(data?.prepareNamespaceCommitStatement)prepared=data.prepareNamespaceCommitStatement;
   if(data?.publishNamespaceCommit)published=data.publishNamespaceCommit;
   if(data?.verifyEmissionReceipt)receipt=data.verifyEmissionReceipt;
   const name=req.postDataJSON()?.params?.name;
   if(name==='prism_render_media')rendered=value;
   if(name==='prism_run_app')executed=value;
 }
 async function publish({page,origin,subject,request,workspace}){
   let before=await workspace();
   const model=personalFixture(subject),by=id=>page.locator('#'+id);
   await page.goto(origin+'/#scm');
   await by('scm-scope-personal-btn').click();
   await by('scm-personal-refresh-btn').click();
   for(let i=0;!draftKey&&i<100;i++)await page.waitForTimeout(100);
   assert.ok(draftKey&&authorization);
   const initial=before.revision;
   const graphId='rebase-private';
   const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'combined-review',summary:'Check the enrolled workspace',pattern:'pat.independent-verifier-evidence-closure'}}];
   if(promotion){
     const args={action:'put',kind:'graph-delta',visibility:'private',draftId:graphId,expectedRevision:initial,summary:'Review enrolled editor change',operations};
     const response=await request('native','/mcp',{method:'POST',headers:{authorization,'x-uor-draft-key':draftKey,'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:41,method:'tools/call',params:{name:'prism_workspace_draft',arguments:args}})});
     const ack=(await response.json()).result?.structuredContent;
     assert.ok(ack?.stored&&ack.sealed&&ack.durable,ack?.code);
     draftReceipt=ack.rekorUuid;
     assert.match(draftReceipt,/^[0-9a-f]{80}$/);
     before=await promotion.promote(request,workspace);
     await storage?.restart();
     await page.reload();
     await by('scm-scope-personal-btn').click();
     await by('scm-personal-refresh-btn').click();
   }
   const id='hd-v020';
   const res=await request('native','/mcp',{method:'POST',headers:{authorization,'x-uor-draft-key':draftKey,'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:33,method:'tools/call',params:{name:'prism_workspace_draft',
       arguments:{action:'put',draftId:id,prismModel:model,summary:'Personal Prism test'}}})});
   const saved=(await res.json()).result?.structuredContent;
   assert.equal(saved?.stored,true,saved?.code);
   assert.ok(saved.targetNamespace===subject);
   await by('scm-drafts-refresh-btn').click();
   const draft=by('scm-personal-drafts-list').locator('article').filter({hasText:id});
   await draft.waitFor();
   assert.equal(await draft.locator('select').inputValue(),'private');
   await draft.getByRole('button',{name:/Sign & Publish/}).click();
   await page.waitForFunction(()=>/Published|Publish failed/.test(document.querySelector('#scm-personal-status').textContent));
   assert.equal(prepared?.sealed,true);
   assert.equal(published?.published,true);
   assert.ok(published.uri===model.uri&&published.namespace===subject);
   assert.equal(published.sealed,true);
   assert.equal(published.visibility,'private');
   assert.equal(published.version,'0.2.0');
   assert.deepEqual(await workspace(),before);
   await draft.waitFor({state:'detached'});
   await storage?.restart();
   await page.reload();
   await by('scm-scope-personal-btn').click();
   await by('scm-personal-refresh-btn').click();
   await by('scm-personal-prisms-list').locator('article').first().waitFor();
   await by('dock-drawer-toggle').click();
   await by('drawer-personal-grid').getByRole('button',{name:'Pin',exact:true}).click();
   await by('drawer-close-btn').click();
   await by('dock-home-btn').click();
   assert.ok((await by('home-pinned-grid').textContent()).includes(model.uri));
   await by('dock-pinned-slot').getByRole('button',{name:model.prism}).click();
   const stage=by('browser-stage');
   await stage.locator('iframe').waitFor();
   await by('browser-view-app').click();
   await stage.getByRole('button',{name:'bind',exact:true}).click();
   await stage.getByText('State: Bound',{exact:true}).waitFor();
   assert.match(executed.modelKappa,/^blake3:[a-f0-9]{64}$/);
   assert.ok(executed.uri===model.uri&&executed.modelKappa===published.modelKappa&&executed.wasmBytes>0);
   assert.equal(receipt?.verified,true);
   assert.equal(rendered.emissionReceipt.sourceModelKappa,executed.modelKappa);
   assert.equal(executed.executionResult.nextStateName,'Bound');
   assert.equal(await stage.locator('iframe').getAttribute('sandbox'),'');
   assert.ok(await stage.locator('iframe').getAttribute('srcdoc')===rendered.bodyText);
   const mark=await page.evaluate(()=>sessionStorage.getItem('prism.testnet.private.v1'));
   assert.ok(mark);
   for(const secret of [subject,draftKey,published.uri,published.modelKappa,published.commitRevision,authorization])assert.ok(!mark.includes(secret));
   if(promotion)await submit({page,origin,workspace},initial,graphId,operations,before,by);
   console.log('Private publication, verified media and bound application checked');
 }
 async function submit({page,origin,workspace},initial,id,operations,before,by){
   let confirmed=false;
   page.once('dialog',async dialog=>{
     confirmed=dialog.type()==='confirm'&&dialog.message().includes(initial)&&dialog.message().includes(before.revision);
     if(confirmed)await dialog.accept();else await dialog.dismiss();
   });
   await page.goto(origin+'/#scm');
   await by('scm-scope-system-btn').click();
   await by('scm-drafts-refresh-btn').click();
   const card=by('scm-drafts-panel').locator('.card').filter({hasText:id});
   await card.waitFor({timeout:20000});
   // Refresh can replace the terminal status before Playwright's next frame.
   await by('scm-drafts-status').evaluate((element,id)=>{
     delete element.dataset.observedResult;
     const observer=new MutationObserver(records=>{
       for(const record of records)for(const node of record.addedNodes){
         const value=node.textContent;
         if(value.startsWith('Submitted '+id+' ')||value.startsWith('Submit draft failed: ')){
           observer.disconnect();element.dataset.observedResult=value;return;
         }
       }
     });
     observer.observe(element,{childList:true});
   },id);
   await card.getByRole('button',{name:'Sign & Submit to SCM'}).click();
   const status=page.locator('#scm-drafts-status[data-observed-result]');
   await status.waitFor({state:'attached',timeout:90000});
   assert.ok(confirmed);
   const message=await status.getAttribute('data-observed-result');
   assert.ok(message.startsWith('Submitted '),message.replace(/blake3:[a-f0-9]+/g,'[revision]').slice(0,140));
   await card.waitFor({state:'detached'});
   assert.equal(graph.expectedRevision,before.revision);
   assert.deepEqual(graph.operations.slice(0,-1),operations);
   assert.equal(graph.operations.at(-1).payload.allPassed,true);
   assert.ok(proposal.admitted&&proposal.simdVerified);
   assert.ok(dismissed.deleted&&dismissed.durable&&dismissed.draftId===id);
   assert.deepEqual(await workspace(),before);
   const promotions=queue.filter(row=>row.status==='promoted'&&row.candidateRevision===before.revision)
     .map(({status,expectedRevision,candidateRevision,operations})=>({status,expectedRevision,candidateRevision,operations}));
   const chain={initial,parent:before.revision,promotions};
   reviewDraftRebase(initial,chain);
   assert.throws(()=>reviewDraftRebase(initial,{...chain,promotions:[]}));
   const altered=structuredClone(chain);
   altered.promotions[0].operations[0].payload.summary+=' changed';
   assert.throws(()=>reviewDraftRebase(initial,altered));
   const receiptDigest=value=>createHash('sha256').update(value).digest('hex');
   assert.match(proposal.candidateUuid,/^[0-9a-f]{80}$/);
   assert.notEqual(receiptDigest(draftReceipt),receiptDigest(proposal.candidateUuid));
   const matches=queue.filter(row=>row.candidateUuid===proposal.candidateUuid);
   assert.equal(matches.length,1);
   const [queued]=matches;
   assert.equal(queued.targetVersion,'1.54.0');
   assert.equal(queued.expectedRevision,before.revision);
   assert.deepEqual(queued.operations,graph.operations);
   console.log('Rebased submission',queued.targetVersion);
 }
 return {observe,publish,promotion:!!promotion};
}
