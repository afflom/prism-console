// The build with the worker's dispatch rules in the model, against f78d6e9f.
// node tests/edge-dispatch.mjs [--functions part/of|--rules|--compiler part/of]
// tests/worker-dispatch-review.mjs --image=edge-dispatch compares the behavior.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {reviewedDispatchSites} from '../verifier/edge-dispatch-sites.mjs';
import {helpers,field,guard} from '../verifier/edge-dispatch.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('edge-dispatch','0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1');
const [mode,shard='0/1']=process.argv.slice(2),[part,of]=shard.split('/').map(Number),names=helpers.map(([name])=>name);
const nodes=text=>new Map(parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true}).body.map(n=>[n.type==='ExportDefaultDeclaration'?'default':n.id?.name??n.declarations?.[0].id.name,n]));
const alter=(path,change)=>({...image.assets[path],bodyText:change(image.assets[path].bodyText)});
if(!mode){
 const parent=load('recovery-page','f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e');
 // Only the worker, its library and source, and what lists them differ.
 const differs=(a,b)=>JSON.stringify(a.assets[b])!==JSON.stringify(parent.assets[b]);
 assert.deepEqual(Object.keys(image.assets),Object.keys(parent.assets));
 const changed=Object.keys(image.assets).filter(path=>differs(image,path));
 assert.ok([edge,library,sourcePath].every(path=>changed.includes(path))&&!changed.includes('/manager-app.js'));
 // In the worker, only the listed functions and the new declaration differ.
 const body=b=>new Map([...nodes(b.assets[edge].bodyText)].map(([name,n])=>[name,b.assets[edge].bodyText.slice(n.start,n.end)])),before=body(parent),after=body(image);
 assert.deepEqual([...before.keys()].filter(name=>!after.has(name)),[]);
 assert.deepEqual([...after].filter(([name,text])=>before.get(name)!==text).map(([name])=>name).sort(),['edgeDispatch',...names].sort());
 // Require the exact independent review for changed owners. Preserve all other reviews.
 const reviews=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
 const own=line=>names.includes(line.split(' ').at(-1))&&line.startsWith(edge);
 const now=reviews(image),preserved=now.filter(line=>!own(line));
 const expected=reviewedDispatchSites.flatMap(([entry,name,digest,category,owners])=>
   owners.map(owner=>[edge,entry,name,digest,category,owner].join(' ')));
 assert.deepEqual(now.filter(own).sort(),expected.sort());
 assert.deepEqual(preserved.sort(),reviews(parent).filter(line=>!own(line)).sort());
 console.log(changed.length,'assets differ,',preserved.length,'reviews kept,',expected.length,'dispatch sites reviewed');
}else if(mode==='--functions'){
 // The same change in the worker and in the library, so that only the pin can notice.
 const text=image.assets[edge].bodyText,found=nodes(text);let refused=0;
 for(const [i,name] of names.entries()){
  if(i%of!==part||name==='default')continue;
  const at=found.get(name).body.start+1,around=text.slice(at-30,at+30),insert=t=>{assert.equal(t.split(around).length,2);return t.replace(around,()=>around.slice(0,30)+'0;'+around.slice(30))};
  const both={...image,assets:{...image.assets,[edge]:alter(edge,insert),[library]:alter(library,t=>{const lib=JSON.parse(t);lib.drivers.edgeHost[3]=insert(lib.drivers.edgeHost[3]);return JSON.stringify(lib)})}};
  assert.throws(()=>runtimeReview(both),/Changed dispatch helper|Changed edge call consumer/,name);refused++;
 }
 console.log(refused,'altered functions refused');
}else if(mode==='--rules'){
 const pairs=[['"suffix":".workers.dev"','"suffix":".example.dev"'],['"alone":"instance"','"alone":"draftId"'],['"ledger":["index","entries"]','"ledger":["index"]'],['"run":"grant"','"run":"read"']];
 for(const [from,to] of pairs){
  const change=t=>{assert.equal(t.split(from).length,2,from);return t.replace(from,()=>to)};
  assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[edge]:alter(edge,change),[sourcePath]:alter(sourcePath,change)}}),/Unreviewed dispatch rules/);
 }
 // A compiler that no longer checks the rules, or a page without the model.
 const source=JSON.parse(image.assets[sourcePath].bodyText),drop=structuredClone(source),checks=drop.runtime.services['compiler.edgeHost'].output.checks;
 assert.deepEqual(checks.at(-1).unless.$all[1],guard(checks.at(-1).unless.$all[1].$equal[1]));assert.ok(field);
 checks.at(-1).unless=checks.at(-1).unless.$all[0];
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[sourcePath]:{...image.assets[sourcePath],bodyText:JSON.stringify(drop)}}}),/The compiler does not check the dispatch rules/);
 delete source.runtime.edgeDispatch;
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[sourcePath]:{...image.assets[sourcePath],bodyText:JSON.stringify(source)}}}),/The dispatch rules are missing/);
 console.log(pairs.length+2,'altered rule sets refused');
}else{
 assert.equal(mode,'--compiler');
 const host=await loadHost(image.assets[edge].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 const edits=[r=>r.edgeDispatch.request.pop(),r=>{r.edgeDispatch.replay.effects.cache_del={answer:{ok:true}}},r=>{delete r.edgeDispatch}];
 for(const [i,edit] of edits.entries()){
  if(i%of!==part)continue;
  const source=JSON.parse(image.assets[sourcePath].bodyText);edit(source.runtime);
  const changed=new Map(assets);changed.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const r=await (await boot(host,wasmBytes,changed,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.ok(r.isError);assert.equal(r.structuredContent.code,'INVALID_RELEASE_SELECTION');
  }
  console.log('altered rule set',i,'refused by the compiler on both engines');
 }
}
