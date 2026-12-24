// Standalone copy of tests/testnet-input.mjs for the isolated Worker replay package.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const edit={op:'upsert_concern',prism:'otel',payload:{id:'testnet-review',
  summary:'Review a complete candidate',pattern:'pat.independent-verifier-evidence-closure'}};

// Pinned independently from the activated 1.52.0 source testnet.inventory cases.
// Preserve order, each case digest and its verdict, including the dynamic sentinel.
function verifyInventory(rows){
  assert.equal(rows.length,53);
  assert.deepEqual(rows.at(-1),{id:'D-dynamic-rule-table',tested:0,caught:0});
  for(const [index,row] of rows.slice(0,-1).entries()){
    assert.deepEqual(Object.keys(row).sort(),['caseKappa','caught','id']);
    assert.equal(row.id,'D-'+(index+1));
    assert.equal(row.caught,true,row.id+' was missed');
  }
  const encoded=JSON.stringify(rows.map(r=>[r.id,r.caseKappa,r.caught]));
  assert.equal(createHash('sha256').update(encoded).digest('hex'),
    '86e613b7cf399735391a23d6204b69e863a3b796494e7aff3054f2bfe12a0a03');
}

export async function replayAdmission(req){
  for(const [operations,digest] of [
    [[], 'd53d18c23212ea7b6300594bb89bce60218f6eff2b9d628b8cc42d3e79bbd5ab'],
    [[edit], 'c2722012812cdf6d9ea0b3bace6055d75a6d0e13f37552320bcb67184e95351e']
  ]){
    const response=await req('/mcp',JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/call',
      params:{name:'prism_verify_testnet',arguments:{operations}}}),
      {'content-type':'application/json',accept:'application/json'});
    assert.equal(response.status,200);
    assert.equal(response.s.id,7);
    assert.equal(response.s.error,undefined);
    assert.ok(!response.s.result.isError);
    const r=response.s.result.structuredContent;
    assert.equal(r.type,'uor.testnet.hoare-witness.v2');
    assert.equal(r.specVersion,'1.52.0');
    assert.equal(r.admissionKernelVersion,'7.9.0');
    assert.equal(r.ruleTableKappa,'blake3:bbb63d4a87e2ca89a47057a697eb550c36d93e2b832bfd68da18652457f9633d');
    assert.equal(r.batteryRevision,'blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec');
    assert.equal(r.operationsKappa,'blake3:'+digest);
    verifyInventory(r.plantedDefectInventory);
    assert.equal(r.plantedDefectsTotal,52);
    assert.equal(r.plantedDefectsCaught,52);
    const valid=operations.length>0;
    assert.equal(r.userOperationsEvaluated,true);
    assert.equal(r.userAdmissible,valid);
    assert.equal(r.allPassed,valid);
    assert.equal(r.cloudEvent.data.allPassed,valid);
    assert.deepEqual(r.userContradictions.map(x=>x.code),
      valid?[]:['EMPTY_GRAPH_DELTA','EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN']);
  }
  console.log('Lazy Worker admission caught all 52 cases. Empty delta refused and valid edit accepted.');
}
