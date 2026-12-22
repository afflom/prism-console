import {verifyViews} from '../verifier/views.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parse} from 'parse5';
import postcss from 'postcss';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from './runtime.mjs';
const raw=fs.readFileSync('build/bundle.json');
const bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const modelPath='/artifacts/console-ui-model.json';
const title="A&B's Δ > a",label='Test “Prism” & "render" > ok';
const color='oklch(0.87 0.01 77)';
const model=structuredClone(source);
model.models[modelPath].designTokens.color.light.canvas.$value=color;
const encoded=Buffer.from(JSON.stringify(model));
const input=new Map(decoded.assets);
input.set(sourcePath,{body:encoded,bodyText:encoded.toString()});
const settings=model.graph.contextSchema.properties.edits.items.allOf.find(r=>r.if?.properties?.op?.const==='setReaderLimit').then.oneOf;
const expected=new Map([
  ['State machines',model.models[modelPath].builtInPrisms.map(n=>'setTransition/'+n.prism)],
  ['Runtime reader limits',settings.map(n=>'setReaderLimit/'+n.properties.setting.const)],
  ['Runtime projections',Object.keys(model.runtime.services).map(n=>'setProjection/'+n)]
]);
const list=node=>[node,...(node.childNodes??[]).flatMap(list)];
const attributes=node=>Object.fromEntries((node.attrs??[]).map(a=>[a.name,a.value]));
const text=node=>list(node).map(n=>n.nodeName==='#text'?n.value:'').join('');
const engines=[];
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,new Map(input),portable);
 const context={view:'bundle',expectedSource:'blake3:'+host.blake3Hex(encoded),
   edits:[{op:'setControlLabel',control:'comp-run-btn',value:label},{op:'setTitle',value:title}]};
 const reply=await call({action:'rebuild_workspace',context});
 const receipt=reply.structuredContent;
 assert.ok(!reply.isError,receipt.code);
 assert.equal(receipt.releaseReady,false);
 const verified=verifyViews(receipt.bundle);
 const assets=receipt.bundle.assets;
 const html=assets['/index.html'].bodyText;
 const nodes=list(parse(html));
 const lookup=id=>nodes.filter(n=>attributes(n).id===id);
 const ui=JSON.parse(assets[modelPath].bodyText);
 const css=postcss.parse(assets['/brand-theme.css'].bodyText);
 const values=[];
 css.walkDecls('--bg-canvas',d=>values.push(d.value));
 assert.equal(values[0],color);
 assert.equal(text(nodes.find(n=>n.tagName==='title')),title);
 assert.equal(text(lookup('comp-run-btn')[0]),label);
 const config=JSON.parse(text(lookup('uor-model')[0]));
 assert.equal(config.modelKappa,ui.modelKappa);
 assert.equal(config.releaseMeta.kernelSha256,receipt.kernel.sha256);
 for(const [id,binding]of Object.entries(ui.elementBindings)){
   const matches=lookup(id);
   assert.equal(matches.length,1,id);
   const attrs=attributes(matches[0]);
   for(const name of ['opm','uml','prism','pattern','mcp','journey','role'])assert.equal(attrs['data-uor-'+name],binding[name],id+'/'+name);
 }
 const options={};
 for(const [name,want] of expected){
   const group=nodes.filter(n=>n.tagName==='optgroup'&&attributes(n).label===name);
   assert.equal(group.length,1);
   const actual=list(group[0]).filter(n=>n.tagName==='option').map(n=>attributes(n).value);
   assert.deepEqual(actual,want);
   options[name]=actual.length;
 }
 assert.notEqual(assets['/brand-theme.css'].bodyText,bundle.assets['/brand-theme.css'].bodyText);
 engines.push({verified,engine:portable?'portable':'native',controls:Object.keys(ui.elementBindings).length,options,
   subject:receipt.reviewSubjectBlake3,bundleBlake3:receipt.bundleBlake3});
}
assert.deepEqual({...engines[0],engine:'portable'},engines[1]);
assert.equal(bundle.assets[sourcePath].bodyText,JSON.stringify(source));
 for(const [path,extra] of [['/brand-theme.css','\nbody{}'],['/index.html','<aside>extra</aside>']]){
 const altered=structuredClone(bundle);altered.assets[path].bodyText+=extra;
 assert.throws(()=>verifyViews(altered),/differs from the source model/);
}
const report={bundleSha256:createHash('sha256').update(raw).digest('hex'),engines};
fs.writeFileSync('build/views-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Both engines reproduced the edited title, nested button, design token and all control bindings and selectors.',engines[0].options);
