// Exercise the inventory separately from rebuilds so a compiler refusal
// cannot mask a missing check in the verifier.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';
import {verifyServedSuccessor,successorOwners} from '../verifier/served-successor.mjs';
const parseModule=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'});
const read=name=>JSON.parse(readFileSync('build/'+name+'.json'));
const base=read('directory-eligible'),edge=base.assets['/artifacts/edge-translator-shim.js'].bodyText;
const source=base.assets[sourcePath],initial=source.bodyText;
const check=(text=edge)=>verifyAuthorityHosts(base,parseModule(text),text);
check();
for(const [change,refusal] of [
 [runtime=>runtime.directory.subjectPattern='.*',/Unreviewed directory rules/],
 [runtime=>runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_DIRECTORY_POLICY').unless=true,/Changed directory check/]
]){
 const doc=JSON.parse(initial);
 change(doc.runtime);
 source.bodyText=JSON.stringify(doc);
 assert.throws(()=>check(),refusal);
 source.bodyText=initial;
}
assert.throws(()=>check(edge.replace('const PRIVATE_DIRECTORY=', 'let PRIVATE_DIRECTORY=')),/Wrong directory projection/);
for(const key of ['readDirectory','acceptsGrantee']){
 const changed=edge.replace('function '+key+'(','function '+key+' (');
 assert.throws(()=>check(changed),new RegExp('Changed authority host '+key));
}
console.log('Refused five substitutions in the directory, compiler and host');
for(const name of ['authority-trust','authority-eligible','directory-eligible','served-directory','factored-directory']){
 const bundle=name==='directory-eligible'?base:read(name);
 const approved=['served-directory','factored-directory'].includes(name);
 const sites=['issuerDecode','issuerSign','oidcJson','projectionBytes'];
 function verifyInventory(image,eligible){
   const {decisions,callbacks}=runtimeReview(image);
   const {counts}=decisions;
   const original={'authority-trust':679,'authority-eligible':692,'directory-eligible':692}[name]??699;
   assert.equal(counts.modelTargetCallbacks,original-(eligible?4:0));
   assert.equal(counts.genericCallbacks,eligible?170:166);
   const matches=callbacks.modules.find(m=>m.path==='/artifacts/edge-translator-shim.js').rows
     .flatMap(r=>r.callbacks).filter(c=>sites.includes(c.name));
   assert.deepEqual(matches.map(c=>c.name).sort(),sites);
   for(const c of matches)assert.equal(c.reviewed?.owner,eligible?c.name:undefined);
 }
 verifyInventory(bundle,approved);
 // Same modules, different full image. No access approval may carry over.
 if(approved)verifyInventory({...bundle,reviewTest:1},false);
 const text=bundle.assets['/manager-app.js'].bodyText,tree=parseModule(text);
 assert.equal(verifyServedSuccessor(tree,text),approved);
 if(name!=='served-directory')continue;
 for(const key of successorOwners){
   const node=tree.body.find(n=>(n.id?.name??n.declarations?.[0]?.id?.name)===key);
   const start=node.body?.start??node.declarations[0].init.start;
   const changed=text.slice(0,start)+' '+text.slice(start);
   assert.throws(()=>verifyServedSuccessor(parseModule(changed),changed),new RegExp('Changed successor declaration '+key));
 }
}
console.log('Verified five inventories and refused',successorOwners.length,'changed successor declarations');
