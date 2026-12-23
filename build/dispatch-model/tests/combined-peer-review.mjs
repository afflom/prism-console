import {candidate,projected} from '../verifier/combined-origin.mjs';
// Compare only the public observations. The rest includes private run data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const baseline=JSON.parse(readFileSync(new URL('../../../docs/evidence/peer-persistence.json',import.meta.url)));
assert.equal(baseline.bundleSha256,'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e');
const bound=process.argv[2]==='--combined-live-origin';
const views=process.argv[2]==='--combined-account-views';
assert.equal(process.argv.length,bound||views?3:2);
const run=JSON.parse(readFileSync(views?'build/peer-combined-account-views.json':bound?'build/peer-installed-live.json':'build/peer-combined-live.json'));
const pins=views?{
 bundleSha256:'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 kernelSha256:'724c55991b8cf1bfced84aa6319d2de4056a74f31e5e4d7552dbb3a16a705807'
}:bound?{candidateSha256:candidate,bundleSha256:projected,origin:'https://bridge.test',
 scope:'Disposable HTTPS projection, local SQLite service binding, intercepted browser transport and three loopback authorities. No hosted verdict.',
 kernelSha256:'e03df1cd090665e83e3328061269805655d17bb92b8a23417c8d0265aa94ceda'}:{bundleSha256:candidate,
 kernelSha256:'1f801c0d12b511db0cac30ffb125e2a9fc883586cd18adee11848344bc07c5c6'};
for(const key of ['browserEngine','node'])assert.match(run[key],key==='node'?/^v\d+\./:/^Chromium \d+\./);
const compare=record=>{
 for(const [key,value] of Object.entries({...baseline,...pins})){
   if(key!=='browserEngine'&&key!=='node')assert.deepEqual(record[key],value,key);
 }
};
compare(run);
for(const key of [...Object.keys(pins),'persistence','probes','review']){
 assert.throws(()=>compare({...run,[key]:null}),assert.AssertionError);
}
console.log('Combined browser outcomes and SQLite checks match',run.browserEngine,run.node);
