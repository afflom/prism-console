// The browser is already compiled for the successor when it inspects the
// restored 1.51.0 ledger. Allow only the promoted checkpoint and exact target.
import assert from 'node:assert/strict';

export function bindCheckpointParent(source,lib){
 const {decision}=source.graph.authoring.releasePolicy;
 assert.ok(!decision.checkpoint);
 decision.checkpoint={version:'1.51.0',revision:'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',target:'1.52.0'};
 const parts=lib.drivers.controller;
 const old='kind===decision.live||version===baseVersion';
 const pair=parts[26].split(old);
 assert.equal(pair.length,2);
 parts[26]=pair.join(old+'||(purpose.staging===policy.review.staging.required&&version===decision.checkpoint.version&&vars.expectedRevision===decision.checkpoint.revision&&baseVersion===decision.checkpoint.target&&vars.targetVersion===baseVersion)');
 const {rules,reasons,flows}=source.runtime.journeyReadback;
 const flow=flows.requireCurrentReview;
 assert.deepEqual(flow[3].step,['if','staged',"'kernelParent","'graphParent"]);
 flow[1].let.facts.checkpoint='reviewProtocol.policy.decision.checkpoint';
 flow[3].step[2]=['if',['eq','head.version','reviewProtocol.candidate.baseVersion'],"'kernelParent","'checkpointParent"];
 rules.checkpointParent=['equal head.version checkpoint.version','equal head.revision checkpoint.revision',
   'equal proposal.targetVersion checkpoint.target','equal candidate.baseVersion checkpoint.target'];
 reasons.checkpointParent=reasons.kernelParent;
}
