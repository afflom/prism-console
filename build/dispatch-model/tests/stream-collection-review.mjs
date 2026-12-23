// Independent review of the 8 model-driven APP_STREAM_TYPES callbacks on
// combined-browser (72effce9) and its stream-collection lineage (2a91b5da,
// a5a8da0e, 8360bb8d, 72effce9, 1550aa33). Routing (read), normalization
// (normalizeTypedItem), and request lifetime/placement (subscribeSource,
// check, keep) stay explicitly open. Zero changes to any measured image.
//   node tests/stream-collection-review.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {classifyCallbacks,runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot,streamCollectionSiteOwners} from '../verifier/host-sites.mjs';
import {openStreamCollection,reviewedStreamCollection} from '../verifier/stream-collection-review.mjs';
import {browserOrderImage,combinedBrowserImage,displaySessionImage,stageImage} from '../verifier/signing-journey.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const load=(stem,pin)=>{
 const bytes=readFileSync('build/'+stem+'.json');
 assert.equal(sha(bytes),pin,stem);
 return JSON.parse(bytes);
};
const appPath='/manager-app.js';
const entry='APP_STREAM_TYPES';
const targets=[
 ['combined-browser',combinedBrowserImage],
 ['browser-order',browserOrderImage],
 ['stage-commit',stageImage],
 ['stream-collection','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903'],
 ['display-session',displaySessionImage]
];
const preStream=[
 ['shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb'],
 ['issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536']
];

const locate=text=>{
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const lineStarts=[];let acc=0;
 for(const l of text.split('\n')){lineStarts.push(acc);acc+=l.length+1;}
 return {tree,offsetOf:c=>lineStarts[c.line-1]+c.column};
};

// 1. Verify exact 8 cleared callbacks and 6 open callbacks across all 5 images.
let refExtract=null,refSubscribe=null,combinedBundle=null,combinedRow=null,combinedTree=null;
for(const [stem,pin] of targets){
 const bundle=load(stem,pin);
 const appText=bundle.assets[appPath].bodyText;
 const {tree,offsetOf}=locate(appText);
 const review=runtimeReview(bundle);
 const inv=classifyCallbacks(bundle);
 assert.equal(review.decisions.counts.modelTargetCallbacks+review.decisions.counts.genericCallbacks,inv.totals.libraryAndMixed);
 const row=inv.modules.find(m=>m.path===appPath).rows.find(r=>r.entry===entry);
 assert.equal(reviewedStreamCollection.length,8);
 assert.equal(openStreamCollection.length,6);
 assert.deepEqual(streamCollectionSiteOwners,['extractStreamEntities','subscribeSource']);

 const openActual=row.callbacks.filter(c=>!c.reviewed).map(c=>[entry,c.name,c.sha256]);
 assert.deepEqual(openActual,openStreamCollection,stem+' open mismatch');

 for(const [,name,digest,category,[holder]] of reviewedStreamCollection){
  const node=tree.body.find(s=>(s.declaration??s).id?.name===holder);
  assert.ok(node,'Missing owner '+holder);
  const hits=row.callbacks.filter(c=>c.name===name&&c.sha256===digest&&offsetOf(c)>=node.start&&offsetOf(c)<node.end);
  assert.equal(hits.length,1,stem+' '+name+' '+digest);
  assert.equal(hits[0].kind,'library',stem+' '+name);
  assert.equal(hits[0].reviewed?.category,category,stem+' '+name);
  assert.equal(hits[0].reviewed?.owner,holder,stem+' '+name);
 }
 const exNode=tree.body.find(s=>(s.declaration??s).id?.name==='extractStreamEntities');
 const subNode=tree.body.find(s=>(s.declaration??s).id?.name==='subscribeSource');
 const exSrc=appText.slice(exNode.start,exNode.end);
 const subSrc=appText.slice(subNode.start,subNode.end);
 if(refExtract===null){refExtract=exSrc;refSubscribe=subSrc;}
 else{assert.equal(exSrc,refExtract,stem+' extractStreamEntities drift');assert.equal(subSrc,refSubscribe,stem+' subscribeSource drift');}
 if(stem==='combined-browser'){
  assert.equal(review.decisions.counts.modelTargetCallbacks,328);
  assert.equal(review.decisions.counts.genericCallbacks,717);
  combinedBundle=bundle;combinedRow=row;combinedTree=tree;
 }
}

