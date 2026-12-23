// Compare only the public observations. The rest includes private run data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const baseline=JSON.parse(readFileSync(new URL('../../../docs/evidence/peer-persistence.json',import.meta.url)));
assert.equal(baseline.bundleSha256,'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e');
const run=JSON.parse(readFileSync('build/peer-combined-live.json'));
const pins={bundleSha256:'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 kernelSha256:'1f801c0d12b511db0cac30ffb125e2a9fc883586cd18adee11848344bc07c5c6'};
for(const key of ['browserEngine','node'])assert.match(run[key],key==='node'?/^v\d+\./:/^Chromium \d+\./);
const compare=record=>{
 for(const [key,value] of Object.entries({...baseline,...pins})){
   if(key!=='browserEngine'&&key!=='node')assert.deepEqual(record[key],value,key);
 }
};
compare(run);
for(const key of ['bundleSha256','kernelSha256','persistence','probes','review']){
 assert.throws(()=>compare({...run,[key]:null}),assert.AssertionError);
}
console.log('Combined browser outcomes and SQLite checks match',run.browserEngine,run.node);
