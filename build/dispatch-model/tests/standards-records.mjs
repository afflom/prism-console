import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {checkStandardsCoverage,checkEvidenceModels} from '../verifier/evidence-binding.mjs';
const read=file=>JSON.parse(readFileSync(file));
const editor=process.argv.includes('--witness-policy-editor');
const shared=editor||process.argv.includes('--standards-coverage');
const profile=editor?'witness-policy-editor':shared?'standards-coverage':'standards-records';
const bundle=read('build/'+profile+'-seed.json');
const asset=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
const script=bundle.assets['/manager-app.js'].bodyText;
const from=script.indexOf('function coversStandards('),to=script.indexOf('async function checkedGraphOperations',from);
assert.ok(from>=0&&to>from);
const covers=runInNewContext('('+script.slice(from,to).trim()+')');
const contract=asset('prism-workspace-source').graph.authoring.verification;
assert.ok(script.includes(JSON.stringify(contract)));
const archived=read('../../work/live_artifacts__standards-conformance-witness.json');
const catalog=read('../../work/live_artifacts__standards-catalog.json');
const hosted=read('build/standards-records-hosted.json');
checkStandardsCoverage(hosted,catalog);
assert.equal(hosted.independent,undefined);
assert.equal(contract.standards.independent,true);
assert.throws(()=>checkStandardsCoverage(archived,catalog),/verified count/);
const candidateCatalog=asset('standards-catalog');
assert.throws(()=>checkStandardsCoverage(hosted,candidateCatalog),/different validator/);
const kernel=asset('prism-runtime-library').kernel;
const service=kernel.functions.findIndex(f=>f.service==='standards.report');
assert.equal(service,657);
const tool=(cmd,bytes)=>execFileSync('wasm-tools',[cmd,'-'],{input:bytes,maxBuffer:24<<20});
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
async function reportEvaluator(candidate){
 const wat=tool('print',Buffer.from(candidate.wasmBase64,'base64')).toString();
 const exported=editor?'(export "assignment" (func '+(kernel.functions.findIndex(f=>f.service==='compiler.witnessAssignment')+kernel.imports.length)+'))':'';
 const instrumented=tool('parse',wat.slice(0,wat.lastIndexOf(')'))+exported+'(export "report" (func '+(service+kernel.imports.length)+')))');
 const engines=[await host.compileKernel(instrumented)];
 if(shared)engines.push({parsed:host.parseWasmPortable(instrumented)});
 if(editor){
   const model=JSON.parse(candidate.assets[sourcePath].bodyText),policy=model.graph.authoring.verification.verification;
   for(const engine of engines){
     const env=host.createHostEnv(),guest=await host.instantiateKernel(engine,env.imports);env.attach(guest);
     const run=edit=>env.get(guest.exports.assignment(env.alloc(model),env.alloc(edit)));
     for(const [control,value] of [['maximumCount',0],['maximumCount',-1],['maximumCount',policy.maximumCount],['maximumCount',1.25],
        ['maximumCount',2147483648],['maximumCount','4'],['catalogField','missing'],['catalogField','validatorIntegrity'],['other',1]]){
       assert.deepEqual(run({op:'tightenWitnessPolicy',control,value}),{error:'INVALID_WITNESS_POLICY_EDIT'});
     }
     assert.equal(run({op:'tightenWitnessPolicy',control:'maximumCount',value:2}).value.value,2);
   }
 }
 return async(profiles,witness,failures=[])=>{
   const results=[];
   for(const [i,document] of [[0,profiles],[13,witness]])results[i]={ok:1,bodyText:JSON.stringify(document)};
   const outputs=[];
   for(const compiled of engines){
     const env=host.createHostEnv(),instance=await host.instantiateKernel(compiled,env.imports);
     env.attach(instance);
     outputs.push(env.get(instance.exports.report(env.alloc({results}),env.alloc(failures))));
   }
   for(const output of outputs.slice(1))assert.deepEqual(output,outputs[0]);
   return outputs[0];
 };
}
const evaluate=await reportEvaluator(bundle);
// A synthetic content fixture isolates the row contract. It carries no release authority.
const fixture={...hosted,failedChecks:0};
const positives=await evaluate(catalog,fixture);
assert.equal(positives.allPassed,true);
assert.equal(positives.verifiedCount,catalog.standards.length);
assert.equal(positives.failedChecks,0);
assert.equal(positives.independent,undefined);
assert.equal(covers(catalog.standards,hosted.verifications,contract.verification),true);
const cases={
 duplicate:rows=>rows[1]=rows[0],absent:rows=>rows.pop(),extra:rows=>rows.push(rows[0]),
 unknown:rows=>rows[0].standardId='unknown',validator:rows=>rows[0].validatorIntegrity=rows[1].validatorIntegrity,
 conformance:rows=>rows[0].conformance='partial',failed:rows=>rows[0].failedChecks=1,
 noPositive:rows=>rows[0].passedChecks=0,noNegative:rows=>rows[0].negativeChecks=0,
 fractional:rows=>rows[0].passedChecks=1.5,string:rows=>rows[0].negativeChecks='2',
 legacy:rows=>rows[0]={id:rows[0].standardId,allPassed:true,passedChecks:1,failedChecks:0}
};
for(const [name,mutate] of Object.entries(cases)){
 const w=structuredClone(fixture); mutate(w.verifications);
 assert.throws(()=>checkStandardsCoverage(w,catalog),undefined,name);
 assert.equal(covers(catalog.standards,w.verifications,contract.verification),false,name);
 assert.equal((await evaluate(catalog,w)).allPassed,false,name);
}
const duplicate=structuredClone(catalog);
duplicate.standards[1]=duplicate.standards[0];
assert.equal(covers(duplicate.standards,hosted.verifications,contract.verification),false);
assert.throws(()=>checkStandardsCoverage(fixture,duplicate));
for(const [c,w,failures] of [[duplicate,fixture,[]],[catalog,archived,[]],[candidateCatalog,fixture,[]],[catalog,fixture,['prior refusal']]]){
 assert.equal((await evaluate(c,w,failures)).allPassed,false);
}
if(shared){
 for(const count of [2147483647,2147483648,Number.MAX_SAFE_INTEGER]){
   const w=structuredClone(fixture);w.verifications[0].passedChecks=count;
   assert.equal(covers(catalog.standards,w.verifications,contract.verification),count===2147483647);
   assert.equal((await evaluate(catalog,w)).allPassed,count===2147483647);
 }
 for(const missing of [null,'',undefined]){
   const c=structuredClone(catalog),w=structuredClone(fixture);
   c.standards[0].validatorIntegrity=missing;w.verifications[0].validatorIntegrity=missing;
   assert.equal(covers(c.standards,w.verifications,contract.verification),false);
   assert.equal((await evaluate(c,w)).allPassed,false);
 }
}
let stricterKernel;
if(shared){
 // Change only high-level model data in a disposable compiler input. The
 // published release policy and all protected service definitions stay pinned.
 const source=JSON.parse(bundle.assets[sourcePath].bodyText);
 const strict=source.graph.authoring.verification.verification;
 strict.catalogFields.validatorKind='validatorKind';strict.maximumCount=4095;
 const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const inputs=new Map(base.assets);
 if(!editor)inputs.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
 const run=await boot(host,base.wasmBytes,inputs);
 const context={view:'bundle'};
 if(editor){
   const {witnessEdits}=await import('./witness-policy-browser.mjs');
   context.expectedSource=bundle.manifest.sourceBlake3;
   const forms=witnessEdits.map(({op,control,value})=>({op:'submitForm',control:op+'/'+control,
     value:{text:String(value),selected:[],path:[],state:''}}));
   const first=await run({action:'rebuild_workspace',context:{...context,view:'edit',edits:[forms[0]]}});
   assert.deepEqual(first.structuredContent.checkpoint?.operations,[witnessEdits[0]],first.structuredContent.code);
   const {checkpoint,checkpointBlake3}=first.structuredContent;
   Object.assign(context,{checkpoint,checkpointBlake3,edits:[forms[1]]});
 }
 const result=await run({action:'rebuild_workspace',context});
 assert.ok(!result.isError,result.structuredContent.code);
 const next=result.structuredContent.bundle;
 assert.deepEqual(JSON.parse(next.assets[sourcePath].bodyText).graph.authoring.verification,source.graph.authoring.verification);
 stricterKernel=next.manifest.sha256;assert.notEqual(stricterKernel,bundle.manifest.sha256);
 const stricter=await reportEvaluator(next);
 const js=next.assets['/manager-app.js'].bodyText;
 assert.ok(js.includes(JSON.stringify(source.graph.authoring.verification)));
 const check=runInNewContext('('+js.slice(js.indexOf('function coversStandards('),js.indexOf('async function checkedGraphOperations')).trim()+')');
 const witness=structuredClone(fixture);
 for(const [i,row] of witness.verifications.entries())row.validatorKind=catalog.standards[i].validatorKind;
 for(const [document,expected] of [[fixture,false],[witness,true],[{...witness,verifications:witness.verifications.map(r=>({...r,passedChecks:4096}))},false]]){
   assert.equal(check(catalog.standards,document.verifications,strict),expected);
   assert.equal((await stricter(catalog,document)).allPassed,expected);
 }
}
const names={oauthProtocolModelKappa:'oauth-protocol-model',observerModelKappa:'admission-observer-model',
 mediaProjectionsKappa:'prism-media-projections',emissionPolicyKappa:'emission-policy',flowControlKappa:'flow-control-model'};
const references=Object.fromEntries(Object.entries(names).map(([key,name])=>[key,asset(name).modelKappa]));
checkEvidenceModels(references,bundle.assets);
for(const key of Object.keys(references)){
 const missing={...references};delete missing[key];
 assert.throws(()=>checkEvidenceModels(missing,bundle.assets),{message:new RegExp(key)});
 assert.throws(()=>checkEvidenceModels({...references,[key]:'blake3:'+'0'.repeat(64)},bundle.assets),{message:new RegExp(key)});
}
writeFileSync('build/'+profile+'-checks.json',JSON.stringify({kernel:bundle.manifest.sha256,
 hostedVersion:hosted.specVersion,hostedRows:hosted.verifications.length,archivedCount:archived.verifiedCount,
 rowFaultsRejectedByAllThree:Object.keys(cases),...(shared?{engines:['native','portable'],maximumCount:2147483647,missingCatalogBindingsRejected:3,stricterKernel}:{}),boundModels:Object.values(names),releaseReady:false},null,2)+'\n');
