import {edit} from './live-version-review.mjs';

// The compiled Testnet report describes the installed image. A signed
// graph promotion can advance the workspace without replacing that image.
export function installLiveReadback(source,lib){
 const {controller}=lib.drivers;
 // Record the actual system head before publishing. Keep only its digest
 // alongside the per-account marker across the required page reload.
 edit(controller,"const c=await journeyAsk('commit',m,q);","const systemBefore=await proposalHead();const c=await journeyAsk('commit',m,q);");
 edit(controller,'recordPersonalCommit(r,c,b);','recordPersonalCommit(r,c,b,systemBefore);');
 edit(controller,'function recordPersonalCommit(c,b,a){','function recordPersonalCommit(c,b,a,systemBefore){');
 edit(controller,'page:accountPage,binding:privateBinding','page:accountPage,system:accountMarker(systemBefore),binding:privateBinding');
 edit(controller,'system?.version===d.version&&system.revision===d.revision',
   'system?.version&&system.revision&&mark.system===accountMarker(system)&&await checkedParent(system,d)');
 edit(controller,'async function observeHandoff(h,f){',`async function checkedParent(live,installed){
 if(live.version===installed.version)return live.revision===installed.revision;
 proposalReview().graphTarget(live.version);
 const queue=(await gql('{ releaseProposals }',{},{requireAuth:true}))?.releaseProposals;
 return Array.isArray(queue)&&queue.filter(row=>row.status==='promoted'&&row.candidateRevision===live.revision&&row.targetVersion===live.version).length===1;
 }async function observeHandoff(h,f){`);
 edit(controller,"requireMatch(a.statement.expectedRevision===f.revision,'Unexpected parent');",
 `const live=await proposalHead();
 requireMatch(a.statement.expectedRevision===live.revision&&a.statement.targetVersion===proposalReview().graphTarget(live.version)&&
 await checkedParent(live,f),'Unexpected parent');`);
 edit(controller,'rebased:a.initial!==f.revision','rebased:a.initial!==live.revision');
}

// MJ-38 compares direct and MCP workspace views. Flow checkpoints use the
// installed kernel specification, which a graph-only promotion cannot change.
export function installLiveContinuity(source,lib){
 const parts=lib.drivers.controller;
 const before="check(!direct.errors&&sameRecord(direct.data?.workspace,target),'Unexpected workspace');";
 edit(parts,before,`const live=direct.data?.workspace;
 check(!direct.errors&&live&&
 (sameRecord(live,target)||(await checkedParent(live,target)&&sameRecord(live,await proposalHead()))),'Unexpected workspace');`);
}

// A signed preview can refer to a proposal based on a promoted graph.
// Keep anonymous previews on the installed baseline.
export function installLiveApproval(source,lib){
 const parts=lib.drivers.controller;
 const change=(from,to)=>edit(parts,from,to);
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
