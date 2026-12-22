import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtureDirectory,loadHost,boot} from './runtime.mjs';
import {capturedPosts,delayIndex} from './fixtures.mjs';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const proposalReview=process.argv.includes('--proposal-review');
const handoffFiles=process.argv.includes('--handoff-files');
const partRead=process.argv.includes('--handoff-part-read');
const protocol=handoffFiles||partRead||proposalReview||process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed');
const recovery=process.argv.includes('--recovery');
const receipts=sealed||recovery||process.argv.includes('--receipts'),replay=receipts||process.argv.includes('--replay');
const plans=[],resumed=[];
let lost=false;
const recoveryEdit=recovery?(await import('./recovery-inputs.mjs')).define:null;
const path=process.argv.includes('--migration')?'build/bundle.json':handoffFiles?'build/handoff-files-seed.json':partRead?'build/handoff-part-read-seed.json':proposalReview?'build/proposal-review-seed.json':protocol?'build/protocol-seed.json':sealed?'build/sealed-seed.json':recovery?'build/recovery-seed.json':receipts?'build/receipts-seed.json':replay?'build/replay-seed.json':'build/bundle.json';
const doc=JSON.parse(fs.readFileSync(path,'utf8'));
const replays=[];
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'test');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({headless:true});
trial: try {
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
 const errors=[],reads=[],writes=[],changes=[],queue=[];
 const partRequests=[];let legacy=false,indexLag;
 let rebuilds=0,corrupt=false,altered=0,auth,header,graph,prepared,proposal;
 page.setDefaultTimeout(120000);

 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
 let simulatedParent;
 await page.route('**/*',async route=>{
  const request=route.request();const url=new URL(request.url());
  if(url.origin!=='https://prism.uor.foundation')return route.abort();
  if(!['GET','HEAD'].includes(request.method())||(doc.manifest.previewParam&&url.searchParams.has(doc.manifest.previewParam))||doc.manifest.dynamicPaths.includes(url.pathname)||doc.manifest.dynamicPrefixes.some(p=>url.pathname.startsWith(p))){
   if(url.pathname==='/mcp'&&request.method()==='POST'&&request.postDataJSON().params?.arguments?.action==='rebuild_workspace')rebuilds++;
   if(partRead&&url.pathname==='/mcp'&&request.method()==='POST'&&!indexLag){
     const args=request.postDataJSON().params?.arguments;
     if(header&&args?.action==='get_artifact'&&args.recordUuid===header.artifactManifest[0].chunks[0].recordUuid)
       indexLag=delayIndex(args.recordUuid);
   }
   const req=new Request(url,{method:request.method(),body:request.postData()??undefined,headers:request.headers()});
   try{
    const result=await host.runKernelRequest(kernel,null,req,url);
    let body=await result.text();
    if(url.pathname==='/mcp'&&request.method()==='POST'){
      const {name,arguments:args}=request.postDataJSON().params||{};
      const r=JSON.parse(body).result?.structuredContent;
      const q=args?.query||'';
      if(simulatedParent&&q==='{ releaseProposals }'){
        const payload=JSON.parse(body);
        payload.result.structuredContent.data.releaseProposals.push(simulatedParent);
        body=JSON.stringify(payload);
      }
      if(partRead&&q.includes('workspaceDrafts(')&&legacy){
        const payload=JSON.parse(body),drafts=payload.result.structuredContent.data.workspaceDrafts.drafts;
        const d=drafts.find(d=>d.draftId===header.draftId);
        delete d.artifactManifest[0].chunks[0].recordUuid;
        body=JSON.stringify(payload);
      }
      if(partRead&&name==='prism_workspace_draft'&&args?.action==='get_artifact')partRequests.push(args);
      if(receipts&&args?.context?.view==='handoff'&&r?.finish){
        plans.push({summary:args.context.summary,uploads:r.uploads?.length,expected:r.uploadCount,binding:r.binding,header:r.finish.arguments});
      }
      if(replay&&name==='prism_verify_testnet'&&args?.revision){
        assert.equal(r?.replay?.matched,true);
        assert.equal(r.releaseReady,false);
        assert.equal(r.standards.allPassed,false);
        assert.equal(r.reviewSubjectBlake3,args.revision.reviewSubjectBlake3);
        replays.push({request:args,observation:r});
        console.log('Reviewed',r.reviewSubjectBlake3);
      }
      if(name==='prism_workspace_draft'&&r?.stored){
        writes.push({action:args.action,record:r.rekorUuid,private:r.sealed,durable:r.durable});
        if(args.action==='put')header=args;
        auth=request.headers();
      }
      if(recovery&&name==='prism_workspace_draft'){
        if(args.action==='put_artifact'&&writes.length===3&&!lost){
          lost=true;
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
            jsonrpc:'2.0',id:request.postDataJSON().id,result:{isError:true,structuredContent:{code:'RECEIPT_LOST'}}})});
        }
        if(args.action==='resume_artifact'&&r?.found)resumed.push(r.rekorUuid);
      }
      if(name==='prism_encode_uorc_stage'||/stageReleaseArtifact|prepareKernelHead|submitGraphDelta|dismissWorkspaceDraft/.test(q))changes.push(name==='execute_graphql'?q.match(/stageReleaseArtifact|prepareKernelHead|submitGraphDelta|dismissWorkspaceDraft/)[0]:name);
      if(q.includes('workspaceDrafts('))queue.push(r?.data?.workspaceDrafts?.drafts?.map(d=>d.draftId));
      if(q.includes('prepareGraphDeltaStatement')){
        graph=args.variables;
        const pg=r?.data?.prepareGraphDeltaStatement;
        if(pg){prepared=JSON.parse(Buffer.from(pg.payloadBase64,'base64'));console.log('prepared',Object.keys(prepared.predicate),pg.payloadType)}
      }
      if(q.includes('submitGraphDelta('))proposal=r?.data?.submitGraphDelta?.candidateUuid;
      const row=r?.data?.workspaceDraftArtifact||(name==='prism_workspace_draft'&&args?.action==='get_artifact'?r:null);
      if(row?.found&&(!recovery||header)){
        reads.push(row.rekorUuid);
        if(corrupt&&row.path===(handoffFiles?'/brand-theme.css':'/manager-app.js')){
          const content=row.contentBase64;
          body=body.replaceAll(content,(content[0]==='A'?'B':'A')+content.slice(1));
          altered++;
        }
      }
    }
    return route.fulfill({status:result.status,contentType:result.headers.get('content-type')||'application/json',body});
   }catch{return route.fulfill({status:503,body:'{}'})}
  }
  const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!asset)return route.fulfill({status:404,body:'{}'});
  return route.fulfill({status:200,contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 await page.goto('https://prism.uor.foundation/#compiler');

 const raw=await page.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://afflom',publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 });
 kernel.publisherDirectory=fixtureDirectory({subject:'uor://afflom',publicKey:{raw},role:'maintainer'});
 const open=async()=>{
   await page.reload();
   await page.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('afflom'),null,{timeout:7000});
   await page.locator('#workspace-editor summary').click();
 };
 const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}];
 const status=page.locator('#workspace-status');
 const action=async(id)=>{
  await page.locator('#workspace-'+id).click();
  await page.waitForFunction(()=>!/^Checking|^Saving encrypted/.test(document.getElementById('workspace-status').textContent),null,{timeout:replay?180000:105000});
  const result=await status.textContent();console.log(result);return result;
 };
 const chooseRecovery=async()=>{
   await page.locator('#workspace-target').selectOption('defineContract/record');
   await page.locator('#workspace-field').selectOption(recoveryEdit.value);
   await page.locator('#workspace-value').fill(recoveryEdit.control);
 };
 await open();
 if(handoffFiles){
   await page.locator('#workspace-target').selectOption('setHandoffFile/include');
   await page.locator('#workspace-value').fill('/brand-theme.css');
 }else if(recovery)await chooseRecovery();
 else if(replay&&!sealed){
   await page.locator('#workspace-target').selectOption('defineProjection/drawer.core');
   await page.locator('#workspace-value').fill(receipts?'prism-studio':'prism-testnet');
 }else await page.locator('#workspace-value').fill('SCM Δ');
 assert.match(await action('preview'),/^Previewed/);
 const edit=JSON.parse(await page.locator('#comp-output').textContent());
 if(handoffFiles)assert.deepEqual(edit.operations,[{op:'setHandoffFile',control:'include',value:'/brand-theme.css'}]);
 if(recovery)assert.deepEqual(edit.operations,[recoveryEdit]);
 await page.locator('#workspace-summary').fill('Review a Testnet model edit');
 const input=page.locator('#workspace-operations');
 await input.fill(JSON.stringify([{op:'record_otel_signal',payload:{prism:'testnet'}}]));
 assert.match(await action('handoff'),receipts?/^Remove supplied Testnet telemetry[.]$/:/VERIFIER_OWNED_TELEMETRY/);
 await input.fill(JSON.stringify(operations));
 assert.match(await action('handoff'),/^Review the changes/);
 await page.locator('#workspace-summary').fill('Confirm a Testnet model edit');
 assert.match(await action('handoff'),/^Review the changes/);
 assert.equal(capturedPosts.length,0);
 if(recovery){
   const journal=page.locator('#workspace-recovery');
   assert.match(await action('handoff'),/RECEIPT_LOST/);
   assert.equal(capturedPosts.length,3);assert.ok(!header);
   const ref=await journal.inputValue();
   assert.deepEqual(ref.split('@'),[plans[1].header.draftId,writes[0].record,writes[1].record,'?']);
   await open();await chooseRecovery();
   assert.match(await action('preview'),/^Previewed/);
   assert.deepEqual(JSON.parse(await page.locator('#comp-output').textContent()),edit);
   await page.locator('#workspace-summary').fill('Confirm a Testnet model edit');
   await input.fill(JSON.stringify(operations));
   await journal.fill(ref);
   assert.match(await action('handoff'),/^Review the changes/);
   const review=JSON.parse(await page.locator('#comp-output').textContent());
   assert.equal(review.recoverParts,3);
   assert.deepEqual(plans[2],plans[1]);
   assert.equal(capturedPosts.length,3);
 }
 assert.match(await action('handoff'),/^Saved SCM draft/);
 if(recovery){
   assert.deepEqual(resumed,writes.slice(0,3).map(x=>x.record));
   assert.equal(await page.locator('#workspace-recovery').inputValue(),'');
   assert.equal(capturedPosts.length,plans[1].uploads+1);
   console.log('Three stored parts recovered after reload, including the lost receipt');
 }
 if(receipts){
   assert.deepEqual((recovery?plans.slice(0,2):plans).map(p=>p.summary),['Review a Testnet model edit','Confirm a Testnet model edit']);
   assert.ok(plans.every(p=>p.uploads===p.expected&&p.uploads>0));
   assert.notEqual(plans[0].header.draftId,plans[1].header.draftId);
   const copy=structuredClone(header);
   for(const file of copy.artifactManifest)for(const part of file.chunks)delete part.recordUuid;
   assert.deepEqual(copy,plans[1].header);
   assert.equal(plans[1].binding.bundleBlake3,edit.bundle);
   console.log('Confirmed the reviewed plan without regeneration');
 }
 const posts=capturedPosts.length;
 assert.equal(writes.length,posts);assert.ok(writes.every(r=>r.private&&r.durable));
 const parts=header.artifactManifest.flatMap(f=>f.chunks.map(c=>c.recordUuid));
 assert.deepEqual(writes.slice(0,-1).map(r=>r.record),parts);
 assert.equal(header.releaseKappa,edit.bundle);assert.equal(header.candidateRevision,edit.source);
 await page.goto('https://prism.uor.foundation/#scm');
 await page.reload();
 const refresh=page.locator('#scm-drafts-refresh-btn'),scm=page.locator('#scm-drafts-status');
 const review=page.getByRole('button',{name:'Review build'});
 await refresh.click();
 await page.waitForTimeout(800);
 console.log('queue',queue.at(-1),await scm.textContent());
 const card=page.locator('#scm-drafts-panel .card').filter({hasText:header.draftId});
 const inspect=async()=>{
  await review.click();
  await page.waitForFunction(()=>[...document.querySelectorAll('#scm-drafts-panel button')].some(b=>b.textContent==='Review build'&&!b.disabled),null,{timeout:replay?195000:115000});
  const s=await card.locator(':scope > pre').textContent();console.log(s);return s;
 };
 const output=await inspect();
 assert.match(output,/^Reproduced/);
 assert.ok(output.includes(edit.bundle)&&output.includes(edit.kernel));
 assert.deepEqual(reads,parts);
 if(handoffFiles){
   const files=header.artifactManifest.map(f=>f.path);
   assert.deepEqual(files,['/workspace/edit.json','/artifacts/console-ui-model.json','/manager-app.js','/brand-theme.css']);
   corrupt=true;const refusal=await inspect();assert.match(refusal,/Part digest mismatch \/brand-theme\.css/);
   assert.equal(altered,1);assert.deepEqual(errors,[]);assert.deepEqual(changes,[]);assert.equal(capturedPosts.length,posts);
   fs.writeFileSync('build/handoff-files-browser.json',JSON.stringify({scope:'Graphical compiler and SCM in Chromium on an isolated ledger',
     installation:createHash('sha256').update(fs.readFileSync(path)).digest('hex'),operations:edit.operations,bundle:edit.bundle,
     files,parts:parts.length,recovered:output,changedFile:refusal,reviewWrites:capturedPosts.length-posts,releaseReady:false},null,2)+'\n');
   break trial;
 }
 if(partRead){
   assert.deepEqual(partRequests.map(a=>a.recordUuid),parts);
   assert.equal(indexLag.hidden,1);
   // An unpinned legacy lookup gets the ordinary index result.
   const first=partRequests[0],{recordUuid,...indexed}=first;
   const url=new URL('https://prism.uor.foundation/mcp');
   delayIndex(recordUuid);
   const response=await host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:auth,body:JSON.stringify({
     jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_workspace_draft',arguments:indexed}})}),url);
   assert.equal((await response.json()).result.structuredContent.found,false);
   legacy=true;
   const refreshed=page.waitForResponse(r=>r.url().endsWith('/mcp')&&r.request().postDataJSON()?.params?.arguments?.query?.includes('workspaceDrafts('));
   await refresh.click();await refreshed;
   await page.waitForFunction(()=>/^1 system draft/.test(document.querySelector('#scm-drafts-status')?.textContent));
   const legacyOutput=await inspect();assert.match(legacyOutput,/^Reproduced/);
   assert.deepEqual(partRequests.slice(parts.length).map(a=>a.recordUuid),[undefined,...parts.slice(1)]);
   corrupt=true;const refusal=await inspect();assert.match(refusal,/Review stopped · Part digest mismatch/);
   assert.equal(altered,1);assert.deepEqual(errors,[]);assert.deepEqual(changes,[]);assert.equal(capturedPosts.length,posts);
   fs.writeFileSync('build/handoff-part-read-browser.json',JSON.stringify({scope:'SCM reload and review on isolated Chromium and ledger',
     bundleSha256:createHash('sha256').update(fs.readFileSync(path)).digest('hex'),privateParts:parts.length,
     filePaths:header.artifactManifest.map(f=>f.path),pinnedReview:output,legacyReview:legacyOutput,
     recoveredFromDelayedIndex:indexLag.hidden===1,changedBytes:refusal,reviewWrites:capturedPosts.length-posts,releaseReady:false},null,2)+'\n');
   break trial;
 }
 await card.locator('details summary').click();
 assert.deepEqual(JSON.parse(await card.locator('details pre').textContent()).operations,operations);
 await card.locator('details summary').click();
 await page.locator('#scm-drafts-panel').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await page.waitForFunction(()=>{
  const dock=document.querySelector('#prism-favorites-dock').getBoundingClientRect();
  const panel=document.querySelector('#scm-drafts-panel').getBoundingClientRect();
  return panel.bottom<dock.top;
 });
 if(!replay)await page.locator('#scm-drafts-panel').screenshot({path:'build/handoff.png'});
 corrupt=true;
 const refusal=await inspect();assert.match(refusal,/Review stopped · Part digest mismatch/);assert.equal(altered,1);
 corrupt=false;
 const sign=async c=>{
  // Refresh can replace the confirmation before Playwright's next frame.
  // Observe only new status writes for this submission, including a text
  // node added and replaced within the same task.
  await scm.evaluate((node,id)=>{
    window.handoffStatus=null;
    const observer=new MutationObserver(records=>{
      for(const record of records)for(const item of record.addedNodes){
        const value=item.textContent;
        if(value.startsWith('Submitted '+id+' ')||value.startsWith('Submit draft failed: ')){
          window.handoffStatus=value;
          observer.disconnect();
          return;
        }
      }
    });
    observer.observe(node,{childList:true});
  },c===card?header.draftId:graphId);
  await c.getByRole('button',{name:'Sign & Submit to SCM'}).click();
  const status=await page.waitForFunction(()=>window.handoffStatus,null,{timeout:replay?300000:180000});
  const msg=await status.jsonValue();console.log(msg);return msg;
 };
 const hold=await sign(card);
 assert.match(hold,/Independent verification pending/);
 assert.equal(capturedPosts.length,posts);
 assert.deepEqual(changes,[]);
 assert.deepEqual(errors,[]);
 const graphId='graph-handoff-fixture';
 const url=new URL('https://prism.uor.foundation/mcp');
 const initial='f'.repeat(64);
 const create={action:'put',kind:'graph-delta',visibility:'private',draftId:graphId,expectedRevision:initial,summary:'Review graph change',operations};
 const put=await host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:auth,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_workspace_draft',arguments:create}})}),url);
 const ack=(await put.json()).result?.structuredContent;
 assert.ok(ack?.sealed&&ack?.durable&&ack.stored,JSON.stringify(ack).slice(0,240));
 await refresh.click();
 const small=page.locator('#scm-drafts-panel .card').filter({hasText:graphId});
 await small.waitFor();
 // Rebase against an explicit prior promotion, as in the #29 queue fixture.
 const integrated=process.env.PRISM_REVIEW_IMAGE==='runtime-integration';
 let confirmed=false;
 if(integrated){
   const parent=doc.manifest.parentRevision||requireParent();
   simulatedParent={status:'promoted',candidateRevision:parent,expectedRevision:initial,
     operations:[{...operations[0],payload:{...operations[0].payload,id:'unrelated-change'}}],
     proposerUri:'uor://other',targetVersion:'1.52.0',logIndex:1,candidateUuid:'e'.repeat(80)};
   page.once('dialog',async dialog=>{
     confirmed=dialog.type()==='confirm'&&dialog.message().includes(initial)&&dialog.message().includes(parent);
     if(confirmed)await dialog.accept();else await dialog.dismiss();
   });
 }
 const submitted=await sign(small);
 simulatedParent=undefined;
 if(integrated)assert.ok(confirmed,'Expected explicit rebase confirmation');
 assert.match(submitted,/^Submitted/);
 assert.ok(proposal);
 assert.notEqual(initial,graph.expectedRevision);
 assert.equal(graph.expectedRevision,doc.manifest.parentRevision||requireParent());
 assert.equal(prepared.predicate.expectedRevision,graph.expectedRevision);
 assert.deepEqual(prepared.predicate.operations,graph.operations);
 assert.deepEqual(graph.operations.slice(0,-1),operations);
 const signal=graph.operations.at(-1);
 assert.equal(signal.payload.prism,'testnet');
 assert.equal(signal.payload.allPassed,true);
 assert.deepEqual(changes,['submitGraphDelta','dismissWorkspaceDraft']);
 await refresh.click();
 await small.waitFor({state:'detached'});
 assert.deepEqual(queue.at(-1),[header.draftId]);
 assert.deepEqual(errors,[]);
 function requireParent(){return JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).parentRevision}
 const previousPosts=capturedPosts.length,previousChanges=changes.length;
 await page.goto('https://prism.uor.foundation/#testnet');
 await page.locator('#testnet-run-btn').click();
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:120000});
 const suite=JSON.parse(await page.locator('#testnet-output').textContent());
 const diagnostics=suite.results.filter(r=>/^J-(26-durable|29-zero-host)/.test(r.id));
 console.log('Handoff observations',JSON.stringify(diagnostics));
 assert.equal(diagnostics.length,2);
 assert.equal(diagnostics[0].pass,true);
 assert.equal(diagnostics[1].pass,false);
 assert.equal(suite.allPassed,false);
 assert.equal(previousPosts,capturedPosts.length);assert.equal(changes.length,previousChanges);
 assert.deepEqual(errors,[]);
 const report={
  diagnostics,
  bundleSha256:createHash('sha256').update(fs.readFileSync(path)).digest('hex'),
  observations:[
    {id:'J-26-durable-rekor-draft-scm-handoff',scope:'Isolated Chromium, disposable certificate and simulated ledger',
      steps:['scm-drafts-refresh-btn','workspaceDrafts','signAndSubmitDraft',...changes],initial,parent:graph.expectedRevision,queued:proposal,receipt:ack.rekorUuid,
      dismissed:!queue.at(-1).includes(graphId),operations,witness:signal.payload},
    {id:'J-29-zero-host-web-agent-release-handoff',scope:'Partial. Simulated ledger and Chromium through byte comparison and release refusal only',
      steps:['prism_workspace_draft(put_artifact)','prism_workspace_draft(put)','workspaceDrafts','workspaceDraftArtifact'],
      edit,manifest:header.artifactManifest,parent:header.expectedRevision,records:parts,review:output,refusal,hold,posts,assets:Object.keys(doc.assets).length}
  ]};
 if(replay){
   assert.equal(replays.length,1);
   report.replay=replays[0];
 }
 if(receipts)report.reviewed=plans.map(({summary,uploads,binding,header})=>({summary,uploads,subject:binding.reviewSubjectBlake3,id:header.draftId}));
 if(recovery)report.recovery={lost,resumed};
 fs.writeFileSync(proposalReview?'build/proposal-review-handoff.json':protocol?'build/protocol-handoff.json':sealed?'build/sealed-handoff.json':recovery?'build/recovery-handoff.json':receipts?'build/receipts-handoff.json':replay?'build/replay-handoff.json':'build/handoff-report.json',JSON.stringify(report,null,2)+'\n');
 console.log('Private SCM review, tampered part refusal, unapproved release hold and isolated signed graph rebase passed');
}finally{await browser.close()}
