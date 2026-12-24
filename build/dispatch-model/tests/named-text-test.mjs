// bootstrap/named-text-test.mjs gives one repeated test a name. Undo it, and
// call every changed service in the kernels before and after with the same
// inputs. Each answer and every cell of the kernel's state must be the same.
//   node tests/named-text-test.mjs [--update]      CASES=300 inputs per service
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {parseWat,printWat} from '../verifier/wat.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {definition,lookup,nameTests,restoreTests,service as named,test} from '../bootstrap/named-text-test.mjs';
import {serviceInputs} from './service-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x)),libraryPath='/artifacts/prism-runtime-library.json';
// Each worker needs about 2 GB. Use --part from 0 through parts-1 for
// serial runs, then --from with one file per worker in the same order.
const pairs=new Map([
 ['--routed-text',[['routed-headers','routed-text'],2,
   ['6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9','dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f']]],
 ['--peer-text',[['peer-address','peer-text'],4,
   ['760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','2fa6b5253f8d9c39a81b751850ebd2ab356a723bf357660ca2e9ea5703d92f2b']]],
 ['--text-present',[['progress-browser','text-present'],4,
   ['70a6db96e7b252d434dce465c52b07983d093a59ab40f5d9f506389146cc8266','f7b8c7a815e5755e7757caba6cb668eba684f51225d7fa45ebc4b1f40a189995']]],
 ['--authority-text',[['authority-parts','authority-text'],2,
   ['91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2','d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548']]],
 ]);
const flags=process.argv.slice(2).filter(arg=>pairs.has(arg));
assert.ok(flags.length<=1,'Choose one pair of images');
const [labels,parts,pins]=pairs.get(flags[0]??'--text-present');
const at=name=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1]},part=at('--part')===null?null:Number(at('--part'));
const cases=Number(process.env.CASES??300),rows={};
assert.ok(Number.isSafeInteger(cases)&&cases>0);
assert.ok(part===null||Number.isInteger(part)&&part>=0&&part<parts);
const raws=labels.map(n=>fs.readFileSync('build/'+n+'.json')),[prior,image]=raws.map(r=>JSON.parse(r)),read=(b,p)=>JSON.parse(b.assets[p].bodyText);
assert.deepEqual(raws.map(sha),pins);
const [source,next]=[prior,image].map(b=>read(b,sourcePath)),[library,fresh]=[prior,image].map(b=>read(b,libraryPath)),{services}=source.runtime;

// 1. Undoing the pass gives back the whole source and library.
const undone=structuredClone(next),old=structuredClone(fresh),names=[];
assert.deepEqual(undone.runtime.services[named],definition);delete undone.runtime.services[named];
assert.equal(old.kernel.functions.pop().service,named);
let tests=0;
for(const [i,fn] of old.kernel.functions.entries()){
 const before=library.kernel.functions[i];
 if(!fn.dependencies?.includes(named))continue;
 names.push(fn.service);assert.equal(fn.dependencies.pop(),named);
 undone.runtime.services[fn.service]=restoreTests(undone.runtime.services[fn.service]);
 tests+=JSON.stringify(next.runtime.services[fn.service]).split('"$project":["'+named+'"').length-1;
 if(fn.layouts)fn.layouts=before.layouts;
}
assert.deepEqual(old,library);undone.library=source.library;assert.deepEqual(undone,source);
// It only takes a value that is a lookup, so nothing can run once instead of twice.
for(const name of names)(function visit(x){if(x&&typeof x==='object'){if(x.$project?.[0]===named)assert.ok(lookup(x.$project[1]));Object.values(x).forEach(visit)}})(next.runtime.services[name]);
for(const [value,count] of [[{$get:[{$input:'a'},'b']},1],[{$context:'a'},1],[{$send:['a']},0],[{$observe:['a',{$input:'b'}]},0],[{$project:['a',{$input:'b'}]},0]])assert.equal(nameTests(test(value)).count,count);

