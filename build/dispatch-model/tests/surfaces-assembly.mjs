// Reproduce the distribution from the previously verified kernel and the
// reviewed navigation inputs. Compare every asset, including the three drivers.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {protocolSeed} from '../verifier/protocol.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json','utf8');
const sha=text=>createHash('sha256').update(text).digest('hex');
const parentBytes=read('protocol'),currentBytes=read('surfaces');
assert.equal(sha(parentBytes),protocolSeed);
assert.equal(sha(currentBytes),'553a0b1d4245a9ed7785b7d2d0d5c7a8b763b85262e60a4a52fd73527a36d4fe');
const parent=JSON.parse(parentBytes),current=JSON.parse(currentBytes);
const document=(bundle,name)=>JSON.parse(bundle.assets['/artifacts/prism-'+name+'.json'].bodyText);
const previous=document(parent,'workspace-source'),source=document(current,'workspace-source');
const library=document(parent,'runtime-library'),installed=document(current,'runtime-library');
const uiPath='/artifacts/console-ui-model.json',policy=source.models[uiPath].configuration.navigation;
const routes=Object.keys(policy.surfaces);
assert.deepEqual(routes.toSorted(),'account browser compiler explorer home onboarding profile scm settings studio testnet'.split(' '));
assert.equal(policy.defaultRoute,'home');
const admitted=source.runtime.services['compiler.route'].output.$any.map(predicate=>predicate.$equal[1]).sort();
assert.deepEqual(routes.toSorted(),admitted);
assert.equal(new Set(Object.values(policy.surfaces).map(surface=>surface.panel)).size,routes.length);
assert.deepEqual(policy.group.routes.toSorted(),['account','onboarding','profile','settings']);
const ids=new Set();
function visit(node){
 if(node.attributes?.id)ids.add(node.attributes.id);
 node.children?.forEach(visit);
}
source.models[uiPath].document.forEach(visit);
for(const {panel,link} of Object.values(policy.surfaces)){
 assert.ok(ids.has(panel),panel);
 if(link)assert.ok(ids.has(link),link);
}
assert.ok(ids.has(policy.group.id));
previous.models[uiPath].configuration.navigation=policy;
previous.library=source.library;
assert.deepEqual(source,previous);
for(const index of [2,8,12]){
 const old=library.drivers.controller[index],replacement=installed.drivers.controller[index];
 const js=parent.assets['/manager-app.js'];
 assert.equal(js.bodyText.split(old).length,2);
 js.bodyText=js.bodyText.replace(old,()=>replacement);
 library.drivers.controller[index]=replacement;
}
assert.deepEqual(library,installed);
const expected=transportFromModels(parent,previous,library,Object.keys(source.runtime.services).at(-1),[],Buffer.from(parent.wasmBase64,'base64'),true);
assert.equal(sha(JSON.stringify(expected)),sha(currentBytes));
const counts=boundary(expected);
const report={parent:protocolSeed,bundle:sha(currentBytes),kernel:expected.manifest.sha256,bytes:Buffer.byteLength(currentBytes),
 routes,assets:Object.keys(expected.assets).length,generated:counts.generated,kernelIdentical:true,releaseReady:false};
writeFileSync('build/surfaces-assembly.json',JSON.stringify(report,null,2)+'\n');
console.log(report.bundle,report.assets,'assets',routes.length,'routes');
