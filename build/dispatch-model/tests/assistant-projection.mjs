import {priorImage,registrationImage} from './registration-images.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {accountControlPart} from '../verifier/account-control.mjs';
const read=(name,pin)=>{
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 return JSON.parse(bytes);
};
const image=read(...registrationImage);
const prior=read(...priorImage);
const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
const library='/artifacts/prism-runtime-library.json',page='/manager-app.js',edge='/artifacts/edge-translator-shim.js';
assert.ok(prior.assets[edge].bodyText===image.assets[edge].bodyText);
const model=source(image).runtime.accountControl;
const {type,rules,steps}=JSON.parse(readFileSync('models/assistant-registration.json'));
const old=source(prior).runtime.accountControl;
assert.deepEqual(model,{...old,type,rules:{...old.rules,...rules},steps:{...old.steps,...steps}});
for(const b of [image,prior]){
 const review=runtimeReview(b);
 const row=review.decisions.modelTargets.find(r=>r.entry==='delegationResults');
 assert.equal(row.library,59);
 console.log(source(b).runtime.accountControl.type,'59 application callbacks');
}
const lib=JSON.parse(image.assets[library].bodyText);
for(const name of ['registerAssistantToAccount','generateAndRegisterAgent']){
 const changed=structuredClone(lib);
 const before='async function '+name+'(',change=text=>text.replace(before,before+'extra,');
 const index=changed.drivers.controller.findIndex(s=>typeof s==='string'&&s.includes(before));
 assert.ok(index>=0);
 changed.drivers.controller[index]=change(changed.drivers.controller[index]);
 const altered={...image,assets:{...image.assets,[page]:{...image.assets[page],bodyText:change(image.assets[page].bodyText)},
   [library]:{...image.assets[library],bodyText:JSON.stringify(changed)}}};
 assert.throws(()=>runtimeReview(altered),/Changed account helper/,name);
}
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const guard=[
 x=>x.rules.keepAgent.pop(),
 x=>x.steps.replaceAgent='|is seen false',
 x=>x.steps.roster='|is available true',
 x=>x.steps.registered='|same identity active'
];
for(const mutate of guard){
 const altered=source(image);
 mutate(altered.runtime.accountControl);
 assert.throws(()=>accountControlPart(altered,lib.drivers),/Unreviewed account rules/);
 const body=Buffer.from(JSON.stringify(altered));
 const send=await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body}));
 const response=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(response.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}
console.log('Refused two paired adapter changes and four model substitutions');
