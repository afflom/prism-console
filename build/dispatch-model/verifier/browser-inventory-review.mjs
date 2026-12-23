import {selectedOrigin,enrollmentBrowser,combinedEnrollmentBrowser,sharedEnrollmentBrowser} from './combined-origin.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const graphPin='1e4381aeec587bf38a5e178e46071bab59d45a29c2740e9452961136491bf311';

export const signingReview='2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402';
const installations=new Set([sharedEnrollmentBrowser.projected,combinedEnrollmentBrowser.projected,enrollmentBrowser.projected,signingReview,selectedOrigin([]).projected,selectedOrigin(['--issuer-transport']).projected,
 selectedOrigin(['--shared-browser']).projected,selectedOrigin(['--combined-browser']).projected]);
export function checkInventory(graph,expected,bytes){
  const image=bytes&&sha(bytes);
  if(installations.has(image)){
    // Only these exact isolated installations have the reviewed J-23 operand.
    // Validate it before reconstructing the original inventory digest.
    graph=structuredClone(graph);
    const operand=graph.find(r=>r.id==='J-23-mcp-oauth-cimd-compliance').probe.checks[0];
    const origin=image===sharedEnrollmentBrowser.projected||image===combinedEnrollmentBrowser.projected||image===enrollmentBrowser.projected||image===signingReview?'https://review.test':'https://bridge.test';
    assert.deepEqual(operand,['clientId','equals',origin+'/oauth/client-metadata.json']);
    operand[2]='https://prism.uor.foundation/oauth/client-metadata.json';
  }
  assert.deepEqual(graph.map(row=>row.id),expected,'Unreviewed journey inventory');
  assert.equal(new Set(expected).size,expected.length);
  assert.equal(sha(canonical(graph)),graphPin,'Unreviewed journey definition');
}
export function checkSession(graph,session,digest){
  assert.equal(session.bundleSha256,digest);
  const ids=session.rows.map(x=>x.id);
  assert.deepEqual([...ids,...session.missing].sort(),graph.map(x=>x.id).sort());
  assert.equal(new Set(ids).size,ids.length);
  for(const row of session.rows)assert.equal(row.pass,true,row.id);
}
export function compareOutcomes(graph,rows){
  assert.deepEqual(rows.map(x=>x.id),graph.map(x=>x.id));
  for(const [i,row] of rows.entries()){
    assert.deepEqual(row.steps.map(step=>step.control),graph[i].steps);
    assert.equal(row.postcondition,graph[i].postcondition);
    if(row.status==='observed'){
      assert.ok(row.receipt&&row.steps.every(s=>s.observed));
      assert.equal(row.sessionPassed,true);
    }else assert.ok(row.reason);
  }
}
