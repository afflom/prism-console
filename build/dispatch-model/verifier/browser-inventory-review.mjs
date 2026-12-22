import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const graphPin='1e4381aeec587bf38a5e178e46071bab59d45a29c2740e9452961136491bf311';

export function checkInventory(graph,expected){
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
