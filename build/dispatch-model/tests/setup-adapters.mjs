// Exercise the independently verified setup callbacks on both fe4c0693
// (--setup-flows) and 3eb80adf (--enrollment). setupValue, setupAct and
// setupAct's two gather callbacks remain open as policy choices.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {enrollmentImage,combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {setupFlowsImage} from '../verifier/setup-flows.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot,reviewedSetupFlows} from '../verifier/host-sites.mjs';
import {sourcePath} from './runtime.mjs';

const page='/manager-app.js';
const combined=process.argv[2]==='--combined-enrollment';
assert.equal(process.argv.length,combined?3:2);
const targets=combined?[
 ['enrollment','build/enrollment.json',enrollmentImage],
 ['combined-enrollment','build/combined-enrollment.json',combinedEnrollmentImage]
]:[
 ['setup-flows','build/setup-flows.json',setupFlowsImage],
 ['enrollment','build/enrollment.json',enrollmentImage]
];

function loadImage(file,pin){
 const raw=readFileSync(file);
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin,file);
 const image=JSON.parse(raw),text=image.assets[page].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const bodies=new Map(tree.body.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,text.slice(n.start,n.end)]));
 return {image,tree,bodies,setup:JSON.parse(image.assets[sourcePath].bodyText).runtime.accountSetup};
}

const loaded=targets.map(([label,file,pin])=>({label,...loadImage(file,pin)}));
const reviewedFns=[
 'deskRun','runCrossOsUserInteropCheck','checkHandleLive','hydrateUserAccountFromRekor',
 'enrollNewUserAccount','getOidcLinkNonce','commitAccountUpdate','linkOidcIdentity',
 'toggleOnboardingSkip','accountProgressReceipt','renderAccountProgress','setupValue','setupAct'
];
for(const name of reviewedFns){
 assert.ok(loaded[0].bodies.has(name),name);
 assert.equal(loaded[1].bodies.get(name),loaded[0].bodies.get(name),'Body mismatch across images: '+name);
}

const {bodies,setup}=loaded[0];
const body=name=>{assert.ok(bodies.has(name),name);return bodies.get(name)};

// 1. All 8 one-line forwarding adapters: opaque Symbol identity and refusal propagation.
const adapters={
 runCrossOsUserInteropCheck:['interop',null],
 checkHandleLive:['checkHandle','value'],
 hydrateUserAccountFromRekor:['readAccount',''],
 enrollNewUserAccount:['enroll','handle name'],
 getOidcLinkNonce:['linkNonce',''],
 commitAccountUpdate:['update','change'],
 linkOidcIdentity:['link','issuer contact proof'],
 toggleOnboardingSkip:['skip','step']
};
const policySym=Symbol('identityPolicy'),setupRef=Object.freeze({...setup});
for(const [name,[flow,fields]] of Object.entries(adapters)){
 assert.ok(Array.isArray(setupRef.flows[flow]),flow);
 const keys=fields?fields.split(' '):[];
 const values=fields===null?{policy:policySym}:Object.fromEntries(keys.map(k=>[k,Symbol(k)]));
 const argLists=name==='linkOidcIdentity'
  ?[[[values.issuer,values.contact,values.proof],values],[[values.issuer,values.contact,undefined],{...values,proof:''}]]
  :[fields===null?[[],values]:[Object.values(values),values]];
 for(const [args,expectedFacts] of argLists){
  const result=Symbol('result'),error=Error('refused');
  for(const refuse of [false,true]){
   let calls=0;
   const fn=new Function('deskRun','identityPolicy','setup',body(name)+'\nreturn '+name)(
    async(f,facts,plan)=>{
     calls++;
     assert.equal(f,flow);
     assert.deepEqual(facts,expectedFacts);
     assert.equal(plan,setupRef);
     if(refuse)throw error;
     return result;
    },policySym,setupRef);
   if(refuse)await assert.rejects(async()=>fn(...args),e=>e===error);
   else assert.equal(await fn(...args),result);
   assert.equal(calls,1);
  }
 }
}

// 2. accountProgressReceipt: exact deskValue args, deskPut order, renderAccountProgress call, refusal propagation.
{
 const stateSym=Symbol('state'),ownerSym=Symbol('owner'),answerSym=Symbol('answer');
 const receiptPlan={tag:'receipt'};
 const setupCfg={values:{receipt:receiptPlan}};
 const puts=[],renders=[];
 const expectedOut={'state.a':Symbol('a'),'state.b':Symbol('b')};
 const fn=new Function('setup','state','deskValue','deskPut','renderAccountProgress',
  body('accountProgressReceipt')+'\nreturn accountProgressReceipt')(
  setupCfg,stateSym,
  (spec,facts)=>{
   assert.equal(spec,receiptPlan);
   assert.deepEqual(facts,{desk:setupCfg,state:stateSym,owner:ownerSym,answer:answerSym});
   return expectedOut;
  },
  (facts,path,value)=>puts.push([facts.owner,facts.answer,path,value]),
  ()=>renders.push(1));
 fn(ownerSym,answerSym);
 assert.deepEqual(puts,[
  [ownerSym,answerSym,'state.a',expectedOut['state.a']],
  [ownerSym,answerSym,'state.b',expectedOut['state.b']]
 ]);
 assert.equal(renders.length,1);
 const fail=Error('put failed');
 const failing=new Function('setup','state','deskValue','deskPut','renderAccountProgress',
  body('accountProgressReceipt')+'\nreturn accountProgressReceipt')(
  setupCfg,stateSym,()=>expectedOut,()=>{throw fail},()=>assert.fail('must not render'));
 assert.throws(()=>failing(ownerSym,answerSym),e=>e===fail);
}

