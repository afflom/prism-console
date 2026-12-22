// Judge a two-generation run from its separate records. Each condition is
// stated here, so a missing, weakened or mismatched observation is refused.
import assert from 'node:assert/strict';
const hex=/^[a-f0-9]{64}$/;
export function reviewSelfGeneration({journey,reviews,engines}){
 assert.equal(journey.type,'prism.self-generation.journey.v1');assert.equal(journey.releaseReady,false);
 assert.ok(['fixture','publisher'].includes(journey.environment));
 const {root,manager,identities:who,agent,first,second,testnet}=journey;
 for(const pin of [root,manager,first.bundleSha256])assert.match(pin,hex);
 assert.equal(new Set([who.account,who.agent,who.reviewer]).size,3,'Each party needs its own key');
 for(const seen of [who.role,who.again]){assert.equal(seen.isDelegatedAgent,true);assert.equal(seen.role,'contributor')}
 assert.deepEqual(who.role,who.again);assert.ok(agent.processes>=3);
 assert.equal(agent.ownerKeySeen,false);assert.equal(agent.trustedPinsSeen,false);
 assert.ok(!agent.readableFiles.some(path=>/^(build|models|src|verifier|bootstrap|work)\b/.test(path)),'The agent could read workstation inputs');

 // A new definition and a changed inherited rule, checkpointed then reopened.
 assert.equal(first.sealed,true);assert.equal(first.parent,manager);
 const [named,replaced]=first.edits,[dependent,revised]=second.edits;
 assert.equal(first.edits.length,2);assert.equal(second.edits.length,2);
 assert.equal(replaced.service,'compiler.chunks');assert.equal(replaced.path,undefined);
 assert.equal(dependent.source,'compiler.record.'+named.name);
 assert.equal(revised.service,replaced.service);assert.ok(Array.isArray(revised.path));

 // The running child, not the manager, compiled the dependent change.
 assert.equal(second.parentRefusals.length,3);
 for(const code of second.parentRefusals)assert.ok(['STALE_PROJECTION_TARGET','INVALID_PROJECTION_PATH'].includes(code),'Unexpected parent result '+code);
 const {started,readback,graphicalRun}=testnet,{builtOn,successor,upgraded,recovered}=second;
 assert.equal(started.state,'Running');assert.equal(readback.state,'Running');
 assert.equal(first.reopened.bundle,started.instance);assert.equal(first.reopened.kernel,builtOn.kernelSha256);
 assert.deepEqual([builtOn.head,builtOn.instance],[started.head,started.instance]);
 assert.deepEqual([upgraded.instance,upgraded.kernelSha256],[successor.bundleBlake3,successor.kernelSha256]);
 assert.notEqual(successor.kernelSha256,builtOn.kernelSha256);assert.equal(second.staleHead,'TESTNET_HEAD_CHANGED');
 for(const run of [recovered,graphicalRun])
   assert.deepEqual([run.head,run.instance,run.kernelSha256],[readback.head,started.instance,builtOn.kernelSha256],'The prior version was not recovered');
 assert.equal(new Set([started.head,upgraded.head,recovered.head]).size,3);

 // Both distributions, rebuilt by the reviewer from private references.
 assert.deepEqual(reviews.map(r=>r.generation),['first','second']);
 for(const r of reviews){
   assert.equal(r.trustedRoot,root);assert.equal(r.installation,manager);assert.equal(r.reviewerKey,who.reviewer);
   assert.equal(r.bundleSha256,r.returnedSha256);assert.equal(r.ledgerWrites,0);assert.equal(r.workingDirectoryFiles,0);
   assert.ok(r.reads>0);assert.ok(r.bundleBytes<8388608);assert.equal(r.assets,42);assert.equal(r.releaseReady,false);
 }
 const [one,two]=reviews;
 assert.equal(one.bundleSha256,first.bundleSha256);
 assert.deepEqual([one.bundleBlake3,one.kernelSha256],[builtOn.instance,builtOn.kernelSha256]);
 assert.deepEqual([two.bundleBlake3,two.kernelSha256],[successor.bundleBlake3,successor.kernelSha256]);
 assert.equal(two.functions,one.functions+1);assert.equal(two.operations,one.operations+second.edits.length);
 assert.deepEqual(two.recordBindings.map(b=>b.newDependency),['compiler.record.'+named.name,'compiler.record.'+dependent.name]);
 assert.deepEqual([two.testnet.head,two.testnet.compiler.sha256,two.testnet.successorEdits],[recovered.head,one.bundleSha256,second.edits.length]);

 // Each engine repeats the chain and shows the changed default. Requests that
 // name a width, and other files, keep the inherited result.
 assert.deepEqual(engines.map(e=>e.engine),['native','portable']);
 const [a,b]=engines.map(({engine,...rest})=>rest);assert.deepEqual(a,b,'The engines disagree');
 assert.deepEqual(a.parentRefusals,second.parentRefusals);
 assert.deepEqual(a.generations.map(g=>g.bundleSha256),[manager,one.bundleSha256,two.bundleSha256]);
 assert.deepEqual(a.generations.slice(1).map(g=>g.kernelSha256),[one.kernelSha256,two.kernelSha256]);
 const used=g=>g.widths.map(w=>w.used),widths=a.generations.map(used);
 assert.deepEqual(widths,[46000,32768,revised.value].map(n=>[n,n,46000,46000,1024,1024,60000,60000]));
 return {generations:2,engines:2,defaultWidths:widths.map(w=>w[0]),environment:journey.environment};
}
