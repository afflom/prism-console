// Review installed stream owners. Run after building each pinned variant.
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {load} from './stream-fixture.mjs';
import * as pins from '../verifier/signing-journey.mjs';
import {setupFlowsImage} from '../verifier/setup-flows.mjs';
import {signingFlowsImage} from '../verifier/signing-flows.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {reviewedStreamCollection,routedStreamCollection,openStreamCollection} from '../verifier/stream-collection-review.mjs';

const original=['combined-editor','combined-session','session-pins'];
const routed=['stream-route','reader-flow','stage-ports','combined-flows','combined-ports','signing-flows',
 'reader-session','reader-reset','reader-actions','reader-owner','reader-media','reader-signing',
 'namespace-page','stage-plan','stage-transition','cutover','setup-flows','enrollment','combined-enrollment'];
const routedOpen=[
 ...openStreamCollection.slice(0,2),
 ...Object.entries({
  subscribeSource:'2e71dcadf5feeead57ed3638175343d457506559e4637ccd01df4e54c2838821',
  read:'bd5c03256c42e534fef9c9c0998750ee2fb46e0f1c46e16fdd26af4c0541e30f',
  check:'f047f831339c5491a7f114e765866cae533826a8fa4323a3062ce9bff36ce744',
  keep:'bcbe633c2411c57ec419d22673efe2238deecc25514dc17398b279fce8940701'
 }).map(([name,hash])=>['APP_STREAM_TYPES',name,hash])
];
const path='/manager-app.js',stream=rows=>rows.find(r=>r.entry==='APP_STREAM_TYPES').callbacks;
async function exercise(image){
 const m=structuredClone(image.model);
 Object.assign(m.stream,{title:['caption'],lists:['more','items'],groups:['parts'],record:'alternative',
  key:'address',items:'channels',storage:'cache',event:'notice',message:'added'});
 m.records.alternative={label:{value:'title'},address:{value:'uri'},posts:{value:'entries'}};
 m.stores.cache='review-store';
 m.texts.added='Added {stream.label} with {stream.posts.length}';
 const t=image.open(m),uri='uor://trial',keep={address:'uor://other',label:'retain'};
 t.state.channels=[keep,{address:uri,label:'old'}];
 const work=t.run(uri);
 t.pending[0].resolve({resolveResource:{
  address:keep.address,label:'wrong',title:'wrong',caption:'fresh',items:[{parts:[{id:'wrong'}]}],
  more:[{parts:[{id:'first'},{id:'second'}]},{parts:false}]
 }});
 const record=await work;
 assert.equal(record.address,uri);
 assert.equal(record.label,'fresh');
 assert.deepEqual(record.posts.map(x=>x.id),['first','second']);
 assert.deepEqual(t.state.channels,[record,keep]);
 assert.deepEqual(t.state.subscriptions,[]);
 assert.deepEqual(t.events,[['store','review-store',[record,keep]],['notify','notice','Added fresh with 2'],['render']]);
}
function review(image,sites,open){
 const {callbacks,decisions}=runtimeReview(image.bundle);
 const rows=callbacks.modules.find(m=>m.path===path).rows;
 const actual=stream(rows);
 assert.equal(decisions.counts.modelTargetCallbacks+decisions.counts.genericCallbacks,callbacks.totals.libraryAndMixed);
 assert.deepEqual(actual.filter(c=>!c.reviewed).map(c=>['APP_STREAM_TYPES',c.name,c.sha256]),open);
 const check=primitiveReviewSnapshot(image.bundle);
 const tree=parse(image.text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const bare=structuredClone(rows);
 for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
 const clean=structuredClone(bare);
 check(path,clean,tree);
 assert.deepEqual(clean,rows);
 for(const [,name,hash,category,[owner]] of sites){
  const hits=actual.filter(c=>c.name===name&&c.sha256===hash);
  assert.equal(hits.length,1);
  assert.deepEqual(hits[0].reviewed,{category,owner});
  const other=tree.body.find(n=>n.id?.name==='normalizeTypedItem');
  for(const move of [false,true]){
   const altered=structuredClone(bare);
   const c=stream(altered)[actual.indexOf(hits[0])];
   if(move)Object.assign(c,other.loc.start);
   else c.sha256='0'.repeat(64);
   assert.throws(()=>check(path,altered,tree),move?/Moved host helper/:/Unreviewed host helper/);
  }
 }
 return decisions.counts.modelTargetCallbacks;
}
const all=[...routed,...original];
const names=process.argv.length>2?process.argv.slice(2):all;
for(const name of names)assert.ok(all.includes(name),'Unknown stream fixture '+name);
for(const name of names){
 const pin=name==='setup-flows'?setupFlowsImage:name==='signing-flows'?signingFlowsImage:pins[name.replace(/-(.)/g,(_,c)=>c.toUpperCase())+'Image'];
 assert.ok(pin,name);
 const image=load(name,pin);
 await exercise(image);
 const count=original.includes(name)?review(image,reviewedStreamCollection,openStreamCollection):review(image,routedStreamCollection,routedOpen);
 console.log(name,pin.slice(0,8),count,'open');
}
console.log(names.length,'images, eight reviewed and six open stream callbacks each,',16*names.length,'mutations refused');
