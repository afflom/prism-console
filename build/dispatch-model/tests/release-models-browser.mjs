import assert from 'node:assert/strict';
import {capturedPosts} from './fixtures.mjs';
import {reviewCandidate} from '../verifier/release-statements.mjs';

export async function reviewInBrowser({author,seal,submit,op,parent,errors}){
 const actor=await author('release-review');
 const {page,by}=actor;
 const draft=await seal(actor,'review-draft',op('scm-review','Reviewed draft'));
 let mutation,armed=false;
 actor.probe=async(data,query)=>{
   if(data?.prepareGraphDeltaStatement){
     armed=true;
     const p=data.prepareGraphDeltaStatement;
     if(mutation==='bytes')p.paeBase64='AAAA';
     if(mutation==='subject')p.statement.subject[1].name+='other';
     if(mutation==='artifact')p.statement.predicate.stagedArtifacts=[{kind:'kernel-head'}];
     if(mutation==='edit')await by('studio-payload-input').fill('[]');
   }
   if(armed&&query==='{workspace{revision version}}'){
     if(mutation==='parent')data.workspace.revision='0'.repeat(64);
     armed=false;
   }
 };
 const edits=['bytes','subject','artifact','parent'];
 const writes=capturedPosts.length;
 for(mutation of edits){
   armed=false;
   await submit(draft,mutation==='parent'?/Stale proposal parent/:/signing bytes changed/);
   assert.equal(capturedPosts.length,writes);
 }
 mutation=null;
 const row=await submit(draft);
 const inspect=()=>{
   const doc=JSON.parse(Buffer.from(actor.envelope.payloadBase64,'base64'));
   const v=doc.predicate;
   const result=reviewCandidate(doc,'uor://uor/containers',parent,v.operations,v.summary,'1.53.0');
   assert.equal(actor.envelope.payloadBase64,actor.prepared.payloadBase64);
   return result;
 };
 assert.equal(inspect().releaseKappa,row.releaseKappa);
 console.log('SCM',row.candidateRevision);
 await page.goto('https://prism.uor.foundation/#studio');
 await page.locator('#studio-raw-details > summary').click();
 const input=by('studio-payload-input'),output=by('studio-output');
 const operations=[op('studio-review','Studio α')];
 const send=async fault=>{
   mutation=fault;armed=false;
   await input.fill(JSON.stringify(operations));
   await output.evaluate(el=>el.textContent='waiting');
   await by('studio-submit-btn').click();
   await page.waitForFunction(()=>document.getElementById('studio-output').textContent!=='waiting');
   return output.textContent();
 };
 const prior=capturedPosts.length;
 for(const fault of [...edits,'edit']){
   const answer=await send(fault);
   assert.match(answer,fault==='parent'?/Stale proposal parent/:fault==='edit'?/Graph changed/:/signing bytes changed/);
   assert.equal(capturedPosts.length,prior);
 }
 const answer=JSON.parse(await send(null));
 assert.ok(answer.candidateUuid);
 assert.equal(capturedPosts.length,prior+1);
 assert.equal(inspect().releaseKappa,answer.releaseKappa);
 assert.deepEqual(actor.prepared.statement.predicate.operations.slice(0,-1),operations);
 assert.deepEqual(errors,[]);
 console.log('Studio',answer.candidateRevision);
}
