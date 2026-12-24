// A change inside openBrowserUri must neither lose unchanged helper
// reviews nor transfer one to any part of the new navigation handler.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pairs=[
 ['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',
  'latest-navigation','7e3d14de5b98caa6b5a0ef841c596f64a3b1b36d697355d25f33d44d6a2993b0',0],
 ['browsing-order','aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4',
  'latest-order','0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90',1]
];
function inspect(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin,name);
 const bundle=JSON.parse(bytes),{assets}=bundle;
 const {callbacks,decisions}=runtimeReview(bundle);
 const script=assets['/manager-app.js'].bodyText;
 const tree=parse(script,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const nodes=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name==='openBrowserUri');
 assert.equal(nodes.length,1);
 const [fn]=nodes,handler=script.slice(fn.start,fn.end);
 const model=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
 const library=JSON.parse(assets['/artifacts/prism-runtime-library.json'].bodyText);
 const {library:reference,...source}=model;
 assert.equal(reference,'blake3:'+Buffer.from(blake3(Buffer.from(assets['/artifacts/prism-runtime-library.json'].bodyText))).toString('hex'));
 // Compare all driver text and all other library data around this one function.
 const parts=library.drivers.controller;
 const indexes=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(handler)?[i]:[]);
 assert.equal(indexes.length,1);
 const [i]=indexes;
 assert.equal(parts[i].split(handler).length,2);
 parts[i]=parts[i].replace(handler,'<openBrowserUri>');
 const approved=[];
 let unreviewed=0;
 for(const {path,rows} of callbacks.modules)for(const row of rows)for(const c of row.callbacks){
   const position=loc=>c.line-loc.line||c.column-loc.column;
   if(path==='/manager-app.js'&&position(fn.loc.start)>=0&&position(fn.loc.end)<0){
     assert.equal(c.reviewed,undefined,c.name);
     assert.equal(row.classification.category,'model-target');
     unreviewed++;
   }
   if(c.reviewed)approved.push([path,row.entry,c.name,c.sha256,c.reviewed]);
 }
 assert.ok(unreviewed>0);
 return {handler:sha(handler),unreviewed,remaining:decisions.counts.modelTargetCallbacks,
   unchanged:{before:sha(script.slice(0,fn.start)),after:sha(script.slice(fn.end)),
     worker:sha(assets['/artifacts/edge-translator-shim.js'].bodyText),wasm:sha(bundle.wasmBase64),
     source:sha(JSON.stringify(source)),library:sha(JSON.stringify(library)),
     generic:decisions.generic,approved}};
}
for(const [parent,base,next,pin,extra] of pairs){
 const a=inspect(parent,base),b=inspect(next,pin);
 assert.notEqual(a.handler,b.handler);
 assert.deepEqual(b.unchanged,a.unchanged);
 assert.equal(b.unreviewed,a.unreviewed+extra);
 assert.equal(b.remaining,a.remaining+extra);
 console.log(next,b.unchanged.approved.length,'reviewed sites preserved,',b.unreviewed,'navigation sites still open');
}
