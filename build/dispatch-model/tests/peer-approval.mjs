// J-24 on the same enrolled session as the identity probes. A second
// Chromium context submits a graph change to the disposable directory.
import {createPublicKey,verify} from 'node:crypto';
import assert from 'node:assert/strict';
import {fixtureDirectory} from './runtime.mjs';
import {capturedPosts,delayIndex} from './fixtures.mjs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';

function signedPredicate(envelope,expectedKey,post){
 const {publicKeyRaw,payloadType,payloadBase64,signatureBase64}=envelope;
 assert.ok(publicKeyRaw===expectedKey,'Unexpected signer');
 const key=createPublicKey({format:'jwk',key:{kty:'OKP',crv:'Ed25519',x:expectedKey}});
 const bytes=Buffer.from(payloadBase64,'base64');
 const prefix=Buffer.from('DSSEv1 '+Buffer.byteLength(payloadType)+' '+payloadType+' '+bytes.length+' ');
 assert.ok(verify(null,Buffer.concat([prefix,bytes]),key,Buffer.from(signatureBase64,'base64')),'Invalid signature');
 assert.ok(Buffer.from(post.spec.content.envelope.payload,'base64').toString()===payloadBase64,'Ledger payload changed');
 return JSON.parse(bytes).predicate;
}

