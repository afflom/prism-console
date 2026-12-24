import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/stream-clock.json');
assert.equal(sha(raw),'cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f');
const bundle=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(bundle.assets[edge].bodyText),portable=process.argv.includes('--portable');
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const send=await boot(host,wasmBytes,assets,portable);
const edit=(edits,view='edit')=>send({action:'rebuild_workspace',context:{expectedSource:bundle.manifest.sourceBlake3,view,edits}});
const op='setStreamKeepalive';
for(const value of [14999,30001,0,-1,'20000',16000.5,true,null,{},[]]){
 const result=await edit([{op,value}]);
 assert.ok(result.isError,JSON.stringify(value));
}
for(const [field,low,high] of [['setDraftFrameLimit',65536,98304],['setReleaseRefresh',60,300],['setReviewPartLimit',1024,38500],[op,15000,30000]]){
 for(const value of [low,high,low-1,high+1]){
   const result=await edit([{op:field,value}]);
   assert.equal(result.isError===true,value<low||value>high,field+' '+value);
 }
}
const changed=await edit([{op,value:20000}],'bundle');
assert.ok(!changed.isError,changed.structuredContent.code);
assert.deepEqual(changed.structuredContent.checkpoint.operations,[{op,value:20000}]);
const child=changed.structuredContent.bundle;
assert.equal(changed.structuredContent.releaseReady,false);
assert.ok(child.wasmBase64===bundle.wasmBase64);
const before=bundle.assets[edge].bodyText,after=child.assets[edge].bodyText;
assert.notEqual(sha(before),sha(after));
assert.ok(after===before.replace('"streamKeepaliveMs":15000','"streamKeepaliveMs":20000'));
for(const [subject,expected] of [[bundle,15000],[child,20000]]){
 const text=subject.assets[edge].bodyText;
 const model=JSON.parse(subject.assets[sourcePath].bodyText).runtime.edgeCalls;
 assert.equal(model.streamKeepaliveMs,expected);
 assert.equal(text.split(';const edgeCalls='+JSON.stringify(model)).length,2);
 const rows=edgeCallbackInventory(subject).rows.find(r=>r.entry==='runKernelRequest').callbacks;
 const get=name=>{
   const row=rows.find(c=>c.name===name);
   const start=text.split('\n').slice(0,row.line-1).reduce((n,s)=>n+s.length+1,0)+row.column;
   const code=Buffer.from(text.slice(start)).subarray(0,row.bytes).toString();
   assert.equal(sha(code),row.sha256);
   return code;
 };
 const factory=Function('edgeCalls','c','bytes','TE','setInterval','clearInterval',
   'let ka=null;const stop='+get('stop')+';return {start'+get('start')+',cancel'+get('cancel')+'}');
 let interval,tick,cleared=0;
 const stream=factory(model,new AbortController(),new Uint8Array(),new TextEncoder(),
   (fn,ms)=>{tick=fn;interval=ms;return 1},key=>{assert.equal(key,1);cleared++});
 const frames=[];
 stream.start({enqueue:x=>frames.push(new TextDecoder().decode(x))});
 assert.equal(interval,expected);
 tick();
 assert.deepEqual(frames,['',': keepalive\n\n']);
 stream.cancel();stream.cancel();assert.equal(cleared,1);
}
const hash=sha(JSON.stringify(child));
console.log(portable?'portable':'native',hash,'15000 -> 20000');
writeFileSync('build/stream-clock-'+(portable?'portable':'native')+'.json',JSON.stringify(child));