// 3. renderAccountProgress: DOM attribute/text/chip projection and optional missing list element.
{
 const tabAttrs=[{},{}];
 const tabs=[
  {dataset:{step:'0'},setAttribute:(k,v)=>{tabAttrs[0][k]=v}},
  {dataset:{step:'1'},setAttribute:(k,v)=>{tabAttrs[1][k]=v}}
 ];
 const texts=new Map(),puts=[],children=[];
 const setupCfg={progress:{tabs:'.tab',pill:'#pill',list:'#list',start:'#start'},values:{progress:{tag:'progress'}}};
 const progressOut={
  changes:{'state.x':Symbol('x')},
  pill:'2 / 2',
  steps:[{marks:{'aria-selected':'true'},look:'ok',text:'Done'},{marks:{'aria-selected':'false'},look:'wait',text:'Next'}],
  start:'Continue'
 };
 for(const hasList of [true,false]){
  puts.length=0;children.length=0;texts.clear();tabAttrs[0]={};tabAttrs[1]={};
  const fn=new Function('document','setup','state','deskValue','deskPut','txt','el','mkEl',
   body('renderAccountProgress')+'\nreturn renderAccountProgress')(
   {querySelectorAll:sel=>{assert.equal(sel,'.tab');return tabs}},
   setupCfg,{},
   (spec,facts)=>{
    assert.equal(spec,setupCfg.values.progress);
    assert.deepEqual(facts.tabs,[{dataset:tabs[0].dataset,number:0},{dataset:tabs[1].dataset,number:1}]);
    return progressOut;
   },
   (_facts,path,val)=>puts.push([path,val]),
   (sel,val)=>texts.set(sel,val),
   sel=>sel==='#list'&&hasList?{replaceChildren:(...nodes)=>children.push(...nodes)}:null,
   (tag,cls,text)=>({tag,cls,text}));
  fn();
  assert.deepEqual(puts,[['state.x',progressOut.changes['state.x']]]);
  assert.deepEqual(tabAttrs,[{'aria-selected':'true'},{'aria-selected':'false'}]);
  assert.equal(texts.get('#pill'),'2 / 2');
  assert.equal(texts.get('#start'),'Continue');
  assert.deepEqual(children,hasList?[{tag:'span',cls:'ok',text:'Done'},{tag:'span',cls:'wait',text:'Next'}]:[]);
 }
}

// 4. deskRun: exact routing across deskStep, setupStep (with row.at), and journeyStep, plus flow control.
{
 const deskPlan={flows:{step:[{check:['rDesk',{x:'v'}],at:'where'}]}},setupPlan={flows:{step:[{check:['rSetup',{x:'v'}],at:'where'}]}},journeyPlan={flows:{step:[{check:['rJourney',{x:'v'}],at:'where'}]}};
 const calls=[];
 const runner=new Function('editor','state','config','reviewProtocol','desk','setup','deskWays','deskValue','deskPut','deskStep','setupStep','journeyStep','deskAct','deskRefusal','graphValue',
  body('deskRun')+'\nreturn deskRun')(
  {},{},{authoring:{}},{},deskPlan,setupPlan,
  ways=>ways.every(Boolean),
  (v,f)=>typeof v==='boolean'||Array.isArray(v)?v:v==='where'?f.atVal:typeof v==='string'?f[v]:{more:f.v},
  (f,p,v)=>{f[p]=v},
  (r,f)=>calls.push(['desk',r,f.more]),
  (r,f,at)=>calls.push(['setup',r,f.more,at]),
  (r,f,at)=>calls.push(['journey',r,f.more,at]),
  async(act,given)=>{if(act==='fail')throw Error('boom');return given[0]},
  (kind,err)=>Error(kind+':'+err.message),
  (f,k)=>f[k]);
 const sym=Symbol('v'),atSym=Symbol('at');
 await runner('step',{v:sym,atVal:atSym},deskPlan);
 await runner('step',{v:sym,atVal:atSym},setupPlan);
 await runner('step',{v:sym,atVal:atSym},journeyPlan);
 assert.deepEqual(calls,[
  ['desk','rDesk',sym],
  ['setup','rSetup',sym,atSym],
  ['journey','rJourney',sym,atSym]
 ]);
 const controlPlan={flows:{
  ctrl:[
   {if:false,check:'bad'},
   {each:['a','b'],let:{seen:'item'},do:['echo','item'],as:'last'},
   {do:['fail'],caught:'recover',after:'cleanup'},
   {return:'last'}
  ],
  recover:[{let:{recovered:'error'}}],
  cleanup:[{let:{cleaned:true}}]
 }};
 const facts={};
 const out=await runner('ctrl',facts,controlPlan);
 assert.equal(out,'b');
 assert.equal(facts.recovered,'boom');
 assert.equal(facts.cleaned,true);
 const refPlan={flows:{ref:[{do:['fail'],refuse:'BAD'}]}};
 await assert.rejects(()=>runner('ref',{},refPlan),/BAD:boom/);
 const failPlan={flows:{bad:[{do:['fail'],failed:'recover'}],recover:[{let:{hit:'error'}}]}};
 const failFacts={};
 await assert.rejects(()=>runner('bad',failFacts,failPlan),/boom/);
 assert.equal(failFacts.hit,'boom');
 const byPlan={flows:{entry:[{by:'pick',of:['alt']}],alt:[{return:'ans'}]}};
 assert.equal(await runner('entry',{pick:{alt:true},ans:sym},byPlan),sym);
}

