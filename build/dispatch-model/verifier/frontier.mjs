// Group mutually dependent functions, then follow the complete call graph
// through both generated and inherited bodies. A body with two prerequisites
// remains blocked until both have been replaced.
import assert from 'node:assert/strict';
export function frontier(rows,entries) {
 const pending=r=>r.origin!=='model';
 const sum=list=>list.reduce((s,n)=>s+rows[n].instructions,0);
 function reach(root){
   const found=new Set([root]);
   for(const n of found){
     assert.equal(rows[n]?.slot,n);
     for(const next of rows[n].calls)found.add(next);
   }
   return Array.from(found).sort((a,b)=>a-b);
 }
 const paths=rows.map(r=>reach(r.slot));
 const missing=paths.map(path=>path.filter(n=>pending(rows[n])));
 for(const row of rows)if(!pending(row))assert.equal(row.importedDependencies,missing[row.slot].length);
 const groups=[],seen=new Set(),open=rows.filter(pending).map(r=>r.slot);
 for(const root of open){
    if(seen.has(root))continue;
    const members=missing[root].filter(n=>missing[n].includes(root));
    members.forEach(n=>seen.add(n));
    const requires=missing[root].filter(n=>!members.includes(n));
    const callers=rows.filter(r=>paths[r.slot].includes(root));
    const consumers=callers.filter(r=>!pending(r));
    const unblocked=consumers.filter(r=>missing[r.slot].every(n=>members.includes(n)));
    groups.push({members,instructions:sum(members),requires,
      exports:Object.keys(entries).filter(name=>paths[entries[name]].includes(root)),
      affected:consumers.length,unblocked:unblocked.map(r=>r.slot),
      directHost:[...new Set(members.flatMap(n=>rows[n].host))].sort()});
 }
 assert.deepEqual(groups.flatMap(g=>g.members).sort((a,b)=>a-b),open);
 groups.sort((a,b)=>b.unblocked.length-a.unblocked.length||b.affected-a.affected||b.instructions-a.instructions);
 const exports=Object.entries(entries).map(([name,root])=>({name,root,
   blocked:missing[root],blockedInstructions:sum(missing[root]),
   host:[...new Set(paths[root].flatMap(n=>rows[n].host))].sort()}));
 const total=rows.reduce((s,r)=>s+r.instructions,0);
 return {scope:'Static dependencies. Instruction counts include entire mixed bodies. Counts across exports overlap. Host imports are listed separately.',
   total,blockedInstructions:sum(open),exports,groups,
   largest:open.map(slot=>({slot,instructions:rows[slot].instructions})).sort((a,b)=>b.instructions-a.instructions)};
}
