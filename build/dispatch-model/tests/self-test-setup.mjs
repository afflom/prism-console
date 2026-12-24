// Exercise the emitted operations with model choices different from the
// defaults. Identity flow controls also run in identity-exchange-review.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {selfTestImage} from '../verifier/self-test.mjs';
import {selfTestSetupSites} from '../verifier/self-test-setup.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';

const raw=readFileSync('build/self-test.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),selfTestImage);
const bundle=JSON.parse(raw),page='/manager-app.js',text=bundle.assets[page].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const fn=name=>{
 const matches=tree.body.map(n=>n.declaration??n).filter(n=>n.id?.name===name);
 assert.equal(matches.length,1);
 return text.slice(matches[0].start,matches[0].end);
};
const requests=[],writes=[];
const ctx={
 gql:async(q,a,o)=>{requests.push([q,a,o]);if(q==='fail')throw Error('request failed');return a},
 journeyText:s=>s,requireMatch:assert.ok,
 custodyPutMeta:async(k,v)=>writes.push(['meta',k,v]),
 localStorage:{setItem:(k,v)=>writes.push(['local',k,v])},
 probeAct:(name,args)=>[name,...args],probeValue:(name,args)=>[name,...args]
};
const [value,act]=new Function(...Object.keys(ctx),['setupValue','setupPlace','setupAct'].map(fn).join('\n')+'\nreturn [setupValue,setupAct]')(...Object.values(ctx));
const facts={desk:{stores:['a','b'],keys:{a:'first',b:'second',other:'forbidden'}}};
assert.deepEqual(value('pairs',[['b','a'],[1,2]],facts),[['b',1],['a',2]]);
assert.deepEqual(value('other',[1,2,3],facts),['other',1,2,3]);
assert.deepEqual(await act('other',[4,5,6],facts),['other',4,5,6]);
const gather=rows=>act('gather',[rows],facts);
const jobs=[{skip:true,query:'skip',spare:0},{query:'ok',ask:'sent',open:true,spare:'ignored'}];
for(const spare of [null,false,'',17,{refused:true}])jobs.push({query:'fail',spare});
assert.deepEqual(await gather(jobs),[0,'sent',null,false,'',17,{refused:true}]);
assert.deepEqual(requests,[['ok','sent',true],...Array(5).fill(['fail',undefined,undefined])]);
await assert.rejects(gather([{query:'fail'}]),/request failed/);
await assert.rejects(gather([Object.assign(Object.create({spare:true}),{query:'fail'})]),/request failed/);
await act('putMeta',[[['b',1],['a',2]]],facts);
await act('keep',['b',3],facts);
await assert.rejects(act('keep',['other',4],facts),/Unknown place/);
await assert.rejects(act('putMeta',[[['other',5]]],facts),/Unknown place/);
assert.deepEqual(writes,[['meta','second',1],['meta','first',2],['local','second',3]]);

const review=runtimeReview(bundle),check=primitiveReviewSnapshot(bundle);
const rows=review.callbacks.modules.find(m=>m.path===page).rows;
const bare=structuredClone(rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
check(page,structuredClone(bare),tree);
for(const [entry,name,hash,category,[owner]] of selfTestSetupSites){
 const find=list=>list.find(r=>r.entry===entry).callbacks.find(c=>c.sha256===hash);
 const site=find(rows);
 assert.equal(site.name,name);
 assert.deepEqual(site.reviewed,{owner,category});
 for(const change of [c=>c.sha256='0'.repeat(64),c=>c.line=0]){
  const copy=structuredClone(bare);
  change(find(copy));
  assert.throws(()=>check(page,copy,tree),/Unreviewed host helper|Moved host helper/);
 }
}
console.log('Setup requests, modeled fallback, storage and ten site refusals passed',review.decisions.counts);
