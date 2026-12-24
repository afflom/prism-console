// Keep the original private draft open across J-24's independently signed promotion.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixtureKey} from './slot-preview.mjs';
import {browserTransport} from './installed-browser.mjs';
import {captureSubject,createSessionRecorder,journeySpec,sealJourneyObservation,sha} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';

export async function reviewDraft(slot,{author,call,initial},store,promote){
 const {installed:installation,image:bundleBytes,origin,gateway=slot.fetch}=slot;
 const {route}=browserTransport({origin,installation,gateway});
 const subject=captureSubject(installation),ledger=subject.ledger;
 const spec=journeySpec(bundleBytes,'J-26-durable-rekor-draft-scm-handoff');
 const sessionRec=createSessionRecorder({bundleBytes,ledger}),readbackRec=createSessionRecorder({bundleBytes,ledger});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   await page.route('**/*',route);
   await sessionRec.attachPage(page,origin);
   await page.goto(origin+'/mcp-manifest.json');
   const publicJwk=author.publicKey.export({format:'jwk'});
   await fixtureKey(page,'fixture-reviewer',{publicJwk,publicKeyRaw:publicJwk.x,privateJwk:author.privateKey.export({format:'jwk'})});
   await page.goto(origin+'/#scm');
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('fixture-reviewer'));
   const query=page.waitForRequest(r=>r.url()===origin+'/mcp'&&r.headers()['x-uor-draft-key']&&r.postData()?.includes('workspaceDrafts'));
   const refresh=page.locator('#scm-drafts-refresh-btn');
   await refresh.click();
   const key=(await query).headers()['x-uor-draft-key'];
   const draftId='graph-handoff-fixture';
   const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}];
   const read=async target=>{
     const result=await call('execute_graphql',{query:'query($dk:String){workspaceDrafts(draftKey:$dk)}',variables:{dk:key}},key,target);
     assert.ok(!result.errors?.length);
     assert.equal(result.data.workspaceDrafts.owner,'uor://fixture-reviewer');
     const state=await call('execute_graphql',{query:'{ workspace { version revision } releaseProposals }',variables:{}},undefined,target);
     assert.ok(!state.errors?.length);
     return {...result.data,...state.data};
   };
   assert.equal((await read(page)).workspace.revision,initial);
   const ack=await call('prism_workspace_draft',{action:'put',kind:'graph-delta',visibility:'private',draftId,
     expectedRevision:initial,summary:'Review graph change',operations},key,page);
   assert.ok(ack.sealed&&ack.durable&&ack.stored);
   await slot.restart();
   const before=await read(page);
   assert.ok(before.workspaceDrafts.drafts.some(d=>d.draftId===draftId));
   console.log('Private draft durable on parent');
   const preview=await promote('Chromium '+browser.version());
   const {promotion}=preview,parent=promotion.candidateRevision;
   assert.equal(promotion.expectedRevision,initial);
   assert.equal((await read(page)).workspace.revision,parent);
   await refresh.click();
   const card=page.locator('#scm-drafts-panel .card').filter({hasText:draftId});
   const button=card.getByRole('button',{name:'Sign & Submit to SCM'});
   await button.evaluate(el=>el.addEventListener('click',event=>{
     if(event.isTrusted)window.__draftClick={event:event.type,tag:el.tagName};
   },{capture:true,once:true}));
   let confirmed=false;
   page.once('dialog',async dialog=>{
     confirmed=dialog.type()==='confirm'&&dialog.message().includes(initial)&&dialog.message().includes(parent);
     if(confirmed)await dialog.accept();else await dialog.dismiss();
   });
   const response=field=>page.waitForResponse(r=>r.url()===origin+'/mcp'&&r.request().postDataJSON()?.params?.arguments?.query?.includes(field+'('),{timeout:90000});
   const [submission,dismissal]=await Promise.all([response('submitGraphDelta'),response('dismissWorkspaceDraft'),button.click()]);
   assert.ok(confirmed);
   const click=await page.evaluate(()=>window.__draftClick);
   assert.equal(click.event,'click');
   const envelope=submission.request().postDataJSON().params.arguments.variables.d;
   const statement=JSON.parse(Buffer.from(envelope.payloadBase64,'base64')).predicate;
   assert.equal(statement.expectedRevision,parent);
   assert.deepEqual(statement.operations.slice(0,operations.length),operations);
   assert.ok(statement.operations.slice(operations.length).every(op=>op.op==='record_otel_signal'));
   const receipt=(await submission.json()).result.structuredContent.data.submitGraphDelta;
   assert.ok(receipt.admitted);
   assert.equal(receipt.status,'ready_to_sign');
   assert.equal(dismissal.status(),200);
   await card.waitFor({state:'detached'});
   await sessionRec.flush();
   // The signing operation starts at a dynamic control, then emits the
   // signed mutation and dismisses the private draft. Bind all three.
   const submitted=sessionRec.operations.get('submitGraphDelta');
   const dismissed=sessionRec.operations.get('dismissWorkspaceDraft');
   for(const step of [submitted,dismissed]){
     assert.equal(step.ok,true,step.operation);
     assert.equal(step.ledgerSha256,ledger.ledgerSha256);
   }
   sessionRec.recordOperation('signAndSubmitDraft',{
     operation:'signAndSubmitDraft',httpStatus:submission.status(),ledgerSha256:ledger.ledgerSha256,
     requestDigest:sha(canonical({click,draft:sha(canonical(ack)),submission:submitted.requestDigest})),
     responseDigest:sha(canonical({submission:submitted.responseDigest,dismissal:dismissed.responseDigest})),
     ok:confirmed&&receipt.admitted&&submitted.ok&&dismissed.ok
   });
   await page.close();
   await slot.restart();
   const cold=await browser.newPage({serviceWorkers:'block'});
   await cold.route('**/*',route);
   await readbackRec.attachPage(cold,origin);
   await cold.goto(origin+'/mcp-manifest.json');
   const after=await read(cold);
   assert.equal(after.workspace.revision,parent);
   assert.ok(!after.workspaceDrafts.drafts.some(d=>d.draftId===draftId));
   const queued=after.releaseProposals.find(r=>r.candidateUuid===receipt.candidateUuid);
   assert.equal(queued.expectedRevision,parent);
   assert.equal(queued.status,'ready_to_sign');
   assert.equal(queued.proposerUri,'uor://fixture-reviewer');
   assert.deepEqual(queued.operations,statement.operations);
   await readbackRec.flush();
   const observed={initial,parent,promotions:[promotion],draftReceiptSha256:sha(canonical(ack)),queuedReceiptSha256:sha(canonical(receipt)),
     checks:[{step:'draft',private:true,durable:true},{step:'revision',parentMatches:true,rebased:true},
       {step:'queue',sameOperations:true},{step:'dismiss',absent:true}]};
   const {row}=sealJourneyObservation({store,subject,spec,sessionRec,readbackRec,observed});
   return {preview,row};
 }finally{await browser.close()}
}
