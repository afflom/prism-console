// Judge a two-generation run from its separate records. Each condition is
// stated here, so a missing, weakened or mismatched observation is refused.
// A fixture record can only pass reviewSelfGeneration. A hosted record needs
// reviewHostedSelfGeneration, because its environment label proves nothing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {authenticateReview,payloadType,signingBytes} from './evidence-review.mjs';
import {installationReceipt,reviewerCertificate} from './publisher-review.mjs';
const hex=/^[a-f0-9]{64}$/,sha=text=>createHash('sha256').update(text).digest('hex');
export const fixtureScope='Disposable account, keys and in-memory ledger. No publisher was contacted.';
export const hostedSessions=['agent','browser','first-review','second-review'];
function reviewGenerations({journey,reviews,engines}){
 assert.equal(journey.type,'prism.self-generation.journey.v1');assert.equal(journey.releaseReady,false);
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
 return {generations:2,engines:2,defaultWidths:widths.map(w=>w[0])};
}
export function reviewSelfGeneration(record){
 assert.equal(record.journey.environment,'fixture','Only the hosted review can accept a publisher run');
 assert.equal(record.journey.scope,fixtureScope);assert.equal(record.publisher,undefined,'A fixture run has no publisher evidence');
 return {...reviewGenerations(record),environment:'fixture'};
}

// `trusted` holds what the operator verified over an independent authenticated
// channel: {installation, receipt, entryPointSha256, directory, reviewer}. The
// entry point digest is read from the manager distribution. The record can never
// supply these. The certified reviewer signs the whole record, so relabeling a
// fixture or writing in a ledger digest is not enough.
function hostedStatement(record,trusted){
 assert.ok(trusted,'A hosted review needs independently trusted inputs');
 const {journey,publisher}=record,generations=reviewGenerations(record);
 assert.equal(journey.environment,'publisher','A fixture run is not a hosted run');
 assert.notEqual(journey.scope,fixtureScope,'The run used the fixture ledger');
 const installed=installationReceipt(trusted.installation,trusted.receipt);
 assert.equal(installed.bundleSha256,journey.manager,'The installation runs another manager');
 assert.equal(installed.entryPointSha256,trusted.entryPointSha256,'The installation runs another entry point');
 const reviewer=reviewerCertificate(trusted.directory,trusted.reviewer);
 assert.equal(journey.identities.reviewer,'sha256:'+reviewer.keySha256,'Another reviewer rebuilt the generations');
 // Every party must have observed the installed ledger on its own responses.
 assert.deepEqual(publisher?.sessions?.map(s=>s.step),hostedSessions,'A session has no installation observation');
 for(const {step,installation,ledgerSha256,responses} of publisher.sessions){
   assert.equal(installation,journey.manager,'Session used another installation: '+step);
   assert.equal(ledgerSha256,installed.ledgerSha256,'Session used another ledger: '+step);
   assert.ok(Number.isInteger(responses)&&responses>0,'Session observed no response: '+step);
 }
 // Cover everything except this signature and the derived verdict.
 const {review:_,publisher:{envelope,...sessions},...rest}=record;
 return {generations,installed,reviewer,statement:{_type:'https://in-toto.io/Statement/v1',
   subject:[...record.reviews.map(r=>({name:r.generation+'-generation.json',digest:{sha256:r.bundleSha256}})),
     {name:'self-generation.json',digest:{sha256:sha(canonical({...rest,publisher:sessions}))}}],
   predicateType:'https://uor.foundation/predicates/prism-hosted-self-generation/v1',
   predicate:{publisher:trusted.directory.publisher,reviewer:{subject:reviewer.subject,certificateSha256:reviewer.certificateSha256},installation:installed}}};
}
export function prepareHostedSelfGeneration(record,trusted){
 const payload=Buffer.from(canonical(hostedStatement(record,trusted).statement));
 return {payloadType,payloadBase64:payload.toString('base64'),dssePaeBase64:signingBytes(payload).toString('base64')};
}
export function reviewHostedSelfGeneration(record,trusted){
 const {generations,installed,reviewer,statement}=hostedStatement(record,trusted);
 assert.ok(record.publisher.envelope,'The hosted run is not signed');
 authenticateReview(record.publisher.envelope,statement,reviewer.publicKey);
 return {...generations,environment:'publisher',...installed,reviewer:reviewer.subject,signatureVerified:true,releaseReady:false};
}
