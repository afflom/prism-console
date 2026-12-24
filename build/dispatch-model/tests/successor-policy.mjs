// Mutate the rules independently of the generated JavaScript, then
// check both compilers and the exact emitted consumer.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {handoffPart} from '../verifier/handoff-review.mjs';
import {verifyServedSuccessor} from '../verifier/served-successor.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/successor-policy.json');
assert.equal(sha(bytes),'9571739dda285a1985c42c70832f384add5c6ebef1f6a55ced67189d5953345a');
const bundle=JSON.parse(bytes);
const read=path=>JSON.parse(bundle.assets[path].bodyText);
const source=read(sourcePath),{drivers}=read('/artifacts/prism-runtime-library.json');
const policy=source.runtime.handoffReview.successor;
assert.deepEqual(policy,JSON.parse(readFileSync('models/successor-review.json')));
assert.equal(runtimeReview(bundle).bundleSha256,sha(bytes));
const script=bundle.assets['/manager-app.js'].bodyText;
const ast=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(verifyServedSuccessor(ast(script),script,true));
for(const token of ['admittedSuccessors.has(receipt)','policy.endpoint','policy.transport','policy.standardsFields','policy[name]']){
 const changed=script.replace(token,'null');
 assert.throws(()=>verifyServedSuccessor(ast(changed),changed,true),/Changed successor declaration/);
}
const changes=[
 p=>p.endpoint='https://other.invalid/reviewed-successor',
 p=>p.transport.redirect='follow',p=>p.transport.mode='cors',p=>p.ledgerHeader='x-other',
 p=>p.maximum++,p=>p.evidence.reverse(),p=>p.evidence.pop(),p=>p.standardsFields.pop(),
 p=>p.receipt='present stored',p=>p.before.shift(),p=>p.reply.shift(),p=>p.lookup.pop(),
 p=>p.document.pop(),p=>p.standards.shift(),p=>p.capabilities.pop(),p=>p.final.pop()
];
for(const mutate of changes){
 const altered=structuredClone(source);
 mutate(altered.runtime.handoffReview.successor);
 assert.throws(()=>handoffPart(altered,drivers),/Changed successor policy/);
}
const missing=structuredClone(source);
missing.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.shift();
assert.throws(()=>handoffPart(missing,drivers),/Changed successor guard/);
console.log('Five consumer substitutions, sixteen altered policies and a removed compiler guard refused');
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
let result;
for(const portable of [false,true]){
 for(const i of [0,5,9,14]){
   const altered=structuredClone(source);
   changes[i](altered.runtime.handoffReview.successor);
   const bad=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(altered))});
   const send=await boot(host,wasmBytes,bad,portable);
   const response=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(response.structuredContent.code,'BAD_CONTROLLER_PROJECTION',String(i));
 }
 const edits=[{op:'setReviewPartLimit',value:24000}];
 const send=await boot(host,wasmBytes,assets,portable);
 const reply=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:bundle.manifest.sourceBlake3}});
 assert.ok(!reply.isError,reply.structuredContent.code);
 const {bundle:child,checkpoint}=reply.structuredContent;
 assert.deepEqual(checkpoint.operations,edits);
 const model=JSON.parse(child.assets[sourcePath].bodyText).runtime.handoffReview;
 assert.deepEqual(model.successor,policy);
 assert.equal(model.limits.partBytes,24000);
 assert.ok(child.assets['/manager-app.js'].bodyText.includes('const handoffModel='+JSON.stringify(model)+';'));
 const digest=sha(JSON.stringify(child));
 result??=digest;
 assert.equal(digest,result);
 console.log(portable?'portable':'native','four compiler refusals and edited child',digest);
}
