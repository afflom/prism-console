// Compare the actual outcome, literal bytes and generated instructions for
// all diagnosis tables and mutated boundary cases, then inspect the bundle.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {loadHost,sourcePath} from './runtime.mjs';
import {checkDiagnosticModel} from '../verifier/check.mjs';
import {capacity} from './plan-capacity.mjs';
import {origins} from '../verifier/origins.mjs';
const load=n=>readFileSync('build/'+n+'.json','utf8');
const actual=JSON.parse(load('linked-child'));
const model=JSON.parse(actual.assets[sourcePath].bodyText);
const k=JSON.parse(actual.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const functions=k.functions.filter(f=>f.action==='diagnose');
assert.equal(functions.length,11);
const entry=functions.find(f=>f.service==='admission.script'),large=functions.find(f=>f.service==='admission.stage');
const cases=functions.map(fn=>({fn,table:model.runtime.diagnostics[fn.diagnostics]}));
const table={code:'DEFAULT',messages:{reject:'Declined',other:'Other decision'},codes:{reject:'CODE'}};
function test(changes={},error=null,fn=entry){cases.push({table:{...table,...changes},error,fn})}
test();test({useDecisionCode:true});test({code:'alternate',codes:{other:'C'}});test({messages:{example:'Prism Δ'}});test({},null,functions.find(f=>f.collect));
for(const patch of [{messages:{}},{messages:[]},{messages:{accepted:'reserved'}},{code:''},{messages:{reject:''}},
 {messages:{constructor:'invalid'}},{codes:{reject:'prototype'}},{code:'__proto__'}])test(patch,'INVALID_DIAGNOSTICS');
for(const [fn,n] of [[entry,64],[large,96]]){
 const catalog=count=>Object.fromEntries(Array.from({length:count},(_,i)=>['decision'+i,'entry '+i]));
 test({messages:catalog(n)},null,fn);test({messages:catalog(n+1)},'INVALID_DIAGNOSTICS',fn);
}
const wat=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:24<<20});
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const observations=[];
const artifacts=process.argv.includes('--baseline')?['linked-child']:['linked-child','diagnostics-child'];
for(const name of artifacts){
 const b=JSON.parse(load(name));
 const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const text=wat('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const bytes=wat('parse',text.slice(0,text.lastIndexOf(')'))+'(export "applyRule" (func 490)))');
 const catalog=JSON.parse(b.assets[sourcePath].bodyText).runtime.services['compiler.intrinsicCatalog'];
 const main=catalog.output.$let[1].$with[0].$data,other=catalog.output.$let[0][1].$data;
 const actions=catalog.actions.actions;
 for(const portable of [false,true]){
   const env=host.createHostEnv();
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
   for(const [idx,{fn,table,error}]of cases.entries()){
     const ctx={...other,required:other.requiredField,inputs:other.adapterInputs,results:other.adapterResults,pages:32,used:0,data:[],literals:{},function:fn,forms:main.operators,actions,code:[],locals:[],
       params:k.types[fn.type][0].length,source:{runtime:{diagnostics:{[fn.diagnostics]:table}}},
       links:Object.fromEntries(k.imports.map(([tag],n)=>[tag,n]))};
     const rule={action:'diagnose',output:fn.collect?{decision:'accepted',items:[]}: 'accepted'};
     const result=env.get(instance.exports.applyRule(env.alloc(ctx),env.alloc(rule)));
     const id=name+' '+idx+' '+fn.service;
     assert.deepEqual(result,error?{error}:{value:true},id);
     const output=error??sha([ctx.data,ctx.code.join(''),ctx.locals,ctx.used]);
     if(!error)assert.ok(ctx.code.length>0&&ctx.locals.length>0&&ctx.used>0,id);
     if(observations.length===idx)observations.push(output);
     else assert.equal(output,observations[idx],id);
   }
   console.log(name,portable?'portable':'native',cases.length,'diagnostic checks');
 }
}
if(!process.argv.includes('--baseline')){
 const raw=load('diagnostics-child'),doc=JSON.parse(raw);
 const report=checkDiagnosticModel(load('linked-child'),raw);
 assert.equal(report.releaseReady,false);
 assert.equal(report.assets,42);assert.equal(report.built.recordChecks,4950);assert.equal(report.built.transitionCases,81);
 const {summary}=origins(doc,report);report.literalPool=capacity(raw);assert.equal(summary.importedOrMixed,14);
 assert.deepEqual(report.unresolved,JSON.parse(load('linked-inspection')).unresolved);
 writeFileSync('build/diagnostics-inspection.json',JSON.stringify(report,null,2)+'\n');
 console.log('Independent reconstruction',report.bundleSha256,summary.modeled);
}
