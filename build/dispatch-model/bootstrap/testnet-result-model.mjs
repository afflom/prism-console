// Compile the same receipt comparisons into the private MCP workflow and the
// browser. Keep the existing independent run permit and graph audit intact.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';
import {guardInstallation} from '../verifier/testnet-browser-guards.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';
const {source,rules,finish}=await installation('testnet-browser-guards','testnet-result-model',guardInstallation,[490,602]);
const guards=source.graph.authoring.browserGuards;
const relations=JSON.parse(readFileSync(new URL('../models/testnet-successor-relations.json',import.meta.url)));
for(const [lhs,rhs] of relations)guards.namedBuild.push(['samePresent',['result',...lhs.split('.')],['result',...rhs.split('.')]]);
const input=$input=>({$input}),eq=(...$equal)=>({$equal}),get=(...$get)=>({$get}),branch=(...$branch)=>({$branch});
const present=$present=>({$present}),at=(a,n)=>({$item:[a,n]});
const binding='testnetResultGuards',modelInput=rules['compiler.modelInput'].output;
const allow=modelInput.checks[0].unless.$all,isModel=eq(input('name'),binding);
allow[0].$some.from.$get[0].$data.names.push(binding);
allow.push({$any:[{$not:isModel},eq(input('service'),'agent.workspace')]});
const projected=get(input('source'),'graph','authoring','browserGuards');
const model={kind:'document',value:{namedBuild:get(projected,'namedBuild'),namedObservation:get(projected,'namedObservation')}};
const choice=modelInput.value.$let[0][1].$branch;
choice[0]={$any:[isModel,choice[0]]};choice[1]=branch(isModel,model,choice[1]);
const selection=get(input('state'),'selection');
function checked(result,group,refusal){
 const row=input('guardRow'),op=at(row,0),lhs=input('observed');
 const read=path=>({$reduce:{from:path,initial:input('facts'),as:'fieldName',where:true,
   select:get(input('fieldName.current'),input('fieldName'))}});
 const conditions={$every:{from:input('ruleset'),as:'guardRow',where:{$let:[['observed',read(at(row,1))],
   branch(eq(op,'equal'),eq(lhs,at(row,2)),{$all:[eq(op,'samePresent'),present(lhs),eq(lhs,read(at(row,2)))]})]}}};
 return {$let:[['outputReceipt',result],['ruleset',get({$model:binding},group)],
   ['facts',{result:input('outputReceipt'),name:get(input('args'),'draftId'),owner:get(selection,'owner'),
    selected:{head:get(selection,'head'),selected:selection}}],
   branch({$all:[{$greater:[{$length:input('ruleset')},0]},conditions]},{result:input('outputReceipt')},{error:refusal})]};
}
function consumers(){
 let build=0,run=0;
 function visit(node){
  if(!node||typeof node!=='object')return;
  const b=node.$branch;
  if(b?.[1]?.result?.type==='prism.testnet.workspace-build.v1'){
   assert.equal(b[0].$all.length,8);assert.deepEqual(b[2],{error:'TESTNET_BUILD_MISMATCH'});
   const replacement=checked(b[1].result,'namedBuild',b[2].error);
   delete node.$branch;Object.assign(node,replacement);build++;return;
  }
  if(b?.[1]?.result?.$with?.[1]?.reference){
   assert.deepEqual(b[0],present(get(input('observation'),'result')));
   b[1]=checked(b[1].result,'namedObservation','TESTNET_OBSERVATION_MISMATCH');run++;return;
  }
  Object.values(node).forEach(visit);
 }
 visit(rules['agent.workspace'].output);
 assert.deepEqual([build,run],[1,1]);
 return [602];
}
await finish('workspaceGuards.namedObservation({result,name,owner:registry.owner,selected:current})',consumers,[recordingPath]);
