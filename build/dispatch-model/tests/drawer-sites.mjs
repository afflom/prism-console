// Check the independent inventory against emitted browser functions.
// The stream fix changed enter and session. Neither inherits its old review.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {load} from './stream-fixture.mjs';
import {combinedEnrollmentImage,streamSessionImage,drawerPolicyImage} from '../verifier/signing-journey.mjs';
import {primitiveReviewSnapshot,combinedDrawerSites} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const inventory=JSON.parse(readFileSync(new URL('../../../docs/evidence/drawer-inventory.json',import.meta.url)));
assert.equal(inventory.image,drawerPolicyImage);
assert.equal(inventory.entry,'renderHome');
assert.equal(inventory.callbacks.length,14);
assert.deepEqual(combinedDrawerSites.map(([entry,name,sha256,,[owner]])=>({entry,owner,name,sha256})),
 inventory.callbacks.map(({owner,name,sha256})=>({entry:inventory.entry,owner,name,sha256})));

const path='/manager-app.js';
for(const [label,pin,changed] of [
 ['combined-enrollment',combinedEnrollmentImage,[]],
 ['stream-session',streamSessionImage,['enter','session']]
]){
 const {bundle,text}=load(label,pin);
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const {callbacks}=runtimeReview(bundle);
 const rows=callbacks.modules.find(m=>m.path===path).rows;
 const drawer=rows.findIndex(row=>row.entry===inventory.entry);
 const base=structuredClone(rows);
 for(const row of base)for(const c of row.callbacks)delete c.reviewed;
 const check=primitiveReviewSnapshot(bundle),replay=structuredClone(base);
 check(path,replay,tree);
 assert.deepEqual(replay,rows);
 const sites=rows[drawer].callbacks;
 let count=0;
 for(const [,name,sha256,category,[owner]] of combinedDrawerSites){
  const hits=sites.flatMap((c,index)=>c.name===name&&c.sha256===sha256?[index]:[]);
  if(changed.includes(name)){
   assert.equal(hits.length,0);
   assert.equal(sites.filter(c=>c.name===name&&!c.reviewed).length,1);
   continue;
  }
  assert.equal(hits.length,1,name);
  const [i]=hits;
  assert.deepEqual(sites[i].reviewed,{category,owner});
  for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
   const altered=structuredClone(base);
   Object.assign(altered[drawer].callbacks[i],change);
   assert.throws(()=>check(path,altered,tree),change.sha256?/Unreviewed host helper/:/Moved host helper/);
   count++;
  }
 }
 assert.equal(count,2*(14-changed.length));
 console.log(label,14-changed.length,'drawer sites matched,',count,'changed digests or positions rejected');
}
