// Check which prior reviews survive the live graph edits. Compare the entire
// enclosing declaration even when a nested callback's own bytes still match.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {decisionRows,reviewPrimitiveSites,reviewHostSites} from '../verifier/host-sites.mjs';

const edge='/artifacts/edge-translator-shim.js';
function inspect(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(bytes).digest('hex'),pin);
 const bundle=JSON.parse(bytes);
 const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const {modules,totals}=classifyCallbacks(bundle);
 const parts=new Map();
 for(const {path,rows} of modules){
   const text=bundle.assets[path].bodyText;
   const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   const owners=new Map();
   for(const node of tree.body){
     const decl=node.declaration??node,key=decl.id?.name??decl.declarations?.[0]?.id?.name;
     if(key){
       assert.ok(!owners.has(key),key);
       owners.set(key,text.slice(node.start,node.end));
     }
   }
   parts.set(path,{tree,rows,owners});
 }
 return {bundle,runtime,parts,totals};
}
const before=inspect('combined-paths','352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const sites=rows=>rows.flatMap(r=>r.callbacks.filter(c=>c.reviewed).map(c=>
 [r.entry,c.name,c.kind,c.sha256,c.reviewed.owner,c.reviewed.category]));
const generic=rows=>rows.filter(r=>r.classification.category!=='model-target').map(r=>
 [r.entry,r.classification.category,r.callbacks.map(c=>[c.name,c.kind,c.sha256])]);
for(const [name,pin,offline] of [
 ['combined-live-preview','6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce',false],
 ['edge-response','51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e',true]
]){
 const {bundle,runtime,parts,totals}=inspect(name,pin);
 const stableModel=model=>{
   const result=structuredClone(model);
   delete result.services['release.preview'];
   if(offline){
     delete result.services['compiler.editDecision'];
     delete result.edgeDisplay.offline;
     delete result.edgeDisplay.preview;
   }
   return result;
 };
 assert.deepEqual(stableModel(runtime),stableModel(before.runtime));
 const changed=['releaseReview','serveGraphPreview','runKernelRequest'];
 if(offline)changed.push('renderBootstrapAnchorHtml');
 let checked=0,held=0,application=0;
 for(const [path,{tree,rows,owners}] of parts){
   const prior=before.parts.get(path);
   assert.deepEqual(generic(rows),generic(prior.rows));
   const expected=sites(prior.rows).filter(([,,,,owner])=>{
     assert.ok(owners.has(owner));
     if(changed.includes(owner)){
       assert.notEqual(owners.get(owner),prior.owners.get(owner),owner);
       held++;
       return false;
     }
     assert.equal(owners.get(owner),prior.owners.get(owner),owner);
     return true;
   });
   assert.deepEqual(sites(rows),expected);
   if(path===edge)assert.deepEqual(sites(edgeCallbackInventory(bundle).rows),expected);
   const classified=decisionRows(rows).filter(r=>r.classification.category==='model-target');
   application+=classified.reduce((sum,r)=>sum+r.library+r.mixed,0);
   const bare=structuredClone(rows),positions=[];
   for(const row of bare)for(const c of row.callbacks)if(c.reviewed){
     positions.push(c);
     delete c.reviewed;
   }
   function replay(){
     const copy=structuredClone(bare);
     if(path===edge)reviewHostSites(copy,tree,runtime.edgeDisplay);
     reviewPrimitiveSites(bundle,path,copy,tree);
     return sites(copy);
   }
   assert.deepEqual(replay(),expected);
   for(const c of positions){
     const line=c.line;
     c.line=0;
     assert.throws(replay,assert.AssertionError,c.name);
     c.line=line;
     checked++;
   }
 }
 assert.equal(held,offline?15:14);
 assert.equal(checked+held,218);
 assert.equal(totals.libraryAndMixed,942);
 assert.equal(application,offline?579:578);
 console.log(name,{checked,held,application,generic:totals.libraryAndMixed-application});
}
