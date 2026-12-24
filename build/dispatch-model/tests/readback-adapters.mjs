// Exercise the exact browser code in the combined image. No provider calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {cutoverImage,enrollmentImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot,reviewedReadbackFlows} from '../verifier/host-sites.mjs';
import {sourcePath} from './runtime.mjs';

const combined=process.argv[2]==='--combined-enrollment';
const enrollment=process.argv[2]==='--enrollment';
const raw=readFileSync(combined?'build/combined-enrollment.json':enrollment?'build/enrollment.json':'build/cutover.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),combined?combinedEnrollmentImage:enrollment?enrollmentImage:cutoverImage);
const image=JSON.parse(raw),page='/manager-app.js',text=image.assets[page].bodyText;
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
const bodies=new Map(tree.body.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,text.slice(n.start,n.end)]));
const body=name=>{assert.ok(bodies.has(name),name);return bodies.get(name)};
const model=JSON.parse(image.assets[sourcePath].bodyText).runtime.journeyReadback;

// Independently specify projection, runner, and result handling. Identity of
// opaque values matters when the workflow carries keys or pending drafts.
const projections={
 recordAccountAction:'kind reply',observeAccount:'journey',checkPersonalStatement:'prepared ask',
 recordPersonalCommit:'owner prepared published systemBefore',stageAction:'app prior args dk',
 observePersonal:'journey target',proposalHead:'',checkedParent:'live installed',
 requireCurrentReview:'proposal key parent',assemblyReadback:'draft receipt plan',
 inspectHandoff:'entry dismissed',finishGraphHandoff:'draft statement submitted owner release',
 observeHandoff:'journey target',observeJourney:'journey target',observeContinuity:'id steps execution target',
 summarizeJourneys:'model results cp',observeReview:'id plan steps target receipt'
};
const sync=new Set(['recordAccountAction','recordPersonalCommit','stageAction','assemblyReadback','summarizeJourneys']);
const discard=new Set(['recordAccountAction','recordPersonalCommit','stageAction','assemblyReadback','requireCurrentReview','finishGraphHandoff']);
for(const [name,fields] of Object.entries(projections)){
 assert.ok(Array.isArray(model.flows[name]),name);
 const keys=fields?fields.split(' '):[],values=Object.fromEntries(keys.map(k=>[k,Symbol(k)]));
 const {draft,receipt,plan,id,steps,execution,target}=values;
 const args=({assemblyReadback:[draft,{receipt,plan}],observeContinuity:[{id,steps,execution},target],
  observeReview:[{id,execution:plan,steps},target,receipt]})[name]??Object.values(values);
 const result=Symbol('result'),error=Error('refused');
 for(const refuse of [false,true]){
  let calls=0;
  function invoke(kind,flow,facts){
   calls++;
   assert.equal(kind,sync.has(name)?'sync':'async');
   assert.equal(flow,name);
   assert.deepEqual(facts,values);
   if(refuse)throw error;
   return result;
  }
  const fn=new Function('readbackSync','readbackRun',body(name)+'\nreturn '+name)(
   (...a)=>invoke('sync',...a),async(...a)=>invoke('async',...a));
  if(refuse)await assert.rejects(async()=>fn(...args),e=>e===error);
  else assert.equal(await fn(...args),discard.has(name)?undefined:result);
  assert.equal(calls,1);
 }
}

const interpreter=['readbackPut','readbackVal','readbackSync','readbackRun'];
const rules={flows:{},flowWrites:{example:['total','item','invalid.path']}};
const lookup=(facts,key)=>{if(key==='bad')throw Error('bad value');return facts[key]};
const {readbackPut,readbackVal,readbackSync,readbackRun}=new Function('readback','state','config',
 'reviewProtocol','graphValue','readbackAct','readbackStep',
 interpreter.map(body).join('\n')+'\nreturn {'+interpreter.join(',')+'}')(
 rules,{},{},{},lookup,(op,[x])=>{if(op==='fail')throw Error('fault');return Promise.resolve(x)},()=>assert.fail());
const scope={items:[1,2],item:7};
readbackPut('example',scope,'total',0);
for(const key of ['invalid.path','unknown'])assert.throws(()=>readbackPut('example',scope,key,9),/Forbidden/);
for(const op of ['map','count','filter','find'])for(const key of ['item','newItem']){
 assert.throws(()=>readbackVal([op,'items',"'"+key,'bad'],scope),/bad value/);
 assert.deepEqual(scope,{items:[1,2],item:7,total:0});
}
for(const run of [readbackSync,readbackRun]){
 const test=steps=>{rules.flows.example=steps;return run('example',{...scope})};
 assert.equal(await test([{each:'items',then:[{let:{total:['add','total','item']}}]},
  {if:['eq','total',3],then:[{return:'total'}]},{do:['fail']}]),3);
 assert.equal(await test([{if:['not',true],else:[{return:false}]},{do:['fail']}]),false);
 assert.equal(await test([{try:[{do:['fail']}],catch:[{return:['prop','error',"'message"]}]}]),'fault');
 assert.equal(await test([{then:[{let:{total:42}}]}]),run);
 await assert.rejects(async()=>test([{let:{unknown:5}}]),/Forbidden/);
 await assert.rejects(async()=>run([{each:'items',then:[]}],{...scope},'other'),/Forbidden/);
}
assert.equal(await readbackRun([{do:['echo',42],as:'total'},{return:'total'}],{},'example'),42);
let ticks=0;
const act=new Function('setTimeout',body('readbackAct')+'\nreturn readbackAct')((done,delay)=>{
 ticks++;assert.equal(delay,71);done();
});
await act('sleep',[71]);
assert.equal(ticks,1);

const rows=runtimeReview(image).callbacks.modules.find(m=>m.path===page).rows;
const base=structuredClone(rows),check=primitiveReviewSnapshot(image);
for(const r of base)for(const c of r.callbacks)delete c.reviewed;
const pristine=structuredClone(base);
check(page,pristine,tree);
assert.deepEqual(pristine,rows);
const i=rows.findIndex(r=>r.entry==='recordAccountAction'),sites=rows[i].callbacks;
assert.equal(sites.filter(c=>c.name==='readbackAct'&&!c.reviewed).length,1);
const expected=[...Object.keys(projections),...interpreter,'(anonymous)'];
assert.deepEqual(reviewedReadbackFlows.map(s=>s[1]).sort(),expected.sort());
let refused=0;
for(const [entry,name,h,category,owners] of reviewedReadbackFlows){
 assert.equal(entry,rows[i].entry);
 const timer=name==='(anonymous)';
 assert.deepEqual(owners,[timer?'readbackAct':name]);
 assert.equal(category,timer?'generic-host':'generic-interpreter');
 const hits=sites.flatMap((c,j)=>c.name===name&&c.sha256===h&&c.reviewed?.owner===owners[0]?[j]:[]);
 assert.equal(hits.length,1,name);
 for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
  const altered=structuredClone(base);
  Object.assign(altered[i].callbacks[hits[0]],change);
  assert.throws(()=>check(page,altered,tree),change.sha256?/Unreviewed host helper/:/Moved host helper/);
  refused++;
 }
}
assert.equal(refused,44);
console.log('17 projections, interpreter and timer checks passed. Refused',refused,'site changes.');