// A word is not necessarily a reference. For example, edge.phase 27 can
// coincide with unrelated objects in the two allocations. Resolve handles
// even if their numbers match and compare integer cells by value.
const conversions=services['compiler.contextPlan'].output.bindings[0][1].$data;
for(const k of Object.keys(library.kernel.contextCells))assert.ok(Object.hasOwn(conversions,k),k);
function cell(k,v,env){
 const kind=conversions[k];
 if(kind==='nonzero')return [Number(v!==0),null];
 if(kind!=='handle'&&kind!=='verified')return [v,null];
 const got=env.get(v);
 return [v,got===undefined?null:JSON.stringify(got)];
}
// 2. The parent only combines results. Each worker builds the two
// counterexamples once and runs its own disjoint service partition.
if(part===null){
 const inputs=at('--from')?.split(',');
 if(inputs)assert.equal(inputs.length,parts);
 const answers=await Promise.all(Array.from({length:parts},async(_,i)=>{
   if(inputs)return fs.readFileSync(inputs[i],'utf8');
   const args=[...process.execArgv,process.argv[1],...flags,'--part',String(i)];
   return (await promisify(execFile)(process.execPath,args,{maxBuffer:1e7})).stdout;
 }));
 for(const [i,answer] of answers.entries()){
   const result=JSON.parse(answer);
   assert.deepEqual(Object.keys(result),names.filter((_,j)=>j%parts===i));
   for(const n of Object.values(result))assert.ok(Number.isSafeInteger(n)&&n>=0&&n<=4*cases);
   Object.assign(rows,result);
 }
 assert.equal(Object.keys(rows).length,names.length);
 const quiet=names.filter(n=>!rows[n]);
 const report={type:'prism.named-text-test.v1',before:sha(raws[0]),after:sha(raws[1]),bytes:raws[1].length,change:raws[1].length-raws[0].length,left:8388607-raws[1].length,tests,services:names.length,inputsPerService:cases,
  servicesThatNoticeABrokenTest:names.length-quiet.length,others:quiet};
 const evidence='../../docs/evidence/'+(labels[1]==='text-present'?'named-text-test':labels[1]+'-test')+'.json';
 if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');else if(!process.env.CASES)assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
 console.log(JSON.stringify(report,null,1));
 process.exit();
}

// 2. Call the services. A kernel also exports each of them by its name here.
const host=await loadHost(prior.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const copy=x=>x&&typeof x==='object'?structuredClone(x):x;
async function open(wasm,portable=false){
 const {kernel}=wasm===image.wasmBase64||wasm.changed?fresh:library,wat=printWat(Buffer.from(wasm.changed??wasm,'base64'),18<<20);
 const bytes=parseWat(wat.slice(0,wat.lastIndexOf(')'))+kernel.functions.map((f,i)=>f.derive==='projection'?'(export "s:'+f.service+'" (func '+(kernel.imports.length+i)+'))':'').join('\n')+')');
 const compiled=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes),cells=Object.entries(kernel.contextCells);
 return async(name,args,context={},log=null)=>{
  const env=host.createHostEnv(),ports=env.imports.uor_host;ports.now_sec=()=>1700000000;
  if(log)for(const k of ['val_eq','str_contains','str_starts_with','json_get','json_type']){const port=ports[k];ports[k]=(...x)=>{const r=port(...x);log.push([k,x.length>1?x.slice(0,2).map(y=>copy(env.get(y))):[copy(env.get(x[0]))],r]);return r}}
  const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
  // The kernel may change an object that it is given, so give it a copy.
  const memory=new DataView(instance.exports.memory.buffer),alloc=x=>x===undefined?0:env.alloc(structuredClone(x));
  for(const [k,v] of Object.entries(context)){const [kind,at]=kernel.contextCells[k]??[];if(kind==='byte')memory.setUint8(at,v?1:0);else if(kind)memory.setInt32(at,alloc(v),true)}
  let answer;
  const raw=(()=>{try{return {value:instance.exports['s:'+name](...args.map(alloc))}}catch(e){return {trap:e.message}}})();
  if(raw.trap)answer=raw;else{const seen=env.get(raw.value);answer=seen===undefined||seen===null?{raw:raw.value}:{seen}}
  const view=new DataView(instance.exports.memory.buffer),state={};
  // A cell holds a number or a reference, and references may be numbered differently.
  for(const [k,[kind,at]] of cells){const v=kind==='byte'?view.getUint8(at):view.getInt32(at,true);if(v)state[k]=cell(k,v,env)}
  return [JSON.stringify(answer),state,raw];
 };
}
// The operating context lists every service that can be edited. That list gains
// the new name, so the context gets another digest. Nothing else may differ.
const context=/admission\.inventory/;let listed=0;
function level(json){
 if(!json||!context.test(json))return json;
 const value=JSON.parse(json);
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(x.workspaceGraph&&x.kappa){const {kappa,...rest}=x;assert.equal('blake3:'+host.blake3Hex(Buffer.from(canonical(rest))),kappa);x.kappa='checked'}
  Object.values(x).forEach(visit);
  if(Array.isArray(x)&&x.at(-1)===named&&x.at(-2)==='admission.inventory'){x.pop();listed++}
 })(value);
 return JSON.stringify(value);
}
const same=([a,x],[b,y])=>level(a)===level(b)&&
 [...new Set([...Object.keys(x),...Object.keys(y)])].every(k=>x[k]&&y[k]&&
   (x[k][1]===null&&y[k][1]===null?x[k][0]===y[k][0]:level(x[k][1])===level(y[k][1])));
