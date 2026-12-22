import {coverageInstallation} from '../verifier/standards-coverage.mjs';
import {resultInstallation} from '../verifier/testnet-result-model.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ledgerBinding,lifecycleInstallation} from '../verifier/testnet-lifecycle.mjs';
import {inputExamples as examples} from '../verifier/inputs.mjs';
const services=['compiler.modelInput'];
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const coverage=process.argv.includes('--standards-coverage');
const shared=coverage||process.argv.includes('--testnet-result-model');
const lifecycle=shared||process.argv.includes('--lifecycle-model');
const raw=fs.readFileSync(coverage?'build/standards-coverage-seed.json':shared?'build/testnet-result-model-seed.json':lifecycle?'build/testnet-lifecycle-seed.json':'build/bundle.json');
const bundle=JSON.parse(raw);
const rows=lifecycle?examples(true).filter(([,args])=>args[2]==='flowControl'):examples();
if(lifecycle){
 assert.equal(createHash('sha256').update(raw).digest('hex'),coverage?coverageInstallation:shared?resultInstallation:lifecycleInstallation);
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 if(coverage){
   const policy=source.graph.authoring.verification.verification;
   for(const verification of [policy,{...policy,fields:{...policy.fields,witnessClass:'reviewed'},maximumCount:4095}]){
     const model={graph:{authoring:{verification:{verification}}}};
     for(const service of ['standards.report','agent.workspace','compiler.controller']){
       rows.push(['modelInput',[model,service,'standardsCoverage'],service==='standards.report'?
         {kind:'document',value:JSON.stringify(verification)}:'UNKNOWN_PROJECTION_MODEL']);
     }
   }
 }
 if(coverage){
   const base=source.graph.authoring.verification.verification;
   for(const change of [p=>delete p.fields.failedChecks,p=>p.fields.conformance='partial',p=>delete p.catalogFields.standardId,
     p=>p.catalogFields.validatorIntegrity='id',p=>p.positiveCounts=[],p=>p.positiveCounts=['passedChecks'],
     p=>p.maximumCount=2147483648,p=>p.maximumCount=0,p=>p.maximumCount=1.5]){
     const verification=structuredClone(base);change(verification);
     rows.push(['modelInput',[{graph:{authoring:{verification:{verification}}}},'standards.report','standardsCoverage'],'UNKNOWN_PROJECTION_MODEL']);
   }
 }
 if(shared){
   const {namedBuild,namedObservation}=source.graph.authoring.browserGuards;
   for(const [build,observation] of [[namedBuild,namedObservation],[namedBuild.slice(0,-1),[...namedObservation,['equal',['result','startup','event'],'summon']]]]){
     const limited={graph:{authoring:{browserGuards:{namedObservation:observation,namedBuild:build}}}};
     for(const service of ['agent.workspace','agent.permit','compiler.controller']){
       rows.push(['modelInput',[limited,service,'testnetResultGuards'],service==='agent.workspace'?
         {kind:'document',value:JSON.stringify({namedBuild:build,namedObservation:observation})}:'UNKNOWN_PROJECTION_MODEL']);
     }
   }
 }
 const graph=source.graph.authoring.testnetLifecycle;
 const published=JSON.parse(bundle.assets['/artifacts/agent-operating-context.json'].bodyText);
 assert.deepEqual(published.workspaceGraph.authoring.testnetLifecycle,graph);
 const renamed=structuredClone(graph);
 renamed.uml.states=renamed.uml.states.map(state=>state==='Running'?'Executing':state);
 for(const edge of renamed.uml.transitions)for(const key of ['from','to'])if(edge[key]==='Running')edge[key]='Executing';
 const machines=[graph,renamed];
 for(const model of machines){
   const want=ledgerBinding(model),source={graph:{authoring:{testnetLifecycle:model}}};
   for(const service of ['response.drafts','response.readDrafts','response.open','app.compile']){
     rows.push(['modelInput',[source,service,'testnetLedger'],service==='app.compile'?'UNKNOWN_PROJECTION_MODEL':
       {kind:'document',value:JSON.stringify(want)}]);
   }
 }
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const kernel=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:18<<20});
const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const exports=services.map(name=>{
 const slot=kernel.functions.findIndex(f=>f.service===name);
 assert.ok(slot>=0);return '(export "'+name+'" (func '+(kernel.imports.length+slot)+'))';
});
const inspect=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+exports.join('\n')+')');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(inspect)}:await host.compileKernel(inspect);
 const instance=await host.instantiateKernel(compiled,env.imports);
 env.attach(instance);
 const frame=880000;
 const {memory}=instance.exports;
 const view=new DataView(memory.buffer),word=i=>view.getUint32(frame+i,true);
 for(const [i,[key,args,want]]of rows.entries()){
   view.setUint32(frame,0xffffffff,true);
   view.setUint32(frame+4,0xffffffff,true);
   instance.exports['compiler.'+key](frame,...args.map(arg=>env.alloc(structuredClone(arg))));
   const got=word(0)?Buffer.from(memory.buffer,word(0),word(4)).toString():env.get(word(4));
   assert.deepEqual(got,want,'input decision '+i);
 }
 console.log(portable?'Portable':'Native',rows.length,'independent selector checks');
}
