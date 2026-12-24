// Verification for --readback-default built on combined-browser (72effce9):
// moves readbackAct's unmapped-kind fallback into runtime.journeyReadback.defaultKind.
//   node tests/readback-default.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {defaultCompiled,defaultHelpers,defaultRules,flowCompiled} from '../verifier/journey-readback.mjs';
import {combinedBrowserImage,readbackDefaultImage,readbackFlowsImage} from '../verifier/signing-journey.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const readRaw=name=>fs.readFileSync('build/'+name+'.json');
const page='/manager-app.js',worker='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';

const priorRaw=readRaw('combined-browser'),prior=JSON.parse(priorRaw);
const flowsRaw=readRaw('readback-flows'),flowsImage=JSON.parse(flowsRaw);
const imageRaw=readRaw('readback-default'),image=JSON.parse(imageRaw);

assert.equal(sha(priorRaw),combinedBrowserImage);
assert.equal(sha(flowsRaw),readbackFlowsImage);
assert.equal(sha(imageRaw),readbackDefaultImage);
assert.ok(imageRaw.length<8388608);
assert.equal(sha(image.assets[worker].bodyText),sha(prior.assets[worker].bodyText));
assert.equal(sha(image.assets[worker].bodyText),sha(flowsImage.assets[worker].bodyText));
assert.ok(!image.assets[page].bodyText.includes('RegExp'),'No runtime RegExp allowed');

// 1. Model diff vs readback-flows is ONLY journeyReadback.defaultKind (plus compiler guard + library hash).
const flowsSource=JSON.parse(flowsImage.assets[sourcePath].bodyText);
const source=JSON.parse(image.assets[sourcePath].bodyText);
const {defaultKind}=JSON.parse(fs.readFileSync('models/readback-default.json','utf8'));
assert.equal(defaultKind,'continuity');
const expectedSource=structuredClone(flowsSource);
expectedSource.runtime.journeyReadback.defaultKind=defaultKind;
const guards=expectedSource.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
const hit=guards.filter(g=>g.$equal?.[1]===flowCompiled);
assert.equal(hit.length,1);
hit[0].$equal[1]=defaultCompiled;
assert.notEqual(expectedSource.library,source.library);
expectedSource.library=source.library;
assert.deepEqual(source,expectedSource);

// 2. Function diff vs readback-flows is ONLY readbackAct (and readback JSON blob).
const decls=bundle=>{
 const text=bundle.assets[page].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const map=new Map();
 for(const n of tree.body){
  const d=n.declaration??n,name=d.id?.name??d.declarations?.[0].id.name;
  if(name)map.set(name,text.slice(n.start,n.end));
 }
 return {text,tree,map};
};
const a=decls(flowsImage),b=decls(image);
assert.deepEqual([...b.map.keys()], [...a.map.keys()]);
const changed=[...b.map.keys()].filter(name=>b.map.get(name)!==a.map.get(name));
assert.deepEqual(changed.sort(),['readback','readbackAct']);

// 3. Verifier passes and keeps readbackAct unreviewed/open.
const review=runtimeReview(image);
const row=review.callbacks.modules.find(m=>m.path===page).rows.find(r=>r.entry==='recordAccountAction');
const actSites=row.callbacks.filter(c=>c.name==='readbackAct');
assert.equal(actSites.length,1);
assert.ok(!actSites[0].reviewed,'readbackAct must stay open until independently reviewed');
assert.equal(actSites[0].sha256,defaultHelpers.find(([n])=>n==='readbackAct')[1]);

