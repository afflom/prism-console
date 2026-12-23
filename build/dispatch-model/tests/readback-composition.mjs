// Exercise the emitted closures in isolation. Keep the enclosing policy
// functions open even when every local adapter in one of them is generic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {compositionSites} from '../verifier/readback-composition.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const path='/manager-app.js';
const raw=readFileSync('build/shared-browser.json');
assert.equal(sha(raw),'51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb');
const image=JSON.parse(raw),text=image.assets[path].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const {callbacks}=runtimeReview(image);
const rows=callbacks.modules.find(m=>m.path===path).rows;
const group=rs=>rs.find(r=>r.entry==='recordAccountAction').callbacks;
const entries=group(rows),check=primitiveReviewSnapshot(image);
const closures=new Map();
for(const [,name,pin,category,[owner]] of compositionSites){
 const nodes=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===owner);
 assert.equal(nodes.length,1);
 const [node]=nodes;
 const refs=entries.filter(c=>c.sha256===pin);
 assert.equal(refs.length,1);
 const [ref]=refs;
 assert.equal(ref.name,name);
 assert.deepEqual(ref.reviewed,{owner,category});
 const ownerRow=entries.find(c=>c.sha256===sha(text.slice(node.start,node.end)));
 assert.equal(ownerRow.name,owner);
 assert.equal(ownerRow.reviewed,undefined,owner);
 let hits=0;
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.type==='ArrowFunctionExpression'&&sha(text.slice(n.start,n.end))===pin){
   assert.equal(n.loc.start.line,ref.line);
   assert.equal(n.loc.start.column,ref.column);
   closures.set(pin,text.slice(n.start,n.end));hits++;
  }
  Object.values(n).forEach(visit);
 }
 visit(node);
 assert.equal(hits,1);
}
const bare=structuredClone(rows);
for(const row of bare)for(const c of row.callbacks)delete c.reviewed;
const copy=structuredClone(bare);
check(path,copy,tree);
assert.deepEqual(copy,rows);
for(const pin of closures.keys()){
 for(const change of [c=>c.sha256='0'.repeat(64),c=>{c.line=1;c.column=0}]){
  const wrong=structuredClone(bare);
  change(group(wrong).find(c=>c.sha256===pin));
  assert.throws(()=>check(path,wrong,tree),assert.AssertionError);
 }
}
const tested=new Set();
function adapter(owner,index,env={}){
 const matches=compositionSites.filter(r=>r[4][0]===owner);
 const pin=matches[index][2];
 tested.add(pin);
 return Function(...Object.keys(env),'"use strict";return ('+closures.get(pin)+')')(...Object.values(env));
}
const b={};
const rule=adapter('readbackIs',0,{b,readbackRule:(facts,key)=>{
 assert.equal(facts,b);return key==='pass';
}});
for(const [key,want] of [['pass',true],['fail',false],['!pass',false],['!fail',true]])assert.equal(rule(key),want);
const notes={steps:[]},facts={sample:'Ω',private:'do not expose'};
const readbackPick=(labels,row)=>Object.fromEntries(labels.map(key=>[key,row[key]]));
adapter('readbackReport',0,{b:notes,k:{example:['sample']},readbackPick})('example',facts);
adapter('observeReview',0,{e:notes,h:{checks:['other'],notes:[['sample']]},c:facts,readbackPick})(0);
assert.deepEqual(notes.steps,[{step:'example',sample:'Ω'},{step:'other',sample:'Ω'}]);
const hash=adapter('checkPersonalStatement',0,{uorSha256Hex:sha,UOR_TE:new TextEncoder(),readbackText:(name,row)=>name+row.sample});
assert.equal(hash('🪶',facts),sha(Buffer.from('🪶Ω')));
assert.equal(adapter('requireCurrentReview',0,{a:facts})('sample'),'Ω');
const headers=new Headers({'X-Other':'anything'});
const header=adapter('observeReview',1,{v:{headers}});
assert.deepEqual(header(['field','x-other']),['field','anything']);
assert.deepEqual(header(['field','missing']),['field',null]);
let delay;
const token={};
assert.equal(adapter('observeContinuity',2,{setTimeout:(fn,ms)=>{delay=ms;return fn()},M:671})(()=>token),token);
assert.equal(delay,671);
const log=[];
const post=adapter('observeContinuity',0,{
 readbackSend:async(path,body)=>({path,body,json(){log.push('json');return body}}),
 readbackStep:(key,{reply})=>{assert.equal(key,'ok');log.push(reply.path);if(!reply.body)throw Error('blocked')}
});
assert.equal(await post('/custom',token),token);
await assert.rejects(post('/other',null),/blocked/);
assert.deepEqual(log,['/custom','json','/other']);
const seen=[];
const call=adapter('observeContinuity',1,{
 K:367,o:{tools:'/custom'},readbackCall:(id,name,args)=>({id,name,args}),
 w:async(path,sent)=>{assert.equal(path,'/custom');return {result:sent.args}},
 readbackStep:(key,row)=>{assert.equal(key,'called');seen.push(row);if(row.flag!==row.refused)throw Error('unexpected')}
});
assert.equal(await call('custom',{structuredContent:token}),token);
assert.equal(await call('other',{structuredContent:42,isError:true},true),42);
await assert.rejects(call('third',{isError:true}),/unexpected/);
assert.deepEqual(seen.map(r=>[r.sent.id,r.sent.name,r.flag]),[[368,'custom',false],[369,'other',true],[370,'third',true]]);
const counts=new Map([['single',1],['multiple',2]]),set=new Set(['single','multiple']);
const summary=[{}, {b:counts},{b:counts},{c:set},{b:counts}].map((env,i)=>adapter('summarizeJourneys',i,env));
for(const key of ['single','multiple','absent']){
 assert.equal(summary[0]({id:key}),key);
 assert.deepEqual(summary.slice(1).map(f=>f(key)),[key==='absent',key==='multiple',key==='absent',key!=='absent']);
}
const release=(i,env)=>adapter('releaseReview',i,env);
const requireTrue=release(0);
requireTrue(true,'');
assert.throws(()=>requireTrue(false,'sample'),/^Error: sample$/);
const differs=release(1,{b:[0,4,'x']});
assert.equal(differs(4,1),false);
assert.equal(differs('4',1),true);
const fields=['sample','extra'];
const populated=release(2,{fields});
for(const extra of [undefined,null,1,'','Ω']){
 const row={sample:'ok',extra};
 const expected=extra==='Ω';
 assert.equal(populated(row),expected);
 assert.equal(release(3,{r:row})('extra'),expected);
}
const sameField=release(4,{prepared:{a:1,b:2},predicate:{a:1,b:'2'}});
assert.equal(sameField('a'),true);
assert.equal(sameField('b'),false);
const equal=release(5,{same:(a,b)=>a===b,item:token});
assert.equal(equal(token),true);
assert.equal(equal({}),false);
assert.equal(tested.size,20);
assert.equal(tested.size,compositionSites.length);
console.log(tested.size,'nested adapters checked,',tested.size*2,'moved or changed sites refused');
