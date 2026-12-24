// Compare emitted scopes independently of the build-time reverse check.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {compactBrowser} from '../bootstrap/compact-browser.mjs';
import {scopePath,scopePin} from './scope-image.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const tree=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
const controls=[
 'function alias(holder){return {holder}}',
 'function shadow(holder){return holder.map(holder=>holder)}',
 'function caught(holder){try{return holder}catch(holder){return holder}}',
 'function block(holder){if(holder){let holder=1;return holder}}',
 'function param({holder}){return holder}',
 'function nested(holder){return function holder(){return holder}}',
 'function dynamic(holder){return eval("holder")}',
 'function fallback(holder,other=holder){return holder}',
 'function inferred(){const callback=()=>0;return callback.name}'
];
function fixture(text){
 const controller={2:text,4:'/*second*/',6:'/*third*/'};
 return compactBrowser(text+controller[4]+controller[6],controller);
}
for(const control of controls)assert.equal(Object.keys(fixture(control).reverse).length,0);
const probe=fixture('function probe(holder){const copied=holder.payload;return [holder.holder,{holder:copied},()=>copied,a]}');
assert.ok(probe.compact.includes('.holder')&&probe.compact.includes('{holder:'));
assert.equal(Object.keys(probe.reverse.probe).length,2);
assert.ok(!Object.hasOwn(probe.reverse.probe,'a'));
const edge=process.argv.includes('--edge');
const raw=readFileSync(edge?scopePath:'build/compact-scopes.json'),result=readFileSync(edge?'build/compact-edge.json':scopePath);
const pin=edge?'96fe351c19f06f70c9a98da51c1882da7128461ffb28d739395531cd67823530':scopePin;
assert.equal(sha(raw),edge?scopePin:'c9ed0ba425b46b4f7fd871ef1738aa81265a02734b2aae99d54c8de0c74e94cc');
assert.equal(sha(result),pin);
const before=JSON.parse(raw),after=JSON.parse(result);
const source=b=>b.assets[edge?'/artifacts/edge-translator-shim.js':'/manager-app.js'].bodyText;
const reverse=JSON.parse(readFileSync(edge?'build/compact-edge-map.json':'build/compact-browser-map.json'));
const old=tree(source(before)),updated=tree(source(after));
assert.equal(old.body.length,updated.body.length);
let substitutions=0;
function compare(a,b,table){
 if(a===b)return;
 assert.ok(a&&b&&typeof a==='object'&&typeof b==='object');
 assert.deepEqual(Object.keys(a),Object.keys(b));
 for(const key of Object.keys(a)){
   if(key==='start'||key==='end')continue;
   if(key==='name'&&a.type==='Identifier'&&a.name!==b.name){
     assert.equal(table?.[b.name],a.name);
     substitutions++;
   }else compare(a[key],b[key],table);
 }
}
for(const [i,statement] of old.body.entries()){
 const owner=statement.type==='FunctionDeclaration'&&statement.id.name;
 compare(statement,updated.body[i],owner?reverse[owner]:undefined);
}
assert.ok(before.wasmBase64===after.wasmBase64);
for(const path of ['/index.html',edge?'/manager-app.js':'/artifacts/edge-translator-shim.js','/artifacts/console-ui-model.json'])
 assert.ok(before.assets[path].bodyText===after.assets[path].bodyText,path);
const baseline=runtimeReview(before),review=runtimeReview(after);
assert.deepEqual(baseline.decisions,review.decisions);
const capacity=measureEvidenceCapacity(after);
const report={inputSha256:sha(raw),outputSha256:pin,kernelSha256:after.manifest.sha256,
 functions:Object.keys(reverse).length,locals:Object.values(reverse).reduce((n,v)=>n+Object.keys(v).length,0),
 substitutions,excludedCases:controls.length,bytesSaved:raw.length-result.length,capacity,
 priorEvidenceBytes:29535,estimatedRemaining:capacity.availableForBothBodiesBytes-29535,counts:review.decisions.counts};
writeFileSync(edge?'build/scopes-edge.json':'build/scopes-browser.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
