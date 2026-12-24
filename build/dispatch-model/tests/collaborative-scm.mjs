import {canonical} from '../verifier/canonical.mjs';
import {reviewCandidate} from '../verifier/release-statements.mjs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const releaseModels=process.argv.includes('--release-models');
const raw=readFileSync(releaseModels?'build/release-models.json':'build/collaborative-scm.json'),doc=JSON.parse(raw);
const sha=v=>createHash('sha256').update(v).digest('hex');
const origin='https://prism.uor.foundation';
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const directory=fixtureDirectory();
const kernel={...decoded,publisherDirectory:directory,compiled:await host.compileKernel(decoded.wasmBytes)};
const post=async(headers,params)=>{
 const url=new URL('/mcp',origin);
 const req=new Request(url,{method:'POST',headers:{...headers,'content-type':'application/json'},
   body:JSON.stringify({jsonrpc:'2.0',id:26,method:'tools/call',params})});
 return (await (await host.runKernelRequest(kernel,null,req,url)).json()).result.structuredContent;
};
const gql=(query,variables={},headers={})=>post(headers,{name:'execute_graphql',arguments:{query,variables}}).then(r=>r.data);
const parent=(await gql('{ workspace { version revision } }')).workspace.revision;
const previous='f'.repeat(64);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],history=[],events=[];
let simulated=[],mutation,consent=true;
async function author(name){
 const page=await browser.newPage({serviceWorkers:'block'}),subject='uor://'+name;
 page.setDefaultTimeout(11000);
 const actor={page,subject,by:id=>page.locator('#'+id)};
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{actor.question=d.message();if(consent)await d.accept();else await d.dismiss()});
 await page.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url());
   if(url.origin!==origin)return route.abort();
   if(r.method()==='POST'){
     const {params}=r.postDataJSON(),args=params?.arguments,q=args?.query??'';
     if(q.includes('workspaceDrafts(')&&r.headers().authorization){
       actor.headers={authorization:r.headers().authorization,'x-uor-draft-key':args.variables.dk};
     }
     const res=await host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:r.headers(),body:r.postData()}),url);
     const body=await res.json(),data=body.result?.structuredContent?.data;
     if(actor.probe)await actor.probe(data,q);
     if(data?.releaseProposals){
       if(simulated.length)data.releaseProposals.push(...simulated);
       if(mutation==='hide'&&actor.submission)data.releaseProposals=data.releaseProposals.filter(x=>x.candidateUuid!==actor.submission);
       if(actor.submission&&data.releaseProposals.some(x=>x.candidateUuid===actor.submission))events.push('readback');
     }
     if(data?.prepareGraphDeltaStatement){
       actor.prepared=data.prepareGraphDeltaStatement;
       if(mutation==='bytes')actor.prepared.paeBase64='AAAA';
     }
     if(data?.submitGraphDelta){
       actor.submission=data.submitGraphDelta.candidateUuid;
       actor.envelope=args.variables.d;events.push('submitted');
     }
     if(data?.dismissWorkspaceDraft)events.push('dismissed');
     return route.fulfill({status:res.status,json:body});
   }
   const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
   if(!asset)return route.fulfill({status:404,body:'{}'});
   return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
 });
 await page.goto(origin+'/#scm');
 const raw=await page.evaluate(async subject=>{
   const keyPair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
   const publicKeyRaw=(await crypto.subtle.exportKey('jwk',keyPair.publicKey)).x;
   const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('uor-identity-custody-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=reject});
   const tx=db.transaction('keys','readwrite'),store=tx.objectStore('keys');
   store.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);store.put([publicKeyRaw],'vault-index');
   store.put({certificate:{subject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
   await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=reject});
   db.close();return publicKeyRaw;
 },subject);
 directory.issuedCertificates.push(...fixtureDirectory({subject,role:'maintainer',publicKey:{raw}}).issuedCertificates);
 actor.raw=raw;
 await page.reload();
 await page.waitForFunction(n=>document.getElementById('noti-custody-text').textContent.includes(n),name);
 await actor.by('scm-scope-system-btn').click();
 await actor.by('scm-drafts-refresh-btn').click();
 for(let i=0;!actor.headers&&i<100;i++)await page.waitForTimeout(60);
 assert.ok(actor.headers?.['x-uor-draft-key']);
 return actor;
}
const op=(id,summary)=>({op:'upsert_concern',prism:'otel',payload:{id,summary,pattern:'pat.independent-verifier-evidence-closure'}});
async function seal(actor,id,operation,base=parent){
 const ack=await post(actor.headers,{name:'prism_workspace_draft',arguments:{
   action:'put',kind:'graph-delta',visibility:'private',draftId:id,expectedRevision:base,summary:'Review '+id,operations:[operation]}});
 assert.ok(ack.stored&&ack.sealed&&ack.durable,ack.code);
 await actor.page.reload();
 await actor.by('scm-scope-system-btn').click();
 await actor.by('scm-drafts-refresh-btn').click();
 const card=actor.by('scm-drafts-panel').locator('.card').filter({hasText:id});
 await card.waitFor();
 return {actor,id,operation,card,receipt:sha(ack.rekorUuid).slice(0,14)};
}
async function submit({actor,id,operation,card,receipt},failure){
 const {page}=actor;
 events.length=0;actor.submission=null;
 await actor.by('scm-drafts-status').evaluate(node=>{
   window.submissionStatus='';
   new MutationObserver(records=>{for(const r of records)for(const c of r.addedNodes){
     if(/^(Submitted |Submit draft failed)/.test(c.textContent))window.submissionStatus=c.textContent;
   }}).observe(node,{childList:true});
 });
 await card.getByRole('button',{name:'Sign & Submit to SCM'}).click();
 await page.waitForFunction(()=>window.submissionStatus);
 const status=await page.evaluate(()=>window.submissionStatus);
 console.log(id,failure?'expected refusal':'submit');
 if(failure){assert.match(status,failure);await card.waitFor();return}
 assert.match(status,/^Submitted /);
 await card.waitFor({state:'detached'});
 assert.ok(events.indexOf('submitted')>=0&&events.indexOf('readback')>events.indexOf('submitted')&&events.indexOf('dismissed')>events.indexOf('readback'));
 const envelope=actor.envelope;
 assert.equal(envelope.publicKeyRaw,actor.raw);
 const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:actor.raw},format:'jwk'});
 assert.ok(verify(null,Buffer.from(actor.prepared.paeBase64,'base64'),key,Buffer.from(envelope.signatureBase64,'base64')));
 const statement=JSON.parse(Buffer.from(envelope.payloadBase64,'base64')).predicate;
 const queue=(await gql('{ releaseProposals }')).releaseProposals;
 const row=queue.find(x=>x.candidateUuid===actor.submission);
 assert.equal(row.proposerUri,actor.subject);
 assert.deepEqual(row.operations,statement.operations);
 assert.deepEqual(row.operations[0],operation);
 assert.equal(row.expectedRevision,parent);
 history.push({draft:receipt,proposal:sha(row.candidateUuid).slice(0,14),log:row.logIndex,author:sha(actor.raw).slice(0,8),readBeforeDismiss:true});
 return row;
}
async function collaboration(){
 const alice=await author('author-one'),bob=await author('author-two');
 const first=await seal(alice,'first-change',op('shared','first'));
 const privateDrafts=await gql('query($dk:String){workspaceDrafts(draftKey:$dk)}',{dk:bob.headers['x-uor-draft-key']},bob.headers);
 assert.ok(!privateDrafts.workspaceDrafts.drafts.some(r=>r.draftId===first.id));
 const prior=capturedPosts.length;
 mutation='bytes';await submit(first,/signing bytes changed/i);mutation=null;
 assert.equal(capturedPosts.length,prior);
 const a=await submit(first);
 const b=await submit(await seal(bob,'other-change',op('shared','second author')));
 const c=await submit(await seal(alice,'revision-two',op('shared','revised')));
 const queue=(await gql('{ releaseProposals }')).releaseProposals;
 console.log(queue.map(p=>[p.proposerUri,p.status]));
 assert.equal(queue.find(x=>x.candidateUuid===a.candidateUuid).supersededBy,c.candidateUuid);
 assert.ok(queue.some(x=>x.candidateUuid===b.candidateUuid&&x.status==='ready_to_sign'));
 // Recompute from the reviewer's public queue and ledger statement alone.
 const {releaseProposals}=await gql('{ releaseProposals }',{},bob.headers);
 const shared=releaseProposals.find(x=>x.candidateUuid===c.candidateUuid);
 const lookup=await fetch('https://rekor.sigstore.dev/api/v1/log/entries/retrieve',
   {method:'POST',body:JSON.stringify({entryUUIDs:[shared.candidateUuid]})});
 const record=(await lookup.json())[0][shared.candidateUuid];
 const statement=JSON.parse(Buffer.from(record.attestation.data,'base64'));
 const reproduced=reviewCandidate(statement,'uor://uor/containers',shared.expectedRevision,
   shared.operations,shared.summary,shared.targetVersion);
 assert.equal(reproduced.releaseKappa,shared.releaseKappa);
 assert.equal(reproduced.candidateRevision,shared.candidateRevision);
 assert.ok(!canonical(shared).includes(alice.headers['x-uor-draft-key']));
 const refresh=async actor=>{
   await actor.page.reload();await actor.by('scm-scope-system-btn').click();
   await actor.by('scm-validity-filter').selectOption('all');
   await actor.by('scm-proposals-list').locator('article').first().waitFor();
 };
 await refresh(bob);
 const list=bob.by('scm-proposals-list');
 const card=row=>list.locator('article').filter({hasText:row.candidateUuid});
 await card(c).getByText('Review patchset 2').click();
 assert.deepEqual(JSON.parse(await card(c).locator('pre').textContent()).operations,shared.operations);
 await card(a).getByText('Review patchset 1').waitFor();
 await card(b).getByText('Review patchset 1').waitFor();
 const historyRow=operation=>({status:'promoted',candidateRevision:parent,expectedRevision:previous,
   operations:[operation],proposerUri:b.proposerUri,targetVersion:b.targetVersion,logIndex:1,candidateUuid:'e'.repeat(80)});
 const rebased=await seal(alice,'rebase',op('distinct','unrelated change'),previous);
 simulated=[historyRow(op('shared','intervening change'))];
 consent=false;await submit(rebased,/cancelled/);
 assert.ok(alice.question.includes(parent)&&alice.question.includes(previous));
 consent=true;await submit(rebased);
 const clash=await seal(alice,'conflicting',op('shared','overwrite'),previous);
 await submit(clash,/Conflicting edits/);
 simulated=[];
 const resolved=await seal(alice,'resolved',op('shared','merged after conflict review'));
 await submit(resolved);
 const hidden=await seal(bob,'retained',op('retained','require public readback'));
 mutation='hide';
 await submit(hidden,/submission or draft state changed/);
 assert.ok(!events.includes('dismissed'));mutation=null;
 const rule=vm.runInNewContext(readFileSync('src/collaborative-scm.js','utf8')+'\nreviewDecision');
 const approved={...b,status:'approved_ready_to_promote',approvals:[{approverUri:'one'},{approverUri:'one'}]};
 assert.equal(rule(approved,2).promotable,false);
 approved.approvals.push({approverUri:'two'});
 assert.equal(rule(approved,2).promotable,true);
 assert.equal(rule(approved,2).promoted,false);
 assert.equal(rule({...approved,blockers:['unresolved']},2).promotable,false);
 assert.equal(rule({...approved,status:'promoted'},2).promoted,true);
 const row=i=>({...b,logIndex:5000000000+i,candidateUuid:sha('proposal'+i)+'0'.repeat(16),
   summary:'Concurrent '+i,blockers:['pending']});
 simulated=Array.from({length:14},(_,i)=>row(i));
 await refresh(bob);
 await card(row(13)).waitFor();
 assert.equal(await list.locator('article').count(),12);
 assert.equal(await card(row(13)).getByRole('button').isDisabled(),true);
 await list.getByRole('button',{name:'Next'}).click();
 await card(row(0)).waitFor();
 simulated.push(row(14));
 await list.getByRole('button',{name:'Previous'}).click();
 await card(row(14)).waitFor();
 assert.equal(await list.locator('article').count(),12);
 assert.deepEqual(errors,[]);
 writeFileSync(releaseModels?'build/release-collaboration.json':'build/scm-collaboration.json',JSON.stringify({journey:'J-26',bundle:sha(raw),chromium:browser.version(),
   history,series:[1,1,2],reproduced:true,cleanRebase:true,conflictRefused:true,resolutionSubmitted:true,
   alteredSigningBytesRefused:true,missingReadbackRetained:true,distinctApprovalCheck:true,blockerRefused:true,
   pagesChecked:2,refreshAfterInsert:true},null,2)+'\n');
}
try{
 if(releaseModels&&!process.argv.includes('--collaboration')){
   const {reviewInBrowser}=await import('./release-models-browser.mjs');
   await reviewInBrowser({author,seal,submit,op,parent,errors});
 }else await collaboration();
}finally{await browser.close()}
