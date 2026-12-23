// Compare bindings by ordinal, without the shortening transform.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>Buffer.from(blake3(b)).toString('hex');
const service='compiler.intrinsicCatalog';
function inspect(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const image=JSON.parse(raw);
 const source=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const library=image.assets['/artifacts/prism-runtime-library.json'].bodyText;
 assert.equal(source.library,'blake3:'+digest(Buffer.from(library)));
 const lib=JSON.parse(library);
 const rule=source.runtime.services[service];
 const slot=lib.kernel.functions.find(f=>f.service===service);
 assert.deepEqual(slot.layouts,[digest(Buffer.from(canonical(rule)))]);
 delete slot.layouts;
 delete source.library;
 return {raw,image,lib,source,actions:rule.actions.actions};
}
function slots(action){
 const ids=new Map(action.locals.map((key,i)=>[key,i]));
 assert.equal(ids.size,action.locals.length);
 function index(node){
   if(!Array.isArray(node))return node;
   const [op,...args]=node;
   if(op==='read'||op==='bind'){
     assert.ok(ids.has(args[0]));
     args[0]=ids.get(args[0]);
   }
   return [op,...args.map(index)];
 }
 return {...action,locals:ids.size,body:index(action.body)};
}
const before=inspect('edge-response','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e');
const after=inspect('catalog-locals','6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4');
assert.ok(before.image.wasmBase64===after.image.wasmBase64);
assert.deepEqual(after.lib,before.lib);
let changed=0;
for(const [name,action] of Object.entries(before.actions)){
 const next=after.actions[name];
 if(!action.sealed||!action.locals?.length)continue;
 assert.deepEqual(slots(next),slots(action));
 if(JSON.stringify(action.locals)!==JSON.stringify(next.locals))changed++;
 after.actions[name]=action;
}
assert.deepEqual(after.source,before.source);
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/index.html'])
 assert.ok(after.image.assets[path].bodyText===before.image.assets[path].bodyText,path);
assert.ok(changed&&before.raw.length>after.raw.length);
console.log(changed,'local tables, identical Wasm, controller, worker and HTML, saved',before.raw.length-after.raw.length);
