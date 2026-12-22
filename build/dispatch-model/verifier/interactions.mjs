import {verifyRows} from './rows.mjs';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
// Read the data arguments of the emitted installation call without running the manager.
export function verifyInteractions(js,ui,nodes,lib) {
 assert.ok(!Object.hasOwn(lib,'handlers'),'Legacy handler table present');
 const tree=parse(js,{sourceType:'module',ecmaVersion:'latest'});
 const functions=tree.body.filter(n=>n.type==='FunctionDeclaration');
 const wire=functions.filter(f=>f.id.name==='wireEvents');
 assert.equal(wire.length,1);
 assert.equal(wire[0].body.body.length,1);
 const call=wire[0].body.body[0].expression;
 assert.equal(call.callee.name,'installInteractions');
 assert.equal(call.arguments.length,2);
 const [events,flows]=call.arguments.map(a=>JSON.parse(js.slice(a.start,a.end)));
 assert.deepEqual(events,ui.interactions);
 assert.deepEqual(flows,ui.interactionFlows);
 const adapter=functions.find(f=>f.id.name==='installInteractions');
 assert.ok(adapter);
 const symbols=id=>adapter.body.body.flatMap(x=>x.declarations||[]).find(d=>d.id.name===id).init.properties.map(p=>p.key.value||p.key.name);
 const names=new Set(symbols('services')),views=new Set(symbols('views'));
 const effects=new Set();
 function scan(node){
   if(typeof node!=='object'||!node)return;
   if(node.type==='SwitchCase'&&node.test?.type==='Literal')effects.add(node.test.value);
   for(const child of Object.values(node))scan(child);
 }
 scan(adapter);
 const observed=new Set(),used=new Set(),connected=new Set();
 const includes=(id,set,name)=>assert.ok(set.has(id),name+' '+id);
 function field(id){
   includes(id,nodes,'Unknown field');connected.add(id);
 }
 function checkSteps(steps,binding){
   const seen=new Set();
   const param=x=>x?.parameter?binding.parameters[x.parameter]:x;
   for(const step of steps){
     includes(step.effect,effects,'Unimplemented effect');
     if(step.effect==='invoke')includes(step.service,names,'Unknown service');
     if(step.effect==='render')for(const view of step.views)includes(view,views,'Unknown view');
     if(step.effect==='branch'){checkSteps(step.yes,binding);checkSteps(step.no,binding)}
     if(step.effect==='invoke'&&step.service==='graph.verify')seen.add('verification/'+step.as);
     if(step.effect==='prepare'&&step.kind==='delta')includes('verification/'+step.verified,seen,'Missing graph verification');
     if(step.effect==='prepare')seen.add(step.kind+'/'+step.as);
     if(step.effect==='submit')includes(step.kind+'/'+step.statement,seen,'Missing preparation');
     if(['input','activate','focus','display'].includes(step.effect))field(param(step.target));
     if(step.effect==='profileFields')Object.values(step.fields).forEach(field);
     if(step.effect==='panel'){field(param(step.panel));if(step.toggle)field(param(step.toggle))}
     if(step.effect==='clear')for(const t of step.targets){if(param(t))field(param(t))}
     if(['select','containFocus'].includes(step.effect))step.targets.forEach(field);
   }
   function expr(x){
     if(!x||typeof x!=='object')return;
     if(x.parameter)assert.ok(Object.hasOwn(binding.parameters,x.parameter),binding.target+' '+x.parameter);
     if(x.field)field(param(x.field));
     if(x.text)field(param(x.text));
     for(const v of Object.values(x))expr(v);
   }
   expr(steps);expr(binding.parameters);
 }
 for(const e of events){
   const key=e.target+'.'+e.event;
   assert.ok(!observed.has(key),'Duplicate '+key);
   observed.add(key);
   if(e.target==='@window')assert.equal(e.event,'hashchange');
   else if(e.target==='@document')assert.equal(e.event,'keydown');
   else field(e.target);
   const flow=flows[e.operation];assert.ok(flow?.steps.length,e.operation);
   used.add(e.operation);checkSteps(flow.steps,e);checkSteps(flow.onFailure,e);
 }
 assert.equal(used.size,Object.keys(flows).length);
 const native=[];
 for(const [id,node] of nodes){
   if(!['input','select','textarea','button','a'].includes(node.tagName))continue;
   assert.ok(ui.elementBindings[id],id);
   if(connected.has(id))continue;
   const attr=k=>node.attrs.find(a=>a.name===k)?.value;
   if(node.tagName==='a'&&attr('href')?.startsWith('#'))native.push(id);
   else if(attr('type')==='submit'&&observed.has(node.parentNode.attrs.find(a=>a.name==='id')?.value+'.submit'))native.push(id);
   else assert.fail('Unconnected control '+id);
 }
 return {...verifyRows(tree,js,ui,lib),bindings:events.length,flows:used.size,native,services:names.size,effects:effects.size};
}
