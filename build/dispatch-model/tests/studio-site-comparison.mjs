// Compare prior review sites to a new module pair. Do not grant approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
import {reviewPrimitiveSites} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>JSON.parse(readFileSync('../../docs/evidence/'+name+'.json'));
const browser='/manager-app.js',edge='/artifacts/edge-translator-shim.js';
const previous=read('studio-primitives').find(s=>s.image==='studio-paths');
const sites=[...read('primitive-review').candidates,...previous.sites.map(site=>({
 ...site,entry:previous.entry,owner:previous.owner,path:browser
}))];
assert.equal(sites.length,16);
const selection=process.argv.includes('--selection-scopes');
const combined=process.argv.includes('--combined');
if(selection){
 assert.ok(!combined);
 sites.push(...read('combined-primitives').sites.filter((s,i)=>i<10||[14,16,17,18].includes(i)));
 assert.equal(sites.length,30);
}
const prior=readFileSync('build/lexical.json');
assert.equal(sha(prior),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
const raw=selection?readFileSync('build/selection-measurement-combined-short.json'):combined?readFileSync('build/measurement-combined.json'):prior;
if(selection)assert.equal(sha(raw),'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600');
if(combined)assert.equal(sha(raw),'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547');
const bundle=JSON.parse(raw),review=runtimeReview(bundle);
const report={image:sha(raw),scope:'Exact source matches for independent review only',modules:[]};
for(const path of [browser,edge]){
 const text=bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const inventories=[review.callbacks.modules.find(m=>m.path===path).rows];
 if(path===edge)inventories.push(edgeCallbackInventory(bundle).rows);
 const results=[];
 const baseline=selection?readFileSync('build/measurement-combined.json'):prior;
 if(selection)assert.equal(sha(baseline),'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547');
 const original=JSON.parse(baseline).assets[path].bodyText;
 const oldTree=parse(original,{ecmaVersion:'latest',sourceType:'module'});
 const structural=n=>sha(JSON.stringify(n,(key,value)=>['start','end','loc'].includes(key)?undefined:value));
 for(const rows of inventories){
   const initial=structuredClone(rows);
   if(selection){
     reviewPrimitiveSites(bundle,path,initial,tree);
     assert.deepEqual(initial,rows);
     continue;
   }
   const recorded=read(combined?'combined-site-comparison':'studio-site-comparison').modules.find(m=>m.path===path).sites.slice();
   if(combined)for(const [i,s] of read("combined-primitives").sites.entries()){
     if(s.path!==path)continue;
     const hit=initial.find(row=>row.entry===s.entry).callbacks.find(c=>c.sha256===s.sha256);
     if(i<10||[14,16,17,18].includes(i)){
       assert.deepEqual(hit.reviewed,{owner:s.owner,category:s.proposed});
       recorded.push({...s,location:s});
     }else assert.equal(hit.reviewed,undefined);
   }
   const locate=(items,site)=>items.find(r=>r.entry===site.entry).callbacks.find(c=>
     c.sha256===site.sha256&&c.line===site.location.line&&c.column===site.location.column);
   for(const site of recorded){
     const hit=locate(initial,site);
     assert.equal(hit.reviewed.owner,site.owner);
     delete hit.reviewed;
   }
   const again=structuredClone(initial);
   reviewPrimitiveSites(bundle,path,again,tree);
   assert.deepEqual(again,rows);
   for(const changed of [browser,edge,'/index.html']){
     const other=structuredClone(bundle);
     other.assets[changed].bodyText+=' ';
     const unapproved=structuredClone(initial);
     reviewPrimitiveSites(other,path,unapproved,tree);
     assert.deepEqual(unapproved,initial);
   }
   for(const site of recorded){
     for(const change of [{line:1,column:0},{sha256:sha('changed')},{name:'renamed'}]){
       const altered=structuredClone(initial);
       Object.assign(locate(altered,site),change);
       assert.throws(()=>reviewPrimitiveSites(bundle,path,altered,tree),assert.AssertionError);
     }
   }
 }
 for(const {entry,owner,name,source,sha256} of sites.filter(s=>s.path===path)){
   assert.equal(sha(source),sha256);
   const declarations=tree.body.filter(s=>s.id?.name===owner);
   assert.ok(declarations.length<=1);
   const [fn]=declarations;
   const matches=inventories.map(rows=>{
     const group=rows.find(r=>r.entry===entry);
     assert.ok(group);
     const match=cb=>{
       if(!fn||cb.kind!=='library'||cb.name!==name||cb.sha256!==sha256)return false;
       const start=text.split('\n').slice(0,cb.line-1).reduce((n,line)=>n+line.length+1,0)+cb.column;
       return start>=fn.start&&start+source.length<=fn.end&&text.startsWith(source,start);
     };
     const hits=group.callbacks.filter(match);
     assert.ok(hits.length<=1);
     if(!hits.length)return null;
     const [hit]=hits;
     if(selection)assert.equal(hit.reviewed,undefined);
     assert.equal(match({...hit,sha256:sha(source+' ')}),false);
     assert.equal(match({...hit,line:1,column:0}),false);
     return {line:hit.line,column:hit.column};
   });
   for(const record of matches)assert.deepEqual(record,matches[0]);
   assert.ok(matches[0],owner+" "+name);
   results.push({entry,owner,name,sha256,location:matches[0]});
   if(combined||selection){
     assert.ok(matches[0]);
     const old=oldTree.body.filter(n=>n.id?.name===owner);
     assert.equal(old.length,1);
     const before=original.slice(old[0].start,old[0].end),after=text.slice(fn.start,fn.end);
     assert.equal(structural(fn),structural(old[0]),owner);
     if(!selection&&owner==='checkPersonalStatement')assert.equal(before.length-after.length,2);
     else assert.ok(before===after,owner);
     results.at(-1).enclosing={prior:sha(before),current:sha(after),tree:structural(fn)};
   }
   console.log(owner,name,matches[0]);
 }
 report.modules.push({path,sha256:sha(text),inventories:inventories.length,sites:results});
}
writeFileSync(selection?'build/selection-site-comparison.json':combined?'build/combined-site-comparison.json':'build/studio-site-comparison.json',JSON.stringify(report,null,2)+'\n');
