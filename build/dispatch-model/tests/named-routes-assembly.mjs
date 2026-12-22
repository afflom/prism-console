import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bootstrap} from './named-routes-inputs.mjs';
import {compositionProfile} from '../verifier/check.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const bytes=read('named-routes-seed'),doc=JSON.parse(bytes);
const sha=text=>createHash('sha256').update(text).digest('hex');
assert.equal(sha(bytes),bootstrap);
const asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const source=asset('prism-workspace-source'),kernel=asset('prism-runtime-library').kernel;
source.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(source.runtime.services);
const profile=compositionProfile(read('factor-seed'),[],'protocol');
profile.factor.namedRoutes=true;
let independentlyAssembled;
const report=rebuild(kernel,asset('console-ui-model').builtInPrisms,source.graph.transport.partBytes,
 doc.manifest.sha256,asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
 source.graph.identityKeys,doc.manifest.admissionKernelVersion,source,bytes=>{independentlyAssembled=bytes},profile);
assert.equal(report.byteIdentical,true);
const parentText=read('surfaces-seed');
assert.equal(sha(parentText),'553a0b1d4245a9ed7785b7d2d0d5c7a8b763b85262e60a4a52fd73527a36d4fe');
const parent=JSON.parse(parentText),library=asset('prism-runtime-library');
const old=JSON.parse(parent.assets['/artifacts/prism-runtime-library.json'].bodyText);
const browser=parent.assets['/manager-app.js'];
for(const index of [2,12]){
 const from=old.drivers.controller[index],to=library.drivers.controller[index];
 assert.equal(browser.bodyText.split(from).length,2);
 browser.bodyText=browser.bodyText.replace(from,()=>to);
}
const rawSource=asset('prism-workspace-source');
const expected=transportFromModels(parent,rawSource,library,Object.keys(rawSource.runtime.services).at(-1),[],independentlyAssembled,true);
assert.equal(sha(JSON.stringify(expected)),bootstrap);
const scripts=reviewAdapters(doc);
assert.equal(scripts.bundleSha256,sha(bytes));
writeFileSync('build/named-routes-assembly.json',JSON.stringify({bundle:sha(bytes),kernel:doc.manifest.sha256,
 assets:Object.keys(expected.assets).length,generated:report.functions,byteIdentical:true,transitionCases:report.transitionCases,scripts:Object.keys(scripts.scripts)},null,2)+'\n');
