import assert from 'node:assert/strict';
export const rangeOperatorLayout='05046122ba7dc0501ad66424a07fdb0079da07193056fc923e6b6a69cd38fdfe';
// Expand the representation and compare the complete planner with its reviewed parent.
export function checkRangeOperators(parent,current){
 const original=parent.runtime.services['compiler.rangePlan'];
 const restored=structuredClone(current.runtime.services['compiler.rangePlan']);
 const body=restored.output.value.$branch[1].$let;
 const [binding,table]=body.shift();
 assert.equal(binding,'operationNames');
 const names=table.$get[0].$data.names;
 assert.deepEqual(table,{$get:[{$data:{names}},'names']});
 assert.ok(names.length>0&&names.every(name=>typeof name==='string')&&names.length===new Set(names).size);
 const fold=body[0][1].$reduce,field={$item:[{$input:'node'},0]};
 assert.deepEqual(fold.select.$let.shift(),['operationName',{$item:[{$input:'operationNames'},field]}]);
 function expandLookup(node){
   if(!node||typeof node!=='object')return node;
   if(node.$input==='operationName'){
     assert.deepEqual(Object.keys(node),['$input']);
     return field;
   }
   if(Array.isArray(node))return node.map(expandLookup);
   return Object.fromEntries(Object.entries(node).map(([k,value])=>[k,expandLookup(value)]));
 }
 fold.select=expandLookup(fold.select);
 const shared=fold.from.$let[0][1].$get[0].$data.rows;
 const used=new Set();
 function expandRow(row){
   assert.ok(Number.isInteger(row[0])&&row[0]>=0&&row[0]<names.length);
   used.add(row[0]);row[0]=names[row[0]];
 }
 shared.forEach(expandRow);
 let instructions=0;
 for(let branch=restored.output.bindings[1][1];branch.$branch;branch=branch.$branch[2]){
   for(const recipe of Object.values(branch.$branch[1].$get[0].$data)){
     for(const row of recipe.rows){
       instructions++;
       if(Array.isArray(row))expandRow(row);
       else assert.ok(Number.isInteger(row)&&row>=0&&row<shared.length);
     }
   }
 }
 assert.equal(used.size,names.length);
 assert.deepEqual(restored,original,'different compiler range planner');
 return {operators:names.length,instructions};
}
