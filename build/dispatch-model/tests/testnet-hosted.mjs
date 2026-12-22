// Read-only public evaluation. Never save, prepare, sign or submit a change.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {testnetSuite} from '../verifier/testnet-witness.mjs';
import {operations} from './testnet-input.mjs';

const bytes=readFileSync('build/handoff-files-child.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  '197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const suite=testnetSuite(JSON.parse(bytes));
const request={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_verify_testnet',arguments:{operations}}};
const response=await fetch('https://prism.uor.foundation/mcp',{
 method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
 headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify(request)
});
assert.ok(response.ok,'Hosted evaluation failed: '+response.status);
const message=await response.json();
assert.equal(message.id,request.id);
assert.ok(!message.error&&message.result&&!message.result.isError);
const report=message.result.structuredContent;
const verdict=suite.review(operations,report);
console.log(JSON.stringify({specVersion:report.specVersion,reportedTotal:report.plantedDefectsTotal,
 batteryRevision:report.batteryRevision??null,observedIds:report.plantedDefectInventory?.map(r=>r.id)??null,
 ...verdict},null,2));
if(!verdict.accepted)process.exitCode=1;
