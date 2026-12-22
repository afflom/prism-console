import {assembleComponent} from './component.mjs';
import {createHash} from 'node:crypto';
// Reconstruct the complete sequence of edits from the starting model. Compare
// the diagram to the operator's choices, the pinned records and fresh executions.
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {rebuild} from './kernel.mjs';
const hash=value=>'blake3:'+Buffer.from(blake3(Buffer.from(value))).toString('hex');
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const compiled=new Map();
export function reviewDiagram(report,bundle,inspection,policy) {
 const read=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=read('/artifacts/prism-workspace-source.json');
 const machines=model.models['/artifacts/console-ui-model.json'].builtInPrisms;
 const prism='prism-compiler',state='Idle',event='summon',nextState='OfflineReady';
 const uml=machines.find(m=>m.prism===prism).facets.uml;
 const edge=uml.transitions.find(t=>t.from===state&&t.event===event);
 assert.equal(uml.initialState,state);
 assert.equal(edge.to,'Active');
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.deepEqual(report.parent,[state,event,edge.to]);
 const changes=[
   {op:'setTitle',value:'Private console'},
   {op:'setProjection',service:'resource.label',path:['$firstText',4],value:'Untitled resource'},
   {op:'setProjection',service:'testnet.inventory',path:['$cases',0,'label'],value:'Rank 1 imperative content'},
   {op:'setTransition',prism,from:state,event,value:nextState}
 ];
 assert.equal(report.references.length,changes.length);
 const records=new Set();
 let checkpoint,sourceBlake3,checkpointBlake3;
 for(const [i,change] of changes.entries()){
   if(i===0)model.title=change.value;
   if(i===1)model.runtime.services['resource.label'].output.$firstText[4]=change.value;
   if(i===2)model.runtime.services['testnet.inventory'].output.$cases[0].label=change.value;
   if(i===3)edge.to=change.value;
   sourceBlake3=hash(JSON.stringify(model));
   checkpoint={type:'prism.workspace.edit.v1',baseSource:inspection.source,parentRevision:inspection.parent,
     operations:changes.slice(0,i+1),resultSource:sourceBlake3};
   checkpointBlake3=hash(canonical(checkpoint));
   const ref=report.references[i];
   assert.match(ref,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
   const [id,uuid]=ref.split('@');
   assert.equal(id,'edit-'+checkpointBlake3.slice(7));
   records.add(uuid);
 }
 assert.equal(records.size,changes.length);
 assert.deepEqual(report.checkpoint,checkpoint);
 assert.equal(report.checkpointBlake3,checkpointBlake3);
 assert.deepEqual(report.child,[state,event,edge.to]);
 const {shown,reopened}=report;
 assert.deepEqual(shown,reopened);
 assert.equal(shown.source,sourceBlake3);
 assert.deepEqual(shown.operations,changes);
 assert.match(shown.bundle,/^blake3:[a-f0-9]{64}$/);
 assert.notEqual(shown.bundle,inspection.bundleBlake3);
 assert.match(shown.kernel,/^[a-f0-9]{64}$/);
 assert.notEqual(shown.kernel,inspection.kernelSha256);
 assert.deepEqual(shown.transition,{prism,from:state,event,nextState,checked:81});
 assert.deepEqual(report.runs,['native','portable'].map(engine=>({engine,prism,state,event,nextState,sourceBlake3,executedBy:'workspace_transition'})));
 const key=JSON.stringify([inspection.bundleSha256,sourceBlake3,shown.kernel]);
 if(!compiled.has(key)){
   model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
   let component;
   const assembled=rebuild(read('/artifacts/prism-runtime-library.json').kernel,machines,model.graph.transport.partBytes,
     shown.kernel,read('/artifacts/runtime-capabilities.json'),read('/simd-lowering-manifest.json'),model.graph.identityKeys,policy.kernel,model,
     bytes=>{component=assembleComponent(read('/artifacts/prism-runtime-library.json').kernel,model,bytes)});
   assert.equal(assembled.transitionCases,shown.transition.checked);
   compiled.set(key,createHash('sha256').update(component).digest('hex'));
 }
 return {revisions:records.size,pairs:shown.transition.checked,editedKernel:shown.kernel,editedComponent:compiled.get(key)};
}
