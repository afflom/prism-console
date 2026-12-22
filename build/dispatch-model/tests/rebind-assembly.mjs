import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bootstrap as parentDigest} from './named-routes-inputs.mjs';
import {definitions,rebind,installation as bootstrap} from './rebind-inputs.mjs';
import {compositionProfile} from '../verifier/check.mjs';
import {installCompositions} from '../verifier/compose.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const sha=text=>createHash('sha256').update(text).digest('hex');
const raw=read('rebind-seed'),seed=JSON.parse(raw);
assert.equal(sha(raw),bootstrap);
const asset=(doc,name)=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
function assemble(base,source,lib,edits,kernelDigest){
 const profile=compositionProfile(read('factor-seed'),edits,'protocol');
 profile.factor.namedRoutes=true;profile.factor.rebind=true;
 const reviewed=structuredClone(source);
 reviewed.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(reviewed.runtime.services);
 let wasm;
 const report=rebuild(lib.kernel,asset(base,'console-ui-model').builtInPrisms,source.graph.transport.partBytes,
   kernelDigest,asset(base,'runtime-capabilities'),JSON.parse(base.assets['/simd-lowering-manifest.json'].bodyText),
   source.graph.identityKeys,base.manifest.admissionKernelVersion,reviewed,bytes=>{wasm=bytes},profile);
 assert.equal(report.byteIdentical,true);
 return {wasm,functions:report.functions,transitionCases:report.transitionCases};
}
function reproduce(base,source,lib,edits,last,added,subject){
 const {wasm,functions,transitionCases}=assemble(base,source,lib,edits,subject.kernel);
 const expected=transportFromModels(base,source,lib,last,added,wasm,true);
 assert.equal(sha(JSON.stringify(expected)),subject.bundle);
 assert.equal(reviewAdapters(expected).bundleSha256,subject.bundle);
 return {...subject,functions,transitionCases,assets:Object.keys(expected.assets).length};
}
const parentText=read('named-routes-seed');assert.equal(sha(parentText),parentDigest);
const parent=JSON.parse(parentText),source=asset(seed,'prism-workspace-source'),lib=asset(seed,'prism-runtime-library');
const previous=asset(parent,'prism-runtime-library').drivers.controller[4];
const browser=parent.assets['/manager-app.js'];
assert.equal(browser.bodyText.split(previous).length,2);
browser.bodyText=browser.bodyText.replace(previous,()=>lib.drivers.controller[4]);
const installation=reproduce(parent,source,lib,[],Object.keys(source.runtime.services).at(-1),[],
 {bundle:bootstrap,kernel:seed.manifest.sha256});
console.log('Reproduced installation',installation.bundle);
if(!process.argv.includes('--seed')){
 const review=JSON.parse(read('rebind-review'));assert.equal(review.installation,bootstrap);
 const revisions={};
 for(const stage of ['before','after']){
   const base=JSON.parse(raw),src=asset(base,'prism-workspace-source'),library=asset(base,'prism-runtime-library');
   const last=Object.keys(src.runtime.services).at(-1);
   const edits=structuredClone(definitions);
   if(stage==='after')edits.find(e=>e.value.name===rebind.value.name).value.inputs=rebind.value.inputs;
   const added=installCompositions(src,library,edits,'route');
   const ui=src.models['/artifacts/console-ui-model.json'];
   const flatten=nodes=>nodes.flatMap(n=>n?.children?[n,...flatten(n.children)]:[]);
   const menus=flatten(ui.document).filter(n=>n.attributes?.id==='workspace-target');
   assert.equal(menus.length,1);
   for(const {value:{name}} of edits)menus[0].children.push({element:'option',attributes:{value:'rebind/'+name},children:['Change inputs of '+name]});
   const {bundle,kernel}=review[stage];
   revisions[stage]=reproduce(base,src,library,edits,last,added,{bundle,kernel});
   console.log('Reproduced',stage,bundle);
 }
 writeFileSync('build/rebind-assembly.json',JSON.stringify({installation,...revisions},null,2)+'\n');
}
