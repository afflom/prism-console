import assert from 'node:assert/strict';
import {operations} from './testnet-input.mjs';

export async function compareHost(suite,requestHost){
  const request={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_verify_testnet',arguments:{operations}}};
  const response=await requestHost('https://prism.uor.foundation/mcp',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify(request)
  });
  assert.ok(response.ok,'Hosted evaluation failed: '+response.status);
  const message=await response.json();
  assert.equal(message.id,request.id);
  assert.ok(!message.error&&message.result&&!message.result.isError);
  const report=message.result.structuredContent;
  const inventory=report.plantedDefectInventory;
  const observedIds=Array.isArray(inventory)?inventory.filter(row=>row?.id!=='D-dynamic-rule-table').map(r=>r?.id):null;
  return {specVersion:report.specVersion,reportedTotal:report.plantedDefectsTotal,
    batteryRevision:report.batteryRevision??null,observedIds,...suite.review(operations,report)};
}