const observed=(key,num,value)=>['true',{[key]:cell(key,num,{get:()=>value})}];
assert.ok(!same(observed('actorUri',3,'a'),observed('actorUri',3,'b')));
assert.ok(same(observed('actorUri',3,'a'),observed('actorUri',5,'a')));
assert.ok(!same(observed('edge.phase',3,'a'),observed('edge.phase',5,'a')));
assert.ok(same(observed('edge.phase',27,'a'),observed('edge.phase',27,'b')));
const before=await open(prior.wasmBase64),after=await open(image.wasmBase64);
// Two broken compilers: the named test always fails, or always passes.
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture'),broken=[];
for(const [i,length] of [1e9,-1].entries()){
 const [s,l]=[next,fresh].map(x=>structuredClone(x)),rule=s.runtime.services[named];
 rule.output=i?{$atLeast:[{$length:{$json:{$input:'value'}}},length]}:{$atLeast:[{$length:{$input:'value'}},length]};
 l.kernel.functions.at(-1).layouts=[host.blake3Hex(Buffer.from(canonical(rule)))];s.library='blake3:'+host.blake3Hex(pack(l));
 const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:pack(s)}).set(libraryPath,{body:pack(l)})))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,300));broken.push(await open({changed:r.structuredContent.bundle.wasmBase64}));
}
if(part===0){
 const values=['a','text',' ','\u0000','é','😀','x'.repeat(70000),'0','null','',0,1,-1,true,false,null,[],['a'],{},{length:1},undefined];
 for(const [i,portable] of [false,true].entries()){
  const call=portable?await open(image.wasmBase64,true):after;
  for(const value of values)assert.equal((await call(named,[value]))[2].value,Number(typeof value==='string'&&value.length>0),i+JSON.stringify(value)?.slice(0,20));
 }
}
let attempts=0;
for(const [i,name] of names.entries())if(i%parts===part){
 let seed=i+1;const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
 const make=serviceInputs(services,name,random),corpus=[],cover=new Set(),known=v=>typeof v==='string'&&make.words.has(v)?v:'*';let noticed=0;
 for(let n=0;n<cases||!noticed&&n<cases*4;n++){
  attempts++;const last=corpus.length&&(random()<.5?corpus.at(-1-Math.floor(random()*Math.min(8,corpus.length))):corpus[Math.floor(random()*corpus.length)]),how=random();
  const input=!last||how<.1?make.fresh():how<.25?make.vary(last[0]):make.steer(...last),args=make.inputs.map(k=>input.args[k]),log=[];
  const wanted=await before(name,args,input.context,log),got=await after(name,args,input.context);
  if(!same(wanted,got))assert.fail(name+' '+JSON.stringify(input).slice(0,900)+' '+wanted[0].slice(0,300)+' '+got[0].slice(0,300));
  if(!noticed)for(const kernel of broken)if(!same(wanted,await kernel(name,args,input.context)))noticed=n+1;
  // Keep an input that reaches a comparison no earlier one reached.
  let at='',first=false;
  for(const [op,[a,b],result] of log){const e=at+op+(op==='json_get'?known(b)+(a?.[b]==null):op==='json_type'?result:known(a)+'|'+known(b)+result);at=op+known(b);if(!cover.has(e)){cover.add(e);first=true}}
  if(first)corpus.push([input,log]);
 }
 rows[name]=noticed;console.error(name,noticed);
}
if(parts===2)console.error('Inputs',attempts);
console.log(JSON.stringify(rows));
