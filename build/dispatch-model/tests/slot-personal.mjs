// Both sessions start empty and enroll separate disposable owners. Keep the
// draft key, identity, bearer and decrypted model out of persisted receipts.
import {browserTransport} from './installed-browser.mjs';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {personalFixture} from './personal-fixture.mjs';

export async function slotPersonal({bundleBytes,origin,installation,files,engine,gateway}){
 const transport=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation);
 assert.equal(subject.imageSha256,sha(bundleBytes));
 const store={writeCanonical:value=>{
   const bytes=Buffer.from(canonical(value)),hash=sha(bytes);
   files.set(hash,bytes);return {hash,bytes};
 }};
 const root=mkdtempSync(join(tmpdir(),'private-journey-'));
 try{

   const inspect=async()=>{
     const handle='prism-'+randomUUID().slice(0,8),owner='uor://'+handle,model=personalFixture(owner);
     const dir=join(root,randomUUID());
     let ctx,page,rec;
     const by=id=>page.locator('#'+id),errors=[],blocked=[];
     const open=async()=>{
       ctx=await chromium.launchPersistentContext(dir,{executablePath:process.env.CHROMIUM});
       assert.equal(engine,'Chromium '+ctx.browser().version());
       rec=createSessionRecorder({bundleBytes,ledger:subject.ledger});
       page=ctx.pages()[0];
       page.on('pageerror',e=>errors.push(e.message));
       await rec.attachPage(page,origin);
       await ctx.route('**/*',route=>{
         const req=route.request(),url=new URL(req.url());
         if(url.origin!==origin)return route.abort();
         if(/submitGraphDelta|submitReleaseSignature/.test(req.postData()??'')){
           blocked.push(url.pathname);return route.abort();
         }
         return transport.route(route);
       });
     };
     try{
       await open();
       const workspace=async()=>{
         const r=await transport.post(page,{data:{jsonrpc:'2.0',id:33,method:'tools/call',
           params:{name:'execute_graphql',arguments:{query:'{ workspace { version revision } }'}}}});
         assert.equal(r.status(),200);
         rec.observeHeaders(new Headers(r.headers()));
         return (await r.json()).result.structuredContent.data.workspace;
       };
       const before=await workspace();
       assert.ok(before.revision);
       await page.goto(origin+'/#home');
       await by('home-start-onboarding-btn').click();
       await by('onb-handle-input').fill(handle);
       await by('onb-check-handle-btn').click();
       await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
       await by('onb-create-account-btn').press('Enter');
       await by('onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
       await page.reload();
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
       const read=page.waitForRequest(r=>r.url()===origin+'/mcp'&&!!r.headers()['x-uor-draft-key']&&!!r.headers().authorization);
       await page.goto(origin+'/#scm');
       await by('scm-scope-personal-btn').click();
       await by('scm-personal-refresh-btn').click();
       const headers=(await read).headers();
       const res=await transport.post(page,{headers:{authorization:headers.authorization,
         'x-uor-draft-key':headers['x-uor-draft-key']},data:{jsonrpc:'2.0',id:33,method:'tools/call',
           params:{name:'prism_workspace_draft',arguments:{action:'put',draftId:'hd-v020',prismModel:model,summary:'Personal Prism test'}}}});
       assert.equal(res.status(),200);
       rec.observeHeaders(new Headers(res.headers()));
       const stored=(await res.json()).result.structuredContent;
       assert.equal(stored.stored,true,stored.code);
       assert.ok(stored.targetNamespace===owner);
       await by('scm-drafts-refresh-btn').click();
       const draft=by('scm-personal-drafts-list').locator('article').filter({hasText:'hd-v020'});
       await draft.waitFor();
       assert.equal(await draft.locator('select').inputValue(),'private');
       await draft.getByRole('button',{name:/Sign & Publish/}).click();
       await page.waitForFunction(()=>/Published|Publish failed/.test(document.querySelector('#scm-personal-status').textContent));
       await rec.flush();
       const data=key=>rec.rawResults.get(key)?.data;
       assert.equal(data('prepareNamespaceCommitStatement')?.sealed,true);
       const published=data('publishNamespaceCommit');
       assert.equal(published?.published,true);
       assert.ok(published.uri===model.uri&&published.namespace===owner);
       assert.equal(published.sealed,true);
       assert.equal(published.visibility,'private');
       await draft.waitFor({state:'detached'});
       await rec.flush();
       const publishing=rec;
       await ctx.close();
       // Launch from durable owner custody in a separate browser process.
       await open();
       await page.goto(origin+'/#scm');
       await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
       await by('scm-scope-personal-btn').click();
       await by('scm-personal-refresh-btn').click();
       await by('scm-personal-prisms-list').locator('article').first().waitFor();
       await by('dock-drawer-toggle').click();
       await rec.observeView(page,origin,'drawer-personal-grid');
       await by('drawer-personal-grid').getByRole('button',{name:'Pin',exact:true}).click();
       await by('drawer-close-btn').click();
       await by('dock-home-btn').click();
       assert.ok((await by('home-pinned-grid').textContent()).includes(model.uri));
       const response=tool=>page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postDataJSON().params?.name===tool);
       const media=response('prism_render_media'),run=response('prism_run_app');
       await by('dock-pinned-slot').getByRole('button',{name:model.prism}).click();
       const stage=by('browser-stage'),frame=stage.locator('iframe');
       await frame.waitFor();
       // Require a trusted click on the App control even when the pinned
       // launch already selected this tab before the iframe finished loading.
       const app=by('browser-view-app');
       await app.evaluate(button=>{
         button.addEventListener('click',event=>{
           if(event.isTrusted)window.__personalActivation={control:button.id,event:event.type,tag:button.tagName};
         },{once:true,capture:true});
       });
       await app.click();
       const click=await page.evaluate(()=>window.__personalActivation);
       assert.ok(click,'App button did not receive a trusted click');
       rec.recordControl(click.control,click);
       await page.waitForFunction(()=>document.getElementById('browser-view-app').getAttribute('aria-pressed')==='true');
       await stage.getByRole('button',{name:'bind',exact:true}).click();
       await stage.getByText('State: Bound',{exact:true}).waitFor();
       const rendered=(await (await media).json()).result.structuredContent;
       const executed=(await (await run).json()).result.structuredContent;
       assert.ok(executed.uri===model.uri&&executed.modelKappa===published.modelKappa);
       assert.match(executed.modelKappa,/^blake3:[a-f0-9]{64}$/);
       assert.ok(executed.wasmBytes>0);
       assert.ok(rendered.emissionReceipt.sourceModelKappa===published.modelKappa);
       assert.equal(await frame.getAttribute('sandbox'),'');
       assert.ok(await frame.getAttribute('srcdoc')===rendered.bodyText);
       await rec.flush();
       assert.equal(data('verifyEmissionReceipt')?.verified,true);
       assert.deepEqual(await workspace(),before);
       assert.deepEqual(errors,[]);
       assert.deepEqual(blocked,[]);
       return {recorders:{publish:publishing,launch:rec},publish:{visibility:published.visibility,sealed:published.sealed,published:published.published,
         ownerMatches:true,workspace:before.revision,systemWrites:blocked.length},
         launch:{pinned:true,verified:true,sandbox:'',nextState:'Bound',matches:true}};
     }finally{await ctx?.close()}
   };
   const first=await inspect(),second=await inspect();
   return [['publish','J-27-namespace-sovereign-personal-scm'],['launch','J-28-personal-prism-app-launch']].map(([key,id])=>{
     assert.deepEqual(first[key],second[key]);
     const spec=journeySpec(bundleBytes,id);
     return sealJourneyObservation({store,subject,spec,sessionRec:first.recorders[key],readbackRec:second.recorders[key],observed:first[key]}).row;
   });
 }finally{rmSync(root,{recursive:true,force:true})}
}
