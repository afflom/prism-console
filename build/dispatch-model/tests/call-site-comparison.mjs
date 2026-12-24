import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {reviewPrimitiveSites} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const evidence=name=>JSON.parse(readFileSync('../../docs/evidence/'+name+'.json'));
const approved=evidence('edge-calls'),prior=evidence('selection-site-comparison');
const effects=process.argv.includes('--clock-effects');
const clock=process.argv.includes('--stream-clock');
const raw=readFileSync(effects?'build/clock-effects.json':clock?'build/stream-clock.json':'build/edge-calls.json');
assert.equal(sha(raw),effects?'dd2c1fdb424e97594e5771c82070aea42a550437d7f20876c0ac47225c9ee9a0':clock?'cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f':'378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408');
const bundle=JSON.parse(raw),review=runtimeReview(bundle),modules=[];
const edge='/artifacts/edge-translator-shim.js';
assert.equal(review.decisions.counts.modelTargetCallbacks,effects?672:638);
assert.equal(review.decisions.counts.genericCallbacks,effects?166:201);
for(const {path,rows} of review.callbacks.modules){
 const text=bundle.assets[path].bodyText;
 const ast=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const sites=[...prior.modules.find(m=>m.path===path).sites];
 if(path===edge)sites.push(...approved.sites.map(s=>({...s,entry:'runKernelRequest',owner:'runKernelRequest'})));
 assert.equal(sites.length,path===edge?13:22);
 const inventories=path===edge?[rows,edgeCallbackInventory(bundle).rows]:[rows];
 const report=[];
 for(const inventory of inventories){
   const initial=structuredClone(inventory);
   const find=(items,s)=>{
     const owner=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===s.owner);
     const hits=items.find(r=>r.entry===s.entry).callbacks.filter(cb=>{
       if(cb.name!==s.name||cb.sha256!==s.sha256)return false;
       const pos=text.split('\n').slice(0,cb.line-1).reduce((n,line)=>n+line.length+1,0)+cb.column;
       return pos>=owner.start&&pos<owner.end;
     });
     assert.equal(hits.length,1,s.name);
     return hits[0];
   };
   for(const site of sites){
     const hit=find(initial,site);
     const owners=ast.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===site.owner);
     assert.equal(owners.length,1);
     const start=text.split('\n').slice(0,hit.line-1).reduce((n,line)=>n+line.length+1,0)+hit.column;
     const body=Buffer.from(text.slice(start)).subarray(0,hit.bytes).toString();
     assert.equal(sha(body),hit.sha256);
     assert.ok(start>=owners[0].start&&start+body.length<=owners[0].end);
     if(effects)assert.equal(hit.reviewed,undefined);
     else assert.equal(hit.reviewed.owner,site.owner);
     if(inventory===rows)report.push({entry:site.entry,owner:site.owner,name:hit.name,sha256:hit.sha256,
       line:hit.line,column:hit.column,enclosing:sha(text.slice(owners[0].start,owners[0].end))});
     delete hit.reviewed;
   }
   const again=structuredClone(initial);
   reviewPrimitiveSites(bundle,path,again,ast);
   assert.deepEqual(again,inventory);
   if(effects)continue;
   for(const key of [edge,'/manager-app.js','/index.html']){
     const other=structuredClone(bundle);
     other.assets[key].bodyText+=' ';
     const excluded=structuredClone(initial);
     reviewPrimitiveSites(other,path,excluded,ast);
     assert.deepEqual(excluded,initial);
   }
   for(const site of sites)for(const patch of [{line:1,column:0},{sha256:sha('changed')},{name:'other'}]){
     const altered=structuredClone(initial);
     Object.assign(find(altered,site),patch);
     assert.throws(()=>reviewPrimitiveSites(bundle,path,altered,ast),assert.AssertionError);
   }
 }
 modules.push({path,sha256:sha(text),sites:report});
}
if(effects){
 const approvedClock=evidence('clock-sites');
 const withoutLocations=sites=>sites.map(({line,column,...site})=>site);
 for(const {path,sites} of modules){
   const previous=approvedClock.modules.find(m=>m.path===path);
   assert.deepEqual(withoutLocations(sites),withoutLocations(previous.sites));
 }
}
const results={image:sha(raw),reviewed:!effects,counts:review.decisions.counts,modules};
if(process.argv.includes('--update'))writeFileSync('../../docs/evidence/'+(effects?'clock-effects-sites':clock?'clock-sites':'call-sites')+'.json',JSON.stringify(results,null,2)+'\n');
console.log(results.image,results.counts);
