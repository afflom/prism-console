import {origins as inspectOrigins} from '../verifier/origins.mjs';
import {deltaCases} from './delta-cases.mjs';
// Migration diagnostics. Count both outcomes of every conditional branch in
// the inherited admission evaluator. Probes run in disposable WASM instances.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {loadHost} from './runtime.mjs';
const read=p=>fs.readFileSync(p);
const json=p=>JSON.parse(read(p));
const hash=v=>createHash('sha256').update(v).digest('hex');
const bundle=json('build/bundle.json'),inspection=json('build/independent-report.json');
assert.equal(hash(read('build/bundle.json')),inspection.bundleSha256);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const origins=inspectOrigins(bundle,inspection);
assert.equal(origins.kernelSha256,inspection.kernelSha256);
const caller=origins.rows.find(row=>row.definition==='admission.deltaEvaluation');
assert.equal(caller.calls.length,1);
const [slot]=caller.calls;
assert.equal(origins.rows[slot].definition,'admission.delta');
const models=['admission.delta','delta.operation','delta.graph','delta.target','delta.patterns'];
const targets=models.map(name=>{
 const row=origins.rows.find(r=>r.definition===name);
 assert.equal(row.origin,'model');
 assert.equal(row.importedDependencies,0);
 return row.slot;
});
assert.equal(slot,72);
const tool=(action,bytes)=>execFileSync('wasm-tools',[action,'-'],{input:bytes,maxBuffer:24<<20});
function inspect(bytes,sha,entries){
 assert.equal(hash(bytes),sha);
 const absolute=slot+WebAssembly.Module.imports(new WebAssembly.Module(bytes)).length;
 const wat=tool('print',bytes).toString();
 let instrumented=wat;
 const offsets=[];
 for(const id of entries){
  const number=absolute-slot+id;
  const start=instrumented.indexOf('  (func (;'+number+';)');
  const end=instrumented.indexOf('\n  (func (;'+(number+1)+';)',start);
  const boundary=end===-1?instrumented.indexOf('\n  (',start+1):end;
  assert.ok(start>0&&boundary>start);
  const body=instrumented.slice(start,boundary);
  assert.doesNotMatch(body,/\bbr_table\b/);
  const edits=body.replace(/^([ \t]*)(br_if\s+\d+|if\b)/gm,(all,indent,op,offset)=>{
    const n=offsets.length;
    offsets.push({slot:id,line:body.slice(0,offset).split('\n').length,op});
    return indent+'call $measure'+n+'\n'+indent+op;
  });
  instrumented=instrumented.slice(0,start)+edits+instrumented.slice(boundary);
 }
 assert.ok(offsets.length);
 const labels=offsets.map((_,i)=>'arm'+i);
 // Bit 0 records fallthrough, bit 1 records a taken branch. Pass the
 // original i32 back unmodified, including noncanonical true values.
 const probes=labels.map((label,i)=>`
 (global $${label} (export "${label}") (mut i32) (i32.const 0))
 (func $measure${i} (param i32) (result i32)
  global.get $${label} i32.const 2 i32.const 1 local.get 0 select i32.or global.set $${label}
  local.get 0)`).join('');
 const assemble=(text,extra)=>tool('parse',text.slice(0,text.lastIndexOf(')'))+extra+'\n(export "observe" (func '+absolute+')))');
 const exposed=assemble(wat,''),original=new WebAssembly.Module(exposed),traced=new WebAssembly.Module(assemble(instrumented,probes));
 function observe(module,input,measure){
   const env=host.createHostEnv(),vm=new WebAssembly.Instance(module,env.imports);env.attach(vm);
   const {workspace,state,delta,query}=structuredClone(input);
   if(query)new DataView(vm.exports.memory.buffer).setInt32(691352,env.alloc(query),true);
   const result=env.get(vm.exports.observe(env.alloc(workspace),env.alloc(state),env.alloc(delta)));
   return {result,workspace,state,delta,arms:measure?labels.map(k=>vm.exports[k].value):[]};
 }
 const coverage=offsets.map(()=>0);
 return {sha,offsets,coverage,exposed,run(input){
   const {arms,...trial}=observe(traced,input,true);
   const {arms:ignored,...plain}=observe(original,input,false);
   assert.deepEqual(trial,plain);
   arms.forEach((value,i)=>coverage[i]|=value);
   return {trace:arms.join(''),digest:hash(JSON.stringify(plain)),result:plain.result};
 }};
}
const old=inspect(read('work/merged.wasm'),'f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11',[slot]);
const next=inspect(read('build/kernel.wasm'),inspection.kernelSha256,targets);
const portableInputs=[];
const basic={workspace:{revision:'a',roleBindings:[],prisms:{}},state:{},delta:{expectedRevision:'a',operations:[]}};
const baseOp={op:'upsert_concern',prism:'otel',payload:{id:'graph-probe',pattern:'pat.independent-verifier-evidence-closure',summary:'Check changed data'}};
const artifact=path=>JSON.parse(bundle.assets[path].bodyText);
const snapshot=artifact('/mcp-snapshot.json');
const patterns=artifact('/artifacts/uor-patterns-model.json');
const cases=[];
const quick=process.argv.includes('--quick')?json('build/delta-paths.json'):null;
if(quick){
 assert.equal(quick.bundleSha256,inspection.bundleSha256);
 assert.equal(quick.archived.sha,old.sha);
 assert.equal(quick.candidate.sha,next.sha);
}
function compare(name,input){
 if(quick&&!quick.selected.includes(name))return;
 const a=old.run(input),b=next.run(input);
 portableInputs.push({name,input,expected:a.result});
 assert.equal(b.result.type,'uor.graph.delta-verdict.v1');
 assert.equal(typeof b.result.admissible,'boolean');
 const codes=result=>result.contradictions.map(c=>c.code);
 const outcome=({trace,digest,result})=>({trace,digest,codes:codes(result),admissible:result.admissible});
 cases.push({name,archived:outcome(a),candidate:outcome(b),equal:a.digest===b.digest});
}
for(const expectedRevision of ['a','b',null])for(const operations of [[],[{kind:'other'}]])
 compare('basic-'+expectedRevision+'-'+operations.length,{...basic,delta:{expectedRevision,operations}});
