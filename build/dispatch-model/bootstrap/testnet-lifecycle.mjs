// Install the ledger protocol as an input to Prism's compiler. The compiler
// derives the state table and the execution state from the embedded UML model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installation} from './release-install.mjs';
import {buildInstallation} from '../verifier/testnet-build.mjs';
const slots=[490,759,760,762];
const {source,rules,finish}=await installation('testnet-build','testnet-lifecycle',buildInstallation,slots);
const model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const machine=model('testnet-instance'),protocol=model('testnet-ledger-v1');
assert.equal(machine.uri,protocol.machine);
source.graph.authoring.testnetLifecycle={...protocol,uml:machine.facets.uml};
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch});
const field=name=>get(input('protocol'),name),state=input('stateName'),edge=input('edge'),command=input('verb');
const by=(from,as,key,select,where=true)=>({$indexBy:{from,as,key,select,where}});
const protocolInput=get(input('source'),'graph','authoring','testnetLifecycle');
const states=get(input('protocol'),'uml','states'),edges=get(input('protocol'),'uml','transitions');
const creation=field('creation');
const flatten=groups=>({$flatMap:{from:groups,as:'group',where:true,select:input('group')}});
const active={$map:{from:field('whileActive'),as:'verb',where:true,select:{$with:[command,{to:state}]}}};
const transitions={$filter:{from:edges,as:'edge',where:eq(get(edge,'from'),state)}};
const row=input('commandRow');
const options=branch(eq(state,field('initial')),[creation],flatten([branch(eq(state,field('terminal')),[],active),transitions]));
const commands=by(flatten([[field('initial')],states]),'stateName',state,
 by(options,'commandRow',get(row,'event'),{to:get(row,'to'),revision:{$optional:get(row,'revision')},history:{$optional:get(row,'history')}}));
const starts={$filter:{from:edges,as:'edge',where:eq(get(edge,'event'),field('startEvent'))}};
const binding='testnetLedger',result={$let:[['protocol',protocolInput],
 {initial:field('initial'),running:get({$item:[starts,0]},'to'),commands}]};
const fn=rules['compiler.modelInput'].output,test=eq(input('name'),binding);
const users=['response.drafts','response.readDrafts','response.open'];
const allow=fn.checks[0].unless.$all;
const names=allow[0].$any.map(predicate=>{
 const [operand,name]=predicate.$equal;
 assert.deepEqual(operand,input('name'));return name;
});
allow[0]={$some:{from:get({$data:{names:[...names,binding]}},'names'),as:'modelName',where:eq(input('modelName'),input('name'))}};
allow.push({$any:[{$not:test},...users.map(name=>eq(input('service'),name))]});
// Share the existing unsigned-integer predicate across each group of credit
// fields. Keep the original error order and values under the evaluator bound.
const unsigned=v=>({$all:[eq({$type:v},'integer'),eq(v,{$integer:v}),{$atLeast:[v,0]}]});
for(const check of fn.checks){
 const guard=check.unless.$any;
 if(check.error!=='EXPECTED_UNSIGNED_INTEGER'||!guard?.[1]?.$all?.[0]?.$all)continue;
 const operands=guard[1].$all.map(rule=>{
   const operand=rule.$all[0].$equal[0].$type;
   assert.deepEqual(rule,unsigned(operand));return operand;
 });
 guard[1]={$every:{from:operands,as:'creditValue',where:unsigned(input('creditValue'))}};
}
const selection=fn.value.$let[0][1].$branch;
selection[0]={$any:[test,selection[0]]};
selection[1]=branch(test,{kind:'document',value:result},selection[1]);
const ledger={$model:binding};
function bindConsumers(){
 const counts={};
 function walk(node){
   if(!node||typeof node!=='object')return;
   if(node.$let?.[0]?.[0]==='lifecycleCommands'){
     const row=node.$let[0];
     assert.ok(row[1].$data.Unprovisioned.provision.revision);
     row[1]=get(ledger,'commands');counts.table++;
   }
   if(node.newInstanceCommands){
     assert.ok(node.newInstanceCommands.$data.provision.revision);
     node.newInstanceCommands=get(ledger,'commands',get(ledger,'initial'));counts.initialCommands++;
   }
   if(node.$equal?.[1]==='Running'){
     assert.equal(node.$equal[0].$get.at(-1),'state');
     node.$equal[1]=get(ledger,'running');counts.running++;
   }
   if(node.state==='Unprovisioned'&&node.head==='new'){
     node.state=get(ledger,'initial');counts.initialState++;
   }
   Object.values(node).forEach(walk);
 }
 Object.assign(counts,{table:0,initialCommands:0,running:0,initialState:0});
 for(const name of users)walk(rules[name].output);
 assert.deepEqual(counts,{table:1,initialCommands:2,running:2,initialState:1});
 return slots.slice(1);
}
await finish('Named Testnet build differs from the reviewed selection.',bindConsumers);