export function peerApproval(delay=delayIndex){
 let proposal,approval,promotion,delayed,proposer,reviewerKey,blocked=0;
 const order=[],previews=[],envelopes=[];
 let running=false;
 function preview(url,{status,headers}){
   if(running)previews.push([url.searchParams.get('candidate'),status,headers.get('x-uor-candidate-uuid'),
     headers.get('x-uor-candidate-revision'),headers.get('cache-control')]);
 }
 function before({query='',variables},reviewer){
   if(!running)return false;
   if(/deployApprovedRelease|promoteRelease/.test(query)){
     assert.ok(reviewer&&variables?.p===proposal?.candidateUuid);
     blocked++;
     return true;
   }
   const op=query.match(/\b(submitGraphDelta|releaseSigningPayloads|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement)\b/)?.[0];
   if(!op)return false;
   if(op==='submitGraphDelta'){
     assert.ok(!reviewer&&variables.d.publicKeyRaw===proposer,'Wrong proposal signer');
   }else{
     assert.ok(reviewer&&proposal?.candidateUuid&&variables.p===proposal.candidateUuid,'Wrong review target');
     if(op==='submitReleaseSignature')assert.ok(variables.d.publicKeyRaw===reviewerKey,'Wrong approval signer');
     if(op==='preparePromotionStatement'&&!delayed)delayed=delay(approval.approvalUuid);
   }
   if(op==='submitGraphDelta'||op==='submitReleaseSignature')envelopes.push(variables.d);
   order.push(op);
   return false;
 }
 function after({query=''},body,reviewer){
   if(!running)return;
   const data=body.result?.structuredContent?.data;
   if(!reviewer&&data?.submitGraphDelta)proposal=data.submitGraphDelta;
   if(reviewer&&data?.submitReleaseSignature)approval=data.submitReleaseSignature;
   if(reviewer&&query.includes('preparePromotionStatement(')){
     if(data?.preparePromotionStatement)promotion=data.preparePromotionStatement;
     else order.push(body.error?.message??body.result?.structuredContent?.error??'refused');
   }
 }
 async function exercise({workspace,browser,page,origin,subject,accountKey,kernels,serve}){
   const parent=await workspace(),author=await browser.newPage({serviceWorkers:'block'});
   reviewerKey=accountKey;
   running=true;
   const offset=capturedPosts.length;
   const errors=[];
   author.on('pageerror',()=>errors.push('author page error'));
   await author.route('**/*',serve(false));
   try{
     await author.goto(origin+'/#studio');
     proposer=await author.evaluate(async()=>{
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

     assert.ok(proposer&&reviewerKey&&proposer!==reviewerKey);
     const other=kernels.native.publisherDirectory.issuedCertificates.map(row=>row.certificate)
       .filter(cert=>cert.publicKey.raw!==accountKey);
     assert.ok(other.every(cert=>cert.subject!==subject));
     kernels.native.publisherDirectory=fixtureDirectory(...other,
       {subject,publicKey:{raw:accountKey},role:'maintainer'},
       {subject:'uor://studio-reviewer',publicKey:{raw:proposer},role:'contributor'});
     await author.reload();
     await author.waitForFunction(()=>document.getElementById('noti-custody-text').textContent.includes('studio-reviewer'));
     await author.locator('#studio-op-select').selectOption('upsert_concern');
     await author.locator('#studio-schema-fields').getByLabel('summary',{exact:true}).fill('Independent publisher review');
     await author.locator('#studio-eval-btn').click();
     await author.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('admissible'));
     await author.locator('#studio-submit-btn').click();
     await author.waitForFunction(()=>document.getElementById('studio-output').textContent.includes('candidateUuid'),null,{timeout:90000});
     const reviewId=JSON.parse(await author.locator('#studio-output').textContent()).candidateUuid;
     assert.match(reviewId,/^[a-f0-9]{80}$/);
     assert.equal(proposal?.candidateUuid,reviewId);
     assert.ok(proposal.admitted&&proposal.simdVerified);
     assert.deepEqual(errors,[]);
   }finally{await author.context().close()}
   const id=proposal.candidateUuid;
   await page.goto(origin+'/#home');
   await page.goto(origin+'/#scm');
   await page.locator('#scm-scope-system-btn').click();
   await page.locator('#scm-search').fill(id);
   const card=page.locator('#scm-proposals-list article').filter({hasText:id});
   await card.waitFor();
   const start=capturedPosts.length;
   await card.locator('button').click();
   for(let n=0;n<240&&!blocked;n++)await page.waitForTimeout(100);
   assert.deepEqual(order,['submitGraphDelta','releaseSigningPayloads','prepareReleaseApprovalStatement',
     'submitReleaseSignature','preparePromotionStatement','Approval required','preparePromotionStatement']);
   assert.equal(delayed.hidden,1);
   assert.equal(blocked,1);
   assert.equal(start,offset+1);
   assert.equal(capturedPosts.length,start+1);
   assert.equal(envelopes.length,2);
   const delta=signedPredicate(envelopes[0],proposer,capturedPosts[offset]);
   const decision=signedPredicate(envelopes[1],reviewerKey,capturedPosts[start]);
   assert.equal(approval?.approved,true);
   assert.equal(approval.candidateUuid,id);
   assert.equal(promotion?.candidateUuid,id);
   assert.equal(promotion.predecessorRevision,parent.revision);
   assert.equal(delta.expectedRevision,parent.revision);
   assert.equal(approval.releaseKappa,promotion.releaseKappa);
   const {targetVersion,operations}=delta;
   const {approvalUuid,rekorLogIndex:logIndex,releaseKappa}=approval;
   const revision=promotion.targetRevision;
   assert.deepEqual(decision,{candidateUuid:id,releaseKappa,targetVersion,type:'uor.release.approval.v1',
     decision:'approved',candidateRevision:revision});
   assert.match(approvalUuid,/^[a-f0-9]{80}$/);
   assert.ok(Number.isSafeInteger(logIndex)&&operations.length);
   assert.deepEqual(await workspace(),parent);
   const expected=[
     {step:'queue',candidateUuid:id,revision,releaseKappa,status:'approved_ready_to_promote'},
     {step:'preview',status:200,revision},
     {step:'approval',approvalUuid,logIndex},
     {step:'promotion',parent:parent.revision,target:revision,targetVersion,
       operations:'blake3:'+Buffer.from(blake3(Buffer.from(canonical(operations)))).toString('hex')}
   ];
   return {expected,summary:{order,hiddenReads:delayed.hidden,signaturesVerified:2,interceptedDeployments:blocked},check(){
     assert.deepEqual(previews.splice(0),[[id,200,id,revision,'private, no-store']]);
     assert.equal(blocked,1);
     assert.equal(capturedPosts.length,start+1);
   }};
 }
 return {before,after,exercise,preview};
}