// 5. setupValue (numbered, pairs) and setupAct (putMeta) inner callbacks.
{
 const sv=new Function('journeyIs','setupOwner','isValidHandleLocal','decodeJwtPayloadUnsafe','providerName','setupProviders','progressMatches','identityFacts','spelled','elsewhere','peerAddress','journeyText','b64u','b64uD','crypto',
  body('setupValue')+'\nreturn setupValue')(
  ...Array(15).fill(()=>assert.fail('unused')));
 const s1=Symbol('one'),s2=Symbol('two');
 assert.deepEqual(sv('numbered',[[s1,s2]],{}),[{value:s1,index:0},{value:s2,index:1}]);
 assert.deepEqual(sv('pairs',[['k1','k2'],[s1,s2]],{}),[['k1',s1],['k2',s2]]);
 assert.deepEqual(sv('pairs',[['k1','k2'],undefined],{}),[['k1',undefined],['k2',undefined]]);

 const saved=[];
 const sa=new Function('custodyPutMeta',body('setupAct')+'\nreturn setupAct')(
  async(k,v)=>{saved.push([k,v]);return v});
 assert.deepEqual(await sa('putMeta',[[['a',s1],['b',s2]]],{desk:{}}),[s1,s2]);
 assert.deepEqual(saved,[['a',s1],['b',s2]]);
 const err=Error('store fail');
 const saFail=new Function('custodyPutMeta',body('setupAct')+'\nreturn setupAct')(
  async()=>{throw err});
 await assert.rejects(()=>saFail('putMeta',[[['a',s1]]],{desk:{}}),e=>e===err);
}

// 6. Site binding, excluded policy sites, and 36 digest/location negative controls per image (72 total).
const excluded=[
 ['setupValue','4dec9f0a9936b14cabaee828e785c96e683e43a055f8ab8da9c9c55c15a1eda3'],
 ['setupAct','d826d27492a63990f11cb70dae85922fc318af452bb8d675bfcb1fed163fd1e7'],
 ['(anonymous)','d8708215172f7b716323c6cb9d0143c16abf7162e9431e2669d31ed8683fdbf4'],
 ['(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c']
];
assert.equal(reviewedSetupFlows.length,18);
let totalRefused=0;
for(const {label,image,tree} of loaded){
 const rows=runtimeReview(image).callbacks.modules.find(m=>m.path===page).rows;
 const base=structuredClone(rows),check=primitiveReviewSnapshot(image);
 for(const r of base)for(const c of r.callbacks)delete c.reviewed;
 const pristine=structuredClone(base);
 check(page,pristine,tree);
 assert.deepEqual(pristine,rows,label);
 const setupIdx=rows.findIndex(r=>r.entry==='runCrossOsUserInteropCheck');
 for(const [name,h] of excluded){
  const hits=rows[setupIdx].callbacks.filter(c=>c.name===name&&c.sha256===h);
  assert.equal(hits.length,1,label+' excluded '+name);
  assert.ok(!hits[0].reviewed,label+' must keep policy site open: '+name);
 }
 let refused=0;
 for(const [entry,name,h,category,owners] of reviewedSetupFlows){
  const idx=rows.findIndex(r=>r.entry===entry);
  assert.ok(idx>=0,entry);
  const hits=rows[idx].callbacks.flatMap((c,j)=>
   c.name===name&&c.sha256===h&&c.reviewed?.owner===owners[0]&&c.reviewed?.category===category?[j]:[]);
  assert.equal(hits.length,1,label+' '+entry+' '+name);
  for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
   const altered=structuredClone(base);
   Object.assign(altered[idx].callbacks[hits[0]],change);
   assert.throws(()=>check(page,altered,tree),change.sha256?/Unreviewed host helper/:/Moved host helper/);
   refused++;
  }
 }
 assert.equal(refused,36,label);
 totalRefused+=refused;
}
assert.equal(totalRefused,72);
console.log('18 setup sites verified on',targets.map(t=>t[0]).join(' and '),'(4 policy sites open). Refused',totalRefused,'site changes.');