// 4. Direct execution of emitted readbackAct: default, changed default across all 6 readers, prototype safety, invalid default refusal.
const readerNames={
 delegation:'observeDelegation',
 handoff:'observeHandoff',
 personal:'observePersonal',
 account:'observeAccount',
 review:'observeReview',
 continuity:'observeContinuity'
};
function makeAct(readbackModel,setTimeoutFn){
 const calls=[];
 const stubs=Object.fromEntries(Object.entries(readerNames).map(([key,fn])=>[fn,(x,y,z)=>{
  calls.push([key,x,y,z]);
  if(x==='THROW')throw Error('reader-fail:'+key);
  return 'res:'+key;
 }]));
 const fn=new Function('readback','setTimeout',...Object.values(readerNames),b.map.get('readbackAct')+'\nreturn readbackAct')(
  readbackModel,setTimeoutFn,...Object.values(readerNames).map(name=>stubs[name]));
 return {fn,calls};
}
const bSym=Symbol('b'),cSym=Symbol('c'),dSym=Symbol('d');
const baseKinds={...source.runtime.journeyReadback.kinds,bogusMap:'nonexistent'};
for(const configured of Object.keys(readerNames)){
 const model={kinds:baseKinds,defaultKind:configured};
 for(const probe of ['unknown.kind','bogusMap','toString','constructor','__proto__']){
  const {fn,calls}=makeAct(model,()=>assert.fail('unexpected timer'));
  assert.equal(fn('callJourney',[probe,bSym,cSym,dSym]),'res:'+configured,configured+'/'+probe);
  assert.deepEqual(calls,[[configured,bSym,cSym,dSym]]);
  assert.throws(()=>fn('callJourney',[probe,'THROW',cSym,dSym]),new RegExp('reader-fail:'+configured));
 }
 // Mapped kinds still dispatch directly regardless of defaultKind.
 for(const [rawKind,expectedKey] of Object.entries(source.runtime.journeyReadback.kinds)){
  const {fn,calls}=makeAct(model,()=>assert.fail('unexpected timer'));
  assert.equal(fn('callJourney',[rawKind,bSym,cSym,dSym]),'res:'+expectedKey);
  assert.deepEqual(calls,[[expectedKey,bSym,cSym,dSym]]);
 }
}
// Invalid or missing defaultKind refuses cleanly.
for(const bad of [undefined,null,'nonexistent','toString','constructor','__proto__']){
 const {fn}=makeAct({kinds:baseKinds,defaultKind:bad},()=>assert.fail('unexpected timer'));
 assert.throws(()=>fn('callJourney',['unknown.kind',bSym,cSym,dSym]),/Unknown readback journey/);
}
// Timer forwarding and unknown-action refusal remain intact.
{
 let fired=0;
 const {fn}=makeAct({kinds:baseKinds,defaultKind:'continuity'},(done,ms)=>{fired++;assert.equal(ms,19);done()});
 await fn('sleep',[19]);
 assert.equal(fired,1);
 assert.throws(()=>fn('nonexistent',[]),/Unknown readback action/);
}

// 5. Tampered readbackAct refused even when console and library match.
{
 const lib=JSON.parse(image.assets[library].bodyText);
 const oldAct=b.map.get('readbackAct');
 const head=oldAct.slice(0,oldAct.indexOf('{')+1);
 const idx=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(idx>=0);
 lib.drivers.controller[idx]=lib.drivers.controller[idx].replace(head,()=>head+'void 0;');
 const altered={
  ...image,
  assets:{
   ...image.assets,
   [page]:{...image.assets[page],bodyText:b.text.replace(head,()=>head+'void 0;')},
   [library]:{...image.assets[library],bodyText:JSON.stringify(lib)}
  }
 };
 assert.throws(()=>runtimeReview(altered),/Changed readback helper/);
}

// 6. Compiler refuses changed or missing defaultKind on BOTH native and portable engines.
{
 const host=await loadHost(image.assets[worker].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 let refused=0;
 for(const portable of [false,true]){
  for(const mutate of [m=>{m.defaultKind='review'},m=>{delete m.defaultKind}]){
   const other=structuredClone(source);
   mutate(other.runtime.journeyReadback);
   const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:pack(other)}),portable))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
   refused++;
  }
 }
 assert.equal(refused,4);
}
console.log(JSON.stringify({image:readbackDefaultImage,rules:defaultRules,compiled:defaultCompiled,changed,defaultKindsTested:Object.keys(readerNames).length,compilerRefused:4}));
