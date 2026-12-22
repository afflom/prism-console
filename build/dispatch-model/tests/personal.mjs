import {expectedBundle} from './probe-subject.mjs';
import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256,expectedBundle);
const probe=edgeProbe(bundleSha256,true,true);
const checks=[];
const envelopes={};
let simulatedParent;
let graph,proposal,dismissed,approved,reviewId,promotion,blocked=0;
const browser=await chromium.launch({headless:true});
const errors=[],transcript=[];
async function workspace(){
 const result=await probe.fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:91,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ workspace { version revision } }'}}})});
 return (await result.json()).result.structuredContent.data.workspace;
}
const handle='prism-'+randomUUID().slice(0,8),subject='uor://'+handle;
let auth,account,draftKey,prepared,published,rendered,executed,receipt;
async function session(name){
 const context=await browser.newContext(),page=await context.newPage();
 page.setDefaultTimeout(16000);
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==origin)return route.abort();
  const dynamic=(doc.manifest.previewParam&&u.searchParams.has(doc.manifest.previewParam))||r.method()!=='GET'||doc.manifest.dynamicPaths.includes(u.pathname)||doc.manifest.dynamicPrefixes.some(p=>u.pathname.startsWith(p));
  if(u.pathname!=='/mcp'&&u.pathname!=='/graphql'&&dynamic){
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()??undefined});
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
  }
  if(u.pathname==='/mcp'||u.pathname==='/graphql'){
    if(r.headers()['x-uor-draft-key'])draftKey=r.headers()['x-uor-draft-key'];
    const body=r.postDataJSON();
    const operation=body.params?.arguments?.query||'';
    if(operation.includes("submitGraphDelta(")&&name==="contributor")envelopes.proposal=body.params.arguments.variables.d;
    if(operation.includes("submitReleaseSignature(")&&name==="owner")envelopes.approval=body.params.arguments.variables.d;
    if(/deployApprovedRelease|promoteRelease/.test(operation)){
      blocked++;
      return route.fulfill({status:403,body:'{}'});
    }
    if(/releaseSigningPayloads|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement/.test(operation)){
      assert.equal(name,'owner');
      assert.ok(reviewId&&body.params.arguments.variables?.p===reviewId);
    }
    const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()});
    const text=await res.text();
    const a=JSON.parse(text),data=a.result?.structuredContent?.data;
    const query=body.params?.arguments?.query;
    if(typeof body.id==='string'&&body.id.length===36&&query){
      checks.push({query,status:res.status,authorized:!!r.headers().authorization,returned:Object.keys(data||{})});
    }
    if(data?.submitReleaseSignature)approved=data.submitReleaseSignature;
    if(data?.preparePromotionStatement)promotion=data.preparePromotionStatement;
    if(data?.prepareGraphDeltaStatement)graph=body.params.arguments.variables;
    if(data?.submitGraphDelta)proposal=data.submitGraphDelta;
    if(data?.dismissWorkspaceDraft)dismissed=data.dismissWorkspaceDraft;
    if(data?.prepareNamespaceCommitStatement)prepared=data.prepareNamespaceCommitStatement;
    if(data?.publishNamespaceCommit)published=data.publishNamespaceCommit;
    if(data?.verifyEmissionReceipt)receipt=data.verifyEmissionReceipt;
    if(body.params?.name==='prism_render_media')rendered=a.result?.structuredContent;
    if(body.params?.name==='prism_run_app')executed=a.result?.structuredContent;
    transcript.push([query||body.params?.name||body.method,res.status,Object.keys(data||{})]);
    if(name==='owner'&&data?.registerUserAccount)account=data.registerUserAccount;
    if(name==='owner'&&r.headers().authorization&&data?.userAccount?.account?.subject===subject)auth=r.headers().authorization;
    if(simulatedParent&&query==='{ releaseProposals }'&&Array.isArray(data?.releaseProposals)){
      data.releaseProposals.push(simulatedParent);
      return route.fulfill({status:res.status,contentType:'application/json',body:JSON.stringify(a)});
    }
    return route.fulfill({status:res.status,contentType:'application/json',body:text});
  }
  const a=doc.assets[u.pathname==='/'?'/index.html':u.pathname];
  return a?route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')}):route.fulfill({status:404,body:'{}'});
 });
 await page.goto(origin+'/#home');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 return page;
}
const hdModel = {
  prism: "hyperdimensional-observation",
  title: "Hyperdimensional Observation",
  uri: subject+'/prisms/hyperdimensional-observation',
  operator: subject+'/prisms/hyperdimensional-observation/operator',
  version: "0.2.0",
  visibility: "private",
  facets: {
    humanStakeholder: { goal: "Observe high-dimensional concept spaces" },
    machineStakeholder: { goal: "Deterministic portable WASM state machine" },
    concerns: [{ id: "hdc-fidelity", title: "Maintain superposition fidelity" }],
    threats: [{ id: "cross-ns", control: "Private E2EE namespace isolation" }],
    opl: { objects: ["Vector"], processes: ["Bind"], links: [{ from: "Bind", to: "Vector", label: "produces" }] },
    uml: { initialState: "Unbound", states: ["Unbound", "Bound"], transitions: [{ from: "Unbound", to: "Bound", event: "bind" }] },
    authorization: { policy: "Private owner custody + E2EE draft key" },
    aesthetics: { tokenSet: "w3c.dtcg-1.0", lightCanvas: "oklch(0.972 0.007 84)", darkCanvas: "oklch(0.135 0.010 258)" },
    desiredState: { version: "0.2.0", inSpec: true },
    health: { invariant: "orphans == 0" },
    api: { transport: "https://prism.uor.foundation/mcp", uri: subject+'/prisms/hyperdimensional-observation' },
    standardsProfile: { implementationLevel: "full", conformanceStatus: "verified", catalogArtifact: "/artifacts/standards-catalog.json", standards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"], referencedStandards: ["iso.19450", "omg.uml-2.5", "w3c.wasm-core-1.0"] },
  },
};
try{
 const before=await workspace();
 const page=await session('owner');
 const by=id=>page.locator('#'+id);
 await by('home-start-onboarding-btn').click();
 await by('onb-handle-input').fill(handle);
 await by('onb-check-handle-btn').click();
 await page.waitForFunction(()=>document.querySelector('#onb-handle-status').textContent.includes('is available'));
 await by('onb-create-account-btn').press('Enter');
 await by('onb-tab-2').and(page.locator('[aria-selected=true]')).waitFor();
 assert.equal(account.subject,subject);
 assert.equal(account.onboardingProgress.completedSteps,1);
 await by("onb-bio-input").fill("Private personal workspace");
 await by("onb-visibility-select").selectOption("private");
 await by("onb-save-profile-btn").click();
 await page.waitForFunction(()=>/published/i.test(document.querySelector("#onb-profile-status").textContent));
 await page.reload();
 await page.waitForFunction(h=>document.querySelector('#noti-custody-text').textContent.includes(h),handle);
 for(let i=0;!auth&&i<30;i++)await page.waitForTimeout(150);
 assert.ok(auth,'No authenticated account readback after reload');
 await page.goto(origin+'/#scm');
 await by('scm-scope-personal-btn').click();
 await by('scm-personal-refresh-btn').click();
 for(let i=0;!draftKey&&i<30;i++)await page.waitForTimeout(100);
 assert.ok(draftKey);
 const res=await probe.fetch(origin+'/mcp',{method:'POST',headers:{authorization:auth,'x-uor-draft-key':draftKey,'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:33,method:'tools/call',params:{name:'prism_workspace_draft',arguments:{action:'put',draftId:'hd-v020',prismModel:hdModel,summary:'Personal Prism test'}}})});
 const sc=(await res.json()).result?.structuredContent;
 assert.equal(sc?.stored,true,sc?.code);
 assert.equal(sc.targetNamespace,subject);
 await by('scm-drafts-refresh-btn').click();
 const draft=by('scm-personal-drafts-list').locator('article').filter({hasText:'hd-v020'});
 await draft.waitFor();
 assert.equal(await draft.locator('select').inputValue(),'private');
 await draft.getByRole('button',{name:/Sign & Publish/}).click();
 await page.waitForFunction(()=>/Published|Publish failed/.test(document.querySelector('#scm-personal-status').textContent));
 assert.equal(prepared?.sealed,true);
 assert.equal(published?.published,true);
 assert.equal(published.uri,hdModel.uri);
 assert.equal(published.namespace,subject);assert.equal(published.sealed,true);
 assert.equal(published.visibility,'private');assert.equal(published.version,'0.2.0');
 assert.deepEqual(await workspace(),before);
 assert.ok(!transcript.some(([name])=>name.includes('submitGraphDelta')));
 await draft.waitFor({state:'detached'});
 await page.reload();await by('scm-scope-personal-btn').click();await by('scm-personal-refresh-btn').click();
 await by('scm-personal-prisms-list').locator('article').first().waitFor();
 await by('dock-drawer-toggle').click();
 const grid=by('drawer-personal-grid');
 await grid.getByRole('button',{name:'Pin',exact:true}).click();
 await by('drawer-close-btn').click();
 await by('dock-home-btn').click();
 assert.ok((await by('home-pinned-grid').textContent()).includes(hdModel.uri));
 const pinned=by('dock-pinned-slot').getByRole('button',{name:hdModel.prism});
 await pinned.click();
 const stage=by('browser-stage');
 await stage.locator('iframe').waitFor();
 await by('browser-view-app').click();
 await stage.getByRole('button',{name:'bind',exact:true}).click();
 await stage.getByText('State: Bound',{exact:true}).waitFor();
 assert.match(executed.modelKappa,/^blake3:[a-f0-9]{64}$/);
 assert.equal(executed.uri,hdModel.uri);
 assert.equal(executed.modelKappa,published.modelKappa);
 assert.ok(executed.wasmBytes>0);
 assert.equal(receipt?.verified,true);
 assert.equal(rendered.emissionReceipt.sourceModelKappa,executed.modelKappa);
 assert.equal(executed.executionResult.nextStateName,'Bound');
 assert.equal(await stage.locator('iframe').getAttribute('sandbox'),'');
 assert.deepEqual(errors,[]);
 const media=rendered.emissionReceipt.sourceModelKappa;
 assert.equal(await stage.locator('iframe').getAttribute('srcdoc'),rendered.bodyText);
 const mark=await page.evaluate(()=>sessionStorage.getItem('prism.testnet.private.v1'));
 assert.ok(mark);
 for(const value of [subject,handle,draftKey,account.publicKeyRaw,published.uri,published.modelKappa,published.commitRevision,auth])assert.ok(!mark.includes(value));
 await page.goto(origin+'/#onboarding');await by('onb-tab-3').click();
 await by('onb-prov-google-btn').click();
 const email='same@example.test';
 await by('onb-oidc-email-input').fill(email);
 await by('onb-link-oidc-btn').click();
 const contact=by('onb-linked-list').getByText(/Contact .unverified/);
 await contact.waitFor();
 const nonce=createHash('sha256').update('uor.oidc-link.v1:'+subject+':'+account.publicKeyRaw).digest('hex');
 const claims={iss:'https://accounts.google.com',sub:'fixture-'+handle,aud:'prism-console-web.apps.googleusercontent.com',email,email_verified:true,exp:Math.floor(Date.now()/1000)+600,nonce};
 const part=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const token=part({alg:'RS256'})+'.'+part(claims)+'.fixture';
 probe.seed({token,claims:{...claims,exp:String(claims.exp)}});
 const tokenInput=by('onb-oidc-idtoken-input');
 await tokenInput.fill(token);await by('onb-link-oidc-btn').click();
 const identity=by('onb-linked-list').getByText(/same@example.test .*Verified/);
 await identity.waitFor();
 await tokenInput.fill(token);
 await identity.click();await identity.waitFor({state:'detached'});
 await contact.waitFor();
 await page.waitForFunction(()=>document.querySelector('#onb-oidc-idtoken-input').value==='');
 for(let i=0;i<100&&checks.length<2;i++)await page.waitForTimeout(80);
 await by('onb-tab-4').click();
 await by('onb-test-agent-btn').click();
 await page.waitForFunction(()=>document.getElementById('onb-agent-out').textContent.includes('revocation verified'),null,{timeout:40000});
 // The same enrolled key now receives a maintainer role in the isolated
 // directory. No live service or real account participates in this test.
 probe.grant({subject,key:account.publicKeyRaw,maintainerFixture:true});
 const id='enrolled-graph-review',initial='f'.repeat(64);
 const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'combined-review',summary:'Check the enrolled workspace',pattern:'pat.independent-verifier-evidence-closure'}}];
 async function attempt(id,parent){
 const request={action:'put',kind:'graph-delta',visibility:'private',draftId:id,expectedRevision:parent,summary:'Review enrolled editor change',operations};
 const response=await probe.fetch(origin+'/mcp',{method:'POST',headers:{authorization:auth,'x-uor-draft-key':draftKey,'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:41,method:'tools/call',params:{name:'prism_workspace_draft',arguments:request}})});
 const ack=(await response.json()).result?.structuredContent;
 assert.ok(ack?.stored&&ack.sealed&&ack.durable,ack?.code);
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
 return {card,result:await status.getAttribute('data-observed-result')};
 }
 const integrated=process.env.PRISM_REVIEW_IMAGE==='runtime-integration';
 if(integrated){
   const priorDismissal=dismissed;
   const stale=await attempt('unknown-parent',initial);
   assert.match(stale.result,/Reopen the draft against a known parent/);
   assert.equal(proposal,undefined);
   assert.equal(dismissed,priorDismissal);
   assert.ok(await stale.card.isVisible());
   assert.deepEqual(await workspace(),before);
 }
 let confirmed=false;
 if(integrated){
   // Supply only an unrelated promoted ancestor to the history reader, as in #29.
   simulatedParent={status:'promoted',candidateRevision:before.revision,expectedRevision:initial,
     operations:[{...operations[0],payload:{...operations[0].payload,id:'other-change'}}],
     proposerUri:'uor://other',targetVersion:before.version,logIndex:1,candidateUuid:'e'.repeat(80)};
   page.once('dialog',async dialog=>{
     confirmed=dialog.type()==='confirm'&&dialog.message().includes(initial)&&dialog.message().includes(before.revision);
     if(confirmed)await dialog.accept();else await dialog.dismiss();
   });
 }
 const {card,result:submitted}=await attempt(id,initial);
 simulatedParent=undefined;
 if(integrated)assert.ok(confirmed,'Parent change must be confirmed');
 assert.match(submitted,/^Submitted /);
 await card.waitFor({state:'detached'});
 assert.equal(graph.expectedRevision,before.revision);
 assert.notEqual(graph.expectedRevision,initial);
 assert.deepEqual(graph.operations.slice(0,-1),operations);
 assert.equal(graph.operations.at(-1).payload.allPassed,true);
 assert.equal(proposal.admitted,true);assert.equal(proposal.simdVerified,true);
 assert.equal(dismissed.deleted,true);assert.equal(dismissed.durable,true);
 assert.equal(dismissed.draftId,id);
 assert.deepEqual(await workspace(),before);
 const proposalId=proposal.candidateUuid;
 // An independent contributor signs the proposal used to test approval.
 const author=await session('contributor');
 await author.goto(origin+'/#studio');
 const raw=await author.evaluate(async()=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const open=indexedDB.open('uor-identity-custody-v1',1);open.onsuccess=()=>resolve(open.result);open.onerror=reject});
   const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
   keys.add({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
   keys.put([publicKeyRaw],'vault-index');
   keys.put({certificate:{subject:'uor://studio-reviewer',publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 });

 assert.notEqual(raw,account.publicKeyRaw);
 probe.grant({subject,key:account.publicKeyRaw,maintainerFixture:true,contributorFixture:raw});
 await author.reload();
 await author.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('studio-reviewer'));
 await author.locator('#studio-op-select').selectOption('upsert_concern');
 await author.locator('#studio-schema-fields').getByLabel('summary',{exact:true}).fill('Independent publisher review');
 await author.locator('#studio-eval-btn').click();
 await author.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('admissible'));
 await author.locator('#studio-submit-btn').click();
 await author.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('candidateUuid'),null,{timeout:90000});
 reviewId=JSON.parse(await author.locator('#studio-output').textContent()).candidateUuid;
 assert.match(reviewId,/^[a-f0-9]{80}$/);
 assert.notEqual(reviewId,proposalId);
 await author.context().close();
 await page.goto(origin+'/#home');
 await page.goto(origin+'/#scm');
 await by('scm-scope-system-btn').click();
 await by('scm-search').fill(reviewId);
 await page.waitForFunction(id=>document.getElementById('scm-proposals-list').innerText.includes(id),reviewId);
 await by('scm-sign-top-btn').click();
 for(let i=0;i<180&&!blocked;i++)await page.waitForTimeout(100);
 if(!blocked)console.log('approval',!!approved,!!promotion,(await by('scm-sign-status').textContent()).slice(0,100));
 assert.equal(blocked,1);
 assert.equal(approved.approved,true);
 assert.equal(envelopes.approval.publicKeyRaw,account.publicKeyRaw);
 assert.equal(envelopes.proposal.publicKeyRaw,raw);
 assert.equal(approved.candidateUuid,reviewId);
 assert.equal(promotion.candidateUuid,reviewId);
 assert.equal(promotion.predecessorRevision,before.revision);
 assert.deepEqual(await workspace(),before);
 const start=transcript.length;
 await page.goto(origin+'/#testnet');
 await by('testnet-run-btn').click();
 await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:150000});
 const suite=JSON.parse(await by('testnet-output').textContent());
 const review=suite.results.find(row=>row.id.startsWith('J-24-'));
 assert.equal(review?.pass,true,review?.detail);
 assert.equal(review.evidence.steps[0].candidateUuid,reviewId);
 assert.equal(review.evidence.steps[2].approvalUuid,approved.approvalUuid);
 assert.equal(blocked,1);
 const readbacks=suite.results.filter(x=>/^J-(27-namespace|28-personal)/.test(x.id));
 assert.equal(readbacks.length,2,JSON.stringify(readbacks));
 assert.ok(readbacks.every(x=>x.pass),JSON.stringify(readbacks));
 const calls=transcript.slice(start);
 assert.ok(!calls.some(([name])=>/mutation|submitGraphDelta|prepareNamespaceCommit|prism_workspace_draft/.test(name)));
 console.log('Refusals',suite.results.filter(x=>!x.pass).map(x=>[x.id,x.detail]),suite.missingJourneys);
 assert.equal(suite.passed,36);assert.equal(suite.total,37);assert.equal(suite.allPassed,false);
 assert.deepEqual(suite.missingJourneys,["J-29-zero-host-web-agent-release-handoff"]);
 assert.deepEqual(suite.duplicateJourneys,[]);assert.deepEqual(suite.unexpectedJourneys,[]);
 assert.equal(suite.results.length,36);assert.ok(suite.results.every(row=>row.pass===true));
 const handoff=suite.results.find(x=>x.id.startsWith('J-26-durable'));
 assert.equal(handoff?.pass,true,handoff?.detail);
 console.log('Combined diagnostic',suite.passed,suite.total,suite.missingJourneys,suite.results.filter(x=>!x.pass).map(x=>[x.id,x.detail,x.evidence?.steps?.length]));
 if(process.argv.includes('--migration')){
   const rows=suite.results.map(({id,pass})=>({id,pass}));
   fs.writeFileSync('build/session-journeys.json',JSON.stringify({bundleSha256,rows,missing:suite.missingJourneys}));
 }
 const diagnostic={review,blocked,handoff,readbacks,checks,delegation:suite.results.filter(x=>/^J-3[23]/.test(x.id)),worker:await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),failed:suite.results.filter(row=>!row.pass).map(row=>row.id),namespaceReads:calls.filter(([name])=>name?.includes('namespacePrisms')).length,
  replayed:calls.filter(([name])=>name==='prism_run_app').length,passed:suite.passed,total:suite.total,missing:suite.missingJourneys,allPassed:suite.allPassed};
 assert.deepEqual(errors,[]);
 for(const value of [subject,handle,draftKey,account.publicKeyRaw,published.uri,published.modelKappa,published.commitRevision,auth,token,nonce,email])assert.ok(!JSON.stringify(diagnostic).includes(value));
 const observations=[
  {id:'J-27-namespace-sovereign-personal-scm',steps:['scm-scope-personal-btn','scm-personal-refresh-btn','prepareNamespaceCommitStatement','publishNamespaceCommit','namespacePrisms'],
   scope:'Chromium enrollment, private MCP draft, personal SCM and isolated ledger',system:before,version:published.version,model:published.modelKappa,sealed:published.sealed,visibility:published.visibility},
  {id:'J-28-personal-prism-app-launch',steps:['drawer-personal-grid','browser-view-app','prism_render_media','prism_run_app'],
   scope:'Reloaded private namespace, pinned app, sandbox and execution in Chromium',media,model:executed.modelKappa,wasm:executed.wasmSha256,receiptVerified:receipt.verified,transition:['Unbound','bind',executed.executionResult.nextStateName]}];
 fs.writeFileSync('build/personal-report.json',JSON.stringify({bundleSha256,observations,diagnostic,envelopes},null,2));
 console.log('Personal SCM, private publication and launch passed');
}catch(e){
 const p=browser.contexts()[0].pages()[0];
 console.log('Status', (await p.locator('#scm-drafts-status,#scm-personal-status,#drawer-personal-grid,#browser-stage').allTextContents()).map(s=>s.slice(0,155)),transcript.slice(-5),errors);
 throw e;
}finally{await browser.close();probe.close()}
