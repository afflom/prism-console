import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shorten} from '../bootstrap/compact-locals.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {sourcePath} from './runtime.mjs';
const ref=$input=>({$input});
const scope=(name,result)=>({$let:[[name,1],result]});
const key='localBinding';
for(const output of [
 scope(key,{constant:key,expr:ref(key)}),
 scope(key,[ref(key),ref(key+'.current')]),
 scope(key,scope(key,ref(key))),
 scope(key,[ref(key),{$data:{example:ref(key)}}]),
 [ref(key),scope(key,ref(key))],
 {$data:scope(key,ref(key))}
]){
 const original=JSON.stringify(output);
 assert.equal(shorten({output}),0);
 assert.equal(JSON.stringify(output),original);
}
const test={inputs:['z0'],output:scope(key,[ref(key),ref('z0')])};
assert.equal(shorten(test),1);
assert.deepEqual(test.output,scope('z1',[ref('z1'),ref('z0')]));
const read=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const base=read('surface-bindings'),compact=read('compact-integration');
assert.ok(base.wasmBase64===compact.wasmBase64);
const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
const before=source(base),after=source(compact);
const changes=[];
for(const [name,service] of Object.entries(before.runtime.services)){
 if(JSON.stringify(service)===JSON.stringify(after.runtime.services[name]))continue;
 assert.doesNotMatch(name,/^(admission|stage|ledger|release)\./);
 changes.push(shorten(service));
}
assert.ok(changes.every(n=>n>0));
before.library=after.library;
assert.ok(JSON.stringify(before)===JSON.stringify(after));
const drivers=b=>JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers;
assert.deepEqual(drivers(base),drivers(compact));
assert.deepEqual(runtimeReview(base).decisions,runtimeReview(compact).decisions);
console.log({services:changes.length,names:changes.reduce((a,b)=>a+b,0),kernel:compact.manifest.sha256});
