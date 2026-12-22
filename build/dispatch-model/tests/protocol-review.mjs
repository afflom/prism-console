// Exercise the emitted browser checks with actual kernel output. The isolated
// function cannot submit proposals or read private ledger entries.
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {runInNewContext} from 'node:vm';
import {blake3} from '@noble/hashes/blake3';
export function emittedGraphCheck(seed,mcpCall){
 const browser=seed.assets['/manager-app.js'].bodyText;
 const config=JSON.parse(seed.assets['/index.html'].bodyText.match(/id="uor-model"[^>]*>([^<]+)/)[1]);
 const names=['checkedGraphOperations','canonJsonStr','requireMatch','sameRecord'];
 const nodes=parse(browser,{sourceType:'module',ecmaVersion:'latest'}).body.filter(n=>
  n.type==='FunctionDeclaration'&&names.includes(n.id.name)||
  n.type==='VariableDeclaration'&&n.declarations[0].id.name==='testnetReview');
 assert.equal(nodes.length,5);
 return runInNewContext(nodes.map(n=>browser.slice(n.start,n.end)).join('\n')+'\ncheckedGraphOperations',{
  config,structuredClone,UOR_TE:new TextEncoder(),releaseDigest:data=>'blake3:'+Buffer.from(blake3(data)).toString('hex'),
  mcpCall
 },{timeout:1000});
}

export async function reviewProtocol(seed,plan,request,graph){
 let calls=0,reply,during;
 const check=emittedGraphCheck(seed,async(method,p,options)=>{
    calls++;
    assert.equal(method,'tools/call');
    assert.equal(options.requireAuth,true);
    assert.equal(p.name,'prism_verify_testnet');
    assert.deepEqual(structuredClone(p.arguments),p.arguments.revision?request:{operations:request.operations});
    await Promise.resolve();
    during?.();
    return {structuredContent:reply};
 });
 const {operations}=request;
 reply=graph;
 const success=structuredClone(await check(operations));
 assert.deepEqual(success.slice(0,-1),operations);
 const signal=success.at(-1);
 assert.equal(signal.op,'record_otel_signal');
 assert.equal(signal.prism,'otel');
 assert.equal(signal.payload.prism,'testnet');
 for(const field of ['operationsKappa','batteryRevision','ruleTableKappa','closureGates','plantedDefectsCaught'])
   assert.equal(signal.payload[field],graph[field]);
 for(const bad of [[],success,[{...signal,prism:'testnet',payload:{}}]])
   await assert.rejects(check(bad),/Remove supplied/);
 assert.equal(calls,1);
 const run=(alter,late)=>{
   const ops=structuredClone(operations);
   const release={receipt:{...plan,app:{...plan.app},kernel:{...plan.kernel}},checkpoint:structuredClone(plan.checkpoint),plan:{binding:{...plan.binding}}};
   reply=structuredClone(graph);
   alter?.(reply);
   during=()=>late?.(release,ops);
   return check(ops,release);
 };
 await assert.rejects(run(),/Independent verification pending/);
 let rejected=3;
 for(const mutate of [t=>t.plantedDefectInventory.reverse(),t=>t.plantedDefectInventory[0].caught=false,
   t=>t.plantedDefectInventory.at(-1).tested++,t=>t.cloudEvent.id+='x',t=>t.cloudEvent.data.plantedDefectsTotal++,
   t=>t.cloudEvent.source='other',t=>t.operationsKappa+='x',t=>t.orphans++,t=>t.userAdmissible=false,
   t=>t.journeyExecution='',t=>t.ruleTableKappa+='x',t=>t.admissionKernelVersion='0.0.0']){
   await assert.rejects(run(mutate),/incomplete evidence/);rejected++;
 }
 for(const mutate of [t=>t.parentRevision+='x',t=>t.modelKappa+='x',t=>t.reviewSubjectBlake3+='x',
   t=>t.checkpointBlake3+='x',t=>t.kernelSha256+='x',t=>t.bundleBlake3+='x',t=>t.sourceBlake3+='x',
   t=>t.replay.matched=false,t=>t.replay.evaluators.reverse(),t=>t.replay.graphBlake3+='x',
   t=>t.replay.standardsBlake3+='x',t=>t.standards.allPassed=true]){
   await assert.rejects(run(mutate),/exact bundle/);rejected++;
 }
 for(const mutate of [r=>r.receipt.kernel.sha256+='x',r=>r.receipt.reviewSubjectBlake3+='x',
   r=>r.receipt.baseSource+='x',r=>r.checkpoint=null,r=>r.plan.binding.ruleTableKappa+='x']){
   await assert.rejects(run(null,mutate),/exact bundle/);rejected++;
 }
 await assert.rejects(run(null,(_,ops)=>ops.pop()),/incomplete evidence/);rejected++;
 return {rejected,calls,staging:'blocked',subject:graph.reviewSubjectBlake3};
}
