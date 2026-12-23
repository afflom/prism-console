// Development review only. The private request cannot choose the parent,
// reviewed dependencies, required comparisons, or verifier.
import assert from 'node:assert/strict';
import {tableText} from './handoff-review.mjs';
export const installed='fcbf40b56204566b83f62677754581835a321b959cdd8941666716880474249b';
export const partPins={
 planeDocument:'125eafe938fc59dbc23cbe1b7e9921013ed5fb15d041a10bc9d04ba05b300a6e',
 modelInput:'e8dafe7cbc487975e201eafc3684d2571272f647d0f81180c6fca76e0de40c5a',
 resolve:'54ae1bdc1a8c4bb449a0fedd5d3e845c1c78e0a1e039fe9c95e7a05315ca6b4a'
};
export const pins={
 planeDocument:'f4d2060e707aec4ca8ab8d28fab45824f75ef7ee3d60b649001734ae4120a6f6',
 controller:'b70e43c4c0029e6f961a996f08c68a9cb827433d90d06a674dafff9b1c6ec087',
 handoff:'3fceaf41a909420688af9cd140c92b36d76e069c9520c9d65eccd1ac313e62e4',
 assetDocuments:'2624665b0cd550b1bf8a26f66ec8f2cd92293453f342fa45f7ea3cf43f4720a8',
 editContract:'06cc788a7f77607a07bf73b96a89310b684d4bb76f346b2bdb146883b2fcc0bf',
 formEdit:'8e10f7372077967b1f7e0c1adc008c4d57942c3703b1c2201d2772f25ccb7443'
};
const domains=new Map();
for(const row of [
 'parent plan.parentRevision receipt.parentRevision binding.parentRevision checkpoint.parentRevision header.expectedRevision',
 'base plan.baseSource binding.baseSource checkpoint.baseSource',
 'source plan.sourceBlake3 receipt.sourceBlake3 binding.sourceBlake3 checkpoint.resultSource header.candidateRevision',
 'library plan.libraryBlake3 receipt.libraryBlake3 binding.libraryBlake3',
 'bundle plan.bundleBlake3 receipt.bundleBlake3 binding.bundleBlake3 header.releaseKappa',
 'checkpoint plan.checkpointBlake3 preview.checkpointBlake3 binding.checkpointBlake3',
 'review plan.reviewSubjectBlake3 receipt.reviewSubjectBlake3 binding.reviewSubjectBlake3',
 'version header.targetVersion binding.targetVersion','summary request.summary header.summary binding.summary',
 'kind binding.type policy.type header.kind'
]){
 const [domain,...ids]=row.split(' ');
 for(const id of ids)domains.set(id,domain);
}
const input=id=>{
 assert.ok(domains.has(id));
 const [record,field]=id.split('.');
 return {record,field};
};
const required=[
 'plan.reviewSubjectBlake3 receipt.reviewSubjectBlake3','plan.bundleBlake3 receipt.bundleBlake3',
 'plan.parentRevision checkpoint.parentRevision','plan.checkpointBlake3 preview.checkpointBlake3',
 'binding.baseSource checkpoint.baseSource','binding.summary request.summary','binding.type policy.type',
 'plan.sourceBlake3 receipt.sourceBlake3','header.targetVersion binding.targetVersion','header.summary request.summary'
].map(row=>row.split(' ').map(input));
export function resolveRelations(edits,prior={}){
 const rules=structuredClone(prior);
 assert.ok(Array.isArray(edits)&&Object.keys(prior).length+edits.length<=16);
 for(const edit of edits){
   const {control,value}=edit;
   assert.deepEqual(edit,{op:'defineContract',control,value});
   assert.match(control,/^[A-Za-z]{1,32}$/);
   assert.ok(!Object.hasOwn(rules,control)&&!['constructor','prototype'].includes(control));
   assert.ok(Array.isArray(value)&&value.length===2);
   const inputs=value.map(input),dependencies=inputs.map(x=>x.record);
   assert.notEqual(dependencies[0],dependencies[1]);
   const domain=domains.get(value[0]);
   assert.equal(domain,domains.get(value[1]));
   rules[control]={type:'match',targets:value,domain,operator:'equal',inputs,dependencies};
 }
 return rules;
}
// Bind the independently selected test intents to this development root.
// This scope is deliberately separate from general type checking.
export function reviewBindings(parent,edits){
 assert.equal(parent,installed);
 const authorized=[
  {op:'defineContract',control:'LibraryAgreement',value:['plan.libraryBlake3','receipt.libraryBlake3']},
  {op:'defineContract',control:'ParentSource',value:['plan.baseSource','checkpoint.baseSource']}
 ];
 assert.deepEqual(edits,authorized.slice(0,edits.length),'Unreviewed binding');
 return resolveRelations(edits);
}
export function relationProgram(source){
 const catalog=source.graph.authoring;
 if(!catalog?.requiredRelations)return '';
 assert.deepEqual(catalog.requiredRelations,required);
 for(const [id,domain] of domains){
   const {record,field}=input(id);
   assert.deepEqual(catalog.fields[id],{type:'match',label:domain+' · '+record+' / '+field,domain,record,field});
 }
 const edits=Object.entries(catalog.contracts).filter(([,v])=>v.type==='match')
   .map(([control,row])=>({op:'defineContract',control,value:row.targets}));
 const selected=resolveRelations(edits);
 for(const [key,spec] of Object.entries(selected))assert.deepEqual(catalog.contracts[key],spec);
 const chosen=[...required,...Object.values(selected).map(s=>s.inputs)];
 if(source.runtime.handoffReview)return tableText('relations',chosen.map(pair=>pair.map(x=>x.record+'.'+x.field).join(' = ')));
 const access=({record,field})=>'r["'+record+'"]?.["'+field+'"]';
 const name=x=>x.record+'.'+x.field;
 const lines=chosen.map(pair=>{
   const [a,b]=pair.map(access);
   return 'requireMatch(typeof '+a+"==='string'&&"+a+'.length>0&&'+a+'==='+b+',"Private handoff mismatch · '+pair.map(name).join(' = ')+'");';
 });
 return ['function checkPrivateRelations(r){',...lines,'}',''].join('\n');
}
