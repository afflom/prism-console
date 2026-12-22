// Combine the journey, both reviewer rebuilds and both engine runs. Then alter
// each kind of observation and confirm that the review refuses it.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {reviewSelfGeneration} from '../verifier/self-generation.mjs';
const read=name=>JSON.parse(readFileSync('build/self-generation-'+name+'.json'));
const record={journey:read('journey'),reviews:['first-review','second-review'].map(read),engines:['native','portable'].map(read)};
const review=reviewSelfGeneration(record),mutationsCaught=[];
for(const [name,change] of Object.entries({
 'reviewer shares the agent key':r=>{r.journey.identities.reviewer=r.journey.identities.agent},
 'agent acts as maintainer':r=>{r.journey.identities.again.role='maintainer'},
 'agent reads model files':r=>{r.journey.agent.readableFiles.push('models')},
 'agent receives a trusted pin':r=>{r.journey.agent.trustedPinsSeen=true},
 'unsealed checkpoint':r=>{r.journey.first.sealed=false},
 'reopened bytes differ':r=>{r.journey.first.reopened.bundle='blake3:'+'0'.repeat(64)},
 'second edit ignores the first':r=>{r.journey.second.edits[0].source='compiler.record.BuildLineage'},
 'parent accepted the change':r=>{r.journey.second.parentRefusals.pop()},
 'manager compiled the successor':r=>{r.journey.second.builtOn.instance='blake3:'+'0'.repeat(64)},
 'stale head accepted':r=>{r.journey.second.staleHead=null},
 'rollback kept the new kernel':r=>{r.journey.second.recovered.kernelSha256=r.journey.second.successor.kernelSha256},
 'graphical readback at an old head':r=>{r.journey.testnet.graphicalRun.head=r.journey.testnet.started.head},
 'first rebuild differs':r=>{r.reviews[0].bundleSha256='0'.repeat(64)},
 'returned successor differs':r=>{r.reviews[1].returnedSha256='0'.repeat(64)},
 'reviewer used another root':r=>{r.reviews[1].trustedRoot=r.journey.manager},
 'reviewer wrote to the ledger':r=>{r.reviews[0].ledgerWrites=1},
 'review of another compiler':r=>{r.reviews[1].testnet.compiler.sha256=r.journey.manager},
 'missing second review':r=>{r.reviews.pop()},
 'missing engine':r=>{r.engines.pop()},
 'engines disagree':r=>{r.engines[1].generations[2].widths[0].used=32768},
 'behaviour unchanged':r=>{for(const e of r.engines)e.generations[1].widths[0].used=46000},
 'fixture relabeled as a publisher run':r=>{r.journey.environment='publisher'},
 'claimed release':r=>{r.journey.releaseReady=true}
})){
 const copy=structuredClone(record);change(copy);
 assert.throws(()=>reviewSelfGeneration(copy),undefined,name);mutationsCaught.push(name);
}
const target=process.argv[2]??'build/self-generation-report.json';
writeFileSync(target,JSON.stringify({type:'prism.self-generation.review.v1',...record,review:{...review,mutationsCaught}},null,2)+'\n');
console.log('Reviewed two generations with default widths',review.defaultWidths,'and refused',mutationsCaught.length,'altered records.');
