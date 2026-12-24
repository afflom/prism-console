// Exercise the emitted Testnet entry and router. Reader spies record calls
// only. This is neither a journey result nor a release attestation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from '../verifier/canonical.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const digest=raw=>'blake3:'+Buffer.from(blake3(raw)).toString('hex');
function load(name,pin){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const {assets}=JSON.parse(raw);
 const doc=name=>JSON.parse(assets['/artifacts/'+name+'.json'].bodyText);
 return {ui:doc('console-ui-model'),runtime:doc('prism-workspace-source').runtime,
   script:assets['/manager-app.js'].bodyText,
   config:JSON.parse(assets['/index.html'].bodyText.match(/<script[^>]*id="uor-model"[^>]*>([^<]*)<\/script>/)[1])};
}
const parent=load('issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const {ui,runtime,script,config}=process.argv.includes('--shared-browser')
 ?load('shared-browser','51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb')
 :process.argv.includes('--ordered-readback')
 ?load('ordered-readback','c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67')
 :load('journey-readback','15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0');
assert.deepEqual(ui.userJourneys,parent.ui.userJourneys);
assert.equal(ui.userJourneys.length,37);
assert.equal(config.modelKappa,ui.modelKappa);
const routes=new Map([
 ['release.preview.v1','observeReview'],['workspace.continuity.v1','observeContinuity'],
 ['scm.readback.v1','observeHandoff'],['personal.readback.v1','observePersonal'],
 ['account.readback.v1','observeAccount'],['delegation.readback.v1','observeDelegation']
]);
const selected=ui.userJourneys.filter(j=>j.execution);
assert.equal(selected.length,10);
assert.deepEqual(new Set(selected.map(j=>j.execution.type)),new Set(routes.keys()));
const tree=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const extract=name=>{
 const nodes=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
 assert.equal(nodes.length,1);
 return script.slice(nodes[0].start,nodes[0].end);
};
const calls=[],confirmedReview={},probes=runtime.browserProbes;
let incoming,started;
const readers=Object.fromEntries([...routes.values()].map(name=>[name,(journey,target,approval)=>{
 calls.push({name,journey,target,approval});
 return null;
}]));
const noop=()=>{};
const env={...readers,confirmedReview,config,probes,readback:runtime.journeyReadback,
 fetch:async url=>{assert.equal(url,probes.run.model);return {json:async()=>incoming}},
 txt:noop,journeyText:noop,pushNotification:noop,el:noop,
 UOR_TE:new TextEncoder(),releaseDigest:digest,
 browserSamples(model,state){
   started++;
   state.parent='revision';state.compilation={};
   return Object.fromEntries(model.userJourneys.flatMap(j=>(j.probe?.sample??[]).map(s=>[s,noop])));
 },
 evaluateBrowserProbe:noop,evaluateDiagnostic:noop,applyIntentFaults:noop,
 summarizeJourneys:()=>({completed:true})
};
const run=Function(...Object.keys(env),['canonJsonStr','observeJourney','runInPrismTestnet'].map(extract).join('\n')+
 '\nreturn runInPrismTestnet')(...Object.values(env));
incoming=ui;started=0;
assert.deepEqual(await run(),{completed:true});
assert.equal(started,1);
assert.deepEqual(calls,selected.map(journey=>({name:routes.get(journey.execution.type),journey,
 target:{version:ui.controlPlaneSpecVersion,revision:'revision'},approval:confirmedReview})));
calls.length=started=0;
let refused=0;
for(const row of selected){
 for(const alter of [
   j=>delete j.postcondition,j=>j.postcondition+=' altered',j=>delete j.execution,
   j=>j.execution.type='constructor',j=>j.execution.type=selected.find(other=>other.execution.type!==j.execution.type).execution.type,
   j=>j.steps.pop(),j=>j.id='unknown'
 ]){
   incoming=structuredClone(ui);
   alter(incoming.userJourneys.find(j=>j.id===row.id));
   const {modelKappa,...fields}=incoming;
   const changed=digest(Buffer.from(canonical(fields)));
   assert.notEqual(changed,modelKappa);
   for(const pin of [modelKappa,changed]){
     incoming.modelKappa=pin;
     const result=await run();
     assert.equal(result.allPassed,false);
     assert.deepEqual(result.results,[{id:probes.run.exception,pass:false,detail:probes.run.changed}]);
     assert.equal(started,0);
     assert.equal(calls.length,0);
     refused++;
   }
 }
}
console.log(selected.length,'routes checked,',refused,'altered inventories refused before sampling');
