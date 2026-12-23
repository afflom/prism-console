// Use the enrolled holder in the same tab and the same in-memory native
// worker. Keep credentials, decrypted draft and receipt bodies in memory.
import assert from 'node:assert/strict';
import {personalFixture} from './personal-fixture.mjs';

export function peerPersonal(){
 let draftKey,authorization,prepared,published,receipt,rendered,executed;
 function observe(req,reply){
   const headers=req.headers();
   if(headers['x-uor-draft-key']&&headers.authorization){
     draftKey=headers['x-uor-draft-key'];
     authorization=headers.authorization;
   }
   const value=reply.result?.structuredContent,data=value?.data;
   if(data?.prepareNamespaceCommitStatement)prepared=data.prepareNamespaceCommitStatement;
   if(data?.publishNamespaceCommit)published=data.publishNamespaceCommit;
   if(data?.verifyEmissionReceipt)receipt=data.verifyEmissionReceipt;
   const name=req.postDataJSON()?.params?.name;
   if(name==='prism_render_media')rendered=value;
   if(name==='prism_run_app')executed=value;
 }
 async function publish({page,origin,subject,request,workspace}){
   const before=await workspace();
   const model=personalFixture(subject),by=id=>page.locator('#'+id);
   await page.goto(origin+'/#scm');
   await by('scm-scope-personal-btn').click();
   await by('scm-personal-refresh-btn').click();
   for(let i=0;!draftKey&&i<100;i++)await page.waitForTimeout(100);
   assert.ok(draftKey&&authorization);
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
   console.log('Private publication, verified media and bound application checked');
 }
 return {observe,publish};
}
