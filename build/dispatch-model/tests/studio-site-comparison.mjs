// Compare prior review sites to a new module pair. Do not grant approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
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
const raw=readFileSync('build/lexical.json');
assert.equal(sha(raw),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
const bundle=JSON.parse(raw),review=runtimeReview(bundle);
const report={image:sha(raw),scope:'Exact source matches for independent review only',modules:[]};
for(const path of [browser,edge]){
 const text=bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const inventories=[review.callbacks.modules.find(m=>m.path===path).rows];
 if(path===edge)inventories.push(edgeCallbackInventory(bundle).rows);
 const results=[];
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
     assert.equal(match({...hit,sha256:sha(source+' ')}),false);
     assert.equal(match({...hit,line:1,column:0}),false);
     return {line:hit.line,column:hit.column};
   });
   for(const record of matches)assert.deepEqual(record,matches[0]);
   assert.ok(matches[0],owner+" "+name);
   results.push({entry,owner,name,sha256,location:matches[0]});
   console.log(owner,name,matches[0]);
 }
 report.modules.push({path,sha256:sha(text),inventories:inventories.length,sites:results});
}
writeFileSync('build/studio-site-comparison.json',JSON.stringify(report,null,2)+'\n');