// 2. Pre-stream isolation: zero of the 8 clearances on 51a56416 or e78f20a3.
for(const [stem,pin] of preStream){
 const bundle=load(stem,pin);
 const row=classifyCallbacks(bundle).modules.find(m=>m.path===appPath).rows.find(r=>r.entry===entry);
 for(const [,name,digest] of reviewedStreamCollection){
  const hit=row.callbacks.find(c=>c.name===name&&c.sha256===digest);
  assert.equal(hit,undefined,'Unexpected pre-stream match on '+stem+': '+name);
 }
 assert.equal(row.callbacks.filter(c=>c.reviewed&&['extractStreamEntities','subscribeSource'].includes(c.reviewed.owner)).length,0,stem);
}

// 3. Emitted-code behavioral + model-substitution tests (from 72effce9).
const appText=combinedBundle.assets[appPath].bodyText;
const {offsetOf}=locate(appText);
const cbSrc=digest=>{
 const c=combinedRow.callbacks.find(x=>x.sha256===digest);
 assert.ok(c,'Missing callback '+digest);
 const s=offsetOf(c);
 return appText.slice(s,s+c.bytes);
};

// 3a. extractStreamEntities + its 4 nested projections.
{
 const mkExtract=(browse,normalizeTypedItem,browseFirst,browseRecord)=>new Function(
  'browse','normalizeTypedItem','browseFirst','browseRecord',
  'return '+cbSrc('8b08e8253c7a08ced8cb53c1ea2fb76d63fd01d82e91f0c173016cc229f68f7f')
 )(browse,normalizeTypedItem,browseFirst,browseRecord);

 const calls=[];
 const norm=(row,title,uri)=>{calls.push([row,title,uri]);return {norm:row.v,title,uri};};
 const first=(keys,doc,uri)=>{for(const k of keys)if(doc?.[k])return doc[k];return uri;};
 const rec=(name,fields)=>({record:name,...fields});

 // Substituted title fallback, lists priority order, groups ([null,'children']), and record name.
 const modelA={stream:{title:['headline','name'],lists:['alt','items'],groups:[null,'children'],record:'recA'}};
 const docA={name:'fallback',headline:'Top',items:[{v:'wrong'}],alt:[{v:'root',children:[{v:'child1'},{v:'child2'}]},{v:'leaf',children:'not-array'}]};
 const outA=mkExtract(modelA,norm,first,rec)(docA,'uor://a');
 assert.equal(outA.record,'recA');
 assert.equal(outA.title,'Top');
 assert.equal(outA.uri,'uor://a');
 assert.deepEqual(outA.entries,[
  {norm:'root',title:'Top',uri:'uor://a'},
  {norm:'child1',title:'Top',uri:'uor://a'},
  {norm:'child2',title:'Top',uri:'uor://a'},
  {norm:'leaf',title:'Top',uri:'uor://a'}
 ]);
 assert.equal(calls.length,4);

 // Substituted lists priority reversed, groups=['nested'] only, missing title falls back to uri.
 const modelB={stream:{title:['missing'],lists:['items','alt'],groups:['nested'],record:'recB'}};
 const docB={alt:[{v:'ignored'}],items:[{nested:[{v:'n1'}]},{v:'no-nested'}]};
 const outB=mkExtract(modelB,norm,first,rec)(docB,'uor://b');
 assert.deepEqual(outB,{record:'recB',title:'uor://b',uri:'uor://b',entries:[{norm:'n1',title:'uor://b',uri:'uor://b'}]});

 // Missing / non-array lists falls back to [].
 const modelC={stream:{title:['name'],lists:['one','two'],groups:[null],record:'recC'}};
 const outC=mkExtract(modelC,norm,first,rec)({one:'nope',two:42},'uor://c');
 assert.deepEqual(outC,{record:'recC',title:'uor://c',uri:'uor://c',entries:[]});
}

