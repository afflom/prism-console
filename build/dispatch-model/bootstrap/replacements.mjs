// Reuse only private function slots whose last caller is also generated.
// Caller and observer indices include host imports. Declaration slots do not.
import assert from 'node:assert/strict';
export const replacements=new Map([
 [478,'guestProgram'],[473,'guestOperator'],[475,'guestBytes'],[476,'guestModule'],
 [479,'mediaProgram'],[480,'sample'],[435,'mediaBlock'],
 [470,'treeProgram'],[482,'archiveProgram'],[484,'formProgram'],
 [459,'emitAction'],[439,'actionSelection'],[440,'actionPolicy'],[485,'grammar'],
 [502,'lexicon'],[503,'spanPrograms'],
 [461,'planeInstruction'],[462,'planeProgram'],[463,'planeFields'],[466,'planeDocument'],
 [456,'compileService'],[499,'servicePrograms'],
 [516,'vectorClosure'],[540,'vectorPredicate'],[550,'replay'],[552,'instructions'],
 [554,'vectorPrograms'],[556,'machineProgram'],[564,'part'],[572,'editOne']
]);
export function replacementType(kernel,slot,binding){
 assert.equal(binding.service,'compiler.'+replacements.get(slot));
 assert.equal(binding.action,'return');
 assert.match(binding.kinds,/^v{1,4}$/);
 const types=kernel.types.flatMap(([args,out],i)=>args.length===binding.kinds.length&&
   args.every(a=>a==='i32')&&out.length===1&&out[0]==='i32'?[i]:[]);
 assert.equal(types.length,1);
 return types[0];
}
export function verifyReplacements(k){
 const retired=new Set([...replacements.keys()].map(slot=>slot+k.imports.length));
 for(const [slot,name]of replacements){
   const f=k.functions[slot];
   assert.equal(f.service,'compiler.'+name);
   assert.equal(f.derive,'projection');
   assert.ok(!f.body&&!f.fragments);
   assert.equal(f.type,replacementType(k,slot,f));
 }
 for(const [,kind,id]of k.exports)if(kind===0)assert.ok(!retired.has(id));
 for(const f of k.functions){
   assert.ok(!f.fragments);
   for(const row of f.body?.split('\n')||[]){
     const call=/^call (\d+)$/.exec(row);
     if(call)assert.ok(!retired.has(Number(call[1])),'Retained bootstrap caller');
   }
   for(const map of [f.observers,f.destinations])for(const entry of Object.values(map||{}))
     assert.ok(!retired.has(entry.target),'Retained observer');
 }
}
