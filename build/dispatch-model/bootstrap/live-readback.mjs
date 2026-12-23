import assert from 'node:assert/strict';

// The compiled Testnet report describes the installed image. A signed
// graph promotion can advance the workspace without replacing that image.
export function installLiveReadback(source,lib){
 const {controller}=lib.drivers;
 function edit(index,before,after){
   assert.equal(controller[index].split(before).length,2,before);
   controller[index]=controller[index].replace(before,()=>after.replaceAll('\n',''));
 }
 // Record the actual system head before publishing. Keep only its digest
 // alongside the per-account marker across the required page reload.
 edit(8,"const c=await journeyAsk('commit',m,q);","const systemBefore=await proposalHead();const c=await journeyAsk('commit',m,q);");
 edit(8,'recordPersonalCommit(r,c,b);','recordPersonalCommit(r,c,b,systemBefore);');
 edit(20,'function recordPersonalCommit(c,b,a){','function recordPersonalCommit(c,b,a,systemBefore){');
 edit(20,'page:accountPage,binding:privateBinding','page:accountPage,system:accountMarker(systemBefore),binding:privateBinding');
 edit(20,'system?.version===d.version&&system.revision===d.revision',
   'system?.version&&system.revision&&mark.system===accountMarker(system)&&await checkedParent(system,d)');
 edit(20,'async function observeHandoff(h,f){',`async function checkedParent(live,installed){
 if(live.version===installed.version)return live.revision===installed.revision;
 proposalReview().graphTarget(live.version);
 const queue=(await gql('{ releaseProposals }',{},{requireAuth:true}))?.releaseProposals;
 return Array.isArray(queue)&&queue.filter(row=>row.status==='promoted'&&row.candidateRevision===live.revision&&row.targetVersion===live.version).length===1;
 }async function observeHandoff(h,f){`);
 edit(20,"requireMatch(a.statement.expectedRevision===f.revision,'Unexpected parent');",
 `const live=await proposalHead();
 requireMatch(a.statement.expectedRevision===live.revision&&a.statement.targetVersion===proposalReview().graphTarget(live.version)&&
 await checkedParent(live,f),'Unexpected parent');`);
 edit(20,'rebased:a.initial!==f.revision','rebased:a.initial!==live.revision');
}

// MJ-38 compares direct and MCP workspace views. Flow checkpoints use the
// installed kernel specification, which a graph-only promotion cannot change.
export function installLiveContinuity(source,lib){
 const parts=lib.drivers.controller;
 const before="check(!direct.errors&&sameRecord(direct.data?.workspace,target),'Unexpected workspace');";
 assert.equal(parts[20].split(before).length,2);
 parts[20]=parts[20].replace(before,`const live=direct.data?.workspace;
 check(!direct.errors&&live&&
 (sameRecord(live,target)||(await checkedParent(live,target)&&sameRecord(live,await proposalHead()))),'Unexpected workspace');`.replaceAll('\n',''));
}

// A signed preview can refer to a proposal based on a promoted graph.
// Keep anonymous previews on the installed baseline.
export function installLiveApproval(source,lib){
 const parts=lib.drivers.controller;
 function change(from,to){
   assert.equal(parts[20].split(from).length,2,from);
   parts[20]=parts[20].replace(from,()=>to.replaceAll('\n',''));
 }
 change("const n=o.filter(g=>g&&f.states.includes(g.status)&&",
 `if(c){
 const currentHead=await proposalHead();
 h(await checkedParent(currentHead,d),'Unconfirmed approval parent');
 d=currentHead;
 }
 const n=o.filter(g=>g&&f.states.includes(g.status)&&`);
 change('h(c.parent===d.revision&&c.target===m&&c.targetVersion===u&&',
   'h(sameRecord(d,await proposalHead())&&c.parent===d.revision&&c.target===m&&c.targetVersion===u&&');
}