// 3b. subscribeSource's 3 cleared callbacks: key filter, store, tell.
{
 // Key filter: k=>k[a.key]!==c[a.key]
 const keyFilter=(key,cur)=>new Function('a','c','return '+cbSrc('f89679c9b62a11a190ac9bf614af34478b5754fdb07447faaf8d42ae4d1ad25c'))({key},cur);
 assert.deepEqual([{uri:'u1',id:1},{uri:'u2',id:2}].filter(keyFilter('uri',{uri:'u1',id:9})),[{uri:'u2',id:2}]);
 assert.deepEqual([{uri:'u1',id:1},{uri:'u2',id:2}].filter(keyFilter('id',{uri:'u9',id:2})),[{uri:'u1',id:1}]);

 // store(): browseStore(a.storage, state[a.items])
 const stored=[];
 const mkStore=(storage,items,state)=>new Function('a','state','browseStore','return ({store'+cbSrc('14c110b8ac4e737da9ef8aee56c315bdf2b0edf6cda246344a57fa842e55d409')+'}).store')({storage,items},state,(k,v)=>stored.push([k,v]));
 mkStore('keyA','listA',{listA:[1,2],listB:[3]}) ();
 mkStore('keyB','listB',{listA:[1,2],listB:[3]}) ();
 assert.deepEqual(stored,[['keyA',[1,2]],['keyB',[3]]]);

 // tell(): pushNotification(a.event, browseText(a.message, {stream:c}))
 const told=[];
 const mkTell=(event,message,stream)=>new Function('a','c','pushNotification','browseText','return ({tell'+cbSrc('e179881ab127c2d490078be2d4d3af6e20b6efa30fb7b7aec0f1dd06ffd2c05c')+'}).tell')({event,message},stream,(e,m)=>told.push([e,m]),(tpl,ctx)=>tpl+'='+ctx.stream.title);
 mkTell('ev1','msg1',{title:'S1'}) ();
 mkTell('ev2','msg2',{title:'S2'}) ();
 assert.deepEqual(told,[['ev1','msg1=S1'],['ev2','msg2=S2']]);
}

// 4. Tampering & relocation refusal controls via primitiveReviewSnapshot.
const rows=classifyCallbacks(combinedBundle).modules.find(m=>m.path===appPath).rows;
const check=primitiveReviewSnapshot(combinedBundle);
const bare=structuredClone(rows);
for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
const pristine=structuredClone(bare);
check(appPath,pristine,combinedTree);
assert.deepEqual(pristine,rows);

let refused=0;
for(const [,name,digest,,[holder]] of reviewedStreamCollection){
 const idx=combinedRow.callbacks.findIndex(c=>c.name===name&&c.sha256===digest&&c.reviewed?.owner===holder);
 assert.ok(idx>=0,name);
 for(const move of [false,true]){
  const altered=structuredClone(bare);
  const candidate=altered.find(r=>r.entry===entry).callbacks[idx];
  if(move)candidate.line=0;else candidate.sha256='0'.repeat(64);
  assert.throws(()=>check(appPath,altered,combinedTree),move?/Moved host helper/:/Unreviewed host helper/);
  refused++;
 }
}
assert.equal(refused,16);

console.log(JSON.stringify({
 lineage:targets.map(([s,p])=>s+':'+p.slice(0,8)),
 combinedCounts:{modelTargetCallbacks:328,genericCallbacks:717},
 cleared:reviewedStreamCollection.length,
 open:openStreamCollection.length,
 preStreamIsolated:preStream.length,
 refused
}));
