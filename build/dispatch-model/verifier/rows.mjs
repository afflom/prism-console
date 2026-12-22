import assert from 'node:assert/strict';
import fs from 'node:fs';
const ports=JSON.parse(fs.readFileSync(new URL('../bootstrap/rows.json',import.meta.url)));
export function verifyRows(tree,js,ui,lib){
 const installed=[],calls=new Set(),effects=new Set();
 const contracts=Object.fromEntries(Object.entries(ports).map(([key,item])=>[key,item.contract]));
 assert.deepEqual(lib.drivers.rowPorts,contracts);
 const expected=Object.keys(contracts).sort();
 assert.equal(expected.length,33);assert.deepEqual(Object.keys(ui.dynamicControls).sort(),expected);
 const models=tree.body.filter(n=>n.type==='VariableDeclaration').flatMap(n=>n.declarations).filter(d=>d.id.name==='rowControls');
 assert.equal(models.length,1);
 const source=n=>js.slice(n.start,n.end);
 assert.deepEqual(JSON.parse(source(models[0].init)),ui.dynamicControls);
 function scan(node,owner=null){
   if(!node||typeof node!=='object')return;
   if(node.type==='FunctionDeclaration')owner=node.id.name;
   if(node.type==='CallExpression'){
     if(node.callee.property?.name==='addEventListener')installed.push(owner);
     if(node.callee.name==='bindRow'){
       const [control,key,scope]=node.arguments;
       assert.equal(node.arguments.length,3);assert.equal(key.type,'Literal');
       const port=key.value;
       assert.ok(Object.hasOwn(ports,port)&&!calls.has(port));
       calls.add(port);
       assert.equal(source(control),ports[port].receiver);
       assert.equal(source(scope),ports[port].scope);
     }
   }
   if(node.type==='SwitchCase'&&owner==='rowEffect'&&node.test)effects.add(node.test.value);
   if(node.type==='AssignmentExpression'&&node.left.type==='MemberExpression')
     assert.ok(!/^on(click|change|input|play|submit)$/.test(node.left.property.name||node.left.property.value));
   for(const child of Object.values(node))scan(child,owner);
 }
 scan(tree);
 assert.deepEqual(installed.sort(),['bindRow','installInteractions']);
 assert.deepEqual([...calls].sort(),expected);
 const active=new Set();
 for(const port of expected){
   const {event,consent,exclusive,steps,failure,...other}=ui.dynamicControls[port];
   assert.deepEqual(other,{});assert.deepEqual({event,consent,exclusive,allowed:steps.toSorted()},contracts[port]);
   assert.ok(['studio','notify','account','sandbox','onboarding'].includes(failure));
   assert.equal(new Set(steps).size,steps.length);
   for(const name of steps)active.add(name);
 }
 assert.deepEqual(active,effects);
 return {dynamicBindings:calls.size,dynamicEffects:effects.size,listenerSites:installed.length};
}