const count=mask=>mask.reduce((n,x)=>n+(x&1)+(x>>1),0);
const initial=count(next.coverage);
function check(name,operations,workspace=snapshot,revision=snapshot.revision,state=patterns){
 compare(name,{workspace,state,delta:{expectedRevision:revision,operations}});
}
check('known', [baseOp]);
check('stale',[baseOp],snapshot,'b');
check('missing-revision',[baseOp],snapshot,null);
check('empty',[]);
check('unknown-operation',[{kind:'other'}]);
check('pattern-missing',[baseOp],snapshot,snapshot.revision,{});
check('missing-prism',[{...baseOp,prism:'unlisted'}]);
check('incomplete-prism',[baseOp],{...snapshot,prisms:{...snapshot.prisms,otel:{...snapshot.prisms.otel,complete:false,facetBitmask:3}}});
for(const [name,fields] of Object.entries({
 pattern:{pattern:'unknown'},anonymous:{pattern:null},empty:{summary:''},placeholder:{summary:'placeholder-only nonsense.'},
 concern:{id:'other',summary:'New concern'},record:{uri:'uor://uor/prisms/otel'},external:{uri:'unknown'},
 declarative:{rule:{kind:'model'}},source:{hostSources:'function(){return 1;}'},incomplete:{facetBitmask:1},nested:{details:{body:'function(){return 1;}'}},
 roles:{role:'maintainer'},own:{role:'owner'},invalid:{role:'other'},link:{dependsOn:['unknown']},expression:{regex:'[a]'}
}))check('payload-'+name,[{...baseOp,payload:{...baseOp.payload,...fields}}]);
const verbs=json('models/workspace.json').runtime.lexicon.terms.filter(s=>/^(upsert_|induce_|archive_|record_|create_|apply_|remove_|override_|manual_|inject_|bypass_)/.test(s));
for(const op of verbs){
 check(op+'-minimal',[{op,prism:'otel'}]);
 check(op+'-known',[{...baseOp,op}]);
 check(op+'-new',[{...baseOp,op,prism:'unlisted',payload:{...baseOp.payload,uri:'uor://uor/prisms/unlisted',role:'operator',facetBitmask:4095}}]);
}
for(const n of [2,3,4,5,8,9,16,17,32,33,64,65])check('batch-'+n,Array.from({length:n},(_,i)=>({...baseOp,prism:i%3===0?'otel':'console-ui'})));
for(const key of ['manualFileUploadFallback','outOfBandAssetOverride','unmodeledTier0Stub','humanStakeholder','machineStakeholder']){
 for(const value of [true,false])check(key+'-'+value,[{...baseOp,payload:{...baseOp.payload,[key]:value}}]);
}
for(const severity of ['ERROR','FATAL','INFO'])check('signal-'+severity,[{op:'record_otel_signal',prism:'otel',payload:{severity}}]);
for(const pattern of ['anti.imperative-logic','pat.role-based-nomenclature','std.wasi','anti.unknown']){
 check('pattern-'+pattern,[{...baseOp,payload:{...baseOp.payload,pattern}}]);
}
for(const prism of ['access-control','object-space-resolver','patterns','namespace-identity','distribution','console-ui']){
 check('facet-'+prism,[{op:'upsert_facet',prism,facet:'uml',payload:{name:'uml',value:{}}}]);
}
const index=snapshot.prismSummaries.findIndex(p=>p.prism==='otel');
assert.ok(index>=0);
for(const mask of [0,1,3,2047,4095]){
 const prismSummaries=snapshot.prismSummaries.map((item,i)=>i===index?{...item,facetBitmask:mask}:item);
 for(const linked of [false,true]){
   const adjacencyRows=prismSummaries.map((_,i)=>linked?(1<<((i+1)%prismSummaries.length)):0);
   const input={...snapshot,prismSummaries,simdLoweringContract:{requiredFacetMask:4095}};
   check('summary-'+mask+'-'+linked,[baseOp],input,input.revision,{adjacencyRows});
 }
}
const shape=Object.fromEntries(['cellBoundary','localTransitionRule','renormalizationProof','antiPatternDuals','dualStakeholderProjection'].map(k=>[k,'declared']));
for(const key of Object.keys(shape).concat('complete')){
 const metaShape={...shape};delete metaShape[key];
 check('shape-'+key,[{op:'induce_pattern',prism:'patterns',payload:{id:'pat.example',metaShape}}]);
}
for(const role of ['reader','operator','maintainer','undeclared']){
 const payload={role,subject:'uor://uor',resourcePrefix:'uor://uor/prisms/',effect:'permit'};
 for(const op of ['upsert_role_binding','upsert_policy'])check(op+'-'+role,[{op,prism:'access-control',payload}]);
}
deltaCases(snapshot,patterns,check);
// Portable execution uses the original instructions with only an export
// added. Each group shares a host so repeated calls also test scratch reuse.
const compiled={parsed:host.parseWasmPortable(next.exposed)};
let env,vm;
for(const [i,{name,input,expected}] of portableInputs.entries()){
 if(i%16===0){
   env=host.createHostEnv();
   vm=await host.instantiateKernel(compiled,env.imports);env.attach(vm);
 }
 const {workspace,state,delta}=structuredClone(input);
 const observed=env.get(vm.exports.observe(env.alloc(workspace),env.alloc(state),env.alloc(delta)));
 assert.deepEqual(observed,expected,'Portable '+name);
 assert.deepEqual({workspace,state,delta},input,'Portable input changed '+name);
}
console.log('Portable compared',portableInputs.length,'complete verdicts with the archived evaluator.');
const include=(c,choose)=>new Set([
 ...[...c[choose].trace].flatMap((v,i)=>[1,2].filter(bit=>Number(v)&bit).map(bit=>choose+'-'+i+'-'+bit)),
 ...c[choose].codes.map(code=>choose+'-'+code),choose+'-'+c[choose].admissible
]);
const features=cases.map(c=>new Set([...include(c,'archived'),...include(c,'candidate')]));
const available=new Set(features.flatMap(f=>[...f]));
const selected=[];
while(available.size){
 const gains=features.map(f=>[...f].filter(x=>available.has(x)).length);
 const best=gains.indexOf(Math.max(...gains));
 assert.ok(gains[best]>0);
 selected.push(cases[best].name);
 for(const key of features[best])available.delete(key);
}
for(const engine of ['archived','candidate']){
 const all=cases.flatMap(c=>[...include(c,engine)]),sample=cases.filter(c=>selected.includes(c.name)).flatMap(c=>[...include(c,engine)]);
 assert.deepEqual(new Set(sample),new Set(all));
}
assert.equal(new Set(cases.map(c=>c.name)).size,cases.length);
const summary=m=>({sha:m.sha,conditionalSites:m.coverage.length,outcomes:m.coverage.length*2,observed:count(m.coverage),open:m.coverage.flatMap((x,i)=>x===3?[]:[{...m.offsets[i],observed:x}])});
const report={scope:'Isolated graph changes compared with the archive. Coverage spans the five generated delta services. No publisher requests.',portable:portableInputs.length,targets,slot,bundleSha256:inspection.bundleSha256,initial,archived:summary(old),candidate:summary(next),selected,cases};
if(quick){
 assert.deepEqual(cases,quick.cases.filter(row=>quick.selected.includes(row.name)));
 assert.deepEqual(report.archived,quick.archived);
 assert.deepEqual(report.candidate,quick.candidate);
 for(const engine of ['archived','candidate']){
   const evidence=records=>new Set(records.flatMap(c=>[...include(c,engine)]));
   assert.deepEqual(evidence(cases),evidence(quick.cases));
 }
 console.log('Quick run reproduced all observed branch outcomes, decision classes and contradiction codes.');
}else{
 const verdict=name=>cases.find(c=>c.name===name).candidate;
 assert.ok(verdict('known').admissible);
 for(const [name,code] of Object.entries({'stale':'BASE_REVISION_MISMATCH','empty':'EMPTY_GRAPH_DELTA','missing-prism':'UNKNOWN_TARGET_PRISM','payload-source':'IMPERATIVE_CODE_MUTATION_FORBIDDEN','payload-pattern':'UNVALIDATED_PATTERN_FORBIDDEN','summary-0-true':'INCOMPLETE_TRANSITIVE_PRISM_MUTATION'})){
  assert.equal(verdict(name).admissible,false);
  assert.ok(verdict(name).codes.includes(code));
 }
 assert.ok(verdict('summary-4095-true').admissible);
}
const different=cases.filter(c=>!c.equal);
console.log({selected:selected.length,initial,observed:report.candidate.observed,outcomes:report.candidate.outcomes,cases:cases.length,positive:cases.filter(c=>c.candidate.admissible).length,differences:different.length});
for(const r of different.slice(0,5))console.log(r.name,r.archived.codes.slice(0,4),r.candidate.codes.slice(0,4));
assert.deepEqual(different.map(c=>c.name),[],'Review behavior changes before migrating the evaluator');
assert.ok(report.candidate.observed>initial);
assert.ok(cases.some(c=>c.candidate.admissible));
assert.ok(cases.some(c=>!c.candidate.admissible));
if(!quick)fs.writeFileSync('build/delta-paths.json',JSON.stringify(report,null,2)+'\n');
