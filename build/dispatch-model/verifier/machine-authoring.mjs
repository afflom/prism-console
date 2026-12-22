// Independently interpret a reviewed edit against the parent's UML graph.
import assert from 'node:assert/strict';
export const transitionPins={
 editOne:'a24b0aec87619ac99a866cb27a611f4351a38600425163dbadda1c3cc9b8fcc8',
 formEdit:'b8b57201ad054914e175066e91c1a9bc6ef85ccd73f006d80019b509198ab3db'
};
export const transitionPort={derive:'projection',type:2,service:'compiler.defineTransition',
 kinds:'vv',action:'return',context:[],dependencies:['compiler.member','compiler.validKey','syntax.asciiLetters'],
 layouts:['19b3ccffe12c22191a4bd8d92e8d63f5cf2838a26a0a9736744bbe043538c7f3']};
export function replayTransition(ui,edit){
 const {op,prism,from,event,value}=edit;
 assert.deepEqual(edit,{op,prism,from,event,value});
 const machine=ui.builtInPrisms.find(m=>m.prism===prism);
 assert.ok(machine);
 const {states,transitions}=machine.facets.uml;
 assert.ok(states.includes(from));
 const edge=transitions.find(e=>e.from===from&&e.event===event);
 if(op==='setTransition'){
   assert.ok(edge&&states.includes(value));edge.to=value;return;
 }
 assert.equal(op,'defineTransition');
 for(const name of [event,value]){
   assert.equal(typeof name,'string');assert.match(name,/^[A-Za-z]{1,32}$/);
   assert.ok(!['prototype','constructor'].includes(name));
 }
 assert.ok(!edge&&transitions.length<256);
 if(!states.includes(value)){assert.ok(states.length<256);states.push(value);}
 transitions.push({from,to:value,event});
}
