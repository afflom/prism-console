import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from './runtime.mjs';
import {exerciseRenderer} from './render.mjs';
import {sections} from '../verifier/driver-ports.mjs';
const bytes=fs.readFileSync('build/bundle.json');
const bundle=JSON.parse(bytes),source=JSON.parse(bundle.assets[sourcePath].bodyText);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const caller=await boot(host,decoded.wasmBytes,decoded.assets);
const model=source.models['/artifacts/console-ui-model.json'];
const app=model.builtInPrisms.find(a=>a.prism==='prism-compiler');
const prismModel={...app,uri:'uor://prism/prisms/sw'};
const accept='text/javascript; charset=utf-8',runs=[];
for(const portable of [false,true]){
 const call=portable?await boot(host,decoded.wasmBytes,decoded.assets,true):caller;
 const reply=await call({prismModel,accept},'prism_render_media');
 assert.ok(!reply.isError);
 const js=reply.structuredContent.bodyText;
 assert.ok(js.endsWith(sections(source).mediaNetwork));
 const prefixes=[...new Set([...model.serviceWorker.networkOnly,'/media/'])];
 let listener;
 const sent=[];
 vm.runInNewContext(js,{URL,self:{addEventListener(name,fn){
    assert.equal(name,'fetch');assert.equal(listener,undefined);listener=fn;
 }},fetch(req){sent.push(req);return Object.freeze({request:req})}},{timeout:2000});
 assert.equal(typeof listener,'function');
 const paths=new Set([...prefixes,...prefixes.map(x=>x+'child'),'/media','/media/clip?q=1','/offline.html','/style.css','/other?query=/media/']);
 const decisions=[];
 for(const path of paths){
   const request={url:'https://prism.uor.foundation'+path};
   const expected=prefixes.some(prefix=>path.split('?')[0].startsWith(prefix));
   const answers=[];sent.length=0;
   listener({request,respondWith:value=>answers.push(value)});
   assert.equal(answers.length,+expected,path);assert.equal(sent.length,+expected,path);
   if(expected){assert.equal(sent[0],request);assert.equal(answers[0].request,request);}
   decisions.push([path,expected]);
 }
 assert.ok(decisions.some(x=>x[1])&&decisions.some(x=>!x[1]));
 runs.push({sha256:createHash('sha256').update(js).digest('hex'),decisions});
}
assert.deepEqual(runs[0],runs[1]);
await exerciseRenderer({host,decoded,source,caller});
fs.writeFileSync('build/media-network-report.json',JSON.stringify({bundleSha256:createHash('sha256').update(bytes).digest('hex'),runs},null,2));
console.log('Both engines exercised',runs[0].decisions.length,'media route decisions using a simulated fetch target.');
