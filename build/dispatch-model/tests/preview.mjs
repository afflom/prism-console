// This journey stops at the promotion statement. Never deliver a deployment request.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {capturedPosts,delayIndex} from './fixtures.mjs';
const origin='https://prism.uor.foundation';
export function previewFixture(){
 let allowed=null,approval,ready,blocked=0,delayed=false;
 const events=[];
 const envelopes={};
 return {
  before(params){
    const {query='',variables}=params?.arguments??{};
    if(query.includes('submitGraphDelta('))envelopes.proposal=variables.d;
    if(query.includes('submitReleaseSignature('))envelopes.approval=variables.d;
    const op=query.match(/\b(releaseSigningPayloads|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement|deployApprovedRelease|promoteRelease)\(/)?.[1];
    if(!op)return;
    if(!allowed||variables?.p!==allowed)return 'unexpected';
    if(op==='deployApprovedRelease'||op==='promoteRelease'){blocked++;return 'blocked'}
    if(op==='preparePromotionStatement'&&!delayed){
      delayIndex(approval.approvalUuid);delayed=true;
    }
    events.push(op);
  },
  after(q,reply,error){
    if(!allowed)return;
    if(q.includes('submitReleaseSignature('))approval=reply?.data?.submitReleaseSignature;
    if(q.includes('preparePromotionStatement(')){
      if(reply?.data?.preparePromotionStatement)ready=reply.data.preparePromotionStatement;
      else events.push(error);
    }
  },
  async test({page,current,first,bundleSha256,reportPath='build/preview-report.json'}){
    const second=current().find(x=>x.status==='ready_to_sign');
    assert.ok(second);
    const {candidateUuid,candidateRevision,expectedRevision,releaseKappa,operations}=second;
    const count=capturedPosts.length;
    const url=origin+'/?candidate='+candidateUuid;
    const invalid=await page.evaluate(async inputs=>Promise.all(inputs.map(async path=>{
      const r=await fetch(path);return [r.status,r.headers.get('x-uor-candidate-revision'),(await r.text()).length];
    })),['/?candidate=preview','/?candidate='+first,'/?candidate='+'a'.repeat(80),url+'&candidate='+first]);
    assert.deepEqual(invalid,[[400,null,0],[404,null,0],[404,null,0],[400,null,0]]);
    const resp=await page.goto(url+'#scm');
    assert.equal(resp.status(),200);
    const headers=await resp.allHeaders();
    assert.equal(headers['x-uor-candidate-revision'],candidateRevision);
    assert.equal(headers['x-uor-candidate-uuid'],candidateUuid);
    assert.equal(headers['cache-control'],'private, no-store');
    await page.locator('#graph-preview pre').waitFor({state:'visible'});
    const preview=JSON.parse(await page.locator('#graph-preview pre').textContent());
    assert.deepEqual(preview.operations,operations);
    assert.equal(preview.revision,candidateRevision);
    assert.equal(preview.parent,expectedRevision);
    assert.equal(preview.releaseKappa,releaseKappa);
    await page.waitForFunction(id=>document.getElementById('scm-proposals-list').innerText.includes(id)&&
      document.getElementById('noti-custody-text').textContent.includes('queue-reviewer'),candidateUuid);
    assert.equal(capturedPosts.length,count);
    allowed=candidateUuid;
    await page.locator('#scm-sign-top-btn').click();
    for(let i=0;i<120&&!blocked;i++)await page.waitForTimeout(100);
    if(!blocked||!ready||events.length!==6)console.log('SCM test',events,(await page.locator('#scm-sign-status').textContent()).slice(0,170));
    assert.equal(blocked,1);
    assert.equal(approval.approved,true);assert.equal(approval.candidateUuid,candidateUuid);
    assert.equal(approval.releaseKappa,releaseKappa);
    assert.equal(ready.candidateUuid,candidateUuid);assert.equal(ready.predecessorRevision,expectedRevision);
    assert.equal(ready.targetRevision,candidateRevision);
    assert.equal(ready.releaseKappa,releaseKappa);
    assert.equal(capturedPosts.length,count+1);
    assert.deepEqual(events,['releaseSigningPayloads','prepareReleaseApprovalStatement','submitReleaseSignature',
      'preparePromotionStatement',{code:-32002,message:'Approval required'},'preparePromotionStatement']);
    const beforeDiagnostics=capturedPosts.length;
    await page.evaluate(()=>location.hash='testnet');
    const observed=page.waitForResponse(r=>new URL(r.url()).searchParams.has('candidate'),{timeout:150000}).catch(()=>null);
    await page.locator('#testnet-run-btn').click();
    await page.waitForFunction(()=>document.getElementById('testnet-output')?.textContent.includes('uor.testnet.attestation'),null,{timeout:150000});
    const suite=JSON.parse(await page.locator('#testnet-output').textContent());
    const row=suite.results.find(x=>x.id.startsWith('J-24-'));
    assert.equal(row.pass,true,JSON.stringify(row));
    const response=await observed;
    assert.equal(response.url(),url);assert.equal(response.status(),200);
    assert.equal(response.headers()['x-uor-candidate-revision'],candidateRevision);
    assert.equal(capturedPosts.length,beforeDiagnostics);
    const diagnostic={row,source:suite.sourceBlake3,bundle:suite.bundleBlake3,uuid:candidateUuid,status:response.status(),writes:capturedPosts.length-beforeDiagnostics};
    const records=capturedPosts.slice(count-1).map(row=>Buffer.from(Buffer.from(row.spec.content.envelope.payload,'base64').toString(),'base64').toString());
    assert.equal(Buffer.from(envelopes.proposal.payloadBase64,'base64').toString(),records[0]);
    assert.equal(Buffer.from(envelopes.approval.payloadBase64,'base64').toString(),records[1]);
    const steps=['/?candidate=preview','#scm','submitReleaseSignature','waitForCausalWrite','preparePromotionStatement'];
    console.log('Candidate preview, stale preview refusal and delayed approval retry passed. Test deployment intercepted.');
    fs.writeFileSync(reportPath,JSON.stringify({bundleSha256,id:'J-24-race-free-causal-consistency-and-preview',steps,
      scope:'Chromium graph preview, disposable approver and simulated ledger with delayed indexing. Deployment intercepted.',
      diagnostic,preview,invalid,events,blocked,envelopes,approval:approval.approvalUuid,writes:capturedPosts.length-count,
      target:ready.targetRevision,predecessor:ready.predecessorRevision,release:ready.releaseKappa},null,2));
  }
 };
}
