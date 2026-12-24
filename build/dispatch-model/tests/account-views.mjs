// Check the declared interval, byte reproduction, and the independent
// controller verifier. Exercise with --portable for the second engine.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {accountControlPart,matchAccountHelpers} from '../verifier/account-control.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {parse} from 'acorn';
import {authorityRequests} from './authority-requests.mjs';
const combined=process.argv.includes('--combined-account-views');
const raw=readFileSync(combined?'build/combined-account-views.json':'build/account-views.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),combined?'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8':'9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f');
const image=JSON.parse(raw),read=p=>JSON.parse(image.assets[p].bodyText);
const source=read(sourcePath),lib=read('/artifacts/prism-runtime-library.json');
const model=source.runtime.accountControl,op='setProfileInitials';
assert.equal(model.initialsLength,2);
assert.deepEqual(source.graph.authoring.fields[op].edit,{op});
assert.equal(authorityRequests(source)[op],3);
const fields={...source.graph.authoring.fields};
delete fields[op];
assert.throws(()=>authorityRequests({runtime:source.runtime,graph:{authoring:{fields}}}),/Missing field setProfileInitials/);
const prior=JSON.parse(readFileSync(combined?'build/browser-probes.json':'build/combined-live.json'));
const previous=JSON.parse(prior.assets[sourcePath].bodyText).runtime.accountControl;
const {display,initialsLength,type,...unchanged}=model;
assert.equal(type,'prism.account.control.v3');
assert.deepEqual({...unchanged,type:'prism.account.control.v2'},previous);
assert.deepEqual({display,initialsLength},JSON.parse(readFileSync('models/account-views.json')));
const text=image.assets['/manager-app.js'].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
const row=runtimeReview(image).callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='delegationResults');
assert.equal(row.callbacks.length,59);
for(const [i] of row.callbacks.entries()){
 const copy=structuredClone(row);
 copy.callbacks[i].sha256='0'.repeat(64);
 assert.throws(()=>matchAccountHelpers(copy,tree,model),assert.AssertionError);
}
console.log('All 59 substitutions refused');
const portable=process.argv.includes('--portable');
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,wasmBytes,assets,portable);
const edit=(value,view='edit')=>run({action:'rebuild_workspace',context:{view,expectedSource:image.manifest.sourceBlake3,edits:[{op,value}]}});
for(const value of [0,5,1.5,'3',null])assert.ok((await edit(value)).isError,String(value));
for(const value of [1,4])assert.ok(!(await edit(value)).isError,String(value));
const change=await edit(3,'bundle');
assert.ok(!change.isError,change.structuredContent.code);
const child=change.structuredContent.bundle;
const changed={...model,initialsLength:3};
assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText).runtime.accountControl,changed);
assert.ok(child.assets['/manager-app.js'].bodyText.includes('const accounts='+JSON.stringify(changed)+';'));
for(const alter of [m=>m.initialsLength=0,m=>m.initialsLength=5,m=>m.photoPixels=321,
 m=>m.display.avatar.reverse(),m=>m.display.details.pop(),m=>m.steps.current='']){
 const s=structuredClone(source);
 alter(s.runtime.accountControl);
 assert.throws(()=>accountControlPart(s,lib.drivers),assert.AssertionError);
 const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(s))});
 const call=await boot(host,wasmBytes,input,portable);
 const reply=await call({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(reply.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}
console.log(portable?'portable':'native','accepted 1, 3 and 4, refused five invalid edits and six altered models');
